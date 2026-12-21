/* Language Buddy (phone) - the practice rules, ported from the PC app.
 *
 * Everything here is plain functions without the page, so the same file runs
 * in the phone app and in the parity tests (node), which compare it with the
 * Python version on the real word lists.
 *
 * Python sources: webapp/api.py (answer checking), helper/helper.py (brackets),
 * helper/drills.py (drills), storage/storage.py (schedule, statistics).
 */
"use strict";

(function (root) {
  // ------------------------------------------------------------- basics
  const PRACTICE_ALL = "All words", PRACTICE_DUE = "Due today", PRACTICE_MISTAKES = "Previous mistakes";
  const MAX_INTERVAL = 180;
  const LEARNING_STATUSES = ["New", "Learning", "Difficult", "Known"];

  const int = (value) => { const n = parseInt(value, 10); return Number.isFinite(n) ? n : 0; };

  /** Python's round(): halves go to the even number. */
  function pyRound(x) {
    const floor = Math.floor(x), diff = x - floor;
    if (Math.abs(diff - 0.5) < 1e-9) return floor % 2 === 0 ? floor : floor + 1;
    return Math.round(x);
  }

  // Dates are local calendar days "YYYY-MM-DD", like Python's date.today().
  const pad = (n) => String(n).padStart(2, "0");
  const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDay = (text) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || "").slice(0, 10));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isoDay(d) === m[0] ? d : null;
  };
  const addDays = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  const daysBetween = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
                                            Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  /** Moment of a change, used by sync to decide which device's record is newer. */
  const stamp = (now = new Date()) => now.toISOString().slice(0, 19) + "Z";
  const localStamp = (now = new Date()) =>
    `${isoDay(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  // ---------------------------------------------------- brackets = context
  const CONTEXT = /\([^()]*\)/g;
  const withoutContext = (text) => String(text).replace(CONTEXT, " ").split(/\s+/).filter(Boolean).join(" ");
  function withAndWithoutContext(text) {
    const options = [String(text)];
    const stripped = withoutContext(text);
    if (stripped && stripped !== String(text).trim()) options.push(stripped);
    return options;
  }

  // ------------------------------------------------------ answer checking
  function normaliseAnswer(answer) {
    let text = String(answer).normalize("NFC");
    text = text.replace(/\s*([/;])\s*/g, "$1");
    text = text.replace(/\//g, "ALT_SLASH").replace(/;/g, "ALT_SEMI");
    text = text.replace(/\p{P}/gu, "");
    text = text.replace(/ALT_SLASH/g, "/").replace(/ALT_SEMI/g, ";");
    return text.split(/\s+/).filter(Boolean).join(" ").toLowerCase();
  }

  function alternatives(expected) {
    const parts = [];
    for (const version of withAndWithoutContext(expected)) {
      for (const part of version.split(/\s*(?:\/|;)\s*/)) {
        for (const option of withAndWithoutContext(part.trim())) {
          if (option.trim() && !parts.includes(option)) parts.push(option);
        }
      }
    }
    return parts;
  }

  function acceptedAnswers(expected) {
    const accepted = withAndWithoutContext(expected).map(normaliseAnswer)
      .concat(alternatives(expected).map(normaliseAnswer));
    return [...new Set(accepted)].filter(Boolean);
  }

  function editDistance(first, second) {
    const a = [...first], b = [...second];
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        current.push(Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)));
      }
      previous = current;
    }
    return previous[previous.length - 1];
  }

  function check(given, expected) {
    const givenNorm = normaliseAnswer(given);
    if (acceptedAnswers(expected).includes(givenNorm)) return { correct: true, near: false, expected };
    const options = alternatives(expected).length ? alternatives(expected) : [expected];
    let closest = options[0], best = Infinity;
    for (const option of options) {   // first minimum wins, like Python's min()
      const d = editDistance(givenNorm, normaliseAnswer(option));
      if (d < best) { best = d; closest = option; }
    }
    const near = best > 0 && best <= ([...closest].length > 8 ? 2 : 1);
    return { correct: false, near, expected, closest };
  }

  function sentenceAccepted(answer) {
    const accepted = [];
    for (const part of String(answer).split(";")) {
      for (const option of withAndWithoutContext(part.trim())) {
        if (option.trim()) accepted.push(normaliseAnswer(option));
      }
    }
    return [...new Set(accepted)];
  }

  function checkSentence(given, answer) {
    const givenNorm = normaliseAnswer(given);
    const accepted = sentenceAccepted(answer);
    if (accepted.includes(givenNorm)) return { correct: true, near: false };
    const distance = accepted.length ? Math.min(...accepted.map((a) => editDistance(givenNorm, a))) : 99;
    return { correct: false, near: distance > 0 && distance <= 2 };
  }

  // --------------------------------------------------------------- drills
  const ARTICLES = ["der", "die", "das"];
  const PRONOUNS = ["er/sie/es", "sie/Sie", "ich", "du", "er", "es", "wir", "ihr", "sie", "Sie"];
  // Python's casefold() also turns ß into ss.
  const casefold = (text) => String(text).toLowerCase().replace(/ß/g, "ss");
  const isUpper = (ch) => !!ch && ch !== ch.toLowerCase() && ch === ch.toUpperCase();

  function drillNormalise(text) {
    text = casefold(String(text).normalize("NFC"));
    text = text.replace(/[.!?,;:()]/g, " ");
    return text.split(/\s+/).filter(Boolean).join(" ");
  }

  function parseNoun(german) {
    const parts = String(german).split("/").map((p) => p.trim());
    const first = parts[0].split(/\s+/).filter(Boolean);
    if (first.length < 2 || !ARTICLES.includes(first[0].toLowerCase())) return null;
    const noun = first.slice(1).join(" ");
    if (!isUpper(noun[0])) return null;
    let pluralForm = null;
    if (parts.length >= 2) {
      const second = parts[1].split(/\s+/).filter(Boolean);
      if (second.length >= 2 && second[0].toLowerCase() === "die" && isUpper(second[1][0])) pluralForm = second.slice(1).join(" ");
    }
    return { article: first[0].toLowerCase(), noun, plural: pluralForm };
  }

  function articleItems(dictionary) {
    const items = [], seen = new Set();
    for (const [dutch, german] of Object.entries(dictionary)) {
      const info = parseNoun(german);
      if (!info || seen.has(info.noun)) continue;
      seen.add(info.noun);
      items.push({ prompt: info.noun, hint: dutch.split("/")[0].trim(), answer: info.article,
                   accepted: [info.article], choices: ARTICLES.slice(), full: `${info.article} ${info.noun}` });
    }
    return items;
  }

  function pluralItems(dictionary) {
    const items = [], seen = new Set();
    for (const [dutch, german] of Object.entries(dictionary)) {
      const info = parseNoun(german);
      if (!info || !info.plural || seen.has(info.noun)) continue;
      seen.add(info.noun);
      items.push({ prompt: `${info.article} ${info.noun}`, hint: dutch.split("/")[0].trim(),
                   answer: `die ${info.plural}`, accepted: [`die ${info.plural}`, info.plural], choices: null });
    }
    return items;
  }

  function splitPronoun(german) {
    for (const pronoun of PRONOUNS) {
      if (german.startsWith(pronoun + " ") && german.length > pronoun.length + 1) {
        return [pronoun, german.slice(pronoun.length + 1).trim()];
      }
    }
    return [null, null];
  }

  function conjugationItems(topics) {
    const items = [];
    for (const topic of topics) {
      for (const table of topic.tables || []) {
        const forms = [];
        let infinitive = null;
        for (const row of table.rows || []) {
          const german = String(row.german ?? "").trim();
          const [pronoun, form] = splitPronoun(german);
          if (pronoun) forms.push([pronoun, form, String(row.dutch ?? "").trim()]);
          else if (infinitive === null && german) infinitive = german;
        }
        if (forms.length < 2) continue;
        const title = String(table.title ?? "");
        infinitive = infinitive || title.split("–")[0].trim() || title;
        for (const [pronoun, form, dutch] of forms) {
          items.push({ prompt: infinitive, subprompt: `${pronoun} ___`, hint: dutch, answer: form,
                       accepted: [form, `${pronoun} ${form}`], choices: null });
        }
      }
    }
    return items;
  }

  function drillCorrect(item, answer) {
    const given = drillNormalise(answer);
    return item.accepted.some((option) =>
      given === drillNormalise(option) || given === drillNormalise(String(option).replace(CONTEXT, " ")));
  }

  // ------------------------------------------------------------- schedule
  function defaultRecord(today) {
    return { status: "New", interval: 0, successes: 0, due: isoDay(today), last_reviewed: null,
             tags: [], reviews_total: 0, mistakes_total: 0 };
  }

  function cleanRecord(stored, today) {
    const record = Object.assign(defaultRecord(today), stored && typeof stored === "object" ? stored : {});
    if (!LEARNING_STATUSES.includes(record.status)) record.status = "New";
    const tags = new Set((record.tags || []).map((t) => String(t).trim()).filter(Boolean));
    record.tags = [...tags].sort();
    return record;
  }

  /** Same schedule as the PC: 1 → 3 → 7 → doubling, max 180 days; early correct reviews don't move it. */
  function applyReview(record, firstTryCorrect, today, now = new Date()) {
    record.reviews_total = int(record.reviews_total) + 1;
    record.updated = stamp(now);
    const todayIso = isoDay(today);
    const reviewedEarly = record.status !== "New" && String(record.due || "") > todayIso;
    if (firstTryCorrect && reviewedEarly) {
      record.last_reviewed = todayIso;
      return record;
    }
    let successes, interval, status;
    if (firstTryCorrect) {
      successes = int(record.successes) + 1;
      const oldInterval = Math.max(0, int(record.interval));
      if (successes === 1) interval = 1;
      else if (successes === 2) interval = 3;
      else interval = Math.min(MAX_INTERVAL, Math.max(7, pyRound(Math.max(oldInterval, 3) * 2.0)));
      status = successes >= 4 ? "Known" : "Learning";
    } else {
      successes = 0; interval = 1; status = "Difficult";
      record.mistakes_total = int(record.mistakes_total) + 1;
    }
    Object.assign(record, { status, interval, successes, due: isoDay(addDays(today, interval)), last_reviewed: todayIso });
    return record;
  }

  const isDue = (record, todayIso) => record.status === "New" || String(record.due ?? todayIso) <= todayIso;

  function summary(records, today) {
    const counts = { New: 0, Learning: 0, Difficult: 0, Known: 0 };
    const todayIso = isoDay(today);
    const values = Object.values(records);
    values.forEach((r) => (counts[r.status] += 1));
    counts.total = values.length;
    counts.due = values.filter((r) => isDue(r, todayIso)).length;
    counts.progress = counts.total ? pyRound((counts.Known / counts.total) * 100) : 0;
    return counts;
  }

  function forecast(records, days, today) {
    const counts = new Array(days).fill(0);
    for (const record of Object.values(records)) {
      if (record.status === "New") { counts[0] += 1; continue; }
      const due = parseDay(record.due);
      if (!due) { counts[0] += 1; continue; }
      const offset = Math.max(0, daysBetween(today, due));
      if (offset < days) counts[offset] += 1;
    }
    return counts;
  }

  // ----------------------------------------------------------- statistics
  function practiceSession(fileName, mode, practiceSet, questions, attempts, firstTry, now = new Date()) {
    questions = Math.max(0, int(questions));
    attempts = Math.max(0, int(attempts));
    firstTry = Math.max(0, Math.min(questions, int(firstTry)));
    return {
      completed_at: localStamp(now), file: fileName, mode, practice_set: practiceSet,
      questions, attempts, first_try_correct: firstTry,
      first_try_accuracy: questions ? pyRound((firstTry / questions) * 100) : 0,
      answer_accuracy: attempts ? pyRound((questions / attempts) * 100) : 0,
    };
  }

  function activitySummary(sessions, today) {
    const perDay = new Map();
    for (const s of sessions) {
      const day = parseDay(String(s.completed_at || "").slice(0, 10));
      if (!day) continue;
      const key = isoDay(day);
      perDay.set(key, (perDay.get(key) || 0) + int(s.questions));
    }
    const todayIso = isoDay(today);
    let streak = 0;
    let day = perDay.has(todayIso) ? today : addDays(today, -1);
    while (perDay.has(isoDay(day))) { streak += 1; day = addDays(day, -1); }
    const keys = [...perDay.keys()].sort();
    let week = 0;
    for (const [key, count] of perDay) {
      const diff = daysBetween(parseDay(key), today);
      if (diff >= 0 && diff < 7) week += count;
    }
    return { streak, last_date: keys.length ? keys[keys.length - 1] : null,
             today_questions: perDay.get(todayIso) || 0, week_questions: week };
  }

  const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  /** ISO week (year, week) like Python's isocalendar(). */
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return [t.getUTCFullYear(), Math.ceil(((t - yearStart) / 864e5 + 1) / 7)];
  }

  /**
   * lists: [[name, {dutch: german}]] in list order; words: {dutch: record};
   * mistakes: Set of Dutch keys; sessions: statistics sessions.
   */
  function statisticsDashboard(lists, words, mistakes, sessions, today) {
    const records = [], difficult = [], seen = new Set();
    for (const [fileName, dictionary] of lists) {
      for (const [dutch, german] of Object.entries(dictionary)) {
        if (seen.has(dutch)) continue;
        seen.add(dutch);
        const record = cleanRecord(words[dutch], today);
        records.push(record);
        const count = Math.max(int(record.mistakes_total), mistakes.has(dutch) ? 1 : 0);
        if (count) difficult.push({ file: fileName, dutch, german, mistakes: count, reviews: int(record.reviews_total), status: record.status });
      }
    }
    const fold = (t) => casefold(t);
    difficult.sort((a, b) => b.mistakes - a.mistakes || (fold(a.dutch) < fold(b.dutch) ? -1 : fold(a.dutch) > fold(b.dutch) ? 1 : 0));
    const daily = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = addDays(today, -offset), key = isoDay(d);
      const count = sessions.filter((s) => String(s.completed_at || "").slice(0, 10) === key).reduce((n, s) => n + int(s.questions), 0);
      daily.push({ label: DAY_NAMES[d.getDay()], date: key, words: count });
    }
    const weekly = new Map();
    for (const s of sessions) {
      const d = parseDay(String(s.completed_at || "").slice(0, 10));
      if (!d) continue;
      const key = isoWeek(d).join("-");
      weekly.set(key, (weekly.get(key) || 0) + int(s.questions));
    }
    const monday = addDays(today, -((today.getDay() + 6) % 7));
    const weeklyActivity = [];
    for (let offset = 7; offset >= 0; offset--) {
      const m = addDays(monday, -7 * offset), [y, w] = isoWeek(m);
      weeklyActivity.push({ label: `W${w}`, date: isoDay(m), words: weekly.get(`${y}-${w}`) || 0 });
    }
    const totalQuestions = sessions.reduce((n, s) => n + int(s.questions), 0);
    const totalFirst = sessions.reduce((n, s) => n + int(s.first_try_correct), 0);
    return {
      words_total: records.length,
      words_learned: records.filter((r) => r.status === "Known").length,
      words_learning: records.filter((r) => r.status === "Learning" || r.status === "Difficult").length,
      words_new: records.filter((r) => r.status === "New").length,
      sessions_completed: sessions.length,
      overall_accuracy: totalQuestions ? pyRound((totalFirst / totalQuestions) * 100) : 0,
      accuracy_history: sessions.slice(-12),
      difficult_words: difficult.slice(0, 10),
      daily_activity: daily,
      weekly_activity: weeklyActivity,
    };
  }

  // ----------------------------------------------------------------- sync
  // Same rules as storage/sync.py on the PC.
  const SESSION_CAP = 5000;
  function moment(record) {
    if (!record || typeof record !== "object") return "";
    if (record.updated) return String(record.updated);
    if (record.last_reviewed) return String(record.last_reviewed).slice(0, 10) + "T00:00:00Z";
    return "";
  }

  function mergeRecords(local, remote, localMistakes, remoteMistakes, keep) {
    const records = {}, mistakes = [];
    const localSet = new Set(localMistakes), remoteSet = new Set(remoteMistakes);
    const keys = Object.keys(local).concat(Object.keys(remote).filter((k) => !(k in local)));
    for (const key of keys) {
      if (keep && !keep.has(key)) continue;
      const mine = local[key], theirs = remote[key];
      let isMistake;
      if (theirs === undefined || (mine !== undefined && moment(mine) >= moment(theirs))) {
        records[key] = mine; isMistake = localSet.has(key);
      } else {
        records[key] = theirs; isMistake = remoteSet.has(key);
      }
      if (isMistake) mistakes.push(key);
    }
    for (const key of localMistakes) {
      if (!(key in records) && (!keep || keep.has(key)) && !mistakes.includes(key)) mistakes.push(key);
    }
    return [records, mistakes];
  }

  const SESSION_FIELDS = ["completed_at", "file", "mode", "practice_set", "questions", "attempts", "first_try_correct"];
  function mergeSessions(local, remote) {
    const seen = new Set(), merged = [];
    for (const s of [...(local || []), ...(remote || [])]) {
      if (!s || typeof s !== "object") continue;
      const key = JSON.stringify(SESSION_FIELDS.map((f) => (s[f] === undefined ? null : s[f])));
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(s);
    }
    // Stable sort by completion time, like Python's sorted().
    merged.sort((a, b) => { const x = String(a.completed_at ?? ""), y = String(b.completed_at ?? ""); return x < y ? -1 : x > y ? 1 : 0; });
    return merged.slice(-SESSION_CAP);
  }

  /** keep sets (word keys, sentence ids) may be null to keep everything. */
  function mergeProgress(local, remote, wordKeys = null, sentenceIds = null) {
    remote = remote && typeof remote === "object" ? remote : {};
    const [words, wordMistakes] = mergeRecords(local.words || {}, remote.words || {},
      local.word_mistakes || [], remote.word_mistakes || [], wordKeys);
    const [sentences, sentenceMistakes] = mergeRecords(local.sentences || {}, remote.sentences || {},
      local.sentence_mistakes || [], remote.sentence_mistakes || [], sentenceIds);
    return { words, word_mistakes: wordMistakes, sentences, sentence_mistakes: sentenceMistakes,
             sessions: mergeSessions(local.sessions, remote.sessions) };
  }

  const shuffle = (items) => {
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    return items;
  };

  const Logic = {
    PRACTICE_ALL, PRACTICE_DUE, PRACTICE_MISTAKES, MAX_INTERVAL, LEARNING_STATUSES,
    pyRound, isoDay, parseDay, addDays, stamp, localStamp,
    withoutContext, withAndWithoutContext, normaliseAnswer, alternatives, acceptedAnswers, editDistance,
    check, sentenceAccepted, checkSentence,
    drillNormalise, parseNoun, articleItems, pluralItems, conjugationItems, drillCorrect,
    defaultRecord, cleanRecord, applyReview, isDue, summary, forecast,
    practiceSession, activitySummary, statisticsDashboard, shuffle,
    moment, mergeProgress, mergeSessions,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(typeof window !== "undefined" ? window : globalThis);
