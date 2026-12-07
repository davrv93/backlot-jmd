/* Paisaje de Backlot Local: árboles, montañas, rocas, matas, flores y espuma de orilla.
 * Aquí sólo se arman formas y materiales; acciones-3d.js las coloca con InstancedMesh y las hace pasar.
 * Cada forma se arma una vez por página (caché) y sale de semillas fijas: sin Math.random, Date ni
 * performance.now(). Unidades: los árboles y matas miden 1 de alto con la base en y = 0 (la instancia
 * los escala a su altura en metros); las rocas tienen radio ≈ 1.
 *
 *   arbol(especie, variante)  → { tronco, copa, radio }   especies: frondoso, pino, palma, tropical, arbusto, olivo, acacia
 *   materialesArbol()         → { tronco, copa }           (color por vértice; la instancia lo tiñe)
 *   roca(variante, o)         → geometría con color por vértice y uv (textura «piedra»)
 *   mata(tipo, variante)      → { geo, cabezas? }          tipos: pasto, ichu, helecho, flor, planta, totora, seca
 *   relieve(o)                → geometría de cordillera, cerros o dunas (periódica en x, color por altura y pendiente)
 *   alturaRelieve(campo, x, z) → altura de ese relieve en un punto (campo = geometria.userData.campo)
 *   sembrar(geo, n, semilla, peso) → puntos sobre una superficie (MeshSurfaceSampler, semilla fija) con su normal
 *   arbustoLejano()           → mata de pocos triángulos para sembrar cerros lejanos
 *   espuma()                  → textura de espuma (blanca con alfa) para la orilla
 *   unir(geos)                → junta geometrías ya colocadas (posición, normal, color, uv)
 */
import { THREE, col, rng } from "./nucleo-3d.js";
import { fbm3, fbm2P } from "./texturas-3d.js";
import { tuboV, normalesSuaves } from "./actores-3d.js";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";

const PI = Math.PI, TAU = PI * 2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const paso = (a, b, x) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ARRIBA = V(0, 1, 0);

// ── Utilidades de geometría ───────────────────────────────────────────────
// Une geometrías (ya en su lugar) en una sola con posición, normal, color y uv (si alguna la trae).
export function unir(geos) {
  let nv = 0, ni = 0, conUv = false;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; conUv = conUv || !!g.attributes.uv; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), color = new Float32Array(nv * 3), uv = conUv ? new Float32Array(nv * 2) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0, oi = 0;
  for (const g of geos) {
    const n = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array.subarray(0, n * 3), ov * 3);
    nor.set(g.attributes.normal.array.subarray(0, n * 3), ov * 3);
    if (g.attributes.color) color.set(g.attributes.color.array.subarray(0, n * 3), ov * 3); else color.fill(1, ov * 3, (ov + n) * 3);
    if (uv && g.attributes.uv) uv.set(g.attributes.uv.array.subarray(0, n * 2), ov * 2);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[oi + i] = a[i] + ov; oi += a.length; }
    else { for (let i = 0; i < n; i++) idx[oi + i] = ov + i; oi += n; }
    ov += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(color, 3));
  if (uv) out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}
// Triángulos sueltos (hojas, briznas): se juntan en arreglos y se vuelven geometría al final.
function Tris() {
  const P = [], N = [], C = [];
  return {
    // un triángulo con normal de sombreado n (la misma en los tres vértices) y color c; doble = también la cara de atrás
    tri(a, b, c, n, colr, doble = true, colr2 = null) {
      const k2 = colr2 || colr;
      const caras = doble ? [[a, b, c], [a, c, b]] : [[a, b, c]];
      for (const [p, q, r] of caras) {
        P.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
        for (let i = 0; i < 3; i++) N.push(n.x, n.y, n.z);
        C.push(colr.r, colr.g, colr.b, colr.r, colr.g, colr.b, k2.r, k2.g, k2.b);
      }
    },
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      return g;
    },
  };
}
function pintar(geo, fn) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, c = new Float32Array(pos.count * 3), p = V(), n = V(), k = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    fn(p, n, k, i);
    c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return geo;
}
// Normales con pliegue: suaves entre caras casi paralelas, quebradas en las aristas (rocas talladas).
function normalesPliegue(geo, grados = 38) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nor = geo.attributes.normal, mapa = new Map(), lim2 = Math.cos((grados * PI) / 180);
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    const a = mapa.get(k);
    if (a) a.push(i); else mapa.set(k, [i]);
  }
  const out = new Float32Array(nor.count * 3);
  for (const idx of mapa.values()) for (const i of idx) {
    const ax = nor.getX(i), ay = nor.getY(i), az = nor.getZ(i);
    let x = 0, y = 0, z = 0;
    for (const j of idx) { const bx = nor.getX(j), by = nor.getY(j), bz = nor.getZ(j); if (ax * bx + ay * by + az * bz >= lim2) { x += bx; y += by; z += bz; } }
    const l = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  nor.array.set(out);
  nor.needsUpdate = true;
  return geo;
}
const mezcla3 = (a, b, c, k, out) => (k < 0.5 ? out.copy(a).lerp(b, k * 2) : out.copy(b).lerp(c, k * 2 - 1));
const paleta = (o, m, c) => [col(o), col(m), col(c)];

