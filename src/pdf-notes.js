import { marksAtPoint, readerNotes } from "./reader-notes.js";

function pageLabel(first, last = first) {
  return first === last ? "第 " + first + " 页" : "第 " + first + "–" + last + " 页";
}

// Store fractions of the page instead of screen pixels so a mark survives zoom,
// reflow of the reader layout and PDF.js recycling a page's text layer.
function selectionAnchor(range, view, viewer) {
  if (!view.contains(range.startContainer) || !view.contains(range.endContainer)) return null;
  const marks = [];
  let top;
  for (const layer of view.querySelectorAll(".textLayer")) {
    if (!range.intersectsNode(layer)) continue;
    const page = layer.closest(".page");
    const number = Number(page.dataset.pageNumber);
    const bounds = layer.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    const rects = [];
    let offset = 0, start, end;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const from = offset;
      offset += node.length;
      if (!range.intersectsNode(node)) continue;
      const part = document.createRange();
      part.selectNodeContents(node);
      if (node === range.startContainer) part.setStart(node, range.startOffset);
      if (node === range.endContainer) part.setEnd(node, range.endOffset);
      if (part.collapsed) continue;
      for (const r of part.getClientRects()) {
        if (r.width < 0.1 || r.height < 0.1) continue;
        const rect = [(r.left - bounds.left) / bounds.width, (r.top - bounds.top) / bounds.height,
          r.width / bounds.width, r.height / bounds.height].map((v) => Number(v.toFixed(5)));
        rects.push(rect);
        start ??= from + part.startOffset;
        end = from + part.endOffset;
        if (top === undefined) {
          const viewport = viewer.getPageView(number - 1).viewport;
          top = Math.round(viewport.convertToPdfPoint(rect[0] * viewport.width, rect[1] * viewport.height)[1]);
        }
      }
    }
    if (rects.length) marks.push({ page: number, rects, start, end });
  }
  if (!marks.length) return null;
  return { location: pageLabel(marks[0].page, marks.at(-1).page), anchor: { page: marks[0].page, top, marks } };
}

export function installPDFNotes(session, viewer, view, bus, position) {
  const byPage = new Map();
  function draw(pageElement) {
    if (!pageElement) return;
    pageElement.querySelector(".pdf-markers")?.remove();
    const rects = byPage.get(Number(pageElement.dataset.pageNumber));
    if (!rects?.length) return;
    const overlay = document.createElement("div");
    overlay.className = "pdf-markers";
    overlay.setAttribute("aria-hidden", "true");
    for (const { rect: [left, top, width, height], id } of rects) {
      const line = document.createElement("i");
      line.dataset.noteIds = id;
      Object.assign(line.style, {
        left: left * 100 + "%", top: top * 100 + "%",
        width: width * 100 + "%", height: height * 100 + "%",
      });
      overlay.append(line);
    }
    pageElement.append(overlay);
  }
  const recorder = readerNotes(session, () => {
    const anchor = position();
    return { location: pageLabel(anchor.page), anchor, quote: "" };
  }, (notes) => {
    byPage.clear();
    for (const note of notes) {
      for (const { page, rects } of note.anchor.marks || []) {
        if (!byPage.has(page)) byPage.set(page, []);
        for (const rect of rects) byPage.get(page).push({ rect, id: note.id });
      }
    }
    view.querySelectorAll(".page[data-loaded]").forEach(draw);
  });
  bus.on("pagerendered", ({ source }) => { if (!session.abort.signal.aborted) draw(source.div); });
  recorder.watch(document, (range) => selectionAnchor(range, view, viewer), (event) => {
    const page = event.target.closest(".page");
    return page && marksAtPoint(page, event.clientX, event.clientY);
  }, view);
}
