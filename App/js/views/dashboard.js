// Inicio, menú lateral y navegación entre vistas.
import { MODULES, MODULE_ORDER, ICONS } from "../config.js";
const ORDERED = [...MODULES].sort((a, b) => MODULE_ORDER.indexOf(a.id) - MODULE_ORDER.indexOf(b.id));
import { trickCount } from "./tricks.js";
import { $, esc } from "../util.js";
import { state, liveRecords } from "../state.js";
import { setModule } from "./records.js";
import { goSettings } from "./settings.js";
import { checkHealthAlerts } from "./alerts.js";
import { renderSummary } from "./summary.js";
import { renderEmergencyCard } from "./profile.js";
import { renderHome } from "./home.js";

export function moduleCount(m) {
  return m.id === "tricks" ? trickCount() : liveRecords(m.id).length;
}

export function updateNav(active) {
  $("#mainNav").innerHTML =
    `<button class="nav-item ${!active ? "active" : ""}" data-home-menu><span class="nav-icon">${ICONS.home}</span>Inicio</button>` +
    `<button class="nav-item ${active === "profile" ? "active" : ""}" data-profile-edit><span class="nav-icon">${ICONS.profile}</span>Ficha de tu perro</button>` +
    `<button class="nav-item ${active === "report" ? "active" : ""}" data-report-open><span class="nav-icon">${ICONS.report}</span>Informe veterinario</button>` +
    ORDERED.map(
      m =>
        `<button class="nav-item ${active === m.id ? "active" : ""}" data-module="${m.id}"><span class="nav-icon">${m.icon}</span>${esc(
          m.name
        )}<span class="nav-count">${moduleCount(m)}</span></button>`
    ).join("") +
    `<button class="nav-item ${active === "settings" ? "active" : ""}" data-settings><span class="nav-icon">${ICONS.settings}</span>Ajustes</button>`;
}

export function closeMobileNav() {
  $(".app-shell").classList.remove("nav-open");
  $("#mobileMenuButton").setAttribute("aria-expanded", "false");
  $("#mobileMenuButton").setAttribute("aria-label", "Abrir menú de navegación");
  $("#navBackdrop").hidden = true;
}

export function setDashboard() {
  closeMobileNav();
  state.currentModule = null;
  $("#dashboardView").hidden = false;
  $("#moduleView").hidden = true;
  $("#settingsView").hidden = true;
  $("#profileView").hidden = true;
  $("#reportView").hidden = true;
  updateNav("");
  renderDashboard();
}

export function renderDashboard() {
  $("#moduleGrid").innerHTML = ORDERED.map(m => {
    const n = moduleCount(m);
    const unit = m.id === "tricks" ? (n === 1 ? "guía" : "guías") : n === 1 ? "registro" : "registros";
    return `<button class="module-tile" data-module="${m.id}"><span class="tile-icon">${m.icon}</span><span><span class="tile-title">${esc(
      m.name
    )}</span><span class="tile-count">${n} ${unit}</span></span></button>`;
  }).join("");
  $("#garminStatus").textContent = state.settings.garminConfigured
    ? "Clave de Garmin configurada en el PC. Pega un enlace compartido desde Paseos."
    : "Configura la clave personal de Garmin desde Ajustes en este PC para importar enlaces compartidos.";
  if (!["settings", "profile", "report"].includes(state.currentModule)) updateNav(state.currentModule || "");
  checkHealthAlerts();
  renderSummary();
  renderEmergencyCard();
  renderHome();
}

export function initNavigation() {
  $("#mobileMenuButton").addEventListener("click", () => {
    const shell = $(".app-shell");
    if (shell.classList.contains("nav-open")) return closeMobileNav();
    shell.classList.add("nav-open");
    $("#navBackdrop").hidden = false;
    $("#mobileMenuButton").setAttribute("aria-expanded", "true");
    $("#mobileMenuButton").setAttribute("aria-label", "Cerrar menú de navegación");
  });
  $("#navBackdrop").addEventListener("click", closeMobileNav);
  $("#mainNav").addEventListener("click", e => {
    if (e.target.closest("[data-home-menu]")) return setDashboard();
    if (e.target.closest("[data-profile-edit], [data-report-open]")) return; // los manejan profile.js y report.js
    const b = e.target.closest("[data-module]");
    if (b) return setModule(b.dataset.module);
    if (e.target.closest("[data-settings]")) {
      goSettings();
      closeMobileNav();
    }
  });
  $("#moduleGrid").addEventListener("click", e => {
    const b = e.target.closest("[data-module]");
    if (b) setModule(b.dataset.module);
  });
  $("#backButton").addEventListener("click", setDashboard);
  document.querySelectorAll("[data-back]").forEach(b => b.addEventListener("click", setDashboard));
  document.querySelectorAll("[data-home]").forEach(b =>
    b.addEventListener("click", e => {
      e.preventDefault();
      setDashboard();
    })
  );
  $("#garminKeyButton").addEventListener("click", goSettings);
}
