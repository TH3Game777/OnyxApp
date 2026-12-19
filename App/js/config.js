// Definición de los módulos del diario y contenido inicial (guías de trucos).
export const pawIcon =
  '<svg class="paw-svg" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="17" cy="23" rx="5.5" ry="7.3" transform="rotate(-22 17 23)" fill="currentColor"/><ellipse cx="28" cy="15" rx="5.5" ry="7.3" transform="rotate(-8 28 15)" fill="currentColor"/><ellipse cx="40" cy="15" rx="5.5" ry="7.3" transform="rotate(8 40 15)" fill="currentColor"/><ellipse cx="51" cy="23" rx="5.5" ry="7.3" transform="rotate(22 51 23)" fill="currentColor"/><path d="M17 44c0-8.1 8-16.5 15-16.5S47 35.9 47 44c0 7.2-5.3 11.3-11.8 9.1-2.1-.7-4.3-.7-6.4 0C22.3 55.3 17 51.2 17 44Z" fill="currentColor"/></svg>';

/** Iconos de línea (24×24) por módulo y para acciones. */
const svg = d => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  walks: svg('<path d="M13 4a2 2 0 1 0 0 .01M9 21l2-6 3 3v3M7 12l3-4 4 1 2 3 3 1M11 15l-1-4"/>'),
  food: svg('<path d="M3 12h18a8 5 0 0 1-18 0Z"/><path d="M5 12a7 4 0 0 1 14 0M9 6c1-1 1-2 0-3M14 6c1-1 1-2 0-3"/>'),
  training: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12l7-7M16 5h3v3"/>'),
  tricks: svg('<path d="m12 3 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9Z"/>'),
  medicine: svg('<rect x="3" y="9" width="18" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><path d="m9.3 7.6 4.6 6.6"/>'),
  vaccines: svg('<path d="m17 3 4 4M19 5l-9.5 9.5M14 6l4 4M8 12l4 4M6.5 14.5 3 18l3 3 3.5-3.5M3 21l2-2"/>'),
  firstAid: svg('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M9 6V4h6v2M12 10v6M9 13h6"/>'),
  boarding: svg('<path d="M3 11 12 4l9 7M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'),
  certificates: svg('<path d="M6 3h9l4 4v14H6Z"/><path d="M15 3v4h4M9 12h7M9 16h4"/>'),
  vitals: svg('<path d="M12 20s-7-4.4-8.5-9A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 4c-.4 1.2-1 2.3-1.8 3.3"/><path d="M3 13h4l2-3 3 6 2-3h7"/>'),
  parasites: svg('<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6Z"/><path d="m9 12 2 2 4-4"/>'),
  home: svg('<path d="M3 11 12 4l9 7M6 9.5V20h12V9.5"/>'),
  profile: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14 10h4M14 13h3"/>'),
  report: svg('<path d="M5 3h14v18H5Z"/><path d="M9 3v2h6V3M8 10h8M8 14h8M8 18h5"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>'),
  phone: svg('<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/>'),
  share: svg('<path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/>'),
  alert: svg('<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17v.01"/>'),
};

