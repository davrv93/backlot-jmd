// Tools for the last three stages: adjust the sound, try a colour filter, trim the
// video, and read an animation's motion. Previews happen in the browser; "Crear
// versión" writes a new render, and audio changes before the render go to the agent.

import { el, fmtDuration, getJSON, mediaURL } from "/ui/lib.js";

const proyecto = decodeURIComponent(location.pathname.split("/p/")[1] || "");
const api = `/api/project/${encodeURIComponent(proyecto)}`;
const FILTROS = [["ninguno", "Original", "none"], ["calido", "Cálido", "sepia(.28) saturate(1.15)"], ["frio", "Frío", "hue-rotate(12deg) saturate(.92) brightness(1.02)"],
  ["byn", "Blanco y negro", "grayscale(1)"], ["contraste", "Más contraste", "contrast(1.15) saturate(1.1)"]];
const ajuste = { ganancia_db: 0, filtro: "ninguno", inicio: 0, fin: null };
// One player and one audio graph per file: rebuilding either would cut the sound.
const videos = new Map();
const ganancias = new WeakMap();
let aviso = "";
let creando = false;

function ganar(medio, db) {
  if (!ganancias.has(medio)) {
    const ctx = new AudioContext();
    const nodo = ctx.createGain();
    ctx.createMediaElementSource(medio).connect(nodo).connect(ctx.destination);
    ganancias.set(medio, { ctx, nodo });
  }
  const g = ganancias.get(medio);
  g.ctx.resume();
  g.nodo.gain.value = 10 ** (db / 20);
}

const db = (v) => `${v > 0 ? "+" : ""}${v} dB`;

function deslizador(id, valor, alCambiar) {
  const salida = el("output", { for: id }, db(valor));
  const input = el("input", { id, type: "range", min: "-12", max: "12", step: "1", value: String(valor),
    oninput: (e) => { salida.textContent = db(Number(e.target.value)); alCambiar(Number(e.target.value)); } });
  return [input, salida];
}

async function decir(texto, estado) {
  estado.textContent = "Enviando a tu agente…";
  try {
    const res = await fetch(`${api}/agente/mensaje`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
    if (!res.ok) throw new Error((await res.json()).detail || "No se pudo enviar");
    estado.textContent = "Enviado. Tu agente aplica el cambio y te vuelve a preguntar.";
  } catch (err) {
    estado.textContent = `${err.message}. Inténtalo otra vez.`;
  }
}

// Before the render exists a level change means a new mix, so it goes to the agent.
export function ajustesAudio(s) {
  const pistas = s.escuchas || [];
  if (!pistas.length) return null;
  let voz = 0;
  return el("div", { class: "herramientas" }, el("h3", {}, "Ajustar el sonido"),
    el("p", { class: "h-ayuda" }, "Mueve el volumen para oír cómo quedaría. Con «Pedir ajuste», tu agente lo aplica a la mezcla."),
    pistas.map((a, i) => {
      const nombre = a.tipo === "voz" ? (a.plano ? `Voz del plano ${a.plano}` : `Voz ${(voz += 1)}`) : a.mezcla ? "Música ajustada al video" : "Música";
      const audio = el("audio", { src: mediaURL(s.project_id, a.path), controls: "", preload: "metadata", "aria-label": nombre });
      const estado = el("p", { class: "h-estado", role: "status" });
      let nivel = 0;
      const [input, salida] = deslizador(`h-nivel-${i}`, 0, (v) => { nivel = v; ganar(audio, v); });
      return el("div", { class: "h-pista" }, el("b", {}, nombre), audio,
        el("div", { class: "h-fila" }, el("label", { for: `h-nivel-${i}` }, "Volumen"), input, salida,
          el("button", { type: "button", class: "gate-btn", onclick: () => {
            if (!nivel) { estado.textContent = "Mueve el volumen antes de pedir el ajuste."; return; }
            decir(`Ajusta el volumen de «${nombre}» en ${db(nivel)} y vuelve a mezclar.`, estado);
          } }, "Pedir ajuste")),
        estado);
    }));
}

export function graficoMovimiento(s, datos) {
  const v = datos.valores;
  const W = 1000, H = 190, X0 = 10, X1 = 990, Y0 = 24, Y1 = 150;
  const x = (t) => X0 + (t / datos.duracion) * (X1 - X0);
  const ns = "http://www.w3.org/2000/svg";
  const nodo = (tag, attrs, texto) => { const n = document.createElementNS(ns, tag); for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, val); if (texto) n.textContent = texto; return n; };
  const g = nodo("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Cantidad de movimiento a lo largo del video" });
  for (const [i, c] of (s.storyboard?.scenes || []).entries()) {
    g.append(nodo("line", { x1: x(c.start_seconds || 0), x2: x(c.start_seconds || 0), y1: Y0, y2: Y1, class: "gr-rejilla" }),
      nodo("text", { x: x(c.start_seconds || 0) + 5, y: Y1 + 22, class: "gr-eje" }, `Plano ${i + 1} · ${fmtDuration(c.start_seconds || 0)}`));
  }
  const d = v.map((val, i) => `${i ? "L" : "M"}${(X0 + (i / (v.length - 1 || 1)) * (X1 - X0)).toFixed(1)} ${(Y1 - val * (Y1 - Y0)).toFixed(1)}`).join(" ");
  g.append(nodo("path", { d, class: "gr-linea" }));
  return el("figure", { class: "grafico-ritmo" }, el("figcaption", {}, "Gráfico de movimiento"), g,
    el("p", {}, "La curva sube cuando la imagen cambia mucho de un cuadro al siguiente y baja cuando casi no se mueve. Los picos altos suelen ser cortes entre planos."));
}

