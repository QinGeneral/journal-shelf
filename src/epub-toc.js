// Links in a navigation document are relative to that document, not to the OPF.
function destination(book, href, from) {
  if (!href?.trim()) return;
  try {
    const base = new URL(book.resolve(from, false), location.origin);
    const url = new URL(href, base);
    if (url.origin !== base.origin) return;
    const section = book.spine.get(book.path.relative(url.pathname)) || book.spine.get(href);
    if (section) return section.href + url.hash;
  } catch { /* An invalid link cannot be used as a reading position. */ }
}

function hasUnlinkedGroup(items) {
  return items.some(({ href, subitems }) => subitems?.length && (!href || hasUnlinkedGroup(subitems)));
}

const labelKey = (text) => text.trim().replace(/\s+/g, " ").toLowerCase();

async function overviewLinks(book, nav, navPath) {
  const links = new Map();
  if (!hasUnlinkedGroup(nav.toc)) return links;
  // Some EPUBs use spans in the machine-readable TOC and put the actual
  // section links in the reader-facing contents page at the front of the book.
  const landmark = destination(book, nav.landmark("toc")?.href, navPath);
  const contents = book.spine.get(landmark);
  if (!contents) return links;
  try {
    const doc = await book.load(contents.url);
    for (const a of doc.querySelectorAll("a[href]")) {
      const key = labelKey(a.textContent);
      const href = destination(book, a.getAttribute("href"), contents.href);
      if (key && href) links.set(key, links.has(key) && links.get(key) !== href ? null : href);
    }
  } catch { /* The navigation tree can still use its own article links. */ }
  return links;
}

export async function epubContents(book, nav) {
  const navPath = book.packaging.navPath || book.packaging.ncxPath || book.path.toString();
  const overviews = await overviewLinks(book, nav, navPath);
  const sections = new Map();
  function entry({ href, label, subitems = [] }) {
    let target = destination(book, href, navPath);
    if (!target && subitems.length) target = overviews.get(labelKey(label));
    if (target) {
      const section = book.spine.get(target);
      let fragment = target.split("#")[1];
      try { if (fragment) fragment = decodeURIComponent(fragment); } catch { /* Literal ID. */ }
      if (!sections.has(section.index)) sections.set(section.index, []);
      sections.get(section.index).push({ href: target, fragment, label: label.trim() });
    }
    const children = subitems.map(entry);
    const first = children.find((child) => child.target || child.fallback);
    return { label: label.trim(), target, fallback: first?.target || first?.fallback, children };
  }
  const items = nav.toc.length ? nav.toc : book.spine.spineItems.filter((s) => s.linear)
    .map((s) => ({ href: s.href, label: "第 " + (s.index + 1) + " 节" }));
  return { entries: items.map(entry), sections };
}
