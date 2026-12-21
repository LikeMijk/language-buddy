/* Language Buddy - shared core: bridge, icons, helpers, router, dialogs, theme */
"use strict";

// ---------------------------------------------------------------- bridge
function call(name, ...args) {
  // The phone app answers from data stored on the phone (phone/api.js).
  if (window.phoneApi) {
    return new Promise((resolve) => resolve(window.phoneApi.call(name, args)));
  }
  if (window.pywebview && window.pywebview.api) {
    return window.pywebview.api[name](...args).catch((error) => {
      throw new Error(error && error.message ? error.message : String(error));
    });
  }
  return fetch("/api/" + name, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
  }).then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Something went wrong");
    return data;
  });
}
function whenReady(start) {
  if (location.protocol === "file:" && !(window.pywebview && window.pywebview.api)) {
    window.addEventListener("pywebviewready", start, { once: true });
  } else start();
}

// ----------------------------------------------------------------- icons
const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 1 2 17.5z"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 0 2.5-2.5z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 12h18M12 3v18"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  flame: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.7.3 1.4 1 2.4 2 2.7C10.6 7.6 11.4 4.6 12 2z"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2.5h7A2.5 2.5 0 0 1 21 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  sync: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
};
const NAV = [
  ["today", "Today", "home"], ["vocabulary", "Vocabulary", "book"], ["drills", "Drills", "spark"],
  ["sentences", "Sentences", "chat"], ["grammar", "Grammar", "grid"], ["statistics", "Statistics", "chart"],
];

