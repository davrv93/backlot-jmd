/* Cine de Backlot Local: personajes que conversan en lugares cerrados.
 * Contrato: backlot/local/cine/CINE.md. visuales-3d.js lo registra como VISUALES.cine con la clave cine:<lugar>:
 * una sola sala sirve a todas las escenas seguidas que pasan en ella, y mover(t, e, i) recibe el tiempo de ESA
 * escena (t = 0 al empezar) y su índice; de ahí salen la cámara, los gestos, las miradas y las bocas.
 *
 *   armarCine(e) → { escena, mover(t, e, i) }
 *   · lugares: aula, oficina, estudio, auditorio, sala (cerrados o semiabiertos: la pared del lado de la cámara
 *     no existe, y las paredes son de una sola cara, así que una cámara afuera ve a través de ellas).
 *     Un lugar exterior (parque, playa…) se delega a armarEscena de acciones-3d.js.
 *   · personajes: ACTORES.persona y ACTORES.nino con su apariencia (la misma en todas las escenas) y actuar():
 *     postura, gesto, mirada, emoción, visemas y parpadeo.
 *   · cámara: planos general, medio, primer_plano, sobre_hombro, dos_personajes y cenital, con los movimientos
 *     fijo, acercarse_lento, alejarse, paneo_izq, paneo_der, orbita y grua (suavizados, sin saltos dentro de una
 *     escena) y la regla de los 180° (la cámara nunca cruza la línea entre los dos personajes).
 *   · transiciones de entrada: corte, fundido (encadenado con el último cuadro de la toma anterior),
 *     fundido_negro, barrido y zoom.
 *   · luz: una luz principal con sombra por sala, y de entorno la foto HDRI que toca a (lugar, luz) (luz-3d.js): rebote
 *     y reflejos de un interior real. En el set «estudio», además, cajas de luz (RectAreaLight) en los softboxes.
 *     Si el HDRI no está, queda el entorno pintado por código (entornoInterior) con los niveles de siempre.
 *   · muebles: pupitres, sillas, sillón, sofá, mesas, estante y plantas de archivo (assets/modelos/muebles, CC0);
 *     cada uno tiene su versión por código, que se usa si el archivo falta.
 *   · le dice al postproceso (escena.userData.post): lut según la luz, y foco (distancia a la cara de quien se
 *     encuadra) en plano medio, primer plano y sobre el hombro; en los planos abiertos, todo nítido.
 * El encuadre cuenta con el corrimiento de la vista que pone visuales-3d.js (setViewOffset: el 3D sube para que
 * el panel de subtítulos no lo tape) y deja las caras arriba del cuarto inferior del cuadro.
 * Reglas: todo sale de t (sin Date, performance.now(), Math.random ni requestAnimationFrame); los archivos (HDRI,
 * muebles) llegan ya cargados por recursos-3d.js y se preparan una sola vez, al armar la sala.
 */
import { THREE, plan, P, renderer, vertical, camara, col, mat, rng, textura, sombraSuave, encuadrarSombra, prepararSombras, mapaEntorno } from "./nucleo-3d.js";
import { ACTORES, cajaR, deformar, fisico, tela, plastico, vidrioM, cromoM, luz as luzE, lanudo } from "./actores-3d.js";
import { MODELOS, COLOR_MODELO, METAL_MODELO } from "./modelos-3d.js";
import { material as materialTex, fbm2P } from "./texturas-3d.js";
import { armarEscena } from "./acciones-3d.js";
import { conductorDe, BASE_CAMARA } from "./camara-3d.js";
import { entorno, ponerEntorno, hdriDeCine, luzDeCine, LUT_DE_LUZ, cajaDeLuz, piezasMueble, MUEBLES, AJUSTES_LUZ } from "./luz-3d.js";
import { armarBotella, armarCaja, repintarRotulos } from "./objetos-3d.js";
import { piezasDelGrafo, crearObjeto as crearPiezaGrafo, huesosDe, sujetador, encender, nombra, tamCamara, centroDe, oscuroDe, epocaDelGrafo } from "./piezas-escena-3d.js";
import { ponerSobre } from "./piezas/index.js";

const PI = Math.PI, TAU = PI * 2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => { x = lim(x); return x * x * (3 - 2 * x); };
const suave5 = (x) => { x = lim(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const salida = (x) => 1 - Math.pow(1 - lim(x), 3);
const mez = (a, b, k) => a + (b - a) * k;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const cineDe = (e) => (e && e.datos && e.datos.cine) || {};
export const LUGARES_CINE = ["aula", "oficina", "estudio", "auditorio", "sala"];
const ASP = plan.ancho / plan.alto;
const OFF = vertical ? 0.13 : 0.08;            // el mismo corrimiento de setViewOffset de visuales-3d.js
const FOV0 = camara.fov;
// Si todas las escenas 3D son de cine, la cámara puede cambiar de lente (primer plano con tele, general con angular).
const FOV_LIBRE = plan.escenas.every((x) => !x.tres || x.tres === "cine");
function hashTexto(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ── Lote: junta piezas fijas del decorado por material (pocas mallas, muchas piezas) ──
function unir(lista) {
  let nv = 0, ni = 0;
  const gs = lista.map(({ geo, m4, color }) => {
    const g = geo.clone();
    g.applyMatrix4(m4);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (!g.attributes.normal) g.computeVertexNormals();
    nv += g.attributes.position.count; ni += g.index.count;
    return { g, color };
  });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), colr = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const { g, color } of gs) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, ov * 3);
    nor.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, ov * 2);
    const c = color ? col(color) : null;
    for (let i = 0; i < n; i++) { colr[(ov + i) * 3] = c ? c.r : 1; colr[(ov + i) * 3 + 1] = c ? c.g : 1; colr[(ov + i) * 3 + 2] = c ? c.b : 1; }
    const a = g.index.array;
    for (let i = 0; i < a.length; i++) idx[oi + i] = a[i] + ov;
    ov += n; oi += a.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
const _eul = new THREE.Euler(), _qt = new THREE.Quaternion();
function matriz(x = 0, y = 0, z = 0, o = {}) {
  _eul.set(o.rx || 0, o.ry || 0, o.rz || 0, o.orden || "XYZ");
  const s = o.s == null ? [1, 1, 1] : Array.isArray(o.s) ? o.s : [o.s, o.s, o.s];
  return new THREE.Matrix4().compose(V(x, y, z), _qt.setFromEuler(_eul), V(s[0], s[1], s[2]));
}
class Lote {
  constructor() { this.por = new Map(); }
  // base: Matrix4 del mueble (posición y giro); x, y, z y o: la pieza dentro del mueble.
  pon(geo, m, x = 0, y = 0, z = 0, o = {}) {
    const m4 = matriz(x, y, z, o);
    if (o.base) m4.premultiply(o.base);
    if (!this.por.has(m)) this.por.set(m, []);
    this.por.get(m).push({ geo, m4, color: o.color });
    return this;
  }
  cerrar(padre, o = {}) {
    const out = [];
    for (const [m, lista] of this.por) { const k = new THREE.Mesh(unir(lista), m); Object.assign(k.userData, o.userData || {}); padre.add(k); out.push(k); }
    this.por.clear();
    return out;
  }
  // Instancias: la misma pieza (por material) repetida con estas matrices.
  instancias(padre, matrices, o = {}) {
    const out = [];
    for (const [m, lista] of this.por) {
      const k = new THREE.InstancedMesh(unir(lista), m, matrices.length);
      matrices.forEach((mm, i) => k.setMatrixAt(i, mm));
      k.instanceMatrix.needsUpdate = true;
      k.userData.base = matrices.map((mm) => mm.clone());
      k.userData.esferas = matrices.map((mm) => new THREE.Vector3().setFromMatrixPosition(mm));
      k.userData.radio = o.radio || 0.6;
      padre.add(k); out.push(k);
    }
    this.por.clear();
    return out;
  }
}
const Geo = {
  caja: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  cil: (r1, r2, h, s = 16) => new THREE.CylinderGeometry(r1, r2, h, s),
  esf: (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b),
};
// Plano con uv en metros (así las texturas repetibles tienen el mismo tamaño en todas partes).
function planoM(w, h, sx = 1, sy = 1) {
  const g = new THREE.PlaneGeometry(w, h, sx, sy), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  return g;
}
// Pared con huecos (ventanas, puertas): forma en su plano, con uv en metros.
function paredGeo(ancho, alto, huecos = [], x0 = 0) {
  const s = new THREE.Shape([V(x0, 0), V(x0 + ancho, 0), V(x0 + ancho, alto), V(x0, alto)].map((v) => new THREE.Vector2(v.x, v.y)));
  for (const [x, y, w, h] of huecos) s.holes.push(new THREE.Path([new THREE.Vector2(x, y), new THREE.Vector2(x, y + h), new THREE.Vector2(x + w, y + h), new THREE.Vector2(x + w, y)]));
  return new THREE.ShapeGeometry(s, 2);
}

// ── Texturas pintadas (canvas) ────────────────────────────────────────────
function lienzo(w, h, pintar) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  pintar(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.lienzo = c;
  return t;
}
// Yeso pintado: casi blanco con grano fino y manchas muy suaves (multiplica el color de la pared).
let _yeso = null;
function yeso() {
  if (_yeso) return _yeso;
  _yeso = textura(256, 256, (x, w, h) => {
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const n = fbm2P((i / w) * 6, (j / h) * 6, 6, 4, 7), f = fbm2P((i / w) * 48, (j / h) * 48, 48, 2, 9);
      const v = 233 + n * 16 + f * 6, k = (j * w + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.min(255, v); img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, 0.5, 0.5);
  return _yeso;
}
const pared = (hex, rug = 0.92) => new THREE.MeshStandardMaterial({ color: col(hex), roughness: rug, metalness: 0, map: yeso() });
// Piso de tablas: la receta «madera» tiene 4 tablas por baldosa y un corte cada media baldosa; con 2,4 × 0,6 m
// quedan tablas de 15 cm de ancho y 1,2 m de largo.
const pisoMadera = (hex, ancho = 0.6, largo = 2.4, rel = 0.8) => materialTex("madera", { repeat: [1 / largo, 1 / ancho], color: hex, relieve: rel });
// Madera de mueble: vetas largas y suaves, sin juntas (repetible, sin costura).
const _vetas = {};
function madera(hex, _rep, _rel, rug = 0.55) {
  const clave = hex + rug;
  if (_vetas[clave]) return _vetas[clave];
  const t = textura(256, 256, (x, w, h) => {
    x.fillStyle = hex; x.fillRect(0, 0, w, h);
    const r = rng(29);
    for (let i = 0; i < 150; i++) {
      const y = r() * h, a = 1 + r() * 3, f = r() * TAU;
      x.strokeStyle = r() < 0.55 ? `rgba(55,30,12,${0.08 + r() * 0.12})` : `rgba(255,232,196,${0.05 + r() * 0.08})`;
      x.lineWidth = 0.6 + r() * 2.2;
      x.beginPath();
      for (let px = 0; px <= w; px += 8) x.lineTo(px, y + a * Math.sin((px / w) * TAU * 2 + f));
      x.stroke();
    }
  }, 1, 1);
  return (_vetas[clave] = new THREE.MeshStandardMaterial({ map: t, roughness: rug, metalness: 0 }));
}
const metalM = (hex = "#5d6168", rug = 0.4) => new THREE.MeshStandardMaterial({ color: col(hex), metalness: 0.75, roughness: rug });
const mate = (hex, rug = 0.8) => new THREE.MeshStandardMaterial({ color: col(hex), roughness: rug, metalness: 0 });
const telaM = (hex, rug = 0.88) => tela(mat(hex), null, rug);
// Alfombra o moquette: lana con motas (repetible, uv en metros).
function moqueta(hex, motas, sem, tam = 1.2) {
  const t = textura(256, 256, (x, w, h) => {
    x.fillStyle = hex; x.fillRect(0, 0, w, h);
    const r = rng(sem);
    for (let i = 0; i < 2600; i++) { x.globalAlpha = 0.1 + r() * 0.2; x.fillStyle = motas[i % motas.length]; x.fillRect(r() * w, r() * h, 1.5, 1.5); }
    x.globalAlpha = 1;
  }, 1 / tam, 1 / tam);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.97, metalness: 0 });
}

// Atlas de afiches, cuadros, corcho, reloj y letreros de una sala: un solo material para todos.
// Cada ranura es un cuadrado de 256 px en una grilla de 8 × 4; plano(atlas, n, w, h) arma el plano con esa ranura.
function armarAtlas(dibujos) {
  const C = 256, cols = 8, filas = 4;
  const tex = lienzo(C * cols, C * filas, (x) => {
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, C * cols, C * filas);
    dibujos.forEach((d, n) => { x.save(); x.translate((n % cols) * C, Math.floor(n / cols) * C); x.beginPath(); x.rect(0, 0, C, C); x.clip(); d(x, C); x.restore(); });
  });
  tex.generateMipmaps = true;
  return { tex, m: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, metalness: 0 }), cols, filas };
}
function planoAtlas(atlas, n, w, h, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, c = n % atlas.cols, f = Math.floor(n / atlas.cols);
  for (let i = 0; i < uv.count; i++) {
    const u = mez(u0, u1, uv.getX(i)), v = mez(v0, v1, uv.getY(i));
    uv.setXY(i, (c + u) / atlas.cols, 1 - (f + 1 - v) / atlas.filas);
  }
  return g;
}
const FUENTE = '"JMD Inter", "Inter", system-ui, sans-serif', FUENTE_T = '"JMD Archivo", "Archivo Black", system-ui, sans-serif';
// Dibujos de las ranuras (todos deterministas).
const DIB = {
  mapa(x, C) {
    x.fillStyle = "#cfe3ef"; x.fillRect(0, 0, C, C);
    x.fillStyle = "#8fbf7a";
    const r = rng(5);
    [[0.22, 0.32, 0.16, 0.12], [0.3, 0.62, 0.08, 0.15], [0.52, 0.3, 0.1, 0.09], [0.55, 0.58, 0.09, 0.16], [0.75, 0.38, 0.16, 0.12], [0.82, 0.7, 0.07, 0.05]].forEach(([a, b, w, h]) => {
      x.beginPath();
      for (let k = 0; k <= 18; k++) { const an = (k / 18) * TAU, rr = 1 + 0.25 * Math.sin(an * 3 + r() * 6); x.lineTo((a + Math.cos(an) * w * rr) * C, (b + Math.sin(an) * h * rr) * C); }
      x.fill();
    });
    x.strokeStyle = "rgba(60,90,110,0.35)"; x.lineWidth = 1;
    for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(0, (k / 6) * C); x.lineTo(C, (k / 6) * C); x.stroke(); x.beginPath(); x.moveTo((k / 6) * C, 0); x.lineTo((k / 6) * C, C); x.stroke(); }
    x.strokeStyle = "#f4efe4"; x.lineWidth = 10; x.strokeRect(0, 0, C, C);
  },
  tabla(x, C) {
    x.fillStyle = "#fbf8f0"; x.fillRect(0, 0, C, C);
    const tonos = ["#f2a65a", "#f5d06a", "#7fc7a1", "#76b5e0", "#c49ad6", "#ef8f8f"];
    for (let f = 0; f < 7; f++) for (let c = 0; c < 18; c++) {
      if (f === 0 && c > 0 && c < 17) continue;
      if ((f === 1 || f === 2) && c > 1 && c < 12) continue;
      x.fillStyle = tonos[(c * 3 + f) % tonos.length]; x.fillRect(8 + c * 13.4, 40 + f * 22, 12, 20);
    }
    x.fillStyle = "#33415c"; x.font = `700 20px ${FUENTE}`; x.fillText("ELEMENTOS", 12, 28);
  },
  planetas(x, C) {
    x.fillStyle = "#14213d"; x.fillRect(0, 0, C, C);
    const r = rng(9);
    for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; x.fillRect(r() * C, r() * C, 1.5, 1.5); }
    [["#ffcc4d", 26, 0.12], ["#c9a27e", 6, 0.3], ["#e8c07a", 9, 0.4], ["#5aa0e0", 10, 0.51], ["#d9603b", 7, 0.61], ["#d6b48c", 18, 0.74], ["#e7d49a", 15, 0.88]].forEach(([c, rr, u]) => { x.fillStyle = c; x.beginPath(); x.arc(u * C, C * 0.55, rr, 0, TAU); x.fill(); });
    x.strokeStyle = "#e7d49a"; x.lineWidth = 2; x.beginPath(); x.ellipse(0.74 * C, C * 0.55, 30, 7, -0.3, 0, TAU); x.stroke();
  },
  lema(texto, fondo = "#2a9d8f", tinta = "#ffffff") {
    return (x, C) => {
      x.fillStyle = fondo; x.fillRect(0, 0, C, C);
      x.fillStyle = tinta; x.textAlign = "center"; x.font = `400 30px ${FUENTE_T}`;
      const pal = texto.split(" ");
      pal.forEach((p, i) => x.fillText(p.toUpperCase(), C / 2, C * 0.32 + i * 40));
      x.strokeStyle = tinta; x.lineWidth = 4; x.beginPath(); x.arc(C / 2, C * 0.82, 16, 0, TAU); x.stroke();
    };
  },
  corcho(x, C) {
    x.fillStyle = "#c89b62"; x.fillRect(0, 0, C, C);
    const r = rng(13);
    for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? "#a97c48" : "#ddb17a"; x.fillRect(r() * C, r() * C, 2, 2); }
    const notas = ["#fff6a8", "#ffffff", "#bfe3ff", "#ffd0d8", "#c8f0c0", "#ffffff"];
    for (let i = 0; i < 7; i++) {
      const w = 50 + r() * 40, h = 40 + r() * 50, px = 10 + r() * (C - w - 20), py = 10 + r() * (C - h - 20);
      x.save(); x.translate(px + w / 2, py + h / 2); x.rotate((r() - 0.5) * 0.2);
      x.fillStyle = notas[i % notas.length]; x.fillRect(-w / 2, -h / 2, w, h);
      x.fillStyle = "rgba(60,60,80,0.55)"; for (let k = 0; k < 4; k++) x.fillRect(-w / 2 + 6, -h / 2 + 10 + k * 9, w * (0.5 + r() * 0.35), 2);
      x.fillStyle = ["#d62828", "#1d70b8", "#2a9d8f"][i % 3]; x.beginPath(); x.arc(0, -h / 2 + 5, 3.5, 0, TAU); x.fill();
      x.restore();
    }
  },
  reloj(x, C) {
    x.fillStyle = "#ffffff"; x.beginPath(); x.arc(C / 2, C / 2, C * 0.48, 0, TAU); x.fill();
    x.strokeStyle = "#222"; x.lineWidth = 10; x.stroke();
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; x.lineWidth = k % 3 ? 3 : 6; x.beginPath(); x.moveTo(C / 2 + Math.cos(a) * C * 0.38, C / 2 + Math.sin(a) * C * 0.38); x.lineTo(C / 2 + Math.cos(a) * C * 0.44, C / 2 + Math.sin(a) * C * 0.44); x.stroke(); }
    x.lineCap = "round"; x.lineWidth = 7; x.beginPath(); x.moveTo(C / 2, C / 2); x.lineTo(C / 2 + C * 0.2 * Math.cos(-2.6), C / 2 + C * 0.2 * Math.sin(-2.6)); x.stroke();
    x.lineWidth = 4; x.beginPath(); x.moveTo(C / 2, C / 2); x.lineTo(C / 2 + C * 0.33 * Math.cos(-0.55), C / 2 + C * 0.33 * Math.sin(-0.55)); x.stroke();
  },
  abstracto(paleta, sem) {
    return (x, C) => {
      x.fillStyle = paleta[0]; x.fillRect(0, 0, C, C);
      const r = rng(sem);
      for (let i = 0; i < 6; i++) { x.fillStyle = paleta[1 + (i % (paleta.length - 1))]; x.globalAlpha = 0.85; x.beginPath(); x.arc(r() * C, r() * C, 20 + r() * 70, 0, TAU); x.fill(); }
      x.globalAlpha = 1; x.fillStyle = paleta[paleta.length - 1]; x.fillRect(C * 0.1, C * 0.72, C * 0.8, 6);
    };
  },
  paisaje(x, C) {
    const gr = x.createLinearGradient(0, 0, 0, C); gr.addColorStop(0, "#f6c58f"); gr.addColorStop(0.55, "#f2dcc0"); gr.addColorStop(0.56, "#6e8f6a"); gr.addColorStop(1, "#4f6b4c");
    x.fillStyle = gr; x.fillRect(0, 0, C, C);
    x.fillStyle = "#8aa0a8"; x.beginPath(); x.moveTo(0, C * 0.56); x.lineTo(C * 0.3, C * 0.3); x.lineTo(C * 0.55, C * 0.5); x.lineTo(C * 0.8, C * 0.34); x.lineTo(C, C * 0.56); x.fill();
    x.fillStyle = "#fff1c9"; x.beginPath(); x.arc(C * 0.7, C * 0.2, 14, 0, TAU); x.fill();
  },
  foto(sem) {
    return (x, C) => {
      const r = rng(sem);
      x.fillStyle = "#e9dfcf"; x.fillRect(0, 0, C, C);
      x.fillStyle = ["#9cb6c9", "#d8b38a", "#a8c3a0"][sem % 3]; x.fillRect(0, 0, C, C * 0.6);
      for (let i = 0; i < 3; i++) { const px = C * (0.25 + i * 0.25), h = C * (0.18 + r() * 0.06); x.fillStyle = ["#6b4a3a", "#3e4c6b", "#8a5a44"][i]; x.beginPath(); x.arc(px, C * 0.58 - h * 1.2, h * 0.45, 0, TAU); x.fill(); x.fillRect(px - h * 0.55, C * 0.58 - h * 0.8, h * 1.1, h * 1.4); }
    };
  },
  salida(x, C) {
    x.fillStyle = "#0f7a3a"; x.fillRect(0, 0, C, C);
    x.fillStyle = "#ffffff"; x.font = `700 58px ${FUENTE}`; x.textAlign = "center"; x.fillText("SALIDA", C / 2, C * 0.62);
  },
  emblema(x, C) {
    x.fillStyle = "#6b3f24"; x.fillRect(0, 0, C, C);
    x.strokeStyle = "#e3c27a"; x.lineWidth = 8; x.beginPath(); x.arc(C / 2, C / 2, C * 0.3, 0, TAU); x.stroke();
    x.fillStyle = "#e3c27a"; for (let k = 0; k < 5; k++) { const a = -PI / 2 + (k / 5) * TAU; x.beginPath(); x.arc(C / 2 + Math.cos(a) * C * 0.18, C / 2 + Math.sin(a) * C * 0.18, 9, 0, TAU); x.fill(); }
  },
  lomos(x, C) {
    const r = rng(21), tonos = ["#7a2e2e", "#2e4a7a", "#2f6b4f", "#b8863b", "#5a3d6b", "#c9c2b0", "#8a5a3a", "#3b3b3b"];
    let px = 0;
    while (px < C) { const w = 10 + r() * 16; x.fillStyle = tonos[Math.floor(r() * tonos.length)]; x.fillRect(px, 0, w - 1, C); x.fillStyle = "rgba(255,230,170,0.6)"; x.fillRect(px + 2, C * 0.2, w - 5, 3); x.fillRect(px + 2, C * 0.75, w - 5, 3); px += w; }
  },
};

