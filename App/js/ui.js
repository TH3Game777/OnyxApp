// Componentes de interfaz reutilizables: avisos (toast) y confirmaciones.
import { $, esc } from "./util.js";

let toastTimer;
/** Muestra un aviso breve. Con `action` aparece un botón (p. ej. "Deshacer"). */
export function toast(message, action = null, duration = action ? 6500 : 2800) {
  const el = $("#toast");
  el.innerHTML = '<span class="toast-text"></span>';
  el.querySelector(".toast-text").textContent = message;
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "toast-action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      el.hidden = true;
      action.run();
    });
    el.append(button);
  }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), duration);
}

function dialog(html) {
  const el = document.createElement("dialog");
  el.className = "onix-dialog";
  el.innerHTML = html;
  document.body.append(el);
  el.addEventListener("close", () => el.remove());
  el.showModal();
  return el;
}

/** Confirmación propia (los diálogos nativos se ven mal en la app instalada del iPhone). */
export function confirmDialog({ title, message, confirmLabel = "Eliminar", danger = true }) {
  return new Promise(resolve => {
    const el = dialog(
      `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(message)}</p>
       <div class="dialog-actions"><button class="secondary-button" value="cancel">Cancelar</button>
       <button class="primary-button ${danger ? "danger" : ""}" value="ok">${esc(confirmLabel)}</button></div></form>`
    );
    el.addEventListener("close", () => resolve(el.returnValue === "ok"));
  });
}
