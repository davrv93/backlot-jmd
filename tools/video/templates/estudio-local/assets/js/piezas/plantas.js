/* Piezas: plantas y árboles (árboles de copa, coníferas, palmeras, cactus, matas, arbustos, flores,
 * plantas en maceta, enredaderas, rocas, troncos, hongos y huertos). */
import { THREE, G, M, PI, TAU, V2, lote } from "./base.js";
import { hueco } from "./cocina.js";

// ── Ayudas (también las usa animales.js) ─────────────────────────────────
const _Y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _eu = new THREE.Euler();
/** Cilindro (radio r0 en a, r1 en c) entre dos puntos */
export function palo(b, mat, a, c, r0, r1 = r0, seg = 6) {
  const A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), d = C.clone().sub(A), L = d.length();
  if (L < 1e-5) return;
  _q.setFromUnitVectors(_Y, d.normalize());
  _eu.setFromQuaternion(_q, "XYZ");
  b.pon(mat, G.cil(r1, r0, L, seg), (A.x + C.x) / 2, (A.y + C.y) / 2, (A.z + C.z) / 2, { rx: _eu.x, ry: _eu.y, rz: _eu.z });
}
/** Elipsoide (esfera unitaria escalada) */
export function ovo(b, mat, x, y, z, rx, ry, rz, o = null, seg = 14) {
  b.pon(mat, G.esf(1, seg, Math.max(6, Math.round(seg * 0.7))), x, y, z, { ...(o || {}), s: [rx, ry, rz] });
}
/** Hoja plana unitaria a lo largo de +x (largo 1, ancho 0,3), en el plano XZ; doble cara */
export const HOJA = () => G.propia("hoja-unit", () => new THREE.ShapeGeometry(new THREE.Shape([V2(0, 0), V2(0.35, 0.15), V2(0.75, 0.1), V2(1, 0), V2(0.75, -0.1), V2(0.35, -0.15)])).rotateX(-PI / 2));
/** Brizna triangular unitaria hacia +y (ancho 1, alto 1), plano XY */
export const BRIZNA = () => G.propia("brizna-unit", () => new THREE.ShapeGeometry(new THREE.Shape([V2(-0.5, 0), V2(0.5, 0), V2(0.08, 0.9), V2(0, 1)])));
/** Hoja ancha (corazón/óvalo) unitaria a lo largo de +x */
export const HOJA_ANCHA = () => G.propia("hoja-ancha", () => new THREE.ShapeGeometry(new THREE.Shape([V2(0, 0), V2(0.15, 0.3), V2(0.5, 0.42), V2(0.85, 0.25), V2(1, 0), V2(0.85, -0.25), V2(0.5, -0.42), V2(0.15, -0.3)])).rotateX(-PI / 2));

/** Fronda (palmera, helecho): en el marco actual sale hacia +z, sube y cae; n foliolos por lado */
export function fronda(b, mat, matEje, L, n, caida = 0.5, anchoF = 0.32, subida = 0.25) {
  const P = (t) => [0, L * subida * t - caida * L * t * t, L * t];
  b.pon(matEje, G.tubo([0, 0.25, 0.5, 0.75, 1].map(P), L * 0.012, 8, 4), 0, 0, 0);
  for (let k = 1; k <= n; k++) {
    const t = k / (n + 1), ll = anchoF * L * (0.45 + 0.55 * Math.sin(PI * Math.min(1, t * 1.15)));
    const pp = P(t);
    for (const s of [-1, 1]) b.en(pp[0], pp[1], pp[2], { ry: -s * 0.55, rz: -s * (0.3 + caida * 0.4) }, () => b.pon(mat, HOJA(), 0, 0, 0, { s: [s * ll, 1, 0.5] }));
  }
}
/** Tronco torneado de r0 (base) a r1 (arriba) */
function tronco(b, mat, h, r0, r1, seg = 10, raiz = true) {
  const pts = raiz ? [[r0 * 1.5, 0], [r0 * 1.1, h * 0.05], [r0, h * 0.12], [(r0 + r1) / 2, h * 0.6], [r1, h], [0, h]] : [[r0, 0], [r1, h], [0, h]];
  b.pon(mat, G.torno([[0, 0], ...pts], seg), 0, 0, 0);
}
/** Copa de bultos alrededor de (x, y, z) con radio rc; n bultos; achatar = escala vertical */
function copa(b, mat, R, x, y, z, rc, n = 6, achatar = 0.85, ancho = 1, det = 2) {
  b.pon(mat, G.bulto(rc * 0.75, Math.floor(R() * 40), 0.28, det), x, y, z, { s: [ancho, achatar, ancho] });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.6, d = rc * (0.45 + R() * 0.15) * ancho;
    b.pon(mat, G.bulto(rc * (0.45 + R() * 0.15), Math.floor(R() * 40), 0.3, det), x + Math.cos(a) * d, y + (R() - 0.35) * rc * 0.5 * achatar, z + Math.sin(a) * d, { s: [1, achatar, 1] });
  }
}
/** Puntos (frutas, flores) sobre la superficie de una copa */
function salpicar(b, mat, R, x, y, z, rc, n, rf, achatar = 0.85, ancho = 1, seg = 8) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, e = -0.3 + R() * 1.1, c = Math.cos(e);
    b.pon(mat, G.esf(rf, seg, Math.max(4, seg - 2)), x + Math.cos(a) * c * rc * ancho * 1.05, y + Math.sin(e) * rc * achatar * 0.95, z + Math.sin(a) * c * rc * ancho * 1.05);
  }
}
/** Maceta hueca con tierra; devuelve la altura de la tierra */
export function maceta(b, tipo, r, h, color) {
  const mat = tipo === "barro" ? M("barro", color || "#b8643c") : tipo === "plastico" ? M("plastico", color || "#2f3a40") : M("ceramica", color || "#e9e4d8");
  const perfil = tipo === "cubo" ? [[r * 0.92, 0], [r, h * 0.05], [r, h]] : [[r * 0.68, 0], [r * 0.72, h * 0.04], [r * 0.92, h * 0.82], [r, h * 0.84], [r, h]];
  b.pon(mat, G.torno(hueco(perfil, Math.max(0.006, r * 0.07)), 24), 0, 0, 0);
  b.pon(M("piedra", "#4a3526"), G.cil(r * 0.9, r * 0.85, 0.01, 20), 0, h * 0.9, 0);
  return h * 0.9 + 0.005;
}

