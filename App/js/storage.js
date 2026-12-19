// Almacenamiento local en IndexedDB (todo funciona sin conexión).
// Claves usadas: "records", "pendingIds", "syncRev", "lastPull", "file:<id>", "manualpdf:<nombre>", "firstAidLibrary", marcas de avisos.
const DB_NAME = "onix-journal-local-v2";
const STORE = "kv";
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      let expired = false;
      const timer = setTimeout(() => {
        expired = true;
        reject(new Error("El almacenamiento del dispositivo no respondió"));
      }, 6000);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => {
        clearTimeout(timer);
        const db = req.result;
        if (expired) return db.close();
        db.onclose = () => { dbPromise = null; };
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => {
        clearTimeout(timer);
        reject(req.error);
      };
    }).catch(error => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function request(mode, run) {
  return open().then(
    db =>
      new Promise((resolve, reject) => {
        let tx;
        try {
          tx = db.transaction(STORE, mode);
        } catch (error) {
          dbPromise = null;
          throw error;
        }
        let result;
        try {
          result = run(tx.objectStore(STORE));
        } catch (error) {
          tx.abort();
          throw error;
        }
        tx.oncomplete = () => resolve(result?.result);
        tx.onerror = e => reject(e.target.error || tx.error || new Error("Fallo de IndexedDB"));
        tx.onabort = () => reject(tx.error || new Error("Operación local cancelada"));
      })
  );
}

export async function getLocal(key, fallback) {
  const value = await request("readonly", store => store.get(key));
  if (value?.fileBytes instanceof ArrayBuffer) {
    const { fileBytes, ...item } = value;
    return { ...item, blob: new Blob([fileBytes], { type: item.mime }) };
  }
  return value ?? fallback;
}

// Algunos entornos WebKit rechazan Blob y File en IndexedDB (UnknownError).
// Conserva la lectura del formato anterior y usa bytes cuando haga falta.
let useBytes = false;
export async function putLocal(key, value) {
  const write = data => request("readwrite", store => store.put(data, key));
  const binary = value?.blob instanceof Blob;
  if (!binary || !useBytes) {
    try {
      await write(value);
      return;
    } catch (error) {
      if (!binary || error?.name === "QuotaExceededError") throw error;
    }
  }
  const { blob, ...item } = value;
  await write({ ...item, mime: item.mime || blob.type, fileBytes: await blob.arrayBuffer() });
  useBytes = true;
}
export const delLocal = key => request("readwrite", store => store.delete(key)).then(() => undefined);
export const localKeys = () => request("readonly", store => store.getAllKeys());

// Leer y modificar la copia vigente dentro de una única transacción. Así ni un cierre
// entre escrituras ni una respuesta tardía del PC separan un cambio de su pendiente.
export async function journalTransaction(edit) {
  let journal, failure;
  try {
    await request(edit ? "readwrite" : "readonly", store => {
      const records = store.get("records");
      const pending = store.get("pendingIds");
      const rev = store.get("syncRev");
      const last = store.get("lastPull");
      last.onsuccess = () => {
        try {
          journal = {
            records: records.result ?? [],
            pending: new Set(pending.result ?? []),
            rev: Number(rev.result) || 0,
            lastPull: last.result || 0,
          };
          if (!Array.isArray(journal.records)) throw new Error("Diario local ilegible");
          if (!edit) return;
          edit(journal);
          store.put(journal.records, "records");
          store.put([...journal.pending], "pendingIds");
          store.put(journal.rev, "syncRev");
          store.put(journal.lastPull, "lastPull");
        } catch (error) {
          failure = error;
          store.transaction.abort();
        }
      };
    });
  } catch (error) {
    throw failure || error;
  }
  return journal;
}
