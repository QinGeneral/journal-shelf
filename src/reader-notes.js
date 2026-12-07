import { editNote, getNote, listNotes, notesChangedInOtherTab, removeNote, sameExcerpt, saveNote } from "./notes.js";
import { dismissContents } from "./reader-toc.js";

const tools = document.getElementById("selection-tools");
const headerNote = document.getElementById("reader-note");
const feedback = document.getElementById("note-feedback");
const editor = document.getElementById("note-editor");
const panel = document.getElementById("mark-actions");
const list = document.getElementById("mark-list");
const issueNotes = document.getElementById("issue-notes");
const deleteSelection = document.getElementById("delete-selection");

export function dismissMarkList() {
  if (panel.hidden) return false;
  panel.hidden = true;
  list.replaceChildren();
  return true;
}

export function marksAtPoint(root, x, y) {
  const ids = new Set();
  const contains = (el) => {
    const r = el.getBoundingClientRect();
    return x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 2 && y <= r.bottom + 2;
  };
  for (const mark of root.querySelectorAll("[data-note-ids]")) {
    if (contains(mark) && (!mark.childElementCount || Array.from(mark.children).some(contains))) {
      for (const id of mark.dataset.noteIds.split(" ")) ids.add(id);
    }
  }
  return ids;
}

export function readerNotes(session, currentPosition, paint) {
  const signal = session.abort.signal;
  let selected, sourceDocument, timer;
  let notes = [];

  function notify(text) {
    feedback.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => { feedback.textContent = ""; }, 3200);
  }
  function reload() {
    try { notes = listNotes().filter((note) => note.bookKey === session.key); }
    catch { notify("无法读取本机笔记，请检查站点存储权限。"); }
    issueNotes.textContent = "本期笔记（" + notes.length + "）";
    issueNotes.hidden = !notes.length;
    deleteSelection.hidden = !notes.some((note) => sameExcerpt(note, selected));
    dismissMarkList();
    paint(notes);
  }
  function clearSelection() {
    selected = null;
    tools.hidden = true;
    sourceDocument?.getSelection()?.removeAllRanges();
    sourceDocument = null;
  }
  function record(candidate) {
    const existing = notes.find((n) => sameExcerpt(n, candidate));
    return existing || {
      ...candidate, body: "", id: crypto.randomUUID(), created: new Date().toISOString(),
      publication: session.publication, issueId: session.issueId, issueTitle: session.issueTitle,
      bookKey: session.key, format: session.format,
    };
  }
  function commit(note) {
    if (!note.body && !note.quote) throw new Error("请输入笔记内容。");
    saveNote(note);
    reload();
    notify(note.body ? "笔记已保存" : "划线已保存");
  }
  function write() {
    const candidate = selected || currentPosition();
    if (!candidate) return;
    const note = record(candidate);
    const editing = notes.some((item) => item.id === note.id);
    clearSelection();
    dismissMarkList();
    editNote(note, (body) => {
      if (editing && !getNote(note.id)) throw new Error("这条笔记已被删除。");
      commit({ ...note, body });
    });
  }
  function remove(note) {
    if (!confirm(note.body ? "删除这条笔记及其标记？" : "删除这条划线？")) return;
    try { removeNote(note.id); } catch { notify("删除失败，请检查站点存储权限。"); return; }
    clearSelection();
    reload();
    notify("已删除");
  }
  function showList(records, title) {
    if (!records.length) return;
    clearSelection();
    list.replaceChildren();
    document.getElementById("mark-title").textContent = title;
    for (const note of records) {
      const row = document.createElement("li"), info = document.createElement("div");
      const label = document.createElement("small");
      label.textContent = note.location;
      info.append(label);
      for (const text of [note.quote, note.body].filter(Boolean)) {
        const p = document.createElement("p");
        p.textContent = text;
        info.append(p);
      }
      const button = document.createElement("button");
      button.textContent = "删除";
      button.onclick = () => remove(note);
      row.append(info, button);
      list.append(row);
    }
    panel.hidden = false;
  }

  headerNote.disabled = false;
  headerNote.addEventListener("click", write, { signal });
  tools.addEventListener("pointerdown", (event) => event.preventDefault(), { signal });
  document.getElementById("underline-selection").addEventListener("click", () => {
    if (!selected) return;
    try {
      if (notes.some((note) => sameExcerpt(note, selected))) notify("此处已有划线");
      else commit(record(selected));
      clearSelection();
    }
    catch (e) { notify(e.message); }
  }, { signal });
  document.getElementById("annotate-selection").addEventListener("click", write, { signal });
  deleteSelection.addEventListener("click", () => {
    const matches = notes.filter((note) => sameExcerpt(note, selected));
    if (matches.length === 1) remove(matches[0]);
    else showList(matches, "选中的标记");
  }, { signal });
  document.getElementById("close-marks").addEventListener("click", dismissMarkList, { signal });
  issueNotes.addEventListener("click", () => { dismissContents(); showList(notes, "本期笔记"); }, { signal });
  window.addEventListener("storage", (event) => {
    if (notesChangedInOtherTab(event)) reload();
  }, { signal });
  signal.addEventListener("abort", () => {
    clearTimeout(timer);
    tools.hidden = true;
    dismissMarkList();
    issueNotes.hidden = true;
    feedback.textContent = "";
    headerNote.disabled = true;
    if (editor.open) editor.close();
  }, { once: true });
  reload();

  return {
    watch(doc, locate, hitTest, clickRoot = doc) {
      const selectionChanged = () => {
        if (editor.open || signal.aborted) return;
        const selection = doc.getSelection();
        const quote = selection?.toString().trim();
        if (!quote || !selection.rangeCount) {
          if (sourceDocument !== doc) return;
          selected = sourceDocument = null;
        } else {
          dismissMarkList();
          const point = locate(selection.getRangeAt(0));
          selected = point ? { ...point, quote } : null;
          sourceDocument = doc;
        }
        tools.hidden = !selected;
        deleteSelection.hidden = !notes.some((note) => sameExcerpt(note, selected));
      };
      doc.addEventListener("selectionchange", selectionChanged, { signal });
      clickRoot.addEventListener("click", (event) => {
        if (doc.getSelection()?.toString().trim() || event.detail > 1) return;
        const ids = hitTest(event);
        if (!ids?.size) { dismissMarkList(); return; }
        event.preventDefault();
        event.stopPropagation();
        showList(notes.filter((note) => ids.has(note.id)), "选中的标记");
      }, { signal, capture: true });
    },
  };
}