// ── Follaje ───────────────────────────────────────────────────────────────
// Masa de follaje: icosaedro con bultos (ruido 3D) + hojas sueltas en su superficie que rompen la silueta.
// El color va de oscuro (abajo y adentro de la copa) a claro (arriba y afuera), con manchas.
// copa = { cy, alto, cx, cz } para el degradado de toda la copa; o = { aplastar, fondo, bultos, hojas, hoja, detalle }.
function masa(lista, tris, cx, cy, cz, r, pal, copa, o, R, semilla) {
  const g = new THREE.IcosahedronGeometry(1, o.detalle ?? 2), p = g.attributes.position, v = V();
  const sq = o.aplastar ?? 0.85, fondo = o.fondo ?? 0.62, bultos = o.bultos ?? 0.28;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 1.7 + semilla, v.y * 1.7, v.z * 1.7, 3, semilla), n2 = fbm3(v.x * 4.1, v.y * 4.1 + semilla, v.z * 4.1, 2, semilla + 3);
    const rr = r * (1 + bultos * (n - 0.5) * 2 + 0.2 * (n2 - 0.5) * 2);
    const y = v.y * sq * (v.y < 0 ? fondo : 1);
    p.setXYZ(i, cx + v.x * rr, cy + y * rr, cz + v.z * rr);
  }
  normalesSuaves(g);
  const tono = (pp, nn, out, extra = 0) => {
    const h = lim((pp.y - copa.cy + copa.alto * 0.5) / copa.alto);
    const dx = pp.x - copa.cx, dz = pp.z - copa.cz, dy = (pp.y - copa.cy) * 1.4, l = Math.hypot(dx, dy, dz) || 1;
    const afuera = (nn.x * dx + nn.y * dy + nn.z * dz) / l;
    const m = fbm3(pp.x * 3 + 7, pp.y * 3, pp.z * 3, 2, semilla + 9);
    const k = lim(0.12 + 0.42 * h + 0.3 * lim(afuera, -0.2, 1) + 0.22 * nn.y + 0.35 * (m - 0.5) + extra);
    mezcla3(pal[0], pal[1], pal[2], k, out);
  };
  pintar(g, (pp, nn, out) => tono(pp, nn, out));
  lista.push(g);
  // hojas: rombos de dos caras con la normal hacia afuera de la masa (se iluminan como el follaje, no como cartas)
  const N = o.hojas ?? 40, Lh = (o.hoja ?? 0.09), d = V(), t1 = V(), t2 = V(), a = V(), b = V(), nn = V(), cn = V(), k = new THREE.Color(), k2 = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const u = R() * 2 - 1, th = R() * TAU, s = Math.sqrt(1 - u * u);
    d.set(Math.cos(th) * s, u * 0.85 + 0.15, Math.sin(th) * s).normalize();
    if (d.y < -0.35) d.y = -0.35;
    d.normalize();
    const rr = r * (0.9 + R() * 0.25), P = V(cx + d.x * rr, cy + d.y * rr * sq * (d.y < 0 ? fondo : 1), cz + d.z * rr);
    t1.crossVectors(d, Math.abs(d.y) > 0.95 ? V(1, 0, 0) : ARRIBA).normalize();
    t2.crossVectors(d, t1);
    const al = R() * TAU;
    a.copy(t1).multiplyScalar(Math.cos(al)).addScaledVector(t2, Math.sin(al));
    cn.copy(d).addScaledVector(a, (R() - 0.5) * 1.2).normalize();       // la hoja se inclina
    b.crossVectors(cn, a).normalize();
    const L = Lh * (0.7 + R() * 0.6) * (r / 0.2), W = L * (0.45 + R() * 0.2);
    const base = P.clone().addScaledVector(a, -L * 0.4), punta = P.clone().addScaledVector(a, L * 0.6).addScaledVector(d, L * 0.18);
    const izq = P.clone().addScaledVector(b, W * 0.5).addScaledVector(a, L * 0.05), der = P.clone().addScaledVector(b, -W * 0.5).addScaledVector(a, L * 0.05);
    nn.copy(d).multiplyScalar(0.8).addScaledVector(cn, 0.2).normalize();
    tono(P, d, k, 0.08 + (R() - 0.5) * 0.25);
    k2.copy(k).multiplyScalar(0.82);
    tris.tri(base, der, punta, nn, k, true, k);
    tris.tri(base, punta, izq, nn, k2, true, k);
  }
}
// Tronco: cilindro que se afina, con raíces que se abren abajo (lóbulos) y una leve curva.
// alto (de 0 a alto), r0 abajo, r1 arriba; o = { raices, lobulos, curva, pal, semilla }.
function troncoGeo(alto, r0, r1, o = {}) {
  const rad = o.lobulos ? Math.max(10, o.lobulos * 3) : 10;
  const g = new THREE.CylinderGeometry(1, 1, 1, rad, 10, true), p = g.attributes.position, pal = o.pal, k = new THREE.Color();
  const c = new Float32Array(p.count * 3), sem = o.semilla || 1;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    const t0 = p.getY(i) + 0.5, t = Math.pow(t0, 1.5), th = Math.atan2(z, x);
    const raiz = (o.raices || 0) * Math.pow(Math.max(0, 1 - t / 0.16), 2) * (0.35 + 0.65 * Math.pow(Math.abs(Math.cos(((o.lobulos || 4) * th) / 2 + sem)), 3));
    const r = (r0 + (r1 - r0) * Math.pow(t, 0.8)) * (1 + raiz) * (1 + 0.08 * (fbm3(x * 3 + sem, t * 4, z * 3, 2, sem) - 0.5));
    const curva = (o.curva || 0) * t * t * alto;
    p.setXYZ(i, x * r + curva, t * alto - 0.04 * alto * (t0 === 0 ? 1 : 0), z * r);
    // corteza: más oscura abajo (tierra, musgo) y con vetas verticales
    const veta = fbm3(Math.cos(th) * 2 + sem, t * 9, Math.sin(th) * 2, 2, sem + 4);
    mezcla3(pal[0], pal[1], pal[2], lim(0.15 + 0.55 * Math.pow(t, 0.6) + 0.45 * (veta - 0.5)), k);
    c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return normalesSuaves(g);
}
function rama(a, b, r0, r1, pal, semilla) {
  const m = a.clone().lerp(b, 0.5).add(V(0, 0.05 * a.distanceTo(b), 0));
  const g = tuboV([[a.x, a.y, a.z], [m.x, m.y, m.z], [b.x, b.y, b.z]], (u) => r0 + (r1 - r0) * u, 6, 5);
  const k = new THREE.Color();
  return pintar(g, (pp, nn, out) => mezcla3(pal[0], pal[1], pal[2], lim(0.55 + 0.3 * (fbm3(pp.x * 9, pp.y * 9, pp.z * 9 + semilla, 2, semilla) - 0.5)), out));
}