// Pizarra de tiza: el tema (título del video) en letra de tiza, subrayado y tres palabras clave del diálogo.
function pintarPizarra(x, W, H, titulo, claves, fuentesListas) {
  const r = rng(17);
  const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, "#28423a"); gr.addColorStop(1, "#1f362f");
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  // restos de tiza borrada
  for (let i = 0; i < 26; i++) { x.globalAlpha = 0.035 + r() * 0.04; x.strokeStyle = "#e9efe9"; x.lineWidth = 30 + r() * 60; x.beginPath(); const px = r() * W, py = r() * H; x.moveTo(px, py); x.bezierCurveTo(px + 120 * r(), py - 60, px + 200, py + 60 * r(), px + 260 * r(), py + 20); x.stroke(); }
  x.globalAlpha = 1;
  const tiza = "rgba(244,246,238,0.93)";
  x.fillStyle = tiza; x.strokeStyle = tiza; x.textAlign = "left"; x.textBaseline = "alphabetic";
  const fuente = fuentesListas ? FUENTE : "system-ui, sans-serif";
  // título en una o dos líneas
  let tam = Math.round(H * 0.15);
  const lineas = [];
  x.font = `700 ${tam}px ${fuente}`;
  const pals = String(titulo || "").split(/\s+/).filter(Boolean);
  let linea = "";
  for (const p of pals) { const prueba = linea ? linea + " " + p : p; if (x.measureText(prueba).width > W * 0.86 && linea) { lineas.push(linea); linea = p; } else linea = prueba; }
  if (linea) lineas.push(linea);
  while (lineas.length > 2) { lineas[1] = lineas[1] + " " + lineas.pop(); tam = Math.round(tam * 0.85); }
  x.font = `700 ${tam}px ${fuente}`;
  lineas.forEach((l, i) => x.fillText(l, W * 0.06, H * 0.22 + i * tam * 1.15));
  const y0 = H * 0.22 + (lineas.length - 1) * tam * 1.15 + tam * 0.3;
  x.lineWidth = 5; x.lineCap = "round"; x.beginPath(); x.moveTo(W * 0.06, y0); x.bezierCurveTo(W * 0.3, y0 + 6, W * 0.5, y0 - 4, W * 0.62, y0 + 3); x.stroke();
  // palabras clave unidas por flechas
  x.font = `400 ${Math.round(H * 0.085)}px ${fuente}`;
  let px = W * 0.08;
  const py = H * 0.74;
  claves.slice(0, 3).forEach((c, i) => {
    const w = x.measureText(c).width;
    x.lineWidth = 3; x.beginPath(); x.ellipse(px + w / 2, py - H * 0.03, w / 2 + 22, H * 0.075, 0, 0, TAU); x.stroke();
    x.fillText(c, px, py);
    px += w + 40;
    if (i < Math.min(2, claves.length - 1)) { x.beginPath(); x.moveTo(px, py - H * 0.03); x.lineTo(px + 60, py - H * 0.03); x.lineTo(px + 46, py - H * 0.06); x.moveTo(px + 60, py - H * 0.03); x.lineTo(px + 46, py); x.stroke(); px += 100; }
  });
  // la tiza no cubre parejo: motas borradas
  x.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 5000; i++) { x.globalAlpha = 0.25 + r() * 0.5; x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2); }
  x.globalCompositeOperation = "destination-over";
  x.globalAlpha = 1; x.fillStyle = "#24403a"; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = "source-over";
}
// Pantalla del auditorio: el título sobre un degradado de la paleta.
function pintarPantalla(x, W, H, titulo, fuentesListas) {
  const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, P.acento2 || "#3d6bff"); gr.addColorStop(1, "#141a33");
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  x.globalAlpha = 0.18; x.fillStyle = "#ffffff";
  for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(W * (0.1 + i * 0.18), H * (0.85 - (i % 2) * 0.1), H * 0.25, 0, TAU); x.fill(); }
  x.globalAlpha = 1;
  x.fillStyle = "#ffffff"; x.textAlign = "center";
  const fuente = fuentesListas ? FUENTE_T : "system-ui, sans-serif";
  let tam = Math.round(H * 0.16);
  x.font = `400 ${tam}px ${fuente}`;
  const t = String(titulo || "");
  while (x.measureText(t).width > W * 0.86 && tam > 20) { tam -= 4; x.font = `400 ${tam}px ${fuente}`; }
  x.fillText(t, W / 2, H * 0.5);
  x.fillStyle = P.acento || "#d9480f"; x.fillRect(W * 0.4, H * 0.58, W * 0.2, H * 0.025);
}
// Monitor de la oficina: un tablero con barras que suben.
function pintarMonitor(x, W, H) {
  x.fillStyle = "#f4f6fa"; x.fillRect(0, 0, W, H);
  x.fillStyle = "#1d2a44"; x.fillRect(0, 0, W, H * 0.12);
  const tonos = [P.acento2 || "#3d6bff", P.acento || "#d9480f", "#2a9d8f"];
  for (let i = 0; i < 7; i++) { const h = H * (0.18 + 0.07 * i + 0.05 * Math.sin(i * 1.7)); x.fillStyle = tonos[i % 3]; x.fillRect(W * (0.08 + i * 0.075), H * 0.88 - h, W * 0.05, h); }
  x.strokeStyle = "#2a9d8f"; x.lineWidth = 4; x.beginPath();
  for (let i = 0; i <= 12; i++) x.lineTo(W * (0.64 + i * 0.026), H * (0.75 - 0.035 * i - 0.04 * Math.sin(i)));
  x.stroke();
  x.fillStyle = "#c9d1de"; for (let k = 0; k < 4; k++) x.fillRect(W * 0.64, H * (0.2 + k * 0.08), W * 0.3, H * 0.035);
}
// Vista por la ventana: cielo, nubes, árboles o edificios (muy clara: se ve «quemada» desde adentro).
function pintarExterior(tipo) {
  return lienzo(1024, 512, (x, W, H) => {
    const r = rng(tipo === "ciudad" ? 31 : 37);
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "#9cc7ec"); gr.addColorStop(0.6, "#dcecf7"); gr.addColorStop(1, "#eef4f6");
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 9; i++) { const cx = r() * W, cy = H * (0.1 + r() * 0.25); for (let k = 0; k < 5; k++) { x.beginPath(); x.ellipse(cx + k * 26 - 50, cy + Math.sin(k) * 6, 40, 16, 0, 0, TAU); x.fill(); } }
    if (tipo === "ciudad") {
      for (let capa = 0; capa < 3; capa++) {
        let px = -20;
        while (px < W) {
          const w = 40 + r() * 90, h = H * (0.25 + r() * 0.45) * (1 - capa * 0.18);
          const tono = [["#b6c3d2", "#a9b7c8"], ["#8c9db2", "#7d8fa6"], ["#5f6f86", "#53627a"]][capa][Math.floor(r() * 2)];
          x.fillStyle = tono; x.fillRect(px, H - h, w, h);
          x.fillStyle = capa === 2 ? "rgba(230,240,250,0.55)" : "rgba(235,242,250,0.35)";
          for (let fy = H - h + 8; fy < H - 6; fy += 12) for (let fx = px + 5; fx < px + w - 8; fx += 10) x.fillRect(fx, fy, 6, 7);
          px += w + 4 + r() * 10;
        }
      }
    } else {
      x.fillStyle = "#c9d7c4"; x.fillRect(0, H * 0.62, W, H);
      for (let i = 0; i < 4; i++) { x.fillStyle = "#d9d2c4"; x.fillRect(r() * W, H * 0.4, 120 + r() * 80, H * 0.3); }
      for (let i = 0; i < 26; i++) {
        const cx = r() * W, cy = H * (0.5 + r() * 0.22), rr = 30 + r() * 50;
        x.fillStyle = "#6e7f4a"; x.fillRect(cx - 4, cy, 8, rr);
        for (let k = 0; k < 6; k++) { x.fillStyle = ["#7ea35a", "#6b8f4c", "#93b56a"][k % 3]; x.beginPath(); x.arc(cx + (r() - 0.5) * rr, cy - r() * rr * 0.7, rr * (0.45 + r() * 0.3), 0, TAU); x.fill(); }
      }
      x.fillStyle = "#b9c6a2"; x.fillRect(0, H * 0.86, W, H);
    }
  });
}

// ── Luz de cada escena ────────────────────────────────────────────────────
// k: color e intensidad de la luz principal (con sombra) · h: hemisferio [cielo, suelo, intensidad] · f: relleno que
// sale de la cámara (sin sombra) · r: contraluz · env: entorno · prac: lámparas y ventanas · foco: luz sobre el producto.
// hdr: los mismos valores cuando el entorno es un HDRI de luz-3d.js (la foto de una sala real ya trae el rebote de
// paredes, piso y ventanas, así que hemisferio y relleno bajan y la luz principal sólo da forma y sombra):
//   k, h, f, r: intensidades · env: radiancia media del entorno · caja: cuánto encienden las cajas de luz del set.
// Sin HDRI (archivo ausente) valen los de siempre, con el entorno pintado por código (entornoInterior).
const LUCES = {
  aula_dia: { k: ["#fff0d8", 5.2], h: ["#e3ecf7", "#9a8b77", 0.7], f: 0.85, r: ["#ffe9cc", 0.55], env: 0.5, expo: 1.0, bloom: [0.14, 0.35, 0.95], vin: 0.14, prac: 1,
    hdr: { k: 4.4, h: 0.2, f: 0.5, r: 0.55, env: 0.58, caja: 0.3 } },
  oficina: { k: ["#f2f6ff", 3.6], h: ["#eef3fb", "#7c776f", 0.75], f: 0.9, r: ["#dfe9ff", 0.6], env: 0.55, expo: 1.0, bloom: [0.12, 0.35, 0.95], vin: 0.14, prac: 1,
    hdr: { k: 3.0, h: 0.2, f: 0.55, r: 0.6, env: 0.58, caja: 0.4 } },
  calida: { k: ["#ffc48a", 2.6], h: ["#ffdcb6", "#4a3628", 0.5], f: 0.7, r: ["#ffb26b", 0.9], env: 0.36, expo: 1.05, bloom: [0.22, 0.45, 0.85], vin: 0.22, prac: 1.4,
    hdr: { k: 2.3, h: 0.16, f: 0.4, r: 0.75, env: 0.46, caja: 0.5 } },
  estudio_suave: { k: ["#fffaf2", 2.3], h: ["#ffffff", "#a9a49c", 0.55], f: 0.8, r: ["#ffffff", 1.2], env: 0.5, expo: 0.95, bloom: [0.1, 0.3, 1.0], vin: 0.2, prac: 1,
    hdr: { k: 1.7, h: 0.16, f: 0.3, r: 1.0, env: 0.44, caja: 1 } },
  dramatica: { k: ["#ffe1bf", 4.0], h: ["#8fa2bd", "#14110e", 0.2], f: 0.25, r: ["#ffcf99", 1.6], env: 0.16, expo: 0.95, bloom: [0.2, 0.45, 0.9], vin: 0.36, prac: 0.6,
    hdr: { k: 3.8, h: 0.06, f: 0.14, r: 1.5, env: 0.16, caja: 0.4 } },
  producto: { k: ["#ffffff", 2.0], h: ["#ffffff", "#a9a49c", 0.5], f: 0.75, r: ["#ffffff", 1.5], env: 0.6, expo: 0.95, bloom: [0.16, 0.35, 0.92], vin: 0.26, prac: 1, foco: 12,
    hdr: { k: 1.4, h: 0.16, f: 0.4, r: 1.3, env: 0.5, caja: 1.1 } },
};

// Tamaño real (lado mayor, m) de los objetos de modelos3d en una mesa.
const TAM_OBJETO = { laptop: 0.34, taza: 0.11, celular: 0.15, libro: 0.24, botella: 0.3, caja: 0.26, lata: 0.13, trofeo: 0.34, reloj: 0.22, foco: 0.14,
  flor: 0.36, robot: 0.38, pelota: 0.22, regalo: 0.26, helado: 0.18, hamburguesa: 0.12, guitarra: 1.0, silla: 0.85, corazon: 0.18, estrella: 0.24, dron: 0.36,
  avion: 0.4, auto: 0.36, barco: 0.4, cohete: 0.4, edificio: 0.42, arbol: 0.5 };

