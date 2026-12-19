// Inicio: accesos rápidos para registrar y actividad reciente agrupada.
import { moduleMap, PROFILE_ID, ICONS } from "../config.js";
import { $, esc, formatDate, todayISO } from "../util.js";
import { state } from "../state.js";
import { setModule, focusRecord, recordTitle } from "./records.js";

const QUICK_ACTIONS = [
  { module: "walks", label: "Paseo", focus: "kind" },
  { module: "food", label: "Comida", focus: "grams" },
  { module: "tricks", label: "Sesión de trucos", open: true },
  { module: "vitals", label: "Peso y signos", focus: "weight" },
  { module: "training", label: "Entrenamiento", focus: "goal" },
  { module: "medicine", label: "Medicina", focus: "medicine" },
  { module: "parasites", label: "Desparasitación", focus: "product" },
  { module: "vaccines", label: "Vacuna", focus: "vaccine" },
];
const HIDDEN_FROM_FEED = new Set(["foodFavorites", "trickGuides", "profile"]);

function quickAdd(module, focus) {
  setModule(module);
  if (!focus) return; // módulos con su propio centro (Trucos): basta con abrirlo
  const field = $(`#dynamicFields [name=${focus}]`);
  document.querySelector(".form-card").scrollIntoView({ behavior: "smooth", block: "start" });
  if (field) setTimeout(() => field.focus({ preventScroll: true }), 350);
}

function whenText(r) {
  const date = r.data.date || r.data.start || "";
  const today = todayISO();
  const yesterday = todayISO(new Date(Date.now() - 86400000));
  const time = r.data.time ? ` · ${r.data.time}` : "";
  if (date === today) return "Hoy" + time;
  if (date === yesterday) return "Ayer" + time;
  return date ? formatDate(date) : "";
}

/** Agrupa registros seguidos iguales (p. ej. 6 sesiones de «Giro» el mismo día) en una sola línea. */
function groupRecent(records) {
  const groups = [];
  for (const r of records) {
    const m = moduleMap[r.type];
    const title = recordTitle(m, r.data);
    const day = r.data.date || r.data.start || "";
    const last = groups[groups.length - 1];
    if (last && last.type === r.type && last.title === title && last.day === day) last.count++;
    else groups.push({ type: r.type, title, day, count: 1, record: r });
  }
  return groups;
}

export function renderHome() {
  const quick = $("#quickActions");
  if (quick && !quick.dataset.built) {
    quick.innerHTML = QUICK_ACTIONS.map(
      a =>
        `<button type="button" class="quick-action" data-quick="${a.module}" data-focus="${a.focus || ""}"><span class="qa-icon">${
          moduleMap[a.module]?.icon || ICONS.plus
        }</span><span class="qa-label">${esc(a.label)}</span><span class="qa-plus" aria-hidden="true">＋</span></button>`
    ).join("");
    quick.dataset.built = "1";
  }
  const feed = $("#recentActivity");
  if (!feed) return;
  const recent = state.records
    .filter(r => !r.deletedAt && !HIDDEN_FROM_FEED.has(r.type) && r.id !== PROFILE_ID && moduleMap[r.type])
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 30);
  const groups = groupRecent(recent).slice(0, 6);
  feed.innerHTML = groups.length
    ? groups
        .map(g => {
          const m = moduleMap[g.type];
          return `<button type="button" class="recent-item" data-record="${esc(g.record.id)}"><span class="recent-icon t-${g.type}">${m.icon}</span><span class="recent-text"><strong>${esc(
            g.title
          )}${g.count > 1 ? ` <em>×${g.count}</em>` : ""}</strong><small>${esc(m.name)} · ${esc(whenText(g.record))}</small></span></button>`;
        })
        .join("")
    : '<p class="favorite-empty">Aquí aparecerán tus últimos registros.</p>';
}

export function initHome() {
  $("#quickActions").addEventListener("click", e => {
    const b = e.target.closest("[data-quick]");
    if (b) quickAdd(b.dataset.quick, b.dataset.focus);
  });
  $("#recentActivity").addEventListener("click", e => {
    const b = e.target.closest("[data-record]");
    if (b) focusRecord(b.dataset.record);
  });
  $("#summaryGrid").addEventListener("click", e => {
    const b = e.target.closest("[data-module]");
    if (b) setModule(b.dataset.module);
  });
}
