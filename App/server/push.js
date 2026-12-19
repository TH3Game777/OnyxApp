"use strict";
// Notificaciones push (Web Push estándar, sin dependencias externas).
// El PC revisa los avisos de salud y los envía cifrados al iPhone a través del servicio push de Apple/Google.
// Cifrado: RFC 8291 (aes128gcm) · Identificación del servidor: VAPID (RFC 8292, firma ES256).
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { CONFIG } = require("./paths");
const { config, save } = require("./config");
const { healthAlerts } = require("./alerts");
// Implementación local de Web Push.
const webpush = require("./webpush.cjs");

const PUSH_FILE = path.join(CONFIG, "push.json");
const QUIET_START = 8; // no se envían avisos automáticos antes de las 8 a. m.
const QUIET_END = 21; // ni después de las 9 p. m.

const b64url = buf => Buffer.from(buf).toString("base64url");
const fromB64url = str => Buffer.from(String(str || ""), "base64url");

// --- Claves VAPID (se crean una vez y se guardan en config.json) -------------
function vapid() {
  if (!config.vapid) {
    const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    config.vapid = { privateJwk: privateKey.export({ format: "jwk" }) };
    save();
  }
  const jwk = config.vapid.privateJwk;
  const publicKey = Buffer.concat([Buffer.from([4]), fromB64url(jwk.x), fromB64url(jwk.y)]);
  return { privateKey: crypto.createPrivateKey({ key: jwk, format: "jwk" }), publicKey: b64url(publicKey) };
}

function vapidHeader(endpoint, contact) {
  const { privateKey, publicKey } = vapid();
  return webpush.cabeceraVapid(endpoint, { privateKey, public_key: publicKey }, contact);
}

// --- Cifrado del mensaje (RFC 8291), en el módulo compartido ---------------
function encrypt(subscription, text) {
  return webpush.cifrar(subscription, text);
}

// --- Suscripciones y avisos ya enviados (Configuración/push.json) ---------------
function readStore() {
  try {
    const data = JSON.parse(fs.readFileSync(PUSH_FILE, "utf8"));
    return { subscriptions: data.subscriptions || [], sent: data.sent || {} };
  } catch {
    return { subscriptions: [], sent: {} };
  }
}
const pushStore = readStore();

function persist() {
  const tmp = PUSH_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(pushStore, null, 2));
  fs.renameSync(tmp, PUSH_FILE);
}

function validSubscription(sub) {
  try {
    const url = new URL(sub.endpoint);
    return url.protocol === "https:" && fromB64url(sub.keys.p256dh).length === 65 && fromB64url(sub.keys.auth).length >= 16;
  } catch {
    return false;
  }
}

function subscribe(sub, label) {
  if (!validSubscription(sub)) throw Object.assign(new Error("Suscripción no válida."), { status: 400 });
  const clean = { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
  const others = pushStore.subscriptions.filter(s => s.endpoint !== clean.endpoint);
  pushStore.subscriptions = [...others, { ...clean, label: String(label || "Dispositivo").slice(0, 60), addedAt: Date.now() }];
  persist();
}

function unsubscribe(endpoint) {
  const before = pushStore.subscriptions.length;
  pushStore.subscriptions = pushStore.subscriptions.filter(s => s.endpoint !== endpoint);
  if (pushStore.subscriptions.length !== before) persist();
}

let contact = "mailto:onyxapp@example.com";
function setContact(remoteUrl) {
  if (remoteUrl) contact = remoteUrl;
}

/** Envía un mensaje a una suscripción. Devuelve true si el servicio push lo aceptó. */
async function sendTo(sub, message) {
  try {
    const { privateKey, publicKey } = vapid();
    const status = await webpush.enviar(sub, message, { privateKey, public_key: publicKey }, {
      sub: contact, ttl: 86400, urgencia: message.urgent ? "high" : "normal",
    });
    if (webpush.vencida(status)) {
      unsubscribe(sub.endpoint); // el iPhone quitó el permiso o borró la app
      return false;
    }
    if (status < 200 || status >= 300) {
      console.error(`Push rechazado (${status}).`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("No se pudo enviar la notificación:", error.message);
    return false;
  }
}

// Cada aviso se envía una vez por etapa (una semana antes, mañana, hoy, atrasado…), no todos los días.
function stage(alert) {
  if (alert.kind === "stock") return "stock";
  if (alert.kind === "expiry") return alert.days <= 0 ? "expired" : alert.days <= 7 ? "7d" : "30d";
  return alert.days < 0 ? "overdue" : alert.days === 0 ? "today" : alert.days === 1 ? "tomorrow" : "soon";
}

let checking = false;
async function checkAndNotify({ force = false } = {}) {
  if (checking || !pushStore.subscriptions.length) return 0;
  const hour = new Date().getHours();
  if (!force && (hour < QUIET_START || hour >= QUIET_END)) return 0;
  checking = true;
  try {
    const alerts = healthAlerts();
    if (!alerts.length) return 0;
    let delivered = 0;
    let changed = false;
    for (const sub of pushStore.subscriptions) {
      const endpointHash = crypto.createHash("sha256").update(sub.endpoint).digest("hex").slice(0, 24);
      const pending = alerts.filter(a => {
        const alertHash = crypto.createHash("sha256").update(`${a.key}:${stage(a)}`).digest("hex").slice(0, 24);
        return !pushStore.sent[`v2:${endpointHash}:${alertHash}`];
      });
      if (!pending.length) continue;

      const batches = pending.length > 3
        ? [{
            alerts: pending,
            message: {
              title: `tu perro · ${pending.length} avisos de salud`,
              body: pending.slice(0, 3).map(a => a.title).join(" · ") + "…",
              url: "./",
              tag: "onix-resumen",
            },
          }]
        : pending.map(a => ({
            alerts: [a],
            message: { title: "OnyxApp · " + a.title, body: a.detail, url: "./?modulo=" + a.module, tag: a.key, urgent: a.urgent },
          }));

      for (const batch of batches) {
        if (!(await sendTo(sub, batch.message))) continue;
        const now = Date.now();
        for (const a of batch.alerts) {
          const alertHash = crypto.createHash("sha256").update(`${a.key}:${stage(a)}`).digest("hex").slice(0, 24);
          pushStore.sent[`v2:${endpointHash}:${alertHash}`] = now;
        }
        delivered++;
        changed = true;
      }
    }
    // Olvida marcas de más de 6 meses para que el archivo no crezca sin fin.
    if (changed) {
      const now = Date.now();
      for (const [key, at] of Object.entries(pushStore.sent)) if (now - at > 183 * 86400000) delete pushStore.sent[key];
      persist();
    }
    return delivered;
  } finally {
    checking = false;
  }
}

module.exports = {
  publicKey: () => vapid().publicKey,
  subscribe,
  unsubscribe,
  setContact,
  isSubscribed: endpoint => pushStore.subscriptions.some(s => s.endpoint === endpoint),
  deviceCount: () => pushStore.subscriptions.length,
  sendTest: endpoint => {
    const sub = pushStore.subscriptions.find(s => s.endpoint === endpoint);
    const message = { title: "tu perro · Aviso de prueba", body: "Las notificaciones funcionan. Te avisaré de vacunas, desparasitación y medicinas.", url: "./", tag: "onix-prueba" };
    return sub ? sendTo(sub, message) : Promise.resolve(false);
  },
  checkAndNotify,
  _encrypt: encrypt,
  _vapidHeader: vapidHeader,
};