// ── Muebles ───────────────────────────────────────────────────────────────
// Mueble de archivo (luz-3d.js: piezasMueble) en un lote, con su base (posición y giro; mira a +x). Devuelve false si
// el archivo no está: quien llama pone entonces el mueble por código de siempre.
function mueble(lote, id, base, escala) {
  const piezas = piezasMueble(id, { escala });
  if (!piezas) return false;
  for (const p of piezas) lote.pon(p.geo, p.mat, 0, 0, 0, { base: base.clone().multiply(p.m4) });
  return true;
}
// Pupitre con su silla (mira a +x: el alumno se sienta en x < 0). Asiento a 0,44 m; cadera del alumno en x = -0,47.
// De archivo (pupitre y silla escolar reales, a las mismas medidas) o, si faltan, por código.
function pupitre(lote, M, base, conSilla = true) {
  if (!mueble(lote, "pupitre", base)) {
    lote.pon(cajaR(0.5, 0.026, 0.64, 0.008), M.tablero, 0, 0.712, 0, { base });
    for (const [x, z] of [[0.21, 0.28], [0.21, -0.28], [-0.21, 0.28], [-0.21, -0.28]]) lote.pon(Geo.cil(0.013, 0.013, 0.7, 8), M.fierro, x, 0.35, z, { base });
    lote.pon(Geo.caja(0.03, 0.025, 0.56), M.fierro, 0.21, 0.12, 0, { base });
  }
  if (!conSilla) return;
  if (mueble(lote, "silla_escolar", base.clone().multiply(matriz(-0.47 - MUEBLES.silla_escolar.cadera, 0, 0)))) return;
  lote.pon(cajaR(0.4, 0.024, 0.4, 0.01), M.asiento, -0.47, 0.43, 0, { base });
  lote.pon(cajaR(0.026, 0.25, 0.38, 0.012), M.asiento, -0.67, 0.68, 0, { base, rz: 0.1 });
  for (const [x, z] of [[-0.31, 0.17], [-0.31, -0.17], [-0.63, 0.17], [-0.63, -0.17]]) lote.pon(Geo.cil(0.011, 0.011, 0.43, 8), M.fierro, x, 0.215, z, { base });
  for (const z of [0.17, -0.17]) lote.pon(Geo.cil(0.01, 0.01, 0.3, 8), M.fierro, -0.655, 0.58, z, { base, rz: 0.1 });
}
// Sillón tapizado (mira a +x). Asiento a 0,44 m; cadera en x = -0,08.
function sillon(lote, M, base, ancho = 0.82) {
  lote.pon(cajaR(0.78, 0.26, ancho, 0.05), M.tapiz, -0.02, 0.24, 0, { base });
  lote.pon(cajaR(0.6, 0.12, ancho - 0.24, 0.05), M.cojin, 0.05, 0.42, 0, { base });
  lote.pon(cajaR(0.2, 0.55, ancho - 0.04, 0.07), M.tapiz, -0.33, 0.62, 0, { base, rz: 0.1 });
  for (const z of [1, -1]) lote.pon(cajaR(0.74, 0.3, 0.14, 0.05), M.tapiz, 0, 0.5, z * (ancho / 2 - 0.05), { base });
  for (const [x, z] of [[0.3, 1], [0.3, -1], [-0.33, 1], [-0.33, -1]]) lote.pon(Geo.cil(0.02, 0.014, 0.1, 8), M.patas, x, 0.05, z * (ancho / 2 - 0.08), { base });
}
// Silla de oficina giratoria (mira a +x). Asiento a 0,47 m; cadera en x = -0,04.
function sillaOficina(lote, M, base) {
  lote.pon(cajaR(0.46, 0.07, 0.46, 0.03), M.tapiz, 0, 0.44, 0, { base });
  lote.pon(cajaR(0.06, 0.5, 0.42, 0.03), M.tapiz, -0.25, 0.78, 0, { base, rz: 0.12 });
  lote.pon(Geo.cil(0.025, 0.025, 0.36, 10), M.cromo, 0, 0.22, 0, { base });
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; lote.pon(Geo.caja(0.3, 0.025, 0.04), M.negro, Math.cos(a) * 0.14, 0.05, Math.sin(a) * 0.14, { base, ry: -a }); }
}
// Banco alto del set (mira a +x). Asiento a 0,66 m.
function banqueta(lote, M, base) {
  lote.pon(Geo.cil(0.19, 0.19, 0.04, 24), M.tapiz, 0, 0.64, 0, { base });
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; lote.pon(Geo.cil(0.012, 0.012, 0.66, 8), M.cromo, Math.cos(a) * 0.13, 0.32, Math.sin(a) * 0.13, { base, rx: Math.sin(a) * 0.12, rz: -Math.cos(a) * 0.12 }); }
  lote.pon(new THREE.TorusGeometry(0.15, 0.008, 6, 24), M.cromo, 0, 0.24, 0, { base, rx: PI / 2 });
}
// Planta de archivo (0,84 m de alto a escala 1) como pieza suelta de la sala: frondosa como es, si queda pegada a la
// cámara o tapa a quien se encuadra llena el cuadro de hojas, así que va con las piezas que despejar() esconde.
function plantaDeArchivo(S, x, y, z, escala, giro) {
  const Lp = new Lote();
  if (!mueble(Lp, "planta", matriz(x, y, z, { ry: giro }), escala)) return false;
  for (const k of Lp.cerrar(S.escena)) S.ocultables.push({ malla: k, centro: V(x, y + 0.45 * escala, z), radio: 0.42 * escala });
  return true;
}
// Planta en maceta: la de archivo, girada según la semilla; si no está, tallos con hojas anchas (por código, en el lote).
function planta(S, lote, M, x, z, alto = 1.2, sem = 3, maceta = 0.18) {
  if (plantaDeArchivo(S, x, 0, z, Math.min(1.75, alto / 0.84), sem * 1.3)) return;
  const r = rng(sem);
  lote.pon(Geo.cil(maceta, maceta * 0.78, maceta * 1.5, 20), M.maceta, x, maceta * 0.75, z);
  lote.pon(Geo.cil(maceta * 0.95, maceta * 0.95, 0.02, 20), M.tierra, x, maceta * 1.47, z);
  const hoja = deformar(new THREE.SphereGeometry(1, 10, 8), (v) => { v.set(v.x * 0.5, v.y * 0.05 + 0.08 * v.x * v.x, v.z); });
  hoja.translate(0, 0, 1);
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, h = maceta * 1.5 + (0.25 + r() * 0.75) * (alto - maceta * 1.5), L = 0.1 + r() * 0.1;
    lote.pon(hoja, M.hoja, x + Math.cos(a) * 0.04, h, z + Math.sin(a) * 0.04, { ry: -a + PI / 2, rx: -0.3 - r() * 0.6, orden: "YXZ", s: [L * 0.9, L, L * 1.25], color: r() < 0.5 ? "#ffffff" : "#c9dcc0" });
  }
  for (let k = 0; k < 3; k++) lote.pon(Geo.cil(0.008, 0.01, alto * 0.8, 6), M.tallo, x + (k - 1) * 0.03, maceta * 1.5 + alto * 0.35, z, { rz: (k - 1) * 0.12 });
}

// ── Lugares ───────────────────────────────────────────────────────────────
// Cada lugar arma el decorado dentro de S.escena y deja en S: piso(x, z), sitioObjeto (Vector3), pizarra/pantalla,
// sol (dirección de la luz principal), foco de sombra, entorno (colores para el mapa de reflejos), asiento por tipo.
function cuarto(S, o) {
  const { x0, x1, z0, z1, alto } = o, L = new Lote();
  const ancho = x1 - x0, fondo = z1 - z0;
  // el piso sigue más allá del lado abierto: las cámaras abiertas (general en vertical) quedan afuera del cuarto
  const suelo = new THREE.Mesh(planoM(ancho, fondo + 8), o.piso);
  suelo.rotation.x = -PI / 2; suelo.position.set((x0 + x1) / 2, 0, (z0 + z1 + 8) / 2);
  suelo.userData.noProyecta = true;
  S.escena.add(suelo);
  // pared del fondo (con huecos), y las de los costados; todas de una cara, mirando adentro
  const fondoG = paredGeo(ancho, alto, (o.huecos || []).map(([x, y, w, h]) => [x - x0, y, w, h]));
  const pf = new THREE.Mesh(fondoG, o.pared); pf.position.set(x0, 0, z0); S.escena.add(pf);
  // izquierda: girada π/2, su x local apunta a -z, así que la forma (de 0 a fondo) va de z1 a z0
  const izq = new THREE.Mesh(paredGeo(fondo, alto), o.paredLado || o.pared);
  izq.rotation.y = PI / 2; izq.position.set(x0, 0, z1);
  S.escena.add(izq);
  const der = new THREE.Mesh(paredGeo(fondo, alto), o.paredLado || o.pared);
  der.rotation.y = -PI / 2; der.position.set(x1, 0, z0);
  S.escena.add(der);
  const techo = new THREE.Mesh(planoM(ancho, fondo), o.techo || mate("#f4f2ee", 0.95));
  techo.rotation.x = PI / 2; techo.position.set((x0 + x1) / 2, alto, (z0 + z1) / 2);
  S.escena.add(techo);                          // el techo SÍ da sombra: el sol sólo entra por las ventanas
  // zócalo
  const zo = o.zocalo || mate("#ece7de", 0.6);
  L.pon(Geo.caja(ancho, 0.1, 0.02), zo, (x0 + x1) / 2, 0.05, z0 + 0.01);
  L.pon(Geo.caja(0.02, 0.1, fondo), zo, x0 + 0.01, 0.05, (z0 + z1) / 2);
  L.pon(Geo.caja(0.02, 0.1, fondo), zo, x1 - 0.01, 0.05, (z0 + z1) / 2);
  L.cerrar(S.escena);
  S.cuarto = { x0, x1, z0, z1, alto };
  return { suelo, pf, izq, der, techo };
}
// Ventana en la pared del fondo (z = zp): marco, parante, alféizar y vidrio; la vista va en S.exterior.
function ventana(L, M, x, y, w, h, zp, travesano = true) {
  const p = 0.12, g = 0.05;
  L.pon(Geo.caja(w + g * 2, g, p), M.marco, x + w / 2, y - g / 2, zp);
  L.pon(Geo.caja(w + g * 2, g, p), M.marco, x + w / 2, y + h + g / 2, zp);
  L.pon(Geo.caja(g, h, p), M.marco, x - g / 2, y + h / 2, zp);
  L.pon(Geo.caja(g, h, p), M.marco, x + w + g / 2, y + h / 2, zp);
  L.pon(Geo.caja(0.035, h, 0.06), M.marco, x + w / 2, y + h / 2, zp);
  if (travesano) L.pon(Geo.caja(w, 0.035, 0.06), M.marco, x + w / 2, y + h * 0.68, zp);
  L.pon(cajaR(w + 0.16, 0.04, 0.22, 0.01), M.alfeizar, x + w / 2, y - 0.06, zp + 0.09);
  L.pon(planoM(w, h), M.vidrio, x + w / 2, y + h / 2, zp - 0.01);
}
function exterior(S, tipo, zp, x, y, w, h) {
  const t = pintarExterior(tipo), k = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.25, 1.25, 1.25), fog: false }));
  k.position.set(x, y, zp - 3.5);
  k.userData.sinSombra = true;
  S.escena.add(k);
}
function materialesBase() {
  return {
    marco: mate("#f2f0ea", 0.45), alfeizar: mate("#e8e4dc", 0.5), vidrio: new THREE.MeshPhysicalMaterial({ color: col("#dfeaf2"), transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0, depthWrite: false }),
    fierro: metalM("#4f555d", 0.45), cromo: cromoM(), negro: mate("#1d1d1f", 0.5), maceta: mate("#b8653f", 0.8), tierra: mate("#3a2a1e", 1), hoja: new THREE.MeshStandardMaterial({ color: col("#3d7a3a"), roughness: 0.55, vertexColors: true, side: THREE.DoubleSide }),
    tallo: mate("#4a5a2e", 0.8), luz: luzE("#f7f9ff", 1.6),
  };
}

