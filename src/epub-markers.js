// A DOM range can include the box of an entire paragraph. Restrict each
// painted range to text so wrapped lines end at the last selected character.
function textFragments(contents, cfi) {
  const range = contents.range(cfi);
  if (!range || range.collapsed) return [];
  if (range.commonAncestorContainer.nodeType === Node.TEXT_NODE) return [cfi];
  const doc = contents.document;
  const walker = doc.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  const fragments = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!range.intersectsNode(node) || !node.textContent.trim()) continue;
    const part = doc.createRange();
    part.selectNodeContents(node);
    if (node === range.startContainer) part.setStart(node, range.startOffset);
    if (node === range.endContainer) part.setEnd(node, range.endOffset);
    if (!part.collapsed) fragments.push(contents.cfiFromRange(part));
  }
  return fragments;
}

export function epubMarkers(book, rendition) {
  const sections = new Map();
  function paint(view) {
    if (!view.contents?.document) return;
    const wanted = new Set();
    for (const cfi of sections.get(view.index) || []) {
      for (const fragment of textFragments(view.contents, cfi)) wanted.add(fragment);
    }
    for (const [key, mark] of Object.entries(view.highlights)) {
      if (mark.element.classList.contains("folio-marker") && !wanted.has(key)) view.unhighlight(key);
    }
    for (const key of wanted) {
      if (!view.highlights[key]) view.highlight(key, {}, undefined, "folio-marker");
    }
  }
  rendition.on("rendered", (_section, view) => paint(view));
  return (notes) => {
    sections.clear();
    for (const note of notes) {
      if (!note.quote) continue;
      const section = book.spine.get(note.anchor.cfi);
      if (!section) continue;
      if (!sections.has(section.index)) sections.set(section.index, new Set());
      sections.get(section.index).add(note.anchor.cfi);
    }
    rendition.views().forEach(paint);
  };
}
