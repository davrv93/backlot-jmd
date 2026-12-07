// Backlot Local: elige un tipo, di de qué trata, toca «Crear video». Sin IA de pago.
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...hijos) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k === "style") n.style.cssText = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos.flat()) if (h != null) n.append(h);
  return n;
};
// Student version (backlot/local/alumno.py): the page lives under a path prefix and only the realistic 3D modes apply.
const RAIZ = document.documentElement;
const BASE = RAIZ.dataset.base || "";
const ALUMNO = RAIZ.dataset.modo === "alumno";
const quieto = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const suave = () => (quieto() ? "auto" : "smooth");

// Fichas del paso 1. «plantilla» arma el pedido; «pref» es la idea que se usa si nada la contradice.
const ICONOS = {
  tutorial: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5"/>',
  mimica: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v6.5M12 14l-3.5 6.5M12 14l3.5 6.5M5.5 5.5 12 10l6.5-4.5"/>',
  cancion: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  cuento: '<path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Z"/><path d="M12 6.5v13"/>',
  novela: '<rect x="3" y="9" width="18" height="11" rx="2"/><path d="m3 9 2.5-5 15 2.5L19 9M8.5 4.6 7 9M14 5.5 12.5 9"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 16.8v.2"/>',
  ranking: '<path d="M3 20h18M5 20v-6h4v6M10 20V8h4v12M15 20v-9h4v9"/>',
  render: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
  anuncio: '<path d="M4 10v4h3l9 5V5l-9 5Z"/><path d="M19 9.5a3.5 3.5 0 0 1 0 5M7 14l1.5 5"/>',
  frase: '<path d="M10 7H6a2 2 0 0 0-2 2v3h4v4H4M20 7h-4a2 2 0 0 0-2 2v3h4v4h-4"/>',
  biblia: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5Z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M12 6.5v7M9.5 9h5"/>',
  escena: '<path d="M3 17.5 8.5 10l3.5 4.5 2.5-3 6.5 6"/><circle cx="16.5" cy="6.5" r="2"/><path d="M3 21h18M6 21l1.5-3.5M18 21l-1.5-3.5"/>',
  cine: '<circle cx="6.5" cy="10" r="2.5"/><path d="M2 21c0-3 2-5 4.5-5S11 18 11 21"/><circle cx="17.5" cy="12" r="2.5"/><path d="M13 21c0-2.5 2-4.5 4.5-4.5S22 18.5 22 21"/><path d="M11 3h8a1.5 1.5 0 0 1 1.5 1.5v2.5A1.5 1.5 0 0 1 19 8.5h-3.5L13 10.5V8.5h-2A1.5 1.5 0 0 1 9.5 7V4.5A1.5 1.5 0 0 1 11 3Z"/>',
};
const icono = (k) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = ICONOS[k];
  return s;
};
const TIPOS = [
  { k: "escena", icono: "escena", nombre: "Escena", desc: "Algo que pasa, animado", cats: ["escena"], pref: "esc-animada", plantilla: "{x}", pista: "un auto pasa por la carretera al atardecer",
    ejemplos: ["un auto pasa por la carretera al atardecer", "una llama camina por la montaña", "un niño corre en el parque", "un barco navega de noche"] },
  { k: "cine", icono: "cine", nombre: "Cine", desc: "Personajes que hablan", cats: ["cine"], pref: "cin-educativo", plantilla: "{x}",
    pista: "una profesora explica qué es la IA y un estudiante pregunta",
    ejemplos: ["una profesora explica qué es la IA y un estudiante pregunta", "una vendedora le muestra a un cliente una botella de agua",
      "un presentador en un auditorio presenta nuestra academia", "dos amigos conversan sobre cómo ahorrar"] },
  { k: "ensenar", icono: "tutorial", nombre: "Tutorial", desc: "Paso a paso", cats: ["tutorial", "educativo"], pref: "tut-paso-a-paso", plantilla: "tutorial de cómo {x}", pista: "preparar ceviche",
    ejemplos: ["preparar ceviche", "usar Excel", "cuidar una planta", "ahorrar cada mes"] },
  { k: "mimica", icono: "mimica", nombre: "Mímica", desc: "Adivinar sin hablar", cats: ["mimica"], pref: "mim-clasica", plantilla: "mímica de {x}", pista: "oficios",
    ejemplos: ["oficios", "animales", "deportes", "emociones"] },
  { k: "cancion", icono: "cancion", nombre: "Canción", desc: "Letra al ritmo", cats: ["cancion"], pref: "can-letra", plantilla: "canción sobre {x}", pista: "el mar",
    ejemplos: ["el mar", "mi barrio", "un cumpleaños", "la amistad"] },
  { k: "cuento", icono: "cuento", nombre: "Cuento", desc: "Narrado", cats: ["cuento"], pref: "cue-infantil", plantilla: "cuento sobre {x}", pista: "un faro en la costa",
    ejemplos: ["un faro en la costa", "una leyenda andina", "una tortuga valiente", "la luna"] },
  { k: "novela", icono: "novela", nombre: "Novela", desc: "Con diálogos", cats: ["novela"], pref: "nov-capitulos", plantilla: "historia de {x}", pista: "una herencia familiar",
    ejemplos: ["una herencia familiar", "un misterio en la oficina", "un viaje al espacio", "dos amigos"] },
  { k: "quiz", icono: "quiz", nombre: "Quiz", desc: "Preguntas y respuestas", cats: ["quiz"], pref: "quiz-trivia", plantilla: "trivia de {x}", pista: "cultura general",
    ejemplos: ["cultura general", "verdadero o falso", "cálculo mental"] },
  { k: "top", icono: "ranking", nombre: "Ranking", desc: "Top con puestos", cats: ["top"], pref: "top-ranking", plantilla: "top 5 de {x}", pista: "lugares de Cusco",
    ejemplos: ["lugares de Cusco", "herramientas de IA", "consejos para ahorrar", "errores al vender"] },
  { k: "3d", icono: "render", nombre: "Render 3D", desc: "Objeto girando", cats: ["render"], pref: "ren-producto", plantilla: "render 3d de {x}", pista: "una botella",
    ejemplos: ["una botella", "una casa", "un planeta", "una joya"] },
  { k: "anuncio", icono: "anuncio", nombre: "Anuncio", desc: "Para vender", cats: ["promo"], pref: "pro-producto", plantilla: "anuncio de {x}", pista: "mi tienda",
    ejemplos: ["el perfume 9PM de AFNAN", "mi tienda", "una oferta", "un evento", "mi curso"] },
  { k: "frase", icono: "frase", nombre: "Frase", desc: "Una idea, bien dicha", cats: ["frase"], pref: "fra-motivacional", plantilla: "frase de {x}", pista: "motivación",
    ejemplos: ["motivación", "gratitud", "felicitación", "fe"] },
  // No lleva paso 2: abre el selector de historias bíblicas (ver «Historias bíblicas» más abajo).
  { k: "biblia", icono: "biblia", nombre: "Historia bíblica", desc: "1000 para niños", selector: true },
];
// Student version: every type, in any look. Only the editorial ad (the 9PM example) is not there.
if (ALUMNO) {
  const anuncio = TIPOS.find((t) => t.k === "anuncio");
  anuncio.ejemplos = anuncio.ejemplos.filter((x) => !x.includes("AFNAN"));
}
const ANIMOS = { alegre: "Alegre", pop: "Pop", epico: "Épica", calma: "Tranquila", misterio: "Misterio", romantico: "Romántica",
  urbano: "Urbana", infantil: "Infantil", cuna: "De cuna", suspenso: "Suspenso", coral: "Coral", drama: "Drama", andino: "Andina" };
const PALETAS = { papel: "Papel", noche: "Noche", neon: "Neón", selva: "Selva", mar: "Mar", dulce: "Dulce", teatro: "Teatro",
  tecno: "Tecno", oro: "Oro", pastel: "Pastel", limon: "Limón", sobrio: "Sobrio" };
const ESCENAS = { portada: "Portada", paso: "Paso", puesto: "Puesto", letra: "Letra", capitulo: "Capítulo", narracion: "Narración",
  dialogo: "Diálogo", giro: "Giro", mimica: "Ronda", pregunta: "Pregunta", cifra: "Cifra", cuenta: "Cuenta regresiva",
  frase: "Frase", cita: "Cita", rasgo: "Detalle", cierre: "Cierre", plano: "Plano", marca: "Apertura con el logo", beneficio: "Beneficio",
  oferta: "Oferta", lista: "Beneficios", contacto: "Cierre con el contacto" };
const BEATS_ES = { pregunta: "Pregunta", concepto: "Concepto", ejemplo: "Ejemplo", aplicacion: "Aplicación", recapitulacion: "Resumen",
  atencion: "Atención", problema: "Problema", presentacion: "Presentación", beneficio: "Beneficio", llamado: "Llamado",
  contexto: "Contexto", desarrollo: "Desarrollo", resolucion: "Resolución", cierre: "Cierre" };
const CAMPOS = { kicker: "Antetítulo", titulo: "Título", sub: "Subtítulo", chips: "Etiquetas, una por línea", num: "Número",
  texto: "Texto", puesto: "Puesto", etiqueta: "Etiqueta", lineas: "Versos, uno por línea", lugar: "Lugar", nombre: "Personaje",
  palabra: "Palabra que hay que adivinar", ronda: "Ronda", categoria: "Categoría", segundos: "Segundos", pregunta: "Pregunta",
  opciones: "Opciones, una por línea", correcta: "Respuesta correcta", valor: "Número", pre: "Antes del número",
  suf: "Después del número", antes: "Precio anterior", autor: "Autor", url: "Contacto", rotulo: "Rótulo", vinetas: "Viñetas, una por línea",
  cifra: "Cifra", texto_lineas: "Texto, un renglón por línea", titulo_lineas: "Título, un renglón por línea", precio: "Precio",
  qr: "Enlace del QR", accion: "Llamado a la acción", items: "Beneficios, uno por línea", rubro: "Rubro" };
const OCULTOS = new Set(["coro", "chat", "linea", "lado", "comillas", "dec"]);
// Lo que sale de «Tu empresa» se cambia en su formulario, no en el guion (el QR y el logo dependen de esos datos).
const OCULTOS_TIPO = { marca: ["nombre", "rubro"], contacto: ["nombre", "whatsapp", "web", "direccion", "qr_texto"] };
const SUGERIBLE = { portada: ["titulo"], capitulo: ["titulo"], paso: ["titulo", "texto"], puesto: ["titulo", "texto"], rasgo: ["titulo", "texto"],
  frase: ["texto"], cierre: ["titulo", "texto"], cita: ["lineas"], dialogo: ["texto"], letra: ["lineas"], mimica: ["palabra"] };
const FASES = ["voz", "musica", "armado", "render"];
const MENSAJES = { cola: "Preparando…", voz: "Grabando la narración…", musica: "Componiendo la música…", armado: "Armando las escenas…",
  render: "Renderizando…" };

const estado = { catalogo: null, tipo: null, analisis: null, plan: null, idea: null, version: 0, ediciones: {}, fotos: {}, producto: "", sondeo: null,
  filtro: "todas", voces: null, ultimo: null };

// «Tu empresa»: los datos del negocio, guardados solo en este navegador. La semilla hace cada versión repetible.
const EMPRESA_CLAVE = "backlot-empresa-v1";
function leerEmpresa() {
  try { const d = JSON.parse(localStorage.getItem(EMPRESA_CLAVE) || "null"); return d && d.nombre && d.producto ? d : null; } catch { return null; }
}
const empresa = { datos: leerEmpresa(), activa: false, forzar: false, semilla: 0, historial: [], ideaBase: null, formato: "vertical", calidad: "alta", mood: null };

async function api(ruta, cuerpo) {
  const r = await fetch(ruta.startsWith("/") ? BASE + ruta : ruta, cuerpo === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.detail || `El servidor respondió ${r.status}.`);
  return d;
}

function conResaltado(html) {
  const nodos = [];
  let dentro = false;
  for (const p of String(html || "").split(/(<b>|<\/b>)/)) {
    if (p === "<b>") dentro = true;
    else if (p === "</b>") dentro = false;
    else if (p) {
      const limpio = p.replace(/<[^>]+>/g, "");
      nodos.push(dentro ? el("b", { text: limpio }) : document.createTextNode(limpio));
    }
  }
  return nodos;
}

