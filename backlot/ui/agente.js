// Agent page: DeepSeek Harness on the left, the connected production on the right.

import { ETAPAS, PREGUNTAS, el, fmtAgo, getJSON, icono, subscribe } from "/ui/lib.js";

const marco = document.getElementById("agente-marco");
const estado = document.getElementById("agente-estado");
const ayuda = document.getElementById("agente-ayuda");
const conexion = document.getElementById("agente-conexion");
const produccion = document.getElementById("agente-produccion");
const lista = document.getElementById("agente-lista");
const THEME_KEY = "backlot.theme";
let actual = new URLSearchParams(location.search).get("p");
let firma = "";
let notaAbierta = false;
let enviando = false;
let aviso = "";

try { document.documentElement.dataset.theme = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"; } catch { /* usa el tema por defecto */ }
document.querySelector(".agente-volver").append(icono("volver"));
if (actual) ayuda.textContent = "Tu pedido ya llegó al agente. Ábrelo en la lista de la izquierda para ver el chat.";

function conectar(activo, texto) {
  conexion.classList.toggle("activa", activo);
  conexion.lastElementChild.textContent = texto;
}

async function abrir() {
  const res = await fetch("/api/agente/iniciar", { method: "POST" });
  const datos = await res.json();
  if (!res.ok) {
    conectar(false, "Sin agente");
    estado.textContent = res.status === 404
      ? "En esta instalación falta DeepSeek Harness. Abre «Claves y guía» desde el inicio para ver cómo activarlo."
      : `${datos.detail}. Recarga la página para intentarlo otra vez.`;
    return;
  }
  const frame = el("iframe", { src: datos.url, title: "Agente DeepSeek Harness", allow: "clipboard-read; clipboard-write" });
  frame.addEventListener("load", () => estado.remove(), { once: true });
  marco.append(frame);
  conectar(true, "Agente conectado a Backlot");
}

async function responder(etapa, decision, nota = "") {
  enviando = true;
  aviso = "";
  firma = "";
  await pintar();
  try {
    const res = await fetch(`/api/project/${encodeURIComponent(actual)}/respuesta/${encodeURIComponent(etapa)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, nota }),
    });
    const datos = await res.json();
    if (!res.ok) throw new Error(datos.detail);
    notaAbierta = false;
    aviso = datos.enviada_al_agente ? "Enviado a tu agente." : "Guardado. Este video no tiene agente conectado.";
  } catch (err) {
    aviso = `${err.message}. Inténtalo otra vez.`;
  }
  enviando = false;
  firma = "";
  await pintar();
}

function pregunta(s, gate) {
  const [titulo, texto] = PREGUNTAS[gate.name] || [`¿Apruebas ${(ETAPAS[gate.name] || gate.name).toLowerCase()}?`, "Revísalo antes de continuar."];
  if ((s.respuestas || {})[gate.name]) {
    return el("div", { class: "agente-pregunta" }, el("h3", {}, "Respuesta enviada"), el("p", {}, "Tu agente está siguiendo."));
  }
  const detalle = el("a", { href: `/p/${encodeURIComponent(s.project_id)}`, target: "_blank", class: "gate-link" }, "Revisar en grande");
  if (notaAbierta) {
    const nota = el("textarea", { class: "gate-nota", id: "agente-nota", rows: "3", maxlength: "2000", "aria-label": "Qué quieres cambiar" });
    return el("div", { class: "agente-pregunta" }, el("h3", {}, "¿Qué quieres cambiar?"), nota,
      el("div", { class: "agente-botones" },
        el("button", { type: "button", class: "gate-btn primario", disabled: enviando ? "" : null, onclick: () => {
          if (nota.value.trim()) responder(gate.name, "cambios", nota.value.trim());
        } }, "Enviar al agente"),
        el("button", { type: "button", class: "gate-btn", onclick: () => { notaAbierta = false; firma = ""; pintar(); } }, "Volver")));
  }
  return el("div", { class: "agente-pregunta" }, el("h3", {}, titulo), el("p", {}, texto),
    el("div", { class: "agente-botones" },
      el("button", { type: "button", class: "gate-btn primario", disabled: enviando ? "" : null, onclick: () => responder(gate.name, "aprobar") }, "Aprobar"),
      el("button", { type: "button", class: "gate-btn", onclick: () => { notaAbierta = true; firma = ""; pintar(); } }, "Pedir cambios")),
    detalle);
}

function panel(s) {
  const gate = s.stages.find((x) => x.status === "awaiting_human");
  const etapas = el("ol", { class: "agente-etapas" }, s.stages.map((x) => el("li", { class: x.status === "completed" ? "hecha" : x.status === "awaiting_human" ? "espera" : x.status === "in_progress" ? "ahora" : "" },
    el("i", {}), ETAPAS[x.name] || x.name)));
  return [el("h2", {}, s.title), etapas, gate ? pregunta(s, gate) : null, aviso ? el("p", { class: "agente-aviso", role: "status" }, aviso) : null].filter(Boolean);
}

function fila(p) {
  const texto = p.awaiting_human ? "Espera tu respuesta" : p.live ? "Trabajando" : fmtAgo(p.last_activity);
  return el("a", { class: `agente-fila${p.awaiting_human ? " espera" : ""}`, href: `/p/${encodeURIComponent(p.project_id)}`, target: "_blank" },
    el("b", {}, p.title || p.project_id), el("span", {}, texto));
}

async function pintar() {
  if (document.activeElement?.id === "agente-nota") return;
  const [proyectos, agente] = await Promise.all([getJSON("/api/projects"), getJSON("/api/agente")]);
  actual = actual || agente.ultimo;
  const existe = proyectos.some((p) => p.project_id === actual);
  const s = existe ? await getJSON(`/api/project/${encodeURIComponent(actual)}/state`) : null;
  const nueva = JSON.stringify([proyectos, s, enviando, notaAbierta]);
  if (nueva === firma) return;
  firma = nueva;
  if (s) produccion.replaceChildren(...panel(s));
  else if (actual) produccion.replaceChildren(el("h2", {}, "Tu video"), el("p", { class: "agente-vacio" }, "Tu agente está empezando. La producción aparecerá aquí."));
  else produccion.replaceChildren(el("p", { class: "agente-vacio" }, "Crea un video desde Nuevo video para conectarlo aquí."));
  const otros = proyectos.filter((p) => p.project_id !== actual).sort((a, b) => Number(b.awaiting_human) - Number(a.awaiting_human) || (b.last_activity || 0) - (a.last_activity || 0));
  lista.replaceChildren(...otros.slice(0, 6).map(fila));
  document.getElementById("agente-otros").hidden = !otros.length;
}

abrir().catch(() => { conectar(false, "Sin agente"); estado.textContent = "No se pudo abrir el agente. Recarga la página para intentarlo otra vez."; });
pintar().catch(console.error);
subscribe(() => pintar().catch(console.error));
