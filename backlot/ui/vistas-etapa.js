// Visual reading of each stage: a mind map for research, a summary for the proposal,
// a pacing chart for the script and a storyboard sheet for the scenes. All of it is
// drawn from the stage's own document; nothing is invented.

import { el, fmtDuration, fmtMoney } from "/ui/lib.js";
import { ajustesAudio, graficoMovimiento, herramientasVideo } from "/ui/herramientas.js";
import { conVersion, getJSON, mediaURL } from "/ui/lib.js";

const corto = (texto, n = 110) => {
  const t = String(texto || "").trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
const lista = (v) => (Array.isArray(v) ? v : []);
const svg = (tag, attrs = {}, ...hijos) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
};

function mapaInvestigacion(b) {
  const publico = b.audience_insights || {};
  const ramas = [
    ["Lo que se pregunta el público", lista(publico.common_questions)],
    ["Ideas equivocadas", lista(publico.misconceptions).map((m) => m.myth)],
    ["Datos que lo respaldan", lista(b.data_points).map((d) => d.claim)],
    ["Lo que nadie está contando", lista(b.landscape?.underserved_gaps)],
    ["Enfoques posibles", lista(b.angles_discovered).map((a) => a.name || a.hook)],
  ].filter(([, hojas]) => hojas.length);
  if (!ramas.length) return null;
  const fuentes = lista(b.sources).length;
  return el("figure", { class: "mapa", "aria-label": "Mapa de la investigación" },
    el("div", { class: "mapa-centro" }, el("span", {}, "Tema"), el("b", {}, corto(b.topic, 120)),
      fuentes ? el("small", {}, `${fuentes} fuente${fuentes === 1 ? "" : "s"} revisada${fuentes === 1 ? "" : "s"}`) : null),
    el("div", { class: "mapa-ramas" }, ramas.map(([nombre, hojas]) =>
      el("section", { class: "rama" }, el("h3", {}, nombre),
        el("ul", {}, hojas.slice(0, 4).map((h) => el("li", {}, corto(h, 130))),
          hojas.length > 4 ? el("li", { class: "mas" }, `y ${hojas.length - 4} más`) : null)))));
}

// Reference clips read as motion: the clip, its onion skin and how much it moves over time.
function referenciasEnMovimiento(s) {
  const refs = lista(s.referencias);
  if (!refs.length) return null;
  const base = `/api/project/${encodeURIComponent(s.project_id)}`;
  return el("section", { class: "referencias" }, el("h3", {}, "Referencias en movimiento"),
    el("p", { class: "h-ayuda" }, "Cada referencia con su piel de cebolla (varios momentos, uno sobre otro) y su curva de movimiento."),
    refs.map((r) => {
      const f = encodeURIComponent(r.path);
      const curva = el("div", {});
      getJSON(`${base}/movimiento?f=${f}`).then((d) => {
        if (d.valores.length > 1) curva.replaceChildren(graficoMovimiento({ storyboard: null }, d));
      }).catch(() => {});
      return el("article", { class: "referencia" }, el("h4", {}, r.nombre),
        el("div", { class: "ref-fila" },
          el("video", { src: mediaURL(s.project_id, r.path), controls: "", muted: "", loop: "", playsinline: "", preload: "metadata" }),
          el("figure", {}, el("img", { alt: `Piel de cebolla de ${r.nombre}`, loading: "lazy",
            src: conVersion(`/cebolla/${encodeURIComponent(s.project_id)}?a=0&b=2&n=8&w=640&f=${f}`) }), el("figcaption", {}, "Piel de cebolla"))),
        curva);
    }));
}

function resumenPropuesta(p) {
  const ideas = lista(p.concept_options);
  const elegida = ideas.find((c) => c.id === p.selected_concept?.concept_id) || ideas[0];
  if (!elegida) return null;
  const costo = p.cost_estimate || {};
  const partidas = lista(costo.line_items).filter((x) => x.estimated_usd);
  const dato = (titulo, valor) => (valor ? el("div", { class: "rp-dato" }, el("span", {}, titulo), el("b", {}, valor)) : null);
  return el("div", { class: "resumen-propuesta" },
    el("header", {},
      el("span", { class: "rp-marca" }, "Idea recomendada"),
      el("h3", {}, elegida.title), elegida.hook ? el("p", { class: "rp-gancho" }, `«${corto(elegida.hook, 160)}»`) : null),
    el("div", { class: "rp-datos" },
      dato("Duración", elegida.target_duration_seconds ? `${elegida.target_duration_seconds} s` : null),
      dato("Costo estimado", costo.total_estimated_usd != null ? fmtMoney(costo.total_estimated_usd) : null),
      dato("Para quién", corto(elegida.target_audience, 90)),
      dato("Tono", corto(elegida.tone, 60))),
    el("dl", { class: "rp-lineas" },
      elegida.core_message ? [el("dt", {}, "Mensaje"), el("dd", {}, elegida.core_message)] : null,
      elegida.visual_approach ? [el("dt", {}, "Cómo se verá"), el("dd", {}, corto(elegida.visual_approach, 260))] : null,
      p.selected_concept?.rationale ? [el("dt", {}, "Por qué esta"), el("dd", {}, corto(p.selected_concept.rationale, 260))] : null,
      elegida.cta ? [el("dt", {}, "Cierre"), el("dd", {}, elegida.cta)] : null),
    partidas.length ? el("table", { class: "rp-costos" },
      el("caption", {}, "En qué se gasta"),
      el("tbody", {}, partidas.map((x) => el("tr", {}, el("td", {}, corto(x.operation || x.tool, 70)), el("td", {}, fmtMoney(x.estimated_usd)))))) : null,
    ideas.length > 1 ? el("div", { class: "rp-otras" }, el("h4", {}, "También consideró"),
      el("ul", {}, ideas.filter((c) => c !== elegida).map((c) => el("li", {}, el("b", {}, c.title), c.hook ? ` · ${corto(c.hook, 90)}` : "")))) : null);
}