function mostrar(seccion, bloque = "start") {
  seccion.hidden = false;
  seccion.classList.remove("entra");
  void seccion.offsetWidth;
  seccion.classList.add("entra");
  seccion.scrollIntoView({ behavior: suave(), block: bloque });
}

function rebote(nodo) {
  nodo.classList.remove("salta");
  void nodo.offsetWidth;
  nodo.classList.add("salta");
}

// ── Paso 1: qué video ─────────────────────────────────────────────────────
const ESCENA_ES = {
  actor: { auto: "Auto", avion: "Avión", barco: "Barco", cohete: "Cohete", dron: "Dron", robot: "Robot", pelota: "Pelota", persona: "Persona", nino: "Niño",
    perro: "Perro", gato: "Gato", llama: "Llama", caballo: "Caballo", vaca: "Vaca", pajaro: "Pájaro", condor: "Cóndor", mariposa: "Mariposa", pez: "Pez",
    delfin: "Delfín", tortuga: "Tortuga", moto: "Moto", bicicleta: "Bicicleta", mototaxi: "Mototaxi", bus: "Bus", camion: "Camión", tren: "Tren",
    helicoptero: "Helicóptero", globo: "Globo", canoa: "Canoa" },
  accion: { caminar: "Camina", correr: "Corre", saltar: "Salta", bailar: "Baila", saludar: "Saluda", esperar: "Espera", dormir: "Duerme", comer: "Come",
    nadar: "Nada", volar: "Vuela", planear: "Planea", aterrizar: "Aterriza", despegar: "Despega", flotar: "Flota", navegar: "Navega", remar: "Rema",
    manejar: "En marcha", cruzar: "Cruza", llegar: "Llega", irse: "Se va", estacionar: "Se estaciona", rebotar: "Rebota", caer: "Cae", girar: "Gira" },
  lugar: { carretera: "Carretera", calle: "Calle", parque: "Parque", plaza: "Plaza", campo: "Campo", playa: "Playa", mar: "Mar", rio: "Río", lago: "Lago",
    montana: "Montaña", desierto: "Desierto", nieve: "Nieve", selva: "Selva", cielo: "Cielo", espacio: "Espacio", estadio: "Estadio" },
  momento: { amanecer: "Amanecer", atardecer: "Atardecer", noche: "Noche", lluvia: "Lluvia", niebla: "Neblina", nevando: "Nevando", viento: "Viento" },
  camara: { lateral: "De costado", persecucion: "Siguiéndolo", frente: "De frente", cenital: "Desde arriba", general: "Plano general", orbita: "Dando la vuelta" },
};
const DIA_ES = { dia: "De día" };

function pintarFichas() {
  $("#fichas").replaceChildren(...TIPOS.map((t) => el("button", {
    type: "button", class: "ficha", "aria-pressed": "false", "data-tipo": t.k, onclick: () => elegirTipo(t.k),
  }, icono(t.icono), el("span", { class: "nombre", text: t.nombre }), el("span", { class: "desc", text: t.desc }))));
}

// El tipo es opcional: sin tipo, el pedido se lee entero y se elige solo. Tocar el tipo elegido otra vez lo quita.
const GENERAL = ALUMNO ? { pista: "una llama camina por la montaña al amanecer",
  ejemplos: ["un auto pasa por la carretera al atardecer", "cuento sobre una tortuga valiente", "una profesora explica qué es la IA y un estudiante pregunta", "render 3d de una botella"] }
  : { pista: "un tutorial de ceviche en cinco pasos, con voz",
  ejemplos: ["un tutorial de ceviche en cinco pasos", "top 5 lugares de Cusco", "cuento sobre una tortuga valiente", "anuncio de mi panadería"] };
function elegirTipo(k) {
  if (TIPOS.find((t) => t.k === k)?.selector) return abrirBiblia();
  if (TIPOS.find((t) => t.k === k)?.negocio) return abrirEmpresa(true);
  estado.tipo = estado.tipo?.k === k ? null : TIPOS.find((t) => t.k === k);
  const t = estado.tipo;
  document.querySelectorAll(".ficha").forEach((f) => f.setAttribute("aria-pressed", String(!!t && f.dataset.tipo === t.k)));
  $("#biblia-desde-cuento").hidden = t?.k !== "cuento";
  $("#empresa-inicio").hidden = t?.k !== "anuncio";
  $("#tema").placeholder = `Por ejemplo: ${(t || GENERAL).pista}`;
  $("#ayuda-tema").textContent = textoListos(t);
  pintarEjemplos();
  $("#tema").focus({ preventScroll: true });
}
const tema = $("#tema");
const crecer = () => { tema.style.height = "auto"; tema.style.height = `${Math.min(tema.scrollHeight, 220)}px`; };
tema.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("#form-tema").requestSubmit(); } });

// ── Dictado: para quien todavía escribe lento. Solo aparece si el navegador lo permite. ──
const Reconocer = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Reconocer) {
  document.querySelectorAll(".dictar").forEach((b) => {
    b.hidden = false;
    b.addEventListener("click", () => dictar(b, document.getElementById(b.dataset.para)));
  });
}
function dictar(boton, campo) {
  if (boton.classList.contains("escuchando")) return boton._r?.stop();
  const r = new Reconocer();
  boton._r = r;
  r.lang = "es-PE";
  r.interimResults = true;
  boton.classList.add("escuchando");
  boton.setAttribute("aria-label", "Escuchando; toca para detener");
  r.onresult = (ev) => {
    campo.value = [...ev.results].map((x) => x[0].transcript).join(" ").trim();
    campo.dispatchEvent(new Event("input"));
  };
  r.onend = () => {
    boton.classList.remove("escuchando");
    boton.setAttribute("aria-label", "Dictar");
    if (campo.id === "tema" && campo.value.trim()) preparar();
  };
  r.onerror = () => boton.classList.remove("escuchando");
  r.start();
}

$("#form-tema").addEventListener("submit", (e) => { e.preventDefault(); preparar(); });

// Mientras se escribe, aparecen escenarios precocidos cercanos (búsqueda por embeddings, sin IA de pago).
let resumenRecetario = null;
let temporizadorEscenarios = null;
function pintarEjemplos() {
  const t = estado.tipo || GENERAL;
  $("#ejemplos").replaceChildren(...t.ejemplos.slice(0, 4).map((x) => el("button", { type: "button", text: x, onclick: () => { $("#tema").value = x; crecer(); preparar(); } })));
}
$("#tema").addEventListener("input", () => {
  crecer();
  clearTimeout(temporizadorEscenarios);
  const q = $("#tema").value.trim();
  if (!q || !estado.tipo) return pintarEjemplos();
  temporizadorEscenarios = setTimeout(async () => {
    const t = estado.tipo;
    if (!t) return;
    let d;
    try { d = await api(`/api/local/escenarios?q=${encodeURIComponent(t.plantilla.replace("{x}", q))}&cats=${t.cats.join(",")}&k=4`); } catch { return; }
    if ($("#tema").value.trim() !== q || !d.escenarios.length) return;
    $("#ejemplos").replaceChildren(...d.escenarios.slice(0, 4).map((e) => el("button", {
      type: "button", class: "escenario", title: e.contexto, onclick: () => analizar({ texto: e.titulo, categorias: t.cats, preferida: t.pref, escenario: e.id }),
    }, e.titulo)));
  }, 220);
});
async function cargarResumenRecetario() {
  try { resumenRecetario = (await api("/api/local/escenarios?q=")).resumen; } catch { resumenRecetario = null; }
}
function textoListos(t) {
  if (!t) return "Sin tipo, se elige solo según lo que escribas.";
  if (t.k === "escena") return "Escribe quién hace qué, dónde y cuándo. Hay más de 15 mil combinaciones listas.";
  if (t.k === "cine") return "Escribe quiénes hablan, dónde y de qué. Cada personaje tiene su voz; los labios se mueven de forma aproximada.";
  if (!resumenRecetario?.escenarios) return `${t.nombre}: escribe el tema, díctalo o toca un ejemplo.`;
  const n = t.cats.reduce((s, c) => s + (resumenRecetario.escenarios[c] || 0), 0);
  return n ? `${t.nombre}: escribe el tema o toca un ejemplo. Mientras escribes aparecen ideas listas.` : `${t.nombre}: escribe el tema o toca un ejemplo.`;
}
function preparar() {
  const t = estado.tipo;
  const texto = $("#tema").value.trim();
  if (!t) {
    if (!texto) return $("#tema").focus();
    return analizar({ texto });
  }
  analizar({ texto: t.plantilla.replace("{x}", texto || t.pista), categorias: t.cats, preferida: t.pref });
}

// De dónde sale la versión elegida: un escenario precocido o las reglas (idea + variante).
function origen() {
  const p = estado.plan;
  if (empresaActiva()) return { texto: estado.analisis.texto, idea: empresa.ideaBase, version: 0, escenario: null };
  return { texto: estado.analisis.texto, idea: p.idea, version: p.variante || 0, escenario: p.escenario || null };
}

async function analizar({ texto, idea = null, categorias = null, preferida = null, escenario = null }) {
  estado.ultimo = { texto, categorias, preferida };
  $("#ayuda-tema").classList.remove("error");
  const t0 = performance.now();
  try {
    const a = await api("/api/local/analizar", { texto, idea, categorias, preferida, escenario });
    estado.analisis = a;
    estado.version = 0;
    estado.plan = structuredClone(a.versiones[0]);
    estado.idea = a.elegida;
    estado.ediciones = {};
    estado.fotos = {};
    estado.producto = "";
    estado.escenaEditada = null;
    const promo = estado.catalogo?.ideas.find((i) => i.id === a.elegida)?.categoria === "promo";
    empresa.ideaBase = promo ? a.elegida : null;
    empresa.semilla = 0;
    empresa.historial = [];
    empresa.mood = null;
    // Con datos guardados, un anuncio sale con ellos (el editorial de ejemplo no: ahí se elige a mano).
    empresa.activa = !!(promo && empresa.datos && (empresa.forzar || estado.plan.familia !== "editorial"));
    empresa.forzar = false;
    pintarEstudio(Math.round(performance.now() - t0), true);
    if (empresa.activa) await aplicarEmpresa();
  } catch (err) {
    $("#ayuda-tema").textContent = err.message;
    $("#ayuda-tema").classList.add("error");
  }
}

// ── Paso 3: configurador ──────────────────────────────────────────────────
function marcar(grupo, valor) {
  grupo.querySelectorAll("[role=radio]").forEach((b) => {
    const si = b.dataset.valor === valor;
    b.setAttribute("aria-checked", String(si));
    b.tabIndex = si ? 0 : -1;
  });
}
function radios(grupo, alCambiar) {
  grupo.addEventListener("click", (e) => {
    const b = e.target.closest("[role=radio]");
    if (!b) return;
    marcar(grupo, b.dataset.valor);
    alCambiar(b.dataset.valor);
  });
  grupo.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const todos = [...grupo.querySelectorAll("[role=radio]")];
    const i = todos.findIndex((b) => b.getAttribute("aria-checked") === "true");
    const sig = todos[(i + (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) + todos.length) % todos.length];
    marcar(grupo, sig.dataset.valor);
    sig.focus();
    alCambiar(sig.dataset.valor);
  });
}

function pintarPoster() {
  const p = estado.plan;
  const pal = p.paleta || estado.catalogo.paletas[p.paleta_nombre];
  $("#cuadro").classList.toggle("horizontal", p.formato === "horizontal");
  $("#cuadro").classList.toggle("retrato", p.formato === "retrato");
  $("#cuadro").classList.toggle("cuadrado", p.formato === "cuadrado");
  const poster = $("#poster");
  for (const [k, v] of Object.entries({ fondo: pal.fondo, fondo2: pal.fondo2, tinta: pal.tinta, acento: pal.acento })) poster.style.setProperty(`--p-${k}`, v);
  const primera = p.escenas[0];
  const t = { ...primera.textos, ...(estado.ediciones[primera.id]?.textos || {}) };
  $("#poster-antes").textContent = (t.kicker || "").replace(/<[^>]+>/g, "");
  $("#poster-titulo").replaceChildren(...conResaltado(t.titulo || t.texto || (t.lineas || []).join(" ") || p.titulo));
}

