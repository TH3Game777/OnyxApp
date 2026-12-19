// Comidas: alimentos favoritos con su información nutricional.
import { $, esc, uid, todayISO } from "../util.js";
import { BASE_FOOD } from "../config.js";
import { findRecord, liveRecords, saveRecord, deleteRecord, restoreRecord } from "../state.js";
import { sync } from "../sync.js";
import { toast } from "../ui.js";

const FAVORITE_FIELDS = ["name", "brand", "kcal100", "protein", "fat", "fiber", "moisture", "ash", "calcium", "phosphorus"];

export const favoriteFoods = () => liveRecords("foodFavorites");

export function renderFavorites() {
  const foods = favoriteFoods().sort((a, b) => String(a.data.name).localeCompare(String(b.data.name), "es"));
  const select = $("#favoriteFoodSelect");
  if (select) {
    const prior = select.value;
    select.innerHTML =
      '<option value="">Selecciona un favorito</option>' +
      foods.map(f => `<option value="${esc(f.id)}">${esc(f.data.name)}${f.data.brand ? " · " + esc(f.data.brand) : ""}</option>`).join("");
    if (foods.some(f => f.id === prior)) select.value = prior;
  }
  const list = $("#favoriteList");
  if (!list) return;
  if (!foods.length) {
    list.innerHTML = '<div class="favorite-empty">Aún no guardas alimentos favoritos.</div>';
    return;
  }
  list.innerHTML = foods
    .map(
      f => `<article class="favorite-item"><div><strong>${esc(f.data.name)}</strong><small>${esc(f.data.brand || "Sin marca")}${
        f.data.kcal100 ? " · " + esc(f.data.kcal100) + " kcal/100 g" : ""
      }</small></div><div><button type="button" data-favorite-edit="${esc(f.id)}">Editar</button><button type="button" data-favorite-delete="${esc(f.id)}">Eliminar</button></div></article>`
    )
    .join("");
}

export function updateFoodInfo() {
  const info = $("#favoriteFoodInfo");
  if (!info) return;
  const f = favoriteFoods().find(x => x.id === $("#favoriteFoodSelect")?.value);
  if (!f) {
    info.textContent = "Guarda alimentos habituales arriba para registrarlos con sus gramos.";
    return;
  }
  const grams = Number($("#dynamicFields [name=grams]")?.value || 0);
  const kcal = f.data.kcal100 && grams ? Math.round(((Number(f.data.kcal100) * grams) / 100) * 10) / 10 : null;
  info.textContent = [
    f.data.brand || "",
    f.data.kcal100 ? f.data.kcal100 + " kcal / 100 g" : "Sin kcal/100 g",
    f.data.protein ? "Proteína " + f.data.protein + "%" : "",
    kcal !== null ? "Porción: aprox. " + kcal + " kcal" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function resetFavoriteForm() {
  const form = $("#favoriteForm");
  form.reset();
  form.elements.namedItem("id").value = "";
  form.querySelector("button[type=submit]").textContent = "Guardar alimento favorito";
}

export function initFood() {
  $("#favoriteForm").addEventListener("submit", async e => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const id = String(values.get("id") || uid());
    const data = {};
    for (const k of FAVORITE_FIELDS) {
      const v = String(values.get(k) || "").trim();
      if (v) data[k] = v;
    }
    if (!data.name) return;
    const existed = Boolean(findRecord(id));
    await saveRecord({ id, type: "foodFavorites", data });
    resetFavoriteForm();
    renderFavorites();
    toast(existed ? "Favorito actualizado" : "Alimento guardado como favorito");
    if (navigator.onLine) sync();
  });

  $("#favoriteList").addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    const record = findRecord(b.dataset.favoriteEdit || b.dataset.favoriteDelete);
    if (!record) return;
    if (b.dataset.favoriteEdit) {
      const form = $("#favoriteForm");
      for (const [k, v] of Object.entries(record.data)) {
        const input = form.elements.namedItem(k);
        if (input) input.value = v;
      }
      form.elements.namedItem("id").value = record.id;
      form.querySelector("button[type=submit]").textContent = "Actualizar alimento";
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    await deleteRecord(record.id);
    renderFavorites();
    toast("Favorito eliminado", {
      label: "Deshacer",
      run: async () => {
        await restoreRecord(record.id);
        renderFavorites();
        if (navigator.onLine) sync();
      },
    });
    if (navigator.onLine) sync();
  });
}


// --- Menú de comidas: Nutrecan + toppings, y snacks o premios -------------------------
/** Complementos opcionales (kcal aproximadas). */
export const TOPPINGS = {
  toppingTuna: { name: "atún", kcal100: 116, unit: "g" }, // atún en agua, escurrido
  toppingYogurt: { name: "yogur griego", kcal100: 97, unit: "g" }, // natural, sin azúcar
  toppingEgg: { name: "huevo", kcalUnit: 72, unit: "u" }, // huevo mediano (~50 g); la cáscara aporta calcio, no calorías
};