// Words per second per line: over ~2.5 the voice sounds rushed (150 words a minute).
const RITMO_COMODO = 2.5;

function graficoRitmo(guion) {
  const frases = lista(guion.sections).filter((x) => x.end_seconds > x.start_seconds);
  if (!frases.length) return null;
  const total = Math.max(...frases.map((x) => x.end_seconds));
  const ritmo = frases.map((x) => String(x.text || "").trim().split(/\s+/).filter(Boolean).length / (x.end_seconds - x.start_seconds));
  const tope = Math.max(4, Math.ceil(Math.max(...ritmo)));
  const W = 1000, H = 250, X0 = 46, X1 = 990, Y0 = 26, Y1 = 206;
  const x = (t) => X0 + (t / total) * (X1 - X0);
  const y = (v) => Y1 - (v / tope) * (Y1 - Y0);
  const paso = total <= 20 ? 1 : total <= 60 ? 5 : 10;
  const g = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Ritmo de la voz en cada frase" });
  for (let t = 0; t <= total + 0.01; t += paso) {
    g.append(svg("line", { x1: x(t), x2: x(t), y1: Y0, y2: Y1, class: "gr-rejilla" }),
      svg("text", { x: x(t) + 4, y: Y0 - 8, class: "gr-eje" }, `${t} s`));
  }
  g.append(svg("line", { x1: X0, x2: X1, y1: y(RITMO_COMODO), y2: y(RITMO_COMODO), class: "gr-comodo" }),
    svg("text", { x: X0 - 6, y: y(RITMO_COMODO) + 4, class: "gr-eje fin" }, "2,5"),
    svg("text", { x: X0 - 6, y: Y1 + 4, class: "gr-eje fin" }, "0"));
  let d = "";
  frases.forEach((f, i) => {
    d += `${i ? "L" : "M"}${x(f.start_seconds).toFixed(1)} ${y(ritmo[i]).toFixed(1)} L${x(f.end_seconds).toFixed(1)} ${y(ritmo[i]).toFixed(1)} `;
    g.append(svg("text", { x: (x(f.start_seconds) + x(f.end_seconds)) / 2, y: Y1 + 26, class: `gr-plano${ritmo[i] > RITMO_COMODO ? " rapido" : ""}` }, `${i + 1}`));
  });
  g.append(svg("path", { d, class: "gr-linea" }));
  const rapidas = ritmo.map((r, i) => (r > RITMO_COMODO ? i + 1 : 0)).filter(Boolean);
  return el("figure", { class: "grafico-ritmo" }, el("figcaption", {}, "Ritmo de lectura"), g,
    el("p", {}, "La línea es cuántas palabras por segundo lleva cada frase. La punteada marca 2,5, un ritmo cómodo. ",
      rapidas.length ? `Va apurada la frase ${rapidas.join(", ")}: acórtala o dale más tiempo.` : "Ninguna frase va apurada."));
}

function vistaGuion(guion) {
  const frases = lista(guion.sections);
  if (!frases.length) return null;
  return el("div", { class: "vista-guion" },
    el("ol", { class: "guion-frases" }, frases.map((f, i) => el("li", {},
      el("span", {}, `${i + 1} · ${fmtDuration(f.start_seconds)}–${fmtDuration(f.end_seconds)}`), el("p", {}, f.text)))),
    graficoRitmo(guion));
}

const FPS = 30;
function codigoTiempo(seg) {
  const cuadros = Math.round((seg || 0) * FPS);
  const dos = (n) => String(n).padStart(2, "0");
  return `${dos(Math.floor(cuadros / FPS / 3600))}:${dos(Math.floor(cuadros / FPS / 60) % 60)}:${dos(Math.floor(cuadros / FPS) % 60)}:${dos(cuadros % FPS)}`;
}

// Extra lines for a storyboard panel, read from the scene plan.
export function notasPlano(escena) {
  return [["Cámara", escena?.framing], ["Movimiento", escena?.movement],
    ["Nota", escena?.transition_out || escena?.overlay_notes]].filter(([, v]) => v).map(([k, v]) => [k, corto(v, 170)]);
}

export function cabeceraStoryboard(s, total) {
  const salida = s.artifacts.render_report?.outputs?.[0];
  const duracion = s.storyboard?.total_duration_seconds;
  return el("header", { class: "sb-cabecera" }, el("h3", {}, `${s.title} · Storyboard`),
    el("span", {}, [`${total} plano${total === 1 ? "" : "s"}`, duracion ? `${Math.round(duracion)} s` : null, `${FPS} fps`, salida?.resolution]
      .filter(Boolean).join(" · ")));
}

export function tiempoPlano(inicio) {
  return `TC ${codigoTiempo(inicio)} · cuadro ${Math.round((inicio || 0) * FPS) + 1}`;
}

// The visual for a stage, or null when its document has nothing to draw.
export function vistaEtapa(nombre, s, repintar) {
  const a = s.artifacts || {};
  if (nombre === "assets") return ajustesAudio(s);
  if (nombre === "edit" || nombre === "compose") return herramientasVideo(s, repintar);
  if (nombre === "research" && a.research_brief) {
    const partes = [mapaInvestigacion(a.research_brief), referenciasEnMovimiento(s)].filter(Boolean);
    return partes.length ? el("div", { class: "vista-investigacion" }, partes) : null;
  }
  if (nombre === "proposal" && a.proposal_packet) return resumenPropuesta(a.proposal_packet);
  if (nombre === "script" && a.script) return vistaGuion(a.script);
  return null;
}
