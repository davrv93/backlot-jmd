/* Actores nuevos para el visual «escena» (persona, perro, llama, moto, bus…).
 * Contrato en backlot/local/escenas/ESCENAS.md.
 *
 * ACTORES[id](m1, m2, e) → { grupo, animar(accion, t, avance?), alto, largo, ancho, clase, vel }
 *  · grupo mira a +x, con pies o ruedas en y = -1.2, centrado en x = 0, z = 0.
 *  · animar mueve sólo piezas propias (patas, alas, ruedas, rotor, remos) y una «raiz» interna
 *    para agacharse, acostarse, el arco de saltar o la línea de flotación al nadar. Nunca grupo.position.
 *  · Acción desconocida: reposo suave (respira, mira alrededor, mueve la cola).
 *  · avance (opcional, vehículos): distancia recorrida en unidades; si llega, las ruedas giran con ella.
 *  · vel: unidades/s a las que pies, ruedas o aletas no patinan con velocidad = 1. La escena no patina si
 *    avanza x = vel[accion] · velocidad · recorrido(accion, t).s.
 *  · saltar: animar ya sube y baja el cuerpo (un salto cada PERFIL.salto s); la escena no suma otro arco.
 *  · nadar (persona, niño, perro, tortuga): el cuerpo queda en horizontal con el lomo en y ≈ -1.05,
 *    la línea de agua de escenaNavegar.
 *  · llegar y estacionar frenan hasta parar en PERFIL.llegar y PERFIL.estacionar s; irse arranca en PERFIL.irse s.
 *  · aterrizar: vuela hasta PERFIL.aterrizar s y luego se posa; despegar: se impulsa y vuela desde PERFIL.despegar s.
 * Reglas: todo sale de t (sin Date, performance.now, Math.random ni requestAnimationFrame) y sin descargas.
 */
import { THREE, plan, P, canvas, renderer, vertical, camara, col, mat, asp, matPrincipal, matParte, luces, piso, etiqueta, rng, malla, CIELO, LARGO, envolver, textura, cielo, pasar, arbolito, nube } from "./nucleo-3d.js";
import { fbm3, ruido3, material as materialTextura } from "./texturas-3d.js";
import { crearAvatar, AVATARES } from "./avatares-3d.js";
// Animales de los cuentos y vestuario antiguo (importación circular: esos módulos sólo usan estas funciones al armar).
import { FABRICAS_ANIMALES, crearBebe } from "./animales-3d.js";
import { vestuarioDe, vestir, llevaBebe, fichaDe, barbaDe, conJinetes, epocaAntigua } from "./vestuario-3d.js";

const PI = Math.PI, TAU = PI * 2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => { x = lim(x); return x * x * (3 - 2 * x); };
const mez = (a, b, k) => a + (b - a) * k;
const ciclo = (t, T) => ((((t / T) % 1) + 1) % 1);
const esc = (e) => (e && e.datos && e.datos.escena) || {};

// ── Tiempos de las acciones que empiezan o terminan ───────────────────────
export const PERFIL = { llegar: 3, estacionar: 3.5, irse: 1.5, salto: 1.1, aterrizar: 2.6, despegar: 1.4 };
const EN_MARCHA = new Set(["caminar", "correr", "manejar", "cruzar", "nadar", "volar", "navegar", "remar", "planear"]);

// Cuánto avanzó el actor: s = segundos a velocidad de crucero recorridos, f = fracción de esa velocidad ahora.
export function recorrido(accion, t) {
  t = Math.max(0, t);
  if (accion === "llegar" || accion === "estacionar") {
    const T = PERFIL[accion], u = lim(t / T);
    return { s: T * (u - u ** 3 + u ** 4 / 2), f: 1 - suave(u) };
  }
  if (accion === "irse") {
    const T = PERFIL.irse, u = lim(t / T);
    return { s: t < T ? T * (u ** 3 - u ** 4 / 2) : T / 2 + (t - T), f: suave(u) };
  }
  return EN_MARCHA.has(accion) ? { s: t, f: 1 } : { s: 0, f: 0 };
}

