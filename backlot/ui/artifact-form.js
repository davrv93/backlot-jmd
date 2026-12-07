// Fichas de lectura desde los valores reales del JSON; nunca guardan ni reescriben artefactos.
import { el } from "/ui/lib.js";

const LABELS = {
  research_brief:"Investigación", proposal_packet:"Propuesta", brief:"Idea", script:"Guion",
  scene_plan:"Plan de escenas", asset_manifest:"Recursos", edit_decisions:"Edición",
  render_report:"Informe de video", final_review:"Revisión final", publish_log:"Publicación",
  character_design:"Diseño de personajes", decision_log:"Decisiones", version:"Versión",
  title:"Título", topic:"Tema", research_date:"Fecha de investigación", landscape:"Panorama",
  trending:"Tendencias", data_points:"Datos relevantes", audience_insights:"Audiencia",
  expert_voices:"Voces expertas", angles_discovered:"Enfoques", visual_references:"Referencias visuales",
  sources:"Fuentes", research_summary:"Resumen de investigación", metadata:"Metadatos",
  concept_options:"Conceptos", selected_concept:"Concepto elegido", production_plan:"Plan de producción",
  cost_estimate:"Estimación de costo", approval:"Aprobación", total_duration_seconds:"Duración total (s)",
  voice_performance:"Interpretación de voz", sections:"Secciones", style_playbook:"Estilo visual",
  scenes:"Escenas", assets:"Recursos", total_cost_usd:"Costo total (USD)", cuts:"Cortes",
  overlays:"Sobreimpresiones", audio:"Audio", subtitles:"Subtítulos", music:"Música",
  transitions:"Transiciones", renderer_family:"Motor de composición", render_runtime:"Runtime",
  composition_mode:"Modo de composición", bespoke:"Composición a medida", end_tag:"Cierre",
  slideshow_risk_score:"Riesgo de presentación estática", outputs:"Archivos resultantes",
  render_time_seconds:"Tiempo de renderizado (s)", warnings:"Advertencias",
  verification_notes:"Notas de verificación", render_grammar:"Lenguaje visual", entries:"Publicaciones",
  id:"Identificador", name:"Nombre", label:"Etiqueta", text:"Texto", description:"Descripción",
  summary:"Resumen", hook:"Gancho", start_seconds:"Inicio (s)", end_seconds:"Final (s)",
  duration_seconds:"Duración (s)", visual_approach:"Enfoque visual", target_duration_seconds:"Duración prevista (s)",
  speaker_directions:"Dirección de voz", enhancement_cues:"Indicaciones visuales", type:"Tipo",
  path:"Archivo", model:"Modelo", provider:"Proveedor", prompt:"Instrucción", reason:"Motivo",
  resolution:"Resolución", format:"Formato", fps:"Fotogramas por segundo", status:"Estado",
  narration:"Narración", required_assets:"Recursos necesarios", script_section_id:"Sección del guion",
  shot_language:"Lenguaje del plano", camera_movement:"Movimiento de cámara", shot_size:"Encuadre",
  lighting_key:"Iluminación", shot_intent:"Intención del plano", confidence:"Confianza",
  url:"Enlace", source:"Fuente", citation:"Referencia", value:"Valor", key:"Clave",
  selected:"Selección", options_considered:"Opciones evaluadas", subject:"Asunto", category:"Categoría",
};
const selections = new Map();
let nextId = 0;
export function artifactLabel(key) {
  return (Object.hasOwn(LABELS,key) ? LABELS[key] : null) || String(key).replace(/[_-]/g," ").replace(/\b\w/, letter => letter.toUpperCase());
}
const complex = value => value !== null && typeof value === "object";
const memory = (key, fallback) => selections.has(key) ? selections.get(key) : fallback;

function scalarField(key, value, path) {
  const id = `artifact-field-${++nextId}`;
  const text = value == null ? "No definido" : typeof value === "boolean" ? (value ? "Sí" : "No") : String(value);
  const prose = ["text","description","summary","narration","speaker_directions","research_summary"].includes(key);
  const long = text.length > 75 || text.includes("\n") || (prose && text.length > 35);
  const input = el(long ? "textarea" : "input", {
    id, readonly:"", "data-field-path":path, spellcheck:"false",
    ...(long ? {rows: String(Math.min(8, Math.max(3, text.split("\n").length, Math.ceil(text.length / 85))))} : {type:"text"}),
  });
  input.value = text;
  return el("div", {class:`artifact-field${long ? " wide" : ""}`},
    el("label", {for:id}, artifactLabel(key)), input);
}