// ── Vista previa en vivo: la misma composición que se renderiza, en bucle, escalada al cuadro ──
const vistaEstado = { temporizador: null, url: null };
function medidas() {
  const p = estado.plan;
  if (p.familia === "editorial") return [p.ancho, p.alto];  // 1080 × 1350, fijo en la plantilla
  return p.formato === "horizontal" ? [1920, 1080] : p.formato === "cuadrado" ? [1080, 1080] : [1080, 1920];
}
function escalarVista() {
  const f = $("#vista");
  if (!estado.plan) return;
  const [W, H] = medidas();
  f.style.width = `${W}px`;
  f.style.height = `${H}px`;
  f.style.transform = `scale(${$("#cuadro").clientWidth / W})`;
}
new ResizeObserver(escalarVista).observe($("#cuadro"));
$("#vista").addEventListener("load", () => {
  escalarVista();
  // Un instante para que carguen fuentes, p5 y three.js antes de mostrarla sobre el póster.
  setTimeout(() => { $("#vista").classList.add("lista"); cargandoVista(false); }, 300);
});
function pedirVista() {
  clearTimeout(vistaEstado.temporizador);
  vistaEstado.temporizador = setTimeout(async () => {
    try {
      const d = await api("/api/local/vista", { ...origen(), ajustes: ajustes() });
      if (d.url === vistaEstado.url) return;
      vistaEstado.url = d.url;
      const f = $("#vista");
      f.classList.remove("lista");
      escalarVista();
      f.src = BASE + d.url;
      cargandoVista(true);
    } catch { cargandoVista(false); /* el póster sigue visible */ }
  }, 300);
}

// Student version: over the internet the 3D (characters, set, light) takes a while the first time; say so on the poster.
let cargandoTemporizador = null;
function cargandoVista(si) {
  if (!ALUMNO) return;
  clearTimeout(cargandoTemporizador);
  $("#vista-cargando").hidden = !si;
  if (!si) return;
  if (estilizado()) { $("#vista-cargando-texto").textContent = "Cargando la vista previa…"; return; }  // no 3D to wait for
  $("#vista-cargando-texto").textContent = "Cargando el 3D…";
  cargandoTemporizador = setTimeout(() => {
    $("#vista-cargando-texto").textContent = "Cargando personajes y escenario 3D. La primera vez tarda hasta un minuto; después es rápido.";
  }, 6000);
}
const escenas = (n) => (n === 1 ? "1 escena" : `${n} escenas`);
function nombreIdea() { return estado.analisis.ranking.find((r) => r.id === estado.idea)?.nombre || estado.plan.idea_nombre; }

function pintarEstudio(ms, nuevo) {
  const a = estado.analisis, p = estado.plan;
  const que = p.modelo3d?.nombre ? `Render 3D de ${p.modelo3d.nombre}`
    : (empresaActiva() ? p.idea_nombre : nombreIdea()).replace(/\s*\([^)]*\)/g, "");
  $("#resumen").textContent = `${que}. Video de unos ${Math.round(p.duracion)} segundos.`;
  const rasgos = (p.caracteristicas || []).map((r) => el("span", { text: r[0].toUpperCase() + r.slice(1) }));
  if (p.escenario_titulo) rasgos.unshift(el("span", { class: "nota", text: String(p.escenario || "").startsWith("ia-")
    ? `Guion escrito con DeepSeek: ${p.escenario_titulo}. Ya está guardado; editarlo y renderizarlo no vuelve a llamar a la IA.`
    : `Parte de una idea lista: ${p.escenario_titulo}, ${p.escenario_contexto.toLowerCase()}.` }));
  if (p.escena) {
    // Lo que se entendió del pedido, en palabras: quién, qué hace, dónde, cuándo.
    const d = p.escena;
    [ESCENA_ES.actor[d.actor], ESCENA_ES.accion[d.accion], ESCENA_ES.lugar[d.lugar], d.momento !== "dia" && ESCENA_ES.momento[d.momento]]
      .filter(Boolean).forEach((t) => rasgos.push(el("span", { text: t })));
  }
  if (p.familia === "editorial") {
    const qr = p.escenas[p.escenas.length - 1].textos.qr || "";
    rasgos.push(el("span", { text: "1080 × 1350 (4:5)" }), el("span", { text: p.musica !== false ? "Música: jtt.mp3 desde el inicio" : "Sin música" }),
      el("span", { text: `QR: ${qr.replace(/^https?:\/\//, "")}` }));
  }
  // El anuncio editorial trae formato, calidad, música y planos fijos: esos controles no aplican.
  document.querySelectorAll("[data-no-editorial]").forEach((n) => { n.hidden = p.familia === "editorial"; });
  if (nuevo) cargarEstilos(p.familia);
  if (p.sin_modelo) rasgos.push(el("span", { class: "nota", text: "No hay un modelo 3D para este objeto: se muestra como caja con su nombre." }));
  $("#rasgos").replaceChildren(...rasgos);
  $("#rasgos").hidden = !rasgos.length;
  $("#idea-nombre").textContent = nombreIdea();
  $("#fila-biblia").hidden = estado.idea !== "cue-biblia";
  const duda = $("#duda");
  duda.hidden = a.seguro;
  if (!a.seguro && ALUMNO) {
    duda.replaceChildren("No queda claro qué tipo de video es. Elige uno arriba para que salga como lo imaginas.");
  } else if (!a.seguro) {
    duda.replaceChildren("No queda claro qué tipo de video es. Elige uno arriba o ",
      el("button", { type: "button", class: "enlace", text: "envíaselo al agente", onclick: alAgente }), " (usa IA).");
  }
  $("#avisos").replaceChildren(...a.avisos.map((t) => el("p", { class: "aviso", text: t })));
  marcar($("#formato"), p.formato);
  marcar($("#calidad"), p.calidad || "normal");
  pintarEmpresa();
  pintarColores();
  $("#mood").value = p.mood;
  $("#musica").checked = p.musica !== false;
  $("#fila-mood").hidden = p.familia === "editorial" || p.musica === false;
  $("#voz").checked = p.voz.activa;
  $("#voz").disabled = p.familia === "cancion";
  $("#voz").title = p.familia === "cancion" ? "Las canciones llevan la letra en pantalla y la pista de música." : "";
  $("#voz-rapida").hidden = !p.voz.activa;
  marcar($("#genero-rapido"), p.voz.genero || "mujer");
  $("#motor").value = p.voz.motor || (ALUMNO ? "piper" : "auto");
  $("#marca").value = p.marca || "";
  $("#guion-resumen").textContent = escenas(p.escenas.length);
  pintarPoster();
  pintarFotos();
  pintarVersiones();
  pintarOtras();
  pintarSegunEstilo();
  pedirVista();
  if (String(p.escenario || "").startsWith("ia-")) {
    $("#pie").textContent = "DeepSeek escribió el guion en una sola llamada. Los cuadros, el 3D, la voz, la música y el render se hacen aquí, sin IA.";
  } else if (ms !== null) {
    $("#pie").textContent = `Elegido con reglas y búsqueda en este equipo${p.dominio_nombre ? `; contenido de ${p.dominio_nombre.toLowerCase()}` : ""}.`;
  }
  if (nuevo) {
    volverAElegir();
    resumirPedido(true);
    mostrar($("#estudio"));
    pasoActual(2);
  }
}

function titular(texto) { $("#t-estudio").textContent = texto; }

function volverAElegir() {
  titular("Así se verá");
  $("#elegir").hidden = false;
  $("#avance").hidden = true;
  $("#hecho").hidden = true;
  $("#video").pause();
  $("#video").hidden = true;
  $("#video").removeAttribute("src");
  $("#poster").hidden = false;
  $("#vista").hidden = false;
  $("#vista").contentWindow?.postMessage("sigue", "*");
  $("#crear").disabled = false;
  $("#otras").hidden = true;
  if (ALUMNO) pintarCupo();
}

$("#voz").addEventListener("change", (e) => {
  const v = e.currentTarget.checked;
  estado.plan.voz.activa = v;
  $("#voz-rapida").hidden = !v;
  if (v && !estado.plan.voz.genero) { estado.plan.voz.genero = "mujer"; marcar($("#genero-rapido"), "mujer"); }
});
$("#musica").addEventListener("change", (e) => { estado.plan.musica = e.currentTarget.checked; $("#fila-mood").hidden = !e.currentTarget.checked; });
radios($("#genero-rapido"), (v) => { estado.plan.voz.genero = v; });

function pintarVersiones() {
  const caja = $("#versiones");
  caja.classList.toggle("horizontal", estado.plan.formato === "horizontal");
  caja.replaceChildren(...estado.analisis.versiones.map((v, i) => {
    const pal = v.paleta || estado.catalogo.paletas[v.paleta_nombre];
    const t = v.escenas[0].textos;
    const mini = el("span", { class: "mini", "aria-hidden": "true", style: `--a:${pal.fondo};--b:${pal.fondo2};--t:${pal.tinta};--c:${pal.acento}` },
      el("span", {}, ...conResaltado(t.titulo || (t.lineas || []).join(" ") || v.titulo)));
    return el("button", { type: "button", role: "radio", "data-valor": String(i), "aria-label": `Opción ${i + 1}: ${v.etiqueta}` }, mini, el("span", { text: v.etiqueta }));
  }));
  marcar(caja, String(estado.version));
  mostrarEscribirIA();
}
radios($("#versiones"), (i) => {
  const n = Number(i);
  if (n === estado.version) return;
  const antes = estado.plan;
  estado.version = n;
  estado.plan = structuredClone(estado.analisis.versiones[n]);
  estado.plan.formato = antes.formato;
  estado.plan.calidad = antes.calidad;
  estado.plan.voz = { ...estado.plan.voz, activa: antes.voz.activa, motor: antes.voz.motor, genero: antes.voz.genero };
  estado.plan.musica = antes.musica;
  estado.plan.marca = antes.marca;
  estado.ediciones = {};
  estado.escenaEditada = null;
  pintarEstudio(null, false);
  rebote($("#cuadro"));
});

function pintarColores() {
  const caja = $("#colores");
  caja.replaceChildren(...Object.entries(estado.catalogo.paletas).map(([clave, p]) => el("button", {
    type: "button", role: "radio", "data-valor": clave, "aria-label": PALETAS[clave] || clave, title: PALETAS[clave] || clave,
    style: `--a:${p.fondo};--b:${p.acento}`,
  })));
  marcar(caja, estado.plan.paleta_nombre);
}
radios($("#colores"), (v) => { estado.plan.paleta_nombre = v; pintarPoster(); pedirVista(); });
radios($("#formato"), (v) => {
  estado.plan.formato = v;
  if (empresaActiva()) { empresa.formato = v; return aplicarEmpresa(); }  // el logo y el QR se acomodan al formato
  pintarPoster(); $("#versiones").classList.toggle("horizontal", v === "horizontal"); escalarVista(); pedirVista();
});
// La calidad solo cambia el render: la vista previa no se vuelve a pedir.
radios($("#calidad"), (v) => {
  estado.plan.calidad = v;
  if (empresaActiva()) empresa.calidad = v;
  pintarEspera();
});
$("#mood").replaceChildren(...Object.entries(ANIMOS).map(([v, n]) => el("option", { value: v, text: n })));
$("#mood").addEventListener("change", (e) => { estado.plan.mood = e.target.value; if (empresaActiva()) empresa.mood = e.target.value; });
$("#motor").addEventListener("change", (e) => { estado.plan.voz.motor = e.target.value; });
$("#marca").addEventListener("input", (e) => { estado.plan.marca = e.target.value; pedirVista(); });

function pintarOtras() {
  $("#otras").replaceChildren(...estado.analisis.ranking.filter((r) => r.id !== estado.idea).slice(0, 5).map((r) => el("li", {},
    el("button", { type: "button", onclick: () => analizar({ ...estado.ultimo, idea: r.id }) },
      el("span", { text: r.nombre }), el("small", { text: estado.catalogo.categorias[r.categoria] || "" })))));
}
$("#otras-abrir").addEventListener("click", (e) => {
  const abierto = $("#otras").hidden;
  $("#otras").hidden = !abierto;
  e.currentTarget.setAttribute("aria-expanded", String(abierto));
});

$("#escuchar-rapido").addEventListener("click", (e) => {
  const b = e.currentTarget;
  const v = estado.voces || {};
  let motor = estado.plan.voz.motor;
  if (motor === "auto") motor = v.gemini?.listo ? "gemini" : v.piper?.listo ? "piper" : "say";
  const genero = estado.plan.voz.genero || "mujer";
  const original = b.innerHTML;
  b.disabled = true;
  b.textContent = "Cargando…";
  const audio = new Audio(`${BASE}/api/local/muestra-voz?motor=${motor}&genero=${genero}&familia=${estado.plan.familia}`);
  const fin = (t) => { b.disabled = false; if (t) b.textContent = t; else b.innerHTML = original; };
  audio.addEventListener("playing", () => { b.textContent = "Escuchando…"; });
  audio.addEventListener("ended", () => fin());
  audio.addEventListener("error", () => fin("No disponible ahora"));
  audio.play().catch(() => fin());
});

