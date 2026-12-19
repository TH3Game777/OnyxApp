"use strict";
// Copias automáticas en Instalación/Respaldos: hasta 14 bases diarias, adjuntos de esos respaldos y PDF del manual.
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { db } = require("./db");
const { BACKUPS, FILES, FIRST_AID_FOLDER } = require("./paths");

const KEEP_DAYS = 14;

function localDay(date = new Date()) {
  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function attachmentIdsInBackups(snapshots) {
  const ids = new Set(db.prepare("SELECT id FROM attachments").all().map(row => row.id));
  for (const snapshot of snapshots) {
    let backupDb;
    try {
      backupDb = new DatabaseSync(snapshot);
      for (const row of backupDb.prepare("SELECT id FROM attachments").all()) ids.add(row.id);
    } catch (error) {
      // Si alguna copia no se puede leer, no arriesgamos borrar archivos que esa copia pudiera necesitar.
      throw new Error(`No se pudo revisar ${path.basename(snapshot)} antes de limpiar adjuntos: ${error.message}`);
    } finally {
      backupDb?.close();
    }
  }
  return ids;
}

function copyFirstAidLibrary() {
  const targetFolder = path.join(BACKUPS, "first-aid");
  let names;
  try {
    names = fs.readdirSync(FIRST_AID_FOLDER, { withFileTypes: true })
      .filter(entry => entry.isFile() && /\.pdf$/i.test(entry.name))
      .map(entry => entry.name);
  } catch {
    return;
  }
  fs.mkdirSync(targetFolder, { recursive: true });
  for (const name of names) fs.copyFileSync(path.join(FIRST_AID_FOLDER, name), path.join(targetFolder, name));
}

function runDailyBackup() {
  try {
    fs.mkdirSync(BACKUPS, { recursive: true });
    const target = path.join(BACKUPS, `onix-${localDay()}.sqlite`);
    if (!fs.existsSync(target)) {
      db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
      console.log("Respaldo diario creado:", path.basename(target));
    }
    const old = fs
      .readdirSync(BACKUPS)
      .filter(name => /^onix-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name))
      .sort()
      .slice(0, -KEEP_DAYS);
    for (const name of old) fs.rmSync(path.join(BACKUPS, name), { force: true });

    const snapshots = fs.readdirSync(BACKUPS)
      .filter(name => /^onix-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name))
      .map(name => path.join(BACKUPS, name));

    const filesBackup = path.join(BACKUPS, "attachments");
    fs.mkdirSync(filesBackup, { recursive: true });
    for (const name of fs.readdirSync(FILES)) {
      const copy = path.join(filesBackup, name);
      if (!fs.existsSync(copy)) fs.copyFileSync(path.join(FILES, name), copy);
    }
    // Estos PDF son parte del manual, pero no son adjuntos de registros ni aparecen en SQLite.
    copyFirstAidLibrary();

    const retainedIds = attachmentIdsInBackups(snapshots);
    for (const name of fs.readdirSync(filesBackup)) {
      if (!retainedIds.has(name)) fs.rmSync(path.join(filesBackup, name), { force: true });
    }
  } catch (error) {
    console.error("No se pudo crear el respaldo diario:", error.message);
  }
}

module.exports = { runDailyBackup };
