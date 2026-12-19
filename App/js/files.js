// Una sola copia por archivo. El visor y la sincronización comparten las descargas.
import { api, fetchBlob } from "./api.js";
import { getLocal, localKeys, putLocal } from "./storage.js";
import { state } from "./state.js";

const downloads = new Map();
// Evita deserializar de nuevo decenas de MB en cada sincronización. Los adjuntos
// tienen id inmutable. El inventario de claves se vuelve a consultar en cada pasada.
const verified = new Map();
const verifying = new Map();
export const manuals = () => getLocal("firstAidLibrary", []);
export function attachments() {
  const files = new Map();
  for (const record of state.records) {
    if (record.deletedAt) continue;
    for (const file of record.data.attachments || []) files.set(file.id, file);
  }
  return [...files.values()];
}

const fileKey = file => file.id ? "file:" + file.id : "manualpdf:" + file.name;

export async function localFile(file) {
  const key = fileKey(file);
  const item = await getLocal(key, null);
  const size = file.size ?? item?.size;
  if (!(item?.blob instanceof Blob) || !item.blob.size || (size != null && item.blob.size !== size)) {
    verified.delete(key);
    return null;
  }
  verified.set(key, item.blob.size);
  return item;
}

export async function hasFile(file, keys) {
  const key = fileKey(file);
  if (!keys.has(key)) {
    verified.delete(key);
    return false;
  }
  if (verified.has(key) && (!file.size || file.size === verified.get(key))) return true;
  if (!verifying.has(key)) {
    verifying.set(key, localFile(file).then(Boolean).finally(() => verifying.delete(key)));
  }
  return verifying.get(key);
}

export async function ensureFile(file) {
  const item = await localFile(file);
  if (item) return item;
  if (!navigator.onLine) throw new Error("Archivo pendiente");
  const key = fileKey(file);
  if (!downloads.has(key)) {
    const download = async () => {
      const path = file.id
        ? "/api/attachments/" + encodeURIComponent(file.id)
        : "/api/first-aid-library/file?name=" + encodeURIComponent(file.name);
      const blob = await fetchBlob(path);
      const mime = file.mime || (file.id ? blob.type : "application/pdf");
      if (!blob.size || (file.size != null && blob.size !== file.size) ||
          blob.type !== mime || !/^(image\/|application\/pdf$)/.test(mime)) {
        throw new Error("Archivo incompleto o de otro tipo");
      }
      await putLocal(key, { ...file, mime, blob, size: blob.size });
      return localFile(file);
    };
    downloads.set(key, download().finally(() => downloads.delete(key)));
  }
  return downloads.get(key);
}

export async function refreshManuals() {
  const { files } = await api("/api/first-aid-library", { timeout: 8000 });
  // Si el PC no pudo leer la carpeta devuelve una lista vacía. Conserva el índice anterior.
  if (!Array.isArray(files) || !files.length || files.some(f => !f.name || !(f.size > 0))) {
    throw new Error("Biblioteca del PC no disponible");
  }
  await putLocal("firstAidLibrary", files);
  return files;
}

export async function inspectFiles(recheck = false) {
  if (recheck) verified.clear();
  const documents = await manuals();
  const keys = new Set(await localKeys());
  const files = attachments();
  let saved = 0, pdf = 0;
  for (const file of files) if (await hasFile(file, keys)) saved++;
  for (const file of documents) if (await hasFile(file, keys)) pdf++;
  return { saved, total: files.length, pdf, manuals: documents.length };
}
