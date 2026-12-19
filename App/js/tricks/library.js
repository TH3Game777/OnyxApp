// Escuela de tu perro: biblioteca de trucos y programas de entrenamiento con refuerzo positivo.
// Contenido propio de OnyxApp. Funciona sin conexión: viaja dentro de la app.
//
// Cada truco: id, name, cat, level (1 principiante · 2 intermedio · 3 avanzado), difficulty (1–10),
// minutes (duración sugerida de sesión), cue (señal), needs (qué preparar), prereq (ids),
// steps [{ t, d }], tips [], mistakes [], exam (criterio para darlo por aprendido).
// Los ids y nombres de los 9 trucos originales se conservan para no perder el historial de prácticas.

export const TRICK_CATEGORIES = [
  { id: "basicos", label: "Básicos", icon: "🎓" },
  { id: "modales", label: "Modales en casa", icon: "🏠" },
  { id: "paseo", label: "Paseo y manejo", icon: "🦮" },
  { id: "enfoque", label: "Enfoque y autocontrol", icon: "🎯" },
  { id: "trucos", label: "Trucos para lucirse", icon: "⭐" },
  { id: "mente", label: "Mente y olfato", icon: "🧠" },
  { id: "cuidado", label: "Cuidados sin estrés", icon: "🩺" },
];

export const LEVELS = { 1: "Principiante", 2: "Intermedio", 3: "Avanzado" };

