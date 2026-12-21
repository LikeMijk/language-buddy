/* Language Buddy (phone) - sync through one file in Google Drive.
 *
 * Access is limited to files this app created (scope drive.file): the app
 * creates "Language Buddy/Language Buddy sync.json" in your Drive and can't
 * see anything else there. Google Drive for desktop puts the same file on
 * your PC, where the PC app reads and updates it.
 */
"use strict";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const SYNC_FOLDER_NAME = "Language Buddy";
const SYNC_FILE_NAME = "Language Buddy sync.json";
const SYNC_FORMAT = "language-buddy-sync";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3";

const Drive = {
  token: null,
  tokenExpires: 0,
  tokenClient: null,

  clientId() {
    return (window.LB_CONFIG && window.LB_CONFIG.googleClientId) || Store.data.sync.clientId || "";
  },

  loadGoogleScript() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Couldn't reach Google. Are you online?"));
      document.head.appendChild(script);
    });
  },

  /** An access token for Drive; asks Google (a sign-in popup) when needed. */
  async getToken(interactive = true) {
    if (this.token && Date.now() < this.tokenExpires - 60000) return this.token;
    const clientId = this.clientId();
    if (!clientId) throw new Error("The Google connection isn't set up yet (no client ID).");
    await this.loadGoogleScript();
    return new Promise((resolve, reject) => {
      this.tokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        prompt: Store.data.sync.signedInBefore ? "" : "consent",
        callback: (response) => {
          if (response.error) { reject(new Error(response.error_description || response.error)); return; }
          this.token = response.access_token;
          this.tokenExpires = Date.now() + Number(response.expires_in || 3600) * 1000;
          Store.data.sync.signedInBefore = true;
          Store.save();
          resolve(this.token);
        },
        error_callback: (error) => reject(new Error(error && error.type === "popup_closed"
          ? "Sign-in was closed before it finished." : "Google sign-in didn't work. Try again.")),
      });
      if (!interactive && !Store.data.sync.signedInBefore) { reject(new Error("Not signed in")); return; }
      this.tokenClient.requestAccessToken();
    });
  },

  async request(url, options = {}) {
    const token = await this.getToken();
    const response = await fetch(url, Object.assign({}, options, {
      headers: Object.assign({ Authorization: `Bearer ${token}` }, options.headers || {}),
    }));
    if (response.status === 401) { this.token = null; throw new Error("Google sign-in expired. Tap Sync again."); }
    return response;
  },

  async json(url, options) {
    const response = await this.request(url, options);
    if (!response.ok) throw new Error(`Google Drive answered ${response.status}.`);
    return response.json();
  },

  async findOrCreateFolder() {
    const known = Store.data.sync.folderId;
    if (known) {
      const r = await this.request(`${DRIVE_API}/files/${known}?fields=id,trashed`);
      if (r.ok) { const f = await r.json(); if (!f.trashed) return f.id; }
    }
    const q = encodeURIComponent(`name='${SYNC_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const list = await this.json(`${DRIVE_API}/files?q=${q}&fields=files(id,name)&spaces=drive`);
    let id = list.files && list.files[0] && list.files[0].id;
    if (!id) {
      const created = await this.json(`${DRIVE_API}/files?fields=id`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: SYNC_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
      });
      id = created.id;
    }
    Store.data.sync.folderId = id;
    Store.save();
    return id;
  },

  /** The sync file: the remembered one, else the newest the app can see, else a new one. */
  async findOrCreateFile() {
    const known = Store.data.sync.fileId;
    if (known) {
      const r = await this.request(`${DRIVE_API}/files/${known}?fields=id,trashed`);
      if (r.ok) { const f = await r.json(); if (!f.trashed) return { id: f.id, created: false }; }
    }
    const folderId = await this.findOrCreateFolder();
    const q = encodeURIComponent(`name contains 'Language Buddy sync' and '${folderId}' in parents and trashed=false`);
    const list = await this.json(`${DRIVE_API}/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)&spaces=drive`);
    let id = list.files && list.files[0] && list.files[0].id;
    let created = false;
    if (!id) {
      const file = await this.json(`${DRIVE_API}/files?fields=id`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: SYNC_FILE_NAME, parents: [folderId], mimeType: "application/json" }),
      });
      id = file.id;
      created = true;
    }
    Store.data.sync.fileId = id;
    Store.save();
    return { id, created };
  },

  async download(id) {
    const response = await this.request(`${DRIVE_API}/files/${id}?alt=media`);
    if (!response.ok) throw new Error(`Couldn't read the sync file (${response.status}).`);
    const text = await response.text();
    if (!text.trim()) return null;
    try {
      const data = JSON.parse(text);
      return data && data.format === SYNC_FORMAT ? data : null;
    } catch (e) { throw new Error("The sync file in Google Drive is damaged. It was left unchanged."); }
  },

  async upload(id, bundle) {
    const response = await this.request(`${DRIVE_UPLOAD}/files/${id}?uploadType=media`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bundle),
    });
    if (!response.ok) throw new Error(`Couldn't save the sync file (${response.status}).`);
  },
};

/** Merge this phone's progress with the sync file. Returns a short summary. */
async function syncNow() {
  const store = Store.data;
  const { id } = await Drive.findOrCreateFile();
  const remote = await Drive.download(id);
  const before = JSON.stringify(store.progress);

  let content = store.content;
  if (remote && remote.content && (!content || String(remote.content.updated || "") >= String(content.updated || ""))) {
    content = remote.content;
  }
  let wordKeys = null, sentenceIds = null;
  if (content) {
    wordKeys = new Set(content.lists.flatMap(([, rows]) => rows.map(([dutch]) => dutch)));
    sentenceIds = new Set(content.topics.flatMap((t) => (t.exercises || []).map((e) => e.id)));
  }
  const fromPc = remote ? remote.progress : null;
  const merged = Logic.mergeProgress(store.progress, fromPc, wordKeys, sentenceIds);
  const stamp = Logic.stamp();
  const devices = Object.assign({}, (remote && remote.devices) || {}, { phone: { synced: stamp } });
  const bundle = { format: SYNC_FORMAT, version: 1, updated: stamp, content, progress: merged, devices };
  await Drive.upload(id, bundle);

  const newContent = content !== store.content;
  store.content = content;
  store.progress = merged;
  store.sync.lastSync = stamp;
  store.sync.pcSynced = devices.pc ? devices.pc.synced : null;
  Store.save();
  return {
    contentUpdated: newContent,
    progressChanged: before !== JSON.stringify(merged),
    pcSynced: store.sync.pcSynced,
    waitingForPc: !content,
  };
}