const LUGARES = {
  aula(S) {
    const M = { ...materialesBase(), tablero: madera("#c9a47a", 1.5, 0.4), asiento: plastico("#2f5d8a", 0.5), escritorio: madera("#7a5236", 1.2, 0.6) };
    const zp = -2.6, alto = 3.0;
    const huecos = [[0.5, 1.05, 1.5, 1.4], [2.6, 1.05, 1.5, 1.4]];
    cuarto(S, { x0: -3.8, x1: 5.0, z0: zp, z1: 4.8, alto, piso: S.pulido(pisoMadera("#a77b52"), 0.8), pared: pared("#efe6d4"), huecos, zocalo: mate("#6f8f7c", 0.6) });
    const L = new Lote();
    // friso (zócalo alto pintado) y moldura
    L.pon(planoM(8.8, 0.95), pared("#8fae9a"), 0.6, 0.475, zp + 0.004);
    L.pon(Geo.caja(8.8, 0.04, 0.03), M.marco, 0.6, 0.97, zp + 0.015);
    for (const [xx, giro] of [[-3.796, PI / 2], [4.996, -PI / 2]]) { L.pon(planoM(7.4, 0.95), pared("#8fae9a"), xx, 0.475, 1.1, { ry: giro }); L.pon(Geo.caja(0.03, 0.04, 7.4), M.marco, xx, 0.97, 1.1); }
    huecos.forEach(([x, y, w, h]) => ventana(L, M, x, y, w, h, zp));
    exterior(S, "patio", zp, 2.3, 1.9, 13, 6.5);
    // pizarra de tiza con su marco y bandeja
    const pz = { x: -1.8, y: 1.55, w: 3.0, h: 1.2 };
    const tex = lienzo(1024, 410, (x, W, H) => pintarPizarra(x, W, H, S.titulo, S.claves, false));
    S.redibujar.push(() => { const c = tex.userData.lienzo; pintarPizarra(c.getContext("2d"), c.width, c.height, S.titulo, S.claves, true); tex.needsUpdate = true; });
    const pizarra = new THREE.Mesh(new THREE.PlaneGeometry(pz.w, pz.h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0 }));
    pizarra.position.set(pz.x, pz.y, zp + 0.03); S.escena.add(pizarra);
    const alu = metalM("#b9bcc0", 0.35);
    L.pon(Geo.caja(pz.w + 0.08, 0.04, 0.05), alu, pz.x, pz.y + pz.h / 2 + 0.02, zp + 0.03);
    L.pon(Geo.caja(pz.w + 0.08, 0.04, 0.05), alu, pz.x, pz.y - pz.h / 2 - 0.02, zp + 0.03);
    L.pon(Geo.caja(0.04, pz.h, 0.05), alu, pz.x - pz.w / 2 - 0.02, pz.y, zp + 0.03);
    L.pon(Geo.caja(0.04, pz.h, 0.05), alu, pz.x + pz.w / 2 + 0.02, pz.y, zp + 0.03);
    L.pon(Geo.caja(pz.w, 0.02, 0.09), alu, pz.x, pz.y - pz.h / 2 - 0.06, zp + 0.07);
    for (let k = 0; k < 4; k++) L.pon(Geo.cil(0.006, 0.006, 0.07, 6), mate("#f6f4ee", 0.9), pz.x - 0.9 + k * 0.14, pz.y - pz.h / 2 - 0.043, zp + 0.075, { rz: PI / 2 });
    L.pon(cajaR(0.13, 0.04, 0.05, 0.01), mate("#2d3a4f", 0.7), pz.x + 0.8, pz.y - pz.h / 2 - 0.03, zp + 0.075);
    S.pizarra = V(pz.x, pz.y, zp + 0.03);
    // afiches, corcho, reloj
    const atlas = armarAtlas([DIB.mapa, DIB.tabla, DIB.planetas, DIB.lema("Aprender es descubrir"), DIB.corcho, DIB.reloj, DIB.lema("Pregunta todo", "#e76f51")]);
    L.pon(planoAtlas(atlas, 0, 1.3, 0.9), atlas.m, 4.98, 1.8, -1.2, { ry: -PI / 2 });
    L.pon(planoAtlas(atlas, 1, 1.0, 0.75), atlas.m, 4.98, 1.75, 0.5, { ry: -PI / 2 });
    L.pon(planoAtlas(atlas, 4, 1.6, 1.0), atlas.m, 4.98, 1.6, 2.2, { ry: -PI / 2 });
    L.pon(planoAtlas(atlas, 2, 0.9, 0.9), atlas.m, -3.78, 1.8, -0.9, { ry: PI / 2 });
    L.pon(planoAtlas(atlas, 3, 0.7, 0.9), atlas.m, -3.78, 1.7, 2.4, { ry: PI / 2 });
    L.pon(planoAtlas(atlas, 6, 0.6, 0.8), atlas.m, 0.15, 1.65, zp + 0.005);
    L.pon(planoAtlas(atlas, 5, 0.34, 0.34), atlas.m, -1.8, 2.55, zp + 0.036);
    L.pon(Geo.cil(0.18, 0.18, 0.04, 32), mate("#2a2a2a", 0.5), -1.8, 2.55, zp + 0.01, { rx: PI / 2 });
    L.pon(Geo.caja(0.05, 1.55, 1.7), mate("#5a4a3a", 0.6), 4.98, 1.6, 2.2);
    // puerta en la pared izquierda
    L.pon(Geo.caja(0.06, 2.1, 0.95), M.escritorio, -3.77, 1.05, 0.9);
    L.pon(Geo.caja(0.08, 2.16, 1.05), M.marco, -3.79, 1.08, 0.9);
    L.pon(Geo.cil(0.02, 0.02, 0.14, 8), M.cromo, -3.72, 1.0, 0.55, { rz: PI / 2 });
    // tubos de luz en el techo
    const LT = new Lote();
    for (const [x, z] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.4], [1.6, 1.4], [4.0, 0.1]]) {
      LT.pon(Geo.caja(1.25, 0.05, 0.32), M.marco, x, alto - 0.025, z);
      LT.pon(Geo.caja(1.18, 0.02, 0.26), M.luz, x, alto - 0.055, z);
    }
    S.techo.push(...LT.cerrar(S.escena));
    // escritorio de la profesora
    const bE = matriz(-2.55, 0, -1.55, { ry: 0.12 });
    // mesa de madera de archivo (1,13 × 0,80 × 0,71 → 1,35 × 0,77 × 0,68, a lo ancho) o el escritorio por código
    if (!mueble(L, "mesa_madera", bE.clone().multiply(matriz(0, 0, 0, { ry: -PI / 2 })), [1.19, 0.96, 0.963])) {
      L.pon(cajaR(1.35, 0.035, 0.68, 0.01), M.escritorio, 0, 0.75, 0, { base: bE });
      L.pon(Geo.caja(0.03, 0.72, 0.62), M.escritorio, -0.63, 0.36, 0, { base: bE });
      L.pon(Geo.caja(0.4, 0.72, 0.62), M.escritorio, 0.45, 0.36, 0, { base: bE });
      L.pon(Geo.caja(1.25, 0.45, 0.02), M.escritorio, 0, 0.5, 0.3, { base: bE });
    }
    for (let k = 0; k < 3; k++) L.pon(cajaR(0.05, 0.03 + k * 0.006, 0.22, 0.004), mate(["#7a2e2e", "#2e4a7a", "#c99a3b"][k], 0.6), -0.42 + k * 0.006, 0.785 + k * 0.035, -0.12, { base: bE, ry: 0.1 * k, rz: PI / 2 });
    sillaOficina(L, { ...M, tapiz: telaM("#3a3f47") }, matriz(-2.6, 0, -2.2, { ry: PI / 2 }));
    S.mesa = new THREE.Vector3(-2.35, 0.77, -1.5);
    planta(S, L, M, 4.5, -2.25, 1.1, 5);
    // estante de cubos contra la pared izquierda (bajo el afiche), con una suculenta encima; la papelera, al lado
    const conEstante = mueble(L, "estante", matriz(-3.58, 0, -0.9), [1, 0.8, 1]);
    if (conEstante) mueble(L, "suculenta", matriz(-3.58, 1.246, -0.62, { ry: 0.6 }), 1.15);
    L.pon(Geo.cil(0.16, 0.13, 0.38, 16), plastico("#3a7d5a", 0.6), -3.4, 0.19, conEstante ? 0.05 : -0.2);
    L.cerrar(S.escena);
    // pupitres: el del alumno sentado va con él; el resto, en filas que miran a la pizarra (instancias)
    const LP = new Lote();
    pupitre(LP, M, new THREE.Matrix4());
    const lugares = [];
    for (const [x, z] of [[1.0, -1.7], [2.3, -1.6], [3.6, -1.5], [1.1, -0.45], [2.4, -0.35], [3.7, -0.25], [2.7, 0.95], [4.0, 1.05], [3.0, 2.2], [4.3, 2.3], [1.6, 2.1]]) {
      if (S.libre(x, z, 1.05)) lugares.push(matriz(x, 0, z, { ry: Math.atan2(-((-2.0) - z), (-1.8) - x) + 0.05 * Math.sin(x * 7 + z) }));
    }
    S.instancias.push(...LP.instancias(S.escena, lugares, { radio: 0.55 }));
    // mochilas y cuadernos en algunos pupitres
    const LM = new Lote();
    LM.pon(cajaR(0.22, 0.016, 0.3, 0.004), mate("#f3f0e6", 0.7), 0.02, 0.73, 0.05, { ry: 0.2 });
    S.instancias.push(...LM.instancias(S.escena, lugares.filter((_, k) => k % 2 === 0), { radio: 0.4 }));
    S.sol = V(-0.28, 0.62, -0.73).normalize();
    S.focoSombra = { c: V(1.2, 0, -0.4), r: 5.2 };
    S.entorno = { suelo: "#a77b52", paredes: "#efe6d4", techo: "#f4f2ee", ventanas: [[0, 0.3, -1, 0.5]], cielo: "#dcecf7" };
    S.asiento = "pupitre";
    S.fondo = "#efe6d4";
    S.practicas = [];
  },

  oficina(S) {
    const M = { ...materialesBase(), marco: mate("#2b2d30", 0.4), alfeizar: mate("#cfcac2", 0.5), escritorio: madera("#8a6a4c", 1.2, 0.5), tapiz: telaM("#2f3540") };
    const zp = -2.8, alto = 2.9;
    cuarto(S, { x0: -4.0, x1: 4.4, z0: zp, z1: 4.6, alto, piso: S.pulido(pisoMadera("#a08c76", 0.7, 2.6, 0.45), 0.8), pared: pared("#e9e7e2"), paredLado: pared("#d9dbd8"), huecos: [[-0.6, 0.45, 4.6, 2.2]], zocalo: mate("#3a3b3e", 0.5) });
    const L = new Lote();
    // ventanal con parantes finos
    const x = -0.6, y = 0.45, w = 4.6, h = 2.2;
    L.pon(Geo.caja(w + 0.1, 0.06, 0.14), M.marco, x + w / 2, y - 0.03, zp);
    L.pon(Geo.caja(w + 0.1, 0.06, 0.14), M.marco, x + w / 2, y + h + 0.03, zp);
    for (let k = 0; k <= 4; k++) L.pon(Geo.caja(0.05, h, 0.12), M.marco, x + (k / 4) * w, y + h / 2, zp);
    L.pon(Geo.caja(w, 0.04, 0.1), M.marco, x + w / 2, y + 0.55, zp);
    L.pon(planoM(w, h), M.vidrio, x + w / 2, y + h / 2, zp - 0.01);
    exterior(S, "ciudad", zp, 1.7, 1.8, 14, 7);
    // repisa de libros a la izquierda del ventanal
    const bx = -2.6, bw = 2.1;
    for (const yy of [0.02, 0.45, 0.9, 1.35, 1.8]) L.pon(Geo.caja(bw, 0.03, 0.34), M.escritorio, bx, yy, zp + 0.18);
    for (const xx of [bx - bw / 2, bx, bx + bw / 2]) L.pon(Geo.caja(0.03, 1.82, 0.34), M.escritorio, xx, 0.91, zp + 0.18);
    const atlas = armarAtlas([DIB.lomos, DIB.abstracto(["#f1ede4", "#e76f51", "#264653", "#e9c46a", "#2a9d8f"], 3), DIB.abstracto(["#e9e2d4", "#457b9d", "#a8dadc", "#1d3557"], 8), DIB.reloj, DIB.paisaje]);
    for (const yy of [0.05, 0.48, 0.93, 1.38]) for (const lado of [-1, 1]) L.pon(planoAtlas(atlas, 0, bw / 2 - 0.08, 0.32, lado > 0 ? 0 : 0.5, 0, lado > 0 ? 0.5 : 1, 1), atlas.m, bx + lado * bw / 4, yy + 0.2, zp + 0.12);
    L.pon(planoAtlas(atlas, 1, 0.8, 1.05), atlas.m, 4.38, 1.6, 2.0, { ry: -PI / 2 });
    L.pon(Geo.caja(0.03, 1.11, 0.86), mate("#1d1d1f", 0.5), 4.39, 1.6, 2.0);
    // pantalla de pared con el tablero del plan
    const mon = lienzo(640, 360, (x2, W, H) => pintarMonitor(x2, W, H));
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ map: mon, color: new THREE.Color(1.0, 1.0, 1.0) }));
    tv.position.set(4.355, 1.55, -0.5); tv.rotation.y = -PI / 2; S.escena.add(tv);
    L.pon(cajaR(0.05, 0.93, 1.58, 0.01), mate("#151517", 0.35), 4.37, 1.55, -0.5);
    L.pon(planoAtlas(atlas, 2, 0.8, 1.0), atlas.m, -3.98, 1.6, 0.4, { ry: PI / 2 });
    L.pon(planoAtlas(atlas, 3, 0.36, 0.36), atlas.m, -3.98, 2.3, -1.3, { ry: PI / 2 });
    // escritorio en diagonal con monitor, teclado, taza y lámpara
    const bE = matriz(-2.35, 0, -0.9, { ry: -0.75 });
    // mesa de madera de archivo (→ 1,5 × 0,76 × 0,75, a lo ancho) o tablero y patas por código
    if (!mueble(L, "mesa_madera", bE.clone().multiply(matriz(0, 0, 0, { ry: -PI / 2 })), [1.32, 0.951, 1.062])) {
      L.pon(cajaR(1.5, 0.04, 0.75, 0.012), M.escritorio, 0, 0.74, 0, { base: bE });
      for (const [px, pz] of [[0.68, 0.32], [0.68, -0.32], [-0.68, 0.32], [-0.68, -0.32]]) L.pon(Geo.caja(0.04, 0.72, 0.04), M.marco, px, 0.36, pz, { base: bE });
    }
    L.pon(cajaR(0.03, 0.34, 0.58, 0.01), M.negro, 0.1, 1.02, 0, { base: bE });
    L.pon(planoM(0.55, 0.31), mate("#26324a", 0.3), 0.084, 1.02, 0, { base: bE, ry: -PI / 2 });
    L.pon(Geo.cil(0.02, 0.02, 0.14, 8), M.negro, 0.1, 0.82, 0, { base: bE });
    L.pon(cajaR(0.2, 0.012, 0.22, 0.004), M.negro, 0.1, 0.765, 0, { base: bE });
    L.pon(cajaR(0.16, 0.015, 0.45, 0.004), mate("#d9d9dc", 0.5), 0.42, 0.77, 0, { base: bE });
    L.pon(Geo.cil(0.04, 0.035, 0.1, 16), plastico("#f4f1ea", 0.3), 0.45, 0.81, 0.45, { base: bE });
    sillaOficina(L, M, matriz(-2.35, 0, -0.9, { ry: -0.75 }).multiply(matriz(-0.62, 0, 0)));
    S.mesa = V(0, 0.76, 0).applyMatrix4(matriz(-0.2, 0, 0.25).premultiply(bE));
    planta(S, L, M, 3.7, -2.3, 1.6, 7, 0.22);
    planta(S, L, M, -3.6, 2.0, 1.0, 11, 0.17);
    // aparador bajo el ventanal
    L.pon(cajaR(2.2, 0.42, 0.42, 0.015), mate("#e8e4dc", 0.5), 2.6, 0.21, zp + 0.25);
    for (const [px, h, c] of [[1.8, 0.24, "#264653"], [2.05, 0.3, "#e9c46a"], [3.3, 0.18, "#e76f51"]]) L.pon(Geo.cil(0.06, 0.05, h, 16), plastico(c, 0.25), px, 0.42 + h / 2, zp + 0.25);
    mueble(L, "suculenta", matriz(2.72, 0.42, zp + 0.27, { ry: 1.1 }), 1.2);
    // luminarias empotradas
    const LT = new Lote();
    for (const [px, pz] of [[-1.8, -1.0], [1.8, -1.0], [-1.8, 1.6], [1.8, 1.6]]) { LT.pon(Geo.caja(0.62, 0.02, 0.62), mate("#f4f4f2", 0.6), px, alto - 0.01, pz); LT.pon(Geo.caja(0.56, 0.015, 0.56), M.luz, px, alto - 0.025, pz); }
    S.techo.push(...LT.cerrar(S.escena));
    S.cajasTecho = [[-1.8, -1.0], [1.8, -1.0], [-1.8, 1.6], [1.8, 1.6]].map(([px, pz]) => ({ pos: [px, alto - 0.04, pz], hacia: [px, 0, pz], ancho: 0.56, alto: 0.56, intensidad: 16, color: "#f7f9ff" }));
    L.cerrar(S.escena);
    S.sol = V(0.35, 0.55, -0.76).normalize();
    S.focoSombra = { c: V(0, 0, -0.6), r: 5.0 };
    S.entorno = { suelo: "#9c8a76", paredes: "#e6e5e1", techo: "#f2f2f0", ventanas: [[0, 0.25, -1, 0.7]], cielo: "#dcecf7" };
    S.asiento = "oficina";
    S.fondo = "#e9e7e2";
    S.practicas = [];
  },

  estudio(S) {
    // ciclorama en U: piso del color del fondo y una pared que se curva hacia él (sin esquina, fondo infinito);
    // en planta también es curva y abraza el set por detrás y los costados, con el frente abierto para la cámara.
    const tono = col(P.fondo2 || P.fondo || "#f4f1ea").lerp(col("#8f887e"), 0.62);
    const cicloM = new THREE.MeshStandardMaterial({ color: tono, roughness: 0.93, metalness: 0, map: yeso(), side: THREE.DoubleSide });
    const R = 6.2, cove = 1.6, perfil = [];
    for (let k = 0; k <= 10; k++) { const a = (k / 10) * (PI / 2); perfil.push(new THREE.Vector2(R - cove + Math.sin(a) * cove, cove - Math.cos(a) * cove)); }
    for (const y of [2.4, 3.6, 5.0, 7.0]) perfil.push(new THREE.Vector2(R, y));
    const pared = new THREE.Mesh(new THREE.LatheGeometry(perfil, 64, 0.75, TAU - 1.5), cicloM);
    pared.position.set(0, 0, 0.4); pared.userData.noProyecta = true;
    S.escena.add(pared);
    const suelo = new THREE.Mesh(new THREE.CircleGeometry(R - cove + 0.02, 64), new THREE.MeshStandardMaterial({ color: tono, roughness: 0.93, metalness: 0, map: yeso() }));
    suelo.rotation.x = -PI / 2; suelo.position.set(0, 0, 0.4); suelo.userData.noProyecta = true;
    S.escena.add(suelo);
    const piso = new THREE.Mesh(planoM(40, 40), mate("#2b2b2e", 0.85));
    piso.rotation.x = -PI / 2; piso.position.set(0, -0.005, 4); piso.userData.noProyecta = true;
    S.escena.add(piso);
    const M = { ...materialesBase(), negro: mate("#1b1b1d", 0.55), tapiz: telaM("#3a3f47"), difusor: luzE("#ffffff", 1.4) };
    const L = new Lote();
    // softboxes con su pie (apuntan al centro del set); cada equipo es un grupo que se esconde si tapa a alguien
    for (const [x, z, y] of [[-3.2, 2.4, 2.1], [3.4, 1.8, 1.9], [-3.9, -2.4, 2.5]]) {
      const L = new Lote();
      const dx = -x, dz = 0.3 - z, b = matriz(x, y, z, { ry: Math.atan2(dx, dz), rx: Math.atan2(y - 1.2, Math.hypot(dx, dz)), orden: "YXZ" });
      L.pon(Geo.caja(0.9, 0.9, 0.35), M.negro, 0, 0, -0.17, { base: b });
      L.pon(new THREE.PlaneGeometry(0.84, 0.84), M.difusor, 0, 0, 0.012, { base: b });
      L.pon(Geo.cil(0.018, 0.018, y, 8), M.cromo, x, y / 2, z);
      for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; L.pon(Geo.cil(0.012, 0.012, 0.75, 6), M.negro, x + Math.cos(a) * 0.25, 0.3, z + Math.sin(a) * 0.25, { rz: Math.cos(a) * 0.6, rx: -Math.sin(a) * 0.6 }); }
      for (const k of L.cerrar(S.escena)) S.ocultables.push({ malla: k, centro: V(x, y * 0.6, z), radio: 0.7 });
    }
    // pedestal del producto
    const ped = new THREE.MeshPhysicalMaterial({ color: col("#d9d5ce"), roughness: 0.4, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 });
    L.pon(Geo.cil(0.3, 0.33, 0.9, 48), ped, 0, 0.45, -0.55);
    L.pon(Geo.cil(0.34, 0.34, 0.03, 48), ped, 0, 0.915, -0.55);
    // reflector plateado
    const LR = new Lote();
    LR.pon(Geo.cil(0.45, 0.45, 0.01, 32), new THREE.MeshStandardMaterial({ color: col("#e6e8ea"), metalness: 0.9, roughness: 0.3 }), 2.6, 0.9, -0.6, { rx: PI / 2, ry: Math.atan2(-2.6, 0.9) + PI / 2, orden: "YXZ" });
    LR.pon(Geo.cil(0.012, 0.012, 1.3, 6), M.negro, 2.6, 0.45, -0.6);
    for (const k of LR.cerrar(S.escena)) S.ocultables.push({ malla: k, centro: V(2.6, 0.8, -0.6), radio: 0.6 });
    L.cerrar(S.escena);
    S.mesa = V(0, 0.93, -0.55);
    S.pedestal = true;
    // cajas de luz (RectAreaLight) en los dos softboxes de adelante: la principal a la izquierda y un relleno a la derecha
    S.cajas = [{ pos: [-3.2, 2.1, 2.4], hacia: [0, 1.25, 0.2], ancho: 1.3, alto: 1.3, intensidad: 24, color: "#fff6ea" },
      { pos: [3.4, 1.9, 1.8], hacia: [0, 1.25, 0.2], ancho: 1.3, alto: 1.3, intensidad: 9, color: "#f4f7ff" }];
    S.sol = V(-0.45, 0.62, 0.64).normalize();
    S.focoSombra = { c: V(0, 0, 0), r: 4.6 };
    S.entorno = { suelo: "#d9d5ce", paredes: "#dedad3", techo: "#1b1b1d", ventanas: [[-0.6, 0.3, 0.75, 0.6], [0.7, 0.2, 0.6, 0.5]], cielo: "#ffffff", oscuro: true };
    S.asiento = "banqueta";
    S.fondo = "#1f1f22";
    S.practicas = [];
  },

  auditorio(S) {
    const M = { ...materialesBase(), escenario: S.pulido(pisoMadera("#4a3020", 0.6, 2.4, 0.7), 0.8), atril: madera("#6b4429", 1.2, 0.6), negro: mate("#141416", 0.6), terciopelo: telaM("#7a1420", 0.9) };
    const alto = 7.0, zf = -3.0, Hs = 0.5;
    // sala: piso alfombrado, paredes con listones, techo oscuro
    const piso = new THREE.Mesh(planoM(15, 17), moqueta("#4a1f24", ["#5e2a30", "#3a171b", "#6a3036"], 7));
    piso.rotation.x = -PI / 2; piso.position.set(0, 0, 5.5); piso.userData.noProyecta = true; S.escena.add(piso);
    const listones = textura(256, 256, (x, w, h) => { x.fillStyle = "#5b3a26"; x.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? "#6a4630" : "#4e3120"; x.fillRect((i / 16) * w, 0, w / 16 - 3, h); } }, 1 / 1.2, 1);
    const paredM = new THREE.MeshStandardMaterial({ map: listones, roughness: 0.7, metalness: 0 });
    for (const l of [-1, 1]) { const k = new THREE.Mesh(planoM(17, alto), paredM); k.rotation.y = -l * PI / 2; k.position.set(l * 7.5, alto / 2, 5.5); S.escena.add(k); }
    const fondoE = new THREE.Mesh(planoM(15, alto), mate("#221c1a", 0.9)); fondoE.position.set(0, alto / 2, zf); S.escena.add(fondoE);
    const techo = new THREE.Mesh(planoM(15, 17), mate("#18161a", 0.95)); techo.rotation.x = PI / 2; techo.position.set(0, alto, 5.5); techo.userData.noProyecta = true; S.escena.add(techo);
    const L = new Lote();
    // escenario
    L.pon(Geo.caja(11, Hs, 4.2), M.escenario, 0, Hs / 2, zf + 2.1);
    L.pon(Geo.caja(11.02, Hs - 0.02, 0.04), M.negro, 0, Hs / 2, zf + 4.2);
    for (let k = 0; k < 3; k++) L.pon(Geo.caja(1.0, Hs * (k + 1) / 4, 0.3), M.escenario, 4.6, (Hs * (k + 1)) / 8, zf + 4.2 + 0.15 + (2 - k) * 0.3);
    // pantalla con el título
    const tex = lienzo(1024, 576, (x, W, H) => pintarPantalla(x, W, H, S.tituloPantalla, false));
    S.redibujar.push(() => { const c = tex.userData.lienzo; pintarPantalla(c.getContext("2d"), c.width, c.height, S.tituloPantalla, true); tex.needsUpdate = true; });
    const pw = 4.6, ph = 2.59, py = Hs + 2.85;
    const pant = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.1, 1.1, 1.1) }));
    pant.position.set(0, py, zf + 0.06); S.escena.add(pant);
    L.pon(Geo.caja(pw + 0.12, ph + 0.12, 0.05), M.negro, 0, py, zf + 0.03);
    S.pantalla = V(0, py, zf + 0.06);
    S.extraGeneral = [V(-pw / 2, py + ph / 2 + 0.25, zf), V(pw / 2, py + ph / 2 + 0.25, zf)];
    S.generalMin = 10;
    // telones a los costados y bambalina
    const pliegue = (w, h) => { const gg = new THREE.PlaneGeometry(w, h, 48, 1), p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.07 * Math.sin((p.getX(i) / w) * TAU * 9)); gg.computeVertexNormals(); return gg; };
    M.terciopelo.side = THREE.DoubleSide;
    for (const l of [-1, 1]) L.pon(pliegue(1.8, 6.2), M.terciopelo, l * 5.0, Hs + 3.1, zf + 0.6);
    L.pon(pliegue(11, 1.0), M.terciopelo, 0, Hs + 5.7, zf + 0.7);
    // atril con emblema
    const atlas = armarAtlas([DIB.emblema, DIB.salida]);
    const bA = matriz(-1.15, Hs, -0.25, { ry: 0.25 });
    L.pon(cajaR(0.5, 1.05, 0.4, 0.02), M.atril, 0, 0.525, 0, { base: bA });
    L.pon(cajaR(0.62, 0.04, 0.5, 0.01), M.atril, 0.02, 1.08, 0, { base: bA, rz: -0.18 });
    L.pon(planoAtlas(atlas, 0, 0.3, 0.3), atlas.m, 0.255, 0.7, 0, { base: bA, ry: PI / 2 });
    L.pon(Geo.cil(0.006, 0.006, 0.35, 6), M.negro, 0.1, 1.25, 0.12, { base: bA, rz: 0.6 });
    // plantas a los lados del escenario (sólo si está el archivo)
    for (const l of [-1, 1]) plantaDeArchivo(S, l * 4.15, Hs, zf + 1.15, 1.55, l * 0.9);
    // letreros de salida
    const salidaM = new THREE.MeshStandardMaterial({ map: atlas.tex, emissiveMap: atlas.tex, emissive: col("#ffffff"), emissiveIntensity: 0.9, roughness: 0.5 });
    for (const l of [-1, 1]) L.pon(planoAtlas(atlas, 1, 0.5, 0.22, 0, 0.3, 1, 0.75), salidaM, l * 7.48, 2.6, 9.5, { ry: -l * PI / 2 });
    // parrilla de luces sobre el escenario
    L.pon(Geo.caja(10, 0.12, 0.12), metalM("#2a2a2c", 0.5), 0, 5.6, 1.6);
    for (let k = -4; k <= 4; k += 2) { L.pon(Geo.cil(0.09, 0.12, 0.3, 14), M.negro, k, 5.4, 1.6, { rx: -0.7 }); L.pon(Geo.cil(0.085, 0.085, 0.01, 14), luzE("#ffe2b0", 2.2), k, 5.29, 1.72, { rx: -0.7 }); }
    L.cerrar(S.escena);
    // butacas y público (instancias), en filas que miran al escenario
    const LB = new Lote();
    LB.pon(cajaR(0.5, 0.08, 0.48, 0.03), telaM("#5a1820"), 0, 0.44, 0);
    LB.pon(cajaR(0.08, 0.5, 0.5, 0.03), telaM("#5a1820"), -0.26, 0.74, 0, { rz: 0.12 });
    LB.pon(Geo.caja(0.42, 0.4, 0.04), M.negro, -0.05, 0.2, 0.26);
    const asientos = [], gente = [], r = rng(51);
    for (let f = 0; f < 6; f++) for (let c = -7; c <= 7; c++) {
      const x = c * 0.56 + (f % 2) * 0.12, z = 2.6 + f * 1.0;
      if (Math.abs(c) === 0 && f > 0) continue;
      const m = matriz(x, f * 0.12, z, { ry: PI / 2 });
      asientos.push(m);
      if (r() < 0.82) gente.push({ x, y: f * 0.12, z, r: r(), s: r(), h: r(), g: r() });
    }
    S.instancias.push(...LB.instancias(S.escena, asientos, { radio: 0.4 }));
    for (let f = 0; f < 6; f++) { const k = new THREE.Mesh(Geo.caja(15, 0.12, 1.0), M.negro); k.position.set(0, f * 0.12 - 0.06, 2.6 + f * 1.0); if (f) S.escena.add(k); }
    publico(S, gente);
    S.alturaPiso = (x, z) => (z < zf + 4.2 && Math.abs(x) < 5.5 ? Hs : 0);
    S.mesa = V(-1.15, Hs + 1.12, -0.25);
    S.sol = V(0.15, 0.7, 0.7).normalize();
    S.focoSombra = { c: V(0, Hs, 0), r: 4.5 };
    S.entorno = { suelo: "#3a1c1e", paredes: "#3a2a20", techo: "#141214", ventanas: [[0, 0.45, -1, 0.5]], cielo: "#7a8cff", oscuro: true };
    S.asiento = "auditorio";
    S.fondo = "#141214";
    // las luces de la sala (tenues) y el cañón que sigue al presentador los pone la luz
    S.practicas = [];
  },

  sala(S) {
    const M = { ...materialesBase(), tapiz: telaM("#8a9a7a"), cojin: telaM("#9aab8a"), patas: madera("#5b3b25", 2, 0.4), mesa: madera("#7b5537", 1.4, 0.6), mueble: madera("#6e4a30", 1.2, 0.6) };
    const zp = -2.4, alto = 2.7;
    cuarto(S, { x0: -3.6, x1: 4.2, z0: zp, z1: 4.4, alto, piso: S.pulido(pisoMadera("#9b6a43", 0.55, 2.2, 0.9), 0.8), pared: pared("#e8d9c4"), paredLado: pared("#ddcbb2"), huecos: [[-2.7, 0.8, 1.6, 1.5]], zocalo: mate("#f1ebe0", 0.5) });
    const L = new Lote();
    ventana(L, M, -2.7, 0.8, 1.6, 1.5, zp, false);
    exterior(S, "patio", zp, -1.9, 1.6, 9, 5);
    // cortinas
    const cort = telaM("#c9b48f", 0.9); cort.side = THREE.DoubleSide;
    const pliegue = (w, h) => { const gg = new THREE.PlaneGeometry(w, h, 30, 1), p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.045 * Math.sin((p.getX(i) / w) * TAU * 5)); gg.computeVertexNormals(); return gg; };
    for (const xx of [-3.15, -0.65]) L.pon(pliegue(0.55, 2.1), cort, xx, 1.45, zp + 0.12);
    L.pon(Geo.cil(0.015, 0.015, 3.0, 8), M.cromo, -1.9, 2.52, zp + 0.13, { rz: PI / 2 });
    // sofá contra la pared del fondo, cuadros encima, librero y lámpara de pie
    if (!mueble(L, "sofa", matriz(1.25, 0, zp + 0.56, { ry: -PI / 2 }))) sillon(L, M, matriz(1.25, 0, zp + 0.45, { ry: -PI / 2 }), 2.1);
    const atlas = armarAtlas([DIB.paisaje, DIB.foto(1), DIB.foto(2), DIB.lomos, DIB.abstracto(["#efe6d6", "#c97b4a", "#6b8f71", "#e3b04b"], 4)]);
    L.pon(planoAtlas(atlas, 0, 1.1, 0.75), atlas.m, 1.25, 1.75, zp + 0.025);
    L.pon(Geo.caja(1.18, 0.83, 0.03), M.mueble, 1.25, 1.75, zp + 0.012);
    L.pon(planoAtlas(atlas, 1, 0.38, 0.45), atlas.m, 2.35, 1.6, zp + 0.025);
    L.pon(planoAtlas(atlas, 2, 0.38, 0.45), atlas.m, 2.35, 2.12, zp + 0.025);
    for (const yy of [1.6, 2.12]) L.pon(Geo.caja(0.44, 0.51, 0.02), M.mueble, 2.35, yy, zp + 0.012);
    const bx = 3.6;
    for (const yy of [0.02, 0.5, 0.98, 1.46, 1.94]) L.pon(Geo.caja(0.32, 0.03, 1.2), M.mueble, bx, yy, -1.2);
    L.pon(Geo.caja(0.32, 1.96, 0.03), M.mueble, bx, 0.98, -0.6); L.pon(Geo.caja(0.32, 1.96, 0.03), M.mueble, bx, 0.98, -1.8);
    for (const yy of [0.05, 0.53, 1.01, 1.49]) L.pon(planoAtlas(atlas, 3, 1.1, 0.4, 0, 0, 1, 1), atlas.m, bx - 0.12, yy + 0.21, -1.2, { ry: -PI / 2 });
    L.pon(planoAtlas(atlas, 4, 0.7, 0.9), atlas.m, -3.58, 1.6, 0.6, { ry: PI / 2 });
    // lámpara de pie (pantalla tibia) junto al sofá
    const lx = -0.2, lz = zp + 0.5;
    L.pon(Geo.cil(0.16, 0.18, 0.03, 24), M.cromo, lx, 0.015, lz);
    L.pon(Geo.cil(0.012, 0.012, 1.5, 8), M.cromo, lx, 0.76, lz);
    const pantalla = new THREE.MeshStandardMaterial({ color: col("#f3e2c4"), emissive: col("#ffcf8a"), emissiveIntensity: 1.3, roughness: 0.9, side: THREE.DoubleSide });
    L.pon(new THREE.CylinderGeometry(0.17, 0.24, 0.3, 24, 1, true), pantalla, lx, 1.58, lz);
    planta(S, L, M, -3.2, 1.3, 1.25, 9, 0.2);
    // junto al sofá: mesa auxiliar de archivo con una suculenta; si falta, la planta de piso de siempre
    if (mueble(L, "mesa_auxiliar", matriz(2.85, 0, zp + 0.42, { ry: -PI / 2 }))) mueble(L, "suculenta", matriz(2.85, 0.548, zp + 0.42, { ry: 2.2 }), 1.25);
    else planta(S, L, M, 2.95, zp + 0.4, 0.9, 13, 0.16);
    // mesa de centro con un cuenco y libros
    const mx = 0.0, mz = 0.75;
    L.pon(cajaR(1.0, 0.045, 0.56, 0.012), M.mesa, mx, 0.42, mz);
    for (const [px, pz] of [[0.42, 0.22], [0.42, -0.22], [-0.42, 0.22], [-0.42, -0.22]]) L.pon(Geo.cil(0.02, 0.016, 0.4, 8), M.patas, mx + px, 0.2, mz + pz);
    L.pon(new THREE.LatheGeometry([[0, 0], [0.09, 0.005], [0.12, 0.05], [0.125, 0.07]].map(([a, b]) => new THREE.Vector2(a, b)), 24), fisico(mat("#2f6f73"), { clearcoat: 1, roughness: 0.25 }), mx + 0.25, 0.445, mz - 0.05);
    for (let k = 0; k < 2; k++) L.pon(cajaR(0.24, 0.035, 0.17, 0.004), mate(["#8a2f2f", "#e3c27a"][k], 0.6), mx - 0.22, 0.462 + k * 0.035, mz + 0.04, { ry: k * 0.3 });
    // alfombra
    const alf = lienzo(512, 512, (x, W, H) => {
      x.fillStyle = "#b6563f"; x.fillRect(0, 0, W, H);
      x.strokeStyle = "#f0dcc0"; x.lineWidth = 14; x.strokeRect(24, 24, W - 48, H - 48);
      x.strokeStyle = "#3e4f5c"; x.lineWidth = 6; x.strokeRect(52, 52, W - 104, H - 104);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { x.fillStyle = (i + j) % 2 ? "#e6c79a" : "#3e4f5c"; x.save(); x.translate(110 + i * 73, 110 + j * 73); x.rotate(PI / 4); x.fillRect(-14, -14, 28, 28); x.restore(); }
      const r = rng(77); for (let i = 0; i < 4000; i++) { x.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)"; x.fillRect(r() * W, r() * H, 2, 2); }
    });
    const alfombra = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.3), new THREE.MeshStandardMaterial({ map: alf, roughness: 0.97 }));
    alfombra.rotation.x = -PI / 2; alfombra.position.set(0.0, 0.006, 0.4); alfombra.userData.noProyecta = true; S.escena.add(alfombra);
    L.cerrar(S.escena);
    const foco = new THREE.PointLight(col("#ffbf7a"), 0, 6, 2);
    foco.position.set(lx, 1.55, lz + 0.05); S.escena.add(foco);
    S.practicas = [{ luz: foco, base: 3.2 }];
    S.mesa = V(mx + 0.25, 0.47, mz - 0.05);
    S.sol = V(-0.55, 0.42, -0.72).normalize();
    S.focoSombra = { c: V(0, 0, -0.3), r: 4.8 };
    S.entorno = { suelo: "#9b6a43", paredes: "#e2d2bb", techo: "#f2ece2", ventanas: [[-0.7, 0.25, -1, 0.35]], cielo: "#fbe3c4" };
    S.asiento = "sillon";
    S.fondo = "#e8d9c4";
  },
};