/** Cada campo: [clave, etiqueta, tipo, opciones separadas por "|"] */
export const MODULES = [
  {
    id: "walks",
    name: "Paseos",
    icon: ICONS.walks,
    description: "Importa los datos de Garmin y registra el tipo de paseo, sus necesidades y tus observaciones.",
    fields: [
      ["title", "Actividad de Garmin", "text"],
      ["date", "Fecha", "date"],
      ["time", "Hora de salida", "time"],
      ["duration", "Duración total (min)", "number"],
      ["movingDuration", "Duración en movimiento (min)", "number"],
      ["distance", "Distancia (km)", "number"],
      ["poopCount", "Veces que hizo popó", "number"],
      ["poopQuality", "Calidad de la popó (1–10)", "select", "—|1|2|3|4|5|6|7|8|9|10"],
      ["floors", "Pisos descendidos", "number"],
      ["descent", "Desnivel descendido (m)", "number"],
      ["ascent", "Desnivel ascendido (m)", "number"],
      ["calories", "Calorías", "number"],
      ["avgHeartRate", "Frecuencia cardíaca media (lpm)", "number"],
      ["steps", "Pasos", "number"],
      [
        "kind",
        "Tipo de paseo",
        "select",
        "Caminata|Juego de perseguir|Juego de jalar|Especial (visita a lugar diferente)",
      ],
      ["place", "Lugar visitado", "text"],
      ["notes", "Observaciones del paseo", "textarea"],
    ],
    garmin: true,
    attachments: true,
  },
  {
    id: "food",
    name: "Comidas y alimentación",
    icon: ICONS.food,
    description:
      "Registra cada comida de Nutrecan con sus toppings, y los snacks o premios (también los de entrenamiento). Las calorías se calculan solas.",
    fields: [
      ["date", "Fecha", "date"],
      ["time", "Hora", "time"],
      ["kind", "Tipo", "select", "Comida regular|Snack o premio"],
      ["moment", "Momento", "select", "Mañana|Tarde-noche|Otra", "regular"],
      ["grams", "Nutrecan con Salmón (g)", "number", "", "regular"],
      ["toppingTuna", "Topping: atún (g)", "number", "", "regular"],
      ["toppingYogurt", "Topping: yogur griego (g)", "number", "", "regular"],
      ["toppingEgg", "Topping: huevo tibio (unidades)", "number", "", "regular"],
      ["snackFood", "Snack o premio", "snack", "", "snack"],
      ["snackOther", "¿Cuál?", "text", "", "snack-other"],
      ["snackGrams", "Cantidad (g)", "number", "", "snack"],
      ["forTraining", "¿Lo usaste en un entrenamiento?", "select", "No|Sí, como premio de entrenamiento", "snack"],
      ["kcal", "Calorías (kcal)", "number"],
      ["notes", "Notas o reacción", "textarea"],
    ],
  },
  {
    id: "training",
    name: "Entrenamientos",
    icon: ICONS.training,
    description: "Sesiones de práctica, actividad, duración, objetivo y avances.",
    fields: [
      ["date", "Fecha", "date"],
      ["time", "Hora", "time"],
      [
        "kind",
        "Tipo de entrenamiento",
        "select",
        "Obediencia|Agilidad|Paseo con correa|Juego|Condición física|Otro",
      ],
      ["duration", "Duración (min)", "number"],
      ["goal", "Objetivo", "text"],
      ["result", "Resultado o progreso", "textarea"],
    ],
  },
  {
    id: "tricks",
    name: "Trucos",
    icon: ICONS.tricks,
    description:
      "Escuela de tu perro: programas, lecciones paso a paso, clicker, sesiones y logros.",
    fields: [
      ["date", "Fecha de práctica", "date"],
      ["trick", "Truco", "text"],
      ["cue", "Señal o comando", "text"],
      ["level", "Progreso", "select", "Por empezar|Practicando|Casi logrado|Aprendido"],
      ["notes", "Notas", "textarea"],
    ],
  },
  {
    id: "medicine",
    name: "Medicinas",
    icon: ICONS.medicine,
    description: "Inventario del botiquín: existencia, vencimiento y uso previsto; no registra tomas.",
    fields: [
      ["medicine", "Medicamento", "text"],
      ["stock", "Existencia", "number"],
      ["unit", "Unidad", "select", "tabletas|cápsulas|ml|frasco|dosis|unidades|otro"],
      ["expiry", "Fecha de vencimiento", "date"],
      ["useFor", "Para qué se usa", "text"],
      ["notes", "Notas de almacenamiento", "textarea"],
    ],
    attachments: true,
  },
  {
    id: "vaccines",
    name: "Vacunas",
    icon: ICONS.vaccines,
    description: "Carnet digital con fechas e imágenes/PDF consultables offline.",
    fields: [
      ["vaccine", "Vacuna", "text"],
      ["date", "Fecha aplicada", "date"],
      ["next", "Próxima dosis", "date"],
      ["vet", "Veterinario o clínica", "text"],
      ["notes", "Notas", "textarea"],
    ],
    attachments: true,
  },
  {
    id: "firstAid",
    name: "Primeros auxilios",
    icon: ICONS.firstAid,
    description: "Guía de emergencias paso a paso, disponible incluso en modo avión.",
    fields: [
      ["topic", "Situación o tema", "text"],
      ["signs", "Señales a observar", "textarea"],
      ["steps", "Qué hacer", "textarea"],
      ["avoid", "Qué evitar", "textarea"],
      ["contact", "Contacto de emergencia", "text"],
      ["notes", "Notas", "textarea"],
    ],
    attachments: true,
  },
  {
    id: "boarding",
    name: "Guardería u hotel",
    icon: ICONS.boarding,
    description:
      "Historial de estancias y actividades, con acceso al enlace temporal de ubicación del AirTag.",
    fields: [
      ["kind", "Tipo de registro", "select", "Estancia|Actividad realizada"],
      ["place", "Guardería u hotel", "text"],
      ["start", "Fecha de ingreso", "date"],
      ["startTime", "Hora de ingreso", "time"],
      ["end", "Fecha de salida", "date"],
      ["endTime", "Hora de salida", "time"],
      ["activity", "Actividades", "textarea"],
      ["contact", "Contacto de la guardería u hotel", "text"],
      ["phone", "Teléfono del lugar", "tel"],
      ["address", "Ubicación", "text"],
      ["driver", "Contacto de transporte", "text"],
      ["driverPhone", "Teléfono del transporte", "tel"],
      ["airtagLink", "Enlace temporal de ubicación en Buscar", "url"],
      ["airtagExpiry", "Vence el enlace del AirTag", "date"],
      ["notes", "Notas o indicaciones", "textarea"],
    ],
    attachments: true,
  },
  {
    id: "certificates",
    name: "Certificados",
    icon: ICONS.certificates,
    description: "Biblioteca visual de documentos de tu perro, disponible offline.",
    fields: [
      ["document", "Nombre del documento", "text"],
      ["notes", "Notas opcionales", "textarea"],
    ],
    attachments: true,
  },
];