export function herramientasVideo(s, alCrear) {
  const actual = s.media?.renders?.[0];
  if (!actual) return null;
  const src = mediaURL(s.project_id, actual.path);
  if (!videos.has(src)) {
    const v = el("video", { src, controls: "", preload: "metadata", playsinline: "" });
    v.addEventListener("timeupdate", () => { if (ajuste.fin && v.currentTime >= ajuste.fin) { v.pause(); v.currentTime = ajuste.inicio; } });
    videos.set(src, v);
  }
  const video = videos.get(src);
  video.style.filter = FILTROS.find(([id]) => id === ajuste.filtro)[2];
  const estado = el("p", { class: "h-estado", role: "status" }, aviso);
  const [volumen, salida] = deslizador("h-volumen", ajuste.ganancia_db, (v) => { ajuste.ganancia_db = v; ganar(video, v); });
  const tiempo = (campo, etiqueta) => {
    const input = el("input", { id: `h-${campo}`, type: "number", min: "0", step: "0.1", inputmode: "decimal", placeholder: campo === "fin" ? "final" : "0",
      oninput: (e) => { ajuste[campo] = e.target.value === "" ? (campo === "fin" ? null : 0) : Number(e.target.value); } });
    if (ajuste[campo]) input.value = String(ajuste[campo]);
    return el("div", { class: "h-tiempo" }, el("label", { for: `h-${campo}` }, etiqueta), input,
      el("button", { type: "button", class: "gate-link", onclick: () => { ajuste[campo] = Math.round(video.currentTime * 10) / 10; input.value = String(ajuste[campo]); } }, "Usar este momento"));
  };
  const crear = el("button", { type: "button", class: "gate-btn primario", disabled: creando ? "" : null, onclick: async () => {
    creando = true;
    aviso = "Creando la versión… tarda unos segundos.";
    alCrear();
    try {
      const res = await fetch(`${api}/ajustar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ajuste) });
      const datos = await res.json();
      if (!res.ok) throw new Error(datos.detail);
      Object.assign(ajuste, { ganancia_db: 0, filtro: "ninguno", inicio: 0, fin: null });
      aviso = "Versión creada. La original sigue guardada.";
    } catch (err) {
      aviso = `${err.message}.`;
    }
    creando = false;
    alCrear();
  } }, creando ? "Creando…" : "Crear versión ajustada");
  const grafico = el("div", { class: "h-movimiento" });
  if (/anim/i.test(s.pipeline?.pipeline_type || "")) {
    getJSON(`${api}/movimiento`).then((d) => { if (d.valores.length > 1) grafico.replaceChildren(graficoMovimiento(s, d)); }).catch(() => {});
  }
  return el("div", { class: "herramientas" },
    el("div", { class: "h-editor" },
      el("div", { class: "h-visor" }, video, el("small", {}, actual.path.split("/").pop())),
      el("div", { class: "h-controles" },
        el("h3", {}, "Ajustes rápidos"),
        el("div", { class: "h-fila" }, el("label", { for: "h-volumen" }, "Volumen"), volumen, salida),
        el("fieldset", { class: "opciones" }, el("legend", {}, "Filtro de color"),
          el("div", { class: "opciones-fila" }, FILTROS.map(([id, nombre, css]) => {
            const radio = el("input", { type: "radio", name: "h-filtro", id: `h-filtro-${id}`, value: id,
              onchange: () => { ajuste.filtro = id; video.style.filter = css; } });
            radio.checked = ajuste.filtro === id;
            return el("span", {}, radio, el("label", { for: `h-filtro-${id}` }, nombre));
          }))),
        el("fieldset", { class: "h-corte" }, el("legend", {}, "Cortar (segundos)"), tiempo("inicio", "Empieza en"), tiempo("fin", "Termina en")),
        el("p", { class: "h-ayuda" }, "El filtro que ves es aproximado. Al crear la versión se guarda un video nuevo; el original no se toca."),
        crear, estado)),
    grafico);
}
