// Resumen en Inicio: el día de tu perro frente a sus metas y la semana de paseos en una gráfica.
import { $, esc, todayISO, formatDate } from "../util.js";
import { liveRecords } from "../state.js";
import { ICONS } from "../config.js";
import { profileData } from "./profile.js";
import { trickStats } from "./tricks.js";

export const num = v => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function walkStats(fromDate, toDate) {
  const walks = liveRecords("walks").filter(r => r.data.date >= fromDate && r.data.date <= toDate);
  return {
    count: walks.length,
    km: round(walks.reduce((s, r) => s + num(r.data.distance), 0), 2),
    minutes: Math.round(walks.reduce((s, r) => s + num(r.data.duration), 0)),
  };
}

function foodStats(fromDate, toDate) {
  const meals = liveRecords("food").filter(r => r.data.date >= fromDate && r.data.date <= toDate);
  return {
    count: meals.length,
    grams: Math.round(meals.reduce((s, r) => s + num(r.data.grams), 0)),
    kcal: Math.round(meals.reduce((s, r) => s + num(r.data.kcal), 0)),
  };
}

/** Último peso registrado y cambio frente a hace un mes. */
export function latestWeight() {
  const weights = liveRecords("vitals")
    .filter(r => r.data.date && num(r.data.weight) > 0)
    .sort((a, b) => (a.data.date + (a.data.time || "")).localeCompare(b.data.date + (b.data.time || "")));
  if (!weights.length) return null;
  const last = weights[weights.length - 1];
  const monthAgo = todayISO(new Date(new Date(last.data.date + "T12:00:00").getTime() - 30 * 86400000));
  const reference = [...weights].reverse().find(r => r.data.date <= monthAgo);
  return { kg: num(last.data.weight), date: last.data.date, diff: reference ? round(num(last.data.weight) - num(reference.data.weight), 2) : null };
}

/** Metas diarias de la ficha (con valores por defecto razonables para paseos y trucos). */
export function dailyGoals() {
  const p = profileData();
  return {
    walks: num(p.walkGoal) || 2,
    minutes: num(p.walkMinutesGoal) || 60,
    grams: num(p.foodGoal) || 0,
    meals: num(p.mealsPerDay) || 0,
  };
}

const R = 26;
const CIRC = 2 * Math.PI * R;
function ring(label, value, goal, unit, detail, tone, module) {
  const pct = goal ? Math.min(1, value / goal) : value ? 1 : 0;
  const done = goal && value >= goal;
  return `<button type="button" class="day-ring ${tone} ${done ? "done" : ""}" data-module="${module}" aria-label="${esc(label)}: ${esc(value + unit)}${goal ? ` de ${goal}${unit}` : ""}">
    <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${R}" class="track"/><circle cx="32" cy="32" r="${R}" class="bar"${pct ? "" : ' stroke-opacity="0"'} stroke-dasharray="${(pct * CIRC).toFixed(1)} ${CIRC.toFixed(1)}"/></svg>
    <span class="ring-value">${done ? "✓" : esc(value)}<small>${done ? "" : esc(unit)}</small></span>
    <span class="ring-label">${esc(label)}</span><small class="ring-detail">${detail}</small></button>`;
}

function weekChart(goalMinutes) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = todayISO(new Date(Date.now() - i * 86400000));
    days.push({ date: d, ...walkStats(d, d) });
  }
  const max = Math.max(goalMinutes, ...days.map(d => d.minutes), 1);
  const names = ["D", "L", "M", "X", "J", "V", "S"];
  const goalTop = 100 - (goalMinutes / max) * 100;
  return `<div class="week-bars" role="img" aria-label="Minutos de paseo de los últimos 7 días">
      <i class="week-goal" style="top:${goalTop.toFixed(1)}%"><span>meta ${goalMinutes} min</span></i>
      ${days
        .map((d, i) => {
          const h = (d.minutes / max) * 100;
          const day = names[new Date(d.date + "T12:00:00").getDay()];
          return `<div class="week-col ${i === 6 ? "today" : ""} ${d.minutes >= goalMinutes ? "met" : ""}" title="${esc(formatDate(d.date))}: ${d.minutes} min · ${d.km} km">
            <span class="week-bar" style="height:${Math.max(h, d.minutes ? 4 : 0).toFixed(1)}%"><b>${d.minutes || ""}</b></span><small>${i === 6 ? "Hoy" : day}</small></div>`;
        })
        .join("")}
    </div>`;
}

