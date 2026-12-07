// Shared helpers for the Backlot UI.

export async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child == null) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function fmtDuration(seconds) {
  const n = Number(seconds);
  if (seconds == null || !Number.isFinite(n)) return "";
  const s = Math.max(0, Math.round(n));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function fmtMoney(v) {
  const n = Number(v);
  if (v == null || !Number.isFinite(n)) return "—";
  return `$${n.toFixed(2)}`;
}

export function fmtAgo(epochSeconds) {
  if (!epochSeconds) return "";
  const diff = Date.now() / 1000 - epochSeconds;
  if (diff < 90) return "ahora";
  if (diff < 3600) return `hace ${Math.round(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.round(diff / 3600)} h`;
  return `hace ${Math.round(diff / 86400)} d`;
}

export function fmtClock(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

// A clip is often rewritten under the same name. The board sets the project's media
// version and every media address carries it, so a new file is a new address.
export function fijarVersion(v) { globalThis.__backlotVersion = Number(v) || 0; }
export function conVersion(url) {
  const v = globalThis.__backlotVersion;
  return v ? `${url}${url.includes("?") ? "&" : "?"}v=${v}` : url;
}

export function mediaURL(projectId, relPath) {
  return conVersion(`/media/${encodeURIComponent(projectId)}/${relPath.split("/").map(encodeURIComponent).join("/")}`);
}

// Downscaled cached JPEG for images (full media only in players/lightbox).
export function thumbURL(projectId, relPath, w = 640) {
  return conVersion(`/thumb/${encodeURIComponent(projectId)}/${relPath.split("/").map(encodeURIComponent).join("/")}?w=${w}`);
}

// Check for changes while the tab is visible. Polling, not EventSource: each open
// stream pins one of the browser's six connections per host, so a few tabs starve
// the video and the page stops loading.
export function subscribe(onChange, every = 2500) {
  const check = () => { if (!document.hidden) onChange(); };
  document.addEventListener("visibilitychange", check);
  return setInterval(check, every);
}

// Deterministic pseudo-waveform bars (seeded by a string).
export function waveBars(container, seedStr, count = 26, maxH = 14) {
  let seed = 0;
  for (const c of seedStr || "wave") seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  seed = seed || 7;
  container.innerHTML = "";
  for (let i = 0; i < count; i++) {
    seed = (seed * 16807) % 2147483647;
    const h = 3 + ((seed % 100) / 100) * maxH * (0.55 + 0.45 * Math.sin(i / 5));
    const bar = document.createElement("i");
    bar.style.height = `${Math.max(3, h)}px`;
    container.append(bar);
  }
}

export const STAGE_ICONS = {
  completed: "✓",
  in_progress: "◉",
  awaiting_human: "◈",
  failed: "✕",
};

const ICONOS = {
  enviar: '<path d="M12 19V5.5M6 11.5l6-6 6 6"/>',
  cerrar: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  volver: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/>',
  aprobar: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12.2 2.8 2.8L16 9.5"/>',
  video: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M10.5 9.5v5l4-2.5z"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
};

// Line icon in one stroke weight; inherits the text color.
export function icono(nombre) {
  const span = document.createElement("span");
  span.className = "icono";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONOS[nombre]}</svg>`;
  return span;
}

export const ETAPAS = {
  research: "Investigación", proposal: "Propuesta", idea: "Idea", script: "Guion", scene_plan: "Escenas",
  assets: "Voz y música", edit: "Edición", compose: "Video", publish: "Publicar",
};

export const PREGUNTAS = {
  proposal: ["¿Seguimos con esta idea?", "Revisa el concepto y el costo. Todavía no se ha gastado nada."],
  idea: ["¿Seguimos con esta idea?", "Revisa la idea antes de escribir el guion."],
  script: ["¿Te gusta el guion?", "Es lo que dirá la voz. Cambiarlo ahora no cuesta nada."],
  scene_plan: ["¿Apruebas las escenas?", "Define qué se verá en cada momento. Después de esto se generan voz y música."],
  assets: ["¿Suena y se ve bien?", "Escucha la voz y la música antes de armar el video."],
  publish: ["¿Apruebas el video final?", "Míralo completo. Al aprobar, queda listo para publicar."],
};
