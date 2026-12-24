/* Two effects on one WebGL2 canvas with mix-blend-mode:difference, so whatever
   they cover flips into (very nearly) the other theme:
   1. a fluid cursor (a small "stable fluids" simulation), for mouse users
   2. a GPU-style block dispatch that redraws the page when the theme is switched, for everyone */
(() => {
  "use strict";

  const SETTINGS = {
    radius: 32,      // cursor size in CSS px
    hover: 10,       // size over links and the theme switch
    trail: 30,       // thickness of the liquid left behind
    fade: 1,       // higher = trail disappears sooner
    drag: 1,       // higher = swirls calm down sooner
    swirl: 1,       // curl strength
    force: 0.5,     // how hard the pointer pushes the fluid
    pour: 3000        // ms for every block to finish
  };

  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

  const canvas = document.createElement("canvas");
  canvas.className = "fluid-cursor";
  canvas.setAttribute("aria-hidden", "true");

  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!gl || !gl.getExtension("EXT_color_buffer_float")) return;   // normal cursor, plain theme fade

  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  /* ── Shaders ── */
  const VERT = `#version 300 es
  out vec2 uv;
  void main(){
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const head = `#version 300 es
  precision highp float;
  in vec2 uv;
  out vec4 o;
  `;

  const FRAG = {
    // push velocity or paint liquid along the path from a to b (all in CSS px)
    splat: `uniform sampler2D src; uniform vec2 size, a, b, value; uniform float r; uniform bool paint;
    void main(){
      vec2 p = uv * size, ab = b - a;
      float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
      vec2 d = p - a - ab * t;
      float w = exp(-dot(d, d) / (r * r));
      vec4 s = texture(src, uv);
      o = paint ? vec4(max(s.x, w), 0, 0, 1) : vec4(mix(s.xy, value, w), 0, 1);
    }`,
    advect: `uniform sampler2D vel, src; uniform vec2 velTexel; uniform float dt, decay;
    void main(){
      vec2 from = uv - dt * texture(vel, uv).xy * velTexel;
      o = texture(src, from) / (1.0 + decay * dt);
    }`,
    curl: `uniform sampler2D vel; uniform vec2 texel;
    void main(){
      float l = texture(vel, uv - vec2(texel.x, 0)).y, r = texture(vel, uv + vec2(texel.x, 0)).y;
      float b = texture(vel, uv - vec2(0, texel.y)).x, t = texture(vel, uv + vec2(0, texel.y)).x;
      o = vec4(0.5 * (r - l - t + b), 0, 0, 1);
    }`,
    vorticity: `uniform sampler2D vel, curl; uniform vec2 texel; uniform float strength, dt;
    void main(){
      float l = texture(curl, uv - vec2(texel.x, 0)).x, r = texture(curl, uv + vec2(texel.x, 0)).x;
      float b = texture(curl, uv - vec2(0, texel.y)).x, t = texture(curl, uv + vec2(0, texel.y)).x;
      float c = texture(curl, uv).x;
      vec2 f = 0.5 * vec2(abs(t) - abs(b), abs(l) - abs(r));
      f = f / (length(f) + 1e-4) * strength * c;
      o = vec4(texture(vel, uv).xy + f * dt, 0, 1);
    }`,
    divergence: `uniform sampler2D vel; uniform vec2 texel;
    void main(){
      float l = texture(vel, uv - vec2(texel.x, 0)).x, r = texture(vel, uv + vec2(texel.x, 0)).x;
      float b = texture(vel, uv - vec2(0, texel.y)).y, t = texture(vel, uv + vec2(0, texel.y)).y;
      o = vec4(0.5 * (r - l + t - b), 0, 0, 1);
    }`,
    pressure: `uniform sampler2D prs, div; uniform vec2 texel;
    void main(){
      float l = texture(prs, uv - vec2(texel.x, 0)).x, r = texture(prs, uv + vec2(texel.x, 0)).x;
      float b = texture(prs, uv - vec2(0, texel.y)).x, t = texture(prs, uv + vec2(0, texel.y)).x;
      o = vec4((l + r + b + t - texture(div, uv).x) * 0.25, 0, 0, 1);
    }`,
    gradient: `uniform sampler2D prs, vel; uniform vec2 texel;
    void main(){
      float l = texture(prs, uv - vec2(texel.x, 0)).x, r = texture(prs, uv + vec2(texel.x, 0)).x;
      float b = texture(prs, uv - vec2(0, texel.y)).x, t = texture(prs, uv + vec2(0, texel.y)).x;
      o = vec4(texture(vel, uv).xy - 0.5 * vec2(r - l, t - b), 0, 1);
    }`,
    // the cursor (liquid + round head) and, during a theme switch, the block dispatch.
    // The dispatch grid is measured in CSS px with y pointing down from the top of the screen.
    show: `uniform sampler2D dye, vel; uniform vec2 size, mouse, velTexel;
    uniform float r, pour, cols, perWave, waves; uniform vec3 ink;

    // GPU dispatch: the screen is a grid of 96px thread blocks, each 8x8 cells.
    // Blocks are issued in order, one wave at a time; inside a block the cells flip
    // row by row (a warp each). A thin outline marks the blocks still running.
    float dispatch(vec2 p){
      vec2 blk = floor(p / 96.0), local = mod(p, 96.0);
      float wave = floor((blk.y * cols + blk.x) / perWave);
      float age = pour - wave / waves * 0.75;
      vec2 cell = floor(local / 12.0);
      float done = step(cell.y * 0.027 + cell.x * 0.004, age);
      float edge = step(min(min(local.x, local.y), min(96.0 - local.x, 96.0 - local.y)), 1.5);
      float running = step(0.0, age) * step(age, 0.23);
      return mix(done, 1.0 - done, edge * running);
    }

    void main(){
      vec2 px = uv * size;
      float d = distance(px, mouse);
      float h = r > 0.0 ? exp(-d * d / (r * r) * 1.05) : 0.0;
      float field = 1.0 - (1.0 - h) * (1.0 - clamp(texture(dye, uv).x, 0.0, 1.0));
      float w = max(fwidth(field), 0.004);
      float a = smoothstep(0.35 - w, 0.35 + w, field);
      if (pour >= 0.0) {
        float f = dispatch(vec2(px.x, size.y - px.y));
        a = a + f - 2.0 * a * f;   // the cursor still peeks at the other theme inside the ink
      }
      o = vec4(ink * a, a);
    }`
  };

  function compile(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function program(frag) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, head + frag));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  let P;
  try {
    P = Object.fromEntries(Object.entries(FRAG).map(([k, v]) => [k, program(v)]));
  } catch (err) {
    console.warn("Fluid cursor disabled:", err);
    return;
  }

  /* ── Textures ── */
  function target(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }
  const pair = (w, h) => ({
    read: target(w, h), write: target(w, h),
    swap() { [this.read, this.write] = [this.write, this.read]; }
  });
  const free = t => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); };

  let W = 0, H = 0, vel, dye, prs, div, crl;

  function resize() {
    W = document.documentElement.clientWidth || innerWidth;
    H = innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    if (vel) [vel.read, vel.write, dye.read, dye.write, prs.read, prs.write, div, crl].forEach(free);
    const sw = Math.max(32, Math.round(W / 9)), sh = Math.max(32, Math.round(H / 9));
    vel = pair(sw, sh); prs = pair(sw, sh); div = target(sw, sh); crl = target(sw, sh);
    dye = pair(Math.min(1024, Math.round(W / 2)), Math.min(1024, Math.round(H / 2)));
  }

  function run(prog, out, uniforms) {
    gl.useProgram(prog.p);
    let unit = 0;
    for (const [name, v] of Object.entries(uniforms)) {
      const loc = prog.u[name];
      if (loc === undefined) continue;
      if (v && v.tex) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v.tex);
        gl.uniform1i(loc, unit++);
      } else if (typeof v === "boolean") gl.uniform1i(loc, v ? 1 : 0);
      else if (typeof v === "number") gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2fv(loc, v);
      else gl.uniform3fv(loc, v);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fbo : null);
    gl.viewport(0, 0, out ? out.w : canvas.width, out ? out.h : canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ── Pointer ── */
  const mouse = { x: 0, y: 0, px: 0, py: 0, inside: false };
  let size = 0, wanted = SETTINGS.radius, pressed = false;
  let frame = 0, last = 0, lastMove = 0;
  const theme = document.getElementById("theme");
  const prefersDark = matchMedia("(prefers-color-scheme: dark)");

  let pourStart = -1, grid = {};

  const counter = document.createElement("div");
  counter.className = "dispatch-count";
  counter.setAttribute("aria-hidden", "true");
  counter.hidden = true;

  const root = document.documentElement;

  // swap the real theme with CSS transitions off, so nothing fades after the ink
  function flip() {
    root.classList.add("theme-flip");
    theme.checked = !theme.checked;
    void root.offsetWidth;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-flip")));
  }

  function pour(e) {
    if (calm.matches) return;              // reduced motion: switch instantly
    e.preventDefault();                    // hold the theme until the ink has covered it
    if (pourStart >= 0) return;
    const cols = Math.ceil(W / 96), total = cols * Math.ceil(H / 96), perWave = Math.ceil(total / 10);
    grid = { cols, total, perWave, waves: Math.ceil(total / perWave) };
    const box = document.querySelector(".mode").getBoundingClientRect();
    counter.style.left = box.left + box.width / 2 + "px";
    counter.style.top = box.bottom + 12 + "px";
    counter.hidden = false;
    pourStart = performance.now();
    lastMove = pourStart;
    wake();
  }

  function wake() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  function move(e) {
    if (e.pointerType === "touch") return;
    const y = H - e.clientY;                    // WebGL counts from the bottom
    if (!mouse.inside) { mouse.px = e.clientX; mouse.py = y; mouse.inside = true; }
    mouse.x = e.clientX; mouse.y = y;
    wanted = e.target.closest && e.target.closest("a, label, button, summary") ? SETTINGS.hover : SETTINGS.radius;
    lastMove = performance.now();
    document.documentElement.classList.add("has-fluid");
    wake();
  }

  function tick(now) {
    const dt = Math.min(Math.max((now - last) / 1000, 0.001), 1 / 30);
    last = now;

    const goal = mouse.inside ? wanted * (pressed ? 0.7 : 1) : 0;
    size += (goal - size) * Math.min(1, dt * 16);

    const texel = [1 / vel.read.w, 1 / vel.read.h];
    const dx = mouse.x - mouse.px, dy = mouse.y - mouse.py;

    if (fine && !calm.matches) {
      if (mouse.inside && (dx || dy)) {
        const line = { size: [W, H], a: [mouse.px, mouse.py], b: [mouse.x, mouse.y] };
        const k = SETTINGS.force / dt;
        const clampV = v => Math.max(-600, Math.min(600, v));
        run(P.splat, vel.write, {
          ...line, src: vel.read, r: SETTINGS.trail * 2, paint: false,
          value: [clampV(dx / W * vel.read.w * k), clampV(dy / H * vel.read.h * k)]
        }); vel.swap();
        run(P.splat, dye.write, { ...line, src: dye.read, r: SETTINGS.trail, paint: true, value: [0, 0] }); dye.swap();
      }

      run(P.curl, crl, { vel: vel.read, texel });
      run(P.vorticity, vel.write, { vel: vel.read, curl: crl, texel, strength: SETTINGS.swirl, dt }); vel.swap();
      run(P.divergence, div, { vel: vel.read, texel });
      gl.bindFramebuffer(gl.FRAMEBUFFER, prs.read.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (let i = 0; i < 18; i++) { run(P.pressure, prs.write, { prs: prs.read, div, texel }); prs.swap(); }
      run(P.gradient, vel.write, { prs: prs.read, vel: vel.read, texel }); vel.swap();
      run(P.advect, vel.write, { vel: vel.read, src: vel.read, velTexel: texel, dt, decay: SETTINGS.drag }); vel.swap();
      run(P.advect, dye.write, { vel: vel.read, src: dye.read, velTexel: texel, dt, decay: SETTINGS.fade }); dye.swap();
    }
    mouse.px = mouse.x; mouse.py = mouse.y;

    let poured = -1;
    if (pourStart >= 0) {
      poured = Math.min((now - pourStart) / SETTINGS.pour, 1);
      if (poured >= 1) { flip(); pourStart = -1; poured = -1; lastMove = now; counter.hidden = true; }
      else {
        const issued = Math.min(grid.total, (Math.floor(poured / 0.75 * grid.waves) + 1) * grid.perWave);
        counter.textContent = "block " + String(issued).padStart(3, "0") + "/" + String(grid.total).padStart(3, "0");
      }
    }

    // light theme: 237 turns paper (251) into dark paper (14). dark theme: full invert.
    const dark = prefersDark.matches !== Boolean(theme && theme.checked);
    const ink = dark ? [1, 1, 1] : [237 / 255, 237 / 255, 235 / 255];
    run(P.show, null, {
      dye: dye.read, vel: vel.read, velTexel: texel, size: [W, H],
      mouse: [mouse.x, mouse.y], r: size, ink, pour: poured, cols: grid.cols || 1, perWave: grid.perWave || 1, waves: grid.waves || 1
    });

    // sleep once nothing is moving, so an idle page costs nothing
    const settled = pourStart < 0 && now - lastMove > 2500 && Math.abs(goal - size) < 0.1;
    frame = settled ? 0 : requestAnimationFrame(tick);
  }

  if (fine) {
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", e => { pressed = true; move(e); }, { passive: true });
    addEventListener("pointerup", () => { pressed = false; wake(); }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { mouse.inside = false; lastMove = performance.now(); wake(); });
    addEventListener("blur", () => { mouse.inside = false; pressed = false; wake(); });
  }
  addEventListener("resize", () => { resize(); wake(); });
  if (theme) {
    theme.addEventListener("click", pour);
    theme.addEventListener("change", () => { lastMove = performance.now(); wake(); });
  }

  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    removeEventListener("pointermove", move);
    root.classList.remove("has-fluid");
    if (theme) theme.removeEventListener("click", pour);
    if (pourStart >= 0) flip();
    canvas.remove();
    counter.remove();
  });

  document.body.append(counter, canvas);
  resize();
})();
