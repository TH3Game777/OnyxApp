// Cambiar la versión al publicar cambios en la interfaz. La instalación es atómica:
// una interrupción deja la versión que ya funcionaba y su copia de los datos intactas.
const CACHE = "onyxapp-shell-2-ensayo-20261219-1";
const SHELL = [
  "./", "./index.html", "./theme.css", "./manifest.json", "./onix.svg",
  "./js/main.js", "./js/config.js", "./js/util.js", "./js/storage.js", "./js/api.js", "./js/state.js",
  "./js/sync.js", "./js/ui.js", "./js/backup.js", "./js/files.js", "./js/offline.js",
  "./js/views/viewer.js", "./js/views/records.js", "./js/views/dashboard.js", "./js/views/food.js",
  "./js/views/vaccines.js", "./js/views/tricks.js", "./js/views/firstAid.js", "./js/views/settings.js", "./js/views/alerts.js", "./js/views/vitals.js",
  "./js/views/summary.js", "./js/views/profile.js", "./js/views/search.js", "./js/views/home.js", "./js/views/report.js", "./js/views/push.js", "./js/views/insights.js",
  "./js/firstaid/protocols.js", "./js/firstaid/tools.js", "./js/tricks/library.js",
  "./onyxapp-icon-192.png", "./onyxapp-icon-512.png", "./onyxapp-apple-touch-icon.png",
  "./onyxapp-ms-tile-150.png", "./onyxapp-favicon-32.png", "./onyxapp-favicon-48.png",
];
const assets = new Set(SHELL.map(path => new URL(path, self.registration.scope).pathname));
const fresh = path => new Request(new URL(path, self.registration.scope), { cache: "reload" });

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL.map(fresh));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const old = (await caches.keys()).filter(k => k !== CACHE && (k === "onyxapp-shell" || k.startsWith("onyxapp-shell-")));
    await Promise.all(old.map(key => caches.delete(key)));
  })());
});

// Ninguna consulta al PC para abrir la interfaz. Las API nunca se sirven desde esta caché.
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin || !assets.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(event.request, { ignoreSearch: true });
    if (saved) return saved;
    if (event.request.mode === "navigate") {
      const fallback = await cache.match("./index.html") || await cache.match("./");
      if (fallback) return fallback;
    }
    const response = await fetch(event.request);
    if (response.ok) await cache.put(url.pathname, response.clone()).catch(() => {});
    return response;
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type !== "check-shell" || !event.ports[0]) return;
  event.waitUntil((async () => {
    let ready = false;
    try {
      const cache = await caches.open(CACHE);
      const paths = new Set((await cache.keys()).map(req => new URL(req.url).pathname));
      const missing = SHELL.filter(path => !paths.has(new URL(path, self.registration.scope).pathname));
      if (missing.length) await cache.addAll(missing.map(fresh));
      ready = true;
    } catch {}
    event.ports[0].postMessage({ ready });
  })());
});

// --- Notificaciones push (las envía el PC con los avisos de salud) -----------
self.addEventListener("push", event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "OnyxApp", {
      body: data.body || "Tienes un aviso de salud de tu perro.",
      tag: data.tag,
      icon: "./onyxapp-icon-192.png",
      badge: "./onyxapp-icon-192.png",
      data: { url: data.url || "./" },
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./", self.registration.scope);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
      const open = windows.find(w => new URL(w.url).origin === target.origin);
      if (open) {
        open.postMessage({ type: "open-module", module: target.searchParams.get("modulo") });
        return open.focus();
      }
      return self.clients.openWindow(target.href);
    })
  );
});
