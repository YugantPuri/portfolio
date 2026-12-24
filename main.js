(() => {
  "use strict";

  /* Research panel: show the number of the phase in progress */
  const phases = [...document.querySelectorAll(".phases li")];
  const current = phases.findIndex(li => li.dataset.state === "now");
  const counter = document.getElementById("phase-no");
  if (counter && current >= 0) counter.textContent = String(current + 1).padStart(2, "0");

  /* Constellation: light up a technology and its direct neighbours */
  const sky = document.querySelector(".sky");
  if (sky) {
    const buttons = [...sky.querySelectorAll("button")];
    const lines = [...sky.querySelectorAll("line")];
    const readout = document.querySelector(".readout");
    const idle = readout.textContent;
    let pinned = null;

    const show = button => {
      const id = button && button.dataset.id;
      const near = new Set();
      lines.forEach(l => {
        const { a, b } = l.dataset;
        const on = a === id || b === id;
        l.classList.toggle("on", on);
        if (on) near.add(a === id ? b : a);
      });
      sky.classList.toggle("lit", !!button);
      buttons.forEach(x => {
        x.classList.toggle("on", x === button);
        x.classList.toggle("near", near.has(x.dataset.id));
      });
      const names = buttons.filter(x => near.has(x.dataset.id)).map(x => x.textContent);
      readout.textContent = button
        ? `${button.textContent}: ${button.dataset.note} Connects to ${names.join(", ")}.`
        : idle;
    };

    buttons.forEach(b => {
      b.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") show(b); });
      b.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") show(pinned); });
      b.addEventListener("focus", () => show(b));
      b.addEventListener("click", () => { pinned = b; show(b); });
    });
    document.addEventListener("click", e => { if (!sky.contains(e.target)) { pinned = null; show(null); } });
    document.addEventListener("keydown", e => { if (e.key === "Escape") { pinned = null; show(null); } });
  }

  /* Printing a datasheet should include everything */
  let closed = [];
  addEventListener("beforeprint", () => {
    closed = [...document.querySelectorAll("details:not([open])")];
    closed.forEach(d => d.open = true);
  });
  addEventListener("afterprint", () => closed.forEach(d => d.open = false));
})();
