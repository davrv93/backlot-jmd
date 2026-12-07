// «Claves y guía»: the person's own keys (DeepSeek for the agent, OpenRouter for generated media) and the price lists.
// The page never receives a key back: only whether it exists and its last four characters.

import { el, getJSON, icono } from "/ui/lib.js";

const $ = (id) => document.getElementById(id);
try { document.documentElement.dataset.theme = localStorage.getItem("backlot.theme") === "light" ? "light" : "dark"; } catch { /* tema por defecto */ }
document.querySelector(".claves-volver").append(icono("volver"));

async function enviar(ruta, cuerpo = {}) {
  const res = await fetch(ruta, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(datos.detail || "No se pudo guardar");
  return datos;
}

function aviso(prefijo, texto, tono = "") {
  const p = $(`${prefijo}-aviso`);
  p.textContent = texto;
  p.className = `forma-aviso ${tono}`.trim();
}

function pintar(e) {
  for (const [prefijo, nombre] of [["ds", "deepseek"], ["or", "openrouter"]]) {
    const c = e[nombre];
    const estado = $(`${prefijo}-estado`);
    estado.classList.toggle("puesta", c.configurada);
    estado.textContent = !c.configurada ? "Falta"
      : c.fuente === "entorno" ? "Puesta en el sistema" : `Guardada, termina en ${c.final}`;
    $(`${prefijo}-probar`).hidden = !c.configurada;
    $(`${prefijo}-quitar`).hidden = !c.configurada || c.fuente === "entorno";
    $(`${prefijo}-clave`).placeholder = c.configurada ? "Pega otra para cambiarla" : (prefijo === "ds" ? "sk-…" : "sk-or-…");
    const chip = document.querySelector(`.camino-clave[data-estado="${nombre}"]`);
    chip.classList.toggle("puesta", c.configurada);
    chip.textContent = `${nombre === "deepseek" ? "Clave de DeepSeek" : "Clave de OpenRouter"}${c.configurada ? " · lista" : " · falta"}`;
  }
  if (e.deepseek.base) { $("ds-base").value = e.deepseek.base; $("ds-otro").open = true; }
  $("agente-falta").hidden = e.agente.instalado;
}

function conectar(prefijo, nombre) {
  const forma = $(`${prefijo}-forma`);
  const ocupar = (si) => forma.querySelectorAll("button").forEach((b) => { b.disabled = si; });
  forma.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const clave = $(`${prefijo}-clave`).value.trim();
    if (!clave) { aviso(prefijo, "Pega tu clave en el campo y luego guarda.", "mal"); $(`${prefijo}-clave`).focus(); return; }
    ocupar(true);
    try {
      const cuerpo = prefijo === "ds" ? { clave, base: $("ds-base").value.trim() } : { clave };
      pintar(await enviar(`/api/claves/${nombre}`, cuerpo));
      $(`${prefijo}-clave`).value = "";
      aviso(prefijo, "Guardada. Comprobando…");
      const r = await enviar(`/api/claves/${nombre}/probar`);
      aviso(prefijo, r.detalle, r.ok ? "bien" : "mal");
      if (nombre === "openrouter") precios();
    } catch (err) { aviso(prefijo, err.message, "mal"); }
    ocupar(false);
  });
  $(`${prefijo}-probar`).addEventListener("click", async () => {
    ocupar(true);
    aviso(prefijo, "Comprobando…");
    try { const r = await enviar(`/api/claves/${nombre}/probar`); aviso(prefijo, r.detalle, r.ok ? "bien" : "mal"); }
    catch (err) { aviso(prefijo, err.message, "mal"); }
    ocupar(false);
  });
  $(`${prefijo}-quitar`).addEventListener("click", async () => {
    ocupar(true);
    try { pintar(await enviar(`/api/claves/${nombre}/quitar`)); aviso(prefijo, "Clave quitada de esta computadora."); }
    catch (err) { aviso(prefijo, err.message, "mal"); }
    ocupar(false);
  });
}

const TIPOS = [["video", "Video realista"], ["musica", "Música"], ["voz", "Voces"], ["imagen", "Imágenes"]];

async function precios() {
  const raiz = $("precios");
  try {
    const s = await getJSON("/api/servicios");
    const grupos = TIPOS.map(([tipo, titulo]) => {
      const filas = (s.listas[tipo] || []).slice(0, 40);
      if (!filas.length) return null;
      return el("div", { class: "precio-grupo" }, el("h3", {}, titulo),
        el("ul", { tabindex: "0", "aria-label": `Modelos de ${titulo.toLowerCase()}` }, filas.map((m) =>
          el("li", { class: m.id === s.preferencias[`${tipo}_modelo`] ? "elegido" : "" }, el("span", {}, m.nombre), el("span", {}, m.texto)))));
    }).filter(Boolean);
    raiz.replaceChildren(...(grupos.length ? grupos : [el("p", { class: "claves-nota" }, "No se pudo leer la lista de modelos. Revisa tu internet y recarga la página.")]));
  } catch {
    raiz.replaceChildren(el("p", { class: "claves-nota" }, "No se pudo leer la lista de modelos. Revisa tu internet y recarga la página."));
  }
  raiz.setAttribute("aria-busy", "false");
}

conectar("ds", "deepseek");
conectar("or", "openrouter");
getJSON("/api/claves").then(pintar).catch(() => { aviso("ds", "No se pudo leer el estado de las claves. Recarga la página.", "mal"); });
precios();