// --------------------------------------------------------------- helpers
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const view = () => $("#view");
const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + "s")}`;

const state = {
  section: "today", settings: { theme: "light", answer_style: "Typing", direction: "Dutch → German" },
  leaveGuard: null,      // async () => true when it's fine to leave the current screen
  keyHandler: null,      // the current screen's keyboard handler
  cleanups: [],
};

function toast(message, kind = "") {
  const element = $("#toast");
  element.textContent = message;
  element.className = "toast show " + kind;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (element.className = "toast " + kind), 2800);
}

/** Replace the main view with new HTML (with an entrance animation). */
function render(html) {
  state.cleanups.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
  state.cleanups = [];
  state.keyHandler = null;
  state.leaveGuard = null;
  const v = view();
  v.classList.remove("enter");
  v.innerHTML = html;
  void v.offsetWidth;
  v.classList.add("enter");
  $(".main").scrollTop = 0;
}
function onKeys(handler) { state.keyHandler = handler; }
function onLeave(guard) { state.leaveGuard = guard; }
document.addEventListener("keydown", (event) => {
  if ($(".modal-backdrop.show")) return;   // dialogs handle their own keys
  if (state.keyHandler) state.keyHandler(event);
});

/** Standard page header: title, subtitle, optional back action and buttons. */
function header(title, subtitle = "", { back = null, actions = "" } = {}) {
  return `<div class="page-head">
    <div class="head-left">${back ? `<button class="icon-btn" data-back>${ICON.back}</button>` : ""}
      <div><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div></div>
    <div class="head-actions">${actions}</div></div>`;
}
function bindBack(fn) { const button = $("[data-back]"); if (button) button.addEventListener("click", fn); }

function countUp(element, duration = 700) {
  if (!element) return;
  const target = Number(element.dataset.count);
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    element.textContent = Math.round(target * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function setupSegmented(element, value, onChange) {
  const buttons = $$("button", element);
  const thumb = $(".thumb", element);
  const select = (button, animate = true) => {
    buttons.forEach((b) => b.classList.toggle("on", b === button));
    if (!animate) thumb.style.transition = "none";
    thumb.style.width = button.offsetWidth + "px";
    thumb.style.transform = `translateX(${button.offsetLeft - 4}px)`;
    if (!animate) requestAnimationFrame(() => (thumb.style.transition = ""));
  };
  select(buttons.find((b) => b.dataset.value === value) || buttons[0], false);
  buttons.forEach((b) => b.addEventListener("click", () => { select(b); onChange(b.dataset.value); }));
}
function segmented(id, options) {
  return `<div class="segmented" id="${id}"><span class="thumb"></span>${options.map((o) => { const [val, label] = Array.isArray(o) ? o : [o, o]; return `<button data-value="${esc(val)}">${esc(label)}</button>`; }).join("")}</div>`;
}

function select(id, options, value) {
  return `<select class="select" id="${id}">${options.map((o) => {
    const [val, label] = Array.isArray(o) ? o : [o, o];
    return `<option value="${esc(val)}" ${val === value ? "selected" : ""}>${esc(label)}</option>`;
  }).join("")}</select>`;
}

// --------------------------------------------------------------- dialogs
function dialog({ title, body = "", input = null, options = null, textarea = false, confirm = "OK", cancel = "Cancel", danger = false }) {
  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `<div class="modal" role="dialog">
      <h3>${esc(title)}</h3>${body ? `<p>${body}</p>` : ""}
      ${options ? `<select class="select" id="dialogInput">${options.map((o) => `<option ${o === input ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : textarea ? `<textarea class="field area" id="dialogInput">${esc(input || "")}</textarea>`
        : input !== null ? `<input class="field" id="dialogInput" value="${esc(input)}" autocomplete="off">` : ""}
      <div class="modal-error" id="dialogError"></div>
      <div class="modal-actions">${cancel ? `<button class="btn btn-outline" data-r="cancel">${esc(cancel)}</button>` : ""}
        <button class="btn ${danger ? "btn-danger" : "btn-teal"}" data-r="ok">${esc(confirm)}</button></div></div>`;
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add("show"));
    const field = $("#dialogInput", backdrop);
    (field || $('[data-r="ok"]', backdrop)).focus();
    if (field && field.select && !options) field.select();
    const close = (value) => {
      backdrop.classList.remove("show");
      setTimeout(() => backdrop.remove(), 200);
      document.removeEventListener("keydown", keys, true);
      resolve(value);
    };
    const keys = (event) => {
      if (event.key === "Escape") { event.preventDefault(); close(null); }
      if (event.key === "Enter" && !(textarea && !event.ctrlKey)) { event.preventDefault(); close(field ? field.value : true); }
    };
    document.addEventListener("keydown", keys, true);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close(null);
      const button = event.target.closest("[data-r]");
      if (button) close(button.dataset.r === "ok" ? (field ? field.value : true) : null);
    });
  });
}
const confirmDialog = (title, body, confirm = "Continue", danger = false) => dialog({ title, body, confirm, danger });
const promptDialog = (title, body, value = "", confirm = "Save") => dialog({ title, body, input: value, confirm });

// ---------------------------------------------------------------- router
const routes = {};
async function go(section, ...args) {
  if (state.leaveGuard && !(await state.leaveGuard())) return false;
  state.section = section in routes ? section : state.section;
  markNav();
  await routes[section](...args);
  return true;
}
function buildNav() {
  const nav = $("#nav");
  nav.innerHTML = '<div class="nav-indicator"></div>' + NAV.map(([key, label, icon]) =>
    `<button class="nav-item" data-section="${key}">${ICON[icon]}<span>${label}</span></button>`).join("");
  nav.addEventListener("click", (event) => {
    const item = event.target.closest(".nav-item");
    if (item) go(item.dataset.section);
  });
}
function markNav() {
  const items = $$(".nav-item");
  const index = Math.max(0, items.findIndex((item) => item.dataset.section === state.section));
  items.forEach((item, i) => item.classList.toggle("active", i === index));
  $(".nav-indicator").style.transform = `translateY(${index * 44}px)`;
}

// ----------------------------------------------------------------- theme
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#themeIcon").innerHTML = theme === "dark" ? ICON.sun : ICON.moon;
  $("#themeLabel").textContent = theme === "dark" ? "Light mode" : "Dark mode";
}
function bindTheme() {
  $("#themeToggle").addEventListener("click", () => {
    state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
    applyTheme(state.settings.theme);
    call("save_setting", "theme", state.settings.theme);
  });
}
async function showBackupStatus() {
  try {
    const status = await call("backup_status");
    const today = new Date().toISOString().slice(0, 10);
    const ok = status.date === today;
    $("#backupLabel").textContent = ok ? "Backed up today" : status.date ? `Last backup ${status.date}` : "No backup yet";
    $("#backupBtn").classList.toggle("warn", !ok);
  } catch (e) { /* ignore */ }
}

// ------------------------------------------------------- sync with phone
function syncLabel(text, kind = "") {
  $("#syncLabel").textContent = text;
  $("#syncBtn").classList.toggle("warn", kind === "warn");
  $("#syncBtn").classList.toggle("busy", kind === "busy");
}
async function syncWithPhone(asked) {
  if (!$("#syncBtn")) return;
  let status;
  try { status = await call("sync_status"); } catch (e) { return; }
  if (!status.folder_exists) {
    syncLabel("Set up phone sync", "warn");
    if (asked) await syncSetupDialog(status);
    return;
  }
  syncLabel("Syncing…", "busy");
  try {
    const result = await call("sync_now");
    if (result.status === "synced") {
      syncLabel("Synced with phone");
      const changed = result.updated_from_phone + result.new_sessions;
      if (asked || changed) toast(changed ? `Synced: ${plural(result.updated_from_phone, "word or sentence", "words and sentences")} updated from your phone.` : "Synced with your phone.", "ok");
      if (changed && !state.leaveGuard) go(state.section);
    } else if (result.status === "waiting_for_phone") {
      syncLabel("Waiting for phone", "warn");
      if (asked) toast("Open Language Buddy on your phone and tap Sync first. It creates the sync file in Google Drive.");
    } else if (result.status === "unreadable") {
      syncLabel("Sync file damaged", "warn");
      if (asked) toast("The sync file in Google Drive can't be read. It was left unchanged.", "bad");
    } else {
      syncLabel("Set up phone sync", "warn");
      if (asked) await syncSetupDialog(status);
    }
  } catch (error) {
    syncLabel("Sync failed", "warn");
    if (asked) toast(error.message, "bad");
  }
}
async function syncSetupDialog(status) {
  const where = status.folder ? `<br><br>The app looks for: <code>${esc(status.folder)}</code>` : "";
  const ok = await dialog({ title: "Sync with your phone",
    body: `Phone and PC share one file in Google Drive.<br><br>
      1. Install <b>Google Drive for desktop</b> on this PC and sign in.<br>
      2. On your phone, open Language Buddy and tap <b>Sync</b>. It creates a <b>Language Buddy</b> folder in your Drive.<br>
      3. Press <b>Sync with phone</b> here. The app finds the folder by itself.<br><br>
      Don't create the folder yourself: the phone app can only see the folder it made.
      If your Drive is somewhere unusual, choose the Language Buddy folder by hand.${where}`,
    confirm: "Choose folder by hand", cancel: "OK" });
  if (!ok) return;
  try {
    const chosen = await call("choose_sync_folder");
    if (chosen) syncWithPhone(true);
  } catch (error) { toast(error.message, "bad"); }
}

// --------------------------------------------------------------- speech
function speak(text, quiet = false) {
  if (!("speechSynthesis" in window)) { if (!quiet) toast("Speech isn't available here."); return; }
  const voice = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("de"));
  if (!voice && quiet) return;
  const utterance = new SpeechSynthesisUtterance(String(text).replace(/\//g, ", "));
  utterance.lang = "de-DE";
  if (voice) utterance.voice = voice;
  utterance.rate = 0.95;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

/** Insert ä ö ü ß buttons that type into an input. */
function umlautChips(target) {
  return `<div class="chips" data-for="${target}">${["ä", "ö", "ü", "ß"].map((c) => `<button class="chip" data-char="${c}" tabindex="-1">${c}</button>`).join("")}</div>`;
}
function bindChips(root = document) {
  $$(".chips", root).forEach((row) => row.addEventListener("pointerdown", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    event.preventDefault();  // keep focus in the input
    const input = document.getElementById(row.dataset.for);
    if (!input || input.readOnly) return;
    const at = input.selectionStart ?? input.value.length;
    input.value = input.value.slice(0, at) + chip.dataset.char + input.value.slice(input.selectionEnd ?? at);
    input.setSelectionRange(at + 1, at + 1);
    input.dispatchEvent(new Event("input"));
  }));
}