/** Snacks y premios habituales (kcal por 100 g, aproximadas, cocinados y sin sal). */
export const SNACKS = [
  ["Pollo cocido", 165],
  ["Carne de res cocida", 220],
  ["Hígado cocido", 175],
  ["Queso campesino", 280],
  ["Salchicha", 300],
  ["Atún", 116],
  ["Huevo cocido", 145],
  ["Zanahoria", 41],
  ["Manzana (sin semillas)", 52],
  ["Nutrecan (como premio)", BASE_FOOD.kcal100],
  ["Premio comercial para perros", 350],
  ["Otro", 0],
];

const n = v => {
  const x = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(x) && x > 0 ? x : 0;
};
export const isTreat = d => /snack|premio/i.test(d.kind || "");
export const isTrainingTreat = d => isTreat(d) && /^s[ií]/i.test(d.forTraining || "");

/** Nombre y calorías de una comida a partir de sus campos. */
export function computeMeal(d) {
  if (isTreat(d)) {
    const name = d.snackFood === "Otro" ? String(d.snackOther || "").trim() || "Snack" : d.snackFood || d.food || "Snack";
    const per100 = SNACKS.find(([s]) => s === d.snackFood)?.[1] || 0;
    const kcal = per100 && n(d.snackGrams) ? Math.round((per100 * n(d.snackGrams)) / 100) : 0;
    return { food: name, kcal, parts: [`${name}${n(d.snackGrams) ? ` ${n(d.snackGrams)} g` : ""}`] };
  }
  let kcal = (BASE_FOOD.kcal100 * n(d.grams)) / 100;
  const parts = n(d.grams) ? [`Nutrecan ${n(d.grams)} g`] : [];
  const names = [];
  for (const [key, t] of Object.entries(TOPPINGS)) {
    const q = n(d[key]);
    if (!q) continue;
    kcal += t.kcalUnit ? t.kcalUnit * q : (t.kcal100 * q) / 100;
    parts.push(t.kcalUnit ? `${q} ${t.name}${q === 1 ? "" : "s"}` : `${t.name} ${q} g`);
    names.push(t.name);
  }
  const food = names.length ? `${n(d.grams) ? "Nutrecan + " : ""}${names.join(", ")}` : "Nutrecan con Salmón";
  return { food, kcal: Math.round(kcal), parts };
}

/** Muestra u oculta los campos según el tipo elegido y recalcula las calorías. */
export function updateFoodForm() {
  const box = $("#dynamicFields");
  if (!box || !box.querySelector("[name=snackFood]")) return;
  const kind = box.querySelector("[name=kind]").value;
  const treat = /snack|premio/i.test(kind);
  box.querySelectorAll("[data-food-group]").forEach(el => {
    const g = el.dataset.foodGroup;
    el.hidden = g === "regular" ? treat : g === "snack" ? !treat : !treat || box.querySelector("[name=snackFood]").value !== "Otro";
  });
  const data = Object.fromEntries([...box.querySelectorAll("[name]")].map(el => [el.name, el.value]));
  const meal = computeMeal(data);
  const kcalInput = box.querySelector("[name=kcal]");
  if (!kcalInput.dataset.manual) kcalInput.value = meal.kcal || "";
  const info = $("#foodPreview");
  if (info) {
    const unknown = treat && data.snackFood && !SNACKS.find(([s]) => s === data.snackFood)?.[1];
    info.innerHTML = treat
      ? unknown
        ? "Escribe las calorías aproximadas (en la etiqueta o en internet): así cuentan en el total del día."
        : `≈ <b>${meal.kcal || 0} kcal</b>${isTrainingTreat(data) ? " · cuenta como premio de entrenamiento" : ""}. Los premios no deberían pasar del 10% de las calorías del día.`
      : `≈ <b>${meal.kcal || 0} kcal</b>${n(data.grams) ? ` · ${(Math.round((n(data.grams) / BASE_FOOD.cupGrams) * 10) / 10).toLocaleString("es")} taza(s) de Nutrecan` : ""}${
          n(data.toppingEgg) ? " · la cáscara del huevo aporta calcio" : ""
        }`;
  }
}

/** Opciones del selector de snacks. */
export const snackOptions = () =>
  '<option value="">Elige un snack o premio</option>' + SNACKS.map(([s, k]) => `<option value="${esc(s)}">${esc(s)}${k ? ` · ${k} kcal/100 g` : ""}</option>`).join("");

/** Gramos sugeridos de Nutrecan para la siguiente comida (meta del día repartida entre las comidas). */
export function suggestedMealGrams(goalGrams, mealsPerDay) {
  if (!goalGrams) return "";
  const meals = Math.max(1, mealsPerDay || 2);
  const eaten = liveRecords("food")
    .filter(r => r.data.date === todayISO() && !isTreat(r.data))
    .reduce((s, r) => s + n(r.data.grams), 0);
  const left = Math.max(0, goalGrams - eaten);
  return left ? Math.round(Math.min(left, goalGrams / meals) / 5) * 5 : "";
}
