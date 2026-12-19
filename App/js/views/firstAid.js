// Primeros auxilios: centro de emergencias de tu perro.
// Menú por gravedad, «¿Qué ves?», búsqueda, guía paso a paso a pantalla completa con herramientas
// (RCP, cronómetros, contador), botón de llamada con los teléfonos de la ficha y biblioteca de PDF.
// Todo el contenido viaja dentro de la app y queda guardado en el dispositivo (funciona en modo avión).
import { $, esc, formatBytes, normalizeText } from "../util.js";
import { getLocal, putLocal } from "../storage.js";
import { ensureFile, localFile, manuals } from "../files.js";
import { pawIcon, VITAL_RANGES } from "../config.js";
import { liveRecords } from "../state.js";
import { toast } from "../ui.js";
import { showDocument } from "./viewer.js";
import { profileData, goProfile } from "./profile.js";
import { setModule } from "./records.js";
import { CATEGORIES, PROTOCOLS, SIGNS, protocolById } from "../firstaid/protocols.js";
import { mountTool, STANDALONE_TOOLS } from "../firstaid/tools.js";

// --- Teléfonos ---------------------------------------------------------------
const cleanTel = phone => String(phone || "").replace(/[^\d+]/g, "");
function phones() {
  const p = profileData();
  return [
    p.emergencyVetPhone && { label: "Urgencias 24 h", name: p.emergencyVetName, phone: p.emergencyVetPhone, main: true },
    p.vetPhone && { label: "Veterinario", name: p.vetName, phone: p.vetPhone },
  ].filter(Boolean);
}

function callButtons(compact = false) {
  const list = phones();
  if (!list.length)
    return `<button type="button" class="fa-call missing" data-fa-profile>📞 Agrega en la ficha de tu perro el teléfono de urgencias</button>`;
  return list
    .map(
      c =>
        `<a class="fa-call ${c.main ? "main" : ""}" href="tel:${esc(cleanTel(c.phone))}">📞 <span><b>Llamar · ${esc(c.label)}</b>${
          compact ? "" : `<small>${esc(c.name || "")} ${esc(c.phone)}</small>`
        }</span></a>`
    )
    .join("");
}

// --- Datos útiles de tu perro para la llamada --------------------------------------
function onixFacts() {
  const p = profileData();
  const weights = liveRecords("vitals")
    .filter(r => r.data.weight)
    .sort((a, b) => String(b.data.date || "").localeCompare(String(a.data.date || "")));
  const facts = [
    weights[0] && ["Peso", `${weights[0].data.weight} kg`],
    p.breed && ["Raza", p.breed],
    p.allergies && ["Alergias", p.allergies],
    p.currentMeds && ["Medicamentos", p.currentMeds],
    p.conditions && ["Condiciones", p.conditions],
  ].filter(Boolean);
  return facts.length
    ? `<dl class="fa-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`
    : `<p class="fa-muted">Completa la ficha de tu perro (peso, alergias, medicamentos) para tener estos datos a mano al llamar.</p>`;
}

// --- Menú principal ----------------------------------------------------------
const tile = p =>
  `<button type="button" class="fa-tile ${p.cat}" data-fa-open="${p.id}"><span class="fa-icon" aria-hidden="true">${p.icon}</span><span><strong>${esc(
    p.title
  )}</strong><small>${esc(p.short)}</small></span></button>`;

