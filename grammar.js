/* Language Buddy - Grammar: topics, notes, form tables and forms practice */
"use strict";

routes.grammar = async function grammarHome() {
  const topics = await call("grammar_topics");
  render(`
    ${header("Grammar", "Your grammar notes and form tables (articles, endings, verb forms).", {
      actions: `<button class="btn btn-teal btn-small edit-only" id="newTopic">${ICON.plus}New topic</button>` })}
    <div class="topic-cards">${topics.map((t, i) => `
      <button class="card topic-card clickable stagger" style="animation-delay:${i * 0.05}s" data-id="${t.id}">
        <div class="topic-card-main">
          <h2>${esc(t.title)}</h2>
          <p class="muted clamp">${esc(t.notes.replace(/\s+/g, " ").slice(0, 180)) || "No notes yet."}</p>
          <div class="chips-row"><span class="tag">${plural(t.tables.length, "table")}</span>
            <span class="tag">${plural(t.tables.reduce((n, tb) => n + tb.rows.length, 0), "form")}</span>
            <span class="tag">${plural(t.exercises.length, "sentence")}</span></div>
        </div>
        <span class="chev">›</span>
      </button>`).join("") || `<div class="card empty-note">No grammar topics yet.</div>`}</div>`);
  $$("[data-id]").forEach((b) => b.addEventListener("click", () => topicPage(b.dataset.id)));
  $("#newTopic").addEventListener("click", async () => {
    const title = await promptDialog("New grammar topic", "For example: Dativ, Perfekt or Modal verbs.", "", "Create");
    if (!title) return;
    try { topicPage(await call("save_topic", null, title, "")); } catch (error) { toast(error.message, "bad"); }
  });
};

async function topicPage(topicId) {
  const topic = (await call("grammar_topics")).find((t) => t.id === topicId);
  if (!topic) { routes.grammar(); return; }
  const forms = topic.tables.reduce((n, tb) => n + tb.rows.length, 0);
  render(`
    ${header(topic.title, `${plural(topic.tables.length, "table")} · ${plural(forms, "form")}`, { back: true,
      actions: `<button class="btn btn-outline btn-small edit-only" id="rename">${ICON.edit}Rename</button>
                <button class="btn btn-primary btn-small" id="practiseAll" ${forms ? "" : "disabled"}>${ICON.play}Practise all forms</button>` })}
    <div class="grid">
      <section class="card span-5 notes-card">
        <div class="card-title"><h2>Notes</h2><button class="link edit-only" id="editNotes">Edit</button></div>
        <div class="notes">${esc(topic.notes) || '<span class="muted">No notes yet. Click Edit to add the rule and examples.</span>'}</div>
      </section>
      <section class="span-7 tables-col">
        ${topic.tables.map((tb) => `
          <div class="card form-table" data-table="${tb.id}">
            <div class="card-title"><h2>${esc(tb.title)}</h2>
              <div class="row-actions">
                <button class="btn btn-ghost btn-small" data-act="practise" ${tb.rows.length ? "" : "disabled"}>${ICON.play}Practise</button>
                <button class="mini edit-only" data-act="edit" title="Edit table">${ICON.edit}</button>
                <button class="mini del edit-only" data-act="delete" title="Delete table">${ICON.trash}</button></div></div>
            <div class="forms">${tb.rows.map((r) => `<div class="form-row"><span>${esc(r.dutch)}</span><b>${esc(r.german)}</b></div>`).join("") || '<span class="muted">Empty table.</span>'}</div>
          </div>`).join("")}
        <button class="add-tile edit-only" id="newTable">${ICON.plus}New table</button>
        <button class="link danger edit-only" id="deleteTopic">Delete this topic</button>
      </section>
    </div>`);
  bindBack(() => go("grammar"));
  const refresh = () => topicPage(topicId);
  $("#rename").addEventListener("click", async () => {
    const title = await promptDialog("Rename topic", "", topic.title);
    if (title) { await call("save_topic", topicId, title, topic.notes); refresh(); }
  });
  $("#editNotes").addEventListener("click", async () => {
    const notes = await dialog({ title: "Grammar notes", body: "Ctrl+Enter to save.", input: topic.notes, textarea: true, confirm: "Save" });
    if (notes !== null) { await call("save_topic", topicId, topic.title, notes); toast("Notes saved.", "ok"); refresh(); }
  });
  $("#practiseAll").addEventListener("click", () => practiseForms(topic, null));
  $("#newTable").addEventListener("click", async () => {
    const title = await promptDialog("New table", "For example: sein – zijn, or Dativ articles.", "", "Create");
    if (title) tableEditor(topic, await call("save_table", topicId, null, title, []), title);
  });
  $("#deleteTopic").addEventListener("click", async () => {
    if (await confirmDialog(`Delete "${topic.title}"?`, "Its notes, tables and sentences are removed. Your daily backup still has a copy.", "Delete", true)) {
      await call("delete_topic", topicId); toast("Topic deleted.", "ok"); routes.grammar();
    }
  });
  $$(".form-table").forEach((card) => card.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const table = topic.tables.find((tb) => tb.id === card.dataset.table);
    if (button.dataset.act === "practise") practiseForms(topic, table);
    if (button.dataset.act === "edit") tableEditor(topic, table.id, table.title);
    if (button.dataset.act === "delete" && await confirmDialog(`Delete "${table.title}"?`, "", "Delete", true)) {
      await call("delete_table", topicId, table.id); refresh();
    }
  }));
}

