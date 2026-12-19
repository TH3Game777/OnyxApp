"use strict";
// Servidor de ensayos de OnyxApp. Solo datos ficticios.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, FILES, TLS_DIR, FIRST_AID_FOLDER, INTEGRATIONS, HTTPS_PORT, REMOTE_URL_FILE } = require("./server/paths");
const store = require("./server/db");
const auth = require("./server/auth");
const garmin = INTEGRATIONS ? require("./server/garmin") : null;
const quipu = INTEGRATIONS ? require("./server/quipu") : null;
const tezcatlHuevo = INTEGRATIONS ? require("./server/tezcatl-huevo") : null;
const push = INTEGRATIONS ? require("./server/push") : null;

// --- Archivos estáticos ------------------------------------------------------
const STATIC_FILES = new Set([
  "index.html", "theme.css", "manifest.json", "onix.svg", "sw.js",
  "onyxapp-icon-192.png", "onyxapp-icon-512.png", "onyxapp-apple-touch-icon.png",
  "onyxapp-ms-tile-150.png", "onyxapp-favicon-32.png", "onyxapp-favicon-48.png",
]);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
const ATTACHMENT_MIME = /^(application\/pdf|image\/(jpeg|png|gif|webp|heic|heif|avif))$/;
const MAX_ATTACHMENT = 15 * 1024 * 1024;
const SECURITY_HEADERS = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

function staticFileFor(pathname) {
  if (pathname === "/") return "index.html";
  const name = pathname.slice(1);
  if (STATIC_FILES.has(name)) return name;
  if (/^js\/((views|firstaid|tricks)\/)?[\w-]+\.js$/.test(name)) return name;
  return null;
}

function serveStatic(req, res, filename) {
  const file = path.join(ROOT, filename);
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) return sendText(res, 404, "No encontrado");
    // ETag + no-cache: el navegador revalida siempre y recibe 304 si nada cambió, así no hay que subir versiones a mano.
    const etag = `"${stat.size.toString(36)}-${stat.mtimeMs.toString(36)}"`;
    const headers = {
      ...SECURITY_HEADERS,
      "Content-Type": MIME[path.extname(filename)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      ETag: etag,
    };
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, headers).end();
      return;
    }
    res.writeHead(200, { ...headers, "Content-Length": stat.size });
    fs.createReadStream(file).pipe(res);
  });
}

/** Dirección de Tailscale para usar la app fuera de casa. */
function readRemoteUrl() {
  try {
    const url = fs.readFileSync(REMOTE_URL_FILE, "utf8").replace(/^\uFEFF/, "").trim();
    return /^https:\/\/[\w.-]+\.ts\.net(:\d{2,5})?$/.test(url) ? url : null;
  } catch {
    return null;
  }
}

