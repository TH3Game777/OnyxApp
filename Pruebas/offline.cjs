// node Pruebas/offline.cjs [chromium|webkit] · Playwright y navegador ya instalados.
// No usa la base del proyecto ni los puertos de OnyxApp.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const playwright = require("playwright");
const engine = process.argv[2] || "chromium";
const root = path.resolve(__dirname, "..", "App");
const png = fs.readFileSync(path.join(root, "onyxapp-favicon-32.png"));
const pdf = Buffer.from("%PDF-1.4\n% archivo de prueba\n%%EOF");
const photo = { id: "photo", name: "foto.png", size: png.length, mime: "image/png" };
const doc = { name: "Unidad de prueba.pdf", size: pdf.length };
const records = [
  { id: "onix-profile", type: "profile", updatedAt: 1, data: { name: "Prueba", emergencyVetPhone: "12345", allergies: "Ejemplo" } },
  { id: "salida", type: "walks", updatedAt: 2, data: { date: "2026-11-11", title: "Ejemplo", attachments: [photo] } },
  { id: "peso", type: "vitals", updatedAt: 3, data: { date: "2026-11-12", weight: "12" } },
];
let rev = 3, offline = false, hang = false, missingPdf = true, rejectUpload = true;
let missingIcon = true;
let totalPosts = 0, staticRequests = 0;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  if (offline) return req.socket.destroy();
  if (p === "/onix.svg" && missingIcon) return res.writeHead(503).end();
  const reply = (data, type = "application/json") => {
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
    res.end(Buffer.isBuffer(data) ? data : JSON.stringify(data));
  };
  if (p.startsWith("/api/") && hang) return;
  if (p === "/api/status") return reply({ garminConfigured: false });
  if (p === "/api/sync" && req.method === "GET") {
    const since = Number(url.searchParams.get("since"));
    return reply({ records: since < rev ? records : [], rev, attachments: [photo] });
  }
  if (p === "/api/sync" && req.method === "POST") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const sent = JSON.parse(Buffer.concat(chunks)).records;
    totalPosts++;
    for (const r of sent) {
      const index = records.findIndex(x => x.id === r.id);
      if (index === -1) records.push(r);
      else records[index] = r;
      rev++;
    }
    return reply({ accepted: sent.map(r => r.id), rev });
  }
  if (p === "/api/first-aid-library") return reply({ files: [doc] });
  if (p === "/api/first-aid-library/file") return missingPdf ? res.writeHead(503).end() : reply(pdf, "application/pdf");
  if (p === "/api/attachments/photo") return reply(png, "image/png");
  if (p === "/api/attachments/new" && req.method === "PUT") return rejectUpload ? res.writeHead(503).end() : reply({ ok: true });
  if (!/^\/(?:js\/[\w/.-]+\.js|[\w.-]+|)$/.test(p) || p.includes("..")) return res.writeHead(404).end();
  const file = path.join(root, p === "/" ? "index.html" : p);
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  if (p !== "/sw.js") staticRequests++;
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
  reply(fs.readFileSync(file), types[path.extname(file)]);
});

