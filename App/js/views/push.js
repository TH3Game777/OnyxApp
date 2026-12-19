// Notificaciones push: el PC avisa al iPhone de vacunas, desparasitación y medicinas aunque la app esté cerrada.
// En iPhone solo funciona con la app agregada a la pantalla de inicio y abierta desde la dirección de Tailscale (HTTPS).
import { $ } from "../util.js";
import { api, postJson } from "../api.js";
import { putLocal } from "../storage.js";
import { toast } from "../ui.js";

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const pushSupported = () => window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function keyBytes(base64url) {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

function deviceLabel() {
  if (/iPhone/.test(navigator.userAgent)) return "iPhone";
  if (isIos()) return "iPad";
  if (/Android/.test(navigator.userAgent)) return "Android";
  return "Navegador del PC";
}

/** Pide permiso y registra este dispositivo en el PC. Debe llamarse desde un toque del usuario. */
export async function enablePush() {
  if (!pushSupported()) throw new Error(unsupportedReason());
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("No diste permiso. Puedes activarlo en Ajustes del iPhone → Notificaciones → OnyxApp.");
  const { publicKey } = await api("/api/push/key");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // Si el PC cambió de clave, la suscripción vieja ya no sirve.
  if (sub && sub.options?.applicationServerKey) {
    const old = new Uint8Array(sub.options.applicationServerKey);
    const now = keyBytes(publicKey);
    if (old.length !== now.length || old.some((b, i) => b !== now[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await postJson("/api/push/subscribe", { subscription: sub.toJSON(), label: deviceLabel() });
  await putLocal("push-enabled", true);
  return sub;
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (sub) {
    await postJson("/api/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe();
  }
  await putLocal("push-enabled", false);
}

function unsupportedReason() {
  if (!window.isSecureContext) return "Abre OnyxApp desde la dirección de Tailscale (https://…ts.net:8443) para poder activar los avisos.";
  if (isIos() && !isStandalone())
    return "En el iPhone primero agrega OnyxApp a la pantalla de inicio (Compartir → Agregar a inicio) y ábrela desde ese ícono.";
  return "Este navegador no admite notificaciones push.";
}

export async function renderPushCard() {
  const status = $("#pushStatus");
  if (!status) return;
  const on = $("#pushEnable"), test = $("#pushTest"), off = $("#pushDisable");
  if (!pushSupported()) {
    status.textContent = unsupportedReason();
    on.hidden = test.hidden = off.hidden = true;
    return;
  }
  let sub = null, info = {};
  try {
    sub = await currentSubscription();
    info = await api("/api/push/key" + (sub ? "?endpoint=" + encodeURIComponent(sub.endpoint) : ""));
  } catch {
    status.textContent = "No se pudo consultar el PC. Revisa que OnyxApp esté abierto allí.";
    return;
  }
  const active = Boolean(sub && info.subscribed && Notification.permission === "granted");
  status.textContent = active
    ? `Activadas en este dispositivo. El PC te avisará aunque OnyxApp esté cerrada${info.devices > 1 ? ` (${info.devices} dispositivos registrados)` : ""}.`
    : Notification.permission === "denied"
      ? "Las notificaciones están bloqueadas. Actívalas en Ajustes del iPhone → Notificaciones → OnyxApp y vuelve aquí."
      : "Recibe en el iPhone los avisos de vacunas, desparasitación y medicinas, aunque la app esté cerrada.";
  on.hidden = active || Notification.permission === "denied";
  test.hidden = off.hidden = !active;
}

export function initPush() {
  if (!$("#pushEnable")) return;
  $("#pushEnable").addEventListener("click", async () => {
    const button = $("#pushEnable");
    button.disabled = true;
    try {
      await enablePush();
      toast("Notificaciones activadas");
    } catch (err) {
      toast(err.message);
    } finally {
      button.disabled = false;
      renderPushCard();
    }
  });
  $("#pushTest").addEventListener("click", async () => {
    try {
      const sub = await currentSubscription();
      await postJson("/api/push/test", { endpoint: sub?.endpoint || "" });
      toast("Aviso de prueba enviado; debería llegar en unos segundos.");
    } catch (err) {
      toast(err.message);
    }
  });
  $("#pushDisable").addEventListener("click", async () => {
    await disablePush().catch(() => {});
    toast("Notificaciones desactivadas en este dispositivo");
    renderPushCard();
  });
}
