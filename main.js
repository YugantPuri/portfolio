(() => {
  "use strict";

  /* Research panel: show the number of the phase in progress */
  const phases = [...document.querySelectorAll(".phases li")];
  const current = phases.findIndex(li => li.dataset.state === "now");
  const counter = document.getElementById("phase-no");
  if (counter && current >= 0) counter.textContent = String(current + 1).padStart(2, "0");

  /* Technical constellation: monochrome open-paper graph with subtle magnetic drift */
  const sky = document.querySelector(".sky");
  if (sky) {
    const svg = sky.querySelector(".sky-map");
    const canvas = sky.querySelector(".sky-field");
    const ctx = canvas && canvas.getContext("2d");
    const buttons = [...sky.querySelectorAll("button.star")];
    const filterBtns = [...document.querySelectorAll(".sky-filter")];
    const roTitle = document.getElementById("ro-title");
    const roNote = document.getElementById("ro-note");
    const roLinks = document.getElementById("ro-links");
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = matchMedia("(max-width: 740px)");

    const SVG_NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs = {}) => {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      return el;
    };

    const LAYOUTS = {
      wide: { w: 1000, h: 520 },
      tall: { w: 420, h: 830 }
    };

    const NODES = {
      cpp: { role: "hub", projects: ["YP-GPU", "YP-EMB", "YP-SKY", "YP-SDK"], d: [115, 212, "top"], m: [90, 212, "top"] },
      cuda: { role: "std", projects: ["YP-GPU"], d: [228, 104, "top"], m: [120, 96, "top"] },
      gpu: { role: "std", projects: ["YP-GPU"], d: [378, 72, "top"], m: [280, 74, "top"] },
      par: { role: "std", projects: ["YP-GPU"], d: [525, 118, "top"], m: [336, 152, "top"] },
      py: { role: "hub", projects: ["YP-IER", "YP-EDGE", "YP-SHA", "YP-BOT"], d: [452, 244, "top"], m: [146, 314, "top"] },
      ml: { role: "hub", projects: ["YP-IER", "YP-EDGE"], d: [622, 194, "top"], m: [248, 252, "top"] },
      nlp: { role: "std", projects: ["YP-IER"], d: [778, 122, "top"], m: [338, 304, "bottom"] },
      el: { role: "research", projects: ["YP-IER"], d: [898, 188, "bottom"], m: [336, 408, "bottom"] },
      cv: { role: "std", projects: ["YP-EDGE"], d: [760, 314, "bottom"], m: [262, 468, "bottom"] },
      edge: { role: "hub", projects: ["YP-EDGE"], d: [614, 382, "bottom"], m: [256, 566, "bottom"] },
      linux: { role: "std", projects: ["YP-EDGE"], d: [468, 366, "top"], m: [164, 480, "top"] },
      pi: { role: "hub", projects: ["YP-EDGE", "YP-EMB"], d: [356, 318, "top"], m: [96, 406, "top"] },
      emb: { role: "hub", projects: ["YP-EMB"], d: [186, 352, "left"], m: [96, 566, "top"] },
      mcu: { role: "hw", projects: ["YP-EDGE", "YP-EMB"], d: [284, 462, "bottom"], m: [212, 668, "bottom"] },
      proto: { role: "hw", projects: ["YP-EMB"], d: [108, 454, "bottom"], m: [88, 678, "bottom"] },
      algo: { role: "hub", projects: ["YP-SKY", "YP-SDK", "YP-SHA"], d: [268, 212, "top"], m: [208, 170, "top"] },
      sfml: { role: "std", projects: ["YP-SDK"], d: [78, 92, "top"], m: [58, 132, "top"] },
      hash: { role: "std", projects: ["YP-SHA"], d: [886, 390, "bottom"], m: [110, 776, "bottom"] },
      bot: { role: "std", projects: ["YP-BOT"], d: [762, 462, "bottom"], m: [308, 776, "bottom"] }
    };

    const EDGES = [
      { a: "cpp", b: "cuda" },
      { a: "cuda", b: "gpu" },
      { a: "gpu", b: "par" },
      { a: "par", b: "ml", cross: true },
      { a: "cpp", b: "py", cross: true },
      { a: "py", b: "ml" },
      { a: "ml", b: "nlp" },
      { a: "nlp", b: "el" },
      { a: "ml", b: "cv", cross: true },
      { a: "py", b: "pi", cross: true },
      { a: "cv", b: "edge" },
      { a: "edge", b: "linux" },
      { a: "linux", b: "pi" },
      { a: "edge", b: "mcu", cross: true },
      { a: "pi", b: "emb", cross: true },
      { a: "cpp", b: "emb", cross: true },
      { a: "emb", b: "mcu" },
      { a: "emb", b: "proto" },
      { a: "mcu", b: "proto" },
      { a: "cpp", b: "algo" },
      { a: "cpp", b: "sfml" },
      { a: "py", b: "hash", cross: true },
      { a: "algo", b: "hash", cross: true },
      { a: "py", b: "bot", cross: true }
    ];

    const PROJECTS = {
      "YP-SKY": {
        name: "SkyRoute",
        note: "Aircraft routing in C++ with graph search and priority queues.",
        nodes: ["cpp", "algo"]
      },
      "YP-SDK": {
        name: "Sudoku Solver",
        note: "Backtracking in C++ behind an SFML interface.",
        nodes: ["sfml", "cpp", "algo"]
      },
      "YP-SHA": {
        name: "SHA-1 From Scratch",
        note: "A hash function rebuilt in Python.",
        nodes: ["py", "algo", "hash"]
      },
      "YP-BOT": {
        name: "Class Reminder Bot",
        note: "A Python Discord bot for a class timetable.",
        nodes: ["py", "bot"]
      },
      "YP-IER": {
        name: "Internet Entity Recognition",
        note: "From Python and ML through NLP into entity linking beyond conventional names.",
        nodes: ["py", "ml", "nlp", "el"]
      },
      "YP-GPU": {
        name: "GPU Computing",
        note: "Mapping C / C++ workloads through CUDA onto GPU architecture for parallel execution.",
        nodes: ["cpp", "cuda", "gpu", "par"]
      },
      "YP-EDGE": {
        name: "Edge Vision Systems",
        note: "YOLO on a Raspberry Pi under Linux, signaling a microcontroller.",
        nodes: ["py", "ml", "cv", "edge", "linux", "pi", "mcu"]
      },
      "YP-EMB": {
        name: "Embedded Experiments",
        note: "C / C++ firmware, Raspberry Pi, microcontrollers and communication protocols.",
        nodes: ["cpp", "pi", "emb", "mcu", "proto"]
      }
    };

    const btnById = new Map();
    const adj = new Map();
    for (const id of Object.keys(NODES)) adj.set(id, new Set());
    for (const e of EDGES) { adj.get(e.a).add(e.b); adj.get(e.b).add(e.a); }

    buttons.forEach(b => {
      const id = b.dataset.id;
      const meta = NODES[id];
      const text = b.textContent.trim();
      b.textContent = "";
      const lbl = document.createElement("span");
      lbl.className = "star-lbl";
      lbl.textContent = text;
      b.appendChild(lbl);
      b.dataset.label = text;
      b.setAttribute("aria-label", `${text} — ${b.dataset.note}`);
      if (meta) b.dataset.role = meta.role;
      btnById.set(id, b);
    });

    /* Seeded per-node organic drift & magnetic spring state */
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const nodePhys = {};
    for (const id of Object.keys(NODES)) {
      nodePhys[id] = {
        ox: 0, oy: 0, vx: 0, vy: 0,
        phase: rand() * Math.PI * 2,
        ampX: 2.8 + rand() * 2.4,
        ampY: 2.4 + rand() * 2.2,
        freqX: 0.00046 + rand() * 0.00034,
        freqY: 0.00042 + rand() * 0.00032
      };
    }

    /* Traveling pulses — only along active/hovered/traced connections */
    const pulses = [];
    const spawnPulse = (fromId, toId, speed = 0.013) => {
      if (pulses.length > 20) pulses.shift();
      pulses.push({ from: fromId, to: toId, t: 0, speed });
    };

    /* State */
    const AUTO_DWELL = 5000;
    const cycleOrder = filterBtns.map(b => b.dataset.project).filter(p => p && p !== "all" && PROJECTS[p]);
    let autoPlay = !calm.matches && cycleOrder.length > 0;
    let cycleIdx = -1;
    let autoTimer = null;
    let layoutKey = narrow.matches ? "tall" : "wide";
    let pinnedId = null;
    let hoveredId = null;
    let activeProject = "all";
    let edgeEls = [];
    let hullEl = null;
    let pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, inside: false };
    let visible = true;
    let rafId = null;
    let lastPulse = 0;
    let canvasW = 0, canvasH = 0, dpr = 1;

    const getPos = id => (layoutKey === "tall" ? NODES[id].m : NODES[id].d);
    const getLivePos = id => {
      const [bx, by] = getPos(id);
      const p = nodePhys[id];
      return [bx + p.ox, by + p.oy];
    };

    const convexHull = pts => {
      if (pts.length < 3) return pts;
      const sorted = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hi = [];
      for (const p of sorted) {
        while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
        lo.push(p);
      }
      for (const p of sorted.slice().reverse()) {
        while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop();
        hi.push(p);
      }
      hi.pop(); lo.pop();
      return lo.concat(hi);
    };

    const padPolygon = (pts, pad) => {
      if (pts.length < 2) return pts;
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      return pts.map(([x, y]) => {
        const dx = x - cx, dy = y - cy;
        const len = Math.hypot(dx, dy) || 1;
        return [x + dx / len * pad, y + dy / len * pad];
      });
    };

    const buildMap = () => {
      layoutKey = narrow.matches ? "tall" : "wide";
      const L = LAYOUTS[layoutKey];
      svg.setAttribute("viewBox", `0 0 ${L.w} ${L.h}`);
      svg.textContent = "";

      hullEl = mk("polygon", { class: "sky-hull" });
      svg.appendChild(hullEl);

      const edgesG = mk("g", { class: "sky-edges" });
      edgeEls = EDGES.map(e => {
        const [x1, y1] = getPos(e.a);
        const [x2, y2] = getPos(e.b);
        const line = mk("line", {
          x1, y1, x2, y2,
          class: `sky-edge${e.cross ? " cross" : ""}`,
          "data-a": e.a,
          "data-b": e.b
        });
        edgesG.appendChild(line);
        return line;
      });
      svg.appendChild(edgesG);

      buttons.forEach(b => {
        const [x, y, pos] = getPos(b.dataset.id);
        b.style.setProperty("--x", `${(x / L.w) * 100}%`);
        b.style.setProperty("--y", `${(y / L.h) * 100}%`);
        b.dataset.pos = pos;
      });

      renderState();
      resizeCanvas();
    };

    const jumpToProject = pn => {
      const match = [...document.querySelectorAll("details.proj")].find(d => {
        const pnEl = d.querySelector(".pn");
        return pnEl && pnEl.textContent.includes(pn);
      });
      if (match) {
        for (let p = match.parentElement; p; p = p.parentElement) {
          if (p.tagName === "DETAILS") p.open = true;
        }
        match.open = true;
        match.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "center" });
      }
    };

    const updateReadout = focusId => {
      roLinks.textContent = "";
      if (focusId) {
        const btn = btnById.get(focusId);
        const meta = NODES[focusId];
        const neighbors = [...adj.get(focusId)].sort();
        roTitle.textContent = btn.dataset.label;
        roNote.textContent = btn.dataset.note;

        const lbl = document.createElement("span");
        lbl.className = "readout-lbl";
        lbl.textContent = "Links";
        roLinks.appendChild(lbl);
        neighbors.forEach(nid => {
          const nb = btnById.get(nid);
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "ro-chip";
          chip.textContent = `${nb.dataset.label} →`;
          chip.addEventListener("click", () => {
            stopAuto();
            pinnedId = nid;
            activeProject = "all";
            syncFilterUI();
            renderState();
            burstFrom(nid);
          });
          roLinks.appendChild(chip);
        });

        if (meta.projects.length) {
          const sep = document.createElement("span");
          sep.className = "ro-sep";
          sep.setAttribute("aria-hidden", "true");
          roLinks.appendChild(sep);
          const plbl = document.createElement("span");
          plbl.className = "readout-lbl";
          plbl.textContent = "In";
          roLinks.appendChild(plbl);
          meta.projects.forEach(pn => {
            const pchip = document.createElement("button");
            pchip.type = "button";
            pchip.className = "ro-chip proj";
            pchip.textContent = pn;
            pchip.addEventListener("click", () => {
              stopAuto();
              pinnedId = null;
              activeProject = pn;
              syncFilterUI();
              renderState();
              burstProject(pn);
            });
            roLinks.appendChild(pchip);
          });
        }
        roLinks.hidden = false;
        return;
      }

      if (activeProject !== "all") {
        const proj = PROJECTS[activeProject];
        roTitle.textContent = `${activeProject} · ${proj.name}`;
        roNote.textContent = proj.note;

        proj.nodes.forEach(nid => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "ro-chip";
          chip.textContent = btnById.get(nid).dataset.label;
          chip.addEventListener("click", () => {
            stopAuto();
            pinnedId = nid;
            renderState();
            burstFrom(nid);
          });
          roLinks.appendChild(chip);
        });
        const sep = document.createElement("span");
        sep.className = "ro-sep";
        sep.setAttribute("aria-hidden", "true");
        roLinks.appendChild(sep);
        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "ro-chip proj";
        openBtn.textContent = `Open ${activeProject} in Work ↑`;
        openBtn.addEventListener("click", () => jumpToProject(activeProject));
        roLinks.appendChild(openBtn);
        roLinks.hidden = false;
        return;
      }

      roTitle.textContent = "Pick a technology to trace its connections.";
      roNote.textContent = "Ringed nodes connect multiple parts of the stack.";
      roLinks.hidden = true;
    };

    const syncFilterUI = () => {
      filterBtns.forEach(btn => {
        const on = btn.dataset.project === activeProject;
        btn.classList.toggle("on", on);
        btn.classList.remove("auto");
        if (on && autoPlay && activeProject !== "all" && !hoveredId) {
          void btn.offsetWidth;
          btn.style.setProperty("--dwell", `${AUTO_DWELL}ms`);
          btn.classList.add("auto");
        }
        btn.setAttribute("aria-pressed", String(on));
      });
    };

    const stopAuto = () => {
      if (!autoPlay) return;
      autoPlay = false;
      clearTimeout(autoTimer);
      autoTimer = null;
      syncFilterUI();
    };

    const stepAuto = () => {
      if (!autoPlay || !visible || calm.matches) return;
      if (hoveredId || pinnedId) {
        autoTimer = setTimeout(stepAuto, 700);
        return;
      }
      cycleIdx = (cycleIdx + 1) % cycleOrder.length;
      activeProject = cycleOrder[cycleIdx];
      syncFilterUI();
      renderState();
      burstProject(activeProject);
      autoTimer = setTimeout(stepAuto, AUTO_DWELL);
    };

    const startAuto = () => {
      if (!autoPlay || !visible || calm.matches || autoTimer) return;
      autoTimer = setTimeout(stepAuto, cycleIdx < 0 ? 750 : AUTO_DWELL);
    };

    const burstFrom = id => {
      if (calm.matches) return;
      adj.get(id).forEach(nb => spawnPulse(id, nb, 0.016));
    };

    const burstProject = pn => {
      if (calm.matches) return;
      const set = new Set(PROJECTS[pn].nodes);
      EDGES.forEach(e => {
        if (set.has(e.a) && set.has(e.b)) spawnPulse(e.a, e.b, 0.012 + Math.random() * 0.004);
      });
    };

    const renderState = () => {
      const focusId = hoveredId || pinnedId;
      const proj = activeProject !== "all" ? PROJECTS[activeProject] : null;
      const projSet = proj ? new Set(proj.nodes) : null;

      sky.classList.toggle("lit", !!(focusId || projSet));

      buttons.forEach(b => {
        const id = b.dataset.id;
        b.classList.remove("on", "near", "trace");
        if (focusId) {
          if (id === focusId) b.classList.add("on");
          else if (adj.get(focusId).has(id)) b.classList.add("near");
        } else if (projSet && projSet.has(id)) {
          b.classList.add("trace");
        }
      });

      edgeEls.forEach(line => {
        const { a, b } = line.dataset;
        line.classList.remove("on", "near", "trace");
        if (focusId) {
          if (a === focusId || b === focusId) line.classList.add("on");
          else if (adj.get(focusId).has(a) && adj.get(focusId).has(b)) line.classList.add("near");
        } else if (projSet && projSet.has(a) && projSet.has(b)) {
          line.classList.add("trace");
        }
      });

      if (hullEl) {
        if (!focusId && projSet && projSet.size >= 3) {
          const pts = padPolygon(convexHull([...projSet].map(id => getLivePos(id))), 28);
          hullEl.setAttribute("points", pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "));
          hullEl.classList.add("on");
        } else {
          hullEl.classList.remove("on");
        }
      }

      updateReadout(focusId);
    };

    /* Step organic drift + spring-damped magnetic pull toward cursor */
    const stepNodes = (now, L) => {
      if (calm.matches || canvasW === 0 || canvasH === 0) {
        for (const id of Object.keys(nodePhys)) {
          const p = nodePhys[id];
          p.ox = 0; p.oy = 0; p.vx = 0; p.vy = 0;
          const b = btnById.get(id);
          if (b) { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); }
        }
        return;
      }

      const scaleX = canvasW / L.w;
      const scaleY = canvasH / L.h;
      const driftScale = layoutKey === "tall" ? 0.65 : 1;
      const magRadius = layoutKey === "tall" ? 100 : 155;
      const maxPull = layoutKey === "tall" ? 13 : 21;
      const curX = pointer.x * L.w;
      const curY = pointer.y * L.h;

      for (const id of Object.keys(NODES)) {
        const [bx, by] = getPos(id);
        const p = nodePhys[id];

        let tx = Math.sin(now * p.freqX + p.phase) * p.ampX * driftScale
          + Math.cos(now * p.freqY * 0.63 + p.phase * 1.4) * p.ampX * 0.35 * driftScale;
        let ty = Math.cos(now * p.freqY + p.phase * 1.1) * p.ampY * driftScale
          + Math.sin(now * p.freqX * 0.57 + p.phase) * p.ampY * 0.35 * driftScale;

        if (pointer.inside) {
          const dx = curX - bx;
          const dy = curY - by;
          const dist = Math.hypot(dx, dy);
          if (dist < magRadius && dist > 0.001) {
            const norm = 1 - dist / magRadius;
            const strength = norm * norm * (3 - 2 * norm);
            const pull = Math.min(maxPull * strength, dist * 0.36);
            tx += (dx / dist) * pull;
            ty += (dy / dist) * pull;
          }
        }

        p.vx = (p.vx + (tx - p.ox) * 0.13) * 0.78;
        p.vy = (p.vy + (ty - p.oy) * 0.13) * 0.78;
        p.ox += p.vx;
        p.oy += p.vy;

        const b = btnById.get(id);
        if (b) {
          b.style.setProperty("--mx", `${(p.ox * scaleX).toFixed(2)}px`);
          b.style.setProperty("--my", `${(p.oy * scaleY).toFixed(2)}px`);
        }
      }

      edgeEls.forEach(line => {
        const [x1, y1] = getLivePos(line.dataset.a);
        const [x2, y2] = getLivePos(line.dataset.b);
        line.setAttribute("x1", x1.toFixed(2));
        line.setAttribute("y1", y1.toFixed(2));
        line.setAttribute("x2", x2.toFixed(2));
        line.setAttribute("y2", y2.toFixed(2));
      });

      if (hullEl && hullEl.classList.contains("on") && activeProject !== "all" && !(hoveredId || pinnedId)) {
        const pts = padPolygon(convexHull(PROJECTS[activeProject].nodes.map(id => getLivePos(id))), 28);
        hullEl.setAttribute("points", pts.map(pt => `${pt[0].toFixed(1)},${pt[1].toFixed(1)}`).join(" "));
      }
    };

    const resizeCanvas = () => {
      if (!canvas || !ctx) return;
      const rect = sky.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasW = rect.width;
      canvasH = rect.height;
      canvas.width = Math.max(1, Math.round(canvasW * dpr));
      canvas.height = Math.max(1, Math.round(canvasH * dpr));
      drawCanvas(performance.now());
    };

    const drawCanvas = now => {
      if (!ctx || canvasW === 0 || canvasH === 0) return;
      const L = LAYOUTS[layoutKey];
      const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#121211";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasW, canvasH);

      pointer.x += (pointer.tx - pointer.x) * 0.14;
      pointer.y += (pointer.ty - pointer.y) * 0.14;

      stepNodes(now, L);

      if (calm.matches) return;

      /* Subtle pulses ONLY when hovering, pinning or tracing a project */
      const focusId = hoveredId || pinnedId;
      if (focusId && now - lastPulse > 1400) {
        lastPulse = now;
        const nbs = [...adj.get(focusId)];
        if (nbs.length) spawnPulse(focusId, nbs[Math.floor(Math.random() * nbs.length)], 0.013);
      } else if (!focusId && activeProject !== "all" && now - lastPulse > 950) {
        lastPulse = now;
        const set = new Set(PROJECTS[activeProject].nodes);
        const candidates = EDGES.filter(e => set.has(e.a) && set.has(e.b));
        if (candidates.length) {
          const e = candidates[Math.floor(Math.random() * candidates.length)];
          if (Math.random() > 0.5) spawnPulse(e.a, e.b, 0.011);
          else spawnPulse(e.b, e.a, 0.011);
        }
      }

      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.t += p.speed;
        if (p.t >= 1) { pulses.splice(i, 1); continue; }
        const [ax, ay] = getLivePos(p.from);
        const [bx, by] = getLivePos(p.to);
        const x = (ax + (bx - ax) * p.t) / L.w * canvasW;
        const y = (ay + (by - ay) * p.t) / L.h * canvasH;
        const tx = (ax + (bx - ax) * Math.max(0, p.t - 0.12)) / L.w * canvasW;
        const ty = (ay + (by - ay) * Math.max(0, p.t - 0.12)) / L.h * canvasH;
        const alpha = Math.sin(p.t * Math.PI);

        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.9;
        ctx.globalAlpha = alpha * 0.6;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const tick = now => {
      if (!visible || calm.matches) { rafId = null; return; }
      drawCanvas(now);
      rafId = requestAnimationFrame(tick);
    };
    const ensureLoop = () => {
      if (!visible || calm.matches || rafId !== null || !ctx) return;
      rafId = requestAnimationFrame(tick);
    };

    buttons.forEach(b => {
      const id = b.dataset.id;
      b.addEventListener("pointerenter", e => {
        if (e.pointerType !== "mouse") return;
        hoveredId = id;
        renderState();
        burstFrom(id);
      });
      b.addEventListener("pointerleave", e => {
        if (e.pointerType !== "mouse") return;
        hoveredId = null;
        renderState();
      });
      b.addEventListener("focus", () => {
        hoveredId = id;
        renderState();
      });
      b.addEventListener("blur", () => {
        if (hoveredId === id) { hoveredId = null; renderState(); }
      });
      b.addEventListener("click", e => {
        e.stopPropagation();
        stopAuto();
        pinnedId = pinnedId === id ? null : id;
        if (pinnedId) {
          activeProject = "all";
          syncFilterUI();
          burstFrom(pinnedId);
        }
        renderState();
      });
    });

    filterBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        stopAuto();
        const pn = btn.dataset.project;
        activeProject = pn;
        pinnedId = null;
        hoveredId = null;
        syncFilterUI();
        renderState();
        if (pn !== "all") burstProject(pn);
      });
    });

    sky.addEventListener("pointermove", e => {
      const rect = sky.getBoundingClientRect();
      pointer.tx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      pointer.ty = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      pointer.inside = true;
    });
    sky.addEventListener("pointerleave", () => {
      pointer.inside = false;
      pointer.tx = 0.5;
      pointer.ty = 0.5;
    });
    sky.addEventListener("click", e => {
      if (e.target === sky) {
        pinnedId = null;
        hoveredId = null;
        renderState();
      }
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && (pinnedId || hoveredId || activeProject !== "all")) {
        stopAuto();
        pinnedId = null;
        hoveredId = null;
        activeProject = "all";
        syncFilterUI();
        renderState();
      }
    });

    const themeToggle = document.getElementById("theme");
    if (themeToggle) themeToggle.addEventListener("change", () => requestAnimationFrame(() => drawCanvas(performance.now())));

    if ("ResizeObserver" in window) {
      new ResizeObserver(() => resizeCanvas()).observe(sky);
    } else {
      addEventListener("resize", resizeCanvas);
    }
    narrow.addEventListener("change", buildMap);
    calm.addEventListener("change", () => {
      if (calm.matches) {
        stopAuto();
        drawCanvas(performance.now());
      } else {
        ensureLoop();
      }
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible) {
          ensureLoop();
          startAuto();
        } else if (autoTimer) {
          clearTimeout(autoTimer);
          autoTimer = null;
        }
      }, { rootMargin: "120px" }).observe(sky);
    }

    buildMap();
    ensureLoop();
    startAuto();
  }

  /* Printing a datasheet should include everything */
  let closed = [];
  addEventListener("beforeprint", () => {
    closed = [...document.querySelectorAll("details:not([open])")];
    closed.forEach(d => d.open = true);
  });
  addEventListener("afterprint", () => closed.forEach(d => d.open = false));
})();
