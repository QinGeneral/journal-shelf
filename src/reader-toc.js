const sidebar = document.getElementById("reader-sidebar");
const toggle = document.getElementById("toc-toggle");
const list = document.getElementById("toc");
const shade = document.getElementById("toc-shade");
const stage = document.querySelector(".reading-stage");
const compact = window.matchMedia("(max-width: 720px)");
const buttons = new Map();
let active;
let navigate;

function setDrawer(open) {
  sidebar.hidden = compact.matches && !open;
  shade.hidden = !open;
  stage.inert = open;
  toggle.setAttribute("aria-expanded", String(open));
  if (open) (active || list.querySelector("button:enabled"))?.focus();
}

export function dismissContents() {
  if (shade.hidden) return false;
  setDrawer(false);
  toggle.focus();
  return true;
}

toggle.addEventListener("click", () => {
  if (shade.hidden) setDrawer(true);
  else dismissContents();
});
shade.addEventListener("click", dismissContents);
compact.addEventListener("change", () => setDrawer(false));
list.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-target]");
  if (!button) return;
  dismissContents();
  navigate?.(button.dataset.target);
});

export function resetContents(title = "") {
  navigate = undefined;
  active = undefined;
  buttons.clear();
  list.replaceChildren();
  list.scrollTop = 0;
  document.getElementById("toc-title").textContent = title;
  toggle.disabled = true;
  setDrawer(false);
}

export function showContents(entries, onNavigate) {
  function add(items, parent) {
    for (const { label, target, fallback, children } of items) {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.textContent = label;
      if (target || fallback) button.dataset.target = target || fallback;
      else button.disabled = true;
      if (target && !buttons.has(target)) buttons.set(target, button);
      row.append(button);
      if (children?.length) {
        const group = document.createElement("ul");
        add(children, group);
        row.append(group);
      }
      parent.append(row);
    }
  }
  const fragment = document.createDocumentFragment();
  add(entries, fragment);
  list.replaceChildren(fragment);
  navigate = onNavigate;
  toggle.disabled = !buttons.size;
}

export function markCurrent(target) {
  const next = buttons.get(target);
  if (active === next) return;
  active?.removeAttribute("aria-current");
  next?.setAttribute("aria-current", "location");
  active = next;
}
