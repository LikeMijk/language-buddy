/* Language Buddy - Sentences: topics, due practice, sentence editor */
"use strict";

routes.sentences = async function sentencesHome() {
  const topics = await call("sentence_topics");
  render(`
    ${header("Sentences", "Translate whole sentences that use your grammar topics.")}
    <div class="topic-cards">${topics.map((t, i) => `
      <div class="card topic-card stagger" style="animation-delay:${i * 0.05}s">
        <div class="topic-card-main">
          <h2>${esc(t.title)}</h2>
          <p class="muted clamp">${esc(t.notes.replace(/\s+/g, " ").slice(0, 160)) || "No grammar notes yet."}</p>
          <div class="chips-row">
            <span class="tag">${plural(t.total, "sentence")}</span>
            <span class="tag ${t.due ? "warn" : ""}">${t.due} due</span>
            <span class="tag good">${t.known} known</span>
            ${t.difficult ? `<span class="tag bad">${t.difficult} difficult</span>` : ""}
          </div>
        </div>
        <div class="topic-card-actions">
          <button class="btn btn-primary btn-small" data-act="due" data-id="${t.id}" ${t.due ? "" : "disabled"}>${ICON.play}Due today (${t.due})</button>
          <button class="btn btn-ghost btn-small" data-act="all" data-id="${t.id}" ${t.total ? "" : "disabled"}>Practise all</button>
          <button class="btn btn-outline btn-small edit-only" data-act="edit" data-id="${t.id}">${ICON.edit}Edit sentences</button>
        </div>
      </div>`).join("") || `<div class="card empty-note">Create a grammar topic first (in Grammar), then add sentences here.</div>`}</div>`);
  $$("[data-act]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.id;
    if (b.dataset.act === "due") startSentencePractice(id, "Due today");
    if (b.dataset.act === "all") startSentencePractice(id, "All words");
    if (b.dataset.act === "edit") sentenceEditor(id, topics.find((t) => t.id === id).title);
  }));
};

async function startSentencePractice(topicId, practiceSet) {
  const data = await call("sentence_session", topicId, practiceSet);
  if (!data.items.length) { toast("Nothing to practise here."); return; }
  runQuiz({
    title: data.title, subtitle: practiceSet === "Due today" ? "Due today" : "All sentences",
    items: data.items.map((it) => ({ ...it, hint: "Translate into German" })),
    answerLabel: "Type the German sentence",
    check: (item, given) => call("check_sentence", given, item.answer),
    onFirst: (item, correct) => call("record_sentence", item.id, correct),
    onDone: (r) => call("finish", `Sentences: ${data.title}`, "Sentences", practiceSet === "Due today" ? "Due today" : "All sentences", r.total, r.attempts, r.firstTry),
    back: () => go("sentences"), again: () => startSentencePractice(topicId, "All words"),
  });
}

async function sentenceEditor(topicId, title) {
  render(`${header(title, "Click any cell to change a sentence. Several correct answers? Separate them with ;", { back: true })}
    <div class="card editor-card" id="editor"></div>`);
  bindBack(async () => { if (state.leaveGuard && !(await state.leaveGuard())) return; routes.sentences(); });
  const editor = new TableEditor($("#editor"), {
    columns: [
      { key: "prompt", title: "Dutch sentence", required: true, width: "36%" },
      { key: "answer", title: "German answer", required: true, width: "36%" },
      { key: "explanation", title: "Explanation (optional)" },
    ],
    names: ["sentence", "sentences"], speakColumn: 1,
    load: async () => {
      const data = await call("grammar_topics");
      const topic = data.find((t) => t.id === topicId) || { exercises: [] };
      return topic.exercises.map((e) => ({ key: e.id, values: { prompt: e.prompt, answer: e.answer, explanation: e.explanation || "" } }));
    },
    save: async (rows) => savedMessage(await call("save_sentences", topicId,
      rows.map((r) => ({ id: r.key, prompt: r.prompt, answer: r.answer, explanation: r.explanation })))),
  });
  await editor.start();
}