// ── Hoja del guion (para grandes) ─────────────────────────────────────────
function valorActual(e, k) {
  const ed = estado.ediciones[e.id]?.textos;
  return ed && k in ed ? ed[k] : e.textos[k];
}
function campoGuion(e, k) {
  const v = valorActual(e, k);
  let control;
  if (k === "correcta") {
    control = el("select", { "data-clave": k, "data-tipo": "numero" }, ...(valorActual(e, "opciones") || []).map((o, i) => el("option", { value: i, text: o })));
    control.value = String(v);
  } else if (Array.isArray(v)) {
    control = el("textarea", { "data-clave": k, "data-tipo": "lista", rows: Math.max(2, v.length) });
    control.value = v.join("\n");
  } else if (typeof v === "number") {
    control = el("input", { type: "number", step: "any", "data-clave": k, "data-tipo": "numero" });
    control.value = v;
  } else {
    const largo = String(v).length > 40 || ["texto", "pregunta"].includes(k);
    control = el(largo ? "textarea" : "input", largo ? { "data-clave": k, rows: 2 } : { type: "text", "data-clave": k });
    control.value = String(v).replace(/<\/?b>/g, "*");
  }
  const rotulo = el("span", { class: "rotulo" }, el("span", { text: CAMPOS[k] || k }));
  const lista = el("ul", { class: "sugeridas", hidden: true });
  if ((SUGERIBLE[e.tipo] || []).includes(k)) {
    rotulo.append(el("button", { type: "button", text: "Sugerencias", onclick: (ev) => { ev.preventDefault(); sugerir(e, k, control, lista, ev.currentTarget); } }));
  }
  return el("div", { class: "campo-guion" }, el("label", {}, rotulo, control), lista);
}
async function sugerir(e, k, control, lista, boton) {
  if (!lista.hidden) { lista.hidden = true; boton.textContent = "Sugerencias"; return; }
  boton.textContent = "Buscando…";
  try {
    const d = await api("/api/local/sugerir", { texto: estado.analisis.texto, idea: estado.idea, tipo: e.tipo, campo: k, actual: control.value });
    const items = d.sugerencias || [];
    lista.replaceChildren(...(items.length ? items : ["No hay más ideas para este campo."]).map((x) => el("li", {},
      el("button", { type: "button", text: x.replace(/<\/?b>/g, "*"), disabled: !items.length, onclick: () => {
        control.value = x.replace(/<\/?b>/g, "*");
        lista.hidden = true;
        boton.textContent = "Sugerencias";
        control.focus();
      } }))));
    lista.hidden = false;
    boton.textContent = "Ocultar";
  } catch {
    boton.textContent = "Sin sugerencias";
  }
}
function selectorEscena(clave, nombre, opciones, valor) {
  const s = el("select", { "data-escena": clave }, ...Object.entries(opciones).map(([v, t]) => el("option", { value: v, text: t })));
  s.value = valor;
  return el("div", { class: "campo-guion" }, el("label", {}, el("span", { class: "rotulo" }, el("span", { text: nombre })), s));
}
// ── Cámara por texto (backlot/local/camara_texto.py): un campo por escena 3D y, debajo, lo que se entendió ──
const CAMARA_EJEMPLOS = ["empieza lejos y se acerca despacio a su cara", "gira alrededor del carro", "toma desde arriba",
  "primer plano; a los 3 segundos corte a plano general", "cámara en mano, temblorosa", "sigue al cóndor desde atrás y luego sube"];
function textoCamara(e) {
  const ed = estado.ediciones[e.id];
  if (ed && "camara" in ed) return ed.camara;
  const p = e.datos?.pista_camara;
  return p && p.alcance === "escena" ? e.datos.camara_texto || "" : "";
}
function pintarCamara(nota, pista, propia) {
  nota.replaceChildren();
  if (pista && (pista.segmentos?.length || pista.no_entendido?.length)) {
    if (pista.segmentos?.length) nota.append(el("span", { class: "camara-si", text: (propia ? "Se entiende: " : "Del pedido: ") + pista.resumen }));
    if (pista.no_entendido?.length) nota.append(el("span", { class: "camara-no", text: "No se entendió: " + pista.no_entendido.map((x) => `«${x}»`).join(", ") + ". Prueba con otras palabras." }));
  } else {
    nota.append(el("span", { text: "Sin indicación: se usa la cámara de la escena." }));
  }
}
function campoCamara(e, i) {
  const entrada = el("textarea", { rows: 2, "data-camara": "1", autocomplete: "off", spellcheck: "true",
    placeholder: `Ej.: ${CAMARA_EJEMPLOS[i % CAMARA_EJEMPLOS.length]}` });
  entrada.value = textoCamara(e);
  const nota = el("p", { class: "camara-entendida", "aria-live": "polite" });
  const pista = e.datos?.pista_camara;
  pintarCamara(nota, pista, pista?.alcance === "escena");
  let espera = null, turno = 0;
  entrada.addEventListener("input", () => {
    clearTimeout(espera);
    const texto = entrada.value.trim();
    if (!texto) { pintarCamara(nota, estado.plan.camara?.pista || null, false); return; }
    nota.replaceChildren(el("span", { text: "Leyendo…" }));
    espera = setTimeout(async () => {
      const mio = ++turno;
      try {
        // Lo mismo que hará el video: el plan con esta cámara, por POST /api/local/plan y sus ajustes.
        const o = origen(), aj = ajustes();
        aj.escenas = aj.escenas.filter((x) => x.id !== e.id).concat([{ ...(estado.ediciones[e.id] || {}), id: e.id, camara: texto }]);
        const nuevo = await api("/api/local/plan", { texto: o.texto, idea: o.idea, version: o.version, escenario: o.escenario, ajustes: aj });
        if (mio !== turno) return;
        const x = nuevo.escenas.find((k) => k.id === e.id);
        pintarCamara(nota, x?.datos?.pista_camara || null, true);
      } catch (err) {
        if (mio === turno) nota.replaceChildren(el("span", { class: "camara-no", text: "No se pudo leer ahora: " + err.message }));
      }
    }, 650);
  });
  return el("div", { class: "campo-guion campo-camara" }, el("label", {},
    el("span", { class: "rotulo" }, el("span", { text: "Cámara" }), el("span", { class: "rotulo-ayuda", text: "cómo se mueve, en tus palabras" })), entrada), nota);
}
function abrirHoja() {
  const p = estado.plan;
  const secciones = [];
  if (p.escena) {
    // Escena animada: se cambia quién, qué hace, dónde, cuándo y la cámara sin volver a escribir el pedido.
    const d = estado.escenaEditada || p.escena;
    secciones.push(el("section", { class: "hoja-escena" },
      el("h3", { class: "grupo-nombre", text: "La escena" }),
      el("div", { class: "grupo" },
        selectorEscena("actor", "Quién", ESCENA_ES.actor, d.actor),
        selectorEscena("accion", "Qué hace", ESCENA_ES.accion, d.accion),
        selectorEscena("lugar", "Dónde", ESCENA_ES.lugar, d.lugar),
        selectorEscena("momento", "Cuándo", { ...DIA_ES, ...ESCENA_ES.momento }, d.momento),
        selectorEscena("camara", "Cámara", ESCENA_ES.camara, d.camara)),
      el("p", { class: "nota-fila", text: "Si algo no encaja (un pez en la carretera), se usa lo más cercano que sí funciona. La narración se vuelve a escribir para la escena nueva." })));
  }
  const n = p.escenas.length;
  const nombres = Object.fromEntries((p.biblia?.personajes || []).map((x) => [x.id, x.nombre]));
  p.escenas.forEach((e, i) => {
    const cine = e.datos?.cine;
    const campos = Object.keys(e.textos)
      .filter((k) => !OCULTOS.has(k) && !(OCULTOS_TIPO[e.tipo] || []).includes(k) && typeof e.textos[k] !== "boolean" && !(k === "chips" && !e.textos[k].length))
      .filter((k) => !(cine && (k === "subtitulos" || k === "nombre")))
      .map((k) => campoGuion(e, k));
    const ayuda = p.voz.activa ? "" : " (se oye si activas Narración)";
    // Cine: una línea por personaje («Profesora Rosa: …»); la voz y los subtítulos salen de aquí.
    const voz = p.familia === "editorial" ? null : cine ? cine.dialogo.map((d, j) => el("div", { class: "campo-guion" }, el("label", {},
      el("span", { class: "rotulo" }, el("span", { text: `${nombres[d.personaje] || d.personaje}${j ? "" : ayuda}` })),
      Object.assign(el("textarea", { "data-dialogo": String(j), "data-personaje": d.personaje, rows: 2 }),
        { value: estado.ediciones[e.id]?.dialogo?.[j]?.texto ?? d.texto })))) : el("div", { class: "campo-guion" }, el("label", {}, el("span", { class: "rotulo" }, el("span", { text: `Narración${ayuda}` })),
      Object.assign(el("textarea", { "data-voz": "1", rows: 2, placeholder: "Lo que dice la voz en esta escena" }), { value: estado.ediciones[e.id]?.voz ?? e.voz ?? "" })));
    const quitada = !!estado.ediciones[e.id]?.quitar;
    const sec = el("section", { "data-id": e.id, class: quitada ? "quitada" : "" });
    const cabeza = el("h3", { class: "grupo-nombre", text: `${i + 1}. ${cine ? (BEATS_ES[cine.beat] || cine.beat) : (ESCENAS[e.tipo] || e.tipo)}, ${e.dur.toFixed(1).replace(".", ",")} s` });
    if (i > 0 && i < n - 1 && n > 3 && p.familia !== "editorial") {
      const b = el("button", { type: "button", class: "enlace quitar", text: quitada ? "Volver a poner" : "Quitar escena" });
      b.addEventListener("click", () => {
        const q = !sec.classList.contains("quitada");
        sec.classList.toggle("quitada", q);
        b.textContent = q ? "Volver a poner" : "Quitar escena";
      });
      cabeza.append(b);
    }
    const camara = e.tres === "escena" || e.tres === "cine" ? campoCamara(e, i) : null;
    sec.append(cabeza, el("div", { class: "grupo" }, campos, voz, camara));
    secciones.push(sec);
  });
  $("#hoja-escenas").replaceChildren(...secciones);
  $("#hoja").showModal();
}
async function guardarHoja() {
  const p = estado.plan;
  let vozEditada = false;
  document.querySelectorAll("#hoja-escenas section[data-id]").forEach((sec) => {
    const e = p.escenas.find((x) => x.id === sec.dataset.id);
    const textos = {};
    sec.querySelectorAll("[data-clave]").forEach((c) => {
      const k = c.dataset.clave;
      let v;
      if (c.dataset.tipo === "lista") v = c.value.split("\n").map((x) => x.trim()).filter(Boolean);
      else if (c.dataset.tipo === "numero") v = Number(c.value);
      else v = c.value.replace(/\*([^*]+)\*/g, "<b>$1</b>");
      if (JSON.stringify(v) !== JSON.stringify(e.textos[k])) textos[k] = v;
    });
    const voz = sec.querySelector("[data-voz]");
    const cambio = { textos };
    if (voz && voz.value !== (e.voz || "")) { cambio.voz = voz.value; vozEditada = true; }
    const lineas = [...sec.querySelectorAll("[data-dialogo]")];
    if (lineas.some((c) => c.value.trim() !== e.datos.cine.dialogo[Number(c.dataset.dialogo)].texto)) {
      cambio.dialogo = lineas.map((c) => ({ personaje: c.dataset.personaje, texto: c.value.trim() }));
      vozEditada = true;
    }
    if (sec.classList.contains("quitada")) cambio.quitar = true;
    // Cámara por texto: el plan se vuelve a armar desde el pedido, así que la cámara escrita viaja siempre en los ajustes.
    const cam = sec.querySelector("[data-camara]");
    if (cam) {
      const delPlan = e.datos?.pista_camara?.alcance === "escena" ? e.datos.camara_texto || "" : "";
      if (cam.value.trim() !== delPlan || "camara" in (estado.ediciones[e.id] || {})) cambio.camara = cam.value.trim();
    }
    if (Object.keys(textos).length || "voz" in cambio || cambio.dialogo || cambio.quitar || "camara" in cambio) estado.ediciones[e.id] = cambio;
    else delete estado.ediciones[e.id];
  });
  // Si escribió una narración con la voz apagada, la voz se enciende sola.
  if (vozEditada && !p.voz.activa) { p.voz.activa = true; $("#voz").checked = true; $("#voz-rapida").hidden = false; }
  let escenaCambio = false;
  const selects = document.querySelectorAll("#hoja-escenas [data-escena]");
  if (selects.length) {
    const d = {};
    selects.forEach((s) => { d[s.dataset.escena] = s.value; });
    const actual = estado.escenaEditada || p.escena;
    escenaCambio = ["actor", "accion", "lugar", "momento", "camara"].some((k) => d[k] !== actual[k]);
    if (escenaCambio) { estado.escenaEditada = d; estado.ediciones = {}; }
  }
  await refrescarPlan(escenaCambio);
}
// Trae del servidor el plan con los cambios (textos, narración, escenas quitadas, escena elegida a mano).
async function refrescarPlan(escenaCambio) {
  const antes = estado.plan;
  try {
    const o = origen();
    const nuevo = await api("/api/local/plan", { texto: o.texto, idea: o.idea, version: o.version, escenario: o.escenario, ajustes: ajustes() });
    nuevo.formato = antes.formato;
    nuevo.calidad = antes.calidad;
    nuevo.voz = { ...nuevo.voz, activa: antes.voz.activa, motor: antes.voz.motor, genero: antes.voz.genero };
    nuevo.musica = antes.musica;
    nuevo.marca = antes.marca;
    nuevo.paleta_nombre = antes.paleta_nombre;
    estado.plan = nuevo;
  } catch (err) {
    $("#nota-escribir").textContent = err.message;
  }
  const n = Object.keys(estado.ediciones).length;
  pintarEstudio(null, false);
  $("#guion-resumen").textContent = escenas(estado.plan.escenas.length) + (n ? `, ${n === 1 ? "1 editada" : `${n} editadas`}` : "");
  if (escenaCambio) $("#nota-escribir").textContent = "La escena cambió y la narración se escribió de nuevo para ella.";
}
$("#editar").addEventListener("click", abrirHoja);
$("#hoja-listo").addEventListener("click", () => $("#hoja").close());
$("#hoja").addEventListener("close", guardarHoja);
$("#hoja").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ── Tu empresa ────────────────────────────────────────────────────────────
function esAnuncio() { return estado.plan?.categoria === "promo" && !!empresa.ideaBase; }
function empresaActiva() { return !!(empresa.activa && empresa.datos && esAnuncio()); }
function miniLogo(nodo, d) {
  const logo = d?.logo_url;
  nodo.style.setProperty("--placa", d?.logo_placa || (d?.color1 || "#1f5fbf"));
  const inicial = (d?.nombre || "?").trim().charAt(0).toUpperCase();
  nodo.replaceChildren(logo ? el("img", { src: logo, alt: "", onerror: () => nodo.replaceChildren(inicial) }) : inicial);
}
function pintarEmpresa() {
  const bloque = $("#bloque-empresa");
  bloque.hidden = !esAnuncio();
  const activa = empresaActiva();
  $("#empresa-vacia").hidden = !!empresa.datos;
  $("#empresa-con").hidden = !empresa.datos;
  if (empresa.datos) {
    miniLogo($("#empresa-mini"), empresa.datos);
    $("#empresa-nombre").textContent = empresa.datos.nombre;
    $("#empresa-rubro").textContent = [empresa.datos.rubro, empresa.datos.producto].filter(Boolean).join(" · ");
    $("#empresa-usar").checked = activa;
  }
  $("#empresa-versiones").hidden = !activa;
  $("#empresa-anterior").hidden = !empresa.historial.length;
  const v = estado.plan?.version_empresa;
  $("#empresa-nota").textContent = activa && v ? `Versión ${v.semilla + 1}: ${v.idea_nombre.toLowerCase()}, estructura ${estado.plan.etiqueta.split(" · ")[0].toLowerCase()}, `
    + `música ${(ANIMOS[estado.plan.mood] || estado.plan.mood).toLowerCase()}, ${v.modo_nombre}. Con el mismo número sale igual otra vez.` : "";
  // Con los datos de la empresa, las versiones de la idea, la paleta, DeepSeek y la firma suelta no aplican:
  // la «Versión» pasa a ser la numerada de la empresa (Otra versión / Volver a la anterior).
  $("#versiones").hidden = activa;
  document.querySelectorAll("[data-no-empresa]").forEach((n) => { n.hidden = activa || estado.plan?.familia === "editorial"; });
  if (activa) $("#escribir-deepseek").hidden = true;
  pintarSegunEstilo();
}
// Lo que tarda, en un solo lugar: debajo de «Crear video».
function pintarEspera() {
  const p = estado.plan;
  if (!p) return;
  const alta = p.calidad === "alta" && !estilizado() && p.escenas.some((e) => e.tres);
  $("#espera-crear").textContent = espera() + (alta ? " Calidad alta del 3D: se puede bajar en «Más opciones»." : "");
}
async function aplicarEmpresa() {
  const nota = $("#empresa-nota");
  try {
    const nuevo = await api("/api/local/plan", { ...origen(), ajustes: ajustes() });
    estado.plan = nuevo;
    estado.ediciones = {};
    pintarEstudio(null, false);
    rebote($("#cuadro"));
  } catch (err) {
    nota.textContent = err.message;
  }
}
function volverSinEmpresa() {
  const antes = estado.plan;
  estado.plan = structuredClone(estado.analisis.versiones[estado.version] || estado.analisis.versiones[0]);
  estado.plan.voz = { ...estado.plan.voz, ...antes.voz };
  estado.plan.musica = antes.musica;
  estado.ediciones = {};
  pintarEstudio(null, false);
}
$("#empresa-usar").addEventListener("change", (e) => {
  empresa.activa = e.currentTarget.checked;
  if (empresa.activa) aplicarEmpresa(); else volverSinEmpresa();
});
$("#empresa-otra").addEventListener("click", () => {
  // Versiones numeradas: la siguiente cambia idea, estructura, música, cámara y acento, y cada número sale igual siempre.
  empresa.historial.push(empresa.semilla);
  empresa.semilla += 1;
  empresa.mood = null;  // la música la elige la versión nueva
  aplicarEmpresa();
});
$("#empresa-anterior").addEventListener("click", () => {
  if (!empresa.historial.length) return;
  empresa.semilla = empresa.historial.pop();
  empresa.mood = null;
  aplicarEmpresa();
});
$("#empresa-agregar").addEventListener("click", () => abrirEmpresa(false));
$("#empresa-editar").addEventListener("click", () => abrirEmpresa(false));
$("#empresa-inicio").addEventListener("click", () => abrirEmpresa(true));

