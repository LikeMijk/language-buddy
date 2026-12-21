/* Language Buddy - word practice: typing, flashcards, multiple choice, all directions */
"use strict";

const DIRECTIONS = ["Dutch → German", "German → Dutch", "Both directions", "Listening: German → Dutch"];
const SETS = ["Due today", "All words", "Previous mistakes"];
const SHORT_DIRECTIONS = [["Dutch → German", "NL → DE"], ["German → Dutch", "DE → NL"], ["Both directions", "Both"]];
const normWord = (t) => String(t).toLowerCase().replace(/\s+/g, " ").trim();

function rememberDirection(value) {
  state.settings.direction = value;
  call("save_setting", "direction", value);
}

async function startPractice({ practiceSet, folder = null, listName = null, direction = null, style = null, back = null }) {
  direction = direction || state.settings.direction || "Dutch → German";
  const data = await call("session", practiceSet, folder, listName);
  if (!data.items.length) {
    toast(practiceSet === "Previous mistakes" ? "No saved mistakes here." : practiceSet === "Due today" ? "Nothing is due here." : "This list is empty.");
    return;
  }
  const s = {
    style: style || state.settings.answer_style || "Typing", direction, label: data.label, set: data.set,
    queue: data.items.slice(), pool: data.pool, total: data.items.length, done: 0, attempts: 0, firstTry: 0,
    recorded: new Set(), missed: [], current: null, busy: false, finished: false,
    back: back || (() => go("today")), again: { practiceSet, folder, listName, direction, style, back },
  };
  render(`
    <div class="practice">
      <div class="practice-top">
        <button class="icon-btn" id="quit" title="Stop (Esc)">${ICON.close}</button>
        <div class="progress"><div class="progress-fill" id="fill"></div></div>
        <div class="counter" id="counter"></div>
      </div>
      <div class="quiz-title"><b>${esc(s.label)}</b> · <span class="muted">${esc(s.direction)} · ${esc(s.set)} · ${esc(s.style)}</span></div>
      <div class="stage" id="stage"></div>
    </div>`);
  const leave = async () => s.finished || s.done === 0 || await confirmDialog("Stop this session?", "Your answers so far are kept.", "Stop");
  onLeave(leave);
  $("#quit").addEventListener("click", async () => { if (await leave()) { s.finished = true; s.back(); } });
  s.stageEl = $("#stage");
  onKeys((e) => practiceKeys(s, e));
  nextWord(s);
}

function progressOf(s) {
  $("#fill").style.width = `${(s.done / s.total) * 100}%`;
  $("#counter").textContent = `${s.done} / ${s.total}`;
}

function nextWord(s) {
  // A delayed "next card" must not draw on another screen after leaving the session.
  if (s.finished || !document.body.contains(s.stageEl)) return;
  progressOf(s);
  if (!s.queue.length) { finishPractice(s); return; }
  if (s.queue.length > 1 && s.current && s.queue[0].dutch === s.current.dutch) s.queue.push(s.queue.shift());
  const item = s.queue.shift();
  let dir = s.direction === "Both directions" ? (Math.random() < 0.5 ? "Dutch → German" : "German → Dutch") : s.direction;
  const toGerman = dir === "Dutch → German";
  // German → Dutch: several Dutch words can share one German word (de pen / de stift → der Stift);
  // any of them counts as right.
  const siblings = toGerman ? [item.dutch]
    : [item.dutch, ...s.pool.filter((p) => normWord(p.german) === normWord(item.german) && p.dutch !== item.dutch).map((p) => p.dutch)];
  s.current = { ...item, dir, listening: dir.startsWith("Listening"), siblings,
                prompt: toGerman ? item.dutch : item.german, expected: toGerman ? item.german : siblings.join(" / "),
                promptLang: toGerman ? "Dutch" : "German", answerLang: toGerman ? "German" : "Dutch" };
  s.busy = false;
  const stage = $("#stage");
  const old = $(".qcard", stage);
  const show = () => {
    stage.innerHTML = s.style === "Flashcards" ? flashHtml(s.current) : s.style === "Multiple choice" ? choiceHtml(s) : typeHtml(s.current);
    bindWord(s);
    if (s.current.listening) setTimeout(() => speak(s.current.german), 250);
  };
  if (old) { old.classList.add("leave"); setTimeout(show, 200); } else show();
}

function promptBlock(c, label) {
  if (c.listening) return `<div class="eyebrow">Listen and answer in Dutch</div>
    <button class="btn btn-ghost listen-big" id="replay">${ICON.speaker}Play again</button>`;
  return `<div class="eyebrow">${label}</div><div class="word">${esc(c.prompt)}</div>
    ${c.promptLang === "German" ? `<button class="mini listen" id="replay" title="Listen">${ICON.speaker}</button>` : ""}`;
}