async function practiseForms(topic, table) {
  const items = await call("form_items", topic.id, table ? table.id : null);
  runQuiz({
    title: table ? table.title : topic.title, subtitle: "Forms", items,
    answerLabel: "Type the German form",
    check: (item, given) => call("check_drill", item, given),
    onDone: (r) => call("finish", `Grammar: ${topic.title}`, "Forms", table ? table.title : "All forms", r.total, r.attempts, r.firstTry),
    back: () => topicPage(topic.id), again: () => practiseForms(topic, table),
  });
}

async function tableEditor(topic, tableId, title) {
  render(`${header(title, topic.title, { back: true, actions: `<button class="btn btn-outline btn-small" id="renameTable">${ICON.edit}Rename</button>` })}
    <div class="card editor-card" id="editor"></div>`);
  let currentTitle = title;
  bindBack(async () => { if (state.leaveGuard && !(await state.leaveGuard())) return; topicPage(topic.id); });
  const load = async () => {
    const t = (await call("grammar_topics")).find((x) => x.id === topic.id);
    const table = t && t.tables.find((x) => x.id === tableId);
    return (table ? table.rows : []).map((r) => ({ key: r.id, values: { dutch: r.dutch, german: r.german } }));
  };
  const editor = new TableEditor($("#editor"), {
    columns: [
      { key: "dutch", title: "Dutch / description", required: true, placeholder: "e.g. ik ben, or Mannelijk (de)" },
      { key: "german", title: "German form", required: true, placeholder: "e.g. ich bin, or den" },
    ],
    names: ["form", "forms"], speakColumn: 1, load,
    save: async (rows) => {
      await call("save_table", topic.id, tableId, currentTitle, rows.map((r) => ({ id: r.key, dutch: r.dutch, german: r.german })));
      return "Table saved.";
    },
  });
  await editor.start();
  $("#renameTable").addEventListener("click", async () => {
    const name = await promptDialog("Rename table", "", currentTitle);
    if (!name) return;
    currentTitle = name;
    $(".page-head h1").textContent = name;
    const rows = editor.rows.filter((r) => !r.deleted && r.key !== null).map((r) => ({ id: r.key, dutch: r.original[0], german: r.original[1] }));
    await call("save_table", topic.id, tableId, currentTitle, rows);
    toast("Renamed.", "ok");
  });
}
