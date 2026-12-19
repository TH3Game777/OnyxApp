// Perfil de tu perro y ficha de emergencia (funciona sin conexión: los datos viven en el dispositivo).
import { PROFILE_ID, PROFILE_SECTIONS, ICONS, pawIcon } from "../config.js";
import { $, esc, formatDate, normalizeNumber, NUMBER_ATTRS, downloadBlob, todayISO } from "../util.js";
import { state, findRecord, saveRecord, liveRecords } from "../state.js";
import { latestWeight } from "./summary.js";
import { sync } from "../sync.js";
import { toast } from "../ui.js";
import { updateNav, closeMobileNav, renderDashboard } from "./dashboard.js";
import { setModule } from "./records.js";

const ALL_FIELDS = PROFILE_SECTIONS.flatMap(([, fields]) => fields);
const labelOf = key => ALL_FIELDS.find(f => f[0] === key)?.[1] || key;

export const profileData = () => {
  const r = findRecord(PROFILE_ID);
  return r && !r.deletedAt ? r.data : {};
};

export function age(birthDate) {
  if (!birthDate) return "";
  const b = new Date(birthDate + "T12:00:00");
  const n = new Date();
  let months = (n.getFullYear() - b.getFullYear()) * 12 + n.getMonth() - b.getMonth() - (n.getDate() < b.getDate() ? 1 : 0);
  if (!Number.isFinite(months) || months < 0) return "";
  const years = Math.floor(months / 12);
  months %= 12;
  return years ? `${years} año${years === 1 ? "" : "s"}${months ? ` y ${months} mes${months === 1 ? "" : "es"}` : ""}` : `${months} mes${months === 1 ? "" : "es"}`;
}

const telLink = phone => (phone ? `<a href="tel:${esc(String(phone).replace(/[^\d+]/g, ""))}" class="tel-link">${ICONS.phone}<span>${esc(phone)}</span></a>` : "");

/** Campos que importan en una emergencia: la ficha se considera completa cuando todos tienen valor. */
const KEY_FIELDS = ["name", "breed", "birthDate", "sex", "microchip", "color", "allergies", "currentMeds", "vetName", "vetPhone", "emergencyVetName", "emergencyVetPhone", "owner1Name", "owner1Phone"];
export function completeness(p = profileData()) {
  const missing = KEY_FIELDS.filter(k => !p[k]);
  const photoMissing = !p.photo;
  const total = KEY_FIELDS.length + 1;
  const done = total - missing.length - (photoMissing ? 1 : 0);
  return { pct: Math.round((done / total) * 100), missing, photoMissing };
}

/** «Ninguna», «No», «N/A»… no son avisos: no se muestran como alerta. */
const meaningful = v => v && !/^(ningun[oa]s?|no|n\/?a|-+|—|sin\b.*)$/i.test(String(v).trim());

const avatar = (p, cls = "") =>
  p.photo ? `<img class="onix-avatar ${cls}" src="${esc(p.photo)}" alt="Foto de ${esc(p.name || "tu perro")}">` : `<span class="onix-avatar placeholder ${cls}">${pawIcon}</span>`;

