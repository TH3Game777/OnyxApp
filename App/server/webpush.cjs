"use strict";

// Cifrado RFC 8291 (aes128gcm) e identificación VAPID RFC 8292 (firma ES256).
// Copia local del componente de envío. Desactivado en el ensayo.
const crypto = require("node:crypto");

const SUB_POR_DEFECTO = "mailto:onyxapp@example.invalid";
const b64u = (b) => Buffer.from(b).toString("base64url");
const deB64u = (t) => Buffer.from(String(t || ""), "base64url");
const extraer = (sal, entrada) => crypto.createHmac("sha256", sal).update(entrada).digest();
function expandir(prk, info, largo) {
  const trozos = []; let previo = Buffer.alloc(0); let n = 0;
  for (let i = 1; n < largo; i++) {
    previo = crypto.createHmac("sha256", prk).update(Buffer.concat([previo, info, Buffer.from([i])])).digest();
    trozos.push(previo); n += previo.length;
  }
  return Buffer.concat(trozos).subarray(0, largo);
}

function crearClaves() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = publicKey.export({ format: "jwk" });
  const pub = Buffer.concat([Buffer.from([4]), deB64u(jwk.x), deB64u(jwk.y)]);
  return { public_key: b64u(pub), private_key_der: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") };
}

function cifrar(suscripcion, contenido) {
  const receptor = deB64u(suscripcion && suscripcion.keys && suscripcion.keys.p256dh);
  const auth = deB64u(suscripcion && suscripcion.keys && suscripcion.keys.auth);
  if (receptor.length !== 65 || receptor[0] !== 4 || auth.length !== 16) throw new Error("La suscripción push tiene claves inválidas.");
  const emisor = crypto.createECDH("prime256v1");
  emisor.generateKeys();
  const pubEmisor = emisor.getPublicKey();
  const ikm = expandir(extraer(auth, emisor.computeSecret(receptor)), Buffer.concat([Buffer.from("WebPush: info\0"), receptor, pubEmisor]), 32);
  const sal = crypto.randomBytes(16);
  const prk = extraer(sal, ikm);
  const cek = expandir(prk, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const nonce = expandir(prk, Buffer.from("Content-Encoding: nonce\0"), 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const texto = Buffer.concat([Buffer.from(typeof contenido === "string" ? contenido : JSON.stringify(contenido), "utf8"), Buffer.from([2])]);
  const cifrado = Buffer.concat([c.update(texto), c.final(), c.getAuthTag()]);
  const cab = Buffer.alloc(21);
  sal.copy(cab, 0); cab.writeUInt32BE(4096, 16); cab[20] = pubEmisor.length;
  return Buffer.concat([cab, pubEmisor, cifrado]);
}


// { privateJwk } (OnyxApp) o { privateKey } ya cargada (KeyObject o PEM).
function claveDe(claves) {
  if (claves.privateKey) return typeof claves.privateKey === "string" ? crypto.createPrivateKey(claves.privateKey) : claves.privateKey;
  if (claves.privateJwk) return crypto.createPrivateKey({ key: claves.privateJwk, format: "jwk" });
  return crypto.createPrivateKey({ key: Buffer.from(claves.private_key_der, "base64"), type: "pkcs8", format: "der" });
}
function publicaDe(claves) {
  if (claves.public_key) return claves.public_key;
  const jwk = crypto.createPublicKey(claveDe(claves)).export({ format: "jwk" });
  return b64u(Buffer.concat([Buffer.from([4]), deB64u(jwk.x), deB64u(jwk.y)]));
}

function cabeceraVapid(endpoint, claves, sub) {
  const enc = (v) => b64u(Buffer.from(JSON.stringify(v)));
  const ahora = Math.floor(Date.now() / 1000);
  const sinFirma = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: new URL(endpoint).origin, exp: ahora + 12 * 3600, sub: sub || process.env.PUSH_SUB || SUB_POR_DEFECTO });
  const clave = claveDe(claves);
  const firma = crypto.sign("sha256", Buffer.from(sinFirma), { key: clave, dsaEncoding: "ieee-p1363" });
  return "vapid t=" + sinFirma + "." + b64u(firma) + ", k=" + publicaDe(claves);
}

// Devuelve el código HTTP del servicio push (201 = entregado; 404/410 = suscripción vencida).
async function enviar(suscripcion, contenido, claves, opciones = {}) {
  const url = new URL(suscripcion.endpoint);
  if (url.protocol !== "https:") throw new Error("El endpoint push debe usar HTTPS.");
  const r = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: cabeceraVapid(url.href, claves, opciones.sub),
      "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm",
      TTL: String(opciones.ttl || 3600), Urgency: opciones.urgencia || "high",
    },
    body: cifrar(suscripcion, contenido),
    signal: AbortSignal.timeout(opciones.esperaMs || 15000),
  });
  return r.status;
}

const vencida = (estado) => estado === 404 || estado === 410;

module.exports = { crearClaves, cifrar, cabeceraVapid, enviar, vencida, SUB_POR_DEFECTO };
