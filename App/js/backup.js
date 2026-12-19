// Respaldo completo del diario (registros + fotos + PDF) y restauración desde un archivo.
import { getLocal, putLocal } from "./storage.js";
import { state, updateJournal, notifyChanged } from "./state.js";
import { blobToBase64, base64ToBlob, downloadBlob, todayISO } from "./util.js";

export async function exportBackup(onProgress = () => {}) {
  const records = state.records;
  const ids = new Set(records.flatMap(r => (r.data.attachments || []).map(a => a.id)));
  const files = [];
  const missing = [];
  let done = 0;
  for (const id of ids) {
    onProgress(++done, ids.size);
    const file = await getLocal("file:" + id, null);
    if (!file?.blob) {
      missing.push(id);
      continue;
    }
    files.push({ id, name: file.name, mime: file.mime || file.blob.type, data: await blobToBase64(file.blob) });
  }
  const backup = { app: "OnyxApp", version: 2, exportedAt: new Date().toISOString(), records, files };
  downloadBlob(new Blob([JSON.stringify(backup)], { type: "application/json" }), `onyxapp-respaldo-${todayISO()}.json`);
  return { records: records.length, files: files.length, missing: missing.length };
}

/** Une el respaldo con lo que ya hay: en cada registro gana la versión más reciente. Nada se borra. */
export async function importBackup(file) {
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    throw new Error("El archivo no es un respaldo válido de OnyxApp.");
  }
  if (!Array.isArray(backup?.records)) throw new Error("El archivo no contiene registros de OnyxApp.");

  let filesAdded = 0;
  for (const f of backup.files || []) {
    if (!f?.id || typeof f.data !== "string" || (await getLocal("file:" + f.id, null))) continue;
    await putLocal("file:" + f.id, { id: f.id, name: f.name, mime: f.mime, blob: base64ToBlob(f.data, f.mime) });
    filesAdded++;
  }

  let added = 0;
  let updated = 0;
  await updateJournal(journal => {
    const local = new Map(journal.records.map(r => [r.id, r]));
    for (const r of backup.records) {
      if (!r?.id || !r.type || !r.data || typeof r.data !== "object") continue;
      const mine = local.get(r.id);
      if (mine && Number(mine.updatedAt) >= Number(r.updatedAt)) continue;
      mine ? updated++ : added++;
      local.set(r.id, { id: r.id, type: r.type, updatedAt: Number(r.updatedAt) || Date.now(), deletedAt: r.deletedAt || null, data: r.data });
      journal.pending.add(r.id);
    }
    journal.records = [...local.values()];
  });
  notifyChanged();
  return { added, updated, filesAdded };
}
