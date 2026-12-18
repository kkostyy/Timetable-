// Офлайн-кэш: оболочка приложения из кэша, данные сначала из сети.
const CACHE = "uroki-v31";
const SHELL = ["./", "index.html", "style.css", "ux.css", "purr.css", "app.js", "qrcode.js", "core.js", "theme.js", "i18n.js", "widget.js", "faces.js", "dict.json", "icons.json", "manifest.webmanifest", "icons/icon-192.png",
  "icons/icon-512.png", "fonts/inter-cyrillic-wght-normal.woff2", "fonts/inter-latin-wght-normal.woff2",
  "fonts/inter-latin-ext-wght-normal.woff2", "fonts/jetbrains-mono-latin-wght-normal.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("uroki-v") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Ошибка сети должна дойти до приложения. Для расписания есть датированный
  // кэш по школе и классу, возврат HTTP 200 из Cache Storage скроет сбой.
  if (url.pathname.includes("/data/") && !url.pathname.endsWith("/schools.json")) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request.url.split("?")[0], copy)); }
      return r;
    }).catch(() => caches.match(e.request.url.split("?")[0]))
  );
});
