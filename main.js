(() => {
  "use strict";

  /* Research panel: show the number of the phase in progress */
  const phases = [...document.querySelectorAll(".phases li")];
  const current = phases.findIndex(li => li.dataset.state === "now");
  const counter = document.getElementById("phase-no");
  if (counter && current >= 0) counter.textContent = String(current + 1).padStart(2, "0");

  /* Technical constellation: drafting-plate star chart + signal pulses */
  const sky = document.querySelector(".sky");
  if (sky) {
    const svg = sky.querySelector(".sky-map");
    const canvas = sky.querySelector(".sky-field");
    const ctx = canvas && canvas.getContext("2d");
    const buttons = [...sky.querySelectorAll("button.star")];
    const filterBtns = [...document.querySelectorAll(".sky-filter")];
    const coordsEl = document.getElementById("sky-coords");
    const roCode = document.getElementById("ro-code");
    const roPos = document.getElementById("ro-pos");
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
      wide: {
        w: 1000, h: 540,
        hub: [452, 254],
        radii: [130, 255, 390],
        sectors: [
          { id: "gpu", label: "I · GPU / PARALLEL", x: 56, y: 42 },
          { id: "ai", label: "II · ML / IERR", x: 822, y: 42 },
          { id: "edge", label: "III · EDGE / VISION", x: 512, y: 500 },
          { id: "emb", label: "IV · EMBEDDED / HW", x: 40, y: 524 }
        ]
      },
      tall: {
        w: 420, h: 740,
        hub: [146, 314],
        radii: [105, 195, 290],
        sectors: [
          { id: "gpu", label: "I · GPU", x: 24, y: 34 },
          { id: "ai", label: "II · ML / IERR", x: 292, y: 196 },
          { id: "edge", label: "III · EDGE", x: 24, y: 470 },
          { id: "emb", label: "IV · HW", x: 332, y: 716 }
        ]
      }
    };

    const NODES = {
      cpp:   { code: "ST-01", sector: "gpu",  role: "hub",      projects: ["YP-GPU", "YP-EMB"], d: [115, 222, "top"],    m: [90, 212, "top"] },
      cuda:  { code: "ST-02", sector: "gpu",  role: "std",      projects: ["YP-GPU"],           d: [228, 114, "top"],    m: [120, 96, "top"] },
      gpu:   { code: "ST-03", sector: "gpu",  role: "std",      projects: ["YP-GPU"],           d: [378, 82, "top"],     m: [280, 74, "top"] },
      par:   { code: "ST-04", sector: "gpu",  role: "std",      projects: ["YP-GPU"],           d: [525, 128, "top"],    m: [336, 152, "top"] },
      py:    { code: "ST-05", sector: "ai",   role: "hub",      projects: ["YP-IER", "YP-EDGE"],d: [452, 254, "top"],    m: [146, 314, "top"] },
      ml:    { code: "ST-06", sector: "ai",   role: "hub",      projects: ["YP-IER", "YP-EDGE"],d: [622, 204, "top"],    m: [248, 252, "top"] },
      nlp:   { code: "ST-07", sector: "ai",   role: "std",      projects: ["YP-IER"],           d: [778, 132, "top"],    m: [338, 304, "bottom"] },
      el:    { code: "ST-08", sector: "ai",   role: "research", projects: ["YP-IER"],           d: [898, 198, "bottom"], m: [336, 408, "bottom"] },
      cv:    { code: "ST-09", sector: "edge", role: "std",      projects: ["YP-EDGE"],          d: [760, 324, "bottom"], m: [262, 468, "bottom"] },
      edge:  { code: "ST-10", sector: "edge", role: "hub",      projects: ["YP-EDGE"],          d: [614, 392, "bottom"], m: [256, 566, "bottom"] },
      linux: { code: "ST-11", sector: "edge", role: "std",      projects: ["YP-EDGE"],          d: [468, 376, "top"],    m: [164, 480, "top"] },
      pi:    { code: "ST-12", sector: "edge", role: "hub",      projects: ["YP-EDGE", "YP-EMB"],d: [356, 328, "top"],    m: [96, 406, "top"] },
      emb:   { code: "ST-13", sector: "emb",  role: "hub",      projects: ["YP-EMB"],           d: [186, 362, "left"],   m: [96, 566, "top"] },
      mcu:   { code: "ST-14", sector: "emb",  role: "hw",       projects: ["YP-EDGE", "YP-EMB"],d: [284, 472, "bottom"], m: [212, 668, "bottom"] },
      proto: { code: "ST-15", sector: "emb",  role: "hw",       projects: ["YP-EMB"],           d: [108, 464, "bottom"], m: [88, 678, "bottom"] }
    };

    const EDGES = [
      { a: "cpp",   b: "cuda" },
      { a: "cuda",  b: "gpu" },
      { a: "gpu",   b: "par" },
      { a: "par",   b: "ml",    cross: true },
      { a: "cpp",   b: "py",    cross: true },
      { a: "py",    b: "ml" },
      { a: "ml",    b: "nlp" },
      { a: "nlp",   b: "el" },
      { a: "ml",    b: "cv",    cross: true },
      { a: "py",    b: "pi",    cross: true },
      { a: "cv",    b: "edge" },
      { a: "edge",  b: "linux" },
      { a: "linux", b: "pi" },
      { a: "edge",  b: "mcu",   cross: true },
      { a: "pi",    b: "emb",   cross: true },
      { a: "cpp",   b: "emb",   cross: true },
      { a: "emb",   b: "mcu" },
      { a: "emb",   b: "proto" },
      { a: "mcu",   b: "proto" }
    ];

    const PROJECTS = {
      "YP-IER": {
        name: "Internet Entity Recognition",
        note: "Active research trace from Python and ML through NLP into entity linking beyond conventional names.",
        sector: "ai",
        nodes: ["py", "ml", "nlp", "el"]
      },
      "YP-GPU": {
        name: "GPU Computing",
        note: "Kernel-up learning trace: mapping C / C++ workloads through CUDA onto GPU architecture for parallel execution.",
        sector: "gpu",
        nodes: ["cpp", "cuda", "gpu", "par"]
      },
      "YP-EDGE": {
        name: "Edge Vision Systems",
        note: "Distributed camera pipeline running YOLO on a Raspberry Pi under Linux, then signaling a microcontroller.",
        sector: "edge",
        nodes: ["py", "ml", "cv", "edge", "linux", "pi", "mcu"]
      },
      "YP-EMB": {
        name: "Embedded Experiments",
        note: "Hardware-facing stack linking C / C++ firmware, Raspberry Pi, microcontrollers and communication protocols.",
        sector: "emb",
        nodes: ["cpp", "pi", "emb", "mcu", "proto"]
      }
    };

    const btnById = new Map();
    const adj = new Map();
    for (const id of Object.keys(NODES)) adj.set(id, new Set());
    for (const e of EDGES) { adj.get(e.a).add(e.b); adj.get(e.b).add(e.a); }

    /* Wrap each button label so the dot stays centered while text floats cleanly */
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

    /* Seeded ambient field stars (fixed across resizes) */
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const fieldStars = Array.from({ length: 88 }, () => ({
      x: rand(),
      y: rand(),
      r: 0.55 + rand() * 1.15,
      a: 0.12 + rand() * 0.34,
      p: 0.3 + rand() * 1.2, // parallax depth
      tw: rand() * Math.PI * 2
    }));

    /* Per-node gentle drift & magnetic spring state */
    const nodePhys = {};
    for (const id of Object.keys(NODES)) {
      nodePhys[id] = {
        ox: 0, oy: 0, vx: 0, vy: 0,
        phase: rand() * Math.PI * 2,
        ampX: 3.0 + rand() * 2.8,
        ampY: 2.6 + rand() * 2.6,
        freqX: 0.00048 + rand() * 0.00038,
        freqY: 0.00044 + rand() * 0.00036
      };
    }

    /* Traveling signal pulses along constellation edges */
    const pulses = [];
    const spawnPulse = (fromId, toId, strong = false, speed = 0.009) => {
      if (pulses.length > 26) pulses.shift();
      pulses.push({ from: fromId, to: toId, t: 0, speed, strong });
    };

    /* State */
    let layoutKey = narrow.matches ? "tall" : "wide";
    let pinnedId = null;
    let hoveredId = null;
    let activeProject = "all";
    let edgeEls = [];
    let sectorEls = new Map();
    let hullEl = null;
    let pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, inside: false };
    let visible = true;
    let rafId = null;
    let lastAmbient = 0;
    let lastFocusPulse = 0;
    let canvasW = 0, canvasH = 0, dpr = 1;

    const getPos = id => {
      const m = NODES[id];
      return layoutKey === "tall" ? m.m : m.d;
    };

    const getLivePos = id => {
      const [bx, by] = getPos(id);
      const p = nodePhys[id];
      return [bx + p.ox, by + p.oy];
    };

    /* Simple convex hull for subtle project cluster envelope */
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

      /* 1. Hairline drafting grid & orbital range arcs */
      const grid = mk("g", { class: "sky-grid" });
      const step = layoutKey === "tall" ? 70 : 100;
      for (let x = step; x < L.w; x += step) {
        grid.appendChild(mk("line", { x1: x, y1: 0, x2: x, y2: L.h }));
        grid.appendChild(mk("line", { x1: x, y1: 0, x2: x, y2: 7, class: "sky-tick" }));
        grid.appendChild(mk("line", { x1: x, y1: L.h - 7, x2: x, y2: L.h, class: "sky-tick" }));
      }
      for (let y = step; y < L.h; y += step) {
        grid.appendChild(mk("line", { x1: 0, y1: y, x2: L.w, y2: y }));
        grid.appendChild(mk("line", { x1: 0, y1: y, x2: 7, y2: y, class: "sky-tick" }));
        grid.appendChild(mk("line", { x1: L.w - 7, y1: y, x2: L.w, y2: y, class: "sky-tick" }));
      }
      L.radii.forEach(r => {
        grid.appendChild(mk("circle", { cx: L.hub[0], cy: L.hub[1], r, class: "sky-arc" }));
      });
      svg.appendChild(grid);

      /* 2. Soft hull polygon for active project trace */
      hullEl = mk("polygon", { class: "sky-hull" });
      svg.appendChild(hullEl);

      /* 3. Sector designations */
      sectorEls = new Map();
      L.sectors.forEach(s => {
        const t = mk("text", { x: s.x, y: s.y, class: "sky-sector" });
        t.textContent = s.label;
        svg.appendChild(t);
        sectorEls.set(s.id, t);
      });

      /* 4. Constellation edges locked to exact node centers */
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

      /* 5. Position star buttons cleanly at matching percentages */
      buttons.forEach(b => {
        const [x, y, pos] = getPos(b.dataset.id);
        b.style.setProperty("--x", `${(x / L.w) * 100}%`);
        b.style.setProperty("--y", `${(y / L.h) * 100}%`);
        b.dataset.pos = pos;
      });

      renderState();
      resizeCanvas();
    };

    const coordLabel = id => {
      const [x, y] = NODES[id].d;
      const ra = String(Math.round((x / 1000) * 360)).padStart(3, "0");
      const dec = String(Math.round(((540 - y) / 540) * 90)).padStart(2, "0");
      return `RA ${ra}° · DEC +${dec}°`;
    };

    const jumpToProject = pn => {
      const details = [...document.querySelectorAll("details.proj")];
      const match = details.find(d => {
        const pnEl = d.querySelector(".pn");
        return pnEl && pnEl.textContent.includes(pn);
      });
      if (match) {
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
        roCode.textContent = `${meta.code} · ${meta.sector.toUpperCase()} CLUSTER · ${neighbors.length} ${neighbors.length === 1 ? "LINK" : "LINKS"}`;
        roPos.textContent = coordLabel(focusId);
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
        if (coordsEl) coordsEl.textContent = `${meta.code} · ${coordLabel(focusId)}`;
        return;
      }

      if (activeProject !== "all") {
        const proj = PROJECTS[activeProject];
        roCode.textContent = `TRACE · ${activeProject}`;
        roPos.textContent = `${proj.nodes.length} NODES IN SUBGRAPH`;
        roTitle.textContent = proj.name;
        roNote.textContent = proj.note;

        const lbl = document.createElement("span");
        lbl.className = "readout-lbl";
        lbl.textContent = "Stars";
        roLinks.appendChild(lbl);
        proj.nodes.forEach(nid => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "ro-chip";
          chip.textContent = btnById.get(nid).dataset.label;
          chip.addEventListener("click", () => {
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
        if (coordsEl) coordsEl.textContent = `TRACE · ${activeProject} · ${proj.nodes.length} STARS`;
        return;
      }

      roCode.textContent = "MAP OVERVIEW";
      roPos.textContent = "FOUR CLUSTERS · 15 NODES";
      roTitle.textContent = "Pick a star to trace its connections.";
      roNote.textContent = "Larger ringed nodes are primary bridges across the stack. Filter by a part number above to isolate a project trace.";
      roLinks.hidden = true;
      if (coordsEl) coordsEl.textContent = `${buttons.length} STARS · ${EDGES.length} LINKS`;
    };

    const syncFilterUI = () => {
      filterBtns.forEach(btn => {
        const on = btn.dataset.project === activeProject;
        btn.classList.toggle("on", on);
        btn.setAttribute("aria-pressed", String(on));
      });
    };

    const burstFrom = id => {
      if (calm.matches) return;
      adj.get(id).forEach(nb => spawnPulse(id, nb, true, 0.016));
    };

    const burstProject = pn => {
      if (calm.matches) return;
      const set = new Set(PROJECTS[pn].nodes);
      EDGES.forEach(e => {
        if (set.has(e.a) && set.has(e.b)) spawnPulse(e.a, e.b, true, 0.012 + Math.random() * 0.004);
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

      const activeSectors = new Set();
      if (focusId) activeSectors.add(NODES[focusId].sector);
      else if (proj) activeSectors.add(proj.sector);
      sectorEls.forEach((el, sid) => el.classList.toggle("on", activeSectors.has(sid)));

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

    /* Step organic drift + spring-damped magnetic attraction toward cursor */
    const stepNodes = (now, L) => {
      if (calm.matches || canvasW === 0 || canvasH === 0) {
        for (const id of Object.keys(nodePhys)) {
          const p = nodePhys[id];
          p.ox = 0; p.oy = 0; p.vx = 0; p.vy = 0;
          const b = btnById.get(id);
          if (b) { b.style.setProperty("--mx", "0px"); b.style.setProperty("--my", "0px"); }
        }
        return [];
      }

      const scaleX = canvasW / L.w;
      const scaleY = canvasH / L.h;
      const driftScale = layoutKey === "tall" ? 0.65 : 1;
      const magRadius = layoutKey === "tall" ? 100 : 155;
      const maxPull = layoutKey === "tall" ? 13 : 21;
      const curX = pointer.x * L.w;
      const curY = pointer.y * L.h;
      const tethers = [];

      for (const id of Object.keys(NODES)) {
        const [bx, by] = getPos(id);
        const p = nodePhys[id];

        // calm orbital breathing
        let tx = Math.sin(now * p.freqX + p.phase) * p.ampX * driftScale
               + Math.cos(now * p.freqY * 0.63 + p.phase * 1.4) * p.ampX * 0.35 * driftScale;
        let ty = Math.cos(now * p.freqY + p.phase * 1.1) * p.ampY * driftScale
               + Math.sin(now * p.freqX * 0.57 + p.phase) * p.ampY * 0.35 * driftScale;

        // magnetic pull toward the cursor — reaches out and tries to latch on
        if (pointer.inside) {
          const dx = curX - bx;
          const dy = curY - by;
          const dist = Math.hypot(dx, dy);
          if (dist < magRadius && dist > 0.001) {
            const norm = 1 - dist / magRadius;
            // smooth bell-like pull so it reaches eagerly then settles softly right under the cursor
            const strength = norm * norm * (3 - 2 * norm);
            const pull = Math.min(maxPull * strength, dist * 0.36);
            tx += (dx / dist) * pull;
            ty += (dy / dist) * pull;
            if (norm > 0.14) tethers.push({ id, norm, dist });
          }
        }

        // spring + damping integration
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

      // keep SVG lines attached to the moving star centers
      edgeEls.forEach(line => {
        const [x1, y1] = getLivePos(line.dataset.a);
        const [x2, y2] = getLivePos(line.dataset.b);
        line.setAttribute("x1", x1.toFixed(2));
        line.setAttribute("y1", y1.toFixed(2));
        line.setAttribute("x2", x2.toFixed(2));
        line.setAttribute("y2", y2.toFixed(2));
      });

      // keep project hull envelope moving with its stars
      if (hullEl && hullEl.classList.contains("on") && activeProject !== "all" && !(hoveredId || pinnedId)) {
        const pts = padPolygon(convexHull(PROJECTS[activeProject].nodes.map(id => getLivePos(id))), 28);
        hullEl.setAttribute("points", pts.map(pt => `${pt[0].toFixed(1)},${pt[1].toFixed(1)}`).join(" "));
      }

      return tethers;
    };

    /* Canvas star-field + signal pulse renderer (strictly monochrome ink) */
    const getThemeColors = () => {
      const cs = getComputedStyle(document.documentElement);
      return {
        ink: cs.getPropertyValue("--ink").trim() || "#121211"
      };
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
      const { ink } = getThemeColors();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasW, canvasH);

      /* Smooth cursor parallax */
      pointer.x += (pointer.tx - pointer.x) * 0.14;
      pointer.y += (pointer.ty - pointer.y) * 0.14;
      const px = calm.matches ? 0 : (pointer.x - 0.5) * 14;
      const py = calm.matches ? 0 : (pointer.y - 0.5) * 10;

      /* Step organic node motion + magnetic latch */
      const tethers = stepNodes(now, L);

      /* Ambient field stars */
      ctx.fillStyle = ink;
      for (const s of fieldStars) {
        const sx = ((s.x * canvasW - px * s.p) % canvasW + canvasW) % canvasW;
        const sy = ((s.y * canvasH - py * s.p) % canvasH + canvasH) % canvasH;
        const tw = calm.matches ? 1 : 0.78 + 0.22 * Math.sin(now * 0.0012 + s.tw);
        ctx.globalAlpha = s.a * tw;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (calm.matches) return;

      /* Faint magnetic tether lines showing nearby nodes reaching for the cursor */
      if (pointer.inside && tethers.length) {
        const cx = pointer.x * canvasW;
        const cy = pointer.y * canvasH;
        tethers.sort((a, b) => b.norm - a.norm);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
        for (const t of tethers.slice(0, 2)) {
          const [lx, ly] = getLivePos(t.id);
          ctx.globalAlpha = Math.min(0.42, t.norm * 0.55);
          ctx.beginPath();
          ctx.moveTo(lx / L.w * canvasW, ly / L.h * canvasH);
          ctx.lineTo(cx, cy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      /* Gentle pointer reticle in open sky */
      if (pointer.inside && !hoveredId) {
        const cx = pointer.x * canvasW;
        const cy = pointer.y * canvasH;
        ctx.strokeStyle = ink;
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy);
        ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      /* Spawn calm ambient or focused signal pulses */
      const focusId = hoveredId || pinnedId;
      if (focusId && now - lastFocusPulse > 1400) {
        lastFocusPulse = now;
        const nbs = [...adj.get(focusId)];
        if (nbs.length) spawnPulse(focusId, nbs[Math.floor(Math.random() * nbs.length)], true, 0.013);
      } else if (!focusId && activeProject !== "all" && now - lastAmbient > 850) {
        lastAmbient = now;
        const set = new Set(PROJECTS[activeProject].nodes);
        const candidates = EDGES.filter(e => set.has(e.a) && set.has(e.b));
        if (candidates.length) {
          const e = candidates[Math.floor(Math.random() * candidates.length)];
          if (Math.random() > 0.5) spawnPulse(e.a, e.b, true, 0.011);
          else spawnPulse(e.b, e.a, true, 0.011);
        }
      } else if (!focusId && activeProject === "all" && now - lastAmbient > 1250) {
        lastAmbient = now;
        const e = EDGES[Math.floor(Math.random() * EDGES.length)];
        if (Math.random() > 0.5) spawnPulse(e.a, e.b, false, 0.0085);
        else spawnPulse(e.b, e.a, false, 0.0085);
      }

      /* Draw traveling light dots locked to live star positions */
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
        ctx.lineWidth = p.strong ? 2 : 1.3;
        ctx.globalAlpha = alpha * (p.strong ? 0.65 : 0.35);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.globalAlpha = alpha * (p.strong ? 0.95 : 0.55);
        ctx.beginPath();
        ctx.arc(x, y, p.strong ? 2.6 : 1.8, 0, Math.PI * 2);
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

    /* Events */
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
      if (!hoveredId && !pinnedId && activeProject === "all" && coordsEl && !narrow.matches) {
        const ra = String(Math.round(pointer.tx * 360)).padStart(3, "0");
        const dec = String(Math.round((1 - pointer.ty) * 90)).padStart(2, "0");
        coordsEl.textContent = `CURSOR · RA ${ra}° · DEC +${dec}°`;
      }
    });
    sky.addEventListener("pointerleave", () => {
      pointer.inside = false;
      pointer.tx = 0.5;
      pointer.ty = 0.5;
      if (!hoveredId && !pinnedId && activeProject === "all" && coordsEl) {
        coordsEl.textContent = `${buttons.length} STARS · ${EDGES.length} LINKS`;
      }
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
        pinnedId = null;
        hoveredId = null;
        activeProject = "all";
        syncFilterUI();
        renderState();
      }
    });

    /* Theme switch redraws canvas immediately */
    const themeToggle = document.getElementById("theme");
    if (themeToggle) themeToggle.addEventListener("change", () => requestAnimationFrame(() => drawCanvas(performance.now())));

    if ("ResizeObserver" in window) {
      new ResizeObserver(() => resizeCanvas()).observe(sky);
    } else {
      addEventListener("resize", resizeCanvas);
    }
    narrow.addEventListener("change", buildMap);
    calm.addEventListener("change", () => {
      if (calm.matches) drawCanvas(performance.now());
      else ensureLoop();
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible) ensureLoop();
      }, { rootMargin: "120px" }).observe(sky);
    }

    buildMap();
    ensureLoop();
  }

  /* Printing a datasheet should include everything */
  let closed = [];
  addEventListener("beforeprint", () => {
    closed = [...document.querySelectorAll("details:not([open])")];
    closed.forEach(d => d.open = true);
  });
  addEventListener("afterprint", () => closed.forEach(d => d.open = false));
})();
