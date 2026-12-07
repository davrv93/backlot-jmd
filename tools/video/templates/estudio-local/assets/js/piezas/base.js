/* Piezas 3D procedurales: la base común de todas las familias.
 *
 *   M(tipo, color, extra)   material PBR compartido (caché por tipo + color + extra)
 *   G.caja / G.cil / G.esf / G.torno / G.tubo / G.extru …   geometrías base en caché (nunca se mutan)
 *   new Armado()            junta las partes: b.pon(material, geo, x, y, z, { rx, ry, rz, s })
 *                           b.en(x, y, z, o, () => …) anida un marco; b.fin() fusiona por material
 *
 * Convenciones: metros, origen en el centro de la base (y = 0 es el piso), +Z adelante.
 * Determinismo: nada de Math.random, Date ni performance.now(); el azar sale de rng(semilla).
 * Este archivo no toca nucleo-3d.js ni texturas-3d.js: sólo importa rng.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { rng } from "../nucleo-3d.js";

export { THREE, rng };
export const PI = Math.PI, TAU = Math.PI * 2;
export const V2 = (x, y) => new THREE.Vector2(x, y);
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, k) => a + (b - a) * k;
export const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Hash de texto → entero (semilla por id).
export function hashTexto(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ── Texturas pequeñas pintadas en canvas (una vez por página) ─────────────
function h2(i, j, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function ruido(x, y, px, py, s) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(((i % px) + px) % px, ((j % py) + py) % py, s), b = h2((((i + 1) % px) + px) % px, ((j % py) + py) % py, s);
  const c = h2(((i % px) + px) % px, (((j + 1) % py) + py) % py, s), d = h2((((i + 1) % px) + px) % px, (((j + 1) % py) + py) % py, s);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
const TEX = {};
function lienzo(clave, N, pixel) {
  if (TEX[clave]) return TEX[clave];
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d"), img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = pixel(i / N, j / N), k = (j * N + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = lim(v, 0, 1) * 255;
    img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  TEX[clave] = t;
  return t;
}
const TEXTURAS = {
  // vetas de madera a lo largo de v (multiplicativas, media ≈ 0,85)
  veta: () => lienzo("veta", 256, (u, v) => {
    const n = ruido(u * 6, v * 2, 6, 2, 3) * 0.6 + ruido(u * 24, v * 4, 24, 4, 5) * 0.4;
    const anillo = 0.5 + 0.5 * Math.sin((u * 18 + n * 2.2) * TAU);
    return 0.8 + 0.13 * anillo * anillo + 0.07 * ruido(u * 64, v * 3, 64, 3, 9);
  }),
  // grano fino (barro, piedra, pan)
  grano: () => lienzo("grano", 128, (u, v) => 0.8 + 0.12 * ruido(u * 16, v * 16, 16, 16, 7) + 0.08 * ruido(u * 64, v * 64, 64, 64, 8)),
  // tejido (tela, lona, canasta fina)
  tejido: () => lienzo("tejido", 128, (u, v) => {
    const a = Math.abs(Math.sin(u * 64 * PI)), b = Math.abs(Math.sin(v * 64 * PI));
    return 0.82 + 0.1 * ((Math.floor(u * 64) + Math.floor(v * 64)) % 2 ? a : b) + 0.06 * ruido(u * 32, v * 32, 32, 32, 2);
  }),
  // mimbre (canastas): trenzado grueso
  mimbre: () => lienzo("mimbre", 128, (u, v) => {
    const fu = (u * 12) % 1, fv = (v * 8) % 1, par = (Math.floor(u * 12) + Math.floor(v * 8)) % 2;
    const g = par ? Math.sin(fv * PI) : Math.sin(fu * PI);
    return 0.55 + 0.4 * g + 0.05 * ruido(u * 40, v * 40, 40, 40, 4);
  }),
};

// ── Materiales PBR (compartidos) ──────────────────────────────────────────
// r = rugosidad, m = metal, cc = barniz (MeshPhysical), tex = textura multiplicativa, rep = repeticiones.
const TIPOS = {
  madera: { r: 0.62, m: 0, tex: "veta" },
  madera_pulida: { r: 0.32, m: 0, tex: "veta", cc: 0.4 },
  metal: { r: 0.32, m: 1 },
  cromo: { r: 0.1, m: 1 },
  hierro: { r: 0.62, m: 0.8 },
  oro: { r: 0.22, m: 1 },
  pintura: { r: 0.32, m: 0.15, cc: 1 },
  plastico: { r: 0.38, m: 0 },
  mate: { r: 0.75, m: 0 },
  goma: { r: 0.88, m: 0 },
  ceramica: { r: 0.2, m: 0, cc: 0.7 },
  barro: { r: 0.88, m: 0, tex: "grano" },
  piedra: { r: 0.93, m: 0, tex: "grano" },
  tela: { r: 0.96, m: 0, tex: "tejido", rep: 3 },
  cuero: { r: 0.55, m: 0 },
  papel: { r: 0.82, m: 0 },
  fruta: { r: 0.42, m: 0, cc: 0.35 },
  hoja: { r: 0.62, m: 0, doble: true },
  pelaje: { r: 0.97, m: 0 },
  comida: { r: 0.72, m: 0, tex: "grano" },
  cera: { r: 0.5, m: 0 },
  mimbre: { r: 0.85, m: 0, tex: "mimbre", rep: 2 },
  vidrio: { r: 0.04, m: 0.1, transp: 0.32 },
  agua: { r: 0.06, m: 0, transp: 0.7 },
  luz: { r: 0.6, m: 0, emisivo: 2.2 },
  pantalla: { r: 0.15, m: 0, emisivo: 0.35 },
};
export const TIPOS_MATERIAL = Object.keys(TIPOS);
const MATS = new Map();
/** Material compartido. tipo: uno de TIPOS_MATERIAL; color: hex; extra: { r, m, emisivo, transp, doble } */
export function M(tipo, color = "#cccccc", extra = null) {
  const clave = tipo + "|" + color + (extra ? "|" + JSON.stringify(extra) : "");
  let m = MATS.get(clave);
  if (m) return m;
  const d = { ...(TIPOS[tipo] || TIPOS.plastico), ...(extra || {}) };
  const o = { color: new THREE.Color(color), roughness: d.r, metalness: d.m };
  if (d.tex) { o.map = TEXTURAS[d.tex]().clone(); o.map.repeat.set(d.rep || 1, d.rep || 1); o.map.needsUpdate = true; }
  if (d.emisivo) { o.emissive = new THREE.Color(color); o.emissiveIntensity = d.emisivo; }
  if (d.transp != null) { o.transparent = true; o.opacity = d.transp; o.depthWrite = false; }
  if (d.doble) o.side = THREE.DoubleSide;
  m = d.cc ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: d.cc, clearcoatRoughness: 0.08 }) : new THREE.MeshStandardMaterial(o);
  m.name = "pieza:" + clave;
  m.userData.tipoPieza = tipo;
  MATS.set(clave, m);
  return m;
}

