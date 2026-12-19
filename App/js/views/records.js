// Vista de un módulo del diario: formulario para registrar/editar y el historial de entradas.
import { moduleMap, pawIcon } from "../config.js";
import { $, esc, uid, todayISO, nowTime, formatDate, mimeOf, normalizeNumber, NUMBER_ATTRS, autoGrow } from "../util.js";
import { putLocal } from "../storage.js";
import { state, findRecord, liveRecords, saveRecord, deleteRecord, restoreRecord } from "../state.js";
import { postJson } from "../api.js";
import { sync } from "../sync.js";
import { toast, confirmDialog } from "../ui.js";
import { openFile } from "./viewer.js";
import { updateNav, closeMobileNav, renderDashboard } from "./dashboard.js";
import { renderFavorites, updateFoodForm, computeMeal, snackOptions, suggestedMealGrams, isTreat } from "./food.js";
import { dailyGoals } from "./summary.js";
import { renderVaccineCarnet } from "./vaccines.js";
import { checkHealthAlerts } from "./alerts.js";
import { renderVitalsPanel, vitalsTitle, vitalsOutOfRange } from "./vitals.js";
import { renderTrickGuides } from "./tricks.js";
import { refreshFirstAid } from "./firstAid.js";
import { renderInsights, suggestedDailyGrams } from "./insights.js";

const MAX_FILE = 15 * 1024 * 1024;

function boardingMapUrl(address) {
  return address ? `https://maps.apple.com/?q=${encodeURIComponent(address)}` : "";
}

function updateBoardingMap() {
  const form = $("#recordForm");
  const link = form.querySelector("[data-boarding-map]");
  if (!link) return;
  const url = boardingMapUrl(form.elements.namedItem("address").value.trim());
  if (url) link.href = url;
  else link.removeAttribute("href");
  link.setAttribute("aria-disabled", String(!url));
  link.textContent = url ? "Ver mapa" : "Sin ubicación";
}

