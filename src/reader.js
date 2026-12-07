const byId = (id) => document.getElementById(id);
const dialog = byId("reader"),
  view = byId("reader-view"),
  status = byId("reader-status");
const prev = byId("previous"),
  next = byId("next"),
  toc = byId("toc"),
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
  current.abort.abort();
  current.observer?.disconnect();
  clearTimeout(current.timer);
  current.pageTask?.cancel();
  current.pdfTask?.destroy()?.catch(() => {});
  try {
    current.book?.destroy();
  } catch {
    /* Book may still be opening. */
  }
  document.removeEventListener("keydown", current.keys);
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
  let number = Math.max(
      1,
      Math.min(doc.numPages, Number(progress(s.key)) || 1),
    ),
    generation = 0;
  async function paint(n) {
    const ticket = ++generation;
    number = Math.max(1, Math.min(doc.numPages, n));
    const actual = number;
    s.pageTask?.cancel();
    prev.disabled = actual === 1;
    next.disabled = actual === doc.numPages;
    position.textContent = actual + " / " + doc.numPages;
    toc.value = String(actual);
    const page = await doc.getPage(actual);
    if (current !== s || ticket !== generation) return;
    const initial = page.getViewport({ scale: 1 });
    const width = Math.max(180, Math.min(view.clientWidth - 28, 1100));
    const viewport = page.getViewport({ scale: width / initial.width });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "PDF 第 " + actual + " 页");
    canvas.width = Math.round(viewport.width * dpr);
    canvas.height = Math.round(viewport.height * dpr);
    canvas.style.width = viewport.width + "px";
    canvas.style.height = viewport.height + "px";
    const task = page.render({
      canvasContext: canvas.getContext("2d"),
      viewport,
      transform: [dpr, 0, 0, dpr, 0, 0],
    });
    s.pageTask = task;
    try {
      await task.promise;
    } catch (e) {
      if (e.name === "RenderingCancelledException" || current !== s) return;
      throw e;
    }
    if (current !== s || ticket !== generation) return;
    view.replaceChildren(canvas);
    view.scrollTop = 0;
    progress(s.key, actual);
    message("");
  }
  const go = (n) => paint(n).catch(() => failure(s));
  for (let n = 1; n <= doc.numPages; n++)
    toc.add(new Option("第 " + n + " 页", n));
  toc.hidden = false;
  toc.setAttribute("aria-label", "跳转至页码");
  toc.onchange = () => go(Number(toc.value));
  prev.onclick = () => go(number - 1);
  next.onclick = () => go(number + 1);
  let w = view.clientWidth;
  s.observer = new ResizeObserver(() => {
    if (w === view.clientWidth) return;
    w = view.clientWidth;
    clearTimeout(s.timer);
    s.timer = setTimeout(() => go(number), 120);
  });
  s.observer.observe(view);
  await paint(number);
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
    flow: "paginated",
    spread: "none",
    allowScriptedContent: false,
    allowPopups: false,
  });
  rendition.themes.default({
    body: { color: "#222b35", "line-height": "1.65" },
    p: { "line-height": "1.65" },
    img: { "max-width": "100%" },
  });
  const navigate = async (direction) => {
    try {
      await rendition[direction]();
    } catch {
      failure(s);
    }
  };
  prev.onclick = () => navigate("prev");
  next.onclick = () => navigate("next");
  rendition.on("relocated", (loc) => {
    if (current !== s) return;
    prev.disabled = loc.atStart;
    next.disabled = loc.atEnd;
    const d = loc.start.displayed;
    position.textContent =
      "第 " + (loc.start.index + 1) + " 节 · " + d.page + " / " + d.total;
    progress(s.key, loc.start.cfi);
    const chapter = book.navigation.get(loc.start.href);
    toc.value = chapter?.href || "";
  });
  rendition.on("displayError", () => failure(s));
  rendition.on("keyup", (e) => {
    if (e.key === "ArrowRight" && !next.disabled) next.click();
    if (e.key === "ArrowLeft" && !prev.disabled) prev.click();
  });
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
  prev.disabled = true;
  next.disabled = true;
  toc.replaceChildren();
  toc.hidden = true;
  prev.onclick = null;
  next.onclick = null;
  position.textContent = "";
  message("正在打开 " + item.format.toUpperCase() + "…");
  if (!dialog.open) dialog.showModal();
  document.body.classList.add("reading");
  s.keys = (e) => {
    if (/SELECT|INPUT/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight" && !next.disabled) next.click();
    if (e.key === "ArrowLeft" && !prev.disabled) prev.click();
  };
  document.addEventListener("keydown", s.keys);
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
