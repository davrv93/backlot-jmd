// Ruta de skills: every stage of the pipeline in order, with the skill that runs
// it and the tools it may call, aligned on one rail. The current stage is
// highlighted so the viewer always knows what is being done and by which skill.
// Mounted outside #app, like the agent bar, so board re-renders never rebuild it.

import { ETAPAS, el, getJSON } from "/ui/lib.js";

const proyecto = decodeURIComponent(location.pathname.split("/p/")[1] || "");
const NOMBRES = {
  ...ETAPAS, brief: "Brief", guion: "Guion", storyboard: "Storyboard", escenas: "Escenas p5 + GSAP",
  render: "Render", revision: "Revisión", personaje: "Personaje",
};
// Prefixed classes: the board stylesheet already styles .pendiente, .espera and friends.
const ESTADOS = {
  completed: ["rs-hecha", "Hecha"], awaiting_human: ["rs-espera", "Espera tu respuesta"], in_progress: ["rs-ahora", "En curso"],
  failed: ["rs-fallo", "Falló"], pending: ["rs-pendiente", "Pendiente"],
};
// Stage names that depend on the recipe: in the p5 tutorial «assets» are the drawn scenes, not voice and music.
const POR_RECETA = {
  "tutorial-p5-gsap": { idea: "Idea y brief", script: "Guion", scene_plan: "Storyboard", assets: "Escenas p5 + GSAP",
    compose: "Render y verificación", publish: "Revisión final" },
};
// Tools in plain words, so a student reads what each stage does without knowing the code names.
const HERRAMIENTAS = {
  openrouter_video: "video con IA (OpenRouter)", openrouter_image: "imágenes con IA (OpenRouter)",
  openrouter_tts: "voz (OpenRouter)", openrouter_music: "música (OpenRouter)",
  hyperframes_compose: "render HTML → MP4 (HyperFrames)", video_compose: "armado del video",
  sprite_ciclo: "hoja de sprites del personaje", p5_tutorial: "escenas p5 + GSAP (verifica antes de renderizar)", bg_remove: "quitar fondo", audio_mixer: "mezcla de audio",
};

const boton = el("button", { type: "button", class: "rs-boton", "aria-expanded": "false", "aria-controls": "rs-panel" });
const panel = el("aside", { class: "rs-panel", id: "rs-panel", hidden: "", "aria-label": "Ruta de etapas y skills" });
let abierto = false;
let firma = "";

function actual(etapas) {
  return etapas.find((e) => e.status === "in_progress" || e.status === "awaiting_human")
    || etapas.find((e) => e.status !== "completed");
}

function pintar(estado) {
  const etapas = estado.stages || [];
  if (!etapas.length) { boton.hidden = true; return; }
  boton.hidden = false;
  const tipo = estado.pipeline?.pipeline_type;
  const nombre = (n) => POR_RECETA[tipo]?.[n] || NOMBRES[n] || n;
  const ahora = actual(etapas);
  const hechas = etapas.filter((e) => e.status === "completed").length;
  boton.replaceChildren(el("b", {}, "Ruta"), el("span", {}, ahora
    ? `${hechas + 1}/${etapas.length} · ${nombre(ahora.name)}${ahora.skill ? ` · skill ${ahora.skill.corto}` : ""}`
    : `${etapas.length}/${etapas.length} · terminado`));
  const nueva = JSON.stringify(etapas.map((e) => [e.name, e.status]));
  if (nueva === firma && panel.childElementCount) return;
  firma = nueva;
    panel.replaceChildren(
    el("header", {}, el("h2", {}, "Qué se hace y con qué skill"),
      el("button", { type: "button", class: "ab-cerrar", "aria-label": "Cerrar ruta", onclick: () => abrir(false) }, "×")),
    el("p", { class: "rs-nota" }, tipo && tipo !== "unknown"
      ? `Receta «${tipo}». Cada etapa la hace una skill; las etapas con candado esperan tu aprobación.`
      : "Este video aún no tiene receta. Al elegirla, aquí ves cada etapa con su skill."),
    el("ol", { class: "rs-lista" }, ...etapas.map((e, i) => {
      const [clase, texto] = ESTADOS[e.status] || ESTADOS.pending;
      const herramientas = [...(e.tools || []), ...(e.tools_opcionales || [])];
      return el("li", { class: `rs-etapa ${clase} ${e === ahora ? "actual" : ""}`, "aria-current": e === ahora ? "step" : null },
        el("span", { class: "rs-num", "aria-hidden": "true" }, String(i + 1)),
        el("div", { class: "rs-cuerpo" },
          el("p", { class: "rs-cab" }, el("b", {}, nombre(e.name)),
            e.gated ? el("span", { class: "rs-candado", title: "Espera tu aprobación" }, "aprobación") : null,
            el("span", { class: `rs-estado ${clase}` }, texto)),
          e.skill ? el("p", { class: "rs-skill" }, el("code", {}, e.skill.nombre), e.skill.resumen ? ` — ${e.skill.resumen}` : "") : el("p", { class: "rs-skill" }, "Sin skill propia"),
          herramientas.length ? el("p", { class: "rs-tools" }, ...herramientas.map((t) =>
            el("span", { class: (e.tools || []).includes(t) ? "obligatoria" : "" }, HERRAMIENTAS[t] || t))) : null,
          e.error ? el("p", { class: "rs-error" }, `Error: ${String(e.error).slice(0, 200)}`) : null));
    })));
}

function abrir(valor) {
  abierto = valor;
  panel.hidden = !valor;
  boton.setAttribute("aria-expanded", String(valor));
  document.body.classList.toggle("con-ruta", valor);
  try { localStorage.setItem("backlot.ruta", valor ? "1" : "0"); } catch { /* sin almacenamiento */ }
}

async function refrescar() {
  if (document.hidden) return;
  try { pintar(await getJSON(`/api/project/${encodeURIComponent(proyecto)}/state`)); } catch { /* se queda lo último */ }
}

if (proyecto) {
  boton.addEventListener("click", () => abrir(!abierto));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && abierto) abrir(false); });
  document.body.append(boton, panel);
  let guardado = "1";
  try { guardado = localStorage.getItem("backlot.ruta") ?? "1"; } catch { /* abierto por defecto */ }
  if (guardado === "1") abrir(true);
  refrescar();
  setInterval(refrescar, 4000);
  document.addEventListener("visibilitychange", refrescar);
}
