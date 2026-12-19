// Búsqueda global: registros de todos los módulos, guías de trucos, temas de primeros auxilios y la ficha de tu perro.
import { moduleMap, PROFILE_ID, PROFILE_SECTIONS } from "../config.js";
import { $, esc, normalizeText, formatDate } from "../util.js";
import { state } from "../state.js";
import { setModule, focusRecord, recordTitle } from "./records.js";
import { allGuides, openGuide } from "./tricks.js";
import { jumpToTopic, searchProtocols } from "./firstAid.js";
import { goProfile } from "./profile.js";
import { setDashboard } from "./dashboard.js";

const MAX_RESULTS = 40;
const PROFILE_LABELS = Object.fromEntries(PROFILE_SECTIONS.flatMap(([, f]) => f).map(([k, l]) => [k, l]));

function recordText(record) {
  return Object.values(record.data)
    .map(v => (Array.isArray(v) ? v.map(a => a?.name || a).join(" ") : typeof v === "object" ? "" : v))
    .join(" ");
}

/** Fragmento del texto alrededor de la primera coincidencia. */
function snippet(text, terms) {
  const plain = String(text).replace(/\s+/g, " ").trim();
  const normalized = normalizeText(plain);
  const at = Math.min(...terms.map(t => normalized.indexOf(t)).filter(i => i >= 0));
  if (!Number.isFinite(at)) return plain.slice(0, 90);
  const start = Math.max(0, at - 35);
  return (start ? "…" : "") + plain.slice(start, start + 110) + (start + 110 < plain.length ? "…" : "");
}

function search(query) {
  const terms = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const matches = text => {
    const hay = normalizeText(text);
    return terms.every(t => hay.includes(t));
  };
  const results = [];

  for (const r of state.records) {
    if (r.deletedAt) continue;
    if (r.id === PROFILE_ID) {
      const text = Object.entries(r.data).filter(([k]) => k !== "photo").map(([k, v]) => `${PROFILE_LABELS[k] || k} ${v}`).join(" · ");
      if (matches(text)) results.push({ kind: "profile", group: "Ficha de tu perro", title: r.data.name || "Ficha de tu perro", detail: snippet(text, terms), sort: Infinity });
      continue;
    }
    const m = moduleMap[r.type];
    if (!m) continue;
    const text = recordText(r);
    if (!matches(m.name + " " + text)) continue;
    const date = r.data.date || r.data.start || "";
    results.push({ kind: "record", id: r.id, group: m.name, title: recordTitle(m, r.data), detail: (date ? formatDate(date) + " · " : "") + snippet(text, terms), sort: Date.parse(date) || r.updatedAt });
  }
  for (const g of allGuides()) {
    const text = [g.name, g.category, g.cue, g.prerequisites, ...(g.steps || [])].join(" ");
    if (matches(text)) results.push({ kind: "guide", id: g.id, group: "Manual de trucos", title: g.name, detail: snippet(text, terms), sort: 0 });
  }
  for (const p of searchProtocols(query)) {
    results.push({ kind: "firstAid", id: p.id, group: "Primeros auxilios", title: p.title, detail: p.short, sort: 1 });
  }
  return results.sort((a, b) => b.sort - a.sort);
}

function render() {
  const query = $("#globalSearch").value.trim();
  const box = $("#searchResults");
  box.hidden = !query;
  if (!query) return;
  const results = search(query);
  if (!results.length) {
    box.innerHTML = `<p class="search-empty">Sin resultados para «${esc(query)}».</p>`;
    return;
  }
  box.innerHTML =
    `<p class="search-count">${results.length} resultado${results.length === 1 ? "" : "s"}${results.length > MAX_RESULTS ? ` · se muestran los ${MAX_RESULTS} primeros` : ""}</p>` +
    results
      .slice(0, MAX_RESULTS)
      .map(
        (r, i) =>
          `<button type="button" class="search-result" data-result="${i}"><small>${esc(r.group)}</small><strong>${esc(r.title)}</strong><span>${esc(r.detail)}</span></button>`
      )
      .join("");
  box.results = results;
}

function open(result) {
  $("#globalSearch").value = "";
  render();
  if (result.kind === "record") return focusRecord(result.id);
  if (result.kind === "profile") return goProfile();
  if (result.kind === "guide") {
    setModule("tricks");
    return openGuide(result.id);
  }
  if (result.kind === "firstAid") {
    setModule("firstAid");
    return jumpToTopic(result.id);
  }
}

export function initSearch() {
  let timer;
  $("#globalSearch").addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(render, 120);
  });
  $("#globalSearch").addEventListener("keydown", e => {
    if (e.key === "Escape") {
      e.currentTarget.value = "";
      render();
    }
    if (e.key === "Enter") {
      const first = $("#searchResults").results?.[0];
      if (first) open(first);
    }
  });
  $("#searchResults").addEventListener("click", e => {
    const b = e.target.closest("[data-result]");
    if (b) open($("#searchResults").results[Number(b.dataset.result)]);
  });
  // Atajo: "/" enfoca la búsqueda (en el PC).
  document.addEventListener("keydown", e => {
    if (e.key !== "/" || e.target.closest("input, textarea, select")) return;
    e.preventDefault();
    if (state.currentModule) setDashboard();
    $("#globalSearch").focus();
  });
}