// Público del auditorio: torso, cabeza y pelo como instancias con colores variados.
function publico(S, gente) {
  const n = gente.length;
  const torso = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.17, 0.32, 4, 12), new THREE.MeshStandardMaterial({ roughness: 0.85 }), n);
  const cabeza = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 16, 12), new THREE.MeshStandardMaterial({ roughness: 0.6 }), n);
  const pelo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.104, 16, 10, 0, TAU, 0, PI * 0.72), new THREE.MeshStandardMaterial({ roughness: 0.7 }), n);
  const ropa = ["#2f3e56", "#7a3b3b", "#3f5f4a", "#d8d2c4", "#58406b", "#20242c", "#a7783f", "#46708f"], pieles = ["#f0c8a4", "#d6a47c", "#a8714e", "#8d5a3b", "#c99a74", "#e2b48e"], pelos = ["#1f1712", "#3b2a20", "#5a4030", "#8a6a4a", "#2b1d14", "#9a9a9a"];
  gente.forEach((p, i) => {
    const s = 0.92 + p.s * 0.16, giro = (p.h - 0.5) * 0.5;
    torso.setMatrixAt(i, matriz(p.x, p.y + 0.82 * s, p.z + 0.04, { s: [1.3 * s, s, 0.95 * s], rx: 0.08 }));
    cabeza.setMatrixAt(i, matriz(p.x, p.y + 1.26 * s, p.z + 0.02, { s }));
    pelo.setMatrixAt(i, matriz(p.x, p.y + 1.275 * s, p.z + 0.012, { s, rx: 0.75, ry: giro, orden: "YXZ" }));
    torso.setColorAt(i, col(ropa[Math.floor(p.r * ropa.length)]));
    cabeza.setColorAt(i, col(pieles[Math.floor(p.g * pieles.length)]));
    pelo.setColorAt(i, col(pelos[Math.floor(((p.g * 7 + p.r * 3) % 1) * pelos.length)]));
  });
  for (const k of [torso, cabeza, pelo]) {
    k.instanceMatrix.needsUpdate = true; k.instanceColor.needsUpdate = true;
    k.userData.base = Array.from({ length: n }, (_, i) => { const m = new THREE.Matrix4(); k.getMatrixAt(i, m); return m; });
    k.userData.esferas = gente.map((p) => V(p.x, p.y + 1.0, p.z));
    k.userData.radio = 0.4;
    S.escena.add(k);
    S.instancias.push(k);
  }
}

// Mapa de reflejos de un interior: una caja con los colores del cuarto, ventanas brillantes y luces de techo.
function entornoInterior(o) {
  const esc = new THREE.Scene();
  const caja = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), [o.paredes, o.paredes, o.techo, o.suelo, o.paredes, o.paredes].map((c) => new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(o.oscuro ? 0.5 : 0.9), side: THREE.BackSide })));
  caja.position.y = 1.0;
  esc.add(caja);
  for (const [x, y, z, w] of o.ventanas || []) {
    const k = new THREE.Mesh(new THREE.PlaneGeometry(10 * w, 2.4), new THREE.MeshBasicMaterial({ color: col(o.cielo).multiplyScalar(3.2), side: THREE.DoubleSide }));
    k.position.set(x * 5, y * 5, z * 4.95); if (Math.abs(z) < 0.5) k.rotation.y = PI / 2; else k.lookAt(0, k.position.y, 0);
    esc.add(k);
  }
  if (!o.oscuro) for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const k = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ color: col("#ffffff").multiplyScalar(2.2), side: THREE.DoubleSide })); k.rotation.x = PI / 2; k.position.set(x, 3.45, z); esc.add(k); }
  const tex = mapaEntorno(esc);
  esc.traverse((k) => { if (k.isMesh) { k.geometry.dispose(); [].concat(k.material).forEach((m) => m.dispose()); } });
  return tex;
}

// ── Objetos de la escena (datos.cine.objetos: ids de modelos3d) ─────────
function crearObjeto(id) {
  const g = new THREE.Group();
  let mover = null;
  // la botella y la caja son las de los visuales sueltos (objetos-3d.js): vidrio, líquido y el rótulo con el nombre
  const eMarca = { datos: { marca: String(plan.titulo_corto || plan.titulo || "").replace(/<[^>]+>/g, ""), aspecto: {} } };
  if (id === "botella") g.add(armarBotella(eMarca));
  else if (id === "caja") g.add(armarCaja(eMarca));
  else {
    const clave = MODELOS[id] ? id : "regalo";
    const e0 = { datos: { modelo: clave, aspecto: {} } };
    const r = MODELOS[clave](mat(COLOR_MODELO[clave] || P.claro, METAL_MODELO[clave] || {}), mat(P.acento || "#d9480f", { roughness: 0.35 }), e0);
    g.add(r.grupo);
    mover = r.mover;
  }
  // tamaño real y apoyado en y = 0
  const caja = new THREE.Box3().setFromObject(g), tam = caja.getSize(V());
  const k = (TAM_OBJETO[id] || 0.28) / Math.max(tam.x, tam.y, tam.z, 1e-3);
  const raiz = new THREE.Group();
  g.scale.setScalar(k);
  g.position.set(-(caja.min.x + caja.max.x) / 2 * k, -caja.min.y * k, -(caja.min.z + caja.max.z) / 2 * k);
  raiz.add(g);
  raiz.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { raiz, alto: tam.y * k, tam: Math.max(tam.x, tam.y, tam.z) * k, mover };
}