// El formulario. Se valida con calma: solo el nombre y lo que vende son obligatorios.
const formEmp = $("#form-empresa");
const campoEmp = (n) => formEmp.elements[n];
let logoEmp = null, coloresTocados = false, borrarArmado = false, desdeInicio = false;
radios($("#tono"), () => {});
function ctaSugerida() {
  if (campoEmp("whatsapp").value.trim()) return "Escríbenos por WhatsApp";
  if (campoEmp("web").value.trim()) return "Visita nuestra web";
  if (campoEmp("direccion").value.trim()) return "Visítanos";
  return "Te esperamos";
}
function pintarLogoEmp() {
  const vista = $("#logo-vista");
  vista.style.setProperty("--placa", logoEmp?.placa || "");
  vista.replaceChildren(logoEmp ? el("img", { src: logoEmp.url, alt: "Tu logo" }) : el("span", { text: "Sin logo" }));
  $("#logo-quitar").hidden = !logoEmp;
  $("#logo-subir").textContent = logoEmp ? "Cambiar logo" : "Subir logo";
  $("#colores-logo").hidden = !(logoEmp?.colores?.length);
  $("#colores-origen").textContent = logoEmp?.colores?.length && !coloresTocados ? "Tomados de tu logo; puedes cambiarlos" : "";
}
function ponerColores(c1, c2) {
  if (c1) campoEmp("color1").value = c1;
  if (c2) campoEmp("color2").value = c2;
  $("#hex1").textContent = campoEmp("color1").value;
  $("#hex2").textContent = campoEmp("color2").value;
}
function abrirEmpresa(inicio) {
  desdeInicio = inicio;
  const d = empresa.datos || {};
  for (const k of ["nombre", "rubro", "producto", "oferta", "publico", "whatsapp", "web", "direccion", "cta"]) campoEmp(k).value = d[k] || "";
  formEmp.querySelectorAll('[name="beneficio"]').forEach((c, i) => { c.value = (d.beneficios || [])[i] || ""; });
  ponerColores(d.color1 || "#1f5fbf", d.color2 || "#f0a830");
  logoEmp = d.logo ? { id: d.logo, url: d.logo_url, placa: d.logo_placa, colores: d.logo_colores || [] } : null;
  coloresTocados = !!d.colores_a_mano;
  marcar($("#tono"), d.tono || "cercano");
  $("#cta").placeholder = ctaSugerida();
  $("#logo-estado").textContent = "";
  $("#empresa-avisos").hidden = true;
  formEmp.querySelectorAll(".error-campo").forEach((n) => { n.hidden = true; n.closest(".campo-guion").classList.remove("con-error"); });
  borrarArmado = false;
  $("#empresa-borrar").textContent = "Borrar mis datos";
  $("#empresa-borrar").hidden = !empresa.datos;
  $("#empresa-guardar").textContent = inicio ? "Ver mi anuncio" : "Usar estos datos";
  pintarLogoEmp();
  $("#empresa").showModal();
  setTimeout(() => campoEmp("nombre").focus({ preventScroll: true }), 50);
}
for (const k of ["whatsapp", "web", "direccion"]) campoEmp(k).addEventListener("input", () => { $("#cta").placeholder = ctaSugerida(); });
// El aviso de un campo se va apenas se corrige.
for (const k of ["nombre", "producto", "whatsapp", "web"]) campoEmp(k).addEventListener("input", () => {
  if (!formEmp.querySelector(`[data-error="${k}"]`).hidden && campoEmp(k).value.trim()) marcarError(k, "");
});
for (const k of ["color1", "color2"]) campoEmp(k).addEventListener("input", () => { coloresTocados = true; ponerColores(); pintarLogoEmp(); });
$("#colores-logo").addEventListener("click", () => { coloresTocados = false; ponerColores(...(logoEmp?.colores || [])); pintarLogoEmp(); });
$("#empresa-cancelar").addEventListener("click", () => $("#empresa").close());
$("#empresa").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$("#logo-subir").addEventListener("click", () => $("#logo-archivo").click());
$("#logo-quitar").addEventListener("click", () => { logoEmp = null; $("#logo-estado").textContent = ""; pintarLogoEmp(); });
const leerArchivo = (f, como = "dataURL") => new Promise((ok, ko) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = ko;
  if (como === "texto") r.readAsText(f); else r.readAsDataURL(f);
});
// Un SVG se guarda tal cual (nítido a cualquier tamaño) y, además, dibujado en PNG para la caja 3D y para leer sus colores.
async function rasterizarSVG(texto, datos) {
  const vb = texto.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  const img = new Image();
  img.src = datos;
  await img.decode();
  const w = img.naturalWidth || (vb ? Number(vb[1]) : 1000), h = img.naturalHeight || (vb ? Number(vb[2]) : 1000);
  const r = vb ? Number(vb[1]) / Number(vb[2]) : w / h;
  const lado = 1400, cw = Math.round(r >= 1 ? lado : lado * r), ch = Math.round(r >= 1 ? lado / r : lado);
  const c = Object.assign(document.createElement("canvas"), { width: cw, height: ch });
  c.getContext("2d").drawImage(img, 0, 0, cw, ch);
  return c.toDataURL("image/png");
}
$("#logo-archivo").addEventListener("change", async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = "";
  if (!f) return;
  const estadoLogo = $("#logo-estado");
  estadoLogo.classList.remove("error");
  const svg = f.type === "image/svg+xml" || /\.svg$/i.test(f.name);
  if (!svg && !/^image\/(png|jpeg)$/.test(f.type)) { estadoLogo.classList.add("error"); estadoLogo.textContent = "Usa un archivo PNG, JPG o SVG."; return; }
  if (ALUMNO && (svg || f.size > 2 * 1024 * 1024)) { estadoLogo.classList.add("error"); estadoLogo.textContent = "Usa una imagen PNG o JPG de hasta 2 MB."; return; }
  if (f.size > 8 * 1024 * 1024) { estadoLogo.classList.add("error"); estadoLogo.textContent = "El logo tiene que pesar menos de 8 MB."; return; }
  estadoLogo.textContent = "Leyendo el logo…";
  try {
    const datos = await leerArchivo(f);
    const raster = svg ? await rasterizarSVG(await leerArchivo(f, "texto"), datos).catch(() => null) : null;
    const d = await api("/api/local/empresa/logo", { datos, raster });
    logoEmp = { id: d.id, url: d.url, placa: d.placa, colores: d.colores || [] };
    if (!coloresTocados && logoEmp.colores.length) ponerColores(logoEmp.colores[0], logoEmp.colores[1]);
    estadoLogo.textContent = (d.avisos || []).join(" ") || (logoEmp.colores.length ? "Listo. Tomamos los colores de tu logo." : "Listo.");
    pintarLogoEmp();
  } catch (err) {
    estadoLogo.classList.add("error");
    estadoLogo.textContent = err.message || "No se pudo usar ese archivo.";
  }
});
function marcarError(nombre, texto) {
  const n = formEmp.querySelector(`[data-error="${nombre}"]`);
  n.textContent = texto || "";
  n.hidden = !texto;
  n.closest(".campo-guion").classList.toggle("con-error", !!texto);
  return !!texto;
}
function revisarEmpresa() {
  const v = (k) => campoEmp(k).value.trim();
  const digitos = v("whatsapp").replace(/\D/g, "");
  const errores = {
    nombre: v("nombre") ? "" : "Escribe el nombre de tu empresa.",
    producto: v("producto") ? "" : "Cuéntanos qué vendes: un producto o un servicio.",
    whatsapp: !digitos || (digitos.length === 9 && digitos.startsWith("9")) || (digitos.length >= 10 && digitos.length <= 15) ? ""
      : "Revisa el número: 9 dígitos (celular de Perú) o con el código de país.",
    web: !v("web") || /^(https?:\/\/)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(v("web")) ? "" : "Revisa la dirección web: por ejemplo, minegocio.pe",
  };
  let primero = null;
  for (const [k, t] of Object.entries(errores)) if (marcarError(k, t) && !primero) primero = k;
  if (primero) campoEmp(primero).focus();
  return !primero;
}
formEmp.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (!revisarEmpresa()) return;
  const v = (k) => campoEmp(k).value.trim();
  const d = {
    nombre: v("nombre"), rubro: v("rubro"), producto: v("producto"), oferta: v("oferta"), publico: v("publico"),
    beneficios: [...formEmp.querySelectorAll('[name="beneficio"]')].map((c) => c.value.trim()).filter(Boolean),
    whatsapp: v("whatsapp"), web: v("web"), direccion: v("direccion"), cta: v("cta"),
    color1: campoEmp("color1").value, color2: campoEmp("color2").value, colores_a_mano: coloresTocados,
    tono: $("#tono [aria-checked=true]")?.dataset.valor || "cercano",
    logo: logoEmp?.id || "", logo_url: logoEmp?.url || "", logo_placa: logoEmp?.placa || "", logo_colores: logoEmp?.colores || [],
  };
  try {
    const r = await api("/api/local/empresa/revisar", { empresa: d });
    const errs = Object.entries(r.errores || {});
    if (errs.length) { errs.forEach(([k, t]) => formEmp.querySelector(`[data-error="${k}"]`) && marcarError(k, t)); return; }
    if (r.avisos?.length) { $("#empresa-avisos").textContent = r.avisos.join(" "); $("#empresa-avisos").hidden = false; }
  } catch { /* sin revisión del servidor, se sigue: el plan vuelve a limpiar los datos */ }
  empresa.datos = d;
  try { localStorage.setItem(EMPRESA_CLAVE, JSON.stringify(d)); } catch { /* sin almacenamiento: vale para esta visita */ }
  $("#empresa").close();
  if (desdeInicio || !estado.analisis || !esAnuncio()) {
    empresa.forzar = true;
    estado.tipo = TIPOS.find((t) => t.k === "anuncio");
    analizar({ texto: `anuncio de ${d.producto} de ${d.nombre}`, categorias: ["promo"], preferida: "pro-producto" });
    return;
  }
  empresa.activa = true;
  aplicarEmpresa();
});
$("#empresa-borrar").addEventListener("click", async () => {
  const b = $("#empresa-borrar");
  if (!borrarArmado) { borrarArmado = true; b.textContent = "Toca otra vez para borrar todo"; return; }
  const id = empresa.datos?.logo;
  try { localStorage.removeItem(EMPRESA_CLAVE); } catch { /* nada guardado */ }
  if (id) api("/api/local/empresa/borrar-logo", { id }).catch(() => {});
  const estabaActiva = empresaActiva();
  empresa.datos = null;
  empresa.activa = false;
  logoEmp = null;
  $("#empresa").close();
  if (estabaActiva) volverSinEmpresa(); else if (estado.plan) pintarEmpresa();
});