function renderHub() {
  const panel = $("#firstAidManual");
  panel.innerHTML = `
    <div class="fa-hub">
      <div class="fa-hub-head"><p class="fa-muted">Elige lo que ves y sigue los pasos. Llama a urgencias mientras ayudas a tu perro.</p>
        <span class="fa-offline" id="faOffline">Comprobando modo sin conexión…</span></div>
      <div class="fa-calls" id="faCalls">${callButtons()}</div>

      <section class="fa-section fa-vital"><h4><span>🚨</span> Riesgo de vida · actúa ya</h4>
        <div class="fa-grid">${PROTOCOLS.filter(p => p.cat === "vital").map(tile).join("")}</div></section>

      <section class="fa-section"><h4><span>👀</span> ¿Qué ves?</h4>
        <div class="fa-signs" id="faSigns">${SIGNS.map((s, i) => `<button type="button" data-fa-sign="${i}">${esc(s.label)}</button>`).join("")}</div>
        <label class="fa-search"><span class="visually-hidden">Buscar en primeros auxilios</span><input id="firstAidSearch" type="search" autocomplete="off" placeholder="O escribe: sangra, comió chocolate, jadea, sapo…"></label>
        <div id="faResults" class="fa-results" aria-live="polite" hidden></div></section>

      ${CATEGORIES.filter(c => c.id !== "vital")
        .map(
          c => `<section class="fa-section"><h4>${esc(c.label)} <small>${esc(c.hint)}</small></h4>
            <div class="fa-grid">${PROTOCOLS.filter(p => p.cat === c.id).map(tile).join("")}</div></section>`
        )
        .join("")}

      <section class="fa-section"><h4><span>🧰</span> Herramientas</h4>
        <div class="fa-grid tools">${STANDALONE_TOOLS.map(
          t => `<button type="button" class="fa-tile tool" data-fa-tool="${t.tool}"><span class="fa-icon" aria-hidden="true">${t.icon}</span><span><strong>${esc(
            t.title
          )}</strong><small>${esc(t.short)}</small></span></button>`
        ).join("")}</div></section>

      <section class="fa-section"><h4><span>📋</span> Valores normales y datos de tu perro</h4>
        <div class="fa-normals">
          <div><b>Temperatura</b><span>${VITAL_RANGES.temperature.min}–${VITAL_RANGES.temperature.max} °C</span></div>
          <div><b>Pulso</b><span>${VITAL_RANGES.heartRate.min}–${VITAL_RANGES.heartRate.max} lpm</span></div>
          <div><b>Respiración</b><span>${VITAL_RANGES.respRate.min}–${VITAL_RANGES.respRate.max} rpm</span></div>
          <div><b>Encías</b><span>Rosadas · color vuelve en &lt;2 s</span></div>
        </div>
        <div id="faFacts">${onixFacts()}</div></section>

      <details id="firstAidSources" class="firstaid-library"><summary>Documentos originales del curso (consulta opcional)</summary>
        <p class="manual-source">Los PDF de la carpeta Biblioteca primeros auxilios se guardan en este dispositivo. En una emergencia usa la guía de arriba.</p>
        <div class="records-heading"><div><p class="eyebrow">BIBLIOTECA DE APOYO</p><h3>Unidades del curso</h3></div><span class="count-badge" id="firstAidSourceCount">0</span></div>
        <div id="firstAidSourceList" class="carnet-files" aria-live="polite"><p class="hint">Abre esta sección para cargar los documentos.</p></div></details>
      <p class="fa-disclaimer">Esta guía orienta los primeros minutos; no diagnostica ni reemplaza al veterinario. Ante la duda, llama.</p>
      <details class="fa-credits"><summary>Fuentes de esta guía</summary><p>Síntesis adaptada de “Primeros Auxilios en Animales de Compañía”, unidades 1–6, Sebastián Díaz Zúñiga / Fundación Franz Weber, © 2025. Obra original bajo <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">licencia CC BY‑NC‑SA 4.0</a>; esta adaptación se comparte bajo la misma licencia. RCP según las guías veterinarias RECOVER. Referencias de contraste: <a href="https://ebusiness.avma.org/files/productdownloads/mcm-client-brochures-pet-first-aid-spanish-2025.pdf" target="_blank" rel="noopener noreferrer">AVMA · Primeros auxilios para mascotas (2025)</a> y <a href="https://www.msdvetmanual.com/es/temas-especiales-para-mascotas/urgencias/qu%C3%A9-hacer-en-caso-de-urgencia-para-perros-o-gatos" target="_blank" rel="noopener noreferrer">Manual MSD · Qué hacer ante una urgencia</a>.</p></details>
    </div>`;
}