/** Última aplicación de cada vacuna o antiparasitario (por nombre), con su próxima dosis. */
function latestDoses(type, nameKey) {
  const byName = new Map();
  for (const r of liveRecords(type)) {
    const name = String(r.data[nameKey] || "").trim();
    if (!name || !r.data.date) continue;
    const key = name.toLowerCase();
    if (!byName.has(key) || byName.get(key).date < r.data.date) byName.set(key, { name, date: r.data.date, next: r.data.next || "" });
  }
  return [...byName.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// --- Tarjeta de tu perro en Inicio ------------------------------------------------
export function renderEmergencyCard() {
  const el = $("#emergencyCard");
  if (!el) return;
  const p = profileData();
  if (!p.name && !p.microchip && !p.vetPhone) {
    el.innerHTML = `<div class="hero-id">${avatar(p)}<div><p class="eyebrow">FICHA DE EMERGENCIA</p><h2>Completa la ficha de tu perro</h2>
      <p>Foto, microchip, alergias, medicamentos y teléfonos del veterinario, siempre a mano y sin conexión.</p></div></div>
      <div class="emergency-actions"><button class="primary-button" type="button" data-profile-edit>Completar ficha</button></div>`;
    return;
  }
  const w = latestWeight();
  const facts = [
    p.breed && `<span>${esc(p.breed)}</span>`,
    p.birthDate && `<span>${esc(age(p.birthDate))}</span>`,
    w && `<span>${esc(w.kg)} kg</span>`,
    p.microchip && `<span>Chip ${esc(p.microchip)}</span>`,
  ].filter(Boolean).join("");
  const chips = [
    meaningful(p.allergies) && `<span class="warn-chip">${ICONS.alert}Alergias: ${esc(p.allergies)}</span>`,
    meaningful(p.conditions) && `<span class="warn-chip">${ICONS.alert}${esc(p.conditions)}</span>`,
    meaningful(p.currentMeds) && `<span class="warn-chip med">${ICONS.medicine}${esc(p.currentMeds)}</span>`,
  ].filter(Boolean).join("");
  const c = completeness(p);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
  el.innerHTML = `<div class="hero-id"><button type="button" class="avatar-button" data-profile-edit aria-label="Editar la ficha y la foto">${avatar(p)}</button>
      <div><p class="eyebrow">${hello.toUpperCase()}</p><h2>${esc(p.name || "tu perro")}</h2><p class="hero-facts">${facts}</p></div></div>
      ${chips ? `<div class="warn-chips">${chips}</div>` : ""}
      <div class="emergency-actions"><button class="primary-button danger" type="button" data-emergency-open>${ICONS.firstAid}Ficha de emergencia</button>
      <button class="secondary-button" type="button" data-profile-edit>${c.pct < 100 ? `Ficha al ${c.pct}%` : "Editar ficha"}</button></div>`;
}

// --- Diálogo de emergencia ------------------------------------------------------
function emergencyText(p) {
  const lines = [`FICHA DE EMERGENCIA · ${p.name || "tu perro"}`];
  const w = latestWeight();
  if (w) lines.push(`Peso: ${w.kg} kg (${formatDate(w.date)})`);
  for (const [title, fields] of PROFILE_SECTIONS) {
    if (title === "Rutina diaria") continue;
    const rows = fields.filter(([k]) => p[k]).map(([k, label]) => `${label}: ${k === "birthDate" ? `${formatDate(p[k])} (${age(p[k])})` : p[k]}`);
    if (rows.length) lines.push("", title.toUpperCase(), ...rows);
  }
  const vac = latestDoses("vaccines", "vaccine");
  if (vac.length) lines.push("", "VACUNAS (última aplicación)", ...vac.map(v => `${v.name}: ${formatDate(v.date)}${v.next ? ` · próxima ${formatDate(v.next)}` : ""}`));
  const par = latestDoses("parasites", "product");
  if (par.length) lines.push("", "DESPARASITACIÓN", ...par.map(v => `${v.name}: ${formatDate(v.date)}${v.next ? ` · próxima ${formatDate(v.next)}` : ""}`));
  return lines.join("\n");
}

export function openEmergency() {
  const p = profileData();
  const w = latestWeight();
  const row = (key, value = p[key]) => (value ? `<div class="em-row"><span>${esc(labelOf(key))}</span><b>${esc(value)}</b></div>` : "");
  const contact = (nameKey, phoneKey, addressKey, tag) =>
    p[nameKey] || p[phoneKey]
      ? `<div class="em-contact"><div><small class="em-tag">${esc(tag)}</small><b>${esc(p[nameKey] || labelOf(phoneKey))}</b>${
          addressKey && p[addressKey] ? `<small>${esc(p[addressKey])}</small>` : ""
        }</div>${telLink(p[phoneKey])}</div>`
      : "";
  const doses = (list, empty) =>
    list.length
      ? list
          .slice(0, 6)
          .map(v => `<div class="em-row"><span>${esc(v.name)}</span><b>${esc(formatDate(v.date))}${v.next ? ` <small>· próxima ${esc(formatDate(v.next))}</small>` : ""}</b></div>`)
          .join("")
      : `<p class="hint">${empty}</p>`;
  const el = document.createElement("dialog");
  el.className = "onix-dialog emergency-dialog";
  el.innerHTML = `<div class="em-head">${avatar(p, "large")}<div><p class="eyebrow">FICHA DE EMERGENCIA</p><h2>${esc(p.name || "tu perro")}</h2>
      <p>${esc([p.breed, p.sex, age(p.birthDate), w ? `${w.kg} kg` : "", p.color].filter(Boolean).join(" · "))}</p></div>
      <button class="secondary-button" type="button" data-close>Cerrar</button></div>
    <section class="em-section em-alert"><h3>${ICONS.alert}Antes de tratarlo</h3>${row("allergies")}${row("conditions")}${row("currentMeds")}${
      !p.allergies && !p.conditions && !p.currentMeds ? '<p class="hint">Sin alergias, condiciones ni medicamentos registrados.</p>' : ""
    }</section>
    <section class="em-section"><h3>${ICONS.phone}Llamar</h3>${contact("emergencyVetName", "emergencyVetPhone", "emergencyVetAddress", "Urgencias 24 h")}${contact(
      "vetName",
      "vetPhone",
      "vetAddress",
      "Veterinario"
    )}${contact("owner1Name", "owner1Phone", "", "Contacto principal")}${contact("owner2Name", "owner2Phone", "", "Contacto alterno")}${
      !p.vetPhone && !p.emergencyVetPhone && !p.owner1Phone ? '<p class="hint">Agrega los teléfonos en la ficha para poder llamar desde aquí.</p>' : ""
    }</section>
    <section class="em-section"><h3>${ICONS.profile}Identificación</h3>${row("microchip")}${row("color")}${row("bloodType")}${row("neutered")}${
      w ? `<div class="em-row"><span>Peso</span><b>${esc(w.kg)} kg <small>· ${esc(formatDate(w.date))}</small></b></div>` : ""
    }${row("insurance")}${row("diet")}${row("healthNotes")}</section>
    <section class="em-section"><h3>${ICONS.vaccines}Vacunas</h3>${doses(latestDoses("vaccines", "vaccine"), "Sin vacunas registradas.")}</section>
    <section class="em-section"><h3>${ICONS.parasites}Desparasitación</h3>${doses(latestDoses("parasites", "product"), "Sin desparasitaciones registradas.")}</section>
    <div class="dialog-actions"><button class="secondary-button" type="button" data-share>${ICONS.share}Compartir ficha</button><button class="secondary-button" type="button" data-lost>Cartel «Se busca»</button><button class="primary-button" type="button" data-first-aid>Primeros auxilios</button></div>
    <section class="em-section"><h3>Copia para Archivos</h3><p class="hint">Guárdala en «En mi iPhone» para consultarla aunque la app no abra. Contiene datos privados y no se actualiza sola.</p>
      <button class="secondary-button" type="button" data-save-card>Guardar ficha (.txt)</button></section>`;
  document.body.append(el);
  el.addEventListener("close", () => el.remove());
  el.addEventListener("click", async e => {
    if (e.target.closest("[data-close]")) el.close();
    if (e.target.closest("[data-first-aid]")) {
      el.close();
      setModule("firstAid");
    }
    if (e.target.closest("[data-lost]")) lostPoster(p);
    if (e.target.closest("[data-save-card]")) {
      const text = emergencyText(p) + "\n\nCopia del " + new Date().toLocaleString("es-CO");
      downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), `ficha-onix-${todayISO()}.txt`);
    }
    if (e.target.closest("[data-share]")) {
      const text = emergencyText(p);
      try {
        if (navigator.share) await navigator.share({ title: `Ficha de ${p.name || "tu perro"}`, text });
        else {
          await navigator.clipboard.writeText(text);
          toast("Ficha copiada: pégala en un mensaje para quien cuide a tu perro");
        }
      } catch {}
    }
  });
  el.showModal();
}

