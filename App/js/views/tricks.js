// Escuela de tu perro (módulo Trucos): programas por niveles, lecciones paso a paso, sesiones con clicker y
// contador de aciertos, examen para dar un truco por dominado, racha, estadísticas y logros.
// El progreso se guarda como registros de práctica ("tricks"), así que se sincroniza y aparece en el historial.
import { $, esc, uid, todayISO, nowTime, normalizeText, formatDate } from "../util.js";
import { findRecord, liveRecords, saveRecord, deleteRecord, restoreRecord } from "../state.js";
import { sync } from "../sync.js";
import { toast, confirmDialog } from "../ui.js";
import { renderDashboard } from "./dashboard.js";
import { TRICKS, TRICK_CATEGORIES, PROGRAMS, BADGES, LEVELS } from "../tricks/library.js";

const STATUS_ORDER = ["Nuevo", "Por empezar", "Practicando", "Casi logrado", "Aprendido"];
const STATUS_ICON = { Nuevo: "○", "Por empezar": "○", Practicando: "◔", "Casi logrado": "◕", Aprendido: "✓" };
const same = (a, b) => String(a || "").trim().toLocaleLowerCase("es") === String(b || "").trim().toLocaleLowerCase("es");

// --- Datos ------------------------------------------------------------------
function customTricks() {
  return liveRecords("trickGuides").map(r => ({
    id: r.id,
    name: r.data.name,
    cat: "propios",
    level: r.data.difficulty >= 7 ? 3 : r.data.difficulty >= 4 ? 2 : 1,
    difficulty: Number(r.data.difficulty) || 1,
    minutes: 5,
    cue: r.data.cue || "",
    needs: [],
    prereq: [],
    prereqText: r.data.prerequisites || "",
    steps: (r.data.steps || []).map(t => ({ t, d: "" })),
    tips: [],
    mistakes: [],
    exam: "Lo hace con la señal 4 de 5 veces en dos lugares distintos.",
    custom: true,
    category: r.data.category,
  }));
}
const everyTrick = () => [...TRICKS, ...customTricks()];
const trickFor = id => everyTrick().find(t => t.id === id);

const practicesOf = name =>
  liveRecords("tricks")
    .filter(r => same(r.data.trick, name))
    .sort((a, b) => String(b.data.date || "").localeCompare(String(a.data.date || "")) || b.updatedAt - a.updatedAt);

function statusOf(trick) {
  const latest = practicesOf(trick.name)[0];
  if (!latest) return "Nuevo";
  // Una vez aprendido, sigue aprendido aunque luego se registre una práctica de repaso.
  if (practicesOf(trick.name).some(r => r.data.level === "Aprendido")) return "Aprendido";
  return STATUS_ORDER.includes(latest.data.level) ? latest.data.level : "Practicando";
}
const learned = t => statusOf(t) === "Aprendido";

function stats() {
  const records = liveRecords("tricks");
  const days = [...new Set(records.map(r => r.data.date).filter(Boolean))].sort();
  const dayNum = d => Math.round(new Date(d + "T12:00:00") / 86400000);
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    const n = dayNum(d);
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = n;
  }
  const today = dayNum(todayISO());
  const current = prev !== null && today - prev <= 1 ? run : 0;
  const weekAgo = todayISO(new Date(Date.now() - 6 * 86400000));
  const week = records.filter(r => (r.data.date || "") >= weekAgo);
  const all = everyTrick();
  const learnedCount = all.filter(learned).length;
  return {
    sessions: records.length,
    streak: current,
    bestStreak: best,
    trainedToday: days.includes(todayISO()),
    minutes: records.reduce((s, r) => s + (Number(r.data.duration) || 0), 0),
    weekMinutes: week.reduce((s, r) => s + (Number(r.data.duration) || 0), 0),
    weekSessions: week.length,
    learned: learnedCount,
    total: all.length,
    programsDone: PROGRAMS.filter(p => p.tricks.every(id => learned(trickFor(id) || { name: "" }))).length,
  };
}

