"use strict";
// La copia técnica funciona únicamente con perfiles de ensayo, fuera de App.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const ROOT = path.resolve(__dirname, "..");
const arg = process.argv.find(a => a === "--ensayo" || a.startsWith("--ensayo="));
if (!arg) throw new Error("Copia inactiva. Para probar con datos ficticios usa --ensayo.");
const PROFILE = arg === "--ensayo" ? randomUUID() : arg.slice(9);
if (!/^[a-z0-9][a-z0-9-]{6,60}$/.test(PROFILE)) throw new Error("Identificador de ensayo no válido.");
const project = path.resolve(ROOT, "..", "..");
function folder(...parts) {
  let here = project;
  for (const part of parts) {
    here = path.join(here, part);
    if (!fs.existsSync(here)) fs.mkdirSync(here);
    const st = fs.lstatSync(here);
    if (st.isSymbolicLink() || !st.isDirectory()) throw new Error("Se esperaba una carpeta local.");
  }
  return here;
}
const base = ["Privado", "Ensayos", PROFILE, "Instalación"];
const INSTALL = folder(...base);
const DATA = folder(...base, "Datos", "Base");
const CONFIG = folder(...base, "Configuración");
module.exports = {
  ROOT, DATA, CONFIG, PROFILE, INSTALL,
  FILES: folder(...base, "Datos", "Adjuntos"),
  FIRST_AID_FOLDER: folder(...base, "Datos", "Biblioteca primeros auxilios"),
  BACKUPS: path.join(INSTALL, "Respaldos"),
  CONFIG_FILE: path.join(CONFIG, "config.json"),
  TLS_DIR: path.join(CONFIG, "TLS"),
  REMOTE_URL_FILE: path.join(CONFIG, "remote-url.txt"),
  QUIPU_TOKEN_FILE: path.join(CONFIG, "Integraciones", "sync.token"),
  PORT: 0, HTTPS_PORT: 0, QUIPU_PORT: 0,
  INTEGRATIONS: false,
};
