// Avisos de salud en Inicio: vacunas y desparasitación próximas, medicinas por vencer o agotadas.
import { $, esc, formatDate } from "../util.js";
import { getLocal, putLocal } from "../storage.js";
import { liveRecords, state } from "../state.js";
import { setModule } from "./records.js";
import { pushSupported, enablePush } from "./push.js";
import { toast } from "../ui.js";

const DOSE_WARNING_DAYS = 7;
const EXPIRY_WARNING_DAYS = 30;

function daysUntil(isoDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(isoDate + "T00:00:00") - today) / 86400000);
}

const dueText = (days, verb = "Vence") =>
  days < 0
    ? `${verb === "Vence" ? "Vencida" : "Atrasada"} hace ${Math.abs(days)} día(s)`
    : days === 0
      ? `${verb} hoy`
      : days === 1
        ? `${verb} mañana`
        : `${verb} en ${days} días`;

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/** Próximas dosis (vacunas o desparasitación) que no tienen ya una aplicación posterior registrada. */
function upcomingDoses(type, nameKey, label) {
  const all = liveRecords(type);
  return all
    .filter(r => r.data.next)
    .filter(r => !all.some(o => o.id !== r.id && sameName(o.data[nameKey], r.data[nameKey]) && String(o.data.date || "") >= r.data.next))
    .map(r => ({ record: r, days: daysUntil(r.data.next) }))
    .filter(x => Number.isFinite(x.days) && x.days <= DOSE_WARNING_DAYS)
    .map(({ record, days }) => ({
      key: `${type}:${record.id}:${record.data.next}`,
      title: `${label}: ${record.data[nameKey] || record.data.kind || "sin nombre"}`,
      detail: `${dueText(days, "Toca")} · ${formatDate(record.data.next)}`,
      urgent: days <= 2,
      module: type,
      days,
    }));
}

function medicineAlerts() {
  const alerts = [];
  for (const r of liveRecords("medicine")) {
    const name = r.data.medicine || "Medicamento";
    if (r.data.expiry) {
      const days = daysUntil(r.data.expiry);
      if (Number.isFinite(days) && days <= EXPIRY_WARNING_DAYS) {
        alerts.push({
          key: `medicine:${r.id}:${r.data.expiry}`,
          title: `Medicina: ${name}`,
          detail: `${dueText(days)} · ${formatDate(r.data.expiry)}`,
          urgent: days <= 0,
          module: "medicine",
          days,
        });
      }
    }
    if (r.data.stock !== undefined && r.data.stock !== "" && Number(r.data.stock) <= 0) {
      alerts.push({ key: `medicine-stock:${r.id}`, title: `Medicina: ${name}`, detail: "Sin existencias en el botiquín", urgent: false, module: "medicine", days: 999 });
    }
  }
  return alerts;
}

export function healthAlerts() {
  return [
    ...upcomingDoses("vaccines", "vaccine", "Vacuna"),
    ...upcomingDoses("parasites", "product", "Desparasitación"),
    ...medicineAlerts(),
  ].sort((a, b) => a.days - b.days);
}

const canNotify = () => "Notification" in window && window.isSecureContext;

export async function checkHealthAlerts() {
  const panel = $("#vaccineReminderPanel");
  if (!panel) return;
  const alerts = healthAlerts();
  panel.hidden = !alerts.length || !!state.currentModule; // solo en Inicio: en los módulos (y en una emergencia) no estorba
  $("#vaccineReminderList").innerHTML = alerts
    .map(
      a =>
        `<button type="button" class="vaccine-reminder-item ${a.urgent ? "soon" : ""}" data-alert-module="${a.module}"><strong>${esc(
          a.title
        )}</strong><small>${esc(a.detail)}</small></button>`
    )
    .join("");
  $("#enableVaccineNotifications").hidden = !alerts.length || !canNotify() || Notification.permission === "granted";
  if (!canNotify() || Notification.permission !== "granted") return;
  if (await getLocal("push-enabled", false)) return; // ya avisa el PC por push; evita avisos duplicados
  for (const a of alerts) {
    const marker = "alert-notified:" + a.key;
    if (await getLocal(marker, false)) continue;
    try {
      new Notification("OnyxApp · " + a.title, { body: a.detail });
      await putLocal(marker, true);
    } catch {}
  }
}

export function initAlerts() {
  $("#vaccineReminderPanel h2").textContent = "Avisos de salud";
  $("#vaccineReminderPanel .vaccine-reminder-actions span").textContent =
    "Vacunas y desparasitación avisan una semana antes; las medicinas, un mes antes de vencer.";
  $("#vaccineReminderList").addEventListener("click", e => {
    const item = e.target.closest("[data-alert-module]");
    if (!item) return;
    setModule(item.dataset.alertModule);
  });
  $("#enableVaccineNotifications").addEventListener("click", async () => {
    if (pushSupported()) {
      try {
        await enablePush();
        $("#enableVaccineNotifications").textContent = "Notificaciones activadas";
        $("#enableVaccineNotifications").hidden = true;
      } catch (err) {
        toast(err.message);
      }
      return;
    }
    if (!("Notification" in window)) return;
    const permission = await Notification.requestPermission();
    $("#enableVaccineNotifications").textContent = permission === "granted" ? "Notificaciones activadas" : "No se activaron";
    checkHealthAlerts();
  });
  window.addEventListener("focus", checkHealthAlerts);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkHealthAlerts();
  });
  setInterval(checkHealthAlerts, 60 * 60 * 1000);
}