function showResults(list, heading) {
  const box = $("#faResults");
  box.hidden = false;
  box.innerHTML = list.length
    ? `<p class="fa-results-title">${esc(heading)}</p><div class="fa-grid">${list.map(tile).join("")}</div>`
    : `<p class="fa-results-title">No encontré ese término. Prueba con «sangra», «respira», «veneno» o «calor», o llama a urgencias.</p>`;
}

export function searchProtocols(query) {
  const terms = normalizeText(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return PROTOCOLS.map(p => {
    const head = normalizeText(`${p.title} ${p.short} ${p.keywords}`);
    const body = normalizeText([...(p.when || []), ...(p.steps || []).map(s => s.t + " " + s.d), ...(p.avoid || []), p.vet || ""].join(" "));
    if (!terms.every(t => head.includes(t) || body.includes(t))) return null;
    const score = terms.filter(t => head.includes(t)).length * 3 + (p.cat === "vital" ? 1 : 0);
    return { p, score };
  })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .map(x => x.p);
}


// --- Guía paso a paso (pantalla completa) ------------------------------------
let dialog = null, current = null, step = 0, stopTool = () => {}, wakeLock = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "fa-guide";
  dialog.id = "faGuide";
  document.body.append(dialog);
  dialog.addEventListener("click", onGuideClick);
  dialog.addEventListener("close", () => {
    stopTool();
    stopTool = () => {};
    wakeLock?.release?.().catch(() => {});
    wakeLock = null;
    current = null;
    if (history.state?.faGuide) history.back();
  });
  window.addEventListener("popstate", () => {
    if (dialog.open) dialog.close();
  });
  return dialog;
}

const textSize = () => {
  try {
    return localStorage.getItem("fa-size") || "normal";
  } catch {
    return "normal";
  }
};

