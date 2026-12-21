/* Language Buddy (phone) - answers the screens' calls from data stored on the phone.
 *
 * Mirrors webapp/api.py method by method. Word lists, folders and grammar come
 * from the PC through sync and are read-only here; progress, mistakes and
 * practice sessions are written here and merged with the PC on sync.
 */
"use strict";

const STORE_KEY = "language-buddy-phone";
const PHONE_DIRECTIONS = ["Dutch → German", "German → Dutch", "Both directions", "Listening: German → Dutch"];

const Store = {
  data: null,
  empty() {
    return {
      content: null,   // {folders, lists: [[name, [[dutch, german]]]], topics, updated}
      progress: { words: {}, word_mistakes: [], sentences: {}, sentence_mistakes: [], sessions: [] },
      settings: { theme: "light", answer_style: "Typing", direction: "Dutch → German" },
      sync: { fileId: null, folderId: null, lastSync: null, clientId: "" },
    };
  },
  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch (e) { saved = null; }
    const base = this.empty();
    this.data = saved && typeof saved === "object" ? {
      content: saved.content || null,
      progress: Object.assign(base.progress, saved.progress || {}),
      settings: Object.assign(base.settings, saved.settings || {}),
      sync: Object.assign(base.sync, saved.sync || {}),
    } : base;
    return this.data;
  },
  save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); }
    catch (e) { throw new Error("The phone couldn't save your progress (storage full or blocked)."); }
  },
};