const TRONCO = "#6b4a33";
const FAMILIAS = {
  arbol(b, p, R) {
    const t = p.tipo || "redondo", H = p.alto ?? 6, mt = M("madera", p.colorTronco || TRONCO), hj = M("hoja", p.color || "#3f7a35");
    if (t === "conifera") {
      tronco(b, mt, H * 0.3, H * 0.035, H * 0.025, 8);
      const n = p.pisos ?? 5;
      for (let i = 0; i < n; i++) {
        const k = i / n, r = H * 0.22 * (1 - k * 0.75), y = H * 0.18 + k * H * 0.68;
        b.pon(hj, G.cono(r, H * 0.3 * (1 - k * 0.4), 9), 0, y + H * 0.15 * (1 - k * 0.4), 0, { ry: R() * TAU });
      }
      if (p.nieve) for (let i = 0; i < n; i++) { const k = i / n, r = H * 0.22 * (1 - k * 0.75), y = H * 0.18 + k * H * 0.68; b.pon(M("mate", "#f4f7fa", { r: 0.8 }), G.cono(r * 0.55, H * 0.14 * (1 - k * 0.4), 9), 0, y + H * 0.26 * (1 - k * 0.4), 0); }
      return;
    }
    if (t === "cipres") {
      tronco(b, mt, H * 0.12, H * 0.03, H * 0.025, 8);
      b.pon(hj, G.bulto(H * 0.13, 7, 0.18, 2), 0, H * 0.55, 0, { s: [1, 3.4, 1] });
      return;
    }
    if (t === "seco") {
      const raiz = [0, 0, 0];
      const rama = (a, dir, len, r, d) => {
        const c = [a[0] + dir.x * len, a[1] + dir.y * len, a[2] + dir.z * len];
        palo(b, mt, a, c, r, r * 0.68, 6);
        if (d === 0) return;
        const n = d > 2 ? 2 : 2 + (R() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const nd = dir.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), (R() - 0.5) * 1.3).applyAxisAngle(new THREE.Vector3(0, 0, 1), (R() - 0.5) * 1.3).normalize();
          nd.y = Math.max(0.15, nd.y);
          rama(c, nd.normalize(), len * (0.62 + R() * 0.12), r * 0.68, d - 1);
        }
      };
      rama(raiz, new THREE.Vector3(0, 1, 0), H * 0.34, H * 0.035, p.ramas ?? 4);
      return;
    }
    if (t === "palito") {
      // retoño con tutor
      palo(b, mt, [0, 0, 0], [0.01, H, 0], H * 0.012, H * 0.006, 6);
      palo(b, M("madera", "#a88a62"), [0.05, 0, 0], [0.05, H * 0.9, 0], 0.012, 0.012, 6);
      copa(b, hj, R, 0.0, H * 0.82, 0, H * 0.14, 3, 0.9, 1, 1);
      b.pon(M("piedra", "#4a3526"), G.cil(0.2, 0.25, 0.04, 12), 0, 0.02, 0);
      return;
    }
    // árboles de copa: redondo, olivo, higuera, sauce, frutal, eucalipto, florido, algarrobo
    const rc = (p.copa ?? 0.32) * H, yc = H - rc * (p.achatar ?? 0.85);
    if (p.torcido) {
      const pts = [[0, 0, 0], [H * 0.04, H * 0.12, 0.02], [-H * 0.03, H * 0.25, H * 0.03], [H * 0.02, H * 0.4, -H * 0.02], [0, yc * 0.85, 0]];
      b.pon(mt, G.tubo(pts, H * 0.06, 12, 7), 0, 0, 0);
      b.pon(mt, G.bulto(H * 0.08, 3, 0.3, 1), 0, H * 0.03, 0, { s: [1.2, 0.5, 1.2] });
    } else tronco(b, mt, yc * (p.troncoAlto ?? 0.85), H * (p.grosor ?? 0.035), H * (p.grosor ?? 0.035) * 0.65, 10);
    const nr = p.ramas ?? 3;
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * TAU + 0.4, y0 = yc * (0.55 + 0.12 * i / nr);
      palo(b, mt, [0, y0, 0], [Math.cos(a) * rc * 0.55 * (p.ancho ?? 1), yc + rc * 0.05, Math.sin(a) * rc * 0.55 * (p.ancho ?? 1)], H * 0.018, H * 0.008, 6);
    }
    copa(b, hj, R, 0, yc, 0, rc, p.bultos ?? 6, p.achatar ?? 0.85, p.ancho ?? 1, 2);
    if (p.frutos) salpicar(b, M("fruta", p.frutos), R, 0, yc, 0, rc * 0.95, p.nFrutos ?? 26, H * 0.016, p.achatar ?? 0.85, p.ancho ?? 1);
    if (p.flores) salpicar(b, M("hoja", p.flores), R, 0, yc, 0, rc * 1.0, p.nFlores ?? 60, H * 0.025, p.achatar ?? 0.85, p.ancho ?? 1, 6);
    if (p.colgante) {
      const mc = M("hoja", p.color || "#6f9a3c");
      for (let i = 0; i < p.colgante; i++) {
        const a = (i / p.colgante) * TAU + R() * 0.2, d = rc * (0.75 + R() * 0.35), l = H * (0.28 + R() * 0.2);
        b.pon(mc, G.bulto(1, 11, 0.15, 1), Math.cos(a) * d, yc - l * 0.45, Math.sin(a) * d, { s: [rc * 0.12, l * 0.55, rc * 0.12] });
      }
    }
  },

  palmera(b, p, R) {
    const H = p.alto ?? 8, mt = M("madera", p.colorTronco || "#8a6b4a"), hj = M("hoja", p.color || "#4d8a3a"), eje = M("hoja", "#7d8f43");
    let cima;
    if (p.curva) {
      const c = p.curva * H, pts = [[0, 0, 0], [c * 0.15, H * 0.3, 0], [c * 0.5, H * 0.65, 0], [c, H, 0]];
      b.pon(mt, G.tubo(pts, H * 0.022, 16, 8), 0, 0, 0);
      b.pon(mt, G.cil(H * 0.03, H * 0.04, H * 0.04, 8), 0, H * 0.02, 0);
      cima = [c, H, 0];
    } else {
      const r = p.grueso ?? H * 0.03, pts = [[0, 0], [r * 1.6, 0]];
      const n = 14;
      for (let i = 1; i <= n; i++) { const y = (H * i) / n; pts.push([r * (1.05 - 0.15 * i / n), y - H / n * 0.6], [r * (1.2 - 0.15 * i / n), y - H / n * 0.15]); }
      pts.push([0, H]);
      b.pon(mt, G.torno(pts, 9), 0, 0, 0);
      cima = [0, H, 0];
    }
    const nf = p.frondas ?? 12, L = p.largo ?? H * 0.42;
    for (let i = 0; i < nf; i++) {
      const a = (i / nf) * TAU + R() * 0.3, el = 0.2 + (i % 3) * 0.25 + R() * 0.15;
      b.en(cima[0], cima[1], cima[2], { ry: a }, () => b.en(0, 0, 0, { rx: -el }, () => fronda(b, hj, eje, L, p.foliolos ?? 9, p.caida ?? 0.55, 0.3)));
    }
    if (p.racimos) for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      for (let k = 0; k < (p.racimos === "coco" ? 3 : 1); k++) {
        if (p.racimos === "coco") b.pon(M("fruta", "#5b4a2a", { r: 0.7 }), G.esf(H * 0.022, 10, 8), cima[0] + Math.cos(a + k * 0.5) * H * 0.035, cima[1] - H * 0.03 - k * 0.02, cima[2] + Math.sin(a + k * 0.5) * H * 0.035);
        else b.pon(M("fruta", "#c26a1f", { r: 0.6 }), G.bulto(H * 0.03, 9, 0.35, 1), cima[0] + Math.cos(a) * H * 0.035, cima[1] - H * 0.06, cima[2] + Math.sin(a) * H * 0.035, { s: [1, 1.6, 1] });
      }
    }
  },

  cactus(b, p, R) {
    const t = p.tipo || "saguaro", H = p.alto ?? 3, v = M("mate", p.color || "#4c7a3d", { r: 0.7 });
    const columna = (x, y, z, h, r, nr = 8) => {
      b.pon(v, G.torno([[0, 0], [r * 0.95, 0], [r, h * 0.6], [r * 0.85, h - r * 0.4], [r * 0.4, h - r * 0.05], [0, h]], 12), x, y, z);
      for (let i = 0; i < nr; i++) {
        const a = (i / nr) * TAU;
        b.pon(v, G.torno([[0, 0], [r * 0.3, r * 0.2], [r * 0.32, h * 0.6], [r * 0.25, h - r * 0.45], [0, h - r * 0.1]], 5), x + Math.cos(a) * r * 0.72, y, z + Math.sin(a) * r * 0.72);
      }
    };
    if (t === "saguaro") {
      const r = H * 0.075;
      columna(0, 0, 0, H, r);
      const brazos = p.brazos ?? 2;
      for (let i = 0; i < brazos; i++) {
        const s = i % 2 ? -1 : 1, y0 = H * (0.38 + i * 0.12), sale = H * 0.18, h = H * (0.32 - i * 0.04);
        b.pon(v, G.tubo([[0, y0, 0], [s * sale * 0.7, y0 + 0.02, 0], [s * sale, y0 + sale * 0.4, 0], [s * sale, y0 + sale * 0.8, 0]], r * 0.62, 10, 8), 0, 0, 0);
        columna(s * sale, y0 + sale * 0.7, 0, h, r * 0.62, 6);
      }
    } else if (t === "barril") {
      const r = H * 0.5, n = 12;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU; ovo(b, v, Math.cos(a) * r * 0.55, H * 0.45, Math.sin(a) * r * 0.55, r * 0.3, H * 0.47, r * 0.3, { ry: -a }, 10); }
      ovo(b, v, 0, H * 0.48, 0, r * 0.7, H * 0.48, r * 0.7, null, 12);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.pon(M("hoja", p.flor || "#e5487a"), G.esf(r * 0.12, 8, 6), Math.cos(a) * r * 0.25, H * 0.95, Math.sin(a) * r * 0.25, { s: [1, 0.6, 1] }); }
    } else if (t === "columnas") {
      const n = p.n ?? 5;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = i === 0 ? 0 : H * 0.09; columna(Math.cos(a) * d, 0, Math.sin(a) * d, H * (i === 0 ? 1 : 0.55 + R() * 0.35), H * 0.05, 7); }
    } else if (t === "nopal") {
      const pad = (x, y, z, s, rz, ry) => ovo(b, v, x, y, z, H * 0.16 * s, H * 0.22 * s, H * 0.035 * s, { rz, ry }, 12);
      pad(0, H * 0.22, 0, 1, 0, 0);
      pad(-H * 0.12, H * 0.56, 0.02, 0.85, 0.5, 0.3);
      pad(H * 0.14, H * 0.58, -0.02, 0.85, -0.45, -0.2);
      pad(H * 0.02, H * 0.8, 0.04, 0.7, 0.1, 0.8);
      for (const [x, y] of [[-H * 0.2, H * 0.74], [H * 0.22, H * 0.76], [0, H * 0.96], [H * 0.06, H * 0.97]]) ovo(b, M("fruta", "#c2304a"), x, y, 0.02, H * 0.03, H * 0.045, H * 0.03, null, 8);
    } else if (t === "agave") {
      const capas = [[10, 1, 0.25], [8, 0.8, 0.6], [6, 0.6, 1.0]];
      capas.forEach(([n, k, el], c) => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + c * 0.35;
          b.en(0, H * 0.05, 0, { ry: a }, () => b.en(0, 0, 0, { rx: -el }, () => b.pon(M("mate", p.color || "#6f9a8a", { r: 0.6 }), G.cono(H * 0.09 * k, H * 0.95 * k, 4), 0, 0, H * 0.45 * k, { rx: PI / 2, s: [1, 1, 0.3] })));
        }
      });
    }
  },

  // Matas: bambú, plátano, maíz, juncos, papiro, helecho, hierba, trigo
  mata(b, p, R) {
    const t = p.tipo, H = p.alto ?? 1, hj = M("hoja", p.color || "#4a8a3a");
    if (t === "bambu") {
      const n = p.n ?? 7, cana = M("madera_pulida", "#9fae55"), nudo = M("madera", "#7b8a3a");
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, d = 0.06 + (i % 3) * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H * (0.7 + R() * 0.3), inc = (R() - 0.5) * 0.12;
        b.en(x, 0, z, { rz: inc, rx: (R() - 0.5) * 0.1 }, () => {
          b.pon(cana, G.cil(0.025, 0.03, h, 8), 0, h / 2, 0);
          for (let k = 1; k < 8; k++) b.pon(nudo, G.cil(0.033, 0.033, 0.015, 8), 0, (h * k) / 8, 0);
          for (let k = 0; k < 9; k++) { const y = h * (0.45 + 0.55 * (k / 9)), a2 = k * 2.1; b.en(0, y, 0, { ry: a2, rz: -0.5 }, () => b.pon(hj, HOJA(), 0, 0, 0, { s: [0.28, 1, 0.12] })); }
        });
      }
      return;
    }
    if (t === "platano") {
      b.pon(M("mate", "#7a8a4a", { r: 0.7 }), G.torno([[0, 0], [0.16, 0], [0.13, H * 0.3], [0.1, H * 0.6], [0, H * 0.62]], 10), 0, 0, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + R() * 0.3, el = 0.25 + (i % 3) * 0.2;
        b.en(0, H * 0.58, 0, { ry: a }, () => b.en(0, 0, 0, { rx: -el }, () => {
          palo(b, M("hoja", "#6e8f3a"), [0, 0, 0], [0, 0.15, 0.45], 0.02, 0.015, 5);
          b.en(0, 0.15, 0.45, { rx: -0.2 + (i % 2) * 0.35 }, () => b.pon(hj, HOJA_ANCHA(), 0, 0, 0, { ry: -PI / 2, s: [H * 0.62, 1, H * 0.2] }));
        }));
      }
      const racimo = M("fruta", "#b7c13a");
      b.en(0.15, H * 0.5, 0.1, { rz: -0.5 }, () => {
        for (let k = 0; k < 5; k++) for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU; palo(b, racimo, [Math.cos(a) * 0.04, -k * 0.07, Math.sin(a) * 0.04], [Math.cos(a) * 0.12, -k * 0.07 + 0.08, Math.sin(a) * 0.12], 0.018, 0.012, 5); }
        b.pon(M("fruta", "#6a2440"), G.cono(0.05, 0.14, 8), 0, -0.45, 0, { rx: PI });
      });
      return;
    }
    if (t === "maiz") {
      const n = p.n ?? 1;
      for (let m = 0; m < n; m++) {
        const ox = n > 1 ? ((m % 3) - 1) * 0.45 : 0, oz = n > 1 ? (Math.floor(m / 3) - 0.5) * 0.6 : 0;
        b.en(ox, 0, oz, { ry: R() * TAU }, () => {
          palo(b, M("mate", "#7f9a45", { r: 0.6 }), [0, 0, 0], [0, H, 0], 0.02, 0.01, 6);
          for (let k = 0; k < 7; k++) b.en(0, H * (0.15 + k * 0.1), 0, { ry: k * 2.6, rz: -0.6 + k * 0.03 }, () => b.pon(hj, HOJA(), 0, 0, 0, { s: [H * 0.42, 1, 0.4] }));
          b.pon(M("mate", "#c6a95a"), G.cono(0.04, 0.22, 6), 0, H + 0.08, 0);
          b.en(0.03, H * 0.5, 0, { rz: -0.35 }, () => { ovo(b, M("hoja", "#9db45a"), 0, 0.09, 0, 0.032, 0.11, 0.032, null, 8); b.pon(M("mate", "#c98f4a"), G.cono(0.012, 0.06, 5), 0, 0.22, 0); });
        });
      }
      return;
    }
    if (t === "juncos" || t === "totora") {
      const n = p.n ?? 26, cafe = M("mate", "#6b4a2b", { r: 0.8 });
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, d = Math.sqrt(R()) * (p.radio ?? 0.35), h = H * (0.6 + R() * 0.4), x = Math.cos(a) * d, z = Math.sin(a) * d, tx = x + (R() - 0.5) * 0.15, tz = z + (R() - 0.5) * 0.15;
        palo(b, hj, [x, 0, z], [tx, h, tz], 0.008, 0.004, 4);
        if (t === "juncos" && i % 4 === 0) palo(b, cafe, [x + (tx - x) * 0.8, h * 0.8, z + (tz - z) * 0.8], [x + (tx - x) * 0.92, h * 0.92, z + (tz - z) * 0.92], 0.018, 0.018, 6);
      }
      return;
    }
    if (t === "papiro") {
      const n = p.n ?? 9;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, d = Math.sqrt(R()) * 0.3, h = H * (0.65 + R() * 0.35), x = Math.cos(a) * d, z = Math.sin(a) * d, tx = x * 1.6, tz = z * 1.6;
        palo(b, hj, [x, 0, z], [tx, h, tz], 0.012, 0.006, 3);
        for (let k = 0; k < 14; k++) { const a2 = (k / 14) * TAU, e = 0.3 + (k % 3) * 0.25; palo(b, M("hoja", "#8db04a"), [tx, h, tz], [tx + Math.cos(a2) * Math.cos(e) * 0.2, h + Math.sin(e) * 0.12, tz + Math.sin(a2) * Math.cos(e) * 0.2], 0.004, 0.002, 3); }
      }
      return;
    }
    if (t === "helecho") {
      const n = p.n ?? 11;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + R() * 0.3;
        b.en(0, 0.02, 0, { ry: a }, () => b.en(0, 0, 0, { rx: -(0.6 + (i % 3) * 0.25) }, () => fronda(b, hj, M("hoja", "#3a6a2a"), H * 1.1, 12, 0.7, 0.22, 0.55)));
      }
      return;
    }
    if (t === "hierba") {
      const n = p.n ?? 34, r = p.radio ?? 0.12;
      for (let i = 0; i < n; i++) {
        const a = R() * TAU, d = Math.sqrt(R()) * r;
        b.pon(i % 3 ? hj : M("hoja", p.color2 || "#7aa04a"), BRIZNA(), Math.cos(a) * d, 0, Math.sin(a) * d, { ry: R() * PI, rx: (R() - 0.5) * 0.7, rz: (R() - 0.5) * 0.7, s: [0.025, H * (0.6 + R() * 0.4), 1] });
      }
      return;
    }
    if (t === "trigo" || t === "gavilla") {
      const n = p.n ?? 40, dorado = M("mate", "#d8b25a", { r: 0.75 }), espiga = M("comida", "#c99a3e");
      for (let i = 0; i < n; i++) {
        let base, tip;
        if (t === "gavilla") {
          const a = R() * TAU, d = Math.sqrt(R());
          base = [Math.cos(a) * d * 0.16, 0, Math.sin(a) * d * 0.16];
          tip = [Math.cos(a) * d * 0.22, H * (0.92 + R() * 0.08), Math.sin(a) * d * 0.22];
        } else {
          const a = R() * TAU, d = Math.sqrt(R()) * (p.radio ?? 0.5);
          base = [Math.cos(a) * d, 0, Math.sin(a) * d];
          tip = [base[0] + (R() - 0.5) * 0.08, H * (0.8 + R() * 0.2), base[2] + (R() - 0.5) * 0.08];
        }
        palo(b, dorado, base, tip, 0.004, 0.003, 3);
        ovo(b, espiga, tip[0], tip[1] + 0.04, tip[2], 0.012, 0.05, 0.012, { rz: (R() - 0.5) * 0.4 }, 6);
      }
      if (t === "gavilla") b.pon(M("mate", "#a8803e"), G.toro(0.13, 0.015, 5, 16), 0, H * 0.45, 0, { rx: PI / 2 });
      return;
    }
  },

  arbusto(b, p, R) {
    const t = p.tipo || "redondo", H = p.alto ?? 0.9, W = p.ancho ?? 1.0, hj = M("hoja", p.color || "#3d7334");
    if (t === "seto") {
      const L = p.largo ?? 2, n = Math.ceil(L / 0.45);
      b.pon(hj, G.caja(L - 0.1, H * 0.8, W * 0.8, 0.1), 0, H * 0.42, 0);
      for (let i = 0; i < n; i++) for (const sy of [0.45, 0.82]) for (const sz of [-1, 1]) b.pon(hj, G.bulto(0.24, (i * 7 + (sy > 0.5 ? 3 : 0) + (sz > 0 ? 1 : 0)) % 40, 0.3, 1), -L / 2 + 0.2 + (i * (L - 0.4)) / Math.max(1, n - 1), H * sy, sz * W * 0.3, { s: [1.1, H * 1.1, W * 1.1] });
      return;
    }
    if (p.tallos) for (let i = 0; i < 3; i++) palo(b, M("madera", TRONCO), [0, 0, 0], [(i - 1) * W * 0.2, H * 0.4, (R() - 0.5) * W * 0.2], 0.02, 0.012, 5);
    copa(b, hj, R, 0, H * 0.5, 0, W * 0.5, p.bultos ?? 5, H / W, 1, 2);
    if (p.flores) salpicar(b, M("hoja", p.flores), R, 0, H * 0.5, 0, W * 0.5, p.nFlores ?? 50, p.rFlor ?? 0.035, H / W, 1, 6);
    if (p.bayas) salpicar(b, M("fruta", p.bayas), R, 0, H * 0.5, 0, W * 0.5, 30, 0.02, H / W);
  },

  flor(b, p, R) {
    const t = p.tipo || "margarita", H = p.alto ?? 0.4, c = p.color || "#ffffff", tallo = M("hoja", "#3f7a35");
    const una = (x, z, h, inc, giro) => b.en(x, 0, z, { ry: giro }, () => {
      const top = [Math.sin(inc) * h * 0.35, h, 0];
      b.pon(tallo, G.tubo([[0, 0, 0], [top[0] * 0.3, h * 0.5, 0], top], Math.max(0.003, h * 0.012), 8, 4), 0, 0, 0);
      for (let k = 0; k < (p.hojas ?? 2); k++) b.en(0, h * (0.2 + k * 0.2), 0, { ry: k * PI + 0.3, rz: -0.6 }, () => b.pon(tallo, t === "girasol" ? HOJA_ANCHA() : HOJA(), 0, 0, 0, { s: [h * (t === "girasol" ? 0.22 : 0.4), 1, t === "girasol" ? h * 0.2 : h * 0.12] }));
      b.en(top[0], top[1], top[2], { rz: -inc * 0.5 }, () => cabeza(h));
    });
    const cabeza = (h) => {
      const pet = M("hoja", c);
      if (t === "margarita" || t === "girasol") {
        const r = t === "girasol" ? h * 0.09 : h * 0.05, n = t === "girasol" ? 22 : 14;
        b.en(0, 0, 0, { rx: t === "girasol" ? PI / 2.4 : 0.2 }, () => {
          b.pon(M("comida", t === "girasol" ? "#4a2e17" : "#f0c020"), G.cil(r, r * 0.9, r * 0.35, 18), 0, 0, 0);
          for (let i = 0; i < n; i++) b.en(0, r * 0.1, 0, { ry: (i / n) * TAU, rz: 0.12 }, () => b.pon(pet, HOJA(), r * 0.8, 0, 0, { s: [r * 1.4, 1, r * 1.2] }));
        });
      } else if (t === "tulipan") {
        const r = h * 0.07;
        for (let i = 0; i < 6; i++) b.en(0, 0, 0, { ry: (i / 6) * TAU }, () => ovo(b, pet, r * 0.35, r * 1.05, 0, r * 0.45, r * 1.1, r * 0.75, { rz: 0.12 }, 8));
      } else if (t === "rosa") {
        const r = h * 0.07;
        ovo(b, pet, 0, r * 0.9, 0, r * 0.55, r * 0.8, r * 0.55, null, 8);
        for (let i = 0; i < 7; i++) b.en(0, 0, 0, { ry: (i / 7) * TAU }, () => ovo(b, pet, r * 0.55, r * 0.75, 0, r * 0.25, r * 0.75, r * 0.6, { rz: 0.45 }, 7));
        for (let i = 0; i < 5; i++) b.en(0, 0, 0, { ry: (i / 5) * TAU + 0.3 }, () => b.pon(tallo, HOJA(), 0, r * 0.2, 0, { rz: 0.5, s: [r * 1.2, 1, r * 0.8] }));
      } else if (t === "lirio") {
        const r = h * 0.13;
        b.en(0, 0, 0, { rx: 0.5 }, () => {
          b.pon(pet, G.torno([[0.002, 0], [r * 0.25, r * 0.6], [r * 0.6, r * 1.6], [r * 1.0, r * 2.2]], 14), 0, 0, 0);
          b.pon(M("comida", "#f0c020"), G.cil(r * 0.12, r * 0.12, r * 1.3, 6), 0, r * 0.8, 0);
        });
      } else if (t === "cantuta") {
        // flores tubulares que cuelgan en racimo
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU, l = h * 0.16;
          b.en(Math.cos(a) * h * 0.04, 0, Math.sin(a) * h * 0.04, { rx: PI - 0.4 * Math.sin(a), rz: 0.4 * Math.cos(a) }, () => {
            b.pon(pet, G.torno([[0.002, 0], [l * 0.12, l * 0.15], [l * 0.14, l * 0.7], [l * 0.3, l]], 10), 0, 0, 0);
            b.pon(M("hoja", p.color2 || "#f2c230"), G.toro(l * 0.29, l * 0.04, 4, 12), 0, l, 0, { rx: PI / 2 });
          });
        }
      }
    };
    const n = p.n ?? 1;
    if (n === 1) una(0, 0, H, p.inclina ?? 0.15, 0);
    else for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + R() * 0.5, d = p.ramo ? 0.02 : (p.radio ?? 0.25) * Math.sqrt((i + 0.5) / n);
      una(Math.cos(a) * d, Math.sin(a) * d, H * (0.75 + R() * 0.25), p.ramo ? 0.35 : 0.1 + R() * 0.2, a);
    }
    if (p.ramo) {
      b.pon(M("papel", p.papel || "#f0e6d2", { doble: true }), G.cil(0.09, 0.02, H * 0.45, 12, true), 0, H * 0.25, 0);
      b.pon(M("tela", "#c23a4a"), G.toro(0.045, 0.008, 6, 14), 0, H * 0.2, 0, { rx: PI / 2 });
      b.agarre = { pos: [0, H * 0.2, 0], eje: [0, 1, 0] };
    }
  },

  planta_maceta(b, p, R) {
    const t = p.tipo, r = p.radio ?? 0.14, h = p.altoMaceta ?? r * 1.3, H = p.alto ?? 0.6, hj = M("hoja", p.color || "#3f7a35");
    if (p.colgante) {
      // maceta colgante con cadenas y ramas que caen
      const y0 = 0.6;
      b.en(0, y0, 0, null, () => {
        const yt = maceta(b, "barro", r, h, p.colorMaceta);
        for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; palo(b, M("metal", "#555"), [Math.cos(a) * r, h, Math.sin(a) * r], [0, h + 0.5, 0], 0.003, 0.003, 4); }
        b.pon(M("metal", "#555"), G.toro(0.025, 0.004, 4, 12), 0, h + 0.52, 0);
        copa(b, hj, R, 0, yt + 0.04, 0, r * 0.9, 4, 0.6, 1, 1);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, l = 0.25 + R() * 0.3; b.pon(hj, G.bulto(1, 3 + i, 0.2, 1), Math.cos(a) * r * 1.05, yt - l * 0.4, Math.sin(a) * r * 1.05, { s: [0.035, l * 0.5, 0.035] }); }
      });
      return;
    }
    const yt = maceta(b, p.maceta || "barro", r, h, p.colorMaceta);
    if (t === "ficus") {
      palo(b, M("madera", TRONCO), [0, yt, 0], [0.01, yt + H * 0.55, 0], r * 0.08, r * 0.05, 6);
      copa(b, hj, R, 0, yt + H * 0.72, 0, H * 0.28, 5, 0.9, 1, 1);
    } else if (t === "bonsai") {
      b.pon(M("madera", "#5a3c26"), G.tubo([[0, yt, 0], [r * 0.3, yt + H * 0.2, 0], [-r * 0.2, yt + H * 0.45, 0], [r * 0.5, yt + H * 0.6, 0]], r * 0.1, 10, 6), 0, 0, 0);
      for (const [x, y, s] of [[r * 0.6, H * 0.68, 1], [-r * 0.6, H * 0.5, 0.8], [r * 1.0, H * 0.4, 0.7]]) b.pon(hj, G.bulto(H * 0.14 * s, 9, 0.3, 1), x, yt + y, 0, { s: [1.3, 0.55, 1.2] });
    } else if (t === "sansevieria") {
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, d = r * 0.4 * (i % 2), hh = H * (0.6 + R() * 0.4); b.pon(M("hoja", i % 2 ? "#3c6a3a" : "#5a8a46"), G.cono(r * 0.14, hh, 4), Math.cos(a) * d, yt + hh / 2, Math.sin(a) * d, { ry: a, rz: (R() - 0.5) * 0.25, s: [1, 1, 0.25] }); }
    } else if (t === "monstera") {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + R() * 0.3, hh = H * (0.5 + R() * 0.4);
        b.en(0, yt, 0, { ry: a }, () => {
          palo(b, hj, [0, 0, 0], [0, hh, hh * 0.35], 0.006, 0.005, 4);
          b.en(0, hh, hh * 0.35, { rx: 0.35 }, () => b.pon(hj, HOJA_ANCHA(), 0, 0, 0, { ry: -PI / 2, s: [H * 0.45, 1, H * 0.42] }));
        });
      }
    } else if (t === "helecho") {
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; b.en(0, yt, 0, { ry: a }, () => b.en(0, 0, 0, { rx: -0.9 }, () => fronda(b, hj, M("hoja", "#3a6a2a"), H * 0.9, 10, 0.9, 0.22, 0.6))); }
    } else if (t === "cactus") {
      const v = M("mate", "#4f7f3d", { r: 0.7 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ovo(b, v, Math.cos(a) * r * 0.28, yt + H * 0.42, Math.sin(a) * r * 0.28, r * 0.2, H * 0.45, r * 0.2, { ry: -a }, 8); }
      ovo(b, v, r * 0.45, yt + H * 0.4, 0, r * 0.15, H * 0.2, r * 0.15, { rz: -0.5 }, 8);
    } else if (t === "suculenta") {
      for (let c = 0; c < 3; c++) for (let i = 0; i < 8 - c * 2; i++) {
        const a = (i / (8 - c * 2)) * TAU + c * 0.4;
        b.en(0, yt + 0.01, 0, { ry: a }, () => ovo(b, M("hoja", p.color || "#7aa58a"), 0, 0.012 + c * 0.012, r * (0.5 - c * 0.15), r * 0.14, r * 0.07, r * 0.28, { rx: -0.5 - c * 0.3 }, 8));
      }
    } else if (t === "flores") {
      copa(b, hj, R, 0, yt + H * 0.35, 0, H * 0.4, 4, 0.75, 1, 1);
      salpicar(b, M("hoja", p.flores || "#d6304a"), R, 0, yt + H * 0.35, 0, H * 0.4, 18, H * 0.06, 0.75, 1, 6);
    } else if (t === "orquidea") {
      for (let i = 0; i < 4; i++) b.en(0, yt + 0.01, 0, { ry: i * 1.6, rz: -1.2 }, () => b.pon(hj, HOJA_ANCHA(), 0, 0, 0, { s: [r * 1.4, 1, r * 0.9] }));
      b.pon(M("madera", "#7a5a3a"), G.tubo([[0, yt, 0], [0.01, yt + H * 0.7, 0], [r * 0.6, yt + H * 0.95, 0], [r * 1.1, yt + H * 0.85, 0]], 0.004, 12, 4), 0, 0, 0);
      for (let i = 0; i < 5; i++) { const k = i / 5; b.en(r * (0.1 + k), yt + H * (0.82 + Math.sin(k * PI) * 0.1), 0.02, { rx: PI / 2 }, () => { for (let j = 0; j < 5; j++) b.en(0, 0, 0, { ry: (j / 5) * TAU }, () => b.pon(M("hoja", p.flores || "#e8c8e8"), HOJA_ANCHA(), 0, 0, 0, { s: [0.035, 1, 0.03] })); }); }
    }
  },

  enredadera(b, p, R) {
    const W = p.ancho ?? 1.2, H = p.alto ?? 1.8, mad = M("madera", p.colorMadera || "#8a6a4a"), hj = M("hoja", p.color || "#3f7a35");
    if (p.parra) {
      // pérgola con parra y racimos de uvas
      const D = W;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.09, H, 0.09), sx * W / 2, H / 2, sz * D / 2);
      for (const sz of [-1, 1]) b.pon(mad, G.caja(W + 0.3, 0.1, 0.08), 0, H, sz * D / 2);
      for (let i = 0; i < 6; i++) b.pon(mad, G.caja(0.06, 0.06, D + 0.3), -W / 2 + (i * W) / 5, H + 0.08, 0);
      for (let i = 0; i < 10; i++) b.pon(hj, G.bulto(0.32, i * 3, 0.35, 1), -W / 2 + R() * W, H + 0.15, -D / 2 + R() * D, { s: [1.1, 0.45, 1.1] });
      palo(b, M("madera", "#5a3c26"), [W / 2, 0, D / 2 + 0.08], [W / 2, H, D / 2 + 0.08], 0.03, 0.02, 6);
      for (let i = 0; i < 5; i++) {
        const x = -W / 2 + 0.2 + R() * (W - 0.4), z = -D / 2 + 0.2 + R() * (D - 0.4);
        for (let k = 0; k < 12; k++) { const yy = H - 0.05 - (k > 6 ? 0.12 : k > 2 ? 0.06 : 0) - (k > 9 ? 0.06 : 0), a = k * 2.4, d = 0.03 * (1 - yy / H * 0); b.pon(M("fruta", p.uvas || "#4a2a5a"), G.esf(0.018, 8, 6), x + Math.cos(a) * d * (k > 6 ? 0.6 : 1), yy, z + Math.sin(a) * d * (k > 6 ? 0.6 : 1)); }
      }
      return;
    }
    // enrejado de listones con enredadera y flores
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.05, H, 0.05), sx * W / 2, H / 2, 0);
    for (let i = 0; i < 7; i++) b.pon(mad, G.caja(W, 0.025, 0.02), 0, 0.2 + (i * (H - 0.3)) / 6, 0.01);
    for (let i = 0; i < 6; i++) b.pon(mad, G.caja(0.025, H - 0.1, 0.02), -W / 2 + ((i + 0.5) * W) / 6, H / 2, -0.01);
    for (let i = 0; i < 16; i++) b.pon(hj, G.bulto(0.15 + R() * 0.08, i, 0.35, 1), (R() - 0.5) * W * 0.9, 0.2 + R() * (H - 0.2) * 0.95, 0.05, { s: [1, 1, 0.45] });
    if (p.flores) salpicar(b, M("hoja", p.flores), R, 0, H * 0.55, 0.06, W * 0.45, 30, 0.03, (H / W) * 0.9, 1, 6);
  },

  roca(b, p, R) {
    const t = p.tipo || "roca", r = p.radio ?? 0.4, mt = M("piedra", p.color || "#8a8580");
    if (t === "pila" || t === "cantos") {
      const n = p.n ?? 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU * 1.7, d = (i / n) * r * 0.8, rr = r * (0.22 + R() * 0.15);
        if (t === "cantos") ovo(b, M("piedra", ["#9a948c", "#7f7a72", "#b2aba0", "#6f6a64"][i % 4]), Math.cos(a) * d, rr * 0.45, Math.sin(a) * d, rr, rr * 0.5, rr * 0.75, { ry: R() * PI }, 12);
        else b.pon(mt, G.bulto(rr, i + 3, 0.3, 1, true), Math.cos(a) * d, rr * 0.35 + (i > n * 0.7 ? rr * 0.6 : 0), Math.sin(a) * d);
      }
      return;
    }
    b.pon(mt, G.bulto(r, p.semillaRoca ?? 11, p.rugo ?? 0.3, 2, true), 0, r * 0.25, 0, { s: p.forma || [1.2, 0.8, 1] });
    if (p.musgo) b.pon(M("hoja", "#5a7a3a"), G.bulto(r * 0.6, 4, 0.3, 1, true), r * 0.1, r * 0.75, 0, { s: [1.2, 0.35, 1] });
  },

  tronco_arbol(b, p, R) {
    const t = p.tipo || "caido", r = p.radio ?? 0.18, L = p.largo ?? 1.6, cor = M("madera", p.color || "#6b4a33"), cara = M("madera", "#c9a47a", { r: 0.8 });
    if (t === "caido") {
      b.pon(cor, G.cil(r, r * 1.05, L, 12), 0, r, 0, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(cara, G.cil(r * 0.96, r * 0.96, 0.01, 12), sx * L / 2, r, 0, { rz: PI / 2 });
      palo(b, cor, [L * 0.1, r * 1.6, 0], [L * 0.25, r * 2.6, r * 0.3], r * 0.2, r * 0.12, 5);
      return;
    }
    if (t === "toco") {
      const h = p.alto ?? 0.45;
      b.pon(cor, G.torno([[0, 0], [r * 1.5, 0], [r * 1.1, h * 0.15], [r, h * 0.5], [r, h], [0, h]], 12), 0, 0, 0);
      b.pon(cara, G.cil(r * 0.94, r * 0.94, 0.01, 12), 0, h, 0);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; palo(b, cor, [Math.cos(a) * r * 0.8, h * 0.12, Math.sin(a) * r * 0.8], [Math.cos(a) * r * 2.2, 0, Math.sin(a) * r * 2.2], r * 0.28, r * 0.1, 5); }
      b.superficie = { y: h, ancho: r * 1.8, fondo: r * 1.8 };
      return;
    }
    if (t === "lena") {
      const rows = [5, 4, 3, 2];
      rows.forEach((n, fila) => { for (let i = 0; i < n; i++) { const rr = r * (0.85 + R() * 0.25), x = (i - (n - 1) / 2) * r * 2.05; b.pon(cor, G.cil(rr, rr, L, 9), x, r + fila * r * 1.75, (R() - 0.5) * 0.06, { rx: PI / 2 }); for (const sz of [-1, 1]) b.pon(cara, G.cil(rr * 0.95, rr * 0.95, 0.008, 9), x, r + fila * r * 1.75, sz * L / 2, { rx: PI / 2 }); } });
      return;
    }
    if (t === "rama") {
      palo(b, cor, [-L / 2, r, 0], [L / 2, r * 0.6, 0.05], r, r * 0.4, 6);
      palo(b, cor, [-L * 0.1, r * 0.9, 0], [L * 0.15, r * 0.9 + L * 0.12, L * 0.18], r * 0.4, r * 0.15, 5);
      palo(b, cor, [L * 0.15, r * 0.75, 0], [L * 0.32, r * 0.75 - 0.0, -L * 0.2], r * 0.35, r * 0.12, 5);
      b.agarre = { pos: [-L * 0.35, r, 0], eje: [1, 0, 0] };
    }
  },

  hongo_silvestre(b, p, R) {
    const n = p.n ?? 1, H = p.alto ?? 0.12, sombrero = M(p.mat || "mate", p.color || "#a8784a", { r: 0.6 }), pie = M("mate", "#efe8d8", { r: 0.8 });
    for (let i = 0; i < n; i++) {
      const a = i * 2.3, d = i === 0 ? 0 : H * 0.6 * (1 + i * 0.15), h = H * (i === 0 ? 1 : 0.55 + R() * 0.35);
      b.en(Math.cos(a) * d, 0, Math.sin(a) * d, { rz: (R() - 0.5) * 0.25 }, () => {
        b.pon(pie, G.torno([[0, 0], [h * 0.18, 0], [h * 0.13, h * 0.5], [h * 0.12, h * 0.85], [0, h * 0.85]], 10), 0, 0, 0);
        b.pon(sombrero, G.torno([[0, 0], [h * (p.ancho ?? 0.45), 0], [h * (p.ancho ?? 0.45) * 0.95, h * 0.12], [h * 0.3, h * 0.32], [0, h * 0.36]], 16), 0, h * 0.78, 0);
        if (p.puntos) for (let k = 0; k < 7; k++) { const a2 = (k / 7) * TAU, rr = h * 0.25; b.pon(pie, G.esf(h * 0.04, 6, 4), Math.cos(a2) * rr, h * 0.78 + h * 0.2, Math.sin(a2) * rr, { s: [1, 0.4, 1] }); }
      });
    }
  },

  huerto(b, p, R) {
    const W = p.ancho ?? 1.2, L = p.largo ?? 2.4, mad = M("madera", "#8a6440"), tierra = M("piedra", "#4a3424");
    for (const sz of [-1, 1]) b.pon(mad, G.caja(W, 0.22, 0.04), 0, 0.11, sz * L / 2);
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.04, 0.22, L), sx * W / 2, 0.11, 0);
    b.pon(tierra, G.caja(W - 0.04, 0.18, L - 0.04), 0, 0.09, 0);
    const filas = p.filas || ["lechuga", "zanahoria", "lechuga"];
    filas.forEach((cul, f) => {
      const x = -W / 2 + ((f + 0.5) * W) / filas.length;
      for (let i = 0; i < 6; i++) {
        const z = -L / 2 + 0.2 + (i * (L - 0.4)) / 5;
        if (cul === "lechuga") b.pon(M("hoja", "#7ab84a"), G.bulto(0.11, (i + f * 6) % 40, 0.35, 1), x, 0.22, z, { s: [1, 0.6, 1] });
        else if (cul === "zanahoria") for (let k = 0; k < 6; k++) b.pon(M("hoja", "#4f8f3a"), BRIZNA(), x, 0.18, z, { ry: k * 1.05, rx: 0.3, s: [0.05, 0.18, 1] });
        else if (cul === "tomate") {
          palo(b, M("madera", "#a88a62"), [x, 0.18, z], [x, 0.85, z], 0.008, 0.008, 4);
          b.pon(M("hoja", "#3f7a35"), G.bulto(0.15, i + 5, 0.35, 1), x, 0.5, z, { s: [0.8, 1.6, 0.8] });
          for (let k = 0; k < 4; k++) b.pon(M("fruta", "#d23a2a"), G.esf(0.03, 8, 6), x + Math.cos(k * 1.6) * 0.1, 0.38 + k * 0.08, z + Math.sin(k * 1.6) * 0.1);
        }
      }
    });
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("arbol", "plantas", "suelo", [
    ["arbol", "árbol frondoso", L("árbol|roble|árbol de copa|tree|oak"), "Árbol de copa redonda y frondosa con tronco grueso.", { tipo: "redondo", alto: 7 }],
    ["pino", "pino", L("conífera|abeto|pine|pine tree|fir"), "Pino en forma de cono con pisos de ramas verde oscuro.", { tipo: "conifera", alto: 8, color: "#2f5f36" }],
    ["pino_nevado", "pino nevado", L("abeto con nieve|snowy pine"), "Pino con nieve sobre cada piso de ramas.", { tipo: "conifera", alto: 6, color: "#2a5232", nieve: true, pisos: 4 }],
    ["cipres", "ciprés", L("cipres|cypress"), "Ciprés alto y angosto en forma de llama.", { tipo: "cipres", alto: 9, color: "#2f5a34" }],
    ["olivo", "olivo", L("árbol de olivas|olive tree"), "Olivo de tronco retorcido y copa ancha gris verdosa.", { alto: 4.5, torcido: true, color: "#7d9365", copa: 0.4, achatar: 0.6, ancho: 1.3, frutos: "#3c3a2a", nFrutos: 20 }],
    ["higuera", "higuera", L("árbol de higos|fig tree"), "Higuera baja de copa ancha con higos morados.", { alto: 4, copa: 0.42, achatar: 0.7, ancho: 1.4, ramas: 5, grosor: 0.045, color: "#4c8a3a", frutos: "#5a2a4a", nFrutos: 18 }],
    ["sauce", "sauce llorón", L("sauce|willow"), "Sauce llorón con ramas largas que cuelgan hasta abajo.", { alto: 7, color: "#6f9a3c", copa: 0.3, colgante: 26 }],
    ["manzano", "manzano", L("árbol de manzanas|árbol frutal|apple tree|fruit tree"), "Árbol frutal pequeño con manzanas rojas.", { alto: 4, copa: 0.38, color: "#4a8a3a", frutos: "#c8262a", ancho: 1.15 }],
    ["naranjo", "naranjo", L("árbol de naranjas|orange tree"), "Naranjo de copa densa y casi esférica con naranjas.", { alto: 4, copa: 0.34, achatar: 0.95, bultos: 8, troncoAlto: 0.8, color: "#2f6f2f", frutos: "#f08a1a", nFrutos: 34 }],
    ["arbol_seco", "árbol seco", L("árbol sin hojas|árbol pelado|bare tree|dead tree"), "Árbol sin hojas con ramas desnudas, de otoño o invierno.", { tipo: "seco", alto: 5, colorTronco: "#5a4636", ramas: 4 }],
    ["eucalipto", "eucalipto", L("eucalyptus"), "Eucalipto alto de tronco claro y copa alargada y rala.", { alto: 14, colorTronco: "#c9b9a0", grosor: 0.02, copa: 0.16, achatar: 1.5, ancho: 1.5, bultos: 8, color: "#6f8f6a", troncoAlto: 0.92 }],
    ["jacaranda", "jacarandá", L("árbol con flores|árbol florido|jacaranda|flowering tree"), "Jacarandá de copa ancha cubierta de flores lilas.", { alto: 6, copa: 0.38, achatar: 0.6, ancho: 1.3, color: "#6a8a4a", flores: "#9a6ad0", nFlores: 90 }],
    ["algarrobo", "huarango", L("algarrobo|árbol del desierto|mesquite"), "Árbol del desierto de tronco torcido y copa plana y extendida.", { alto: 5, torcido: true, copa: 0.3, achatar: 0.4, ancho: 1.8, bultos: 7, color: "#5a7a3a" }],
    ["retono", "arbolito con tutor", L("retoño|árbol joven|plantón|sapling"), "Árbol joven recién plantado atado a una estaca.", { tipo: "palito", alto: 1.6 }],
  ]),
  ...lote("palmera", "plantas", "suelo", [
    ["palmera_datilera", "palmera datilera", L("palmera|palma|date palm|palm tree"), "Palmera de tronco recto escamoso con frondas largas y racimos de dátiles.", { alto: 9, racimos: "datil" }],
    ["palmera_coco", "cocotero", L("palmera de coco|palma de coco|coconut palm"), "Palmera de tronco curvo y liso con cocos bajo las frondas.", { alto: 8, curva: 0.25, racimos: "coco", caida: 0.75, color: "#5a9a3a" }],
    ["palmera_joven", "palmera joven", L("palmerita|palmera baja|small palm"), "Palmera pequeña de tronco corto y frondas abiertas.", { alto: 2.5, largo: 2.2, frondas: 10, grueso: 0.14 }],
  ]),
  ...lote("cactus", "plantas", "suelo", [
    ["cactus_saguaro", "cactus candelabro", L("cactus|saguaro|cactus con brazos|cactus"), "Cactus alto de columna acanalada con dos brazos.", { tipo: "saguaro", alto: 3.5 }],
    ["cactus_barril", "cactus redondo", L("cactus barril|biznaga|barrel cactus"), "Cactus redondo y acanalado con flores rosadas arriba.", { tipo: "barril", alto: 0.5 }],
    ["cactus_san_pedro", "cactus columnar", L("cactus de columnas|san pedro|columnar cactus"), "Grupo de cactus columnares de distintas alturas.", { tipo: "columnas", alto: 2.2 }],
    ["nopal", "nopal", L("tuna|cactus de paletas|prickly pear"), "Nopal de paletas planas con tunas rojas.", { tipo: "nopal", alto: 1.4 }],
    ["agave", "maguey", L("agave|penca|cabuya|agave plant"), "Maguey de hojas gruesas en roseta.", { tipo: "agave", alto: 1.2 }],
  ]),
  ...lote("mata", "plantas", "suelo", [
    ["bambu", "bambú", L("caña de bambú|bamboo"), "Mata de cañas de bambú con nudos y hojas angostas.", { tipo: "bambu", alto: 4 }],
    ["platanero", "planta de plátano", L("platanero|bananero|banana plant"), "Planta de plátano con hojas grandes y un racimo verde.", { tipo: "platano", alto: 3, color: "#5aa040" }],
    ["planta_maiz", "planta de maíz", L("maíz|chala|corn plant|corn"), "Planta de maíz alta con hojas largas, panoja y una mazorca.", { tipo: "maiz", alto: 2.1 }],
    ["maizal", "maizal", L("chacra de maíz|cornfield"), "Grupo de seis plantas de maíz en dos surcos.", { tipo: "maiz", alto: 2.0, n: 6 }],
    ["juncos", "juncos", L("totoral|carrizo|eneas|reeds|cattails"), "Mata de juncos altos con espigas marrones, como a la orilla de un río.", { tipo: "juncos", alto: 1.6, color: "#6f8f3a" }, "agua"],
    ["totora", "totora", L("totoral del lago|totora reeds"), "Mata densa de totora del lago, tallos finos y altos.", { tipo: "totora", alto: 2.2, n: 40, radio: 0.45, color: "#7f9a45" }, "agua"],
    ["papiro", "papiro", L("planta de papiro|papyrus"), "Mata de papiro con tallos altos y penachos en abanico.", { tipo: "papiro", alto: 2.2, color: "#5a8a3a" }, "agua"],
    ["helecho", "helecho", L("helecho de jardín|fern"), "Helecho de frondas arqueadas.", { tipo: "helecho", alto: 0.8, color: "#3f8a3a" }],
    ["hierba", "mata de hierba", L("pasto|hierba|grass|grass tuft"), "Mata de pasto verde.", { tipo: "hierba", alto: 0.3 }],
    ["pasto_alto", "pasto alto", L("hierba alta|pajonal|ichu|tall grass"), "Mata de pasto alto y seco, como el ichu de la puna.", { tipo: "hierba", alto: 0.8, n: 50, radio: 0.2, color: "#b9a45a", color2: "#d6c27a" }],
    ["trigal", "espigas de trigo", L("trigo|trigal|campo de trigo|wheat"), "Grupo de espigas de trigo doradas de pie.", { tipo: "trigo", alto: 1.0, n: 45 }],
    ["gavilla_trigo", "gavilla de trigo", L("haz de trigo|manojo de trigo|wheat sheaf"), "Gavilla de trigo atada al medio, como en la cosecha.", { tipo: "gavilla", alto: 1.1, n: 55 }],
  ]),
  ...lote("arbusto", "plantas", "suelo", [
    ["arbusto", "arbusto", L("mata|bush|shrub"), "Arbusto redondo de hojas verdes.", {}],
    ["arbusto_pequeno", "arbusto pequeño", L("matita|small bush"), "Arbusto bajo y pequeño.", { alto: 0.45, ancho: 0.6, bultos: 3 }],
    ["seto", "seto", L("cerco vivo|hedge"), "Seto recortado rectangular.", { tipo: "seto", largo: 2.2, alto: 1.0, ancho: 0.6, color: "#356b30" }],
    ["arbusto_flores", "arbusto con flores", L("hortensia|buganvilla|flowering bush"), "Arbusto cubierto de flores fucsias.", { flores: "#d0307a", alto: 1.2, ancho: 1.3 }],
    ["arbusto_bayas", "arbusto con bayas", L("arbusto de frutos|berry bush"), "Arbusto con pequeñas bayas rojas.", { bayas: "#b81e2a", alto: 0.8, ancho: 1.0, tallos: true }],
    ["zarza", "zarza", L("matorral|arbusto del desierto|bramble"), "Matorral bajo y ralo de tallos leñosos.", { alto: 0.7, ancho: 1.2, bultos: 4, tallos: true, color: "#6a7a3a" }],
  ]),
  ...lote("flor", "plantas", "suelo", [
    ["margarita", "margarita", L("flor blanca|daisy"), "Margarita de pétalos blancos y centro amarillo.", { tipo: "margarita", alto: 0.35 }],
    ["girasol", "girasol", L("flor de sol|sunflower"), "Girasol alto de cabeza grande amarilla y hojas anchas.", { tipo: "girasol", alto: 1.6, color: "#f2b81e", hojas: 3 }],
    ["tulipan", "tulipán", L("tulipan|tulip"), "Tulipán rojo de pétalos en copa.", { tipo: "tulipan", alto: 0.4, color: "#d6202a" }],
    ["rosa", "rosa", L("rosa roja|rose"), "Rosa roja de tallo largo.", { tipo: "rosa", alto: 0.5, color: "#b5102a" }],
    ["lirio", "lirio", L("cala|lirio blanco|lily|calla lily"), "Lirio blanco en forma de trompeta.", { tipo: "lirio", alto: 0.55, color: "#f6f4ee" }],
    ["cantuta", "cantuta", L("flor nacional del perú|kantuta|cantua"), "Cantuta de flores tubulares rojas que cuelgan.", { tipo: "cantuta", alto: 0.6, color: "#d02a3a" }],
    ["ramo_flores", "ramo de flores", L("ramillete|bouquet|bunch of flowers"), "Ramo de rosas envuelto en papel con lazo.", { tipo: "rosa", alto: 0.4, n: 7, ramo: true, color: "#d03050" }, "mano"],
    ["macizo_tulipanes", "macizo de tulipanes", L("cantero de flores|jardín de flores|flower bed"), "Grupo de tulipanes de varios tallos.", { tipo: "tulipan", alto: 0.4, n: 12, radio: 0.35, color: "#f2a81e" }],
    ["campo_margaritas", "mata de margaritas", L("margaritas|daisies"), "Mata de margaritas silvestres.", { tipo: "margarita", alto: 0.3, n: 10, radio: 0.25 }],
  ]),
  ...lote("planta_maceta", "plantas", "suelo", [
    ["planta_maceta", "planta en maceta", L("maceta|planta|matera|potted plant"), "Arbolito de interior en maceta de barro.", { tipo: "ficus", radio: 0.16, alto: 0.9 }],
    ["sansevieria", "lengua de suegra", L("sansevieria|snake plant"), "Planta de hojas altas en espada, en maceta blanca.", { tipo: "sansevieria", maceta: "ceramica", radio: 0.13, alto: 0.6 }],
    ["monstera", "costilla de Adán", L("monstera|planta de hojas grandes|monstera plant"), "Planta de hojas grandes y anchas en maceta de cerámica.", { tipo: "monstera", maceta: "ceramica", colorMaceta: "#2e3e4a", radio: 0.17, alto: 0.8, color: "#2f6a35" }],
    ["helecho_maceta", "helecho en maceta", L("helecho de interior|potted fern"), "Helecho de frondas colgantes en maceta.", { tipo: "helecho", radio: 0.14, alto: 0.5 }, "mesa"],
    ["cactus_maceta", "cactus en maceta", L("cactus pequeño|potted cactus"), "Cactus pequeño en maceta de barro.", { tipo: "cactus", radio: 0.07, alto: 0.18 }, "mesa"],
    ["suculenta", "suculenta", L("echeveria|planta crasa|succulent"), "Suculenta en roseta dentro de una maceta pequeña.", { tipo: "suculenta", radio: 0.06, maceta: "ceramica" }, "mesa"],
    ["geranio", "geranio en maceta", L("maceta con flores|geranio|geranium"), "Maceta de barro con geranio de flores rojas.", { tipo: "flores", radio: 0.13, alto: 0.4 }],
    ["bonsai", "bonsái", L("bonsai|árbol enano"), "Bonsái de tronco torcido en bandeja baja.", { tipo: "bonsai", maceta: "cubo", colorMaceta: "#3a4a5a", radio: 0.16, altoMaceta: 0.06, alto: 0.35, color: "#3a6a2f" }, "mesa"],
    ["orquidea", "orquídea", L("orquídea en maceta|orchid"), "Orquídea de vara arqueada con flores claras.", { tipo: "orquidea", maceta: "ceramica", radio: 0.07, alto: 0.45 }, "mesa"],
    ["maceta_colgante", "maceta colgante", L("planta colgante|hanging plant"), "Maceta colgada de cadenas con ramas que caen.", { colgante: true, radio: 0.13, color: "#4a8a3a" }, "aire"],
  ]),
  ...lote("enredadera", "plantas", "suelo", [
    ["enrejado_enredadera", "enredadera en enrejado", L("enredadera|trepadora|vine|trellis"), "Enrejado de madera cubierto por una enredadera con flores.", { flores: "#f2f2f2" }],
    ["parra", "parra", L("vid|viña|pérgola con uvas|grapevine"), "Pérgola de madera con una parra y racimos de uvas.", { parra: true, ancho: 2, alto: 2.2 }],
  ]),
  ...lote("roca", "plantas", "suelo", [
    ["roca", "roca", L("piedra grande|rock|stone"), "Roca gris irregular.", {}],
    ["penasco", "peñasco", L("peña|roca grande|boulder"), "Peñasco grande con musgo encima.", { radio: 1.1, musgo: true, semillaRoca: 23, forma: [1.3, 0.9, 1] }],
    ["piedras", "montón de piedras", L("piedras|pila de piedras|pile of rocks"), "Montón de piedras sueltas.", { tipo: "pila", radio: 0.5 }],
    ["cantos_rodados", "cantos rodados", L("piedras de río|guijarros|pebbles"), "Piedras lisas y redondeadas de río.", { tipo: "cantos", radio: 0.4, n: 8 }],
    ["roca_plana", "laja", L("piedra plana|flat rock"), "Piedra plana y baja para sentarse.", { radio: 0.5, forma: [1.4, 0.35, 1], semillaRoca: 31, rugo: 0.2 }],
  ]),
  ...lote("tronco_arbol", "plantas", "suelo", [
    ["tronco_caido", "tronco caído", L("tronco|leño|log"), "Tronco caído con un muñón de rama.", { tipo: "caido" }],
    ["tocon", "tocón", L("toco|tronco cortado|tree stump|stump"), "Tocón de árbol cortado con raíces.", { tipo: "toco", radio: 0.25 }],
    ["lena", "pila de leña", L("leña|troncos apilados|firewood|woodpile"), "Pila de leños cortados.", { tipo: "lena", radio: 0.07, largo: 0.5 }],
    ["rama_seca", "rama seca", L("palo|rama|branch|stick"), "Rama seca con dos ramitas.", { tipo: "rama", radio: 0.02, largo: 0.9 }, "mano"],
  ]),
  ...lote("hongo_silvestre", "plantas", "suelo", [
    ["hongo", "hongo", L("champiñón silvestre|seta|mushroom"), "Hongo de sombrero marrón.", {}],
    ["hongos", "grupo de hongos", L("setas|mushrooms"), "Grupo de cuatro hongos de distintos tamaños.", { n: 4, alto: 0.1, color: "#c9a070" }],
    ["hongo_rojo", "hongo de puntos", L("hongo rojo|seta de cuento|toadstool"), "Hongo de cuento de sombrero rojo con puntos blancos.", { alto: 0.16, color: "#c8202a", puntos: true, ancho: 0.55 }],
  ]),
  ...lote("huerto", "plantas", "suelo", [
    ["huerto", "huerto", L("biohuerto|bancal|vegetable garden|garden bed"), "Cajón de madera con tierra y surcos de lechugas y zanahorias.", {}],
    ["huerto_tomates", "huerto de tomates", L("tomatera|tomato plants"), "Bancal con plantas de tomate en tutores y lechugas.", { filas: ["tomate", "lechuga"], ancho: 1.0 }],
  ]),
];
export { FAMILIAS };
