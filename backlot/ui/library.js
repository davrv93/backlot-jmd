import { readTheme, saveTheme, studioIcon, revealStudio } from "/ui/studio.js?v=1";
import { el, fmtAgo, getJSON, icono, subscribe, thumbURL } from "/ui/lib.js";

const grid = document.getElementById("grid");
let currentTheme = readTheme();

function applyTheme(theme) {
  currentTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = currentTheme;
  saveTheme(currentTheme);
}

function renderThemeToggle() {
  const next = currentTheme === "light" ? "dark" : "light";
  return el("button", {
    class: "theme-toggle",
    type: "button",
    title: next === "light" ? "Tema claro" : "Tema oscuro",
    "aria-label": next === "light" ? "Cambiar a tema claro" : "Cambiar a tema oscuro",
    "aria-pressed": currentTheme === "light" ? "true" : "false",
    onclick: () => {
      applyTheme(next);
      const replacement = renderThemeToggle();
      document.querySelector(".theme-toggle").replaceWith(replacement);
    },
  }, studioIcon(currentTheme === "light" ? "moon" : "sun"));
}

applyTheme(currentTheme);
document.getElementById("liveBadge").before(renderThemeToggle());

function miniRail(states) {
  const rail = el("div", { class: "mini-rail" });
  for (const s of states) {
    const cls = s.status === "completed" ? "d"
      : s.status === "in_progress" ? "a"
      : s.status === "awaiting_human" ? "w" : "";
    rail.append(el("i", { class: cls, title: `${s.name}: ${s.status}` }));
  }
  return rail;
}

function card(p) {
  const poster = el("div", { class: "lib-poster" });
  if (p.poster || p.render_count) {
    const image = el("img", { src: p.render_count ? `/frame/${encodeURIComponent(p.project_id)}?t=1&w=640` : thumbURL(p.project_id, p.poster, 640), loading: "lazy", alt: "", width: "640", height: "400" });
    image.addEventListener("error", () => {
      if (p.poster && !image.dataset.fallback) {
        image.dataset.fallback = "true";
        image.src = thumbURL(p.project_id, p.poster, 640);
      } else {
        image.replaceWith(el("div", { class: "poster-placeholder" }, studioIcon("film"), el("span", { class: "lp-txt" }, "Aún sin vista previa")));
      }
    });
    poster.append(image);
  } else {
    poster.append(el("div", { class: "poster-placeholder" }, studioIcon("film"), el("span", { class: "lp-txt" }, "La primera toma está por llegar")));
  }
  if (p.live && p.active_stage) {
    poster.append(el("span", { class: "lp-live" },
      el("span", { class: "dot" }),
      p.awaiting_human ? "Espera tu respuesta" : "Trabajando"));
  } else if (p.awaiting_human) {
    poster.append(el("span", { class: "lp-live" }, "Espera tu respuesta"));
  }

  const meta = el("div", { class: "lb-meta" },
        p.scene_count ? el("span", { class: "chip" }, `${p.scene_count} escenas`) : null,
    p.render_count ? el("span", { class: "chip" }, `${p.render_count} video${p.render_count === 1 ? "" : "s"}`) : null,
    el("span", { class: "when" }, fmtAgo(p.last_activity)),
  );

  const staticSuffix = new URLSearchParams(location.search).has("static") ? "?static=1" : "";
  return el("a", { class: `lib-card${p.live ? " live-card" : ""}`, href: `/p/${encodeURIComponent(p.project_id)}${staticSuffix}`, style: "text-decoration:none;color:inherit" },
    poster,
    el("div", { class: "lib-body" },
      el("div", { class: "card-category" }, p.awaiting_human ? "REVISIÓN PENDIENTE" : p.live ? "EN PRODUCCIÓN" : p.render_count ? "CON VIDEO" : "EN DESARROLLO"),
      el("h3", {}, p.title || p.project_id),
      meta,
      p.stage_states.length ? miniRail(p.stage_states) : null,
      el("div", { class: "card-open" }, "Abrir producción", studioIcon("arrow")),
    ),
  );
}

const GUIA_KEY = "backlot.guia";
const pedido = { tema: "", formato: "vertical", segundos: "30", tono: "claro y cercano" };
let guiaAbierta = null;
let ultimaFirma = "";


function cerrarGuia() {
  guiaAbierta = false;
  try { localStorage.setItem(GUIA_KEY, "vista"); } catch { /* sin almacenamiento: solo dura esta visita */ }
  pintarGuia();
}

function textoPedido() {
  const tema = pedido.tema.trim() || "[tu tema]";
  const formato = pedido.formato === "vertical" ? "vertical para reels" : "horizontal";
  return `Con OpenMontage, haz un video ${formato} de ${pedido.segundos} segundos sobre ${tema}. Tono ${pedido.tono}.`;
}

