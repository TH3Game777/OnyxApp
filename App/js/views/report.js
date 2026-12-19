// Informe para el veterinario: resumen imprimible (o PDF) de un periodo, con todo lo registrado de tu perro.
import { VITAL_RANGES, moduleMap } from "../config.js";
import { $, esc, todayISO, formatDate } from "../util.js";
import { state, liveRecords } from "../state.js";
import { updateNav, closeMobileNav } from "./dashboard.js";
import { profileData, age } from "./profile.js";
import { lineChart, vitalsOutOfRange } from "./vitals.js";

const num = v => {
  const n = Number(String(v ?? "").replace(",", "."));
  return v === null || v === undefined || String(v).trim() === "" || !Number.isFinite(n) ? null : n;
};
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const byDate = (a, b) => String(a.data.date || "").localeCompare(String(b.data.date || "")) || String(a.data.time || "").localeCompare(String(b.data.time || ""));
const inRange = (from, to) => r => r.data.date && r.data.date >= from && r.data.date <= to;

function table(headers, rows, keepEmpty = false) {
  if (!rows.length) return '<p class="r-empty">Sin registros en este periodo.</p>';
  // Quita las columnas sin ningún dato (p. ej. si nunca se midió la frecuencia respiratoria).
  const keep = headers.map((_, i) => keepEmpty || i === 0 || rows.some(r => r[i] !== "—" && r[i] !== "" && r[i] != null));
  headers = headers.filter((_, i) => keep[i]);
  rows = rows.map(r => Object.assign(r.filter((_, i) => keep[i]), { flag: r.flag }));
  return `<table class="r-table"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map(cells => `<tr${cells.flag ? ' class="r-flag"' : ""}>${cells.map(c => `<td>${c ?? ""}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

const fmt = d => (d ? esc(formatDate(d)) : "—");
const val = (v, unit = "") => (v === null || v === undefined || v === "" ? "—" : esc(v) + (unit ? " " + unit : ""));

function section(title, body) {
  return `<section class="r-section"><h2>${esc(title)}</h2>${body}</section>`;
}

function buildReport({ from, to, reason, include }) {
  const p = profileData();
  const days = Math.max(1, Math.round((new Date(to) - new Date(from)) / 86400000) + 1);
  const parts = [];

  // Encabezado
  const facts = [
    ["Raza", p.breed], ["Sexo", [p.sex, p.neutered === "Sí" ? "esterilizado" : p.neutered === "No" ? "no esterilizado" : ""].filter(Boolean).join(", ")],
    ["Edad", p.birthDate ? `${age(p.birthDate)} (nació ${formatDate(p.birthDate)})` : ""], ["Microchip", p.microchip], ["Color", p.color],
    ["Alergias", p.allergies], ["Condiciones", p.conditions], ["Medicamentos actuales", p.currentMeds], ["Alimentación habitual", p.diet],
  ].filter(([, v]) => v);
  parts.push(`<header class="r-header"><div><p class="r-kicker">INFORME PARA EL VETERINARIO</p><h1>${esc(p.name || "tu perro")}</h1>
    <p>Periodo: ${fmt(from)} – ${fmt(to)} (${days} días) · Generado el ${fmt(todayISO())}</p></div>
    <div class="r-owner">${p.owner1Name ? `<b>${esc(p.owner1Name)}</b>` : ""}${p.owner1Phone ? `<span>${esc(p.owner1Phone)}</span>` : ""}</div></header>
    ${facts.length ? `<dl class="r-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : '<p class="r-empty">Completa la Ficha de tu perro para incluir sus datos aquí.</p>'}
    ${reason ? `<div class="r-reason"><b>Motivo de la consulta</b><p>${esc(reason)}</p></div>` : ""}`);

  // Signos vitales y peso
  if (include.vitals) {
    const vitals = liveRecords("vitals").filter(inRange(from, to)).sort(byDate);
    const weights = vitals.filter(r => num(r.data.weight) !== null).map(r => ({ date: r.data.date, time: r.data.time || "00:00", value: num(r.data.weight) }));
    let weightText = "";
    if (weights.length) {
      const first = weights[0].value, last = weights[weights.length - 1].value;
      weightText = `<p class="r-note">Peso inicial ${first} kg → final ${last} kg (${last - first > 0 ? "+" : ""}${round(last - first, 2)} kg). Mínimo ${Math.min(...weights.map(w => w.value))} kg · máximo ${Math.max(...weights.map(w => w.value))} kg.</p>`;
    }
    const rows = vitals.map(r => {
      const d = r.data, out = vitalsOutOfRange(d);
      const cells = [fmt(d.date), val(d.weight, "kg"), val(d.temperature, "°C"), val(d.heartRate), val(d.respRate), val(d.bodyCondition), val(d.mucosa), esc(d.notes || "")];
      cells.flag = out.length > 0;
      return cells;
    });
    parts.push(
      section(
        "Peso y signos vitales",
        weightText +
          (weights.length > 1 ? `<div class="r-chart">${lineChart(weights, { unit: "kg" })}</div>` : "") +
          table(["Fecha", "Peso", "Temp.", "FC (lpm)", "FR (rpm)", "Cond. corporal", "Encías", "Observaciones"], rows) +
          `<p class="r-small">Filas marcadas: valores fuera de la referencia general (temperatura ${VITAL_RANGES.temperature.min}–${VITAL_RANGES.temperature.max} °C, FC ${VITAL_RANGES.heartRate.min}–${VITAL_RANGES.heartRate.max} lpm, FR ${VITAL_RANGES.respRate.min}–${VITAL_RANGES.respRate.max} rpm).</p>`
      )
    );
  }

  // Prevención: vacunas y desparasitación (historial completo, no solo el periodo)
  if (include.prevention) {
    const vaccines = liveRecords("vaccines").sort(byDate).reverse();
    const parasites = liveRecords("parasites").sort(byDate).reverse();
    parts.push(
      section(
        "Vacunas (historial completo)",
        table(["Vacuna", "Aplicada", "Próxima dosis", "Veterinario o clínica", "Notas"], vaccines.map(r => [val(r.data.vaccine), fmt(r.data.date), fmt(r.data.next), val(r.data.vet), esc(r.data.notes || "")]))
      ) +
        section(
          "Desparasitación (historial completo)",
          table(["Producto", "Tipo", "Aplicada", "Dosis", "Peso", "Próxima"], parasites.map(r => [val(r.data.product), val(r.data.kind), fmt(r.data.date), val(r.data.dose), val(r.data.weightAtDose, "kg"), fmt(r.data.next)]))
        )
    );
  }

  // Botiquín
  if (include.medicine) {
    const meds = liveRecords("medicine").sort((a, b) => String(a.data.medicine || "").localeCompare(String(b.data.medicine || ""), "es"));
    parts.push(
      section(
        "Botiquín en casa",
        table(["Medicamento", "Existencia", "Vence", "Para qué se usa"], meds.map(r => [val(r.data.medicine), val(r.data.stock, r.data.unit || ""), fmt(r.data.expiry), esc(r.data.useFor || "")]))
      )
    );
  }

  // Alimentación
  if (include.food) {
    const meals = liveRecords("food").filter(inRange(from, to));
    const knownKcal = meals.filter(r => num(r.data.kcal) !== null);
    const rows = meals.sort(byDate).map(r => [fmt(r.data.date), val(r.data.time), val(r.data.food || r.data.kind), val(r.data.grams, "g"), val(r.data.kcal, "kcal")]);
    parts.push(section("Alimentación",
      `<p class="r-note">Fuente: comidas y premios de OnyxApp en el periodo indicado. ${meals.length} registros en ${new Set(meals.map(r => r.data.date)).size} de ${days} días; ${knownKcal.length} registros incluyen calorías. La presencia de registros no confirma que un día esté completo. Los días sin registros y los campos vacíos son desconocidos; no se calculan promedios diarios.</p>` +
      table(["Fecha", "Hora", "Alimento o tipo", "Gramos", "Energía"], rows, true)));
  }

  // Actividad
  if (include.activity) {
    const walks = liveRecords("walks").filter(inRange(from, to));
    const training = liveRecords("training").filter(inRange(from, to));
    const rows = [...walks.map(r => ({ ...r, label: "Paseo" })), ...training.map(r => ({ ...r, label: "Entrenamiento" }))].sort(byDate)
      .map(r => [fmt(r.data.date), esc(r.label), val(r.data.kind), val(r.data.distance, "km"), val(r.data.duration, "min")]);
    parts.push(section("Actividad física",
      `<p class="r-note">Fuente: paseos y entrenamientos registrados en OnyxApp durante el periodo. ${walks.length} paseos y ${training.length} entrenamientos registrados; la ausencia de registros o datos no demuestra ausencia de actividad.</p>` +
      table(["Fecha", "Registro", "Tipo", "Distancia", "Duración"], rows, true)));
  }

  // Observaciones del periodo (notas escritas en cualquier registro)
  if (include.notes) {
    const notes = state.records
      .filter(r => !r.deletedAt && moduleMap[r.type] && r.data.notes && inRange(from, to)(r) && !["vitals"].includes(r.type))
      .sort(byDate);
    parts.push(
      section(
        "Observaciones registradas",
        table(["Fecha", "Sección", "Observación"], notes.map(r => [fmt(r.data.date), esc(moduleMap[r.type].name), esc(r.data.notes)]))
      )
    );
  }

  parts.push('<p class="r-footer">Informe generado con OnyxApp a partir de los registros del tutor. No reemplaza la valoración veterinaria.</p>');
  return parts.join("");
}

function readOptions() {
  const form = $("#reportForm");
  const include = {};
  for (const key of ["vitals", "prevention", "medicine", "food", "activity", "notes"]) include[key] = form.elements.namedItem(key).checked;
  return { from: form.elements.from.value, to: form.elements.to.value, reason: form.elements.reason.value.trim(), include };
}

export function renderReport() {
  const opts = readOptions();
  if (!opts.from || !opts.to || opts.from > opts.to) {
    $("#reportContent").innerHTML = '<p class="r-empty">Elige un periodo válido.</p>';
    return;
  }
  $("#reportContent").innerHTML = buildReport(opts);
}

function setPeriod(days) {
  const form = $("#reportForm");
  form.elements.to.value = todayISO();
  form.elements.from.value = todayISO(new Date(Date.now() - (days - 1) * 86400000));
  form.querySelectorAll("[data-days]").forEach(b => b.classList.toggle("active", Number(b.dataset.days) === days));
}

export function goReport() {
  closeMobileNav();
  state.currentModule = "report";
  document.getElementById("vaccineReminderPanel").hidden = true;
  for (const id of ["#dashboardView", "#moduleView", "#settingsView", "#profileView"]) $(id).hidden = true;
  $("#reportView").hidden = false;
  updateNav("report");
  if (!$("#reportForm").elements.from.value) setPeriod(90);
  renderReport();
  window.scrollTo({ top: 0 });
}

export function initReport() {
  const form = $("#reportForm");
  form.addEventListener("input", renderReport);
  form.addEventListener("change", renderReport);
  form.addEventListener("submit", e => e.preventDefault());
  form.addEventListener("click", e => {
    const b = e.target.closest("[data-days]");
    if (!b) return;
    setPeriod(Number(b.dataset.days));
    renderReport();
  });
  $("#printReport").addEventListener("click", () => {
    renderReport();
    const name = profileData().name || "tu perro";
    const previous = document.title;
    document.title = `Informe ${name} ${todayISO()}`; // nombre sugerido del PDF
    window.print();
    setTimeout(() => (document.title = previous), 1000);
  });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-report-open]")) goReport();
  });
}
