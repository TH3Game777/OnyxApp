"use strict";
// Avisos de salud calculados en el PC (misma lógica que js/views/alerts.js) para las notificaciones push.
const { liveRecords } = require("./db");

const DOSE_WARNING_DAYS = 7;
const EXPIRY_WARNING_DAYS = 30;

function daysUntil(isoDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(isoDate + "T00:00:00") - today) / 86400000);
}

function formatDate(value) {
  const d = new Date(value + "T12:00:00");
  return Number.isNaN(d.getTime())
    ? value
    : new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

const dueText = (days, verb) =>
  days < 0
    ? `${verb === "Vence" ? "Vencida" : "Atrasada"} hace ${Math.abs(days)} día(s)`
    : days === 0
      ? `${verb} hoy`
      : days === 1
        ? `${verb} mañana`
        : `${verb} en ${days} días`;

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

function upcomingDoses(type, nameKey, label) {
  const all = liveRecords(type);
  return all
    .filter(r => r.data.next)
    .filter(r => !all.some(o => o.id !== r.id && sameName(o.data[nameKey], r.data[nameKey]) && String(o.data.date || "") >= r.data.next))
    .map(r => ({ r, days: daysUntil(r.data.next) }))
    .filter(x => Number.isFinite(x.days) && x.days <= DOSE_WARNING_DAYS)
    .map(({ r, days }) => ({
      key: `${type}:${r.id}:${r.data.next}`,
      kind: "dose",
      title: `${label}: ${r.data[nameKey] || r.data.kind || "sin nombre"}`,
      detail: `${dueText(days, "Toca")} · ${formatDate(r.data.next)}`,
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
          kind: "expiry",
          title: `Medicina: ${name}`,
          detail: `${dueText(days, "Vence")} · ${formatDate(r.data.expiry)}`,
          urgent: days <= 0,
          module: "medicine",
          days,
        });
      }
    }
    if (r.data.stock !== undefined && r.data.stock !== "" && Number(r.data.stock) <= 0) {
      alerts.push({ key: `medicine-stock:${r.id}`, kind: "stock", title: `Medicina: ${name}`, detail: "Sin existencias en el botiquín", urgent: false, module: "medicine", days: 999 });
    }
  }
  return alerts;
}

function healthAlerts() {
  return [
    ...upcomingDoses("vaccines", "vaccine", "Vacuna"),
    ...upcomingDoses("parasites", "product", "Desparasitación"),
    ...medicineAlerts(),
  ].sort((a, b) => a.days - b.days);
}

module.exports = { healthAlerts };