/** Recomendaciones de hoy: lo que está en curso y lo siguiente disponible en los programas. */
function todayPlan() {
  const all = everyTrick();
  const inProgress = all
    .filter(t => ["Practicando", "Casi logrado", "Por empezar"].includes(statusOf(t)))
    .sort((a, b) => STATUS_ORDER.indexOf(statusOf(b)) - STATUS_ORDER.indexOf(statusOf(a)));
  const next = [];
  for (const p of PROGRAMS) {
    for (const id of p.tricks) {
      const t = trickFor(id);
      if (!t || statusOf(t) !== "Nuevo") continue;
      if (t.prereq.every(r => learned(trickFor(r) || { name: "" }))) {
        next.push(t);
        break;
      }
    }
  }
  const plan = [...inProgress, ...next.filter(t => !inProgress.includes(t))];
  return plan.slice(0, 3);
}

// --- Sonido del clicker --------------------------------------------------------
let audio = null;
const CLICK_SOUNDS = {
  clasico: [[2600, 0.012], [1800, 0.02]],
  suave: [[900, 0.03]],
  agudo: [[3800, 0.015]],
};
function clickSound() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    let t = audio.currentTime;
    const kind = localStorage.getItem("clicker-sound") || "clasico";
    for (const [freq, dur] of CLICK_SOUNDS[kind] || CLICK_SOUNDS.clasico) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + dur + 0.01);
      t += dur + 0.015;
    }
  } catch {}
  navigator.vibrate?.(15);
}

// --- Vista principal ---------------------------------------------------------
let filterCat = "";
const statusBadge = t => {
  const s = statusOf(t);
  return `<span class="tr-status s-${STATUS_ORDER.indexOf(s)}">${STATUS_ICON[s]} ${esc(s === "Aprendido" ? "Dominado" : s)}</span>`;
};
const trickTile = t =>
  `<button type="button" class="tr-tile" data-tr-open="${esc(t.id)}"><span class="tr-tile-top"><small>${esc(LEVELS[t.level] || "")} · ${t.minutes} min</small>${statusBadge(
    t
  )}</span><strong>${esc(t.name)}</strong>${t.cue && t.cue !== "—" ? `<small class="tr-cue">«${esc(t.cue)}»</small>` : ""}</button>`;

function progressBar(done, total) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return `<span class="tr-bar"><i style="width:${pct}%"></i></span><small>${done} de ${total}</small>`;
}

