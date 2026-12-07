import { resetContents, showContents, markCurrent } from "./reader-toc.js";
import { marksAtPoint, readerNotes } from "./reader-notes.js";
import { epubMarkers } from "./epub-markers.js";

const byId = (id) => document.getElementById(id);
const dialog = byId("reader"),
  view = byId("reader-view"),
  status = byId("reader-status");
const position = byId("position");
let current;
function progress(key, value) {
  try {
    if (value === undefined) return localStorage.getItem("folio:" + key);
    localStorage.setItem("folio:" + key, String(value));
  } catch {
    /* Reading still works without storage. */
  }
}
function dispose() {
  if (!current) return;
  current.pdfViewer?.setDocument(null);
  current.abort.abort();
  current.observer?.disconnect();
  current.pdfTask?.destroy()?.catch(() => {});
  try {
    current.book?.destroy();
  } catch {
    /* Book may still be opening. */
  }
  current = null;
}
export function closeReader() {
  dispose();
  if (dialog.open) {
    dialog.close();
    resetContents();
  }
  document.body.classList.remove("reading");
  view.replaceChildren();
}
function message(text) {
  status.textContent = text;
  status.hidden = !text;
}
function failure(s) {
  if (current !== s || !s.alive()) return;
  message(
    "这份文件未能打开。可以通过右上角查看来源，或返回书架后选择本地 PDF / EPUB。",
  );
}
async function displayPDF(s, bytes) {
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  if (current !== s) return;
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  s.pdfTask = pdf.getDocument({
    data: bytes,
    isEvalSupported: false,
    useSystemFonts: true,
    cMapUrl: new URL("./pdf-assets/cmaps/", document.baseURI).href,
    cMapPacked: true,
    standardFontDataUrl: new URL(
      "./pdf-assets/standard_fonts/",
      document.baseURI,
    ).href,
  });
  const doc = await s.pdfTask.promise;
  if (current !== s) return;
  const { mountPDFScroll } = await import("./pdf-scroll.js");
  if (current !== s) return;
  mountPDFScroll({
    doc, view, position, session: s,
    saved: progress(s.key),
    save: (value) => progress(s.key, value),
    ready: () => { if (current === s) message(""); },
    failed: () => failure(s),
  });
}
async function displayEPUB(s, bytes) {
  const [{ default: ePub }, { default: VerticalReader }] = await Promise.all([
    import("epubjs"), import("./epub-scroll.js"),
  ]);
  if (current !== s) return;
  const book = ePub();
  s.book = book;
  await book.open(bytes, "binary");
  if (current !== s) return;
  // Include reading styles in each chapter before its first height measurement.
  book.spine.hooks.content.register((doc) => {
    const style = doc.createElementNS("http://www.w3.org/1999/xhtml", "style");
    style.textContent = "body{color:#222b35}body,p{line-height:1.65}img{max-width:100%}";
    doc.querySelector("head")?.appendChild(style);
  });
  const rendition = book.renderTo(view, {
    width: "100%",
    height: "100%",
    manager: VerticalReader,
    flow: "scrolled-continuous",
    axis: "vertical",
    spread: "none",
    allowScriptedContent: false,
    allowPopups: false,
  });
  rendition.on("displayed", () => {
    // epub.js can mark a no-op scroll to the current offset as silent. Let the
    // next user scroll load adjacent sections even if it reaches the edge.
    rendition.manager.ignore = false;
  });
  const sections = new Map();
  rendition.on("relocated", (loc) => {
    if (current !== s) return;
    position.textContent = "第 " + (loc.start.index + 1) + " / " + book.spine.length + " 节";
    progress(s.key, loc.start.cfi);
    const entries = sections.get(loc.start.index) || [];
    const doc = rendition.getContents().find((c) => c?.sectionIndex === loc.start.index)?.document;
    const frame = doc?.defaultView?.frameElement;
    let target;
    if (frame && entries.length) {
      const top = view.getBoundingClientRect().top - frame.getBoundingClientRect().top;
      for (const entry of entries) {
        const anchor = entry.fragment && doc.getElementById(entry.fragment);
        if (anchor && anchor.getBoundingClientRect().top > top + 2) break;
        if (!entry.fragment || anchor) target = entry.href;
      }
    }
    markCurrent(target);
  });
  rendition.on("displayError", () => failure(s));
  const nav = await book.loaded.navigation;
  if (current !== s) return;
  const buildEntries = (items) => items.map(({ href, label, subitems }) => {
    const section = book.spine.get(href);
    if (section) {
      if (!sections.has(section.index)) sections.set(section.index, []);
      let fragment = href.split("#")[1];
      try { if (fragment) fragment = decodeURIComponent(fragment); } catch { /* Literal ID. */ }
      sections.get(section.index).push({ href, fragment, label: label.trim() });
    }
    return { target: href, label: label.trim(), children: buildEntries(subitems || []) };
  });
  const chapters = nav.toc?.length ? nav.toc : book.spine.spineItems.filter((s) => s.linear)
    .map((s) => ({ href: s.href, label: "第 " + (s.index + 1) + " 节" }));
  showContents(buildEntries(chapters), (href) => rendition.display(href).catch(() => failure(s)));
  const saved = s.startAnchor?.cfi || progress(s.key);
  try {
    await rendition.display(saved || undefined);
  } catch (e) {
    if (!saved) throw e;
    await rendition.display();
  }
  if (current !== s) return;
  const recorder = readerNotes(s, () => {
    const start = rendition.location?.start;
    const index = start?.index ?? 0;
    const label = byId("toc").querySelector("[aria-current]")?.textContent;
    return { quote: "", location: label || "第 " + (index + 1) + " 节",
      anchor: { cfi: start?.cfi || book.spine.get(index).href } };
  }, epubMarkers(book, rendition));
  const watched = new WeakSet();
  const watch = (contents) => {
    if (!contents?.document || watched.has(contents.document)) return;
    watched.add(contents.document);
    recorder.watch(contents.document, (range) => {
      let label = "第 " + (contents.sectionIndex + 1) + " 节";
      for (const entry of sections.get(contents.sectionIndex) || []) {
        const element = entry.fragment && contents.document.getElementById(entry.fragment);
        if (element && range.comparePoint(element, 0) > 0) break;
        if (!entry.fragment || element) label = entry.label;
      }
      return { location: label, anchor: { cfi: contents.cfiFromRange(range) } };
    }, (event) => {
      const frame = contents.document.defaultView.frameElement;
      if (!frame?.parentElement) return;
      const bounds = frame.getBoundingClientRect();
      return marksAtPoint(frame.parentElement, bounds.left + event.clientX, bounds.top + event.clientY);
    });
  };
  rendition.hooks.content.register(watch);
  rendition.getContents().forEach(watch);
  message("");
}
async function fetchPublication(input, format, session) {
  const origin = new URL(input, document.baseURI);
  const candidates = [{ url: origin.href }];
  if (origin.hostname === "raw.githubusercontent.com") {
    const [, owner, repo, revision, ...parts] = origin.pathname.split("/");
    const path = parts.join("/");
    candidates.push({
      url: "https://api.github.com/repos/" + owner + "/" + repo + "/contents/" + path + "?ref=" + revision,
      headers: { Accept: "application/vnd.github.raw+json" },
    });
    candidates.push({ url: "https://cdn.jsdelivr.net/gh/" + owner + "/" + repo + "@" + revision + "/" + path });
  }
  for (const [index, candidate] of candidates.entries()) {
    if (session.abort.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    session.abort.signal.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(cancel, 75000);
    try {
      if (index) message("正在尝试备用文件地址…");
      const res = await fetch(candidate.url, { headers: candidate.headers, signal: controller.signal, credentials: "omit" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const bytes = await res.arrayBuffer();
      const start = new Uint8Array(bytes, 0, Math.min(1024, bytes.byteLength));
      const valid = format === "epub" ? start[0] === 80 && start[1] === 75 : new TextDecoder().decode(start).includes("%PDF");
      if (!valid) throw new Error("Unexpected file format");
      return bytes;
    } catch (error) {
      if (session.abort.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      if (index === candidates.length - 1) throw new Error("下载文件失败", { cause: error });
    } finally {
      clearTimeout(timer);
      session.abort.signal.removeEventListener("abort", cancel);
    }
  }
}
export async function openReader(item) {
  dispose();
  const s = { ...item, abort: new AbortController() };
  current = s;
  view.replaceChildren();
  view.className = item.format;
  byId("reader-title").textContent = item.title;
  const source = byId("original");
  source.hidden = !item.url;
  if (item.url) source.href = item.url;
  else source.removeAttribute("href");
  resetContents(item.format === "pdf" ? "页码目录" : "章节目录");
  position.textContent = "";
  message("正在打开 " + item.format.toUpperCase() + "…");
  if (!dialog.open) dialog.showModal();
  document.body.classList.add("reading");
  try {
    let bytes;
    if (item.input instanceof File) bytes = await item.input.arrayBuffer();
    else bytes = await fetchPublication(item.input, item.format, s);
    if (current !== s || !s.alive()) return;
    if (s.format === "pdf") await displayPDF(s, bytes);
    else await displayEPUB(s, bytes);
  } catch (e) {
    if (e.name !== "AbortError" && current === s) {
      console.warn("Folio reader:", e.message || e.name);
      failure(s);
    }
  }
}
