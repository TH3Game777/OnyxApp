"use strict";
// Configuración local del servidor (Configuración/config.json). Contiene secretos: nunca se envía al cliente.
const fs = require("node:fs");
const { CONFIG_FILE } = require("./paths");

function read() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

const config = read();
// OnyxApp es de un solo usuario y no usa PIN. Borra credenciales residuales de versiones previas.
if (config.passwordHash || config.salt || config.pin || config.sessions) {
  delete config.passwordHash;
  delete config.salt;
  delete config.pin;
  delete config.sessions;
  save();
}

function save() {
  const tmp = CONFIG_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, CONFIG_FILE);
}

module.exports = { config, save };