// --- Fase 2: salud -------------------------------------------------------------
MODULES.splice(
  MODULES.findIndex(m => m.id === "medicine"),
  0,
  {
    id: "vitals",
    name: "Registros vitales",
    icon: ICONS.vitals,
    description: "Peso, temperatura y signos vitales de tu perro, con su evolución en gráficas.",
    fields: [
      ["date", "Fecha", "date"],
      ["time", "Hora", "time"],
      ["weight", "Peso (kg)", "number"],
      ["temperature", "Temperatura (°C)", "number"],
      ["heartRate", "Frecuencia cardíaca (lpm)", "number"],
      ["respRate", "Frecuencia respiratoria (rpm)", "number"],
      ["bodyCondition", "Condición corporal (1 a 9)", "select", "—|1 · Muy delgado|2|3 · Delgado|4|5 · Ideal|6|7 · Sobrepeso|8|9 · Obeso"],
      ["mucosa", "Color de encías", "select", "—|Rosadas (normal)|Pálidas o blancas|Azuladas|Amarillentas|Muy rojas"],
      ["notes", "Observaciones", "textarea"],
    ],
  },
  {
    id: "parasites",
    name: "Desparasitación",
    icon: ICONS.parasites,
    description: "Antiparasitarios internos y externos (pulgas, garrapatas) con aviso de la próxima dosis.",
    fields: [
      ["date", "Fecha aplicada", "date"],
      ["kind", "Tipo", "select", "Interna (parásitos intestinales)|Externa (pulgas y garrapatas)|Interna y externa"],
      ["product", "Producto", "text"],
      ["dose", "Dosis o presentación", "text"],
      ["weightAtDose", "Peso al aplicar (kg)", "number"],
      ["next", "Próxima dosis", "date"],
      ["notes", "Notas", "textarea"],
    ],
    attachments: true,
  }
);

/** Valores de referencia generales para un perro adulto en reposo. */
export const VITAL_RANGES = {
  temperature: { min: 38, max: 39.2, unit: "°C", label: "Temperatura" },
  heartRate: { min: 60, max: 140, unit: "lpm", label: "Frecuencia cardíaca" },
  respRate: { min: 10, max: 30, unit: "rpm", label: "Frecuencia respiratoria" },
};