// ── Objetos del grafo (datos.cine.grafo: lo que la persona escribió) ─────────
// Con las piezas de assets/js/piezas: en la mano del primer personaje (sigue su gesto en cada cuadro), en su espalda o
// su cabeza; sobre la mesa o el escritorio del cuarto (S.mesa; la mesa que la persona nombró no se dibuja otra vez);
// en el piso junto a él sin tapar su lugar ni los de los demás; al fondo, contra la pared del fondo. Sin grafo, nada.
function vestirCine(S, escena, escenas, PERS) {
  const x0 = escenas.map(({ x }) => cineDe(x)).find((c) => c.grafo && (c.grafo.objetos || []).length);
  const items = x0 ? piezasDelGrafo(x0.grafo) : [];
  if (!items.length) return null;
  const g = x0.grafo, oscuro = oscuroDe(g.hora, g.clima, null);
  const lista0 = cineDe(escenas[0].x).personajes || [];
  const protaId = (lista0.find((k) => k.habla) || lista0[0] || {}).id;
  const info = protaId ? PERS.get(protaId) : null, q = info && info.q;
  const huesos = q ? huesosDe(q.a) : null;
  const pos0 = info ? V(...[(info.p.posicion || [0, 0])[0], 0, (info.p.posicion || [0, 0])[1]]) : V();
  const dibujados = [], manos = [], luzes = [], ocupado = [];
  const C = S.cuarto || { x0: -4, x1: 4, z0: -3, z1: 4, alto: 3 };
  const luz = (p, it, sem, enMano = false) => { if (luzes.length < 2) { const l = encender(p, it, oscuro, sem, enMano); if (l) luzes.push(l); } };
  const radio = (p) => Math.max(p.tamano[0], p.tamano[2]) * 0.5;
  const libre = (x, z, r) => x - r > C.x0 + 0.1 && x + r < C.x1 - 0.1 && z - r > C.z0 + 0.1 && S.libre(x, z, r + 0.45)
    && (!S.mesa || Math.hypot(S.mesa.x - x, S.mesa.z - z) > r + 0.9) && ocupado.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 0.2);
  const encima = new Map();
  for (const it of items) if (it.donde.tipo === "encima") { if (!encima.has(it.donde.base)) encima.set(it.donde.base, []); encima.get(it.donde.base).push(it); }
  const bases = new Set(encima.keys());
  let enMesa = 0;
  // Sobre la mesa del cuarto: al centro, a la derecha y a la izquierda (más allá están los libros y la lámpara del
  // decorado); los de datos.cine.objetos siguen a la derecha de estos (anchoMesa).
  const PUESTOS = [[0, 0.04], [0.36, -0.06], [-0.34, -0.05]];
  let anchoMesa = 0;
  const sobreMesa = (it) => {
    if (enMesa >= PUESTOS.length) return;
    const p = crearPiezaGrafo(it, { semilla: enMesa });
    if (!p) return;
    const [dx, dz] = PUESTOS[enMesa];
    p.grupo.position.set(S.mesa.x + dx, S.mesa.y, S.mesa.z + dz);
    anchoMesa = Math.max(anchoMesa, dx + p.tamano[0] * 0.5 + 0.14);
    p.grupo.rotation.y = 0.35 + enMesa * 0.4;
    escena.add(p.grupo);
    if (it.luz) luz(p, it, enMesa);
    enMesa++;
    dibujados.push({ it, p, centro: centroDe(p) });
  };
  for (const it of items) {
    if (it.donde.tipo === "encima") continue;
    const se = (it.info && it.info.se_une_a) || "suelo";
    if (it.donde.tipo === "actor") {
      const parte = it.donde.parte;
      if (huesos && /^(mano_derecha|mano_izquierda|ambas_manos|espalda|cabeza)$/.test(parte)) {
        const p = crearPiezaGrafo(it, { escala: lim(huesos.alto / 1.7, 0.65, 1) });
        if (!p) continue;
        escena.add(p.grupo);
        const reg = { it, p, suj: sujetador(p, huesos, parte) };
        if (it.luz) luz(p, it, 0, true);
        manos.push(reg); dibujados.push(reg);
        continue;
      }
      if (!S.mesa) continue;                    // sin manos ni mesa: no hay dónde ponerlo
      sobreMesa(it);
      continue;
    }
    // la mesa o el escritorio que la persona nombró: el cuarto ya tiene el suyo
    if (bases.has(it.o.id) && S.mesa) continue;
    const p = crearPiezaGrafo(it);
    if (!p) continue;
    const r = radio(p);
    let sitio = null;
    if (se === "pared") sitio = { x: mez(C.x0, C.x1, 0.3 + 0.2 * dibujados.length), y: Math.min(C.alto - p.tamano[1] - 0.2, 1.3), z: C.z0 + 0.03 + p.tamano[2] / 2, pared: true };
    else if (it.donde.tipo === "fondo" || se === "aire" || se === "agua") {
      for (const fx of [0.25, 0.75, 0.15, 0.85, 0.5]) { const x = mez(C.x0, C.x1, fx), z = C.z0 + r + 0.25; if (libre(x, z, r)) { sitio = { x, y: 0, z }; break; } }
    } else {
      for (const [dx, dz] of [[1.0, -0.7], [-1.0, -0.7], [1.4, 0], [-1.4, 0], [0.8, -1.3], [-0.8, -1.3], [2, -0.5], [-2, -0.5]]) {
        const x = pos0.x + dx, z = pos0.z + dz;
        if (libre(x, z, r)) { sitio = { x, y: 0, z }; break; }
      }
    }
    if (!sitio) continue;
    p.grupo.position.set(sitio.x, sitio.y, sitio.z);
    if (!sitio.pared) p.grupo.rotation.y = 0.4 + dibujados.length * 0.7;
    escena.add(p.grupo);
    ocupado.push({ x: sitio.x, z: sitio.z, r });
    if (it.luz) luz(p, it, dibujados.length);
    const reg = { it, p };
    // lo que va encima de esta mesa (cuando el cuarto no tiene la suya)
    (encima.get(it.o.id) || []).forEach((s2, j) => {
      const q2 = crearPiezaGrafo(s2, { semilla: j });
      if (!q2) return;
      const sup = p.superficie || { ancho: p.tamano[0], fondo: p.tamano[2] };
      ponerSobre(q2, p, (j - ((encima.get(it.o.id).length - 1) / 2)) * Math.min(0.4, sup.ancho / 3), 0);
      q2.grupo.rotation.y = 0.3 + j;
      escena.add(q2.grupo);
      if (s2.luz) luz(q2, s2, j + 1);
      dibujados.push({ it: s2, p: q2, centro: centroDe(q2) });
    });
    encima.delete(it.o.id);
    reg.centro = centroDe(p);
    dibujados.push(reg);
  }
  // Lo de encima: sobre la mesa del cuarto (o, si no hay, se queda sin dibujar).
  if (S.mesa) for (const [, lista] of encima) for (const it of lista) sobreMesa(it);
  if (!dibujados.length) return null;
  // Lo que va en la mano, en reposo (respecto de la raíz del personaje, sin girar): para la cámara (objetivo puro).
  if (q && manos.length) {
    q.raiz.position.set(0, 0, 0); q.raiz.rotation.set(0, 0, 0); q.raiz.updateMatrixWorld(true);
    q.a.animar("esperar", 0);
    for (const m of manos) { m.suj.poner(); m.reposo = centroDe(m.p); }
  }
  return {
    protaId, anchoMesa,
    mover(t, T) {
      const visible = !q || q.raiz.visible;
      for (const m of manos) { m.p.grupo.visible = visible; if (visible) m.suj.poner(); }
      for (const l of luzes) l.mover(T.x.inicio + t);
    },
    // el objeto que la cámara nombra: { pos, tam, frente } (puro: lo de la mano, desde la pose de reposo)
    objetivo(palabra, T) {
      const x = dibujados.find((d) => nombra(palabra, d.it)) || (dibujados.length === 1 && !palabra ? dibujados[0] : null);
      if (!x) return null;
      const fr = [T.n.x, T.n.z];
      if (x.reposo) {
        const s = T.ps.get(protaId);
        if (!s) return null;
        const r = x.reposo.clone().applyAxisAngle(V(0, 1, 0), s.yaw);
        return { pos: s.pos.clone().add(r), tam: tamCamara(x.p), frente: [Math.cos(s.yaw), -Math.sin(s.yaw)] };
      }
      return { pos: x.centro.clone(), tam: tamCamara(x.p), frente: fr };
    },
    // si un objeto de datos.cine.objetos (laptop, libro…) ya está como pieza, se usa esa (no se dibuja dos veces)
    reemplazo(id) {
      const x = dibujados.find((d) => d.centro && (d.it.o.tipo === id || d.it.id === id || nombra(id, d.it)));
      return x ? { raiz: x.p.grupo, alto: x.p.tamano[1], tam: Math.max(...x.p.tamano), centro: x.centro.clone(), mover: null } : null;
    },
  };
}

// ── Personajes ────────────────────────────────────────────────────────────
// Género: el que mande el plan (personaje.genero o apariencia.genero); si no, el del id en español («profesora»).
function generoDe(p) {
  const g = p.genero || (p.apariencia && p.apariencia.genero);
  if (g) return String(g).toLowerCase().startsWith("f") ? "f" : "m";
  const id = String(p.id || "").toLowerCase().replace(/[^a-záéíóúñ]/g, "");
  if (/(ista|eta|guia|ia)$/.test(id)) return "m";
  return /a$/.test(id) || /^(mama|mamá|abuela|nina|niña|senora|señora|chica)/.test(id) ? "f" : "m";
}
const PANTALONES = ["#2f3542", "#3b4252", "#4a4038", "#2d3a4a", "#5a5248", "#24303f"];
function crearPersonaje(p) {
  const ap = p.apariencia || {}, sem = hashTexto(p.id);
  const nino = p.actor === "nino", fem = generoDe(p) === "f";
  const ropa = ap.ropa || "#7a8ca8";
  const pantalon = ap.pantalon || PANTALONES[sem % PANTALONES.length];
  const eP = { datos: { escena: { color: ropa, color2: pantalon, apariencia: { piel: ap.piel, pelo: ap.pelo, acento: ap.acento, peinado: fem ? "melena" : null, id: p.id, genero: fem ? "f" : "m" } } } };
  const fabrica = ACTORES[nino ? "nino" : "persona"];
  const a = fabrica(mat(ropa), mat(pantalon), eP);
  const raiz = new THREE.Group();
  a.grupo.position.y = 1.2;                    // los pies del actor van en y = -1.2 de su grupo; el piso del cuarto en y = 0
  raiz.add(a.grupo);
  return { id: p.id, a, raiz, sem: (sem % 997) + 1, nino, fem };
}

// Visemas → forma de la boca. La mezcla entre visemas tarda ~75 ms (salida cúbica), sin saltos.
const VISEMA = { reposo: {}, A: { abre: 0.95, ancho: 0.15 }, E: { abre: 0.45, ancho: 0.7 }, I: { abre: 0.28, ancho: 1 }, O: { abre: 0.62, redondo: 0.85 },
  U: { abre: 0.25, redondo: 1 }, M: { m: 1 }, F: { abre: 0.1, f: 1 } };
const CLAVES_BOCA = ["abre", "ancho", "redondo", "f", "m"];
function bocaEn(lista, t) {
  const s = { abre: 0, ancho: 0, redondo: 0, f: 0, m: 0 };
  if (!Array.isArray(lista)) return s;
  for (let k = 0; k < lista.length; k++) {
    const [t0, v] = lista[k];
    if (t0 > t) break;
    const t1 = k + 1 < lista.length ? Math.min(lista[k + 1][0], t) : t, w = salida((t1 - t0) / 0.075), d = VISEMA[v] || VISEMA.reposo;
    for (const c of CLAVES_BOCA) s[c] = mez(s[c], d[c] || 0, w);
  }
  // un temblor leve de la mandíbula en las vocales largas (no se congela)
  if (s.abre > 0.2) s.abre *= 0.93 + 0.07 * Math.sin(t * 31);
  return s;
}
// Cuánto está hablando (0..1) un personaje en t, por sus líneas de diálogo.
function vozEn(dialogo, id, t) {
  let v = 0;
  for (const d of dialogo || []) if (d.personaje === id && d.ini != null) v = Math.max(v, suave((t - d.ini + 0.1) / 0.15) * (1 - suave((t - d.fin) / 0.25)));
  return v;
}

// ── Cámara ────────────────────────────────────────────────────────────────
const _f = V(), _r = V(), _u = V(), _w = V(), _q = new THREE.Quaternion(), _E = new THREE.Euler(0, 0, 0, "YXZ");
function ejes(psi, theta) {
  _E.set(theta, psi, 0, "YXZ"); _q.setFromEuler(_E);
  _f.set(0, 0, -1).applyQuaternion(_q); _r.set(1, 0, 0).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
}
const tanF = (fov) => Math.tan((fov * PI) / 360);
// Dónde poner la cámara (mirando con psi/theta) para que P quede en (sx, sy) del cuadro a distancia d.
function colocar(psi, theta, Pt, sx, sy, d, fov) {
  ejes(psi, theta);
  const T = tanF(fov), nx = 2 * sx - 1, ny = 1 - 2 * (sy + OFF);
  return Pt.clone().addScaledVector(_r, -nx * d * T * ASP).addScaledVector(_u, -ny * d * T).addScaledVector(_f, -d);
}
// Hacia dónde mirar desde C para que P quede en (sx, sy) del cuadro.
function apuntar(C, Pt, sx, sy, fov) {
  const T = tanF(fov), nx = 2 * sx - 1, ny = 1 - 2 * (sy + OFF);
  const q = V(nx * T * ASP, ny * T, -1).normalize(), w = Pt.clone().sub(C).normalize();
  const rho = Math.hypot(q.y, q.z), fi = Math.atan2(-q.z, q.y), ac = Math.acos(lim(w.y / rho, -1, 1));
  const t1 = fi + ac, t2 = fi - ac, norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const theta = Math.abs(norm(t1)) < Math.abs(norm(t2)) ? norm(t1) : norm(t2);
  const zq = q.y * Math.sin(theta) + q.z * Math.cos(theta);
  const psi = Math.atan2(w.x, w.z) - Math.atan2(q.x, zq);
  return { psi, theta };
}
const yawDe = (v) => Math.atan2(-v.x, -v.z);     // psi para mirar en la dirección horizontal v
// Cuánto se desenfoca el fondo (userData.post.foco.apertura, 0–1) según el plano.
const APERTURA = { primer_plano: 0.55, medio: 0.32, sobre_hombro: 0.45 };

