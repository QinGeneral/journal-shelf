const prefix = "folio:annotation:v1:";

export function getNote(id) {
  return JSON.parse(localStorage.getItem(prefix + id));
}

export function listNotes() {
  const notes = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) {
      const note = JSON.parse(localStorage.getItem(key));
      if (note) notes.push(note);
    }
  }
  return notes.sort((a, b) => b.created.localeCompare(a.created) || a.id.localeCompare(b.id));
}

export function saveNote(note) {
  try {
    localStorage.setItem(prefix + note.id, JSON.stringify(note));
  } catch {
    throw new Error("保存失败，请检查浏览器是否允许本站存储，以及剩余空间。");
  }
}

export function removeNote(id) {
  localStorage.removeItem(prefix + id);
}

export function sameExcerpt(note, selection) {
  if (!selection?.quote || note.quote !== selection.quote) return false;
  const a = note.anchor, b = selection.anchor;
  if (a.cfi || b.cfi) return a.cfi === b.cfi;
  if (!a.marks?.length || a.marks.length !== b.marks?.length) return false;
  return a.marks.every((part, i) => {
    const other = b.marks[i];
    if (part.page !== other.page) return false;
    if (part.start !== undefined && other.start !== undefined) {
      return part.start === other.start && part.end === other.end;
    }
    // Older PDF notes only have page-relative rectangles. Allow for subpixel
    // rounding when the same words are selected at a different reading width.
    const near = (rect, next) => rect?.every((v, k) => Math.abs(v - next[k]) < 0.0015);
    return near(part.rects[0], other.rects[0]) && near(part.rects.at(-1), other.rects.at(-1));
  });
}

export function notesChangedInOtherTab(event) {
  return event.key === null || event.key.startsWith(prefix);
}

export function groupNotes(notes) {
  const groups = new Map();
  for (const note of notes) {
    if (!groups.has(note.publication)) groups.set(note.publication, new Map());
    const issues = groups.get(note.publication);
    const key = note.issueId || note.bookKey;
    if (!issues.has(key)) issues.set(key, []);
    issues.get(key).push(note);
  }
  return groups;
}

export function noteRoute(note) {
  return "#read/" + encodeURIComponent(note.issueId || "local") + "/" + note.format + "/" + note.id;
}

function heading(value) {
  return value.replace(/[\r\n]+/g, " ").replace(/[\\`*_\[\]<>#]/g, "\\$&");
}

// Markdown is portable. Its links carry a reading position rather than relying
// on the presence of a note ID in the browser that opens the exported file.
function exportLink(note) {
  const params = new URLSearchParams();
  if (note.format === "epub") params.set("cfi", note.anchor.cfi);
  else {
    params.set("page", note.anchor.page);
    if (Number.isFinite(note.anchor.top)) params.set("top", note.anchor.top);
  }
  return new URL("#read/" + encodeURIComponent(note.issueId) + "/" + note.format + "?" + params, location.href).href;
}

export function readAnchor(format, query) {
  const values = new URLSearchParams(query);
  if (format === "epub") {
    const cfi = values.get("cfi");
    return cfi?.startsWith("epubcfi(") && cfi.endsWith(")") ? { cfi } : null;
  }
  const page = Number(values.get("page"));
  if (!Number.isInteger(page) || page < 1) return null;
  const top = values.has("top") ? Number(values.get("top")) : undefined;
  return { page, top: Number.isFinite(top) ? top : undefined };
}

export function downloadNotes(notes) {
  const lines = ["# 刊架阅读笔记", ""];
  for (const [publication, issues] of groupNotes(notes)) {
    lines.push("## " + heading(publication), "");
    for (const records of issues.values()) {
      lines.push("### " + heading(records[0].issueTitle), "");
      for (const note of records) {
        const label = heading(note.location) + " · " + note.format.toUpperCase();
        lines.push((note.issueId ? "[" + label + "](" + exportLink(note) + ")" : label) + " · " + note.created.slice(0, 10), "");
        if (note.quote) lines.push(...note.quote.split(/\r?\n/).map((line) => "> " + line), "");
        if (note.body) lines.push(note.body, "");
      }
    }
  }
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "刊架阅读笔记-" + new Date().toISOString().slice(0, 10) + ".md";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const editor = document.getElementById("note-editor");
const body = document.getElementById("note-body");
const error = document.getElementById("note-error");
let submit;

export function editNote(note, onSave) {
  const quote = document.getElementById("editor-quote");
  quote.querySelector("mark").textContent = note.quote;
  quote.hidden = !note.quote;
  document.getElementById("editor-location").textContent = note.issueTitle + " · " + note.location;
  body.value = note.body;
  error.hidden = true;
  submit = onSave;
  editor.showModal();
  body.focus();
}

document.getElementById("note-cancel").onclick = () => editor.close();
editor.addEventListener("close", () => { submit = null; });
document.getElementById("note-form").onsubmit = (event) => {
  event.preventDefault();
  try {
    submit(body.value.trim());
    editor.close();
  } catch (e) {
    error.textContent = e.message;
    error.hidden = false;
  }
};
