/* Piezas: cocina y vajilla (vasijas, tazas, vasos, platos, ollas, cubiertos, botellas,
 * electrodomésticos sin marca y utensilios). */
import { G, M, PI, TAU, lote, lerp } from "./base.js";

/** Perfil de torno hueco: pts exteriores [[r, y]] de abajo arriba; e = grosor de pared y fondo. */
export function hueco(pts, e) {
  const fuera = pts.slice();
  const dentro = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const [r, y] = pts[i];
    if (y < e) break;
    dentro.push([Math.max(0.0005, r - e), y]);
  }
  dentro.push([0, e]);
  const top = pts[pts.length - 1];
  return [[0, 0], ...fuera, [Math.max(0.0005, top[0] - e * 0.5), top[1] + e * 0.15], ...dentro];
}
/** Asa en C a un costado (eje X+), del punto (x, y0) al (x, y1), saliendo «sale» */
export function asa(b, mat, x, y0, y1, sale, r, z = 0, ry = 0) {
  const h = y1 - y0;
  b.en(0, 0, z, { ry }, () => b.pon(mat, G.tubo([[x - r, y0, 0], [x + sale * 0.7, y0 + h * 0.12, 0], [x + sale, y0 + h * 0.5, 0], [x + sale * 0.7, y1 - h * 0.1, 0], [x - r, y1, 0]], r, 20, 6), 0, 0, 0));
}
// Perfiles de vasija (radio y alto normalizados a 1): [r, y]
const PERFILES = {
  jarra: [[0.62, 0], [0.7, 0.05], [0.84, 0.3], [0.86, 0.5], [0.74, 0.74], [0.66, 0.86], [0.72, 1]],
  florero: [[0.45, 0], [0.62, 0.08], [0.82, 0.32], [0.7, 0.62], [0.36, 0.84], [0.32, 0.93], [0.42, 1]],
  cantaro: [[0.45, 0], [0.7, 0.08], [0.98, 0.38], [0.92, 0.6], [0.55, 0.8], [0.32, 0.88], [0.3, 0.95], [0.4, 1]],
  anfora: [[0.06, 0], [0.18, 0.05], [0.6, 0.3], [0.9, 0.52], [0.82, 0.7], [0.4, 0.82], [0.3, 0.92], [0.36, 1]],
  tinaja: [[0.62, 0], [0.8, 0.12], [0.98, 0.45], [0.94, 0.75], [0.72, 0.92], [0.72, 1]],
  olla_barro: [[0.55, 0], [0.82, 0.12], [1, 0.45], [0.92, 0.78], [0.82, 0.9], [0.88, 1]],
  cuenco: [[0.45, 0], [0.5, 0.04], [0.82, 0.35], [0.98, 0.8], [1, 1]],
  botijo: [[0.55, 0], [0.9, 0.2], [1, 0.48], [0.82, 0.78], [0.3, 0.92], [0.22, 1]],
  maceta: [[0.7, 0], [0.74, 0.04], [0.92, 0.82], [1, 0.84], [1, 1]],
  botella: [[0.98, 0], [1, 0.03], [1, 0.58], [0.85, 0.7], [0.4, 0.82], [0.36, 0.96], [0.4, 1]],
  frasco: [[0.92, 0], [1, 0.04], [1, 0.84], [0.88, 0.9], [0.86, 1]],
  copa: [[0.55, 0], [0.55, 0.02], [0.08, 0.04], [0.06, 0.4], [0.12, 0.47], [0.7, 0.62], [0.9, 0.82], [0.92, 1]],
  vaso: [[0.78, 0], [0.8, 0.02], [1, 1]],
  taza: [[0.84, 0], [0.88, 0.03], [1, 0.6], [1, 1]],
  jarro: [[0.95, 0], [1, 0.03], [1, 1]],
  tazon: [[0.5, 0], [0.55, 0.06], [0.88, 0.45], [1, 1]],
  plato: [[0.55, 0], [0.6, 0.12], [0.62, 0.3], [0.95, 0.75], [1, 1]],
  fuente: [[0.6, 0], [0.66, 0.1], [0.92, 0.75], [1, 1]],
  azucarera: [[0.6, 0], [0.7, 0.05], [0.98, 0.35], [1, 0.65], [0.88, 1]],
  tetera: [[0.55, 0], [0.75, 0.05], [1, 0.4], [0.92, 0.75], [0.6, 0.95], [0.55, 1]],
};