// --- Utilidades HTTP ---------------------------------------------------------
function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text) {
  res.writeHead(status, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" }).end(text);
}

function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", chunk => {
      size += chunk.length;
      if (size > max) {
        reject(Object.assign(new Error("El contenido es demasiado grande."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req, max) {
  const raw = await readRaw(req, max);
  try {
    return JSON.parse(raw.toString("utf8") || "{}");
  } catch {
    throw Object.assign(new Error("JSON no válido."), { status: 400 });
  }
}

function streamFile(res, file, type, name, cache = "no-store") {
  const size = fs.statSync(file).size;
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    "Content-Type": type,
    "Content-Length": size,
    "Content-Disposition": "inline; filename*=UTF-8''" + encodeURIComponent(name),
    "Cache-Control": cache,
  });
  fs.createReadStream(file).pipe(res);
}

function cleanFileName(name) {
  return String(name || "archivo").replace(/[\\/\r\n]/g, "_").slice(0, 180);
}

// --- Rutas -------------------------------------------------------------------
// Rutas públicas del servidor local de un solo usuario.
const publicRoutes = {
  "GET /api/status": (req, res) =>
    sendJson(res, 200, {
      isServerPc: auth.isLoopback(req),
      isolated: !INTEGRATIONS,
      garminConfigured: INTEGRATIONS && garmin.isConfigured(),
      httpsConfigured: INTEGRATIONS && fs.existsSync(path.join(TLS_DIR, "onix-server.pfx")),
      httpsPort: HTTPS_PORT,
      remoteUrl: INTEGRATIONS ? readRemoteUrl() : null,
      serverTime: Date.now(),
    }),

  "GET /onix-local-trust.mobileconfig": (req, res) => {
    const profile = path.join(TLS_DIR, "OnyxApp-Trust.mobileconfig");
    if (!fs.existsSync(profile)) return sendText(res, 404, "Perfil HTTPS no disponible");
    res.writeHead(200, {
      "Content-Type": "application/x-apple-aspen-config",
      "Content-Length": fs.statSync(profile).size,
      "Content-Disposition": "attachment; filename=OnyxApp-Trust.mobileconfig",
      "Cache-Control": "no-store",
    });
    fs.createReadStream(profile).pipe(res);
  },
};

// Rutas de API. La clave Garmin solo se puede cambiar desde el PC servidor.
const privateRoutes = {
  "POST /api/settings/garmin-key": async (req, res) => {
    if (!auth.isLoopback(req)) return sendJson(res, 403, { error: "Configura la clave desde el PC." });
    const key = String((await readJson(req, 8000)).key || "").trim();
    if (key.length < 12 || key.length > 500) return sendJson(res, 400, { error: "La clave no parece válida." });
    garmin.setGarminKey(key);
    sendJson(res, 200, { ok: true });
  },

  "POST /api/garmin/check": async (req, res) => {
    try {
      sendJson(res, 200, await garmin.checkGarminKey());
    } catch (error) {
      sendJson(res, 400, { error: String(error.message || "No se pudo comprobar la clave.") });
    }
  },

  "POST /api/garmin/activity": async (req, res) => {
    const body = await readJson(req, 12000);
    try {
      sendJson(res, 200, { activity: await garmin.getGarminActivity(body.url) });
    } catch (error) {
      sendJson(res, 400, { error: String(error.message || "No se pudo importar la actividad.") });
    }
  },

  // Huevo tibio desde la cocina (Tezcatl): solo el PC lo anuncia; la app lo lee y lo marca usado.
  "POST /api/integrations/tezcatl/huevo": async (req, res) => {
    if (!auth.isLoopback(req)) return sendJson(res, 403, { error: "Solo desde el PC." });
    sendJson(res, 200, { ok: true, huevo: tezcatlHuevo.registrar(await readJson(req, 2000)) });
  },
  "GET /api/integrations/tezcatl/huevo": (req, res) => sendJson(res, 200, { huevo: tezcatlHuevo.pendiente() }),
  "POST /api/integrations/tezcatl/huevo/usado": (req, res) => sendJson(res, 200, tezcatlHuevo.marcarUsado()),

  "GET /api/first-aid-library": (req, res) => {
    let files = [];
    try {
      files = fs
        .readdirSync(FIRST_AID_FOLDER, { withFileTypes: true })
        .filter(entry => entry.isFile() && /\.pdf$/i.test(entry.name))
        .map(entry => ({ name: entry.name, size: fs.statSync(path.join(FIRST_AID_FOLDER, entry.name)).size }))
        .sort((a, b) => a.name.localeCompare(b.name, "es"));
    } catch {}
    sendJson(res, 200, { files });
  },

  "GET /api/first-aid-library/file": (req, res, url) => {
    const name = url.searchParams.get("name") || "";
    if (!name || name !== path.basename(name) || /[\\/]/.test(name) || !/\.pdf$/i.test(name)) {
      return sendJson(res, 400, { error: "Nombre de archivo no válido." });
    }
    const file = path.join(FIRST_AID_FOLDER, name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return sendText(res, 404, "Documento no encontrado");
    streamFile(res, file, "application/pdf", name);
  },

  // Notificaciones push (avisos de salud en el iPhone).
  "GET /api/push/key": (req, res, url) =>
    sendJson(res, 200, {
      publicKey: push.publicKey(),
      devices: push.deviceCount(),
      subscribed: push.isSubscribed(url.searchParams.get("endpoint") || ""),
    }),

  "POST /api/push/subscribe": async (req, res) => {
    const body = await readJson(req, 8000);
    push.subscribe(body.subscription || {}, body.label);
    push.setContact(readRemoteUrl());
    void push.checkAndNotify(); // envía de una vez los avisos pendientes de hoy
    sendJson(res, 200, { ok: true, devices: push.deviceCount() });
  },

  "POST /api/push/unsubscribe": async (req, res) => {
    push.unsubscribe(String((await readJson(req, 8000)).endpoint || ""));
    sendJson(res, 200, { ok: true, devices: push.deviceCount() });
  },

  "POST /api/push/test": async (req, res) => {
    const endpoint = String((await readJson(req, 8000)).endpoint || "");
    push.setContact(readRemoteUrl());
    const ok = await push.sendTest(endpoint);
    if (!ok) return sendJson(res, 502, { error: "El servicio de notificaciones no aceptó el aviso. Desactiva y vuelve a activar." });
    sendJson(res, 200, { ok: true });
  },

  // Sincronización incremental: el cliente envía ?since=<rev> y recibe solo lo que cambió.
  "GET /api/sync": (req, res, url) => {
    const since = Math.max(0, Number(url.searchParams.get("since")) || 0);
    const rev = store.currentRev();
    sendJson(res, 200, {
      rev,
      full: since === 0,
      records: since > rev ? store.recordsSince(0) : store.recordsSince(since),
      attachments: store.listAttachments(),
    });
  },

  "POST /api/sync": async (req, res) => {
    const body = await readJson(req, 8 * 1024 * 1024);
    if (!Array.isArray(body.records) || body.records.length > 5000) {
      return sendJson(res, 400, { error: "Cambios de sincronización no válidos." });
    }
    let newWalks, accepted;
    try {
      ({ newWalks, accepted } = store.saveRecords(body.records));
    } catch (error) {
      console.error("Error al guardar registros:", error);
      return sendJson(res, 500, { error: "No se pudieron guardar los registros." });
    }
    if (INTEGRATIONS) {
      for (const walk of newWalks) quipu.queueWalkCompletion(walk);
      void quipu.syncQuipuWalks();
      void push.checkAndNotify();
    }
    sendJson(res, 200, { ok: true, rev: store.currentRev(), accepted });
  },

  // Subida binaria (nueva): PUT /api/attachments/<id> con el archivo como cuerpo.
  "PUT /api/attachments/:id": async (req, res, url, id) => {
    const mime = String(req.headers["content-type"] || "").toLowerCase().split(";")[0].trim();
    if (!ATTACHMENT_MIME.test(mime)) {
      return sendJson(res, 400, { error: "Solo se permiten fotos e imágenes compatibles o archivos PDF." });
    }
    const bytes = await readRaw(req, MAX_ATTACHMENT);
    const name = cleanFileName(decodeURIComponent(String(req.headers["x-file-name"] || "archivo")));
    store.saveAttachment(id, name, mime, bytes);
    sendJson(res, 200, { ok: true, id });
  },

  // Subida en base64 (formato anterior, se mantiene por compatibilidad).
  "POST /api/attachments": async (req, res) => {
    const body = await readJson(req, 22 * 1024 * 1024);
    if (!store.ID_PATTERN.test(String(body.id || "")) || typeof body.data !== "string") {
      return sendJson(res, 400, { error: "Adjunto no válido." });
    }
    const bytes = Buffer.from(body.data, "base64");
    if (bytes.length > MAX_ATTACHMENT) return sendJson(res, 413, { error: "Cada adjunto debe pesar menos de 15 MB." });
    const mime = String(body.mime || "").toLowerCase();
    if (!ATTACHMENT_MIME.test(mime)) {
      return sendJson(res, 400, { error: "Solo se permiten fotos e imágenes compatibles o archivos PDF." });
    }
    store.saveAttachment(body.id, cleanFileName(body.name), mime, bytes);
    sendJson(res, 200, { ok: true, id: body.id });
  },

  "GET /api/attachments/:id": (req, res, url, id) => {
    const row = store.getAttachment(id);
    const file = path.join(FILES, id);
    if (!row || !fs.existsSync(file)) return sendText(res, 404, "No encontrado");
    // Los adjuntos nunca cambian (cada archivo tiene su propio id), así que se pueden guardar en caché.
    streamFile(res, file, row.mime, row.name, "private, max-age=31536000, immutable");
  },
};

function matchRoute(routes, method, pathname) {
  const exact = routes[`${method} ${pathname}`];
  if (exact) return { handler: exact, param: null };
  const m = pathname.match(/^\/api\/attachments\/([\w-]{1,100})$/);
  if (m && routes[`${method} /api/attachments/:id`]) return { handler: routes[`${method} /api/attachments/:id`], param: m[1] };
  return null;
}

async function handleRequest(req, res) {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return sendJson(res, 400, { error: "Solicitud no válida." });
  }
  const { pathname } = url;
  try {
    if (!INTEGRATIONS) {
      if (pathname === "/api/integrations/tezcatl/huevo" && req.method === "GET") return sendJson(res, 200, { huevo: null });
      if (pathname.startsWith("/api/") && !/^\/api\/(status|sync|attachments|first-aid-library)(\/|$)/.test(pathname)) {
        return sendJson(res, 503, { error: "Integración desactivada en el ensayo." });
      }
      if (pathname.endsWith(".mobileconfig")) return sendText(res, 404, "Perfil no disponible.");
    }
    const open = matchRoute(publicRoutes, req.method, pathname);
    if (open) return await open.handler(req, res, url, open.param);

    const route = matchRoute(privateRoutes, req.method, pathname);
    if (route) {
      return await route.handler(req, res, url, route.param);
    }
    if (pathname.startsWith("/api/")) return sendJson(res, 404, { error: "Ruta no encontrada." });

    if (req.method !== "GET" && req.method !== "HEAD") return sendText(res, 405, "Método no permitido");
    const filename = staticFileFor(pathname);
    if (!filename) return sendText(res, 404, "No encontrado");
    serveStatic(req, res, filename);
  } catch (error) {
    if (!error.status) console.error(`Error en ${req.method} ${pathname}:`, error);
    if (!res.headersSent) sendJson(res, error.status || 500, { error: error.status ? error.message : "Error interno del servidor." });
    else res.destroy();
  }
}

// La copia no toma puertos ni claves de la instalación anterior.
const server = http.createServer(handleRequest);
server.listen(0, "127.0.0.1", () => {
  const { PROFILE, INSTALL } = require("./server/paths");
  const url = "http://127.0.0.1:" + server.address().port;
  console.log("OnyxApp · Ensayo con datos ficticios · " + url + " · " + PROFILE);
  process.send?.({ url, root: ROOT, install: INSTALL, profile: PROFILE });
});
if (process.send) process.once("disconnect", () => {
  server.close(() => store.db.close());
  server.closeAllConnections();
});