// ── Crear el video ────────────────────────────────────────────────────────
function ajustes() {
  const p = estado.plan;
  const a = {
    estilo: estiloPara(p),
    formato: p.formato, calidad: p.calidad || "normal", paleta: p.paleta_nombre, mood: p.mood, musica: p.musica !== false, marca: p.marca || "",
    voz: { activa: p.voz.activa, motor: p.voz.motor, genero: p.voz.genero || "" },
    escenas: Object.entries(estado.ediciones).map(([id, c]) => ({ id, ...c })),
    ...(estado.escenaEditada ? { escena: estado.escenaEditada } : {}),
    ...(p.familia === "editorial" ? { producto: estado.producto, fotos: Object.fromEntries(Object.entries(estado.fotos).map(([k, v]) => [k, v.id])) } : {}),
  };
  if (empresaActiva()) {
    // La paleta sale de los colores de la marca y la música, de la versión (salvo que se elija otra a mano).
    delete a.paleta;
    if (empresa.mood) a.mood = empresa.mood; else delete a.mood;
    Object.assign(a, { formato: empresa.formato, calidad: empresa.calidad, marca: "", empresa: empresa.datos, version_empresa: empresa.semilla });
  }
  return a;
}

// ── Anuncio editorial: fotos propias del producto (recorte + capas en JavaScript, en local) ──
const FOTOS_EDITORIAL = [["cromo", "Plano 1 · Cromo", "assets/frasco-cromo.png"], ["luna", "Plano 2 · Luna", "assets/frasco-luna.png"],
  ["luz", "Plano 3 · Luz", "assets/frasco-luz.png"]];
const CATEGORIA_KIT = { perfume: "Perfumes", televisor: "Televisores", celular: "Celulares", software: "Software", erp: "ERP" };
function pintarProductoKit() {
  const s = $("#producto-kit"), lista = estado.plan.productos || [];
  const grupos = {};
  lista.forEach((m) => (grupos[m.categoria] ||= []).push(m));
  s.replaceChildren(el("option", { value: "", text: "9PM de AFNAN (fotos originales)" }),
    ...Object.entries(grupos).map(([cat, ms]) => el("optgroup", { label: CATEGORIA_KIT[cat] || cat },
      ...ms.map((m) => el("option", { value: m.id, text: `${m.marca} · ${m.producto}` })))));
  s.value = estado.producto || "";
}
$("#producto-kit").addEventListener("change", async (ev) => {
  estado.producto = ev.target.value;
  estado.ediciones = {};  // los textos pasan a ser los de la marca elegida
  try {
    const o = origen();
    estado.plan = await api("/api/local/plan", { texto: o.texto, idea: o.idea, version: o.version, escenario: o.escenario, ajustes: ajustes() });
  } catch { /* se queda el plan anterior */ }
  pintarPoster();
  pintarFotos();
  pedirVista();
});
function pintarFotos() {
  const esEditorial = estado.plan?.familia === "editorial";
  $("#fotos-editorial").hidden = !esEditorial;
  if (!esEditorial) return;
  pintarProductoKit();
  $("#fotos-lista").replaceChildren(...FOTOS_EDITORIAL.map(([k, nombre, original]) => {
    const propia = estado.fotos[k];
    const img = el("img", { alt: "", src: propia ? propia.frasco : `/local-editorial/${original}` });
    const estadoTxt = el("span", { class: "fotos-estado", text: propia ? "Foto tuya" : "Foto original" });
    const entrada = el("input", { type: "file", accept: "image/png,image/jpeg", hidden: true });
    const cambiar = el("button", { type: "button", class: "enlace", text: "Cambiar foto", onclick: () => entrada.click() });
    const volver = el("button", { type: "button", class: "enlace", text: "Usar la original", hidden: !propia,
      onclick: () => { delete estado.fotos[k]; pintarFotos(); pedirVista(); } });
    entrada.addEventListener("change", async () => {
      const f = entrada.files[0];
      if (!f) return;
      cambiar.disabled = true;
      estadoTxt.textContent = "Recortando y separando capas…";
      try {
        const datos = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(f); });
        const d = await api("/api/local/editorial/foto", { escena: k, datos });
        estado.fotos[k] = d;
        pintarFotos();
        pedirVista();
      } catch (err) {
        estadoTxt.textContent = err.message || "No se pudo usar esa foto.";
        cambiar.disabled = false;
      }
    });
    return el("li", {}, img, el("div", { class: "fotos-texto" }, el("strong", { text: nombre }), estadoTxt,
      el("div", { class: "fotos-botones" }, cambiar, volver)), entrada);
  }));
}

function avance(e) {
  $("#avance-relleno").style.width = `${Math.round((e.progreso || 0) * 100)}%`;
  const i = FASES.indexOf(e.fase);
  document.querySelectorAll("#etapas li").forEach((li, j) => {
    li.classList.toggle("hecha", i > j || e.fase === "listo");
    li.classList.toggle("activa", i === j);
  });
  const t = $("#avance-texto");
  t.textContent = e.fase === "error" ? (ALUMNO && e.visible ? e.mensaje : "No se pudo crear el video.")
    : (ALUMNO && e.fase === "cola" && e.mensaje) || MENSAJES[e.fase] || e.mensaje || "";
  if (ALUMNO && e.espera_texto) $("#avance-espera").textContent = e.espera_texto;
  t.classList.toggle("error", e.fase === "error");
  t.title = e.fase === "error" ? e.mensaje || "" : "";
  $("#reintentar").hidden = e.fase !== "error";
}

function segundosEstimados(p) {
  // Student version: the server measures its own pace (render seconds per second of video) and shares it.
  // The stylized looks (no 3D) have their own, faster pace.
  if (ALUMNO) return 25 + (estiloPara(p) !== "realista" ? cupo.datos?.ritmo_estilo || 1.5 : cupo.datos?.ritmo || 4) * p.duracion + (p.voz.activa ? 5 : 0);
  // Lo que tarda en esta Mac: unos segundos fijos más una parte de la duración, y más si hay voz.
  // En calidad alta, cada segundo con 3D cuesta mucho más (desenfoque de movimiento y bordes limpios).
  // Medido el 22-11-2026 con anuncios de empresa de 20 a 30 s en calidad alta: entre 25 y 75 s cada uno.
  if (estiloPara(p) !== "realista") return 12 + p.duracion * 0.6 + (p.voz.activa ? 12 : 0);  // sin 3D: GSAP y SVG
  const con3d = p.escenas.filter((e) => e.tres).reduce((s, e) => s + e.dur, 0);
  const alta = p.calidad === "alta";
  return 10 + p.duracion * (alta ? 1.9 : 0.3) + (p.voz.activa ? 12 : 0) + con3d * (alta ? 1 : 1.2);
}
function espera() {
  const s = segundosEstimados(estado.plan);
  return s >= 90 ? `Se crea en unos ${Math.round(s / 60)} minutos.` : `Se crea en unos ${Math.round(s / 5) * 5} segundos.`;
}

