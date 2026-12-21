/* Language Buddy - shared quiz engine (drills, grammar forms, sentences) + results screen */
"use strict";

/**
 * items:   [{prompt, subprompt?, hint?, answer, choices?, explanation?, id?}]
 * check:   async (item, given) => {correct, near}
 * onFirst: optional (item, correct) => void   (first answer, for scheduling)
 * onDone:  async ({total, attempts, firstTry, missed}) => void
 */
function runQuiz({ title, subtitle = "", items, check, onFirst = null, onDone = null, back,
                   choiceColors = {}, again = null, answerLabel = "Type the answer" }) {
  const q = { queue: items.slice(), total: items.length, done: 0, attempts: 0, firstTry: 0,
              answered: new Set(), missed: [], item: null, busy: false, finished: false };
  render(`
    <div class="practice">
      <div class="practice-top">
        <button class="icon-btn" id="quit" title="Stop (Esc)">${ICON.close}</button>
        <div class="progress"><div class="progress-fill" id="fill"></div></div>
        <div class="counter" id="counter"></div>
      </div>
      <div class="quiz-title"><b>${esc(title)}</b>${subtitle ? ` · <span class="muted">${esc(subtitle)}</span>` : ""}</div>
      <div class="stage" id="stage"></div>
    </div>`);
  const leave = async () => q.finished || q.done === 0 || await confirmDialog("Stop this round?", "Your answers so far are kept.", "Stop");
  onLeave(leave);
  $("#quit").addEventListener("click", async () => { if (await leave()) { q.finished = true; back(); } });
  const progress = () => {
    $("#fill").style.width = `${(q.done / q.total) * 100}%`;
    $("#counter").textContent = `${q.done} / ${q.total}`;
  };
  const keyOf = (item) => item.id || `${item.prompt}|${item.subprompt || ""}`;

  const stageEl = $("#stage");
  function next() {
    if (q.finished || !document.body.contains(stageEl)) return;
    progress();
    if (!q.queue.length) { finish(); return; }
    if (q.queue.length > 1 && q.item && keyOf(q.queue[0]) === keyOf(q.item)) q.queue.push(q.queue.shift());
    q.item = q.queue.shift();
    q.busy = false;
    const stage = $("#stage");
    const old = $(".qcard", stage);
    const show = () => {
      const it = q.item;
      stage.innerHTML = `<div class="qcard"><div class="type-card" id="card">
        <div class="prompt">${it.hint ? `<div class="eyebrow">${esc(it.hint)}</div>` : ""}
          <div class="word">${esc(it.prompt)}</div>${it.subprompt ? `<div class="subprompt">${esc(it.subprompt)}</div>` : ""}</div>
        ${it.choices ? `<div class="choices">${it.choices.map((c, i) => `<button class="choice" data-choice="${esc(c)}"
            style="${choiceColors[c] ? `--c:${choiceColors[c]}` : ""}"><span class="kbd">${i + 1}</span>${esc(c)}</button>`).join("")}</div>`
          : `<div class="input-wrap"><input class="answer-input" id="answer" placeholder="${esc(answerLabel)}" autocomplete="off" spellcheck="false"></div>
             ${umlautChips("answer")}`}
        <div class="feedback" id="feedback"><div class="feedback-inner" id="feedbackText"></div></div>
        ${it.choices ? "" : `<div class="type-actions"><button class="btn btn-teal" id="check">Check</button></div>`}
      </div><div class="below-hint">${it.choices ? `Keys 1–${it.choices.length}` : "Enter: check · Enter again: next"}</div></div>`;
      bindChips(stage);
      if (it.choices) $$(".choice", stage).forEach((b) => b.addEventListener("click", () => answer(b.dataset.choice)));
      else {
        const input = $("#answer");
        input.focus();
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
        $("#check").addEventListener("click", submit);
      }
    };
    if (old) { old.classList.add("leave"); setTimeout(show, 200); } else show();
  }

  function submit() {
    if (q.busy === "next") { next(); return; }
    const value = $("#answer").value.trim();
    if (value) answer(value);
  }

  async function answer(given) {
    if (q.busy) return;
    q.busy = true;
    const it = q.item;
    const result = await check(it, given);
    q.attempts += 1;
    const first = !q.answered.has(keyOf(it));
    q.answered.add(keyOf(it));
    if (first) { if (result.correct) q.firstTry += 1; else q.missed.push(it); if (onFirst) onFirst(it, result.correct); }
    const card = $("#card"), feedback = $("#feedback"), text = $("#feedbackText");
    card.classList.remove("ok", "bad", "near", "shake"); void card.offsetWidth;
    feedback.className = "feedback show " + (result.correct ? "ok" : result.near ? "near" : "bad");
    if (it.choices) $$(".choice").forEach((b) => {
      b.disabled = true;
      if (b.dataset.choice === it.answer) b.classList.add("right");
      else if (b.dataset.choice === given) b.classList.add("wrong");
      else b.classList.add("dim");
    });
    const explanation = it.explanation ? `<span class="explain">${esc(it.explanation)}</span>` : "";
    if (result.correct) {
      q.done += 1;
      card.classList.add("ok");
      text.innerHTML = `Correct! <b>${esc(it.full || it.answer.split(";")[0])}</b>`;
      if ($("#answer")) $("#answer").readOnly = true;
      progress();
      setTimeout(next, 700);
    } else {
      card.classList.add(result.near ? "near" : "bad", "shake");
      text.innerHTML = `${result.near ? "Almost. Check the spelling:" : "Not quite. The answer is:"}
        <span class="answer">${esc(it.full || it.answer.split(";")[0].trim())}</span>${explanation}`;
      const at = Math.min(q.queue.length, 2 + Math.floor(Math.random() * Math.max(1, q.queue.length - 1)));
      q.queue.splice(at, 0, it);
      q.busy = "next";
      if ($("#answer")) { $("#answer").readOnly = true; $("#check").textContent = "Next"; $("#answer").focus(); }
    }
  }

  onKeys((e) => {
    if (e.key === "Escape") { $("#quit").click(); return; }
    if (!q.item || !q.item.choices) return;
    if (q.busy === "next" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); next(); return; }
    const n = Number(e.key);
    if (!q.busy && n >= 1 && n <= q.item.choices.length) answer(q.item.choices[n - 1]);
  });

  async function finish() {
    q.finished = true;
    if (onDone) await onDone({ total: q.total, attempts: q.attempts, firstTry: q.firstTry, missed: q.missed });
    showResults({
      total: q.total, attempts: q.attempts, firstTry: q.firstTry, subtitle: title,
      missed: q.missed.map((m) => [`${m.prompt}${m.subprompt ? " · " + m.subprompt : ""}`, m.full || m.answer.split(";")[0]]),
      actions: [
        q.missed.length ? ["Practise mistakes again", "btn-primary", () => runQuiz({ title, subtitle, items: q.missed.slice(), check, onFirst, onDone, back, choiceColors, again, answerLabel })] : null,
        again ? ["New round", "btn-teal", again] : null,
        ["Done", "btn-outline", back],
      ].filter(Boolean),
    });
  }
  next();
}

