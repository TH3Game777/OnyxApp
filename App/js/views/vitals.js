// Registros vitales: gráficas de peso y temperatura, y control de rangos de referencia.
import { VITAL_RANGES } from "../config.js";
import { $, esc, formatDate } from "../util.js";
import { liveRecords } from "../state.js";

const num = v => (v === undefined || v === "" ? null : Number(String(v).replace(",", ".")));

export function vitalsTitle(d) {
  const parts = [];
  if (num(d.weight) !== null) parts.push(`${d.weight} kg`);
  if (num(d.temperature) !== null) parts.push(`${d.temperature} °C`);
  if (num(d.heartRate) !== null) parts.push(`${d.heartRate} lpm`);
  return parts.join(" · ") || "Control de signos vitales";
}

/** Lista de valores fuera del rango de referencia (texto legible). */
export function vitalsOutOfRange(d) {
  const out = [];
  for (const [key, range] of Object.entries(VITAL_RANGES)) {
    const v = num(d[key]);
    if (v === null || !Number.isFinite(v)) continue;
    if (v < range.min) out.push(`${range.label} baja (${v} ${range.unit})`);
    else if (v > range.max) out.push(`${range.label} alta (${v} ${range.unit})`);
  }
  if (d.mucosa && !/normal/i.test(d.mucosa)) out.push(`Encías: ${d.mucosa}`);
  return out;
}

const PERIODS = { "90": "3 meses", "365": "1 año", all: "Todo" };
let period = "365";

function series(key) {
  const limit = period === "all" ? "" : new Date(Date.now() - Number(period) * 86400000).toISOString().slice(0, 10);
  return liveRecords("vitals")
    .filter(r => r.data.date && num(r.data[key]) !== null && Number.isFinite(num(r.data[key])) && r.data.date >= limit)
    .map(r => ({ date: r.data.date, time: r.data.time || "00:00", value: num(r.data[key]) }))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/** Gráfica de línea simple en SVG (una sola serie, sin doble eje). `band` sombrea el rango normal. */
export function lineChart(points, { unit, band, decimals = 1 }) {
  if (points.length < 2) {
    return `<p class="chart-empty">${points.length ? `Un solo registro: ${points[0].value} ${unit}. Con dos o más verás la evolución.` : "Aún no hay datos en este periodo."}</p>`;
  }
  const W = 600, H = 190, L = 44, R = 14, T = 14, B = 28;
  const times = points.map(p => new Date(p.date + "T" + p.time).getTime());
  const values = points.map(p => p.value);
  let lo = Math.min(...values, band ? band.min : Infinity);
  let hi = Math.max(...values, band ? band.max : -Infinity);
  const pad = (hi - lo) * 0.15 || 1;
  lo -= pad;
  hi += pad;
  const t0 = times[0], t1 = times[times.length - 1] || t0 + 1;
  const x = t => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const grid = ticks
    .map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="chart-grid"/><text x="${L - 6}" y="${y(v) + 3}" class="chart-axis" text-anchor="end">${v.toFixed(decimals)}</text>`)
    .join("");
  const bandRect = band
    ? `<rect x="${L}" width="${W - L - R}" y="${y(band.max)}" height="${y(band.min) - y(band.max)}" class="chart-band"/><text x="${W - R - 4}" y="${y(band.max) + 11}" class="chart-band-label" text-anchor="end">rango normal</text>`
    : "";
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(times[i]).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const dots = points
    .map((p, i) => `<circle cx="${x(times[i])}" cy="${y(p.value)}" r="4" class="chart-dot${band && (p.value < band.min || p.value > band.max) ? " out" : ""}"/>`)
    .join("");
  const first = formatDate(points[0].date), last = formatDate(points[points.length - 1].date);
  const data = esc(JSON.stringify(points.map((p, i) => ({ x: x(times[i]), y: y(p.value), v: p.value, d: p.date }))));
  return `<div class="chart-wrap" data-points="${data}" data-unit="${esc(unit)}">
    <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Evolución de ${points.length} registros entre ${first} y ${last}">
      ${bandRect}${grid}<path d="${path}" class="chart-line"/>${dots}
      <line class="chart-cross" y1="${T}" y2="${H - B}" visibility="hidden"/>
      <text x="${L}" y="${H - 8}" class="chart-axis">${esc(first)}</text><text x="${W - R}" y="${H - 8}" class="chart-axis" text-anchor="end">${esc(last)}</text>
    </svg><div class="chart-tip" hidden></div></div>`;
}

function weightSummary(points) {
  if (!points.length) return "";
  const last = points[points.length - 1];
  const first = points[0];
  const diff = Math.round((last.value - first.value) * 100) / 100;
  return `Último: <b>${last.value} kg</b> (${esc(formatDate(last.date))})` + (points.length > 1 ? ` · ${diff > 0 ? "+" : ""}${diff} kg en el periodo` : "");
}

export function renderVitalsPanel() {
  const panel = $("#vitalsPanel");
  if (!panel) return;
  const weights = series("weight");
  const temps = series("temperature");
  panel.querySelector("#vitalsPeriod").innerHTML = Object.entries(PERIODS)
    .map(([k, label]) => `<button type="button" class="chip ${k === period ? "active" : ""}" data-period="${k}">${label}</button>`)
    .join("");
  panel.querySelector("#weightSummary").innerHTML = weightSummary(weights);
  panel.querySelector("#weightChart").innerHTML = lineChart(weights, { unit: "kg", decimals: 1 });
  panel.querySelector("#temperatureChart").innerHTML = lineChart(temps, {
    unit: "°C",
    band: VITAL_RANGES.temperature,
  });
}

function onPointer(e) {
  const wrap = e.target.closest(".chart-wrap");
  if (!wrap) return;
  const svg = wrap.querySelector("svg");
  const box = svg.getBoundingClientRect();
  const sx = ((e.clientX - box.left) / box.width) * 600;
  const points = JSON.parse(wrap.dataset.points);
  const p = points.reduce((best, q) => (Math.abs(q.x - sx) < Math.abs(best.x - sx) ? q : best));
  const cross = svg.querySelector(".chart-cross");
  cross.setAttribute("x1", p.x);
  cross.setAttribute("x2", p.x);
  cross.setAttribute("visibility", "visible");
  const tip = wrap.querySelector(".chart-tip");
  tip.textContent = `${formatDate(p.d)} · ${p.v} ${wrap.dataset.unit}`;
  tip.hidden = false;
  tip.style.left = `${Math.min(Math.max((p.x / 600) * 100, 12), 88)}%`;
}

function onLeave(e) {
  const wrap = e.target.closest?.(".chart-wrap");
  if (!wrap || wrap.contains(e.relatedTarget)) return;
  wrap.querySelector(".chart-cross").setAttribute("visibility", "hidden");
  wrap.querySelector(".chart-tip").hidden = true;
}

export function initVitals() {
  const panel = $("#vitalsPanel");
  panel.addEventListener("click", e => {
    const b = e.target.closest("[data-period]");
    if (!b) return;
    period = b.dataset.period;
    renderVitalsPanel();
  });
  panel.addEventListener("pointermove", onPointer);
  panel.addEventListener("pointerdown", onPointer);
  panel.addEventListener("pointerout", onLeave);
}
