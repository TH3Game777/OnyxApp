"use strict";
// Importa actividades compartidas desde Garmin Connect usando la Personal API Key guardada en el PC.
const { config, save } = require("./config");

const TOKEN_URL =
  "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token";
let garminToken = null;

// Garmin devuelve 400 con {"message":"Personal API Key ID … is not active."} cuando la clave
// venció o se borró (solo puede existir una clave activa a la vez), y 401 si está mal copiada.
function keyError(status, body) {
  let detail = "";
  try {
    detail = String(JSON.parse(body).message || "");
  } catch {}
  if (/not active/i.test(detail)) {
    return new Error(
      "La clave Personal API de Garmin está inactiva (vencida o borrada). Garmin solo permite una clave activa a la vez: " +
        "crea una nueva en connect.garmin.com → Ajustes → Personal API Key y guárdala aquí, en OnyxApp → Ajustes, desde el PC.",
    );
  }
  if (status === 401) {
    return new Error("Garmin rechazó la clave (HTTP 401): revisa que la copiaste completa o crea una nueva en Garmin Connect.");
  }
  if (status === 403) return new Error("Garmin denegó el acceso con esta clave (HTTP 403). Crea una nueva en Garmin Connect.");
  if (status === 429) return new Error("Garmin está limitando las solicitudes (HTTP 429). Espera unos minutos y vuelve a intentar.");
  return new Error("Garmin no aceptó la clave (HTTP " + status + ")." + (detail ? " " + detail : ""));
}

async function exchangeToken() {
  if (!config.garminKey) throw new Error("Configura la clave Personal API de Garmin desde OnyxApp en el PC.");
  let response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Authorization: "ApiKey " + config.garminKey },
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error("No se pudo contactar con Garmin Connect desde el PC. Revisa su conexión a internet.");
  }
  const raw = (await response.text()).trim();
  if (!response.ok) throw keyError(response.status, raw);
  let token = raw;
  try {
    const j = JSON.parse(raw);
    token = j.access_token || j.accessToken || j.token || raw;
  } catch {}
  let claims;
  try {
    claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  } catch {
    throw new Error("Garmin devolvió un token no válido.");
  }
  return { value: token, expiresAt: Number(claims.exp || 0) * 1000 };
}

async function getToken(force) {
  if (!force && garminToken && garminToken.expiresAt > Date.now() + 60000) return garminToken.value;
  garminToken = await exchangeToken();
  return garminToken.value;
}

function normalizeGarminUrl(value) {
  const s = String(value || "")
    .replace(/\\(?=[:/])/g, "")
    .replace(/\\u003a/gi, ":")
    .replace(/\\u002f/gi, "/")
    .trim()
    .replace(/[)\].,!;:>]+$/, "");
  let m =
    s.match(
      /(?:https?:\/\/)?(?:www\.)?connect\.garmin\.com\/(?:modern\/|app\/)?(?:activity|activities)\/(\d+)(?:[/?#\s]|$)/i,
    ) ||
    s.match(
      /(?:https?:\/\/)?(?:www\.)?connect\.garmin\.com\/(?:modern\/)?activity\?(?:[^\s#]*&)?(?:activityId|activity_id|id)=(\d+)/i,
    );
  return m ? "https://connect.garmin.com/modern/activity/" + m[1] : "";
}
async function getGarminActivity(value) {
  const url = normalizeGarminUrl(value);
  if (!url) throw new Error("Pega un enlace válido de Garmin Connect.");
  if (!config.garminKey) throw new Error("Configura la clave Personal API de Garmin desde OnyxApp en el PC.");
  const id = url.match(/activity\/(\d+)$/)[1];
  const readActivity = async token => {
    try {
      return await fetch("https://personal.connectapi.garmin.com/activity-service/activity/" + id, {
        headers: { Authorization: "Bearer " + token, Accept: "application/json" },
        signal: AbortSignal.timeout(12000),
      });
    } catch {
      throw new Error("No se pudo contactar con Garmin Connect desde el PC. Revisa su conexión a internet.");
    }
  };
  let r = await readActivity(await getToken());
  // El token dura 24 h: si Garmin lo rechaza, se pide uno nuevo una vez y se reintenta.
  if (r.status === 401) r = await readActivity(await getToken(true));
  if (r.status === 404)
    throw new Error("Garmin no encuentra esa actividad: puede ser de otra cuenta o ya no estar disponible.");
  if (r.status === 401) throw new Error("Garmin rechazó la clave al leer la actividad (HTTP 401). Comprueba la clave en Ajustes.");
  if (!r.ok) throw new Error("No se pudo leer la actividad compartida (HTTP " + r.status + ").");
  const a = await r.json(),
    s = a.summaryDTO || a.summary || a,
    t = a.activityTypeDTO || a.activityType || {};
  const start = s.startTimeLocal || a.startTimeLocal || s.startTimeGMT || a.startTimeGMT || a.startTime || "";
  const pick = (...values) => {
    for (const value of values) {
      if (value !== null && value !== undefined && value !== "") {
        const n = Number(value);
        if (Number.isFinite(n)) return n;
      }
    }
    return null;
  };
  const seconds = pick(s.duration, s.elapsedDuration, a.duration, a.elapsedDuration),
    moving = pick(s.movingDuration, a.movingDuration),
    meters = pick(s.distance, a.distance);
  const descent = pick(s.elevationLoss, s.totalDescent, a.elevationLoss, a.totalDescent),
    ascent = pick(s.elevationGain, s.totalAscent, a.elevationGain, a.totalAscent);
  const calories = pick(s.calories, a.calories),
    heartRate = pick(s.averageHR, s.avgHeartRate, a.averageHR, a.avgHeartRate),
    steps = pick(s.steps, a.steps);
  return {
    garminActivityId: id,
    garminLink: url,
    title: String(a.activityName || a.name || "Paseo Garmin"),
    activityType: String(t.typeKey || t.typeName || t.name || ""),
    date: String(start).slice(0, 10),
    time: String(start).slice(11, 16),
    duration: seconds !== null ? Math.round(seconds / 60) : "",
    movingDuration: moving !== null ? Math.round(moving / 60) : "",
    distanceKm: meters !== null ? Number((meters / 1000).toFixed(2)) : "",
    floorsDescended: pick(s.floorsDescended, s.floorsDown, a.floorsDescended, a.floorsDown) ?? "",
    descentM: descent ?? "",
    ascentM: ascent ?? "",
    calories: calories ?? "",
    avgHeartRate: heartRate ?? "",
    steps: steps ?? "",
  };
}

// Comprueba la clave guardada sin leer ninguna actividad: canjea el token y devuelve cuándo vence.
async function checkGarminKey() {
  garminToken = await exchangeToken();
  const expiresAt = garminToken.expiresAt || 0;
  return {
    ok: true,
    expiresAt,
    daysLeft: expiresAt ? Math.max(0, Math.floor((expiresAt - Date.now()) / 86400000)) : null,
  };
}

function setGarminKey(key) {
  config.garminKey = key;
  save();
  garminToken = null;
}

module.exports = {
  getGarminActivity,
  setGarminKey,
  checkGarminKey,
  isConfigured: () => Boolean(config.garminKey),
};
