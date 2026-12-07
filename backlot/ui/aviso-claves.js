// Library notice: says which key is still missing and where to put it. It can be dismissed; it comes back only if
// the set of missing keys changes.

import { el, getJSON } from "/ui/lib.js";

const CLAVE = "backlot.aviso-claves";
const raiz = document.getElementById("aviso-claves");

getJSON("/api/claves").then((e) => {
  const faltan = [!e.deepseek.configurada && "deepseek", !e.openrouter.configurada && "openrouter"].filter(Boolean);
  if (!faltan.length) return;
  const firma = faltan.join("+");
  try { if (localStorage.getItem(CLAVE) === firma) return; } catch { /* sin almacenamiento: se muestra */ }
  const texto = faltan.length === 2
    ? "Local funciona sin claves. Para trabajar con el agente por etapas hace falta una clave de DeepSeek, y para video realista, música o voces generadas, una de OpenRouter."
    : faltan[0] === "deepseek"
      ? "Para que el agente trabaje y pase de una etapa a la siguiente hace falta una clave de DeepSeek o de tu proveedor favorito."
      : "Para video realista, música (Lyria) o voces generadas hace falta una clave de OpenRouter. Cada modelo muestra su precio.";
  const caja = el("section", { class: "aviso-claves", "aria-label": "Claves que faltan" },
    el("div", {}, el("strong", {}, faltan.length === 2 ? "Tus claves de IA" : "Te falta una clave"), el("p", {}, texto)),
    el("a", { class: "claves-boton", href: "/claves" }, "Ver la guía y poner mis claves"),
    el("button", { type: "button", class: "cerrar", onclick: () => {
      try { localStorage.setItem(CLAVE, firma); } catch { /* se cierra solo esta vez */ }
      caja.remove();
    } }, "Ahora no"));
  raiz.replaceChildren(caja);
}).catch(() => { /* sin aviso: la biblioteca sigue igual */ });