function nodeContent(value, path, refresh, depth = 0) {
  if (!complex(value)) return scalarField("value", value, path);
  if (depth > 10) return scalarField("description", JSON.stringify(value, null, 2), path);
  if (Array.isArray(value)) {
    if (!value.length) return el("p", {class:"artifact-empty"}, "Esta lista está vacía.");
    const index = Math.max(0, Math.min(value.length - 1, Number(memory(path, 0)) || 0));
    const select = el("select", {"aria-label":`Elegir elemento de ${artifactLabel(path.split(".").pop())}`,
      onchange:event => {selections.set(path, Number(event.target.value));refresh();}});
    value.forEach((item, position) => {
      const name = complex(item) && !Array.isArray(item) ? item.title || item.label || item.name || item.id : null;
      select.append(el("option", {value:String(position)}, `${position+1}. ${name == null ? "Elemento" : String(name).slice(0,90)}`));
    });
    select.value = String(index);
    const change = delta => {selections.set(path, index+delta);refresh();};
    return el("section", {class:"artifact-array", "aria-label":"Contenido de la lista"},
      el("div", {class:"artifact-array-controls"},
        el("span", {class:"array-counter"}, `${index+1} de ${value.length}`),select,
        el("button", {type:"button", "aria-label":"Elemento anterior", disabled:index===0 ? "" : null, onclick:()=>change(-1)}, "←"),
        el("button", {type:"button", "aria-label":"Elemento siguiente", disabled:index===value.length-1 ? "" : null, onclick:()=>change(1)}, "→")),
      nodeContent(value[index],`${path}[${index}]`,refresh,depth+1));
  }
  const entries = Object.entries(value);
  if (!entries.length) return el("p", {class:"artifact-empty"}, "Este objeto no contiene campos.");
  const grid = el("div", {class:"artifact-fields"});
  for (const [key, item] of entries) {
    if (!complex(item)) grid.append(scalarField(key,item,`${path}.${key}`));
    else grid.append(el("section", {class:"artifact-object wide"},
      el("h4",{},artifactLabel(key)),nodeContent(item,`${path}.${key}`,refresh,depth+1)));
  }
  return grid;
}

export function renderArtifactForm(name, value, namespace) {
  const root = el("article", {class:"artifact-form", "data-document-name":name, "aria-label":`Ficha de ${artifactLabel(name)}`});
  const key = `${namespace}:${name}`;
  const sectionKey = `${key}:section`, modeKey = `${key}:mode`;
  let focusRequest = null;
  function refresh() {
    const active = document.activeElement;
    const focusKey = active && root.contains(active)
      ? active.dataset.section || active.dataset.mode || (active.tagName === "SELECT" ? "array-select" : active.getAttribute("aria-label")) : null;
    const mode = memory(modeKey,"form");
    root.replaceChildren();
    const modes = el("div", {class:"artifact-mode", role:"group", "aria-label":"Formato del documento"});
    for (const [id,label] of [["form","Ficha"],["json","JSON original"]]) {
      modes.append(el("button", {type:"button", "data-mode":id, "aria-pressed":String(mode===id),
        onclick:()=>{selections.set(modeKey,id);refresh();}}, label));
    }
    root.append(el("header", {class:"artifact-form-header"},
      el("span", {class:"artifact-readonly"}, "Solo lectura · Contenido original"), modes));
    if (mode === "json") {
      const json = el("textarea", {class:"artifact-json", readonly:"", spellcheck:"false", "aria-label":`JSON original de ${artifactLabel(name)}`});
      json.value = JSON.stringify(value,null,2);
      root.append(json);
    } else {
      const entries = complex(value) && !Array.isArray(value) ? Object.entries(value) : [];
      const plain = entries.filter(([,item])=>!complex(item));
      const groups = entries.filter(([,item])=>complex(item));
      const sections = [...(plain.length ? [["$general","General"]] : []), ...groups.map(([id])=>[id,artifactLabel(id)])];
      if (!entries.length) sections.push(["$root","Contenido"]);
      const preferred = {script:"sections",scene_plan:"scenes",proposal_packet:"concept_options",
        asset_manifest:"assets",edit_decisions:"cuts",render_report:"outputs",publish_log:"entries"}[name];
      const initial = sections.some(([id])=>id===preferred) ? preferred
        : plain.some(([id])=>id!=="version") ? "$general" : sections[0]?.[0];
      const wanted = memory(sectionKey,initial);
      const section = sections.some(([id])=>id===wanted) ? wanted : sections[0]?.[0];
      const tabs = el("div", {class:"artifact-section-tabs",role:"group","aria-label":"Secciones del documento"});
      for (const [id,label] of sections) {
        const amount = Array.isArray(value?.[id]) ? ` · ${value[id].length}` : "";
        tabs.append(el("button", {type:"button","data-section":id,"aria-pressed":String(section===id),
          onclick:()=>{selections.set(sectionKey,id);refresh();}},label+amount));
      }
      root.append(tabs);
      const content = el("div", {class:"artifact-content",id:`artifact-content-${++nextId}`});
      if (section==="$general") {
        content.append(el("div",{class:"artifact-fields"},plain.map(([field,item])=>scalarField(field,item,`${key}.${field}`))));
      } else {
        content.append(nodeContent(section==="$root" ? value : value[section],`${key}.${section}`,refresh));
      }
      root.append(content);
    }
    if (focusKey) {
      const candidates = [...root.querySelectorAll("button,select")];
      focusRequest = candidates.find(node=>node.dataset.section===focusKey || node.dataset.mode===focusKey || node.getAttribute("aria-label")===focusKey || (focusKey==="array-select" && node.tagName==="SELECT"));
      focusRequest?.focus({preventScroll:true});
    }
  }
  refresh();
  return root;
}