// --- Cartel de perro perdido (imagen lista para compartir o imprimir) ------------
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text).split(/\s+/);
  let line = "";
  let lines = 0;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
      if (++lines >= maxLines - 1) break;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineHeight;
}

export async function makeLostPoster(p = profileData()) {
  const W = 1080, H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#d3122f";
  ctx.fillRect(0, 0, W, 190);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "900 120px system-ui, -apple-system, sans-serif";
  ctx.fillText("SE BUSCA", W / 2, 140);
  const box = { x: 140, y: 230, s: 800 };
  if (p.photo) {
    try {
      const img = await loadImage(p.photo);
      const side = Math.min(img.width, img.height);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, box.s, box.s * 0.72, 36);
      ctx.clip();
      const h = box.s * 0.72;
      const ratio = box.s / h;
      const sw = side, sh = side / ratio;
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, box.x, box.y, box.s, h);
      ctx.restore();
    } catch {}
  } else {
    ctx.fillStyle = "#eef2f5";
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.s, box.s * 0.72, 36);
    ctx.fill();
    ctx.fillStyle = "#8a9aa6";
    ctx.font = "600 40px system-ui, sans-serif";
    ctx.fillText("Agrega una foto en la ficha", W / 2, box.y + box.s * 0.38);
  }
  let y = box.y + box.s * 0.72 + 105;
  ctx.fillStyle = "#101820";
  ctx.font = "900 96px system-ui, -apple-system, sans-serif";
  ctx.fillText(p.name || "tu perro", W / 2, y);
  y += 62;
  ctx.font = "500 40px system-ui, sans-serif";
  ctx.fillStyle = "#33414c";
  const desc = [p.breed, p.sex, age(p.birthDate), p.color].filter(Boolean).join(" · ");
  if (desc) y = wrapText(ctx, desc, W / 2, y, W - 160, 50, 2);
  if (p.microchip) {
    ctx.font = "700 36px system-ui, sans-serif";
    ctx.fillText(`Tiene microchip: ${p.microchip}`, W / 2, y + 4);
    y += 56;
  }
  const care = [p.conditions, p.currentMeds].filter(meaningful);
  if (care.length) {
    ctx.fillStyle = "#b00020";
    ctx.font = "700 34px system-ui, sans-serif";
    y = wrapText(ctx, `Necesita atención: ${care.join(" · ")}`, W / 2, y + 4, W - 160, 44, 2);
  }
  const phone = p.owner1Phone || p.owner2Phone || "";
  ctx.fillStyle = "#d3122f";
  ctx.fillRect(0, H - 220, W, 220);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 42px system-ui, sans-serif";
  ctx.fillText(phone ? `Si lo ves, llama a ${p.owner1Name || "su familia"}` : "Si lo ves, avisa a su familia", W / 2, H - 140);
  ctx.font = "900 84px system-ui, -apple-system, sans-serif";
  ctx.fillText(phone || "Agrega un teléfono en la ficha", W / 2, H - 50, W - 80);
  return new Promise(resolve => c.toBlob(resolve, "image/png"));
}

