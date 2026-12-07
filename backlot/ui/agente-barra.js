// The agent bar: lives at the bottom of every production so talking, editing
// and approving happen in one place. Mounted outside #app so board re-renders
// never rebuild it.

import { ETAPAS, el, getJSON, icono } from "/ui/lib.js";

const proyecto = decodeURIComponent(location.pathname.split("/p/")[1] || "");
const api = `/api/project/${encodeURIComponent(proyecto)}/agente`;
let charla = null;
let abierta = false;
let enviando = false;
let vistos = 0;
let aviso = "";
let version = null;      // {version, probada} of the installed agent

const estado = el("button", { type: "button", class: "ab-estado", "aria-expanded": "false", "aria-controls": "ab-panel" });
const entrada = el("textarea", { class: "ab-entrada", rows: "1", maxlength: "3000", "aria-label": "Mensaje para tu agente",
  placeholder: "Pídele un cambio o hazle una pregunta…" });
const enviar = el("button", { type: "button", class: "ab-enviar", "aria-label": "Enviar a tu agente" }, icono("enviar"));
const detener = el("button", { type: "button", class: "ab-detener", hidden: "" }, "Detener");
const hilo = el("div", { class: "ab-hilo", role: "log", "aria-live": "polite" });
const pie = el("p", { class: "ab-pie" });
const panel = el("section", { class: "ab-panel", id: "ab-panel", hidden: "", "aria-label": "Conversación con tu agente" },
  el("header", {}, el("h2", {}, "Tu agente"),
    el("a", { href: "/agente", target: "_blank", rel: "noopener" }, "Chat completo"),
    el("button", { type: "button", class: "ab-cerrar", "aria-label": "Cerrar conversación", onclick: () => abrir(false) }, icono("cerrar"))),
  hilo, pie);
// Con qué se genera: el proveedor, el modelo de video y lo que cuesta cada clip, siempre a la vista.
let servicios = null;
const dolares = (v) => `US$ ${Number(v).toFixed(2).replace(".", ",")}`;
const servicio = el("button", { type: "button", class: "ab-servicio", "aria-expanded": "false", "aria-controls": "ab-servicios",
  title: "Con qué se generan el video, la voz y la música" });
const cajaServicios = el("section", { class: "ab-servicios", id: "ab-servicios", hidden: "", "aria-label": "Servicios de generación" });

const RECOMENDADO = 6; // the first entries of each list are the recommended ones (server order)

function selector(id, lista, elegido, alCambiar) {
  const opcion = (m) => el("option", { value: m.id, selected: m.id === elegido ? "" : null }, `${m.nombre} · ${m.texto}`);
  return el("select", { id, onchange: (e) => alCambiar(e.target.value) },
    el("optgroup", { label: "Recomendados" }, ...lista.slice(0, RECOMENDADO).map(opcion)),
    lista.length > RECOMENDADO ? el("optgroup", { label: `Todos los de OpenRouter (${lista.length})` }, ...lista.slice(RECOMENDADO).map(opcion)) : null);
}