/** Campos del perfil de tu perro (ficha de emergencia). Se guardan en un solo registro. */
export const PROFILE_ID = "onix-profile";
export const PROFILE_SECTIONS = [
  ["Datos de tu perro", [
    ["name", "Nombre", "text"], ["breed", "Raza", "text"], ["birthDate", "Fecha de nacimiento", "date"],
    ["sex", "Sexo", "select", "—|Macho|Hembra"], ["neutered", "Esterilizado", "select", "—|Sí|No"],
    ["color", "Color y señas particulares", "text"], ["microchip", "Número de microchip", "text"],
  ]],
  ["Salud", [
    ["allergies", "Alergias", "textarea"], ["conditions", "Condiciones o enfermedades", "textarea"],
    ["currentMeds", "Medicamentos actuales", "textarea"], ["bloodType", "Tipo de sangre", "text"],
    ["diet", "Alimentación habitual", "text"], ["healthNotes", "Notas importantes para quien lo cuide", "textarea"],
  ]],
  ["Veterinarios", [
    ["vetName", "Veterinario de cabecera", "text"], ["vetPhone", "Teléfono del veterinario", "tel"],
    ["vetAddress", "Dirección del veterinario", "text"], ["emergencyVetName", "Urgencias 24 horas", "text"],
    ["emergencyVetPhone", "Teléfono de urgencias", "tel"], ["emergencyVetAddress", "Dirección de urgencias", "text"],
  ]],
  ["Contactos", [
    ["owner1Name", "Contacto principal", "text"], ["owner1Phone", "Teléfono", "tel"],
    ["owner2Name", "Contacto alterno", "text"], ["owner2Phone", "Teléfono del contacto alterno", "tel"],
    ["insurance", "Seguro o plan de salud (número de póliza)", "text"],
  ]],
  ["Rutina diaria", [
    ["walkGoal", "Paseos al día (meta)", "number"], ["walkMinutesGoal", "Minutos de paseo al día (meta)", "number"],
    ["foodGoal", "Gramos de comida al día", "number"], ["mealsPerDay", "Comidas al día", "number"],
    ["idealWeight", "Peso ideal (kg, según el veterinario)", "number"],
    ["activityLevel", "Etapa y actividad (para calcular la ración)", "select", "—|Adulto esterilizado|Adulto entero|Muy activo|Bajar de peso|Cachorro|Mayor (senior)"],
  ]],
];

/** Alimento de referencia según la etiqueta. La tabla da gramos al día por peso y actividad. */
export const BASE_FOOD = {
  id: "base-nutrecan-salmon",
  name: "Nutrecan Premium con Salmón",
  brand: "Solla",
  kcal100: 394, protein: 24, fat: 15, fiber: 5, moisture: 12, ash: 8,
  cupGrams: 100, // 1 taza de 250 ml = 100 g
  table: { 1: [25, 25, 30], 5: [80, 90, 110], 10: [130, 145, 180], 25: [270, 300, 370], 45: [420, 465, 575] },
  extraPer5kg: [30, 35, 45],
};

/** Gramos al día según la tabla de la bolsa, interpolando entre pesos. activity: 0 baja, 1 moderada, 2 alta. */
export function labelGrams(kg, activity = 1) {
  const t = BASE_FOOD.table;
  const keys = Object.keys(t).map(Number).sort((a, b) => a - b);
  if (kg > 45) return Math.round(t[45][activity] + ((kg - 45) / 5) * BASE_FOOD.extraPer5kg[activity]);
  if (kg <= keys[0]) return t[keys[0]][activity];
  const hi = keys.find(k => k >= kg);
  const lo = keys[keys.indexOf(hi) - 1];
  return Math.round(t[lo][activity] + ((kg - lo) / (hi - lo)) * (t[hi][activity] - t[lo][activity]));
}

/** Orden inicial del menú. */
export const MODULE_ORDER = ["walks", "food", "training", "tricks", "vitals", "parasites", "medicine", "vaccines", "firstAid", "boarding", "certificates"];

export const moduleMap = Object.fromEntries(MODULES.map((m) => [m.id, m]));

/** Datos nutricionales que se copian de un alimento favorito a cada comida. */
export const NUTRIENT_KEYS = [
  "brand",
  "kcal100",
  "protein",
  "fat",
  "fiber",
  "moisture",
  "ash",
  "calcium",
  "phosphorus",
];