// Paletas (sRGB): follaje oscuro, medio, claro · corteza base, media, alta.
const PAL = {
  frondoso: { hojas: paleta("#1d3216", "#3b5a26", "#728c42"), corteza: paleta("#2e2620", "#4f4134", "#6d5d4b") },
  tropical: { hojas: paleta("#11281a", "#295a2a", "#64913c"), corteza: paleta("#1f2419", "#3b3c30", "#56544a") },
  pino: { hojas: paleta("#112319", "#213d29", "#4b6a43"), corteza: paleta("#2f2119", "#5a3d2a", "#7a5640") },
  palma: { hojas: paleta("#263f1a", "#4a6f2a", "#a29b52"), corteza: paleta("#5a4d3e", "#867664", "#a8987f") },
  arbusto: { hojas: paleta("#1f3517", "#3e5d28", "#78914a"), corteza: paleta("#2e2620", "#4f4134", "#6d5d4b") },
  // olivo: follaje gris verdoso con envés plateado y corteza gris retorcida; acacia: verde seco de desierto
  olivo: { hojas: paleta("#26331f", "#56654a", "#a3ad92"), corteza: paleta("#3a342c", "#665d51", "#958b7d") },
  acacia: { hojas: paleta("#28341a", "#53632c", "#94a05a"), corteza: paleta("#2f2620", "#55463a", "#7c6c5c") },
};

