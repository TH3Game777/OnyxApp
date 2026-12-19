// Comprobar por separado la app instalada, el diario y los archivos legibles.
import { $ } from "./util.js";
import { PROFILE_ID } from "./config.js";
import { events, state, findRecord } from "./state.js";
import { inspectFiles } from "./files.js";
import { onSyncStatus } from "./sync.js";
import { toast } from "./ui.js";

let shell = null, files = null, storageFailed = false, status = "local";
let checkNumber = 0;
let installing = false;

function render() {
  const count = state.records.filter(r => !r.deletedAt).length;
  const profile = findRecord(PROFILE_ID);
  const issues = [];
  if (storageFailed) issues.push("No se pudo leer o guardar el diario local. Reabre la app sin borrar los datos.");
  if (shell === false) issues.push("Falta guardar la app. Ábrela desde su dirección HTTPS con conexión.");
  if (!state.lastPull) issues.push("Falta recibir la copia completa del PC en esta instalación.");
  if (!profile || profile.deletedAt) issues.push("Falta la ficha de tu perro.");
  if (files && (!files.manuals || files.saved !== files.total || files.pdf !== files.manuals)) {
    issues.push("Faltan archivos. Mantén la app abierta con conexión al PC.");
  }
  if (status === "quota") issues.push("Falta espacio en el dispositivo.");
  const checking = shell === null || !files;
  const ready = !issues.length && !checking;
  const title = ready ? "Listo para modo avión" : checking && !storageFailed ? "Comprobando la copia local…" : "Copia local incompleta";
  const details = [`${count} registros`];
  if (files) details.push(`${files.saved}/${files.total} adjuntos`, files.manuals ? `${files.pdf}/${files.manuals} PDF del curso` : "Sin índice del curso");
  if (state.lastPull) {
    const date = new Date(state.lastPull).toLocaleString("es-CO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    details.push("Última lectura del PC el " + date);
  }
  if (state.pending.size) details.push(`${state.pending.size} por enviar`);
  const label = {
    local: "En el dispositivo", syncing: "Sincronizando…", copying: "Guardando archivos…", offline: "Sin red", error: "Sin comunicación con el PC",
    partial: "Sincronización incompleta", quota: "Espacio insuficiente", ok: state.pending.size ? "Pendiente de envío" : "Sincronizado",
  }[status];
  details.push(label);
  if ($("#localCopy")) {
    $("#localCopy").dataset.state = ready ? "ready" : "pending";
    $("#copyTitle").textContent = title;
    $("#copyDetail").textContent = [details.join(" · "), ...issues].join(" ");
  }
  const badge = $("#faOffline");
  if (badge) {
    badge.className = "fa-offline " + (ready ? "ready" : "pending");
    badge.textContent = ready ? "✓ " + title : title + " " + issues.join(" ");
  }
  $("#sidebarSyncText").textContent = label + (state.pending.size ? ` · ${state.pending.size} por enviar` : "");
  $("#connectionBadge").classList.toggle("offline", status !== "ok");
  $("#connectionBadge span").textContent = label;
}

export async function checkFiles(recheck = false) {
  const n = ++checkNumber;
  try {
    const result = await inspectFiles(recheck);
    if (n !== checkNumber) return;
    files = result;
  } catch {
    if (n !== checkNumber) return;
    files = null;
    storageFailed = true;
  }
  render();
}

export function checkShell() {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) {
    if (navigator.onLine && !installing) installShell();
    shell = installing ? null : false;
    return render();
  }
  const channel = new MessageChannel();
  const finish = ready => {
    clearTimeout(timeout);
    channel.port1.close();
    if (worker !== navigator.serviceWorker.controller) return;
    shell = ready;
    render();
  };
  const timeout = setTimeout(() => finish(false), 6000);
  channel.port1.onmessage = e => finish(e.data?.ready === true);
  try {
    worker.postMessage({ type: "check-shell" }, [channel.port2]);
  } catch {
    finish(false);
  }
}

async function installShell() {
  if (!window.isSecureContext || !navigator.serviceWorker || installing || !navigator.onLine) return;
  installing = true;
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    if (!registration.active && registration.installing) {
      const worker = registration.installing;
      await new Promise(resolve => {
        const timer = setTimeout(resolve, 30000);
        worker.addEventListener("statechange", () => {
          if (worker.state === "activated" || worker.state === "redundant") {
            clearTimeout(timer);
            resolve();
          }
        });
      });
    }
  } catch {
    // Si falló una actualización, la versión activa sigue atendiendo las aperturas.
  } finally {
    installing = false;
    if (navigator.serviceWorker.controller) checkShell();
    else {
      shell = false;
      render();
    }
  }
}

export function initOffline() {
  events.addEventListener("storage-error", () => {
    storageFailed = true;
    render();
    toast("Error de almacenamiento. Comprueba el espacio y vuelve a intentarlo sin borrar datos.", null, 8000);
  });
  events.addEventListener("stored", () => {
    storageFailed = false;
    void checkFiles();
  });
  onSyncStatus(next => {
    status = next;
    render();
    if (next !== "syncing") void checkFiles();
    if (shell === false && (next === "ok" || next === "partial")) checkShell();
  });
  window.addEventListener("offline", () => {
    status = "offline";
    render();
    void checkFiles();
  });
  navigator.storage?.persist?.().catch(() => {});
  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.addEventListener("controllerchange", checkShell);
    void installShell();
  }
  checkShell();
}
