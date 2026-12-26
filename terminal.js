/* Mini command terminal in the hero, opened from a button. A navigation aid, not a shell: input is only
   ever compared with the command names below and printed back as plain text.
   It reuses the page's own links and theme checkbox. */
(() => {
  "use strict";

  const root = document.querySelector(".term");
  const opener = document.querySelector(".term-btn");
  if (!root || !opener) return;
  const hero = root.closest(".hero");
  const closer = root.querySelector(".term-close");
  const out = root.querySelector(".term-out");
  const input = root.querySelector(".term-input");
  const events = new AbortController();
  const listen = (el, type, fn) => el.addEventListener(type, fn, { signal: events.signal });
  const touch = matchMedia("(pointer: coarse)");

  const history = [];
  let at = 0, draft = "", listedFor = null;

  function print(text, className) {
    const line = document.createElement("div");
    line.className = className ? "term-line " + className : "term-line";
    line.textContent = text;
    out.append(line);
    while (out.childElementCount > 200) out.firstElementChild.remove();
    return line;
  }

  // Follow the site's own navigation: click the nav link for the section
  function go(id, label) {
    if (!document.getElementById(id)) return print(`There is no ${label} section on this site yet.`);
    print(`Opening ${label}.`);
    input.blur();   // hand the keyboard back to the page (and close a phone keyboard)
    const link = document.querySelector(`.nav a[href="#${id}"]`);
    if (link) link.click();
    else location.hash = id;
  }

  // The URL lives in the Contact links only; nothing is duplicated here
  function open(host, label) {
    const link = document.querySelector(`.links a[href*="${host}"]`);
    if (!link) return print(`No ${label} link is set up yet.`);
    print(`Opening ${label} in a new tab.`);
    if (touch.matches) input.blur();
    link.click();
  }

  function showHelp() {
    Object.entries(commands).forEach(([name, [text]]) => print(name.padEnd(10) + text));
  }

  const commands = {
    help: ["List commands", showHelp],
    work: ["Go to Work", () => go("work", "Work")],
    research: ["Go to Lab", () => go("research", "Research")],
    stack: ["Go to Stack", () => go("stack", "Stack")],
    about: ["Go to About", () => go("about", "About")],
    contact: ["Go to Contact", () => go("contact", "Contact")],
    github: ["Open GitHub", () => open("github.com", "GitHub")],
    linkedin: ["Open LinkedIn", () => open("linkedin.com", "LinkedIn")],
    theme: ["Switch light / dark", () => {
      const theme = document.getElementById("theme");
      if (!theme) return print("The theme switch is unavailable.");
      print("Switching theme.");
      theme.click();   // same event as the nav switch, so cursor.js runs its transition
    }],
    clear: ["Clear the terminal", () => out.replaceChildren()]
  };

  function run(raw) {
    const text = raw.trim();
    if (!text) return;
    history.push(text);
    at = history.length;
    draft = "";
    const echo = print("> " + text, "term-echo");
    const name = text.toLowerCase();
    if (Object.hasOwn(commands, name)) commands[name][1]();
    else {
      print(`Command not found: ${text}`);
      print("Type 'help' to see available commands.");
    }
    // show the newest result from its first line (only this box scrolls, never the page)
    if (echo.isConnected) out.scrollTop = echo.offsetTop;
  }

  function set(value) {
    input.value = value;
    input.setSelectionRange(value.length, value.length);
  }

  // Returns false when there is nothing to do, so Tab still moves focus
  function complete() {
    const typed = input.value.trim().toLowerCase();
    if (!typed) return false;
    const found = Object.keys(commands).filter(c => c.startsWith(typed));
    if (!found.length) return false;
    let shared = found[0];
    while (!found.every(c => c.startsWith(shared))) shared = shared.slice(0, -1);
    if (shared !== input.value) { set(shared); return true; }
    if (found.length === 1 || listedFor === shared) return false;
    listedFor = shared;
    print(found.join("  "));
    out.scrollTop = out.scrollHeight;
    return true;
  }

  function toggle(show) {
    root.hidden = !show;
    hero.classList.toggle("term-open", show);
    opener.setAttribute("aria-expanded", show);
    set("");
    (show ? input : opener).focus({ preventScroll: true });
  }

  function onKey(e) {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      const value = input.value;
      set("");
      run(value);
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (e.shiftKey) return;
      e.preventDefault();
      if (!history.length) return;
      if (at === history.length) draft = input.value;
      at = Math.max(0, Math.min(history.length, at + (e.key === "ArrowUp" ? -1 : 1)));
      set(at === history.length ? draft : history[at]);
    } else if (e.key === "Tab" && !e.shiftKey) {
      if (complete()) e.preventDefault();
    } else if (e.key === "Escape") {
      e.preventDefault();
      toggle(false);
    }
  }

  listen(input, "keydown", e => {
    e.stopPropagation();   // typing here never reaches page-wide shortcuts
    onKey(e);
  });

  // While the terminal is open, typing anywhere on the page goes to it
  listen(document, "keydown", e => {
    if (root.hidden || e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    // focused controls keep Enter and Space, so keyboard users can still press them
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("a, button, summary, label")) return;
    const typing = e.key.length === 1 || e.key === "Backspace";
    if (e.key === "Escape") return onKey(e);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const box = root.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;   // scrolled away: arrows scroll the page
    } else if (!typing && e.key !== "Enter") return;
    input.focus();   // a typed character then lands in the prompt, scrolled into view
    if (!typing) onKey(e);
  });

  // A plain click anywhere in the box focuses the prompt; selecting text does not
  listen(root, "click", e => {
    if (e.target !== input && !e.target.closest("button") && getSelection().isCollapsed) input.focus({ preventScroll: true });
  });

  showHelp();

  listen(opener, "click", () => toggle(true));
  listen(closer, "click", () => toggle(false));
  opener.hidden = false;
  root.destroy = () => { events.abort(); root.hidden = opener.hidden = true; hero.classList.remove("term-open"); };
})();