// ── Árboles ───────────────────────────────────────────────────────────────
// Latifoliado (frondoso, tropical, arbusto): tronco con raíces, ramas hacia cada masa, copa de masas.
function latifoliado(especie, variante) {
  const R = rng(900 + variante * 37 + especie.length * 11), pal = PAL[especie];
  const masas = [], hojas = Tris(), geos = [], ramas = [];
  let hT, r0, r1, raices, lobulos, copa, o;
  if (especie === "tropical") {
    // ceiba o lupuna: fuste alto y recto, aletones, copa ancha y plana
    hT = 0.74; r0 = 0.03; r1 = 0.02; raices = 2.6; lobulos = 5;
    copa = { cx: 0, cz: 0, cy: 0.84, alto: 0.22 };
    o = { aplastar: 0.6, fondo: 0.5, bultos: 0.32, hojas: 24, hoja: 0.06, detalle: 1 };
    const n = 14 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU * 2.3 + R() * 0.6, d = i === 0 ? 0 : 0.08 + R() * 0.34; masas.push([Math.cos(a) * d, 0.8 + R() * 0.08 - d * 0.12, Math.sin(a) * d, 0.08 + R() * 0.05]); }
  } else if (especie === "olivo") {
    // olivo de Galilea: tronco corto, grueso y torcido; copa ancha, baja e irregular de varias masas sueltas
    hT = 0.36 + R() * 0.06; r0 = 0.075; r1 = 0.045; raices = 1.1; lobulos = 5;
    copa = { cx: 0, cz: 0, cy: 0.62, alto: 0.6 };
    o = { aplastar: 0.72, fondo: 0.55, bultos: 0.36, hojas: 30, hoja: 0.07, detalle: 1 };
    const n = 11 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) { const a = R() * TAU, d = i === 0 ? 0.05 : 0.16 + R() * 0.3; masas.push([Math.cos(a) * d, 0.58 + R() * 0.16 - d * 0.18, Math.sin(a) * d, 0.1 + R() * 0.07]); }
  } else if (especie === "acacia") {
    // acacia de paraguas (Néguev, Sinaí): fuste alto y fino que se abre; copa plana y ancha arriba
    hT = 0.6 + R() * 0.06; r0 = 0.03; r1 = 0.018; raices = 0.5; lobulos = 4;
    copa = { cx: 0, cz: 0, cy: 0.86, alto: 0.16 };
    o = { aplastar: 0.42, fondo: 0.45, bultos: 0.3, hojas: 22, hoja: 0.06, detalle: 1 };
    const n = 12 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R() * 0.5, d = i === 0 ? 0 : 0.16 + R() * 0.3; masas.push([Math.cos(a) * d, 0.85 + R() * 0.05 - d * 0.06, Math.sin(a) * d, 0.085 + R() * 0.05]); }
  } else if (especie === "arbusto") {
    hT = 0; r0 = r1 = 0; raices = 0; lobulos = 0;
    copa = { cx: 0, cz: 0, cy: 0.45, alto: 0.9 };
    o = { aplastar: 0.85, fondo: 0.45, bultos: 0.32, hojas: 30, hoja: 0.09, detalle: 1 };
    const n = 8 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) { const a = R() * TAU, d = i === 0 ? 0 : 0.12 + R() * 0.26; masas.push([Math.cos(a) * d, 0.4 + R() * 0.22 - d * 0.35, Math.sin(a) * d, 0.15 + R() * 0.09]); }
  } else {
    // frondoso de parque o de campo: copa redonda algo irregular sobre un tronco corto
    // muchas masas chicas (racimos de ramas) dentro de un domo: de lejos, copa; de cerca, grumos con hojas
    hT = 0.34 + R() * 0.08; r0 = 0.042; r1 = 0.026; raices = 0.7; lobulos = 4;
    copa = { cx: 0, cz: 0, cy: 0.64, alto: 0.66 };
    o = { aplastar: 0.86, fondo: 0.62, bultos: 0.3, hojas: 26, hoja: 0.075, detalle: 1 };
    masas.push([0, 0.66, 0, 0.17]);
    const n = 13 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, e = Math.acos(1 - R() * 1.15), d = 0.2 + R() * 0.07;
      masas.push([Math.cos(a) * Math.sin(e) * d * 1.1, 0.64 + Math.cos(e) * d * 0.95, Math.sin(a) * Math.sin(e) * d * 1.1, 0.085 + R() * 0.05]);
    }
  }
  masas.forEach(([x, y, z, r], i) => masa(geos, hojas, x, y, z, r, pal.hojas, copa, o, R, variante * 13 + i * 7 + 3));
  geos.push(hojas.geo());
  if (hT > 0) {
    ramas.push(troncoGeo(hT, r0, r1, { raices, lobulos, curva: (R() - 0.5) * 0.08, pal: pal.corteza, semilla: variante + 2 }));
    // pocas ramas gruesas (a las masas más bajas y abiertas), que salen a distintas alturas del fuste
    const orden = masas.map((m, i) => [i, m[1] - 0.6 * Math.hypot(m[0], m[2])]).filter(([i]) => i > 0).sort((a, b) => a[1] - b[1]).slice(0, especie === "tropical" || especie === "acacia" ? 6 : 5);
    orden.forEach(([i], j) => {
      const [x, y, z] = masas[i], y0 = hT * (0.78 + 0.22 * (j / 5)) - 0.04;
      ramas.push(rama(V(0, y0, 0), V(x * 0.85, y - 0.04, z * 0.85), r1 * 0.75, r1 * 0.3, pal.corteza, i));
    });
  }
  const radio = Math.max(...masas.map(([x, , z, r]) => Math.hypot(x, z) + r));
  return { copa: unir(geos), tronco: ramas.length ? unir(ramas) : null, radio };
}
// Conífera: pisos de ramas en cono con el borde dentado y caído; nieve encima si se pide.
function conifera(variante, nieve) {
  const R = rng(700 + variante * 31), pal = PAL.pino.hojas, geos = [], k = new THREE.Color(), blanco = col("#eef3f8");
  const pisos = 6 + Math.floor(R() * 2), y0 = 0.16 + R() * 0.05, R0 = 0.26 + R() * 0.05;
  for (let i = 0; i < pisos; i++) {
    const u = i / pisos, Rk = R0 * Math.pow(1 - u, 0.85) + 0.03, Hk = 0.3 * (1 - 0.45 * u), yk = y0 + u * (0.98 - Hk - y0) * 1.02;
    const g = new THREE.ConeGeometry(1, 1, 18, 3, false), p = g.attributes.position, fase = R() * TAU, inc = (R() - 0.5) * 0.12;
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j), z = p.getZ(j), yl = p.getY(j), r = Math.hypot(x, z), a = Math.atan2(z, x);
      const jag = 1 + 0.2 * Math.sin(a * 7 + fase) * Math.pow(r, 1.5) + 0.22 * (fbm3(x * 2.5 + i, yl * 2, z * 2.5, 2, variante * 5 + i) - 0.5) * r;
      p.setXYZ(j, x * Rk * jag, yk + (yl + 0.5) * Hk - 0.42 * Hk * r * r + inc * x * Rk, z * Rk * jag);
    }
    normalesSuaves(g);
    pintar(g, (pp, nn, out) => {
      const r = Math.hypot(pp.x, pp.z) / Rk;
      mezcla3(pal[0], pal[1], pal[2], lim(0.08 + 0.5 * Math.pow(r, 1.2) + 0.22 * u + 0.3 * (fbm3(pp.x * 14, pp.y * 14, pp.z * 14, 2, i) - 0.5)), out);
      out.multiplyScalar(0.5 + 0.5 * paso(-0.7, 0.3, nn.y));
      if (nieve) out.lerp(blanco, paso(0.3, 0.7, nn.y) * paso(0.35, 0.75, r) * 0.95);
    });
    geos.push(g);
  }
  const tronco = troncoGeo(0.6, 0.03, 0.008, { raices: 0.5, lobulos: 4, pal: PAL.pino.corteza, semilla: variante + 9 });
  return { copa: unir(geos), tronco: unir([tronco]), radio: R0 * 1.1 };
}
// Palmera: tronco curvo anillado, penacho de hojas pinnadas que se arquean y cuelgan, cocos.
function palmeraGeo(variante) {
  const R = rng(500 + variante * 17), pal = PAL.palma, inclina = 0.1 + R() * 0.12;
  const curva = [[0, 0, 0], [inclina * 0.25, 0.33, 0], [inclina * 0.7, 0.66, 0.01], [inclina, 0.93, 0]];
  const tronco = tuboV(curva, (u) => 0.028 * (1 - 0.3 * u) * (1 + 0.1 * Math.abs(Math.sin(u * 26 * PI))), 52, 8);
  pintar(tronco, (pp, nn, out) => mezcla3(pal.corteza[0], pal.corteza[1], pal.corteza[2], lim(0.3 + 0.4 * pp.y + 0.35 * Math.abs(Math.sin(pp.y * 28 * PI)) - 0.2 * (fbm3(pp.x * 30, pp.y * 30, pp.z * 30, 2, 3) - 0.5)), out));
  const tope = V(inclina, 0.93, 0), tris = Tris(), k = new THREE.Color(), k2 = new THREE.Color();
  const F = 11 + Math.floor(R() * 3);
  for (let f = 0; f < F; f++) {
    const ang = (f / F) * TAU + R() * 0.4, elev = 0.15 + R() * 0.6, L = 0.36 + R() * 0.1, caida = 0.55 + R() * 0.35, vieja = R() < 0.18;
    const h = V(Math.cos(ang), 0, Math.sin(ang)), pts = [];
    for (let s = 0; s <= 14; s++) { const u = s / 14; pts.push(tope.clone().addScaledVector(h, L * u).add(V(0, L * (Math.sin(elev) * u - caida * u * u * 0.9), 0))); }
    for (let s = 2; s < 14; s++) {
      const u = s / 14, p = pts[s], T = pts[s + 1].clone().sub(pts[s - 1]).normalize(), S = V().crossVectors(T, ARRIBA).normalize();
      const ll = 0.13 * Math.pow(Math.sin(PI * Math.min(1, u * 1.05)), 0.6) * (L / 0.4), w = 0.008;
      mezcla3(pal.hojas[0], pal.hojas[1], pal.hojas[2], lim(0.25 + 0.4 * u + (vieja ? 0.45 : 0) + 0.1 * (R() - 0.5)), k);
      if (vieja) k.lerp(col("#8a7a4a"), 0.5);
      k2.copy(k).multiplyScalar(0.7);
      for (const lado of [1, -1]) {
        const punta = p.clone().addScaledVector(S, lado * ll * 0.85).addScaledVector(T, ll * 0.35).add(V(0, -ll * 0.55, 0));
        const n = V().crossVectors(T, punta.clone().sub(p)).normalize();
        if (n.y < 0) n.negate();
        n.lerp(ARRIBA, 0.5).normalize();
        tris.tri(p.clone().addScaledVector(T, -w), p.clone().addScaledVector(T, w), punta, n, k2, true, k);
      }
    }
  }
  const cocos = [0, 1, 2].map((i) => { const a = i * 2.1 + R(); return new THREE.IcosahedronGeometry(0.022, 1).translate(tope.x + Math.cos(a) * 0.025, tope.y - 0.03, Math.sin(a) * 0.025); });
  cocos.forEach((c) => pintar(c, (pp, nn, out) => out.copy(col("#4a5a26")).multiplyScalar(0.6 + 0.4 * nn.y)));
  return { copa: unir([tris.geo(), ...cocos]), tronco: unir([tronco]), radio: 0.4, tope };
}

