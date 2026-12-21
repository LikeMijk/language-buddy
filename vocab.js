/* Language Buddy - Vocabulary: folders, lists and the list editor */
"use strict";

const STATUS_KIND = { New: "new", Learning: "learning", Difficult: "difficult", Known: "known" };
const FOLDER_COLORS = [["#087A92", "Teal"], ["#F28A2E", "Orange"], ["#7357A6", "Purple"], ["#2E8B67", "Green"], ["#6E7C87", "Blue-grey"]];

routes.vocabulary = async function foldersHome() {
  const folders = await call("folders");
  const words = folders.reduce((n, f) => n + f.words, 0);
  render(`
    ${header("Vocabulary", `${plural(folders.length, "folder")} · ${plural(folders.reduce((n, f) => n + f.lists.length, 0), "list")} · ${words} words`, {
      actions: `<button class="btn btn-outline btn-small edit-only" id="newFolder">${ICON.plus}New folder</button>
                <button class="btn btn-teal btn-small" id="practiseAll">${ICON.play}Practise</button>` })}
    <div class="folder-grid">${folders.map((f, i) => `
      <button class="folder-card stagger" style="--fc:${esc(f.color)};animation-delay:${i * 0.04}s" data-folder="${esc(f.name)}">
        <div class="folder-icon">${ICON.folder}</div>
        <div class="folder-name">${esc(f.name)}</div>
        <div class="folder-meta">${plural(f.lists.length, "list")} · ${f.words} words</div>
        ${f.due ? `<span class="pill">${f.due} due</span>` : `<span class="pill done">Up to date</span>`}
      </button>`).join("")}</div>`);
  $$("[data-folder]").forEach((b) => b.addEventListener("click", () => folderPage(b.dataset.folder)));
  $("#practiseAll").addEventListener("click", () => practiceSetup({ back: () => go("vocabulary") }));
  $("#newFolder").addEventListener("click", async () => {
    const name = await promptDialog("New folder", "For example a book, course or theme.", "", "Create");
    if (!name) return;
    try { await call("create_folder", name, FOLDER_COLORS[folders.length % FOLDER_COLORS.length][0]); toast("Folder created.", "ok"); routes.vocabulary(); }
    catch (error) { toast(error.message, "bad"); }
  });
};

async function folderPage(name) {
  const folders = await call("folders");
  const folder = folders.find((f) => f.name === name);
  if (!folder) { routes.vocabulary(); return; }
  render(`
    ${header(name, `${plural(folder.lists.length, "list")} · ${folder.words} words · ${folder.due} due`, { back: true,
      actions: `<button class="btn btn-outline btn-small edit-only" id="newList">${ICON.plus}New list</button>
                <button class="btn btn-primary btn-small" id="practise">${ICON.play}Practise folder</button>` })}
    <div class="card list-card">
      ${folder.lists.map((l) => `
        <div class="list-row" data-list="${esc(l.name)}">
          <div class="list-main"><div class="list-name">${esc(l.name)}</div>
            <div class="list-meta">${l.error ? `<span class="bad-text">${esc(l.error)}</span>` : `${l.words} words · ${l.due ? `<b class="due">${l.due} due</b>` : "nothing due"}`}</div></div>
          <button class="btn btn-ghost btn-small" data-act="practise">${ICON.play}Practise</button>
          <button class="btn btn-teal btn-small edit-only" data-act="edit">${ICON.edit}Edit</button>
          <button class="mini edit-only" data-act="move" title="Move to another folder">${ICON.folder}</button>
          <button class="mini del edit-only" data-act="delete" title="Delete list">${ICON.trash}</button>
        </div>`).join("") || `<div class="empty-note">No lists in this folder yet.</div>`}
    </div>`);
  bindBack(() => go("vocabulary"));
  const back = () => folderPage(name);
  $("#practise").addEventListener("click", () => practiceSetup({ folder: name, back }));
  $("#newList").addEventListener("click", async () => {
    const listName = await promptDialog("New word list", `It will be added to ${esc(name)}.`, "", "Create");
    if (!listName) return;
    try { const created = await call("create_list", listName, name); listEditor(created, name); }
    catch (error) { toast(error.message, "bad"); }
  });
  $$(".list-row").forEach((row) => row.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const list = row.dataset.list;
    const act = button.dataset.act;
    if (act === "edit") listEditor(list, name);
    if (act === "practise") practiceSetup({ folder: name, listName: list, back });
    if (act === "move") {
      const target = await dialog({ title: `Move "${list}"`, body: "Choose a folder.", input: name, options: folders.map((f) => f.name), confirm: "Move" });
      if (target && target !== name) { await call("move_list", list, target); toast(`Moved to ${target}.`, "ok"); back(); }
    }
    if (act === "delete") {
      if (await confirmDialog(`Delete "${list}"?`, "The list and the progress of words that aren't in any other list are removed. Your daily backup still has a copy.", "Delete", true)) {
        try { await call("delete_list", list); toast("List deleted.", "ok"); back(); } catch (error) { toast(error.message, "bad"); }
      }
    }
  }));
}

async function listEditor(listName, folder) {
  render(`${header(listName, "Click any cell to change it. Add new words in the last row.", { back: true,
    actions: `<button class="btn btn-ghost btn-small" id="practiseList">${ICON.play}Practise</button>` })}
    <div class="card editor-card" id="editor"></div>`);
  const back = () => (folder ? folderPage(folder) : go("vocabulary"));
  bindBack(async () => { if (state.leaveGuard && !(await state.leaveGuard())) return; back(); });
  const editor = new TableEditor($("#editor"), {
    columns: [
      { key: "dutch", title: "Dutch", required: true, unique: true, placeholder: "New Dutch word or sentence" },
      { key: "german", title: "German", required: true, placeholder: "German translation" },
    ],
    names: ["word", "words"], speakColumn: 1, emptyText: "This list is empty. Type the first word in the last row.",
    load: async () => (await call("list_rows", listName)).map((r) => ({
      key: r.dutch, values: { dutch: r.dutch, german: r.german }, info: r.status, infoKind: STATUS_KIND[r.status] })),
    save: async (rows) => savedMessage(await call("save_list", listName, rows.map((r) => ({ key: r.key, dutch: r.dutch, german: r.german })), folder)),
  });
  await editor.start();
  $("#practiseList").addEventListener("click", async () => {
    if (state.leaveGuard && !(await state.leaveGuard())) return;
    practiceSetup({ folder, listName, back });
  });
}