export function renderSummary() {
  const grid = $("#summaryGrid");
  if (!grid) return;
  const today = todayISO();
  const weekStart = todayISO(new Date(Date.now() - 6 * 86400000));
  const goals = dailyGoals();
  const walksToday = walkStats(today, today);
  const walksWeek = walkStats(weekStart, today);
  const foodToday = foodStats(today, today);
  const foodWeek = foodStats(weekStart, today);
  const tricks = trickStats();
  const tricksToday = liveRecords("tricks").filter(r => r.data.date === today);
  const tricksMin = Math.round(tricksToday.reduce((s, r) => s + num(r.data.duration), 0));
  const weight = latestWeight();
  const weekMet = [0, 1, 2, 3, 4, 5, 6].filter(i => {
    const d = todayISO(new Date(Date.now() - i * 86400000));
    return walkStats(d, d).minutes >= goals.minutes;
  }).length;

  const foodDetail = goals.grams
    ? `${foodToday.grams} de ${goals.grams} g${foodToday.kcal ? ` · ${foodToday.kcal} kcal` : ""}`
    : foodToday.count
      ? `${plural(foodToday.count, "comida", "comidas")}${foodToday.kcal ? ` · ${foodToday.kcal} kcal` : ""}`
      : "Define la meta en la ficha";

  grid.innerHTML = `<section class="today-card">
      <div class="today-head"><div><p class="eyebrow">HOY CON TU PERRO</p><h2>${esc(new Date().toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" }))}</h2></div>
        <button type="button" class="text-button" data-profile-edit>Metas</button></div>
      <div class="day-rings">
        ${ring("Paseos", walksToday.count, goals.walks, "", walksToday.count ? `${walksToday.km} km` : "Aún sin salir", "sky", "walks")}
        ${ring("Minutos", walksToday.minutes, goals.minutes, "", `meta ${goals.minutes} min`, "aqua", "walks")}
        ${ring("Comida", goals.grams ? foodToday.grams : foodToday.count, goals.grams || goals.meals, goals.grams ? "g" : "", foodDetail, "amber", "food")}
        ${ring("Trucos", tricksToday.length, 1, "", tricksToday.length ? `${tricksMin} min · 🔥 ${tricks.streak}` : tricks.streak ? `racha 🔥 ${tricks.streak}, ¡no la pierdas!` : "Una sesión corta", "violet", "tricks")}
      </div>
    </section>
    <section class="week-card">
      <div class="today-head"><div><p class="eyebrow">ÚLTIMOS 7 DÍAS</p><h2>${walksWeek.km} km · ${plural(walksWeek.count, "paseo", "paseos")}</h2></div>
        <span class="week-pill">${weekMet}/7 días con la meta</span></div>
      ${weekChart(goals.minutes)}
      <div class="week-facts">
        <button type="button" data-module="vitals"><span>${ICONS.vitals}</span><b>${weight ? `${weight.kg} kg` : "—"}</b><small>${
          weight ? `${esc(formatDate(weight.date))}${weight.diff !== null ? ` · ${weight.diff > 0 ? "+" : ""}${weight.diff} kg/mes` : ""}` : "Registra el peso"
        }</small></button>
        <button type="button" data-module="food"><span>${ICONS.food}</span><b>${foodWeek.kcal ? `${Math.round(foodWeek.kcal / 7)} kcal` : `${Math.round(foodWeek.grams / 7)} g`}</b><small>promedio por día</small></button>
        <button type="button" data-module="tricks"><span>${ICONS.tricks}</span><b>${tricks.weekSessions}</b><small>${tricks.weekSessions === 1 ? "sesión de trucos" : "sesiones de trucos"}</small></button>
      </div>
    </section>`;
}
