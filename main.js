/* Language Buddy (phone) - start-up, bottom navigation, More and Sync screens */
"use strict";

window.phoneApi = new PhoneApi();

ICON.sync = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/></svg>';
ICON.more = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

const PHONE_NAV = [["today", "Today", "home"], ["vocabulary", "Words", "book"], ["drills", "Drills", "spark"],
                   ["sentences", "Sentences", "chat"], ["more", "More", "more"]];
const MORE_SECTIONS = new Set(["more", "grammar", "statistics", "sync"]);

// ---- navigation (replaces the sidebar versions in core.js) ------------------------
function buildNav() {
  const nav = $("#bottomNav");
  nav.innerHTML = PHONE_NAV.map(([key, label, icon]) =>
    `<button class="nav-item" data-section="${key}">${ICON[icon]}<span>${label}</span></button>`).join("");
  nav.addEventListener("click", (event) => {
    const item = event.target.closest(".nav-item");
    if (item) go(item.dataset.section);
  });
}
function markNav() {
  const section = MORE_SECTIONS.has(state.section) ? "more" : state.section;
  $$(".bottom-nav .nav-item").forEach((item) => item.classList.toggle("active", item.dataset.section === section));
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#12181c" : "#f6f7f8";
}

// Hide the bottom bar while practising (the session has its own close button).
new MutationObserver(() => {
  document.body.classList.toggle("in-session", !!$("#view .practice, #view .results"));
}).observe(document.getElementById("view"), { childList: true });

// Android's back button: leave a session or go back to Today instead of closing the app.
history.replaceState({ app: true }, "");
history.pushState({ app: true }, "");
window.addEventListener("popstate", async () => {
  history.pushState({ app: true }, "");
  const modal = $(".modal-backdrop.show");
  if (modal) { modal.click(); return; }
  if ($("#quit")) { $("#quit").click(); return; }
  if (state.section !== "today") go(MORE_SECTIONS.has(state.section) && state.section !== "more" ? "more" : "today");
});

// ---- sync helpers -----------------------------------------------------------------------
function timeAgo(stamp) {
  if (!stamp) return "never";
  const minutes = Math.round((Date.now() - Date.parse(stamp)) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}
function syncChipHtml() {
  const last = Store.data.sync.lastSync;
  const old = !last || Date.now() - Date.parse(last) > 24 * 3600 * 1000;
  return `<button class="sync-chip ${old ? "warn" : "ok"}" id="syncChip">${ICON.sync}<span>${last ? "Synced " + timeAgo(last) : "Not synced yet"}</span></button>`;
}
let syncing = false;
async function runSync(button = null) {
  if (syncing) return;
  if (!Drive.clientId()) { go("sync"); return; }
  syncing = true;
  if (button) { button.classList.add("busy"); button.disabled = true; }
  try {
    const result = await syncNow();
    if (result.waitingForPc) toast("Synced. Now sync once on your PC to send your word lists.", "ok");
    else toast(result.contentUpdated ? "Synced. Word lists updated from your PC." : "Synced.", "ok");
    await go(state.section === "sync" ? "sync" : state.section);
  } catch (error) {
    toast(error.message || "Sync didn't work.", "bad");
  } finally {
    syncing = false;
    if (button) { button.classList.remove("busy"); button.disabled = false; }
  }
}

// ---- Today: add the sync status at the top --------------------------------------------
const todayScreen = routes.today;
routes.today = async function phoneToday() {
  if (!Store.data.content) { go("sync"); return; }
  await todayScreen();
  const actions = $(".page-head .head-actions");
  if (actions) {
    actions.innerHTML = syncChipHtml();
    $("#syncChip").addEventListener("click", (e) => runSync(e.currentTarget));
  }
};

// ---- More ----------------------------------------------------------------------------------
routes.more = function more() {
  const dark = state.settings.theme === "dark";
  render(`
    ${header("More")}
    <div class="more-list">
      <button class="more-item" data-go="grammar">${ICON.grid}<span class="grow">Grammar<span class="sub">Notes, form tables and forms practice</span></span><span class="chev">›</span></button>
      <button class="more-item" data-go="statistics">${ICON.chart}<span class="grow">Statistics<span class="sub">Progress, accuracy and difficult words</span></span><span class="chev">›</span></button>
      <button class="more-item" data-go="sync">${ICON.sync}<span class="grow">Sync with PC<span class="sub">Last sync: ${timeAgo(Store.data.sync.lastSync)}</span></span><span class="chev">›</span></button>
      <button class="more-item" id="theme">${dark ? ICON.sun : ICON.moon}<span class="grow">${dark ? "Light mode" : "Dark mode"}</span></button>
    </div>`);
  $$("[data-go]").forEach((b) => b.addEventListener("click", () => go(b.dataset.go)));
  $("#theme").addEventListener("click", () => {
    state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
    applyTheme(state.settings.theme);
    call("save_setting", "theme", state.settings.theme);
    routes.more();
  });
};

// ---- Sync ------------------------------------------------------------------------------------
routes.sync = function syncScreen() {
  const s = Store.data.sync, hasContent = !!Store.data.content, configured = !!Drive.clientId();
  const counts = hasContent ? `${Store.data.content.lists.length} lists · ${Store.data.content.topics.length} grammar topics` : "none yet";
  render(`
    ${hasContent ? header("Sync with PC", "", { back: true }) : `<div class="welcome"><div class="eyebrow">Welcome</div><h1>Language Buddy</h1>
      <p>Your word lists, grammar and progress come from the app on your PC, through one file in your Google Drive.</p></div>`}
    <div class="card sync-card">
      ${configured ? `
        <div class="kv"><span>Last sync</span><b>${timeAgo(s.lastSync)}</b></div>
        <div class="kv"><span>PC last synced</span><b>${s.pcSynced ? timeAgo(s.pcSynced) : "not yet"}</b></div>
        <div class="kv"><span>On this phone</span><b>${counts}</b></div>
        <button class="btn btn-primary" id="syncNow">${ICON.sync}${s.lastSync ? "Sync now" : "Sign in with Google and sync"}</button>
        <p class="small">Google only gives this app access to its own sync file, not to the rest of your Drive.</p>
        ${!hasContent && s.lastSync ? `<p><b>Almost there:</b> open the app on your PC and press <b>Sync with phone</b>, then sync here again.</p>` : ""}`
      : `
        <p><b>One-time setup:</b> paste the Google client ID for Language Buddy (it starts with a number and ends in <code>.apps.googleusercontent.com</code>).</p>
        <input class="field" id="clientId" placeholder="123…apps.googleusercontent.com" autocomplete="off" spellcheck="false">
        <button class="btn btn-teal" id="saveClient">Save</button>`}
    </div>
    <p class="muted small note">Practise as much as you like offline. Sync when you're online to send your progress to the PC and get new words.</p>`);
  bindBack(() => go("more"));
  if (configured) $("#syncNow").addEventListener("click", (e) => runSync(e.currentTarget));
  else $("#saveClient").addEventListener("click", () => {
    const value = $("#clientId").value.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(value)) { toast("That doesn't look like a Google client ID.", "bad"); return; }
    Store.data.sync.clientId = value;
    Store.save();
    routes.sync();
  });
};

// ---- start ------------------------------------------------------------------------------------
(async () => {
  buildNav();
  try { state.settings = await call("settings"); } catch (error) { /* defaults */ }
  applyTheme(state.settings.theme);
  if (Drive.clientId() && navigator.onLine) Drive.loadGoogleScript().catch(() => {});
  go(Store.data.content ? "today" : "sync");
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