/** Shared results screen: animated ring, stats, words to remember, actions. */
function showResults({ total, attempts, firstTry, subtitle, missed, actions, unit = "questions" }) {
  const pct = total ? Math.round((firstTry / total) * 100) : 0;
  const circumference = 2 * Math.PI * 70;
  render(`
    <div class="results">
      <div class="ring"><svg viewBox="0 0 160 160"><circle class="track" cx="80" cy="80" r="70"/>
        <circle class="value" id="ringValue" cx="80" cy="80" r="70" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference}"/></svg>
        <div class="pct"><span><span data-count="${pct}">0</span>%</span></div></div>
      <h1>${pct >= 90 ? "Excellent!" : pct >= 70 ? "Nice work!" : "Good practice!"}</h1>
      <div class="muted">${firstTry} of ${total} right on the first try${subtitle ? " · " + esc(subtitle) : ""}</div>
      <div class="result-stats">
        <div class="result-stat"><b>${total}</b><span>${unit}</span></div>
        <div class="result-stat"><b>${attempts}</b><span>answers</span></div>
        <div class="result-stat"><b>${missed.length}</b><span>to review</span></div>
      </div>
      ${missed.length ? `<div class="missed"><div class="eyebrow" style="margin-bottom:6px">To remember</div>
        ${missed.map(([a, b]) => `<div class="missed-row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("")}</div>` : ""}
      <div class="result-actions">${actions.map(([label, cls], i) => `<button class="btn ${cls}" data-action="${i}">${esc(label)}</button>`).join("")}</div>
    </div>`);
  $$("[data-action]").forEach((b) => b.addEventListener("click", () => actions[Number(b.dataset.action)][2]()));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $("#ringValue").style.strokeDashoffset = circumference * (1 - pct / 100);
    countUp($(".pct [data-count]"));
  }));
}