const FAMILIAS = {
  // Vasijas de barro, cerámica, vidrio o metal hechas al torno: jarra, florero, cántaro, ánfora…
  vasija(b, p, R) {
    const forma = PERFILES[p.forma] || PERFILES.jarra, H = p.alto ?? 0.25, Rr = p.radio ?? 0.08, e = p.pared ?? Math.max(0.003, Rr * 0.07);
    const mt = M(p.mat || "ceramica", p.color || "#d9d4c7");
    const pts = forma.map(([r, y]) => [r * Rr, y * H]);
    b.pon(mt, G.torno(p.cerrada ? [[0, 0], ...pts, [0, H]] : hueco(pts, e), p.seg || 28), 0, 0, 0);
    if (p.franja) b.pon(M(p.mat || "ceramica", p.franja), G.torno([[pts[2][0] * 1.012, H * 0.42], [pts[2][0] * 1.015, H * 0.5]].map(([r, y]) => [r, y]), 28), 0, 0, 0);
    if (p.contenido) {
      const y = H * (p.lleno ?? 0.8), mc = M(p.contenido === "agua" ? "agua" : p.contenidoMat || "comida", p.contenido === "agua" ? "#7fb0c8" : p.contenido);
      b.pon(mc, G.torno(liquido(pts, e, e * 1.2, y), 24), 0, 0, 0);
      if (p.monton) b.pon(mc, G.bulto(findR(pts, y) * 0.85, 5, 0.3, 2), 0, y, 0, { s: [1, 0.45, 1] });
    }
    const asaR = p.asaR ?? Rr * 0.09;
    if (p.asas === 1) asa(b, mt, findR(pts, H * 0.62), H * 0.38, H * 0.86, Rr * 0.5, asaR);
    if (p.asas === 2) for (const ry of [0, PI]) asa(b, mt, findR(pts, H * 0.72), H * 0.6, H * 0.88, Rr * 0.35, asaR, 0, ry);
    if (p.pico) b.pon(mt, G.cil(Rr * 0.05, Rr * 0.13, Rr * 0.5, 10, true), -pts[pts.length - 1][0] - Rr * 0.1, H * 0.95, 0, { rz: -PI / 2.6 });
    if (p.tapa) {
      const rt = pts[pts.length - 1][0];
      b.pon(M(p.matTapa || p.mat || "ceramica", p.colorTapa || p.color || "#d9d4c7"), G.torno([[0, 0], [rt * 1.04, 0], [rt * 1.02, rt * 0.08], [rt * 0.6, rt * 0.28], [0, rt * 0.32]], 24), 0, H, 0);
      b.pon(M(p.matTapa || p.mat || "ceramica", p.colorTapa || p.color || "#d9d4c7"), G.esf(rt * 0.14, 10, 8), 0, H + rt * 0.36, 0);
    }
    if (p.corcho) b.pon(M("madera", "#b48a5c"), G.cil(pts[pts.length - 1][0] * 0.8, pts[pts.length - 1][0] * 0.7, H * 0.08, 12), 0, H + H * 0.02, 0);
    if (p.base) b.pon(mt, G.torno([[0, 0], [Rr * 0.4, 0], [Rr * 0.35, H * 0.04], [0, H * 0.04]], 20), 0, -H * 0.04, 0);
    b.agarre = H < 0.5 ? { pos: [p.asas === 1 ? findR(pts, H * 0.62) + Rr * 0.4 : 0, H * 0.6, 0], eje: [0, 1, 0] } : null;
  },

  // Taza, jarro, vaso, copa: torno + asa opcional + bebida
  taza(b, p, R) {
    const forma = PERFILES[p.forma || "taza"], H = p.alto ?? 0.095, Rr = p.radio ?? 0.042, e = p.pared ?? (p.mat === "vidrio" ? 0.0025 : 0.004);
    const mt = M(p.mat || "ceramica", p.color || "#f1efe9");
    const pts = forma.map(([r, y]) => [r * Rr, y * H]);
    b.pon(mt, G.torno(hueco(pts, e), 32), 0, 0, 0);
    if (p.asa) asa(b, mt, findR(pts, H * 0.5), H * 0.22, H * 0.82, Rr * 0.55, Math.max(0.0045, Rr * 0.11));
    if (p.bebida) {
      const y = H * (p.nivel ?? 0.82);
      b.pon(M(p.bebidaMat || "fruta", p.bebida, p.bebidaMat === "agua" ? null : { r: 0.15 }), G.torno(liquido(pts, e, p.fondoLiquido ? H * p.fondoLiquido : e * 1.2, y), 32), 0, 0, 0);
    }
    if (p.plato) b.pon(mt, G.torno(PERFILES.plato.map(([r, y]) => [r * Rr * 1.9, y * 0.018]), 32), 0, -0.018, 0);
    if (p.cucharita) b.pon(M("metal", "#c8ccd0"), G.caja(0.006, 0.002, 0.1), Rr * 1.5, -0.008, 0.02, { ry: 0.6 });
    b.agarre = { pos: [p.asa ? findR(pts, H * 0.5) + Rr * 0.45 : 0, H * 0.5, 0], eje: [0, 1, 0] };
  },

  // Platos, fuentes, bandejas y tablas: piezas bajas para la mesa
  plato(b, p, R) {
    const t = p.tipo || "plato", Rr = p.radio ?? 0.13, mt = M(p.mat || "ceramica", p.color || "#f4f2ec");
    if (t === "bandeja") {
      const W = p.ancho ?? 0.45, D = p.fondo ?? 0.32;
      b.pon(mt, G.caja(W, 0.008, D, 0.003), 0, 0.004, 0);
      for (const sz of [-1, 1]) b.pon(mt, G.caja(W, 0.03, 0.008, 0.003), 0, 0.019, sz * (D / 2 - 0.004));
      for (const sx of [-1, 1]) b.pon(mt, G.extru([[-D / 2, 0], [D / 2, 0], [D / 2, 0.03], [D * 0.2, 0.05], [-D * 0.2, 0.05], [-D / 2, 0.03]], 0.008, 0, [[[-D * 0.15, 0.022], [D * 0.15, 0.022], [D * 0.15, 0.037], [-D * 0.15, 0.037]]]), sx * (W / 2 - 0.004), 0.004, 0, { ry: PI / 2 });
      b.superficie = { y: 0.008, ancho: W, fondo: D };
      b.agarre = { pos: [W / 2, 0.03, 0], eje: [0, 0, 1] };
      return;
    }
    if (t === "tabla") {
      const W = p.ancho ?? 0.38, D = p.fondo ?? 0.24;
      b.pon(mt, G.caja(W, 0.02, D, 0.008), 0, 0.01, 0);
      b.pon(mt, G.extru([[0, -0.035], [0.08, -0.035], [0.1, -0.02], [0.1, 0.02], [0.08, 0.035], [0, 0.035]], 0.02, 0.003, [[[0.055, -0.01], [0.075, -0.01], [0.075, 0.01], [0.055, 0.01]]]), W / 2 - 0.01, 0.01, 0, { rx: PI / 2 });
      b.superficie = { y: 0.02, ancho: W, fondo: D };
      b.agarre = { pos: [W / 2 + 0.06, 0.01, 0], eje: [1, 0, 0] };
      return;
    }
    const forma = PERFILES[t === "fuente" ? "fuente" : t === "hondo" ? "tazon" : "plato"], H = p.alto ?? (t === "hondo" ? Rr * 0.32 : Rr * 0.14);
    const pts = forma.map(([r, y]) => [r * Rr, y * H]);
    b.pon(mt, G.torno(hueco(pts, 0.004), 40), 0, 0, 0);
    if (p.borde) b.pon(M(p.mat || "ceramica", p.borde), G.toro(Rr * 0.985, 0.0028, 6, 40), 0, H, 0, { rx: PI / 2 });
    b.superficie = { y: H * 0.25, ancho: Rr * 1.3, fondo: Rr * 1.3 };
    b.agarre = { pos: [Rr, H * 0.5, 0], eje: [0, 0, 1] };
  },

  // Ollas, cacerolas, sartenes, teteras y hervidores de cocina
  olla(b, p, R) {
    const t = p.tipo || "olla", Rr = p.radio ?? 0.12, H = p.alto ?? 0.16, mt = M(p.mat || "metal", p.color || "#b9bec4", p.mat ? null : { r: 0.28 });
    const neg = M("plastico", p.color2 || "#1f1f21", { r: 0.5 });
    if (t === "sarten") {
      b.pon(mt, G.torno(hueco([[Rr * 0.8, 0], [Rr * 0.86, H * 0.12], [Rr, H]], 0.003), 40), 0, 0, 0);
      b.pon(M("mate", "#2a2a2c", { r: 0.55 }), G.cil(Rr * 0.82, Rr * 0.82, 0.002, 36), 0, 0.0045, 0);
      b.pon(neg, G.caja(Rr * 1.4, 0.022, 0.032, 0.01), Rr + Rr * 0.68, H * 0.75, 0, { rz: 0.18 });
      b.agarre = { pos: [Rr + Rr * 1.0, H * 0.85, 0], eje: [1, 0.18, 0] };
      return;
    }
    if (t === "tetera" || t === "hervidor") {
      const pts = PERFILES.tetera.map(([r, y]) => [r * Rr, y * H]);
      b.pon(mt, G.torno([[0, 0], ...pts, [0, H]], 32), 0, 0, 0);
      b.pon(mt, G.tubo([[-Rr * 0.85, H * 0.3, 0], [-Rr * 1.25, H * 0.55, 0], [-Rr * 1.45, H * 0.92, 0]], Rr * 0.085, 16, 8), 0, 0, 0);
      if (t === "hervidor") b.pon(neg, G.tubo([[Rr * 0.35, H * 1.0, 0], [Rr * 0.1, H * 1.35, 0], [-Rr * 0.35, H * 1.0, 0]], Rr * 0.06, 16, 6), 0, 0, 0, { ry: PI / 2 });
      if (t === "tetera") asa(b, mt, Rr * 0.9, H * 0.28, H * 0.85, Rr * 0.5, Rr * 0.07);
      b.pon(neg, G.esf(Rr * 0.12, 10, 8), 0, H + Rr * 0.08, 0);
      b.agarre = { pos: [0, H * 1.3, 0], eje: [1, 0, 0] };
      return;
    }
    // olla / cacerola: cuerpo recto, labio, tapa y asas
    b.pon(mt, G.torno(hueco([[Rr * 0.97, 0], [Rr, H * 0.06], [Rr, H]], 0.003), 40), 0, 0, 0);
    b.pon(mt, G.toro(Rr, 0.004, 6, 40), 0, H, 0, { rx: PI / 2 });
    if (p.tapa !== false) {
      b.pon(p.tapaVidrio ? M("vidrio", "#cfe0e6") : mt, G.torno([[0, 0], [Rr * 1.01, 0], [Rr * 0.9, H * 0.08], [Rr * 0.3, H * 0.16], [0, H * 0.17]], 32), 0, H + 0.002, 0);
      b.pon(neg, G.caja(Rr * 0.5, Rr * 0.12, Rr * 0.14, Rr * 0.05), 0, H + H * 0.17 + Rr * 0.06, 0);
    }
    if (t === "cacerola") {
      b.pon(neg, G.caja(Rr * 1.5, 0.024, 0.034, 0.01), Rr + Rr * 0.72, H * 0.82, 0, { rz: 0.1 });
      b.agarre = { pos: [Rr + Rr * 1.1, H * 0.85, 0], eje: [1, 0, 0] };
    } else {
      for (const sx of [-1, 1]) b.pon(p.asaMetal ? mt : neg, G.toro(Rr * 0.18, Rr * 0.035, 6, 16, PI), sx * Rr, H * 0.8, 0, { rz: -sx * PI / 2, rx: PI / 2 });
      b.agarre = { pos: [Rr * 1.15, H * 0.8, 0], eje: [0, 0, 1] };
    }
    if (p.contenido) b.pon(M("comida", p.contenido), G.cil(Rr * 0.97, Rr * 0.97, 0.004, 32), 0, H * 0.75, 0);
  },

  // Cubiertos y utensilios de mano: cuchara, tenedor, cucharón, espátula, batidor, rodillo, cuchillo de mesa
  cubierto(b, p, R) {
    const t = p.tipo || "cuchara", L = p.largo ?? 0.19, mt = M(p.mat || "metal", p.color || "#cfd3d7", p.mat ? null : { r: 0.18 }), mango = p.mango ? M("madera", p.mango) : mt;
    const lm = L * 0.62;
    // mango a lo largo de +X, recostado (y = 0) en la mesa
    b.pon(mango, G.caja(lm, 0.004, 0.012, 0.0019), -L / 2 + lm / 2, 0.003, 0);
    const x0 = -L / 2 + lm;
    if (t === "cuchara" || t === "cucharon") {
      const r = t === "cucharon" ? L * 0.16 : L * 0.11;
      b.pon(mt, G.barra([x0, 0.003, 0], [x0 + L * 0.08, 0.008, 0], 0.003), 0, 0, 0);
      b.pon(mt, G.esf(r, 18, 10), x0 + L * 0.08 + r * 0.9, 0.012 + r * 0.32, 0, { s: [1, 0.32, t === "cucharon" ? 1 : 0.7] });
    } else if (t === "tenedor") {
      b.pon(mt, G.caja(L * 0.12, 0.003, 0.022, 0.0012), x0 + L * 0.06, 0.004, 0);
      for (let i = 0; i < 4; i++) b.pon(mt, G.caja(L * 0.24, 0.0025, 0.0035), x0 + L * 0.12 + L * 0.12, 0.005, (i - 1.5) * 0.0062);
    } else if (t === "cuchillo") {
      b.pon(mt, G.extru([[0, -0.009], [L * 0.36, -0.006], [L * 0.38, 0.0], [L * 0.33, 0.009], [0, 0.009]], 0.0022), x0, 0.004, 0, { rx: PI / 2 });
    } else if (t === "espatula") {
      b.pon(mt, G.barra([x0, 0.003, 0], [x0 + L * 0.08, 0.004, 0], 0.003), 0, 0, 0);
      b.pon(mt, G.caja(L * 0.3, 0.002, L * 0.25, 0.004), x0 + L * 0.08 + L * 0.15, 0.004, 0);
    } else if (t === "batidor") {
      for (let i = 0; i < 6; i++) b.en(x0, 0.012, 0, { rx: (i / 6) * PI }, () => b.pon(mt, G.toro(L * 0.12, 0.0012, 4, 18, PI), L * 0.0, 0, 0, { rz: -PI / 2, s: [1, 2.2, 1] }));
    }
    b.agarre = { pos: [-L / 2 + lm * 0.4, 0.004, 0], eje: [1, 0, 0] };
  },

  rodillo(b, p, R) {
    const L = p.largo ?? 0.42, mad = M("madera_pulida", p.color || "#d6b07a");
    b.pon(mad, G.cil(0.03, 0.03, L * 0.6, 20), 0, 0.03, 0, { rz: PI / 2 });
    for (const sx of [-1, 1]) {
      b.pon(mad, G.cil(0.012, 0.012, 0.02, 10), sx * L * 0.31, 0.03, 0, { rz: PI / 2 });
      b.pon(mad, G.torno([[0, 0], [0.014, 0], [0.017, 0.03], [0.015, 0.075], [0, 0.08]], 12), sx * L * 0.32, 0.03, 0, { rz: -sx * PI / 2 });
    }
    b.agarre = { pos: [L * 0.42, 0.03, 0], eje: [1, 0, 0] };
  },

  // Botellas, frascos y bidones (vidrio o plástico) con tapa y etiqueta
  botella(b, p, R) {
    const forma = PERFILES[p.forma || "botella"], H = p.alto ?? 0.28, Rr = p.radio ?? 0.035;
    const mt = M(p.mat || "vidrio", p.color || "#9fc7b4");
    const pts = forma.map(([r, y]) => [r * Rr, y * H]);
    b.pon(mt, G.torno([[0, 0], ...pts, [0, H]], 24), 0, 0, 0);
    if (p.liquido) b.pon(M("fruta", p.liquido, { r: 0.2 }), G.torno([[0, 0.003], ...pts.filter(([, y]) => y < H * (p.nivel ?? 0.6)).map(([r, y]) => [r * 0.93, Math.max(0.003, y)]), [findR(pts, H * (p.nivel ?? 0.6)) * 0.93, H * (p.nivel ?? 0.6)], [0, H * (p.nivel ?? 0.6)]], 20), 0, 0, 0);
    const rt = pts[pts.length - 1][0];
    if (p.tapa !== false) b.pon(M(p.matTapa || "plastico", p.colorTapa || "#e9e9e4"), G.cil(rt * 1.08, rt * 1.08, Math.max(0.012, H * 0.05), 16), 0, H + Math.max(0.012, H * 0.05) / 2, 0);
    if (p.etiqueta) b.pon(M("papel", p.etiqueta), G.cil(Rr * 1.008, Rr * 1.008, H * 0.28, 24, true), 0, H * 0.32, 0);
    if (p.asa) asa(b, mt, Rr * 0.9, H * 0.5, H * 0.85, Rr * 0.45, Rr * 0.09);
    b.agarre = { pos: [0, H * 0.45, 0], eje: [0, 1, 0] };
  },

  // Electrodomésticos sin marca: refrigeradora, cocina, microondas, licuadora, tostadora, horno, lavadero
  electro(b, p, R) {
    const t = p.tipo, bl = M(p.mat || "pintura", p.color || "#eef0f0"), neg = M("plastico", "#1d1e20", { r: 0.35 }), ac = M("metal", "#c5cad0", { r: 0.25 });
    if (t === "refrigeradora") {
      const W = 0.7, H = 1.75, D = 0.68;
      b.pon(bl, G.caja(W, H - 0.05, D, 0.02), 0, 0.05 + (H - 0.05) / 2, 0);
      b.pon(neg, G.caja(W - 0.04, 0.05, D - 0.05), 0, 0.025, 0);
      b.pon(M("mate", "#c9ccce"), G.caja(W - 0.01, 0.008, 0.01), 0, H * 0.66, D / 2 + 0.002);
      for (const [y, h] of [[H * 0.83, 0.3], [H * 0.45, 0.45]]) b.pon(ac, G.caja(0.025, h, 0.03, 0.01), W / 2 - 0.07, y, D / 2 + 0.03);
      b.superficie = { y: H, ancho: W, fondo: D };
    } else if (t === "cocina") {
      const W = 0.6, H = 0.9, D = 0.6;
      b.pon(bl, G.caja(W, H, D, 0.01), 0, H / 2, 0);
      b.pon(M("vidrio", "#2a2c30", { transp: 0.85 }), G.caja(W * 0.75, H * 0.38, 0.01), 0, H * 0.4, D / 2 + 0.002);
      b.pon(ac, G.cil(0.008, 0.008, W * 0.7, 8), 0, H * 0.63, D / 2 + 0.03, { rz: PI / 2 });
      b.pon(neg, G.caja(W, 0.012, D, 0.004), 0, H + 0.006, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        b.pon(M("hierro", "#2a2a2a"), G.toro(0.07, 0.006, 4, 20), sx * 0.14, H + 0.02, sz * 0.14, { rx: PI / 2 });
        b.pon(M("hierro", "#3a3a3a"), G.cil(0.035, 0.04, 0.012, 14), sx * 0.14, H + 0.017, sz * 0.14);
      }
      for (let i = 0; i < 4; i++) b.pon(neg, G.cil(0.018, 0.018, 0.02, 12), -W * 0.3 + i * W * 0.2, H * 0.78, D / 2 + 0.01, { rx: PI / 2 });
      b.pon(bl, G.caja(W, 0.12, 0.03, 0.006), 0, H + 0.06, -D / 2 + 0.015);
      b.superficie = { y: H + 0.012, ancho: W, fondo: D };
    } else if (t === "microondas") {
      const W = 0.5, H = 0.3, D = 0.38;
      b.pon(bl, G.caja(W, H, D, 0.012), 0, H / 2 + 0.008, 0);
      b.pon(M("vidrio", "#1c1d20", { transp: 0.9 }), G.caja(W * 0.66, H * 0.72, 0.006), -W * 0.12, H / 2 + 0.008, D / 2 + 0.002);
      b.pon(neg, G.caja(W * 0.2, H * 0.8, 0.006), W * 0.37, H / 2 + 0.008, D / 2 + 0.002);
      b.pon(M("pantalla", "#4fd18a", { emisivo: 0.6 }), G.caja(W * 0.12, 0.025, 0.004), W * 0.37, H * 0.8, D / 2 + 0.006);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(neg, G.cil(0.012, 0.012, 0.008, 8), sx * W * 0.42, 0.004, sz * D * 0.4);
    } else if (t === "licuadora") {
      b.pon(bl, G.torno([[0, 0], [0.085, 0], [0.08, 0.06], [0.07, 0.13], [0, 0.13]], 20), 0, 0, 0);
      b.pon(neg, G.cil(0.012, 0.012, 0.01, 10), 0, 0.07, 0.075, { rx: PI / 2 });
      b.pon(M("vidrio", "#d8e8ee"), G.torno(hueco([[0.045, 0], [0.065, 0.2], [0.07, 0.24]], 0.003), 20), 0, 0.13, 0);
      b.pon(neg, G.cil(0.072, 0.072, 0.02, 20), 0, 0.38, 0);
      if (p.bebida) b.pon(M("fruta", p.bebida), G.torno([[0, 0.005], [0.043, 0.005], [0.058, 0.15], [0, 0.15]], 20), 0, 0.13, 0);
      asa(b, M("vidrio", "#d8e8ee"), 0.065, 0.18, 0.34, 0.035, 0.008);
    } else if (t === "tostadora") {
      b.pon(bl, G.caja(0.27, 0.19, 0.16, 0.035), 0, 0.105, 0);
      for (const sz of [-1, 1]) b.pon(neg, G.caja(0.18, 0.01, 0.028, 0.004), 0, 0.2, sz * 0.032);
      b.pon(neg, G.caja(0.03, 0.02, 0.02, 0.004), 0.145, 0.15, 0);
      for (const sz of [-1, 1]) b.pon(M("comida", "#d6a15c"), G.caja(0.12, 0.05, 0.016, 0.01), 0, 0.2, sz * 0.032);
    } else if (t === "lavadero") {
      const W = 0.9, H = 0.9, D = 0.55;
      b.pon(M("pintura", "#e8e3d8"), G.caja(W, H - 0.02, D - 0.02, 0.008), 0, (H - 0.02) / 2, 0);
      b.pon(ac, G.caja(W + 0.02, 0.02, D + 0.02, 0.006), 0, H, 0);
      b.pon(M("metal", "#8e949a", { r: 0.25 }), G.caja(W * 0.55, 0.012, D * 0.6), -W * 0.15, H - 0.14, 0.02);
      for (const sx of [-1, 1]) b.pon(ac, G.caja(0.01, 0.14, D * 0.6), -W * 0.15 + sx * W * 0.275, H - 0.07, 0.02);
      for (const sz of [-1, 1]) b.pon(ac, G.caja(W * 0.55, 0.14, 0.01), -W * 0.15, H - 0.07, 0.02 + sz * D * 0.3);
      b.pon(ac, G.tubo([[-W * 0.15, H, -D / 2 + 0.06], [-W * 0.15, H + 0.3, -D / 2 + 0.06], [-W * 0.15, H + 0.32, -D / 2 + 0.2], [-W * 0.15, H + 0.25, -D / 2 + 0.24]], 0.012, 16, 6), 0, 0, 0);
      b.superficie = { y: H + 0.01, ancho: W, fondo: D };
    } else if (t === "cafetera") {
      b.pon(neg, G.caja(0.2, 0.02, 0.22, 0.01), 0, 0.01, 0);
      b.pon(neg, G.caja(0.2, 0.34, 0.1, 0.02), 0, 0.17, -0.06);
      b.pon(neg, G.caja(0.2, 0.06, 0.22, 0.02), 0, 0.33, 0);
      b.pon(M("vidrio", "#c9d6dc"), G.torno(hueco([[0.05, 0], [0.065, 0.05], [0.06, 0.13]], 0.002), 20), 0, 0.025, 0.03);
      b.pon(M("fruta", "#3b2112"), G.torno([[0, 0.003], [0.048, 0.003], [0.062, 0.05], [0.06, 0.07], [0, 0.07]], 20), 0, 0.025, 0.03);
      b.pon(neg, G.caja(0.02, 0.08, 0.03, 0.008), 0.08, 0.1, 0.03);
    } else if (t === "hervidor") {
      b.pon(neg, G.cil(0.08, 0.085, 0.02, 20), 0, 0.01, 0);
      b.pon(bl, G.torno([[0, 0], [0.075, 0], [0.08, 0.05], [0.07, 0.2], [0.06, 0.22], [0, 0.22]], 24), 0, 0.02, 0);
      b.pon(bl, G.cono(0.025, 0.05, 10), -0.075, 0.21, 0, { rz: PI / 2.3 });
      asa(b, neg, 0.065, 0.06, 0.22, 0.06, 0.012);
    }
  },
};
// Líquido que llena el interior de un perfil desde y0 hasta y1
function liquido(pts, e, y0, y1) {
  const r = (y) => Math.max(0.0005, findR(pts, y) - e * 1.05);
  return [[0, y0], [r(y0), y0], ...pts.filter(([, y]) => y > y0 && y < y1).map(([, y]) => [r(y), y]), [r(y1), y1], [0, y1]];
}
function findR(pts, y) {
  for (let i = 1; i < pts.length; i++) if (pts[i][1] >= y) { const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]; return lerp(r0, r1, (y - y0) / Math.max(1e-6, y1 - y0)); }
  return pts[pts.length - 1][0];
}
export { findR };

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("vasija", "cocina", "mesa", [
    ["jarra_ceramica", "jarra de cerámica", L("jarra|jarro de agua|pitcher|jug"), "Jarra de cerámica esmaltada con asa y pico para servir.", { forma: "jarra", alto: 0.22, radio: 0.075, asas: 1, pico: true, color: "#e9e3d3" }],
    ["jarra_barro", "jarra de barro", L("jarra de arcilla|clay jug"), "Jarra rústica de barro cocido con una asa.", { forma: "jarra", alto: 0.24, radio: 0.08, asas: 1, pico: true, mat: "barro", color: "#b5653b" }],
    ["florero", "florero", L("jarrón|vase|flower vase"), "Florero de cerámica de cuello angosto.", { forma: "florero", alto: 0.3, radio: 0.08, color: "#3f6f9f" }],
    ["jarron_grande", "jarrón de piso", L("jarrón alto|floor vase"), "Jarrón alto de cerámica para el piso.", { forma: "florero", alto: 0.75, radio: 0.18, color: "#c7b48f", franja: "#7a5a3a" }, "suelo"],
    ["cantaro", "cántaro de barro", L("cántaro|vasija de barro|clay pitcher"), "Cántaro de barro de vientre ancho y cuello corto con dos asas, para cargar agua.", { forma: "cantaro", alto: 0.45, radio: 0.17, asas: 2, mat: "barro", color: "#b0643a" }, "suelo"],
    ["anfora", "ánfora", L("anfora|amphora"), "Ánfora de barro de base en punta, cuello alto y dos asas.", { forma: "anfora", alto: 0.7, radio: 0.18, asas: 2, mat: "barro", color: "#c07a48" }, "suelo"],
    ["tinaja", "tinaja", L("tinaja de barro|large clay jar|water jar"), "Tinaja grande de barro para guardar agua o granos.", { forma: "tinaja", alto: 0.75, radio: 0.3, mat: "barro", color: "#a9603a", franja: "#7c4127" }, "suelo"],
    ["olla_barro", "olla de barro", L("olla de arcilla|clay pot"), "Olla rústica de barro con dos asas.", { forma: "olla_barro", alto: 0.24, radio: 0.16, asas: 2, mat: "barro", color: "#9c5532" }],
    ["cuenco", "cuenco", L("bol|bowl|tazón grande"), "Cuenco de cerámica abierto.", { forma: "cuenco", alto: 0.08, radio: 0.11, color: "#e8dcc4", franja: "#3d6c8c" }],
    ["cuenco_madera", "cuenco de madera", L("bol de madera|wooden bowl"), "Cuenco tallado en madera.", { forma: "cuenco", alto: 0.09, radio: 0.13, mat: "madera_pulida", color: "#9b6a3d", pared: 0.008 }],
    ["ensaladera", "ensaladera con ensalada", L("bol con ensalada|salad bowl"), "Ensaladera de vidrio con ensalada verde.", { forma: "cuenco", alto: 0.11, radio: 0.15, mat: "vidrio", color: "#d6e6e6", contenido: "#5fa043", lleno: 0.5, monton: true }],
    ["azucarera", "azucarera", L("sugar bowl"), "Azucarera de cerámica con tapa y dos asas.", { forma: "azucarera", alto: 0.09, radio: 0.05, asas: 2, tapa: true, color: "#f3f0ea", franja: "#2f5f8f" }],
    ["botijo", "botijo de barro", L("botijo|vasija de agua"), "Vasija de barro cerrada con cuello angosto, para agua fresca.", { forma: "botijo", alto: 0.3, radio: 0.12, asas: 1, mat: "barro", color: "#d4a272" }],
    ["frasco_mermelada", "frasco con tapa", L("frasco|tarro|jar|mason jar"), "Frasco de vidrio con tapa metálica y mermelada dentro.", { forma: "frasco", alto: 0.12, radio: 0.04, mat: "vidrio", color: "#dfeaea", contenido: "#8c1c2a", lleno: 0.75, tapa: true, matTapa: "metal", colorTapa: "#c9a24a" }],
    ["tarro_galletas", "tarro de galletas", L("galletero|cookie jar"), "Tarro de cerámica con tapa para guardar galletas.", { forma: "frasco", alto: 0.2, radio: 0.08, tapa: true, color: "#e0a458" }],
  ]),
  ...lote("taza", "cocina", "mano", [
    ["taza", "taza", L("taza de café|taza con plato|cup"), "Taza de cerámica blanca con asa sobre su platito.", { asa: true, plato: true, alto: 0.07, radio: 0.04, forma: "taza", bebida: "#3b2112" }],
    ["jarro_cafe", "jarro", L("mug|jarro de café|taza grande"), "Jarro cilíndrico de cerámica con café caliente.", { asa: true, forma: "jarro", alto: 0.1, radio: 0.042, color: "#c44a3a", bebida: "#3b2112" }],
    ["taza_te", "taza de té", L("taza de infusión|tea cup"), "Taza baja y ancha de té con platito.", { asa: true, plato: true, forma: "tazon", alto: 0.06, radio: 0.05, color: "#f2efe6", bebida: "#b87a2c", cucharita: true }],
    ["vaso_agua", "vaso de agua", L("vaso|vaso de vidrio|glass of water|glass"), "Vaso de vidrio con agua.", { forma: "vaso", mat: "vidrio", color: "#dfeef2", alto: 0.12, radio: 0.035, bebida: "#9fc8d8", bebidaMat: "agua", nivel: 0.75 }],
    ["vaso_jugo", "vaso de jugo", L("jugo de naranja|vaso con jugo|juice"), "Vaso de vidrio con jugo de naranja.", { forma: "vaso", mat: "vidrio", color: "#eef6f6", alto: 0.13, radio: 0.036, bebida: "#f39a1e", nivel: 0.8 }],
    ["vaso_leche", "vaso de leche", L("leche|glass of milk"), "Vaso de vidrio con leche.", { forma: "vaso", mat: "vidrio", color: "#eef6f6", alto: 0.12, radio: 0.034, bebida: "#f6f4ee", nivel: 0.85 }],
    ["vaso_chicha", "vaso de chicha morada", L("chicha morada|refresco morado"), "Vaso de vidrio con chicha morada.", { forma: "vaso", mat: "vidrio", color: "#eef6f6", alto: 0.13, radio: 0.036, bebida: "#4a1440", nivel: 0.8 }],
    ["copa_cristal", "copa de cristal", L("copa|goblet"), "Copa de cristal con pie alto, vacía.", { forma: "copa", mat: "vidrio", color: "#e8f2f4", alto: 0.18, radio: 0.042, pared: 0.002 }],
    ["copa_vino", "copa de vino", L("copa con vino|vino de caná|wine cup"), "Copa con vino tinto, para la escena de las bodas de Caná.", { forma: "copa", mat: "vidrio", color: "#e8f2f4", alto: 0.18, radio: 0.042, pared: 0.002, bebida: "#6b0f1f", nivel: 0.8, fondoLiquido: 0.47 }],
    ["copa_metal", "copa de metal", L("cáliz|copa dorada|chalice"), "Copa de metal dorado con pie.", { forma: "copa", mat: "oro", color: "#c9a24a", alto: 0.17, radio: 0.045, pared: 0.003 }],
    ["tazon_sopa", "tazón", L("plato hondo con asa|tazón de sopa|soup bowl"), "Tazón de cerámica para sopa o avena.", { forma: "tazon", alto: 0.075, radio: 0.065, color: "#f1d9a6", bebida: "#d7a24a", nivel: 0.7 }],
    ["vaso_plastico", "vaso de plástico", L("vaso descartable|plastic cup"), "Vaso de plástico rojo de fiesta.", { forma: "vaso", mat: "plastico", color: "#c8312c", alto: 0.12, radio: 0.045, pared: 0.0015 }],
  ]),
  ...lote("plato", "cocina", "mesa", [
    ["plato", "plato", L("plato llano|plate|dish"), "Plato llano de cerámica blanca.", {}],
    ["plato_borde", "plato con borde azul", L("plato decorado|plate with rim"), "Plato blanco con filo azul.", { borde: "#2f5f9f" }],
    ["plato_hondo", "plato hondo", L("plato sopero|deep plate|soup plate"), "Plato hondo para sopa.", { tipo: "hondo", radio: 0.11 }],
    ["plato_barro", "plato de barro", L("plato de arcilla|clay plate"), "Plato rústico de barro cocido.", { mat: "barro", color: "#b06a42", radio: 0.14 }],
    ["fuente", "fuente", L("fuente de servir|serving platter"), "Fuente grande para servir.", { tipo: "fuente", radio: 0.2, alto: 0.04, color: "#f0ebe0", borde: "#a88b4a" }],
    ["bandeja", "bandeja", L("charola|tray"), "Bandeja de madera con asas caladas.", { tipo: "bandeja", mat: "madera_pulida", color: "#a6774a" }, "mano"],
    ["bandeja_metal", "bandeja de metal", L("charola metálica|metal tray"), "Bandeja rectangular de acero.", { tipo: "bandeja", mat: "metal", color: "#c2c7cc", ancho: 0.5, fondo: 0.35 }, "mano"],
    ["tabla_picar", "tabla de picar", L("tabla de cocina|cutting board"), "Tabla de picar de madera con mango.", { tipo: "tabla", mat: "madera", color: "#c49462" }],
  ]),
  ...lote("olla", "cocina", "mano", [
    ["olla", "olla", L("olla de metal|cooking pot|pot"), "Olla de acero con tapa y dos asas.", {}, "mesa"],
    ["olla_grande", "olla grande", L("olla de sopa|olla de restaurante|stock pot"), "Olla alta de aluminio con tapa.", { radio: 0.18, alto: 0.28, asaMetal: true, color: "#c9ccd0" }, "mesa"],
    ["olla_sopa", "olla con sopa", L("olla destapada|pot of soup"), "Olla abierta llena de sopa caliente.", { tapa: false, contenido: "#d9a441", color: "#a8adb3" }, "mesa"],
    ["olla_roja", "olla esmaltada", L("olla roja|enamel pot"), "Olla esmaltada roja con tapa de vidrio.", { mat: "pintura", color: "#b52f26", tapaVidrio: true }, "mesa"],
    ["cacerola", "cacerola", L("cazo|saucepan"), "Cacerola de acero con mango largo y tapa.", { tipo: "cacerola", radio: 0.09, alto: 0.1 }],
    ["sarten", "sartén", L("sarten|frying pan|pan"), "Sartén antiadherente con mango negro.", { tipo: "sarten", radio: 0.13, alto: 0.045 }],
    ["tetera", "tetera", L("tetera de cerámica|teapot"), "Tetera de cerámica con pico, asa y tapa.", { tipo: "tetera", radio: 0.075, alto: 0.13, mat: "ceramica", color: "#f0ece2" }, "mesa"],
    ["pava", "pava de agua", L("hervidor de metal|tetera de metal|kettle"), "Tetera de metal con asa arriba para hervir agua en la cocina.", { tipo: "hervidor", radio: 0.1, alto: 0.15, color: "#c4c9cf" }],
  ]),
  ...lote("cubierto", "cocina", "mano", [
    ["cuchara", "cuchara", L("cuchara sopera|spoon"), "Cuchara de acero.", { tipo: "cuchara" }],
    ["tenedor", "tenedor", L("trinche|fork"), "Tenedor de acero de cuatro dientes.", { tipo: "tenedor" }],
    ["cuchillo_mesa", "cuchillo de mesa", L("cuchillo de untar|butter knife|table knife"), "Cuchillo de mesa de punta redonda.", { tipo: "cuchillo", largo: 0.21 }],
    ["cucharon", "cucharón", L("cucharón de sopa|ladle"), "Cucharón de acero para servir sopa.", { tipo: "cucharon", largo: 0.3 }],
    ["cuchara_palo", "cuchara de palo", L("cuchara de madera|wooden spoon"), "Cuchara de madera para cocinar.", { tipo: "cuchara", largo: 0.3, mat: "madera", color: "#c89660", mango: "#c89660" }],
    ["espatula", "espátula", L("paleta de cocina|spatula|turner"), "Espátula de cocina con mango de madera.", { tipo: "espatula", largo: 0.3, mango: "#6e4527" }],
    ["batidor", "batidor de globo", L("batidor|whisk"), "Batidor de varillas de metal.", { tipo: "batidor", largo: 0.26 }],
  ]),
  ...lote("rodillo", "cocina", "mano", [
    ["rodillo", "rodillo de amasar", L("palote|uslero|rolling pin"), "Rodillo de madera para amasar con dos mangos.", {}],
  ]),
  ...lote("botella", "cocina", "mano", [
    ["botella_agua", "botella de agua", L("botella de plástico|water bottle|bottle"), "Botella de plástico transparente con agua y tapa azul.", { mat: "vidrio", color: "#d9ecf4", liquido: "#a5d0e2", nivel: 0.82, colorTapa: "#2a62b8", etiqueta: "#2a62b8" }],
    ["botella_vidrio", "botella de vidrio", L("botella verde|glass bottle"), "Botella de vidrio verde con corcho.", { mat: "vidrio", color: "#4f8a5a", tapa: false, alto: 0.3 }],
    ["botella_aceite", "botella de aceite", L("aceite|oil bottle"), "Botella de aceite de cocina dorado con tapa amarilla.", { mat: "vidrio", color: "#efe2a0", liquido: "#e3b52d", nivel: 0.75, colorTapa: "#e8c12a", etiqueta: "#2f7f3a", alto: 0.29, radio: 0.04 }],
    ["botella_leche", "botella de leche", L("leche en botella|milk bottle"), "Botella de vidrio con leche y tapa.", { forma: "frasco", mat: "vidrio", color: "#f7f5ef", alto: 0.22, radio: 0.042, colorTapa: "#3a74b8", liquido: "#f7f6f0", nivel: 0.85 }],
    ["galonera", "galonera de agua", L("bidón|galón|water jug"), "Galonera de plástico con agua, con asa.", { forma: "frasco", mat: "vidrio", color: "#cfe6f2", liquido: "#a5d0e2", nivel: 0.78, alto: 0.32, radio: 0.09, asa: true, colorTapa: "#2a62b8" }],
    ["salero", "salero", L("salt shaker"), "Salero de vidrio con tapa metálica.", { forma: "frasco", mat: "vidrio", color: "#f4f4f2", liquido: "#fbfbf8", nivel: 0.6, alto: 0.08, radio: 0.02, matTapa: "metal", colorTapa: "#c8cdd2" }],
    ["pimentero", "pimentero", L("pepper shaker"), "Pimentero de vidrio con pimienta negra.", { forma: "frasco", mat: "vidrio", color: "#f4f4f2", liquido: "#3a3330", nivel: 0.6, alto: 0.08, radio: 0.02, matTapa: "metal", colorTapa: "#c8cdd2" }],
    ["frasco_miel", "frasco de miel", L("miel|honey jar"), "Frasco de vidrio con miel dorada.", { forma: "frasco", mat: "vidrio", color: "#f2e7c4", liquido: "#d9921a", nivel: 0.8, alto: 0.12, radio: 0.045, colorTapa: "#c9a24a", matTapa: "metal" }],
  ]),
  ...lote("electro", "cocina", "suelo", [
    ["refrigeradora", "refrigeradora", L("refrigerador|nevera|heladera|refri|fridge"), "Refrigeradora blanca de dos puertas con manijas metálicas.", { tipo: "refrigeradora" }],
    ["cocina_estufa", "cocina a gas", L("estufa|cocina de cuatro hornillas|stove|oven"), "Cocina a gas de cuatro hornillas con horno.", { tipo: "cocina" }],
    ["lavadero", "lavadero de cocina", L("fregadero|lavaplatos|kitchen sink"), "Mueble con lavadero de acero y caño.", { tipo: "lavadero" }],
    ["microondas", "microondas", L("horno microondas|microwave"), "Horno microondas con puerta de vidrio oscuro y panel.", { tipo: "microondas" }, "mesa"],
    ["licuadora", "licuadora", L("blender|licuadora con jugo"), "Licuadora con vaso de vidrio y batido de fresa.", { tipo: "licuadora", bebida: "#e26a7a" }, "mesa"],
    ["tostadora", "tostadora", L("toaster|tostador"), "Tostadora con dos panes dorados asomando.", { tipo: "tostadora", color: "#c8cdd2", mat: "metal" }, "mesa"],
    ["cafetera", "cafetera eléctrica", L("cafetera de goteo|coffee maker"), "Cafetera eléctrica negra con jarra de café.", { tipo: "cafetera" }, "mesa"],
    ["hervidor", "hervidor eléctrico", L("tetera eléctrica|electric kettle"), "Hervidor eléctrico blanco sobre su base.", { tipo: "hervidor" }, "mesa"],
  ]),
];
export { FAMILIAS };