// Las opciones se construyen a partir de registros sincronizados, sin otra agenda separada.
function boardingContacts(kind) {
  const grouped = new Map();
  for (const r of liveRecords("boarding")) {
    const d = r.data;
    const name = String(d[kind] || "").trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const entry = grouped.get(key) || { name, count: 0, updatedAt: 0 };
    entry.count++;
    if (r.updatedAt >= entry.updatedAt) {
      entry.phone = d[kind === "contact" ? "phone" : "driverPhone"] || entry.phone || "";
      if (kind === "contact") entry.address = d.address || entry.address || "";
      entry.updatedAt = r.updatedAt;
    }
    grouped.set(key, entry);
  }
  return [...grouped.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function applyBoardingContact(kind, name) {
  const contact = boardingContacts(kind).find(c => c.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
  const form = $("#recordForm");
  if (!contact) {
    form.elements.namedItem(kind === "contact" ? "phone" : "driverPhone").value = "";
    if (kind === "contact") { form.elements.namedItem("address").value = ""; updateBoardingMap(); }
    return;
  }
  form.elements.namedItem(kind).value = contact.name;
  form.elements.namedItem(kind === "contact" ? "phone" : "driverPhone").value = contact.phone || "";
  if (kind === "contact") { form.elements.namedItem("address").value = contact.address || ""; updateBoardingMap(); }
}

function prepareBoardingForm() {
  const box = $("#dynamicFields");
  const row = document.createElement("div");
  row.className = "boarding-contact-row boarding-field-wide";
  const contactField = box.querySelector('[name="contact"]').closest(".field");
  contactField.before(row);
  for (const key of ["contact", "phone", "address"]) row.append(box.querySelector(`[name="${key}"]`).closest(".field"));
  for (const kind of ["contact", "driver"]) {
    const contacts = boardingContacts(kind);
    const input = box.querySelector(`[name="${kind}"]`);
    input.setAttribute("list", `boarding-${kind}-list`);
    input.insertAdjacentHTML("afterend", '<small class="field-help">Selecciona un contacto anterior o escribe uno nuevo.</small>');
    input.insertAdjacentHTML("afterend", `<datalist id="boarding-${kind}-list">${contacts.map(c => `<option value="${esc(c.name)}"></option>`).join("")}</datalist>`);
    if (contacts.length) applyBoardingContact(kind, contacts[0].name);
  }
}

const WALK_SPECIAL = "Especial (visita a lugar diferente)";
const LIST_SKIP = new Set([
  "date", "notes", "title", "garminLink", "attachments", "favoriteId", "airtagLink", "extraFood",
  "kcal100", "protein", "fat", "fiber", "moisture", "ash", "calcium", "phosphorus",
]);
const EXTRA_LABELS = {
  food: "Alimento", brand: "Marca", grams: "Gramos", kcal: "Energía (kcal)", kcal100: "kcal/100 g",
  protein: "Proteína %", fat: "Grasa %", fiber: "Fibra %", moisture: "Humedad %", ash: "Cenizas %",
  calcium: "Calcio %", phosphorus: "Fósforo %", favoriteId: "Favorito", stock: "Existencia", unit: "Unidad",
  expiry: "Vencimiento", useFor: "Uso",
};

const saveLabel = () => (state.currentModule === "tricks" ? "Guardar práctica" : "Guardar en el diario");
const newTitle = () => (state.currentModule === "tricks" ? "Registrar práctica" : "Registrar");

function labelFor(m, key) {
  const field = m.fields.find(f => f[0] === key);
  return field ? field[1].replace(/\s*\(.+\)$/g, "") : EXTRA_LABELS[key] || key;
}

// --- Apertura del módulo -----------------------------------------------------
export function setModule(id) {
  const m = moduleMap[id];
  if (!m) return;
  closeMobileNav();
  state.currentModule = id;
  $("#dynamicFields").classList.toggle("walk-fields", id === "walks");
  $("#dynamicFields").classList.toggle("boarding-fields", id === "boarding");
  visibleCount = PAGE_SIZE;
  $("#dashboardView").hidden = true;
  $("#settingsView").hidden = true;
  $("#profileView").hidden = true;
  $("#reportView").hidden = true;
  $("#moduleView").hidden = false;
  $("#moduleTitle").textContent = m.name;
  $("#moduleDescription").textContent = m.description;
  $("#moduleEyebrow").textContent = "DIARIO · " + m.name.toUpperCase();
  $("#recordsTitle").textContent = id === "tricks" ? "Prácticas registradas" : id === "firstAid" ? "Mis notas de primeros auxilios" : m.name;
  $("#formIcon").innerHTML = m.icon;
  $("#garminKeyHint").textContent = state.settings.garminConfigured
    ? "Pega el mensaje compartido completo; la importación consulta la actividad en Garmin Connect."
    : "Para importar, primero configura la Personal API Key de Garmin en Ajustes desde este PC.";
  $("#garminImportWrap").hidden = !m.garmin;
  $("#attachmentWrap").hidden = !m.attachments || id === "vaccines";
  $("#attachmentInput").accept = id === "walks" ? "image/*" : "image/*,application/pdf";
  $("#attachmentWrap").querySelector(".field>span").innerHTML =
    id === "walks"
      ? "Foto del paseo <small>se guarda en este dispositivo para verla sin conexión</small>"
      : "Adjuntos <small>fotos o PDF, hasta 15 MB cada uno</small>";
  $("#vaccineCarnetPanel").hidden = id !== "vaccines";
  $("#firstAidManual").hidden = id !== "firstAid";
  $("#tricksManualPanel").hidden = id !== "tricks";
  $("#airtagInstructions").hidden = id !== "boarding";
  $("#vitalsPanel").hidden = id !== "vitals";
  resetForm();
  renderInsights(id);
  if (id === "food") renderFavorites();
  if (id === "vaccines") renderVaccineCarnet();
  if (id === "tricks") renderTrickGuides();
  if (id === "vitals") renderVitalsPanel();
  if (id === "firstAid") refreshFirstAid();
  checkHealthAlerts();
  updateNav(id);
  renderRecords();
  window.scrollTo({ top: 0 });
}

function fieldMarkup([key, label, type, choices, group]) {
  const value = type === "date" && key !== "airtagExpiry" ? todayISO() : key === "time" ? nowTime() : "";
  let input;
  if (state.currentModule === "boarding" && key === "address") {
    return `<div class="field"><span>${esc(label)}</span><input name="address" type="hidden"><a class="boarding-map-button" data-boarding-map target="_blank" rel="noopener noreferrer" aria-disabled="true">Sin ubicación</a></div>`;
  }
  if (type === "textarea") {
    input = `<textarea name="${key}" rows="2" placeholder="${esc(label)}"></textarea>`;
  } else if (type === "select") {
    const walkType = key === "kind" && state.currentModule === "walks" ? "data-walk-type" : "";
    input = `<select name="${key}" ${walkType}>${choices.split("|").map(x => (x === "—" ? '<option value="">—</option>' : `<option>${esc(x)}</option>`)).join("")}</select>`;
  } else if (type === "snack") {
    input = `<select name="${key}">${snackOptions()}</select>`;
  } else if (type === "favorite") {
    input =
      `<select name="${key}" id="favoriteFoodSelect"><option value="">Selecciona un favorito</option></select>` +
      '<small id="favoriteFoodInfo" class="field-help">Guarda alimentos habituales arriba para registrarlos con sus gramos.</small>';
  } else if (key === "poopCount") {
    input = '<div class="number-stepper"><button type="button" data-number-step="-1" aria-label="Disminuir veces que hizo popó">−</button>' +
      '<input name="poopCount" type="number" inputmode="numeric" min="0" step="1" value="1" aria-label="Veces que hizo popó">' +
      '<button type="button" data-number-step="1" aria-label="Aumentar veces que hizo popó">+</button></div>';
  } else {
    input =
      type === "number"
        ? `<input name="${key}" ${NUMBER_ATTRS} value="${value}" placeholder="${esc(label)}">`
        : `<input name="${key}" type="${type}" value="${value}" placeholder="${esc(label)}">`;
  }
  const special = key === "place" && state.currentModule === "walks" ? "data-walk-special-place" : group ? `data-food-group="${group}"` : "";
  const help = key === "poopQuality" ? '<small>1 = peor · 10 = mejor</small>' : "";
  const wide = state.currentModule === "walks" && ["title", "notes"].includes(key) ? "walk-field-wide"
    : state.currentModule === "boarding" && ["notes", "activity", "airtagLink"].includes(key) ? "boarding-field-wide" : "";
  return `<label class="field ${wide}" ${special}><span>${esc(label)}</span>${input}${help}</label>`;
}

function updateWalkSpecialField() {
  const field = $("#dynamicFields [data-walk-special-place]");
  if (!field) return;
  const isSpecial = $("#dynamicFields [data-walk-type]")?.value === WALK_SPECIAL;
  field.hidden = !isSpecial;
  if (!isSpecial) field.querySelector("input").value = "";
}

/** Deja el formulario listo para una entrada nueva. */
function resetForm() {
  const m = moduleMap[state.currentModule];
  state.editingId = null;
  state.selectedFiles = [];
  state.removedAttachmentIds = new Set();
  $("#recordForm").reset();
  $("#dynamicFields").innerHTML = m.fields.map(fieldMarkup).join("");
  $("#garminLinkInput").value = "";
  $("#garminNormalizedLink").value = "";
  $("#garminImportStatus").textContent = "";
  $("#recordError").textContent = "";
  $("#attachmentInput").value = "";
  $("#vaccineCarnetInput").value = "";
  $("#formTitle").textContent = newTitle();
  $("#recordForm button[type=submit]").textContent = saveLabel();
  $("#cancelEditButton").hidden = true;
  if (state.currentModule === "food") prepareFoodForm();
  if (state.currentModule === "boarding") prepareBoardingForm();
  renderSelectedFiles();
  updateWalkSpecialField();
}

/** Comidas: momento según la hora, gramos sugeridos de Nutrecan y vista previa de calorías. */
function prepareFoodForm() {
  const box = $("#dynamicFields");
  box.insertAdjacentHTML("beforeend", '<p id="foodPreview" class="food-preview" aria-live="polite"></p>');
  const kcal = box.querySelector("[name=kcal]");
  kcal.closest(".field").after($("#foodPreview"));
  const hour = new Date().getHours();
  box.querySelector("[name=moment]").value = hour < 12 ? "Mañana" : hour >= 15 ? "Tarde-noche" : "Otra";
  const g = dailyGoals();
  box.querySelector("[name=grams]").value = suggestedMealGrams(g.grams || suggestedDailyGrams(), g.meals);
  updateFoodForm();
}

// --- Adjuntos del formulario --------------------------------------------------
function renderSelectedFiles() {
  const record = state.editingId && findRecord(state.editingId);
  const saved = (record?.data.attachments || []).filter(a => !state.removedAttachmentIds.has(a.id));
  const html =
    saved
      .map(
        a =>
          `<span class="selected-file">${pawIcon}${esc(a.name)} <small>(guardado)</small>` +
          `<button type="button" data-remove-attachment="${esc(a.id)}" aria-label="Quitar ${esc(a.name)}">Quitar</button></span>`
      )
      .join("") +
    state.selectedFiles
      .map(
        (f, i) =>
          `<span class="selected-file">${pawIcon}${esc(f.name)} · ${Math.round(f.size / 1024)} KB` +
          `<button type="button" data-remove-new="${i}" aria-label="Quitar ${esc(f.name)}">Quitar</button></span>`
      )
      .join("");
  const vaccines = state.currentModule === "vaccines";
  $("#selectedFiles").innerHTML = vaccines ? "" : html;
  $("#vaccineCarnetSelected").innerHTML = vaccines ? html : "";
}

function onFilesChosen(e) {
  const files = Array.from(e.currentTarget.files || []);
  const tooBig = files.filter(f => f.size > MAX_FILE);
  if (tooBig.length) toast(`${tooBig.map(f => f.name).join(", ")} supera 15 MB y no se añadió.`);
  state.selectedFiles.push(...files.filter(f => f.size <= MAX_FILE));
  e.currentTarget.value = "";
  renderSelectedFiles();
}

function onFileListClick(e) {
  const button = e.target.closest("button");
  if (!button) return;
  if (button.dataset.removeAttachment) state.removedAttachmentIds.add(button.dataset.removeAttachment);
  else if (button.dataset.removeNew) state.selectedFiles.splice(Number(button.dataset.removeNew), 1);
  renderSelectedFiles();
}

// --- Guardar -----------------------------------------------------------------
async function onSubmit(e) {
  e.preventDefault();
  if (!moduleMap[state.currentModule]) return;
  const form = e.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const error = $("#recordError");
  error.textContent = "";
  button.disabled = true;
  button.textContent = "Guardando…";
  try {
    const m = moduleMap[state.currentModule];
    const values = new FormData(form);
    const data = {};
    for (const [key, , type] of m.fields) {
      const raw = String(values.get(key) || "").trim();
      const v = type === "number" ? normalizeNumber(raw) : raw;
      if (v) data[key] = v;
    }
    if (m.garmin && $("#garminNormalizedLink").value) data.garminLink = $("#garminNormalizedLink").value;

    if (state.currentModule === "boarding" && data.kind === "Estancia") {
      if (!data.start || !data.end || !data.startTime || !data.endTime) {
        error.textContent = "Indica las fechas y horas de ingreso y salida de la estancia.";
        return;
      }
      if (`${data.start}T${data.startTime}` >= `${data.end}T${data.endTime}`) {
        error.textContent = "La salida debe ser posterior al ingreso.";
        return;
      }
    }

    if (state.currentModule === "food") {
      const treat = isTreat(data);
      const drop = treat ? ["moment", "grams", "toppingTuna", "toppingYogurt", "toppingEgg"] : ["snackFood", "snackOther", "snackGrams", "forTraining"];
      for (const k of drop) delete data[k];
      if (data.snackFood !== "Otro") delete data.snackOther;
      if (treat && !data.snackFood) {
        error.textContent = "Elige qué snack o premio le diste.";
        return;
      }
      if (treat && data.snackFood === "Otro" && !data.snackOther) {
        error.textContent = "Escribe cuál fue el snack o premio.";
        return;
      }
      if (!treat && !data.grams && !data.toppingTuna && !data.toppingYogurt && !data.toppingEgg) {
        error.textContent = "Indica los gramos de Nutrecan o algún topping.";
        return;
      }
      const meal = computeMeal(data);
      data.food = meal.food;
      if (!data.kcal && meal.kcal) data.kcal = String(meal.kcal);
    }

    const previous = state.editingId && findRecord(state.editingId);
    if (state.currentModule === "boarding" && previous?.data.date) data.date = previous.data.date;
    const attachments = (previous?.data.attachments || []).filter(a => !state.removedAttachmentIds.has(a.id));
    for (const file of state.selectedFiles) {
      const id = uid();
      const mime = mimeOf(file);
      await putLocal("file:" + id, { id, name: file.name, mime, blob: file });
      attachments.push({ id, name: file.name, mime });
    }
    if (attachments.length) data.attachments = attachments;

    const module = state.currentModule;
    await saveRecord({ id: previous?.id || uid(), type: module, data });
    const wasEditing = Boolean(previous);
    resetForm();
    renderRecords();
    renderDashboard();
    if (module === "vaccines") renderVaccineCarnet();
    if (module === "tricks") renderTrickGuides();
    if (module === "vitals") renderVitalsPanel();
    checkHealthAlerts();
    $("#recordsList").scrollIntoView({ behavior: "smooth", block: "start" });

    toast(wasEditing ? "Cambios guardados en este dispositivo" : "Registro guardado en este dispositivo");
    if (navigator.onLine) void sync();
  } catch (err) {
    error.textContent = "No se pudo guardar: " + String(err?.message || err || "error desconocido");
  } finally {
    button.disabled = false;
    button.textContent = saveLabel();
  }
}

// --- Editar ------------------------------------------------------------------
function editRecord(id) {
  const record = findRecord(id);
  const m = moduleMap[state.currentModule];
  if (!record || !m) return;
  resetForm();
  state.editingId = id;
  $("#formTitle").textContent = state.currentModule === "tricks" ? "Editar práctica" : "Editar entrada";
  $("#recordForm button[type=submit]").textContent = "Guardar cambios";
  $("#cancelEditButton").hidden = false;
  const form = $("#recordForm");
  if (state.currentModule === "boarding") {
    for (const key of ["contact", "phone", "address", "driver", "driverPhone", "airtagExpiry"]) form.elements.namedItem(key).value = "";
  }
  for (const [key, value] of Object.entries(record.data)) {
    const el = form.elements.namedItem(key);
    if (el && typeof value !== "object") el.value = value;
  }
  if (state.currentModule === "walks" && !Object.hasOwn(record.data, "poopCount")) {
    form.elements.namedItem("poopCount").value = "";
  }
  // Comidas: los registros antiguos («Comida de la mañana», favoritos…) se adaptan al menú nuevo.
  if (state.currentModule === "food") {
    const d = record.data;
    const treat = isTreat(d);
    form.elements.namedItem("kind").value = treat ? "Snack o premio" : "Comida regular";
    if (!d.moment && !treat) form.elements.namedItem("moment").value = /mañana/i.test(d.kind || "") ? "Mañana" : /tarde|noche/i.test(d.kind || "") ? "Tarde-noche" : "Otra";
    if (treat && !d.snackFood) {
      form.elements.namedItem("snackFood").value = "Otro";
      form.elements.namedItem("snackOther").value = d.food || d.extraFood || "";
      form.elements.namedItem("snackGrams").value = d.grams || "";
    }
    if (!treat && !d.grams) form.elements.namedItem("grams").value = "";
    const kcal = form.elements.namedItem("kcal");
    if (d.kcal && Number(d.kcal) !== computeMeal(d).kcal) kcal.dataset.manual = "1";
    updateFoodForm();
  }
  if (m.garmin) {
    $("#garminLinkInput").value = record.data.garminLink || "";
    $("#garminNormalizedLink").value = record.data.garminLink || "";
  }
  updateWalkSpecialField();
  if (state.currentModule === "boarding") updateBoardingMap();
  form.querySelectorAll("textarea").forEach(autoGrow); // notas largas al editar: se ven completas
  renderSelectedFiles();
  document.querySelector(".form-card").scrollIntoView({ behavior: "smooth", block: "start" });
}

// --- Eliminar (con confirmación y opción de deshacer) ------------------------
async function removeRecord(id) {
  const record = findRecord(id);
  if (!record) return toast("No encontré ese registro.");
  const ok = await confirmDialog({
    title: "¿Eliminar este registro?",
    message: "Se quitará del diario en todos tus dispositivos. Podrás deshacerlo justo después.",
  });
  if (!ok) return;
  await deleteRecord(id);
  if (state.editingId === id) resetForm();
  refreshAfterChange(record.type);
  toast("Registro eliminado", {
    label: "Deshacer",
    run: async () => {
      await restoreRecord(id);
      refreshAfterChange(record.type);
      toast("Registro recuperado");
      if (navigator.onLine) sync();
    },
  });
  if (navigator.onLine) sync();
}

function refreshAfterChange(type) {
  renderRecords();
  renderDashboard();
  if (type === "vaccines") renderVaccineCarnet();
  if (type === "tricks") renderTrickGuides();
  if (type === "vitals") renderVitalsPanel();
  if (type === state.currentModule) renderInsights(type);
}

// --- Historial ---------------------------------------------------------------
const PAGE_SIZE = 30;
let visibleCount = PAGE_SIZE;

function sortedItems(m) {
  return liveRecords(m.id).sort(
    (a, b) => String(m.id === "boarding" ? (b.data.start || b.data.date || "") : (b.data.date || b.data.start || "")).localeCompare(String(m.id === "boarding" ? (a.data.start || a.data.date || "") : (a.data.date || a.data.start || ""))) || b.updatedAt - a.updatedAt
  );
}

/** Historial por páginas: solo se dibujan las primeras 30 entradas (el resto con "Mostrar más"). */
export function renderRecords() {
  if (!moduleMap[state.currentModule]) return;
  const m = moduleMap[state.currentModule];
  const items = sortedItems(m);
  $("#recordCount").textContent = items.length;
  const list = $("#recordsList");
  if (!items.length) {
    list.innerHTML = `<div class="empty-state"><span class="empty-icon">${m.icon}</span><strong>Aún no hay registros</strong><p>Agrega la primera entrada de ${esc(m.name.toLowerCase())}.</p></div>`;
    return;
  }
  const remaining = items.length - visibleCount;
  list.innerHTML =
    items.slice(0, visibleCount).map(r => recordCard(m, r)).join("") +
    (remaining > 0 ? `<button class="secondary-button full" type="button" data-show-more>Mostrar ${Math.min(remaining, PAGE_SIZE)} más (quedan ${remaining})</button>` : "");
}

/** Título legible de un registro (se usa en el historial, la búsqueda y la actividad reciente). */
export function recordTitle(m, d) {
  return (
    (m.id === "vitals" && vitalsTitle(d)) ||
    (m.id === "parasites" && d.product) ||
    (m.id === "training" && d.goal) ||
    d.place || d.document || d.medicine || d.vaccine || d.food || d.trick || d.title || d.topic || d.activity || d.kind || m.name
  );
}

/** Abre el módulo del registro y lo resalta en el historial. */
export function focusRecord(id) {
  const record = findRecord(id);
  if (!record || !moduleMap[record.type]) return;
  setModule(record.type);
  const index = sortedItems(moduleMap[record.type]).findIndex(r => r.id === id);
  if (index >= visibleCount) {
    visibleCount = Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE;
    renderRecords();
  }
  const card = document.querySelector(`#recordsList [data-record-id="${CSS.escape(id)}"]`);
  if (!card) return;
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  card.classList.add("flash");
  setTimeout(() => card.classList.remove("flash"), 2200);
}

function recordCard(m, r) {
  const d = r.data;
  const title = recordTitle(m, d);
  const date = m.id === "boarding" ? (d.start || d.date || "") : (d.date || d.start || "");
  const details = Object.entries(d)
    .filter(([k, v]) => v && typeof v !== "object" && !LIST_SKIP.has(k) && !(m.id === "boarding" && k === "address"))
    .slice(0, m.id === "boarding" ? undefined : 7)
    .map(([k, v]) => `<span><b>${esc(labelFor(m, k))}</b> ${esc(v)}</span>`)
    .join("");
  const files = (d.attachments || [])
    .map(a => `<button class="attachment-link" type="button" data-file="${esc(a.id)}" data-file-name="${esc(a.name)}">${pawIcon}${esc(a.name)}</button>`)
    .join("");
  const airtag = d.airtagLink
    ? `<button class="attachment-link airtag-link" type="button" data-airtag="${esc(d.airtagLink)}">⌖ Abrir ubicación en Buscar</button>`
    : "";
  const map = m.id === "boarding" && d.address
    ? `<a class="attachment-link" href="${esc(boardingMapUrl(d.address))}" target="_blank" rel="noopener noreferrer">⌖ Ver ubicación en Mapas</a>` : "";
  const alert = m.id === "vitals" && vitalsOutOfRange(d).length
    ? `<span class="pill-alert" title="${esc(vitalsOutOfRange(d).join(", "))}">Fuera de rango</span>`
    : "";
  const pending = state.pending.has(r.id) ? '<span class="pill-pending" title="Aún no se ha sincronizado con el PC">Sin sincronizar</span>' : "";
  return `<article class="record-card" data-record-id="${esc(r.id)}">
    <div class="record-top"><div><p class="record-title">${esc(title)}</p><span class="record-date">${esc(date ? formatDate(date) : "Sin fecha")}</span></div>
      <div class="record-pills">${alert}${pending}${d.garminLink ? '<span class="pill-garmin">GARMIN</span>' : ""}</div></div>
    <div class="record-details">${details}</div>
    ${d.notes ? `<p class="record-notes">${esc(d.notes)}</p>` : ""}
    ${files || airtag || map ? `<div class="attachment-links">${files}${airtag}${map}</div>` : ""}
    <div class="record-actions"><button data-edit="${esc(r.id)}" type="button">Editar</button><button class="delete" data-delete="${esc(r.id)}" type="button">Eliminar</button></div>
  </article>`;
}

function openAirTagLink(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || !/(^|\.)(apple\.com|icloud\.com)$/i.test(u.hostname)) {
      toast("El enlace guardado no parece ser de Buscar de Apple.");
      return;
    }
    window.open(u.href, "_blank", "noopener,noreferrer");
  } catch {
    toast("El enlace de Buscar no es válido.");
  }
}

// --- Garmin ------------------------------------------------------------------
async function importGarmin() {
  const status = $("#garminImportStatus");
  const message = $("#garminLinkInput").value.trim();
  if (!message) {
    status.textContent = "Pega el mensaje completo que compartió Garmin, incluido el enlace del final.";
    return;
  }
  status.textContent = "Leyendo la actividad compartida de Garmin…";
  try {
    const { activity: a } = await postJson("/api/garmin/activity", { url: message });
    const values = {
      date: a.date, time: a.time, duration: a.duration, movingDuration: a.movingDuration, distance: a.distanceKm,
      floors: a.floorsDescended, descent: a.descentM, ascent: a.ascentM, calories: a.calories,
      avgHeartRate: a.avgHeartRate, steps: a.steps, title: a.title,
    };
    for (const [key, value] of Object.entries(values)) {
      const input = $("#recordForm").elements.namedItem(key);
      if (input && value !== "" && value != null) input.value = value;
    }
    $("#garminNormalizedLink").value = a.garminLink || "";
    const missing = [
      ["fecha", a.date], ["hora", a.time], ["duración", a.duration], ["distancia", a.distanceKm],
      ["desnivel descendido", a.descentM], ["desnivel ascendido", a.ascentM], ["calorías", a.calories],
      ["frecuencia cardíaca", a.avgHeartRate], ["pasos", a.steps],
    ]
      .filter(([, v]) => v === "" || v == null)
      .map(([label]) => label);
    status.textContent =
      "Actividad importada. Revisa los datos y añade el tipo de paseo y tus observaciones antes de guardar." +
      (missing.length ? " Garmin no entregó: " + missing.join(", ") + "." : "") +
      (a.floorsDescended === "" ? " Garmin no reporta los pisos descendidos de esta actividad; puedes completarlos manualmente." : "");
  } catch (err) {
    $("#garminNormalizedLink").value = "";
    status.textContent =
      err instanceof TypeError
        ? "No se pudo conectar con el PC. Conecta el iPhone al Wi‑Fi de casa y asegúrate de que OnyxApp esté abierto en el PC."
        : err.message;
  }
}

// --- Eventos -----------------------------------------------------------------
export function initRecords() {
  // Botón "Cancelar edición" junto a "Guardar".
  const submit = $("#recordForm button[type=submit]");
  submit.insertAdjacentHTML(
    "afterend",
    '<button class="secondary-button full cancel-edit" id="cancelEditButton" type="button" hidden>Cancelar edición</button>'
  );
  $("#cancelEditButton").addEventListener("click", resetForm);

  $("#recordForm").addEventListener("submit", onSubmit);
  $("#attachmentInput").addEventListener("change", onFilesChosen);
  $("#vaccineCarnetInput").addEventListener("change", onFilesChosen);
  $("#selectedFiles").addEventListener("click", onFileListClick);
  $("#vaccineCarnetSelected").addEventListener("click", onFileListClick);

  $("#dynamicFields").addEventListener("change", e => {
    if (state.currentModule === "food") updateFoodForm();
    if (state.currentModule === "boarding" && ["contact", "driver"].includes(e.target.name)) applyBoardingContact(e.target.name, e.target.value);
    if (e.target.matches("[data-walk-type]")) updateWalkSpecialField();
  });
  $("#dynamicFields").addEventListener("click", e => {
    const button = e.target.closest("[data-number-step]");
    if (!button) return;
    const input = button.parentElement.querySelector("input");
    const current = Number.parseInt(input.value, 10) || 0;
    input.value = String(Math.max(0, current + Number(button.dataset.numberStep)));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  $("#dynamicFields").addEventListener("input", e => {
    if (state.currentModule !== "food") return;
    if (e.target.name === "kcal") {
      if (e.target.value) e.target.dataset.manual = "1";
      else delete e.target.dataset.manual;
      return;
    }
    updateFoodForm();
  });

  $("#importGarminButton").addEventListener("click", importGarmin);
  $("#garminLinkInput").addEventListener("input", () => {
    $("#garminNormalizedLink").value = "";
    if ($("#garminImportStatus").textContent.startsWith("Actividad importada")) {
      $("#garminImportStatus").textContent = "El mensaje cambió. Vuelve a importar para actualizar los datos.";
    }
  });

  $("#recordsList").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-show-more")) {
      visibleCount += PAGE_SIZE;
      renderRecords();
      return;
    }
    if (b.dataset.edit) editRecord(b.dataset.edit);
    else if (b.dataset.delete) removeRecord(b.dataset.delete);
    else if (b.dataset.file) openFile(b.dataset.file, b.dataset.fileName || "Documento de tu perro");
    else if (b.dataset.airtag) openAirTagLink(b.dataset.airtag);
  });
}

