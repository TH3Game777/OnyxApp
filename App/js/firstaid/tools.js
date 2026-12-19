// Herramientas de emergencia: metrónomo de RCP, cronómetros, cuenta regresiva y contador de respiraciones/pulso.
// Todo funciona sin conexión. Cada herramienta devuelve una función para detenerla al cerrar la guía.
import { esc, uid, todayISO, nowTime } from "../util.js";
import { saveRecord } from "../state.js";
import { VITAL_RANGES } from "../config.js";
import { sync } from "../sync.js";
import { toast } from "../ui.js";

// --- Sonido, vibración y voz --------------------------------------------------
let audio = null;
function ctx() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
  } catch {}
  return audio;
}
function beep(freq = 880, ms = 60, volume = 0.25) {
  const a = ctx();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.frequency.value = freq;
  gain.gain.value = volume;
  osc.connect(gain).connect(a.destination);
  const t = a.currentTime;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  osc.start(t);
  osc.stop(t + ms / 1000 + 0.02);
}
const alarm = () => [0, 250, 500].forEach(d => setTimeout(() => beep(1250, 180, 0.35), d));
const vibrate = p => navigator.vibrate?.(p);
let voiceOn = (() => {
  try {
    return localStorage.getItem("fa-voice") !== "0";
  } catch {
    return true;
  }
})();
function say(text) {
  if (!voiceOn || !("speechSynthesis" in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-ES";
    u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch {}
}

const mmss = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

// --- RCP: 100–120 compresiones por minuto, 30:2, ciclos de 2 minutos ----------
function cprTool(el) {
  const BPM = 110;
  let timer = null, started = 0, count = 0, cycles = 0, breathing = false, nextCheck = 120000;
  el.innerHTML = `<div class="fa-tool fa-cpr">
    <div class="fa-cpr-beat" aria-hidden="true"><span>30</span></div>
    <div class="fa-cpr-info"><strong class="fa-cpr-label">Listo para empezar</strong>
      <small>Ritmo ${BPM} por minuto · solo: 30 compresiones y 2 respiraciones · dos personas: desmarca la pausa y ventilen cada 6 s</small>
      <div class="fa-cpr-stats"><span>Tiempo <b data-cpr-time>00:00</b></span><span>Ciclos <b data-cpr-cycles>0</b></span></div></div>
    <div class="fa-tool-actions"><button type="button" class="fa-big-button" data-cpr-toggle>▶ Iniciar metrónomo</button>
      <label class="fa-toggle"><input type="checkbox" data-cpr-voice ${voiceOn ? "checked" : ""}> Voz</label>
      <label class="fa-toggle"><input type="checkbox" data-cpr-breaths checked> Estoy solo: pausa 30:2</label></div></div>`;
  const beat = el.querySelector(".fa-cpr-beat");
  const num = beat.querySelector("span");
  const label = el.querySelector(".fa-cpr-label");
  const withBreaths = () => el.querySelector("[data-cpr-breaths]").checked;

  function tick() {
    const elapsed = Date.now() - started;
    el.querySelector("[data-cpr-time]").textContent = mmss(elapsed);
    if (elapsed >= nextCheck) {
      nextCheck += 120000;
      alarm();
      vibrate([300, 150, 300]);
      const minutes = Math.round(elapsed / 60000);
      say(minutes >= 20 ? "Veinte minutos de reanimación. Consulta con el veterinario si continuar." : "Dos minutos. Revisa pulso y respiración y cambia de turno.");
      label.textContent = minutes >= 20 ? "20 minutos: consulta con el veterinario si continuar" : "2 minutos: revisa pulso y respiración (menos de 10 s) · cambien de turno";
    }
    if (breathing) return;
    count++;
    num.textContent = withBreaths() ? count : "";
    beat.classList.remove("pulse");
    void beat.offsetWidth;
    beat.classList.add("pulse");
    beep(count === 30 && withBreaths() ? 660 : 990, 45);
    if (!label.textContent.startsWith("2 minutos") || count > 5) label.textContent = "Comprime fuerte y rápido";
    if (withBreaths() && count >= 30) {
      breathing = true;
      cycles++;
      el.querySelector("[data-cpr-cycles]").textContent = cycles;
      label.textContent = "Da 2 respiraciones por la nariz";
      num.textContent = "💨";
      beat.classList.add("breath");
      say("Dos respiraciones");
      setTimeout(() => {
        breathing = false;
        count = 0;
        beat.classList.remove("breath");
        say("Comprime");
      }, 4500);
    }
  }

  function toggle() {
    const button = el.querySelector("[data-cpr-toggle]");
    if (timer) {
      clearInterval(timer);
      timer = null;
      button.textContent = "▶ Continuar";
      label.textContent = "En pausa";
      return;
    }
    ctx();
    if (!started) started = Date.now();
    button.textContent = "⏸ Pausar";
    say("Comprime");
    timer = setInterval(tick, 60000 / BPM);
  }
  el.querySelector("[data-cpr-toggle]").addEventListener("click", toggle);
  el.querySelector("[data-cpr-voice]").addEventListener("change", e => {
    voiceOn = e.currentTarget.checked;
    try {
      localStorage.setItem("fa-voice", voiceOn ? "1" : "0");
    } catch {}
  });
  return () => clearInterval(timer);
}

// --- Cronómetro (convulsiones, enfriamiento) ----------------------------------
function stopwatchTool(el, { alarmMin = 0, every = 0, title = "Cronómetro", alarmText = "", everyText = "" } = {}) {
  let timer = null, start = 0, acc = 0, fired = false, nextEvery = every * 60000;
  el.innerHTML = `<div class="fa-tool fa-watch">
    <div><strong>${esc(title)}</strong><div class="fa-watch-time" data-time>00:00</div><small data-note>${esc(
      alarmMin ? `Te aviso a los ${alarmMin} minutos.` : every ? `Te recuerdo cada ${every} minutos.` : ""
    )}</small></div>
    <div class="fa-tool-actions"><button type="button" class="fa-big-button" data-toggle>▶ Iniciar</button><button type="button" class="secondary-button" data-reset>Reiniciar</button></div></div>`;
  const time = el.querySelector("[data-time]"), note = el.querySelector("[data-note]"), box = el.querySelector(".fa-tool");
  const elapsed = () => acc + (timer ? Date.now() - start : 0);
  function tick() {
    const ms = elapsed();
    time.textContent = mmss(ms);
    if (alarmMin && !fired && ms >= alarmMin * 60000) {
      fired = true;
      box.classList.add("alarm");
      note.textContent = alarmText;
      alarm();
      vibrate([400, 200, 400, 200, 400]);
      say(alarmText);
    }
    if (every && ms >= nextEvery) {
      nextEvery += every * 60000;
      alarm();
      vibrate([300, 150, 300]);
      note.textContent = everyText;
      say(everyText);
    }
  }
  el.querySelector("[data-toggle]").addEventListener("click", e => {
    if (timer) {
      acc = elapsed();
      clearInterval(timer);
      timer = null;
      e.currentTarget.textContent = "▶ Continuar";
    } else {
      ctx();
      start = Date.now();
      timer = setInterval(tick, 250);
      e.currentTarget.textContent = "⏸ Pausar";
    }
  });
  el.querySelector("[data-reset]").addEventListener("click", () => {
    clearInterval(timer);
    timer = null;
    acc = 0;
    fired = false;
    nextEvery = every * 60000;
    box.classList.remove("alarm");
    time.textContent = "00:00";
    el.querySelector("[data-toggle]").textContent = "▶ Iniciar";
  });
  return () => clearInterval(timer);
}

// --- Cuenta regresiva (presión sobre herida, enjuagues, frío local) -----------
function countdownTool(el, seconds) {
  let timer = null, end = 0, left = seconds * 1000;
  const label = seconds >= 60 ? `${Math.round(seconds / 60)} minutos` : `${seconds} segundos`;
  el.innerHTML = `<div class="fa-tool fa-watch">
    <div><strong>Temporizador · ${label}</strong><div class="fa-watch-time" data-time>${mmss(left)}</div><small data-note>Sonará al terminar.</small></div>
    <div class="fa-tool-actions"><button type="button" class="fa-big-button" data-toggle>▶ Iniciar</button><button type="button" class="secondary-button" data-reset>Reiniciar</button></div></div>`;
  const time = el.querySelector("[data-time]"), box = el.querySelector(".fa-tool");
  function tick() {
    const ms = end - Date.now();
    time.textContent = mmss(ms + 999);
    if (ms <= 0) {
      clearInterval(timer);
      timer = null;
      left = 0;
      box.classList.add("done");
      el.querySelector("[data-note]").textContent = "Tiempo cumplido.";
      el.querySelector("[data-toggle]").textContent = "▶ Iniciar";
      alarm();
      vibrate([400, 200, 400]);
      say("Tiempo cumplido");
    }
  }
  el.querySelector("[data-toggle]").addEventListener("click", e => {
    if (timer) {
      left = end - Date.now();
      clearInterval(timer);
      timer = null;
      e.currentTarget.textContent = "▶ Continuar";
      return;
    }
    if (left <= 0) left = seconds * 1000;
    ctx();
    box.classList.remove("done");
    end = Date.now() + left;
    timer = setInterval(tick, 250);
    e.currentTarget.textContent = "⏸ Pausar";
  });
  el.querySelector("[data-reset]").addEventListener("click", () => {
    clearInterval(timer);
    timer = null;
    left = seconds * 1000;
    box.classList.remove("done");
    time.textContent = mmss(left);
    el.querySelector("[data-toggle]").textContent = "▶ Iniciar";
  });
  return () => clearInterval(timer);
}

// --- Contador de respiraciones o pulso (30 segundos × 2) ---------------------
function counterTool(el, kind) {
  const isPulse = kind === "pulse";
  const range = VITAL_RANGES[isPulse ? "heartRate" : "respRate"];
  const WINDOW = 30000;
  let taps = 0, start = 0, timer = null, result = null;
  el.innerHTML = `<div class="fa-tool fa-counter">
    <div><strong>${isPulse ? "Contar pulso" : "Contar respiraciones"}</strong>
      <small>${isPulse ? "Toca el botón con cada latido que sientas" : "Toca el botón cada vez que el pecho sube"} durante 30 segundos. Normal: ${range.min} a ${range.max} por minuto.</small></div>
    <button type="button" class="fa-tap" data-tap><b data-count>Toca para empezar</b><small data-left></small></button>
    <div class="fa-counter-result" data-result hidden></div></div>`;
  const tapBtn = el.querySelector("[data-tap]"), count = el.querySelector("[data-count]"), left = el.querySelector("[data-left]"), out = el.querySelector("[data-result]");
  function finish() {
    clearInterval(timer);
    timer = null;
    const perMin = taps * 2;
    result = perMin;
    const status = perMin < range.min ? "Más bajo de lo normal" : perMin > range.max ? "Más alto de lo normal" : "Dentro de lo normal";
    out.hidden = false;
    out.className = "fa-counter-result " + (status === "Dentro de lo normal" ? "ok" : "warn");
    out.innerHTML = `<strong>${perMin} ${isPulse ? "latidos" : "respiraciones"} por minuto</strong><span>${status} (${range.min}–${range.max})</span>
      <div class="fa-tool-actions"><button type="button" class="secondary-button" data-save>Guardar en Registros vitales</button><button type="button" class="secondary-button" data-again>Medir otra vez</button></div>`;
    count.textContent = "Listo";
    left.textContent = "";
    beep(660, 200);
    vibrate(200);
  }
  tapBtn.addEventListener("click", () => {
    ctx();
    if (!timer) {
      if (result !== null) return;
      taps = 0;
      start = Date.now();
      timer = setInterval(() => {
        const ms = WINDOW - (Date.now() - start);
        left.textContent = `Quedan ${Math.ceil(ms / 1000)} s`;
        if (ms <= 0) finish();
      }, 200);
    }
    taps++;
    count.textContent = taps;
    beep(1100, 25, 0.15);
  });
  out.addEventListener("click", async e => {
    if (e.target.closest("[data-again]")) {
      result = null;
      out.hidden = true;
      count.textContent = "Toca para empezar";
      return;
    }
    if (e.target.closest("[data-save]") && result !== null) {
      await saveRecord({
        id: uid(),
        type: "vitals",
        data: { date: todayISO(), time: nowTime(), [isPulse ? "heartRate" : "respRate"]: String(result), notes: "Medido con la guía de primeros auxilios" },
      });
      if (navigator.onLine) sync();
      toast("Guardado en Registros vitales");
      e.target.closest("[data-save]").disabled = true;
    }
  });
  return () => clearInterval(timer);
}

// --- Respiración de rescate: 1 cada 6 segundos --------------------------------
function rescueTool(el) {
  let timer = null, start = 0, count = 0;
  el.innerHTML = `<div class="fa-tool fa-cpr">
    <div class="fa-cpr-beat breath" aria-hidden="true"><span>💨</span></div>
    <div class="fa-cpr-info"><strong class="fa-cpr-label">Sopla cuando suene</strong><small>1 respiración cada 6 segundos (10 por minuto)</small>
      <div class="fa-cpr-stats"><span>Tiempo <b data-time>00:00</b></span><span>Respiraciones <b data-count>0</b></span></div></div>
    <div class="fa-tool-actions"><button type="button" class="fa-big-button" data-toggle>▶ Iniciar</button></div></div>`;
  const beat = el.querySelector(".fa-cpr-beat");
  function tick() {
    count++;
    el.querySelector("[data-count]").textContent = count;
    beat.classList.remove("pulse");
    void beat.offsetWidth;
    beat.classList.add("pulse");
    beep(700, 300);
    say("Sopla");
    if (count % 20 === 0) {
      alarm();
      say("Dos minutos. Revisa el pulso.");
    }
  }
  const clock = setInterval(() => start && timer && (el.querySelector("[data-time]").textContent = mmss(Date.now() - start)), 500);
  el.querySelector("[data-toggle]").addEventListener("click", e => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      e.currentTarget.textContent = "▶ Continuar";
      return;
    }
    ctx();
    start ||= Date.now();
    tick();
    timer = setInterval(tick, 6000);
    e.currentTarget.textContent = "⏸ Pausar";
  });
  return () => {
    clearInterval(timer);
    clearInterval(clock);
  };
}