function renderGuide() {
  const p = current;
  const cat = CATEGORIES.find(c => c.id === p.cat);
  const steps = p.steps || [];
  dialog.dataset.size = textSize();
  dialog.innerHTML = `
    <header class="fa-guide-head ${p.cat}">
      <button type="button" class="fa-close" data-fa-close aria-label="Cerrar">←</button>
      <div><p>${esc(cat?.label || "")}</p><h2><span aria-hidden="true">${p.icon}</span> ${esc(p.title)}</h2></div>
      <button type="button" class="fa-size" data-fa-size aria-label="Cambiar tamaño de letra">A<small>A</small></button>
    </header>
    <div class="fa-guide-body">
      <div class="fa-guide-calls">${callButtons(true)}</div>
      ${p.when?.length ? `<details class="fa-when" ${p.cat === "vital" ? "" : "open"}><summary>Señales: cuándo usar esta guía</summary><ul>${p.when.map(w => `<li>${esc(w)}</li>`).join("")}</ul></details>` : ""}
      ${
        steps.length
          ? `<ol class="fa-steps">${steps
              .map(
                (s, i) => `<li class="fa-step ${i === step ? "current" : i < step ? "done" : ""}" data-fa-step="${i}">
                  <button type="button" class="fa-step-head" data-fa-goto="${i}"><span class="fa-step-n">${i < step ? "✓" : i + 1}</span><strong>${esc(s.t)}</strong></button>
                  <div class="fa-step-body" ${i === step ? "" : "hidden"}><p>${esc(s.d)}</p>${
                    s.tool === "call" ? `<div class="fa-step-call">${callButtons()}</div>` : s.tool ? `<div class="fa-tool-slot" data-tool="${esc(s.tool)}"></div>` : ""
                  }</div></li>`
              )
              .join("")}</ol>`
          : ""
      }
      ${p.checklist ? renderChecklist(p) : ""}
      ${p.avoid?.length ? `<section class="fa-avoid"><h3>⛔ No hagas</h3><ul>${p.avoid.map(a => `<li>${esc(a)}</li>`).join("")}</ul></section>` : ""}
      ${p.vet ? `<section class="fa-vet"><h3>🏥 Cuándo ir al veterinario</h3><p>${esc(p.vet)}</p></section>` : ""}
      ${
        p.tell?.length || p.cat === "vital" || p.cat === "urgente"
          ? `<section class="fa-tell"><h3>📞 Qué decir al llamar</h3>${p.tell?.length ? `<ul>${p.tell.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}${onixFacts()}</section>`
          : ""
      }
      ${
        p.related?.length
          ? `<section class="fa-related"><h3>Ver también</h3><div class="fa-grid">${p.related.map(id => protocolById[id]).filter(Boolean).map(tile).join("")}</div></section>`
          : ""
      }
    </div>
    ${
      steps.length > 1
        ? `<footer class="fa-guide-foot"><button type="button" class="secondary-button" data-fa-prev ${step === 0 ? "disabled" : ""}>Anterior</button>
            <span>Paso ${step + 1} de ${steps.length}</span>
            <button type="button" class="fa-big-button" data-fa-next>${step === steps.length - 1 ? "Terminar" : "Siguiente paso"}</button></footer>`
        : ""
    }`;
  stopTool();
  const slot = dialog.querySelector(".fa-step.current .fa-tool-slot");
  stopTool = slot ? mountTool(slot, slot.dataset.tool) : () => {};
}

function renderChecklist(p) {
  return `<section class="fa-check"><h3>Lista del botiquín</h3><ul>${p.checklist
    .map((item, i) => `<li><label><input type="checkbox" data-fa-kit="${i}"> ${esc(item)}</label></li>`)
    .join("")}</ul><p class="fa-muted">Marca lo que ya tienes; se guarda en este dispositivo.</p></section>`;
}

async function loadChecklist() {
  const saved = await getLocal("fa-kit", {});
  dialog.querySelectorAll("[data-fa-kit]").forEach(box => (box.checked = Boolean(saved[box.dataset.faKit])));
}

function goStep(i) {
  const total = current.steps.length;
  step = Math.max(0, Math.min(total - 1, i));
  // Solo se cambia lo necesario para no detener una herramienta que siga corriendo en otro paso.
  renderGuide();
  dialog.querySelector(".fa-step.current")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function onGuideClick(e) {
  const t = e.target;
  if (t.closest("[data-fa-close]")) return dialog.close();
  if (t.closest("[data-fa-profile]")) {
    dialog.close();
    return goProfile();
  }
  if (t.closest("[data-fa-size]")) {
    const next = { normal: "large", large: "xl", xl: "normal" }[textSize()];
    try {
      localStorage.setItem("fa-size", next);
    } catch {}
    dialog.dataset.size = next;
    return;
  }
  const kit = t.closest("[data-fa-kit]");
  if (kit) {
    const saved = await getLocal("fa-kit", {});
    saved[kit.dataset.faKit] = kit.checked;
    return putLocal("fa-kit", saved);
  }
  const open = t.closest("[data-fa-open]");
  if (open) return openProtocol(open.dataset.faOpen, { replace: true });
  const go = t.closest("[data-fa-goto]");
  if (go) return goStep(Number(go.dataset.faGoto));
  if (t.closest("[data-fa-prev]")) return goStep(step - 1);
  if (t.closest("[data-fa-next]")) {
    if (step >= current.steps.length - 1) {
      toast("Recuerda llamar al veterinario y contarle lo que pasó.");
      return dialog.close();
    }
    return goStep(step + 1);
  }
}

async function present() {
  ensureDialog();
  if (!dialog.open) {
    dialog.showModal();
    history.pushState({ faGuide: true }, "");
    try {
      wakeLock = await navigator.wakeLock?.request("screen"); // la pantalla no se apaga durante la emergencia
    } catch {}
  }
  dialog.scrollTop = 0;
  dialog.querySelector(".fa-guide-body")?.scrollTo?.(0, 0);
}

export function openProtocol(id, { replace = false } = {}) {
  const p = protocolById[id];
  if (!p) return;
  ensureDialog();
  current = p;
  step = 0;
  renderGuide();
  if (p.checklist) loadChecklist();
  if (!replace || !dialog.open) present();
  else dialog.querySelector(".fa-guide-body")?.scrollTo?.(0, 0);
}

function openTool(tool) {
  const t = STANDALONE_TOOLS.find(x => x.tool === tool);
  if (!t) return;
  openProtocolObject({ id: "tool", cat: "prepararse", icon: t.icon, title: t.title, steps: [{ t: t.short, d: "", tool }] });
}

function openProtocolObject(p) {
  ensureDialog();
  current = p;
  step = 0;
  renderGuide();
  present();
}

/** Compatibilidad con la búsqueda global y enlaces antiguos. */
export function jumpToTopic(id) {
  openProtocol(id);
}

// --- Biblioteca de PDF -------------------------------------------------------
async function renderSources() {
  const list = $("#firstAidSourceList");
  if (!list) return;
  const files = await manuals().catch(() => []);
  $("#firstAidSourceCount").textContent = files.length;
  if (!files.length) {
    list.innerHTML = '<p class="hint">Falta descargar los documentos del PC. La guía de arriba está incluida en la app.</p>';
    return;
  }
  for (const file of files) file.cached = Boolean(await localFile(file).catch(() => null));
  list.innerHTML = files.map(f =>
    `<button class="source-document" type="button" data-manual-source="${esc(f.name)}">${pawIcon}<span><strong>${esc(f.name)}</strong><small>${formatBytes(f.size)} · ${f.cached ? "Guardado en el dispositivo" : "Descarga pendiente"}</small></span></button>`
  ).join("");
}

async function openSource(name) {
  try {
    const file = (await manuals()).find(f => f.name === name);
    const item = await ensureFile(file);
    showDocument(item, name);
  } catch {
    toast("Falta este PDF. Conéctate al PC y toca Sincronizar en Inicio.");
  }
}

/** Vuelve a pintar teléfonos y datos de tu perro (por si cambió la ficha). */
export function refreshFirstAid() {
  if (!$("#faCalls")) return;
  $("#faCalls").innerHTML = callButtons();
  $("#faFacts").innerHTML = onixFacts();
  if ($("#firstAidSources").open) void renderSources();
}

export function initFirstAid() {
  renderHub();
  const panel = $("#firstAidManual");
  panel.addEventListener("click", e => {
    const open = e.target.closest("[data-fa-open]");
    if (open) return openProtocol(open.dataset.faOpen);
    const tool = e.target.closest("[data-fa-tool]");
    if (tool) return openTool(tool.dataset.faTool);
    if (e.target.closest("[data-fa-profile]")) return goProfile();
    const sign = e.target.closest("[data-fa-sign]");
    if (sign) {
      const s = SIGNS[Number(sign.dataset.faSign)];
      const active = sign.classList.toggle("active");
      panel.querySelectorAll("[data-fa-sign]").forEach(b => b !== sign && b.classList.remove("active"));
      $("#firstAidSearch").value = "";
      if (!active) return ($("#faResults").hidden = true);
      showResults(s.ids.map(id => protocolById[id]).filter(Boolean), `Si ves «${s.label}»:`);
      return;
    }
    const source = e.target.closest("[data-manual-source]");
    if (source) openSource(source.dataset.manualSource);
  });
  $("#firstAidSearch").addEventListener("input", e => {
    panel.querySelectorAll("[data-fa-sign].active").forEach(b => b.classList.remove("active"));
    const q = e.currentTarget.value;
    if (!q.trim()) return ($("#faResults").hidden = true);
    showResults(searchProtocols(q), "Resultados:");
  });
  $("#firstAidSources").addEventListener("toggle", () => {
    if ($("#firstAidSources").open) renderSources();
  });
  // Botón «Emergencia» siempre visible (barra superior en el iPhone, menú lateral en el PC).
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-emergency]")) return;
    setModule("firstAid");
    window.scrollTo({ top: 0 });
  });
}