async function crear() {
  $("#elegir").hidden = true;
  $("#hecho").hidden = true;
  $("#avance").hidden = false;
  $("#avance-espera").textContent = espera();
  titular("Creando el video");
  avance({ fase: "cola", progreso: 0.06 });
  $("#cuadro").scrollIntoView({ behavior: suave(), block: "center" });
  try {
    const d = await api("/api/local/crear", { ...origen(), ajustes: ajustes(), renderizar: true });
    sondear(d.proyecto);
    if (ALUMNO) cargarCupo();
  } catch (err) {
    avance({ fase: "error", progreso: 1, mensaje: err.message, visible: true });
    if (ALUMNO) cargarCupo();
  }
}

function sondear(pid) {
  clearTimeout(estado.sondeo);
  const paso = async () => {
    let e;
    try { e = await api(`/api/local/${encodeURIComponent(pid)}/estado`); } catch (err) { e = { fase: "error", progreso: 1, mensaje: err.message }; }
    if (e.fase === "listo") {
      avance(e);
      $("#avance").hidden = true;
      const src = `${BASE}/media/${encodeURIComponent(pid)}/${e.mp4}?v=${Date.now()}`;
      const video = $("#video");
      video.src = src;
      video.hidden = false;
      $("#poster").hidden = true;
      $("#vista").contentWindow?.postMessage("pausa", "*");
      $("#vista").hidden = true;
      $("#hecho").hidden = false;
      titular("Video listo");
      $("#descargar").href = src;
      $("#abrir").href = `/p/${encodeURIComponent(pid)}`;
      $("#fila-abrir").hidden = false;
      rebote($("#cuadro"));
      video.play().catch(() => {});
      const voz = e.voz?.length ? `Voz: ${e.voz.join(", ")}.` : "Sin voz.";
      $("#pie").textContent = [`Listo en ${Math.round(e.segundos)} s; ${Math.round(e.duracion)} s de video.`, voz, ...(e.notas || [])].join(" ");
      cargarGaleria();
      if (ALUMNO) cargarCupo();
      return;
    }
    avance(e);
    if (e.fase === "error") { if (ALUMNO) cargarCupo(); return; }
    estado.sondeo = setTimeout(paso, ALUMNO ? 2500 : 900);
  };
  paso();
}
$("#crear").addEventListener("click", crear);
$("#reintentar").addEventListener("click", crear);
$("#otra-version").addEventListener("click", () => { volverAElegir(); $("#elegir").scrollIntoView({ behavior: suave(), block: "start" }); });
$("#otro").addEventListener("click", () => {
  $("#video").pause();
  $("#estudio").hidden = true;
  resumirPedido(false);
  $("#tema").value = "";
  crecer();
  estado.tipo = null;
  elegirTipo(null);
  pasoActual(1);
  window.scrollTo({ top: 0, behavior: suave() });
});

async function alAgente() {
  try {
    const d = await api("/api/agente/pedido", { texto: estado.analisis.texto, titulo: estado.analisis.texto.slice(0, 80) });
    location.href = `/p/${encodeURIComponent(d.proyecto)}`;
  } catch (err) {
    $("#duda").textContent = err.message;
  }
}

// ── Tus videos ────────────────────────────────────────────────────────────
const GALERIA_CORTA = 8;
let galeriaAbierta = false;
$("#galeria-todos").addEventListener("click", () => { galeriaAbierta = !galeriaAbierta; cargarGaleria(); });
async function cargarGaleria() {
  let lista = [];
  try { lista = await api("/api/local/proyectos"); } catch { return; }
  $("#mis-videos").hidden = !lista.length;
  $("#nav-videos").hidden = !lista.length;
  // Los 8 más nuevos; el resto, a un toque (la galería no debe tapar el siguiente paso).
  const todos = $("#galeria-todos");
  todos.hidden = lista.length <= GALERIA_CORTA;
  todos.textContent = galeriaAbierta ? "Ver menos" : `Ver todos (${lista.length})`;
  todos.setAttribute("aria-expanded", String(galeriaAbierta));
  $("#galeria").replaceChildren(...lista.slice(0, galeriaAbierta ? lista.length : GALERIA_CORTA).map((v) => {
    const media = `${BASE}/media/${encodeURIComponent(v.id)}/${v.mp4}`;
    return el("li", { class: v.formato === "horizontal" ? "horizontal" : v.formato === "cuadrado" ? "cuadrado" : "" }, el("button", {
      type: "button", onclick: () => abrirSala(v, media), "aria-label": `Ver ${v.titulo}`,
    }, el("img", { src: `${BASE}/frame/${encodeURIComponent(v.id)}?t=2.5&w=480`, alt: "", loading: "lazy" }),
      el("strong", { text: v.titulo }), el("small", { text: [v.idea, v.estilo, `${Math.round(v.duracion || 0)} s`].filter(Boolean).join(", ") })));
  }));
}
function abrirSala(v, media) {
  $("#sala-titulo").textContent = v.titulo;
  $("#sala-video").src = media;
  $("#sala-guardar").href = media;
  $("#sala").showModal();
  $("#sala-video").play().catch(() => {});
}
$("#sala-cerrar").addEventListener("click", () => $("#sala").close());
$("#sala").addEventListener("close", () => $("#sala-video").pause());
$("#sala").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ── Historias bíblicas: elegir por testamento y sección, o buscando ───────
// GET /api/local/biblia trae la lista; al elegir una se analiza como cualquier escenario precocido
// («<id>--familia»), así que la vista previa, el editor y el render funcionan igual que con las demás ideas.
const biblia = { datos: null, testamento: "antiguo", q: "", temporizador: null };
const sinTildes = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
async function abrirBiblia() {
  const d = $("#biblia");
  if (!d.open) d.showModal();
  if (!biblia.datos) {
    $("#biblia-lista").replaceChildren(el("p", { class: "biblia-vacio", text: "Cargando las historias…" }));
    try {
      biblia.datos = await api("/api/local/biblia");
    } catch (err) {
      $("#biblia-lista").replaceChildren(el("p", { class: "biblia-vacio", text: err.message }));
      return;
    }
    for (const h of biblia.datos.historias) h._q = sinTildes([h.titulo, h.referencia, h.libro, h.tema, h.claves].join(" "));
    $("#biblia-total").textContent = `${biblia.datos.total.toLocaleString("es-PE")} historias para niños, cada una con su cita bíblica`;
  }
  pintarBiblia();
  if (matchMedia("(min-width: 700px)").matches) $("#biblia-buscar").focus({ preventScroll: true });
}
function pintarBiblia() {
  const { historias, secciones, testamentos } = biblia.datos;
  const palabras = sinTildes(biblia.q).split(/\s+/).filter(Boolean);
  const buscando = palabras.length > 0;
  const visibles = buscando ? historias.filter((h) => palabras.every((p) => h._q.includes(p))) : historias.filter((h) => h.testamento === biblia.testamento);
  marcar($("#biblia-testamento"), buscando ? "" : biblia.testamento);
  $("#biblia-testamento").classList.toggle("apagado", buscando);
  const bloques = [];
  for (const t of buscando ? testamentos : testamentos.filter((x) => x.id === biblia.testamento)) {
    for (const s of secciones) {
      const items = visibles.filter((h) => h.testamento === t.id && h.seccion === s.id);
      if (!items.length) continue;
      bloques.push({ id: `bs-${t.id}-${s.id}`, nombre: buscando ? `${t.nombre} · ${s.nombre}` : s.nombre, corto: s.nombre, items });
    }
  }
  $("#biblia-secciones").replaceChildren(...(buscando ? [] : bloques.map((b) => el("button", {
    type: "button", text: b.corto, onclick: () => document.getElementById(b.id)?.scrollIntoView({ behavior: suave(), block: "start" }),
  }))));
  $("#biblia-secciones").hidden = buscando;
  if (!bloques.length) {
    $("#biblia-lista").replaceChildren(el("p", { class: "biblia-vacio", text: `No hay historias con «${biblia.q.trim()}». Prueba con un nombre, un lugar o un libro: Noé, Belén, Salmos.` }));
    return;
  }
  const lista = bloques.map((b) => el("section", { class: "biblia-seccion", id: b.id, "aria-labelledby": `${b.id}-t` },
    el("h3", { id: `${b.id}-t` }, b.nombre, el("span", { text: String(b.items.length) })),
    el("ul", {}, b.items.map((h) => el("li", {}, el("button", { type: "button", onclick: () => elegirHistoria(h) },
      el("span", { class: "biblia-nombre", text: h.titulo }), el("span", { class: "biblia-cita", text: h.referencia })))))));
  if (buscando) lista.unshift(el("p", { class: "biblia-cuenta", text: visibles.length === 1 ? "1 historia" : `${visibles.length} historias` }));
  $("#biblia-lista").replaceChildren(...lista);
}
function elegirHistoria(h) {
  $("#biblia").close();
  analizar({ texto: h.titulo, idea: "cue-biblia", escenario: `${h.id}--${biblia.datos.contexto}` });
}
radios($("#biblia-testamento"), (v) => {
  biblia.testamento = v;
  biblia.q = "";
  $("#biblia-buscar").value = "";
  pintarBiblia();
  $("#biblia").scrollTop = 0;
});
$("#biblia-buscar").addEventListener("input", (e) => {
  clearTimeout(biblia.temporizador);
  biblia.temporizador = setTimeout(() => { biblia.q = e.target.value; pintarBiblia(); }, 120);
});
$("#biblia-cerrar").addEventListener("click", () => $("#biblia").close());
$("#biblia").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$("#biblia-otra").addEventListener("click", abrirBiblia);
$("#biblia-desde-cuento").addEventListener("click", abrirBiblia);

// ── Las 100 ideas ─────────────────────────────────────────────────────────
$("#ver-ideas").addEventListener("click", (e) => {
  const abierto = $("#todas").hidden;
  $("#todas").hidden = !abierto;
  e.currentTarget.setAttribute("aria-expanded", String(abierto));
});
function cerrarIdeas() { $("#todas").hidden = true; $("#ver-ideas").setAttribute("aria-expanded", "false"); }
function pintarIdeas() {
  const { categorias, ideas, paletas } = estado.catalogo;
  $("#filtro").replaceChildren(...[["todas", "Todas"], ...Object.entries(categorias)].map(([k, nombre]) => el("button", {
    type: "button", role: "tab", "aria-selected": String(estado.filtro === k), text: nombre,
    onclick: () => { estado.filtro = k; pintarIdeas(); },
  })));
  $("#rejilla").replaceChildren(...ideas.filter((i) => (estado.filtro === "todas" || i.categoria === estado.filtro) && (!ALUMNO || i.categoria in categorias)).map((i) => {
    const p = paletas[i.paleta];
    const datos = [i.formato === "retrato" ? "4:5" : i.formato === "vertical" ? "Vertical" : "Horizontal", `${i.duracion} s`, i.tres ? "3D" : null, i.voz ? "con voz" : null].filter(Boolean).join(", ");
    return el("li", {}, el("button", {
      type: "button", onclick: () => { cerrarIdeas(); if (i.id === "cue-biblia") abrirBiblia(); else analizar({ texto: i.ejemplos[0], idea: i.id }); },
    }, el("span", { class: "punto", style: `--a:${p.fondo};--b:${p.acento}`, "aria-hidden": "true" }), el("strong", { text: i.nombre }), el("small", { text: datos })));
  }));
}

