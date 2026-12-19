// El diario funciona localmente. La conexión solo intercambia cambios y repone archivos.
import { api, postJson, uploadAttachment } from "./api.js";
import { attachments, ensureFile, hasFile, localFile, refreshManuals } from "./files.js";
import { localKeys } from "./storage.js";
import { state, updateJournal, notifyChanged } from "./state.js";

let running = null;
let again = false;
let fullRequested = false;
const listeners = new Set();
export const onSyncStatus = fn => listeners.add(fn);
const report = (status, detail) => listeners.forEach(fn => fn(status, detail));

export function sync({ full = false, periodic = false } = {}) {
  if (periodic && running) return running;
  fullRequested ||= full;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let ok;
    do {
      again = false;
      const complete = fullRequested || !state.lastPull || !state.records.length;
      fullRequested = false;
      ok = await syncOnce(complete);
    } while (again && navigator.onLine);
    return ok;
  })().finally(() => { running = null; });
  return running;
}

async function pull(full) {
  const since = full ? 0 : state.rev;
  const remote = await api("/api/sync?since=" + since, { timeout: 10000 });
  if (!Array.isArray(remote.records) || !Array.isArray(remote.attachments) ||
      !Number.isSafeInteger(remote.rev) || (remote.rev > 0 && !since && !remote.records.length) ||
      remote.records.some(r => !r?.id || !r.data || !Number.isFinite(r.updatedAt))) {
    throw new Error("Respuesta incompleta del PC");
  }
  const before = new Map(state.records.map(r => [r.id, r.updatedAt]));
  await updateJournal(journal => {
    const local = new Map(journal.records.map(r => [r.id, r]));
    // Una lectura completa repara incluso una copia parcial con el contador al día.
    if (!since || remote.rev < since) local.forEach(r => journal.pending.add(r.id));
    for (const record of remote.records) {
      const mine = local.get(record.id);
      if (!mine || record.updatedAt > mine.updatedAt) local.set(record.id, record);
      if (!mine || record.updatedAt >= mine.updatedAt) journal.pending.delete(record.id);
    }
    journal.records = [...local.values()];
    journal.rev = remote.rev;
    journal.lastPull = Date.now();
  });
  if (before.size !== state.records.length || state.records.some(r => before.get(r.id) !== r.updatedAt)) notifyChanged();
  return new Map(remote.attachments.map(a => [a.id, a]));
}

async function push(remoteFiles) {
  // Congelar la lista antes de esperar la red. Una edición posterior conserva su pendiente.
  const outgoing = state.records.filter(r => state.pending.has(r.id));
  const missing = new Set();
  for (const file of attachments()) {
    if (remoteFiles.has(file.id)) continue;
    const item = await localFile(file);
    try {
      if (!item || !navigator.onLine) throw new Error("Falta el adjunto");
      await uploadAttachment(file.id, item.blob, item.name || file.name, item.mime || file.mime);
      remoteFiles.set(file.id, file);
    } catch {
      missing.add(file.id);
    }
  }
  const ready = outgoing.filter(r => r.deletedAt || !(r.data.attachments || []).some(a => missing.has(a.id)));
  for (let i = 0; i < ready.length; i += 1000) {
    const batch = ready.slice(i, i + 1000);
    const result = await postJson("/api/sync", { records: batch });
    const accepted = new Set(result.accepted || []);
    const stamps = new Map(batch.map(r => [r.id, r.updatedAt]));
    await updateJournal(journal => {
      for (const r of journal.records) {
        if (accepted.has(r.id) && stamps.get(r.id) === r.updatedAt) journal.pending.delete(r.id);
      }
    });
  }
  return missing.size === 0 && state.pending.size === 0;
}

async function syncOnce(full) {
  if (!navigator.onLine) {
    report("offline");
    return false;
  }
  report("syncing");
  try {
    const remoteFiles = await pull(full);
    const sent = await push(remoteFiles);
    if (again) return false;
    // La ficha y los registros ya están visibles aunque la biblioteca tarde o falle.
    let complete = true;
    let documents = [];
    try {
      documents = await refreshManuals();
    } catch {
      complete = false;
    }
    const files = attachments().map(a => remoteFiles.get(a.id)).filter(Boolean);
    const keys = new Set(await localKeys());
    for (const file of [...files, ...documents]) {
      if (again) return false;
      if (!navigator.onLine) throw new Error("Sin conexión");
      try {
        if (await hasFile(file, keys)) continue;
        report("copying");
        if (!(await ensureFile(file))) complete = false;
      } catch (error) {
        complete = false;
        if (error?.name === "QuotaExceededError") {
          report("quota");
          return false;
        }
      }
    }
    const ok = sent && complete;
    report(ok ? "ok" : "partial");
    return ok;
  } catch (error) {
    report("error", error);
    return false;
  }
}
