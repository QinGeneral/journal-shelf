import { editNote, listNotes, notesChangedInOtherTab, saveNote } from "./notes.js";

const tools = document.getElementById("selection-tools");
const headerNote = document.getElementById("reader-note");
const feedback = document.getElementById("note-feedback");
const editor = document.getElementById("note-editor");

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
    paint(notes);
  }
  function clearSelection() {
    selected = null;
    tools.hidden = true;
    sourceDocument?.getSelection()?.removeAllRanges();
    sourceDocument = null;
  }
  function record(candidate) {
    const existing = candidate.quote && notes.find((n) => n.quote === candidate.quote &&
      JSON.stringify(n.anchor) === JSON.stringify(candidate.anchor));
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
    clearSelection();
    editNote(note, (body) => commit({ ...note, body }));
  }

  headerNote.disabled = false;
  headerNote.addEventListener("click", write, { signal });
  tools.addEventListener("pointerdown", (event) => event.preventDefault(), { signal });
  document.getElementById("underline-selection").addEventListener("click", () => {
    if (!selected) return;
    try { commit(record(selected)); clearSelection(); }
    catch (e) { notify(e.message); }
  }, { signal });
  document.getElementById("annotate-selection").addEventListener("click", write, { signal });
  window.addEventListener("storage", (event) => {
    if (notesChangedInOtherTab(event)) reload();
  }, { signal });
  signal.addEventListener("abort", () => {
    clearTimeout(timer);
    tools.hidden = true;
    feedback.textContent = "";
    headerNote.disabled = true;
    if (editor.open) editor.close();
  }, { once: true });
  reload();

  return {
    watch(doc, locate) {
      const selectionChanged = () => {
        if (editor.open || signal.aborted) return;
        const selection = doc.getSelection();
        const quote = selection?.toString().trim();
        if (!quote || !selection.rangeCount) {
          if (sourceDocument !== doc) return;
          selected = sourceDocument = null;
        } else {
          const point = locate(selection.getRangeAt(0));
          selected = point ? { ...point, quote } : null;
          sourceDocument = doc;
        }
        tools.hidden = !selected;
      };
      doc.addEventListener("selectionchange", selectionChanged, { signal });
    },
  };
}