function grupo(nombre, campo, opciones) {
  return el("fieldset", { class: "opciones" },
    el("legend", {}, nombre),
    el("div", { class: "opciones-fila" }, opciones.map(([valor, etiqueta]) => {
      const id = `${campo}-${valor}`.replace(/\s+/g, "-");
      const input = el("input", { type: "radio", name: campo, id, value: valor,
        onchange: () => { pedido[campo] = valor; pintarTexto(); } });
      input.checked = pedido[campo] === valor;
      return el("span", {}, input, el("label", { for: id }, etiqueta));
    })),
  );
}

function pintarTexto() {
  const salida = document.getElementById("pedido-texto");
  if (salida) salida.textContent = textoPedido();
}

async function copiar(boton) {
  const texto = textoPedido();
  const aviso = document.getElementById("pedido-aviso");
  if (!pedido.tema.trim()) {
    aviso.textContent = "Escribe primero de qué trata tu video.";
    document.getElementById("pedido-tema").focus();
    return;
  }
  try {
    await navigator.clipboard.writeText(texto);
    boton.lastChild.textContent = "Copiado";
    aviso.textContent = "Pégalo en otro agente de IA, dentro de la carpeta de OpenMontage.";
  } catch {
    aviso.textContent = "No se pudo copiar. Selecciona el texto y cópialo a mano.";
  }
}

async function abrirAgente(boton) {
  const aviso = document.getElementById("pedido-aviso");
  if (!pedido.tema.trim()) {
    aviso.textContent = "Escribe primero de qué trata tu video.";
    document.getElementById("pedido-tema").focus();
    return;
  }
  boton.disabled = true;
  boton.lastChild.textContent = "Creando tu video…";
  try {
    const res = await fetch("/api/agente/pedido", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto: textoPedido(), titulo: pedido.tema.trim() }) });
    const datos = await res.json();
    if (!res.ok) throw new Error(datos.detail);
    try { sessionStorage.setItem("backlot.agente.abrir", datos.proyecto); } catch { /* se abre con un clic */ }
    location.href = `/p/${encodeURIComponent(datos.proyecto)}`;
  } catch (err) {
    boton.disabled = false;
    boton.lastChild.textContent = "Crear con el agente";
    aviso.textContent = `${err.message}. Usa «Copiar pedido» o inténtalo otra vez.`;
  }
}

function pintarGuia() {
  const raiz = document.getElementById("guia");
  raiz.innerHTML = "";
  document.body.classList.toggle("guide-open", !!guiaAbierta);
  document.getElementById("nuevo").setAttribute("aria-expanded", String(!!guiaAbierta));
  if (!guiaAbierta) return;
  const pasos = [
    ["chat", "Pides", "Describes tu video a tu agente de IA."],
    ["aprobar", "Apruebas", "Revisas las propuestas en las etapas que requieren tu aprobación."],
    ["video", "Recibes", "Tu video queda listo para verlo y publicarlo."],
  ];
  const tema = el("input", { id: "pedido-tema", type: "text", maxlength: "160", autocomplete: "off",
    placeholder: "Por ejemplo, un tráiler para mi curso…", oninput: (e) => { pedido.tema = e.target.value; pintarTexto(); } });
  tema.value = pedido.tema;
  const agente = el("button", { type: "button", class: "gate-btn primario", onclick: (e) => abrirAgente(e.currentTarget) },
    icono("chat"), "Crear con el agente");
  const boton = el("button", { type: "button", class: "gate-btn", onclick: (e) => copiar(e.currentTarget) },
    icono("copiar"), "Copiar pedido");
  raiz.append(el("section", { class: "guia", "aria-label": "Preparar un nuevo video" },
    el("div", { class: "guia-intro" },
      el("h2", {}, "Una idea. Muchas posibilidades."),
      el("p", {}, "Prepara tu idea, compártela con tu agente y sigue aquí cada paso de la producción."),
      el("ol", { class: "pasos" }, pasos.map(([i, t, d]) => el("li", {}, icono(i), el("b", {}, t), el("span", {}, d)))),
    ),
    el("form", { class: "pedido", onsubmit: (e) => e.preventDefault() },
      el("label", { class: "pedido-titulo", for: "pedido-tema" }, "¿De qué trata tu video?"),
      tema,
      el("div", { class: "pedido-opciones" },
        grupo("Formato", "formato", [["vertical", "Vertical"], ["horizontal", "Horizontal"]]),
        grupo("Duración", "segundos", [["15", "15 s"], ["30", "30 s"], ["60", "60 s"]]),
        grupo("Tono", "tono", [["claro y cercano", "Cercano"], ["vivo y enérgico", "Vivo"], ["serio y sobrio", "Serio"]]),
      ),
      el("p", { class: "pedido-texto", id: "pedido-texto" }, textoPedido()),
      el("div", { class: "pedido-pie" }, el("span", { class: "pedido-botones" }, agente, boton),
        el("button", { type: "button", class: "gate-link", onclick: cerrarGuia }, "Ocultar guía")),
      el("p", { class: "pedido-aviso", id: "pedido-aviso", "aria-live": "polite" }),
    ),
  ));
}

