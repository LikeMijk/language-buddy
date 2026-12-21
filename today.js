/* Language Buddy - Today */
"use strict";

routes.today = async function showToday() {
  const data = await call("today");
  const a = data.activity;
  const style = state.settings.answer_style || "Typing";
  const lastText = !a.last_date ? "Not yet" : a.today_questions ? "Today" : relativeDay(a.last_date);
  const hero = data.due ? `
      <div class="eyebrow">Words due today</div>
      <div class="hero-count"><span class="num" data-count="${data.due}">0</span>
        <span class="meta">of ${data.total} words · about ${data.minutes} min</span></div>` : `
      <div class="eyebrow">Words</div>
      <div class="hero-count"><span class="num caught">${ICON.check}All caught up</span></div>
      <div class="muted">Nothing is due. You can still practise everything for extra review.</div>`;
  render(`
    ${header(data.greeting, data.date)}
    <div class="grid">
      <section class="card hero span-7 stagger">
        ${hero}
        <div class="hero-options">${segmented("dir", SHORT_DIRECTIONS)}${segmented("style", ["Typing", "Flashcards", "Multiple choice"])}</div>
        <div class="hero-actions">
          <button class="btn btn-primary" id="start">${ICON.play}${data.due ? "Start review" : "Practise all words"}</button>
          ${data.mistakes ? `<button class="btn btn-ghost" id="mistakes">Repeat mistakes (${data.mistakes})</button>` : ""}
        </div>
      </section>
      <section class="card span-5 stagger" style="animation-delay:.06s">
        <div class="streak-top"><div class="flame">${ICON.flame}</div>
          <div><div class="streak-num">${a.streak ? `${a.streak}-day streak` : "No streak yet"}</div>
          <div class="muted small">${a.streak ? (a.today_questions ? "You practised today" : "Practise today to keep it") : "Practise today to start one"}</div></div></div>
        <div class="stat-lines">
          <div class="stat-line"><span>Last practised</span><b>${lastText}</b></div>
          <div class="stat-line"><span>Answers today</span><b>${a.today_questions}</b></div>
          <div class="stat-line"><span>Answers in the last 7 days</span><b>${a.week_questions}</b></div>
        </div>
      </section>
      <section class="card span-7 stagger" style="animation-delay:.12s">
        <div class="card-title"><h2>Sentences</h2><button class="link" id="allTopics">All topics</button></div>
        ${data.topics.map((t) => `
          <div class="topic"><div class="topic-main"><div class="topic-title">${esc(t.title)}</div>
          <div class="topic-sub">${plural(t.total, "sentence")}</div></div>
          ${t.due ? `<button class="btn btn-teal btn-small" data-topic="${t.id}">${t.due} due</button>` : `<span class="pill done">Done</span>`}</div>`).join("") ||
          '<div class="muted">No grammar topics yet.</div>'}
      </section>
      <section class="card span-5 stagger" style="animation-delay:.18s">
        <div class="card-title"><h2>Next 7 days</h2>${legend()}</div>
        <div class="chart" id="chart"></div>
      </section>
    </div>`);
  const dirNow = SHORT_DIRECTIONS.some(([v]) => v === state.settings.direction) ? state.settings.direction : "Dutch → German";
  setupSegmented($("#dir"), dirNow, rememberDirection);
  setupSegmented($("#style"), style, (value) => { state.settings.answer_style = value; call("save_setting", "answer_style", value); });
  $("#start").addEventListener("click", () => startPractice({ practiceSet: data.due ? "Due today" : "All words" }));
  if ($("#mistakes")) $("#mistakes").addEventListener("click", () => startPractice({ practiceSet: "Previous mistakes" }));
  $("#allTopics").addEventListener("click", () => go("sentences"));
  $$("[data-topic]").forEach((b) => b.addEventListener("click", () => {
    state.section = "sentences"; markNav(); startSentencePractice(b.dataset.topic, "Due today");
  }));
  countUp($(".num[data-count]"));
  drawForecast($("#chart"), data.forecast);
};

function relativeDay(iso) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso + "T00:00:00")) / 864e5);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}
function legend() {
  return `<div class="legend"><span><i style="background:var(--teal)"></i>Words</span><span><i style="background:var(--orange)"></i>Sentences</span></div>`;
}
function drawForecast(element, forecast) {
  const totals = forecast.words.map((w, i) => w + forecast.sentences[i]);
  const top = Math.max(1, ...totals);
  element.innerHTML = forecast.labels.map((label, i) => {
    const w = forecast.words[i], s = forecast.sentences[i];
    const onlyOne = (w === 0) !== (s === 0);
    return `<div class="bar-col" title="${label}: ${w} words, ${s} sentences">
      <div class="bar-stack">
        <div class="bar-seg words ${onlyOne ? "only" : ""}" data-h="${(w / top) * 100}"></div>
        <div class="bar-seg sentences ${onlyOne ? "only" : ""}" data-h="${(s / top) * 100}"></div>
        <div class="bar-val" style="bottom:0">${totals[i] || ""}</div>
      </div><div class="bar-label ${i === 0 ? "today" : ""}">${label}</div></div>`;
  }).join("");
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$(".bar-col", element).forEach((column, i) => {
      $$(".bar-seg", column).forEach((seg) => (seg.style.height = seg.dataset.h + "%"));
      const value = $(".bar-val", column);
      value.style.bottom = `calc(${(totals[i] / top) * 100}% + 6px)`;
      value.style.opacity = 1;
    });
  }));
}
