// Utilidades pequeñas compartidas por toda la app.
export const $ = selector => document.querySelector(selector);
export const $$ = selector => [...document.querySelectorAll(selector)];

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Escapa texto antes de insertarlo como HTML. Úsalo siempre con datos del usuario. */
export const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ESCAPES[c]);

export const now = () => Date.now();

/** Campos numéricos: el teclado del iPhone en español escribe coma; se guarda siempre con punto. */
export const normalizeNumber = v => {
  const s = String(v ?? "").trim().replace(/\s/g, "").replace(",", ".").replace(/[^\d.]/g, "");
  const [int, ...dec] = s.split(".");
  return dec.length ? `${int || "0"}.${dec.join("")}` : int;
};
/** Cuadros de texto que crecen con el contenido (sin desplazamiento interno). */
export function autoGrow(el) {
  if (!el || el.tagName !== "TEXTAREA") return;
  el.style.height = "auto";
  el.style.height = el.scrollHeight + 2 + "px";
}

export const NUMBER_ATTRS = 'type="text" inputmode="decimal" autocomplete="off" data-num';

export function uid() {
  return globalThis.crypto?.randomUUID?.() || "onix-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

const pad = n => String(n).padStart(2, "0");
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function nowTime(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(value) {
  const d = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(d.getTime())
    ? value
    : new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

export function formatBytes(n) {
  return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB";
}

/** Minúsculas y sin tildes, para búsquedas. */
export function normalizeText(value) {
  return String(value || "").toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(data, mime) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}

const EXTENSION_MIME = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
  webp: "image/webp", heic: "image/heic", heif: "image/heif", avif: "image/avif",
};
/** Algunos sistemas (p. ej. fotos HEIC en Windows) no informan el tipo del archivo: lo deducimos por la extensión. */
export function mimeOf(file) {
  if (file.type) return file.type;
  const ext = String(file.name || "").split(".").pop().toLowerCase();
  return EXTENSION_MIME[ext] || "application/octet-stream";
}

export function downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