function pintarPendientes(projects) {
  const raiz = document.getElementById("pendientes");
  raiz.innerHTML = "";
  const esperan = projects.filter((p) => p.awaiting_human);
  if (!esperan.length) return;
  const p = esperan[0];
  raiz.append(el("a", { class: "pendiente", href: `/p/${encodeURIComponent(p.project_id)}` },
    el("b", {}, esperan.length === 1 ? "Un video espera tu respuesta" : `${esperan.length} videos esperan tu respuesta`),
    el("span", {}, p.title || p.project_id),
  ));
}

let allProjects = [];
let activeView = "all";
function paintCollection() {
  const query = document.getElementById("project-search").value.trim().toLocaleLowerCase("es");
  const sort = document.getElementById("project-sort").value;
  const projects = allProjects.filter(p => (!query || (p.title || p.project_id).toLocaleLowerCase("es").includes(query))
    && (activeView !== "review" || p.awaiting_human)
    && (activeView !== "rendered" || p.render_count > 0));
  projects.sort(sort === "title" ? (a, b) => (a.title || a.project_id).localeCompare(b.title || b.project_id, "es")
    : (a, b) => (b.last_activity || 0) - (a.last_activity || 0));
  grid.replaceChildren(...projects.map(card));
  grid.setAttribute("aria-busy", "false");
  document.getElementById("collection-count").textContent = `${projects.length} de ${allProjects.length} producciones`;
  document.getElementById("library-empty").hidden = projects.length > 0;
  document.getElementById("empty-title").textContent = allProjects.length ? "No encontramos esa historia" : "Tu historia empieza aquí";
  document.getElementById("empty-description").textContent = allProjects.length ? "Prueba otro nombre o restablece los filtros." : "Pulsa Nuevo video para preparar tu primera producción.";
  document.querySelectorAll("[data-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === activeView)));
  revealStudio(grid, ".lib-card", `collection:${activeView}`);
}
function resetFilters() {
  activeView = "all";
  document.getElementById("project-search").value = "";
  paintCollection();
}
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => {
  activeView = button.dataset.view;
  paintCollection();
}));
document.getElementById("project-search").addEventListener("input", paintCollection);
document.getElementById("project-sort").addEventListener("change", paintCollection);
document.getElementById("clear-filters").addEventListener("click", resetFilters);
function showLibraryError(error) {
  console.error(error);
  document.getElementById("library-error").hidden = false;
  grid.setAttribute("aria-busy", "false");
}
document.getElementById("retry-library").addEventListener("click", () => { ultimaFirma = ""; render().catch(showLibraryError); });

async function render() {
  const projects = await getJSON("/api/projects");
  const firma = JSON.stringify(projects);
  if (firma === ultimaFirma) return;
  ultimaFirma = firma;
  document.getElementById("count").textContent = `${projects.length} video${projects.length === 1 ? "" : "s"}`;
  const liveCount = projects.filter((p) => p.live && !p.awaiting_human).length;
  const badge = document.getElementById("liveBadge");
  badge.classList.toggle("idle", liveCount === 0);
  document.getElementById("liveText").textContent = liveCount ? "Trabajando" : "En pausa";
  if (guiaAbierta === null) {
    guiaAbierta = !projects.length;
    pintarGuia();
  }
  allProjects = projects;
  document.getElementById("navAll").textContent = projects.length;
  document.getElementById("navReview").textContent = projects.filter(p => p.awaiting_human).length;
  document.getElementById("navRendered").textContent = projects.filter(p => p.render_count).length;
  const waiting = projects.filter(p => p.awaiting_human).length;
  document.getElementById("studio-summary").textContent = waiting
    ? `${waiting} ${waiting === 1 ? "producción espera" : "producciones esperan"} tu mirada`
    : `${projects.length} historia${projects.length === 1 ? "" : "s"} en tu estudio`;
  pintarPendientes(projects);
  paintCollection();
  document.getElementById("library-error").hidden = true;
  revealStudio(document, ".studio-hero, .collection-title");
}

document.getElementById("nuevo").addEventListener("click", () => {
  guiaAbierta = true;
  pintarGuia();
  document.getElementById("pedido-tema").focus();
});

render().catch(showLibraryError);
if (!new URLSearchParams(location.search).has("static")) {
  subscribe(() => render().catch(showLibraryError));
}
