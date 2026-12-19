"use strict";
// Avisa a Quipu cuando tu perro completa un paseo de mañana o de tarde.
const fs = require("node:fs");
const { db } = require("./db");
const { QUIPU_TOKEN_FILE, QUIPU_PORT } = require("./paths");

// Los dos primeros paseos válidos del día, por hora de salida. Antes se contaban todos los del día
// después de guardar el lote, y un lote con 3 paseos del mismo día no marcaba ninguno.
const firstWalkTimes = db.prepare(`
  SELECT json_extract(payload, '$.time') AS time FROM records
  WHERE type = 'walks' AND deleted_at IS NULL AND json_extract(payload, '$.date') = ?
    AND json_extract(payload, '$.time') GLOB '[0-2][0-9]:[0-5][0-9]'
    AND substr(json_extract(payload, '$.time'), 1, 2) < '24'
  ORDER BY time LIMIT 2`);
const queueWalk = db.prepare("INSERT OR IGNORE INTO quipu_walks (day, period) VALUES (?, ?)");
const pendingWalks = db.prepare("SELECT day, period FROM quipu_walks WHERE sent = 0 ORDER BY day, period LIMIT 100");
const markSent = db.prepare("UPDATE quipu_walks SET sent = 1 WHERE day = ? AND period = ?");

function queueWalkCompletion(data) {
  const day = data?.date;
  const time = data?.time;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
  const date = new Date(day + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return;
  // Una marca como máximo por franja (INSERT OR IGNORE); un tercer paseo no marca nada nuevo.
  for (const walk of firstWalkTimes.all(day)) queueWalk.run(day, walk.time < "12:00" ? "am" : "pm");
}

let running = false;
let retryTimer;
let retryDelay = 30_000;
const MAX_RETRY_DELAY = 30 * 60_000;
async function syncQuipuWalks() {
  if (running) return;
  running = true;
  clearTimeout(retryTimer);
  let retry = false;
  let failed = false;
  try {
    const walks = pendingWalks.all();
    if (!walks.length) return;
    const token = fs.readFileSync(QUIPU_TOKEN_FILE, "utf8").trim();
    const response = await fetch(`http://127.0.0.1:${QUIPU_PORT}/api/integrations/onyxapp/walks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sync-Token": token },
      body: JSON.stringify({ walks }),
      redirect: "error",
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok || (await response.json()).ok !== true) throw new Error(`HTTP ${response.status}`);
    for (const walk of walks) markSent.run(walk.day, walk.period);
    retryDelay = 30_000;
    retry = Boolean(pendingWalks.get());
  } catch (error) {
    console.warn("Quipu: quedan paseos de tu perro pendientes de marcar.", error.message);
    retry = true;
    failed = true;
  } finally {
    running = false;
    if (retry) {
      retryTimer = setTimeout(syncQuipuWalks, retryDelay).unref();
      if (failed) retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
    }
  }
}

module.exports = { queueWalkCompletion, syncQuipuWalks };
