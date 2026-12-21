/* Language Buddy (phone) - offline support.
 * The app's files are kept on the phone, so it opens and works without internet.
 * A new version is fetched in the background and used from the next start. */
const VERSION = "bb87e776646a";
const CACHE = "language-buddy-" + VERSION;
const FILES = ["./", "styles.css", "core.js", "editor.js", "quiz.js", "today.js", "practice.js", "vocab.js", "drills.js", "sentences.js", "grammar.js", "stats.js", "index.html", "phone.css", "config.js", "logic.js", "api.js", "drive.js", "main.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k.startsWith("language-buddy-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;   // Google calls go to the network
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((cached) => {
    const network = fetch(event.request).then((response) => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((c) => c.put(event.request, copy)); }
      return response;
    }).catch(() => cached);
    return cached || network;
  }));
});
