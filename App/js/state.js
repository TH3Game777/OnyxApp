// Estado en memoria de la app y operaciones sobre los registros del diario.
// Cada cambio se guarda primero en el dispositivo y queda "pendiente" hasta sincronizarse con el PC.
import { journalTransaction } from "./storage.js";
import { now } from "./util.js";

export const state = {
  records: [],
  pending: new Set(), // ids de registros con cambios que el PC aún no tiene
  rev: 0,
  lastPull: 0,
  settings: {},
  currentModule: null, // id del módulo abierto, "settings" o null (inicio)
  editingId: null,
  selectedFiles: [],
  removedAttachmentIds: new Set(),
};

/** Avisa a la interfaz que los datos cambiaron (la vista abierta se vuelve a dibujar). */
export const events = new EventTarget();
export const notifyChanged = () => events.dispatchEvent(new Event("changed"));

export async function updateJournal(edit) {
  try {
    Object.assign(state, await journalTransaction(edit));
    events.dispatchEvent(new Event("stored"));
  } catch (error) {
    events.dispatchEvent(new CustomEvent("storage-error", { detail: error }));
    throw error;
  }
}

export const findRecord = id => state.records.find(r => r.id === id);
export const liveRecords = type => state.records.filter(r => r.type === type && !r.deletedAt);

/** Marca de tiempo que siempre avanza respecto a la versión anterior, aunque el reloj del dispositivo esté atrasado. */
function nextStamp(previous) {
  return Math.max(now(), Number(previous?.updatedAt || 0) + 1);
}

/** Crea o reemplaza un registro. */
export async function saveRecord({ id, type, data }) {
  await updateJournal(journal => {
    const previous = journal.records.find(r => r.id === id);
    journal.records = journal.records.filter(r => r.id !== id);
    journal.records.push({ id, type, updatedAt: nextStamp(previous), deletedAt: null, data });
    journal.pending.add(id);
  });
  return findRecord(id);
}

/** Eliminación reversible: el registro queda marcado como borrado (así se propaga a los demás dispositivos). */
async function setDeleted(id, deleted) {
  await updateJournal(journal => {
    const record = journal.records.find(r => r.id === id);
    if (!record) return;
    record.updatedAt = nextStamp(record);
    record.deletedAt = deleted ? record.updatedAt : null;
    journal.pending.add(id);
  });
  return findRecord(id) ?? null;
}

export const deleteRecord = id => setDeleted(id, true);
export const restoreRecord = id => setDeleted(id, false);