export function renderTrickGuides() {
  const panel = $("#tricksManualPanel");
  if (!panel) return;
  const keepQuery = $("#trickGuideSearch")?.value || "";
  const s = stats();
  const plan = todayPlan();
  const all = everyTrick();
  const cats = [...TRICK_CATEGORIES, ...(customTricks().length ? [{ id: "propios", label: "Mis trucos", icon: "✏️" }] : [])];
  panel.innerHTML = `
    <div class="tr-school">
      <div class="tr-stats">
        <div class="${s.trainedToday ? "on" : ""}"><b>🔥 ${s.streak}</b><small>${s.streak === 1 ? "día de racha" : "días de racha"}${s.trainedToday ? " · hoy ✓" : ""}</small></div>
        <div><b>✅ ${s.learned}<span>/${s.total}</span></b><small>trucos dominados</small></div>
        <div><b>⏱️ ${s.weekMinutes}</b><small>min esta semana</small></div>
        <div><b>🐾 ${s.weekSessions}</b><small>sesiones esta semana</small></div>
      </div>

      <section class="tr-section"><div class="tr-section-head"><h4>Entrenamiento de hoy</h4>
        <div class="tr-tools"><button type="button" class="secondary-button" data-tr-clicker>🔘 Clicker</button></div></div>
        <p class="tr-muted">Sesiones cortas de 3 a 5 minutos rinden más que una larga. Termina siempre con un acierto.</p>
        <div class="tr-today">${plan
          .map(
            t => `<div class="tr-plan"><div><small>${esc(statusOf(t) === "Nuevo" ? "Nuevo truco" : "Sigue practicando")}</small><strong>${esc(t.name)}</strong>${statusBadge(t)}</div>
              <button type="button" class="primary-button" data-tr-session="${esc(t.id)}">▶ Empezar</button></div>`
          )
          .join("") || '<p class="tr-muted">¡Todo dominado! Repasa cualquier truco o crea uno propio.</p>'}</div></section>

      <section class="tr-section"><h4>Programas</h4><div class="tr-programs">${PROGRAMS.map(p => {
        const tricks = p.tricks.map(trickFor).filter(Boolean);
        const done = tricks.filter(learned).length;
        return `<details class="tr-program"><summary><span class="tr-program-icon">${p.icon}</span><span><strong>${esc(p.name)}</strong><small>${esc(p.desc)}</small>
          <span class="tr-progress">${progressBar(done, tricks.length)}</span></span></summary>
          <ol class="tr-program-list">${tricks
            .map(t => `<li><button type="button" data-tr-open="${esc(t.id)}"><span>${esc(t.name)}</span>${statusBadge(t)}</button></li>`)
            .join("")}</ol></details>`;
      }).join("")}</div></section>

      <section class="tr-section"><h4>Biblioteca de trucos</h4>
        <div class="tr-filters">${[{ id: "", label: "Todos", icon: "" }, ...cats]
          .map(c => `<button type="button" class="${filterCat === c.id ? "active" : ""}" data-tr-cat="${c.id}">${c.icon} ${esc(c.label)}</button>`)
          .join("")}</div>
        <label class="tr-search"><span class="visually-hidden">Buscar truco</span><input id="trickGuideSearch" type="search" placeholder="Buscar: sentado, correa, giro…" value="${esc(keepQuery)}"></label>
        <div class="tr-grid" id="trickGuideList"></div></section>

      <section class="tr-section"><h4>Logros</h4><div class="tr-badges">${BADGES.map(
        b => `<div class="tr-badge ${b.check(s) ? "won" : ""}" title="${esc(b.desc)}"><span>${b.icon}</span><strong>${esc(b.name)}</strong><small>${esc(b.desc)}</small></div>`
      ).join("")}</div></section>

      <details class="trick-create-panel" id="trickCreate"><summary>＋ Crear un truco propio</summary>
        <form id="trickGuideForm" class="trick-guide-form"><input type="hidden" name="id">
          <label class="field"><span>Nombre del truco</span><input name="name" required placeholder="Ej. Tocar una campana"></label>
          <label class="field"><span>Señal o comando</span><input name="cue" placeholder="Ej. Campana"></label>
          <label class="field"><span>Dificultad (1 a 10)</span><input name="difficulty" type="number" min="1" max="10" value="1"></label>
          <label class="field"><span>Qué debe saber antes</span><input name="prerequisites" placeholder="Ej. Toca mi mano"></label>
          <label class="field wide"><span>Pasos (uno por línea)</span><textarea name="steps" rows="5" required></textarea></label>
          <input type="hidden" name="category" value="Personalizado">
          <div class="settings-actions"><button class="primary-button" type="submit">Guardar truco</button><button class="secondary-button" type="button" id="cancelTrickGuideEdit" hidden>Cancelar edición</button></div>
        </form></details>
    </div>`;
  renderLibrary(all);
}

function renderLibrary(all = everyTrick()) {
  const list = $("#trickGuideList");
  if (!list) return;
  const q = normalizeText($("#trickGuideSearch")?.value || "").trim();
  const visible = all
    .filter(t => !filterCat || t.cat === filterCat)
    .filter(t => !q || normalizeText([t.name, t.cue, ...t.steps.map(s => s.t + " " + s.d)].join(" ")).includes(q))
    .sort((a, b) => a.level - b.level || a.difficulty - b.difficulty);
  list.innerHTML = visible.length ? visible.map(trickTile).join("") : '<p class="tr-muted">No hay trucos que coincidan.</p>';
}

// --- Ficha del truco y sesión (pantalla completa) ----------------------------
let dialog = null, current = null, session = null;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "fa-guide tr-dialog";
  document.body.append(dialog);
  dialog.addEventListener("click", onDialogClick);
  dialog.addEventListener("cancel", e => {
    if (session && session.reps + session.misses > 0) {
      e.preventDefault();
      toast("Termina la sesión para guardarla, o toca ← para salir sin guardar.");
    }
  });
  dialog.addEventListener("close", () => {
    clearInterval(session?.timer);
    session = null;
  });
  return dialog;
}

function header(t, sub) {
  return `<header class="fa-guide-head tr-head"><button type="button" class="fa-close" data-tr-close aria-label="Cerrar">←</button>
    <div><p>${esc(sub)}</p><h2>${esc(t.name)}</h2></div></header>`;
}