async function test() {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/";
  // WebKit para Windows puede cancelar la descarga si el directorio es implícito.
  const work = path.resolve(root, "..", "..", "Privado", "Ensayos");
  fs.mkdirSync(work, { recursive: true });
  const downloadsPath = fs.mkdtempSync(path.join(work, "descarga-"));
  const browser = await playwright[engine].launch({ headless: true, downloadsPath, ...(engine === "chromium" && { channel: process.env.ONYX_CHROMIUM || "chrome" }) });
  let page;
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    context.setDefaultTimeout(20000);
    context.on("page", p => p.on("pageerror", error => { errors.push(error.message); console.error(error); }));
    const waitText = (selector, text, timeout) => page.waitForFunction(([s, t]) => document.querySelector(s)?.textContent.includes(t), [selector, text], { timeout });
    const ready = () => waitText("#copyTitle", "Listo para modo avión");
    const stored = key => page.evaluate(async k => (await import("./js/storage.js")).getLocal(k), key);
    // El modo offline de Playwright en WebKit Windows bloquea incluso blob: y el
    // service worker. Cortamos el servidor durante toda la prueba en ambos motores.
    if (engine === "webkit") await context.addInitScript(() => {
      Object.defineProperty(navigator, "onLine", { get: () => sessionStorage.getItem("airplane") !== "1" });
    });
    const airplane = async active => {
      offline = active;
      if (engine === "webkit") return page.evaluate(flag => {
        sessionStorage.setItem("airplane", flag ? "1" : "0");
        window.dispatchEvent(new Event(flag ? "offline" : "online"));
      }, active);
      await context.setOffline(active);
    };
    page = await context.newPage();
    await page.goto(url);
    await waitText("#emergencyCard", "Prueba");
    await waitText("#copyDetail", "Sincronización incompleta");
    await waitText("#copyDetail", "0/1 PDF");
    await waitText("#copyDetail", "Falta guardar la app");
    assert.doesNotMatch(await page.innerText("#copyTitle"), /Listo/);
    console.log("OK · interfaz y PDF incompletos detectados");
    missingIcon = false;
    missingPdf = false;
    await page.click("#syncButton");
    await ready();
    assert.match(await page.innerText("#copyDetail"), /3 registros · 1\/1 adjuntos · 1\/1 PDF/);
    assert.equal(totalPosts, 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    console.log("OK · primera copia completa sin entrar en Primeros auxilios");
    offline = true;
    if (engine !== "webkit") await airplane(true);
    await page.close();
    page = await context.newPage();
    if (engine === "webkit") await page.addInitScript(() => {
      if (!sessionStorage.getItem("airplane")) sessionStorage.setItem("airplane", "1");
    });
    await page.goto(url + "?inicio=prueba");
    await ready();
    await waitText("#emergencyCard", "Prueba");
    await page.click("#emergencyCard [data-emergency-open]");
    await waitText(".emergency-dialog", "Ejemplo");
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("[data-save-card]")]);
    const card = fs.readFileSync(await download.path(), "utf8");
    assert.match(card, /Ejemplo/);
    assert.match(card, /12345/);
    assert.match(card, /Copia del/);
    console.log("OK · ficha de emergencia independiente descargada sin conexión");
    await page.click("[data-first-aid]");
    await waitText("#faCalls", "12345");
    await waitText("#faFacts", "12 kg");
    await page.click(".fa-vital [data-fa-open] >> nth=0");
    await page.waitForSelector("dialog[open] .fa-guide-body");
    await page.keyboard.press("Escape");
    await page.click("#firstAidSources summary");
    await page.click("[data-manual-source]");
    assert.match(await page.getAttribute("#viewerContent iframe", "src"), /^blob:/);
    await page.click("#closeViewer");
    await page.click("#backButton");
    await page.click('#moduleGrid [data-module="walks"]');
    await page.click('[data-file="photo"]');
    await page.waitForFunction(() => document.querySelector("#viewerContent img")?.naturalWidth > 0);
    await page.click("#closeViewer");
    console.log("OK · reapertura sin red, ficha, teléfono, datos, guía, PDF local y foto");
    await page.click("#backButton");
    await page.click('#moduleGrid [data-module="vitals"]');
    await page.fill('#dynamicFields [name="weight"]', "14");
    await page.click('#recordForm [type="submit"]');
    await page.waitForSelector(".pill-pending");
    assert.equal((await stored("pendingIds")).length, 1);
    await page.reload();
    await ready();
    await waitText("#copyDetail", "4 registros");
    await waitText("#copyDetail", "1 por enviar");
    assert.equal(totalPosts, 0);
    await airplane(false);
    await waitText("#copyDetail", "Sincronizado");
    assert.equal(totalPosts, 1);
    assert.equal(records.at(-1).data.weight, "14");
    assert.deepEqual(await stored("pendingIds"), []);
    console.log("OK · alta sin red persistida, envío automático sin duplicados");

    const before = staticRequests;
    hang = true;
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitText("#emergencyCard", "Prueba", 2500);
    await ready();
    assert.equal(staticRequests, before);
    hang = false;
    console.log("OK · PC sin responder con Wi-Fi activo, sin esperar la API ni descargar la interfaz");

    await page.evaluate(async () => {
      const { getLocal, putLocal } = await import("./js/storage.js");
      await putLocal("records", (await getLocal("records")).filter(r => r.type !== "profile"));
      await putLocal("syncRev", 4);
    });
    await page.reload();
    await waitText("#emergencyCard", "Prueba");
    await ready();
    assert.equal(totalPosts, 1);
    console.log("OK · reparación de copia parcial con revisión al día");
    await page.evaluate(async () => {
      const { getLocal, putLocal } = await import("./js/storage.js");
      const { saveRecord } = await import("./js/state.js");
      const item = await getLocal("file:photo");
      await putLocal("file:new", { ...item, id: "new" });
      await saveRecord({ id: "otro", type: "walks", data: { date: "2026-11-12", attachments: [{ id: "new", name: item.name, mime: item.mime }] } });
    });
    await page.click("#syncButton");
    await waitText("#copyDetail", "Sincronización incompleta");
    assert.deepEqual(await stored("pendingIds"), ["otro"]);
    assert.equal(totalPosts, 1);
    rejectUpload = false;
    await page.click("#syncButton");
    await waitText("#copyDetail", "Sincronizado");
    assert.deepEqual(await stored("pendingIds"), []);
    assert.equal(totalPosts, 2);
    assert.ok(await stored("file:new"));
    console.log("OK · fallo de subida conserva la foto y su pendiente hasta reintentar");
    await airplane(true);
    const failed = await page.evaluate(async () => {
      const { saveRecord, findRecord, state } = await import("./js/state.js");
      const { getLocal } = await import("./js/storage.js");
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(data, key) {
        if (key === "pendingIds") throw new DOMException("Lleno", "QuotaExceededError");
        return original.call(this, data, key);
      };
      try {
        await saveRecord({ id: "no-cabe", type: "vitals", data: { weight: "10" } });
        return false;
      } catch {
        return !findRecord("no-cabe") && !state.pending.has("no-cabe") &&
          !(await getLocal("records")).some(r => r.id === "no-cabe");
      } finally {
        IDBObjectStore.prototype.put = original;
      }
    });
    assert.equal(failed, true);
    await waitText("#copyDetail", "No se pudo leer o guardar");
    console.log("OK · un fallo al escribir los pendientes anula toda la operación y se avisa");
    await page.evaluate(async () => {
      const { delLocal } = await import("./js/storage.js");
      await delLocal("manualpdf:Unidad de prueba.pdf");
    });
    await page.reload();
    await waitText("#copyDetail", "0/1 PDF");
    await waitText("#copyTitle", "Copia local incompleta");
    await waitText("#emergencyCard", "Prueba");
    console.log("OK · pérdida de un PDF detectada en modo avión, la ficha sigue disponible");
    assert.deepEqual(errors, []);
  } catch (error) {
    if (page && !page.isClosed()) {
      console.log(await page.evaluate(async file => {
        const { ensureFile } = await import("./js/files.js");
        try {
          const item = await ensureFile(file);
          return { bytes: item.blob.size };
        } catch (e) {
          return { name: e?.name, message: e?.message, stack: e?.stack, error: String(e) };
        }
      }, photo).catch(error => error.message));
      console.log(await page.evaluate(() => ({
        copy: document.querySelector("#localCopy")?.innerText, error: document.querySelector("#recordError")?.textContent,
        sw: !!navigator.serviceWorker?.controller, online: navigator.onLine, secure: window.isSecureContext,
      })).catch(() => null));
    }
    throw error;
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  server.close();
  server.closeAllConnections();
});