const _arboles = {};
export function arbol(especie, variante = 0, nieve = false) {
  const clave = `${especie}:${variante}:${nieve ? 1 : 0}`;
  if (_arboles[clave]) return _arboles[clave];
  let r;
  if (especie === "pino") r = conifera(variante, nieve);
  else if (especie === "palma") r = palmeraGeo(variante);
  else r = latifoliado(PAL[especie] ? especie : "frondoso", variante);
  return (_arboles[clave] = r);
}
let _matArbol = null;
export function materialesArbol() {
  if (!_matArbol) _matArbol = {
    tronco: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
    copa: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }),
  };
  return _matArbol;
}

// ── Rocas ─────────────────────────────────────────────────────────────────
// Icosaedro con bultos y cortes planos (caras talladas), base aplanada y más oscura (contacto con el suelo).
// o = { nieve, musgo }.
const _rocas = {};
export function roca(variante = 0, o = {}) {
  const clave = `${variante}:${o.nieve ? 1 : 0}:${o.musgo ? 1 : 0}`;
  if (_rocas[clave]) return _rocas[clave];
  const R = rng(300 + variante * 23), g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = V();
  const cortes = [];
  for (let i = 0; i < 6; i++) { const a = R() * TAU, e = (R() - 0.25) * 1.2; cortes.push([V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize(), 0.55 + R() * 0.25]); }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.42 * (fbm3(v.x * 1.2 + variante * 3, v.y * 1.2, v.z * 1.2, 3, variante + 1) - 0.5) + 0.1 * (fbm3(v.x * 4, v.y * 4, v.z * 4, 2, variante + 7) - 0.5));
    for (const [n, d] of cortes) { const k = v.dot(n); if (k > d) v.addScaledVector(n, d - k); }
    if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.25;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  normalesPliegue(g, 40);
  const blanco = col("#eef2f6"), musgo = col("#5d6b3a");
  pintar(g, (pp, nn, out) => {
    out.setRGB(1, 1, 1).multiplyScalar(0.55 + 0.45 * paso(-0.35, 0.25, pp.y));
    out.multiplyScalar(0.85 + 0.3 * (fbm3(pp.x * 3, pp.y * 3, pp.z * 3, 2, variante + 11) - 0.5));
    if (o.musgo) out.lerp(musgo, paso(0.45, 0.85, nn.y) * 0.55);
    if (o.nieve) out.lerp(blanco, paso(0.35, 0.7, nn.y + 0.15 * (fbm3(pp.x * 5, 0, pp.z * 5, 2, 4) - 0.5)));
  });
  return (_rocas[clave] = g);
}