export const TRICKS = [
  // ---------------------------------------------------------------- BÁSICOS
  {
    id: "attention-name", name: "Atención al nombre", cat: "basicos", level: 1, difficulty: 1, minutes: 3, cue: "Nombre de tu perro",
    needs: ["Premios pequeños", "Lugar tranquilo"], prereq: [],
    steps: [
      { t: "Prepara 10 premios", d: "Trocitos del tamaño de una lenteja, que le encanten. Empieza en un sitio sin distracciones." },
      { t: "Di su nombre una vez", d: "Voz alegre, una sola vez. No lo repitas si no mira." },
      { t: "Marca y premia", d: "En el instante en que te mire, haz clic (o di «¡sí!») y dale el premio cerca de tu cara." },
      { t: "Repite 5 veces y termina", d: "Cambia de lugar de la casa. Termina siempre mientras siga con ganas." },
    ],
    tips: ["Usa su nombre solo para cosas buenas: nunca para regañar.", "Si no mira, haz un sonido suave y premia el primer giro de cabeza."],
    mistakes: ["Repetir el nombre muchas veces («Max, Max, MAX»).", "Llamarlo para algo que no le gusta (bañarlo, irse del parque)."],
    exam: "Te mira en menos de 2 segundos, 5 de 5 veces, en 3 lugares distintos.",
  },
  {
    id: "clicker-intro", name: "Cargar el clicker", cat: "basicos", level: 1, difficulty: 1, minutes: 3, cue: "Clic",
    needs: ["Clicker (o el de la app)", "Premios pequeños"], prereq: [],
    steps: [
      { t: "Clic y premio", d: "Haz clic y en menos de un segundo dale un premio. No le pidas nada todavía." },
      { t: "Repite 10 a 15 veces", d: "Varía el momento: a veces cuando está de pie, a veces echado. El clic siempre significa premio." },
      { t: "Comprueba", d: "Haz clic cuando esté distraído: si gira la cabeza buscando el premio, el clicker está cargado." },
    ],
    tips: ["El clic marca el momento exacto del acierto: después siempre llega el premio, aunque te equivoques al hacer clic.", "Si el sonido lo asusta, usa el clic suave de la app o una palabra corta como «¡sí!»."],
    mistakes: ["Hacer clic sin premiar.", "Usar el clicker para llamarlo."],
    exam: "Busca el premio al oír el clic, 5 de 5 veces, aunque esté mirando otra cosa.",
  },
  {
    id: "sit", name: "Sentado", cat: "basicos", level: 1, difficulty: 2, minutes: 5, cue: "Sentado",
    needs: ["Premios pequeños"], prereq: ["attention-name"],
    steps: [
      { t: "Premio en la nariz", d: "Pon un premio frente a su nariz, sin dejar que lo coma." },
      { t: "Sube la mano despacio", d: "Lleva la mano hacia arriba y un poco hacia atrás, por encima de su cabeza. Al seguir el premio con la nariz, la cadera baja sola." },
      { t: "Marca al tocar el suelo", d: "Clic o «¡sí!» en el instante en que la cadera toca el suelo, y premia." },
      { t: "Quita el premio de la mano", d: "Haz el mismo gesto con la mano vacía y premia desde la otra mano o el bolsillo." },
      { t: "Añade la palabra", d: "Di «sentado» justo antes del gesto. Con el tiempo, solo la palabra bastará." },
    ],
    tips: ["Si salta, tu mano está muy alta: mantenla a pocos centímetros de su nariz.", "Si retrocede en vez de sentarse, practica con la cola cerca de una pared."],
    mistakes: ["Empujarle la cadera hacia abajo.", "Repetir «sentado, sentado, sentado»."],
    exam: "Se sienta con la palabra (sin gesto) 4 de 5 veces, en 2 lugares diferentes.",
  },
  {
    id: "down", name: "Echado", cat: "basicos", level: 1, difficulty: 3, minutes: 5, cue: "Echado",
    needs: ["Premios pequeños", "Superficie cómoda"], prereq: ["sit"],
    steps: [
      { t: "Empieza sentado", d: "Pídele «sentado» y ten un premio en la mano cerrada frente a su nariz." },
      { t: "Baja la mano en L", d: "Baja la mano recto hasta el suelo, entre sus patas delanteras, y luego aléjala despacio por el suelo." },
      { t: "Marca cuando los codos toquen", d: "Clic en cuanto pecho y codos toquen el suelo. Premia en el suelo, entre sus patas." },
      { t: "Mano vacía y palabra", d: "Repite el gesto sin premio en la mano y añade «echado» justo antes." },
    ],
    tips: ["Al principio premia también que baje la cabeza o un codo: avanza por pasos pequeños.", "Una alfombra ayuda: muchos perros no se echan en piso frío o resbaloso."],
    mistakes: ["Empujarle los hombros.", "Sesiones largas: este truco cansa; máximo 5 minutos."],
    exam: "Se echa con la palabra 4 de 5 veces y se queda echado 3 segundos.",
  },
  {
    id: "come", name: "Ven al llamado", cat: "basicos", level: 2, difficulty: 3, minutes: 5, cue: "Ven",
    needs: ["Premios de alto valor", "Ayudante (opcional)"], prereq: ["attention-name"],
    steps: [
      { t: "A un metro, en casa", d: "Di «Max, ven» con voz alegre, agáchate y abre los brazos. Al llegar: clic y un premio muy bueno." },
      { t: "Juego del ping-pong", d: "Dos personas a pocos metros se turnan para llamarlo. Cada llegada vale un premio y una fiesta." },
      { t: "Toca el collar", d: "Cuando llegue, toca suavemente su collar antes de premiar: así aprende que acercarse del todo es parte del ejercicio." },
      { t: "Aumenta distancia y distracción", d: "Pasa a otra habitación, luego al patio, luego a un parque con correa larga." },
    ],
    tips: ["El llamado tiene que ser siempre lo mejor del día: premios especiales solo para «ven».", "Si no viene, no repitas: corre en dirección contraria o haz un sonido divertido."],
    mistakes: ["Regañarlo cuando por fin llega (aunque haya tardado).", "Llamarlo solo para terminar la diversión."],
    exam: "Viene a la primera llamada 5 de 5 veces desde otra habitación, y 4 de 5 con correa larga en el parque.",
  },
  {
    id: "stay", name: "Quieto por unos segundos", cat: "basicos", level: 2, difficulty: 4, minutes: 5, cue: "Quieto",
    needs: ["Premios pequeños"], prereq: ["sit"],
    steps: [
      { t: "Sentado y mano de «alto»", d: "Pídele sentado, muestra la palma de la mano y di «quieto»." },
      { t: "Un segundo", d: "Espera un segundo, clic y premio mientras sigue sentado. Luego di una palabra de liberación como «listo»." },
      { t: "Las 3 D, de una en una", d: "Aumenta solo una cosa a la vez: Duración (segundos), Distancia (pasos) o Distracción. Si falla, vuelve al nivel anterior." },
      { t: "Siempre libéralo", d: "Termina cada repetición con «listo»: él aprende que puede moverse cuando tú lo dices, no antes." },
    ],
    tips: ["Vuelve tú hacia él para premiar; no lo llames desde el «quieto».", "Pocos aciertos seguidos y sube: 3 aciertos, sube un poco."],
    mistakes: ["Subir duración y distancia a la vez.", "Olvidar la palabra de liberación."],
    exam: "Se queda 30 segundos sentado mientras das 3 pasos atrás, 4 de 5 veces.",
  },
  {
    id: "release", name: "Palabra de liberación", cat: "basicos", level: 1, difficulty: 2, minutes: 3, cue: "Listo",
    needs: ["Premios pequeños"], prereq: ["sit"],
    steps: [
      { t: "Pide sentado", d: "Sin premiar todavía." },
      { t: "Di «listo» y muévete", d: "Di «listo» y da un paso atrás para animarlo a levantarse. Cuando se levante, premia." },
      { t: "Úsala en todo", d: "Al terminar cualquier posición (sentado, echado, quieto), di «listo». Así sabe cuándo terminó el ejercicio." },
    ],
    tips: ["Elige una palabra que no uses en conversaciones: «listo», «libre» o «ok»."],
    mistakes: ["Dejar que se libere solo: así no aprende a mantener posiciones."],
    exam: "Mantiene la posición hasta oír «listo», 5 de 5 veces.",
  },

  // ---------------------------------------------------------------- MODALES
  {
    id: "place", name: "A tu cama", cat: "modales", level: 2, difficulty: 4, minutes: 5, cue: "A tu cama",
    needs: ["Su cama o tapete", "Premios pequeños"], prereq: ["down"],
    steps: [
      { t: "Premia cualquier interés", d: "Pon el tapete en el suelo. Clic cada vez que lo mire, lo pise o lo huela, y lanza el premio sobre el tapete." },
      { t: "Cuatro patas encima", d: "Espera a que se suba con las cuatro patas antes de marcar." },
      { t: "Echado en la cama", d: "Cuando esté encima, pide «echado» y premia varias veces seguidas mientras siga ahí." },
      { t: "Añade la señal y distancia", d: "Di «a tu cama» y señálala. Aléjate un paso más cada vez." },
      { t: "Úsalo en la vida real", d: "Cuando suene el timbre o comas: «a tu cama» y premia que se quede." },
    ],
    tips: ["Un tapete portátil sirve como «cama» en casas ajenas, cafés o el veterinario."],
    mistakes: ["Usar la cama como castigo.", "Pedir demasiado tiempo al principio."],
    exam: "Va a su cama desde 3 metros con la señal y se queda echado 1 minuto.",
  },
  {
    id: "no-jump", name: "Saludar sin saltar", cat: "modales", level: 2, difficulty: 5, minutes: 5, cue: "—",
    needs: ["Premios pequeños", "Ayudante"], prereq: ["sit"],
    steps: [
      { t: "Saltar no tiene premio", d: "Si salta, gira y cruza los brazos en silencio. Sin mirarlo, sin tocarlo, sin hablar." },
      { t: "Cuatro patas en el suelo = premio", d: "En cuanto las cuatro patas toquen el suelo, clic y premio bajito, a la altura de su nariz." },
      { t: "Pide sentado al llegar", d: "Cuando alguien entra, pide «sentado» antes de que salte y premia mucho." },
      { t: "Practica con visitas", d: "Un ayudante entra y sale varias veces: solo se acerca a saludar si tu perro está sentado o con las patas en el suelo." },
    ],
    tips: ["Todos en casa deben hacerlo igual, si no el salto sigue funcionando.", "Saluda con calma al llegar: la emoción dispara el salto."],
    mistakes: ["Empujarlo o levantar la rodilla: para él es parte del juego.", "Saludarlo con mucha euforia en la puerta."],
    exam: "Recibe a una visita con las 4 patas en el suelo o sentado, 4 de 5 veces.",
  },
  {
    id: "wait-door", name: "Esperar en la puerta", cat: "modales", level: 2, difficulty: 4, minutes: 5, cue: "Espera",
    needs: ["Correa", "Premios pequeños"], prereq: ["stay"],
    steps: [
      { t: "Con correa, frente a la puerta", d: "Pide «espera» y toca la manija. Si se queda, clic y premio." },
      { t: "Abre poco a poco", d: "Abre unos centímetros. Si se lanza, ciérrala con suavidad (sin atraparlo). Si espera, premia." },
      { t: "Puerta abierta", d: "Con la puerta del todo abierta, cuenta 3 segundos y libéralo con «listo» para salir juntos." },
    ],
    tips: ["Hazlo también en la puerta del carro: puede salvarle la vida."],
    mistakes: ["Practicar sin correa en puertas que dan a la calle."],
    exam: "Espera con la puerta abierta 5 segundos hasta oír «listo», 5 de 5 veces.",
  },
  {
    id: "drop-it", name: "Suelta", cat: "modales", level: 2, difficulty: 4, minutes: 5, cue: "Suelta",
    needs: ["Juguete que le guste", "Premios de alto valor"], prereq: [],
    steps: [
      { t: "Intercambio", d: "Mientras tiene un juguete, pon un premio frente a su nariz. Cuando abra la boca para tomarlo, clic y dale el premio." },
      { t: "Devuelve el juguete", d: "Devuélveselo de inmediato: así aprende que soltar no significa perderlo." },
      { t: "Añade «suelta»", d: "Di «suelta» justo antes de mostrar el premio." },
      { t: "Sin premio a la vista", d: "Di «suelta» con la mano vacía; cuando suelte, saca el premio del bolsillo." },
    ],
    tips: ["Esto evita peleas por objetos y puede salvarlo si toma algo peligroso en la calle."],
    mistakes: ["Perseguirlo para quitarle cosas: aprende a huir con ellas.", "Jalar el juguete de su boca."],
    exam: "Suelta un juguete con la palabra 5 de 5 veces, sin premio visible.",
  },

  // ---------------------------------------------------------------- PASEO
  {
    id: "loose-leash", name: "Caminar con correa sin tensión", cat: "paseo", level: 2, difficulty: 5, minutes: 8, cue: "Vamos",
    needs: ["Arnés o collar cómodo", "Correa de 2 m", "Premios pequeños"], prereq: ["attention-name", "come"],
    steps: [
      { t: "Premia la posición", d: "En casa, cada vez que esté a tu lado con la correa floja, clic y premio a la altura de tu pierna." },
      { t: "Si tira, te detienes", d: "En cuanto la correa se tense, quédate quieto como un árbol. Cuando afloje (o te mire), clic, premio y avanza." },
      { t: "Cambios de dirección", d: "Si tira mucho, da media vuelta alegremente. Premia cuando vuelva a tu lado." },
      { t: "Paseos cortos de práctica", d: "5 a 10 minutos de práctica intencional, y luego un rato de olfateo libre como premio." },
    ],
    tips: ["La correa floja tiene forma de «J».", "Olfatear es su premio favorito: «ve a oler» con correa floja también es recompensa."],
    mistakes: ["Dar tirones con la correa.", "Seguir caminando cuando tira: así aprende que tirar funciona."],
    exam: "Camina 50 metros por la calle con la correa floja, deteniéndose contigo si te paras.",
  },
  {
    id: "heel", name: "Junto", cat: "paseo", level: 3, difficulty: 7, minutes: 6, cue: "Junto",
    needs: ["Premios pequeños"], prereq: ["loose-leash", "hand-target"],
    steps: [
      { t: "Posición junto a tu pierna", d: "Con la mano cerca de tu pierna izquierda, atráelo para que su hombro quede junto a tu rodilla. Clic y premio ahí." },
      { t: "Un paso", d: "Da un paso: si se mantiene en posición, clic y premio. Luego dos, luego tres." },
      { t: "Giros y paradas", d: "Practica girar y detenerte. Al detenerte, puede sentarse a tu lado." },
      { t: "Señal", d: "Di «junto» antes de empezar a caminar. Libéralo con «listo»." },
    ],
    tips: ["Es útil para cruzar calles, pasar junto a otros perros o lugares estrechos; no para todo el paseo."],
    mistakes: ["Pedir junto durante paseos largos: es agotador para él."],
    exam: "Camina 20 pasos en junto con 2 giros y una parada, 3 de 3 veces.",
  },
  {
    id: "leave-it", name: "Deja un objeto", cat: "paseo", level: 2, difficulty: 5, minutes: 5, cue: "Déjalo",
    needs: ["Premios de bajo y alto valor"], prereq: ["hand-target"],
    steps: [
      { t: "Mano cerrada", d: "Muestra un premio en el puño cerrado. Deja que lama y empuje: no abras. Cuando se aparte, clic y premio de la OTRA mano." },
      { t: "Mano abierta", d: "Repite con la mano abierta: si se acerca, ciérrala. Si espera o te mira, clic y premio." },
      { t: "En el suelo", d: "Pon el premio en el suelo y cúbrelo con el pie si se lanza. Premia que lo ignore y te mire." },
      { t: "Añade «déjalo» y sal a la calle", d: "Practica con correa cerca de cosas que suele recoger." },
    ],
    tips: ["Nunca le des el objeto que dejó: el premio viene de ti.", "Es una de las habilidades más importantes contra intoxicaciones en la calle."],
    mistakes: ["Gritarle «¡no!» cuando ya lo tiene en la boca (eso es «suelta»)."],
    exam: "Ignora un premio en el suelo a medio metro al oír «déjalo», 5 de 5 veces.",
  },
  {
    id: "emergency-stop", name: "Alto de emergencia", cat: "paseo", level: 3, difficulty: 8, minutes: 5, cue: "Alto",
    needs: ["Premios de alto valor", "Correa larga"], prereq: ["down", "stay"],
    steps: [
      { t: "Echado a distancia corta", d: "A un metro de ti, pide «alto» con la mano levantada y espera a que se eche o se detenga. Lanza el premio hacia él (no hacia ti)." },
      { t: "Mientras camina hacia ti", d: "Cuando venga caminando, di «alto». Si se detiene, clic y lanza el premio a sus patas." },
      { t: "Con correa larga, al aire libre", d: "Aumenta distancia y velocidad poco a poco, siempre con correa larga por seguridad." },
    ],
    tips: ["Úsalo solo en emergencias reales y practícalo mucho en calma: un alto bien entrenado lo puede salvar de un carro."],
    mistakes: ["Practicar sin correa demasiado pronto."],
    exam: "Se detiene a la primera señal mientras trota hacia ti desde 5 metros, 4 de 5 veces.",
  },

  // ---------------------------------------------------------------- ENFOQUE
  {
    id: "hand-target", name: "Toca mi mano", cat: "enfoque", level: 1, difficulty: 2, minutes: 4, cue: "Toca",
    needs: ["Premios pequeños"], prereq: [],
    steps: [
      { t: "Muestra la palma", d: "Pon la mano abierta a 10 cm de su nariz. La curiosidad hará que la huela." },
      { t: "Marca el toque", d: "Clic en el instante en que su nariz toque tu mano y premia con la otra mano." },
      { t: "Cambia la posición", d: "Mano arriba, abajo, a un lado y un poco más lejos, para que tenga que moverse." },
      { t: "Añade «toca»", d: "Di la palabra justo antes de mostrar la mano." },
    ],
    tips: ["Este truco es la base de muchos otros: giro, junto, subir a la báscula o a la mesa del veterinario."],
    mistakes: ["Mover la mano hacia su nariz: él debe venir a la mano."],
    exam: "Toca tu mano a 1 metro de distancia con la palabra, 5 de 5 veces.",
  },
  {
    id: "look-at-me", name: "Mírame", cat: "enfoque", level: 1, difficulty: 2, minutes: 3, cue: "Mírame",
    needs: ["Premios pequeños"], prereq: ["attention-name"],
    steps: [
      { t: "Premio entre los ojos", d: "Lleva un premio de su nariz a tus ojos. Cuando haga contacto visual, clic y premio." },
      { t: "Brazo extendido", d: "Sostén el premio con el brazo estirado a un lado. Espera: cuando deje de mirar el premio y te mire a ti, clic." },
      { t: "Duración", d: "Espera 2, 3, 5 segundos de mirada antes de marcar." },
    ],
    tips: ["Útil para pasar junto a otros perros o distracciones en el paseo."],
    mistakes: ["Obligarlo a mirarte tomándole la cabeza."],
    exam: "Mantiene la mirada 5 segundos con un premio en tu mano extendida.",
  },
  {
    id: "impulse-bowl", name: "Esperar la comida", cat: "enfoque", level: 1, difficulty: 3, minutes: 3, cue: "Espera",
    needs: ["Su plato con comida"], prereq: ["sit"],
    steps: [
      { t: "Plato arriba, pide sentado", d: "Sostén el plato a la altura de tu pecho y pide sentado." },
      { t: "Baja poco a poco", d: "Empieza a bajar el plato. Si se levanta, vuelve a subirlo sin decir nada. Si se queda, sigue bajando." },
      { t: "Plato en el suelo", d: "Con el plato en el suelo, espera 1 a 2 segundos y di «listo»." },
    ],
    tips: ["Aprovecha cada comida: es la sesión de autocontrol más fácil del día."],
    mistakes: ["Hacerlo esperar mucho tiempo: 2 o 3 segundos bastan."],
    exam: "Espera sentado con el plato en el suelo hasta oír «listo», 5 de 5 comidas.",
  },
  {
    id: "settle", name: "Relajarse en la manta", cat: "enfoque", level: 2, difficulty: 4, minutes: 10, cue: "Tranquilo",
    needs: ["Manta", "Premios pequeños", "Algo para ti (libro, celular)"], prereq: ["place"],
    steps: [
      { t: "Siéntate con la manta", d: "Ponte en una silla con la manta junto a ti y tu perro con correa corta." },
      { t: "Premia la calma", d: "No le pidas nada. Premia en silencio cada señal de calma: echarse, apoyar la cabeza, suspirar, cambiar a una cadera." },
      { t: "Cada vez menos premios", d: "Espacia los premios a medida que se relaja." },
    ],
    tips: ["Ideal para cafés, el veterinario o cuando hay visitas.", "Haz esta práctica después de un paseo, no antes."],
    mistakes: ["Premiar con voz muy emocionada: lo activa."],
    exam: "Se relaja 10 minutos en la manta en un lugar nuevo.",
  },

  // ---------------------------------------------------------------- TRUCOS
  {
    id: "spin", name: "Giro", cat: "trucos", level: 1, difficulty: 3, minutes: 4, cue: "Gira",
    needs: ["Premios pequeños"], prereq: ["hand-target"],
    steps: [
      { t: "Cuarto de vuelta", d: "Con un premio en la nariz, lleva tu mano en círculo a un lado. Premia el primer cuarto de vuelta." },
      { t: "Media vuelta y vuelta completa", d: "Pide un poco más cada vez hasta que complete el círculo." },
      { t: "Gesto más pequeño", d: "Haz el círculo con la mano vacía y cada vez más pequeño, hasta que baste un giro del dedo." },
      { t: "Otro lado", d: "Enseña el giro al otro lado con otra palabra (por ejemplo «vuelta»)." },
    ],
    tips: ["Es un buen calentamiento antes de otros trucos."],
    mistakes: ["Hacer muchos giros seguidos: pueden marearlo."],
    exam: "Gira con la señal pequeña de la mano 4 de 5 veces.",
  },
  {
    id: "paw", name: "Dame la pata", cat: "trucos", level: 1, difficulty: 2, minutes: 4, cue: "Pata",
    needs: ["Premios pequeños"], prereq: ["sit"],
    steps: [
      { t: "Premio en el puño", d: "Sentado, pon el puño cerrado con un premio cerca de una de sus patas." },
      { t: "Marca el levantamiento", d: "La mayoría de los perros intentan sacarlo con la pata. Clic al primer movimiento y premia." },
      { t: "Mano abierta", d: "Ofrece la palma abierta. Clic cuando apoye la pata en ella." },
      { t: "Señal y la otra pata", d: "Di «pata» antes. Luego enseña la otra con otra palabra («la otra»)." },
    ],
    tips: ["Sirve después para revisarle las patas y cortarle las uñas."],
    mistakes: ["Tomarle la pata a la fuerza."],
    exam: "Da la pata con la palabra 5 de 5 veces y cada pata por separado.",
  },
  {
    id: "high-five", name: "Choca esos cinco", cat: "trucos", level: 1, difficulty: 3, minutes: 4, cue: "Choca",
    needs: ["Premios pequeños"], prereq: ["paw"],
    steps: [
      { t: "Pide pata", d: "Ofrece la mano para «pata» pero un poco más alta y con la palma vertical." },
      { t: "Sube la mano", d: "Poco a poco, sube la mano hasta que choque la palma." },
      { t: "Nueva señal", d: "Di «choca» con la mano en alto." },
    ],
    tips: ["Es un truco que encanta a niños y visitas: haz que practiquen."],
    mistakes: [],
    exam: "Choca la mano en alto con la palabra 4 de 5 veces.",
  },
  {
    id: "bow", name: "Reverencia", cat: "trucos", level: 2, difficulty: 5, minutes: 4, cue: "Saluda",
    needs: ["Premios pequeños"], prereq: ["down"],
    steps: [
      { t: "Desde de pie", d: "Con tu perro de pie, lleva un premio desde su nariz hacia el suelo, entre sus patas delanteras." },
      { t: "Pecho abajo, cola arriba", d: "Marca en el instante en que baja el pecho y los codos con la cadera aún arriba, antes de que se eche." },
      { t: "Sostén la cadera si hace falta", d: "Puedes poner un brazo suave bajo su barriga para que no se eche, sin forzar." },
      { t: "Señal", d: "Di «saluda» y ve retirando el premio de la mano." },
    ],
    tips: ["Captúralo también cuando lo haga solo al estirarse por la mañana."],
    mistakes: ["Marcar tarde, cuando ya se echó."],
    exam: "Hace la reverencia con la palabra 4 de 5 veces.",
  },
  {
    id: "roll-over", name: "Rueda", cat: "trucos", level: 2, difficulty: 6, minutes: 5, cue: "Rueda",
    needs: ["Premios pequeños", "Superficie blanda"], prereq: ["down"],
    steps: [
      { t: "Echado de lado", d: "Desde echado, lleva un premio de su nariz hacia su hombro. Premia cuando se incline sobre una cadera." },
      { t: "Panza arriba", d: "Sigue llevando el premio por encima de su hombro hacia el lomo. Premia cuando quede panza arriba." },
      { t: "Vuelta completa", d: "Continúa el movimiento hasta que termine la vuelta. Premia mucho." },
      { t: "Gesto y palabra", d: "Haz un círculo con la mano y di «rueda»." },
    ],
    tips: ["Practica sobre alfombra o pasto. Si no le gusta estar panza arriba, ve más despacio."],
    mistakes: ["Empujarlo para que ruede."],
    exam: "Rueda completo con la palabra y el gesto 4 de 5 veces.",
  },
  {
    id: "play-dead", name: "Hazte el muerto", cat: "trucos", level: 3, difficulty: 7, minutes: 5, cue: "¡Bang!",
    needs: ["Premios pequeños"], prereq: ["roll-over", "stay"],
    steps: [
      { t: "Echado de lado", d: "Igual que el primer paso de «rueda», pero detente cuando quede de lado. Premia en el suelo." },
      { t: "Cabeza en el suelo", d: "Espera a que apoye la cabeza; marca ese momento." },
      { t: "Quietud", d: "Pide que se quede unos segundos antes de liberarlo." },
      { t: "Señal divertida", d: "Haz una «pistola» con los dedos y di «¡bang!»." },
    ],
    tips: ["Encadena con «rueda» para un número completo."],
    mistakes: [],
    exam: "Se queda de lado con la cabeza en el suelo 5 segundos tras «¡bang!».",
  },
  {
    id: "beg", name: "Sentado bonito", cat: "trucos", level: 3, difficulty: 7, minutes: 3, cue: "Bonito",
    needs: ["Premios pequeños"], prereq: ["sit"],
    steps: [
      { t: "Premio sobre la cabeza", d: "Sentado, sube un premio un poco por encima de su nariz. Premia cuando levante una pata delantera." },
      { t: "Ambas patas arriba", d: "Pide un poco más hasta que levante las dos, con el peso en la cadera." },
      { t: "Equilibrio breve", d: "Al principio 1 segundo. Es un ejercicio de fuerza: sesiones muy cortas." },
    ],
    tips: ["Fortalece el abdomen y la espalda. Consulta al veterinario si tiene problemas de columna o cadera."],
    mistakes: ["Hacerlo en cachorros o perros con dolor articular.", "Sesiones largas."],
    exam: "Se mantiene sentado bonito 3 segundos con la palabra.",
  },
  {
    id: "touch-object", name: "Tocar un objeto", cat: "trucos", level: 2, difficulty: 4, minutes: 4, cue: "Toca el…",
    needs: ["Un objeto (pos-it, tapa, campana)", "Premios"], prereq: ["hand-target"],
    steps: [
      { t: "Objeto en la mano", d: "Pon un pos-it en tu palma y pide «toca». Premia el toque." },
      { t: "Objeto solo", d: "Pega el pos-it en el suelo o la pared. Marca cuando lo toque con la nariz." },
      { t: "Transfiere", d: "Pega el pos-it en una campana, el interruptor o la puerta, y luego retíralo." },
    ],
    tips: ["Con este truco puede aprender a tocar una campana para pedir salir."],
    mistakes: [],
    exam: "Toca el objeto indicado a 2 metros de distancia, 4 de 5 veces.",
  },

  // ---------------------------------------------------------------- MENTE Y OLFATO
  {
    id: "find-it", name: "Busca el premio", cat: "mente", level: 1, difficulty: 2, minutes: 5, cue: "Busca",
    needs: ["Premios olorosos"], prereq: [],
    steps: [
      { t: "Lanza a la vista", d: "Di «busca» y lanza un premio al suelo donde lo vea." },
      { t: "Esconde fácil", d: "Mientras espera o alguien lo sostiene, pon el premio detrás de una pata de la silla. «Busca»." },
      { t: "Más difícil", d: "Bajo un cojín, en otra habitación, varios a la vez." },
    ],
    tips: ["15 minutos de olfato cansan tanto como una caminata larga: ideal para días de lluvia."],
    mistakes: ["Ayudarle señalando demasiado: déjalo pensar."],
    exam: "Encuentra 5 premios escondidos en una habitación en menos de 2 minutos.",
  },
  {
    id: "which-hand", name: "¿En qué mano está?", cat: "mente", level: 1, difficulty: 3, minutes: 3, cue: "¿Dónde?",
    needs: ["Premios olorosos"], prereq: ["paw"],
    steps: [
      { t: "Dos puños", d: "Esconde un premio en un puño, cierra ambos y muéstralos a la altura de su nariz." },
      { t: "Marca la elección", d: "Cuando huela o toque con la pata el puño correcto, ábrelo y que coma." },
      { t: "Si se equivoca", d: "Abre la mano vacía con calma y vuelve a empezar." },
    ],
    tips: [],
    mistakes: ["Dejar que se frustre: alterna con aciertos fáciles."],
    exam: "Elige la mano correcta 4 de 5 veces.",
  },
  {
    id: "toy-names", name: "Aprender nombres de juguetes", cat: "mente", level: 3, difficulty: 8, minutes: 5, cue: "Trae la pelota",
    needs: ["Dos juguetes distintos"], prereq: ["drop-it"],
    steps: [
      { t: "Un juguete, un nombre", d: "Juega con un solo juguete diciendo su nombre muchas veces («¡pelota!»)." },
      { t: "Pide ese juguete", d: "Con el juguete en el suelo: «pelota». Cuando lo tome, celebra y juega." },
      { t: "Dos juguetes", d: "Pon la pelota y otro juguete. Pide «pelota»: solo esa elección tiene juego y premio." },
    ],
    tips: ["Hay perros que aprenden decenas de nombres. Avanza muy despacio."],
    mistakes: ["Añadir un tercer juguete antes de dominar dos."],
    exam: "Elige el juguete nombrado entre dos, 4 de 5 veces.",
  },
  {
    id: "shell-game", name: "Juego de los vasos", cat: "mente", level: 2, difficulty: 5, minutes: 4, cue: "¿Dónde está?",
    needs: ["3 vasos plásticos", "Premios"], prereq: ["find-it"],
    steps: [
      { t: "Un vaso", d: "Pon un premio bajo un vaso frente a él. Premia cuando lo toque o lo voltee." },
      { t: "Dos y tres vasos", d: "Añade vasos vacíos. Solo el correcto tiene premio." },
      { t: "Mueve los vasos", d: "Cambia los vasos de lugar despacio." },
    ],
    tips: [],
    mistakes: [],
    exam: "Encuentra el premio entre 3 vasos movidos, 4 de 5 veces.",
  },

  // ---------------------------------------------------------------- CUIDADOS SIN ESTRÉS
  {
    id: "handling", name: "Dejarse revisar", cat: "cuidado", level: 1, difficulty: 3, minutes: 4, cue: "Revisión",
    needs: ["Premios pequeños"], prereq: [],
    steps: [
      { t: "Toque breve, premio", d: "Toca una oreja un segundo, suelta y premia. Lo mismo con patas, boca, cola y barriga." },
      { t: "Más tiempo", d: "Aumenta a 2, 3 y 5 segundos. Levanta el labio para ver las encías." },
      { t: "Simula la consulta", d: "Mira dentro de la oreja con una linterna, cuenta sus respiraciones, ponlo sobre una mesa estable con una toalla." },
    ],
    tips: ["Con esto será mucho más fácil revisar signos vitales en una emergencia.", "Si se aparta, vuelve a un paso más fácil."],
    mistakes: ["Seguir cuando muestra incomodidad (lamerse los labios, voltear la cabeza, ponerse rígido)."],
    exam: "Te deja revisar orejas, encías y las 4 patas con calma.",
  },
  {
    id: "nail-care", name: "Uñas sin miedo", cat: "cuidado", level: 2, difficulty: 5, minutes: 3, cue: "Uñas",
    needs: ["Cortaúñas o lima", "Premios de alto valor"], prereq: ["handling", "paw"],
    steps: [
      { t: "El cortaúñas es bueno", d: "Muéstralo y premia, varias veces, sin tocarlo." },
      { t: "Toque con la herramienta", d: "Toca una uña con el cortaúñas cerrado y premia." },
      { t: "Una uña por día", d: "Corta o lima la puntita de una sola uña y premia mucho. Termina ahí." },
    ],
    tips: ["Si tienes dudas sobre dónde cortar, pide al veterinario que te enseñe."],
    mistakes: ["Cortar todas las uñas en una sesión si está nervioso."],
    exam: "Te deja limar o cortar 4 uñas seguidas con calma.",
  },
  {
    id: "muzzle-love", name: "Aceptar el bozal", cat: "cuidado", level: 2, difficulty: 5, minutes: 3, cue: "Bozal",
    needs: ["Bozal de canasta de su talla", "Premios untables o pequeños"], prereq: ["handling"],
    steps: [
      { t: "Premio dentro del bozal", d: "Pon un premio en el fondo del bozal y deja que meta la nariz para tomarlo. No lo abroches." },
      { t: "Nariz adentro unos segundos", d: "Premia por el frente del bozal mientras mantiene la nariz dentro." },
      { t: "Abrocha y suelta", d: "Abrocha un segundo, premia, quita. Aumenta el tiempo poco a poco." },
    ],
    tips: ["En una emergencia con dolor, un bozal ya conocido evita mordidas sin estresarlo más."],
    mistakes: ["Ponerlo solo en situaciones desagradables."],
    exam: "Mete la nariz por sí solo y lleva el bozal 5 minutos tranquilo.",
  },
  {
    id: "crate", name: "Guacal como lugar seguro", cat: "cuidado", level: 1, difficulty: 3, minutes: 5, cue: "Adentro",
    needs: ["Guacal o transportadora", "Premios"], prereq: [],
    steps: [
      { t: "Puerta abierta, premios dentro", d: "Deja premios dentro del guacal para que entre y salga cuando quiera." },
      { t: "Comidas en el guacal", d: "Sirve su comida dentro, con la puerta abierta." },
      { t: "Puerta cerrada unos segundos", d: "Cierra mientras come, abre antes de que termine. Aumenta despacio." },
    ],
    tips: ["Un guacal conocido hace mucho menos estresantes los viajes, el veterinario y las emergencias."],
    mistakes: ["Usarlo como castigo."],
    exam: "Entra con la palabra y se queda tranquilo 10 minutos con la puerta cerrada.",
  },
];