class PhoneApi {
  constructor() {
    Store.load();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  call(name, args) {
    if (typeof this[name] !== "function" || name.startsWith("_") || name === "call") {
      throw new Error("Editing is done in the PC app. Your changes arrive here when you sync.");
    }
    return this[name](...args);
  }

  // ---- helpers ------------------------------------------------------------
  get d() { return Store.data; }
  _today() { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  _lists() { return (this.d.content && this.d.content.lists) || []; }
  _folders() { return (this.d.content && this.d.content.folders) || []; }
  _topics() { return (this.d.content && this.d.content.topics) || []; }
  _dict(rows) { const out = {}; for (const [dutch, german] of rows) out[dutch] = german; return out; }
  _listNames(folderName = null) {
    const names = this._lists().map(([name]) => name);
    if (folderName === null || folderName === undefined || folderName === "") return names;
    const folder = this._folders().find((f) => f.name === folderName);
    if (!folder) return [];
    const allowed = new Set(folder.lists || []);
    return names.filter((n) => allowed.has(n));
  }
  _list(name) { const entry = this._lists().find(([n]) => n === name); return entry ? this._dict(entry[1]) : {}; }
  _folderStrings(folderName = null) {
    const combined = {};
    for (const name of this._listNames(folderName)) {
      for (const [dutch, german] of Object.entries(this._list(name))) if (!(dutch in combined)) combined[dutch] = german;
    }
    return combined;
  }
  _records(keys, store) {
    const today = this._today(), out = {};
    for (const k of keys) out[k] = Logic.cleanRecord(store[k], today);
    return out;
  }
  _dueKeys(keys) {
    const t = Logic.isoDay(this._today()), recs = this._records(keys, this.d.progress.words);
    return keys.filter((k) => Logic.isDue(recs[k], t));
  }
  _mistakeKeys(keys) { const saved = new Set(this.d.progress.word_mistakes); return keys.filter((k) => saved.has(k)); }
  _sentenceIds() { return this._topics().flatMap((t) => (t.exercises || []).map((e) => e.id)); }

  // ---- today ----------------------------------------------------------------
  today() {
    const now = new Date(), today = this._today();
    const words = Object.keys(this._folderStrings());
    const due = this._dueKeys(words);
    const hour = now.getHours();
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const short = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const sentenceRecords = this._records(this._sentenceIds(), this.d.progress.sentences);
    return {
      greeting: hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening",
      date: `${days[today.getDay()]} ${today.getDate()} ${months[today.getMonth()]}`,
      due: due.length, total: words.length,
      minutes: due.length ? Math.max(1, Math.ceil((due.length * 8) / 60)) : 0,
      mistakes: this._mistakeKeys(words).length,
      activity: Logic.activitySummary(this.d.progress.sessions, today),
      topics: this._topics().map((t) => {
        const ids = (t.exercises || []).map((e) => e.id);
        const recs = this._records(ids, this.d.progress.sentences);
        return { id: t.id, title: t.title || "", total: ids.length,
                 due: ids.filter((id) => Logic.isDue(recs[id], Logic.isoDay(today))).length };
      }),
      forecast: {
        labels: ["Today"].concat([1, 2, 3, 4, 5, 6].map((i) => short[Logic.addDays(today, i).getDay()])),
        words: Logic.forecast(this._records(words, this.d.progress.words), 7, today),
        sentences: Logic.forecast(sentenceRecords, 7, today),
      },
      has_content: !!this.d.content,
    };
  }

  // ---- practice ---------------------------------------------------------------
  session(practiceSet = Logic.PRACTICE_DUE, folder = null, listName = null) {
    const words = listName ? this._list(listName) : this._folderStrings(folder);
    const keys = Object.keys(words);
    const chosen = new Set(practiceSet === Logic.PRACTICE_DUE ? this._dueKeys(keys)
      : practiceSet === Logic.PRACTICE_MISTAKES ? this._mistakeKeys(keys) : keys);
    const items = Logic.shuffle(keys.filter((k) => chosen.has(k)).map((d) => ({ dutch: d, german: words[d] })));
    return { label: listName || (folder ? `All lists in ${folder}` : "All word lists"), set: practiceSet, items,
             pool: keys.map((d) => ({ dutch: d, german: words[d] })) };
  }
  check_answer(given, expected) { return Logic.check(given, expected); }
  record(dutch, correct) {
    const p = this.d.progress;
    p.words[dutch] = Logic.applyReview(Logic.cleanRecord(p.words[dutch], this._today()), !!correct, this._today());
    if (correct) p.word_mistakes = p.word_mistakes.filter((k) => k !== dutch);
    else if (!p.word_mistakes.includes(dutch)) p.word_mistakes.push(dutch);
    Store.save();
    return true;
  }
  finish(label, mode, practiceSet, questions, attempts, firstTry) {
    this.d.progress.sessions.push(Logic.practiceSession(label, mode, practiceSet, questions, attempts, firstTry));
    this.d.progress.sessions = this.d.progress.sessions.slice(-5000);
    Store.save();
    return true;
  }

  // ---- settings -----------------------------------------------------------------
  settings() {
    const s = this.d.settings;
    return { theme: s.theme || "light", answer_style: s.answer_style || "Typing",
             direction: PHONE_DIRECTIONS.includes(s.direction) ? s.direction : PHONE_DIRECTIONS[0] };
  }
  save_setting(key, value) {
    if (!["theme", "answer_style", "direction"].includes(key)) throw new Error("Unknown setting");
    if (key === "direction" && !PHONE_DIRECTIONS.includes(value)) throw new Error("Unknown direction");
    this.d.settings[key] = value;
    Store.save();
    return true;
  }

  // ---- vocabulary (read-only) -------------------------------------------------------
  folders() {
    return this._folders().map((folder) => {
      const lists = this._listNames(folder.name).map((name) => {
        const keys = Object.keys(this._list(name));
        return { name, words: keys.length, due: this._dueKeys(keys).length, error: null };
      });
      return { name: folder.name, color: folder.color || "#087A92", lists,
               words: lists.reduce((n, l) => n + l.words, 0), due: lists.reduce((n, l) => n + l.due, 0) };
    });
  }

  // ---- drills -------------------------------------------------------------------------
  drill_items(kind, source = null) {
    const items = kind === "conjugation" ? Logic.conjugationItems(this._topics())
      : kind === "articles" ? Logic.articleItems(this._folderStrings(source || null))
      : Logic.pluralItems(this._folderStrings(source || null));
    return Logic.shuffle(items);
  }
  check_drill(item, given) { return { correct: Logic.drillCorrect(item, given) }; }

  // ---- sentences ----------------------------------------------------------------------
  sentence_topics() {
    const today = this._today();
    return this._topics().map((t) => {
      const ids = (t.exercises || []).map((e) => e.id);
      const s = Logic.summary(this._records(ids, this.d.progress.sentences), today);
      return { id: t.id, title: t.title || "", notes: t.notes || "", total: ids.length, due: s.due,
               known: s.Known, difficult: s.Difficult, tables: (t.tables || []).length };
    });
  }
  sentence_session(topicId, practiceSet = Logic.PRACTICE_DUE) {
    const topic = this._topics().find((t) => t.id === topicId);
    if (!topic) throw new Error("That topic no longer exists.");
    const exercises = topic.exercises || [];
    const ids = exercises.map((e) => e.id);
    const recs = this._records(ids, this.d.progress.sentences);
    const todayIso = Logic.isoDay(this._today());
    const mistakes = new Set(this.d.progress.sentence_mistakes);
    const keep = new Set(practiceSet === Logic.PRACTICE_DUE ? ids.filter((id) => Logic.isDue(recs[id], todayIso))
      : practiceSet === Logic.PRACTICE_MISTAKES ? ids.filter((id) => mistakes.has(id)) : ids);
    const items = exercises.filter((e) => keep.has(e.id))
      .map((e) => ({ id: e.id, prompt: e.prompt || "", answer: e.answer || "", explanation: e.explanation || "" }));
    return { title: topic.title || "", items: Logic.shuffle(items) };
  }
  check_sentence(given, answer) { return Logic.checkSentence(given, answer); }
  record_sentence(exerciseId, correct) {
    const p = this.d.progress;
    p.sentences[exerciseId] = Logic.applyReview(Logic.cleanRecord(p.sentences[exerciseId], this._today()), !!correct, this._today());
    if (correct) p.sentence_mistakes = p.sentence_mistakes.filter((k) => k !== exerciseId);
    else if (!p.sentence_mistakes.includes(exerciseId)) p.sentence_mistakes.push(exerciseId);
    Store.save();
    return true;
  }

  // ---- grammar (read-only) ------------------------------------------------------------
  grammar_topics() {
    return this._topics().map((t) => ({ id: t.id, title: t.title || "", notes: t.notes || "",
                                        tables: t.tables || [], exercises: t.exercises || [] }));
  }
  form_items(topicId, tableId = null) {
    const topic = this._topics().find((t) => t.id === topicId) || {};
    const items = [];
    for (const table of topic.tables || []) {
      if (tableId && table.id !== tableId) continue;
      for (const row of table.rows || []) {
        const dutch = String(row.dutch ?? "").trim(), german = String(row.german ?? "").trim();
        if (dutch && german) items.push({ prompt: dutch, hint: table.title || "", answer: german, accepted: [german], choices: null });
      }
    }
    return Logic.shuffle(items);
  }

  // ---- statistics -------------------------------------------------------------------------
  statistics() {
    const today = this._today();
    const lists = this._lists().map(([name, rows]) => [name, this._dict(rows)]);
    const data = Logic.statisticsDashboard(lists, this.d.progress.words, new Set(this.d.progress.word_mistakes),
                                           this.d.progress.sessions, today);
    const ids = this._sentenceIds();
    data.forecast = this.today().forecast;
    data.sentences_total = ids.length;
    data.sentences_known = Logic.summary(this._records(ids, this.d.progress.sentences), today).Known;
    return data;
  }

  // ---- sync (phone only) ------------------------------------------------------------------
  sync_status() {
    const s = this.d.sync;
    return { last_sync: s.lastSync, has_content: !!this.d.content, client_id: s.clientId || "",
             content_updated: this.d.content ? this.d.content.updated || null : null };
  }
}