// ── Piezas ─────────────────────────────────────────────────────────────────
const Geo = {
  caja: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  esf: (r, a = 18, b = 12) => new THREE.SphereGeometry(r, a, b),
  cap: (r, l, a = 14) => new THREE.CapsuleGeometry(r, l, 5, a),
  cil: (r1, r2, h, a = 16) => new THREE.CylinderGeometry(r1, r2, h, a),
  cono: (r, h, a = 14) => new THREE.ConeGeometry(r, h, a),
};
function piv(padre, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  padre.add(g);
  return g;
}
function pon(padre, geo, m, x = 0, y = 0, z = 0, o = {}) {
  if (m && m.vertexColors && !geo.attributes.color) { const u = m.userData.manchas || {}; manchar(geo, u.amp, u.frec, u.semilla); }
  const k = malla(geo, m, x, y, z);
  k.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  if (o.s != null) Array.isArray(o.s) ? k.scale.set(o.s[0], o.s[1], o.s[2]) : k.scale.setScalar(o.s);
  padre.add(k);
  return k;
}
const _Y = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3();
// Cilindro (o cono truncado) de a a b.
function tubo(padre, a, b, r, m, r2 = r, seg = 10) {
  const A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]), d = B.clone().sub(A), L = d.length();
  const k = malla(Geo.cil(r2, r, L, seg), m);
  k.position.copy(A).addScaledVector(d, 0.5);
  k.quaternion.setFromUnitVectors(_Y, d.normalize());
  padre.add(k);
  return k;
}
// Estira una pieza hecha a lo largo de y (de largo `base`) para que vaya de A a B.
function apuntar(k, A, B, base) {
  _v.copy(B).sub(A);
  const L = Math.max(1e-4, _v.length());
  k.position.copy(A).addScaledVector(_v, 0.5);
  k.quaternion.setFromUnitVectors(_Y, _v.multiplyScalar(1 / L));
  k.scale.set(1, L / base, 1);
}
// Cadena de dos huesos que cuelga en -y y gira en z: ángulos [a, b] para llegar a (dx, dy).
// rodilla = true dobla con la articulación adelante (rodilla); false, atrás (codo).
function ik2(L1, L2, dx, dy, rodilla = true) {
  const D = Math.max(1e-4, Math.min(Math.hypot(dx, dy), (L1 + L2) * 0.999)), g = Math.atan2(dx, -dy);
  const al = Math.acos(lim((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
  const be = Math.acos(lim((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
  return rodilla ? [g + al, -(PI - be)] : [g - al, PI - be];
}
// Color: el pedido (m1/m2, que ya lo traen) manda; si no hay, el natural del actor (pelaje, madera…).
const pedido = (e, cual) => asp(e)[cual] || esc(e)[cual] || null;
function tono(m, e, natural, cual = "color", extra = {}) {
  if (pedido(e, cual)) {
    const k = m.clone();
    const mt = asp(e).material || {};
    if (mt.rugosidad == null && extra.roughness != null) k.roughness = extra.roughness;
    if (extra.side != null) k.side = extra.side;
    return k;
  }
  return natural ? mat(natural, extra) : m;
}
// matPrincipal/matParte leen datos.aspecto; si el color llega sólo en datos.escena, se aplica aquí.
function ajustar(m, e, cual) {
  const c = !asp(e)[cual] && esc(e)[cual];
  if (!c || !m) return m;
  const k = m.clone();
  k.color = col(c);
  return k;
}
function variar(m, k) {
  const c = m.clone();
  c.color = m.color.clone().multiplyScalar(k);
  return c;
}
function aclarar(m, k) {
  const c = m.clone();
  c.color = m.color.clone().lerp(new THREE.Color(1, 1, 1), k);
  return c;
}
const vel0 = (e) => esc(e).velocidad || 1;

// ── Materiales físicos ────────────────────────────────────────────────────
// Pasa un MeshStandardMaterial (el de matPrincipal/matParte, con el color pedido) a MeshPhysical.
const BLANCO = new THREE.Color(1, 1, 1);
function fisico(m, extra = {}) {
  const k = new THREE.MeshPhysicalMaterial({
    color: m.color.clone(), roughness: m.roughness, metalness: m.metalness, transparent: m.transparent, opacity: m.opacity,
    side: m.side, flatShading: m.flatShading, map: m.map || null, emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0),
    emissiveIntensity: m.emissiveIntensity ?? 1, vertexColors: m.vertexColors,
  });
  for (const [c, v] of Object.entries(extra)) {
    if (k[c] && k[c].isColor) k[c] = v && v.isColor ? v.clone() : col(v);
    else k[c] = v;
  }
  return k;
}
const pidio = (e) => asp(e).material || {};
// Tela de ropa: rugosa y con brillo de terciopelo (sheen) en los bordes.
function tela(m, e, rug = 0.82) {
  return fisico(m, { roughness: pidio(e).rugosidad ?? rug, metalness: pidio(e).metal ?? 0, sheen: 1, sheenRoughness: 0.5, sheenColor: m.color.clone().lerp(BLANCO, 0.45) });
}
// Pelaje o lana: rugoso, sheen claro y variación de color por vértice (ver pon/manchar).
function pelaje(m, e, o = {}) {
  const k = fisico(m, { roughness: pidio(e).rugosidad ?? (o.rug ?? 0.85), metalness: 0, sheen: o.sheen ?? 0.9, sheenRoughness: 0.45, specularIntensity: 0.45,
    sheenColor: m.color.clone().lerp(BLANCO, 0.55), vertexColors: true });
  k.userData.manchas = { amp: o.amp ?? 0.16, frec: o.frec ?? 7, semilla: o.semilla ?? 3 };
  return k;
}
// Piel humana: algo de sheen y un barniz muy leve.
const pielM = (hex) => new THREE.MeshPhysicalMaterial({ color: col(hex), roughness: 0.52, metalness: 0, sheen: 0.35, sheenRoughness: 0.35,
  sheenColor: col(hex).lerp(col("#ffd8c8"), 0.6), clearcoat: 0.08, clearcoatRoughness: 0.45 });
// Pintura de auto: barniz brillante sobre una base metalizada.
function pintura(m, e, metal = 0.45, rug = 0.32) {
  return fisico(m, { metalness: pidio(e).metal ?? metal, roughness: pidio(e).rugosidad ?? rug, clearcoat: 1, clearcoatRoughness: 0.08 });
}
const plastico = (hex, rug = 0.55) => new THREE.MeshPhysicalMaterial({ color: col(hex), roughness: rug, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.6 });
const vidrioM = (hex = "#0e1822") => new THREE.MeshPhysicalMaterial({ color: col(hex), metalness: 0.85, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 });
const cromoM = () => new THREE.MeshStandardMaterial({ color: col("#e9ebee"), metalness: 1, roughness: 0.15 });
const gomaM = () => new THREE.MeshStandardMaterial({ color: col("#1b1b1d"), metalness: 0, roughness: 0.9 });
// Luces: emisivas, el bloom del render las hace brillar.
const luz = (hex, i = 1) => new THREE.MeshStandardMaterial({ color: col(hex), emissive: col(hex), emissiveIntensity: i, roughness: 0.25 });

// ── Geometría orgánica ────────────────────────────────────────────────────
// Normales suaves: promedia las de vértices que comparten posición (costuras de esferas).
function normalesSuaves(geo) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal, mapa = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`;
    const a = mapa.get(k);
    if (a) a.push(i); else mapa.set(k, [i]);
  }
  for (const idx of mapa.values()) {
    if (idx.length < 2) continue;
    let x = 0, y = 0, z = 0;
    for (const i of idx) { x += nor.getX(i); y += nor.getY(i); z += nor.getZ(i); }
    const l = Math.hypot(x, y, z) || 1;
    for (const i of idx) nor.setXYZ(i, x / l, y / l, z / l);
  }
  nor.needsUpdate = true;
  return geo;
}
function deformar(geo, fn) {
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); fn(v, i); pos.setXYZ(i, v.x, v.y, v.z); }
  pos.needsUpdate = true;
  return normalesSuaves(geo);
}
// Variación de color por vértice (pelaje, lana, manchas): multiplica el color del material.
function manchar(geo, amp = 0.15, frec = 7, semilla = 3, fn = null) {
  const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = fbm3(x * frec + 11, y * frec + 7, z * frec + 3, 2, semilla);
    let k = 1 - amp + 2 * amp * n;
    if (fn) k *= fn(x, y, z);
    c[i * 3] = k; c[i * 3 + 1] = k * 0.985; c[i * 3 + 2] = k * 0.965;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return geo;
}
// Cuerpo de secciones elípticas a lo largo de y. ctrl = [[y, w, d, x?, z?], …] de abajo arriba:
// w = semieje en z, d = semieje en x, (x, z) = corrimiento del centro. Se suaviza con Catmull-Rom
// y se cierra con tapas redondeadas. o.rt(θ, u) multiplica el radio (pliegues, crestas).
function cuerpoE(ctrl, o = {}) {
  const seg = o.seg || 24, sub = o.sub || 4;
  const P = ctrl.map(([y, w, d, x = 0, z = 0]) => [y, w, d, x, z]);
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  let anillos = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) { const t = k / sub; anillos.push(b.map((_, j) => cr(a[j], b[j], c[j], d[j], t))); }
  }
  anillos.push(P[P.length - 1].slice());
  anillos = anillos.map((q) => [q[0], Math.max(1e-4, q[1]), Math.max(1e-4, q[2]), q[3], q[4]]);
  const kt = o.kTapa ?? 1, tapas = o.tapas !== false;
  const domo = (q, dir) => {
    const out = [], R = Math.min(q[1], q[2]) * (dir < 0 ? o.kTapa0 ?? kt : o.kTapaN ?? kt);
    for (let k = 1; k <= 3; k++) { const a = (k / 4) * PI / 2; out.push([q[0] + dir * R * Math.sin(a), q[1] * Math.cos(a), q[2] * Math.cos(a), q[3], q[4]]); }
    return { anillos: out, polo: [q[0] + dir * R, q[3], q[4]] };
  };
  const q0 = anillos[0], qN = anillos[anillos.length - 1];
  let polo0 = [q0[0], q0[3], q0[4]], poloN = [qN[0], qN[3], qN[4]];
  if (tapas) {
    const a = domo(q0, -1), b = domo(qN, 1);
    anillos = [...a.anillos.reverse(), ...anillos, ...b.anillos];
    polo0 = a.polo; poloN = b.polo;
  }
  const R = anillos.length, pos = new Float32Array((R * seg + 2) * 3), idx = [];
  anillos.forEach(([y, w, d, x, z], i) => {
    const u = i / (R - 1);
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * TAU, m = o.rt ? o.rt(th, u) : 1, p = (i * seg + j) * 3;
      pos[p] = x + d * Math.cos(th) * m; pos[p + 1] = y; pos[p + 2] = z + w * Math.sin(th) * m;
    }
  });
  const i0 = R * seg, i1 = i0 + 1;
  pos.set([polo0[1], polo0[0], polo0[2]], i0 * 3);
  pos.set([poloN[1], poloN[0], poloN[2]], i1 * 3);
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  const L = (R - 1) * seg;
  for (let j = 0; j < seg; j++) { idx.push(i0, j, (j + 1) % seg); idx.push(L + j, i1, L + ((j + 1) % seg)); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
// Lo mismo pero a lo largo de x: ctrl = [[x, w (z), h (y), yCentro?, zCentro?], …] de atrás adelante.
function cuerpoX(ctrl, o = {}) {
  const g = cuerpoE(ctrl.map(([x, w, h, y = 0, z = 0]) => [x, w, h, -y, z]), o);
  g.rotateZ(-PI / 2);
  return g;
}
// Una extremidad que cuelga en -y desde su articulación: radios = [[u, w, d, x?, z?]] con u de 0 (arriba) a 1 (abajo).
const miembro = (L, radios, o = {}) => cuerpoE(radios.slice().reverse().map(([u, w, d, x = 0, z = 0]) => [-u * L, w, d, x, z]), o);
// Caja con aristas redondeadas (equivale a RoundedBoxGeometry de three/addons).
function cajaR(w, h, d, r = 0.05, seg = 3) {
  const s = seg * 2 + 1;
  r = Math.min(w / 2, h / 2, d / 2, r);
  const g = new THREE.BoxGeometry(1, 1, 1, s, s, s);
  const pos = g.attributes.position, nor = g.attributes.normal, half = 0.5 / s, n = new THREE.Vector3();
  const bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    n.set(x - Math.sign(x) * half, y - Math.sign(y) * half, z - Math.sign(z) * half).normalize();
    pos.setXYZ(i, bx * Math.sign(x) + n.x * r, by * Math.sign(y) + n.y * r, bz * Math.sign(z) + n.z * r);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  return g;
}
// Tubo por una curva con radio variable: radio(u) con u de 0 a 1.
function tuboV(puntos, radio, seg = 24, rad = 10, cerrado = false) {
  const curva = new THREE.CatmullRomCurve3(puntos.map((p) => new THREE.Vector3(p[0], p[1], p[2])), cerrado);
  const g = new THREE.TubeGeometry(curva, seg, 1, rad, cerrado);
  const pos = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, r = typeof radio === "function" ? radio(u) : radio;
    curva.getPointAt(u, c);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return normalesSuaves(g);
}
// Une geometrías (ya transformadas) en una sola: rayos, remaches, mechones.
function fusionar(geos) {
  let nv = 0, ni = 0;
  const G = geos;
  for (const g of G) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of G) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, ov * 3);
    nor.set(g.attributes.normal.array, ov * 3);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[oi + i] = a[i] + ov; oi += a.length; }
    else { for (let i = 0; i < g.attributes.position.count; i++) idx[oi + i] = ov + i; oi += g.attributes.position.count; }
    ov += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
const gauss = (x) => Math.exp(-x * x);
// Ala de mariposa pintada en canvas: color de fondo, oscuro hacia la raíz, venas, borde negro y lunares.
const _texAla = {};
function texturaAla(cont, k, hex) {
  const clave = k + hex;
  if (_texAla[clave]) return _texAla[clave];
  const N = 256, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const x = cv.getContext("2d"), P = ([z, xx]) => [(z / 0.32) * N, N - ((xx + 0.2) / 0.4) * N];
  const raiz = P([0, k ? -0.03 : 0.0]);
  const gr = x.createRadialGradient(raiz[0], raiz[1], 0, raiz[0], raiz[1], N * 0.9);
  gr.addColorStop(0, "#2a1c12"); gr.addColorStop(0.18, hex); gr.addColorStop(1, hex);
  x.fillStyle = gr; x.fillRect(0, 0, N, N);
  x.strokeStyle = "#16110e"; x.lineCap = "round"; x.lineWidth = N * 0.014;
  cont.forEach((p, i) => {
    const q = cont[(i + 1) % cont.length], [a, b] = P(p), [c2, d] = P([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    for (const [u, w] of [[a, b], [c2, d]]) { x.beginPath(); x.moveTo(raiz[0], raiz[1]); x.quadraticCurveTo((raiz[0] + u) / 2, (raiz[1] + w) / 2 + N * 0.03, u, w); x.stroke(); }
  });
  x.beginPath(); cont.forEach((p, i) => { const [a, b] = P(p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath();
  x.lineJoin = "round"; x.lineWidth = N * 0.1; x.stroke();
  const cx = cont.reduce((s, p) => s + p[0], 0) / cont.length, cy = cont.reduce((s, p) => s + p[1], 0) / cont.length;
  x.fillStyle = "#fbf6ea";
  cont.forEach((p, i) => {
    const q = cont[(i + 1) % cont.length];
    for (const t of [0.25, 0.5, 0.75]) {
      const zz = p[0] + (q[0] - p[0]) * t, xx = p[1] + (q[1] - p[1]) * t, [a, b] = P([zz + (cx - zz) * 0.06, xx + (cy - xx) * 0.06]);
      if (zz < 0.03) continue;
      x.beginPath(); x.arc(a, b, N * 0.011, 0, TAU); x.fill();
    }
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  _texAla[clave] = t;
  return t;
}
// Placa delgada con bordes redondeados a partir de un contorno [[z, x], …] en el plano horizontal
// (alas, colas, aletas). l = -1 la refleja en z.
function placa(puntos, grosor, l = 1, comba = 0) {
  const sh = new THREE.Shape(puntos.map(([z, x]) => new THREE.Vector2(l * z, x)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: grosor * 0.5, bevelEnabled: true, bevelThickness: grosor * 0.25, bevelSize: grosor * 0.3, bevelSegments: 2, curveSegments: 6, steps: 1 });
  g.translate(0, 0, -grosor * 0.25);
  g.applyMatrix4(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  if (comba) {
    g.computeBoundingBox();
    const b = g.boundingBox, x0 = b.min.x, dx = Math.max(1e-4, b.max.x - b.min.x), zm = Math.max(Math.abs(b.min.z), Math.abs(b.max.z), 1e-4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) - x0) / dx, w = Math.abs(pos.getZ(i)) / zm;
      pos.setY(i, pos.getY(i) * (0.35 + 0.65 * u) + comba * (1 - Math.pow(2 * u - 1, 2)) * (1 - 0.4 * w));
    }
    normalesSuaves(g);
  }
  return g;
}
// Lana o pelaje tupido: empuja cada vértice por su normal con un ruido «en motas».
function lanudo(geo, amp, frec = 9, semilla = 5) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = fbm3(x * frec, y * frec, z * frec, 3, semilla), mota = 1 - Math.abs(2 * ruido3(x * frec * 2.3, y * frec * 2.3, z * frec * 2.3, semilla + 1) - 1);
    const d = amp * (0.6 * (n - 0.5) * 2 + 0.55 * mota);
    pos.setXYZ(i, x + nor.getX(i) * d, y + nor.getY(i) * d, z + nor.getZ(i) * d);
  }
  pos.needsUpdate = true;
  return normalesSuaves(geo);
}

// Ojo con esclerótica, iris, pupila y brillo (barniz). Mira a +x; devuelve el grupo (escala y = parpadeo).
const _esclera = () => new THREE.MeshPhysicalMaterial({ color: col("#f3f0ea"), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03 });
function ojo(padre, r, x, y, z, o = {}) {
  const g = piv(padre, x, y, z);
  if (o.mira) g.rotation.set(0, o.mira[0] || 0, o.mira[1] || 0);
  const ri = r * (o.iris ?? 0.52), irisM = new THREE.MeshPhysicalMaterial({ color: col(o.color || "#5a3b22"), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 });
  if (o.sinBlanco) {
    pon(g, Geo.esf(r, 18, 14), irisM);
  } else {
    pon(g, Geo.esf(r, 18, 14), _esclera());
    pon(g, Geo.esf(ri, 16, 12), irisM, r * 0.86, 0, 0, { s: [0.42, 1, 1] });
  }
  const pup = o.pupila ?? 0.45;
  pon(g, Geo.esf(ri * pup, 12, 10), new THREE.MeshPhysicalMaterial({ color: col("#0d0b0a"), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 }),
    o.sinBlanco ? r * 0.82 : r * 0.9, 0, 0, { s: [0.4, o.ranura ? 2.2 : 1, o.ranura ? 0.45 : 1] });
  if (o.parpado) pon(g, new THREE.SphereGeometry(r * 1.1, 20, 8, 0, TAU, 0, PI * 0.4), o.parpado, 0, 0, 0, { rz: -0.35 });
  return g;
}
// Ojos de animal: iris oscuro brillante con algo de esclerótica, a ambos lados (z = ±sep).
function ojitos(padre, r, pos, sep, color = "#3a2414", o = {}) {
  return [1, -1].map((l) => ojo(padre, r, pos[0], pos[1], l * sep, { color, iris: 0.82, pupila: 0.55, mira: [-l * (o.lado ?? 0.6), 0], sinBlanco: o.sinBlanco, ranura: o.ranura, parpado: o.parpado }));
}

// ── Cuerpo humano ─────────────────────────────────────────────────────────
// Proporciones reales a partir de la estatura Ht: cabeza = Ht/7.5 en el adulto y Ht/5 en el niño.
// Las alturas van relativas a la cadera (pivote del tronco), que está a H del suelo.
function medidas(Ht, H, nino = false) {
  const hh = Ht / (nino ? 5 : 7.5), g = (Ht / 1.68) * (nino ? 1.12 : 1);
  const menton = Ht - hh, hombro = menton - (nino ? 0.045 : 0.06) * Ht;
  return { Ht, H, hh, g, nino,
    hombroY: hombro - H, cabY: menton + 0.18 * hh - H, cinturaY: (nino ? 0.1 : 0.11) * Ht, pechoY: hombro - 0.09 * Ht - H,
    zs: 0.112 * Ht, zh: 0.054 * Ht, Lu: (nino ? 0.17 : 0.188) * Ht, Lf: (nino ? 0.14 : 0.15) * Ht, Lh: (nino ? 0.1 : 0.105) * Ht,
    pie: (nino ? 0.15 : 0.152) * Ht };
}
function perfilTorso(M) {
  const { g, nino, Ht } = M, wh = 0.168 * g, dh = 0.112 * g, ww = (nino ? 0.152 : 0.138) * g, dw = (nino ? 0.106 : 0.094) * g, wc = 0.165 * g, dc = 0.112 * g;
  return [
    [-0.055 * Ht, 0.62 * wh, 0.72 * dh, -0.004 * g], [-0.02 * Ht, 0.96 * wh, 0.97 * dh, -0.008 * g], [0.03 * Ht, wh, dh, -0.006 * g],
    [M.cinturaY, ww, dw, 0.004 * g], [M.pechoY, wc, dc, 0.012 * g], [M.hombroY - 0.025 * Ht, 1.02 * wc, 0.95 * dc, 0.006 * g],
    [M.hombroY + 0.018 * Ht, 0.86 * M.zs, 0.74 * dc, -0.004 * g], [M.hombroY + 0.04 * Ht, 0.42 * M.zs, 0.5 * dc, -0.01 * g],
  ];
}
// Interpola linealmente un perfil [[y, …], …] en una altura y.
function enY(perfil, y) {
  if (y <= perfil[0][0]) return perfil[0].slice();
  for (let i = 0; i < perfil.length - 1; i++) {
    const a = perfil[i], b = perfil[i + 1];
    if (y <= b[0]) { const k = (y - a[0]) / (b[0] - a[0]); return a.map((v, j) => v + (b[j] - v) * k); }
  }
  return perfil[perfil.length - 1].slice();
}
const _ang = (th) => Math.atan2(Math.sin(th), Math.cos(th));
const pliegue = (k = 0.045) => (th) => 1 + k * gauss(_ang(th) / 0.13); // raya del pantalón (delante, θ = 0)

// Tronco vestido: pelvis con pantalón, polo con basta y cuello, y el cuello de piel.
function torsoHumano(tronco, M, camisa, pantalon, piel) {
  const perf = perfilTorso(M), { g, Ht } = M;
  const pelvis = perf.filter((p) => p[0] < M.cinturaY).concat([enY(perf, M.cinturaY + 0.015 * Ht)]);
  pon(tronco, cuerpoE(pelvis, { seg: 32, kTapaN: 0.3 }), pantalon);
  const basta = M.cinturaY - 0.045 * Ht, holgura = (y) => 1.045 + 0.02 * Math.max(0, 1 - (y - basta) / (0.08 * Ht));
  const polo = [enY(perf, basta), enY(perf, basta + 0.02 * Ht), ...perf.filter((p) => p[0] > basta + 0.03 * Ht)]
    .map(([y, w, d, x, z]) => [y, w * holgura(y), d * holgura(y), x, z]);
  const torso = pon(tronco, cuerpoE(polo, { seg: 32, kTapa0: 0.06 }), camisa);
  // cuello de piel, inclinado hacia delante
  const cuello = pon(tronco, cuerpoE([[M.hombroY + 0.005 * Ht, 0.052 * g, 0.058 * g, -0.014 * g], [M.cabY + 0.02 * Ht, 0.047 * g, 0.052 * g, 0.0]], { seg: 20 }), piel);
  // cuello del polo: un aro tejido algo más oscuro, más bajo adelante
  pon(tronco, new THREE.TorusGeometry(0.058 * g, 0.0065 * g, 8, 40), variar(camisa, 0.88), -0.012 * g, M.hombroY + 0.026 * Ht, 0, { rx: PI / 2, rz: -0.38, s: [1.1, 1.08, 1] });
  return { torso, cuello };
}

// Pierna: muslo y canilla con pantalón (o short y piel), zapato con suela.
function piernaHumana(c, r, tb, M, L1, L2, PIE, m) {
  const { g } = M;
  if (m.corto) {
    pon(c, miembro(L1 * 0.5, [[0, 0.104 * g, 0.104 * g], [1, 0.09 * g, 0.092 * g]], { seg: 22, kTapa0: 0.15 }), m.pantalon);
    pon(c, miembro(L1, [[0, 0.078 * g, 0.08 * g], [0.5, 0.066 * g, 0.07 * g, 0.004 * g], [1, 0.05 * g, 0.054 * g]], { seg: 18 }), m.piel);
    pon(r, miembro(L2, [[0, 0.047 * g, 0.05 * g], [0.3, 0.052 * g, 0.058 * g, -0.009 * g], [0.75, 0.036 * g, 0.04 * g, -0.002 * g], [1, 0.032 * g, 0.036 * g, 0.004 * g]], { seg: 18 }), m.piel);
    pon(r, miembro(0.2 * L2, [[0, 0.038 * g, 0.042 * g], [1, 0.036 * g, 0.04 * g]], { seg: 18, kTapa0: 0.2, kTapaN: 0.2 }), m.media, 0, -0.8 * L2, 0);
  } else {
    pon(c, miembro(L1, [[0, 0.09 * g, 0.092 * g, -0.004 * g], [0.15, 0.085 * g, 0.088 * g], [0.55, 0.072 * g, 0.075 * g, 0.006 * g], [1, 0.06 * g, 0.062 * g, 0.004 * g]], { seg: 24, rt: pliegue() }), m.pantalon);
    pon(r, miembro(L2, [[0, 0.06 * g, 0.062 * g], [0.3, 0.06 * g, 0.064 * g, -0.004 * g], [0.7, 0.055 * g, 0.058 * g, -0.001 * g], [1, 0.056 * g, 0.06 * g, 0.006 * g]], { seg: 24, rt: pliegue(), kTapa0: 0.15 }), m.pantalon);
  }
  // zapato: de talón a punta, con la planta plana y suela aparte
  const Lz = M.pie, xh = -0.21 * Lz, y0 = -PIE;
  const perfil = (dw, dh, k) => [[xh, 0.03 * g + dw, 0.034 * g * k + dh, y0 + 0.035 * g * k], [xh + 0.12 * Lz, 0.037 * g + dw, 0.043 * g * k + dh, y0 + 0.044 * g * k],
    [xh + 0.42 * Lz, 0.042 * g + dw, 0.044 * g * k + dh, y0 + 0.041 * g * k], [xh + 0.7 * Lz, 0.047 * g + dw, 0.032 * g * k + dh, y0 + 0.03 * g * k],
    [xh + 0.92 * Lz, 0.04 * g + dw, 0.024 * g * k + dh, y0 + 0.023 * g * k], [xh + Lz, 0.02 * g + dw, 0.016 * g * k + dh, y0 + 0.018 * g * k]];
  const piso = y0 + 0.011 * g;
  pon(tb, deformar(cuerpoX(perfil(0, 0, 1), { seg: 22, kTapa: 0.7 }), (v) => { if (v.y < piso) v.y = piso; }), m.zapato);
  const suela = cuerpoX(perfil(0.005 * g, 0, 1).map(([x, w]) => [x, w, 0.008 * g, y0 + 0.008 * g]), { seg: 22, kTapa: 0.5 });
  pon(tb, deformar(suela, (v) => { if (v.y < y0) v.y = y0; }), m.suela);
}

// Brazo con pivotes (hombro h, codo c): manga corta, brazo, antebrazo y mano con pulgar.
function manoHumana(padre, M, l, piel, x = 0, y = 0, z = 0, haciaArriba = false) {
  const { g, Lh } = M, q = piv(padre, x, y, z);
  const mano = miembro(Lh, [[0, 0.016 * g, 0.028 * g], [0.3, 0.017 * g, 0.04 * g], [0.55, 0.016 * g, 0.042 * g, 0.002 * g], [0.8, 0.013 * g, 0.034 * g, 0, -l * 0.004 * g], [1, 0.009 * g, 0.018 * g, 0, -l * 0.006 * g]], { seg: 18 });
  const pulgar = miembro(0.36 * Lh, [[0, 0.012 * g, 0.013 * g], [1, 0.0085 * g, 0.009 * g]], { seg: 12 });
  pulgar.rotateZ(0.55); pulgar.rotateX(l * 0.3); pulgar.translate(0.026 * g, -0.022 * g, -l * 0.004 * g);
  if (haciaArriba) { mano.rotateX(PI); pulgar.rotateX(PI); mano.translate(0, -0.4 * Lh, 0); pulgar.translate(0, -0.4 * Lh, 0); }
  pon(q, mano, piel); pon(q, pulgar, piel);
  return q;
}
function brazoHumano(h, c, M, l, camisa, piel) {
  const { g, Lu, Lf } = M;
  pon(h, miembro(Lu, [[0, 0.044 * g, 0.048 * g], [0.18, 0.043 * g, 0.047 * g], [0.5, 0.04 * g, 0.046 * g, 0.004 * g], [0.9, 0.034 * g, 0.037 * g], [1, 0.033 * g, 0.036 * g]], { seg: 20, kTapaN: 0.45 }), piel);
  pon(h, miembro(0.6 * Lu, [[0, 0.054 * g, 0.058 * g], [0.45, 0.053 * g, 0.057 * g], [1, 0.052 * g, 0.055 * g]], { seg: 24, kTapa0: 0.2, kTapaN: 0.75 }), camisa);
  pon(c, miembro(Lf, [[0, 0.037 * g, 0.041 * g], [0.25, 0.039 * g, 0.046 * g, 0.003 * g], [0.7, 0.03 * g, 0.036 * g], [1, 0.024 * g, 0.032 * g]], { seg: 18 }), piel);
  return manoHumana(c, M, l, piel, 0, -Lf, 0);
}
// Brazo suelto para jinetes y remeros: piezas a lo largo de +y que se estiran con apuntar().
function brazoLibre(padre, M, l, camisa, piel) {
  const { g, Lu, Lf } = M;
  const voltear = (geo, L) => { geo.rotateX(PI); geo.translate(0, -L / 2, 0); return geo; };
  const sup = piv(padre), inf = piv(padre);
  pon(sup, voltear(miembro(Lu, [[0, 0.044 * g, 0.048 * g], [0.5, 0.04 * g, 0.046 * g], [1, 0.033 * g, 0.036 * g]], { seg: 18, kTapaN: 0.45 }), Lu), piel);
  pon(sup, voltear(miembro(0.6 * Lu, [[0, 0.054 * g, 0.058 * g], [1, 0.052 * g, 0.055 * g]], { seg: 22, kTapa0: 0.2, kTapaN: 0.75 }), Lu), camisa);
  pon(inf, voltear(miembro(Lf, [[0, 0.037 * g, 0.041 * g], [0.3, 0.039 * g, 0.045 * g], [1, 0.025 * g, 0.032 * g]], { seg: 16 }), Lf), piel);
  const mano = manoHumana(padre, M, l, piel, 0, 0, 0, true);
  return { sup, inf, mano, l, Lu, Lf };
}
// Codo por IK de dos huesos (largos a y b) hacia abajo; coloca brazo, antebrazo y mano.
const _C = new THREE.Vector3(), _d = new THREE.Vector3(), _baja = new THREE.Vector3();
function ponerBrazo(b, S, M, extraZ = 0) {
  const a = b.Lu, c = b.Lf, d = Math.max(1e-4, S.distanceTo(M));
  const x = lim((a * a - c * c + d * d) / (2 * d), -a, a), h = Math.sqrt(Math.max(0, a * a - x * x));
  _d.copy(M).sub(S).normalize();
  _baja.set(0, -1, 0).addScaledVector(_d, _d.y).normalize();
  _C.copy(S).addScaledVector(_d, x).addScaledVector(_baja, h);
  _C.z += extraZ;
  apuntar(b.sup, S, _C, a);
  apuntar(b.inf, _C, M, c);
  b.mano.position.copy(M);
  b.mano.quaternion.copy(b.inf.quaternion);
}

// Cabeza: cráneo y cara de una esfera deformada, ojos con esclerótica e iris, párpados, cejas,
// nariz, labios, orejas y el pelo como una masa con volumen. Devuelve los ojos (parpadeo).
function cabezaHumana(cab, M, piel, pelo, o = {}) {
  const hh = M.hh, Hh = hh / 2, D = Hh * 0.86, W = Hh * (M.nino ? 0.74 : 0.68), g = hh / 0.224;
  const c0 = new THREE.Vector3(0.04 * hh, 0.32 * hh, 0), yOjo = M.nino ? -0.1 : 0.0;
  const G = piv(cab, c0.x, c0.y, c0.z);
  function forma(x, y, z, out) {
    let X = x * D, Y = y * Hh, Z = z * W;
    if (y < 0) {
      const b = -y;
      Z *= 1 - (M.nino ? 0.2 : 0.3) * Math.pow(b, 1.8);
      X *= x < 0 ? 1 - 0.5 * Math.pow(b, 1.3) : 1 - 0.12 * b * b;
    } else if (x < 0) X *= 1 + 0.05 * y;
    if (x > 0 && y > 0.3) X *= 1 - 0.07 * (y - 0.3);
    const cu = (sz) => gauss((x - 0.9) / 0.14) * gauss((y - yOjo - 0.04) / 0.16) * gauss((z - sz * 0.42) / 0.16);
    X -= 0.07 * D * (cu(1) + cu(-1));
    if (x > 0) Z *= 1 + 0.05 * gauss((y - yOjo + 0.25) / 0.25) * x;
    return out.set(X, Y, Z);
  }
  const sup = (nx, ny, nz, out = new THREE.Vector3()) => { const l = Math.hypot(nx, ny, nz); return forma(nx / l, ny / l, nz / l, out); };
  const yM = yOjo - 0.6, viva = !!o.viva;
  // Con cara viva (personajes que hablan), el cráneo lleva la forma «mandíbula» para abrir la boca.
  const esfera = new THREE.SphereGeometry(1, 44, 32), unidad = viva ? esfera.attributes.position.array.slice() : null;
  const craneo = deformar(esfera, (v) => forma(v.x, v.y, v.z, v));
  if (viva) mandibula(craneo, unidad, yM, g);
  const cabeza = pon(G, craneo, piel);
  // ojos
  const re = 0.0118 * g * (M.nino ? 1.12 : 1), ojos = [], cejas = [];
  for (const l of [1, -1]) {
    const n = new THREE.Vector3(0.9, yOjo + 0.03, l * 0.42).normalize(), p = sup(n.x, n.y, n.z).addScaledVector(n, -re * 0.45);
    ojos.push(ojo(G, re, p.x, p.y, p.z, { color: o.iris || "#5a3b22", iris: 0.58, mira: [-l * 0.1, 0], parpado: piel }));
    // ceja en arco sobre el ojo
    const pts = [0.14, 0.38, 0.62].map((az, i) => { const q = sup(Math.cos(az), yOjo + 0.26 + (i === 1 ? 0.03 : 0), l * Math.sin(az)); return [q.x + 0.003 * g, q.y, q.z]; });
    if (!viva) { pon(G, tuboV(pts, (u) => 0.0044 * g * (1 - 0.5 * u), 12, 6), pelo); continue; }
    // cara viva: la ceja cuelga de un pivote en su centro (sube, baja y se inclina con la emoción)
    const c = [0, 1, 2].map((k) => (pts[0][k] + pts[1][k] + pts[2][k]) / 3), q = piv(G, c[0], c[1], c[2]);
    pon(q, tuboV(pts.map((a) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]]), (u) => 0.0044 * g * (1 - 0.5 * u) * (o.cejaFina ? 0.8 : 1), 12, 6), pelo);
    cejas.push({ g: q, l, y0: c[1] });
  }
  ojos.forEach((m) => { m.userData.rot0 = m.rotation.clone(); });
  // nariz sobre la línea media de la cara
  const kn = M.nino ? 0.7 : 1;
  const nariz = [[-0.44, 0.01, 0.011], [-0.38, 0.0135, 0.022], [-0.25, 0.0078, 0.016], [-0.05, 0.0068, 0.0065]].map(([yn, w, pr]) => {
    const y = yOjo + yn, xf = sup(Math.sqrt(1 - y * y), y, 0).x, prot = pr * g * kn;
    return [y * Hh, w * g * kn, prot * 0.5 + 0.006 * g, xf - 0.006 * g + prot * 0.5];
  });
  pon(G, cuerpoE(nariz, { seg: 16 }), piel);
  // labios: una línea con las comisuras apenas arriba y el labio de abajo
  const labio = new THREE.MeshPhysicalMaterial({ color: piel.color.clone().lerp(col(o.labios || "#9e4a3e"), viva ? 0.58 : 0.4), roughness: 0.42, sheen: 0.3, sheenColor: col("#ffc9b8") });
  let boca = null;
  if (viva) boca = bocaViva(G, sup, M, labio, yM, W, Hh);
  else {
    const linea = [-1, -0.5, 0, 0.5, 1].map((u) => { const zz = u * 0.021 * g; const q = sup(0.95, yM + 0.03 * u * u, zz / W); return [q.x + 0.0018 * g, q.y, zz]; });
    pon(G, tuboV(linea, (u) => 0.0026 * g * (0.55 + 0.45 * Math.sin(PI * u)), 16, 6), labio);
    const bajo = sup(0.95, yM - 0.07, 0);
    pon(G, Geo.esf(1, 16, 10), labio, bajo.x - 0.003 * g, bajo.y, 0, { s: [0.007 * g, 0.0055 * g, 0.015 * g] });
  }
  // orejas con su borde (hélix)
  for (const l of [1, -1]) {
    const az = l * (PI / 2 + 0.12), p = sup(Math.cos(az) * 0.99, yOjo - 0.1, Math.sin(az));
    pon(G, Geo.esf(1, 16, 12), piel, p.x - 0.004 * g, p.y, p.z + l * 0.003 * g, { s: [0.017 * g, 0.03 * g, 0.008 * g], rz: 0.18, ry: l * 0.32 });
    pon(G, new THREE.TorusGeometry(0.0215 * g, 0.0042 * g, 6, 18, PI * 1.25), piel, p.x - 0.005 * g, p.y + 0.001 * g, p.z + l * 0.006 * g, { rz: 0.18 + 0.4 * PI, ry: l * 0.32, s: [0.78, 1.32, 1] });
  }
  // pelo: masa sobre el cráneo; debajo de la línea del pelo se esconde dentro de la cabeza
  const linea2 = M.nino ? [[0, 0.36], [0.5, 0.34], [0.95, 0.18], [1.25, 0.02], [1.45, 0.24], [1.85, 0.2], [2.4, -0.2], [PI, -0.5]]
    : [[0, 0.5], [0.5, 0.47], [0.95, 0.2], [1.25, 0.03], [1.45, 0.26], [1.85, 0.2], [2.4, -0.25], [PI, -0.56]];
  const lineaPelo = (a) => { a = Math.abs(a); for (let i = 0; i < linea2.length - 1; i++) { const [a0, y0] = linea2[i], [a1, y1] = linea2[i + 1]; if (a <= a1) return y0 + (y1 - y0) * paso01((a - a0) / (a1 - a0)); } return linea2[linea2.length - 1][1]; };
  const grosor = (o.volumen ?? 1) * 0.011 * g, tmp = new THREE.Vector3();
  pon(G, deformar(new THREE.SphereGeometry(1, 56, 40), (v) => {
    const n = tmp.copy(v).normalize(), az = Math.atan2(n.z, n.x), yh = lineaPelo(az);
    forma(n.x, n.y, n.z, v);
    const hund = paso01((n.y - yh + 0.09) / 0.09);
    if (hund < 1) { v.multiplyScalar(0.9 + 0.1 * hund).addScaledVector(n, 0.0022 * g * hund); if (hund <= 0) return; }
    const t = paso01((n.y - yh) / 0.16);
    let th = (hund < 1 ? 0 : 0.0022 * g) + t * (grosor + 0.014 * g * Math.pow(Math.max(0, n.y), 1.2) + 0.006 * g * Math.max(0, -n.x) * Math.max(0, n.y + 0.3));
    th += t * 0.007 * g * (fbm3(n.x * 3 + 5, n.y * 8, n.z * 8, 2, 17) - 0.5) * 2;
    v.addScaledVector(n, th);
    if (Math.abs(az) < 0.7 && n.y < yh + 0.12) v.y -= 0.008 * g * (1 - Math.abs(az) / 0.7) * t; // flequillo que cae un poco
  }), pelo);
  if (o.peinado === "melena" || o.peinado === "mono") peinado(G, M, pelo, o.peinado, Hh, D, W, g);
  if (!viva) return { ojos, centro: c0 };
  return { ojos, centro: c0, cara: { cabeza, boca, cejas, g } };
}
const paso01 = (x) => { x = lim(x); return x * x * (3 - 2 * x); };

// ── Cara viva: boca que habla, mandíbula y peinados ───────────────────────
// La mandíbula: la parte de abajo y adelante del cráneo baja y retrocede un poco (forma de morph relativa).
function mandibula(geo, unidad, yM, g) {
  const n = unidad.length / 3, d = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = unidad[i * 3], y = unidad[i * 3 + 1], z = unidad[i * 3 + 2];
    const w = paso01((yM - 0.01 - y) / 0.16) * paso01((x + 0.25) / 0.6) * (0.55 + 0.45 * paso01((0.9 - Math.abs(z)) / 0.5));
    d[i * 3] = -0.0035 * g * w; d[i * 3 + 1] = -0.0125 * g * w;
  }
  geo.morphAttributes.position = [new THREE.BufferAttribute(d, 3)];
  geo.morphTargetsRelative = true;
}
// Formas de la boca, en este orden en morphTargetInfluences de las cuatro piezas.
export const FORMAS_BOCA = ["abre", "ancho", "redondo", "sonrisa", "triste", "f", "m"];
// Labio de arriba, labio de abajo, dientes de arriba y el fondo oscuro de la boca. Cada pieza tiene los mismos
// vértices en todas las formas (anillos con marco fijo, sin el giro de Frenet de TubeGeometry): la mezcla no se tuerce.
function bocaViva(G, sup, M, labio, yM, W, Hh) {
  const g = M.hh / 0.224, N = 15, RAD = 8;
  const wB = 0.0205 * g * (M.nino ? 0.9 : 1), Yc = sup(0.95, yM, 0).y;
  const xs = (dy, z) => sup(0.95, yM + dy / Hh, z / W).x;
  function piezas(F) {
    const S = [], I = [], rS = [], rI = [];
    for (let i = 0; i < N; i++) {
      const u = (i / (N - 1)) * 2 - 1, a = Math.abs(u), c = Math.sqrt(Math.max(0, 1 - u * u)), ab = F.abre, red = F.redondo;
      const z = u * wB * (1 + 0.16 * F.ancho - 0.36 * red + 0.1 * F.sonrisa - 0.04 * F.triste);
      const esq = Math.pow(a, 1.8) * (0.0062 * F.sonrisa - 0.0048 * F.triste) * g;
      const yS = (0.0021 * c + 0.0026 * ab * Math.pow(c, 0.7) + 0.0016 * red * c + 0.0012 * F.f - 0.0006 * F.m) * g + esq;
      const yI = (-0.0027 * c - 0.0165 * ab * Math.pow(c, 0.6) - 0.0035 * ab - 0.0018 * red * c + 0.0034 * F.f + 0.0007 * F.m) * g + esq * 0.85;
      const kr = 1 - 0.28 * F.m + 0.14 * red - 0.12 * F.ancho;
      const perfil = 0.2 + 0.8 * Math.pow(c, 0.6);
      const rs = 0.003 * g * perfil * kr, ri = 0.0037 * g * perfil * kr;
      const sale = (0.0004 + 0.0055 * red * Math.sqrt(c)) * g - 0.0026 * g * F.sonrisa * Math.pow(a, 1.5);
      S.push([xs(yS, z) + rs * 0.5 + sale, Yc + yS, z]); rS.push(rs);
      I.push([xs(yI, z) + ri * 0.5 + sale - (0.0018 * ab + 0.0042 * F.f) * g, Yc + yI, z]); rI.push(ri);
    }
    return { S, I, rS, rI, xs };
  }
  // Cada forma da una lista plana de posiciones por pieza.
  const anillos = (pts, rs) => {
    const out = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < RAD; j++) {
      const f = (j / RAD) * TAU;
      out.push(pts[i][0] + rs[i] * 0.8 * Math.cos(f), pts[i][1] + rs[i] * Math.sin(f), pts[i][2]);
    }
    return out;
  };
  const tira = (arriba, abajo) => { const out = []; for (let i = 0; i < N; i++) out.push(...arriba[i], ...abajo[i]); return out; };
  const formas = (F) => {
    const k = piezas(F);
    const fondoA = k.S.map((p, i) => [Math.max(k.xs(p[1] - Yc, p[2]) + 0.0005 * g, p[0] - k.rS[i] * 0.2), p[1] - k.rS[i] * 0.3, p[2] * 0.97]);
    const fondoB = k.I.map((p, i) => [Math.max(k.xs(p[1] - Yc, p[2]) + 0.0005 * g, p[0] - k.rI[i] * 0.2), p[1] + k.rI[i] * 0.3, p[2] * 0.97]);
    const dA = k.S.map((p, i) => [p[0] - k.rS[i] * 0.05, p[1] - k.rS[i] * 0.15, p[2] * 0.8]);
    const baja = 0.0012 + 0.0032 * Math.min(1.2, F.abre * 1.1 + F.ancho * 0.8 + F.f * 0.9);
    // los dientes van detrás del labio de abajo (la cara se hunde hacia el mentón): en reposo no se asoman
    const xd = (i) => Math.min(k.S[i][0] - k.rS[i] * 0.25, k.I[i][0] - k.rI[i] * 0.35);
    const dA2 = dA.map((p, i) => [xd(i), p[1], p[2]]);
    const dB = k.S.map((p, i) => { const c = Math.sqrt(Math.max(0, 1 - Math.pow((i / (N - 1)) * 2 - 1, 2))); return [xd(i), p[1] - k.rS[i] * 0.15 - baja * g * (0.45 + 0.55 * c), p[2] * 0.8]; });
    return [anillos(k.S, k.rS), anillos(k.I, k.rI), tira(dA2, dB), tira(fondoA, fondoB)];
  };
  const cero = { abre: 0, ancho: 0, redondo: 0, sonrisa: 0, triste: 0, f: 0, m: 0 };
  const base = formas(cero), destinos = FORMAS_BOCA.map((f) => formas({ ...cero, [f]: 1 }));
  const idxTubo = [], idxTira = [];
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < RAD; j++) { const a = i * RAD + j, b = i * RAD + ((j + 1) % RAD), c = a + RAD, d = b + RAD; idxTubo.push(a, c, b, b, c, d); }
    const a = i * 2; idxTira.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const geo = (k, idx) => {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.Float32BufferAttribute(base[k], 3));
    gg.setIndex(idx);
    gg.computeVertexNormals();
    gg.morphAttributes.position = destinos.map((d) => new THREE.Float32BufferAttribute(d[k].map((v, n) => v - base[k][n]), 3));
    gg.morphTargetsRelative = true;
    return gg;
  };
  // El fondo: oscuro arriba y rojizo abajo (la lengua se intuye); los dientes, marfil.
  const gFondo = geo(3, idxTira), colores = [];
  for (let i = 0; i < N; i++) colores.push(0.05, 0.016, 0.014, 0.3, 0.075, 0.07);
  gFondo.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
  const fondo = pon(G, gFondo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide }));
  const dientes = pon(G, geo(2, idxTira), new THREE.MeshPhysicalMaterial({ color: col("#eee6d8"), roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.2, side: THREE.DoubleSide }));
  const sup1 = pon(G, geo(0, idxTubo), labio), inf1 = pon(G, geo(1, idxTubo), labio);
  const mallas = [sup1, inf1, dientes, fondo];
  for (const m of mallas) m.userData.sinSombra = true;
  return { mallas, poner(F) { for (const m of mallas) FORMAS_BOCA.forEach((f, k) => { m.morphTargetInfluences[k] = F[f] || 0; }); } };
}
// Peinados de cara viva: melena hasta la mandíbula (cubre nuca y costados) o moño atrás.
function peinado(G, M, pelo, tipo, Hh, D, W, g) {
  if (tipo === "mono") {
    pon(G, lanudo(new THREE.SphereGeometry(1, 24, 18), 0.06, 6, 23), pelo, -D * 0.92, Hh * 0.32, 0, { s: [Hh * 0.36, Hh * 0.33, Hh * 0.38] });
    return;
  }
  const largo = M.nino ? 1.2 : 1.42;
  // casquete de la nuca y los costados (no llega adelante): termina a la altura de la mandíbula, detrás de ella
  const geo = deformar(new THREE.SphereGeometry(1, 40, 20, -1.78, 3.56, PI * 0.3, PI * 0.5), (v) => {
    const baja = Math.max(0, -v.y), lado = Math.abs(v.z);
    const ens = 1 + 0.16 * baja + 0.05 * fbm3(v.x * 4, v.y * 6, v.z * 4, 2, 31);
    let X = v.x * D * 1.05 * ens - 0.006 * g;
    if (v.x > -0.25 && v.y < -0.2) X -= (v.x + 0.25) * D * 0.8 * Math.min(1, (-v.y - 0.2) / 0.4);
    v.set(X, v.y * Hh * (v.y < 0 ? largo : 1.04), v.z * W * 1.15 * ens * (1 + 0.04 * lado));
  });
  const m = new THREE.MeshPhysicalMaterial({ color: pelo.color.clone().multiplyScalar(0.92), roughness: 0.62, sheen: 0.25, sheenRoughness: 0.5, sheenColor: pelo.color.clone().lerp(BLANCO, 0.25), side: THREE.DoubleSide });
  pon(G, geo, m, 0, 0, 0);
}

// ── Personas ───────────────────────────────────────────────────────────────
// Figura de proporciones reales: polo, pantalón con raya, zapatos con suela; codo y rodilla.
// Con un avatar realista (o.avatar, de avatares-3d.js) sólo se arma el esqueleto guía —los mismos pivotes, con los largos
// del avatar y sin mallas— y cada cuadro el avatar copia su pose: gestos, postura, marcha y mirada son los mismos.
function bipedo(e, m1, m2, o) {
  const av = o.avatar || null;
  const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0);
  const L1 = av ? av.medidas.L1 : 0.5 * o.s, L2 = av ? av.medidas.L2 : 0.5 * o.s, PIE = av ? av.medidas.PIE : 0.1 * o.s, H = L1 + L2 + PIE;
  const s = L1 + L2;
  const M = medidas(av ? av.medidas.Ht : o.Ht, H, !!o.nino);
  if (av) { Object.assign(M, av.medidas.M); g.add(av.grupo); }
  let piel, pelo, zapato, suela, camisa, pantalon;
  if (!av) {
    piel = pielM(o.piel); pelo = new THREE.MeshPhysicalMaterial({ color: col(o.pelo), roughness: 0.55, sheen: 0.7, sheenRoughness: 0.35, sheenColor: col(o.pelo).lerp(BLANCO, 0.4) });
    zapato = new THREE.MeshPhysicalMaterial({ color: col(o.zapato), roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    suela = plastico(o.suela || "#ebe6dc", 0.7);
    camisa = tela(tono(m1, e, o.camisa, "color", { roughness: 0.7 }), e); pantalon = tela(tono(m2, e, o.pantalon, "color2", { roughness: 0.75 }), e, 0.86);
  }
  const cad = [], rod = [], tob = [];
  for (const l of [1, -1]) {
    const c = piv(raiz, 0, H, l * M.zh), r = piv(c, 0, -L1, 0), tb = piv(r, 0, -L2, 0);
    if (!av) piernaHumana(c, r, tb, M, L1, L2, PIE, { pantalon, piel, zapato, suela, corto: o.corto, media: plastico("#f4f2ee", 0.9) });
    cad.push(c); rod.push(r); tob.push(tb);
  }
  const tronco = piv(raiz, 0, H, 0);
  const torso = av ? null : torsoHumano(tronco, M, camisa, pantalon, piel).torso;
  const cab = piv(tronco, M.cabX ?? -0.005 * M.g, M.cabY, 0);
  const { ojos, cara } = av ? { ojos: [], cara: null } : cabezaHumana(cab, M, piel, pelo, { iris: o.iris, volumen: o.volumen, viva: true, peinado: o.peinado, cejaFina: o.peinado === "melena" || o.peinado === "mono" });
  const hom = [], codo = [], manos = [];
  for (const l of [1, -1]) {
    const h = piv(tronco, M.hombroX ?? -0.01 * M.g, M.hombroY, l * M.zs), c = piv(h, 0, -M.Lu, 0);
    manos.push(av ? piv(c, 0, -M.Lf, 0) : brazoHumano(h, c, M, l, camisa, piel));
    hom.push(h); codo.push(c);
  }
  const fruta = pon(codo[0], Geo.esf(0.042 * M.g, 18, 14), new THREE.MeshPhysicalMaterial({ color: col("#d8452f"), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }), av ? 0.05 * M.g : 0.01 * M.g, -M.Lf - 0.55 * M.Lh, av ? 0 : -0.04 * M.g);
  fruta.visible = false;
  // Índice estirado (señalar): se muestra sólo en ese gesto; la mano se acorta como un puño.
  const dedos = av ? [] : manos.map((q) => { const d = pon(q, Geo.cap(0.0075 * M.g, 0.055 * M.g, 8), piel, 0.004 * M.g, -M.Lh * 0.78, 0); d.visible = false; return d; });
  const manoMalla = av ? [] : manos.map((q) => q.children[0]);
  // Detalle del color de acento: el cuello del polo.
  if (!av && o.acento) { const cuello = tronco.children.find((m) => m.geometry && m.geometry.type === "TorusGeometry"); if (cuello) cuello.material = tela(mat(o.acento), e, 0.7); }
  const alto = M.Ht, espalda = 0.118 * M.g;
  // Lo que el avatar copia del esqueleto guía, y lo que el guía no tiene: giro del antebrazo, muñeca y dedos.
  const guia = { raiz, cad, rod, tob, tronco, cab, hom, codo, H };
  const mAv = { giro: [0.25, 0.25], muneca: [0, 0], vaiven: [0, 0], dedos: [{ reposo: 1 }, { reposo: 1 }], resp: 0, arrastre: [new THREE.Vector3(), new THREE.Vector3()] };
  // Las personas mayores andan con pasos más cortos y un poco encorvadas (la cabeza compensa a medias).
  const ENC = o.mayor ? 0.09 : 0, A = o.mayor ? 0.34 : 0.42, cadencia = o.cadencia * (o.mayor ? 0.88 : 1), k = vel0(e);
  // Ropa de tiempos antiguos (vestuario-3d.js) y el bebé en brazos: se arman sobre el mismo esqueleto guía.
  const fem = av ? (AVATARES[av.clave] || {}).genero === "f" : o.peinado === "melena" || o.peinado === "mono";
  let ropaT = null;
  try { ropaT = o.vestuario ? vestir({ raiz, cad, rod, tob, tronco, cab, hom, M, L1, L2, PIE, H, av, nino: !!o.nino, fem, e }, o.vestuario) : null; }
  catch (err) { console.error("[actores] el vestuario falló; va con su ropa", err); ropaT = null; }
  if (o.barba && !(av && av.barba)) { try { cab.add(barbaDe(av, cab, tronco, M, H, L1, L2, PIE, o.barba)); } catch (err) { console.error("[actores] la barba falló", err); } }
  // Bastón del profeta: la posición sigue a la mano derecha, pero siempre vertical y con la base en el suelo
  // (la misma regla que sujetador() de piezas-escena-3d.js para los objetos largos). Se pone en cada cuadro (ponerBaston).
  let baston = null;
  if (o.baston) {
    const madera = new THREE.MeshPhysicalMaterial({ color: col("#6b4a2e"), roughness: 0.75 });
    const largo = M.Ht * 1.05;
    baston = new THREE.Group();
    baston.name = "baston";
    baston.add(malla(new THREE.CylinderGeometry(0.014 * M.g, 0.017 * M.g, largo, 10), madera, 0, largo / 2, 0));
    g.add(baston);
  }
  const _pb = new THREE.Vector3();
  function ponerBaston() {
    if (!baston) return;
    // la mano en el marco del actor (sin depender del mundo): raiz → tronco → hombro → codo → mano
    manos[0].updateWorldMatrix(true, false);
    g.updateWorldMatrix(true, false);
    _pb.set(0.02 * M.g, -0.05 * M.g, 0).applyMatrix4(manos[0].matrixWorld);
    g.worldToLocal(_pb);
    baston.position.set(_pb.x, -1.2, _pb.z);      // base en el suelo (pies en y = -1.2), vertical
    baston.rotation.set(0, 0, 0);
  }
  let bebe = null;
  if (o.bebe) {
    try {
      bebe = crearBebe(e);
      // acostado en el antebrazo derecho (la cabeza del lado de la cámara, +z), la cara hacia la madre
      bebe.grupo.position.set(0.2 * M.g, M.pechoY - 0.1 * M.g, 0.0);
      bebe.grupo.rotation.set(0, -PI / 2, 0.22);
      bebe.grupo.scale.setScalar(M.nino ? 0.8 : 1);
      tronco.add(bebe.grupo);
    } catch (err) { console.error("[actores] el bebé en brazos falló", err); bebe = null; }
  }

  const ABD0 = av ? 0.17 : 0.1;                        // el avatar tiene caderas y ropa de verdad: los brazos cuelgan un poco más abiertos
  const pose = () => ({ cad: [0, 0], rod: [0, 0], hom: [0, 0], abd: [ABD0, ABD0], gir: [0, 0], codo: [0.18, 0.18], codoX: [0, 0],
    incl: 0, tor: 0, lad: 0, cx: 0, cy: 0, cz: 0, alto: 0, resp: 0, ojos: 1, suelo: true, giro: 0 });
  function aplicar(p) {
    for (let i = 0; i < 2; i++) {
      const l = i ? -1 : 1;
      cad[i].rotation.z = p.cad[i];
      rod[i].rotation.z = p.rod[i];
      tob[i].rotation.z = -(p.cad[i] + p.rod[i]) * 0.85;
      hom[i].rotation.set(-l * p.abd[i], l * p.gir[i], p.hom[i]);
      codo[i].rotation.set(-l * p.codoX[i], 0, p.codo[i]);
    }
    tronco.rotation.set(p.lad, p.tor, -p.incl - ENC);
    cab.rotation.set(p.cx, p.cy, p.cz + ENC * 0.55);
    if (torso) torso.scale.set(1 + p.resp, 1 + p.resp * 0.3, 1 + p.resp * 0.5);
    ojos.forEach((m) => (m.scale.y = p.ojos));
    mAv.resp = p.resp;
    let baja = 0;
    if (p.suelo) {
      const ext = (i) => L1 * Math.cos(p.cad[i]) + L2 * Math.cos(p.cad[i] + p.rod[i]);
      baja = L1 + L2 - Math.max(ext(0), ext(1));
    }
    raiz.position.set(0, -1.2 - baja + p.alto, 0);
    raiz.rotation.set(0, p.giro, 0);
  }
  function andar(p, ph, f) {
    const sn = Math.sin(ph), cs = Math.cos(ph);
    p.cad[0] += A * f * sn; p.cad[1] -= A * f * sn;
    p.rod[0] -= f * (0.08 + 0.75 * Math.max(0, cs)); p.rod[1] -= f * (0.08 + 0.75 * Math.max(0, -cs));
    p.hom[0] -= 0.4 * f * sn; p.hom[1] += 0.4 * f * sn;
    p.codo[0] = p.codo[1] = 0.18 + 0.22 * f;
    p.tor = 0.08 * f * sn; p.incl = 0.04 * f; p.cy *= 1 - f;
  }
  function correr(p, ph) {
    const sn = Math.sin(ph), cs = Math.cos(ph - 0.5);
    p.cad = [0.15 + 0.66 * sn, 0.15 - 0.66 * sn];
    p.rod = [-(0.25 + 1.35 * Math.max(0, cs)), -(0.25 + 1.35 * Math.max(0, -cs))];
    p.hom = [-0.85 * sn, 0.85 * sn]; p.codo = [1.5, 1.5]; p.abd = [0.12, 0.12];
    p.incl = 0.2; p.cy = 0; p.cz = 0.12;
    p.alto = 0.1 * s * Math.abs(sn);
  }
  function saltar(p, t) {
    const u = ciclo(t, PERFIL.salto);
    let ag = 0, rec = 0, h = 0;
    if (u < 0.25) ag = suave(u / 0.25);
    else if (u < 0.32) ag = 1 - suave((u - 0.25) / 0.07);
    else if (u < 0.8) { const w = (u - 0.32) / 0.48; h = 4 * w * (1 - w); rec = Math.sin(PI * w); }
    else ag = 0.8 * Math.sin((PI * (u - 0.8)) / 0.2);
    const up = 0.85 * ag + 0.6 * rec, kn = -1.5 * ag - 1.0 * rec;
    p.cad = [up, up]; p.rod = [kn, kn];
    p.incl = 0.42 * ag + 0.05 * rec;
    const br = -0.7 * ag + 2.6 * rec;
    p.hom = [br, br]; p.abd = [0.15 + 0.3 * rec, 0.15 + 0.3 * rec]; p.codo = [0.3, 0.3];
    p.cz = 0.2 * ag; p.cy = 0;
    p.alto = 0.75 * s * h;
  }
  function bailar(p, t) {
    const b = TAU * t, bo = Math.abs(Math.sin(b)), al = Math.sin(b);
    p.cad = [0.12 + 0.3 * Math.max(0, al), 0.12 + 0.3 * Math.max(0, -al)];
    p.rod = [-0.25 - 0.3 * bo - 0.55 * Math.max(0, al), -0.25 - 0.3 * bo - 0.55 * Math.max(0, -al)];
    p.lad = 0.1 * al; p.tor = 0.3 * Math.sin(b / 2 + 0.3); p.incl = 0.05;
    // brazos abiertos con el antebrazo hacia arriba, que suben y bajan alternados
    p.abd = [1.25 + 0.45 * al, 1.25 - 0.45 * al];
    p.hom = [0.25 + 0.3 * al, 0.25 - 0.3 * al]; p.codo = [0.15, 0.15];
    p.codoX = [1.35 - 0.35 * al, 1.35 + 0.35 * al];
    p.cz = 0.1 * Math.sin(2 * b); p.cy = 0.25 * Math.sin(b / 2);
  }
  function saludar(p, t) {
    // de cara a la cámara (+z), brazo derecho abierto y antebrazo arriba que va y viene
    p.abd[0] = 1.75; p.hom[0] = 0.15; p.codo[0] = 0.1; p.codoX[0] = 1.25 + 0.42 * Math.sin(TAU * 1.8 * t);
    p.abd[1] = 0.12; p.hom[1] = 0.05;
    p.giro = -0.8; p.cy = -0.2; p.cz = 0.08; p.lad = -0.05;
    p.alto = 0.01 * s * Math.abs(Math.sin(TAU * 0.85 * t));
  }
  function comer(p, t) {
    const w = 0.5 - 0.5 * Math.cos((TAU * t) / 2.4), lleva = suave((w - 0.1) / 0.8);
    p.hom[0] = 0.25 + 0.35 * lleva; p.codo[0] = 0.5 + 1.9 * lleva; p.gir[0] = 0.15 + 0.6 * lleva; p.abd[0] = 0.12;
    p.hom[1] = 0.3; p.codo[1] = 1.1; p.gir[1] = 0.3;
    p.cz = -0.14 * lleva + 0.04 * Math.sin(TAU * 3 * t) * (1 - lleva); p.cy = 0;
    fruta.visible = true;
  }
  // Manos y cara del avatar en las acciones de las escenas animadas (el esqueleto guía no tiene dedos ni cara).
  function avatarEnAccion(accion, t) {
    const sem = 7, d = mAv.dedos;
    mAv.giro[0] = mAv.giro[1] = 0.25; mAv.muneca[0] = mAv.muneca[1] = 0; mAv.vaiven[0] = mAv.vaiven[1] = 0;
    mAv.arrastre[0].set(0, 0, 0); mAv.arrastre[1].set(0, 0, 0);
    d[0] = d[1] = MANO_REPOSO;
    let sonrisa = 0.22, mz = 0, ojosK = 1;
    if (bebe && accion !== "nadar") { d[0] = d[1] = MANO_SUELTA; mAv.giro[0] = mAv.giro[1] = -0.7; mAv.muneca[0] = mAv.muneca[1] = -0.15; sonrisa = 0.45; mz = -0.18; }
    else if (gestoActivo) { d[0] = dedosAv[0] || MANO_SUELTA; d[1] = dedosAv[1] || MANO_SUELTA; mAv.giro[0] = giroAv[0]; mAv.giro[1] = giroAv[1];
      sonrisa = gestoActivo === "ora" ? 0.12 : gestoActivo === "levanta_brazos" || gestoActivo === "abraza" ? 0.7 : 0.3; mz = gestoActivo === "ora" ? -0.2 : 0;
      if (gestoActivo === "ora") {
        // la mano sigue al antebrazo, que sube hacia adentro: se endereza (dedos arriba) y se abre hacia afuera para que las
        // palmas se toquen sin cruzarse
        const A2 = AJ.ora || {};
        ojosK = 0.12;
        mAv.muneca[0] = mAv.muneca[1] = A2.muneca ?? 0.55;
        mAv.vaiven[0] = A2.vaiven ?? 0.45; mAv.vaiven[1] = -(A2.vaiven ?? 0.45);
      } }
    else switch (accion) {
      case "correr": d[0] = d[1] = MANO_CORRER; mAv.giro[0] = mAv.giro[1] = 0.1; sonrisa = 0.1; break;
      case "saludar": d[0] = MANO_ABIERTA; mAv.giro[0] = -0.2; mAv.vaiven[0] = 0.22 * Math.sin(TAU * 1.8 * t); sonrisa = 0.7; break;
      case "bailar": d[0] = d[1] = MANO_SUELTA; sonrisa = 0.75; break;
      case "saltar": d[0] = d[1] = MANO_SUELTA; sonrisa = 0.55; break;
      case "comer": d[0] = MANO_TAZA; mAv.giro[0] = -0.5; sonrisa = 0.1; mz = -0.12; break;
      case "nadar": d[0] = d[1] = MANO_ABIERTA; mAv.giro[0] = mAv.giro[1] = 1.2; sonrisa = 0; break;
      case "dormir": ojosK = 0; sonrisa = 0.12; break;
    }
    av.seguir(guia, mAv);
    const [sx, sy] = sacada(t, sem);
    av.cara({ sonrisa, ojos: ojosK * parpadeo(t, sem), miraY: 0.04 * sx, miraZ: mz + 0.03 * sy, cejas: 0.08 });
  }
  // Gesto que pide el grafo (ora, abraza, señala, levanta los brazos, habla) mientras la escena dice «esperar» o «saludar».
  const GESTOS_POSE = new Set(["ora", "abraza", "senala", "levanta_brazos", "habla"]);
  let gestoActivo = null;
  function gestoQuieto(t) {
    const gm2 = M.g, l0 = hS[0], l1 = hS[1], Lb = M.Lu + M.Lf;
    switch (o.gesto) {
      case "ora": {
        // palmas juntas frente al pecho, dedos hacia arriba: muñecas separadas el grosor de dos manos, codos abajo y
        // adelante (los antebrazos van por delante del manto); la cabeza se inclina
        const A2 = AJ.ora || {}, y = M.pechoY - (A2.y ?? 0.0) * gm2, x = (A2.x ?? 0.22) * gm2, z = (A2.z ?? 0.035) * gm2;
        brazo(0, x, y, z, 0.35, -1, 0.35, "abierta", A2.giro ?? 0.0, MANO_ORA);
        brazo(1, x, y, -z, 0.35, -1, -0.35, "abierta", A2.giro ?? 0.0, MANO_ORA);
        return { cz: -0.22, incl: 0.05 };
      }
      case "abraza": {
        // brazos abiertos hacia adelante, como rodeando a alguien (sube y baja apenas)
        const r = 0.01 * gm2 * Math.sin(TAU * 0.4 * t);
        brazo(0, 0.33 * gm2, M.pechoY - 0.06 * gm2 + r, 0.05 * gm2, 0.1, -0.4, 1, "abierta", 0.6, MANO_SUELTA);
        brazo(1, 0.31 * gm2, M.pechoY - 0.02 * gm2 + r, -0.07 * gm2, 0.1, -0.4, -1, "abierta", 0.6, MANO_SUELTA);
        return { cz: -0.05, incl: 0.08 };
      }
      case "senala": {
        // el brazo derecho apunta adelante y un poco arriba, hacia el lado de la cámara
        const dir = new THREE.Vector3(0.85, 0.22 + 0.02 * Math.sin(TAU * 0.3 * t), 0.4).normalize().multiplyScalar(0.95 * Lb).add(l0);
        brazo(0, dir.x, dir.y, dir.z, -0.2, -1, 0.7, "indice", 0.9, MANO_INDICE);
        return { cz: 0.04, incl: 0 };
      }
      case "levanta_brazos": {
        const b = 0.03 * Lb * Math.sin(TAU * 1.1 * t);
        brazo(0, l0.x + 0.08 * gm2, l0.y + 0.82 * Lb + b, l0.z + 0.34 * Lb, 0.1, -0.4, 1, "abierta", 0.2, MANO_ABIERTA);
        brazo(1, l1.x + 0.08 * gm2, l1.y + 0.82 * Lb - b, l1.z - 0.34 * Lb, 0.1, -0.4, -1, "abierta", 0.2, MANO_ABIERTA);
        return { cz: 0.12, incl: -0.02 };
      }
      case "habla": {
        const beat = Math.pow(Math.abs(Math.sin(TAU * 0.9 * t)), 3);
        brazo(0, 0.27 * gm2, M.cinturaY + 0.08 * gm2 + 0.05 * gm2 * beat, 0.16 * gm2, -0.5, -1, 0.7, "abierta", 0.1 - 0.5 * beat, MANO_SUELTA);
        reposo(1, {});
        return { cz: 0.02 * beat, incl: 0 };
      }
    }
    return null;
  }
  function animar(accion, t) {
    animar0(accion, t);
    gestoActivo = null;
    if (!bebe && o.gesto && GESTOS_POSE.has(o.gesto) && (accion === "esperar" || accion === "saludar" || accion === "girar")) {
      reposo(0, {}); reposo(1, {});
      const q = gestoQuieto(t);
      if (q) {
        cab.rotation.z += q.cz; tronco.rotation.z -= q.incl;
        resolverBrazo(0, 1); resolverBrazo(1, 1);
        gestoActivo = o.gesto;
      }
    }
    if (bebe && accion !== "nadar") { cuna(); bebe.animar(accion === "esperar" || accion === "saludar" ? "esperar" : "dormir", t); }
    if (av) avatarEnAccion(accion, t);
    if (ropaT) ropaT.mover();
    ponerBaston();
  }
  // Brazos en cuna (por IK, en el marco del tronco): el derecho sostiene la cabeza en el pliegue del codo y el
  // izquierdo, por debajo. Los brazos ya no se balancean al caminar.
  function cuna() {
    const gm2 = M.g, y = M.pechoY - 0.1 * gm2;
    brazo(0, 0.25 * gm2, y - 0.07 * gm2, -0.07 * gm2, -0.25, -0.7, 1, "abierta", -0.7, MANO_SUELTA);
    brazo(1, 0.28 * gm2, y - 0.13 * gm2, 0.07 * gm2, -0.35, -0.8, -1, "abierta", -0.7, MANO_SUELTA);
    resolverBrazo(0, 1); resolverBrazo(1, 1);
  }
  function animar0(accion, t) {
    const p = pose(), { s: sr, f } = recorrido(accion, t);
    p.resp = 0.018 * Math.sin(TAU * 0.3 * t);
    p.hom = [0.04 * Math.sin(TAU * 0.3 * t), 0.04 * Math.sin(TAU * 0.3 * t + 1)];
    p.cy = 0.3 * Math.sin(TAU * 0.07 * t + 0.5);
    p.lad = 0.02 * Math.sin(TAU * 0.13 * t);
    fruta.visible = false;
    switch (accion) {
      case "caminar": case "cruzar": case "llegar": case "irse": andar(p, TAU * cadencia * k * sr, f); break;
      case "correr": correr(p, TAU * 1.45 * k * t); break;
      case "saltar": saltar(p, t); break;
      case "bailar": bailar(p, t); break;
      case "saludar": saludar(p, t); break;
      case "comer": comer(p, t); break;
      case "dormir": {
        p.abd = [0.14, 0.14]; p.codo = [0.25, 0.3]; p.hom = [0.05, 0.05];
        p.cad = [0.05, 0.12]; p.rod = [-0.1, -0.3]; p.ojos = 0.15; p.cy = -0.4; p.cz = 0; p.lad = 0;
        p.resp = 0.05 * Math.sin(TAU * 0.22 * t); p.suelo = false;
        aplicar(p);
        raiz.rotation.set(0, 0, PI / 2);
        raiz.position.set(alto / 2, -1.2 + espalda, 0);
        return;
      }
      case "nadar": {
        const ph = TAU * 0.75 * k * t, pat = Math.sin(TAU * 2.2 * k * t);
        p.hom = [PI - ph, TAU - ph]; p.abd = [0.25, 0.25]; p.codo = [0.35, 0.35];
        p.cad = [0.22 * pat, -0.22 * pat]; p.rod = [-0.25, -0.25];
        p.cz = 0.75; p.cy = 0; p.lad = 0; p.suelo = false;
        aplicar(p);
        raiz.rotation.set(0.22 * Math.sin(ph), 0, -PI / 2);
        raiz.position.set(-alto / 2, -1.08, 0);
        return;
      }
    }
    aplicar(p);
  }
  // ── Cine: postura, gesto, mirada, emoción y boca de un personaje que conversa ──
  // actuar(st) no toca grupo.position ni grupo.rotation (los pone cine-3d.js, que ya los dejó antes de llamar).
  // st = { accion, postura («de_pie» | «sentado»), t (s desde que empezó la escena), tg (s del video: parpadeo),
  //   semilla, emocion, mira (Vector3 del mundo o null), objetivo (Vector3 del mundo: a qué señala o presenta),
  //   boca { abre, ancho, redondo, f, m } (visemas ya mezclados), voz (0..1: está hablando),
  //   asiento (alto del asiento en m), mesa (true: las manos van sobre una mesa), paso (m caminados) y marcha (0..1),
  //   entra (0..1: cuánto del gesto ya entró) }
  // Los brazos van por IK de dos huesos hacia la muñeca de cada gesto (en el marco del tronco), así la mezcla
  // entre gestos es una mezcla de posiciones de la mano y nunca de ángulos sueltos.
  const Lbr = M.Lu + M.Lf, gm = M.g, hS = hom.map((h) => h.position.clone());
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3();
  const _m4 = new THREE.Matrix4(), _eu = new THREE.Euler(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion();
  const muneca = [new THREE.Vector3(), new THREE.Vector3()], polo = [new THREE.Vector3(), new THREE.Vector3()];
  const forma = ["abierta", "abierta"], previa = { m: [new THREE.Vector3(), new THREE.Vector3()], p: [new THREE.Vector3(), new THREE.Vector3()], f: ["abierta", "abierta"], d: [null, null], g: [0, 0], v: [0, 0] };
  // Sólo para el avatar: forma de los dedos ({ forma: peso }), giro del antebrazo (rad, + palma abajo) y vaivén de la muñeca.
  const dedosAv = [null, null], giroAv = [0, 0], vaivenAv = [0, 0], dedosMezcla = [{}, {}];
  const antes = [new THREE.Vector3(), new THREE.Vector3()], RETRASO = 0.09;   // la mano va un poco detrás de la muñeca
  const hash01 =(n, s) => { let h = Math.imul((n | 0) ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(s | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  // [sonrisa, cejas arriba, ceño, asimetría de cejas, ojos abiertos, cabeza ladeada]
  const EMOCION = { neutral: [0.08, 0, 0, 0, 1, 0], amable: [0.45, 0.18, -0.15, 0, 0.96, 0.04], curioso: [0.12, 0.55, -0.1, 0.35, 1.08, 0.1],
    entusiasmado: [0.8, 0.55, -0.1, 0, 1.08, 0], serio: [-0.14, -0.3, 0.55, 0, 0.94, 0], pensativo: [-0.04, 0.12, 0.35, 0.45, 0.9, 0.08], feliz: [1, 0.3, -0.1, 0, 0.86, 0.03] };
  // Parpadeo: uno cada ~3,9 s en un punto que sale de la semilla (cierra en 60 ms, abre en 110 ms); a veces doble.
  function parpadeo(t, sem) {
    const T = 3.9, n = Math.floor(t / T);
    let c = 0;
    for (let k = n - 1; k <= n; k++) {
      const t0 = k * T + 0.3 + hash01(k, sem) * (T - 0.8), dobles = hash01(k, sem + 3) < 0.2 ? [t0, t0 + 0.32] : [t0];
      for (const a of dobles) { const d = t - a; if (d >= 0 && d < 0.17) c = Math.max(c, d < 0.06 ? d / 0.06 : 1 - (d - 0.06) / 0.11); }
    }
    return 1 - 0.94 * suave(c);
  }
  // Microsacadas: la mirada salta un poco cada ~1,3 s (60 ms de viaje).
  const sacada = (t, sem) => { const T = 1.3, n = Math.floor(t / T), k = suave((t - n * T) / 0.06); return [mez(hash01(n - 1, sem) - 0.5, hash01(n, sem) - 0.5, k), mez(hash01(n - 1, sem + 9) - 0.5, hash01(n, sem + 9) - 0.5, k)]; };
  // Muñeca y polo (hacia dónde va el codo) de cada brazo en el marco del tronco. i = 0 derecho (+z), 1 izquierdo.
  // giro y dedos sólo los usa el avatar: giro = pronación del antebrazo (0 = pulgar arriba con el codo doblado,
  // + palma hacia abajo, − palma hacia arriba); dedos = forma de MANOS_AV (por omisión, la mano suelta).
  function brazo(i, x, y, z, px, py, pz, mano = "abierta", giro = 0.25, dedos = null) {
    muneca[i].set(x, y, z); polo[i].set(px, py, pz); forma[i] = mano;
    giroAv[i] = giro; vaivenAv[i] = 0; dedosAv[i] = dedos || (mano === "puno" ? MANO_PUNO : mano === "indice" ? MANO_INDICE : MANO_REPOSO);
  }
  function reposo(i, st) {
    const l = i ? -1 : 1, S = hS[i];
    if (st.postura === "sentado") {
      if (st.mesa) brazo(i, (av ? 0.31 : 0.34) * gm, (av ? 0.25 : 0.2) * gm, l * 0.13 * gm, -0.6, -1, l * 0.6, "abierta", 1.35);   // el avatar tiene mano con grosor: la muñeca va más alta
      else brazo(i, 0.25 * gm, 0.08 * gm, l * 0.1 * gm, -1, -0.4, l * 0.6, "abierta", 1.3);
    } else if (av) brazo(i, S.x + 0.07 * Lbr, S.y - 0.972 * Lbr, S.z + l * 0.075 * gm, -1, -0.25, l * 0.35, "abierta", 0.3);   // codo hacia atrás, palma al muslo
    else brazo(i, S.x + 0.035 * gm, S.y - 0.965 * Lbr, S.z + l * 0.035 * gm, -0.4, -0.3, l);
  }
  function juntas(st) {
    if (st.postura === "sentado") { reposo(0, st); reposo(1, st); return; }
    for (let i = 0; i < 2; i++) { const l = i ? -1 : 1; brazo(i, (av ? 0.2 : 0.17) * gm, M.cinturaY - 0.03 * gm, l * 0.035 * gm, -0.6, -1, l * 0.8, "abierta", 1.0); }
  }
  // Un punto del mundo en el marco del tronco.
  const enTronco = (v, out) => tronco.worldToLocal(out.copy(v));
  function gesto(st, t) {
    const sentado = st.postura === "sentado", voz = st.voz || 0, w = TAU * 1.25 * t, pecho = M.pechoY;
    const q = { cx: 0, cy: 0, cz: 0, tor: 0, incl: sentado ? 0.06 : 0, alto: 0, lad: 0 };
    reposo(0, st); reposo(1, st);
    switch (st.accion) {
      case "hablar": {
        const beat = Math.pow(Math.abs(Math.sin(w * 0.8)), 3) * (0.35 + 0.65 * voz);
        brazo(0, 0.27 * gm, M.cinturaY + 0.07 * gm + 0.05 * gm * beat, 0.16 * gm, -0.5, -1, 0.7, "abierta", 0.1 - 0.55 * beat, MANO_SUELTA);
        if (!sentado) brazo(1, 0.15 * gm, M.cinturaY - 0.03 * gm, -0.05 * gm, -0.6, -1, -0.8, "abierta", 0.9);
        q.cz = 0.02 * beat;
        break;
      }
      case "explicar": {
        for (let i = 0; i < 2; i++) {
          const l = i ? -1 : 1, ph = w + i * 1.9;
          brazo(i, (0.29 + 0.03 * Math.sin(ph)) * gm, pecho - 0.1 * gm + 0.045 * gm * Math.sin(ph * 1.3 + 0.5), l * (0.19 + 0.05 * Math.sin(ph)) * gm, -0.3, -1, l * 0.7, "abierta", -0.55 + 0.3 * Math.sin(ph * 1.3 - 0.4), MANO_SUELTA);
        }
        q.tor = 0.06 * Math.sin(w * 0.5); q.cz = 0.015 * Math.sin(w * 0.8);
        break;
      }
      case "levantar_mano": {
        const S = hS[0], sube = suave(t / 0.55);
        const arriba = [S.x + 0.08 * gm, S.y + 0.93 * Lbr, S.z + 0.03 * gm];
        // sube por un arco hacia afuera (no pasa por delante de la cara)
        _a.copy(muneca[0]).lerp(_b.set(...arriba), sube);
        _a.z += 0.2 * gm * Math.sin(PI * sube); _a.x += 0.06 * gm * Math.sin(PI * sube);
        brazo(0, _a.x, _a.y + 0.012 * gm * Math.sin(TAU * 0.9 * t) * sube, _a.z, 0.1, -0.2, 1, "abierta", 0.25 * (1 - sube), sube > 0.5 ? MANO_ABIERTA : MANO_SUELTA);
        q.lad = -0.04 * sube; q.cz = 0.05 * sube;
        break;
      }
      case "saludar": {
        const S = hS[0], ola = Math.sin(TAU * 1.7 * t), sube = suave(t / 0.4) * (1 - suave((t - 2.6) / 0.6));
        _a.set(S.x + 0.12 * gm, S.y + 0.3 * gm + 0.015 * gm * Math.abs(ola), S.z + (0.22 + 0.07 * ola) * gm);
        _b.copy(muneca[0]).lerp(_a, sube);
        brazo(0, _b.x, _b.y, _b.z, 0.1, -1, 1, "abierta", 0.25 * (1 - sube), sube > 0.5 ? MANO_ABIERTA : MANO_SUELTA);
        vaivenAv[0] = 0.3 * ola * sube;
        if (!sentado && sube < 0.99) { _a.set(0.27 * gm, M.cinturaY + 0.08 * gm, 0.16 * gm); muneca[0].lerp(_a, 1 - sube); }
        q.lad = -0.03 * sube; q.cx = 0.05 * sube;
        break;
      }
      case "asentir": {
        juntas(st);
        const golpe = Math.max(0, Math.sin(TAU * t / 2.2)), cabeceo = Math.sin(TAU * 2.4 * t) * Math.pow(golpe, 2);
        q.cz = -0.09 * Math.max(0, cabeceo) + 0.02 * cabeceo;
        break;
      }
      case "pensar": {
        // mano al mentón (puño) y el otro brazo cruzado sosteniendo el codo
        const yM = M.mentonY ?? M.cabY + 0.32 * M.hh - 0.95 * (M.hh / 2);
        if (av) brazo(0, M.cabX + 0.115 * gm, yM - 0.085 * gm, 0.03 * gm, 0.25, -1, 0.3, "puno", -0.2, MANO_MENTON);
        else brazo(0, 0.1 * gm, yM - 0.075 * gm, 0.02 * gm, 0.2, -1, 0.35, "puno");
        brazo(1, 0.2 * gm, M.cinturaY + 0.08 * gm, 0.1 * gm, -0.4, -1, -0.6, "abierta", 1.0);
        q.cz = 0.08; q.cx = 0.06; q.incl = sentado ? 0.08 : 0.03;
        break;
      }
      case "senalar": case "presentar": {
        // brazo hacia el objetivo (pizarra, persona u objeto); señalar con el índice, presentar con la palma abierta
        const i = st.mano ?? 0, l = i ? -1 : 1, S = hS[i];
        if (st.objetivo) {
          enTronco(st.objetivo, _a).sub(S).normalize();
          if (st.accion === "presentar") {
            // palma abierta hacia el lado del objetivo, a la altura de la cintura (aunque el objetivo quede atrás)
            _a.set(Math.max(0.4, _a.x), -0.4, l * Math.max(0.45, Math.abs(_a.z))).normalize();
          } else {
            // señalar: nunca hacia atrás del cuerpo ni cruzando el pecho
            _a.x = Math.max(_a.x, -0.15); _a.y = lim(_a.y, -0.5, 0.6);
            _a.z = l > 0 ? Math.max(_a.z, 0.15) : Math.min(_a.z, -0.15);
            _a.normalize();
          }
          _a.multiplyScalar(Lbr * (st.accion === "senalar" ? 0.96 : 0.86)).add(S);
        } else _a.set(S.x + 0.45 * Lbr, S.y - 0.2 * Lbr, S.z + l * 0.55 * Lbr);
        const ritmo = st.accion === "presentar" ? 0.02 * gm * Math.sin(w * 0.6) : 0;
        brazo(i, _a.x, _a.y + ritmo, _a.z, -0.2, -1, l * 0.7, st.accion === "senalar" ? "indice" : "abierta", st.accion === "senalar" ? 0.9 : -1.2, st.accion === "senalar" ? MANO_INDICE : MANO_ABIERTA);
        if (!sentado && st.accion === "senalar") brazo(1 - i, 0.16 * gm, M.cinturaY + 0.0 * gm, -l * 0.04 * gm, -0.6, -1, -l * 0.8, "abierta", 0.9);
        break;
      }
      case "celebrar": {
        const pum = Math.abs(Math.sin(TAU * 1.4 * t)), sube = suave(t / 0.35);
        for (let i = 0; i < 2; i++) {
          const l = i ? -1 : 1, S = hS[i];
          _a.set(S.x + 0.06 * gm, S.y + (0.8 - 0.1 * pum) * Lbr, S.z + l * 0.36 * Lbr);
          muneca[i].lerp(_a, sube); polo[i].set(0, -0.4, l); forma[i] = "puno"; dedosAv[i] = sube > 0.4 ? MANO_PUNO : MANO_SUELTA; giroAv[i] *= 1 - sube;
        }
        q.cz = 0.08 * sube; q.alto = sentado ? 0 : 0.018 * pum * sube;
        break;
      }
      case "escuchar": {
        juntas(st);
        const k = Math.sin(TAU * t / 3.1);
        q.cx = 0.07; q.cz = -0.035 * Math.max(0, Math.sin(TAU * 2.1 * t)) * Math.max(0, k);
        break;
      }
      default: juntas(st);
    }
    return q;
  }
  // IK de dos huesos (hombro → codo → muñeca) en el marco del tronco: rotaciones del hombro y del codo.
  function resolverBrazo(i, peso) {
    const S = hS[i], Hm = muneca[i], a = M.Lu, b = M.Lf;
    _a.copy(Hm).sub(S);
    const d = lim(_a.length(), Math.abs(a - b) + 0.01, a + b - 0.002);
    _a.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
    _p.copy(polo[i]).addScaledVector(_a, -polo[i].dot(_a));
    if (_p.lengthSq() < 1e-6) _p.set(-_a.y, _a.x, 0);
    _p.normalize();
    _e.copy(S).addScaledVector(_a, x).addScaledVector(_p, h);           // codo
    _b.copy(_e).sub(S).normalize();                                     // brazo (u)
    _c.copy(S).addScaledVector(_a, d).sub(_e).normalize();               // antebrazo (f)
    _f.copy(_c).addScaledVector(_b, -_c.dot(_b));                        // hacia dónde se dobla (x local del hombro)
    if (_f.lengthSq() < 1e-8) _f.copy(_p);
    _f.normalize();
    _p.copy(_b).negate();                                                // y local = -u
    _e.crossVectors(_f, _p);                                             // z local
    _m4.makeBasis(_f, _p, _e);
    _qa.setFromRotationMatrix(_m4);
    const flex = Math.acos(lim(_b.dot(_c), -1, 1));
    _qb.setFromAxisAngle(_Z, flex);
    _qc.copy(hom[i].quaternion); _qd.copy(codo[i].quaternion);
    hom[i].quaternion.copy(_qc).slerp(_qa, peso);
    codo[i].quaternion.copy(_qd).slerp(_qb, peso);
  }
  function actuar(st) {
    const t = st.t || 0, tg = st.tg ?? t, sem = st.semilla || 1, sentado = st.postura === "sentado";
    const emo = EMOCION[st.emocion] || EMOCION.neutral, voz = st.voz || 0, bo = st.boca || {};
    const p = pose();
    fruta.visible = false;
    // respiración y peso
    p.resp = 0.016 * Math.sin(TAU * 0.27 * tg + sem);
    p.lad = 0.012 * Math.sin(TAU * 0.11 * tg + sem * 0.7);
    // postura
    if (sentado) {
      const hip = (st.asiento ?? 0.44) + 0.09 * gm, cad0 = 1.42;
      p.suelo = false; p.alto = hip - H;
      const caida = hip - L1 * Math.cos(cad0) - PIE;
      const fi = caida >= L2 ? 0 : Math.acos(lim(caida / L2, -1, 1));
      const cuelga = caida > L2 + 0.03 ? 0.12 * Math.sin(TAU * 0.6 * tg + sem) : 0;
      p.cad = [cad0 + 0.03, cad0 - 0.02];
      p.rod = [fi - cad0 - 0.03 + cuelga, fi - cad0 + 0.04 - cuelga];
    }
    // caminar (entrar_caminando): piernas y brazos de andar(), que se apagan al llegar
    const marcha = lim(st.marcha || 0);
    if (marcha > 0) andar(p, (TAU * (st.paso || 0)) / (4 * (L1 + L2) * Math.sin(A)), marcha);
    // gesto (torso y cabeza); las manos van por IK. Mientras el gesto entra (k < 1), las muñecas salen del
    // gesto de la escena anterior (accionAntes) y van hacia las del gesto nuevo.
    // Aquí sólo cuenta el cuerpo (cabeza y torso): las muñecas se piden otra vez cuando el tronco ya está puesto en
    // ESTA llamada, así cada cuadro sale sólo de st (no de la pose del cuadro anterior).
    const k = lim(st.entra ?? 1);
    const q = gesto(st, t);
    p.tor += q.tor * k; p.incl += q.incl; p.lad += q.lad * k; p.alto += q.alto;
    // al señalar o presentar, el torso se abre hacia el objetivo (en el marco del grupo, que puso cine-3d.js)
    if ((st.accion === "senalar" || st.accion === "presentar") && st.objetivo) {
      g.worldToLocal(_c.copy(st.objetivo));
      p.tor += lim(Math.atan2(-_c.z, _c.x) * 0.35, -0.45, 0.45) * k;
    }
    // cabeza: emoción, voz y gesto
    const ladeo = emo[5] * (hash01(sem, 5) < 0.5 ? 1 : -1);
    p.cx = q.cx * k + ladeo;
    p.cz = q.cz * k + 0.018 * (bo.abre || 0) * voz;
    p.cy = 0.03 * Math.sin(TAU * 0.37 * tg + sem) * voz;
    // mirada: el tronco gira un cuarto, la cabeza el resto (con tope) y los ojos lo que falta
    let ojoY = 0, ojoZ = 0;
    if (st.mira) {
      aplicar(p);
      g.updateMatrixWorld(true);
      enTronco(st.mira, _a).sub(_b.set(M.ojoX ?? cab.position.x + 0.09 * gm, M.ojoY ?? cab.position.y + 0.07 * gm, 0));
      const yaw = Math.atan2(-_a.z, _a.x), pitch = Math.atan2(_a.y, Math.hypot(_a.x, _a.z));
      const yawC = lim(yaw, -1.25, 1.25);
      p.tor += 0.22 * yawC;
      const cabY = lim(0.78 * yawC, -1.0, 1.0), cabZ = lim(pitch * 0.8, -0.4, 0.35);
      p.cy += cabY; p.cz += cabZ;
      ojoY = lim(yaw - 0.22 * yawC - cabY, -0.38, 0.38); ojoZ = lim(pitch - cabZ, -0.25, 0.25);
    }
    // ojos: emoción × parpadeo
    p.ojos = emo[4] * (1 + 0.06 * voz * (bo.abre || 0)) * parpadeo(tg, sem);
    aplicar(p);
    g.updateMatrixWorld(true);
    // muñecas del gesto (y, mientras entra, mezcladas con las del gesto de la escena anterior)
    if (k < 1) {
      gesto({ ...st, accion: st.accionAntes || "escuchar" }, t);
      for (let i = 0; i < 2; i++) { previa.m[i].copy(muneca[i]); previa.p[i].copy(polo[i]); previa.f[i] = forma[i]; previa.d[i] = dedosAv[i]; previa.g[i] = giroAv[i]; previa.v[i] = vaivenAv[i]; }
    }
    if (av) { gesto(st, t - RETRASO); antes[0].copy(muneca[0]); antes[1].copy(muneca[1]); }
    gesto(st, t);
    // arrastre: la mano se queda atrás de la muñeca en proporción a su velocidad (un instante antes, en el mismo gesto)
    if (av) for (let i = 0; i < 2; i++) mAv.arrastre[i].copy(antes[i]).sub(muneca[i]).multiplyScalar((0.2 / RETRASO) * k * (1 - marcha)).clampLength(0, 0.38);
    if (bebe) {
      // con el bebé en brazos el gesto sólo mueve la cabeza y el torso: los brazos quedan en cuna
      const gm2 = M.g, yb = M.pechoY - 0.1 * gm2;
      brazo(0, 0.25 * gm2, yb - 0.07 * gm2, -0.07 * gm2, -0.25, -0.7, 1, "abierta", -0.7, MANO_SUELTA);
      brazo(1, 0.28 * gm2, yb - 0.13 * gm2, 0.07 * gm2, -0.35, -0.8, -1, "abierta", -0.7, MANO_SUELTA);
      if (av) { mAv.arrastre[0].set(0, 0, 0); mAv.arrastre[1].set(0, 0, 0); }
      bebe.animar(st.accion === "hablar" || st.accion === "explicar" ? "esperar" : "dormir", tg);
    }
    if (k < 1) for (let i = 0; i < 2; i++) {
      const sube = muneca[i].y > previa.m[i].y + 0.15;
      muneca[i].lerp(previa.m[i], 1 - k); polo[i].lerp(previa.p[i], 1 - k); if (k < 0.5) forma[i] = previa.f[i];
      if (sube) muneca[i].z += (i ? -1 : 1) * 0.18 * gm * Math.sin(PI * k);   // la mano sube por fuera, no por la cara
    }
    // brazos por IK (si camina, la IK cede a los brazos de andar)
    for (let i = 0; i < 2; i++) {
      resolverBrazo(i, 1 - marcha);
      if (av) continue;
      const f = forma[i];
      dedos[i].visible = f === "indice";
      manoMalla[i].scale.set(1, f === "abierta" ? 1 : 0.66, f === "abierta" ? 1 : 1.12);
    }
    const [sx, sy] = sacada(tg, sem);
    const abre = lim(bo.abre || 0), son = emo[0];
    // cejas: suben con la emoción y con el énfasis de la voz
    const enfasis = voz * Math.pow(Math.max(0, Math.sin(TAU * 0.45 * tg + sem)), 4) * 0.35;
    if (av) {
      // avatar: dedos, giro del antebrazo y muñeca (mezclados con los del gesto anterior mientras el nuevo entra) y la cara
      for (let i = 0; i < 2; i++) {
        const w = (1 - marcha) * k, wa = (1 - marcha) * (1 - k), D = dedosMezcla[i];
        for (const n in D) D[n] = 0;
        const suma = (F, peso) => { if (peso > 0 && F) for (const n in F) D[n] = (D[n] || 0) + F[n] * peso; };
        suma(dedosAv[i], w); suma(k < 1 ? previa.d[i] : null, wa); suma(MANO_REPOSO, marcha);
        mAv.dedos[i] = D;
        mAv.giro[i] = mez(0.25, k < 1 ? mez(previa.g[i], giroAv[i], k) : giroAv[i], 1 - marcha);
        mAv.vaiven[i] = (k < 1 ? mez(previa.v[i], vaivenAv[i], k) : vaivenAv[i]) * (1 - marcha);
      }
      av.seguir(guia, mAv);
      av.cara({ abre, ancho: bo.ancho || 0, redondo: bo.redondo || 0, f: bo.f || 0, m: bo.m || 0,
        sonrisa: Math.max(0, son) * (1 - 0.5 * abre), triste: Math.max(0, -son) * 2, cejas: emo[1] + enfasis, ceno: emo[2], asim: emo[3] * (hash01(sem, 11) < 0.5 ? 1 : -1),
        ojos: p.ojos, miraY: ojoY + 0.05 * sx, miraZ: ojoZ + 0.035 * sy + (st.accion === "pensar" ? 0.12 : 0) });
      if (ropaT) ropaT.mover();
    ponerBaston();
      return;
    }
    // ojos: mirada y microsacadas
    ojos.forEach((m, j) => { const r0 = m.userData.rot0; m.rotation.set(r0.x, r0.y + ojoY + 0.05 * sx, r0.z + ojoZ + 0.035 * sy - (st.accion === "pensar" ? -0.12 : 0)); });
    // boca: visema × emoción (al hablar la sonrisa baja un poco)
    cara.boca.poner({ abre, ancho: lim(bo.ancho || 0), redondo: lim(bo.redondo || 0), f: lim(bo.f || 0), m: lim(bo.m || 0),
      sonrisa: Math.max(0, son) * (1 - 0.55 * abre), triste: Math.max(0, -son) * 2 });
    cara.cabeza.morphTargetInfluences[0] = lim(abre * 0.95 + (bo.redondo || 0) * 0.15);
    if (ropaT) ropaT.mover();
    ponerBaston();
    for (const c of cara.cejas) {
      c.g.position.y = c.y0 + (emo[1] + enfasis + emo[3] * c.l * 0.5 - 0.35 * Math.max(0, emo[2])) * 0.0075 * cara.g;
      c.g.rotation.x = c.l * (0.3 * Math.max(0, -emo[2]) - 0.4 * Math.max(0, emo[2]));
    }
  }
  // Alturas útiles para encuadrar (m sobre el piso, de pie): ojos y tope de la cabeza; cadera.
  const medidasCine = { ojos: M.Ht - 0.5 * M.hh + (M.nino ? -0.1 : 0) * (M.hh / 2), tope: M.Ht + 0.03 * gm, cadera: H, muslo: 0.09 * gm, hombros: M.hombroY + H };
  if (av) Object.assign(medidasCine, av.medidas.cine);

  animar("esperar", 0);
  return { grupo: g, animar, alto, largo: 0.62 * s, ancho: 0.95 * s, clase: "persona",
    vel: { caminar: 4 * (L1 + L2) * Math.sin(A) * cadencia, correr: 4 * (L1 + L2) * Math.sin(0.66) * 1.45 * 1.1, nadar: 1.1 * s },
    actuar, cine: medidasCine };
}
const _Z = new THREE.Vector3(0, 0, 1);
// Formas de mano del avatar: pesos sobre las de avatares-3d.js (reposo, abierta, puno, indice, taza).
// Ajustes de prueba por gesto (window.__ESTUDIO_AJUSTES.gestos = { ora: { x, y, z, giro, muneca, vaiven } }).
const AJ = (window.__ESTUDIO_AJUSTES && window.__ESTUDIO_AJUSTES.gestos) || {};
const MANO_ORA = { abierta: 0.85, reposo: 0.15 };
const MANO_REPOSO = { reposo: 1 }, MANO_ABIERTA = { abierta: 1 }, MANO_SUELTA = { abierta: 0.55, reposo: 0.45 }, MANO_PUNO = { puno: 1 }, MANO_INDICE = { indice: 1 },
  MANO_TAZA = { taza: 1 }, MANO_CORRER = { puno: 0.55, reposo: 0.45 }, MANO_MENTON = { puno: 0.6, taza: 0.4 };

// ── Cuadrúpedos ────────────────────────────────────────────────────────────
// Patas en orden [delantera der., delantera izq., trasera der., trasera izq.]; der. = +z (lado de la cámara).
const FASES = { paso: [0.75, 0.25, 0.5, 0], trote: [0, 0.5, 0.5, 0], galope: [0.55, 0.68, 0, 0.12] };
function cuadrupedo(e, o) {
  const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), cuerpo = piv(raiz, 0, o.H, 0);
  const sy = o.sy || 1, sz = o.sz || 1;
  const torso = o.torso ? pon(cuerpo, o.torso, o.mc) : pon(cuerpo, Geo.cap(o.rc, o.lc, 20), o.mc, 0, o.oy, 0, { rz: PI / 2, s: [sy, 1, sz] });
  const patas = [];
  for (const [fx, l] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const del = fx > 0, sup = piv(cuerpo, fx * o.xp, 0, l * o.zp), r1 = del ? o.r1 : o.r1h || o.r1;
    if (o.pataSup) o.pataSup(sup, del, l); else pon(sup, Geo.cap(r1, o.L1 * 0.75, 10), o.mp1 || o.mc, 0, -o.L1 * 0.42, 0);
    const inf = piv(sup, 0, -o.L1, 0);
    if (o.pataInf) o.pataInf(inf, del, l); else pon(inf, Geo.cap(o.r2, Math.max(0.02, o.L2 - o.r2), 10), o.mp2 || o.mp1 || o.mc, 0, -o.L2 / 2, 0);
    o.pie(inf, o.L2, del);
    patas.push({ sup, inf, x: fx * o.xp, del });
  }
  const cuello = piv(cuerpo, o.cx, o.cy, 0);
  if (o.cuelloGeo) pon(cuello, o.cuelloGeo, o.mcu || o.mc); else pon(cuello, Geo.cap(o.cr, o.cl, 14), o.mcu || o.mc, 0, o.cl / 2 + o.cr * 0.4, 0, { s: [1, 1, o.csz || 1] });
  const cabeza = piv(cuello, 0, o.cL, 0);
  const partes = o.cabeza(cabeza) || {};
  const cola = piv(cuerpo, o.colx, o.coly, 0);
  partes.cola = o.cola(cola) || [cola];
  if (o.extra) o.extra(cuerpo, cuello);
  const ojos = partes.ojos || [], k = vel0(e);
  const hup = o.trasera ? o.trasera[0] : 0.2, hlow = o.trasera ? o.trasera[1] : -0.35;
  const yCuerpo = o.oy - o.rc * sy;
  const contacto = [[o.lc / 2 + o.rc * 0.4, o.oy - o.rc * sy * 0.8], [-(o.lc / 2 + o.rc * 0.4), o.oy - o.rc * sy * 0.8], [0, yCuerpo]];

  function aplicar(p) {
    cuerpo.rotation.z = p.pitch;
    patas.forEach((q, i) => { q.sup.rotation.z = p.up[i]; q.inf.rotation.z = p.low[i]; });
    cuello.rotation.set(0, p.cuY, -o.cang + p.cu);
    cabeza.rotation.set(0, 0, o.cang - p.cu - p.pitch + p.ca);
    cola.rotation.set(0, p.coY, p.coZ);
    if (o.torso) torso.scale.set(1, 1 + p.resp, 1 + p.resp); else torso.scale.set(sy * (1 + p.resp), 1, sz * (1 + p.resp));
    ojos.forEach((m) => (m.scale.y = p.ojos));
    if (p.agua != null) { raiz.position.y = p.agua; return; }
    const sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
    let min = Infinity;
    patas.forEach((q, i) => {
      const a = p.up[i], b = p.low[i], L = o.L2 + o.P;
      const x = q.x + o.L1 * Math.sin(a) + L * Math.sin(a + b), y = -o.L1 * Math.cos(a) - L * Math.cos(a + b) - (o.rp || 0.06) * Math.abs(Math.sin(a + b + p.pitch));
      min = Math.min(min, x * sp + y * cp);
    });
    for (const [x, y] of contacto) min = Math.min(min, x * sp + y * cp);
    raiz.position.y = -1.2 - o.H - min + p.alto;
  }
  function marcha(p, ph, f, fases, gg) {
    for (let i = 0; i < 4; i++) {
      const a = ph + TAU * fases[i];
      p.up[i] += gg.A * f * Math.sin(a);
      p.low[i] -= gg.B * f * Math.max(0, Math.cos(a));
    }
    p.cu += 0.05 * f * Math.sin(2 * ph);
    p.cuY *= 1 - f;
  }
  function animar(accion, t) {
    const { s: sr, f } = recorrido(accion, t);
    const p = { up: [0, 0, hup, hup], low: [0, 0, hlow, hlow], pitch: 0, cu: 0, cuY: 0.22 * Math.sin(TAU * 0.06 * t + 1), ca: 0,
      coY: 0.12 * Math.sin(TAU * 0.4 * t), coZ: 0, alto: 0, resp: 0.02 * Math.sin(TAU * 0.35 * t), ojos: 1, agua: null };
    switch (accion) {
      case "caminar": case "cruzar": case "llegar": case "irse":
        marcha(p, TAU * o.paso.c * k * sr, f, FASES.paso, o.paso);
        break;
      case "correr": {
        const ph = TAU * o.carrera.c * k * t;
        marcha(p, ph, 1, FASES[o.carrera.tipo], o.carrera);
        if (o.carrera.tipo === "galope") { p.pitch = 0.08 * Math.sin(ph + 1.2); p.alto = 0.05 * o.H * (1 + Math.sin(2 * ph)); }
        else p.alto = 0.035 * o.H * Math.abs(Math.sin(2 * ph));
        p.cu += 0.08 * Math.sin(ph); p.coZ = -0.25; p.coY = 0.1 * Math.sin(ph);
        break;
      }
      case "saltar": {
        const u = ciclo(t, PERFIL.salto);
        let ag = 0, vu = 0, h = 0, w = 0;
        if (u < 0.25) ag = suave(u / 0.25);
        else if (u < 0.32) ag = 1 - suave((u - 0.25) / 0.07);
        else if (u < 0.8) { w = (u - 0.32) / 0.48; h = 4 * w * (1 - w); vu = Math.sin(PI * w); }
        else ag = 0.8 * Math.sin((PI * (u - 0.8)) / 0.2);
        p.up = [-0.35 * ag + 0.75 * vu, -0.35 * ag + 0.65 * vu, hup + 0.55 * ag - 0.75 * vu, hup + 0.55 * ag - 0.65 * vu];
        p.low = [0.7 * ag - 0.5 * vu, 0.7 * ag - 0.5 * vu, hlow - 0.8 * ag + 0.35 * vu, hlow - 0.8 * ag + 0.35 * vu];
        p.pitch = h > 0 ? 0.22 * Math.cos(PI * w) : -0.05 * ag;
        p.cu = 0.1 * vu; p.cuY = 0; p.coZ = 0.3 * vu;
        p.alto = o.salto * h;
        break;
      }
      case "comer": {
        // c = [baja el cuello, baja la cabeza, inclina el cuerpo, dobla las patas delanteras]
        const c = o.comer, fl = c[3] || 0;
        p.cu = -c[0]; p.ca = -c[1] + 0.07 * Math.sin(TAU * 2.2 * t); p.cuY = 0;
        p.pitch = -(c[2] || 0);
        p.up[0] = c[2] - fl * 0.55 + 0.12; p.up[1] = c[2] - fl * 0.55 - 0.08;
        p.low[0] = p.low[1] = fl;
        p.up[2] += c[2]; p.up[3] += c[2];
        break;
      }
      case "dormir": {
        const d = o.dormir;
        p.up = [d[0], d[0], d[2], d[2]]; p.low = [d[1], d[1], d[3], d[3]];
        p.cu = -d[4]; p.ca = -0.15; p.cuY = 0.25; p.ojos = 0.12;
        p.resp = 0.045 * Math.sin(TAU * 0.25 * t); p.coY = 1.0; p.coZ = 0.9;
        break;
      }
      case "nadar": {
        const ph = TAU * 1.5 * k * t;
        for (let i = 0; i < 4; i++) {
          const a = ph + (i % 2 ? PI : 0) + (i > 1 ? PI / 2 : 0);
          if (i < 2) { p.up[i] = 0.75 + 0.6 * Math.sin(a); p.low[i] = -0.15 - 1.0 * Math.max(0, Math.cos(a)); }
          else { p.up[i] = -0.35 + 0.35 * Math.sin(a); p.low[i] = -0.25; }
        }
        p.pitch = 0.14; p.cu = 0.35; p.ca = 0.05; p.cuY = 0; p.coZ = -0.7; p.coY = 0.2 * Math.sin(ph);
        p.agua = -1.1 - (o.H + o.oy) + 0.02 * Math.sin(2 * ph);
        break;
      }
      default:
        if (accion === "esperar" && o.sentado) {
          const sd = o.sentado;
          p.pitch = sd[0];
          p.up[0] = p.up[1] = -sd[0]; p.up[2] = p.up[3] = sd[1]; p.low[2] = p.low[3] = sd[2];
          p.cu = -sd[0] * 0.9;
        }
    }
    if (o.anim) o.anim(accion, t, p, partes);
    aplicar(p);
  }
  animar("esperar", 0);
  const H = o.alto, Lp = o.largo;
  return { grupo: g, animar, alto: H, largo: Lp, ancho: 2 * (o.zp + o.r1h + 0.05), clase: "animal_tierra",
    vel: { caminar: 4 * (o.L1 + o.L2) * Math.sin(o.paso.A) * o.paso.c, correr: 4 * (o.L1 + o.L2) * Math.sin(o.carrera.A) * o.carrera.c * 1.25, nadar: 0.6 * o.H } };
}

// Almohadilla con tres dedos (perro, gato), planta plana a -L2 - h.
function pataGeo(r, h, L2, adelante) {
  const y0 = -L2 - h, partes = [];
  const base = deformar(new THREE.SphereGeometry(1, 18, 12), (v) => { v.set(v.x * r * 1.2, Math.max(v.y, -0.85) * r * 0.62, v.z * r * 0.95); });
  base.translate(adelante, y0 + r * 0.53, 0);
  partes.push(base);
  for (const dz of [-0.5, 0, 0.5]) {
    const d = deformar(new THREE.SphereGeometry(1, 12, 8), (v) => { v.set(v.x * r * 0.42, Math.max(v.y, -0.8) * r * 0.36, v.z * r * 0.36); });
    d.translate(adelante + r * (dz ? 0.95 : 1.12), y0 + r * 0.29, dz * r * 0.92);
    partes.push(d);
  }
  return fusionar(partes);
}
const pata = (m, r, h, adelante = 0.02) => (inf, L2) => pon(inf, pataGeo(r, h, L2, adelante), m);
// Casco: tronco de cono que se abre abajo, con la corona redondeada y la planta plana.
const casco = (m, r, h) => (inf, L2) => pon(inf, deformar(cuerpoE([[-L2 - h, r * 1.05, r * 1.15, r * 0.12], [-L2 - h * 0.45, r * 0.95, r * 1.0, r * 0.05], [-L2 + h * 0.05, r * 0.82, r * 0.82]], { seg: 20, kTapa0: 0.05, kTapaN: 0.5 }),
  (v) => { if (v.y < -L2 - h) v.y = -L2 - h; }), m);
// Pezuña partida en dos dedos (llama, vaca).
const pezuna = (m, r, h) => (inf, L2) => {
  for (const dz of [-0.45, 0.45]) pon(inf, deformar(cuerpoX([[-r * 0.5, r * 0.5, h * 0.5, 0], [r * 0.4, r * 0.48, h * 0.45, -h * 0.02], [r * 1.0, r * 0.3, h * 0.28, -h * 0.15]], { seg: 14, kTapa: 0.6 }),
    (v) => { if (v.y < -h * 0.5) v.y = -h * 0.5; }), m, 0.01, -L2 - h * 0.5, dz * r);
};

// Cola hecha de eslabones (gato, cóndor): devuelve los pivotes para ondularla.
function eslabones(padre, n, r, l, m, curva, base) {
  const out = [];
  let p = padre;
  for (let i = 0; i < n; i++) {
    const q = piv(p, 0, i ? l : 0, 0);
    q.rotation.z = i ? curva : base;
    const r0 = r * (1 - i * 0.16), r1 = r * (1 - (i + 1) * 0.16);
    pon(q, miembro(l * 1.05, [[0, r1, r1], [1, r0, r0]], { seg: 12 }), m, 0, l * 1.02, 0);
    out.push(q);
    p = q;
  }
  return out;
}

// Pluma suelta: hoja afinada con raquis implícito. plumaX apunta a -x (ancho en z); plumaZ apunta a +z (ancho en x).
const dedos0 = (o) => !!(o.ala && o.ala.dedos);
const plumaX = (L, W, gr, comba = 0) => placa([[0, 0], [W * 0.45, -0.08 * L], [W * 0.5, -0.55 * L], [W * 0.36, -0.88 * L], [0, -L], [-W * 0.36, -0.88 * L], [-W * 0.5, -0.55 * L], [-W * 0.45, -0.08 * L]], gr, 1, comba);
const plumaZ = (L, W, gr, l = 1) => placa([[0, W * 0.45], [0.55 * L, W * 0.5], [0.88 * L, W * 0.36], [L, 0], [0.88 * L, -W * 0.36], [0.55 * L, -W * 0.5], [0, -W * 0.45]], gr, l);
// Malla de rejilla u × v (0..1) con la posición que da fn(u, v); con normal hacia fuera según «haciaZ».
function rejilla(nu, nv, fn, haciaZ = 1) {
  const pos = [], idx = [], p = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { fn(i / nu, j / nv, p); pos.push(p.x, p.y, p.z); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1;
    if (haciaZ > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ── Aves ───────────────────────────────────────────────────────────────────
// Ala plegada: concha que abraza el costado (sus bordes se apoyan en el cuerpo) con tres filas de
// plumas superpuestas (cobertoras, secundarias, primarias) que siguen su curva y cruzan sobre la cola.
// Ala abierta: superficie continua hombro → codo → mano, fila de secundarias y primarias sueltas en
// la punta (en el cóndor, «dedos» separados). Al abrir, la plegada se recoge y la abierta crece.
function ave(e, o) {
  const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0);
  const piernas = [1, -1].map((l) => {
    const q = piv(raiz, 0, o.hp, l * o.zp), rp = o.rp;
    pon(q, miembro(o.hp, [[0, rp * 1.8, rp * 2.1], [0.3, rp * 1.05, rp * 1.15], [1, rp * 0.85, rp * 0.9]], { seg: 10 }), o.mpata);
    // dedos: tres adelante y uno atrás, con uñas
    const pie = piv(q, 0, -o.hp + rp * 0.55, 0), y0 = 0, dedos = [-0.5, 0, 0.5].map((a) => tuboV([[0, y0, 0], [rp * 3 * Math.cos(a), y0 - rp * 0.2, rp * 3 * Math.sin(a)], [rp * 5.5 * Math.cos(a), y0 - rp * 0.28, rp * 5.5 * Math.sin(a)], [rp * 6.4 * Math.cos(a), y0 - rp * 0.5, rp * 6.4 * Math.sin(a)]], (u) => rp * 0.72 * (1 - 0.6 * u), 10, 6));
    dedos.push(tuboV([[0, y0, 0], [-rp * 2.2, y0 - rp * 0.2, 0], [-rp * 3.6, y0 - rp * 0.28, 0], [-rp * 4.2, y0 - rp * 0.5, 0]], (u) => rp * 0.66 * (1 - 0.55 * u), 10, 6));
    pon(pie, fusionar(dedos), o.mpata);
    q.userData.pie = pie;
    return q;
  });
  const cuerpo = piv(raiz, 0, o.hp, 0), yc = o.ry * 0.8, { rx, ry, rz } = o;
  const perfil = o.perfil(rx, ry, rz, yc);
  const plumaje = (geo) => lanudo(geo, 0.03 * rx, 4.5 / rx, 11);
  const tronco = [pon(cuerpo, plumaje(cuerpoX(perfil, { seg: 40, sub: 7 })), o.mc)];
  if (o.vientre) tronco.push(pon(cuerpo, plumaje(cuerpoX(o.vientre(rx, ry, rz, yc), { seg: 34, sub: 6 })), o.mv));
  // cuello y cabeza cuelgan de un pivote en la base del cuello: al volar se inclinan hacia adelante
  const cb = o.cuelloBase || [o.cab[0] - 0.3 * rx, o.cab[1] - 0.4 * ry], cuelloG = piv(cuerpo, cb[0], cb[1], 0), cuelloI = piv(cuelloG, -cb[0], -cb[1], 0);
  const cabeza = piv(cuelloI, o.cab[0], o.cab[1], 0);
  const partes = o.cabeza(cabeza) || {};
  if (o.cuello) o.cuello(cuelloI);
  // cola: abanico de plumas que se abre girándolas (abanico > 1 al planear o aterrizar)
  const colaX = -rx * 0.8, cola = piv(cuerpo, colaX, yc + ry * 0.15, 0), nC = o.colaN || 7, Lc = o.cola[0], Wc = o.cola[1];
  const plumasCola = [];
  for (let i = 0; i < nC; i++) {
    const u = i / (nC - 1) - 0.5, q = piv(cola, 0, 0.004 * (0.5 - Math.abs(u)) * Lc * 4, u * Wc * 0.35);
    pon(q, plumaX(Lc * (1 - 0.18 * Math.abs(u)), Wc * 0.42, Math.max(0.006, Lc * 0.035), Lc * 0.03), i % 2 ? o.mcola || o.mc : variar(o.mcola || o.mc, 0.9));
    plumasCola.push([q, u]);
  }
  if (o.extra) o.extra(cuerpo, cabeza);
  // ── ala plegada ──
  const bordeX = perfil[0][0];
  const anchoEn = (x, y) => { const f = enY(perfil, Math.max(bordeX, x)), t = (y - f[3]) / f[2]; return Math.abs(t) >= 1 ? 0 : f[1] * Math.sqrt(1 - t * t); };
  const xs = rx * 0.55, xt = -rx * (o.ala.plegadaLargo || 1.55);
  const uDe = (x) => lim((xs - x) / (xs - xt));
  const yS = (u) => yc + ry * mez(0.22, 0.52, u);
  const hS = (u) => ry * 0.5 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 0.7) * (0.6 + 0.4 * Math.sin(Math.min(1, u / 0.28) * PI / 2));
  const wS = (u) => Math.max(0.01, 0.13 * rz) * (1 - 0.6 * u);
  const zSup = (x, y) => { const u = uDe(x), h = Math.max(1e-4, hS(u)), v = (y - yS(u)) / h; return Math.max(anchoEn(x, y), 0.012 * rz / 0.18) + wS(u) * Math.sqrt(Math.max(0, 1 - v * v)); };
  const conformar = (geo, l, off) => { const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, l * (zSup(x, y) + off) + l * pos.getZ(i)); } pos.needsUpdate = true; return normalesSuaves(geo); };
  // franja de plumas: borde de arriba liso y borde de abajo festoneado (cada festón = la punta de una pluma);
  // termina en punta redondeada atrás. Se extruye fina y se apoya sobre la concha.
  const franja = (l, x0, x1, kArr, kAb, n, festo, off, punta) => {
    const pts = [], N = 40;
    const km = (kArr + kAb) / 2, frente = (t) => paso01(t / 0.14) * 0.85 + 0.15;
    const borde = (k, t) => km + (k - km) * frente(t);
    for (let i = 0; i <= N; i++) { const t = i / N, x = mez(x0, x1, t), u = uDe(x); pts.push(new THREE.Vector2(x, yS(u) + borde(kArr, t) * hS(u) * (punta ? 1 - 0.85 * Math.pow(t, 3) : 1))); }
    for (let i = N; i >= 0; i--) {
      const t = i / N, x = mez(x0, x1, t), u = uDe(x), base = yS(u) + borde(kAb, t) * hS(u) * (punta ? 1 - 0.85 * Math.pow(t, 3) : 1);
      const bump = Math.pow(0.5 - 0.5 * Math.cos(TAU * n * t), 0.6), fin = punta ? 1 - 0.5 * t : 1;
      pts.push(new THREE.Vector2(x - festo * 0.3 * bump, base - festo * bump * fin));
    }
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.003 * rx / 0.26, bevelEnabled: true, bevelThickness: 0.002 * rx / 0.26, bevelSize: 0.004 * rx / 0.26, bevelSegments: 2, curveSegments: 4 });
    return conformar(geo, l, off);
  };
  const plegadas = [1, -1].map((l) => {
    const q = piv(cuerpo, 0, 0, 0), cols = o.ala.plegadaColores || [aclarar(o.ma, 0.12), o.ma, o.mpunta || o.ma], ex = 0.004 * rz / 0.18;
    pon(q, rejilla(28, 12, (u, v, p) => { const x = mez(xs, xt, u), y = yS(u) + hS(u) * (1 - 2 * v); p.set(x, y, l * (Math.max(anchoEn(x, y), 0.012 * rz / 0.18) + wS(u) * Math.sin(PI * v))); }, l), o.ma);
    pon(q, franja(l, xs - 0.02 * rx, xs - 0.95 * rx, 0.92, 0.0, 5, 0.09 * ry, 3.0 * ex, false), cols[0]);
    pon(q, franja(l, xs - 0.2 * rx, xs - 1.35 * rx, 0.5, -0.6, 6, 0.12 * ry, 2.0 * ex, false), cols[1]);
    pon(q, franja(l, xs - 0.6 * rx, xt, 0.15, -0.9, 5, 0.14 * ry, 1.0 * ex, true), cols[2]);
    return q;
  });
  // ── ala abierta ──
  const alas = [1, -1].map((l) => {
    const a = piv(cuerpo, o.ala.x, yc + o.ala.y, l * o.ala.z), c = o.ala.cuerda, L = o.ala.ins, E = o.ala.ext, gr = Math.max(0.008, c * 0.035);
    pon(a, placa([[0, 0.29 * c], [0.5 * L, 0.3 * c], [L * 1.04, 0.29 * c], [L * 1.04, -0.31 * c], [0.5 * L, -0.33 * c], [0, -0.31 * c]], gr, l, c * 0.05), o.ma);
    const cob = [];
    for (let k = 0; k < 7; k++) cob.push(plumaX(0.36 * c, (L / 7) * 1.8, gr * 0.6, c * 0.02).translate(0.24 * c, gr * 0.62, l * L * (0.06 + (k / 6) * 0.9)));
    pon(a, fusionar(cob), o.ala.cobertoras || aclarar(o.ma, 0.12));
    const sec = [];
    for (let k = 0; k < 8; k++) sec.push(plumaX(0.62 * c, (L / 8) * 1.7, gr * 0.7, c * 0.02).rotateY(-l * (0.04 * (k - 4))).translate(-0.12 * c, -gr * 0.3, l * L * (0.08 + (k / 7) * 0.92)));
    pon(a, fusionar(sec), o.ala.secundarias || o.ma);
    if (o.ala.banda) { const b = []; for (let k = 0; k < 8; k++) b.push(plumaX(0.42 * c, (L / 8) * 1.8, gr * 0.6).translate(0.02 * c, gr * 0.75, l * L * (0.1 + (k / 7) * 0.88))); pon(a, fusionar(b), o.ala.banda); }
    const ext = piv(a, 0, 0, l * L * 0.96);
    pon(ext, placa(dedos0(o) ? [[0, 0.29 * c], [0.64 * E, 0.27 * c], [0.66 * E, 0.05 * c], [0.62 * E, -0.3 * c], [0, -0.33 * c]] : [[0, 0.27 * c], [0.45 * E, 0.22 * c], [0.62 * E, 0.1 * c], [0.6 * E, -0.28 * c], [0, -0.33 * c]], gr * 0.9, l, c * 0.04), o.mpunta || o.ma);
    const prim = [], dedos = o.ala.dedos;
    for (let k = 0; k < 7; k++) {
      const u = k / 6, Lp = dedos ? (0.68 - 0.1 * Math.abs(u - 0.3)) * c : (0.7 - 0.3 * u) * E;
      const ang = dedos ? mez(0.0, 0.5, u) : mez(0.15, 0.85, u);
      const W = dedos ? 0.1 * c : 0.32 * c;
      const f = plumaZ(Lp, W, gr * 0.7, l);
      if (dedos) { const pos = f.attributes.position; for (let i = 0; i < pos.count; i++) { const z = Math.abs(pos.getZ(i)) / Lp; pos.setY(i, pos.getY(i) + 0.1 * c * z * z); } normalesSuaves(f); }
      f.rotateY(-l * ang).translate(dedos ? mez(0.2, -0.26, u) * c : mez(0.05, -0.25, u) * c, -gr * 0.03 * k, l * (dedos ? mez(0.6, 0.56, u) : mez(0.55, 0.3, u)) * E);
      prim.push(f);
    }
    pon(ext, fusionar(prim), o.mpunta || o.ma);
    return { a, ext, l };
  });
  const ojos = partes.ojos || [], k = vel0(e);
  const yCabeza = o.cab[1];

  // estado: vuela 0..1 (pliega patas, abre alas), alas: ángulo arriba, abre 0..1
  function aplicar(p) {
    cuerpo.rotation.set(0, 0, p.pitch);
    const ab = paso01(p.abre / 0.45), pl = 1 - paso01(p.abre / 0.3), vu = ab * paso01(-p.patas / 1.0);
    piernas.forEach((q) => { q.rotation.z = p.patas * (1 + 0.18 * vu); q.scale.y = Math.max(1e-3, p.agacha * (1 - 0.4 * vu)); q.userData.pie.rotation.z = -1.4 * vu; });
    tronco.forEach((m) => m.scale.set(1 + 0.22 * vu, 1 - 0.12 * vu, 1 - 0.08 * vu));
    cola.position.x = colaX * (1 + 0.22 * vu);
    cuelloG.rotation.z = -(o.cuelloVuelo ?? 0.65) * vu;
    alas.forEach(({ a, ext, l }) => {
      a.rotation.set(-l * mez(-(o.ala.pliegue || 1.3), p.alas, p.abre), -l * mez(1.45, o.ala.flecha || 0.08, p.abre), 0);
      ext.rotation.set(-l * p.punta * p.abre, -l * mez(PI - 0.3, 0.05 + 0.3 * Math.max(0, p.punta), p.abre), 0);
      a.scale.setScalar(Math.max(1e-3, ab));
      a.visible = ab > 0.01;
    });
    plegadas.forEach((q) => { q.scale.set(1, Math.max(1e-3, 0.4 + 0.6 * pl), Math.max(1e-3, pl)); q.visible = pl > 0.01; });
    cabeza.rotation.set(0, p.cy, p.cz + (o.cuelloVuelo ?? 0.65) * vu * 0.85);
    cabeza.position.y = yCabeza + p.cyy;
    cola.rotation.set(0, 0, p.colaZ);
    plumasCola.forEach(([q, u]) => { q.rotation.y = u * 0.55 * p.abanico; });
    ojos.forEach((m) => (m.scale.y = p.ojos));
    raiz.position.y = -1.2 + p.alto - o.hp * (1 - p.agacha) * 0.95;
  }
  function vuelo(p, t, A, w) {
    const ph = TAU * o.aleteo.c * w;
    p.alas = (o.ala.diedro || 0.1) + A * Math.sin(ph);
    p.punta = 0.5 * A * Math.sin(ph - 0.8);
    p.alto = -0.04 * o.ry * Math.sin(ph) * A;
  }
  function animar(accion, t) {
    const base = { pitch: o.postura, patas: 0, agacha: 1, alas: 0, punta: 0, abre: 0, cy: 0, cz: 0, cyy: 0, colaZ: 0.05 * Math.sin(TAU * 0.5 * t), abanico: 1, ojos: 1, alto: 0 };
    const p = base;
    // reposo: mira a los lados a saltitos y respira
    const mira = Math.floor(t * 0.8);
    p.cy = 0.45 * Math.sin(mira * 2.3) * (ciclo(t, 1.25) > 0.15 ? 1 : ciclo(t, 1.25) / 0.15);
    const volar = (A = 1) => { p.pitch = 0; p.patas = -1.35; p.abre = 1; p.cy = 0; vuelo(p, t, o.aleteo.A * A, t * k); };
    switch (accion) {
      case "volar": case "cruzar": case "llegar": case "irse": case "manejar":
        volar();
        break;
      case "planear":
        p.pitch = -0.03; p.patas = -1.35; p.abre = 1; p.cy = 0;
        p.alas = (o.ala.diedro || 0.1) + 0.08 + 0.025 * Math.sin(TAU * 0.9 * t); p.punta = -0.06 + 0.03 * Math.sin(TAU * 1.3 * t);
        p.abanico = 1.5; p.colaZ = 0.04 * Math.sin(TAU * 0.3 * t);
        break;
      case "aterrizar": {
        const T = PERFIL.aterrizar;
        if (t < T) {
          const u = t / T;
          volar(mez(0.6, 1.25, suave((u - 0.55) / 0.45)));
          p.patas = mez(-1.35, 0.15, suave((u - 0.55) / 0.4));
          p.pitch = 0.45 * suave((u - 0.6) / 0.4); p.abanico = 1 + 0.6 * suave((u - 0.6) / 0.4);
        } else {
          const u = suave((t - T) / 0.5);
          p.abre = 1 - u; p.alas = mez(0.9, 0, u); p.pitch = mez(0.45, o.postura, u); p.patas = 0;
        }
        break;
      }
      case "despegar": {
        const T0 = 0.35;
        if (t < T0) { const u = t / T0; p.agacha = 1 - 0.35 * Math.sin(PI * u); p.pitch = o.postura - 0.25 * Math.sin(PI * u); p.abre = suave(u); p.alas = 0.8 * suave(u); }
        else {
          volar(1.25);
          const u = suave((t - T0) / (PERFIL.despegar - T0));
          p.patas = mez(0, -1.35, u); p.pitch = mez(0.35, 0, u);
        }
        break;
      }
      case "comer": {
        const pk = Math.max(0, Math.sin(TAU * 1.4 * t)) ** 3;
        p.pitch = o.postura - (o.postura + 0.55) * pk * 0.9 - 0.2; p.cz = -0.6 * pk; p.cy = 0;
        break;
      }
      case "caminar": case "correr": {
        const ph = TAU * (accion === "correr" ? 3.2 : 2) * k * t;
        piernas.forEach((q, i) => { q.rotation.z = 0.5 * Math.sin(ph + i * PI); });
        p.cz = 0.12 * Math.sin(2 * ph); p.cy = 0; p.alto = 0.02 * Math.abs(Math.sin(ph));
        aplicar(p);
        piernas.forEach((q, i) => { q.rotation.z = 0.5 * Math.sin(ph + i * PI); });
        return;
      }
      case "dormir":
        p.agacha = 0.15; p.cy = 2.3; p.cz = -0.3; p.cyy = -o.ry * 0.25; p.ojos = 0.12; p.pitch = 0.05;
        p.alto = 0.015 * Math.sin(TAU * 0.25 * t);
        break;
    }
    aplicar(p);
  }
  animar("esperar", 0);
  return { grupo: g, animar, alto: o.alto, largo: o.largo, ancho: 2 * (o.ala.z + o.ala.ins + o.ala.ext), clase: "animal_aire",
    vel: { volar: o.velVuelo, planear: o.velVuelo * 0.8, caminar: 0.25 * o.largo, correr: 0.5 * o.largo } };
}

// ── Ruedas y piezas de vehículo ───────────────────────────────────────────
const V2 = (x, y) => new THREE.Vector2(x, y);
// Llanta de caucho: flancos redondeados y banda de rodadura con tacos en V. Eje en z.
const _llantas = {};
function llantaGeo(r, w, o = {}) {
  const clave = [r, w, o.interior, o.tacos, o.fina].join("|");
  if (_llantas[clave]) return _llantas[clave];
  const ri = r * (o.interior ?? 0.64), n = o.tacos ?? 26, prof = r * (o.fina ? 0.012 : 0.035);
  const perfil = [V2(ri, -w * 0.42), V2(r * 0.84, -w * 0.5), V2(r * 0.95, -w * 0.47), V2(r * 0.99, -w * 0.4)];
  for (let i = 0; i <= 8; i++) perfil.push(V2(r, -w * 0.36 + (w * 0.72 * i) / 8));
  perfil.push(V2(r * 0.99, w * 0.4), V2(r * 0.95, w * 0.47), V2(r * 0.84, w * 0.5), V2(ri, w * 0.42));
  const g = new THREE.LatheGeometry(perfil, o.fina ? 72 : 120);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), rr = Math.hypot(x, z);
    if (rr < r * 0.985) continue;
    const ph = Math.atan2(z, x), v = Math.abs(y) / (w * 0.36);
    let d = paso01((Math.sin(n * ph + 2.4 * v) - 0.2) / 0.35) * prof;
    if (!o.fina && v < 0.14) d = prof;
    const k = (rr - d) / rr;
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  g.rotateX(PI / 2);
  normalesSuaves(g);
  _llantas[clave] = g;
  return g;
}
// Aro con rayos (aleación) mirando a +z (l = -1 lo voltea), cubo y su tapa cromada.
function aroGeo(r, w, l = 1, rayos = 5, centrado = false) {
  const ra = r, zf = centrado ? 0 : l * w * 0.18, partes = [];
  const barril = new THREE.LatheGeometry([V2(ra * 0.94, -w * 0.4), V2(ra * 1.03, -w * 0.42), V2(ra, -w * 0.34), V2(ra * 0.97, 0), V2(ra, w * 0.34), V2(ra * 1.03, w * 0.42), V2(ra * 0.94, w * 0.4)], 48);
  barril.rotateX(PI / 2);
  partes.push(barril);
  for (let i = 0; i < rayos; i++) {
    const a = (i / rayos) * TAU, rayo = cajaR(ra * 0.82, ra * 0.17, w * 0.16, ra * 0.05, 1);
    rayo.translate(ra * 0.5, 0, 0); rayo.rotateZ(a); rayo.translate(0, 0, zf);
    partes.push(rayo);
  }
  partes.push(new THREE.CylinderGeometry(ra * 0.26, ra * 0.3, w * 0.3, 24).rotateX(PI / 2).translate(0, 0, zf * 0.6));
  return fusionar(partes);
}
// Rueda: grupo que gira en z. o.acero = rueda de tren (pestaña y rayos de hierro, sin caucho).
function rueda(padre, x, y, z, r, w, mL, mA, mB, o = {}) {
  const g = piv(padre, x, y, z), l = z < -1e-3 ? -1 : 1;
  if (o.acero) {
    pon(g, new THREE.LatheGeometry([V2(r * 0.8, -w / 2), V2(r, -w / 2), V2(r, w * 0.1), V2(r * 1.08, w * 0.25), V2(r * 1.08, w / 2), V2(r * 0.8, w / 2)], 48).rotateX(PI / 2), mL);
    pon(g, aroGeo(r * 0.8, w * 0.7, l, 10), mL);
    pon(g, new THREE.CylinderGeometry(r * 0.16, r * 0.16, w * 1.2, 16).rotateX(PI / 2), mA);
    return g;
  }
  pon(g, llantaGeo(r, w, o), o.goma || gomaM());
  pon(g, aroGeo(r * (o.aro ?? 0.6), w, l, o.rayos ?? 5, z === 0), mA);
  pon(g, new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 0.5, 28).rotateX(PI / 2), mB);
  pon(g, new THREE.CylinderGeometry(r * 0.1, r * 0.12, w * 0.7, 16).rotateX(PI / 2).translate(0, 0, z === 0 ? 0 : l * w * 0.2), cromoM());
  return g;
}
// Rueda de bicicleta: llanta fina con tacos, aro cromado, rayos cruzados y cubo.
function ruedaBici(padre, x, y, r, mL, mR) {
  const g = piv(padre, x, y, 0);
  pon(g, llantaGeo(r + 0.012, 0.05, { interior: 0.88, tacos: 48, fina: true }), mL);
  pon(g, new THREE.TorusGeometry(r * 0.9, 0.012, 8, 48), mR, 0, 0, 0, { s: [1, 1, 1.6] });
  const rayos = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU, lado = i % 2 ? 1 : -1, b = a + lado * 0.25;
    const A = new THREE.Vector3(Math.cos(a) * 0.03, Math.sin(a) * 0.03, lado * 0.03), B = new THREE.Vector3(Math.cos(b) * r * 0.89, Math.sin(b) * r * 0.89, 0), d = B.clone().sub(A), L = d.length();
    const k = new THREE.CylinderGeometry(0.0035, 0.0035, L, 4);
    k.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_Y, d.normalize()));
    k.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    rayos.push(k);
  }
  pon(g, fusionar(rayos), mR);
  pon(g, new THREE.CylinderGeometry(0.03, 0.03, 0.09, 14).rotateX(PI / 2), mR);
  return g;
}
// Faro: carcasa cromada y vidrio emisivo mirando a +x (o a -x con dir = -1). Devuelve el material emisivo.
function faro(padre, x, y, z, r, hex, i = 1, dir = 1, forma = [1, 1]) {
  const m = luz(hex, i), q = piv(padre, x, y, z);
  if (dir < 0) q.rotation.y = PI;
  pon(q, cuerpoX([[-r * 0.5, r * 1.05 * forma[1], r * 1.05 * forma[0]], [0, r * 1.12 * forma[1], r * 1.12 * forma[0]]], { seg: 24, kTapa0: 0.6, kTapaN: 0.05 }), cromoM());
  pon(q, Geo.esf(1, 20, 12), m, 0.002, 0, 0, { s: [r * 0.35, r * forma[0], r * forma[1]] });
  return m;
}
// Espejo retrovisor: brazo y cabeza ovalada con su luna (z = lado).
function espejo(padre, base, cabeza, r, mCasco) {
  tubo(padre, base, cabeza, r * 0.12, mCasco, r * 0.12, 8);
  const q = piv(padre, cabeza[0], cabeza[1], cabeza[2]);
  pon(q, cuerpoX([[-r * 0.5, r * 0.9, r * 0.6], [0, r, r * 0.68]], { seg: 20, kTapa0: 0.8, kTapaN: 0.05 }), mCasco);
  pon(q, Geo.esf(1, 16, 10), new THREE.MeshStandardMaterial({ color: col("#cfd6dc"), metalness: 1, roughness: 0.03 }), 0.004, 0, 0, { s: [r * 0.04, r * 0.62, r * 0.9] });
}
// Guardabarro: cáscara curva sobre la rueda (eje z), de ángulo a0 a a1.
const guardabarro = (R, ancho, a0, a1) => new THREE.CylinderGeometry(R, R, ancho, 40, 1, true, a0, a1 - a0).rotateX(PI / 2);
// Animación común de lo que rueda: gira ruedas con la distancia recorrida.
function rodar(ruedas, velocidad, e, extra) {
  const k = vel0(e);
  return function animar(accion, t, avance) {
    const { s: sr, f } = recorrido(accion, t);
    const d = avance != null ? avance : velocidad * k * sr;
    for (const [rg, r] of ruedas) rg.rotation.z = -d / r;
    if (extra) extra(accion, t, f, d);
  };
}
// Conductor sentado: el mismo cuerpo de la persona; piernas con rodilla (IK 2D) y brazos
// con codo (IK de dos huesos) hasta el manubrio. Con casco de moto (visera) o de bicicleta.
function conductor(padre, o) {
  const s = o.s, L1 = 0.5 * s, L2 = 0.5 * s, PIE = 0.1 * s, [hx, hy] = o.cadera;
  const M = medidas(2.27 * s, 1.1 * s, false), g = M.g;
  const piel = pielM(o.piel || "#d9a77c"), ropa = tela(o.ropa, null), pant = tela(o.pantalon, null, 0.86);
  const zapato = new THREE.MeshPhysicalMaterial({ color: col("#3a3a40"), roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.4 }), suela = plastico("#2a2724", 0.8);
  const pelo = new THREE.MeshPhysicalMaterial({ color: col(o.pelo || "#3a2a22"), roughness: 0.55, sheen: 0.7, sheenRoughness: 0.35, sheenColor: col("#8a7560") });
  const piernas = [1, -1].map((l) => {
    const c = piv(padre, hx, hy, l * M.zh), r = piv(c, 0, -L1, 0), tb = piv(r, 0, -L2, 0);
    piernaHumana(c, r, tb, M, L1, L2, PIE, { pantalon: pant, piel, zapato, suela });
    return { c, r, tb };
  });
  const tronco = piv(padre, hx, hy, 0);
  tronco.rotation.z = -o.incl;
  torsoHumano(tronco, M, ropa, pant, piel);
  const cab = piv(tronco, -0.005 * g, M.cabY, 0);
  cab.rotation.z = o.incl * 0.8;
  const { centro } = cabezaHumana(cab, M, piel, pelo);
  const Hh = M.hh / 2;
  if (o.casco) {
    const casco = o.casco.isMeshPhysicalMaterial ? o.casco : pintura(o.casco, null, 0.2, 0.3);
    const cg = piv(cab, centro.x, centro.y, 0);
    if (o.visera) {
      // casco integral con visera oscura y el borde de goma
      pon(cg, Geo.esf(1, 36, 24), casco, -0.004 * g, 0.004 * g, 0, { s: [Hh * 1.12, Hh * 1.22, Hh * 0.98] });
      pon(cg, new THREE.SphereGeometry(1, 28, 10, PI - 0.82, 1.64, PI * 0.36, PI * 0.26), vidrioM("#151c24"), 0.004 * g, 0.004 * g, 0, { s: [Hh * 1.15, Hh * 1.25, Hh * 1.01] });
      pon(cg, new THREE.TorusGeometry(1, 0.06, 8, 32), gomaM(), -0.01 * g, -Hh * 0.95, 0, { rx: PI / 2, s: [Hh * 0.8, Hh * 0.68, Hh * 0.6] });
    } else {
      // casco de bicicleta: casquete alargado con ranuras de ventilación
      pon(cg, new THREE.SphereGeometry(1, 32, 14, 0, TAU, 0, PI * 0.5), casco, -0.012 * g, Hh * 0.18, 0, { s: [Hh * 1.12, Hh * 1.05, Hh * 0.92] });
      pon(cg, new THREE.SphereGeometry(1, 32, 6, 0, TAU, PI * 0.42, PI * 0.08), gomaM(), -0.012 * g, Hh * 0.18, 0, { s: [Hh * 1.135, Hh * 1.06, Hh * 0.935] });
    }
  }
  // hombros en coordenadas del padre
  const xs = -0.01 * g, Y = M.hombroY;
  const hombro = (l) => new THREE.Vector3(hx + xs * Math.cos(o.incl) + Y * Math.sin(o.incl), hy - xs * Math.sin(o.incl) + Y * Math.cos(o.incl), l * M.zs);
  const brazos = [1, -1].map((l) => brazoLibre(padre, M, l, ropa, piel));
  const _M = new THREE.Vector3();
  function manos(objs) {
    brazos.forEach((b, i) => ponerBrazo(b, hombro(b.l), _M.set(objs[i][0], objs[i][1], objs[i][2]), b.l * 0.03 * s));
  }
  function pies(objs) {
    piernas.forEach((q, i) => {
      const [a, b] = ik2(L1, L2, objs[i][0] - hx, objs[i][1] + PIE - hy, true);
      q.c.rotation.z = a; q.r.rotation.z = b; q.tb.rotation.z = -(a + b);
    });
  }
  manos(o.manos);
  pies(o.pies);
  const tope = M.cabY + centro.y + Hh * (o.casco ? 1.25 : 1.12);
  return { manos, pies, tronco, alto: hy + tope * Math.cos(o.incl) };
}

// ── Catálogo ───────────────────────────────────────────────────────────────
// Personajes de cine: datos.escena.apariencia = { piel, pelo, acento, peinado («melena» | «mono») } pisa la piel,
// el pelo y el cuello del polo; la ropa llega como datos.escena.color (y el pantalón como color2).
// Con vestuario antiguo, el cuerpo por código también va de túnica (camisa y pantalón del color de la túnica, cuero en los pies).
// ¿El grafo ya le pone un bastón en la mano? (piezas de acciones-3d.js)
function tieneBaston(f) {
  return ((f.grafo || {}).objetos || []).some((o) => /baston|cayado|vara/.test(`${o.tipo || ""} ${o.pieza || ""} ${o.nombre || ""}`.toLowerCase()));
}
function vestido(o, ves) {
  if (!ves) return o;
  return { ...o, vestuario: ves, camisa: ves.colores.tunica, pantalon: ves.colores.tunica, zapato: ves.colores.calzado, suela: ves.colores.suela };
}
function conApariencia(e, o) {
  const ap = esc(e).apariencia;
  if (!ap) return o;
  return { ...o, piel: ap.piel || o.piel, pelo: ap.pelo || o.pelo, acento: ap.acento || null, peinado: ap.peinado || null, zapato: ap.zapato || o.zapato };
}
const FABRICAS = {
  // Con sus archivos en assets/modelos/avatares, persona y nino son avatares realistas (avatares-3d.js); si faltan
  // (crearAvatar devuelve null), salen armados por código como siempre.
  persona(m1, m2, e) {
    const ves = vestuarioDe(e, "persona"), bebe = llevaBebe(e, "persona"), f = fichaDe(e), r = f.rasgos || {};
    const mayor = r.edad === "mayor", profeta = !!(ves && ves.profeta);
    // el profeta lleva barba (gris o blanca si es mayor)
    const barba = r.barba || profeta ? (r.color_barba || (mayor || r.pelo === "canoso" ? "#c9c6bf" : r.color_pelo || "#4a3527")) : null;
    return bipedo(e, m1, m2, vestido(conApariencia(e, { s: 0.74, Ht: 1.68, piel: "#d6a47c", pelo: "#3b2a20", zapato: "#3c3c44", suela: "#e9e4d8", camisa: "#86a7c6", pantalon: "#5b6478", cadencia: bebe ? 0.8 : 0.9, avatar: crearAvatar(e, "persona", ves, { barba }), bebe,
      mayor, barba, gesto: f.gesto, baston: profeta && !tieneBaston(f) }), ves));
  },
  nino(m1, m2, e) {
    const ves = vestuarioDe(e, "nino"), f = fichaDe(e);
    return bipedo(e, m1, m2, vestido(conApariencia(e, { s: 0.5, Ht: 1.18, nino: true, piel: "#ddb08a", pelo: "#4a3324", zapato: "#d9604a", suela: "#f4f1ea", camisa: "#f0b54d", pantalon: "#6189b5", cadencia: 1.2, corto: true, volumen: 1.25, avatar: crearAvatar(e, "nino", ves),
      gesto: f.gesto }), ves));
  },

  perro(m1, m2, e) {
    const pelo = pelaje(tono(m1, e, "#c98b4f", "color", { roughness: 0.8 }), e, { amp: 0.13, frec: 6 });
    const claro = pelaje(mat("#efd8bb"), e, { amp: 0.07, frec: 8 }), oreja = pelaje(variar(pelo, 0.72), e, { amp: 0.1 });
    const trufa = new THREE.MeshPhysicalMaterial({ color: col("#1c1a19"), roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    const L1 = 0.27, L2 = 0.27;
    return cuadrupedo(e, {
      H: 0.6, L1, L2, P: 0.06, rc: 0.22, lc: 0.5, oy: 0.12, sz: 0.82, xp: 0.27, zp: 0.12, r1: 0.075, r1h: 0.09, r2: 0.055,
      mc: pelo, pie: pata(claro, 0.05, 0.06),
      torso: manchar(cuerpoX([[-0.48, 0.07, 0.08, 0.17], [-0.42, 0.13, 0.15, 0.14], [-0.3, 0.15, 0.17, 0.13], [-0.12, 0.12, 0.13, 0.16], [0.08, 0.15, 0.19, 0.12], [0.26, 0.16, 0.22, 0.1], [0.4, 0.13, 0.18, 0.14], [0.47, 0.08, 0.1, 0.19]], { seg: 28 }),
        0.12, 6, 3, (x, y) => 1 + 0.32 * paso01((0.06 - y) / 0.1) + 0.3 * paso01((x - 0.3) / 0.12) * paso01((0.2 - y) / 0.12)),
      pataSup: (sup, del) => pon(sup, del ? miembro(L1, [[0, 0.07, 0.085], [0.45, 0.05, 0.06, 0.01], [1, 0.034, 0.038]], { seg: 16 })
        : miembro(L1, [[0, 0.085, 0.12, -0.01], [0.4, 0.07, 0.09], [1, 0.034, 0.042, 0.01]], { seg: 16 }), pelo),
      pataInf: (inf, del) => pon(inf, del ? miembro(L2, [[0, 0.034, 0.038], [0.7, 0.028, 0.032], [1, 0.03, 0.034]], { seg: 14 })
        : miembro(L2, [[0, 0.034, 0.042], [0.3, 0.026, 0.034, -0.008], [1, 0.028, 0.03]], { seg: 14 }), pelo),
      cx: 0.33, cy: 0.2, cang: 0.55, cr: 0.1, cl: 0.12, cL: 0.27,
      cuelloGeo: manchar(cuerpoE([[-0.08, 0.12, 0.14, -0.01], [0.08, 0.095, 0.11], [0.2, 0.08, 0.09, 0.01]], { seg: 22 }), 0.12, 6, 3, (x) => 1 + 0.28 * paso01((x - 0.02) / 0.06)),
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 28, 20), (v) => { const f = v.y > 0.5 ? 0.93 : 1; v.set(v.x * 0.145 * (v.x < 0 ? 1.05 : 1), v.y * 0.13 * f, v.z * 0.12 * (1 + 0.08 * Math.max(0, -v.y))); }), pelo, -0.015, 0.06, 0);
        pon(h, cuerpoX([[0.03, 0.078, 0.08, 0.02], [0.12, 0.07, 0.068, 0.0], [0.21, 0.06, 0.056, -0.01], [0.27, 0.05, 0.046, -0.014]], { seg: 22 }), pelo);
        pon(h, cuerpoX([[0.06, 0.056, 0.03, -0.048], [0.2, 0.046, 0.024, -0.05], [0.25, 0.036, 0.018, -0.048]], { seg: 16 }), claro);
        pon(h, Geo.esf(1, 18, 12), trufa, 0.282, 0.002, 0, { s: [0.032, 0.027, 0.038] });
        pon(h, fusionar([1, -1].map((l) => tuboV([[0.27, -0.034, l * 0.03], [0.21, -0.045, l * 0.05], [0.14, -0.042, l * 0.064]], 0.0045, 12, 5))), trufa);
        const orejas = [1, -1].map((l) => {
          const q = piv(h, -0.045, 0.12, l * 0.085);
          q.rotation.set(l * 0.45, 0, 0.15);
          pon(q, miembro(0.17, [[0, 0.016, 0.045], [0.45, 0.015, 0.06, -0.005], [1, 0.01, 0.034]], { seg: 14 }), oreja);
          return q;
        });
        return { ojos: ojitos(h, 0.019, [0.092, 0.085], 0.06, "#3b2514", { lado: 0.4, sinBlanco: true }), orejas };
      },
      colx: -0.46, coly: 0.2,
      cola(c) { const b = piv(c); b.rotation.z = 0.7; pon(b, tuboV([[0, -0.02, 0], [0.0, 0.12, 0], [-0.03, 0.26, 0]], (u) => 0.042 * (1 - 0.65 * u), 16, 10), pelo); return [c]; },
      extra(cuerpo, cuello) {
        pon(cuello, new THREE.TorusGeometry(0.098, 0.016, 10, 28), fisico(m2, { roughness: 0.45, clearcoat: 0.4 }), 0, 0.05, 0, { rx: PI / 2 });
        pon(cuello, new THREE.CylinderGeometry(0.018, 0.018, 0.004, 16), cromoM(), 0.105, 0.0, 0, { rz: PI / 2 });
      },
      paso: { c: 1.3, A: 0.38, B: 0.7 }, carrera: { c: 2.2, A: 0.72, B: 1.1, tipo: "galope" },
      comer: [1.9, 0.9, 0.3, 1.1], dormir: [1.45, -0.1, 1.15, -2.45, 0.6], sentado: [0.95, 1.55, -2.5],
      salto: 0.45, alto: 1.3, largo: 1.45,
      anim(acc, t, p) {
        if (acc === "esperar" || acc === "saltar") p.coY = 0.55 * Math.sin(TAU * 3 * t);
        else if (acc !== "dormir") p.coY += 0.25 * Math.sin(TAU * 2 * t);
        if (acc === "esperar") p.ca = 0.12 * Math.sin(TAU * 0.25 * t);
      },
    });
  },

  gato(m1, m2, e) {
    const base = tono(m1, e, "#e39b50", "color", { roughness: 0.8 });
    const pelo = pelaje(base, e, { amp: 0.1, frec: 9 }), blanco = pelaje(mat("#f6ecdc"), e, { amp: 0.06 }), rosa = new THREE.MeshPhysicalMaterial({ color: col("#e3949e"), roughness: 0.5, sheen: 0.3 });
    // rayas atigradas por color de vértice: más oscuras arriba, se borran hacia la barriga
    const rayas = (geo, frec = 42) => {
      const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const r = 0.5 + 0.5 * Math.sin(x * frec + 4 * fbm3(x * 4, y * 4, z * 4, 2, 9));
        const k = (1 - 0.42 * paso01((r - 0.55) / 0.3) * paso01((y + 0.02) / 0.12)) * (0.92 + 0.16 * fbm3(x * 9, y * 9, z * 9, 2, 4));
        c[i * 3] = k; c[i * 3 + 1] = k * 0.97; c[i * 3 + 2] = k * 0.94;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
      return geo;
    };
    const L1 = 0.18, L2 = 0.19;
    let cola = [];
    return cuadrupedo(e, {
      H: 0.42, L1, L2, P: 0.05, rc: 0.15, lc: 0.42, oy: 0.09, sz: 0.85, xp: 0.2, zp: 0.08, r1: 0.05, r1h: 0.065, r2: 0.038,
      mc: pelo, pie: pata(blanco, 0.038, 0.05),
      torso: rayas(cuerpoX([[-0.36, 0.05, 0.06, 0.11], [-0.3, 0.1, 0.12, 0.1], [-0.2, 0.11, 0.13, 0.1], [-0.02, 0.095, 0.115, 0.115], [0.14, 0.105, 0.125, 0.09], [0.26, 0.095, 0.12, 0.1], [0.34, 0.06, 0.07, 0.13]], { seg: 26 })),
      pataSup: (sup, del) => pon(sup, rayas(del ? miembro(L1, [[0, 0.048, 0.058], [0.5, 0.034, 0.04, 0.006], [1, 0.024, 0.027]], { seg: 14 })
        : miembro(L1, [[0, 0.06, 0.085, -0.01], [0.45, 0.045, 0.06], [1, 0.023, 0.028, 0.008]], { seg: 14 }), 60), pelo),
      pataInf: (inf, del) => pon(inf, rayas(del ? miembro(L2, [[0, 0.024, 0.027], [1, 0.02, 0.023]], { seg: 12 }) : miembro(L2, [[0, 0.023, 0.03], [0.3, 0.018, 0.024, -0.006], [1, 0.019, 0.021]], { seg: 12 }), 70), pelo),
      cx: 0.25, cy: 0.12, cang: 0.35, cr: 0.07, cl: 0.06, cL: 0.15,
      cuelloGeo: cuerpoE([[-0.04, 0.075, 0.09], [0.08, 0.06, 0.07], [0.16, 0.055, 0.062]], { seg: 18 }),
      cabeza(h) {
        pon(h, rayas(deformar(new THREE.SphereGeometry(1, 28, 20), (v) => { v.set(v.x * 0.105, v.y * 0.092 * (v.y > 0 ? 0.96 : 1), v.z * 0.11 * (1 + 0.1 * Math.max(0, -v.y) * Math.max(0, v.x))); }), 55), pelo, 0.01, 0.045, 0);
        [1, -1].forEach((l) => pon(h, Geo.esf(1, 14, 10), blanco, 0.1, -0.005, l * 0.026, { s: [0.035, 0.03, 0.034] }));
        pon(h, Geo.esf(1, 12, 8), blanco, 0.088, -0.035, 0, { s: [0.03, 0.022, 0.03] });
        pon(h, Geo.esf(1, 12, 8), rosa, 0.128, 0.018, 0, { s: [0.012, 0.01, 0.016] });
        // bigotes: hebras finas unidas en una sola malla
        const hebras = [];
        [1, -1].forEach((l) => [-0.01, 0.0, 0.01].forEach((dy, i) => hebras.push(tuboV([[0.11, -0.002 + dy, l * 0.05], [0.13, dy * 2 - 0.004, l * 0.12], [0.135, dy * 3 - 0.012, l * 0.17]], (u) => 0.0018 * (1 - 0.7 * u), 8, 4))));
        pon(h, fusionar(hebras), plastico("#f4f1ea", 0.4));
        const orejas = [1, -1].map((l) => {
          const q = piv(h, -0.02, 0.105, l * 0.06);
          q.rotation.set(l * 0.32, 0, -0.1);
          pon(q, cuerpoE([[0, 0.04, 0.012], [0.05, 0.026, 0.01], [0.085, 0.004, 0.004]], { seg: 14, kTapaN: 0.3 }), pelo);
          pon(q, cuerpoE([[0.006, 0.026, 0.004], [0.06, 0.012, 0.003]], { seg: 10 }), rosa, 0.009, 0, 0);
          return q;
        });
        return { ojos: ojitos(h, 0.021, [0.094, 0.06], 0.045, "#a9b83a", { lado: 0.3, sinBlanco: true, ranura: true }), orejas };
      },
      colx: -0.32, coly: 0.12,
      cola(c) { cola = eslabones(c, 3, 0.03, 0.16, pelo, -0.35, 0.9); return cola; },
      extra(cuerpo) { pon(cuerpo, Geo.esf(1, 16, 12), blanco, 0.26, 0.05, 0, { s: [0.06, 0.1, 0.085] }); },
      paso: { c: 1.2, A: 0.36, B: 0.75 }, carrera: { c: 2.4, A: 0.75, B: 1.1, tipo: "galope" },
      comer: [1.7, 0.8, 0.3, 1.1], dormir: [1.45, -0.1, 1.15, -2.45, 0.6], sentado: [0.95, 1.55, -2.5],
      salto: 0.55, alto: 0.95, largo: 1.1,
      anim(acc, t, p) {
        const vaiven = acc === "dormir" ? 0 : 0.25;
        cola.forEach((q, i) => { q.rotation.y = vaiven * Math.sin(TAU * 0.45 * t - i * 0.8); });
        if (acc === "dormir" && cola[1]) { cola[1].rotation.z = -0.6; cola[2].rotation.z = -0.6; }
        else if (cola[1]) { cola[1].rotation.z = -0.35; cola[2].rotation.z = -0.35 + 0.15 * Math.sin(TAU * 0.6 * t); }
      },
    });
  },

  llama(m1, m2, e) {
    const base = tono(m1, e, "#f1ebde", "color", { roughness: 0.95 });
    const lana = pelaje(base, e, { amp: 0.12, frec: 10, rug: 0.95, sheen: 1 }), cara = pelaje(variar(base, 0.93), e, { amp: 0.06, frec: 12 });
    const pezunaM = new THREE.MeshPhysicalMaterial({ color: col("#3f352d"), roughness: 0.6, clearcoat: 0.3 }), boca = plastico("#3a2f28", 0.5);
    const borlas = asp(e).color2 || esc(e).color2 ? [m2, m2, m2] : [mat("#e5447a"), mat("#f2b632"), mat("#19a68f")];
    const borlasT = borlas.map((m) => pelaje(m, e, { amp: 0.1, frec: 30, sheen: 0.6 }));
    const L1 = 0.44, L2 = 0.42;
    let orejas = [];
    return cuadrupedo(e, {
      H: 0.92, L1, L2, P: 0.06, rc: 0.26, lc: 0.55, oy: 0.15, sz: 0.88, xp: 0.32, zp: 0.14, r1: 0.085, r1h: 0.1, r2: 0.045,
      mc: lana, pie: pezuna(pezunaM, 0.05, 0.06),
      torso: lanudo(cuerpoX([[-0.56, 0.1, 0.12, 0.2], [-0.46, 0.21, 0.24, 0.16], [-0.22, 0.24, 0.27, 0.14], [0.08, 0.24, 0.27, 0.14], [0.34, 0.23, 0.26, 0.15], [0.5, 0.15, 0.18, 0.2], [0.57, 0.08, 0.08, 0.24]], { seg: 40, sub: 6 }), 0.035, 11, 5),
      pataSup: (sup, del) => pon(sup, lanudo(del ? miembro(L1, [[0, 0.09, 0.1], [0.5, 0.07, 0.075], [1, 0.05, 0.055]], { seg: 22, sub: 5 })
        : miembro(L1, [[0, 0.11, 0.13, -0.01], [0.45, 0.08, 0.09], [1, 0.05, 0.055]], { seg: 22, sub: 5 }), 0.018, 16, 7), lana),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.04, 0.045], [0.55, 0.03, 0.033], [0.9, 0.032, 0.035], [1, 0.035, 0.04]], { seg: 14 }), cara),
      cx: 0.36, cy: 0.3, cang: 0.12, cr: 0.13, cl: 0.6, cL: 0.82,
      cuelloGeo: lanudo(cuerpoE([[-0.12, 0.15, 0.17, -0.01], [0.15, 0.12, 0.14, 0.005], [0.45, 0.1, 0.115, 0.012], [0.72, 0.085, 0.1, 0.005], [0.86, 0.075, 0.085]], { seg: 32, sub: 6 }), 0.03, 12, 11),
      mcu: lana,
      cabeza(h) {
        // cabeza angosta y hocico largo
        pon(h, cuerpoX([[-0.1, 0.07, 0.08, 0.045], [0.0, 0.075, 0.085, 0.035], [0.1, 0.058, 0.068, 0.0], [0.2, 0.048, 0.055, -0.016], [0.27, 0.042, 0.044, -0.022]], { seg: 24 }), cara);
        pon(h, fusionar([1, -1].map((l) => tuboV([[0.285, -0.035, l * 0.004], [0.27, -0.05, l * 0.02], [0.23, -0.055, l * 0.035]], 0.004, 10, 5))), boca);
        [1, -1].forEach((l) => pon(h, Geo.esf(1, 10, 8), boca, 0.285, 0.0, l * 0.017, { s: [0.006, 0.01, 0.006] }));
        pon(h, lanudo(new THREE.SphereGeometry(0.085, 22, 16), 0.018, 22, 13), lana, -0.04, 0.1, 0, { s: [1.15, 0.85, 1] });
        orejas = [1, -1].map((l) => {
          const o = piv(h, -0.05, 0.1, l * 0.055);
          o.rotation.set(l * 0.22, 0, 0.08);
          // oreja de plátano: hoja larga que se curva hacia adelante y hacia adentro en la punta
          pon(o, deformar(cuerpoE([[0, 0.02, 0.026], [0.07, 0.026, 0.036], [0.15, 0.019, 0.028], [0.21, 0.005, 0.008]], { seg: 16 }), (v) => { v.x += 0.9 * v.y * v.y; v.z -= l * 1.1 * v.y * v.y; }), cara);
          pon(o, lanudo(new THREE.SphereGeometry(0.04, 14, 10), 0.012, 40, 3), borlasT[0], 0.0, 0.05, l * 0.03);
          pon(o, lanudo(new THREE.SphereGeometry(0.033, 14, 10), 0.01, 40, 4), borlasT[l > 0 ? 1 : 2], 0.0, 0.12, l * 0.035);
          return o;
        });
        return { ojos: ojitos(h, 0.025, [0.058, 0.075], 0.062, "#2a1a10", { lado: 0.6, sinBlanco: true, parpado: cara }), orejas };
      },
      colx: -0.44, coly: 0.22,
      cola(c) { pon(c, lanudo(new THREE.SphereGeometry(0.09, 18, 14), 0.02, 18, 8), lana, -0.06, 0.03, 0, { s: [1.3, 0.85, 0.9] }); return [c]; },
      paso: { c: 0.9, A: 0.32, B: 0.7 }, carrera: { c: 1.6, A: 0.55, B: 0.95, tipo: "trote" },
      comer: [2.45, 1.25, 0.1, 0.2], dormir: [1.3, -2.55, 1.15, -2.5, 0.25],
      salto: 0.4, alto: 2.3, largo: 1.35,
      anim(acc, t, p, partes) {
        const tic = ciclo(t, 3.1) < 0.1 ? Math.sin(PI * ciclo(t, 3.1) * 10) : 0;
        orejas.forEach((o, i) => { o.rotation.z = 0.08 + 0.25 * tic * (i ? 0.5 : 1); });
        p.coZ += 0.1 * Math.sin(TAU * 0.7 * t);
      },
    });
  },

  caballo(m1, m2, e) {
    const pelo = pelaje(tono(m1, e, "#8b5a2b", "color", { roughness: 0.6 }), e, { amp: 0.08, frec: 5, rug: 0.55, sheen: 0.7 });
    const crinM = pelaje(mat("#2b1d14"), e, { amp: 0.22, frec: 30, rug: 0.6, sheen: 1 }), cascoM = new THREE.MeshPhysicalMaterial({ color: col("#2a2420"), roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    const hocico = pelaje(variar(pelo, 0.62), e, { amp: 0.06 }), blanco = pelaje(mat("#f2ece0"), e, { amp: 0.05 }), nariz = plastico("#1e1814", 0.4);
    const L1 = 0.5, L2 = 0.5;
    // mechones: hebras curvas con radio que se afina, unidas en una malla
    const mechones = (n, fn, r, semilla) => { const R = rng(semilla), g = []; for (let i = 0; i < n; i++) g.push(tuboV(fn(i, R), (u) => r * (1 - 0.8 * u) * (0.7 + 0.6 * R()), 14, 6)); return fusionar(g); };
    return cuadrupedo(e, {
      H: 1.08, L1, L2, P: 0.08, rc: 0.32, lc: 0.85, oy: 0.13, sz: 0.8, xp: 0.46, zp: 0.16, r1: 0.1, r1h: 0.13, r2: 0.055,
      mc: pelo, pie: casco(cascoM, 0.07, 0.08),
      torso: cuerpoX([[-0.8, 0.1, 0.12, 0.22], [-0.7, 0.22, 0.26, 0.17], [-0.5, 0.26, 0.31, 0.13], [-0.2, 0.25, 0.31, 0.1], [0.15, 0.26, 0.32, 0.1], [0.45, 0.24, 0.31, 0.15], [0.62, 0.19, 0.25, 0.2], [0.72, 0.1, 0.12, 0.28]], { seg: 32, sub: 5 }),
      pataSup: (sup, del) => pon(sup, del ? miembro(L1, [[0, 0.1, 0.11, -0.02], [0.35, 0.085, 0.1, 0.0], [0.8, 0.05, 0.06], [1, 0.05, 0.058]], { seg: 18, kTapaN: 0.4 })
        : miembro(L1, [[0, 0.13, 0.17, -0.02], [0.35, 0.1, 0.13, -0.01], [0.8, 0.055, 0.07, -0.01], [1, 0.05, 0.062]], { seg: 18 }), pelo),
      pataInf: (inf, del) => pon(inf, miembro(L2, [[0, 0.05, 0.058], [0.4, 0.036, 0.045], [0.78, 0.04, 0.05, 0.004], [0.9, 0.048, 0.055, 0.008], [1, 0.05, 0.055]], { seg: 16 }), del ? pelo : pelo),
      cx: 0.55, cy: 0.22, cang: 0.55, cr: 0.15, cl: 0.5, cL: 0.72, csz: 0.78,
      // cuello musculoso: ancho y profundo en la base, afinándose hacia la nuca, con la cresta arqueada
      cuelloGeo: cuerpoE([[-0.12, 0.15, 0.24, 0.02], [0.1, 0.12, 0.2, 0.0], [0.35, 0.09, 0.15, -0.01], [0.6, 0.075, 0.11, -0.005], [0.76, 0.07, 0.09, 0.0]], { seg: 28, sub: 5 }),
      cabeza(h) {
        const cab = piv(h, 0, 0, 0);
        cab.rotation.z = -0.86;
        pon(cab, cuerpoX([[-0.1, 0.085, 0.1, 0.0], [0.0, 0.09, 0.115, -0.015], [0.12, 0.07, 0.085, 0.0], [0.26, 0.058, 0.07, 0.0], [0.36, 0.064, 0.068, -0.008], [0.43, 0.048, 0.05, -0.01]], { seg: 26 }), pelo);
        pon(cab, cuerpoX([[0.3, 0.058, 0.058, -0.01], [0.38, 0.062, 0.064, -0.01], [0.44, 0.045, 0.045, -0.012]], { seg: 20 }), hocico);
        [1, -1].forEach((l) => pon(cab, Geo.esf(1, 12, 8), nariz, 0.43, 0.012, l * 0.03, { s: [0.012, 0.016, 0.008], ry: l * 0.5 }));
        pon(cab, Geo.esf(1, 16, 8), blanco, 0.17, 0.078, 0, { s: [0.18, 0.006, 0.016] });
        pon(cab, mechones(7, (i, R) => [[-0.08, 0.1, (i - 3) * 0.01], [0.0, 0.112, (i - 3) * 0.013], [0.07 + R() * 0.03, 0.1, (i - 3) * 0.016]], 0.012, 41), crinM);
        const orejas = [1, -1].map((l) => {
          const q = piv(h, -0.04, 0.1, l * 0.055);
          q.rotation.set(l * 0.2, 0, 0.1);
          pon(q, deformar(cuerpoE([[0, 0.026, 0.034], [0.07, 0.022, 0.03], [0.14, 0.003, 0.006]], { seg: 14 }), (v) => { v.x += 0.4 * v.y * v.y; }), pelo);
          return q;
        });
        return { ojos: ojitos(cab, 0.025, [0.0, 0.068], 0.074, "#24160d", { lado: 0.8, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.74, coly: 0.3,
      cola(c) {
        c.rotation.z = 0;
        pon(c, miembro(0.2, [[0, 0.05, 0.055], [1, 0.03, 0.035]], { seg: 14 }), pelo, -0.04, 0.02, 0, { rz: 2.4 });
        pon(c, mechones(9, (i, R) => { const z = (R() - 0.5) * 0.08; return [[-0.1, -0.08, z], [-0.2, -0.28, z * 1.5], [-0.2 - R() * 0.06, -0.55, z * 2], [-0.15 - R() * 0.08, -0.78 - R() * 0.06, z * 2.4]]; }, 0.03, 23), crinM);
        return [c];
      },
      extra(cuerpo, cuello) {
        // crin: mechones que salen de la cresta del cuello y caen hacia un lado
        const crin = mechones(22, (i, R) => { const y = 0.02 + (i / 21) * 0.72, x = -(0.2 - 0.12 * (i / 21)) - 0.01; return [[x + 0.03, y, 0.0], [x - 0.03, y + 0.02, 0.03], [x - 0.02, y - 0.06 - R() * 0.04, 0.08 + R() * 0.03]]; }, 0.03, 31);
        pon(cuello, crin, crinM);
      },
      paso: { c: 0.85, A: 0.3, B: 0.7 }, carrera: { c: 1.6, A: 0.62, B: 1.15, tipo: "galope" },
      comer: [1.95, 0.6, 0.12, 0.2], dormir: [1.3, -2.55, 1.15, -2.5, 0.35],
      salto: 0.5, alto: 2.2, largo: 2.3,
      anim(acc, t, p) { if (acc !== "correr") p.coY = 0.25 * Math.sin(TAU * 0.5 * t); },
    });
  },

  vaca(m1, m2, e) {
    const base = tono(m1, e, "#f5f2ea", "color", { roughness: 0.75 });
    const piel = pelaje(base, e, { amp: 0.05, frec: 5, rug: 0.75, sheen: 0.05 }), rosa = new THREE.MeshPhysicalMaterial({ color: col("#e9a4a0"), roughness: 0.45, sheen: 0.3, clearcoat: 0.2 });
    const cuerno = new THREE.MeshPhysicalMaterial({ color: col("#ece0c2"), roughness: 0.35, clearcoat: 0.5 }), cascoM = new THREE.MeshPhysicalMaterial({ color: col("#3a3330"), roughness: 0.45, clearcoat: 0.4 });
    // manchas negras de bordes irregulares, por color de vértice (en coordenadas del cuerpo)
    const manchas = (geo, dx = 0, dy = 0, dz = 0, semilla = 21) => {
      const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + dx, y = pos.getY(i) + dy, z = pos.getZ(i) + dz;
        const n = fbm3(x * 2.2 + 3, y * 2.2, z * 1.4, 4, semilla), k = 1 - 0.88 * paso01((n - 0.6) / 0.025);
        const v = k * (0.95 + 0.1 * fbm3(x * 12, y * 12, z * 12, 2, 2));
        c[i * 3] = v; c[i * 3 + 1] = v * 0.985; c[i * 3 + 2] = v * 0.97;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
      return geo;
    };
    const cuadrado = (n) => (th) => 1 / Math.pow(Math.pow(Math.abs(Math.cos(th)), n) + Math.pow(Math.abs(Math.sin(th)), n), 1 / n) * 0.93;
    const L1 = 0.3, L2 = 0.3;
    return cuadrupedo(e, {
      H: 0.68, L1, L2, P: 0.08, rc: 0.4, lc: 0.78, oy: 0.2, sy: 0.95, sz: 0.86, xp: 0.42, zp: 0.2, r1: 0.11, r1h: 0.14, r2: 0.075,
      mc: piel, pie: casco(cascoM, 0.075, 0.08),
      torso: manchas(deformar(cuerpoX([[-0.8, 0.12, 0.15, 0.32], [-0.68, 0.29, 0.33, 0.27], [-0.45, 0.32, 0.38, 0.21], [-0.1, 0.35, 0.41, 0.17], [0.25, 0.34, 0.4, 0.18], [0.5, 0.3, 0.37, 0.22], [0.66, 0.2, 0.27, 0.28], [0.74, 0.1, 0.12, 0.33]], { seg: 64, sub: 8, rt: cuadrado(3) }),
        (v) => { v.y += 0.035 * gauss((v.x + 0.6) / 0.09) * gauss((Math.abs(v.z) - 0.25) / 0.06) * paso01((v.y - 0.3) / 0.2); })),
      pataSup: (sup, del, l) => pon(sup, manchas(del ? miembro(L1, [[0, 0.1, 0.13], [0.5, 0.08, 0.095], [1, 0.06, 0.065]], { seg: 16 })
        : miembro(L1, [[0, 0.13, 0.17, -0.02], [0.5, 0.1, 0.12], [1, 0.06, 0.07, 0.01]], { seg: 16 }), del ? 0.42 : -0.42, 0, l * 0.2), piel),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.06, 0.065], [0.6, 0.05, 0.055], [1, 0.058, 0.062]], { seg: 14 }), piel),
      cx: 0.56, cy: 0.3, cang: 1.05, cr: 0.17, cl: 0.12, cL: 0.3,
      cuelloGeo: manchas(cuerpoE([[-0.1, 0.2, 0.26, -0.03], [0.12, 0.16, 0.2], [0.3, 0.13, 0.16, 0.02]], { seg: 24 }), 0.6, 0.3, 0, 22),
      cabeza(h) {
        const c = piv(h, 0, 0, 0);
        c.rotation.z = -0.55;
        pon(c, manchas(cuerpoX([[-0.12, 0.11, 0.12, 0.02], [0.0, 0.12, 0.125, 0.01], [0.14, 0.095, 0.1, -0.005], [0.24, 0.09, 0.08, -0.012]], { seg: 24, rt: cuadrado(2.6) }), 0, 0, 0, 23), piel);
        pon(c, cuerpoX([[0.18, 0.088, 0.075, -0.02], [0.26, 0.09, 0.074, -0.024], [0.31, 0.07, 0.056, -0.026]], { seg: 22 }), rosa);
        [1, -1].forEach((l) => pon(c, Geo.esf(1, 12, 8), plastico("#6e4442", 0.5), 0.312, -0.012, l * 0.032, { s: [0.009, 0.016, 0.011] }));
        [1, -1].forEach((l) => pon(c, tuboV([[-0.07, 0.1, l * 0.08], [-0.05, 0.13, l * 0.15], [0.0, 0.2, l * 0.18]], (u) => 0.028 * (1 - 0.8 * u), 14, 8), cuerno));
        const orejas = [1, -1].map((l) => { const q = piv(c, -0.06, 0.06, l * 0.11); q.rotation.set(l * 1.35, 0, 0); pon(q, cuerpoE([[0, 0.025, 0.035], [0.07, 0.03, 0.05], [0.13, 0.012, 0.022]], { seg: 14 }), piel); return q; });
        return { ojos: ojitos(c, 0.026, [0.02, 0.062], 0.098, "#2a1a12", { lado: 0.8, sinBlanco: true, parpado: piel }), orejas };
      },
      colx: -0.78, coly: 0.42,
      cola(c) {
        pon(c, tuboV([[0, 0, 0], [-0.05, -0.2, 0], [-0.06, -0.52, 0]], (u) => 0.03 * (1 - 0.5 * u), 16, 8), piel);
        pon(c, lanudo(cuerpoE([[-0.7, 0.012, 0.012], [-0.62, 0.04, 0.04], [-0.52, 0.03, 0.03]], { seg: 12 }), 0.012, 40, 6), pelaje(mat("#2b2522"), e, { amp: 0.2, frec: 40 }), -0.06, 0, 0);
        return [c];
      },
      extra(cuerpo) {
        // ubre con cuatro pezones entre las patas traseras
        pon(cuerpo, Geo.esf(1, 20, 14), rosa, -0.3, -0.14, 0, { s: [0.15, 0.1, 0.13] });
        [[-0.25, 0.05], [-0.25, -0.05], [-0.36, 0.05], [-0.36, -0.05]].forEach(([x, z]) => pon(cuerpo, miembro(0.05, [[0, 0.016, 0.016], [1, 0.011, 0.011]], { seg: 10 }), rosa, x, -0.2, z));
      },
      paso: { c: 0.75, A: 0.28, B: 0.65 }, carrera: { c: 1.4, A: 0.45, B: 0.9, tipo: "trote" },
      comer: [1.25, 0.45, 0.1, 0.15], dormir: [1.3, -2.55, 1.15, -2.5, 0.35],
      salto: 0.3, alto: 1.5, largo: 2.0,
      anim(acc, t, p) { if (acc !== "correr") p.coY = 0.3 * Math.sin(TAU * 0.35 * t); },
    });
  },

  pajaro(m1, m2, e) {
    const base = tono(m1, e, "#5b8fc7", "color", { roughness: 0.7 });
    const pl = pelaje(base, e, { amp: 0.06, frec: 18, rug: 0.55, sheen: 0.8 }), pecho = pelaje(mat("#f1e3cc"), e, { amp: 0.05, frec: 18 });
    const oscuro = pelaje(variar(base, 0.55), e, { amp: 0.08, frec: 24 }), medio = pelaje(variar(base, 0.82), e, { amp: 0.08, frec: 24 }), claro = pelaje(aclarar(base, 0.18), e, { amp: 0.06, frec: 24 });
    const pico = new THREE.MeshPhysicalMaterial({ color: col("#e8973a"), roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    return ave(e, {
      hp: 0.2, zp: 0.055, rp: 0.013, mpata: plastico("#c98a52", 0.5),
      rx: 0.26, ry: 0.2, rz: 0.18, mc: pl, mv: pecho, ma: medio, mpunta: oscuro, mcola: oscuro,
      perfil: (rx, ry, rz, yc) => [[-0.3, 0.02, 0.022, yc + 0.06], [-0.22, 0.07, 0.072, yc + 0.045], [-0.1, 0.135, 0.145, yc + 0.012], [0.04, 0.165, 0.18, yc], [0.15, 0.15, 0.165, yc + 0.012], [0.23, 0.1, 0.12, yc + 0.05], [0.28, 0.05, 0.07, yc + 0.09]],
      vientre: (rx, ry, rz, yc) => [[-0.14, 0.1, 0.1, yc - 0.06], [0.03, 0.145, 0.165, yc - 0.028], [0.15, 0.13, 0.14, yc - 0.002], [0.24, 0.075, 0.085, yc + 0.045]],
      cab: [0.25, 0.37],
      cuello: (c) => pon(c, tuboV([[0.16, 0.22, 0], [0.22, 0.3, 0], [0.25, 0.36, 0]], (u) => 0.072 - 0.018 * u, 12, 14), pl),
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 28, 20), (v) => v.set(v.x * 0.08 * (v.x < 0 ? 1.08 : 1), v.y * 0.07 * (v.y > 0.6 ? 0.96 : 1), v.z * 0.064)), pl);
        pon(h, deformar(new THREE.SphereGeometry(1, 20, 14), (v) => v.set(v.x * 0.06, v.y * 0.045, v.z * 0.055)), pecho, 0.025, -0.032, 0);
        // pico puntiagudo: mandíbula de arriba y de abajo
        pon(h, cuerpoX([[0.055, 0.017, 0.015, -0.004], [0.09, 0.009, 0.008, -0.009], [0.125, 0.0012, 0.0012, -0.015]], { seg: 16, kTapa: 0.3 }), pico);
        pon(h, cuerpoX([[0.055, 0.014, 0.008, -0.019], [0.11, 0.004, 0.003, -0.019]], { seg: 12 }), variar(pico, 0.8));
        const ojos = ojitos(h, 0.0135, [0.036, 0.014], 0.05, "#120c08", { lado: 1.05, sinBlanco: true });
        ojos.forEach((q, i) => pon(q, Geo.esf(0.0032, 8, 6), luz("#ffffff", 0.6), 0.011, 0.005, 0.0));
        return { ojos };
      },
      cola: [0.26, 0.11], colaN: 7,
      ala: { x: 0.04, y: 0.08, z: 0.15, cuerda: 0.28, grosor: 0.03, ins: 0.3, ext: 0.36, diedro: 0.1, cobertoras: claro, secundarias: medio, plegadaColores: [claro, medio, oscuro], plegadaLargo: 1.55 },
      cuelloBase: [0.17, 0.24], cuelloVuelo: 0.6,
      postura: 0.3, aleteo: { c: 3, A: 0.62 }, velVuelo: 3, alto: 0.68, largo: 0.95,
    });
  },

  condor(m1, m2, e) {
    const base = tono(m1, e, "#1f1f24", "color", { roughness: 0.75 });
    const satin = (m) => fisico(pelaje(m, e, { amp: 0.06, frec: 14, rug: 0.48, sheen: 1 }), { sheenColor: col("#7f8ea3"), sheenRoughness: 0.35 });
    const negro = satin(base), negroP = satin(variar(base, 0.82)), blanco = pelaje(mat("#f3f1ea"), e, { amp: 0.07, frec: 16, rug: 0.85 });
    const cabeza = new THREE.MeshPhysicalMaterial({ color: col("#8a5d55"), roughness: 0.55, sheen: 0.4, sheenColor: col("#d8a59a"), clearcoat: 0.15 });
    const cuelloM = new THREE.MeshPhysicalMaterial({ color: col("#9a6a60"), roughness: 0.6, sheen: 0.3, sheenColor: col("#e0b0a8") });
    const pico = new THREE.MeshPhysicalMaterial({ color: col("#dcd0b6"), roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.2 }), cresta = plastico("#3d2b28", 0.6);
    return ave(e, {
      hp: 0.35, zp: 0.13, rp: 0.04, mpata: plastico("#8a8681", 0.65),
      rx: 0.5, ry: 0.33, rz: 0.3, mc: negro, mv: negro, ma: negro, mpunta: negroP, mcola: negroP,
      perfil: (rx, ry, rz, yc) => [[-0.74, 0.04, 0.045, yc + 0.08], [-0.56, 0.13, 0.14, yc + 0.05], [-0.3, 0.235, 0.26, yc + 0.02], [0.0, 0.285, 0.3, yc], [0.25, 0.265, 0.28, yc + 0.02], [0.42, 0.19, 0.21, yc + 0.08], [0.52, 0.09, 0.11, yc + 0.15]],
      cab: [0.5, 0.68],
      cuello: (c) => pon(c, lanudo(tuboV([[0.4, 0.5, 0], [0.47, 0.6, 0], [0.5, 0.66, 0]], (u) => 0.075 - 0.02 * u, 12, 16), 0.006, 34, 6), cuelloM),
      cabeza(h) {
        // cabeza pelada y arrugada, cresta carnosa y pico muy ganchudo
        pon(h, lanudo(deformar(new THREE.SphereGeometry(1, 28, 22), (v) => v.set(v.x * 0.11 * (v.x < 0 ? 1.06 : 1), v.y * 0.09, v.z * 0.082)), 0.005, 46, 3), cabeza);
        pon(h, lanudo(cuerpoX([[-0.05, 0.01, 0.022, 0.09], [0.03, 0.013, 0.036, 0.1], [0.1, 0.009, 0.024, 0.075]], { seg: 14 }), 0.005, 50, 5), cresta);
        pon(h, cuerpoX([[0.07, 0.04, 0.042, -0.006], [0.13, 0.028, 0.03, -0.006], [0.17, 0.02, 0.022, -0.01]], { seg: 18 }), pico);
        pon(h, tuboV([[0.15, 0.004, 0], [0.19, -0.004, 0], [0.215, -0.03, 0], [0.205, -0.065, 0], [0.188, -0.078, 0]], (u) => 0.022 * (1 - 0.8 * u), 18, 10), pico);
        pon(h, cuerpoX([[0.08, 0.026, 0.012, -0.034], [0.16, 0.01, 0.006, -0.036]], { seg: 12 }), variar(pico, 0.85));
        const ojos = ojitos(h, 0.017, [0.06, 0.03], 0.068, "#7a2a18", { lado: 0.95, sinBlanco: true });
        ojos.forEach((q) => pon(q, Geo.esf(0.0035, 8, 6), luz("#ffffff", 0.5), 0.014, 0.006, 0));
        return { ojos };
      },
      cola: [0.55, 0.24], colaN: 8, cuelloBase: [0.4, 0.5], cuelloVuelo: 0.75,
      extra(cuerpo) {
        // collarín: anillo de motas blancas irregulares alrededor de la base del cuello
        const R = rng(77), motas = [], eje = new THREE.Vector3(0.45, 0.89, 0).normalize(), q = new THREE.Quaternion().setFromUnitVectors(_Y, eje);
        for (let i = 0; i < 30; i++) {
          const a = (i / 30) * TAU + R() * 0.15, r = 0.055 + R() * 0.03;
          const m = lanudo(new THREE.SphereGeometry(r, 12, 9), r * 0.35, 30 + R() * 20, 40 + i);
          const p = new THREE.Vector3(Math.cos(a) * 0.15, (R() - 0.5) * 0.06, Math.sin(a) * 0.15).applyQuaternion(q);
          m.translate(0.4 + p.x, 0.5 + p.y, p.z);
          motas.push(m);
        }
        pon(cuerpo, fusionar(motas), blanco);
      },
      ala: {
        x: 0.08, y: 0.12, z: 0.26, cuerda: 0.58, grosor: 0.045, ins: 0.8, ext: 0.62, diedro: 0.06, flecha: 0.05, pliegue: 1.05,
        dedos: true, banda: blanco, cobertoras: negro, secundarias: negroP, plegadaColores: [negro, blanco, negroP], plegadaLargo: 1.45,
      },
      postura: 0.62, aleteo: { c: 1.0, A: 0.5 }, velVuelo: 5, alto: 1.45, largo: 1.5,
    });
  },

  mariposa(m1, m2, e) {
    const ala = tono(m1, e, "#f08a24", "color", { roughness: 0.6, side: THREE.DoubleSide });
    const cuerpoM = pelaje(mat("#2a2420"), e, { amp: 0.1, frec: 60, rug: 0.7 }), punto = mat("#fbf6ea", { side: THREE.DoubleSide });
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0.12, 0);
    pon(c, deformar(cuerpoX([[-0.17, 0.012, 0.012], [-0.1, 0.028, 0.03], [-0.02, 0.03, 0.032], [0.06, 0.034, 0.036], [0.12, 0.03, 0.03]], { seg: 14, sub: 6 }),
      (v) => { v.y *= 1 + 0.08 * Math.sin(v.x * 140); v.z *= 1 + 0.08 * Math.sin(v.x * 140); }), cuerpoM);
    pon(c, lanudo(new THREE.SphereGeometry(0.042, 14, 10), 0.008, 70, 3), cuerpoM, 0.07, 0.005, 0, { s: [1.3, 1, 1] });
    pon(c, Geo.esf(0.034, 12, 10), cuerpoM, 0.15, 0.01, 0);
    [1, -1].forEach((l) => {
      tubo(c, [0.17, 0.04, l * 0.02], [0.3, 0.2, l * 0.09], 0.005, cuerpoM, 0.005, 5);
      pon(c, Geo.esf(0.012, 8, 6), cuerpoM, 0.3, 0.2, l * 0.09, { s: [1.6, 1, 1] });
    });
    // alas con su contorno real y un dibujo de venas, borde negro y lunares, pintado una vez
    const contornos = [
      [[0, 0.05], [0.1, 0.13], [0.24, 0.16], [0.31, 0.11], [0.3, 0.02], [0.24, -0.04], [0.13, -0.07], [0.02, -0.05]],
      [[0, 0.02], [0.08, 0.04], [0.17, 0.0], [0.21, -0.09], [0.16, -0.18], [0.07, -0.17], [0.01, -0.08]],
    ];
    const tex = contornos.map((cont, k) => texturaAla(cont, k, "#" + ala.color.getHexString()));
    const alas = [];
    [1, -1].forEach((l) => {
      [[0.04, 0, 0.3, 1], [-0.07, 1, -0.35, 0]].forEach(([x, k, giro, delantera]) => {
        const a = piv(c, x, 0.02, l * 0.03);
        const hoja = piv(a, 0, 0, 0);
        hoja.rotation.y = -l * giro * 0.4;
        const sh = new THREE.Shape(contornos[k].map(([z, xx]) => new THREE.Vector2(l * z, xx)));
        const geo = new THREE.ShapeGeometry(sh, 8);
        const pos = geo.attributes.position, uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) uv.setXY(i, Math.abs(pos.getX(i)) / 0.32, (pos.getY(i) + 0.2) / 0.4);
        geo.applyMatrix4(new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1));
        const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: tex[k], side: THREE.DoubleSide, roughness: 0.55, sheen: 0.6, sheenRoughness: 0.3, sheenColor: ala.color.clone().lerp(BLANCO, 0.5) });
        pon(hoja, geo, m);
        alas.push({ a, l, delantera });
      });
    });
    const k = vel0(e);
    function animar(accion, t) {
      let u, alto = 0, pitch = 0;
      switch (accion) {
        case "volar": case "cruzar": case "llegar": case "irse": case "despegar": case "aterrizar": {
          const ph = TAU * 2.6 * k * t;
          u = 0.15 + 1.2 * (0.5 + 0.5 * Math.sin(ph));
          alto = 0.03 * Math.sin(ph + PI); pitch = 0.15;
          if (accion === "aterrizar" && t > PERFIL.aterrizar) { u = mez(u, 1.45, suave((t - PERFIL.aterrizar) / 0.4)); pitch = 0; }
          break;
        }
        case "planear":
          u = 0.25 + 0.08 * Math.sin(TAU * 0.6 * t); pitch = 0.08; break;
        case "dormir":
          u = 1.5; break;
        default:
          u = 1.05 + 0.4 * Math.sin(TAU * 0.35 * t);
      }
      alas.forEach(({ a, l, delantera }) => { a.rotation.x = -l * (u * (delantera ? 1 : 0.95)); });
      c.position.y = 0.12 + alto;
      c.rotation.z = pitch;
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 0.6, largo: 0.6, ancho: 0.9, clase: "animal_aire", vel: { volar: 1.6, planear: 1.2 } };
  },

  pez(m1, m2, e) {
    const piel = fisico(tono(m1, e, "#f27a2a", "color", { roughness: 0.45 }), { roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: col("#ffe0b0") });
    const banda = new THREE.MeshPhysicalMaterial({ color: col("#fbf6ee"), roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }), filo = plastico("#1b1612", 0.4);
    const aleta = fisico(variar(piel, 0.92), { roughness: 0.4, clearcoat: 0.4, side: THREE.DoubleSide });
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0.3, 0);
    const perfil = [[-0.44, 0.03, 0.06, 0], [-0.36, 0.05, 0.1, 0], [-0.15, 0.13, 0.25, 0.005], [0.08, 0.165, 0.285, 0.0], [0.28, 0.145, 0.24, -0.01], [0.4, 0.1, 0.15, -0.02], [0.47, 0.04, 0.06, -0.03]];
    pon(c, cuerpoX(perfil, { seg: 28, sub: 5 }), piel);
    // bandas blancas con filo negro que abrazan el cuerpo
    [[0.17, 0.06], [-0.12, 0.055]].forEach(([x, a]) => {
      const tramo = (k, ex) => cuerpoX([x - a - ex, x, x + a + ex].map((xx) => { const q = enY(perfil, xx); return [xx, q[1] * k, q[2] * k, q[3]]; }), { seg: 28, kTapa: 0.05 });
      pon(c, tramo(1.03, 0.012), filo);
      pon(c, tramo(1.05, 0), banda);
    });
    const cola = piv(c, -0.4, 0, 0);
    const vertical = (pts, gr) => placa(pts, gr, 1).rotateX(-PI / 2);
    pon(cola, vertical([[0, 0.03], [0.17, -0.1], [0.2, -0.2], [0.08, -0.15], [0, -0.1], [-0.08, -0.15], [-0.2, -0.2], [-0.17, -0.1]], 0.016), aleta);
    pon(c, vertical([[0, 0.18], [0.07, 0.12], [0.09, 0.0], [0.07, -0.16], [0.0, -0.22]], 0.014), aleta, -0.02, 0.24, 0);
    pon(c, vertical([[0, 0.06], [-0.07, -0.02], [-0.06, -0.1], [0, -0.12]], 0.012), aleta, -0.12, -0.2, 0);
    const aletas = [1, -1].map((l) => {
      const a = piv(c, 0.12, -0.08, l * 0.13);
      pon(a, placa([[0, 0.02], [0.05, 0.0], [0.08, -0.06], [0.03, -0.08], [0, -0.03]], 0.01, l), aleta);
      return { a, l };
    });
    pon(c, tuboV([[0.455, -0.03, -0.025], [0.468, -0.036, 0], [0.455, -0.03, 0.025]], 0.007, 10, 6), filo);
    const ojos = ojitos(c, 0.034, [0.33, 0.07], 0.092, "#d9a441", { lado: 1.1, sinBlanco: true });
    const k = vel0(e);
    function animar(accion, t) {
      const nada = accion !== "esperar" && accion !== "dormir" && accion !== "girar" && accion !== "flotar";
      const fr = nada ? 2.2 * k : 0.8, A = nada ? 0.5 : 0.22;
      const ph = TAU * fr * t;
      cola.rotation.y = A * Math.sin(ph);
      c.rotation.y = -0.07 * A * Math.sin(ph - 0.5);
      c.position.y = 0.3 + 0.03 * Math.sin(TAU * 0.5 * t);
      aletas.forEach(({ a, l }) => { a.rotation.x = l * (0.3 + 0.35 * Math.sin(TAU * 1.6 * t + l)); a.rotation.y = -l * 0.4; });
      ojos.forEach((m) => (m.scale.y = accion === "dormir" ? 0.4 : 1));
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 0.6, largo: 1.2, ancho: 0.4, clase: "animal_agua", vel: { nadar: 1.4 } };
  },

  delfin(m1, m2, e) {
    const base = tono(m1, e, "#6f8fa8", "color", { roughness: 0.35 });
    const piel = fisico(base, { roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12, vertexColors: true });
    // contrasombra: lomo oscuro y vientre claro
    const sombreado = (geo) => manchar(geo, 0.04, 4, 6, (x, y) => 0.88 + 0.75 * paso01((-y + 0.02) / 0.14));
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0.27, 0);
    pon(c, sombreado(cuerpoX([[-0.5, 0.15, 0.17, 0.01], [-0.25, 0.2, 0.235, 0.015], [0.1, 0.23, 0.26, 0.0], [0.42, 0.205, 0.23, 0.0], [0.62, 0.155, 0.17, 0.005],
      [0.74, 0.1, 0.11, -0.03], [0.82, 0.05, 0.048, -0.07], [0.99, 0.038, 0.03, -0.075]], { seg: 32, sub: 6 })), piel);
    const vertical = (pts, gr) => placa(pts, gr, 1).rotateX(-PI / 2);
    pon(c, vertical([[0, 0.17], [0.13, 0.03], [0.21, -0.11], [0.17, -0.13], [0.05, -0.08], [0, -0.14]], 0.03), piel, -0.04, 0.2, 0);
    [1, -1].forEach((l) => { const a = piv(c, 0.34, -0.13, l * 0.17); a.rotation.set(l * 0.5, -l * 0.4, -0.35); pon(a, placa([[0, 0.05], [0.07, 0.02], [0.17, -0.08], [0.12, -0.1], [0, -0.05]], 0.025, l), piel); });
    pon(c, fusionar([1, -1].map((l) => tuboV([[0.97, -0.08, l * 0.018], [0.88, -0.085, l * 0.042], [0.78, -0.07, l * 0.08]], 0.004, 10, 5))), plastico("#2b333a", 0.5));
    const ojos = ojitos(c, 0.024, [0.64, 0.035], 0.148, "#1a1612", { lado: 1.0, sinBlanco: true });
    const cola = piv(c, -0.42, 0, 0);
    pon(cola, sombreado(cuerpoX([[-0.62, 0.035, 0.05, 0.0], [-0.4, 0.07, 0.1, 0.0], [-0.1, 0.13, 0.15, 0.0], [0.08, 0.16, 0.18, 0.008]], { seg: 24 })), piel);
    const aleta = piv(cola, -0.58, 0, 0);
    pon(aleta, placa([[0, 0.06], [0.12, 0.02], [0.28, -0.12], [0.23, -0.17], [0.09, -0.09], [0, -0.06], [-0.09, -0.09], [-0.23, -0.17], [-0.28, -0.12], [-0.12, 0.02]], 0.028, 1), piel);
    const k = vel0(e);
    function animar(accion, t) {
      const nada = accion !== "esperar" && accion !== "dormir" && accion !== "girar" && accion !== "flotar";
      const ph = TAU * (nada ? 1.4 * k : 0.5) * t, A = nada ? 0.32 : 0.12;
      cola.rotation.z = A * Math.sin(ph);
      aleta.rotation.z = 0.6 * A * Math.sin(ph - 0.9);
      c.rotation.z = -0.08 * A * Math.sin(ph + 0.6);
      c.position.y = 0.27 + 0.03 * Math.sin(ph + 1.5);
      ojos.forEach((m) => (m.scale.y = accion === "dormir" ? 0.2 : 1));
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 0.75, largo: 2.3, ancho: 0.6, clase: "animal_agua", vel: { nadar: 3 } };
  },

  tortuga(m1, m2, e) {
    const base = tono(m1, e, "#5d7b3a", "color", { roughness: 0.6 });
    const capa = fisico(base, { roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, vertexColors: true });
    const piel = pelaje(mat("#9fb86a"), e, { amp: 0.14, frec: 30, rug: 0.7, sheen: 0.3 }), panza = pelaje(mat("#e2cf95"), e, { amp: 0.1, frec: 12, rug: 0.6, sheen: 0.2 });
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0.17, 0);
    const A = 0.62, B = 0.36, C = 0.5;
    // caparazón: domo con escudos marcados (surcos hundidos y más oscuros entre placas)
    const centros = [[0, 1, 0]];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; centros.push([Math.cos(a) * 0.55, 0.83, Math.sin(a) * 0.55]); }
    for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; centros.push([Math.cos(a) * 0.93, 0.32, Math.sin(a) * 0.93]); }
    const cs = centros.map((q) => new THREE.Vector3(...q).normalize());
    const domo = new THREE.SphereGeometry(1, 56, 24, 0, TAU, 0, PI / 2);
    const colores = [], n = new THREE.Vector3();
    deformar(domo, (v) => {
      n.copy(v).normalize();
      let d1 = 9, d2 = 9;
      for (const q of cs) { const d = n.distanceTo(q); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      const surco = paso01((0.05 - (d2 - d1)) / 0.05), anillo = 0.5 + 0.5 * Math.sin(d1 * 45);
      const k = (1 - 0.05 * surco) * (1 + 0.008 * anillo);
      v.set(n.x * A * k, 0.02 + Math.max(0, n.y) * B * k, n.z * C * k);
      const tono = (1 - 0.6 * surco) * (0.85 + 0.3 * paso01((0.28 - d1) / 0.28)) * (0.97 + 0.06 * anillo);
      colores.push(tono, tono * 0.97, tono * 0.9);
    });
    domo.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
    pon(c, domo, capa);
    pon(c, cuerpoE([[-0.02, A * 0.95, C * 0.95], [0.03, A, C]], { seg: 40, kTapa0: 0.1, kTapaN: 0.05 }), panza);
    const cabeza = piv(c, 0.55, 0.04, 0);
    pon(cabeza, cuerpoX([[-0.12, 0.06, 0.06, 0], [0.04, 0.065, 0.068, 0.005], [0.14, 0.085, 0.085, 0.035], [0.25, 0.075, 0.07, 0.04], [0.31, 0.04, 0.04, 0.03]], { seg: 22 }), piel);
    pon(cabeza, tuboV([[0.3, 0.02, -0.035], [0.315, 0.018, 0], [0.3, 0.02, 0.035]], 0.0045, 10, 5), plastico("#3a4a2a", 0.5));
    const ojos = ojitos(cabeza, 0.02, [0.24, 0.075], 0.052, "#2a1d10", { lado: 1.0, sinBlanco: true });
    pon(c, cuerpoX([[-0.74, 0.004, 0.004, -0.02], [-0.66, 0.035, 0.03, 0], [-0.56, 0.05, 0.04, 0.01]], { seg: 12 }), piel);
    const patas = [[0.34, 1, 1], [0.34, -1, 1], [-0.34, 1, 0], [-0.34, -1, 0]].map(([x, l, del]) => {
      const p = piv(c, x, -0.01, l * 0.3);
      pon(p, deformar(miembro(del ? 0.22 : 0.16, [[0, 0.07, 0.07], [0.5, 0.06, 0.065], [0.85, 0.055, 0.075], [1, 0.035, 0.05]], { seg: 16 }), (v) => { v.z *= 0.65; }), piel);
      return { p, l, del };
    });
    const k = vel0(e);
    function animar(accion, t) {
      let y = 0.17, giro = 0, cab = 0.55, cabZ = 0;
      const ojo = accion === "dormir" ? 0.15 : 1;
      if (accion === "nadar") {
        const ph = TAU * 0.8 * k * t;
        patas.forEach(({ p, l, del }) => {
          const s = Math.sin(ph + (del ? 0 : PI / 2));
          p.rotation.set(l * (del ? 1.35 + 0.55 * s : 1.45 + 0.2 * s), del ? -l * (0.3 + 0.5 * Math.cos(ph)) : l * 0.6, del ? 0.6 : -0.9);
          p.scale.set(1, del ? 1.5 : 1.2, 1);
          p.position.y = -0.01;
        });
        y = 0.17 + 0.02 * Math.sin(2 * ph); giro = 0.04 * Math.sin(ph); cabZ = 0.1;
        raiz.position.y = -1.05 - 0.36;
      } else {
        const anda = accion === "caminar" || accion === "cruzar" || accion === "llegar" || accion === "irse" || accion === "correr";
        const { s: sr, f } = recorrido(accion === "correr" ? "caminar" : accion, t);
        const ph = TAU * (accion === "correr" ? 1.1 : 0.7) * k * sr, amp = anda ? f : 0;
        const fases = [0, PI, PI, 0];
        patas.forEach(({ p, l }, i) => {
          const s = Math.sin(ph + fases[i]);
          p.rotation.set(l * 0.55, 0, 0.45 * amp * s);
          p.scale.set(1, accion === "dormir" ? 0.12 : 1, 1);
          p.position.y = -0.01 + 0.03 * amp * Math.max(0, Math.cos(ph + fases[i]));
        });
        y = accion === "dormir" ? 0.05 : 0.23 + 0.012 * amp * Math.abs(Math.sin(ph));
        giro = 0.05 * amp * Math.sin(ph);
        if (accion === "dormir") cab = 0.42;
        if (accion === "comer") { cabZ = -0.45 + 0.08 * Math.sin(TAU * 1.5 * t); cab = 0.6; }
        else if (!anda) cabZ = 0.06 * Math.sin(TAU * 0.2 * t);
        raiz.position.y = -1.2;
      }
      c.position.y = y;
      c.rotation.set(0, giro, 0);
      cabeza.position.x = cab;
      cabeza.rotation.z = cabZ;
      ojos.forEach((m) => (m.scale.y = ojo));
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 0.6, largo: 1.45, ancho: 1.1, clase: "animal_agua", vel: { caminar: 0.3, correr: 0.5, nadar: 0.9 } };
  },

  moto(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e), cromo = cromoM(), negro = plastico("#1d1e21", 0.45), oscuro = plastico("#2b2d31", 0.55);
    const motorM = new THREE.MeshStandardMaterial({ color: col("#6a6d73"), metalness: 0.85, roughness: 0.32 });
    const cuero = new THREE.MeshPhysicalMaterial({ color: col("#1b1a19"), roughness: 0.55, sheen: 0.4, sheenColor: col("#5a5a5a"), clearcoat: 0.25, clearcoatRoughness: 0.5 });
    const ruedas = [rueda(raiz, 0.68, 0.33, 0, 0.33, 0.14, null, cromo, oscuro, { rayos: 6 }), rueda(raiz, -0.68, 0.33, 0, 0.33, 0.16, null, cromo, oscuro, { rayos: 6 })];
    // freno de disco adelante
    pon(ruedas[0], new THREE.CylinderGeometry(0.17, 0.17, 0.008, 36).rotateX(PI / 2), new THREE.MeshStandardMaterial({ color: col("#b8bcc2"), metalness: 0.9, roughness: 0.4 }), 0, 0, 0.05);
    // tanque en gota con su tapa
    pon(c, cuerpoX([[-0.02, 0.09, 0.06, 0.86], [0.1, 0.135, 0.105, 0.885], [0.24, 0.13, 0.1, 0.9], [0.36, 0.085, 0.07, 0.93]], { seg: 28 }), pint);
    pon(c, new THREE.CylinderGeometry(0.03, 0.03, 0.015, 18), cromo, 0.16, 0.99, 0);
    // asiento, colín con calavera y placa
    pon(c, cuerpoX([[-0.54, 0.085, 0.03, 0.88], [-0.36, 0.13, 0.05, 0.885], [-0.12, 0.14, 0.055, 0.88], [0.0, 0.1, 0.04, 0.87]], { seg: 24 }), cuero);
    pon(c, cuerpoX([[-0.84, 0.03, 0.03, 0.92], [-0.74, 0.08, 0.06, 0.9], [-0.55, 0.11, 0.075, 0.85], [-0.42, 0.1, 0.06, 0.82]], { seg: 22 }), pint);
    pon(c, cajaR(0.3, 0.16, 0.2, 0.04, 2), pint, -0.33, 0.74, 0);
    const freno = pon(c, Geo.esf(1, 16, 10), luz("#d62828", 0.4), -0.84, 0.915, 0, { s: [0.02, 0.03, 0.06] });
    pon(c, cajaR(0.012, 0.11, 0.17, 0.01, 1), plastico("#f2f0ea", 0.5), -0.82, 0.78, 0, { rz: 0.25 });
    // motor: bloque, cilindro con aletas, tapa lateral cromada
    pon(c, cajaR(0.36, 0.26, 0.22, 0.04, 2), motorM, -0.02, 0.47, 0);
    const aletas = [];
    for (let i = 0; i < 6; i++) aletas.push(cajaR(0.2, 0.018, 0.2, 0.008, 1).translate(0, i * 0.04, 0));
    pon(c, fusionar(aletas).rotateZ(-0.38), motorM, 0.12, 0.58, 0);
    pon(c, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 32).rotateX(PI / 2), cromo, -0.06, 0.44, 0.115);
    // escape cromado y silenciador
    pon(c, tuboV([[0.2, 0.62, 0.05], [0.24, 0.42, 0.12], [0.08, 0.3, 0.17], [-0.32, 0.34, 0.18]], 0.032, 32, 12), cromo);
    pon(c, cuerpoX([[-0.82, 0.035, 0.035, 0.42], [-0.74, 0.055, 0.055, 0.41], [-0.42, 0.05, 0.05, 0.36], [-0.32, 0.035, 0.035, 0.34]], { seg: 22, kTapa0: 0.3 }), cromo, 0, 0, 0.18);
    // chasis, basculante, amortiguadores con resorte
    [[[0.5, 1.0, 0], [0.02, 0.82, 0]], [[0.48, 0.96, 0], [0.16, 0.46, 0]], [[0.0, 0.82, 0], [-0.62, 0.86, 0]], [[-0.08, 0.42, 0], [-0.4, 0.8, 0]]].forEach(([a, b]) => tubo(c, a, b, 0.028, negro));
    [1, -1].forEach((l) => {
      tubo(c, [-0.08, 0.42, l * 0.09], [-0.68, 0.33, l * 0.09], 0.025, negro);
      tubo(c, [-0.52, 0.37, l * 0.1], [-0.43, 0.8, l * 0.1], 0.014, cromo);
      const hel = [];
      for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * 9 * TAU; hel.push([-0.505 + 0.07 * u + 0.022 * Math.cos(a), 0.42 + 0.3 * u, l * 0.1 + 0.022 * Math.sin(a)]); }
      pon(c, tuboV(hel, 0.006, 160, 5), plastico("#c23a2b", 0.4));
    });
    // horquilla: barras cromadas y botellas oscuras
    [1, -1].forEach((l) => { tubo(c, [0.68, 0.33, l * 0.085], [0.6, 0.62, l * 0.085], 0.032, oscuro); tubo(c, [0.6, 0.6, l * 0.085], [0.5, 1.0, l * 0.085], 0.022, cromo); });
    pon(c, cajaR(0.08, 0.04, 0.24, 0.015, 1), oscuro, 0.5, 1.0, 0, { rz: -0.4 });
    // faro redondo, direccionales, manubrio con puños y espejos
    const farol = faro(c, 0.6, 0.93, 0, 0.075, "#fff4d6", 1.1);
    [1, -1].forEach((l) => { pon(c, Geo.esf(1, 10, 8), luz("#ffa41c", 0.3), 0.6, 0.9, l * 0.16, { s: [0.02, 0.016, 0.016] }); pon(c, Geo.esf(1, 10, 8), luz("#ffa41c", 0.3), -0.78, 0.86, l * 0.12, { s: [0.016, 0.014, 0.02] }); });
    pon(c, tuboV([[0.42, 1.08, -0.31], [0.48, 1.06, -0.12], [0.48, 1.06, 0.12], [0.42, 1.08, 0.31]], 0.012, 24, 8), cromo);
    [1, -1].forEach((l) => {
      pon(c, cuerpoE([[0, 0.019, 0.019], [0.1, 0.02, 0.02]], { seg: 12 }), negro, 0.42, 1.08, l * 0.33, { rx: l * PI / 2 });
      espejo(c, [0.46, 1.08, l * 0.22], [0.4, 1.26, l * 0.3], 0.05, negro);
    });
    // guardabarros
    pon(c, guardabarro(0.37, 0.12, PI * 0.45, PI * 1.05), fisico(pint, { side: THREE.DoubleSide }), 0.68, 0.33, 0);
    pon(c, guardabarro(0.37, 0.14, PI * 0.95, PI * 1.45), fisico(pint, { side: THREE.DoubleSide }), -0.68, 0.33, 0);
    const piloto = conductor(c, { s: 0.92, cadera: [-0.22, 0.98], incl: 0.35, manos: [[0.46, 1.05, 0.27], [0.46, 1.05, -0.27]],
      pies: [[0.02, 0.4, 0.17], [0.02, 0.4, -0.17]], ropa: m2, pantalon: mat("#3b4252", { roughness: 0.8 }), casco: m1, visera: true });
    const animar = rodar([[ruedas[0], 0.33], [ruedas[1], 0.33]], 9, e, (acc, t, f) => {
      const parado = acc === "esperar" || acc === "estacionar" || acc === "llegar" ? suave((0.3 - f) / 0.3) : acc === "irse" ? 1 - suave(f / 0.3) : 0;
      piloto.pies([[mez(0.02, 0.15, parado), mez(0.4, 0.0, parado), mez(0.17, 0.32, parado)], [0.02, 0.4, -0.17]]);
      c.position.y = 0.006 * Math.sin(TAU * 7 * t) * (1 - f * 0.5);
      freno.material.emissiveIntensity = (acc === "llegar" || acc === "estacionar") && f > 0.02 ? 1.8 : 0.4;
    });
    animar("esperar", 0);
    return { grupo: g, animar, alto: piloto.alto, largo: 2.0, ancho: 0.7, clase: "vehiculo_tierra", vel: { manejar: 9, cruzar: 9, llegar: 9, irse: 9, estacionar: 9 } };
  },

  bicicleta(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e, 0.4, 0.3), metal = cromoM(), oscuro = plastico("#232427", 0.5), goma = gomaM();
    const cuero = new THREE.MeshPhysicalMaterial({ color: col("#2a2420"), roughness: 0.5, sheen: 0.4, sheenColor: col("#6a5a4a"), clearcoat: 0.3 });
    const R = 0.36, ruedas = [ruedaBici(raiz, 0.56, R, R, goma, metal), ruedaBici(raiz, -0.56, R, R, goma, metal)];
    const BB = [0, 0.32], asiento = [-0.14, 0.92], manubrio = [0.43, 0.98];
    tubo(c, [-0.56, R, 0.05], [BB[0], BB[1], 0.05], 0.018, pint, 0.018, 14);
    tubo(c, [-0.56, R, -0.05], [BB[0], BB[1], -0.05], 0.018, pint, 0.018, 14);
    tubo(c, [BB[0], BB[1], 0], [asiento[0], asiento[1], 0], 0.024, pint, 0.024, 14);
    tubo(c, [-0.56, R, 0.05], [asiento[0], asiento[1] - 0.05, 0], 0.016, pint, 0.016, 14);
    tubo(c, [-0.56, R, -0.05], [asiento[0], asiento[1] - 0.05, 0], 0.016, pint, 0.016, 14);
    tubo(c, [asiento[0], asiento[1] - 0.06, 0], [manubrio[0], manubrio[1] - 0.04, 0], 0.024, pint, 0.024, 14);
    tubo(c, [BB[0], BB[1], 0], [0.45, 0.8, 0], 0.03, pint, 0.026, 14);
    tubo(c, [0.45, 0.78, 0], [manubrio[0], manubrio[1], 0], 0.032, pint, 0.032, 14);
    [1, -1].forEach((l) => tubo(c, [0.45, 0.8, l * 0.04], [0.56, R, l * 0.05], 0.014, metal, 0.014, 10));
    tubo(c, [asiento[0], asiento[1], 0], [-0.17, 1.03, 0], 0.014, metal, 0.014, 10);
    pon(c, cuerpoX([[-0.28, 0.05, 0.02, 1.06], [-0.18, 0.075, 0.03, 1.065], [-0.06, 0.035, 0.022, 1.07], [0.02, 0.02, 0.016, 1.07]], { seg: 18 }), cuero);
    tubo(c, [manubrio[0], manubrio[1], 0], [0.38, 1.1, 0], 0.016, metal, 0.016, 10);
    pon(c, tuboV([[0.3, 1.1, -0.27], [0.38, 1.1, -0.14], [0.38, 1.1, 0.14], [0.3, 1.1, 0.27]], 0.011, 20, 8), metal);
    [1, -1].forEach((l) => pon(c, cuerpoE([[0, 0.016, 0.016], [0.09, 0.017, 0.017]], { seg: 12 }), goma, 0.3, 1.1, l * 0.25, { rx: l * PI / 2 }));
    // plato con dientes, piñón y cadena
    const dientes = [new THREE.CylinderGeometry(0.1, 0.1, 0.012, 40).rotateX(PI / 2)];
    for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; dientes.push(cajaR(0.012, 0.016, 0.01, 0.003, 1).translate(0, 0.106, 0).rotateZ(a)); }
    pon(c, fusionar(dientes), metal, BB[0], BB[1], 0.07);
    pon(c, new THREE.CylinderGeometry(0.045, 0.045, 0.012, 24).rotateX(PI / 2), metal, -0.56, R, 0.07);
    const cad = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, arriba = Math.sin(a) > 0; cad.push([arriba ? mez(-0.56, BB[0], 0.5 + 0.5 * Math.cos(a)) : mez(-0.56, BB[0], 0.5 + 0.5 * Math.cos(a)), (arriba ? mez(R + 0.045, BB[1] + 0.1, 0.5 + 0.5 * Math.cos(a)) : mez(R - 0.045, BB[1] - 0.1, 0.5 + 0.5 * Math.cos(a))), 0.07]); }
    pon(c, tuboV(cad, 0.006, 96, 5, true), plastico("#3a3b3e", 0.4));
    pon(c, Geo.esf(1, 10, 8), luz("#d62828", 0.5), -0.2, 0.86, 0, { s: [0.012, 0.022, 0.03] });
    const biela = piv(c, BB[0], BB[1], 0), Rb = 0.16;
    const pedales = [1, -1].map((l) => {
      pon(biela, cajaR(0.03, Rb, 0.02, 0.008, 1), metal, 0, -l * Rb / 2, l * 0.1);
      return pon(biela, cajaR(0.11, 0.025, 0.07, 0.008, 1), oscuro, 0, -l * Rb, l * 0.14);
    });
    const piloto = conductor(c, { s: 0.92, cadera: [-0.17, 1.1], incl: 0.5, manos: [[0.38, 1.1, 0.25], [0.38, 1.1, -0.25]],
      pies: [[0, 0.2, 0.17], [0, 0.45, -0.17]], ropa: m2, pantalon: mat("#3b4252", { roughness: 0.8 }), casco: m1, visera: false });
    const animar = rodar([[ruedas[0], R], [ruedas[1], R]], 5, e, (acc, t, f, d) => {
      const th = -(d / R) / 2.2;
      biela.rotation.z = th;
      pedales.forEach((p) => (p.rotation.z = -th));
      const pie = (l) => [BB[0] + Math.sin(th) * Rb * l, BB[1] - Math.cos(th) * Rb * l, l * 0.16];
      const parado = acc === "esperar" || acc === "estacionar" || acc === "llegar" ? suave((0.3 - f) / 0.3) : acc === "irse" ? 1 - suave(f / 0.3) : 0;
      const pd = pie(1);
      piloto.pies([[mez(pd[0], 0.2, parado), mez(pd[1], 0.0, parado), mez(pd[2], 0.3, parado)], pie(-1)]);
    });
    animar("esperar", 0);
    return { grupo: g, animar, alto: piloto.alto, largo: 1.85, ancho: 0.6, clase: "vehiculo_tierra", vel: { manejar: 5, cruzar: 5, llegar: 5, irse: 5, estacionar: 5 } };
  },

  mototaxi(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e), franja = pintura(m2, e, 0.3, 0.35), cromo = cromoM(), oscuro = plastico("#26272b", 0.55), negro = plastico("#1b1c1f", 0.45);
    const parabrisas = new THREE.MeshPhysicalMaterial({ color: col("#cfe3f1"), roughness: 0.04, metalness: 0, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide });
    const asiento = new THREE.MeshPhysicalMaterial({ color: col("#7a1f24"), roughness: 0.5, sheen: 0.5, sheenColor: col("#c06068"), clearcoat: 0.3 });
    const ruedas = [rueda(raiz, 1.08, 0.3, 0, 0.3, 0.13, null, cromo, oscuro), rueda(raiz, -0.58, 0.3, 0.6, 0.3, 0.16, null, cromo, oscuro), rueda(raiz, -0.58, 0.3, -0.6, 0.3, 0.16, null, cromo, oscuro)];
    // parte de moto
    [1, -1].forEach((l) => tubo(c, [1.08, 0.3, l * 0.07], [0.92, 0.98, l * 0.07], 0.022, cromo));
    pon(c, guardabarro(0.34, 0.11, PI * 0.4, PI * 1.0), fisico(pint, { side: THREE.DoubleSide }), 1.08, 0.3, 0);
    pon(c, tuboV([[0.82, 1.08, -0.3], [0.88, 1.06, -0.1], [0.88, 1.06, 0.1], [0.82, 1.08, 0.3]], 0.012, 20, 8), cromo);
    [1, -1].forEach((l) => espejo(c, [0.86, 1.08, l * 0.22], [0.8, 1.26, l * 0.3], 0.045, negro));
    pon(c, cuerpoX([[0.42, 0.08, 0.06, 0.78], [0.55, 0.13, 0.1, 0.8], [0.7, 0.12, 0.095, 0.82], [0.8, 0.08, 0.06, 0.84]], { seg: 24 }), pint);
    pon(c, cuerpoX([[0.16, 0.08, 0.03, 0.83], [0.3, 0.13, 0.05, 0.835], [0.44, 0.1, 0.04, 0.83]], { seg: 20 }), negro);
    pon(c, cajaR(0.36, 0.26, 0.24, 0.04, 2), new THREE.MeshStandardMaterial({ color: col("#6a6d73"), metalness: 0.85, roughness: 0.32 }), 0.45, 0.45, 0);
    tubo(c, [0.95, 0.85, 0], [0.25, 0.7, 0], 0.035, oscuro);
    pon(c, cajaR(0.6, 0.06, 0.36, 0.02, 1), oscuro, 0.5, 0.34, 0);
    const farol = faro(c, 1.0, 0.95, 0, 0.07, "#fff4d6", 1.1);
    // cabina de pasajeros con paneles redondeados, franja y techo arqueado
    pon(c, cajaR(1.25, 0.1, 1.15, 0.03, 2), oscuro, -0.45, 0.4, 0);
    [1, -1].forEach((l) => {
      pon(c, cajaR(1.2, 0.5, 0.05, 0.022, 2), pint, -0.45, 0.68, l * 0.57);
      pon(c, cajaR(1.22, 0.07, 0.06, 0.02, 1), franja, -0.45, 0.82, l * 0.578);
      pon(c, cajaR(0.5, 0.06, 0.18, 0.02, 1), pint, -0.58, 0.63, l * 0.6);
      tubo(c, [-1.03, 0.9, l * 0.55], [-1.03, 1.96, l * 0.55], 0.02, cromo);
      tubo(c, [0.12, 0.9, l * 0.55], [0.12, 1.96, l * 0.55], 0.02, cromo);
      tubo(c, [0.92, 1.1, l * 0.32], [0.98, 1.96, l * 0.4], 0.018, cromo);
      pon(c, guardabarro(0.34, 0.2, PI * 0.5, PI * 1.5), fisico(pint, { side: THREE.DoubleSide }), -0.58, 0.3, l * 0.6);
    });
    pon(c, cajaR(0.06, 1.0, 1.15, 0.025, 2), pint, -1.06, 0.88, 0);
    pon(c, cajaR(0.05, 0.45, 1.15, 0.02, 2), pint, 0.13, 0.66, 0);
    pon(c, cuerpoX([[-0.93, 0.48, 0.07, 0.62], [-0.5, 0.5, 0.075, 0.63]], { seg: 24, rt: (th) => 1 / Math.pow(Math.pow(Math.abs(Math.cos(th)), 4) + Math.pow(Math.abs(Math.sin(th)), 4), 0.25) }), asiento);
    pon(c, cajaR(0.12, 0.42, 1.0, 0.05, 2), asiento, -0.95, 0.9, 0);
    pon(c, deformar(cajaR(2.22, 0.07, 1.3, 0.03, 2), (v) => { v.y += 0.06 * (1 - (v.z / 0.65) ** 2); }), pint, -0.06, 1.99, 0);
    pon(c, deformar(cajaR(2.24, 0.06, 1.32, 0.02, 2), (v) => { v.y += 0.06 * (1 - (v.z / 0.66) ** 2) * 0.2; }), franja, -0.06, 1.93, 0);
    pon(c, cajaR(0.02, 0.7, 0.8, 0.02, 2), parabrisas, 0.99, 1.5, 0, { rz: -0.08 });
    const frenos = [1, -1].map((l) => pon(c, cajaR(0.03, 0.07, 0.12, 0.012, 1), luz("#d62828", 0.4), -1.1, 0.7, l * 0.42));
    pon(c, cajaR(0.012, 0.12, 0.26, 0.01, 1), plastico("#f4f4ef", 0.5), -1.1, 0.55, 0);
    const piloto = conductor(c, { s: 0.9, cadera: [0.36, 0.92], incl: 0.12, manos: [[0.86, 1.05, 0.27], [0.86, 1.05, -0.27]],
      pies: [[0.6, 0.38, 0.17], [0.6, 0.38, -0.17]], ropa: mat("#e8e2d0", { roughness: 0.8 }), pantalon: mat("#3b4252", { roughness: 0.8 }) });
    const animar = rodar([[ruedas[0], 0.3], [ruedas[1], 0.3], [ruedas[2], 0.3]], 6, e, (acc, t, f) => {
      c.position.y = 0.008 * Math.sin(TAU * 6 * t) * (0.4 + f);
      c.rotation.x = 0.012 * Math.sin(TAU * 0.9 * t) * f;
      frenos.forEach((m) => (m.material.emissiveIntensity = (acc === "llegar" || acc === "estacionar") && f > 0.02 ? 1.8 : 0.4));
    });
    animar("esperar", 0);
    return { grupo: g, animar, alto: 2.05, largo: 2.5, ancho: 1.35, clase: "vehiculo_tierra", vel: { manejar: 6, cruzar: 6, llegar: 6, irse: 6, estacionar: 6 } };
  },

  bus(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e), franja = pintura(m2, e, 0.3, 0.35), cromo = cromoM(), oscuro = plastico("#26272b", 0.55), negro = plastico("#151618", 0.5);
    const vidrio = vidrioM(), techo = plastico("#e9e9e4", 0.5), aro = new THREE.MeshStandardMaterial({ color: col("#c9ccd2"), metalness: 0.7, roughness: 0.3 });
    const ruedas = [];
    [1.85, -1.85].forEach((x) => [1, -1].forEach((l) => ruedas.push([rueda(raiz, x, 0.42, l * 0.55, 0.42, 0.3, null, aro, oscuro, { rayos: 8, aro: 0.58 }), 0.42])));
    // carrocería: parte alta entera y faldón con los pasos de rueda abiertos
    pon(c, cajaR(5.6, 1.2, 1.3, 0.16, 3), pint, 0, 1.45, 0);
    [[2.55, 0.5], [0, 2.7], [-2.55, 0.5]].forEach(([x, L]) => pon(c, cajaR(L, 0.5, 1.28, 0.08, 2), pint, x, 0.82, 0));
    [1.85, -1.85].forEach((x) => [1, -1].forEach((l) => pon(c, guardabarro(0.5, 0.2, PI * 0.5, PI * 1.5), fisico(oscuro, { side: THREE.DoubleSide }), x, 0.42, l * 0.55)));
    pon(c, cajaR(5.62, 0.13, 1.32, 0.04, 1), franja, 0, 1.0, 0);
    pon(c, cajaR(5.3, 0.14, 1.18, 0.07, 2), techo, -0.05, 2.08, 0);
    pon(c, cajaR(1.2, 0.18, 0.8, 0.06, 2), techo, -0.6, 2.2, 0);
    // ventanas laterales con marco de goma y parantes del color del bus
    pon(c, cajaR(4.5, 0.6, 1.316, 0.06, 2), vidrio, -0.22, 1.6, 0);
    const marcos = [];
    for (let i = 0; i < 8; i++) marcos.push(cajaR(0.07, 0.62, 1.322, 0.02, 1).translate(-2.45 + i * 0.66, 0, 0));
    pon(c, fusionar(marcos), pint, 0, 1.6, 0);
    pon(c, fusionar([cajaR(4.5, 0.03, 1.322, 0.01, 1).translate(0, 0.31, 0), cajaR(4.5, 0.03, 1.322, 0.01, 1).translate(0, -0.31, 0)]), negro, -0.22, 1.6, 0);
    // frente: parabrisas inclinado, letrero, parrilla, faros, parachoques; puerta de vidrio
    pon(c, cajaR(0.05, 0.9, 1.18, 0.04, 2), vidrio, 2.79, 1.52, 0, { rz: -0.06 });
    pon(c, cajaR(0.04, 0.16, 0.8, 0.02, 1), luz("#ffd166", 0.6), 2.81, 2.0, 0);
    pon(c, cajaR(0.05, 0.28, 0.7, 0.03, 1), negro, 2.81, 0.78, 0);
    pon(c, fusionar([0, 1, 2, 3].map((i) => cajaR(0.02, 0.025, 0.66, 0.01, 1).translate(0, -0.09 + i * 0.06, 0))), cromo, 2.835, 0.78, 0);
    [1, -1].forEach((l) => { faro(c, 2.8, 0.78, l * 0.47, 0.065, "#fff4d6", 1.1); faro(c, 2.8, 0.62, l * 0.47, 0.045, "#ffa41c", 0.15); });
    pon(c, cajaR(0.14, 0.2, 1.34, 0.06, 2), negro, 2.82, 0.5, 0);
    pon(c, cajaR(0.14, 0.2, 1.34, 0.06, 2), negro, -2.82, 0.5, 0);
    pon(c, cajaR(0.56, 1.18, 0.02, 0.02, 1), vidrio, 2.3, 1.18, 0.655);
    pon(c, fusionar([cajaR(0.6, 0.03, 0.03, 0.01, 1).translate(0, 0.6, 0), cajaR(0.6, 0.03, 0.03, 0.01, 1).translate(0, -0.6, 0), cajaR(0.03, 1.2, 0.03, 0.01, 1).translate(0, 0, 0)]), negro, 2.3, 1.18, 0.665);
    pon(c, cajaR(0.04, 0.5, 1.0, 0.03, 2), vidrio, -2.8, 1.6, 0);
    const frenos = [1, -1].map((l) => pon(c, cajaR(0.03, 0.18, 0.16, 0.015, 1), luz("#d62828", 0.4), -2.82, 0.8, l * 0.48));
    const direccionales = [1, -1].flatMap((l) => [pon(c, cajaR(0.03, 0.08, 0.1, 0.01, 1), luz("#ffa41c", 0), 2.82, 0.95, l * 0.56), pon(c, cajaR(0.03, 0.08, 0.1, 0.01, 1), luz("#ffa41c", 0), -2.82, 0.98, l * 0.56)]);
    [1, -1].forEach((l) => espejo(c, [2.8, 1.75, l * 0.62], [3.0, 1.55, l * 0.8], 0.09, negro));
    const animar = rodar(ruedas, 7, e, (acc, t, f) => {
      c.rotation.x = 0.008 * Math.sin(TAU * 0.7 * t) * f;
      c.position.y = 0.006 * Math.sin(TAU * 4 * t) * (0.3 + f);
      frenos.forEach((m) => (m.material.emissiveIntensity = (acc === "llegar" || acc === "estacionar") && f > 0.02 ? 1.8 : 0.4));
      const parpadea = acc === "estacionar" && Math.floor(t * 3) % 2 === 0 ? 1.8 : 0;
      direccionales.forEach((m, i) => (m.material.emissiveIntensity = i < 2 ? parpadea : 0));
    });
    animar("esperar", 0);
    return { grupo: g, animar, alto: 2.15, largo: 5.7, ancho: 1.35, clase: "vehiculo_tierra", vel: { manejar: 7, cruzar: 7, llegar: 7, irse: 7, estacionar: 7 } };
  },

  camion(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e), franja = pintura(m2, e, 0.3, 0.35), cromo = cromoM(), oscuro = plastico("#26272b", 0.55), negro = plastico("#151618", 0.5);
    const vidrio = vidrioM(), carga = plastico("#ecebe6", 0.45), aro = new THREE.MeshStandardMaterial({ color: col("#c9ccd2"), metalness: 0.7, roughness: 0.3 });
    const ruedas = [];
    [1.85, -1.25, -1.95].forEach((x) => [1, -1].forEach((l) => ruedas.push([rueda(raiz, x, 0.42, l * 0.55, 0.42, 0.3, null, aro, oscuro, { rayos: 8, aro: 0.58 }), 0.42])));
    pon(c, cajaR(4.7, 0.22, 1.0, 0.04, 1), oscuro, -0.05, 0.62, 0);
    // cabina: cuerpo alto, frente bajo, pasos de rueda y deflector en el techo
    pon(c, cajaR(1.1, 1.0, 1.26, 0.12, 3), pint, 1.86, 1.35, 0);
    pon(c, cajaR(0.32, 0.5, 1.26, 0.08, 2), pint, 2.28, 0.85, 0);
    pon(c, cajaR(0.3, 0.5, 1.26, 0.06, 2), pint, 1.42, 0.85, 0);
    [1, -1].forEach((l) => pon(c, guardabarro(0.5, 0.18, PI * 0.5, PI * 1.5), fisico(pint, { side: THREE.DoubleSide }), 1.85, 0.42, l * 0.56));
    pon(c, deformar(cajaR(0.9, 0.22, 1.2, 0.08, 2), (v) => { v.y += 0.12 * Math.max(0, -v.x) / 0.45 * (v.y > 0 ? 1 : 0); }), pint, 1.75, 1.92, 0);
    pon(c, cajaR(0.05, 0.52, 1.12, 0.03, 2), vidrio, 2.41, 1.55, 0, { rz: -0.05 });
    [1, -1].forEach((l) => pon(c, cajaR(0.5, 0.42, 0.02, 0.02, 1), vidrio, 1.98, 1.56, l * 0.632));
    pon(c, cajaR(0.04, 0.34, 0.9, 0.02, 1), negro, 2.44, 0.85, 0);
    pon(c, fusionar([0, 1, 2, 3, 4].map((i) => cajaR(0.025, 0.03, 0.86, 0.01, 1).translate(0, -0.12 + i * 0.06, 0))), cromo, 2.465, 0.85, 0);
    pon(c, cajaR(0.14, 0.18, 1.3, 0.05, 2), cromo, 2.46, 0.52, 0);
    [1, -1].forEach((l) => { faro(c, 2.44, 0.72, l * 0.48, 0.065, "#fff4d6", 1.1, 1, [0.8, 1.3]); espejo(c, [2.3, 1.7, l * 0.63], [2.45, 1.45, l * 0.82], 0.1, negro); });
    tubo(c, [1.25, 0.9, 0.52], [1.25, 2.15, 0.52], 0.045, cromo);
    pon(c, new THREE.CylinderGeometry(0.16, 0.16, 0.6, 28).rotateZ(PI / 2), cromo, 0.95, 0.62, 0.55);
    // caja de carga sobre el chasis, con nervios, rieles y puertas atrás
    pon(c, cajaR(3.55, 1.4, 1.32, 0.04, 2), carga, -0.62, 1.65, 0);
    const nervios = [];
    for (let i = 0; i < 12; i++) nervios.push(cajaR(0.04, 1.36, 1.345, 0.01, 1).translate(-1.68 + i * 0.305, 0, 0));
    pon(c, fusionar(nervios), plastico("#d9d8d2", 0.5), -0.62, 1.65, 0);
    pon(c, cajaR(3.57, 0.14, 1.34, 0.03, 1), franja, -0.62, 0.98, 0);
    pon(c, cajaR(3.57, 0.06, 1.34, 0.02, 1), franja, -0.62, 2.33, 0);
    pon(c, fusionar([cajaR(0.03, 1.3, 0.02, 0.008, 1), cajaR(0.03, 0.04, 0.12, 0.01, 1).translate(0, 0, 0.1), cajaR(0.03, 0.04, 0.12, 0.01, 1).translate(0, 0, -0.1)]), cromo, -2.41, 1.65, 0);
    [1.85, -1.6].forEach((x) => [1, -1].forEach((l) => pon(c, cajaR(x > 0 ? 0.95 : 1.65, 0.06, 0.34, 0.02, 1), oscuro, x, 0.92, l * 0.56)));
    [-1.25, -1.95].forEach((x) => [1, -1].forEach((l) => pon(c, guardabarro(0.48, 0.34, PI * 0.5, PI * 1.5), fisico(oscuro, { side: THREE.DoubleSide }), x, 0.42, l * 0.55)));
    const frenos = [1, -1].map((l) => pon(c, cajaR(0.03, 0.18, 0.16, 0.015, 1), luz("#d62828", 0.4), -2.42, 0.82, l * 0.5));
    const direccionales = [1, -1].map((l) => pon(c, cajaR(0.03, 0.08, 0.1, 0.01, 1), luz("#ffa41c", 0), 2.45, 0.98, l * 0.55));
    const animar = rodar(ruedas, 7, e, (acc, t, f) => {
      c.rotation.x = 0.008 * Math.sin(TAU * 0.6 * t) * f;
      c.position.y = 0.007 * Math.sin(TAU * 4 * t) * (0.3 + f);
      frenos.forEach((m) => (m.material.emissiveIntensity = (acc === "llegar" || acc === "estacionar") && f > 0.02 ? 1.8 : 0.4));
      const parpadea = acc === "estacionar" && Math.floor(t * 3) % 2 === 0 ? 1.8 : 0;
      direccionales.forEach((m) => (m.material.emissiveIntensity = parpadea));
    });
    animar("esperar", 0);
    return { grupo: g, animar, alto: 2.35, largo: 4.9, ancho: 1.35, clase: "vehiculo_tierra", vel: { manejar: 7, cruzar: 7, llegar: 7, irse: 7, estacionar: 7 } };
  },

  tren(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e, 0.3, 0.3), franja = pintura(m2, e, 0.3, 0.35), oscuro = plastico("#24262a", 0.5), negro = plastico("#151618", 0.45);
    const oro = new THREE.MeshStandardMaterial({ color: col("#d4a64a"), metalness: 1, roughness: 0.22 }), vidrio = vidrioM(), metal = cromoM();
    const roja = pintura(mat("#b3302b"), null, 0.2, 0.35), hierro = new THREE.MeshStandardMaterial({ color: col("#3a3c40"), metalness: 0.8, roughness: 0.45 });
    const ruedas = [];
    // locomotora: caldera con zunchos de bronce, chimenea, domos, cabina y quitapiedras
    pon(c, new THREE.CylinderGeometry(0.42, 0.42, 1.75, 40).rotateZ(PI / 2), pint, 3.22, 1.08, 0);
    pon(c, fusionar([2.5, 2.95, 3.4, 3.85].map((x) => new THREE.TorusGeometry(0.425, 0.012, 8, 40).rotateY(PI / 2).translate(x, 0, 0))), oro, 0, 1.08, 0);
    pon(c, new THREE.CylinderGeometry(0.44, 0.44, 0.22, 40).rotateZ(PI / 2), oscuro, 4.2, 1.08, 0);
    pon(c, new THREE.CylinderGeometry(0.3, 0.3, 0.04, 32).rotateZ(PI / 2), negro, 4.32, 1.08, 0);
    pon(c, new THREE.LatheGeometry([V2(0.11, 0), V2(0.12, 0.25), V2(0.2, 0.42), V2(0.21, 0.47), V2(0.17, 0.47)], 32), negro, 3.95, 1.42, 0);
    pon(c, new THREE.LatheGeometry([V2(0.2, 0), V2(0.17, 0.1), V2(0.12, 0.2), V2(0.0, 0.24)], 32), oro, 3.2, 1.42, 0);
    pon(c, new THREE.LatheGeometry([V2(0.14, 0), V2(0.12, 0.08), V2(0.0, 0.16)], 24), pint, 2.65, 1.45, 0);
    pon(c, cajaR(1.0, 1.05, 1.15, 0.05, 2), pint, 1.85, 1.38, 0);
    pon(c, deformar(cajaR(1.18, 0.08, 1.32, 0.03, 2), (v) => { v.y += 0.07 * (1 - (v.z / 0.66) ** 2); }), oscuro, 1.85, 1.94, 0);
    pon(c, cajaR(0.4, 0.38, 1.172, 0.04, 2), vidrio, 1.95, 1.58, 0);
    pon(c, cajaR(3.05, 0.2, 1.05, 0.04, 2), oscuro, 2.8, 0.6, 0);
    const pilot = [];
    for (let i = -3; i <= 3; i++) pilot.push(cajaR(0.04, 0.52, 0.04, 0.01, 1).rotateX(i * 0.14).rotateZ(0.65).translate(0, 0, i * 0.1));
    pon(c, fusionar(pilot), roja, 4.42, 0.42, 0);
    faro(c, 4.32, 1.58, 0, 0.1, "#fff3c4", 1.3);
    pon(c, cajaR(0.18, 0.2, 0.22, 0.03, 1), negro, 4.24, 1.58, 0);
    [1, -1].forEach((l) => pon(c, new THREE.CylinderGeometry(0.12, 0.12, 0.42, 24).rotateZ(PI / 2), hierro, 3.9, 0.55, l * 0.45));
    [3.6, 2.85, 2.1].forEach((x) => [1, -1].forEach((l) => ruedas.push([rueda(raiz, x, 0.38, l * 0.48, 0.38, 0.1, roja, metal, hierro, { acero: true }), 0.38])));
    const bielas = [1, -1].map((l) => pon(c, cajaR(1.65, 0.05, 0.03, 0.015, 1), metal, 2.85, 0.38, l * 0.55));
    // vagones con techo curvo, ventanas con marco, franja y bogíes
    [-0.2, -3.0].forEach((x0) => {
      pon(c, cajaR(2.6, 1.25, 1.15, 0.08, 2), pint, x0, 1.22, 0);
      pon(c, deformar(cajaR(2.66, 0.1, 1.2, 0.04, 2), (v) => { v.y += 0.09 * (1 - (v.z / 0.6) ** 2); }), oscuro, x0, 1.86, 0);
      pon(c, cajaR(2.1, 0.42, 1.165, 0.04, 2), vidrio, x0, 1.42, 0);
      pon(c, fusionar([-1.05, -0.55, 0, 0.55, 1.05].map((dx) => cajaR(0.08, 0.44, 1.175, 0.02, 1).translate(dx, 0, 0))), pint, x0, 1.42, 0);
      pon(c, cajaR(2.62, 0.1, 1.17, 0.03, 1), franja, x0, 0.98, 0);
      pon(c, cajaR(2.6, 0.16, 0.9, 0.04, 1), oscuro, x0, 0.55, 0);
      [0.85, -0.85].forEach((dx) => { pon(c, cajaR(0.85, 0.14, 0.95, 0.03, 1), hierro, x0 + dx, 0.36, 0); [1, -1].forEach((l) => ruedas.push([rueda(raiz, x0 + dx, 0.3, l * 0.46, 0.3, 0.1, oscuro, metal, negro, { acero: true }), 0.3])); });
      pon(c, cajaR(0.3, 0.1, 0.12, 0.03, 1), negro, x0 + 1.4, 0.6, 0);
    });
    // humo: bocanadas algodonosas
    const humo = [], gris = new THREE.MeshStandardMaterial({ color: col("#eceae4"), roughness: 1, transparent: true, depthWrite: false });
    for (let i = 0; i < 6; i++) humo.push(pon(c, lanudo(new THREE.SphereGeometry(0.2, 18, 12), 0.05, 9, 30 + i), gris.clone(), 3.95, 2, 0));
    const animar = rodar(ruedas, 8, e, (acc, t, f, d) => {
      const th = -d / 0.38;
      bielas.forEach((b, i) => b.position.set(2.85 + 0.16 * Math.cos(th + i * PI / 2), 0.38 + 0.16 * Math.sin(th + i * PI / 2), b.position.z));
      humo.forEach((h, i) => {
        const u = ciclo(t * 0.9 + i / humo.length, 1);
        h.position.set(3.95 - u * (0.4 + 2.2 * f), 1.95 + u * (1.1 - 0.4 * f), 0.05 * Math.sin(i * 2.1));
        h.scale.setScalar(0.5 + u * 1.8);
        h.material.opacity = 0.85 * (1 - u);
      });
      c.position.y = 0.005 * Math.sin(TAU * 3 * t) * f;
    });
    animar("esperar", 0);
    return { grupo: g, animar, alto: 2.1, largo: 8.8, ancho: 1.35, clase: "vehiculo_tierra", vel: { manejar: 8, cruzar: 8, llegar: 8, irse: 8 } };
  },

  helicoptero(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    const pint = pintura(m1, e), franja = pintura(m2, e, 0.3, 0.35), vidrio = vidrioM("#13202b"), gris = new THREE.MeshStandardMaterial({ color: col("#4a4e55"), metalness: 0.6, roughness: 0.4 });
    const pala = plastico("#26282c", 0.45), cromo = cromoM();
    [1, -1].forEach((l) => {
      tubo(c, [-0.75, 0.05, l * 0.48], [0.8, 0.05, l * 0.48], 0.03, cromo, 0.03, 12);
      pon(c, tuboV([[0.75, 0.05, l * 0.48], [0.9, 0.08, l * 0.48], [0.98, 0.18, l * 0.48]], 0.03, 12, 10), cromo);
      tubo(c, [-0.42, 0.05, l * 0.48], [-0.32, 0.5, l * 0.3], 0.026, gris, 0.026, 10);
      tubo(c, [0.42, 0.05, l * 0.48], [0.36, 0.5, l * 0.3], 0.026, gris, 0.026, 10);
    });
    // fuselaje en gota con la cúpula de vidrio y el botalón de cola afinado
    pon(c, cuerpoX([[-0.85, 0.2, 0.2, 1.0], [-0.55, 0.42, 0.42, 0.92], [-0.1, 0.55, 0.55, 0.88], [0.35, 0.52, 0.5, 0.86], [0.75, 0.38, 0.36, 0.84], [1.02, 0.12, 0.14, 0.82]], { seg: 36, sub: 6 }), pint);
    pon(c, cuerpoX([[0.15, 0.5, 0.36, 1.06], [0.5, 0.48, 0.38, 1.0], [0.82, 0.36, 0.3, 0.92], [1.02, 0.14, 0.12, 0.86]], { seg: 32, sub: 6 }), vidrio, 0.02, 0, 0);
    pon(c, cuerpoX([[-0.45, 0.4, 0.06, 0.62], [0.6, 0.38, 0.06, 0.6]], { seg: 28 }), franja, 0, 0, 0);
    pon(c, cuerpoX([[-2.32, 0.05, 0.06, 1.2], [-1.6, 0.075, 0.085, 1.14], [-0.8, 0.13, 0.16, 1.06], [-0.6, 0.15, 0.2, 1.02]], { seg: 22 }), pint);
    const vertical = (pts, gr) => placa(pts, gr, 1).rotateX(-PI / 2);
    pon(c, vertical([[0, 0.12], [0.5, -0.05], [0.52, -0.2], [0.0, -0.22]], 0.04), pint, -2.18, 1.2, 0);
    pon(c, placa([[-0.32, -0.06], [-0.3, 0.06], [0.3, 0.06], [0.32, -0.06]], 0.035, 1), pint, -1.95, 1.17, 0);
    pon(c, cuerpoX([[-0.5, 0.18, 0.12, 1.42], [-0.1, 0.22, 0.17, 1.44], [0.25, 0.2, 0.14, 1.42], [0.4, 0.12, 0.08, 1.4]], { seg: 24 }), gris);
    pon(c, new THREE.CylinderGeometry(0.05, 0.065, 0.25, 16), gris, 0.05, 1.62, 0);
    const rotor = piv(c, 0.05, 1.76, 0);
    pon(rotor, new THREE.CylinderGeometry(0.1, 0.1, 0.08, 20), gris);
    [0, PI / 2, PI, PI * 1.5].forEach((r) => pon(rotor, deformar(cajaR(1.9, 0.03, 0.15, 0.012, 1), (v) => { v.z *= 1 - 0.3 * Math.max(0, v.x / 0.95); v.y += 0.02 * v.x / 0.95; }).translate(1.0, 0, 0), pala, 0, 0.02, 0, { ry: r }));
    const disco = pon(rotor, new THREE.CylinderGeometry(1.95, 1.95, 0.01, 48), new THREE.MeshStandardMaterial({ color: col("#3a3d42"), transparent: true, opacity: 0.15, depthWrite: false }), 0, 0.02, 0);
    const cola = piv(c, -2.36, 1.42, 0.08);
    pon(cola, new THREE.CylinderGeometry(0.04, 0.04, 0.06, 12).rotateX(PI / 2), gris);
    [0, PI / 2].forEach((r) => pon(cola, cajaR(0.06, 0.56, 0.02, 0.008, 1), pala, 0, 0, 0.03, { rz: r }));
    const baliza = pon(c, Geo.esf(1, 10, 8), luz("#ff4040", 1), -1.05, 0.55, 0, { s: [0.04, 0.03, 0.04] });
    faro(c, 0.98, 0.7, 0, 0.05, "#fff4d6", 1.0);
    [1, -1].forEach((l) => pon(c, Geo.esf(1, 8, 6), luz(l > 0 ? "#2fd36b" : "#ff3b3b", 1.2), -0.1, 1.0, l * 0.55, { s: [0.025, 0.025, 0.025] }));
    function giro(accion, t) {
      const W = TAU * 1.7;
      if (accion === "despegar") { const T = 1.5; return t < T ? { a: (W * t * t) / (2 * T), v: t / T } : { a: W * (t - T / 2), v: 1 }; }
      if (accion === "aterrizar") {
        const T = PERFIL.aterrizar, B = 1.6;
        if (t < T) return { a: W * t, v: 1 };
        const u = Math.min(t - T, B);
        return { a: W * T + W * (u - (u * u) / (2 * B)), v: 1 - u / B };
      }
      if (accion === "esperar" || accion === "estacionar" || accion === "dormir") return { a: 0.6, v: 0 };
      return { a: W * t, v: 1 };
    }
    function animar(accion, t) {
      const { a, v } = giro(accion, t);
      rotor.rotation.y = a;
      cola.rotation.z = a * 2.3;
      disco.material.opacity = 0.16 * v;
      let pitch = 0;
      if (accion === "volar" || accion === "cruzar" || accion === "llegar" || accion === "irse" || accion === "planear") pitch = -0.12 * recorrido(accion === "planear" ? "volar" : accion, t).f;
      if (accion === "aterrizar") pitch = t < PERFIL.aterrizar ? 0.1 * suave((t / PERFIL.aterrizar - 0.6) / 0.4) : 0.1 * (1 - suave(t - PERFIL.aterrizar));
      if (accion === "despegar") pitch = -0.08 * suave((t - 1.2) / 1.2);
      c.rotation.set(0.015 * Math.sin(TAU * 0.4 * t) * v, 0, pitch);
      c.position.y = 0.004 * Math.sin(TAU * 9 * t) * v;
      baliza.material.emissiveIntensity = ciclo(t, 1) < 0.15 ? 2.2 : 0.2;
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 1.85, largo: 3.9, ancho: 3.9, clase: "vehiculo_aire", vel: { volar: 8, cruzar: 8 } };
  },

  globo(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), pend = piv(raiz, 0, 2.68, 0);
    const tela2 = (m) => { const k = tela(m, e, 0.6); k.side = THREE.DoubleSide; k.sheen = 0.6; return k; };
    const mA = tela2(m1), mB = tela2(m2);
    // envoltura: perfil real de globo (gota invertida) en gajos que se abomban entre las cintas
    const perfil = [];
    for (let i = 0; i <= 28; i++) {
      const u = i / 28, a = -PI / 2 + u * PI * 0.92;
      let r = 1.3 * Math.cos(a), y = 1.3 * 1.12 * Math.sin(a);
      if (a < -0.25) { const k = (a + PI / 2) / (PI / 2 - 0.25); r = mez(0.36, 1.3 * Math.cos(-0.25), Math.pow(k, 0.75)); y = mez(-1.75, 1.3 * 1.12 * Math.sin(-0.25), k); }
      perfil.push(V2(Math.max(0.02, r), y));
    }
    perfil.push(V2(0.02, 1.3 * 1.12));
    const N = 12;
    for (let i = 0; i < N; i++) {
      const geo = new THREE.LatheGeometry(perfil, 10, (i * TAU) / N, TAU / N);
      const pos = geo.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j), z = pos.getZ(j), r = Math.hypot(x, z), ph = Math.atan2(x, z) - (i * TAU) / N;
        const k = 1 + 0.035 * Math.sin(((((ph % (TAU / N)) + TAU / N) % (TAU / N)) / (TAU / N)) * PI);
        pos.setX(j, x * k); pos.setZ(j, z * k);
      }
      normalesSuaves(geo);
      pon(pend, geo, i % 2 ? mB : mA);
    }
    const cintas = [];
    for (let i = 0; i < N; i++) { const a = (i * TAU) / N; cintas.push(tuboV(perfil.filter((_, k) => k % 2 === 0).map((p) => [Math.sin(a) * p.x * 1.004, p.y, Math.cos(a) * p.x * 1.004]), 0.009, 40, 4)); }
    pon(pend, fusionar(cintas), plastico("#3a3634", 0.6));
    pon(pend, new THREE.CylinderGeometry(0.22, 0.22, 0.06, 24), mA, 0, 1.45, 0);
    pon(pend, new THREE.TorusGeometry(0.36, 0.025, 8, 32), cromoM(), 0, -1.75, 0, { rx: PI / 2 });
    const cuerda = plastico("#6b5a48", 0.9);
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => tubo(pend, [a * 0.28, -1.75, b * 0.28], [a * 0.27, -2.24, b * 0.27], 0.01, cuerda, 0.01, 5));
    // quemador con su marco y la llama
    pon(pend, fusionar([new THREE.CylinderGeometry(0.1, 0.12, 0.14, 20), new THREE.TorusGeometry(0.12, 0.015, 8, 24).rotateX(PI / 2).translate(0, -0.07, 0)]), cromoM(), 0, -2.1, 0);
    const llama = piv(pend, 0, -2.04, 0);
    pon(llama, Geo.cono(0.11, 0.5, 16), new THREE.MeshStandardMaterial({ color: col("#ff9a3c"), emissive: col("#ff7a1a"), emissiveIntensity: 1.8, transparent: true, opacity: 0.85, depthWrite: false }), 0, 0.27, 0);
    pon(llama, Geo.cono(0.055, 0.3, 12), new THREE.MeshStandardMaterial({ color: col("#ffe07a"), emissive: col("#ffd24a"), emissiveIntensity: 2.4 }), 0, 0.17, 0);
    // canasta de mimbre (madera tejida) con borde de cuero acolchado
    const mimbre = materialTextura("madera", { color: "#a8743f", repeat: [2, 1], relieve: 1.6 });
    pon(pend, cajaR(0.58, 0.44, 0.58, 0.05, 2), mimbre, 0, -2.46, 0);
    const cuero = new THREE.MeshPhysicalMaterial({ color: col("#5a3a22"), roughness: 0.5, sheen: 0.4, clearcoat: 0.2 });
    pon(pend, deformar(new THREE.TorusGeometry(0.4, 0.035, 10, 4, TAU), (v) => {}), cuero, 0, -2.24, 0, { rx: PI / 2, rz: PI / 4 });
    pon(pend, cajaR(0.62, 0.05, 0.62, 0.02, 1), variar(cuero, 0.8), 0, -2.655, 0);
    function animar(accion, t) {
      let fuego = ciclo(t, 3.2) < 0.32 ? 1 : 0.22;
      if (accion === "despegar") fuego = t < 2.2 ? 1 : fuego;
      if (accion === "aterrizar" && t > PERFIL.aterrizar) fuego = 0.15;
      const parpadeo = 1 + 0.15 * Math.sin(t * 31) + 0.1 * Math.sin(t * 17.3);
      llama.scale.set(fuego > 0.5 ? 1 : 0.6, fuego * parpadeo, fuego > 0.5 ? 1 : 0.6);
      const quieto = accion === "aterrizar" && t > PERFIL.aterrizar + 0.5;
      const amp = quieto ? 0.1 : 1;
      pend.rotation.set(0.02 * amp * Math.sin(TAU * 0.19 * t + 1), 0.05 * Math.sin(TAU * 0.05 * t), 0.03 * amp * Math.sin(TAU * 0.25 * t));
      pend.scale.setScalar(1 + 0.006 * Math.sin(TAU * 0.3 * t));
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 4.15, largo: 2.6, ancho: 2.6, clase: "vehiculo_aire", vel: { volar: 2, planear: 1.5, cruzar: 2 } };
  },

  canoa(m1, m2, e) {
    const madera = tono(m1, e, "#a0693a", "color", { roughness: 0.75 });
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    // casco abierto: media sección elíptica que se afina en proa y popa, con la borda que sube en las puntas
    const Lc = 1.6, B = 0.37, Dp = 0.42, nu = 64, nv = 18, pos = [], uv = [], idx = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, q = Math.abs(2 * u - 1), ancho = B * Math.pow(Math.max(0, 1 - Math.pow(q, 1.8)), 0.6), hondo = Dp * Math.pow(Math.max(0, 1 - Math.pow(q, 2.6)), 0.45);
      const borda = 0.42 + 0.09 * Math.pow(q, 3);
      for (let j = 0; j <= nv; j++) {
        const v = (j / nv) * PI;
        pos.push((u - 0.5) * 2 * Lc, borda - hondo * Math.sin(v) - 0.02 * q, ancho * Math.cos(v));
        uv.push(u * 3, j / nv);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a0 = i * (nv + 1) + j, b0 = a0 + nv + 1; idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
    const casco = new THREE.BufferGeometry();
    casco.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    casco.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    casco.setIndex(idx);
    casco.computeVertexNormals();
    const mCasco = materialTextura("madera", { color: madera.color, repeat: [2, 1] });
    mCasco.side = THREE.DoubleSide;
    mCasco.normalScale.set(0.6, 0.6);
    pon(c, casco, mCasco);
    // borda (regala) de madera más oscura a lo largo del borde, y travesaños
    const borde = variar(madera, 0.72);
    for (const l of [1, -1]) {
      const pts = [];
      for (let i = 1; i < nu; i += 4) { const u = i / nu, q = Math.abs(2 * u - 1); pts.push([(u - 0.5) * 2 * Lc, 0.42 + 0.09 * Math.pow(q, 3) - 0.02 * q, l * B * Math.pow(Math.max(0, 1 - Math.pow(q, 1.8)), 0.6)]); }
      pon(c, tuboV(pts, 0.022, 48, 8), borde);
    }
    [0.55, -0.6, 0].forEach((x, i) => pon(c, cajaR(i === 2 ? 0.08 : 0.16, 0.035, 0.64, 0.012, 2), borde, x, i === 2 ? 0.4 : 0.34, 0));
    const pielH = pielM("#d6a47c"), peloH = new THREE.MeshPhysicalMaterial({ color: col("#3b2a20"), roughness: 0.55, sheen: 0.7, sheenRoughness: 0.35, sheenColor: col("#8a7560") });
    // en una historia antigua los remeros van de túnica (colores de tierra), no de polo
    const antigua = epocaAntigua(e);
    const mPala = materialTextura("madera", { color: "#c99a5b", repeat: [0.3, 0.3] }), pantH = tela(mat(antigua ? "#7a6a55" : "#3f4656"), e, 0.86);
    const remeros = [[0.55, 1, antigua ? mat("#8b6b49", { roughness: 0.85 }) : tono(m2, e, "#e07a3a", "color2", { roughness: 0.7 })], [-0.6, -1, mat(antigua ? "#6f7b63" : "#86a7c6", { roughness: 0.7 })]].map(([x, lado, ropa], i) => {
      const s = 0.82, r = piv(c, x, 0.38, 0), tr = piv(r, 0, 0, 0), Mh = medidas(2.27 * s, 1.1 * s, false);
      const ropaT = tela(ropa, e);
      torsoHumano(tr, Mh, ropaT, pantH, pielH);
      const cab = piv(tr, -0.005 * Mh.g, Mh.cabY, 0);
      cabezaHumana(cab, Mh, pielH, peloH, { iris: i ? "#3d2a1c" : "#5a3b22" });
      const pala = piv(r, 0, 0, 0);
      pon(pala, Geo.cil(0.019, 0.022, 1.05, 12), mPala, 0, -0.45, 0);
      pon(pala, deformar(cajaR(0.026, 0.4, 0.17, 0.012, 2), (v) => { v.z *= 1 - 0.35 * Math.max(0, (v.y + 0.2) / 0.4) ** 2; }), mPala, 0, -1.04, 0);
      pon(pala, cajaR(0.04, 0.04, 0.13, 0.015, 2), mPala, 0, 0.06, 0);
      const brazos = [1, -1].map((l) => brazoLibre(r, Mh, l, ropaT, pielH));
      return { r, tr, pala, brazos, lado, s, Mh };
    });
    const k = vel0(e);
    const S = new THREE.Vector3(), M = new THREE.Vector3();
    function animar(accion, t) {
      const rema = accion === "remar" || accion === "navegar" || accion === "cruzar" || accion === "llegar" || accion === "irse";
      const { f } = rema && accion !== "remar" && accion !== "navegar" ? recorrido(accion, t) : { f: rema ? 1 : 0 };
      const u = ciclo(t * k, accion === "navegar" ? 1.8 : 1.4);
      remeros.forEach((q) => {
        const { tr, pala, brazos, lado, Mh } = q;
        let x, y, rz, rx, incl;
        if (u < 0.55) { const w = suave(u / 0.55); x = mez(0.32, -0.12, w); y = 0.62; rz = mez(0.55, -0.45, w); rx = -lado * 0.3; incl = mez(0.35, 0.05, w); }
        else { const w = suave((u - 0.55) / 0.45); x = mez(-0.12, 0.32, w); y = 0.62 + 0.14 * Math.sin(PI * w); rz = mez(-0.45, 0.55, w); rx = -lado * (0.3 + 0.45 * Math.sin(PI * w)); incl = mez(0.05, 0.35, w); }
        // en reposo la pala descansa casi vertical fuera del agua
        x = mez(0.12, x, f); y = mez(0.78, y, f); rz = mez(0.1, rz, f); rx = mez(-lado * 0.55, rx, f); incl = mez(0.1, incl, f);
        pala.position.set(x, y, lado * 0.12);
        pala.rotation.set(rx, 0, rz);
        tr.rotation.set(0, 0, -incl);
        const xs = -0.01 * Mh.g, Y = Mh.hombroY;
        for (let i = 0; i < 2; i++) {
          const l = i ? -1 : 1, b = brazos[i];
          S.set(xs * Math.cos(incl) + Y * Math.sin(incl), -xs * Math.sin(incl) + Y * Math.cos(incl), l * Mh.zs);
          // la mano del lado contrario va arriba; la del lado de la pala, en la caña
          const arriba = l !== lado;
          M.set(0, arriba ? 0.04 : -0.4, 0).applyEuler(pala.rotation).add(pala.position);
          ponerBrazo(b, S, M);
        }
      });
      c.rotation.set(0.03 * Math.sin(TAU * 0.4 * t), 0, 0.012 * Math.sin(TAU * 0.3 * t + 1));
      c.position.y = 0.01 * Math.sin(TAU * 0.5 * t);
    }
    animar("esperar", 0);
    return { grupo: g, animar, alto: 1.5, largo: 3.2, ancho: 1.2, clase: "vehiculo_agua", vel: { remar: 1.6, navegar: 1.4, cruzar: 1.6, llegar: 1.6, irse: 1.6 } };
  },
};

// Cada fábrica recibe m1/m2 con el color pedido aunque llegue sólo en datos.escena.
// Todas las mallas dan sombra; la reciben las superficies grandes y opacas (no luces ni vidrios).
export function sombras(grupo) {
  grupo.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !o.userData.sinSombra;
    const m = o.material, brilla = m && m.emissive && m.emissiveIntensity > 0.3 && m.emissive.getHex() !== 0;
    o.receiveShadow = !(m && (m.transparent || brilla));
  });
  return grupo;
}
Object.assign(FABRICAS, FABRICAS_ANIMALES);
export const ACTORES = Object.fromEntries(Object.entries(FABRICAS).map(([id, f]) => [id, (m1, m2, e) => {
  let a = f(ajustar(m1, e, "color"), ajustar(m2, e, "color2"), e);
  // quien «monta» este animal o va en la barca (relación «monta» del grafo) va sentado encima (vestuario-3d.js)
  try { a = conJinetes(id, a, e, ACTORES) || a; } catch (err) { console.error(`[actores] los jinetes de «${id}» fallaron`, err); }
  sombras(a.grupo);
  return a;
}]));

// Piezas compartidas con modelos-3d.js (geometría redondeada y materiales físicos).
export { cajaR, cuerpoE, cuerpoX, miembro, tuboV, fusionar, deformar, normalesSuaves, placa, lanudo, manchar, fisico, tela, pintura, plastico, vidrioM, cromoM, gomaM, luz, llantaGeo, aroGeo, faro, espejo, guardabarro, gauss, paso01 };
// Para animales-3d.js y vestuario-3d.js (mismas piezas y el mismo contrato de actor).
export { cuadrupedo, ave, piv, pon, Geo, pelaje, tono, variar, aclarar, ojitos, ojo, eslabones, pata, casco, pezuna, vel0, esc, enY, pielM, fichaDe };
