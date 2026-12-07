import "./style.css";
import coverIndex from "./issue-covers.json";
import { openReader, closeReader } from "./reader.js";
import { dismissContents } from "./reader-toc.js";
import { dismissMarkList } from "./reader-notes.js";
import { getNote, noteRoute, notesChangedInOtherTab, readAnchor } from "./notes.js";
import { showNotebook } from "./notebook.js";

const main = document.querySelector("#main");
const picker = document.querySelector("#local-file");
const library = await fetch("./catalog.json")
  .then((r) => {
    if (!r.ok) throw new Error("期刊索引读取失败");
    return r.json();
  })
  .catch(() => null);
const pubs = new Map(library?.publications.map((p) => [p.id, p]));
const sources = new Map(library?.sources.map((s) => [s.id, s]));
const issues = new Map(library?.issues.map((i) => [i.id, i]));
const shelfIssues = library?.issues.filter((issue) => !issue.duplicateOf) || [];
const latestIssues = new Map();
const chronology = new Intl.Collator("zh-CN", { numeric: true });
function compareIssues(a, b) {
  const dateA = coverIndex.issueDates[a.id] || a.date;
  const dateB = coverIndex.issueDates[b.id] || b.date;
  return chronology.compare(dateB, dateA) || Number(b.lang === "英文") - Number(a.lang === "英文") ||
    a.title.localeCompare(b.title, "zh-CN");
}
for (const issue of shelfIssues) {
  if (!Object.keys(issue.files).length) continue;
  const previous = latestIssues.get(issue.pub);
  if (!previous || compareIssues(issue, previous) < 0) latestIssues.set(issue.pub, issue);
}
const state = { q: "", lang: "全部", format: "全部", page: 1 };
let local,
  pendingLocalNote,
  returnRoute = "#",
  loadId = 0,
  insideReader = false;
const escape = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const outgoing = (url, text) =>
  '<a class="out" href="' +
  escape(url) +
  '" target="_blank" rel="noopener noreferrer">' +
  escape(text) +
  " ↗</a>";
const readLink = (i, fmt, text) =>
  '<a class="read-link" href="#read/' +
  encodeURIComponent(i.formatEditions?.[fmt] || i.id) +
  "/" +
  fmt +
  '">' +
  escape(text || fmt.toUpperCase()) +
  "</a>";
