const byId = (id) => document.getElementById(id);
const dialog = byId("reader"),
  view = byId("reader-view"),
  status = byId("reader-status");
const toc = byId("toc"),
  position = byId("position");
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
  if (dialog.open) dialog.close();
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
    doc, view, toc, position, session: s,
    saved: progress(s.key),
    save: (value) => progress(s.key, value),
    ready: () => { if (current === s) message(""); },
    failed: () => failure(s),
  });
}
async function displayEPUB(s, bytes) {
  const { default: ePub } = await import("epubjs");
  if (current !== s) return;
  const book = ePub();
  s.book = book;
  await book.open(bytes, "binary");
  if (current !== s) return;
  const rendition = book.renderTo(view, {
    width: "100%",
    height: "100%",
    manager: "continuous",
    flow: "scrolled-continuous",
    axis: "vertical",
    spread: "none",
    allowScriptedContent: false,
    allowPopups: false,
  });
  rendition.themes.default({
    body: { color: "#222b35", "line-height": "1.65" },
    p: { "line-height": "1.65" },
    img: { "max-width": "100%" },
  });
  rendition.on("displayed", () => {
    // epub.js can mark a no-op scroll to the current offset as silent. Let the
    // next user scroll load adjacent sections even if it reaches the edge.
    rendition.manager.ignore = false;
  });
  rendition.on("relocated", (loc) => {
    if (current !== s) return;
    position.textContent = "第 " + (loc.start.index + 1) + " / " + book.spine.length + " 节";
    progress(s.key, loc.start.cfi);
    const chapter = book.navigation.get(loc.start.href);
    toc.value = chapter?.href || "";
  });
  rendition.on("displayError", () => failure(s));
  const nav = await book.loaded.navigation;
  if (current !== s) return;
  toc.add(new Option("跳转章节", ""));
  const add = (entries, indent = "") => {
    for (const entry of entries) {
      toc.add(new Option(indent + entry.label.trim(), entry.href));
      add(entry.subitems || [], indent + "　");
    }
  };
  add(nav.toc || []);
  toc.hidden = toc.length < 2;
  toc.setAttribute("aria-label", "章节目录");
  toc.onchange = () => {
    if (toc.value) rendition.display(toc.value).catch(() => failure(s));
  };
  const saved = progress(s.key);
  try {
    await rendition.display(saved || undefined);
  } catch (e) {
    if (!saved) throw e;
    await rendition.display();
  }
  if (current === s) message("");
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
  toc.replaceChildren();
  toc.hidden = true;
  toc.onchange = null;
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
