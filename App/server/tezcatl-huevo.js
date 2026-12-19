"use strict";
// Huevo tibio desde la cocina (Tezcatl). Cuando termina el cronómetro
// del huevo en el Echo Show, Tezcatl avisa aquí; la próxima comida regular que se registre en OnyxApp
// llega con «Topping: huevo tibio = 1» ya marcado. Al guardarla con huevo, el aviso se marca usado.
// Solo guarda un archivo pequeño; no toca la base de datos del diario.
const fs = require("node:fs");
const path = require("node:path");
const { DATA } = require("./paths");

const FILE = path.join(DATA, "tezcatl-huevo.json");
const VIGENCIA_MS = 18 * 3600 * 1000; // un huevo de más de 18 h ya no es «la próxima comida»

function leer() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return null;
  }
}

function pendiente() {
  const h = leer();
  if (!h || h.usado || !Number.isFinite(Date.parse(h.listoEn))) return null;
  if (Date.now() - Date.parse(h.listoEn) > VIGENCIA_MS) return null;
  return h;
}

function registrar(body = {}) {
  const minutos = Math.max(0, Math.min(60, Number(body.minutos) || 0));
  const h = { listoEn: new Date().toISOString(), minutos, usado: false, origen: "tezcatl-cocina" };
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(h, null, 2));
  return h;
}

function marcarUsado() {
  const h = leer();
  if (h && !h.usado) {
    h.usado = true;
    h.usadoEn = new Date().toISOString();
    fs.writeFileSync(FILE, JSON.stringify(h, null, 2));
  }
  return { ok: true };
}

module.exports = { pendiente, registrar, marcarUsado };
