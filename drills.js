/* Language Buddy - Drills: der/die/das, plurals, conjugation */
"use strict";

const DRILLS = {
  articles: { title: "Articles", sub: "der, die or das? Choose the article of each noun.", icon: "book", color: "var(--orange)" },
  plurals: { title: "Plurals", sub: "Type the plural, e.g. der Antrag → die Anträge.", icon: "list", color: "var(--teal)" },
  conjugation: { title: "Conjugation", sub: "Type the verb form for each pronoun, from your verb tables.", icon: "grid", color: "var(--purple)" },
};
const ARTICLE_COLORS = { der: "#2F6FB5", die: "#C94B4B", das: "#2E8B67" };
const drillState = { source: "", size: 20 };

routes.drills = async function drillsHome() {
  const folders = await call("folders");
  const counts = {};
  for (const kind of Object.keys(DRILLS)) counts[kind] = (await call("drill_items", kind, drillState.source || null)).length;
  render(`
    ${header("Drills", "Short focused rounds on the parts of German that Dutch speakers find hardest.")}
    <div class="card options-card">
      <div><label class="label">Words from</label>${select("source", [["", "All word lists"], ...folders.map((f) => [f.name, f.name])], drillState.source)}</div>
      <div><label class="label">Round</label>${segmented("size", ["20", "50", "All"])}</div>
    </div>
    <div class="drill-grid">${Object.entries(DRILLS).map(([kind, d], i) => `
      <div class="card drill-card stagger" style="--dc:${d.color};animation-delay:${i * 0.05}s">
        <div class="drill-icon">${ICON[d.icon]}</div>
        <h2>${d.title}</h2><p class="muted">${d.sub}</p>
        <div class="drill-foot"><span class="muted small">${counts[kind]} available${kind === "conjugation" ? " from your verb tables" : ""}</span>
          <button class="btn btn-teal btn-small" data-kind="${kind}" ${counts[kind] ? "" : "disabled"}>${ICON.play}Start</button></div>
      </div>`).join("")}</div>
    <p class="muted small note">Articles use nouns written with der/die/das in your lists; plurals need entries like
      “der Antrag/die Anträge”; conjugation uses Grammar tables with rows like “du bist”.</p>`);
  $("#source").addEventListener("change", (e) => { drillState.source = e.target.value; routes.drills(); });
  setupSegmented($("#size"), drillState.size === null ? "All" : String(drillState.size), (v) => (drillState.size = v === "All" ? null : Number(v)));
  $$("[data-kind]").forEach((b) => b.addEventListener("click", () => startDrill(b.dataset.kind)));
};

async function startDrill(kind) {
  const all = await call("drill_items", kind, drillState.source || null);
  const items = drillState.size ? all.slice(0, drillState.size) : all;
  const sourceLabel = kind === "conjugation" ? "Verb tables" : drillState.source || "All word lists";
  runQuiz({
    title: DRILLS[kind].title, subtitle: sourceLabel, items, choiceColors: ARTICLE_COLORS,
    answerLabel: kind === "plurals" ? "Type the plural" : "Type the verb form",
    check: (item, given) => call("check_drill", item, given),
    onDone: (r) => call("finish", `Drill: ${DRILLS[kind].title}`, "Drill", sourceLabel, r.total, r.attempts, r.firstTry),
    back: () => go("drills"), again: () => startDrill(kind),
  });
}