/** Programas: cursos ordenados al estilo de una escuela canina. */
export const PROGRAMS = [
  { id: "fundamentos", name: "Fundamentos", icon: "🎓", desc: "La base de todo: atención, marcador y posiciones.", tricks: ["clicker-intro", "attention-name", "hand-target", "sit", "release", "down", "stay", "come"] },
  { id: "casa", name: "Buenos modales en casa", icon: "🏠", desc: "Visitas, puertas, comidas y calma.", tricks: ["impulse-bowl", "no-jump", "wait-door", "place", "drop-it", "settle"] },
  { id: "calle", name: "Paseos tranquilos", icon: "🦮", desc: "Correa floja, enfoque y seguridad en la calle.", tricks: ["look-at-me", "loose-leash", "leave-it", "heel", "emergency-stop"] },
  { id: "show", name: "Trucos para lucirse", icon: "⭐", desc: "Diversión, coordinación y vínculo.", tricks: ["paw", "spin", "high-five", "bow", "touch-object", "roll-over", "play-dead", "beg"] },
  { id: "mente", name: "Mente activa", icon: "🧠", desc: "Olfato y juegos para días sin paseo largo.", tricks: ["find-it", "which-hand", "shell-game", "toy-names"] },
  { id: "salud", name: "Cuidados sin estrés", icon: "🩺", desc: "Veterinario, uñas, bozal y guacal sin miedo.", tricks: ["handling", "crate", "muzzle-love", "nail-care"] },
];

