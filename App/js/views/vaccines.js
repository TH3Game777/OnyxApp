// Vacunas: carnet con los documentos adjuntos. (Los recordatorios están en alerts.js.)
import { $, esc, formatDate } from "../util.js";
import { getLocal } from "../storage.js";
import { liveRecords } from "../state.js";
import { pawIcon } from "../config.js";
import { openFile } from "./viewer.js";

let previewUrls = [];
export async function renderVaccineCarnet() {
  const list = $("#vaccineCarnetFiles");
  const docs = liveRecords("vaccines").flatMap(r => (r.data.attachments || []).map(a => ({ record: r, file: a })));
  previewUrls.forEach(url => URL.revokeObjectURL(url));
  previewUrls = [];
  if (!docs.length) {
    list.innerHTML =
      '<div class="favorite-empty">Aún no hay carnet ni documentos adjuntos. Usa «Adjuntar carnet, certificado o PDF» y guarda el registro.</div>';
    return;
  }
  const rows = [];
  for (const { record: r, file: a } of docs) {
    const item = await getLocal("file:" + a.id, null);
    let preview = "";
    // Solo las imágenes se previsualizan aquí; los PDF se abren en el visor (cargar varios PDF a la vez es lento en el iPhone).
    if (item?.blob && (item.mime || item.blob.type || "").startsWith("image/")) {
      const url = URL.createObjectURL(item.blob);
      previewUrls.push(url);
      preview = `<img class="vaccine-document-preview image" alt="${esc(a.name)}" src="${url}" loading="lazy">`;
    }
    rows.push(
      `<article class="vaccine-doc-row"><strong>${esc(r.data.vaccine || "Carnet o documento")} · ${esc(
        r.data.date ? formatDate(r.data.date) : "Sin fecha"
      )}</strong><button class="attachment-link" data-file="${esc(a.id)}" data-file-name="${esc(a.name)}" type="button">${pawIcon}${esc(
        a.name
      )}</button>${preview}</article>`
    );
  }
  list.innerHTML = rows.join("");
}

export function initVaccines() {
  $("#vaccineCarnetFiles").addEventListener("click", e => {
    const b = e.target.closest("[data-file]");
    if (b) openFile(b.dataset.file, b.dataset.fileName || "Carnet de vacunación");
  });
}
