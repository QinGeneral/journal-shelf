import { EventBus, PDFViewer } from "pdfjs-dist/web/pdf_viewer.mjs";
import "pdfjs-dist/web/pdf_viewer.css";
import { showContents, markCurrent } from "./reader-toc.js";
import { installPDFNotes } from "./pdf-notes.js";

// Earlier releases saved the page number alone. New positions also retain the
// viewport's top edge in PDF coordinates, independent of the screen width.
function savedLocation(value, count) {
  let location;
  try {
    location = JSON.parse(value);
  } catch {
    return { page: 1 };
  }
  const page = typeof location === "number" ? location : location?.page;
  if (!Number.isInteger(page) || page < 1 || page > count) return { page: 1 };
  return { page, top: location?.top };
}

export function mountPDFScroll({ doc, view, position, session, saved, save, ready, failed }) {
  const pages = document.createElement("div");
  pages.className = "pdfViewer";
  view.replaceChildren(pages);
  const bus = new EventBus();
  const viewer = new PDFViewer({
    container: view,
    viewer: pages,
    eventBus: bus,
    abortSignal: session.abort.signal,
    removePageBorders: true,
    annotationMode: 0,
  });
  session.pdfViewer = viewer;

  const target = savedLocation(session.startAnchor ? JSON.stringify(session.startAnchor) : saved, doc.numPages);
  let readingPosition = target;
  bus.on("pagesinit", () => {
    viewer.currentScaleValue = "page-width";
    if (Number.isFinite(target.top)) {
      viewer.scrollPageIntoView({
        pageNumber: target.page,
        destArray: [null, { name: "XYZ" }, 0, target.top, null],
      });
    } else {
      viewer.currentPageNumber = target.page;
    }
    const pages = Array.from({ length: doc.numPages }, (_, index) => ({
      label: "第 " + (index + 1) + " 页",
      target: String(index + 1),
    }));
    showContents(pages, (page) => { viewer.currentPageNumber = Number(page); });
    installPDFNotes(session, viewer, view, bus, () => readingPosition);
    viewer.update();
  });
  bus.on("updateviewarea", ({ location }) => {
    if (session.abort.signal.aborted) return;
    const page = viewer.currentPageNumber;
    position.textContent = page + " / " + doc.numPages;
    markCurrent(String(page));
    readingPosition = { page: location.pageNumber, top: location.top };
    save(JSON.stringify(readingPosition));
  });
  bus.on("pagerendered", ({ error }) => { if (error) failed(); else ready(); });
  let width = view.clientWidth;
  session.observer = new ResizeObserver(() => {
    if (view.clientWidth !== width && viewer.pagesCount) {
      width = view.clientWidth;
      viewer.currentScaleValue = "page-width";
    }
  });
  session.observer.observe(view);
  viewer.setDocument(doc);
}