// Época: una historia de la Biblia (o andina) no entra a las salas de hoy (aula, oficina, estudio, auditorio, sala:
// pupitres, sofás, lámparas, ventanas de vidrio, pantallas, pisos de baldosa). Su escena la arma acciones-3d.js con la
// sala de época (casa, templo, palacio, taller) o el lugar de afuera con el filtro de época, y el reparto con túnica.
const INTERIOR_DE_SALA = { sala: "casa", estudio: "casa", aula: "templo", auditorio: "templo", oficina: "taller" };
const POS_CINE = ["frente", "al_lado", "izquierda", "derecha", "fondo"];
function epocaCine(e) {
  const c = cineDe(e);
  if (["antigua", "andina"].includes(c.epoca)) return c.epoca;
  return epocaDelGrafo(c.grafo || {});
}
function cineDeEpoca(e, epoca) {
  const c = cineDe(e), dentro = !!LUGARES[c.lugar], pers = c.personajes || [];
  const habla = pers.find((k) => k.habla) || pers[0] || { actor: "persona", accion: "esperar", apariencia: {} };
  const orden = [habla, ...pers.filter((k) => k !== habla)];
  const actores = orden.map((p, i) => {
    const ap = p.apariencia || {}, nino = p.actor === "nino";
    return { id: `actor${i + 1}`, tipo: nino ? "nino" : "persona", nombre: p.nombre || p.id || "", genero: p.genero || ap.genero || null, cantidad: 1,
      rasgos: { ropa: "tunica", edad: nino ? "nino" : "adulto", ...(ap.ropa ? { color_ropa: ap.ropa } : {}) }, accion: A_ESCENA[p.accion] || "esperar",
      posicion: i ? POS_CINE[(i - 1) % POS_CINE.length] : "centro", protagonista: !i, gesto: p.accion === "hablar" || p.habla ? "habla" : "mira", ref: p.id || null };
  });
  const g = { ...(c.grafo || {}), lugar: { ...((c.grafo || {}).lugar || {}), id: dentro ? "campo" : c.lugar, puesta: dentro ? "interior_casa" : c.lugar, epoca, estilo: ["antiguo"],
    ...(dentro ? { interior: c.interior || INTERIOR_DE_SALA[c.lugar] || "casa" } : {}) }, actores, objetos: (c.grafo || {}).objetos || [], relaciones: (c.grafo || {}).relaciones || [] };
  const ap = habla.apariencia || {};
  const eE = { ...e, datos: { ...(e.datos || {}), escena: { actor: habla.actor === "nino" ? "nino" : "persona", accion: A_ESCENA[habla.accion] || "esperar", lugar: dentro ? "campo" : c.lugar,
    momento: MOMENTO[c.luz] || "dia", camara: CAMARA_ESCENA[(c.camara || {}).plano] || "lateral", color: ap.ropa || null, color2: null, genero: habla.genero || ap.genero,
    apariencia: { id: habla.id, genero: habla.genero || ap.genero }, grafo: g } } };
  const v = armarEscena(eE);
  return { escena: v.escena, mover: (t) => v.mover(t) };
}
export function armarCine(e) {
  const c0 = cineDe(e), lugar = c0.lugar;
  const epoca = epocaCine(e);
  if (epoca !== "moderna") return cineDeEpoca(e, epoca);
  if (!LUGARES[lugar]) return exteriorCine(e);
  const escena = new THREE.Scene();
  const escenas = plan.escenas.map((x, i) => ({ x, i })).filter(({ x }) => x.tres === "cine" && cineDe(x).lugar === lugar);
  // personajes (con la apariencia de su primera aparición) y objetos de todas las escenas de este lugar
  const PERS = new Map(), OBJ = new Map(), posiciones = [];
  for (const { x } of escenas) {
    const c = cineDe(x);
    for (const p of c.personajes || []) {
      if (!PERS.has(p.id)) PERS.set(p.id, { p, sentado: false, primera: x });
      if (p.postura === "sentado") PERS.get(p.id).sentado = true;
      posiciones.push(p.posicion || [0, 0]);
    }
    for (const o of c.objetos || []) if (o && o.id && !OBJ.has(o.id)) OBJ.set(o.id, { id: o.id, desde: x.inicio });
  }
  // palabras clave para la pizarra: las palabras largas del diálogo (sin nombres)
  const nombres = new Set([...PERS.keys()].map((k) => k.toLowerCase()));
  const vistas = new Set(String(plan.titulo || "").toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-záéíóúñü\s]/g, " ").split(/\s+/)), claves = [];
  for (const { x } of escenas) for (const d of cineDe(x).dialogo || []) for (const w of String(d.texto || "").toLowerCase().replace(/[^a-záéíóúñü\s]/g, " ").split(/\s+/)) {
    if (w.length >= 7 && !nombres.has(w) && !vistas.has(w) && !/^(profesora|profesor|pregunta|entonces|tambien|también|nuestra|nuestro|ustedes|siempre|despues|después)$/.test(w)) { vistas.add(w); claves.push(w); }
  }
  const S = {
    escena, lugar, instancias: [], ocultables: [], redibujar: [], practicas: [], techo: [],
    titulo: String(plan.titulo || "").replace(/<[^>]+>/g, ""), tituloPantalla: String(plan.titulo || "").replace(/<[^>]+>/g, ""), claves: claves.slice(0, 3),
    libre: (x, z, r) => posiciones.every(([a, b]) => Math.hypot(a - x, b - z) > r),
    alturaPiso: () => 0,
    // con entorno HDRI, los pisos van algo más pulidos: ahí se ve el reflejo suave de las ventanas y las lámparas
    // (k multiplica el mapa de rugosidad). Sin HDRI quedan como siempre.
    hdr: !!entorno(hdriDeCine(lugar, c0.luz)),
    pulido(m, k) { if (this.hdr) m.roughness = k; return m; },
  };
  try { document.fonts.load(`700 40px ${FUENTE}`); document.fonts.load(`400 40px ${FUENTE_T}`); } catch (err) { /* sin fuentes: queda la del sistema */ }
  // el entorno (PMREM) de cada luz que se usa en este lugar se arma aquí, una vez; iluminar() sólo cambia cuál se ve
  for (const { x } of escenas) entorno(hdriDeCine(lugar, cineDe(x).luz));
  LUGARES[lugar](S);
  let fuentesListas = false;

  // Lado de la cámara (regla de los 180°): la normal de la línea entre los dos primeros personajes que mira a +z.
  const nLinea = (A, B) => { const d = V(B.x - A.x, 0, B.z - A.z); const n = V(-d.z, 0, d.x).normalize(); if (n.z < 0) n.negate(); return n.lengthSq() ? n : V(0, 0, 1); };

  // Personajes
  const yawFijo = new Map();
  for (const [id, info] of PERS) {
    const q = crearPersonaje(info.p);
    info.q = q;
    escena.add(q.raiz);
  }
  // Asientos: cada personaje sentado tiene el suyo (fijo en todas las escenas), mirando hacia su primer «mira».
  const muebles = new Lote(), Mm = { tablero: madera("#c9a47a", 1.5, 0.4), asiento: plastico("#2f5d8a", 0.5), fierro: metalM("#4f555d", 0.45), cromo: cromoM(), negro: mate("#1d1d1f", 0.5),
    tapiz: telaM(lugar === "sala" ? "#8a9a7a" : "#3a3f47"), cojin: telaM("#9aab8a"), patas: madera("#5b3b25", 2, 0.4) };
  const posDe = (p) => V((p.posicion || [0, 0])[0], 0, (p.posicion || [0, 0])[1]);
  for (const [id, info] of PERS) {
    if (!info.sentado) continue;
    const c = cineDe(info.primera), p = (c.personajes || []).find((k) => k.id === id) || info.p;
    const pos = posDe(p);
    const otro = (c.personajes || []).find((k) => k.id === p.mira) || (c.personajes || []).find((k) => k.id !== id);
    let dir = otro ? posDe(otro).sub(pos).setY(0).normalize() : V(0, 0, 1);
    if (!dir.lengthSq()) dir = V(0, 0, 1);
    const n = otro ? nLinea(pos, posDe(otro)) : V(0, 0, 1);
    dir.addScaledVector(n, 0.75).normalize();
    const yaw = Math.atan2(-dir.z, dir.x);
    yawFijo.set(id, yaw);
    const tipo = S.asiento, enX = (k) => V(pos.x + dir.x * k, 0, pos.z + dir.z * k);
    let asiento = 0.44, mesa = false;
    if (tipo === "pupitre") { const o = enX(0.47); pupitre(muebles, Mm, matriz(o.x, 0, o.z, { ry: yaw })); mesa = true; }
    else if (tipo === "sillon") {
      // sillón de archivo (cojín a 0,49 m: la cadera se hunde un poco) o el de cajas
      const d = MUEBLES.sillon, oA = enX(-d.cadera);
      if (mueble(muebles, "sillon", matriz(oA.x, 0, oA.z, { ry: yaw }))) asiento = d.asiento;
      else { const o = enX(0.06); sillon(muebles, Mm, matriz(o.x, 0, o.z, { ry: yaw })); asiento = 0.48; }
    }
    else if (tipo === "oficina") { const o = enX(0.04); sillaOficina(muebles, Mm, matriz(o.x, 0, o.z, { ry: yaw })); asiento = 0.475; }
    else { const o = enX(0.02); banqueta(muebles, Mm, matriz(o.x, S.alturaPiso(o.x, o.z), o.z, { ry: yaw })); asiento = 0.66; }
    info.asiento = asiento; info.mesa = mesa;
  }
  muebles.cerrar(escena);

  // Objetos del grafo (lo que la persona escribió): piezas en la mano, sobre la mesa, en el piso o al fondo.
  let objetosG = null;
  try { objetosG = vestirCine(S, escena, escenas, PERS); }
  catch (err) { console.error("[cine] los objetos del grafo fallaron; la escena sigue sin ellos", err); objetosG = null; }

  // Objetos: en la mesa, el escritorio o el pedestal del lugar, visibles desde la primera escena que los nombra.
  let k = 0;
  for (const [id, o] of OBJ) {
    const ya = objetosG && objetosG.reemplazo(id);
    if (ya) { Object.assign(o, ya, { desde: -Infinity }); continue; }
    const r = crearObjeto(id);
    const base = (S.mesa || V(0, 0.75, 0)).clone();
    base.x += k * (r.tam + 0.12) + (objetosG ? objetosG.anchoMesa : 0); k++;
    r.raiz.position.copy(base);
    r.raiz.rotation.y = S.pedestal ? 0.5 : 0.35;
    escena.add(r.raiz);
    Object.assign(o, r, { centro: base.clone().add(V(0, r.alto / 2, 0)) });
  }

  // Luces: principal con sombra (sol por la ventana, softbox o cañón de escenario), hemisferio, relleno desde la cámara,
  // contraluz y el foco del producto (sólo en las escenas con luz «producto»).
  const principal = sombraSuave(new THREE.DirectionalLight(0xffffff, 3), S.focoSombra.r, 1);
  encuadrarSombra(principal, S.sol, S.focoSombra.c, S.focoSombra.r, 30);
  principal.shadow.radius = 4;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 0.8);
  const relleno = new THREE.DirectionalLight(0xffffff, 0.8);
  const contra = new THREE.DirectionalLight(0xffffff, 0.6);
  contra.position.copy(S.sol).multiplyScalar(-1).setY(3).add(V(0, 0, -4));
  const foco = new THREE.SpotLight(0xffffff, 0, 9, 0.32, 0.6, 1.4);
  foco.castShadow = true; foco.shadow.mapSize.set(1024, 1024); foco.shadow.bias = -0.0004;
  const ref = (S.mesa || V(0, 0.9, 0)).clone();
  foco.position.set(ref.x + 0.8, ref.y + 3.2, ref.z + 1.6); foco.target.position.copy(ref);
  foco.visible = false;
  escena.add(principal, principal.target, hemi, relleno, relleno.target, contra, foco, foco.target);
  escena.background = col(S.fondo);
  // Entorno: el HDRI que toque a (lugar, luz) lo pone iluminar(); el pintado por código es el respaldo y se arma sólo si hace falta.
  let envCodigo = null;
  const entornoCodigo = () => envCodigo || (envCodigo = entornoInterior(S.entorno));
  // Cajas de luz del set (estudio) y luminarias del techo (oficina, sólo en «alta»): sólo encienden con el entorno HDRI.
  const cajas = [];
  for (const c of (S.cajas || []).slice(0, AJUSTES_LUZ.cajasCine)) cajas.push({ luz: cajaDeLuz(escena, c), base: c.intensidad, techo: false });
  if (AJUSTES_LUZ.cajasTecho) for (const c of S.cajasTecho || []) cajas.push({ luz: cajaDeLuz(escena, c), base: c.intensidad, techo: true });
  for (const c of cajas) c.luz.visible = false;
  prepararSombras(escena);
  // la piel, la ropa y los ojos no proyectan sobre sí mismos con el sesgo de la sombra: ya lo hace sombras() de actores
  // lut: gradación por luz (iluminar) · foco: distancia a la cara de quien se encuadra, en planos cortos (mover)
  const focoPost = { distancia: 3, apertura: 0.3, rango: 0.3 };
  escena.userData.post = { ao: true, bloom: [0.14, 0.35, 0.95], exposicion: 1, vineta: 0.14, lut: null, foco: null };

  // Velo para fundidos: un cuadro de pantalla completa (negro, o la toma anterior para encadenar).
  const W = plan.ancho, H = plan.alto;
  const rtAnterior = new THREE.WebGLRenderTarget(Math.round(W / 2), Math.round(H / 2), { type: THREE.HalfFloatType });
  const velo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { mapa: { value: rtAnterior.texture }, conMapa: { value: 0 }, opacidad: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D mapa; uniform float conMapa; uniform float opacidad; varying vec2 vUv; void main() { vec3 c = conMapa > 0.5 ? texture2D(mapa, vUv).rgb : vec3(0.0); gl_FragColor = vec4(c, opacidad); }",
    transparent: true, depthTest: false, depthWrite: false,
  }));
  velo.frustumCulled = false; velo.renderOrder = 1e7; velo.visible = false;
  velo.userData.sinAO = velo.userData.sinSombra = true;
  escena.add(velo);

  // ── Estado de cada escena (se calcula una vez por índice) ──
  const tomas = new Map();
  function toma(i) {
    if (tomas.has(i)) return tomas.get(i);
    const x = plan.escenas[i], c = cineDe(x);
    const lista = c.personajes || [];
    const presentes = new Map(lista.map((p) => [p.id, p]));
    const posicion = (id) => { const p = presentes.get(id); return p ? V(p.posicion[0], S.alturaPiso(p.posicion[0], p.posicion[1]), p.posicion[1]) : null; };
    // línea de acción (los dos primeros personajes) y su lado de cámara
    const A0 = lista[0] ? posicion(lista[0].id) : V(), B0 = lista[1] ? posicion(lista[1].id) : null;
    const n = B0 ? nLinea(A0, B0) : V(0, 0, 1);
    const ps = new Map();
    const anterior = escenas.find(({ i: j }) => j === i - 1);
    const cAnt = anterior ? cineDe(anterior.x) : null;
    for (const p of lista) {
      const info = PERS.get(p.id), pos = posicion(p.id);
      const sentado = p.postura === "sentado" && info.sentado;
      const ojos = alturas(info, sentado);
      const antes = cAnt && (cAnt.personajes || []).find((k2) => k2.id === p.id);
      ps.set(p.id, { p, info, pos, sentado, ojos, accionAntes: antes ? antes.accion : null });
    }
    // hacia dónde mira el cuerpo: al otro (abierto hacia la cámara), o al frente si mira a cámara
    for (const [id, s] of ps) {
      const m = s.p.mira, otro = ps.get(m);
      let dir;
      if (otro) dir = otro.pos.clone().sub(s.pos).setY(0).normalize().addScaledVector(n, 0.55);
      else if (OBJ.has(m)) dir = OBJ.get(m).centro.clone().sub(s.pos).setY(0).normalize().addScaledVector(n, 0.4);
      else dir = n.clone();
      dir.normalize();
      s.yaw = yawFijo.has(id) && s.sentado ? yawFijo.get(id) : Math.atan2(-dir.z, dir.x);
      s.dirCara = V(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
      s.ojosV = s.pos.clone().add(V(0, s.ojos.ojos, 0)).addScaledVector(s.dirCara, 0.07);
      s.topeV = s.pos.clone().add(V(0, s.ojos.tope, 0));
    }
    // entrar caminando: desde fuera de cuadro por el lado contrario al otro personaje
    for (const [id, s] of ps) {
      if (s.p.accion !== "entrar_caminando" || s.sentado) continue;
      const otro = [...ps.values()].find((o) => o !== s);
      const lado = otro ? Math.sign(s.pos.x - otro.pos.x) || 1 : 1;
      const desde = s.pos.clone().add(V(lado * 2.4, 0, -2.2));
      const L = desde.distanceTo(s.pos), v = s.info.q.a.vel.caminar * 0.95;
      s.camino = { desde, L, v, T1: Math.max(0, (L - 0.3 * v) / v) };
    }
    const objetivoId = (c.camara || {}).objetivo;
    const T = { i, x, c, ps, n, dur: x.dur, luz: LUCES[c.luz] ? c.luz : null, objetivoId, cam: c.camara || {}, transicion: c.transicion || "corte",
      objetos: (c.objetos || []).map((o) => o.id), anterior: anterior ? anterior.i : null, prev: null };
    T.prev = anterior ? anterior.i : null;
    tomas.set(i, T);
    T.plano = receta(T);
    return T;
  }
  function alturas(info, sentado) {
    const m = info.q.a.cine;
    if (!sentado) return { ojos: m.ojos, tope: m.tope, pecho: m.hombros - 0.12 };
    const cadera = (info.asiento ?? 0.44) + m.muslo;
    return { ojos: cadera + (m.ojos - m.cadera), tope: cadera + (m.tope - m.cadera), pecho: cadera + (m.hombros - m.cadera) - 0.12 };
  }

  // ── Planos: receta base de cada escena (antes del movimiento) ──
  function receta(T) {
    const tipo = T.cam.plano || "medio", ps = T.ps, n = T.n;
    const lista = [...ps.values()];
    let A = ps.get(T.objetivoId) || null;
    const obj = !A && OBJ.has(T.objetivoId) ? OBJ.get(T.objetivoId) : null;
    if (!A && !obj) A = lista.find((s) => s.p.habla) || lista[0] || null;
    let B = A ? (ps.get(A.p.mira) || lista.find((s) => s !== A) || null) : null;
    if (B === A) B = null;
    const fovs = FOV_LIBRE ? { general: vertical ? 50 : 44, dos_personajes: vertical ? 44 : 38, medio: vertical ? 40 : 33, primer_plano: vertical ? 34 : 26, sobre_hombro: vertical ? 30 : 32, cenital: vertical ? 52 : 46 } : {};
    const fov = fovs[tipo] || FOV0;
    const T2 = tanF(fov);
    const R = { tipo, fov, A, B, obj };
    if (!A && !obj) { R.psi = 0; R.theta = -0.1; R.P = V(0, 1.6, 0); R.sx = 0.5; R.sy = 0.3; R.d = 5; return R; }
    // dirección de A hacia B en el piso
    const dAB = A && B ? B.pos.clone().sub(A.pos).setY(0).normalize() : V(1, 0, 0);
    if (obj && tipo !== "general" && tipo !== "dos_personajes") {
      // el objeto: de frente, un poco desde arriba
      const tam = obj.tam, Hv = tipo === "primer_plano" ? Math.max(0.32, tam * 2.6) : Math.max(0.7, tam * 4.5);
      const dir = n.clone().add(V(0.25, 0, 0)).normalize();
      R.psi = yawDe(dir.clone().negate()); R.theta = -0.2;
      R.P = obj.centro.clone(); R.sx = 0.5; R.sy = vertical ? 0.4 : 0.42; R.d = Hv / (2 * T2);
      R.orbitaC = obj.centro.clone();
      return R;
    }
    if (tipo === "sobre_hombro" && A && B && A.p.mira !== "camara") {
      const C = B.ojosV.clone().addScaledVector(dAB, vertical ? 0.7 : 0.95).addScaledVector(n, vertical ? 0.32 : 0.5);
      C.y = mez(B.ojosV.y, A.ojosV.y, 0.3) + 0.06;
      // B (el hombro de primer término) a un lado del cuadro y A del otro
      const derecha = V().crossVectors(A.ojosV.clone().sub(C), V(0, 1, 0)).normalize();
      const bDer = Math.sign(B.ojosV.clone().sub(C).dot(derecha)) || 1;
      R.C = C; R.P = A.ojosV.clone(); R.sx = 0.5 - bDer * (vertical ? 0.1 : 0.15); R.sy = vertical ? 0.3 : 0.32;
      return R;
    }
    if (tipo === "medio" || tipo === "primer_plano" || ((tipo === "sobre_hombro") && A)) {
      const cu = tipo === "primer_plano";
      let dir;
      if (B) dir = dAB.clone().multiplyScalar(cu ? 0.8 : 0.74).addScaledVector(n, cu ? 0.6 : 0.68).normalize();
      else dir = n.clone().applyAxisAngle(V(0, 1, 0), (A.info.q.sem % 2 ? 1 : -1) * 0.22);
      R.psi = yawDe(dir.clone().negate()); R.theta = cu ? -0.015 : -0.04;
      const Hv = vertical ? (cu ? 0.82 : 1.5) : (cu ? 0.6 : 1.15);
      R.d = Hv / (2 * T2);
      ejes(R.psi, R.theta);
      const mira = B ? Math.sign(B.pos.clone().sub(A.pos).dot(_r)) : 0;
      R.P = A.ojosV.clone(); R.sx = vertical ? 0.5 : 0.5 - mira * (cu ? 0.08 : 0.1); R.sy = cu ? (vertical ? 0.34 : 0.33) : (vertical ? 0.28 : 0.28);
      R.orbitaC = A.ojosV.clone();
      return R;
    }
    // dos personajes, general y cenital: todos los presentes (y el objeto)
    const pts = lista.map((s) => s.pos);
    if (obj) pts.push(obj.centro);
    const centro = pts.reduce((a, b) => a.add(b), V()).multiplyScalar(1 / Math.max(1, pts.length));
    const favor = A && B ? A.pos.clone().sub(B.pos).setY(0).normalize() : V();
    const oblicuo = vertical && tipo === "dos_personajes";
    let dir = oblicuo ? n.clone().multiplyScalar(0.5).addScaledVector(favor, -0.87).normalize() : n.clone().addScaledVector(favor, vertical ? -0.3 : -0.18).normalize();
    if (tipo === "cenital") {
      R.psi = yawDe(n.clone().negate()); R.theta = -1.12;
      const span = Math.max(2.2, ...pts.map((p) => p.distanceTo(centro) * 2 + 0.9));
      R.P = centro.clone().setY(0.9); R.sx = 0.5; R.sy = 0.4; R.d = span / (2 * T2 * Math.min(1, ASP));
      return R;
    }
    const general = tipo === "general";
    R.psi = yawDe(dir.clone().negate()); R.theta = general ? -0.13 : -0.06;
    ejes(R.psi, R.theta);
    const extra = general ? S.extraGeneral || [] : [];
    pts.push(...extra);
    const topes = lista.map((s) => s.topeV.y), tope = Math.max(...topes, obj ? obj.centro.y + 0.3 : 0, ...extra.map((p) => p.y));
    const bajo = general ? Math.min(...lista.map((s) => s.pos.y)) : Math.min(...lista.map((s) => s.ojosV.y)) - (vertical ? 0.8 : 0.55);
    const syT = general ? 0.15 : 0.16, syB = general ? 0.72 : 0.68;
    const dy = (tope - bajo) / ((syB - syT) * 2 * T2);
    const xs = pts.map((p) => p.dot(_r)), anchoX = Math.max(...xs) - Math.min(...xs) + (general ? (vertical ? 1.0 : 2.4) : oblicuo ? 0.55 : 1.0);
    const dx = anchoX / (2 * T2 * ASP * (general ? (vertical ? 1.0 : 0.9) : oblicuo ? 0.9 : 0.8));
    R.d = Math.max(dy, dx, general ? S.generalMin || 4.5 : 2.6);
    // datos.cine.overlay.lado: la columna de viñetas va en ese tercio, así que el grupo se corre un poco al otro lado
    R.P = centro.clone().setY(tope); R.sx = 0.5 + ({ izq: 0.07, der: -0.07 }[(T.c.overlay || {}).lado] || 0); R.sy = syT;
    R.orbitaC = centro.clone().setY((tope + bajo) / 2);
    return R;
  }

  // Cámara de la escena i en su tiempo t: movimiento suavizado + transición de entrada.
  function camaraEn(T, t, out) {
    const R = T.plano, mov = T.cam.movimiento || "fijo", u = suave5(t / Math.max(0.5, T.dur));
    let fov = R.fov, psi = R.psi, theta = R.theta, d = R.d, C;
    const signo = T.i % 2 ? 1 : -1;
    if (R.C) {
      // sobre el hombro: cámara fija detrás del otro; el movimiento la acerca, la aleja o la desplaza
      C = R.C.clone();
      const haciaA = R.P.clone().sub(C);
      if (mov === "acercarse_lento") C.addScaledVector(haciaA, mez(-0.04, 0.1, u));
      if (mov === "alejarse") C.addScaledVector(haciaA, mez(0.06, -0.1, u));
      if (mov === "grua") C.y += mez(-0.15, 0.25, u);
      if (mov === "orbita") C.addScaledVector(V().crossVectors(haciaA, V(0, 1, 0)).normalize(), mez(-0.2, 0.2, u) * signo);
      const a = apuntar(C, R.P, R.sx, R.sy, fov);
      psi = a.psi; theta = a.theta;
      if (mov === "paneo_izq") psi += mez(-0.05, 0.05, u);
      if (mov === "paneo_der") psi -= mez(-0.05, 0.05, u);
    } else {
      if (mov === "acercarse_lento") d *= mez(1.1, 0.9, u);
      if (mov === "alejarse") d *= mez(0.9, 1.14, u);
      if (mov === "orbita") psi += mez(-0.22, 0.22, u) * signo;
      if (mov === "grua") { theta += mez(0.1, -0.2, u); d *= mez(1.04, 0.96, u); }
      // transiciones que mueven la cámara
      const z = T.transicion === "zoom" ? 1 - salida(t / 0.6) : 0;
      if (FOV_LIBRE) fov *= 1 + 0.7 * z; else d *= 1 + 0.7 * z;
      C = colocar(psi, theta, R.P, R.sx, R.sy, d, fov);
      if (mov === "paneo_izq" || mov === "paneo_der") {
        // paneo: la cámara se queda donde estaba a mitad de la toma y gira
        C = colocar(psi, theta, R.P, R.sx, R.sy, d, fov);
        psi += (mov === "paneo_izq" ? 1 : -1) * mez(-0.07, 0.07, u);
      }
    }
    if (T.transicion === "barrido") psi += signo * 0.6 * (1 - salida(t / 0.4));
    // regla de los 180°: la cámara no pasa al otro lado de la línea entre los personajes
    if (R.A && R.B) {
      const lado = C.clone().sub(R.A.pos).dot(T.n);
      if (lado < 0.3) C.addScaledVector(T.n, 0.3 - lado);
    }
    out.C = C; out.psi = psi; out.theta = theta; out.fov = fov;
    return out;
  }
  function ponerCamara(cm) {
    camara.position.copy(cm.C);
    _E.set(cm.theta, cm.psi, 0, "YXZ");
    camara.quaternion.setFromEuler(_E);
    if (FOV_LIBRE && Math.abs(camara.fov - cm.fov) > 1e-6) { camara.fov = cm.fov; camara.updateProjectionMatrix(); }
    camara.updateMatrixWorld();
  }
  // Cámara por texto (camara-3d.js): datos.pista_camara de la escena manda sobre plano y movimiento de datos.cine.camara
  // (que quedan como base). Los objetivos son los personajes de la toma (por id o rol), sus partes, los objetos y el cuarto.
  const objetivosCine = (T) => (o) => {
    const ps = [...T.ps.values()], w = String(o.palabra || "").toLowerCase();
    if (o.tipo === "objeto") {
      if (o.parte) return null;
      const g = objetosG && objetosG.objetivo(w, T);
      if (g) return g;
      const ob = [...OBJ.values()].find((x) => x.id === w) || T.plano.obj;
      return ob ? { pos: ob.centro, tam: Math.max(0.3, (ob.tam || 0.2) * 3), frente: [T.n.x, T.n.z] } : null;
    }
    if (o.tipo === "lugar") return S.cuarto ? { pos: [(S.cuarto.x0 + S.cuarto.x1) / 2, S.cuarto.alto * 0.45, S.cuarto.z0], tam: 6, frente: [0, 1] } : null;
    const nombrado = o.tipo === "actor" && w ? ps.find((s) => s.p.id === w || s.p.id.startsWith(w) || w.startsWith(s.p.id)) : null;
    const s = nombrado || T.plano.A || ps.find((k) => k.p.habla) || ps[0];
    if (!s) return null;
    const fr = [s.dirCara.x, s.dirCara.z];
    switch (o.parte) {
      case "cara": return { pos: s.ojosV, tam: 1.7, frente: fr };
      case "manos": return { pos: s.pos.clone().add(V(0, s.ojos.pecho - 0.25, 0)).addScaledVector(s.dirCara, 0.3), tam: 1.7, frente: fr };
      case "pies": return { pos: s.pos.clone().add(V(0, 0.1, 0)), tam: 1.7, frente: fr };
      default: return { pos: s.pos.clone().add(V(0, s.ojos.tope * 0.55, 0)), tam: s.ojos.tope, frente: fr };
    }
  };
  // La cámara de la toma Ti en su tiempo ti: la de la pista si la trae; si no, la de siempre (camaraEn + ponerCamara).
  function camaraDeToma(Ti, ti, out) {
    const c = conductorDe(plan, Ti.x, () => ({ camara, objetivos: objetivosCine(Ti), base: BASE_CAMARA[Ti.cam.plano] || BASE_CAMARA.medio, fovBase: FOV0, suelo: 0,
      limites: S.cuarto ? { min: [S.cuarto.x0 + 0.15, 0.2, S.cuarto.z0 + 0.15], max: [S.cuarto.x1 - 0.15, S.cuarto.alto - 0.1, S.cuarto.z1 + 6] } : null }));
    if (c) {
      out.info = c.mover(Ti.x.inicio + ti - c.reloj.inicio);
      out.C = camara.position.clone(); out.fov = camara.fov; out.pista = true;
      return out;
    }
    camaraEn(Ti, ti, out);
    out.pista = false;
    if (!FOV_LIBRE && camara.fov !== FOV0) { camara.fov = FOV0; camara.updateProjectionMatrix(); }
    ponerCamara(out);
    return out;
  }

  // Esconde muebles y público que tapan a los personajes o quedan pegados a la cámara.
  const _seg = V(), _x = V(), _h = new THREE.Matrix4().makeScale(0, 0, 0);
  function despejar(C, metas) {
    for (const k of S.instancias) {
      let cambio = false;
      k.userData.esferas.forEach((c, j) => {
        let tapa = c.distanceTo(C) < k.userData.radio + 0.45;
        for (const m of metas) {
          if (tapa) break;
          _seg.copy(m).sub(C); const L = _seg.length(); _seg.multiplyScalar(1 / L);
          const s = lim(_x.copy(c).sub(C).dot(_seg), 0, L);
          if (s < L - 0.6 && _x.copy(C).addScaledVector(_seg, s).distanceTo(c) < k.userData.radio + 0.12) tapa = true;
        }
        const quiere = tapa ? _h : k.userData.base[j];
        k.setMatrixAt(j, quiere); cambio = true;
      });
      if (cambio) k.instanceMatrix.needsUpdate = true;
    }
    for (const o of S.ocultables) {
      let tapa = o.centro.distanceTo(C) < o.radio + 0.45;
      for (const m of metas) {
        if (tapa) break;
        _seg.copy(m).sub(C); const L = _seg.length(); _seg.multiplyScalar(1 / L);
        const s = lim(_x.copy(o.centro).sub(C).dot(_seg), 0, L);
        if (s < L - 0.5 && _x.copy(C).addScaledVector(_seg, s).distanceTo(o.centro) < o.radio) tapa = true;
      }
      o.malla.visible = !tapa;
    }
  }

  // ── mover: una escena en su tiempo local ──
  const cam = {}, camAnt = {}, _mira = V(), _obj = V();
  let ultimaLuz = null;
  function iluminar(T) {
    const id = luzDeCine(lugar, T.luz);
    if (ultimaLuz === id) return;
    ultimaLuz = id;
    const L = LUCES[id];
    // con el HDRI de (lugar, luz) valen los niveles L.hdr; si el archivo falta, los de siempre con el entorno por código
    const h = entorno(hdriDeCine(lugar, id)), N = h ? L.hdr : { k: L.k[1], h: L.h[2], f: L.f, r: L.r[1], env: L.env, caja: 0 };
    principal.color.set(L.k[0]); principal.intensity = N.k * (lugar === "auditorio" ? 1.25 : 1);
    hemi.color.set(L.h[0]); hemi.groundColor.set(L.h[1]); hemi.intensity = N.h * (lugar === "auditorio" ? 0.55 : 1);
    relleno.intensity = N.f; contra.color.set(L.r[0]); contra.intensity = N.r;
    // la luz principal del HDRI (ventana, softbox, escenario) gira hasta venir de donde viene la luz con sombra de la sala
    if (h) ponerEntorno(escena, h, N.env * (lugar === "auditorio" ? 0.7 : 1), Math.atan2(S.sol.z, S.sol.x));
    else { escena.environment = entornoCodigo(); escena.environmentIntensity = N.env; escena.environmentRotation.set(0, 0, 0); }
    for (const c of cajas) { c.luz.visible = !!h && N.caja > 0; c.luz.intensity = c.base * N.caja; }
    for (const p of S.practicas) p.luz.intensity = p.base * (L.prac || 1);
    foco.visible = !!L.foco && OBJ.size > 0; foco.intensity = L.foco || 0;
    Object.assign(escena.userData.post, { bloom: L.bloom, exposicion: L.expo, vineta: L.vin, lut: LUT_DE_LUZ[id] || null });
  }
  function actuarTodos(T, t) {
    const tg = T.x.inicio + t;
    for (const [id, info] of PERS) info.q.raiz.visible = T.ps.has(id);
    for (const [id, s] of T.ps) {
      const q = s.info.q, a = q.a;
      // posición y giro (al entrar caminando, por el camino y girando al llegar)
      let pos = s.pos, yaw = s.yaw, marcha = 0, paso = 0;
      if (s.camino) {
        const { desde, L, v, T1 } = s.camino;
        let sd, vel;
        if (t < T1) { sd = v * t; vel = 1; } else if (t < T1 + 0.6) { const r2 = T1 + 0.6 - t; sd = L - (v / 1.2) * r2 * r2; vel = r2 / 0.6; } else { sd = L; vel = 0; }
        pos = desde.clone().lerp(s.pos, lim(sd / L));
        paso = sd; marcha = vel;
        const yawCamino = Math.atan2(-(s.pos.z - desde.z), s.pos.x - desde.x);
        const gira = suave((t - T1 - 0.2) / 0.7);
        let dY = yaw - yawCamino; dY = Math.atan2(Math.sin(dY), Math.cos(dY));
        yaw = yawCamino + dY * gira;
      }
      q.raiz.position.copy(pos);
      q.raiz.rotation.set(0, yaw, 0);
      q.raiz.updateMatrixWorld(true);
      if (!a.actuar) { a.animar(s.p.accion === "entrar_caminando" && marcha > 0 ? "caminar" : "esperar", t); continue; }
      // a quién mira
      const m = s.p.mira, otro = T.ps.get(m);
      let mira = null;
      if (otro) mira = _mira.copy(otro.ojosV);
      else if (m === "camara") mira = _mira.copy(cam.C || camara.position);   // la cámara de ESTE cuadro (mover la calcula antes de actuar)
      else if (OBJ.has(m)) mira = _mira.copy(OBJ.get(m).centro);
      // al hablar, mira de vez en cuando a la cámara o al objeto; al pensar, a un lado y arriba
      if (s.p.accion === "pensar" && mira) mira = _mira.add(V(0, 0.35, 0)).addScaledVector(T.n, 0.4);
      // a qué señala o presenta: el objeto, la pizarra o la pantalla; si no, la persona que mira
      let objetivo = null;
      if (s.p.accion === "senalar" || s.p.accion === "presentar") {
        const ob = T.objetos.find((o) => OBJ.has(o));
        if (ob) objetivo = _obj.copy(OBJ.get(ob).centro);
        else if (s.p.accion === "senalar" && S.pizarra) objetivo = _obj.copy(S.pizarra);
        else if (S.pantalla) objetivo = _obj.copy(S.pantalla);
        else if (otro) objetivo = _obj.copy(otro.ojosV).add(V(0, -0.3, 0));
      }
      // la mano que señala: la del lado del objetivo
      let mano = 0;
      if (objetivo) { const loc = q.raiz.worldToLocal(objetivo.clone()); mano = loc.z >= 0 ? 0 : 1; }
      const voz = vozEn(T.c.dialogo, id, t);
      const boca = bocaEn((T.c.visemas || {})[id], t);
      const mismo = s.accionAntes === s.p.accion;
      a.actuar({ accion: s.p.accion, accionAntes: s.accionAntes || "escuchar", postura: s.sentado ? "sentado" : "de_pie", t, tg, semilla: q.sem, emocion: s.p.emocion,
        mira, objetivo, mano, boca, voz, asiento: s.info.asiento, mesa: s.info.mesa, paso, marcha, entra: mismo ? 1 : suave(t / 0.45) });
    }
  }
  function mover(t, eE, iE) {
    let i = iE;
    if (i == null) i = plan.escenas.indexOf(eE);
    if (i < 0 || !plan.escenas[i] || plan.escenas[i].tres !== "cine") i = escenas[0].i;
    if (!fuentesListas && document.fonts && document.fonts.check(`700 40px ${FUENTE}`)) { fuentesListas = true; S.redibujar.forEach((f) => f()); }
    repintarRotulos();
    const T = toma(i);
    iluminar(T);
    for (const [id, o] of OBJ) o.raiz.visible = T.x.inicio >= o.desde - 1e-6;
    for (const [, o] of OBJ) if (S.pedestal) o.raiz.rotation.y = 0.5 + (T.luz === "producto" ? t * 0.35 : 0);
    camaraDeToma(T, t, cam);      // antes de actuar: quien mira a cámara mira a la de este cuadro, no a la del cuadro anterior
    actuarTodos(T, t);
    if (objetosG) objetosG.mover(t, T);
    if (!cam.pista) ponerCamara(cam);
    // relleno desde la cámara hacia el sujeto
    relleno.position.copy(cam.C).add(V(0, 0.4, 0));
    relleno.target.position.copy(T.plano.P || cam.C); relleno.target.updateMatrixWorld();
    // techo y lámparas fuera en el cenital (la cámara queda por encima)
    const metas = [...T.ps.values()].map((s) => s.ojosV);
    if (T.plano.obj) metas.push(T.plano.obj.centro);
    despejar(cam.C, metas);
    for (const k2 of S.techo) k2.visible = !S.cuarto || cam.C.y < S.cuarto.alto - 0.05;
    // Profundidad de campo: en planos cortos y medios, el foco va a la cara de quien se encuadra (o al objeto);
    // en los abiertos (general, dos personajes, cenital) todo sale nítido.
    const R = T.plano, ap = R.obj && R.orbitaC ? 0.42 : R.tipo === "medio" && !AJUSTES_LUZ.focoMedio ? 0 : APERTURA[R.tipo];
    if (ap && R.P && (R.A || R.obj) && R.tipo !== "general" && R.tipo !== "dos_personajes" && R.tipo !== "cenital") {
      focoPost.distancia = cam.C.distanceTo(R.P); focoPost.apertura = ap; focoPost.rango = Math.max(0.22, focoPost.distancia * 0.1);
      escena.userData.post.foco = focoPost;
    } else escena.userData.post.foco = null;
    if (cam.pista) escena.userData.post.foco = cam.info && cam.info.foco ? Object.assign(focoPost, { distancia: cam.info.distancia, apertura: cam.info.foco.apertura, rango: Math.max(0.22, cam.info.distancia * 0.1) }) : null;
    // fundidos
    velo.visible = false;
    escena.userData.post.ao = true;
    if (T.transicion === "fundido_negro" && t < 1.1) { velo.visible = true; velo.material.uniforms.conMapa.value = 0; velo.material.uniforms.opacidad.value = 1 - suave(t / 1.1); }
    if (T.transicion === "fundido" && t < 0.6 && T.prev != null) {
      // encadenado: la última imagen de la toma anterior (con la pose de ahora) se desvanece sobre la nueva
      const Tp = toma(T.prev);
      camaraDeToma(Tp, Tp.dur, camAnt);
      renderer.setRenderTarget(rtAnterior);
      renderer.render(escena, camara);
      renderer.setRenderTarget(null);
      camaraDeToma(T, t, cam);
      velo.visible = true; velo.material.uniforms.conMapa.value = 1; velo.material.uniforms.opacidad.value = 1 - suave(t / 0.6);
      escena.userData.post.ao = false;
    }
  }
  // Se prueba en dos instantes al armar (como armarEscena): si algo falla, que falle aquí y no a mitad del render.
  mover(0, escenas[0].x, escenas[0].i);
  mover(Math.min(1.3, escenas[0].x.dur * 0.5), escenas[0].x, escenas[0].i);
  return { escena, mover };
}