async function lostPoster(p) {
  try {
    const blob = await makeLostPoster(p);
    const file = new File([blob], `se-busca-${(p.name || "onix").toLowerCase()}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `Se busca: ${p.name || "tu perro"}` });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("Cartel guardado: imprímelo o compártelo en redes y grupos del barrio");
  } catch (err) {
    if (err?.name !== "AbortError") toast("No se pudo crear el cartel");
  }
}

// --- Foto de tu perro (se guarda reducida dentro de la ficha, así funciona sin conexión) --
async function photoToDataUrl(file) {
  const img = await loadImage(URL.createObjectURL(file));
  const side = Math.min(img.width, img.height);
  const size = Math.min(640, side);
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  URL.revokeObjectURL(img.src);
  return c.toDataURL("image/jpeg", 0.82);
}

async function savePhoto(photo) {
  const data = { ...profileData() };
  if (photo) data.photo = photo;
  else delete data.photo;
  await saveRecord({ id: PROFILE_ID, type: "profile", data });
  renderProfile({ preserveEdits: true });
  renderDashboard();
  if (navigator.onLine) sync();
}

// --- Vista de edición del perfil ------------------------------------------------
function fieldMarkup([key, label, type, choices]) {
  let input;
  if (type === "textarea") input = `<textarea name="${key}" rows="2" placeholder="${esc(label)}"></textarea>`;
  else if (type === "select")
    input = `<select name="${key}">${choices.split("|").map(x => (x === "—" ? '<option value="">—</option>' : `<option>${esc(x)}</option>`)).join("")}</select>`;
  else if (type === "number") input = `<input name="${key}" ${NUMBER_ATTRS} placeholder="${esc(label)}">`;
  else input = `<input name="${key}" type="${type}" placeholder="${esc(label)}" ${type === "tel" ? 'inputmode="tel" autocomplete="off"' : ""}>`;
  return `<label class="field"><span>${esc(label)}</span>${input}</label>`;
}

export function goProfile() {
  closeMobileNav();
  state.currentModule = "profile";
  document.getElementById("vaccineReminderPanel").hidden = true;
  for (const id of ["#dashboardView", "#moduleView", "#settingsView", "#reportView"]) $(id).hidden = true;
  $("#profileView").hidden = false;
  updateNav("profile");
  renderProfile();
  window.scrollTo({ top: 0 });
}

function renderProfileCard() {
  const card = $("#profileCard");
  if (!card) return;
  const p = profileData();
  const w = latestWeight();
  const c = completeness(p);
  const missing = [...(c.photoMissing ? [["photo", "Foto"]] : []), ...c.missing.map(k => [k, labelOf(k)])];
  card.innerHTML = `<div class="pc-photo">${avatar(p, "xl")}
      <label class="secondary-button pc-photo-btn">${ICONS.camera}${p.photo ? "Cambiar foto" : "Agregar foto"}<input id="profilePhotoInput" type="file" accept="image/*" hidden></label>
      ${p.photo ? '<button type="button" class="text-button" data-photo-remove>Quitar foto</button>' : ""}</div>
    <div class="pc-info"><p class="eyebrow">FICHA DE TU PERRO</p><h2>${esc(p.name || "tu perro")}</h2>
      <div class="pc-stats">
        <div><small>Edad</small><b>${esc(age(p.birthDate) || "—")}</b></div>
        <div><small>Peso actual</small><b>${w ? `${esc(w.kg)} kg` : "—"}</b>${w ? `<small>${esc(formatDate(w.date))}</small>` : ""}</div>
        <div><small>Microchip</small><b>${esc(p.microchip || "—")}</b></div>
      </div>
      <div class="pc-progress"><div class="pc-bar"><i style="width:${c.pct}%"></i></div><span>${c.pct < 100 ? `Ficha completa al ${c.pct}%` : "Ficha completa ✓"}</span></div>
      ${
        missing.length
          ? `<p class="hint">Falta para una emergencia:</p><div class="pc-missing">${missing
              .map(([k, l]) => `<button type="button" class="chip" data-goto-field="${esc(k)}">${esc(l)}</button>`)
              .join("")}</div>`
          : ""
      }
      <div class="settings-actions"><button class="primary-button danger" type="button" data-emergency-open>${ICONS.firstAid}Ver ficha de emergencia</button><button class="secondary-button" type="button" data-lost-poster>Cartel «Se busca»</button></div>
    </div>`;
}

export function renderProfile({ preserveEdits = false } = {}) {
  const form = $("#profileForm");
  if (!form.dataset.built) {
    form.innerHTML =
      PROFILE_SECTIONS.map(
        ([title, fields]) =>
          `<fieldset class="profile-section"><legend>${esc(title)}</legend>${
            title === "Rutina diaria" ? '<p class="hint">Estas metas alimentan los anillos de «Hoy con tu perro» en Inicio.</p>' : ""
          }<div class="profile-grid">${fields.map(fieldMarkup).join("")}</div></fieldset>`
      ).join("") +
      '<div class="settings-actions profile-save"><button class="primary-button" type="submit">Guardar ficha</button><button class="secondary-button" type="button" data-emergency-open>Ver ficha de emergencia</button></div>';
    form.dataset.built = "1";
  }
  const p = profileData();
  for (const [key] of ALL_FIELDS) {
    const field = form.elements.namedItem(key);
    if (preserveEdits && field.dataset.edited) continue;
    field.value = p[key] || "";
    delete field.dataset.edited;
  }
  renderProfileCard();
}

export function initProfile() {
  $("#profileForm").addEventListener("input", e => { e.target.dataset.edited = "1"; });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-emergency-open]")) openEmergency();
    if (e.target.closest("[data-profile-edit]")) goProfile();
    if (e.target.closest("[data-lost-poster]")) lostPoster(profileData());
    if (e.target.closest("[data-photo-remove]")) savePhoto(null).then(() => toast("Foto quitada"));
    const go = e.target.closest("[data-goto-field]");
    if (go) {
      if (go.dataset.gotoField === "photo") return $("#profilePhotoInput")?.click();
      const field = $("#profileForm").elements.namedItem(go.dataset.gotoField);
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => field?.focus({ preventScroll: true }), 300);
    }
  });
  $("#profileView").addEventListener("change", async e => {
    if (!e.target.matches("#profilePhotoInput") || !e.target.files[0]) return;
    try {
      await savePhoto(await photoToDataUrl(e.target.files[0]));
      toast("Foto de tu perro guardada");
    } catch {
      toast("No se pudo leer esa imagen");
    }
  });
  $("#profileForm").addEventListener("submit", async e => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const data = {};
    const photo = profileData().photo;
    if (photo) data.photo = photo; // la foto se edita aparte; no se pierde al guardar el formulario
    for (const [key, , type] of ALL_FIELDS) {
      const raw = String(values.get(key) || "").trim();
      const v = type === "number" ? normalizeNumber(raw) : raw;
      if (v) data[key] = v;
    }
    try {
      await saveRecord({ id: PROFILE_ID, type: "profile", data });
    } catch {
      return; // el aviso de almacenamiento ya se mostró, conserva los campos escritos
    }
    for (const field of $("#profileForm").querySelectorAll("[data-edited]")) delete field.dataset.edited;
    renderDashboard();
    renderProfileCard();
    toast("Ficha de tu perro guardada");
    if (navigator.onLine) sync();
  });
}