function renderDetail() {
  const t = current;
  const practices = practicesOf(t.name);
  const prereqs = t.prereq.map(trickFor).filter(Boolean);
  dialog.innerHTML = `${header(t, `${LEVELS[t.level] || ""} · dificultad ${t.difficulty}/10 · ${t.minutes} min`)}
    <div class="fa-guide-body">
      <div class="tr-detail-top">${statusBadge(t)}${t.cue && t.cue !== "—" ? `<span class="tr-chip">Señal: «${esc(t.cue)}»</span>` : ""}</div>
      ${t.needs.length ? `<section class="fa-when"><h3>Qué necesitas</h3><ul>${t.needs.map(n => `<li>${esc(n)}</li>`).join("")}</ul></section>` : ""}
      ${
        prereqs.length || t.prereqText
          ? `<section class="tr-prereq"><h3>Antes conviene saber</h3><div>${prereqs
              .map(p => `<button type="button" class="tr-chip ${learned(p) ? "ok" : ""}" data-tr-open="${esc(p.id)}">${learned(p) ? "✓" : "○"} ${esc(p.name)}</button>`)
              .join("")}${t.prereqText ? `<span class="tr-chip">${esc(t.prereqText)}</span>` : ""}</div></section>`
          : ""
      }
      <section><h3>Lección paso a paso</h3><ol class="fa-steps">${t.steps
        .map(
          (s, i) => `<li class="fa-step current"><div class="fa-step-head"><span class="fa-step-n">${i + 1}</span><strong>${esc(s.t)}</strong></div>${
            s.d ? `<div class="fa-step-body"><p>${esc(s.d)}</p></div>` : ""
          }</li>`
        )
        .join("")}</ol></section>
      ${t.tips.length ? `<section class="fa-tell"><h3>💡 Consejos</h3><ul>${t.tips.map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${t.mistakes.length ? `<section class="fa-avoid"><h3>⚠️ Errores comunes</h3><ul>${t.mistakes.map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      <section class="fa-vet"><h3>🎓 Examen</h3><p>${esc(t.exam)}</p></section>
      ${
        practices.length
          ? `<section class="tr-history"><h3>Historial</h3><ul>${practices
              .slice(0, 6)
              .map(
                r =>
                  `<li><b>${esc(r.data.date ? formatDate(r.data.date) : "")}</b> · ${esc(r.data.level || "")}${r.data.reps ? ` · ${esc(r.data.reps)} aciertos` : ""}${
                    r.data.success ? ` (${esc(r.data.success)} %)` : ""
                  }${r.data.duration ? ` · ${esc(r.data.duration)} min` : ""}</li>`
              )
              .join("")}</ul></section>`
          : ""
      }
      ${t.custom ? `<div class="settings-actions"><button type="button" class="secondary-button" data-tr-edit>Editar truco</button><button type="button" class="delete" data-tr-delete>Eliminar</button></div>` : ""}
    </div>
    <footer class="fa-guide-foot"><button type="button" class="secondary-button" data-tr-exam>🎓 Examen</button><span></span><button type="button" class="fa-big-button" data-tr-start>▶ Empezar sesión</button></footer>`;
}

function renderSession() {
  const t = current, s = session;
  const total = s.reps + s.misses;
  const rate = total ? Math.round((s.reps / total) * 100) : 0;
  const step = t.steps[s.step] || {};
  dialog.innerHTML = `${header(t, "Sesión de entrenamiento")}
    <div class="fa-guide-body tr-session">
      <div class="tr-timer ${s.overtime ? "over" : ""}"><b data-tr-time>00:00</b><small>Meta: ${t.minutes} min · termina con un acierto</small></div>
      <div class="tr-step-tabs">${t.steps.map((x, i) => `<button type="button" class="${i === s.step ? "active" : ""}" data-tr-step="${i}">${i + 1}</button>`).join("")}</div>
      <div class="tr-step-now"><strong>${esc(step.t || "")}</strong>${step.d ? `<p>${esc(step.d)}</p>` : ""}</div>
      <button type="button" class="tr-clicker-big" data-tr-hit><span>CLIC</span><small>Toca en el instante del acierto</small></button>
      <div class="tr-session-actions"><button type="button" class="secondary-button" data-tr-miss>✗ Falló</button><button type="button" class="secondary-button" data-tr-undo ${total ? "" : "disabled"}>↶ Deshacer</button></div>
      <div class="tr-counts"><div><b>${s.reps}</b><small>aciertos</small></div><div><b>${s.misses}</b><small>fallos</small></div><div><b>${rate}%</b><small>éxito</small></div></div>
      <p class="tr-muted">${rate >= 80 && total >= 5 ? "¡Va muy bien! Puedes pasar al siguiente paso." : total >= 5 && rate < 50 ? "Parece difícil: vuelve al paso anterior para que gane confianza." : "Regla de oro: si acierta 8 de 10, sube un poco la dificultad."}</p>
    </div>
    <footer class="fa-guide-foot"><span></span><button type="button" class="fa-big-button" data-tr-finish>Terminar sesión</button></footer>`;
  tickTimer();
}

function tickTimer() {
  const el = dialog.querySelector("[data-tr-time]");
  if (!el || !session) return;
  const sec = Math.floor((Date.now() - session.start) / 1000);
  el.textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  if (!session.overtime && sec >= current.minutes * 60) {
    session.overtime = true;
    el.parentElement.classList.add("over");
    navigator.vibrate?.([200, 100, 200]);
    toast("Se cumplió el tiempo: busca un último acierto y termina.");
  }
}

function renderFinish() {
  const t = current, s = session;
  const total = s.reps + s.misses;
  const rate = total ? Math.round((s.reps / total) * 100) : 0;
  const minutes = Math.max(1, Math.round((Date.now() - s.start) / 60000));
  const suggested = rate >= 80 && s.reps >= 8 ? "Casi logrado" : s.reps ? "Practicando" : "Por empezar";
  clearInterval(s.timer);
  s.minutes = minutes;
  dialog.innerHTML = `${header(t, "Resumen de la sesión")}
    <div class="fa-guide-body">
      <div class="tr-counts big"><div><b>${minutes}</b><small>min</small></div><div><b>${s.reps}</b><small>aciertos</small></div><div><b>${rate}%</b><small>éxito</small></div></div>
      <section><h3>¿Cómo va este truco?</h3><div class="tr-level-pick">${["Practicando", "Casi logrado"]
        .map(l => `<label><input type="radio" name="trLevel" value="${l}" ${l === suggested || (suggested === "Por empezar" && l === "Practicando") ? "checked" : ""}> ${l}</label>`)
        .join("")}</div><p class="tr-muted">Para marcarlo como dominado, usa el examen.</p></section>
      <label class="field"><span>Notas (opcional)</span><textarea id="trNotes" rows="3" placeholder="Qué funcionó, en qué paso quedó, distracciones…"></textarea></label>
    </div>
    <footer class="fa-guide-foot"><button type="button" class="secondary-button" data-tr-discard>Descartar</button><span></span><button type="button" class="fa-big-button" data-tr-save>Guardar sesión</button></footer>`;
}

function renderExam() {
  const t = current;
  dialog.innerHTML = `${header(t, "Examen")}
    <div class="fa-guide-body">
      <section class="fa-vet"><h3>🎓 Para darlo por dominado</h3><p>${esc(t.exam)}</p></section>
      <p class="tr-muted">Haz la prueba sin ayudas extra (sin premio en la mano, con la señal). Sé honesto: si aún no lo logra, sigue practicando un poco más.</p>
    </div>
    <footer class="fa-guide-foot"><button type="button" class="secondary-button" data-tr-back>Aún no</button><span></span><button type="button" class="fa-big-button" data-tr-pass>✓ ¡Lo logró!</button></footer>`;
}

async function savePractice(data) {
  await saveRecord({ id: uid(), type: "tricks", data: { date: todayISO(), time: nowTime(), trick: current.name, cue: current.cue && current.cue !== "—" ? current.cue : "", ...data } });
  if (navigator.onLine) sync();
  renderTrickGuides();
  renderDashboard();
}

function badgesBefore() {
  const s = stats();
  return new Set(BADGES.filter(b => b.check(s)).map(b => b.id));
}
function announceNewBadges(before) {
  const s = stats();
  const fresh = BADGES.filter(b => b.check(s) && !before.has(b.id));
  if (fresh.length) setTimeout(() => toast(`${fresh[0].icon} ¡Nuevo logro: ${fresh[0].name}!`), 2900);
}

async function onDialogClick(e) {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.matches("[data-tr-close]")) {
    if (session && session.reps + session.misses > 0 && !(await confirmDialog({ title: "¿Salir sin guardar?", message: "Se perderá el registro de esta sesión.", confirmLabel: "Salir" })))
      return;
    return dialog.close();
  }
  if (b.dataset.trOpen) return openGuide(b.dataset.trOpen);
  if (b.matches("[data-tr-start]")) return startSession();
  if (b.matches("[data-tr-exam]")) return renderExam();
  if (b.matches("[data-tr-back]")) return renderDetail();
  if (b.matches("[data-tr-pass]")) {
    const before = badgesBefore();
    await savePractice({ level: "Aprendido", notes: "Examen superado: " + current.exam });
    toast(`🎉 ¡${current.name}: dominado!`);
    announceNewBadges(before);
    return renderDetail();
  }
  if (b.dataset.trStep !== undefined) {
    session.step = Number(b.dataset.trStep);
    return renderSession();
  }
  if (b.matches("[data-tr-hit]")) {
    clickSound();
    session.reps++;
    session.log.push(1);
    return renderSession();
  }
  if (b.matches("[data-tr-miss]")) {
    session.misses++;
    session.log.push(0);
    return renderSession();
  }
  if (b.matches("[data-tr-undo]")) {
    const last = session.log.pop();
    if (last === 1) session.reps--;
    else if (last === 0) session.misses--;
    return renderSession();
  }
  if (b.matches("[data-tr-finish]")) return renderFinish();
  if (b.matches("[data-tr-discard]")) {
    session = null;
    return renderDetail();
  }
  if (b.matches("[data-tr-save]")) {
    const s = session;
    const total = s.reps + s.misses;
    const before = badgesBefore();
    await savePractice({
      level: dialog.querySelector("[name=trLevel]:checked")?.value || "Practicando",
      reps: String(s.reps),
      success: total ? String(Math.round((s.reps / total) * 100)) : "",
      duration: String(s.minutes),
      notes: dialog.querySelector("#trNotes").value.trim() || `Sesión: paso ${s.step + 1} de ${current.steps.length}`,
    });
    session = null;
    toast("Sesión guardada 🐾");
    announceNewBadges(before);
    return renderDetail();
  }
  if (b.matches("[data-tr-edit]")) return editCustom(current.id);
  if (b.matches("[data-tr-delete]")) return removeCustom(current.id);
}

function startSession() {
  ctxResume();
  session = { start: Date.now(), reps: 0, misses: 0, log: [], step: 0, overtime: false };
  session.timer = setInterval(tickTimer, 500);
  renderSession();
}
const ctxResume = () => {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
  } catch {}
};