// Lugar exterior: lo arma acciones-3d.js con el personaje que habla primero haciendo su gesto más cercano.
const A_ESCENA = { saludar: "saludar", celebrar: "bailar", entrar_caminando: "caminar", hablar: "esperar", explicar: "esperar", senalar: "esperar",
  levantar_mano: "saludar", asentir: "esperar", pensar: "esperar", presentar: "esperar", escuchar: "esperar" };
const MOMENTO = { calida: "tarde", dramatica: "tarde", aula_dia: "dia", oficina: "dia", estudio_suave: "dia", producto: "dia" };
const CAMARA_ESCENA = { general: "general", medio: "lateral", primer_plano: "cerca", sobre_hombro: "lateral", dos_personajes: "lateral", cenital: "cenital" };
function exteriorCine(e) {
  const c = cineDe(e), p = (c.personajes || []).find((k) => k.habla) || (c.personajes || [])[0] || { actor: "persona", accion: "esperar", apariencia: {} };
  const ap = p.apariencia || {};
  const eE = { ...e, datos: { ...(e.datos || {}), escena: { actor: p.actor === "nino" ? "nino" : "persona", accion: A_ESCENA[p.accion] || "esperar", lugar: c.lugar, momento: MOMENTO[c.luz] || "dia",
    camara: CAMARA_ESCENA[(c.camara || {}).plano] || "lateral", color: ap.ropa || null, color2: null, apariencia: { piel: ap.piel, pelo: ap.pelo, acento: ap.acento, id: p.id } } } };
  const v = armarEscena(eE);
  return { escena: v.escena, mover: (t) => v.mover(t) };
}