function flashHtml(c) {
  return `<div class="qcard">
    <div class="flip" id="flip">
      <div class="face front">${promptBlock(c, c.promptLang)}<div class="hint">Click or press Space to turn the card</div></div>
      <div class="face back"><div class="lang">${c.answerLang}</div><div class="word">${esc(c.expected)}</div>
        ${c.listening ? `<div class="muted" style="margin-top:8px">${esc(c.german)}</div>` : ""}
        <button class="btn btn-ghost btn-small speak" id="speak">${ICON.speaker}Listen</button></div>
    </div>
    <div class="answer-row" id="grade" style="visibility:hidden">
      <button class="btn btn-dont" id="dont"><span class="kbd">1</span>Didn't know</button>
      <button class="btn btn-know" id="know"><span class="kbd">2</span>Knew it</button>
    </div>
    <div class="below-hint" id="belowHint">Space: turn card</div></div>`;
}

function typeHtml(c) {
  return `<div class="qcard"><div class="type-card" id="card">
    <div class="prompt">${promptBlock(c, "Translate into " + c.answerLang)}</div>
    <div class="input-wrap"><input class="answer-input" id="answer" placeholder="Type the ${c.answerLang}" autocomplete="off" spellcheck="false"></div>
    ${c.answerLang === "German" ? umlautChips("answer") : ""}
    <div class="feedback" id="feedback"><div class="feedback-inner" id="feedbackText"></div></div>
    <div class="type-actions"><button class="btn btn-teal" id="check">Check</button></div>
  </div><div class="below-hint">Enter: check · Enter again: next</div></div>`;
}

function choiceOptions(s) {
  const c = s.current;
  const side = c.answerLang === "German" ? "german" : "dutch";
  const norm = (t) => t.toLowerCase().replace(/\s+/g, " ").trim();
  const seen = new Set([norm(c.expected), ...(side === "dutch" ? c.siblings.map(norm) : [])]);
  const pool = s.pool.map((p) => p[side]).filter((t) => { const k = norm(t); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const options = [c.expected, ...pool.slice(0, 3)];
  for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
  return options;
}

function choiceHtml(s) {
  s.options = choiceOptions(s);
  return `<div class="qcard"><div class="type-card" id="card">
    <div class="prompt">${promptBlock(s.current, "Choose the " + s.current.answerLang)}</div>
    <div class="choices four">${s.options.map((o, i) => `<button class="choice" data-i="${i}"><span class="kbd">${i + 1}</span>${esc(o)}</button>`).join("")}</div>
    <div class="feedback" id="feedback"><div class="feedback-inner" id="feedbackText"></div></div>
  </div><div class="below-hint">Keys 1–${s.options.length}</div></div>`;
}

function bindWord(s) {
  const c = s.current;
  const replay = $("#replay");
  if (replay) replay.addEventListener("click", (e) => { e.stopPropagation(); speak(c.german); });
  if (s.style === "Flashcards") {
    $("#flip").addEventListener("click", (e) => { if (!e.target.closest("button")) flipCard(s); });
    $("#speak").addEventListener("click", () => speak(c.german));
    $("#dont").addEventListener("click", () => gradeWord(s, false, 0));
    $("#know").addEventListener("click", () => gradeWord(s, true, 0));
  } else if (s.style === "Multiple choice") {
    $$(".choice").forEach((b) => b.addEventListener("click", () => chooseWord(s, Number(b.dataset.i))));
  } else {
    bindChips($("#stage"));
    const input = $("#answer");
    input.focus();
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submitWord(s); } });
    $("#check").addEventListener("click", () => submitWord(s));
  }
}

function flipCard(s) {
  const card = $("#flip");
  if (!card || card.classList.contains("flipped")) return;
  card.classList.add("flipped");
  $("#grade").style.visibility = "visible";
  $("#grade").animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "ease-out" });
  $("#belowHint").textContent = "1: didn't know · 2: knew it";
  if (!s.current.listening) speak(s.current.german, true);
}

async function submitWord(s) {
  if (s.busy === "next") { nextWord(s); return; }
  if (s.busy) return;
  const input = $("#answer");
  const given = input.value.trim();
  if (!given) return;
  s.busy = true;
  const result = await call("check_answer", given, s.current.expected);
  showFeedback(s, result, given);
  input.readOnly = true;
  if (result.correct) gradeWord(s, true, 750);
  else {
    gradeWord(s, false, null);
    s.busy = "next";
    $("#check").textContent = "Next";
    input.focus();
  }
}

function showFeedback(s, result, given) {
  const card = $("#card"), feedback = $("#feedback"), text = $("#feedbackText");
  card.classList.remove("ok", "bad", "near", "shake"); void card.offsetWidth;
  feedback.className = "feedback show " + (result.correct ? "ok" : result.near ? "near" : "bad");
  if (result.correct) { card.classList.add("ok"); text.innerHTML = `Correct! <b>${esc(s.current.expected)}</b>`; }
  else {
    card.classList.add(result.near ? "near" : "bad", "shake");
    text.innerHTML = `${result.near ? "Almost. Check the spelling:" : "Not quite. The answer is:"}
      <span class="answer">${esc(s.current.expected)}</span>
      ${given !== null ? `<span class="small">You wrote: <s>${esc(given)}</s></span>` : ""}`;
  }
}

