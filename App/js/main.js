// Punto de entrada de OnyxApp.
import { $, autoGrow } from "./util.js";
import { api } from "./api.js";
import { state, events, updateJournal } from "./state.js";
import { sync, onSyncStatus } from "./sync.js";
import { initOffline, checkShell, checkFiles } from "./offline.js";
import { toast } from "./ui.js";
import { initViewer } from "./views/viewer.js";
import { setModule } from "./views/records.js";
import { initNavigation, setDashboard, renderDashboard } from "./views/dashboard.js";
import { initRecords, renderRecords } from "./views/records.js";
import { initFood, renderFavorites } from "./views/food.js";
import { initVaccines, renderVaccineCarnet } from "./views/vaccines.js";
import { initTricks, renderTrickGuides } from "./views/tricks.js";
import { renderVitalsPanel, initVitals } from "./views/vitals.js";
import { initAlerts } from "./views/alerts.js";
import { initProfile, renderProfile } from "./views/profile.js";
import { initSearch } from "./views/search.js";
import { initHome } from "./views/home.js";
import { initInsights } from "./views/insights.js";
import { initReport, renderReport } from "./views/report.js";
import { initFirstAid, refreshFirstAid } from "./views/firstAid.js";
import { initSettings, renderSettings } from "./views/settings.js";

/** Vuelve a dibujar la vista abierta cuando llegan datos nuevos. */
function refreshView() {
  const current = state.currentModule;
  if (current === "settings") return renderSettings();
  if (current === "profile") return renderProfile({ preserveEdits: true });
  if (current === "report") return renderReport();
  if (!current) return renderDashboard();
  if (current === "firstAid") refreshFirstAid();
  renderRecords();
  renderDashboard();
  if (current === "food") renderFavorites();
  if (current === "vaccines") renderVaccineCarnet();
  if (current === "tricks") renderTrickGuides();
  if (current === "vitals") renderVitalsPanel();
}

/** Paseos guardados por la primera versión de la app (localStorage). Se migran una sola vez. */
async function importLegacyWalks() {
  try {
    if (localStorage.getItem("onix-journal-legacy-migrated")) return;
    const old = JSON.parse(localStorage.getItem("onix-journal-walks-v1") || "[]");
    if (Array.isArray(old) && old.length) {
      await updateJournal(journal => {
        const existing = new Set(journal.records.map(r => r.id));
        old.forEach((w, i) => {
          const id = String(w.id || `legacy-${i}-${w.date || "sin-fecha"}`).replace(/[^\w-]/g, "-").slice(0, 100);
          if (existing.has(id)) return;
          existing.add(id);
          journal.records.push({
            id,
            type: "walks",
            updatedAt: Date.now(),
            deletedAt: null,
            data: { title: w.walkType || "Paseo", date: w.date, time: w.startTime, duration: w.duration, distance: w.distance, floors: w.floors, kind: w.walkType, notes: [w.trainingGoal, w.trainingTime].filter(Boolean).join(" · ") || undefined },
          });
          journal.pending.add(id);
        });
      });
    }
    localStorage.setItem("onix-journal-legacy-migrated", "1");
  } catch {}
}

async function boot() {
  initViewer();
  initNavigation();
  initRecords();
  initFood();
  initVaccines();
  initAlerts();
  initVitals();
  initProfile();
  initSearch();
  initHome();
  initInsights();
  // Observaciones y notas: el cuadro crece a medida que se escribe.
  document.addEventListener("input", e => autoGrow(e.target));
  document.addEventListener("focusin", e => autoGrow(e.target));
  // Campos numéricos: solo cifras y un separador decimal (coma o punto).
  document.addEventListener("input", e => {
    if (!e.target.matches?.("[data-num]")) return;
    const clean = e.target.value.replace(/[^\d.,]/g, "");
    if (clean !== e.target.value) e.target.value = clean;
  });
  initReport();
  initTricks();
  initFirstAid();
  initSettings();
  initOffline();

  // Ni la ficha, ni el menú, ni los formularios esperan a la red.
  await updateJournal().catch(() => {}); // el aviso de almacenamiento queda visible
  await importLegacyWalks();
  if (state.currentModule) refreshView();
  else setDashboard();

  onSyncStatus(status => {
    if (status === "syncing" || status === "copying") return;
    renderRecords(); // actualiza las marcas "Sin sincronizar"
    if (state.currentModule === "firstAid") refreshFirstAid();
  });
  events.addEventListener("changed", refreshView);
  function reconnect() {
    checkShell();
    if (navigator.onLine) {
      api("/api/status", { timeout: 5000 }).then(settings => {
        state.settings = settings;
        if (!state.currentModule) renderDashboard();
      }).catch(() => {});
    }
    return sync({ full: true });
  }
  window.addEventListener("online", reconnect);
  window.addEventListener("pageshow", e => { if (e.persisted) reconnect(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reconnect(); });
  // El PC puede volver sin que cambie la conexión Wi-Fi del teléfono.
  setInterval(() => {
    if (!document.hidden && navigator.onLine) void sync({ periodic: true });
  }, 60000);
  $("#syncButton").addEventListener("click", async () => {
    void checkFiles(true);
    const ok = await reconnect();
    toast(ok ? "Diario sincronizado" : "Sincronización pendiente. Revisa el estado de la copia local.");
  });

  // Al tocar una notificación se abre el módulo correspondiente (?modulo=vaccines…).
  const fromNotification = new URLSearchParams(location.search).get("modulo");
  if (fromNotification) {
    history.replaceState(null, "", location.pathname);
    setModule(fromNotification);
  }
  navigator.serviceWorker?.addEventListener("message", e => {
    if (e.data?.type === "open-module" && e.data.module) setModule(e.data.module);
  });

  void reconnect();
}

boot().catch(error => {
  console.error(error);
  toast("No se pudo abrir el diario completo. Vuelve a abrir la app sin borrar sus datos.", null, 10000);
});