/** Abre la ficha de un truco (también desde la búsqueda global). */
export function openGuide(id) {
  const t = trickFor(id);
  if (!t) return;
  ensureDialog();
  clearInterval(session?.timer);
  session = null;
  current = t;
  renderDetail();
  if (!dialog.open) dialog.showModal();
  dialog.querySelector(".fa-guide-body")?.scrollTo?.(0, 0);
}

function openClicker() {
  ensureDialog();
  current = null;
  session = null;
  let count = 0;
  const sound = (() => {
    try {
      return localStorage.getItem("clicker-sound") || "clasico";
    } catch {
      return "clasico";
    }
  })();
  dialog.innerHTML = `<header class="fa-guide-head tr-head"><button type="button" class="fa-close" data-tr-close aria-label="Cerrar">←</button><div><p>Herramienta</p><h2>Clicker</h2></div></header>
    <div class="fa-guide-body tr-session">
      <button type="button" class="tr-clicker-big" id="trFreeClick"><span>CLIC</span><small data-count>0 clics</small></button>
      <div class="tr-level-pick">${Object.keys(CLICK_SOUNDS)
        .map(k => `<label><input type="radio" name="trSound" value="${k}" ${k === sound ? "checked" : ""}> ${k === "clasico" ? "Clásico" : k === "suave" ? "Suave" : "Agudo"}</label>`)
        .join("")}</div>
      <p class="tr-muted">Clic = «¡eso es!». Siempre va seguido de un premio en menos de un segundo.</p></div>`;
  dialog.querySelector("#trFreeClick").addEventListener("click", () => {
    clickSound();
    count++;
    dialog.querySelector("[data-count]").textContent = `${count} clic${count === 1 ? "" : "s"}`;
  });
  dialog.querySelectorAll("[name=trSound]").forEach(r =>
    r.addEventListener("change", () => {
      try {
        localStorage.setItem("clicker-sound", r.value);
      } catch {}
      clickSound();
    })
  );
  if (!dialog.open) dialog.showModal();
}

