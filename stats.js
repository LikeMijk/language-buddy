/* Language Buddy - Statistics */
"use strict";

routes.statistics = async function statistics() {
  const d = await call("statistics");
  render(`
    ${header("Statistics", "Your progress, consistency and the words that need attention.")}
    <div class="metric-row">
      ${metric(d.words_learned, "Words known", "var(--green)")}
      ${metric(d.words_learning, "Still learning", "var(--orange)")}
      ${metric(d.sentences_known, "Sentences known", "var(--purple)")}
      ${metric(d.sessions_completed, "Sessions", "var(--teal)")}
      ${metric(d.overall_accuracy, "First-try accuracy", "var(--orange)", "%")}
    </div>
    <div class="grid">
      <section class="card span-7"><div class="card-title"><h2>Accuracy over time</h2><span class="muted small">last ${d.accuracy_history.length} sessions</span></div>
        <div id="accuracy" class="line-chart"></div></section>
      <section class="card span-5"><div class="card-title"><h2>Activity</h2>${segmented("range", ["Daily", "Weekly"])}</div>
        <div class="chart" id="activity"></div></section>
      <section class="card span-5"><div class="card-title"><h2>Next 7 days</h2>${legend()}</div><div class="chart" id="forecast"></div></section>
      <section class="card span-7"><div class="card-title"><h2>Most difficult words</h2><span class="muted small">${d.words_new} words not started yet</span></div>
        ${d.difficult_words.map((w) => `<div class="difficult"><div><b>${esc(w.dutch)}</b><span class="muted"> · ${esc(w.german)}</span></div>
          <span class="pill bad">${plural(w.mistakes, "mistake")}</span></div>`).join("") || '<div class="muted">No mistakes recorded yet.</div>'}
      </section>
    </div>`);
  $$(".metric b[data-count]").forEach((el) => countUp(el));
  drawLine($("#accuracy"), d.accuracy_history.map((s) => s.first_try_accuracy ?? 0), d.accuracy_history.map((s) => String(s.completed_at || "").slice(5, 10)));
  const activity = (range) => drawBars($("#activity"), (range === "Daily" ? d.daily_activity : d.weekly_activity));
  setupSegmented($("#range"), "Daily", activity);
  activity("Daily");
  drawForecast($("#forecast"), d.forecast);
};

function metric(value, label, color, suffix = "") {
  return `<div class="metric stagger" style="--mc:${color}"><b data-count="${value}">0</b>${suffix}<span>${label}</span></div>`;
}

function drawBars(element, items) {
  const top = Math.max(1, ...items.map((i) => i.words));
  element.innerHTML = items.map((it, i) => `<div class="bar-col" title="${it.date}: ${it.words}">
      <div class="bar-stack"><div class="bar-seg words only" data-h="${(it.words / top) * 100}"></div>
      <div class="bar-val" style="bottom:0">${it.words || ""}</div></div>
      <div class="bar-label ${i === items.length - 1 ? "today" : ""}">${esc(it.label)}</div></div>`).join("");
  requestAnimationFrame(() => requestAnimationFrame(() => $$(".bar-col", element).forEach((col, i) => {
    $(".bar-seg", col).style.height = $(".bar-seg", col).dataset.h + "%";
    const v = $(".bar-val", col); v.style.bottom = `calc(${(items[i].words / top) * 100}% + 6px)`; v.style.opacity = 1;
  })));
}

function drawLine(element, values, labels) {
  if (!values.length) { element.innerHTML = '<div class="muted">Complete a few sessions to see your accuracy here.</div>'; return; }
  const w = 600, h = 190, pad = 26;
  const x = (i) => pad + (values.length === 1 ? (w - 2 * pad) / 2 : (i * (w - 2 * pad)) / (values.length - 1));
  const y = (v) => h - pad - (v / 100) * (h - 2 * pad);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const area = `${pad},${h - pad} ${points} ${x(values.length - 1)},${h - pad}`;
  element.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--orange)" stop-opacity=".28"/><stop offset="1" stop-color="var(--orange)" stop-opacity="0"/></linearGradient></defs>
    ${[0, 50, 100].map((g) => `<line x1="${pad}" x2="${w - pad}" y1="${y(g)}" y2="${y(g)}" class="gridline"/><text x="2" y="${y(g) + 4}" class="axis">${g}</text>`).join("")}
    <polygon points="${area}" fill="url(#fade)" class="area"/>
    <polyline points="${points}" class="line" pathLength="1"/>
    ${values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" class="dot"><title>${labels[i]}: ${v}%</title></circle>`).join("")}
  </svg>`;
}