function pintarServicios() {
  const s = servicios;
  if (!s) { servicio.hidden = true; return; }
  servicio.hidden = false;
  servicio.className = `ab-servicio ${s.clave ? "lista" : "falta"}`;
  const clip = s.costo_clip != null ? `${s.costo_aprox ? "≈ " : ""}${dolares(s.costo_clip)} por clip` : "precio por confirmar";
  servicio.replaceChildren(el("i", { "aria-hidden": "true" }), el("b", {}, s.proveedor),
    el("span", {}, s.clave ? `${s.nombres.video} · ${clip}` : "falta la clave"));
  const p = s.preferencias;
  const cambiar = async (cambio) => {
    try {
      const res = await fetch("/api/servicios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cambio) });
      if (res.ok) { servicios = await res.json(); pintarServicios(); }
    } catch { /* se queda la elección anterior */ }
  };
  const botones = (rotulo, valores, actual, clave, texto) => el("div", { class: "ab-opciones", role: "group", "aria-label": rotulo },
    ...valores.map((v) => el("button", { type: "button", class: v === actual ? "activa" : "", "aria-pressed": String(v === actual),
      onclick: () => cambiar({ [clave]: v }) }, texto(v))));
  const audio = el("label", { class: "ab-audio" },
    el("input", { type: "checkbox", checked: p.audio || s.audio_obligado ? "" : null, disabled: s.audio_obligado ? "" : null,
      onchange: (e) => cambiar({ audio: e.target.checked }) }),
    s.audio_obligado ? "Con sonido (este modelo siempre lo incluye)" : "Con sonido (si el modelo lo vende, cuesta más)");
  const bloque = (titulo, ...hijos) => el("fieldset", { class: "ab-serv-bloque" }, el("legend", {}, titulo), ...hijos);
  cajaServicios.replaceChildren(...[
    el("header", {}, el("h2", {}, "Con qué se genera"),
      el("button", { type: "button", class: "ab-cerrar", "aria-label": "Cerrar servicios", onclick: () => abrirServicios(false) }, icono("cerrar"))),
    el("p", { class: "ab-serv-estado" }, s.solo_openrouter
      ? "Todo sale solo por OpenRouter. Elige un modelo para cada cosa; tu agente usa exactamente esos."
      : "Todo sale por OpenRouter. Elige un modelo para cada cosa; tu agente usa exactamente esos."),
    s.clave ? null : el("p", { class: "ab-serv-falta" },
      "Falta tu clave de OpenRouter. Ponla en el archivo .env de OpenMontage, en la línea OPENROUTER_API_KEY, y vuelve aquí."),
    bloque("Video",
      selector("ab-modelo", s.listas.video, p.video_modelo, (v) => cambiar({ video_modelo: v })),
      el("span", { class: "ab-serv-rotulo" }, "Duración de cada clip"),
      botones("Duración de cada clip", s.duraciones.length > 8 ? s.duraciones.filter((d) => [3, 4, 5, 6, 8, 10, 15].includes(d)) : s.duraciones, p.duracion, "duracion", (d) => `${d} s`),
      s.resoluciones.length > 1 ? botones("Resolución", s.resoluciones, p.resolucion, "resolucion", (r) => r) : null,
      audio,
      el("p", { class: "ab-serv-costo" }, el("b", {}, s.costo_clip != null ? `${s.costo_aprox ? "≈ " : ""}${dolares(s.costo_clip)}` : "Sin precio publicado"),
        ` por clip de ${p.duracion} s a ${p.resolucion}.`)),
    bloque("Imágenes (personajes, fondos, poses)",
      selector("ab-imagen", s.listas.imagen, p.imagen_modelo, (v) => cambiar({ imagen_modelo: v }))),
    bloque("Voz", selector("ab-voz", s.listas.voz, p.voz_modelo, (v) => cambiar({ voz_modelo: v }))),
    bloque("Música", selector("ab-musica", s.listas.musica, p.musica_modelo, (v) => cambiar({ musica_modelo: v }))),
    el("p", { class: "ab-serv-nota" }, "Lo que se puede dibujar con código (p5.js y GSAP) no se genera ni cuesta. Antes de generar, tu agente te dice cuántos archivos y el total, y espera tu sí."),
  ].filter(Boolean));
}

function abrirServicios(valor) {
  if (valor && typeof abrirConsumo === "function" && !cajaConsumo.hidden) abrirConsumo(false);
  cajaServicios.hidden = !valor;
  servicio.setAttribute("aria-expanded", String(valor));
  if (valor) leerServicios();
}
async function leerServicios() {
  try { servicios = await getJSON("/api/servicios"); } catch { /* el botón se queda como estaba */ }
  pintarServicios();
}
servicio.addEventListener("click", () => abrirServicios(cajaServicios.hidden));

// Consumo siempre a la vista: lo gastado en este video y los saldos de OpenRouter y DeepSeek.
const medidor = el("button", { type: "button", class: "ab-consumo", "aria-expanded": "false", "aria-controls": "ab-consumo-caja",
  title: "Lo que lleva gastado este video" });
const cajaConsumo = el("section", { class: "ab-servicios ab-consumo-caja", id: "ab-consumo-caja", hidden: "", "aria-label": "Consumo" });
let consumo = null;
function pintarConsumo() {
  const c = consumo;
  if (!c) { medidor.hidden = true; return; }
  medidor.hidden = false;
  const o = c.openrouter || {};
  const d = c.deepseek || {};
  const bajo = (o.saldo != null && o.saldo < 1) || (d.saldo != null && d.saldo < 0.5);
  medidor.className = `ab-consumo ${bajo ? "bajo" : ""}`;
  medidor.replaceChildren(el("i", { "aria-hidden": "true" }),
    el("b", {}, c.total_proyecto != null ? dolares(c.total_proyecto) : "US$ —"),
    el("span", {}, [o.saldo != null ? `OR ${dolares(o.saldo)}` : null, d.saldo != null ? `DS ${dolares(d.saldo)}` : null].filter(Boolean).join(" · ") || "saldos…"));
  const fila = (k, v) => el("div", { class: "ab-cons-fila" }, el("span", {}, k), el("b", {}, v));
  const usd = (v) => (v == null ? "—" : dolares(v));
  cajaConsumo.replaceChildren(...[
    el("header", {}, el("h2", {}, "Consumo"),
      el("button", { type: "button", class: "ab-cerrar", "aria-label": "Cerrar consumo", onclick: () => abrirConsumo(false) }, icono("cerrar"))),
    el("p", {}, "Se actualiza solo cada 15 segundos. OpenRouter cobra video, imágenes, voz y música; DeepSeek cobra al agente."),
    el("fieldset", { class: "ab-serv-bloque" }, el("legend", {}, "Este video"),
      fila("OpenRouter", usd(o.proyecto)), fila("Agente (DeepSeek)", usd(d.proyecto)), fila("Total", usd(c.total_proyecto))),
    el("fieldset", { class: "ab-serv-bloque" }, el("legend", {}, "OpenRouter"),
      o.error ? el("p", {}, o.error) : null,
      c.clave_openrouter ? null : el("p", {}, "Sin clave: no se puede leer el saldo."),
      fila("Saldo", usd(o.saldo)), fila("Gastado hoy", usd(o.hoy)), fila("Desde que abriste Backlot", usd(o.sesion))),
    el("fieldset", { class: "ab-serv-bloque" }, el("legend", {}, "DeepSeek (tu agente)"),
      fila("Saldo", usd(d.saldo)), d.conectado ? null : el("p", {}, "El saldo aparece cuando el agente está conectado.")),
  ].filter(Boolean));
}
function abrirConsumo(valor) {
  cajaConsumo.hidden = !valor;
  medidor.setAttribute("aria-expanded", String(valor));
  if (valor) { abrirServicios(false); leerConsumo(); }
}
async function leerConsumo() {
  try { consumo = await getJSON(`/api/consumo?proyecto=${encodeURIComponent(proyecto)}`); } catch { /* se queda el último dato */ }
  pintarConsumo();
}
medidor.addEventListener("click", () => abrirConsumo(cajaConsumo.hidden));

const barra = el("footer", { class: "ab-barra", "aria-label": "Tu agente" }, estado, medidor, servicio, entrada, detener, enviar);

function limpio(texto) {
  // The agent writes Markdown; the bar shows plain sentences.
  return texto.replace(/^#{1,6}\s*/gm, "").replace(/\*\*|`/g, "").replace(/^\s*[-*]\s+/gm, "• ").replace(/\n{3,}/g, "\n\n").trim();
}

async function decidirPermiso(permitir) {
  enviando = true;
  pintar();
  try {
    const res = await fetch(`${api}/permiso`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ permitir }) });
    if (!res.ok) throw new Error((await res.json()).detail);
    aviso = "";
  } catch (err) {
    aviso = `${err.message}. Respóndelo en el chat completo.`;
  }
  enviando = false;
  await refrescar();
}