// ── Matas, flores y plantas del suelo ─────────────────────────────────────
// Brizna: tira curva de 3 tramos que se afina a la punta.
function brizna(tris, base, dir, alto, ancho, inclina, c0, c1, R) {
  const lado = V(-dir.z, 0, dir.x), pts = [];
  for (let s = 0; s <= 3; s++) { const u = s / 3; pts.push(base.clone().addScaledVector(dir, Math.sin(inclina) * alto * Math.pow(u, 1.6)).add(V(0, alto * u * Math.cos(inclina * u), 0))); }
  const n = V(dir.x * 0.4, 0.9, dir.z * 0.4).normalize(), k = new THREE.Color(), k2 = new THREE.Color();
  for (let s = 0; s < 3; s++) {
    const w0 = ancho * (1 - s / 3), w1 = ancho * (1 - (s + 1) / 3);
    k.copy(c0).lerp(c1, s / 3); k2.copy(c0).lerp(c1, (s + 1) / 3);
    const a = pts[s].clone().addScaledVector(lado, w0 / 2), b = pts[s].clone().addScaledVector(lado, -w0 / 2), c = pts[s + 1].clone().addScaledVector(lado, w1 / 2), d = pts[s + 1].clone().addScaledVector(lado, -w1 / 2);
    tris.tri(a, b, d, n, k, true, k2);
    if (s < 2) tris.tri(a, d, c, n, k, true, k2);
  }
}
// Hoja ancha (planta de selva, helecho): lámina elíptica que se arquea desde un peciolo.
function hojaAncha(tris, base, dir, largo, ancho, caida, c0, c1, pinnada, R) {
  const lado = V(-dir.z, 0, dir.x), pts = [];
  for (let s = 0; s <= 6; s++) { const u = s / 6; pts.push(base.clone().addScaledVector(dir, largo * u).add(V(0, largo * (0.55 * u - caida * u * u), 0))); }
  const k = new THREE.Color(), k2 = new THREE.Color();
  for (let s = 1; s < 6; s++) {
    const u = s / 6, w = ancho * Math.pow(Math.sin(PI * u), 0.7) * (pinnada ? 0.9 : 1);
    const T = pts[s + 1].clone().sub(pts[s - 1]).normalize(), n = V().crossVectors(lado, T).normalize();
    if (n.y < 0) n.negate();
    n.lerp(ARRIBA, 0.35).normalize();
    k.copy(c0).lerp(c1, u); k2.copy(k).multiplyScalar(0.78);
    for (const l of [1, -1]) {
      if (pinnada) { const punta = pts[s].clone().addScaledVector(lado, l * w).addScaledVector(T, w * 0.4).add(V(0, -w * 0.3, 0)); tris.tri(pts[s].clone().addScaledVector(T, -0.012), pts[s].clone().addScaledVector(T, 0.012), punta, n, k2, true, k); }
      else { const e0 = pts[s].clone().addScaledVector(lado, l * w), w2 = ancho * Math.pow(Math.sin(PI * (s + 1) / 6), 0.7), e1 = pts[s + 1].clone().addScaledVector(lado, l * w2 * (s + 1 < 6 ? 1 : 0)); tris.tri(pts[s], e0, e1, n, k2, true, k); tris.tri(pts[s], e1, pts[s + 1], n, k, true, k); }
    }
  }
}
const _matas = {};
export function mata(tipo, variante = 0) {
  const clave = `${tipo}:${variante}`;
  if (_matas[clave]) return _matas[clave];
  const R = rng(1100 + variante * 29 + tipo.length * 7), tris = Tris();
  const C = (h) => col(h);
  let cabezas = null;
  if (tipo === "pasto" || tipo === "ichu" || tipo === "seca" || tipo === "totora") {
    const n = tipo === "ichu" ? 34 : tipo === "totora" ? 9 : 14;
    const c0 = C({ pasto: "#2c4020", ichu: "#5e5434", seca: "#5a4a34", totora: "#3d5226" }[tipo]), c1 = C({ pasto: "#7f8f4c", ichu: "#d4bf7e", seca: "#a89270", totora: "#8f9a54" }[tipo]);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = R() * (tipo === "ichu" ? 0.12 : 0.06), dir = V(Math.cos(a), 0, Math.sin(a));
      const alto = (tipo === "totora" ? 0.75 : 0.55) + R() * 0.45, inc = tipo === "totora" ? 0.05 + R() * 0.15 : 0.25 + R() * (tipo === "ichu" ? 0.9 : 0.7);
      brizna(tris, V(Math.cos(a) * d, 0, Math.sin(a) * d), dir, alto, (tipo === "totora" ? 0.05 : 0.03) + R() * 0.02, inc, c0, c1.clone().multiplyScalar(0.85 + R() * 0.3), R);
    }
  } else if (tipo === "helecho") {
    const n = 7 + Math.floor(R() * 3), c0 = C("#1f3d1a"), c1 = C("#5f8f3a");
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R() * 0.5; hojaAncha(tris, V(0, 0.03, 0), V(Math.cos(a), 0, Math.sin(a)), 0.8 + R() * 0.3, 0.14, 0.75, c0, c1, true, R); }
  } else if (tipo === "planta") {
    const n = 5 + Math.floor(R() * 3), c0 = C("#173a1c"), c1 = C("#4f8a36");
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.6, dir = V(Math.cos(a), 0, Math.sin(a)), alto = 0.35 + R() * 0.3;
      const base = dir.clone().multiplyScalar(0.12 + R() * 0.1).add(V(0, alto, 0));
      brizna(tris, V(0, 0, 0), dir, alto, 0.025, 0.25, C("#3a5a26"), C("#4f7a30"), R);   // peciolo
      hojaAncha(tris, base, dir, 0.55 + R() * 0.25, 0.2 + R() * 0.08, 0.7, c0, c1, false, R);
    }
  } else if (tipo === "flor") {
    const n = 6 + Math.floor(R() * 3), c0 = C("#2c4a22"), c1 = C("#5f7f3a"), cab = Tris(), blanco = new THREE.Color(1, 1, 1), centro = new THREE.Color(0.25, 0.2, 0.08);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = R() * 0.08, dir = V(Math.cos(a), 0, Math.sin(a)), alto = 0.45 + R() * 0.35, inc = 0.1 + R() * 0.3;
      const base = V(Math.cos(a) * d, 0, Math.sin(a) * d);
      brizna(tris, base, dir, alto, 0.02, inc, c0, c1, R);
      const tope = base.clone().addScaledVector(dir, Math.sin(inc) * alto).add(V(0, alto * Math.cos(inc), 0));
      const nrm = V(dir.x * 0.3, 1, dir.z * 0.3).normalize(), t1 = V().crossVectors(nrm, V(1, 0, 0)).normalize(), t2 = V().crossVectors(nrm, t1), rp = 0.07 + R() * 0.03;
      for (let k = 0; k < 6; k++) {
        const a0 = (k / 6) * TAU, a1 = ((k + 0.5) / 6) * TAU, a2 = ((k + 1) / 6) * TAU;
        const p = (aa, rr) => tope.clone().addScaledVector(t1, Math.cos(aa) * rr).addScaledVector(t2, Math.sin(aa) * rr).addScaledVector(nrm, rr * 0.15);
        cab.tri(tope.clone().addScaledVector(nrm, 0.012), p(a0, rp * 0.35), p(a1, rp), nrm, centro, true, blanco);
        cab.tri(tope.clone().addScaledVector(nrm, 0.012), p(a1, rp), p(a2, rp * 0.35), nrm, centro, true, blanco);
      }
    }
    cabezas = cab.geo();
  }
  const r = { geo: tris.geo(), cabezas };
  return (_matas[clave] = r);
}
let _matMata = null;
export function materialMata() {
  return _matMata || (_matMata = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
}

// ── Relieve: cordilleras, cerros y dunas ──────────────────────────────────
// Una franja de terreno a lo largo de x, de zA (cerca, altura 0) a zB (lejos), periódica en x con período L
// (mide 3·L, o `vueltas`·L: corrida con un módulo siempre cubre la vista). Color por altura y pendiente: pasto → roca → nieve.
// o = { L, zA, zB, alto, dx, estilo: "montana" | "cerro" | "duna", picos, semilla, nieve (fracción de altura o 0),
//       roca (fracción desde la que manda la roca), colores: { pasto, seco, bosque, roca, nieve } }
export function relieve(o) {
  const L = o.L, W = (o.vueltas || 3) * L, dx = o.dx || 2, prof = o.zA - o.zB, nx = Math.round(W / dx), nz = Math.max(6, Math.round(prof / (o.dz || dx)));
  const s = o.semilla || 1, picos = o.picos || 5, estilo = o.estilo || "montana";
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), hs = new Float32Array((nx + 1) * (nz + 1));
  const H = (u, w) => {
    // u: vueltas a lo largo de x (periódico en 1), w: 0 cerca → 1 lejos
    const env = paso(0, o.subida ?? 0.4, w) * (1 - 0.45 * paso(0.8, 1, w));
    if (estilo === "duna") {
      const war = fbm2P(u * picos * 2, w * 3, picos * 2, 3, s + 3) * 0.6;
      const cresta = 1 - Math.abs(2 * fbm2P(u * picos + war, w * 1.6, picos, 3, s) - 1);
      return env * (0.65 * Math.pow(cresta, 2.2) + 0.35 * fbm2P(u * picos * 0.5, w, Math.max(1, picos / 2), 3, s + 7));
    }
    const base = fbm2P(u * picos, w * 2.2 + 3, picos, 4, s);
    if (estilo === "cerro") return env * Math.pow(base, 1.4) * 1.5;
    const r1 = 1 - Math.abs(2 * fbm2P(u * picos * 2, w * 4 + 1, picos * 2, 5, s + 5) - 1);
    const masc = paso(0.3, 0.75, fbm2P(u * picos * 0.5 + 0.3, w * 1.2, Math.max(1, Math.round(picos / 2)), 3, s + 9));
    return env * (0.5 * Math.pow(base, 1.2) + 0.75 * Math.pow(r1, 2.2) * (0.35 + 0.65 * masc)) * (0.55 + 0.6 * masc);
  };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = -W / 2 + (i / nx) * W, w = j / nz, z = o.zA - w * prof, k = j * (nx + 1) + i;
    const h = o.alto * H(x / L, w);
    hs[k] = h;
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
  }
  const idx = new Uint32Array(nx * nz * 6);
  let q = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const nor = g.attributes.normal, colr = new Float32Array(pos.length), c = new THREE.Color(), tmp = new THREE.Color();
  const K = o.colores || {}, pasto = col(K.pasto || "#5d6b3c"), seco = col(K.seco || "#8a7f55"), bosque = col(K.bosque || "#2c4026"), rocaC = col(K.roca || "#6f675d"), rocaO = col(K.rocaOscura || "#4a443e"), nieve = col(K.nieve || "#f1f4f7");
  for (let k = 0; k < hs.length; k++) {
    const x = pos[k * 3], z = pos[k * 3 + 2], u = x / L, w = (o.zA - z) / prof, hN = hs[k] / o.alto, ny = nor.getY(k), pend = 1 - ny;
    const n1 = fbm2P(u * picos * 6, w * 8, picos * 6, 3, s + 21), n2 = fbm2P(u * picos * 20, w * 25, picos * 20, 2, s + 23);
    c.copy(pasto).lerp(seco, paso(0.4, 0.7, n1));
    if (K.bosque) c.lerp(bosque, paso(0.52, 0.66, fbm2P(u * picos * 4, w * 6, picos * 4, 3, s + 25)) * (1 - paso(0.25, 0.55, hN)) * (1 - paso(0.3, 0.5, pend)) * 0.9);
    const kRoca = lim(paso(0.22, 0.48, pend + 0.18 * (n2 - 0.5)) + paso(o.roca ?? 0.55, (o.roca ?? 0.55) + 0.25, hN + 0.15 * (n1 - 0.5)));
    tmp.copy(rocaC).lerp(rocaO, paso(0.4, 0.7, n2));
    c.lerp(tmp, kRoca);
    const np = o.nievePend || [0.45, 0.75];
    if (o.nieve) c.lerp(nieve, paso(o.nieve - 0.06, o.nieve + 0.06, hN + 0.18 * (n1 - 0.5) + 0.1 * ny) * (1 - paso(np[0], np[1], pend + 0.12 * (n2 - 0.5))));
    c.multiplyScalar(0.88 + 0.24 * n2);
    colr[k * 3] = c.r; colr[k * 3 + 1] = c.g; colr[k * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colr, 3));
  g.computeBoundingSphere();
  // Campo de alturas (para sembrar encima y para saber si un cerro tapa el sol): ver alturaRelieve.
  g.userData.campo = { nx, nz, W, L, zA: o.zA, prof, hs, alto: o.alto };
  return g;
}
/** Altura del relieve (en su propio espacio) en x, z. x se envuelve con el período L; fuera de zB..zA devuelve 0. */
export function alturaRelieve(k, x, z) {
  const w = (k.zA - z) / k.prof;
  if (w < 0 || w > 1) return 0;
  let xx = (((x + k.L / 2) % k.L) + k.L) % k.L - k.L / 2;          // un período alrededor del centro
  const fi = ((xx + k.W / 2) / k.W) * k.nx, fj = w * k.nz;
  const i = Math.min(k.nx - 1, Math.floor(fi)), j = Math.min(k.nz - 1, Math.floor(fj)), u = fi - i, v = fj - j, n = k.nx + 1;
  const a = k.hs[j * n + i], b = k.hs[j * n + i + 1], c = k.hs[(j + 1) * n + i], d = k.hs[(j + 1) * n + i + 1];
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
let _matRelieve = null;
export function materialRelieve() {
  return _matRelieve || (_matRelieve = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }));
}