function chooseWord(s, index) {
  if (s.busy) return;
  s.busy = true;
  const correct = s.options[index] === s.current.expected;
  $$(".choice").forEach((b, i) => {
    b.disabled = true;
    if (s.options[i] === s.current.expected) b.classList.add("right");
    else if (i === index) b.classList.add("wrong"); else b.classList.add("dim");
  });
  showFeedback(s, { correct, near: false }, null);
  if (correct) gradeWord(s, true, 700);
  else { gradeWord(s, false, null); s.busy = "next"; $("#feedbackText").insertAdjacentHTML("beforeend", '<span class="small">Space or Enter: next</span>'); }
}

function gradeWord(s, correct, delay) {
  if (s.style === "Flashcards") { if (s.busy) return; s.busy = true; }
  const item = s.current;
  s.attempts += 1;
  if (!s.recorded.has(item.dutch)) {
    s.recorded.add(item.dutch);
    if (correct) s.firstTry += 1; else s.missed.push(item);
    call("record", item.dutch, correct);  // the first answer drives the schedule
  }
  if (correct) s.done += 1;
  else {
    const at = Math.min(s.queue.length, 2 + Math.floor(Math.random() * Math.max(1, s.queue.length - 1)));
    s.queue.splice(at, 0, { dutch: item.dutch, german: item.german });
  }
  progressOf(s);
  if (delay !== null) setTimeout(() => nextWord(s), delay);
}

function practiceKeys(s, e) {
  if (s.finished) return;
  if (e.key === "Escape") { $("#quit").click(); return; }
  if (s.style === "Flashcards") {
    const flipped = $("#flip") && $("#flip").classList.contains("flipped");
    if ((e.key === " " || e.key === "Enter") && !flipped) { e.preventDefault(); flipCard(s); }
    else if (flipped && e.key === "1") gradeWord(s, false, 0);
    else if (flipped && e.key === "2") gradeWord(s, true, 0);
  } else if (s.style === "Multiple choice") {
    if (s.busy === "next" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); nextWord(s); return; }
    const n = Number(e.key);
    if (!s.busy && n >= 1 && n <= (s.options || []).length) chooseWord(s, n - 1);
  }
}

async function finishPractice(s) {
  s.finished = true;
  await call("finish", s.label, s.direction, s.set, s.total, s.attempts, s.firstTry);
  showResults({
    total: s.total, attempts: s.attempts, firstTry: s.firstTry, unit: "words",
    subtitle: `${s.label} · ${s.style}`,
    missed: s.missed.map((m) => m.dir === "Dutch → German" ? [m.dutch, m.german] : [m.german, m.expected]),
    actions: [
      s.missed.length ? ["Practise mistakes again", "btn-primary", () => startPractice({ ...s.again, practiceSet: "Previous mistakes" })] : null,
      ["Done", "btn-outline", s.back],
    ].filter(Boolean),
  });
}

/** Practice setup for a folder or a single list. */
async function practiceSetup({ folder = null, listName = null, back }) {
  const folders = await call("folders");
  const lists = folder ? (folders.find((f) => f.name === folder) || { lists: [] }).lists : folders.flatMap((f) => f.lists);
  const allLabel = folder ? `All lists in ${folder}` : "All word lists";
  const sources = [["__all__", allLabel], ...lists.map((l) => [l.name, `${l.name} (${l.words} words, ${l.due} due)`])];
  render(`
    ${header("Start a practice session", folder || "All your word lists", { back: true })}
    <div class="card form-card">
      <label class="label">Words</label>${select("src", sources, listName || "__all__")}
      <label class="label">Direction</label>${select("dir", DIRECTIONS, DIRECTIONS.includes(state.settings.direction) ? state.settings.direction : DIRECTIONS[0])}
      <label class="label">Which words</label>${segmented("set", SETS)}
      <label class="label">Answer style</label>${segmented("sty", ["Typing", "Flashcards", "Multiple choice"])}
      <div class="form-actions"><button class="btn btn-primary" id="go">${ICON.play}Start</button></div>
    </div>`);
  bindBack(back);
  let practiceSet = "Due today", style = state.settings.answer_style || "Typing";
  setupSegmented($("#set"), practiceSet, (v) => (practiceSet = v));
  $("#dir").addEventListener("change", () => rememberDirection($("#dir").value));
  setupSegmented($("#sty"), style, (v) => { style = v; state.settings.answer_style = v; call("save_setting", "answer_style", v); });
  $("#go").addEventListener("click", () => {
    const src = $("#src").value;
    startPractice({ practiceSet, folder: src === "__all__" ? folder : null, listName: src === "__all__" ? null : src,
                    direction: $("#dir").value, style, back });
  });
}