/** Logros. `check` recibe las estadísticas calculadas por la vista. */
export const BADGES = [
  { id: "first", icon: "🐾", name: "Primera sesión", desc: "Completaste tu primera sesión", check: s => s.sessions >= 1 },
  { id: "streak3", icon: "🔥", name: "Racha de 3 días", desc: "Entrenaron 3 días seguidos", check: s => s.bestStreak >= 3 },
  { id: "streak7", icon: "🏅", name: "Semana perfecta", desc: "7 días seguidos entrenando", check: s => s.bestStreak >= 7 },
  { id: "learned1", icon: "✅", name: "Primer truco", desc: "Tu perro dominó su primer truco", check: s => s.learned >= 1 },
  { id: "learned5", icon: "🎖️", name: "Cinco trucos", desc: "5 trucos dominados", check: s => s.learned >= 5 },
  { id: "learned15", icon: "🏆", name: "Perro sabio", desc: "15 trucos dominados", check: s => s.learned >= 15 },
  { id: "minutes60", icon: "⏱️", name: "Una hora de escuela", desc: "60 minutos de entrenamiento", check: s => s.minutes >= 60 },
  { id: "program", icon: "🎓", name: "Graduado", desc: "Completaron un programa entero", check: s => s.programsDone >= 1 },
];

export const trickById = Object.fromEntries(TRICKS.map(t => [t.id, t]));
