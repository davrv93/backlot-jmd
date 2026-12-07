/* Piezas: frutas y verduras. Familias por forma (no por color):
 *   fruta          cuerpo de revolución deformado (lóbulos, hoyuelos, pera, gota, puntas, escamas, rugosidad)
 *                  + tallo, hojas, cáliz, corona, semillas, raíz, franjas
 *   fruta_larga    cuerpo alargado sobre una curva (plátano, zanahoria, pepino, ají, yuca, camote…)
 *   fruta_cortada  mitad o tajada con la pulpa a la vista (palta, naranja, kiwi, sandía, melón, papaya, coco)
 *   racimo         uvas, plátanos, cerezas, dátiles
 *   hortaliza      de hojas o floretes (lechuga, repollo, brócoli, coliflor, apio, cebolla china, culantro)
 *   hongo, vaina, choclo
 * Helpers exportados (los usa comida.js): tornoMod, tuboMod, hojaGeo, cuerpoFruta, perfilFruta, vruido.
 */
import { THREE, G, M, PI, TAU, lote, lerp, lim } from "./base.js";

// ── Ruido determinista 3D (valor, suave) ──────────────────────────────────
function h3(i, j, k, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vruido(x, y, z, s = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const fx = x - i, fy = y - j, fz = z - k, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const c = (a, b, d) => h3(i + a, j + b, k + d, s);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const suave = (a, b, x) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Superficie de revolución modulada: f(θ, v) → [r, y, dθ?]; θ en [th0, th1], v de 0 (abajo) a 1 (arriba). */
export function tornoMod(clave, nu, nv, f, th0 = 0, th1 = TAU) {
  return G.propia("tm:" + clave + ":" + nu + "," + nv + "," + th0.toFixed(3) + "," + th1.toFixed(3), () => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const th = th0 + ((th1 - th0) * i) / nu, v = j / nv;
      const [r, y, dt = 0] = f(th, v);
      pos.push(r * Math.sin(th + dt), y, r * Math.cos(th + dt));
      uv.push(i / nu, v);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.attributes.normal, P = g.attributes.position;
    if (Math.abs(th1 - th0 - TAU) < 1e-6) for (let j = 0; j <= nv; j++) {
      const a = j * (nu + 1), b = a + nu;
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
    }
    for (const j of [0, nv]) for (let i = 0; i <= nu; i++) {
      const a = j * (nu + 1) + i;
      if (Math.hypot(P.getX(a), P.getZ(a)) < 1e-5) n.setXYZ(a, 0, j ? 1 : -1, 0);
    }
    return g;
  });
}

/** Tubo modulado sobre una curva del plano XY: centro(v) → [x, y, z]; radio(θ, v) → r. Extremos con r → 0. */
export function tuboMod(clave, nu, nv, centro, radio, escZ = 1) {
  return G.propia("tb:" + clave + ":" + nu + "," + nv + "," + escZ, () => {
    const pos = [], uv = [], idx = [], T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(0, 0, 1);
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, c = centro(v), c1 = centro(Math.min(1, v + 0.01)), c0 = centro(Math.max(0, v - 0.01));
      T.set(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]).normalize();
      N.crossVectors(B, T).normalize();
      for (let i = 0; i <= nu; i++) {
        const th = (i / nu) * TAU, r = radio(th, v);
        pos.push(c[0] + r * Math.cos(th) * N.x, c[1] + r * Math.cos(th) * N.y, c[2] + r * Math.sin(th) * escZ);
        uv.push(i / nu, v);
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // ¿normales hacia afuera? se compara un vértice del medio con su dirección radial
    const m = Math.floor(nv / 2) * (nu + 1) + 2, cm = centro(Math.floor(nv / 2) / nv);
    const P = g.attributes.position, n = g.attributes.normal;
    const dx = P.getX(m) - cm[0], dy = P.getY(m) - cm[1], dz = P.getZ(m) - cm[2];
    if (dx * n.getX(m) + dy * n.getY(m) + dz * n.getZ(m) < 0) {
      const a = g.index.array;
      for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
      for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    }
    for (let i = 0; i <= nu; i++) {   // costura
      for (const j of [0, nv]) n.setXYZ(j * (nu + 1) + i, ...(() => { const c = centro(j / nv), c2 = centro(j ? 0.97 : 0.03); const d = new THREE.Vector3(c[0] - c2[0], c[1] - c2[1], c[2] - c2[2]).normalize(); return [d.x, d.y, d.z]; })());
    }
    for (let j = 0; j <= nv; j++) {
      const a = j * (nu + 1), b = a + nu;
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  });
}

/** Hoja: nace en el origen y crece hacia +Y; curva = se dobla hacia +Z; copa = se ahueca; rizo = borde ondulado. */
export function hojaGeo(largo, ancho, curva = 0.2, copa = 0.2, rizo = 0, punta = 0.8, base = 0) {
  return G.propia("hoja:" + [largo, ancho, curva, copa, rizo, punta, base].map((x) => +x.toFixed(4)).join(","), () => {
    const nx = 4, ny = 9, pos = [], uv = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const t = j / ny, s = (i / nx) * 2 - 1;
      const w = ancho * (base + (1 - base) * Math.pow(Math.sin(PI * Math.pow(t, punta)), 0.85)) * (t === 1 ? 0 : 1);
      const x = (s * w) / 2;
      const y = largo * t * (1 - curva * 0.3 * t);
      const z = curva * largo * t * t + copa * s * s * w * 0.5 + rizo * w * 0.25 * Math.sin(t * 22) * Math.abs(s);
      pos.push(x, y, z);
      uv.push(i / nx, t);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

/** Perfil de fruta: v ∈ [0, 1] → [r, y] normalizados (r ≤ ~1, y de 0 a 1) según la forma. */
export function perfilFruta(p, v) {
  const a = PI * v;
  const r0 = Math.sin(a);
  let r = r0, y = (1 - Math.cos(a)) / 2;
  if (p.huevo) r *= 1 + p.huevo * (y - 0.5);
  if (p.pera) r *= 1 - p.pera * 0.6 * suave(0.3, 0.92, y);
  if (p.gota) r *= 1 - p.gota + p.gota * Math.pow(suave(0, 0.8, y), 0.6);
  if (p.puntas) y += p.puntas * Math.exp(-((r0 / 0.22) ** 2)) * (v > 0.5 ? 1 : -1);
  if (p.hoyo && v > 0.5) y -= p.hoyo * Math.exp(-((r0 / 0.38) ** 2));
  if (p.hoyoAbajo && v < 0.5) y += p.hoyoAbajo * Math.exp(-((r0 / 0.38) ** 2));
  if (p.cuello && v > 0.5) { const k = suave(0.55, 1, y); r *= 1 - 0.85 * k; y += p.cuello * k * k; }
  return [r, y];
}
/** Geometría del cuerpo de una fruta (radio R, alto H) con lóbulos, surco, escamas y rugosidad. */
export function cuerpoFruta(p, R, H, th0 = 0, th1 = TAU) {
  const nu = p.nu || (p.lobulos ? Math.max(32, p.lobulos * 6) : 28), nv = p.nv || 22;
  const clave = JSON.stringify([p.huevo, p.pera, p.gota, p.puntas, p.hoyo, p.hoyoAbajo, p.cuello, p.lobulos, p.prof, p.surco, p.escamas, p.rugoso, p.semilla, p.grano, R, H, p.espiral]);
  return tornoMod("fruta" + clave, nu, nv, (th, v) => {
    let [r, y] = perfilFruta(p, v);
    let k = 1;
    if (p.lobulos) k *= 1 - p.prof + p.prof * Math.pow(Math.abs(Math.cos((p.lobulos * (th + (p.espiral || 0) * v)) / 2)), 0.5);
    if (p.surco) { let d = Math.atan2(Math.sin(th), Math.cos(th)); k *= 1 - p.surco * Math.exp(-((d / 0.28) ** 2)); }
    if (p.escamas) { const [n, m, am] = p.escamas; k *= 1 + am * Math.abs(Math.sin((n * th) / 2 + m * PI * v) * Math.sin((n * th) / 2 - m * PI * v)); }
    if (p.grano) { const [n, m, am] = p.grano; k *= 1 + am * Math.pow(Math.abs(Math.cos((n * th) / 2)), 0.6) * Math.pow(Math.abs(Math.sin(m * PI * v)), 0.6); }
    if (p.rugoso) {
      const x = r * Math.sin(th), z = r * Math.cos(th);
      k *= 1 + p.rugoso * (vruido(x * 3 + 5, y * 3 + 5, z * 3 + 5, p.semilla || 1) - 0.5) * 2 + p.rugoso * 0.4 * (vruido(x * 9, y * 9, z * 9, 7) - 0.5);
    }
    return [r * k * R, y * H];
  }, th0, th1);
}

// Tallo corto curvado en lo alto
function tallo(b, x, y, z, largo, grosor, color, curva = 0.3) {
  b.pon(M("madera", color || "#5b4027"), G.tubo([[0, -grosor, 0], [0, largo * 0.5, 0], [curva * largo * 0.6, largo, 0]], grosor, 6, 5), x, y, z);
}
// Cáliz en estrella (tomate, fresa, berenjena): n sépalos tendidos sobre la fruta
function caliz(b, y, n, largo, ancho, color, caer = 1.2, r0 = 0) {
  const mt = M("hoja", color || "#3f7a2a");
  for (let i = 0; i < n; i++) b.en(0, y, 0, { ry: (i / n) * TAU }, () => b.pon(mt, hojaGeo(largo, ancho, -0.15, 0.1, 0, 0.7), 0, 0, r0, { rx: caer }));
}

const FAMILIAS = {
  fruta(b, p, R) {
    const Rr = p.radio ?? 0.04, H = (p.alto ?? 1) * 2 * Rr;
    const piel = M(p.mat || "fruta", p.color || "#c0392b", p.rug != null ? { r: p.rug } : null);
    const s = p.aplastarZ ? [1, 1, p.aplastarZ] : null;
    b.pon(piel, cuerpoFruta(p, Rr, H), 0, 0, 0, s ? { s } : null);
    const top = perfilFruta(p, 1)[1] * H;
    if (p.franjas) {
      const [n, w, col] = p.franjas, mf = M(p.mat || "fruta", col);
      for (let k = 0; k < n; k++) {
        const c = (k / n) * TAU;
        b.pon(mf, tornoMod("franja" + JSON.stringify([p.huevo, Rr, H, w, k]), 4, 18, (th, v) => {
          const [r, y] = perfilFruta(p, v);
          return [r * Rr * 1.006, y * H, 0.09 * Math.sin(v * 13 + k * 1.7)];
        }, c - w, c + w), 0, 0, 0, s ? { s } : null);
      }
    }
    if (p.semillas) {
      const [n, col] = p.semillas, ms = M("fruta", col || "#e8d36a");
      const r1 = R;
      for (let i = 0; i < n; i++) {
        const v = 0.15 + 0.75 * ((i * 0.618) % 1), th = i * 2.39996;
        const [r, y] = perfilFruta(p, v);
        b.pon(ms, G.esf(Rr * 0.06, 4, 3), Math.sin(th) * r * Rr * 1.03, y * H, Math.cos(th) * r * Rr * 1.03, { s: [1, 1.5, 1] });
      }
      void r1;
    }
    if (p.caliz) caliz(b, top - Rr * 0.03, p.caliz[0], Rr * p.caliz[1], Rr * p.caliz[2], p.caliz[3], p.caliz[4] ?? 1.25);
    if (p.corona === "pina") {
      const mt = M("hoja", "#3d6e3a");
      for (let i = 0; i < 26; i++) {
        const k = i / 26, l = Rr * (1.2 + 1.3 * (1 - k)) * (0.8 + R() * 0.3);
        b.en(0, top - Rr * 0.05, 0, { ry: i * 2.39996 }, () => b.pon(mt, hojaGeo(l, Rr * 0.32, 0.25, 0.4, 0, 0.6, 0.15), 0, 0, Rr * 0.05, { rx: 0.15 + 0.9 * k }));
      }
    } else if (p.corona === "granada") {
      const mt = M("fruta", p.color || "#a3202a");
      b.pon(mt, G.cil(Rr * 0.18, Rr * 0.14, Rr * 0.25, 10, true), 0, top + Rr * 0.08, 0);
      for (let i = 0; i < 6; i++) b.en(0, top + Rr * 0.2, 0, { ry: (i / 6) * TAU }, () => b.pon(mt, G.cono(Rr * 0.05, Rr * 0.18, 4), 0, 0, Rr * 0.15, { rx: 0.5 }));
    }
    if (p.tallo) tallo(b, 0, top - Rr * 0.04, 0, Rr * p.tallo, Math.max(0.0015, Rr * (p.talloG ?? 0.06)), p.talloColor, p.talloCurva ?? 0.4);
    if (p.hoja) b.en(0, top, 0, { ry: 0.8 }, () => b.pon(M("hoja", p.hojaColor || "#3f8a2e"), hojaGeo(Rr * p.hoja, Rr * p.hoja * 0.45, 0.3, 0.3), Rr * 0.05, Rr * 0.05, 0, { rz: -1.0 }));
    if (p.raiz) b.pon(M(p.mat || "fruta", p.raizColor || p.color || "#7a1f3a"), G.cono(Rr * 0.18, Rr * p.raiz, 8), 0, -Rr * p.raiz * 0.45, 0, { rx: PI });
    if (p.raicillas) for (let i = 0; i < 9; i++) {
      const a = i * 2.39996, l = Rr * (0.25 + R() * 0.2);
      b.pon(M("mate", "#c9b48f"), G.barra([0, 0.002, 0], [Math.sin(a) * l, -l * 0.6, Math.cos(a) * l], Rr * 0.02, 3), 0, 0, 0);
    }
    if (p.hojas) {   // manojo de hojas (betarraga, rabanito, zanahoria redonda)
      const [n, l, col] = p.hojas, mt = M("hoja", col || "#3f7f35");
      for (let i = 0; i < n; i++) b.en(0, top - Rr * 0.05, 0, { ry: i * 2.39996 }, () => {
        b.pon(M("hoja", "#8a2f4a"), G.barra([0, 0, 0], [0, Rr * l * 0.5, Rr * 0.12 * l], Rr * 0.04, 4), 0, 0, 0, { rx: 0.15 + (i % 3) * 0.12 });
        b.pon(mt, hojaGeo(Rr * l * 0.6, Rr * l * 0.3, 0.3, 0.2, 0.4), 0, Rr * l * 0.45, Rr * 0.1 * l, { rx: 0.25 + (i % 3) * 0.15 });
      });
    }
    b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
  },

  fruta_larga(b, p, R) {
    const L = p.largo ?? 0.18, Rr = p.radio ?? 0.018, cur = p.curva ?? 0, perf = p.perfil || [[0, 0.1], [0.15, 0.85], [0.5, 1], [0.85, 0.85], [1, 0.1]];
    const piel = M(p.mat || "fruta", p.color || "#e8c43a", p.rug != null ? { r: p.rug } : null);
    const radioEn = (v) => {
      for (let i = 1; i < perf.length; i++) if (perf[i][0] >= v) { const [v0, r0] = perf[i - 1], [v1, r1] = perf[i]; const t = (v - v0) / Math.max(1e-6, v1 - v0); return lerp(r0, r1, (1 - Math.cos(t * PI)) / 2); }
      return perf[perf.length - 1][1];
    };
    const centro = (v) => [L * (v - 0.5), cur * L * (2 * v - 1) ** 2, 0];
    const caras = p.caras || 0, prof = p.prof ?? 0.08, rugo = p.rugoso || 0;
    const clave = JSON.stringify([L, Rr, cur, perf, caras, prof, rugo, p.escZ, p.semilla]);
    b.pon(piel, tuboMod("larga" + clave, caras ? Math.max(15, caras * 3) : 14, p.nv || 24, centro, (th, v) => {
      let r = Rr * radioEn(v);
      if (caras) r *= 1 - prof + prof * Math.pow(Math.abs(Math.cos((caras * th) / 2)), 0.35);
      if (rugo) { const c = centro(v); r *= 1 + rugo * (vruido(c[0] * 40 + Math.cos(th) * 1.5, Math.sin(th) * 1.5, 3, p.semilla || 2) - 0.5) * 2; }
      return Math.max(r, 0.0004);
    }, p.escZ ?? 1), 0, 0, 0);
    const extremo = (v) => { const c = centro(v); return [c[0], c[1], c[2]]; };
    if (p.punta) { const c = extremo(0.995); b.pon(M("mate", p.punta), G.esf(Rr * 0.18, 6, 4), c[0], c[1], 0); }
    if (p.tallo) {   // tallo en el extremo v = 1
      const c = extremo(1), c2 = extremo(0.96), dx = c[0] - c2[0], dy = c[1] - c2[1], l = Math.hypot(dx, dy);
      const ux = dx / l, uy = dy / l, tl = Rr * p.tallo;
      b.pon(M(p.talloMat || "madera", p.talloColor || "#6a5530"), G.barra([c[0] - ux * Rr * 0.2, c[1] - uy * Rr * 0.2, 0], [c[0] + ux * tl, c[1] + uy * tl, 0], Rr * (p.talloG ?? 0.22), 6), 0, 0, 0);
    }
    if (p.caliz) {
      const c = extremo(0.93);
      b.en(c[0], c[1], 0, { rz: -PI / 2 }, () => caliz(b, 0, 5, Rr * 0.9, Rr * 0.5, "#3c5f2a", 1.9, Rr * 0.55));
    }
    if (p.hojas) {   // penacho de hojas (zanahoria, cebolla china)
      const c = extremo(1), [n, l, col] = p.hojas;
      for (let i = 0; i < n; i++) b.en(c[0], c[1], 0, { rz: -PI / 2 + (i - (n - 1) / 2) * 0.16, rx: (i % 2 ? 0.25 : -0.25) }, () => b.pon(M("hoja", col || "#4b8a30"), hojaGeo(Rr * l, Rr * 0.9, 0.2, 0.1, 0.6, 0.6), 0, 0, 0));
    }
    if (p.corte) { const c = extremo(0.005); b.pon(M("comida", p.corte), G.cil(Rr * radioEn(0.02) * 0.95, Rr * radioEn(0.02) * 0.95, 0.002, 14), c[0] - 0.001, c[1], 0, { rz: PI / 2 }); }
    b.agarre = { pos: [0, 0, 0], eje: [1, 0, 0] };
  },

  // Mitad o tajada con la pulpa a la vista
  fruta_cortada(b, p, R) {
    const Rr = p.radio ?? 0.05, H = (p.alto ?? 1) * 2 * Rr, piel = M(p.mat || "fruta", p.color || "#2e6a2a");
    const pulpa = M("fruta", p.pulpa || "#e94b4b", { r: 0.5 }), corteza = M("fruta", p.corteza || "#f2f0d8", { r: 0.6 });
    if (p.tajada) {
      // tajada de sandía o melón: sector de círculo parado sobre la cáscara
      const a = p.tajada, ro = Rr, gros = p.grosor ?? Rr * 0.35, n = 14;
      const sector = (r1) => { const pts = [[0, 0]]; for (let i = 0; i <= n; i++) { const t = -a + (2 * a * i) / n; pts.push([Math.sin(t) * r1, -Math.cos(t) * r1]); } return pts; };
      b.en(0, 0, 0, p.tendida ? { rx: PI / 2 } : null, () => {
        b.pon(piel, G.extru(sector(ro), gros * 0.98, 0, null, 1), 0, ro, 0);
        b.pon(corteza, G.extru(sector(ro * 0.95), gros, 0, null, 1), 0, ro, 0);
        b.pon(pulpa, G.extru(sector(ro * (p.franja ?? 0.88)), gros + 0.002, 0, null, 1), 0, ro, 0);
        if (p.pepas) for (let i = 0; i < p.pepas; i++) {
          const t = -a * 0.8 + ((i * 0.618) % 1) * 1.6 * a, rr = ro * (0.35 + ((i * 0.37) % 1) * 0.4);
          for (const sz of [-1, 1]) b.pon(M("fruta", p.pepaColor || "#1d1712"), G.esf(Rr * 0.03, 5, 4), Math.sin(t) * rr, ro - Math.cos(t) * rr, sz * (gros / 2 + 0.001), { s: [1, 1.6, 0.4] });
        }
      });
      b.agarre = { pos: [0, ro * 0.3, 0], eje: [1, 0, 0] };
      return;
    }
    // mitad: medio cuerpo (x ≥ 0) con la cara de corte hacia -X, que luego mira hacia arriba
    const nv = 22, perfil = [];
    for (let j = 0; j <= nv; j++) { const [r, y] = perfilFruta(p, j / nv); perfil.push([r * Rr, y * H]); }
    const cara = (k, dx) => {
      const pts = perfil.map(([r, y]) => [r * k, H / 2 + (y - H / 2) * k]).concat(perfil.slice().reverse().map(([r, y]) => [-r * k, H / 2 + (y - H / 2) * k]));
      return G.propia("cara" + JSON.stringify([p.huevo, p.pera, p.gota, Rr, H, k]), () => {
        const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), 1);
        g.rotateY(-PI / 2);
        return g;
      });
    };
    b.en(0, 0, 0, { rz: -PI / 2 }, () => {
      b.pon(piel, cuerpoFruta(p, Rr, H, 0, PI), 0, 0, 0);
      b.pon(corteza, cara(1), -0.0004, 0, 0);
      b.pon(pulpa, cara(p.franja ?? 0.9), -0.0012, 0, 0);
      if (p.hueso) b.pon(M("madera_pulida", p.hueso), G.esf(Rr * p.huesoR, 16, 10), 0, H * (p.huesoY ?? 0.42), 0);
      if (p.centro) b.pon(M("fruta", p.centro, { r: 0.5 }), G.cil(Rr * p.centroR, Rr * p.centroR, 0.001, 16), -0.0018, H / 2, 0, { rz: PI / 2, s: [1, 1, p.centroAlto ?? 1] });
      if (p.gajos) for (let i = 0; i < p.gajos; i++) b.pon(M("fruta", p.corteza || "#f6e7c0"), G.caja(0.001, Rr * 0.85, Rr * 0.025), -0.0019, H / 2, 0, { rx: (i / p.gajos) * PI, orden: "XYZ" });
      if (p.pepitas) for (let i = 0; i < p.pepitas; i++) {
        const t = (i / p.pepitas) * TAU, rr = Rr * (p.pepitasR ?? 0.3);
        b.pon(M("fruta", p.pepaColor || "#1d1712"), G.esf(Rr * 0.035, 5, 4), -0.002, H / 2 + Math.sin(t) * rr * (p.alto ?? 1), Math.cos(t) * rr, { s: [0.4, 1.4, 1] });
      }
      if (p.cavidad) b.pon(M("fruta", p.cavidad), G.esf(Rr * p.cavidadR, 14, 8), 0.0, H / 2, 0, { s: [0.12, (p.alto ?? 1) * 1.3, 1] });
    });
    b.agarre = { pos: [0, Rr * 0.5, 0], eje: [1, 0, 0] };
  },

  racimo(b, p, R) {
    const t = p.tipo || "uvas";
    if (t === "uvas") {
      const r = p.radio ?? 0.009, n = p.n ?? 34, L = p.largo ?? 0.16, mt = M("fruta", p.color || "#4b2245", { r: 0.3 });
      const pts = [];
      for (let i = 0; i < n; i++) {
        const k = i / n, y = L * (1 - k) + r, rad = (L * 0.32) * Math.pow(1 - k * 0.9, 0.7) * Math.sqrt(R());
        const a = i * 2.39996;
        pts.push([Math.cos(a) * rad, y, Math.sin(a) * rad]);
      }
      for (const [x, y, z] of pts) b.pon(mt, G.esf(r * (0.9 + R() * 0.2), 9, 7), x, y, z, { s: [1, p.ovalo ?? 1.1, 1] });
      const tal = M("madera", "#6b5a35");
      b.pon(tal, G.tubo([[0, L * 0.3, 0], [0, L + r * 1.5, 0], [0.01, L + r * 3, 0.005], [0.025, L + r * 4.5, 0]], 0.0022, 10, 5), 0, 0, 0);
      if (p.hoja) b.pon(M("hoja", "#4b7f33"), hojaGeo(L * 0.6, L * 0.55, 0.2, 0.25, 0.4, 0.6, 0.2), 0, L + r * 3, 0, { rz: 1.2, rx: 0.3 });
      b.agarre = { pos: [0.02, L + r * 4, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "platanos") {
      const n = p.n ?? 5, L = p.largo ?? 0.19, Rr = 0.018, mt = M("fruta", p.color || "#e9c537", { r: 0.5 });
      const perf = [[0, 0.15], [0.1, 0.7], [0.35, 1], [0.75, 0.95], [0.95, 0.5], [1, 0.3]];
      const radioEn = (v) => { for (let i = 1; i < perf.length; i++) if (perf[i][0] >= v) { const [v0, r0] = perf[i - 1], [v1, r1] = perf[i]; return lerp(r0, r1, (v - v0) / (v1 - v0)); } return 0.3; };
      const geo = tuboMod("platano-racimo", 15, 20, (v) => [L * v, L * 0.35 * v * v, 0], (th, v) => Rr * radioEn(v) * (0.92 + 0.08 * Math.pow(Math.abs(Math.cos((5 * th) / 2)), 0.35)));
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * 0.2;
        b.en(0, 0.03, 0, { ry: a + PI / 2, rz: 0.05 * (i % 2) }, () => {
          b.pon(mt, geo, 0.03, 0, (i % 2) * 0.012);
          b.pon(M("mate", "#2b2216"), G.esf(Rr * 0.25, 6, 4), 0.03 + L, L * 0.35, (i % 2) * 0.012);
        });
      }
      b.pon(M("madera", "#7b6a3a"), G.cil(0.014, 0.018, 0.06, 8), 0, 0.045, -0.01, { rx: -0.9 });
      b.agarre = { pos: [0, 0.06, -0.03], eje: [0, 1, 0] };
      return;
    }
    if (t === "cerezas") {
      const r = 0.012, mt = M("fruta", p.color || "#8c0f1d", { r: 0.22 }), tal = M("hoja", "#4f6b2a");
      for (const sx of [-1, 1]) {
        b.pon(mt, cuerpoFruta({ hoyo: 0.15, hoyoAbajo: 0.05 }, r, r * 1.9), sx * 0.018, 0, 0);
        b.pon(tal, G.tubo([[sx * 0.018, r * 1.7, 0], [sx * 0.012, 0.04, 0], [0, 0.065, 0.002]], 0.0012, 10, 4), 0, 0, 0);
      }
      b.pon(M("hoja", "#3f7f2c"), hojaGeo(0.045, 0.02, 0.2, 0.3), 0, 0.065, 0, { rz: -1.2 });
      b.agarre = { pos: [0, 0.065, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "datiles") {
      const mt = M("fruta", "#6b3416", { r: 0.45 }), n = p.n ?? 14, tal = M("madera", "#b88a4a");
      b.pon(tal, G.tubo([[0, 0.28, 0], [0, 0.12, 0], [0.01, 0, 0]], 0.006, 8, 5), 0, 0, 0);
      for (let i = 0; i < n; i++) {
        const y = 0.24 - (i / n) * 0.2, a = i * 2.39996, d = 0.03;
        b.pon(tal, G.barra([0, y, 0], [Math.cos(a) * d, y - 0.02, Math.sin(a) * d], 0.0015, 3), 0, 0, 0);
        b.pon(mt, G.esf(0.011, 8, 6), Math.cos(a) * d, y - 0.035, Math.sin(a) * d, { s: [1, 1.9, 1] });
      }
      b.agarre = { pos: [0, 0.27, 0], eje: [0, 1, 0] };
    }
  },

  // Hortalizas de hojas o floretes
  hortaliza(b, p, R) {
    const t = p.tipo;
    if (t === "lechuga" || t === "repollo") {
      const Rr = p.radio ?? 0.09, mt = M("hoja", p.color || "#7bbf4a", { r: 0.55 }), mt2 = M("hoja", p.color2 || "#a6d36a", { r: 0.5 });
      if (t === "repollo") b.pon(M("fruta", p.color2 || "#b9d98a", { r: 0.55 }), cuerpoFruta({ rugoso: 0.04, semilla: 3, hoyoAbajo: 0.1 }, Rr * 0.85, Rr * 1.6), 0, 0, 0);
      const n = t === "lechuga" ? 16 : 7;
      for (let i = 0; i < n; i++) {
        const k = i / n, ext = t === "lechuga" ? 1 - k * 0.6 : 1;
        const l = Rr * (t === "lechuga" ? 1.6 : 1.5) * (0.75 + 0.3 * ext), abre = t === "lechuga" ? 0.25 + 0.75 * ext : 0.55;
        b.en(0, 0, 0, { ry: i * 2.39996 }, () => b.pon(k > 0.5 && t === "lechuga" ? mt2 : mt, hojaGeo(l, l * 0.9, -0.25, 0.6, t === "lechuga" ? 0.9 : 0.2, 0.55, 0.3), 0, 0.005, Rr * 0.15 * ext, { rx: abre }));
      }
      b.agarre = { pos: [0, Rr, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "brocoli" || t === "coliflor") {
      const Rr = p.radio ?? 0.08, tal = M("fruta", t === "brocoli" ? "#7ea85a" : "#d9e2c4", { r: 0.6 }), flor = M("comida", t === "brocoli" ? "#2f6a2c" : "#f1ead2");
      b.pon(tal, G.cil(Rr * 0.18, Rr * 0.24, Rr * 0.8, 10), 0, Rr * 0.4, 0);
      const n = 17;
      for (let i = 0; i < n; i++) {
        const k = i / n, phi = Math.acos(1 - k * 0.85), a = i * 2.39996;
        const x = Math.sin(phi) * Math.cos(a) * Rr * 0.75, y = Rr * 0.7 + Math.cos(phi) * Rr * 0.55, z = Math.sin(phi) * Math.sin(a) * Rr * 0.75;
        if (t === "brocoli") b.pon(tal, G.barra([0, Rr * 0.7, 0], [x * 0.8, y - Rr * 0.1, z * 0.8], Rr * 0.06, 5), 0, 0, 0);
        b.pon(flor, G.bulto(Rr * 0.32, 11 + (i % 4), 0.35, 1), x, y, z);
      }
      if (t === "coliflor") for (let i = 0; i < 7; i++) b.en(0, Rr * 0.15, 0, { ry: (i / 7) * TAU }, () => b.pon(M("hoja", "#4f8a3c"), hojaGeo(Rr * 1.5, Rr * 0.9, -0.2, 0.5, 0.3, 0.6, 0.3), 0, 0, Rr * 0.15, { rx: 0.45 }));
      b.agarre = { pos: [0, Rr * 0.3, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "apio") {
      const mt = M("fruta", "#9cc76a", { r: 0.5 }), L = 0.35;
      for (let i = 0; i < 7; i++) {
        const a = i * 2.39996, d = 0.012 + (i % 3) * 0.006, x = Math.cos(a) * d, z = Math.sin(a) * d;
        b.pon(mt, G.tubo([[x * 0.6, 0, z * 0.6], [x, L * 0.5, z], [x * 1.8, L * (0.9 + (i % 3) * 0.05), z * 1.8]], 0.008, 8, 6), 0, 0, 0);
        b.en(x * 1.8, L * (0.9 + (i % 3) * 0.05), z * 1.8, { ry: a }, () => {
          for (let j = 0; j < 3; j++) b.pon(M("hoja", "#4f9a35"), hojaGeo(0.06, 0.04, 0.2, 0.2, 0.7, 0.6), 0, 0, 0, { rz: (j - 1) * 0.6 });
        });
      }
      b.agarre = { pos: [0, 0.08, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "cebolla_china" || t === "culantro") {
      const n = t === "cebolla_china" ? 8 : 10, L = t === "cebolla_china" ? 0.32 : 0.22;
      const verde = M("hoja", t === "cebolla_china" ? "#4c9a3a" : "#3f8a2f");
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996, d = 0.006 + (i % 3) * 0.003, x = Math.cos(a) * d, z = Math.sin(a) * d, ab = 0.04 + (i % 4) * 0.015;
        if (t === "cebolla_china") {
          b.pon(M("fruta", "#eef0e0", { r: 0.5 }), G.esf(0.009, 8, 6), x, 0.009, z, { s: [1, 1.6, 1] });
          b.pon(verde, G.tubo([[x, 0.02, z], [x * 1.5, L * 0.6, z * 1.5], [x * 2 + Math.cos(a) * ab, L, z * 2 + Math.sin(a) * ab]], 0.0035, 8, 5), 0, 0, 0);
          b.pon(M("mate", "#d9caa6"), G.barra([x, 0.001, z], [x * 1.5, -0.012, z * 1.5], 0.001, 3), 0, 0, 0);
        } else {
          const tip = [x * 3 + Math.cos(a) * ab, L * (0.8 + (i % 3) * 0.1), z * 3 + Math.sin(a) * ab];
          b.pon(M("hoja", "#6a9a45"), G.tubo([[x, 0, z], [x * 2, L * 0.5, z * 2], tip], 0.0015, 6, 4), 0, 0, 0);
          b.pon(verde, G.bulto(0.022, 40 + i, 0.5, 1), tip[0], tip[1], tip[2], { s: [1, 0.6, 1] });
        }
      }
      b.pon(M("mate", "#c3a36a"), G.cil(0.016, 0.016, 0.012, 10), 0, 0.06, 0);
      b.agarre = { pos: [0, 0.06, 0], eje: [0, 1, 0] };
    }
  },

  hongo_comestible(b, p, R) {
    const Rc = p.radio ?? 0.025, Hs = p.alto ?? 0.03, mc = M("fruta", p.color || "#efe6d6", { r: 0.65 }), ms = M("fruta", p.color2 || "#f4eee2", { r: 0.7 });
    b.pon(ms, G.torno([[0, 0], [Rc * 0.42, 0], [Rc * 0.36, Hs * 0.4], [Rc * 0.34, Hs], [0, Hs]], 14), 0, 0, 0);
    const pl = p.plano ?? 0.6;
    b.pon(mc, G.torno([[0, 0], [Rc * 0.4, 0.002], [Rc * 0.9, Rc * 0.05], [Rc, Rc * 0.15], [Rc * 0.95, Rc * 0.35 * pl], [Rc * 0.65, Rc * 0.75 * pl], [0, Rc * 0.9 * pl]], 24), 0, Hs - Rc * 0.05, 0);
    b.pon(M("mate", p.laminas || "#8a6a52"), G.cil(Rc * 0.95, Rc * 0.95, 0.001, 24), 0, Hs - Rc * 0.045 + 0.0015, 0);
    b.agarre = { pos: [0, Hs * 0.5, 0], eje: [0, 1, 0] };
  },

  vaina(b, p, R) {
    const L = p.largo ?? 0.09, Rr = p.radio ?? 0.008, mt = M("fruta", p.color || "#5fa83a", { r: 0.5 }), n = p.granos ?? 6;
    const centro = (v) => [L * (v - 0.5), L * 0.15 * (2 * v - 1) ** 2, 0];
    const radio = (th, v) => Rr * Math.pow(Math.sin(PI * v), 0.45) * (1 + 0.25 * Math.pow(Math.abs(Math.sin(n * PI * v)), 0.8) * (p.abierta ? 0 : 1));
    if (p.abierta) {
      for (const sz of [-1, 1]) b.en(0, 0, sz * Rr * 0.9, { rx: sz * 0.5 }, () => b.pon(mt, tuboMod("vainaA" + [L, Rr, n], 10, 20, centro, radio, 0.35), 0, 0, 0));
      for (let i = 0; i < n; i++) { const v = (i + 0.5) / n, c = centro(v); b.pon(M("fruta", p.grano || "#8cc65a", { r: 0.35 }), G.esf(Rr * 0.75, 8, 6), c[0], c[1] + Rr * 0.3, 0); }
    } else b.pon(mt, tuboMod("vainaC" + [L, Rr, n], 10, 24, centro, radio, 0.7), 0, 0, 0);
    b.pon(M("hoja", "#5a7a2a"), G.barra([L / 2, L * 0.15, 0], [L / 2 + 0.012, L * 0.15 + 0.008, 0], 0.0012, 4), 0, 0, 0);
    b.agarre = { pos: [0, Rr, 0], eje: [1, 0, 0] };
  },

  choclo(b, p, R) {
    const L = p.largo ?? 0.2, Rr = p.radio ?? 0.028, ma = M("fruta", p.color || "#efd27a", { r: 0.4 });
    const n = p.filas ?? 12, m = p.granos ?? 16;
    // mazorca acostada a lo largo de X
    b.en(0, Rr, 0, { rz: -PI / 2 }, () => {
      b.pon(ma, tornoMod("choclo" + [L, Rr, n, m], n * 3, m * 2, (th, v) => {
        const a = PI * v, r = Math.pow(Math.sin(a), 0.35) * (1 - 0.2 * v);
        const k = 0.8 + 0.2 * Math.pow(Math.abs(Math.cos((n * th) / 2)), 0.5) * Math.pow(Math.abs(Math.sin(m * PI * v)), 0.5);
        return [Rr * r * k, L * v];
      }), 0, -L / 2, 0);
      if (p.panca) {
        const mt = M("hoja", p.panca, { r: 0.7 });
        for (let i = 0; i < 6; i++) b.en(0, -L / 2 - 0.01, 0, { ry: (i / 6) * TAU + 0.3 }, () => b.pon(mt, hojaGeo(L * (0.9 + 0.2 * R()), Rr * 1.6, -0.25 + (i % 2) * 0.1, 0.5, 0.1, 0.8, 0.5), 0, 0, Rr * 0.9, { rx: i % 2 ? 0.55 : 0.75 }));
        b.pon(M("madera", "#a6915a"), G.cil(Rr * 0.4, Rr * 0.35, 0.04, 8), 0, -L / 2 - 0.02, 0);
      }
      if (p.palito) b.pon(M("madera", "#d9b98a"), G.cil(0.004, 0.004, 0.1, 6), 0, -L / 2 - 0.04, 0);
    });
    b.agarre = { pos: [-L / 2, Rr, 0], eje: [1, 0, 0] };
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
const Fr = (id, nombre, sin, desc, par, une) => [id, nombre, L(sin), desc, par, une];
export const PIEZAS = [
  ...lote("fruta", "frutas", "mano", [
    Fr("manzana", "manzana", "manzana roja|apple", "Manzana roja con hoyuelo arriba, tallo y una hoja.", { radio: 0.04, alto: 0.95, hoyo: 0.13, hoyoAbajo: 0.06, huevo: 0.12, color: "#b81d24", tallo: 0.45, hoja: 1.1, rug: 0.35 }),
    Fr("manzana_verde", "manzana verde", "green apple", "Manzana verde alta, sin hoja y de tallo corto.", { radio: 0.038, alto: 1.08, hoyo: 0.1, hoyoAbajo: 0.04, huevo: 0.2, lobulos: 5, prof: 0.04, color: "#8fc23f", tallo: 0.3, rug: 0.3 }),
    Fr("naranja", "naranja", "orange", "Naranja redonda de cáscara porosa con un pequeño tallo.", { radio: 0.04, alto: 0.95, hoyo: 0.03, rugoso: 0.015, semilla: 2, color: "#f08a14", tallo: 0.08, talloG: 0.08, talloColor: "#5f6e2a", rug: 0.55 }),
    Fr("mandarina", "mandarina", "tangerine|clementine", "Mandarina achatada con hojita.", { radio: 0.032, alto: 0.72, hoyo: 0.08, hoyoAbajo: 0.05, lobulos: 9, prof: 0.025, color: "#f57c12", tallo: 0.12, hoja: 1.2, rug: 0.55 }),
    Fr("toronja", "toronja", "pomelo|grapefruit", "Toronja grande y algo achatada.", { radio: 0.058, alto: 0.88, hoyo: 0.03, rugoso: 0.012, semilla: 5, color: "#f2b13a", rug: 0.55 }),
    Fr("limon", "limón", "lemon", "Limón amarillo ovalado con puntas en los extremos.", { radio: 0.028, alto: 1.3, puntas: 0.1, rugoso: 0.02, semilla: 3, color: "#f2d43a", rug: 0.5 }),
    Fr("limon_verde", "limón verde", "lima|lime|limón sutil", "Limón verde pequeño y redondo para el ceviche de verduras o la limonada.", { radio: 0.022, alto: 1.0, puntas: 0.04, rugoso: 0.015, color: "#6fae2f", rug: 0.45 }),
    Fr("durazno", "durazno", "melocotón|peach", "Durazno con su surco lateral y piel aterciopelada.", { radio: 0.037, alto: 0.98, surco: 0.08, hoyo: 0.08, color: "#f19a5a", tallo: 0.12, hoja: 1.1, rug: 0.8 }),
    Fr("pera", "pera", "pear", "Pera de cuello angosto y base ancha, con tallo.", { radio: 0.036, alto: 1.5, pera: 0.85, hoyoAbajo: 0.04, color: "#c9c94a", tallo: 0.6, talloCurva: 0.6, rug: 0.45 }),
    Fr("mango", "mango", "mango", "Mango alargado y aplanado, verde y rojo.", { radio: 0.048, alto: 1.35, huevo: 0.35, aplastarZ: 0.78, color: "#e8a12a", tallo: 0.1, rug: 0.4 }),
    Fr("papaya", "papaya", "papaya", "Papaya grande y alargada, verde amarillenta.", { radio: 0.07, alto: 1.9, pera: 0.35, huevo: -0.2, lobulos: 5, prof: 0.05, color: "#e2b13a", tallo: 0.12, talloG: 0.12, rug: 0.4 }, "mesa"),
    Fr("palta", "palta", "aguacate|avocado", "Palta de cáscara rugosa verde oscura en forma de pera.", { radio: 0.042, alto: 1.45, pera: 0.5, rugoso: 0.05, semilla: 8, color: "#2f4a1e", tallo: 0.12, talloG: 0.1, rug: 0.75 }),
    Fr("coco", "coco", "coconut", "Coco marrón fibroso con tres caras suaves.", { radio: 0.07, alto: 1.05, huevo: 0.15, lobulos: 3, prof: 0.06, rugoso: 0.06, semilla: 4, mat: "pelaje", color: "#6b4528", rug: 1 }, "mesa"),
    Fr("melon", "melón", "melon|cantaloupe", "Melón redondo de cáscara rugosa amarillo pálido.", { radio: 0.08, alto: 0.95, rugoso: 0.03, semilla: 6, lobulos: 10, prof: 0.03, color: "#a9a466", franjas: [10, 0.03, "#e4dcae"], tallo: 0.1, talloG: 0.08, rug: 0.85 }, "mesa"),
    Fr("sandia", "sandía", "watermelon", "Sandía ovalada grande con franjas verde oscuro.", { radio: 0.14, alto: 1.2, huevo: 0.05, color: "#7aa64a", franjas: [12, 0.17, "#2c5a24"], tallo: 0.06, talloG: 0.05, rug: 0.35 }, "suelo"),
    Fr("pina", "piña", "ananá|pineapple", "Piña con cáscara de rombos y corona de hojas largas.", { radio: 0.055, alto: 1.5, huevo: -0.1, escamas: [16, 7, 0.06], color: "#c98a2e", corona: "pina", rug: 0.75 }, "mesa"),
    Fr("fresa", "fresa", "frutilla|strawberry", "Fresa roja con semillitas y cáliz verde.", { radio: 0.017, alto: 1.15, gota: 0.85, hoyo: 0.05, color: "#d01f2a", semillas: [40, "#f3dc72"], caliz: [7, 0.8, 0.35, "#3c8a2c", 1.5], tallo: 0.4, talloColor: "#3c8a2c" }),
    Fr("tomate", "tomate", "tomato", "Tomate rojo con lóbulos suaves y cáliz verde.", { radio: 0.038, alto: 0.82, hoyo: 0.08, hoyoAbajo: 0.04, lobulos: 6, prof: 0.06, color: "#d62b1e", caliz: [5, 0.55, 0.22, "#3c7a2a", 1.35], tallo: 0.18, talloColor: "#3c7a2a" }),
    Fr("tomate_italiano", "tomate italiano", "roma tomato", "Tomate alargado tipo pera, sin lóbulos.", { radio: 0.028, alto: 1.4, huevo: -0.1, color: "#cf2a1c", caliz: [5, 0.6, 0.25, "#3c7a2a", 1.4], tallo: 0.2, talloColor: "#3c7a2a" }),
    Fr("granada", "granada", "pomegranate", "Granada roja con su corona de puntas.", { radio: 0.045, alto: 0.92, lobulos: 6, prof: 0.03, color: "#a3202a", corona: "granada", rug: 0.45 }),
    Fr("granadilla", "granadilla", "passion fruit|maracuyá dulce", "Granadilla naranja lisa con tallo largo.", { radio: 0.035, alto: 1.1, huevo: 0.05, color: "#e5952a", tallo: 1.3, talloG: 0.07, talloColor: "#6f8a3a", talloCurva: 0.8, rug: 0.25 }),
    Fr("chirimoya", "chirimoya", "cherimoya|custard apple", "Chirimoya verde en forma de corazón con escamas.", { radio: 0.055, alto: 1.15, gota: 0.3, escamas: [14, 6, 0.1], color: "#7d9a45", tallo: 0.15, rug: 0.7 }),
    Fr("lucuma", "lúcuma", "lucuma", "Lúcuma redonda con punta, cáscara verde parda.", { radio: 0.042, alto: 1.05, gota: 0.25, puntas: 0.05, rugoso: 0.02, color: "#6f7a3a", tallo: 0.15, rug: 0.6 }),
    Fr("tuna", "tuna", "higo chumbo|prickly pear", "Tuna ovalada con puntitos, de cáscara verde y rosada.", { radio: 0.032, alto: 1.4, huevo: 0.2, hoyo: 0.08, grano: [9, 6, 0.04], color: "#b74a6a", rug: 0.55 }),
    Fr("kiwi", "kiwi", "kiwi", "Kiwi ovalado de piel marrón vellosa.", { radio: 0.027, alto: 1.3, rugoso: 0.03, semilla: 9, aplastarZ: 0.9, mat: "pelaje", color: "#7a5a33" }),
    Fr("higo", "higo", "fig", "Higo morado en forma de gota invertida.", { radio: 0.026, alto: 1.25, pera: 0.6, hoyoAbajo: 0.03, color: "#5a2b4a", tallo: 0.25, talloColor: "#5a6a2a", rug: 0.5 }),
    Fr("aceituna", "aceituna", "oliva|olive", "Aceituna negra pequeña y ovalada.", { radio: 0.009, alto: 1.35, color: "#2a1f26", rug: 0.25 }),
    Fr("ciruela", "ciruela", "plum", "Ciruela morada con surco y piel lisa.", { radio: 0.025, alto: 1.05, surco: 0.06, hoyo: 0.06, color: "#4b1f4f", tallo: 0.25, rug: 0.25 }),
    Fr("zapallo", "zapallo", "calabaza|pumpkin", "Zapallo grande achatado con gajos marcados y tallo grueso.", { radio: 0.16, alto: 0.68, hoyo: 0.12, hoyoAbajo: 0.06, lobulos: 10, prof: 0.14, color: "#e07a1f", tallo: 0.4, talloG: 0.12, talloColor: "#5f6a32", rug: 0.6 }, "suelo"),
    Fr("loche", "zapallo loche", "calabaza alargada|butternut squash", "Zapallo alargado con cuello, de cáscara verde oscura.", { radio: 0.07, alto: 2.0, pera: 0.55, lobulos: 8, prof: 0.03, color: "#4f6a3a", tallo: 0.3, talloG: 0.12, rug: 0.5 }, "mesa"),
    Fr("pimiento", "pimiento", "pimentón|bell pepper", "Pimiento rojo de cuatro lóbulos con tallo verde.", { radio: 0.042, alto: 1.05, lobulos: 4, prof: 0.16, hoyo: 0.14, hoyoAbajo: -0.04, huevo: 0.15, color: "#c4161c", tallo: 0.45, talloG: 0.12, talloColor: "#3f7a2a", rug: 0.2 }),
    Fr("rocoto", "rocoto", "chile rocoto|red hot pepper", "Rocoto redondo y brillante con tallo verde.", { radio: 0.03, alto: 1.05, lobulos: 3, prof: 0.07, hoyo: 0.1, color: "#c9121a", tallo: 0.45, talloG: 0.12, talloColor: "#3f7a2a", rug: 0.15 }),
    Fr("cebolla", "cebolla", "cebolla roja|onion", "Cebolla morada con cuello en punta y raicillas.", { radio: 0.04, alto: 0.95, cuello: 0.18, hoyoAbajo: 0.06, lobulos: 14, prof: 0.015, color: "#7c2a4a", raicillas: true, rug: 0.35 }),
    Fr("ajo", "cabeza de ajo", "ajo|garlic", "Cabeza de ajo blanca con dientes marcados y punta seca.", { radio: 0.027, alto: 0.95, cuello: 0.22, hoyoAbajo: 0.08, lobulos: 9, prof: 0.1, color: "#ece4d4", raicillas: true, rug: 0.55 }),
    Fr("betarraga", "betarraga", "remolacha|beet", "Betarraga con su raíz en punta y hojas de tallo rojo.", { radio: 0.035, alto: 1.0, hoyoAbajo: -0.02, color: "#6b1a35", raiz: 1.3, hojas: [5, 3.2, "#3d7a35"], rug: 0.55 }),
    Fr("rabanito", "rabanito", "rábano|radish", "Rabanito rojo con cola blanca y hojas.", { radio: 0.018, alto: 1.0, color: "#c4203f", raiz: 1.8, raizColor: "#f1ece4", hojas: [5, 3.5, "#4b8a35"], rug: 0.3 }),
    Fr("papa", "papa", "patata|potato", "Papa amarilla ovalada, irregular y terrosa.", { radio: 0.035, alto: 1.25, aplastarZ: 0.8, rugoso: 0.12, semilla: 11, mat: "comida", color: "#c9a26a", rug: 0.9 }),
    Fr("papa_huayro", "papa huayro", "papa nativa|native potato", "Papa nativa alargada y nudosa de piel rojiza.", { radio: 0.028, alto: 1.8, huevo: 0.2, aplastarZ: 0.75, rugoso: 0.2, semilla: 17, mat: "comida", color: "#8a4a3a", rug: 0.9 }),
    Fr("repollo_morado", "col morada", "repollo morado|red cabbage", "Col morada redonda y compacta.", { radio: 0.075, alto: 0.95, rugoso: 0.05, semilla: 13, lobulos: 7, prof: 0.04, color: "#5a2a5f", rug: 0.5 }, "mesa"),
    Fr("nabo", "nabo", "turnip", "Nabo blanco con hombro morado y raíz fina.", { radio: 0.035, alto: 0.85, hoyo: 0.04, color: "#eee6dc", raiz: 1.5, raizColor: "#eee6dc", hojas: [4, 3, "#4f8a3a"], rug: 0.45 }),
  ]),
  ...lote("fruta_larga", "frutas", "mano", [
    Fr("platano", "plátano", "banana|banano|guineo", "Plátano amarillo curvo de cinco caras con tallo.", { largo: 0.19, radio: 0.018, curva: 0.18, caras: 5, prof: 0.1, color: "#ecc63a", rug: 0.5, perfil: [[0, 0.15], [0.12, 0.8], [0.4, 1], [0.8, 0.9], [0.95, 0.5], [1, 0.35]], tallo: 1.5, talloColor: "#7b6a3a", punta: "#2b2216" }),
    Fr("platano_verde", "plátano de seda verde", "plátano verde|green banana|plantain", "Plátano para freír, grande, verde y más recto.", { largo: 0.27, radio: 0.023, curva: 0.08, caras: 5, prof: 0.14, color: "#5f8a32", rug: 0.5, perfil: [[0, 0.2], [0.1, 0.8], [0.5, 1], [0.9, 0.8], [1, 0.4]], tallo: 1.6, talloColor: "#4f5a2a", punta: "#2b2216" }),
    Fr("zanahoria", "zanahoria", "carrot", "Zanahoria naranja que se afina en punta, con hojas.", { largo: 0.18, radio: 0.017, curva: 0.02, color: "#ee7a1a", rugoso: 0.05, rug: 0.6, perfil: [[0, 0.02], [0.3, 0.45], [0.8, 0.95], [0.95, 0.9], [1, 0.5]], hojas: [7, 6, "#4b8a30"] }),
    Fr("pepino", "pepino", "cucumber", "Pepino verde oscuro alargado con puntitos.", { largo: 0.2, radio: 0.022, curva: 0.03, color: "#2e5a24", rugoso: 0.04, rug: 0.35, perfil: [[0, 0.25], [0.08, 0.85], [0.5, 1], [0.92, 0.85], [1, 0.3]], tallo: 0.3 }),
    Fr("zapallito", "zapallito italiano", "zucchini|calabacín", "Zapallito verde recto con tallo grueso.", { largo: 0.22, radio: 0.024, caras: 6, prof: 0.04, color: "#4a7a2a", rug: 0.35, perfil: [[0, 0.3], [0.08, 0.9], [0.6, 1], [0.95, 0.75], [1, 0.4]], tallo: 0.9, talloG: 0.35, talloColor: "#6f7a3a" }),
    Fr("berenjena", "berenjena", "eggplant|aubergine", "Berenjena morada brillante con cáliz verde.", { largo: 0.22, radio: 0.038, curva: 0.05, color: "#3b1a3f", rug: 0.2, perfil: [[0, 0.3], [0.12, 0.95], [0.35, 1], [0.75, 0.6], [0.95, 0.35], [1, 0.25]], tallo: 0.8, talloG: 0.25, talloColor: "#4f6a2a", caliz: true }),
    Fr("aji_amarillo", "ají amarillo", "chile amarillo|yellow chili pepper", "Ají amarillo largo y puntiagudo, un poco curvo.", { largo: 0.13, radio: 0.013, curva: 0.12, color: "#f2a11a", rug: 0.2, perfil: [[0, 0.02], [0.2, 0.4], [0.75, 0.95], [0.95, 0.9], [1, 0.6]], tallo: 1.2, talloG: 0.25, talloColor: "#3f7a2a" }),
    Fr("aji_limo", "ají limo", "chile pequeño|chili pepper", "Ají limo pequeño, arrugado y rojo.", { largo: 0.055, radio: 0.007, curva: 0.08, rugoso: 0.12, semilla: 4, color: "#d4181a", rug: 0.2, perfil: [[0, 0.05], [0.3, 0.6], [0.8, 1], [1, 0.6]], tallo: 1.5, talloG: 0.3, talloColor: "#3f7a2a" }),
    Fr("yuca", "yuca", "mandioca|cassava", "Raíz de yuca larga de cáscara marrón con el corte blanco.", { largo: 0.32, radio: 0.03, curva: 0.04, rugoso: 0.08, semilla: 5, mat: "madera", color: "#6b4a2e", rug: 0.95, perfil: [[0, 0.75], [0.05, 0.9], [0.5, 1], [0.85, 0.6], [1, 0.08]], corte: "#f3eee0" }),
    Fr("camote", "camote", "batata|sweet potato", "Camote morado ahusado y nudoso.", { largo: 0.18, radio: 0.035, curva: 0.06, rugoso: 0.12, semilla: 8, escZ: 0.85, mat: "comida", color: "#8a3f4a", rug: 0.75, perfil: [[0, 0.1], [0.25, 0.85], [0.55, 1], [0.85, 0.7], [1, 0.08]] }),
    Fr("datil", "dátil", "date fruit", "Dátil marrón alargado y arrugado.", { largo: 0.04, radio: 0.011, rugoso: 0.12, semilla: 6, color: "#5a2c12", rug: 0.4, perfil: [[0, 0.3], [0.15, 0.85], [0.5, 1], [0.85, 0.85], [1, 0.3]] }),
    Fr("vainita", "vainita", "judía verde|green bean", "Vainita verde larga y delgada.", { largo: 0.13, radio: 0.0045, curva: 0.1, color: "#4f9a35", rug: 0.4, perfil: [[0, 0.1], [0.1, 0.8], [0.5, 1], [0.9, 0.8], [1, 0.1]], tallo: 1.5, talloG: 0.4, talloColor: "#6f8a3a" }),
  ]),
  ...lote("fruta_cortada", "frutas", "mesa", [
    Fr("palta_mitad", "palta partida", "media palta|avocado half", "Media palta con la pulpa verde clara y su pepa.", { radio: 0.042, alto: 1.45, pera: 0.5, rugoso: 0.05, semilla: 8, color: "#2f4a1e", corteza: "#9cbd4a", pulpa: "#d9e48a", franja: 0.9, hueso: "#6b3f22", huesoR: 0.45, huesoY: 0.38 }),
    Fr("naranja_mitad", "media naranja", "naranja partida|orange half", "Media naranja con gajos y centro blanco a la vista.", { radio: 0.04, alto: 0.95, rugoso: 0.015, color: "#f08a14", corteza: "#f8f0d8", pulpa: "#f6a12a", franja: 0.9, gajos: 5, centro: "#f8f0d8", centroR: 0.1 }),
    Fr("limon_mitad", "medio limón", "limón partido|lemon half", "Medio limón con gajos.", { radio: 0.028, alto: 1.3, puntas: 0.1, color: "#f2d43a", corteza: "#f8f2d0", pulpa: "#f3e27a", franja: 0.88, gajos: 4, centro: "#f8f2d0", centroR: 0.1 }),
    Fr("kiwi_mitad", "kiwi partido", "kiwi half", "Medio kiwi verde con anillo de semillas negras.", { radio: 0.027, alto: 1.3, rugoso: 0.03, semilla: 9, mat: "pelaje", color: "#7a5a33", corteza: "#7fae3a", pulpa: "#8fc23f", franja: 0.94, centro: "#f1f0d0", centroR: 0.25, centroAlto: 1.4, pepitas: 18, pepitasR: 0.38 }),
    Fr("papaya_mitad", "papaya partida", "papaya half", "Media papaya naranja con sus pepas negras en el centro.", { radio: 0.07, alto: 1.9, pera: 0.35, color: "#e2b13a", corteza: "#f6b04a", pulpa: "#f18a2a", franja: 0.9, centro: "#2a1b14", centroR: 0.35, centroAlto: 2.4 }),
    Fr("coco_mitad", "coco partido", "medio coco|coconut half", "Medio coco con la carne blanca y el centro hueco.", { radio: 0.07, alto: 1.05, rugoso: 0.06, semilla: 4, mat: "pelaje", color: "#6b4528", corteza: "#4a2f1a", pulpa: "#f6f3ea", franja: 0.92, centro: "#e8e4d8", centroR: 0.72 }),
    Fr("melon_mitad", "melón partido", "medio melón|melon half", "Medio melón naranja con la cavidad de pepas.", { radio: 0.08, alto: 0.95, rugoso: 0.03, semilla: 6, color: "#c9b071", corteza: "#b9d48a", pulpa: "#f39a4a", franja: 0.88, centro: "#e7c27a", centroR: 0.45 }),
    Fr("sandia_tajada", "tajada de sandía", "rodaja de sandía|watermelon slice", "Tajada triangular de sandía roja con pepas negras y cáscara verde.", { tajada: 0.5, radio: 0.16, grosor: 0.035, color: "#2c5a24", corteza: "#e9f0c8", pulpa: "#e33b3b", franja: 0.88, pepas: 9 }, "mano"),
    Fr("melon_tajada", "tajada de melón", "melon slice", "Tajada gruesa de melón anaranjado con cáscara pálida.", { tajada: 0.42, radio: 0.11, grosor: 0.03, color: "#a99a5a", corteza: "#a8c97a", pulpa: "#f3923f", franja: 0.84, tendida: true }, "mano"),
    Fr("manzana_mitad", "media manzana", "manzana partida|apple half", "Media manzana roja con la pulpa clara y las pepitas.", { radio: 0.04, alto: 0.95, hoyo: 0.13, hoyoAbajo: 0.06, huevo: 0.12, color: "#b81d24", corteza: "#f6eed0", pulpa: "#f3e8c0", franja: 0.95, pepitas: 5, pepitasR: 0.18, pepaColor: "#3a2212", cavidad: "#e3d7a8", cavidadR: 0.26 }),
  ]),
  ...lote("racimo", "frutas", "mano", [
    Fr("uvas", "racimo de uvas", "uvas|uva negra|grapes", "Racimo de uvas moradas con tallo y una hoja.", { tipo: "uvas", hoja: true }),
    Fr("uvas_verdes", "uvas verdes alargadas", "uva italia|green grapes", "Racimo largo de uvas verdes ovaladas, sin hoja.", { tipo: "uvas", color: "#a9c25a", radio: 0.0095, ovalo: 1.35, n: 44, largo: 0.21 }),
    Fr("platanos", "mano de plátanos", "racimo de plátanos|bananas|bunch of bananas", "Mano de cinco plátanos amarillos unidos por el tallo.", { tipo: "platanos" }),
    Fr("cerezas", "cerezas", "par de cerezas|cherries", "Dos cerezas rojas unidas por los tallos con una hoja.", { tipo: "cerezas" }),
    Fr("datiles_racimo", "racimo de dátiles", "dátiles|dates", "Rama de dátiles marrones colgando.", { tipo: "datiles" }),
  ]),
  ...lote("hortaliza", "frutas", "mesa", [
    Fr("lechuga", "lechuga", "lettuce", "Lechuga de hojas sueltas onduladas y abiertas.", { tipo: "lechuga" }),
    Fr("repollo", "repollo", "col|cabbage", "Repollo verde pálido apretado con hojas exteriores abiertas.", { tipo: "repollo", color: "#6fa84a", color2: "#c3df9a" }),
    Fr("brocoli", "brócoli", "broccoli", "Brócoli verde oscuro con tallo grueso y floretes.", { tipo: "brocoli" }),
    Fr("coliflor", "coliflor", "cauliflower", "Coliflor blanca rodeada de hojas verdes.", { tipo: "coliflor", radio: 0.09 }),
    Fr("apio", "apio", "celery", "Atado de tallos de apio con sus hojas.", { tipo: "apio" }),
    Fr("cebolla_china", "cebolla china", "cebollín|green onion|scallion", "Atado de cebolla china de bulbo blanco y hojas verdes.", { tipo: "cebolla_china" }, "mano"),
    Fr("culantro", "atado de culantro", "cilantro|perejil|coriander|parsley", "Atado de culantro fresco de hojas menudas.", { tipo: "culantro" }, "mano"),
  ]),
  ...lote("hongo_comestible", "frutas", "mesa", [
    Fr("champinon", "champiñón", "hongo|mushroom", "Champiñón blanco de sombrero redondo.", {}),
    Fr("hongo_portobello", "hongo portobello", "portobello", "Hongo grande de sombrero marrón ancho y plano.", { radio: 0.05, alto: 0.035, plano: 0.6, color: "#7a5a40", color2: "#e6dccb", laminas: "#3a2a22" }),
  ]),
  ...lote("vaina", "frutas", "mano", [
    Fr("arveja", "vaina de arveja abierta", "arvejas|guisantes|peas", "Vaina de arveja abierta con las arvejitas a la vista.", { abierta: true }),
    Fr("haba", "vaina de haba", "habas|broad bean", "Vaina de haba cerrada, gruesa y abultada.", { largo: 0.15, radio: 0.013, granos: 4, color: "#6faa45" }),
  ]),
  ...lote("choclo", "frutas", "mano", [
    Fr("choclo", "choclo", "mazorca|elote|corn on the cob", "Choclo peruano de granos grandes y pálidos.", {}),
    Fr("choclo_panca", "choclo con panca", "mazorca con hojas|corn with husk", "Mazorca con las pancas verdes abiertas.", { panca: "#a8c77a", largo: 0.21 }),
    Fr("maiz_morado", "maíz morado", "mazorca morada|purple corn", "Mazorca de maíz morado de granos pequeños.", { color: "#3a1240", filas: 16, granos: 24, radio: 0.024, largo: 0.17 }),
  ]),
];
export { FAMILIAS };