// ── Estilo de animación ───────────────────────────────────────────────────
// Realista (el 3D de siempre) o uno de los estilizados (backlot/local/estilos.py). La elección se recuerda en este
// navegador como comodidad; el anuncio editorial trae su propio estilo y no lo cambia.
const ESTILO_CLAVE = "backlot-estilo-v1";
const estilos = { lista: [], elegido: (() => { try { return localStorage.getItem(ESTILO_CLAVE) || "realista"; } catch { return "realista"; } })() };
function estiloPara(p) { return p?.familia === "editorial" ? "realista" : estilos.elegido; }
function estilizado() { return estiloPara(estado.plan) !== "realista"; }
async function cargarEstilos(familia) {
  try { estilos.lista = (await api(`/api/local/estilos?familia=${encodeURIComponent(familia || "")}`)).estilos; } catch { estilos.lista = []; }
  if (!estilos.lista.some((e) => e.id === estilos.elegido)) estilos.elegido = "realista";
  pintarEstilos();
}
function pintarEstilos() {
  const calma = quieto();
  $("#estilos").replaceChildren(...estilos.lista.map((e) => {
    const muestra = e.muestra?.mp4
      ? el("video", { src: e.muestra.mp4, poster: e.muestra.jpg, muted: true, loop: true, playsinline: true, autoplay: !calma, preload: "metadata", "aria-hidden": "true", tabindex: "-1" })
      : el("span", { class: `muestra-vacia muestra-${e.id}`, "aria-hidden": "true" });
    if (muestra.tagName === "VIDEO") muestra.muted = true;
    return el("button", { type: "button", role: "radio", class: "estilo", "data-valor": e.id, "aria-label": `${e.nombre}. ${e.descripcion}` },
      el("span", { class: "estilo-muestra" }, muestra),
      el("span", { class: "estilo-nombre" }, e.nombre, e.recomendado && e.id !== "realista" ? el("small", { text: "Recomendado" }) : null),
      el("span", { class: "estilo-desc", text: e.descripcion }));
  }));
  marcar($("#estilos"), estilos.elegido);
  pintarUsoEstilo();
}
function pintarUsoEstilo() {
  const e = estilos.lista.find((x) => x.id === estilos.elegido);
  $("#estilo-uso").textContent = e ? `${e.descripcion} ${e.uso}` : "";
}
// Lo que solo vale para el 3D realista (colores de la paleta, calidad del 3D) se oculta con un estilo propio.
function pintarSegunEstilo() {
  const p = estado.plan;
  if (!p) return;
  const editorial = p.familia === "editorial";
  $("#bloque-color").hidden = editorial || empresaActiva() || estilizado();
  $("#fila-calidad").hidden = editorial || estilizado() || !p.escenas.some((e) => e.tres);
  $("#nota-calidad").hidden = p.calidad !== "alta";
  pintarEspera();
}
radios($("#estilos"), (v) => {
  estilos.elegido = v;
  try { localStorage.setItem(ESTILO_CLAVE, v); } catch { /* sin almacenamiento: vale para esta visita */ }
  pintarUsoEstilo();
  pintarSegunEstilo();
  pedirVista();
  rebote($("#cuadro"));
});

// ── El paso 1 se resume en una línea mientras se configura; «Cambiar» lo vuelve a abrir ──
function resumirPedido(si) {
  $("#paso-tipo").classList.toggle("compacto", si);
  $("#pedido-resumen").hidden = !si;
  if (si) $("#pedido-texto").textContent = [estado.tipo?.nombre, estado.analisis?.texto].filter(Boolean).join(" · ");
}
$("#pedido-cambiar").addEventListener("click", () => {
  resumirPedido(false);
  $("#paso-tipo").scrollIntoView({ behavior: suave(), block: "start" });
  $("#tema").focus({ preventScroll: true });
});

// ── Pasos: la barra de arriba dice dónde estás y lleva a cada parte ───────
function pasoActual(n) {
  document.querySelectorAll("#pasos-nav a").forEach((a) => {
    const k = Number(a.dataset.paso);
    if (k === n) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current");
    if (k > 1) a.setAttribute("aria-disabled", String($("#estudio").hidden));
  });
}
$("#pasos-nav").addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (!a) return;
  e.preventDefault();
  if (a.getAttribute("aria-disabled") === "true") { $("#tema").focus(); return; }
  if (a.dataset.paso === "1") resumirPedido(false);
  const destino = { 1: "#paso-tipo", 2: "#como", 3: "#revisar" }[a.dataset.paso];
  $(destino).scrollIntoView({ behavior: suave(), block: "start" });
});
// La parte que ocupa el centro de la pantalla marca el paso actual.
const obsPasos = new IntersectionObserver((entradas) => {
  if ($("#estudio").hidden) return;
  const vista = entradas.find((x) => x.isIntersecting);
  if (vista) pasoActual({ "paso-tipo": 1, como: 2, revisar: 3 }[vista.target.id]);
}, { rootMargin: "-45% 0px -45% 0px" });
["#paso-tipo", "#como", "#revisar"].forEach((sel) => obsPasos.observe($(sel)));

// ── Inicio ────────────────────────────────────────────────────────────────
pintarFichas();
pintarEjemplos();

// ── DeepSeek, optional ──────────────────────────────────────────────────────
// It only writes the script, in one call. Everything else (storyboard, 3D, voice, music, render) stays local.
// The key is stored on the server, in ~/.config/backlot-local; this page never sees it again.
let deepseek = { configurada: false };
function pintarDeepseek(d, nota) {
  deepseek = d;
  $("#deepseek-sin").hidden = d.configurada;
  $("#deepseek-con").hidden = !d.configurada;
  $("#deepseek-final").textContent = d.configurada ? (d.fuente === "entorno" ? "Del sistema" : ALUMNO ? `Tu clave: sk-…${d.final}` : `Guardada, termina en ${d.final}`) : "";
  $("#quitar-deepseek").hidden = d.fuente === "entorno";
  if (nota) $("#estado-deepseek").textContent = nota;
  mostrarEscribirIA();
}
function mostrarEscribirIA() {
  const b = $("#escribir-deepseek");
  b.hidden = !(deepseek.configurada && estado.plan) || empresaActiva();  // con datos de empresa no se inventa nada
  const ya = (estado.analisis?.versiones || []).some((v) => v.etiqueta === "Con DeepSeek");
  if (b.getAttribute("aria-busy") !== "true") b.textContent = ya ? "Escribir otra versión con DeepSeek" : "Escribir el guion con DeepSeek";
  if (!ya) $("#nota-escribir").textContent = "";
}
$("#escribir-deepseek").addEventListener("click", async (ev) => {
  const b = ev.currentTarget;
  b.setAttribute("aria-busy", "true");
  b.textContent = "Escribiendo el guion…";
  $("#nota-escribir").textContent = "";
  try {
    const r = await api("/api/local/deepseek/escribir", { texto: estado.analisis.texto, idea: estado.plan.idea });
    const vs = estado.analisis.versiones.filter((v) => v.etiqueta !== "Con DeepSeek");
    vs.push(r.plan);
    estado.analisis.versiones = vs;
    pintarVersiones();
    $("#versiones").querySelector(`[data-valor="${vs.length - 1}"]`)?.click();
    const t = r.uso && r.uso.total_tokens;
    $("#nota-escribir").textContent = t ? `Listo, con ${t.toLocaleString("es-PE")} tokens. Ya quedó guardado: editarlo y renderizarlo no vuelve a llamar a DeepSeek.`
      : "Listo. Ya quedó guardado.";
  } catch (err) {
    $("#nota-escribir").textContent = err.message;
  } finally {
    b.removeAttribute("aria-busy");
    mostrarEscribirIA();
  }
});
$("#guardar-deepseek").addEventListener("click", async () => {
  const c = $("#clave-deepseek");
  try {
    const d = await api("/api/local/deepseek", { clave: c.value });
    c.value = "";
    pintarDeepseek(d, ALUMNO ? "Clave guardada en tu espacio. Toca «Probar» para revisarla sin gastar saldo."
      : "Clave guardada en este equipo. Toca «Probar» para revisarla sin gastar saldo.");
  } catch (err) { $("#estado-deepseek").textContent = err.message; }
});
$("#clave-deepseek").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#guardar-deepseek").click(); } });
$("#probar-deepseek").addEventListener("click", async () => {
  $("#estado-deepseek").textContent = "Probando…";
  try { const d = await api("/api/local/deepseek/probar", {}); pintarDeepseek(d, d.detalle); } catch (err) { $("#estado-deepseek").textContent = err.message; }
});
$("#quitar-deepseek").addEventListener("click", async () => {
  try { pintarDeepseek(await api("/api/local/deepseek/quitar", {}), ALUMNO ? "Clave quitada de tu espacio." : "Clave quitada de este equipo."); } catch (err) { $("#estado-deepseek").textContent = err.message; }
});
api("/api/local/deepseek").then((d) => pintarDeepseek(d)).catch(() => {});

// ── Student version: the student's own keys (DeepSeek writes the script; Gemini reads it). Saved on the server in
// their own space, never shown again: only the last four characters. ──
const enlace = (href, texto) => el("a", { href, target: "_blank", rel: "noopener", text: texto });
function notaClave(nodo, ...partes) { nodo.replaceChildren(...partes); }
let gemini = { configurada: false };
function pintarGemini(d, nota) {
  gemini = d;
  $("#gemini-sin").hidden = d.configurada;
  $("#gemini-con").hidden = !d.configurada;
  $("#gemini-final").textContent = d.configurada ? `Tu clave: AIza…${d.final}` : "";
  if (nota) $("#estado-gemini").textContent = nota;
  const o = $('#motor option[value="gemini"]');
  if (o) o.disabled = !d.configurada;
  if (!d.configurada && estado.plan?.voz.motor === "gemini") { estado.plan.voz.motor = "piper"; $("#motor").value = "piper"; }
}
if (ALUMNO) {
  $("#fila-gemini").hidden = false;
  $('#motor option[value="auto"]')?.remove();
  $('#motor option[value="say"]')?.remove();
  $('#motor option[value="gemini"]').textContent = "Gemini, con tu clave";
  notaClave($("#estado-deepseek"), "Opcional. Con tu propia clave, DeepSeek escribe el guion en una llamada; el costo es tuyo. Consíguela en ",
    enlace("https://platform.deepseek.com/api_keys", "platform.deepseek.com"), ".");
  notaClave($("#estado-gemini"), "Opcional. Con tu propia clave gratis de Google, la narración sale con la voz de Gemini; la cuota es tuya y, si falla, se usa Piper. Consíguela en ",
    enlace("https://aistudio.google.com/apikey", "aistudio.google.com/apikey"), ".");
  api("/api/local/gemini").then((d) => pintarGemini(d)).catch(() => {});
  $("#guardar-gemini").addEventListener("click", async () => {
    const c = $("#clave-gemini");
    try {
      const d = await api("/api/local/gemini", { clave: c.value });
      c.value = "";
      pintarGemini(d, "Clave guardada en tu espacio. Toca «Probar» para revisarla sin gastar tu cuota. En «Motor de voz» elige Gemini.");
    } catch (err) { $("#estado-gemini").textContent = err.message; }
  });
  $("#clave-gemini").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#guardar-gemini").click(); } });
  $("#probar-gemini").addEventListener("click", async () => {
    $("#estado-gemini").textContent = "Probando…";
    try { const d = await api("/api/local/gemini/probar", {}); pintarGemini(d, d.detalle); } catch (err) { $("#estado-gemini").textContent = err.message; }
  });
  $("#quitar-gemini").addEventListener("click", async () => {
    try { pintarGemini(await api("/api/local/gemini/quitar", {}), "Clave quitada. La narración vuelve a Piper."); } catch (err) { $("#estado-gemini").textContent = err.message; }
  });
}

// ── Student version: today's quota under «Crear video» and the texts that change here ──
const cupo = { datos: null };
async function cargarCupo() {
  if (!ALUMNO) return;
  try { cupo.datos = await api("/api/local/cupo"); } catch { return; }
  pintarCupo();
}
function pintarCupo() {
  const c = cupo.datos;
  if (!c) return;
  const nota = $("#cupo-alumno");
  const sin = !c.sin_limite && c.quedan === 0;
  nota.textContent = c.sin_limite ? "Cuenta de instructor: sin límite diario." : sin
    ? `Ya creaste tus ${c.por_dia} videos de hoy. Mañana puedes crear ${c.por_dia} más.`
    : `Te ${c.quedan === 1 ? "queda 1 video" : `quedan ${c.quedan} videos`} hoy (de ${c.por_dia}). Máximo ${Math.round(c.max_segundos)} s cada uno.`;
  $("#crear").disabled = sin;
  if (estado.plan) pintarEspera();
}
if (ALUMNO) {
  $("#ver-ideas").textContent = "Ver todas las ideas";
  $("#tema").placeholder = `Por ejemplo: ${GENERAL.pista}`;
  $("#logo-archivo").setAttribute("accept", "image/png,image/jpeg");
  document.querySelectorAll(".logo-texto .opcional").forEach((n) => { n.textContent = "Opcional · PNG o JPG, hasta 2 MB"; });
  $(".empresa-privado").textContent = "Tus datos se guardan solo en este navegador. El logo queda en tu espacio de Backlot; nadie más lo ve.";
  $("#cupo-alumno").hidden = false;
  cargarCupo();
}

cargarResumenRecetario();
estado.catalogo = await api("/api/local/catalogo");
pintarIdeas();
cargarGaleria();
api("/api/local/voces").then((v) => {
  estado.voces = v;
  for (const k of ["gemini", "piper", "say"]) {
    const o = $(`#motor option[value="${k}"]`);
    if (o) o.disabled = !v[k].listo;
  }
}).catch(() => {});