// ── Siembra sobre una superficie ──────────────────────────────────────────
// MeshSurfaceSampler (addon de three) reparte puntos según el área de cada cara por un peso por vértice. Aquí el azar
// es rng(semilla) (nunca Math.random) y el peso lo da una función: más denso cerca del camino, nada en pistas ni agua,
// menos en lo empinado. Devuelve [{ x, y, z, nx, ny, nz }] en el espacio de la geometría.
const _sp = new THREE.Vector3(), _sn = new THREE.Vector3();
export function sembrar(geo, n, semilla, peso) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, w = new Float32Array(pos.count);
  let total = 0;
  for (let i = 0; i < pos.count; i++) { w[i] = Math.max(0, peso(pos.getX(i), pos.getY(i), pos.getZ(i), nor ? nor.getX(i) : 0, nor ? nor.getY(i) : 1, nor ? nor.getZ(i) : 0) || 0); total += w[i]; }
  if (!(total > 0) || n <= 0) return [];
  geo.setAttribute("peso", new THREE.BufferAttribute(w, 1));
  const m = new MeshSurfaceSampler({ geometry: geo }).setWeightAttribute("peso").setRandomGenerator(rng(semilla)).build();
  const out = [];
  for (let i = 0; i < n; i++) {
    const cara = m.sampleFaceIndex();
    if (cara < 0) continue;
    m.sampleFace(cara, _sp, _sn);
    out.push({ x: _sp.x, y: _sp.y, z: _sp.z, nx: _sn.x, ny: _sn.y, nz: _sn.z });
  }
  geo.deleteAttribute("peso");
  return out;
}
// Mata lejana: un bulto de pocas caras con color por vértice (más oscuro abajo). Para sembrar cerros a 30–60 m.
let _arbustoLejano = null;
export function arbustoLejano() {
  if (_arbustoLejano) return _arbustoLejano;
  const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3), R = rng(977);
  const semillas = {};
  for (let i = 0; i < p.count; i++) {
    // el mismo vértice (repetido en cada cara) se mueve igual: la malla no se abre
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, e = semillas[k] || (semillas[k] = 0.8 + R() * 0.4);
    const y = p.getY(i);
    p.setXYZ(i, p.getX(i) * e, Math.max(-0.15, y) * 0.75 * e + 0.2, p.getZ(i) * e);
    const t = 0.55 + 0.45 * lim((y + 0.2) / 1.2);
    c[i * 3] = t; c[i * 3 + 1] = t; c[i * 3 + 2] = t;
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return (_arbustoLejano = g);
}