function tarjetaPermiso(p) {
  return el("article", { class: "ab-msj permiso" },
    el("b", {}, "Tu agente pide un permiso"),
    el("p", {}, p.motivo || `Quiere usar «${p.herramienta}» fuera de su carpeta de trabajo.`),
    p.orden ? el("code", {}, p.orden) : null,
    p.respondible
      ? el("div", { class: "ab-botones" },
        el("button", { type: "button", class: "gate-btn primario", disabled: enviando ? "" : null, onclick: () => decidirPermiso(true) }, "Permitir una vez"),
        el("button", { type: "button", class: "gate-btn", disabled: enviando ? "" : null, onclick: () => decidirPermiso(false) }, "Rechazar"))
      : el("a", { href: "/agente", target: "_blank", rel: "noopener" }, "Responder en el chat completo"));
}

function abrir(valor) {
  abierta = valor;
  panel.hidden = !abierta;
  estado.setAttribute("aria-expanded", String(abierta));
  if (abierta) {
    vistos = charla?.mensajes.length || 0;
    hilo.scrollTop = hilo.scrollHeight;
  }
  pintar();
}

// Reloj local: el servidor manda «ahora» para no depender de la hora del navegador.
let desfase = 0;
const duracion = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`;
};
const transcurrido = (t) => duracion(Date.now() + desfase - t);

function tarjetaActividad(a) {
  if (!a) return el("article", { class: "ab-msj agente ahora" }, "Trabajando…");
  const quieto = Date.now() + desfase - (a.ultimo || a.desde);
  const enCurso = a.acciones.some((x) => !x.lista);
  return el("article", { class: "ab-msj agente ab-actividad", "aria-live": "polite" }, ...[
    el("p", { class: "ab-act-cab" }, el("i", { class: "ab-giro", "aria-hidden": "true" }), el("b", {}, "Trabajando"),
      el("span", { class: "ab-reloj", "data-desde": a.desde }, transcurrido(a.desde)),
      a.pasos ? el("span", {}, `paso ${a.pasos}`) : null),
    a.acciones.length ? el("ol", { class: "ab-pasos" }, ...a.acciones.map((x) =>
      el("li", { class: x.lista ? "lista" : "en-curso" }, x.texto))) : null,
    !a.acciones.length || !enCurso ? el("p", { class: "ab-act-nota" }, "Piensa el siguiente paso…") : null,
    quieto > 90000 ? el("p", { class: "ab-act-nota" },
      `Este paso lleva ${duracion(quieto)}. Un render o una descarga tarda; puedes detenerlo con «Detener».`) : null,
  ].filter(Boolean));
}

function tic() {
  for (const n of document.querySelectorAll(".ab-reloj")) n.textContent = transcurrido(Number(n.dataset.desde));
}

function etiqueta() {
  const c = charla;
  if (aviso) return ["alerta", aviso];
  if (!c) return ["", "Conectando con tu agente…"];
  if (c.error) return ["alerta", "No hay conexión con tu agente"];
  if (c.permiso) return ["alerta", "Tu agente pide un permiso"];
  if (c.trabajando) return ["activo", `Trabajando${c.etapa ? ` en ${ETAPAS[c.etapa] || c.etapa}` : ""}…`];
  if (c.espera) return ["espera", `Espera tu respuesta: ${ETAPAS[c.espera] || c.espera}`];
  if (!c.conectado) return ["", "Escríbele para conectar tu agente"];
  return ["listo", "Tu agente está listo"];
}

function pintar() {
  if (!charla?.disponible && !aviso) { barra.hidden = true; panel.hidden = true; return; }
  barra.hidden = false;
  const [clase, texto] = etiqueta();
  const nuevos = charla ? charla.mensajes.filter((m) => m.rol === "agente").length : 0;
  const ultimo = charla?.mensajes.filter((m) => m.rol === "agente").at(-1);
  // While it works the agent's notes are scratch work; show its words only once the turn ends.
  const act = charla?.trabajando ? charla.actividad : null;
  const detalle = act ? (act.acciones.at(-1)?.texto || "Piensa el siguiente paso…")
    : !charla?.trabajando && !abierta && ultimo ? ultimo.texto : "";
  estado.className = `ab-estado ${clase}`;
  estado.replaceChildren(...[el("i", { "aria-hidden": "true" }), el("b", {}, texto),
    act ? el("span", { class: "ab-reloj ab-tiempo", "data-desde": act.desde }, transcurrido(act.desde)) : null,
    detalle ? el("span", {}, limpio(detalle).split("\n")[0].slice(0, 140)) : null,
    !abierta && charla && nuevos > vistos ? el("em", {}, "Nuevo") : null].filter(Boolean));
  detener.hidden = !charla?.trabajando;
  enviar.disabled = enviando;
  if (!charla) return;
  const abajo = hilo.scrollHeight - hilo.scrollTop - hilo.clientHeight < 60;
  hilo.replaceChildren(...[...charla.mensajes.map((m) => el("article", { class: `ab-msj ${m.rol}` }, limpio(m.texto))),
    charla.trabajando ? tarjetaActividad(charla.actividad) : null,
    charla.permiso ? tarjetaPermiso(charla.permiso) : null,
    !charla.mensajes.length && !charla.trabajando ? el("p", { class: "ab-vacio" }, "Aquí verás lo que tu agente hace y te dice. Escríbele abajo.") : null].filter(Boolean));
  if (abajo) hilo.scrollTop = hilo.scrollHeight;
  if (abierta) vistos = nuevos;
  const dinero = (v) => `US$ ${v.toFixed(2).replace(".", ",")}`;
  pie.textContent = [
    charla.costo != null ? `Costo del agente en este video: ${dinero(Math.max(0, charla.costo))}` : null,
    charla.saldo != null ? `Saldo DeepSeek: ${dinero(charla.saldo)}` : null,
    charla.costo == null && charla.tokens ? `${(charla.tokens / 1e6).toFixed(1)} millones de tokens` : null,
    version && !version.probada ? `DeepSeek Harness ${version.version} aún no está probado con Backlot` : null,
  ].filter(Boolean).join(" · ");
}

async function refrescar() {
  if (document.hidden) return;
  try {
    const antes = charla?.permiso?.llamada;
    charla = await getJSON(api);
    if (charla.actividad?.ahora) desfase = charla.actividad.ahora - Date.now();
    // A permission blocks the agent: bring it to the viewer instead of waiting for a click.
    if (charla.permiso && charla.permiso.llamada !== antes && !abierta) abrir(true);
  } catch {
    charla = { ...(charla || { disponible: true, mensajes: [] }), error: true };
  }
  pintar();
}

async function mandar() {
  const texto = entrada.value.trim();
  if (!texto || enviando) return;
  enviando = true;
  aviso = "";
  pintar();
  try {
    const res = await fetch(`${api}/mensaje`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
    if (!res.ok) throw new Error((await res.json()).detail);
    entrada.value = "";
    entrada.style.height = "";
    abrir(true);
  } catch (err) {
    aviso = `${err.message}. Tu mensaje sigue aquí: inténtalo otra vez.`;
  }
  enviando = false;
  await refrescar();
}

estado.addEventListener("click", () => abrir(!abierta));
enviar.addEventListener("click", mandar);
detener.addEventListener("click", async () => {
  detener.disabled = true;
  await fetch(`${api}/cancelar`, { method: "POST" }).catch(() => {});
  detener.disabled = false;
  refrescar();
});
entrada.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); mandar(); }
  if (e.key === "Escape" && abierta) abrir(false);
  if (e.key === "Escape" && !cajaServicios.hidden) abrirServicios(false);
  if (e.key === "Escape" && !cajaConsumo.hidden) abrirConsumo(false);
});
entrada.addEventListener("input", () => {
  entrada.style.height = "";
  entrada.style.height = `${Math.min(entrada.scrollHeight, 120)}px`;
});

if (proyecto) {
  document.body.append(panel, cajaServicios, cajaConsumo, barra);
  leerServicios();
  leerConsumo();
  setInterval(() => { if (!document.hidden) leerConsumo(); }, 15000);
  setInterval(() => { if (!document.hidden && cajaServicios.hidden) leerServicios(); }, 15000);
  document.body.classList.add("con-agente");
  // The board rewrites the URL on load, so the library leaves this note instead of a query flag.
  try {
    if (sessionStorage.getItem("backlot.agente.abrir") === proyecto) abrir(true);
    sessionStorage.removeItem("backlot.agente.abrir");
  } catch { /* sin almacenamiento, la conversación se abre con un clic */ }
  refrescar();
  getJSON("/api/agente").then((v) => { version = v; pintar(); }).catch(() => {});
  setInterval(refrescar, 2500);
  setInterval(tic, 1000);
  document.addEventListener("visibilitychange", refrescar);
}
