// Paneles de análisis para Paseos, Comidas y Entrenamientos: cifras, gráficas, metas y cronómetro de actividad.
import { $, esc, todayISO, formatDate } from "../util.js";
import { liveRecords, saveRecord } from "../state.js";
import { PROFILE_ID, BASE_FOOD, labelGrams } from "../config.js";
import { sync } from "../sync.js";
import { toast } from "../ui.js";
import { num, latestWeight, dailyGoals } from "./summary.js";
import { profileData } from "./profile.js";
import { isTreat, isTrainingTreat } from "./food.js";

const MODULES_WITH_INSIGHTS = new Set(["walks", "food", "training"]);
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const dayISO = offset => todayISO(new Date(Date.now() - offset * 86400000));
const DAY_NAMES = ["D", "L", "M", "X", "J", "V", "S"];

const periods = { walks: "7", food: "7", training: "30" };
const PERIOD_LABELS = { "7": "Semana", "30": "Mes", "90": "3 meses" };

function readLocal(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

// --- Piezas comunes -----------------------------------------------------------
const kpi = (label, value, detail = "") => `<div class="ins-kpi"><small>${esc(label)}</small><b>${value}</b>${detail ? `<span>${detail}</span>` : ""}</div>`;

/** Gráfica de barras con línea de meta opcional. items: {label, value, title, today} */
function bars(items, goal, unit, tone = "") {
  const max = Math.max(goal || 0, ...items.map(i => i.value), 1);
  const dense = items.length > 16;
  return `<div class="ins-bars ${dense ? "dense" : ""} ${tone}" role="img" aria-label="Gráfica">
    ${goal ? `<i class="ins-goal" style="--g:${(goal / max).toFixed(3)}"><span>meta ${esc(Math.round(goal))} ${esc(unit)}</span></i>` : ""}
    ${items
      .map(
        i => `<div class="ins-col ${i.today ? "today" : ""} ${goal && i.value >= goal ? "met" : ""}" title="${esc(i.title)}">
        <span class="ins-bar-wrap"><span class="ins-bar" style="height:${((i.value / max) * 100).toFixed(1)}%">${!dense && i.value ? `<b>${esc(Math.round(i.value))}</b>` : ""}</span></span>
        <small>${esc(i.label)}</small></div>`
      )
      .join("")}
  </div>`;
}

/** Barras horizontales para repartos (por tipo, por momento del día). */
function split(rows, unit) {
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  return rows.length
    ? `<div class="ins-split">${rows
        .map(
          r => `<div class="ins-split-row"><span>${esc(r.label)}</span><div class="ins-split-bar"><i style="width:${((r.value / total) * 100).toFixed(1)}%"></i></div><b>${esc(
            Math.round(r.value)
          )} ${esc(unit)}</b></div>`
        )
        .join("")}</div>`
    : '<p class="hint">Aún no hay datos en este periodo.</p>';
}

/** Valores diarios (period ≤ 30) o semanales (90 días) de una métrica. */
function series(records, days, valueOf) {
  const byDay = new Map();
  for (const r of records) byDay.set(r.data.date, (byDay.get(r.data.date) || 0) + valueOf(r));
  if (days <= 30) {
    return Array.from({ length: days }, (_, k) => {
      const d = dayISO(days - 1 - k);
      const label = days === 7 ? (k === days - 1 ? "Hoy" : DAY_NAMES[new Date(d + "T12:00:00").getDay()]) : String(Number(d.slice(8)));
      return { label, value: byDay.get(d) || 0, title: `${formatDate(d)}: ${round(byDay.get(d) || 0)}`, today: k === days - 1 };
    });
  }
  const weeks = Math.ceil(days / 7);
  return Array.from({ length: weeks }, (_, w) => {
    let value = 0;
    const from = dayISO((weeks - w) * 7 - 1);
    for (let i = 0; i < 7; i++) value += byDay.get(dayISO((weeks - 1 - w) * 7 + i)) || 0;
    return { label: `${Number(from.slice(8))}/${Number(from.slice(5, 7))}`, value, title: `Semana del ${formatDate(from)}: ${round(value)}`, today: w === weeks - 1 };
  });
}

function streak(records) {
  const days = new Set(records.map(r => r.data.date));
  let n = 0;
  let offset = days.has(dayISO(0)) ? 0 : 1; // si hoy aún no hay, la racha sigue viva desde ayer
  while (days.has(dayISO(offset))) {
    n++;
    offset++;
  }
  return n;
}

const inPeriod = (type, days) => {
  const from = dayISO(days - 1);
  return liveRecords(type).filter(r => r.data.date && r.data.date >= from && r.data.date <= dayISO(0));
};

const periodChips = id =>
  `<div class="chip-row ins-periods" role="group" aria-label="Periodo">${Object.entries(PERIOD_LABELS)
    .map(([k, l]) => `<button type="button" class="chip ${periods[id] === k ? "active" : ""}" data-ins-period="${k}">${l}</button>`)
    .join("")}</div>`;

// --- Cronómetro de actividad (paseo o entrenamiento sin Garmin) ----------------------
const TIMER_KEY = "activity-timer";
let timerTick = null;

function timerMarkup(id) {
  const t = readLocal(TIMER_KEY, null);
  const label = id === "walks" ? "paseo" : "sesión";
  if (t && t.module === id) {
    return `<div class="ins-timer running"><div><small>${id === "walks" ? "Paseo en curso" : "Sesión en curso"} desde las ${esc(
      new Date(t.start).toTimeString().slice(0, 5)
    )}</small><b id="insTimerClock">0:00</b></div><div class="ins-timer-actions"><button type="button" class="secondary-button" data-timer-cancel>Descartar</button><button type="button" class="primary-button" data-timer-stop>Terminar y registrar</button></div></div>`;
  }
  return `<div class="ins-timer"><div><small>¿Sin Garmin? Mide ${id === "walks" ? "el paseo" : "la sesión"} desde el iPhone</small><b>Cronómetro</b></div><button type="button" class="primary-button" data-timer-start>▶ Empezar ${label}</button></div>`;
}

function startClock() {
  clearInterval(timerTick);
  const t = readLocal(TIMER_KEY, null);
  if (!t) return;
  const tick = () => {
    const el = $("#insTimerClock");
    if (!el) return clearInterval(timerTick);
    const s = Math.floor((Date.now() - t.start) / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    el.textContent = `${h ? h + ":" + String(m).padStart(2, "0") : m}:${String(s % 60).padStart(2, "0")}`;
  };
  tick();
  timerTick = setInterval(tick, 1000);
}

function stopTimer(id) {
  const t = readLocal(TIMER_KEY, null);
  writeLocal(TIMER_KEY, null);
  clearInterval(timerTick);
  renderInsights(id);
  if (!t) return;
  const start = new Date(t.start);
  const minutes = Math.max(1, Math.round((Date.now() - t.start) / 60000));
  const set = (name, value) => {
    const f = $(`#dynamicFields [name=${name}]`);
    if (f) f.value = value;
  };
  set("date", todayISO(start));
  set("time", start.toTimeString().slice(0, 5));
  set("duration", minutes);
  document.querySelector(".form-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
  toast(`${minutes} min listos en el formulario: completa el tipo y guarda`);
}

// --- Paseos -------------------------------------------------------------------
function walksPanel() {
  const days = Number(periods.walks);
  const goals = dailyGoals();
  const walks = inPeriod("walks", days);
  const km = round(walks.reduce((s, r) => s + num(r.data.distance), 0), 2);
  const min = Math.round(walks.reduce((s, r) => s + num(r.data.duration), 0));
  const activeDays = new Set(walks.map(r => r.data.date)).size;
  const longest = [...walks].sort((a, b) => num(b.data.distance) - num(a.data.distance))[0];
  const metDays = series(walks, Math.min(days, 30), r => num(r.data.duration)).filter(d => d.value >= goals.minutes).length;
  const byKind = new Map();
  const byMoment = new Map([["Mañana", 0], ["Tarde", 0], ["Noche", 0]]);
  for (const r of walks) {
    byKind.set(r.data.kind || "Sin tipo", (byKind.get(r.data.kind || "Sin tipo") || 0) + num(r.data.duration));
    const h = Number(String(r.data.time || "").slice(0, 2));
    if (Number.isFinite(h) && r.data.time) {
      const k = h < 12 ? "Mañana" : h < 18 ? "Tarde" : "Noche";
      byMoment.set(k, byMoment.get(k) + num(r.data.duration));
    }
  }
  const s = streak(liveRecords("walks"));
  return `${timerMarkup("walks")}
    ${periodChips("walks")}
    <div class="ins-kpis">
      ${kpi("Distancia", `${km} km`, `${plural(walks.length, "paseo", "paseos")}`)}
      ${kpi("Tiempo", `${min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`}`, `${activeDays ? Math.round(min / days) : 0} min/día de media`)}
      ${kpi("Racha", `🔥 ${s}`, s === 1 ? "día seguido" : "días seguidos")}
      ${kpi("Meta cumplida", `${metDays}/${Math.min(days, 30)}`, `días con ${goals.minutes}+ min`)}
    </div>
    <h4>Minutos por ${days > 30 ? "semana" : "día"}</h4>
    ${bars(series(walks, days, r => num(r.data.duration)), days > 30 ? goals.minutes * 7 : goals.minutes, "min")}
    <div class="ins-two">
      <div><h4>Por tipo de paseo</h4>${split([...byKind].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value), "min")}</div>
      <div><h4>Momento del día</h4>${split([...byMoment].filter(([, v]) => v).map(([label, value]) => ({ label, value })), "min")}</div>
    </div>
    ${
      longest && num(longest.data.distance)
        ? `<p class="ins-note">🏆 Paseo más largo del periodo: <b>${esc(longest.data.distance)} km</b> el ${esc(formatDate(longest.data.date))}${
            longest.data.place ? ` en ${esc(longest.data.place)}` : ""
          }.</p>`
        : ""
    }`;
}

// --- Comidas ------------------------------------------------------------------
const ACTIVITY = {
  "Adulto esterilizado": 1.6,
  "Adulto entero": 1.8,
  "Muy activo": 2.0,
  "Bajar de peso": 1.0,
  "Cachorro": 2.0,
  "Mayor (senior)": 1.4,
};

/** Energía diaria orientativa: RER = 70 × peso^0,75, por un factor según la etapa y actividad. */
export function dailyEnergy() {
  const w = latestWeight();
  if (!w) return null;
  const p = profileData();
  const level = ACTIVITY[p.activityLevel] ? p.activityLevel : p.neutered === "No" ? "Adulto entero" : "Adulto esterilizado";
  // Para bajar de peso, la energía se calcula con el peso ideal (si está en la ficha), no con el actual.
  const ideal = num(p.idealWeight);
  const basis = level === "Bajar de peso" && ideal > 0 && ideal < w.kg ? ideal : w.kg;
  const rer = 70 * basis ** 0.75;
  return { kg: w.kg, basis, level, rer: Math.round(rer), kcal: Math.round(rer * ACTIVITY[level]) };
}

/** Gramos de Nutrecan al día según las kcal que necesita tu perro (deja un 10% para premios). */
export function suggestedDailyGrams() {
  const e = dailyEnergy();
  return e ? Math.round((e.kcal * 0.9 * 100) / BASE_FOOD.kcal100 / 5) * 5 : 0;
}

function foodPanel() {
  const days = Number(periods.food);
  const goals = dailyGoals();
  const energy = dailyEnergy();
  const food = { data: BASE_FOOD };
  const meals = inPeriod("food", days);
  const today = meals.filter(r => r.data.date === dayISO(0));
  const kcalToday = Math.round(today.reduce((s, r) => s + num(r.data.kcal), 0));
  const treats = r => isTreat(r.data);
  const gToday = Math.round(today.filter(r => !treats(r)).reduce((s, r) => s + num(r.data.grams), 0));
  const trainingToday = today.filter(r => isTrainingTreat(r.data));
  const trainingKcal = Math.round(trainingToday.reduce((s, r) => s + num(r.data.kcal), 0));
  const treatKcal = Math.round(today.filter(treats).reduce((s, r) => s + num(r.data.kcal), 0));
  const suggestedGrams = energy && food ? Math.round((energy.kcal * 0.9 * 100) / num(food.data.kcal100) / 5) * 5 : 0;
  const kcalGoal = energy?.kcal || 0;
  const perMeal = goals.grams && goals.meals ? Math.round(goals.grams / goals.meals) : 0;
  const pct = kcalGoal ? Math.min(100, Math.round((kcalToday / kcalGoal) * 100)) : 0;
  const hasValue = v => v !== undefined && v !== null && String(v).trim() !== "" && Number.isFinite(Number(String(v).replace(",", ".")));
  const dailyCoverage = Array.from({ length: days }, (_, i) => {
    const date = dayISO(days - 1 - i);
    const records = meals.filter(r => r.data.date === date);
    const known = records.filter(r => hasValue(r.data.kcal));
    const total = known.reduce((sum, r) => sum + Number(String(r.data.kcal).replace(",", ".")), 0);
    return { date, records, known, total };
  });

  const ration = energy
    ? `<div class="ins-ration"><div><p class="eyebrow">RACIÓN DIARIA ORIENTATIVA</p>
        <h4>${esc(energy.kcal)} kcal al día</h4>
        <p>Para ${esc(energy.kg)} kg${energy.basis !== energy.kg ? ` (calculada con su peso ideal de ${esc(energy.basis)} kg)` : ""} · ${esc(energy.level.toLowerCase())} (energía en reposo ${esc(energy.rer)} kcal × ${esc(ACTIVITY[energy.level])}).
        Con <b>${esc(food.data.name)}</b> (${esc(food.data.kcal100)} kcal/100 g) son unos <b>${suggestedGrams} g al día</b> (${round(suggestedGrams / BASE_FOOD.cupGrams).toLocaleString("es")} tazas), dejando un 10% para premios.</p>
        <p class="ins-label-table">Tabla de la bolsa para ${esc(energy.kg)} kg: <b>${labelGrams(energy.kg, 0)} g</b> actividad baja · <b>${labelGrams(energy.kg, 1)} g</b> moderada · <b>${labelGrams(energy.kg, 2)} g</b> alta.</p>
        <small>Es una guía general: ajusta según la condición corporal de tu perro y lo que indique el veterinario. Cambia la etapa en la ficha («Rutina diaria»).</small></div>
        ${
          suggestedGrams && Number(goals.grams) !== suggestedGrams
            ? `<button type="button" class="secondary-button" data-food-goal="${suggestedGrams}">Usar ${suggestedGrams} g como meta</button>`
            : suggestedGrams
              ? '<span class="week-pill">Meta al día ✓</span>'
              : ""
        }</div>`
    : `<div class="ins-ration"><div><p class="eyebrow">RACIÓN DIARIA</p><h4>Registra el peso de tu perro</h4><p>Con su peso en Registros vitales calculo cuántas kcal y gramos necesita al día.</p></div><button type="button" class="secondary-button" data-goto-module="vitals">Ir a registros vitales</button></div>`;

  return `${ration}
    <div class="ins-today">
      <div class="ins-today-head"><b>Hoy · registrado</b><span>${today.some(r => hasValue(r.data.kcal)) ? kcalToday : "Desconocido"} ${kcalGoal ? `de ${kcalGoal} ` : ""}kcal · ${today.some(r => !treats(r) && hasValue(r.data.grams)) ? gToday : "Desconocido"}${goals.grams ? ` de ${goals.grams}` : ""} g${
        perMeal ? ` · ${perMeal} g por comida` : ""
      }</span></div>
      ${
        kcalGoal && today.length && today.every(r => hasValue(r.data.kcal)) && kcalToday < kcalGoal
          ? `<p class="ins-left">La diferencia entre las kcal registradas y la meta es de <b>${Math.max(0, kcalGoal - kcalToday)} kcal</b> ≈ <b>${Math.round(((kcalGoal - kcalToday) * 100) / BASE_FOOD.kcal100 / 5) * 5} g de Nutrecan</b>.</p>`
          : kcalGoal && today.length && today.every(r => hasValue(r.data.kcal)) && kcalToday >= kcalGoal
            ? '<p class="ins-left">Los registros de hoy alcanzan la meta orientativa.</p>'
            : ""
      }
      <p class="hint">Solo se muestran cantidades registradas; la cobertura del día es desconocida${today.some(r => !hasValue(r.data.kcal)) ? " y hay registros sin calorías" : ""}.</p>
      <div class="pc-bar ins-kcal-bar ${pct >= 100 ? "full" : ""}"><i style="width:${pct}%"></i></div>
      <div class="ins-meals">${
        today.length
          ? today
              .map(r => {
                const d = r.data;
                const title = isTrainingTreat(d) ? "🎯 Premio de entrenamiento" : treats(r) ? "Snack o premio" : d.moment || d.kind || "Comida";
                const g = treats(r) ? d.snackGrams || d.grams : d.grams;
                return `<span class="ins-meal ${treats(r) ? "treat" : ""}"><b>${esc(title)}${d.time ? ` · ${esc(d.time)}` : ""}</b>${esc(d.food || "")}${g ? ` · ${esc(g)} g` : ""}${d.kcal ? ` · ${esc(d.kcal)} kcal` : ""}</span>`;
              })
              .join("")
          : '<span class="hint">Aún no hay comidas registradas hoy.</span>'
      }</div>
      ${trainingToday.length ? `<p class="ins-note">🎯 Premios de entrenamiento hoy: ${plural(trainingToday.length, "vez", "veces")} · ${trainingKcal} kcal (ya incluidos arriba).</p>` : ""}
      ${kcalGoal && treatKcal > kcalGoal * 0.1 ? `<p class="ins-note warn">Los premios de hoy (${treatKcal} kcal) pasan del 10% recomendado (${Math.round(kcalGoal * 0.1)} kcal).</p>` : ""}
    </div>
    ${periodChips("food")}
    <p class="ins-note">Fuente: comidas y premios registrados en OnyxApp, del ${esc(formatDate(dayISO(days - 1)))} al ${esc(formatDate(dayISO(0)))}. Tener registros no confirma que el día esté completo. Sin esa confirmación no se calcula un promedio diario ni se comparan periodos.</p>
    <div class="ins-kpis">
      ${kpi("Días con registros", `${dailyCoverage.filter(d => d.records.length).length}/${days}`, "cobertura de registros, no de comidas reales")}
      ${kpi("Registros", meals.length, "comidas y premios")}
      ${kpi("Kcal registradas", dailyCoverage.some(d => d.known.length) ? `${Math.round(dailyCoverage.reduce((s, d) => s + d.total, 0))}` : "Desconocidas", `${meals.filter(r => hasValue(r.data.kcal)).length}/${meals.length} registros con kcal; total parcial`)}
      ${kpi("Premios", meals.filter(treats).length, `${meals.filter(r => isTrainingTreat(r.data)).length} marcados para entrenamiento`)}
    </div>
    <details><summary>Cobertura por día</summary>
      <p class="hint">Un día sin registros o una caloría sin dato es desconocido, no cero. Las sumas son solo lo registrado y pueden estar incompletas.</p>
      <div class="ins-meals">${dailyCoverage.map(d => `<span class="ins-meal"><b>${esc(formatDate(d.date))}</b>${d.records.length ? `${d.records.length} registros · ${d.known.length}/${d.records.length} con kcal · ${d.known.length ? `${Math.round(d.total)} kcal registradas` : "kcal desconocidas"} · día sin confirmar` : "Sin registros · desconocido"}</span>`).join("")}</div>
    </details>`;
}

// --- Entrenamientos -----------------------------------------------------------
const TRAINING_KINDS = ["Obediencia", "Agilidad", "Paseo con correa", "Juego", "Condición física"];

function trainingPanel() {
  const days = Number(periods.training);
  const sessions = inPeriod("training", days);
  const all = liveRecords("training");
  const min = Math.round(sessions.reduce((s, r) => s + num(r.data.duration), 0));
  const week = inPeriod("training", 7);
  const weekMin = Math.round(week.reduce((s, r) => s + num(r.data.duration), 0));
  const byKind = new Map();
  const byMinutes = min > 0; // sin duraciones registradas, se reparte por número de sesiones
  for (const r of sessions) byKind.set(r.data.kind || "Otro", (byKind.get(r.data.kind || "Otro") || 0) + (byMinutes ? num(r.data.duration) : 1));
  const lastOf = kind =>
    all
      .filter(r => r.data.kind === kind && r.data.date)
      .map(r => r.data.date)
      .sort()
      .pop();
  const daysSince = d => Math.round((new Date(dayISO(0) + "T12:00:00") - new Date(d + "T12:00:00")) / 86400000);
  const suggestions = TRAINING_KINDS.map(k => ({ kind: k, last: lastOf(k) }))
    .map(x => ({ ...x, since: x.last ? daysSince(x.last) : Infinity }))
    .filter(x => x.since >= 7)
    .sort((a, b) => b.since - a.since)
    .slice(0, 3);
  const goals = sessions.filter(r => r.data.goal).slice(-50);
  const goalCount = new Map();
  for (const r of goals) goalCount.set(r.data.goal.trim(), (goalCount.get(r.data.goal.trim()) || 0) + 1);
  const topGoals = [...goalCount].sort((a, b) => b[1] - a[1]).slice(0, 4);

  return `${timerMarkup("training")}
    <div class="ins-week ${week.length >= 3 ? "met" : ""}"><div><b>${plural(week.length, "sesión", "sesiones")} esta semana</b><small>${weekMin} min · la meta sugerida son 3 sesiones cortas por semana</small></div>
      <div class="ins-dots">${[0, 1, 2].map(i => `<i class="${week.length > i ? "on" : ""}"></i>`).join("")}</div></div>
    ${periodChips("training")}
    <div class="ins-kpis">
      ${kpi("Sesiones", sessions.length, `en ${PERIOD_LABELS[periods.training].toLowerCase()}`)}
      ${kpi("Minutos", min, sessions.length ? `${Math.round(min / sessions.length)} min por sesión` : "")}
      ${kpi("Racha", `🔥 ${streak(all)}`, "días seguidos")}
      ${kpi("Tipos", byKind.size, "variedad de práctica")}
    </div>
    <h4>Minutos por ${days > 30 ? "semana" : "día"}</h4>
    ${bars(series(sessions, days, r => num(r.data.duration)), 0, "min", "aqua")}
    <div class="ins-two">
      <div><h4>Por tipo</h4>${split([...byKind].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value), byMinutes ? "min" : "ses.")}</div>
      <div><h4>Para equilibrar</h4>${
        suggestions.length
          ? `<div class="ins-suggest">${suggestions
              .map(
                s =>
                  `<button type="button" class="ins-suggest-item" data-train-kind="${esc(s.kind)}"><b>${esc(s.kind)}</b><small>${
                    s.last ? `hace ${s.since} días` : "aún sin practicar"
                  }</small><span>＋</span></button>`
              )
              .join("")}</div>`
          : '<p class="hint">¡Muy bien! Practicaste todos los tipos en la última semana.</p>'
      }
      ${topGoals.length ? `<h4>Objetivos frecuentes</h4><div class="pc-missing">${topGoals.map(([g, n]) => `<span class="chip">${esc(g)} ×${n}</span>`).join("")}</div>` : ""}</div>
    </div>`;
}

// --- Render e interacción -------------------------------------------------------
const TITLES = {
  walks: ["ACTIVIDAD", "Resumen de paseos"],
  food: ["NUTRICIÓN", "Ración y consumo"],
  training: ["PROGRESO", "Plan de entrenamiento"],
};

export function renderInsights(id) {
  const panel = $("#insightsPanel");
  if (!panel) return;
  panel.hidden = !MODULES_WITH_INSIGHTS.has(id);
  if (panel.hidden) return clearInterval(timerTick);
  panel.dataset.module = id;
  const [eyebrow, title] = TITLES[id];
  const body = id === "walks" ? walksPanel() : id === "food" ? foodPanel() : trainingPanel();
  panel.innerHTML = `<div class="panel-heading"><div><p class="eyebrow">${eyebrow}</p><h3>${title}</h3></div></div>${body}`;
  startClock();
}

export function initInsights() {
  const panel = $("#insightsPanel");
  if (!panel) return;
  panel.addEventListener("click", async e => {
    const id = panel.dataset.module;
    const period = e.target.closest("[data-ins-period]");
    if (period) {
      periods[id] = period.dataset.insPeriod;
      return renderInsights(id);
    }
    if (e.target.closest("[data-timer-start]")) {
      writeLocal(TIMER_KEY, { module: id, start: Date.now() });
      return renderInsights(id);
    }
    if (e.target.closest("[data-timer-stop]")) return stopTimer(id);
    if (e.target.closest("[data-timer-cancel]")) {
      writeLocal(TIMER_KEY, null);
      return renderInsights(id);
    }
    const goal = e.target.closest("[data-food-goal]");
    if (goal) {
      const data = { ...profileData(), foodGoal: goal.dataset.foodGoal };
      await saveRecord({ id: PROFILE_ID, type: "profile", data });
      toast(`Meta de comida: ${goal.dataset.foodGoal} g al día`);
      renderInsights(id);
      if (navigator.onLine) sync();
      return;
    }
    const go = e.target.closest("[data-goto-module]");
    if (go) return import("./records.js").then(m => m.setModule(go.dataset.gotoModule));
    const kind = e.target.closest("[data-train-kind]");
    if (kind) {
      const f = $("#dynamicFields [name=kind]");
      if (f) f.value = kind.dataset.trainKind;
      document.querySelector(".form-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => $("#dynamicFields [name=duration]")?.focus({ preventScroll: true }), 350);
    }
  });
}

/** Al abrir un módulo con cronómetro activo de otro módulo, avisa en Inicio (para no olvidarlo). */
export const runningTimer = () => readLocal(TIMER_KEY, null);
