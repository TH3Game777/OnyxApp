// Visor de fotos y PDF dentro de la app.
import { $, esc } from "../util.js";
import { ensureFile } from "../files.js";
import { toast } from "../ui.js";

let activeUrl = null;

export function showDocument(item, displayName = "Documento de tu perro") {
  if (activeUrl) URL.revokeObjectURL(activeUrl);
  activeUrl = URL.createObjectURL(item.blob);
  const name = item.name || displayName;
  $("#viewerTitle").textContent = name;
  const mime = item.mime || item.blob.type;
  $("#viewerContent").innerHTML =
    mime === "application/pdf"
      ? `<iframe title="${esc(name)}" src="${activeUrl}"></iframe>`
      : mime.startsWith("image/")
        ? `<img alt="${esc(name)}" src="${activeUrl}">`
        : "<p>Tipo de archivo no compatible con la vista integrada.</p>";
  $("#documentViewer").showModal();
}

/** La misma copia local sirve para el carnet, los documentos y las fotos de paseos. */
export async function openFile(id, displayName = "Documento de tu perro") {
  try {
    showDocument(await ensureFile({ id, name: displayName }), displayName);
  } catch {
    toast("Este archivo aún no está disponible en el dispositivo. Sincroniza con el PC.");
  }
}

export function initViewer() {
  $("#closeViewer").addEventListener("click", () => $("#documentViewer").close());
  $("#documentViewer").addEventListener("close", () => {
    if (activeUrl) URL.revokeObjectURL(activeUrl);
    activeUrl = null;
    $("#viewerContent").replaceChildren();
  });
}