// ── Espuma de orilla ──────────────────────────────────────────────────────
// Blanca con alfa: encaje de burbujas, densa en la línea de la orilla (v = 1) y que se deshace hacia el agua.
let _espuma = null;
export function espuma() {
  if (_espuma) return _espuma;
  const W = 512, Hh = 64, c = document.createElement("canvas");
  c.width = W; c.height = Hh;
  const x = c.getContext("2d"), img = x.createImageData(W, Hh);
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / (Hh - 1), k = (j * W + i) * 4;
    const n = fbm2P(u * 24, v * 3, 24, 4, 401), m = fbm2P(u * 60, v * 8, 60, 2, 403);
    const borde = 0.78 + 0.16 * (fbm2P(u * 10, 0.5, 10, 3, 405) - 0.5);
    const linea = paso(borde - 0.16, borde - 0.02, v) * (1 - paso(borde + 0.04, borde + 0.12, v));   // la línea blanca de la ola
    const encaje = paso(0.46, 0.6, n) * paso(0.1, borde - 0.08, v) * (0.6 + 0.4 * m);             // encaje que se deshace hacia el agua
    const a = lim(Math.max(linea * (0.8 + 0.2 * m), encaje * 0.9));
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  _espuma = new THREE.CanvasTexture(c);
  _espuma.wrapS = THREE.RepeatWrapping; _espuma.wrapT = THREE.ClampToEdgeWrapping;
  _espuma.colorSpace = THREE.SRGBColorSpace;
  return _espuma;
}
// Borde suave e irregular de un sendero (canal alfa): opaco al centro, se deshace en los bordes (v = 0 y v = 1).
let _bordeSendero = null;
export function bordeSendero() {
  if (_bordeSendero) return _bordeSendero;
  const W = 256, Hh = 64, c = document.createElement("canvas");
  c.width = W; c.height = Hh;
  const x = c.getContext("2d"), img = x.createImageData(W, Hh);
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = (j + 0.5) / Hh, k = (j * W + i) * 4;
    const e0 = 0.1 + 0.07 * (fbm2P(u * 6, 0.3, 6, 3, 431) - 0.5) * 2, e1 = 0.9 + 0.07 * (fbm2P(u * 6, 0.7, 6, 3, 433) - 0.5) * 2;
    const g = 0.04 + 0.03 * fbm2P(u * 30, v * 4, 30, 2, 437);
    const a = paso(e0 - g, e0 + g, v) * (1 - paso(e1 - g, e1 + g, v));
    img.data[k] = img.data[k + 1] = img.data[k + 2] = a * 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  _bordeSendero = new THREE.CanvasTexture(c);
  _bordeSendero.wrapS = THREE.RepeatWrapping; _bordeSendero.wrapT = THREE.ClampToEdgeWrapping;
  _bordeSendero.colorSpace = THREE.NoColorSpace;
  return _bordeSendero;
}
