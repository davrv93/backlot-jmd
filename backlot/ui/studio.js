// Interacciones del estudio: GSAP local, contenido disponible y movimiento opcional.
const seen = new Set();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const paths = {
  library: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 4v5M16 4v5"/>',
  review: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  aperture: '<circle cx="12" cy="12" r="9"/><path d="m12 3 5 9-5 9M4.2 7.5h10M4.2 16.5h10M19.8 7.5l-5 9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20 14.3A8.5 8.5 0 0 1 9.7 4 8.5 8.5 0 1 0 20 14.3Z"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
};
export function studioIcon(name) {
  const span = document.createElement("span");
  span.className = "studio-icon";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.film}</svg>`;
  return span;
}
export function readTheme() {
  try {
    const saved = localStorage.getItem("backlot.theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* La interfaz funciona también sin almacenamiento. */ }
  return "dark";
}
export function saveTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("backlot.theme", theme); } catch { /* Preferencia solo en memoria. */ }
}
export function revealStudio(root, selector, namespace = location.pathname) {
  if (reduced.matches || !window.gsap) return;
  const nodes = [...root.querySelectorAll(selector)].filter((node, index) => {
    const key = `${namespace}:${node.getAttribute("href") || node.id || node.className}:${index}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!nodes.length) return;
  window.gsap.fromTo(nodes, { opacity: 0, y: 12 }, {
    opacity: 1, y: 0, duration: 0.48, stagger: { each: 0.045, amount: 0.22 },
    ease: "power3.out", overwrite: "auto", clearProps: "opacity,transform",
  });
}
reduced.addEventListener("change", () => {
  if (!reduced.matches || !window.gsap) return;
  window.gsap.globalTimeline.getChildren(true, true, false).forEach(tween => tween.progress(1).kill());
});
document.querySelectorAll("[data-icon]").forEach(node => node.replaceChildren(studioIcon(node.dataset.icon)));