// --- Trucos propios ----------------------------------------------------------
function resetGuideForm() {
  const form = $("#trickGuideForm");
  if (!form) return;
  form.reset();
  form.elements.namedItem("id").value = "";
  form.querySelector('[type="submit"]').textContent = "Guardar truco";
  $("#cancelTrickGuideEdit").hidden = true;
}

function editCustom(id) {
  const record = findRecord(id);
  if (!record) return;
  dialog.close();
  const form = $("#trickGuideForm");
  for (const [key, value] of Object.entries(record.data)) {
    const field = form.elements.namedItem(key);
    if (field) field.value = Array.isArray(value) ? value.join("\n") : value;
  }
  form.elements.namedItem("id").value = record.id;
  form.querySelector('[type="submit"]').textContent = "Actualizar truco";
  $("#cancelTrickGuideEdit").hidden = false;
  $("#trickCreate").open = true;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function removeCustom(id) {
  const record = findRecord(id);
  if (!record) return;
  if (!(await confirmDialog({ title: "¿Eliminar este truco?", message: `Se quitará «${record.data.name}» de la biblioteca. Su historial de prácticas se conserva.` }))) return;
  dialog.close();
  await deleteRecord(id);
  renderTrickGuides();
  renderDashboard();
  toast("Truco eliminado", {
    label: "Deshacer",
    run: async () => {
      await restoreRecord(id);
      renderTrickGuides();
      renderDashboard();
      if (navigator.onLine) sync();
    },
  });
  if (navigator.onLine) sync();
}

/** Para la búsqueda global: cada truco con sus pasos como texto. */
export function allGuides() {
  return everyTrick().map(t => ({
    id: t.id,
    name: t.name,
    category: TRICK_CATEGORIES.find(c => c.id === t.cat)?.label || t.category || "Mis trucos",
    cue: t.cue,
    prerequisites: t.prereqText || "",
    steps: t.steps.map(s => `${s.t}. ${s.d}`),
  }));
}
export const trickCount = () => everyTrick().length;
export const trickStats = () => stats();

export function initTricks() {
  renderTrickGuides();
  const panel = $("#tricksManualPanel");
  panel.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.trOpen) return openGuide(b.dataset.trOpen);
    if (b.dataset.trSession) {
      openGuide(b.dataset.trSession);
      return startSession();
    }
    if (b.dataset.trCat !== undefined) {
      filterCat = b.dataset.trCat;
      panel.querySelectorAll("[data-tr-cat]").forEach(x => x.classList.toggle("active", x === b));
      return renderLibrary();
    }
    if (b.matches("[data-tr-clicker]")) return openClicker();
    if (b.id === "cancelTrickGuideEdit") return resetGuideForm();
  });
  panel.addEventListener("input", e => {
    if (e.target.matches("#trickGuideSearch")) renderLibrary();
  });
  panel.addEventListener("submit", async e => {
    if (!e.target.matches("#trickGuideForm")) return; // (form.id no sirve: el formulario tiene un campo llamado «id»)
    e.preventDefault();
    const d = new FormData(e.target);
    const name = String(d.get("name") || "").trim();
    const steps = String(d.get("steps") || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!name || !steps.length) return;
    const id = String(d.get("id") || uid());
    await saveRecord({
      id,
      type: "trickGuides",
      data: {
        name,
        cue: String(d.get("cue") || "").trim(),
        category: "Personalizado",
        difficulty: Math.max(1, Math.min(10, Number(d.get("difficulty") || 1))),
        prerequisites: String(d.get("prerequisites") || "").trim(),
        steps,
      },
    });
    renderTrickGuides();
    renderDashboard();
    toast("Truco guardado en la biblioteca");
    if (navigator.onLine) sync();
  });
}
