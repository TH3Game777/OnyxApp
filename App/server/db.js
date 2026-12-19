"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { DATA, FILES } = require("./paths");

fs.mkdirSync(FILES, { recursive: true });
const db = new DatabaseSync(path.join(DATA, "onix.sqlite"));

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER,
    payload TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS quipu_walks (
    day TEXT NOT NULL,
    period TEXT NOT NULL,
    sent INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, period)
  );
`);

// --- Migraciones -----------------------------------------------------------
const columns = table => db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
if (!columns("records").includes("rev")) {
  // "rev" es un contador del servidor: permite pedir solo lo que cambió desde la última sincronización.
  db.exec("ALTER TABLE records ADD COLUMN rev INTEGER NOT NULL DEFAULT 0; UPDATE records SET rev = rowid;");
}
db.exec("CREATE INDEX IF NOT EXISTS records_rev ON records(rev)");
if (!columns("attachments").includes("created_at")) {
  db.exec("ALTER TABLE attachments ADD COLUMN created_at INTEGER");
}

const RECORD_TYPES = new Set([
  "walks", "food", "foodFavorites", "training", "tricks", "trickGuides",
  "medicine", "vaccines", "firstAid", "boarding", "certificates", "vitals", "parasites", "profile",
]);
const ID_PATTERN = /^[\w-]{1,100}$/;

const stmt = {
  maxRev: db.prepare("SELECT COALESCE(MAX(rev), 0) AS rev FROM records"),
  find: db.prepare("SELECT updated_at FROM records WHERE id = ?"),
  upsert: db.prepare(`
    INSERT INTO records (id, type, updated_at, deleted_at, payload, rev) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      type = excluded.type, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
      payload = excluded.payload, rev = excluded.rev
    WHERE excluded.updated_at > records.updated_at`),
  since: db.prepare(
    "SELECT id, type, updated_at AS updatedAt, deleted_at AS deletedAt, payload FROM records WHERE rev > ? ORDER BY rev"
  ),
  attachments: db.prepare("SELECT id, name, mime, size FROM attachments"),
  attachment: db.prepare("SELECT name, mime, size FROM attachments WHERE id = ?"),
  saveAttachment: db.prepare(
    "INSERT OR REPLACE INTO attachments (id, name, mime, size, created_at) VALUES (?, ?, ?, ?, ?)"
  ),
  deleteAttachment: db.prepare("DELETE FROM attachments WHERE id = ?"),
  referenced: db.prepare(`
    SELECT DISTINCT json_extract(j.value, '$.id') AS id
    FROM records r, json_each(r.payload, '$.attachments') j
    WHERE r.deleted_at IS NULL OR r.deleted_at >= ?`),
  liveByType: db.prepare("SELECT id, payload FROM records WHERE type = ? AND deleted_at IS NULL"),
  orphanCandidates: db.prepare("SELECT id FROM attachments WHERE created_at IS NULL OR created_at < ?"),
};

function currentRev() {
  return stmt.maxRev.get().rev;
}

function recordsSince(rev) {
  return stmt.since.all(rev).map(r => ({
    id: r.id,
    type: r.type,
    updatedAt: r.updatedAt,
    deletedAt: r.deletedAt,
    data: JSON.parse(r.payload),
  }));
}

/**
 * Guarda los registros recibidos (gana la versión con updatedAt más reciente).
 * Devuelve los paseos nuevos (para avisar a Quipu) y los ids aceptados (el cliente solo da por enviados esos).
 */
function saveRecords(records) {
  const newWalks = [];
  const accepted = [];
  const maxFuture = Date.now() + 5 * 60 * 1000; // evita que un reloj adelantado "gane" para siempre
  db.exec("BEGIN IMMEDIATE");
  try {
    let rev = currentRev();
    for (const record of records) {
      if (!record || !ID_PATTERN.test(String(record.id || "")) || !RECORD_TYPES.has(record.type)) continue;
      const updatedAt = Math.min(Number(record.updatedAt), maxFuture);
      if (!Number.isFinite(updatedAt)) continue;
      const deletedAt = record.deletedAt ? Number(record.deletedAt) : null;
      const existed = Boolean(stmt.find.get(record.id));
      const result = stmt.upsert.run(
        record.id, record.type, updatedAt, deletedAt, JSON.stringify(record.data || {}), rev + 1
      );
      if (result.changes) rev++;
      accepted.push(record.id);
      if (record.type === "walks" && deletedAt === null && !existed) newWalks.push(record.data);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { newWalks, accepted };
}

function saveAttachment(id, name, mime, bytes) {
  fs.writeFileSync(path.join(FILES, id), bytes);
  stmt.saveAttachment.run(id, name, mime, bytes.length, Date.now());
}

function deleteAttachment(id) {
  stmt.deleteAttachment.run(id);
  fs.rmSync(path.join(FILES, id), { force: true });
}

/** Borra adjuntos no usados; deja 24 h para registros retrasados y 7 días para deshacer borrados. */
function collectOrphanAttachments() {
  // El cliente permite restaurar registros borrados durante 7 días; conserva sus adjuntos el mismo plazo.
  const restoreUntil = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const used = new Set(stmt.referenced.all(restoreUntil).map(r => r.id));
  let removed = 0;
  for (const { id } of stmt.orphanCandidates.all(Date.now() - 24 * 60 * 60 * 1000)) {
    if (!used.has(id)) {
      deleteAttachment(id);
      removed++;
    }
  }
  if (removed) console.log(`Limpieza: ${removed} adjunto(s) sin uso eliminados.`);
}

/** Registros vivos (no borrados) de un tipo, para calcular avisos en el servidor. */
function liveRecords(type) {
  return stmt.liveByType.all(type).map(r => ({ id: r.id, data: JSON.parse(r.payload) }));
}

module.exports = {
  db,
  liveRecords,
  ID_PATTERN,
  currentRev,
  recordsSince,
  saveRecords,
  listAttachments: () => stmt.attachments.all(),
  getAttachment: id => stmt.attachment.get(id),
  saveAttachment,
  deleteAttachment,
  collectOrphanAttachments,
};