const formats = (i) => [...Object.keys(i.files), ...Object.keys(i.formatEditions || {})];
const langOptions = ["全部", "英文", "中文", "中英双语"];
function controls(compact = false) {
  const select = (id, name, values, current) =>
    '<label class="select"><span>' +
    name +
    '</span><select id="' +
    id +
    '" aria-label="' +
    name +
    '">' +
    values
      .map(
        (v) =>
          "<option " +
          (v === current ? "selected" : "") +
          ">" +
          v +
          "</option>",
      )
      .join("") +
    "</select></label>";
  return (
    '<div class="filters"><label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg><input id="search" type="search" placeholder="' +
    (compact ? "搜索期号、年份或版本" : "搜索刊名、期号或年份") +
    '" aria-label="搜索" value="' +
    escape(state.q) +
    '"></label>' +
    select("lang", "语言", langOptions, state.lang) +
    select(
      "format",
      "格式",
      ["全部", "EPUB", "PDF", "其他资料"],
      state.format,
    ) +
    "</div>"
  );
}
function bindFilters(render) {
  const bind = (id, key, event) =>
    document.getElementById(id).addEventListener(event, (e) => {
      state[key] = e.target.value;
      state.page = 1;
      render();
    });
  bind("search", "q", "input");
  bind("lang", "lang", "change");
  bind("format", "format", "change");
}
function matching(i) {
  const p = pubs.get(i.pub),
    f = state.format;
  return (
    (state.lang === "全部" || i.lang === state.lang) &&
    (f === "全部" ||
      (f === "其他资料"
        ? formats(i).length === 0
        : formats(i).includes(f.toLowerCase()))) &&
    [p.name, p.en, i.date, i.title, i.lang, editionLabel(i), sources.get(i.source)?.title]
      .join(" ")
      .toLowerCase()
      .includes(state.q.trim().toLowerCase())
  );
}
function editionLabel(i) {
  if (!i.edition || i.edition.startsWith(i.lang)) return i.edition || i.lang;
  if (i.edition === "试读本") return i.lang + i.edition;
  return i.lang + " · " + i.edition;
}
function coverImage(issue, className) {
  const file = issue && coverIndex.images[issue.id];
  if (!file) return "";
  return '<img class="' + className + '" src="./covers/' + file +
    '.webp" alt="" loading="lazy" decoding="async">';
}
function journalBlock(p, items) {
  const latest = latestIssues.get(p.id);
  const image = coverImage(latest, "publication-cover");
  const date = latest ? '<span>最新 ' + escape(latest.date) + '</span>' : "";
  return '<a class="publication" href="#pub/' + escape(p.id) + '">' +
    '<span class="publication-art" style="--publication-color:' + escape(p.color) + '">' +
    (image || '<span class="publication-mark">' + escape(p.mark) + '</span>') + '</span>' +
    '<span class="pub-name"><b>' + escape(p.name) + '</b><i>' + escape(p.en) + '</i>' +
    '<small class="pub-meta">' + date + '<span>共 ' + items.length + ' 条</span></small></span></a>';
}
function issueCard(i) {
  const image = coverImage(i, "issue-cover");
  const available = formats(i);
  const primaryFormat = available.includes("epub") ? "epub" : available.includes("pdf") ? "pdf" : null;
  const page = primaryFormat ? "#read/" + encodeURIComponent(i.id) + "/" + primaryFormat : escape(i.url);
  const external = primaryFormat ? "" : ' target="_blank" rel="noopener noreferrer"';
  const cover = image
    ? '<a class="issue-art" href="' + page + '"' + external + ' aria-label="打开：' + escape(i.title) + '">' + image + '</a>'
    : "";
  const meta = [i.titleKind === "dated" ? "" : i.date || "历史选篇", editionLabel(i)].filter(Boolean).join(" · ");
  const [original, ...subtitle] = i.title.split(" · ");
  const translated = /^[A-Za-z0-9“‘]/.test(original) && /[\u3400-\u9fff]/.test(subtitle[0] || "");
  const heading = translated
    ? escape(original) + '<span class="issue-translation">' + escape(subtitle.join(" · ")) + '</span>'
    : escape(i.title);
  return '<article class="issue' + (image ? '' : ' issue-text') + '">' + cover +
    '<div class="issue-copy"><small>' + escape(meta) + '</small><h3>' + heading + '</h3><p>' +
    escape(sources.get(i.source).title) + '</p></div><div class="actions">' +
    formats(i).map(f => readLink(i, f)).join("") + outgoing(i.url, primaryFormat ? "来源" : "查看资料") +
    (i.titleSource ? outgoing(i.titleSource, "期名出处") : "") + '</div></article>';
}
function sectionTitle(title, meta = "") {
  return (
    '<div class="section-title"><h2>' +
    escape(title) +
    "</h2><div></div><small>" +
    escape(meta) +
    "</small></div>"
  );
}
function empty() {
  return '<p class="empty" role="status">没有匹配的条目。<button id="reset">清除筛选</button></p>';
}
function bindReset(rerender) {
  document.querySelector("#reset")?.addEventListener("click", () => {
    Object.assign(state, { q: "", lang: "全部", format: "全部", page: 1 });
    rerender();
  });
}
function shelf() {
  const item = issues.get("pg8498");
  main.innerHTML =
    '<section class="feature"><div class="feature-copy"><h1>大西洋月刊</h1><i>The Atlantic Monthly</i><hr><p>1857 年 11 月 · 英文创刊号</p>' +
    readLink(item, "epub", "阅读 EPUB") +
    '</div><img src="./atlantic-still-life.webp" alt="1857 年《大西洋月刊》主题插画"></section>' +
    sectionTitle("期刊目录", pubs.size + " 种刊物") +
    controls() +
    '<div id="results"></div>';
  const render = () => {
    const all = shelfIssues.filter(matching);
    const cards = library.publications
      .map((p) => [p, all.filter((i) => i.pub === p.id)])
      .filter(([, a]) => a.length);
    document.querySelector("#results").innerHTML = cards.length
      ? '<div class="publication-grid">' +
        cards.map(([p, a]) => journalBlock(p, a)).join("") +
        "</div>"
      : empty();
    bindReset(shelf);
  };
  bindFilters(render);
  render();
}
function showPub(p) {
  main.innerHTML =
    '<a href="#" class="back">‹ 返回书架</a><div class="title-block"><h1>' +
    escape(p.name) +
    "</h1><i>" +
    escape(p.en) +
    "</i></div>" +
    controls(true) +
    '<div id="results"></div>';
  const render = () => {
    const rows = shelfIssues
      .filter((i) => i.pub === p.id && matching(i))
      .sort(compareIssues);
    const limit = 24,
      pages = Math.max(1, Math.ceil(rows.length / limit));
    state.page = Math.min(state.page, pages);
    document.querySelector("#results").innerHTML =
      sectionTitle("期号与资料", rows.length + " 个条目") +
      (rows.length
        ? '<div class="editions">' +
          rows
            .slice((state.page - 1) * limit, state.page * limit)
            .map(issueCard)
            .join("") +
          "</div>" +
          (pages > 1
            ? '<div class="pages"><button id="back-page" ' +
              (state.page === 1 ? "disabled" : "") +
              ">上一组</button><span>" +
              state.page +
              " / " +
              pages +
              '</span><button id="more" ' +
              (state.page === pages ? "disabled" : "") +
              ">下一组</button></div>"
            : "")
        : empty());
    for (const [id, delta] of [
      ["back-page", -1],
      ["more", 1],
    ])
      document.getElementById(id)?.addEventListener("click", () => {
        state.page += delta;
        render();
        document.querySelector("#results").scrollIntoView();
      });
    bindReset(() => showPub(p));
  };
  bindFilters(render);
  render();
}
function showSources() {
  main.innerHTML =
    '<div class="title-block"><h1>数据源</h1><p>站内文件随仓库保存。上游期刊按固定版本读取，网页专题与语料通过来源链接打开。</p></div><div class="source-list">' +
    library.sources
      .map(
        (s) =>
          "<article><div><h3>" +
          escape(s.title) +
          "</h3><p>" +
          escape(s.note) +
          '</p></div><div class="actions">' +
          (s.revision ? "<code>" + s.revision.slice(0, 7) + "</code>" : "") +
          outgoing(s.url, "访问来源") +
          "</div></article>",
      )
      .join("") +
    "</div>";
}
function route() {
  const [routePath, query] = location.hash.slice(1).split("?");
  const path = routePath.split("/");
  const token = ++loadId;
  if (!library && path[0] !== "notes") {
    main.innerHTML =
      '<p class="empty">无法加载期刊索引。<button onclick="location.reload()">重新加载</button></p>';
    return;
  }
  if (path[0] === "read") {
    const i = issues.get(path[1]) || (path[1] === "local" ? local : null);
    const fmt = path[2];
    if (i && Object.hasOwn(i.files, fmt)) {
      insideReader = true;
      if (!main.querySelector(".feature,.title-block")) shelf();
      const key = i.key || i.id + "-" + fmt;
      let note;
      if (path[3]) {
        try { note = getNote(path[3]); } catch { /* Open the issue when storage is unavailable. */ }
      }
      document.getElementById("reader-close").textContent = returnRoute === "#notes" ? "返回笔记" : "返回书架";
      const issueTitle = [i.titleKind === "dated" ? "" : i.date, i.title, i.edition && editionLabel(i)].filter(Boolean).join(" · ");
      openReader({
        publication: i.pub ? pubs.get(i.pub).name : "本地文件",
        issueId: i.pub ? i.id : null,
        issueTitle,
        startAnchor: note?.bookKey === key ? note.anchor : readAnchor(fmt, query),
        title: i.pub && i.titleKind !== "dated" ? pubs.get(i.pub).name + " · " + issueTitle : issueTitle,
        format: fmt,
        input: i.files[fmt],
        url: i.url,
        key,
        alive: () => token === loadId,
      });
      return;
    }
    location.replace("#");
    return;
  }
  insideReader = false;
  closeReader();
  const hash = location.hash || "#";
  if (hash !== returnRoute) {
    state.page = 1;
    if (path[0] === "pub") window.scrollTo(0, 0);
  }
  returnRoute = hash;
  const sourcePage = path[0] === "sources";
  const notesPage = path[0] === "notes";
  const activeTab = notesPage ? "nav-notes" : sourcePage ? "nav-sources" : "nav-shelf";
  for (const link of document.querySelectorAll(".mast nav a")) {
    link.classList.toggle("active", link.id === activeTab);
    if (link.id === activeTab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (notesPage) showNotebook(main, openLocalNote);
  else if (sourcePage) showSources();
  else if (path[0] === "pub" && pubs.has(path[1])) showPub(pubs.get(path[1]));
  else shelf();
}
function openLocalNote(note) {
  if (local?.key === note.bookKey) { location.hash = noteRoute(note); return; }
  pendingLocalNote = note;
  picker.click();
}
document.querySelector("#open-file").onclick = () => { pendingLocalNote = null; picker.click(); };
picker.addEventListener("cancel", () => { pendingLocalNote = null; });
picker.onchange = () => {
  const file = picker.files[0];
  picker.value = "";
  if (!file) return;
  const target = pendingLocalNote;
  pendingLocalNote = null;
  const key = ["local", file.name, file.size, file.lastModified].join("-");
  if (target && target.bookKey !== key) {
    alert("请选择这条笔记对应的原文件：" + target.issueTitle);
    return;
  }
  const fmt = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "epub"].includes(fmt)) {
    alert("请选择 PDF 或 EPUB 文件。");
    return;
  }
  local = {
    id: "local",
    key,
    title: file.name,
    files: { [fmt]: file },
  };
  const next = target ? noteRoute(target) : "#read/local/" + fmt;
  if (location.hash === next) route();
  else location.hash = next;
};
document.querySelector("#reader-close").onclick = () => {
  if (insideReader) location.replace(returnRoute);
};
document.querySelector("#reader").addEventListener("cancel", (event) => {
  event.preventDefault();
  if (!dismissMarkList() && !dismissContents()) document.querySelector("#reader-close").click();
});
window.addEventListener("hashchange", route);
window.addEventListener("storage", (event) => {
  if (location.hash === "#notes" && notesChangedInOtherTab(event)) showNotebook(main, openLocalNote);
});
route();