export const STARTER_TRICK_GUIDES = [
  {
    id: "attention-name",
    name: "Atención al nombre",
    category: "Adiestramiento básico",
    difficulty: 1,
    cue: "Nombre de tu perro",
    prerequisiteIds: [],
    steps: [
      "Practica en un sitio tranquilo con premios pequeños.",
      "Di el nombre una sola vez, con voz amable.",
      "En cuanto te mire, marca el acierto con “¡sí!” y dale un premio.",
      "Haz 5 repeticiones y termina mientras siga interesado.",
    ],
  },
  {
    id: "sit",
    name: "Sentado",
    category: "Adiestramiento básico",
    difficulty: 2,
    cue: "Sentado",
    prerequisiteIds: ["attention-name"],
    steps: [
      "Ten un premio cerca de su nariz, sin tocarlo.",
      "Mueve lentamente la mano hacia arriba y hacia atrás; deja que siga el premio y se siente por sí mismo.",
      "Cuando sus caderas toquen el suelo, di “¡sí!” y premia.",
      "Añade la palabra “sentado” justo antes de la señal con la mano. No empujes su cuerpo.",
    ],
  },
  {
    id: "hand-target",
    name: "Toca mi mano",
    category: "Ejercicio de enfoque",
    difficulty: 2,
    cue: "Toca",
    prerequisiteIds: [],
    steps: [
      "Presenta la palma abierta a pocos centímetros de su nariz.",
      "Cuando la huela o la toque, di “¡sí!” y premia con la otra mano.",
      "Retira y vuelve a presentar la palma desde distintas posiciones fáciles.",
      "Cuando lo haga con facilidad, añade la palabra “toca”.",
    ],
  },
  {
    id: "down",
    name: "Echado",
    category: "Adiestramiento básico",
    difficulty: 3,
    cue: "Echado",
    prerequisiteIds: ["sit"],
    steps: [
      "Pídele que se siente en una superficie cómoda.",
      "Acerca un premio a su nariz y bájalo despacio hacia el suelo, entre sus patas delanteras.",
      "Cuando baje los codos y se eche, marca el acierto y premia.",
      "Practica en pasos pequeños; no lo empujes ni tires de sus patas.",
    ],
  },
  {
    id: "come",
    name: "Ven al llamado",
    category: "Adiestramiento básico",
    difficulty: 3,
    cue: "Ven",
    prerequisiteIds: ["attention-name"],
    steps: [
      "Empieza dentro de casa, a uno o dos pasos de distancia.",
      "Di “ven” una sola vez con tono alegre y retrocede unos pasos.",
      "Cuando llegue, toca suavemente su collar, felicítalo y dale varios premios pequeños.",
      "Aumenta la distancia y las distracciones poco a poco. No lo llames para regañarlo.",
    ],
  },
  {
    id: "stay",
    name: "Quieto por unos segundos",
    category: "Adiestramiento básico",
    difficulty: 4,
    cue: "Quieto",
    prerequisiteIds: ["sit"],
    steps: [
      "Pídele que se siente y espera a que te mire.",
      "Di “quieto”, espera un segundo y premia sin que se levante.",
      "Al principio quédate junto a él. Aumenta solo una cosa a la vez: tiempo, distancia o distracción.",
      "Usa una palabra de liberación, como “listo”, para indicarle que puede moverse.",
    ],
  },
  {
    id: "spin",
    name: "Giro",
    category: "Truco",
    difficulty: 3,
    cue: "Gira",
    prerequisiteIds: ["hand-target"],
    steps: [
      "Con un premio junto a su nariz, dibuja despacio un círculo amplio hacia un lado.",
      "Cuando complete el giro, marca el acierto y dale el premio.",
      "Practica hacia ambos lados en sesiones cortas.",
      "Añade “gira” justo antes del movimiento de la mano cuando ya siga la señal.",
    ],
  },
  {
    id: "loose-leash",
    name: "Caminar con correa sin tensión",
    category: "Paseo y manejo",
    difficulty: 5,
    cue: "Junto",
    prerequisiteIds: ["attention-name", "come"],
    steps: [
      "Practica primero en casa o en un lugar tranquilo, con arnés bien ajustado y correa floja.",
      "Premia a tu perro cuando camine cerca de ti y la correa forme una curva.",
      "Si la correa se tensa, detente con calma. Reanuda cuando vuelva hacia ti o afloje la correa.",
      "Aumenta gradualmente el tiempo y las distracciones; deja que olfatee como recompensa.",
    ],
  },
  {
    id: "leave-it",
    name: "Deja un objeto",
    category: "Paseo y manejo",
    difficulty: 5,
    cue: "Déjalo",
    prerequisiteIds: ["hand-target"],
    steps: [
      "Con tu perro a una distancia cómoda, coloca un premio en tu puño cerrado.",
      "Deja que lo huela; cuando aparte el hocico o te mire, marca el acierto y prémialo con otro premio de la otra mano.",
      "Repite hasta que pueda apartarse con facilidad y añade “déjalo”.",
      "Practica después con objetos seguros en el suelo. No uses objetos peligrosos ni le quites cosas a la fuerza.",
    ],
  },
];
