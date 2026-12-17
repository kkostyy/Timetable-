// Офлайн-кэш: оболочка приложения из кэша, данные сначала из сети.
const CACHE = "uroki-v22";
const SHELL = ["./", "index.html", "style.css", "app.js", "qrcode.js", "core.js", "theme.js", "i18n.js", "widget.js", "dict.json", "icons.json", "manifest.webmanifest", "icons/icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request.url.split("?")[0], copy)); }
      return r;
    }).catch(() => caches.match(e.request.url.split("?")[0]))
  );
});
