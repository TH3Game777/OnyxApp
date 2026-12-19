// Verificación integral con navegador limpio, servidor local, SQLite y archivos ficticios.
"use strict";
const assert = require("node:assert/strict");
const { fork, execFileSync } = require("node:child_process");
const { randomUUID, createHash } = require("node:crypto");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { DatabaseSync } = require("node:sqlite");
const { chromium } = require("playwright");
const pub = path.resolve(__dirname, "..");
const root = path.join(pub, "App");
const privateRoot = path.resolve(pub, "..", "Privado", "Ensayos");
const profile = () => randomUUID();
const locationFor = id => path.join(privateRoot, id, "Instalación");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const childEnv = { ...process.env, ONIX_PORT: "1", ONIX_HTTPS_PORT: "1", QUIPU_PORT: "1" };
let child, target, browser;
const local = http.createServer((req, res) => {
  if (!target) return res.writeHead(503).end();
  const out = http.request(target + req.url, { method: req.method, headers: req.headers }, response => {
    res.writeHead(response.statusCode, response.headers);
    response.pipe(res);
  });
  out.on("error", () => res.destroy());
  req.pipe(out);
});
async function start(id, directory = root) {
  child = fork(path.join(directory, "serve.js"), ["--ensayo=" + id], { cwd: directory, env: childEnv });
  const [info] = await Promise.race([
    once(child, "message", { signal: AbortSignal.timeout(15000) }),
    once(child, "exit").then(([code]) => { throw new Error("El servidor terminó antes del arranque ("+code+")"); }),
  ]);
  assert.equal(info.root, directory);
  assert.equal(info.install, locationFor(id));
  assert.equal(info.profile, id);
  assert.match(info.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  target = info.url;
  console.log(JSON.stringify(info));
}
async function stop() {
  target = null;
  if (!child?.connected) return;
  const end = once(child, "exit", { signal: AbortSignal.timeout(12000) });
  child.disconnect();
  const [code] = await end;
  assert.equal(code, 0);
}
async function query(p, opt = {}) {
  const res = await fetch(target + p, opt);
  assert.equal(res.status, 200, p);
  return res.json();
}
const sync = records => query("/api/sync", {method: "POST", body: JSON.stringify({records})});
function verifySnapshot(folder, photo, pdf, wanted) {
  const db = new DatabaseSync(path.join(folder, "Base", "onix.sqlite"), {readOnly:true});
  try {
    assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    assert.equal(db.prepare("SELECT count(*) AS n FROM records").get().n, wanted);
    const refs = db.prepare("SELECT json_extract(payload,'$.attachments[0].id') AS ref FROM records WHERE id='salida'").get();
    assert.equal(refs.ref, "foto");
    const row = db.prepare("SELECT * FROM attachments WHERE id=?").get(refs.ref);
    assert.equal(row.size, photo.length);
    assert.equal(hash(fs.readFileSync(path.join(folder,"Adjuntos",row.id))),hash(photo));
    assert.equal(hash(fs.readFileSync(path.join(folder,"Biblioteca primeros auxilios","Guia.pdf"))),hash(pdf));
  } finally { db.close(); }
}
function snapshot(id) {
  const folder = locationFor(id);
  const backup = path.join(folder, "Respaldos");
  execFileSync(process.execPath, ["-e", 'require("./server/backups").runDailyBackup();require("./server/db").db.close()', "--", "--ensayo="+id], { cwd: root, env: childEnv });
  const files = fs.readdirSync(backup).filter(n => n.endsWith(".sqlite"));
  assert.equal(files.length,1);
  return {backup, base:path.join(backup, files[0])};
}
function restore({backup,base}, id) {
  const dir = path.join(locationFor(id), "Datos");
  assert.ok(!fs.existsSync(locationFor(id)));
  fs.mkdirSync(path.join(dir,"Base"),{recursive:true});
  fs.copyFileSync(base, path.join(dir,"Base","onix.sqlite"),fs.constants.COPYFILE_EXCL);
  fs.cpSync(path.join(backup,"attachments"), path.join(dir,"Adjuntos"),{recursive:true});
  fs.cpSync(path.join(backup,"first-aid"), path.join(dir,"Biblioteca primeros auxilios"),{recursive:true});
  return dir;
}
async function test() {
  const first = profile(), recovered = profile(), returned = profile();
  const photo = fs.readFileSync(path.join(root, "onyxapp-favicon-32.png"));
  const source = path.join(locationFor(first), "Datos");
  assert.ok(!fs.existsSync(locationFor(first)));
  await start(first);
  const status = await query("/api/status");
  assert.ok(status.isolated && !status.httpsConfigured && !status.garminConfigured && !status.remoteUrl);
  for (const route of ["/api/push/key", "/api/garmin/check", "/api/settings/garmin-key", "/api/integrations/tezcatl/huevo"]) {
    assert.equal((await fetch(target + route,{method: route.includes("push") ? "GET" : "POST"})).status,503);
  }
  assert.deepEqual((await query("/api/sync")).records,[]);
  assert.equal((await fetch(target+"/server/paths.js")).status,404);
  assert.equal((await fetch(target+"/api/attachments/foto")).status,404);
  assert.equal((await fetch(target+"/api/attachments/foto",{method:"PUT",body:photo,headers:{"Content-Type":"text/plain"}})).status,400);
  console.log("OK · servidor aislado, integraciones bloqueadas y adjunto inválido rechazado");
  browser = await chromium.launch({headless:true,channel:process.env.ONYX_CHROMIUM || "chrome"});
  const context = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  await page.setContent("<p>Guía ficticia de prueba</p>");
  const pdf = await page.pdf({format:"A5"});
  fs.writeFileSync(path.join(source, "Biblioteca primeros auxilios", "Guia.pdf"), pdf, {flag:"wx"});
  const file = {id:"foto", name:"foto.png", mime:"image/png", size:photo.length};
  const rows = [
    {id:"onix-profile",type:"profile",updatedAt:1,data:{name:"Prueba",allergies:"Ejemplo"}},
    {id:"salida",type:"walks",updatedAt:2,data:{date:"2026-11-11",time:"09:00",title:"Prueba",attachments:[file]}}
  ];
  await query("/api/attachments/foto",{method:"PUT",body:photo,headers:{"Content-Type":file.mime,"x-file-name":file.name}});
  assert.deepEqual((await sync(rows)).accepted,["onix-profile","salida"]);
  const rev = (await query("/api/sync")).rev;
  await sync(rows);
  assert.equal((await query("/api/sync")).rev,rev);
  await stop();
  verifySnapshot(source,photo,pdf,2);
  const cut = snapshot(first);
  console.log("OK · SQLite íntegra, vínculo de la foto, PDF independiente y reintento sin duplicados");
  await start(first);
  assert.equal((await query("/api/sync")).records.length,2);
  local.listen(0,"127.0.0.1");
  await once(local,"listening");
  const url = "http://127.0.0.1:" + local.address().port + "/";
  const wait = text => page.waitForFunction(t=>document.querySelector("#localCopy")?.innerText.includes(t),text);
  const pending = ()=>page.evaluate(async()=>(await import("./js/storage.js")).getLocal("pendingIds"));
  await page.goto(url);
  await wait("Listo para modo avión");
  await wait("1/1 adjuntos");
  await wait("1/1 PDF");
  await page.click('#moduleGrid [data-module="boarding"]');
  for(const name of ["contact","phone","address","driver","driverPhone"]) {
    assert.equal(await page.inputValue('#dynamicFields [name="'+name+'"]'), "");
  }
  await page.click("#backButton");
  console.log("OK · reinicio, guardería sin contactos precargados y primera copia local");
  await context.setOffline(true);
  await stop();
  await page.click('#moduleGrid [data-module="vitals"]');
  await page.fill('#dynamicFields [name="weight"]', "14");
  await page.click('#recordForm [type="submit"]');
  await page.waitForSelector(".pill-pending");
  await page.reload();
  await wait("1 por enviar");
  const ids = await pending();
  assert.equal(ids.length,1);
  await page.click('#moduleGrid [data-module="walks"]');
  await page.click('[data-file="foto"]');
  await page.waitForFunction(()=>document.querySelector("#viewerContent img")?.naturalWidth>0);
  await page.click("#closeViewer");
  await page.click("#backButton");
  console.log("OK · tras el respaldo, alta sin red conservada al reabrir y foto legible");
  const restored=restore(cut,recovered);
  verifySnapshot(restored,photo,pdf,2);
  await start(recovered);
  for(const [suffix,bytes] of [["/api/attachments/foto",photo],["/api/first-aid-library/file?name=Guia.pdf",pdf]]) {
    const r=await fetch(target+suffix);
    assert.equal(r.status,200);
    assert.equal(hash(Buffer.from(await r.arrayBuffer())),hash(bytes));
  }
  await context.setOffline(false);
  await wait("Sincronizado");
  assert.deepEqual(await pending(),[]);
  const after=await query("/api/sync");
  assert.equal(after.records.length,3);
  assert.equal(after.records.filter(r=>r.id===ids[0] && r.type==="vitals" && Number(r.data.weight)===14).length,1);
  await sync(after.records);
  assert.equal((await query("/api/sync")).rev,after.rev);
  assert.deepEqual(errors,[]);
  await browser.close();
  browser=null;
  await stop();
  verifySnapshot(restored,photo,pdf,3);
  console.log("OK · recuperación conjunta con la misma dirección del navegador y recepción del pendiente una vez");
  const rollback=restore(snapshot(recovered), returned);
  verifySnapshot(rollback,photo,pdf,3);
  await start(returned);
  const last=await query("/api/sync");
  assert.deepEqual(last,after);
  await stop();
  console.log("OK · retorno a un tercer perfil limpio conservando el cambio posterior, la foto y el PDF");
}
test().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
  if (browser) await browser.close();
  local.close();
  local.closeAllConnections();
  await stop();
});