/** Monta una herramienta dentro de `el`. Devuelve la función que la detiene. */
export function mountTool(el, tool) {
  const [kind, arg] = String(tool).split(":");
  if (kind === "cpr") return cprTool(el);
  if (kind === "rescue") return rescueTool(el);
  if (kind === "stopwatch")
    return stopwatchTool(el, {
      alarmMin: Number(arg) || 0,
      title: "Duración de la convulsión",
      alarmText: "Pasaron cinco minutos. Sal a urgencias ahora.",
    });
  if (kind === "cooling")
    return stopwatchTool(el, {
      every: 5,
      title: "Tiempo enfriando",
      everyText: "Vuelve a mojarlo. Si puedes, mide la temperatura: para de enfriar en 39,4 grados.",
    });
  if (kind === "timer") return countdownTool(el, Number(arg) || 300);
  if (kind === "breaths" || kind === "pulse") return counterTool(el, kind);
  return () => {};
}

/** Herramientas sueltas que se pueden abrir desde el menú de primeros auxilios. */
export const STANDALONE_TOOLS = [
  { tool: "cpr", icon: "❤️", title: "Metrónomo de RCP", short: "Ritmo 110 por minuto, 30:2" },
  { tool: "stopwatch:5", icon: "⏱️", title: "Cronómetro de convulsión", short: "Aviso a los 5 minutos" },
  { tool: "breaths", icon: "🫁", title: "Contar respiraciones", short: "30 segundos" },
  { tool: "pulse", icon: "💓", title: "Contar pulso", short: "30 segundos" },
];
