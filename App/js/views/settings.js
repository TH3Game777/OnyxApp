// Ajustes: acceso fuera de casa, notificaciones push, clave de Garmin y respaldo/restauración.
// La app es para un usuario de la red de casa y no solicita PIN.
import { $ } from "../util.js";
import { state } from "../state.js";
import { api, postJson } from "../api.js";
import { sync } from "../sync.js";
import { confirmDialog, toast } from "../ui.js";
import { exportBackup, importBackup } from "../backup.js";
import { updateNav, renderDashboard } from "./dashboard.js";
import { initPush, renderPushCard } from "./push.js";

export function goSettings() {
  state.currentModule = "settings";
  document.getElementById("vaccineReminderPanel").hidden = true;
  $("#dashboardView").hidden = true;
  $("#moduleView").hidden = true;
  $("#profileView").hidden = true;
  $("#reportView").hidden = true;
  $("#settingsView").hidden = false;
  updateNav("settings");
  renderSettings();
}

export async function renderSettings() {
  try {
    if (navigator.onLine) state.settings = await api("/api/status", { timeout: 5000 });
  } catch {}
  const s = state.settings;
  if (s?.isolated) {
    $("#garminKeyForm").hidden = true;
    for (const id of ["remoteStatus", "pushStatus", "garminSettingsStatus"]) {
      $("#" + id).textContent = "Desactivado en el ensayo local.";
    }
    return;
  }
  $("#garminSettingsStatus").textContent = s.garminConfigured
    ? "Clave personal guardada en el PC. Pulsa «Comprobar clave» para ver si Garmin la sigue aceptando."
    : "Configura la Personal API Key una sola vez desde el PC.";
  $("#garminSettingsStatus").dataset.configured = s.garminConfigured ? "1" : "0";

  const viaTailscale = location.hostname.endsWith(".ts.net");
  $("#remoteStatus").textContent = viaTailscale
    ? "Estás usando OnyxApp por Tailscale: funciona en casa y fuera de casa."
    : s.remoteUrl
      ? "Activado. Abre este enlace en el iPhone (con Tailscale encendido) y agrégalo a tu pantalla de inicio:"
      : "Aún no está activado. Sigue los pasos de abajo; solo se hace una vez.";
  $("#remoteLinkWrap").hidden = !s.remoteUrl || viaTailscale;
  if (s.remoteUrl) {
    $("#remoteLink").href = s.remoteUrl;
    $("#remoteLink").textContent = s.remoteUrl;
  }
  renderPushCard();

}

// Comprueba con Garmin que la clave guardada sigue activa (las Personal API Key vencen).
async function checkGarminKey() {
  const message = $("#garminKeyMessage");
  if (!state.settings?.garminConfigured) {
    message.textContent = "Aún no hay una clave guardada. Pega la Personal API Key y pulsa «Guardar clave en el PC».";
    return;
  }
  const button = $("#garminCheckButton");
  button.disabled = true;
  message.textContent = "Comprobando la clave con Garmin…";
  try {
    const r = await postJson("/api/garmin/check", {});
    const until = r.expiresAt ? new Date(r.expiresAt).toLocaleDateString("es-CO") : "";
    message.textContent =
      "La clave está activa" +
      (until ? " y el token vence el " + until : "") +
      "." +
      (r.daysLeft !== null && r.daysLeft <= 7
        ? " Quedan " + r.daysLeft + " días: crea una nueva en Garmin Connect antes de que venza."
        : "");
  } catch (err) {
    message.textContent = err.message;
  } finally {
    button.disabled = false;
  }
}

export function initSettings() {
  initPush();
  $("#garminKeyForm").addEventListener("submit", async e => {
    e.preventDefault();
    const message = $("#garminKeyMessage");
    try {
      await postJson("/api/settings/garmin-key", { key: $("#garminKeyInput").value });
      $("#garminKeyInput").value = "";
      message.textContent = "Clave guardada solo en este PC.";
      state.settings.garminConfigured = true;
      renderDashboard();
      checkGarminKey();
    } catch (err) {
      message.textContent = err.message;
    }
  });

  $("#garminCheckButton")?.addEventListener("click", checkGarminKey);

  $("#copyRemoteLink").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("#remoteLink").href);
      toast("Enlace copiado");
    } catch {
      toast("No se pudo copiar; mantén presionado el enlace para copiarlo.");
    }
  });

  $("#exportButton").addEventListener("click", async () => {
    const button = $("#exportButton");
    const message = $("#backupMessage");
    button.disabled = true;
    try {
      const result = await exportBackup((done, total) => (message.textContent = `Preparando archivos ${done} de ${total}…`));
      message.textContent =
        `Respaldo descargado: ${result.records} registros y ${result.files} archivos.` +
        (result.missing ? ` ${result.missing} archivo(s) no estaban en este dispositivo; haz el respaldo desde el PC para incluirlos todos.` : "");
    } catch (err) {
      message.textContent = "No se pudo crear el respaldo: " + err.message;
    } finally {
      button.disabled = false;
    }
  });

  $("#importInput").addEventListener("change", async e => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    const ok = await confirmDialog({
      title: "¿Restaurar este respaldo?",
      message: `Se unirá «${file.name}» con el diario actual. En cada registro se conserva la versión más reciente; no se borra nada.`,
      confirmLabel: "Restaurar",
      danger: false,
    });
    if (!ok) return;
    const message = $("#backupMessage");
    message.textContent = "Restaurando…";
    try {
      const r = await importBackup(file);
      message.textContent = `Listo: ${r.added} registros nuevos, ${r.updated} actualizados y ${r.filesAdded} archivos recuperados.`;
      renderDashboard();
      if (navigator.onLine) sync();
    } catch (err) {
      message.textContent = err.message;
    }
  });
}