// ── Geometrías base (en caché; Armado.pon las clona) ──────────────────────
const GC = new Map();
function preparar(g) {
  for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) {
    const n = g.attributes.position.count, idx = new (n > 65535 ? Uint32Array : Uint16Array)(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  g.clearGroups();
  g.morphAttributes = {};
  return g;
}
function cache(clave, f) {
  let g = GC.get(clave);
  if (!g) { g = preparar(f()); GC.set(clave, g); }
  return g;
}
const k = (...a) => a.map((x) => (typeof x === "number" ? +x.toFixed(4) : JSON.stringify(x))).join(",");

export const G = {
  /** Caja centrada; r > 0 = esquinas redondeadas */
  caja: (w, h, d, r = 0) => cache("caja" + k(w, h, d, r), () => (r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * 0.49)) : new THREE.BoxGeometry(w, h, d))),
  /** Cilindro vertical centrado (radio arriba, radio abajo, alto) */
  cil: (rt, rb, h, s = 16, abierto = false) => cache("cil" + k(rt, rb, h, s, abierto), () => new THREE.CylinderGeometry(rt, rb, h, s, 1, abierto)),
  esf: (r, w = 16, h = 12) => cache("esf" + k(r, w, h), () => new THREE.SphereGeometry(r, w, h)),
  /** Media esfera hacia arriba (base en y = 0) */
  semi: (r, w = 16, h = 8) => cache("semi" + k(r, w, h), () => new THREE.SphereGeometry(r, w, h, 0, TAU, 0, PI / 2)),
  cono: (r, h, s = 16) => cache("cono" + k(r, h, s), () => new THREE.ConeGeometry(r, h, s)),
  toro: (R, r, rs = 8, ts = 24, arco = TAU) => cache("toro" + k(R, r, rs, ts, arco), () => new THREE.TorusGeometry(R, r, rs, ts, arco)),
  /** Torno alrededor de Y: pts = [[radio, y], …] de abajo hacia arriba */
  torno: (pts, s = 24) => cache("torno" + k(pts, s), () => new THREE.LatheGeometry(pts.map(([r, y]) => V2(Math.max(r, 0), y)), s)),
  /** Tubo por puntos [[x, y, z], …] (curva Catmull-Rom) */
  tubo: (pts, r, s = 24, rs = 6, cerrado = false) => cache("tubo" + k(pts, r, s, rs, cerrado), () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p)), cerrado, "catmullrom", 0.5), s, r, rs, cerrado)),
  /** Tubo recto entre dos puntos (cilindro orientado) */
  barra: (a, b, r, s = 8) => cache("barra" + k(a, b, r, s), () => {
    const A = V3(...a), B = V3(...b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, L, s, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q);
    g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return g;
  }),
  /** Extrusión de un contorno 2D (x, y) a lo largo de Z, centrada en z; agujeros = [[[x, y]…]] */
  extru: (pts, prof, bisel = 0, agujeros = null, curva = 4) => cache("extru" + k(pts, prof, bisel, agujeros, curva), () => {
    const sh = new THREE.Shape(pts.map(([x, y]) => V2(x, y)));
    if (agujeros) for (const a of agujeros) sh.holes.push(new THREE.Path(a.map(([x, y]) => V2(x, y))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: prof, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 2, curveSegments: curva });
    g.translate(0, 0, -prof / 2);
    return g;
  }),
  plano: (w, h) => cache("plano" + k(w, h), () => new THREE.PlaneGeometry(w, h)),
  disco: (r, s = 24) => cache("disco" + k(r, s), () => new THREE.CircleGeometry(r, s).rotateX(-PI / 2)),
  anillo: (ri, re, s = 24) => cache("anillo" + k(ri, re, s), () => new THREE.RingGeometry(ri, re, s).rotateX(-PI / 2)),
  /** Bulto irregular (copa de árbol, roca, nube): icosaedro deformado con ruido determinista */
  bulto: (r, semilla = 1, rugo = 0.25, detalle = 1, plano = false) => cache("bulto" + k(r, semilla, rugo, detalle, plano), () => {
    let g = new THREE.IcosahedronGeometry(r, detalle);
    g = g.index ? g : soldar(g);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = v.clone().normalize();
      const f = 1 + rugo * (ruido((n.x + 2) * 2.1, (n.y + 2) * 2.1 + n.z * 1.3, 64, 64, semilla) - 0.5) * 2;
      v.multiplyScalar(f);
      if (plano && v.y < -r * 0.3) v.y = -r * 0.3 + (v.y + r * 0.3) * 0.25;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }),
  /** Geometría propia ya hecha (se guarda con la clave dada) */
  propia: (clave, f) => cache("propia:" + clave, f),
};
// El icosaedro de three no viene indexado: se sueldan los vértices para que el ruido no lo abra.
function soldar(g) {
  const p = g.attributes.position, mapa = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) {
    const kk = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let j = mapa.get(kk);
    if (j == null) { j = pos.length / 3; mapa.set(kk, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(j);
  }
  const n = new THREE.BufferGeometry();
  n.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  n.setIndex(idx);
  n.computeVertexNormals();
  return n;
}

// ── Armado: junta partes y las fusiona por material ───────────────────────
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function local(x, y, z, o) {
  _e.set(o?.rx || 0, o?.ry || 0, o?.rz || 0, o?.orden || "XYZ");
  _q.setFromEuler(_e);
  const s = o?.s;
  if (s == null) _s.set(1, 1, 1);
  else if (Array.isArray(s)) _s.set(s[0], s[1], s[2]);
  else _s.set(s, s, s);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
}
export class Armado {
  constructor() {
    this.capas = new Map();       // material → [geometrías]
    this.pila = [new THREE.Matrix4()];
    this.agarre = null;           // { pos, eje } donde la mano lo toma
    this.superficie = null;       // { y, ancho, fondo } donde se apoyan otras piezas (mesa, estante)
    this.luz = null;              // { color, intensidad, distancia, pos }
    this.extra = {};
  }
  get marco() { return this.pila[this.pila.length - 1]; }
  /** Agrega una parte: material, geometría (de G), posición y { rx, ry, rz, s, orden } */
  pon(material, geo, x = 0, y = 0, z = 0, o = null) {
    const m = _m.multiplyMatrices(this.marco, local(x, y, z, o));
    const g = geo.clone().applyMatrix4(m);
    if (m.determinant() < 0) {   // espejo: se invierte el orden de los triángulos para que las caras sigan hacia afuera
      const a = g.index.array;
      for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    }
    let lista = this.capas.get(material);
    if (!lista) this.capas.set(material, (lista = []));
    lista.push(g);
    return this;
  }
  /** Marco anidado: todo lo que se pone dentro de fn queda relativo a (x, y, z, o) */
  en(x, y, z, o, fn) {
    this.pila.push(new THREE.Matrix4().multiplyMatrices(this.marco, local(x, y, z, o)));
    try { fn(); } finally { this.pila.pop(); }
    return this;
  }
  /** Punto del marco actual en coordenadas de la pieza */
  punto(x, y, z) { return V3(x, y, z).applyMatrix4(this.marco).toArray(); }
  fin() {
    const mallas = [];
    const caja = new THREE.Box3();
    let tri = 0;
    for (const [mat, lista] of this.capas) {
      const geo = lista.length === 1 ? lista[0] : mergeGeometries(lista, false);
      if (!geo) continue;
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      caja.union(geo.boundingBox);
      tri += geo.index.count / 3;
      mallas.push({ geo, mat });
    }
    return { mallas, caja, tri };
  }
}

// ── Ayudas comunes a varias familias ──────────────────────────────────────
/** Color con una pequeña variación determinista (luz y tono) */
export function variar(hex, R, cuanto = 0.06) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl);
  c.setHSL((hsl.h + (R() - 0.5) * cuanto * 0.3 + 1) % 1, lim(hsl.s + (R() - 0.5) * cuanto), lim(hsl.l + (R() - 0.5) * cuanto));
  return "#" + c.getHexString();
}
/** Cuatro patas en las esquinas de un rectángulo (w × d), de alto h, con radio r */
export function patas(b, mat, w, d, h, r, o = {}) {
  const ins = o.dentro ?? r * 1.5, y0 = o.y ?? 0, rb = o.rb ?? r * (o.afinar ?? 0.8), s = o.seg ?? 8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - ins), z = sz * (d / 2 - ins);
    if (o.cuadradas) b.pon(mat, G.caja(r * 2, h, r * 2), x, y0 + h / 2, z);
    else b.pon(mat, G.cil(r, rb, h, s), x, y0 + h / 2, z, o.abrir ? { rz: -sx * o.abrir, rx: sz * o.abrir } : null);
  }
}
/** Rueda (llanta + aro) con eje en X, centrada en (x, y, z) */
export function rueda(b, x, y, z, r, ancho, o = {}) {
  const goma = M("goma", o.goma || "#1d1d1f"), aro = M(o.aroTipo || "metal", o.aro || "#c9ccd1");
  b.pon(goma, G.toro(r - ancho * 0.35, ancho * 0.45, 8, 20), x, y, z, { ry: PI / 2 });
  b.pon(goma, G.cil(r * 0.82, r * 0.82, ancho * 0.85, 18), x, y, z, { rz: PI / 2 });
  b.pon(aro, G.cil(r * 0.55, r * 0.55, ancho * 0.9, 14), x, y, z, { rz: PI / 2 });
  if (o.rayos) for (let i = 0; i < o.rayos; i++) {
    const a = (i / o.rayos) * TAU;
    b.pon(aro, G.caja(ancho * 0.2, r * 1.4, 0.008), x, y, z, { rx: a });
  }
}

/** Filas compactas del catálogo: [id, nombre, sinonimos, descripcion, parametros, se_une_a?] */
export function lote(familia, categoria, seUneA, filas) {
  return filas.map(([id, nombre, sinonimos, descripcion, parametros = {}, une = null]) => ({
    id, familia, nombre, sinonimos, descripcion, categoria, se_une_a: une || seUneA, parametros,
  }));
}
