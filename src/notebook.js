import { downloadNotes, editNote, getNote, groupNotes, listNotes, noteRoute, removeNote, saveNote } from "./notes.js";

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function showNotebook(main, openLocal) {
  main.innerHTML = '<div class="title-block notebook-title"><div><h1>笔记</h1><p>划线与笔记保存在当前浏览器中。</p></div><button id="export-notes" class="primary">导出全部笔记为 Markdown</button></div>';
  const download = document.getElementById("export-notes");
  let notes;
  try { notes = listNotes(); } catch {
    download.disabled = true;
    main.append(element("p", "无法读取本机笔记，请检查浏览器的站点存储权限。"));
    return;
  }
  download.disabled = !notes.length;
  download.onclick = () => downloadNotes(listNotes());
  if (!notes.length) main.append(element("p", "还没有笔记。阅读时选中文字即可划线，或点「记笔记」记录想法。", "notes-empty"));
  for (const [publication, issues] of groupNotes(notes)) {
    const section = element("section", "", "notebook-group");
    section.append(element("h2", publication));
    for (const records of issues.values()) {
      const issue = element("section", "", "notebook-issue");
      issue.append(element("h3", records[0].issueTitle));
      for (const note of records) {
        const entry = element("article", "", "note-card");
        entry.append(element("small", note.format.toUpperCase() + " · " + note.location + " · " + new Date(note.created).toLocaleDateString("zh-CN")));
        if (note.quote) {
          const quote = element("blockquote");
          quote.append(element("mark", note.quote, "quote-ink"));
          entry.append(quote);
        }
        if (note.body) entry.append(element("p", note.body, "note-text"));
        const actions = element("div", "", "note-actions");
        const source = element(note.issueId ? "a" : "button", note.issueId ? "回到原文" : "打开原文件");
        if (note.issueId) source.href = noteRoute(note);
        else source.onclick = () => openLocal(note);
        const edit = element("button", note.body ? "编辑" : "添加笔记");
        edit.onclick = () => editNote(note, (body) => {
          if (!body && !note.quote) throw new Error("请输入笔记内容。");
          const saved = getNote(note.id);
          if (!saved) throw new Error("这条笔记已被删除。");
          saveNote({ ...saved, body });
          showNotebook(main, openLocal);
        });
        const remove = element("button", "删除");
        remove.onclick = () => {
          if (!confirm("删除这条划线或笔记？")) return;
          try { removeNote(note.id); } catch { alert("删除失败，请检查站点存储权限。"); return; }
          showNotebook(main, openLocal);
        };
        actions.append(source, edit, remove);
        entry.append(actions);
        issue.append(entry);
      }
      section.append(issue);
    }
    main.append(section);
  }
}
