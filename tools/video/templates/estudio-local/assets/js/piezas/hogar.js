/* Piezas: hogar y muebles (sillas, mesas, sofás, camas, muebles con puertas y cajones, estantes,
 * alfombras, cuadros, espejos, puertas, ventanas, cortinas, relojes, televisores…). */
import { G, M, PI, TAU, lote, patas, variar } from "./base.js";

// Libros de colores en una fila (para estantes): ancho disponible w, profundidad d, alto máx h
export function filaLibros(b, R, x0, y0, z0, w, d, h, inclinar = true) {
  const cols = ["#7a2e2e", "#2e4a7a", "#2f6b46", "#c9a227", "#5b3f72", "#2a2a2a", "#b85c38", "#e8e2d0", "#3c6e8f", "#8c6d46"];
  let x = x0;
  while (x < x0 + w - 0.03) {
    const g = 0.02 + R() * 0.035, a = h * (0.7 + R() * 0.3), p = d * (0.75 + R() * 0.2);
    if (x + g > x0 + w) break;
    const c = cols[Math.floor(R() * cols.length)];
    b.pon(M(R() < 0.5 ? "papel" : "cuero", c), G.caja(g, a, p), x + g / 2, y0 + a / 2, z0);
    x += g + 0.002;
    if (inclinar && R() < 0.06) { b.pon(M("papel", cols[(Math.floor(R() * 10))]), G.caja(0.03, a * 0.95, p), x + 0.06, y0 + a * 0.48, z0, { rz: -0.35 }); x += 0.12; }
  }
}

const FAMILIAS = {
  silla(b, p, R) {
    const t = p.tipo || "cocina", W = p.ancho ?? 0.44, D = p.fondo ?? 0.44, H = p.asiento ?? 0.46, RB = p.respaldo ?? 0.45;
    const mad = M(p.mat || "madera", p.color || "#8a5a35"), tela = M("tela", p.color2 || "#4a5a6a");
    const met = M("metal", p.color2 || "#9aa0a6"), neg = M("plastico", "#26282b");
    if (t === "cocina" || t === "comedor" || t === "mecedora") {
      const y = H - 0.02;
      b.pon(mad, G.caja(W, 0.035, D, 0.006), 0, y, 0);
      if (t === "comedor") b.pon(tela, G.caja(W - 0.03, 0.05, D - 0.03, 0.02), 0, y + 0.04, 0.005);
      const r = 0.018, alto = t === "mecedora" ? RB + 0.1 : RB;
      for (const sx of [-1, 1]) {
        b.pon(mad, G.caja(r * 2, y, r * 2), sx * (W / 2 - r), y / 2, D / 2 - r);
        b.pon(mad, G.caja(r * 2, y + alto, r * 2, 0.004), sx * (W / 2 - r), (y + alto) / 2, -D / 2 + r, { rx: -0.04 });
        b.pon(mad, G.caja(r * 1.4, r * 1.4, D - r * 2), sx * (W / 2 - r), 0.16, 0);
      }
      b.pon(mad, G.caja(W - r * 2, r * 1.4, r * 1.4), 0, 0.2, D / 2 - r);
      // respaldo: travesaños o barrotes
      const zb = -D / 2 + r - 0.02;
      if (p.barrotes) {
        for (let i = 0; i < p.barrotes; i++) b.pon(mad, G.caja(0.022, alto * 0.62, 0.016), (i - (p.barrotes - 1) / 2) * ((W - 0.08) / p.barrotes), y + alto * 0.5, zb - 0.01, { rx: -0.04 });
        b.pon(mad, G.caja(W - r * 2, 0.07, 0.022, 0.006), 0, y + alto - 0.05, zb - 0.02, { rx: -0.04 });
      } else if (t === "comedor") {
        b.pon(tela, G.caja(W - 0.06, alto * 0.7, 0.04, 0.015), 0, y + alto * 0.55, zb - 0.01, { rx: -0.04 });
      } else {
        for (let i = 0; i < 3; i++) b.pon(mad, G.caja(W - r * 2, 0.055, 0.018, 0.005), 0, y + alto * (0.45 + i * 0.22), zb - 0.015, { rx: -0.04 });
      }
      if (t === "mecedora") {
        for (const sx of [-1, 1]) {
          const pts = [];
          for (let i = 0; i <= 10; i++) { const z = -0.42 + (0.84 * i) / 10; pts.push([sx * (W / 2 - r), 0.015 + 0.9 * z * z * 0.35, z]); }
          b.pon(mad, G.tubo(pts, 0.016, 24, 6), 0, 0, 0);
          b.pon(mad, G.caja(0.05, 0.025, D * 0.9, 0.008), sx * (W / 2 + 0.01), y + 0.22, 0.02);
          b.pon(mad, G.cil(0.012, 0.012, 0.22, 6), sx * (W / 2 + 0.01), y + 0.11, D / 2 - 0.04);
        }
      }
    } else if (t === "oficina") {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        b.en(0, 0, 0, { ry: a }, () => {
          b.pon(neg, G.caja(0.045, 0.035, 0.3, 0.012), 0, 0.075, 0.15);
          b.pon(neg, G.cil(0.025, 0.025, 0.03, 10), 0, 0.03, 0.29, { rz: PI / 2 });
          b.pon(neg, G.caja(0.02, 0.03, 0.02), 0, 0.055, 0.29);
        });
      }
      b.pon(M("cromo", "#d0d3d6"), G.cil(0.022, 0.026, 0.33, 12), 0, 0.25, 0);
      b.pon(neg, G.cil(0.03, 0.035, 0.05, 12), 0, 0.12, 0);
      b.pon(neg, G.caja(0.32, 0.03, 0.28), 0, H - 0.07, 0);
      b.pon(tela, G.caja(W + 0.04, 0.08, D + 0.04, 0.035), 0, H - 0.02, 0.02);
      b.pon(neg, G.caja(0.06, 0.32, 0.03, 0.01), 0, H + 0.06, -D / 2 - 0.02, { rx: -0.12 });
      b.pon(tela, G.caja(W - 0.02, RB + 0.12, 0.07, 0.03), 0, H + 0.1 + (RB + 0.12) / 2, -D / 2 - 0.04, { rx: -0.1 });
      if (p.brazos !== false) for (const sx of [-1, 1]) {
        b.pon(neg, G.caja(0.03, 0.2, 0.04, 0.008), sx * (W / 2 + 0.03), H + 0.09, -0.02);
        b.pon(neg, G.caja(0.06, 0.03, 0.24, 0.012), sx * (W / 2 + 0.03), H + 0.2, 0.0);
      }
    } else if (t === "sillon") {
      const L = M("madera_pulida", "#4a3020");
      patas(b, L, W + 0.3, D + 0.1, 0.1, 0.022, { afinar: 0.6 });
      b.pon(tela, G.caja(W + 0.3, 0.2, D + 0.1, 0.04), 0, 0.2, 0);
      b.pon(tela, G.caja(W - 0.02, 0.14, D - 0.05, 0.06), 0, 0.36, 0.06);
      for (const sx of [-1, 1]) b.pon(tela, G.caja(0.15, 0.36, D + 0.1, 0.06), sx * (W / 2 + 0.075), 0.38, 0);
      b.pon(tela, G.caja(W + 0.3, RB + 0.25, 0.18, 0.07), 0, 0.3 + (RB + 0.25) / 2, -D / 2 - 0.02, { rx: -0.1 });
    } else if (t === "taburete" || t === "bar") {
      const rs = W / 2;
      b.pon(t === "bar" ? tela : mad, G.cil(rs, rs * 0.96, 0.045, 24), 0, H - 0.022, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + PI / 4;
        b.pon(t === "bar" ? met : mad, G.barra([Math.cos(a) * rs * 0.6, H - 0.04, Math.sin(a) * rs * 0.6], [Math.cos(a) * rs * 1.05, 0, Math.sin(a) * rs * 1.05], 0.016, 8), 0, 0, 0);
      }
      b.pon(t === "bar" ? met : mad, G.toro(rs * 0.85, 0.01, 6, 24), 0, H * 0.35, 0, { rx: PI / 2 });
      if (t === "bar") {
        b.pon(met, G.barra([-rs * 0.7, H, -rs * 0.7], [-rs * 0.7, H + 0.3, -rs * 0.85], 0.012), 0, 0, 0);
        b.pon(met, G.barra([rs * 0.7, H, -rs * 0.7], [rs * 0.7, H + 0.3, -rs * 0.85], 0.012), 0, 0, 0);
        b.pon(tela, G.caja(rs * 1.7, 0.1, 0.04, 0.015), 0, H + 0.3, -rs * 0.88, { rx: -0.1 });
      }
    } else if (t === "escolar" || t === "paleta") {
      const madC = M("madera_pulida", p.color || "#c8955a"), tubo = M("metal", p.color2 || "#3d5a80");
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 - 0.02);
        b.pon(tubo, G.tubo([[x, 0, D / 2 - 0.03], [x, H - 0.03, D / 2 - 0.03], [x, H - 0.03, -D / 2 + 0.03], [x, H + RB, -D / 2 - 0.02]], 0.012, 24, 6), 0, 0, 0);
        b.pon(tubo, G.barra([x, 0, -D / 2 + 0.03], [x, H - 0.03, -D / 2 + 0.03], 0.012), 0, 0, 0);
        b.pon(tubo, G.barra([x, 0.005, -D / 2 + 0.03], [x, 0.005, D / 2 - 0.03], 0.011), 0, 0, 0);
      }
      b.pon(madC, G.caja(W - 0.01, 0.018, D - 0.04, 0.006), 0, H - 0.01, 0);
      b.pon(madC, G.caja(W - 0.02, RB * 0.45, 0.016, 0.006), 0, H + RB * 0.7, -D / 2 - 0.0, { rx: -0.08 });
      if (t === "paleta") {
        b.pon(tubo, G.barra([W / 2 - 0.02, H - 0.03, -0.1], [W / 2 + 0.04, H + 0.22, -0.05], 0.011), 0, 0, 0);
        b.pon(madC, G.extru([[0, 0], [0.3, 0], [0.34, 0.2], [0.28, 0.42], [0.06, 0.42], [0, 0.2]], 0.018, 0.003), W / 2 - 0.12, H + 0.23, 0.12, { rx: -PI / 2, ry: 0 });
      }
    } else if (t === "plegable") {
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 - 0.015);
        b.pon(met, G.barra([x, 0, D / 2], [x, H + RB, -D / 2 - 0.05], 0.011), 0, 0, 0);
        b.pon(met, G.barra([x, 0, -D / 2 + 0.03], [x, H - 0.02, D / 2 - 0.08], 0.011), 0, 0, 0);
      }
      b.pon(M("plastico", p.color || "#5a5f66"), G.caja(W - 0.02, 0.02, D - 0.06, 0.008), 0, H - 0.01, 0);
      b.pon(M("plastico", p.color || "#5a5f66"), G.caja(W - 0.02, 0.15, 0.02, 0.008), 0, H + RB * 0.8, -D / 2 + 0.0, { rx: -0.26 });
    } else if (t === "jardin") {
      const pl = M("plastico", p.color || "#f2f1ec");
      b.pon(pl, G.caja(W, 0.04, D, 0.018), 0, H - 0.02, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(pl, G.cil(0.022, 0.03, H, 10), sx * (W / 2 - 0.02), H / 2 - 0.01, sz * (D / 2 - 0.02), { rz: sx * 0.07, rx: -sz * 0.07 });
      b.pon(pl, G.extru([[-W / 2, 0], [W / 2, 0], [W / 2 + 0.01, RB * 0.8], [0, RB * 1.0], [-W / 2 - 0.01, RB * 0.8]], 0.025, 0.008, [[[-W * 0.3, RB * 0.25], [W * 0.3, RB * 0.25], [W * 0.3, RB * 0.32], [-W * 0.3, RB * 0.32]], [[-W * 0.3, RB * 0.45], [W * 0.3, RB * 0.45], [W * 0.3, RB * 0.52], [-W * 0.3, RB * 0.52]]]), 0, H, -D / 2 - 0.0, { rx: -0.14 });
      for (const sx of [-1, 1]) b.pon(pl, G.caja(0.04, 0.025, D * 0.9, 0.01), sx * (W / 2 + 0.01), H + 0.22, 0.0);
      for (const sx of [-1, 1]) b.pon(pl, G.caja(0.03, 0.22, 0.04, 0.01), sx * (W / 2 + 0.01), H + 0.11, D / 2 - 0.06);
    } else if (t === "bebe") {
      const pl = M("plastico", p.color || "#f4f2ec");
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(met, G.barra([sx * 0.2, H - 0.02, sz * 0.15], [sx * 0.3, 0, sz * 0.3], 0.013), 0, 0, 0);
      b.pon(pl, G.caja(0.36, 0.05, 0.34, 0.02), 0, H, 0);
      b.pon(pl, G.caja(0.36, 0.4, 0.05, 0.025), 0, H + 0.22, -0.16, { rx: -0.12 });
      for (const sx of [-1, 1]) b.pon(pl, G.caja(0.04, 0.16, 0.3, 0.015), sx * 0.18, H + 0.1, 0);
      b.pon(pl, G.caja(0.5, 0.025, 0.24, 0.015), 0, H + 0.2, 0.23);
    } else if (t === "playa") {
      const tl = M("tela", p.color2 || "#2f7fbf");
      for (const sx of [-1, 1]) {
        const x = sx * 0.27;
        b.pon(mad, G.barra([x, 0, -0.45], [x, 0.85, 0.05], 0.014), 0, 0, 0);
        b.pon(mad, G.barra([x, 0, 0.35], [x, 0.35, -0.25], 0.014), 0, 0, 0);
        b.pon(mad, G.barra([x, 0, -0.05], [x, 0.42, 0.4], 0.014), 0, 0, 0);
      }
      b.pon(tl, G.extru([[0.4, 0.4], [0.18, 0.24], [0.0, 0.25], [-0.2, 0.45], [-0.42, 0.82], [-0.4, 0.84], [-0.18, 0.47], [0.0, 0.28], [0.18, 0.27], [0.4, 0.43]], 0.5, 0, null, 6), 0, 0, 0, { ry: PI / 2 });
    }
    b.extra.asiento = H;
  },

  mesa(b, p, R) {
    const t = p.tipo || "rect", W = p.ancho ?? 1.4, D = p.fondo ?? 0.85, H = p.alto ?? 0.75, e = p.grosor ?? 0.035;
    const mad = M(p.mat || "madera", p.color || "#9a6b43"), pata = M(p.matPatas || p.mat || "madera", p.color2 || p.color || "#9a6b43");
    if (t === "redonda" || t === "pedestal") {
      b.pon(mad, G.cil(W / 2, W / 2, e, 40), 0, H - e / 2, 0);
      b.pon(mad, G.cil(W / 2 - 0.02, W / 2 - 0.03, 0.06, 40), 0, H - e - 0.03, 0);
      if (t === "pedestal") {
        b.pon(pata, G.torno([[0.06, 0], [0.05, 0.1], [0.035, 0.2], [0.05, H * 0.5], [0.035, H - 0.1], [0.05, H - e]], 16), 0, 0, 0);
        for (let i = 0; i < (p.pies || 3); i++) b.en(0, 0, 0, { ry: (i / (p.pies || 3)) * TAU }, () => b.pon(pata, G.caja(0.05, 0.05, W * 0.3, 0.012), 0, 0.025, W * 0.15));
      } else patas(b, pata, W * 0.72, W * 0.72, H - e, 0.025, { cuadradas: !!p.cuadradas });
    } else {
      b.pon(mad, G.caja(W, e, D, Math.min(0.008, e * 0.3)), 0, H - e / 2, 0);
      b.pon(pata, G.caja(W - 0.1, 0.07, D - 0.1), 0, H - e - 0.035, 0);
      const r = p.pataR ?? 0.028;
      if (p.caballete) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) b.pon(pata, G.barra([sx * (W / 2 - 0.15), H - e, sz * 0.05], [sx * (W / 2 - 0.15), 0, sz * (D / 2 - 0.08)], r), 0, 0, 0);
        }
        b.pon(pata, G.caja(W - 0.3, 0.05, 0.05), 0, 0.25, 0);
      } else patas(b, pata, W - 0.06, D - 0.06, H - e, r, { cuadradas: !!p.cuadradas, afinar: p.afinar ?? 0.75, dentro: 0.03 });
      if (p.cajon) b.pon(M("madera_pulida", p.color || "#9a6b43"), G.caja(W * 0.4, 0.07, 0.01), 0, H - e - 0.04, D / 2 - 0.045);
      if (p.repisa) b.pon(mad, G.caja(W - 0.1, 0.02, D - 0.1), 0, H * 0.25, 0);
      if (p.mantel) {
        const mt = M("tela", p.mantel);
        b.pon(mt, G.caja(W + 0.02, 0.004, D + 0.02), 0, H + 0.002, 0);
        b.pon(mt, G.caja(W + 0.02, 0.16, 0.004), 0, H - 0.08, D / 2 + 0.012);
        b.pon(mt, G.caja(W + 0.02, 0.16, 0.004), 0, H - 0.08, -D / 2 - 0.012);
        b.pon(mt, G.caja(0.004, 0.16, D + 0.02), W / 2 + 0.012, H - 0.08, 0);
        b.pon(mt, G.caja(0.004, 0.16, D + 0.02), -W / 2 - 0.012, H - 0.08, 0);
      }
      if (p.bancas) {
        for (const sz of [-1, 1]) {
          b.pon(mad, G.caja(W, 0.035, 0.28, 0.006), 0, 0.44, sz * (D / 2 + 0.25));
          for (const sx of [-1, 1]) b.pon(pata, G.caja(0.05, 0.42, 0.05), sx * (W / 2 - 0.15), 0.21, sz * (D / 2 + 0.25));
        }
      }
    }
    b.superficie = { y: H + (p.mantel ? 0.004 : 0), ancho: W, fondo: t === "redonda" || t === "pedestal" ? W : D };
  },

  sofa(b, p, R) {
    const n = p.plazas ?? 3, W = 0.62 * n + 0.36, D = p.fondo ?? 0.9, tela = M(p.mat || "tela", p.color || "#6d7f8c"), pata = M("madera_pulida", "#3b2a1d");
    const hb = 0.12, ha = 0.42;
    patas(b, pata, W - 0.04, D - 0.04, hb, 0.022, { afinar: 0.6 });
    b.pon(tela, G.caja(W, 0.18, D, 0.03), 0, hb + 0.09, 0);
    const cw = (W - 0.36) / n;
    for (let i = 0; i < n; i++) b.pon(tela, G.caja(cw - 0.01, 0.13, D - 0.26, 0.05), -W / 2 + 0.18 + cw * (i + 0.5), hb + 0.24, 0.1);
    for (let i = 0; i < n; i++) b.pon(tela, G.caja(cw - 0.02, 0.42, 0.16, 0.07), -W / 2 + 0.18 + cw * (i + 0.5), hb + 0.48, -D / 2 + 0.24, { rx: -0.16 });
    b.pon(tela, G.caja(W, 0.62, 0.18, 0.06), 0, hb + 0.31, -D / 2 + 0.09);
    for (const sx of [-1, 1]) b.pon(tela, G.caja(0.18, ha + 0.02, D, p.brazoRedondo ? 0.08 : 0.04), sx * (W / 2 - 0.09), hb + 0.21 + 0.01 + ha / 2 - 0.2 + 0.1, 0);
    if (p.ele) {
      b.pon(tela, G.caja(0.9, 0.18, 1.0, 0.03), W / 2 - 0.45, hb + 0.09, D / 2 + 0.5);
      b.pon(tela, G.caja(0.88, 0.13, 0.98, 0.05), W / 2 - 0.45, hb + 0.24, D / 2 + 0.48);
    }
    if (p.cojines) for (let i = 0; i < p.cojines; i++) b.pon(M("tela", p.color2 || "#d9b36b"), G.caja(0.38, 0.36, 0.12, 0.06), (i - (p.cojines - 1) / 2) * 0.7, hb + 0.5, -D / 2 + 0.33, { rx: -0.25, rz: (R() - 0.5) * 0.3 });
  },

  cama(b, p, R) {
    const t = p.tipo || "cama", W = p.ancho ?? 1.4, L = p.largo ?? 2.0, mad = M(p.mat || "madera", p.color || "#8a5a35");
    const sab = M("tela", p.color2 || "#e9e6df"), col = M("tela", p.colcha || "#5b7fa6"), alm = M("tela", "#f4f2ee");
    const colchon = (y, w, l) => {
      b.pon(sab, G.caja(w - 0.04, 0.2, l - 0.05, 0.05), 0, y + 0.1, 0);
      b.pon(col, G.caja(w, 0.06, l * 0.68, 0.03), 0, y + 0.2, l * 0.16);
      b.pon(col, G.caja(w + 0.02, 0.25, 0.03, 0.01), 0, y + 0.08, l / 2 - 0.0);
      for (const sx of [-1, 1]) b.pon(col, G.caja(0.03, 0.25, l * 0.68, 0.01), sx * (w / 2), y + 0.08, l * 0.16);
      const n = w > 1.1 ? 2 : 1;
      for (let i = 0; i < n; i++) b.pon(alm, G.caja(n === 2 ? w * 0.42 : w * 0.7, 0.12, 0.38, 0.06), (i - (n - 1) / 2) * w * 0.48, y + 0.25, -l / 2 + 0.26, { rx: -0.15 });
    };
    if (t === "cuna") {
      const Wc = 0.7, Lc = 1.25, Hc = 0.95, blanco = M("madera_pulida", p.color || "#f1ede4");
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(blanco, G.caja(0.045, Hc, 0.045, 0.008), sx * (Lc / 2), Hc / 2, sz * (Wc / 2));
      for (const sz of [-1, 1]) {
        for (const yy of [0.32, Hc - 0.04]) b.pon(blanco, G.caja(Lc, 0.04, 0.035), 0, yy, sz * (Wc / 2));
        for (let i = 1; i < 12; i++) b.pon(blanco, G.cil(0.011, 0.011, Hc - 0.36, 6), -Lc / 2 + (Lc * i) / 12, (Hc + 0.28) / 2, sz * (Wc / 2));
      }
      for (const sx of [-1, 1]) b.pon(blanco, G.caja(0.03, Hc - 0.3, Wc, 0.008), sx * (Lc / 2), (Hc + 0.3) / 2, 0);
      b.pon(sab, G.caja(Lc - 0.06, 0.1, Wc - 0.06, 0.03), 0, 0.39, 0);
      b.pon(col, G.caja(Lc * 0.5, 0.04, Wc - 0.08, 0.02), 0.25, 0.46, 0);
      return;
    }
    if (t === "litera") {
      const Wl = 0.95, Ll = 2.0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.07, 1.75, 0.07, 0.008), sx * (Wl / 2 + 0.03), 0.875, sz * (Ll / 2 + 0.03));
      for (const y of [0.25, 1.15]) {
        b.pon(mad, G.caja(Wl + 0.1, 0.08, Ll, 0.01), 0, y, 0);
        b.en(0, y + 0.04, 0, null, () => colchon(0, Wl, Ll - 0.04));
      }
      for (const sx of [-1, 1]) b.pon(mad, G.caja(0.03, 0.15, Ll * 0.7, 0.008), sx * (Wl / 2 + 0.03), 1.55, -0.2);
      const xe = Wl / 2 + 0.06;
      for (const zz of [Ll / 2 - 0.1, Ll / 2 - 0.45]) b.pon(mad, G.caja(0.035, 1.7, 0.04), xe, 0.85, zz);
      for (let i = 1; i < 6; i++) b.pon(mad, G.cil(0.015, 0.015, 0.35, 6), xe, i * 0.3, Ll / 2 - 0.275, { rx: PI / 2 });
      return;
    }
    const hc = t === "catre" ? 0.4 : 0.3;
    patas(b, mad, W + 0.04, L + 0.04, hc, 0.035, { cuadradas: true, dentro: 0.04 });
    b.pon(mad, G.caja(W + 0.06, 0.16, L + 0.04, 0.01), 0, hc + 0.0, 0);
    b.en(0, hc + 0.08, 0, null, () => colchon(0, W, L));
    if (t !== "catre") {
      b.pon(mad, G.caja(W + 0.1, p.cabecera ?? 0.9, 0.06, 0.02), 0, (p.cabecera ?? 0.9) / 2 + 0.05, -L / 2 - 0.03);
      if (p.piecera) b.pon(mad, G.caja(W + 0.1, 0.45, 0.05, 0.02), 0, 0.27, L / 2 + 0.03);
    }
  },

  // Muebles cerrados: ropero, cómoda, velador, aparador, vitrina, zapatera, cajonera.
  mueble(b, p, R) {
    const W = p.ancho ?? 1, H = p.alto ?? 1.9, D = p.fondo ?? 0.55, mad = M(p.mat || "madera", p.color || "#a37a52");
    const frente = M(p.matFrente || p.mat || "madera", p.color2 || p.color || "#a37a52"), tir = M(p.tirador || "metal", p.colorTirador || "#c9b48a");
    const zocalo = p.patas ? 0.12 : 0.06;
    if (p.patas) patas(b, mad, W - 0.04, D - 0.04, zocalo, 0.02, { afinar: 0.6 });
    else b.pon(mad, G.caja(W - 0.04, zocalo, D - 0.04), 0, zocalo / 2, -0.01);
    // casco hueco: costados, fondo, techo y piso (los nichos abiertos se ven por dentro)
    const hc = H - zocalo;
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.02, hc, D - 0.02), sx * (W / 2 - 0.01), zocalo + hc / 2, -0.01);
    b.pon(mad, G.caja(W - 0.04, hc, 0.012), 0, zocalo + hc / 2, -D / 2 + 0.006);
    b.pon(mad, G.caja(W - 0.04, 0.02, D - 0.02), 0, zocalo + 0.01, -0.01);
    b.pon(mad, G.caja(W + 0.03, 0.03, D + 0.02, 0.008), 0, H + 0.015, 0);
    const zf = D / 2 - 0.0, hh = H - zocalo - 0.03;
    // filas: [{ tipo: 'cajon'|'puertas'|'vidrio'|'abierto', alto: fracción, n }]
    const filas = p.filas || [{ tipo: "puertas", alto: 1, n: 2 }];
    let y = zocalo + 0.015;
    for (const f of filas) {
      const fh = hh * f.alto, n = f.n || 1, cw = (W - 0.04) / n;
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + 0.02 + cw * (i + 0.5);
        if (f.tipo === "abierto") {
          b.pon(mad, G.caja(cw, 0.02, D - 0.04), x, y + 0.01, -0.01);
          if (p.libros) filaLibros(b, R, x - cw / 2 + 0.02, y + 0.02, -0.02, cw - 0.04, D * 0.7, fh - 0.06);
          continue;
        }
        // las filas cerradas llevan su propio estante encima y debajo
        b.pon(mad, G.caja(cw, 0.02, D - 0.04), x, y + fh - 0.01, -0.01);
        if (f.tipo === "vidrio") {
          b.pon(frente, G.caja(cw - 0.01, fh - 0.01, 0.02, 0.004), x, y + fh / 2, zf + 0.005);
          b.pon(M("vidrio", "#bcd4dc"), G.caja(cw - 0.09, fh - 0.09, 0.012), x, y + fh / 2, zf + 0.017);
          b.pon(M("ceramica", "#f2efe8"), G.cil(0.1, 0.1, 0.015, 20), x, y + fh * 0.25, zf - 0.12, { rx: PI / 2 - 0.25 });
        } else b.pon(frente, G.caja(cw - 0.012, fh - 0.012, 0.02, 0.004), x, y + fh / 2, zf + 0.005);
        if (f.tipo === "cajon") b.pon(tir, G.caja(Math.min(0.14, cw * 0.4), 0.018, 0.02, 0.006), x, y + fh * 0.62, zf + 0.025);
        else b.pon(tir, G.caja(0.016, Math.min(0.16, fh * 0.3), 0.02, 0.006), x + (n > 1 ? (i % 2 ? -1 : 1) * (cw / 2 - 0.05) : cw / 2 - 0.05), y + fh * (f.alto > 0.5 ? 0.5 : 0.55), zf + 0.025);
      }
      y += fh;
    }
    if (p.espejo) b.pon(M("cromo", "#dfe6ea", { r: 0.03 }), G.caja(W * 0.38, H * 0.45, 0.005), -W / 4 + 0.01, H * 0.55, zf + 0.018);
    b.superficie = { y: H + 0.03, ancho: W, fondo: D };
  },

  estante(b, p, R) {
    const W = p.ancho ?? 0.9, H = p.alto ?? 1.8, D = p.fondo ?? 0.3, n = p.niveles ?? 5, mad = M(p.mat || "madera", p.color || "#b08455");
    if (p.pared) {
      // repisa de pared: tabla con dos ménsulas
      b.pon(mad, G.caja(W, 0.025, D, 0.004), 0, 0.2, 0);
      for (const sx of [-1, 1]) b.pon(M("hierro", "#2b2b2b"), G.extru([[0, 0], [0.02, 0], [0.02, 0.18], [D * 0.9, 0.18], [D * 0.9, 0.2], [0, 0.2]], 0.015), sx * (W / 2 - 0.1), 0, -D / 2, { ry: -PI / 2 });
      if (p.objetos) filaLibros(b, R, -W / 2 + 0.05, 0.213, 0, W * 0.6, D * 0.8, 0.22);
      return;
    }
    const metal = p.metalico;
    const lado = metal ? M("metal", p.color || "#8e959c", { r: 0.5 }) : mad;
    if (metal) for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(lado, G.caja(0.035, H, 0.035), sx * (W / 2 - 0.018), H / 2, sz * (D / 2 - 0.018));
    else {
      for (const sx of [-1, 1]) b.pon(lado, G.caja(0.022, H, D, 0.004), sx * (W / 2 - 0.011), H / 2, 0);
      b.pon(M("madera", "#5a4030"), G.caja(W - 0.03, H - 0.02, 0.006), 0, H / 2, -D / 2 + 0.005);
    }
    for (let i = 0; i < n; i++) {
      const y = 0.06 + ((H - 0.08) * i) / (n - 1);
      b.pon(lado, G.caja(W - (metal ? 0 : 0.04), 0.022, D, 0.003), 0, y, 0);
      if (i < n - 1 && p.libros !== false && !metal) filaLibros(b, R, -W / 2 + 0.03, y + 0.011, 0.01, W - 0.06 - (i % 2) * 0.25, D * 0.85, Math.min(0.3, (H - 0.08) / (n - 1) - 0.04));
      if (i < n - 1 && metal && p.cajas) for (let k = 0; k < 2; k++) b.pon(M("papel", "#b48a5a"), G.caja(W * 0.4, 0.24, D * 0.85, 0.005), (k - 0.5) * W * 0.46, y + 0.13, 0);
    }
  },

  alfombra(b, p, R) {
    const W = p.ancho ?? 2, L = p.largo ?? 1.4, c1 = p.color || "#9b3b2c", c2 = p.color2 || "#e6d3a8", e = 0.012;
    if (p.redonda) {
      b.pon(M("tela", c1), G.cil(W / 2, W / 2, e, 48), 0, e / 2, 0);
      b.pon(M("tela", c2), G.cil(W * 0.38, W * 0.38, e + 0.001, 48), 0, e / 2, 0);
      b.pon(M("tela", c1), G.cil(W * 0.2, W * 0.2, e + 0.002, 40), 0, e / 2, 0);
      return;
    }
    b.pon(M("tela", c1), G.caja(W, e, L), 0, e / 2, 0);
    b.pon(M("tela", c2), G.caja(W - 0.2, e + 0.001, L - 0.2), 0, e / 2, 0);
    b.pon(M("tela", c1), G.caja(W - 0.4, e + 0.002, L - 0.4), 0, e / 2, 0);
    if (p.rombo) b.pon(M("tela", c2), G.caja(L * 0.35, e + 0.003, L * 0.35), 0, e / 2, 0, { ry: PI / 4 });
    if (p.flecos) for (let i = 0; i < 24; i++) for (const sz of [-1, 1]) b.pon(M("tela", c2), G.caja(0.012, 0.004, 0.06), -W / 2 + 0.05 + (i * (W - 0.1)) / 23, 0.002, sz * (L / 2 + 0.03));
  },

  // Cuadro / espejo / pizarra de pared: marco + lámina (paisaje pintado con bloques de color)
  cuadro(b, p, R) {
    const W = p.ancho ?? 0.6, H = p.alto ?? 0.45, m = p.marco ?? 0.04, mc = M(p.matMarco || "madera_pulida", p.color || "#6b4a2b");
    b.pon(mc, G.caja(W, m, 0.03, 0.006), 0, H - m / 2, 0);
    b.pon(mc, G.caja(W, m, 0.03, 0.006), 0, m / 2, 0);
    for (const sx of [-1, 1]) b.pon(mc, G.caja(m, H, 0.03, 0.006), sx * (W / 2 - m / 2), H / 2, 0);
    const iw = W - 2 * m, ih = H - 2 * m;
    if (p.espejo) { b.pon(M("cromo", "#e8eef2", { r: 0.02 }), G.caja(iw, ih, 0.006), 0, H / 2, -0.004); return; }
    if (p.pizarra) {
      b.pon(M("mate", p.pizarra, { r: 0.85 }), G.caja(iw, ih, 0.008), 0, H / 2, -0.004);
      b.pon(mc, G.caja(W * 0.9, 0.02, 0.06), 0, m, 0.03);
      for (let i = 0; i < 4; i++) b.pon(M("mate", "#f2f2ee", { r: 0.9 }), G.caja(iw * (0.15 + R() * 0.35), 0.006, 0.002), -iw * 0.25 + R() * 0.1, H * (0.7 - i * 0.12), 0.002);
      return;
    }
    // paisaje: cielo, montes, campo y sol
    const z = -0.002;
    b.pon(M("mate", p.cielo || "#9cc3e0"), G.caja(iw, ih, 0.004), 0, H / 2, z - 0.004);
    b.pon(M("mate", "#6f8f5a"), G.caja(iw, ih * 0.35, 0.004), 0, m + ih * 0.175, z);
    b.pon(M("mate", "#5c6f80"), G.extru([[-iw / 2, 0], [-iw * 0.2, ih * 0.28], [0, ih * 0.12], [iw * 0.25, ih * 0.35], [iw / 2, 0.05 * ih], [iw / 2, 0]], 0.003), 0, m + ih * 0.33, z - 0.002);
    b.pon(M("mate", "#f2c14e"), G.cil(ih * 0.08, ih * 0.08, 0.004, 20), iw * 0.28, m + ih * 0.8, z, { rx: PI / 2 });
    b.agarre = null;
  },

  puerta(b, p, R) {
    const W = p.ancho ?? 0.9, H = p.alto ?? 2.05, mad = M(p.mat || "madera", p.color || "#7a4e2d"), marco = M("madera", p.color2 || "#e9e3d6");
    b.pon(marco, G.caja(0.07, H + 0.07, 0.12), -W / 2 - 0.035, (H + 0.07) / 2, 0);
    b.pon(marco, G.caja(0.07, H + 0.07, 0.12), W / 2 + 0.035, (H + 0.07) / 2, 0);
    b.pon(marco, G.caja(W + 0.14, 0.07, 0.12), 0, H + 0.035, 0);
    const v = p.ventana;
    b.pon(mad, G.caja(W, H, 0.045, 0.006), 0, H / 2, 0);
    // tableros en relieve
    const filas = v ? [[0.08, 0.42]] : [[0.08, 0.42], [0.55, 0.92]];
    for (const [a, c] of filas) for (const sx of [-1, 1]) b.pon(mad, G.caja(W * 0.34, H * (c - a), 0.012, 0.01), sx * W * 0.21, H * (a + c) / 2, 0.026);
    if (v) b.pon(M("vidrio", "#b9d2dc"), G.caja(W * 0.7, H * 0.36, 0.05), 0, H * 0.74, 0);
    b.pon(M("metal", "#c9b170", { r: 0.25 }), G.esf(0.03, 12, 8), W / 2 - 0.09, H * 0.48, 0.05);
    b.pon(M("metal", "#c9b170", { r: 0.25 }), G.caja(0.04, 0.12, 0.01, 0.004), W / 2 - 0.09, H * 0.48, 0.027);
  },

  ventana(b, p, R) {
    const W = p.ancho ?? 1.2, H = p.alto ?? 1.1, mc = M(p.mat || "pintura", p.color || "#f2efe8"), n = p.hojas ?? 2;
    b.pon(mc, G.caja(W, 0.06, 0.12), 0, 0.03, 0);
    b.pon(mc, G.caja(W, 0.06, 0.12), 0, H - 0.03, 0);
    for (const sx of [-1, 1]) b.pon(mc, G.caja(0.06, H, 0.12), sx * (W / 2 - 0.03), H / 2, 0);
    for (let i = 1; i < n; i++) b.pon(mc, G.caja(0.04, H - 0.1, 0.08), -W / 2 + (W * i) / n, H / 2, 0);
    if (p.cruz) b.pon(mc, G.caja(W - 0.1, 0.04, 0.08), 0, H * 0.55, 0);
    b.pon(M("vidrio", "#b9d2dc"), G.caja(W - 0.1, H - 0.1, 0.01), 0, H / 2, 0);
    b.pon(mc, G.caja(W + 0.1, 0.04, 0.2, 0.01), 0, -0.02, 0.05);
    if (p.cortina) for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push([sx * (W / 2 - 0.05) + sx * 0.02 * Math.sin(i * 1.4), 0, 0.03 * Math.cos(i * 1.4)]);
      b.pon(M("tela", p.cortina, { doble: true }), G.extru([[0, 0], [W * 0.28, 0], [W * 0.28, 0.012], [0, 0.012]], H + 0.25), sx * (W / 2 - W * 0.14), (H + 0.2) / 2, 0.14, { rx: PI / 2, s: [sx, 1, 1] });
      b.pon(M("metal", "#555"), G.cil(0.012, 0.012, W + 0.4, 8), 0, H + 0.22, 0.14, { rz: PI / 2 });
    }
  },

  cortina(b, p, R) {
    const W = p.ancho ?? 1.4, H = p.alto ?? 2.2, n = Math.round(W / 0.12), c = p.color || "#b5654a";
    const pts = [];
    for (let i = 0; i <= n * 4; i++) pts.push([-W / 2 + (W * i) / (n * 4), 0.025 * Math.sin((i / 4) * TAU)]);
    const ida = pts.map(([x, z]) => [x, z]), vuelta = pts.slice().reverse().map(([x, z]) => [x, z - 0.006]);
    b.pon(M("tela", c, { doble: true }), G.extru(ida.concat(vuelta), H, 0, null, 1), 0, H / 2, 0, { rx: PI / 2 });
    b.pon(M("metal", "#3a3a3a"), G.cil(0.014, 0.014, W + 0.25, 8), 0, H + 0.03, 0, { rz: PI / 2 });
    for (const sx of [-1, 1]) b.pon(M("metal", "#3a3a3a"), G.esf(0.03, 10, 8), sx * (W / 2 + 0.13), H + 0.03, 0);
  },

  reloj(b, p, R) {
    const r = p.radio ?? 0.16, c = p.color || "#2b2b2b";
    if (p.pie) {
      // reloj de pie
      const mad = M("madera_pulida", p.color || "#5a3620"), H = 1.9;
      b.pon(mad, G.caja(0.45, 0.12, 0.3, 0.01), 0, 0.06, 0);
      b.pon(mad, G.caja(0.38, H - 0.5, 0.24, 0.01), 0, 0.12 + (H - 0.5) / 2, 0);
      b.pon(mad, G.caja(0.46, 0.42, 0.28, 0.02), 0, H - 0.17, 0);
      b.pon(M("vidrio", "#c8d8de"), G.caja(0.24, 0.8, 0.01), 0, 0.85, 0.12);
      b.pon(M("oro", "#c9a64a"), G.cil(0.07, 0.07, 0.01, 20), 0, 0.62, 0.11, { rx: PI / 2 });
      b.pon(M("oro", "#c9a64a"), G.caja(0.01, 0.4, 0.01), 0, 0.82, 0.11);
      b.en(0, H - 0.17, 0.145, null, () => esfera(b, 0.16, R));
      b.pon(mad, G.extru([[-0.25, 0], [0.25, 0], [0, 0.14]], 0.28), 0, H + 0.04, 0);
      return;
    }
    b.pon(M("plastico", c), G.toro(r, 0.018, 8, 40), 0, r, 0);
    b.pon(M("plastico", c), G.cil(r, r, 0.03, 40), 0, r, -0.015, { rx: PI / 2 });
    b.en(0, r, 0.002, null, () => esfera(b, r * 0.97, R));
  },

  televisor(b, p, R) {
    const W = p.pulgadas ? p.pulgadas * 0.0221 : 1.1, H = W * 0.5625, neg = M("plastico", "#17181a", { r: 0.3 });
    const y0 = p.pared ? 0 : 0.08;
    b.pon(neg, G.caja(W + 0.02, H + 0.02, 0.04, 0.008), 0, y0 + 0.06 + H / 2, 0);
    b.pon(M("pantalla", p.color || "#26425e", { emisivo: p.encendido === false ? 0 : 0.5 }), G.caja(W - 0.01, H - 0.01, 0.004), 0, y0 + 0.06 + H / 2, 0.021);
    if (!p.pared) {
      b.pon(neg, G.caja(0.06, 0.08, 0.04), 0, 0.06, -0.01);
      b.pon(neg, G.caja(W * 0.32, 0.015, 0.2, 0.006), 0, 0.008, 0);
    }
  },
};
// Esfera de reloj: carátula, marcas y agujas (hora fija 10:10).
function esfera(b, r, R) {
  b.pon(M("ceramica", "#f6f4ee"), G.cil(r, r, 0.004, 40), 0, 0, 0, { rx: PI / 2 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    b.pon(M("mate", "#222"), G.caja(r * 0.04, r * (i % 3 ? 0.08 : 0.16), 0.003), Math.sin(a) * r * 0.82, Math.cos(a) * r * 0.82, 0.003, { rz: -a });
  }
  b.pon(M("mate", "#111"), G.caja(r * 0.05, r * 0.5, 0.003), Math.sin(-PI / 3) * r * 0.22, Math.cos(-PI / 3) * r * 0.22, 0.005, { rz: PI / 3 });
  b.pon(M("mate", "#111"), G.caja(r * 0.035, r * 0.72, 0.003), Math.sin(PI / 3) * r * 0.33, Math.cos(PI / 3) * r * 0.33, 0.006, { rz: -PI / 3 });
  b.pon(M("metal", "#b22"), G.cil(r * 0.04, r * 0.04, 0.006, 10), 0, 0, 0.008, { rx: PI / 2 });
}


const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("silla", "hogar", "suelo", [
    ["silla_cocina", "silla de cocina", L("silla|silla de madera|chair|kitchen chair"), "Silla de madera con respaldo de travesaños para la cocina o el comedor.", { tipo: "cocina" }],
    ["silla_comedor", "silla de comedor tapizada", L("silla tapizada|dining chair"), "Silla de comedor de madera con asiento y respaldo tapizados.", { tipo: "comedor", color: "#5a3a24", color2: "#b9a27a" }],
    ["silla_barrotes", "silla de barrotes", L("silla rústica|silla de campo|spindle chair"), "Silla rústica con respaldo de barrotes verticales.", { tipo: "cocina", barrotes: 5, color: "#6e4a2c" }],
    ["mecedora", "mecedora", L("silla mecedora|rocking chair"), "Mecedora de madera con patines curvos y brazos.", { tipo: "mecedora", barrotes: 6, color: "#7b5232" }],
    ["silla_oficina", "silla de oficina", L("silla giratoria|silla de escritorio|office chair"), "Silla giratoria con ruedas, pistón cromado, brazos y respaldo acolchado.", { tipo: "oficina", asiento: 0.48, color2: "#2f3338" }],
    ["silla_oficina_azul", "silla de oficina sin brazos", L("silla de computadora|task chair"), "Silla giratoria de oficina sin brazos, tapizado azul.", { tipo: "oficina", brazos: false, color2: "#2d4f7c", respaldo: 0.38 }],
    ["sillon", "sillón", L("butaca|sillón individual|armchair"), "Sillón tapizado de una plaza con brazos anchos y patas cortas.", { tipo: "sillon", ancho: 0.58, fondo: 0.62, color2: "#8a5a44" }],
    ["sillon_lectura", "sillón de lectura", L("butaca alta|reading chair"), "Sillón de respaldo alto para leer, tapizado verde.", { tipo: "sillon", ancho: 0.56, fondo: 0.6, respaldo: 0.65, color2: "#3f6b55" }],
    ["taburete", "taburete", L("banquito|stool"), "Taburete redondo de madera con cuatro patas abiertas y aro reposapiés.", { tipo: "taburete", ancho: 0.34, asiento: 0.5 }],
    ["taburete_bar", "taburete alto de barra", L("banco de barra|bar stool"), "Taburete alto de metal con asiento tapizado y respaldo bajo.", { tipo: "bar", ancho: 0.38, asiento: 0.76, color2: "#2b2b2b" }],
    ["silla_escolar", "silla escolar", L("silla de colegio|school chair"), "Silla de colegio con estructura de tubo de metal y asiento de madera.", { tipo: "escolar", ancho: 0.4, fondo: 0.4, asiento: 0.43, respaldo: 0.38 }],
    ["carpeta_paleta", "silla de paleta", L("carpeta de paleta|pupitre con paleta|tablet arm chair"), "Silla universitaria de tubo con paleta de madera para escribir.", { tipo: "paleta", ancho: 0.44, fondo: 0.42, asiento: 0.44, respaldo: 0.4 }],
    ["silla_plegable", "silla plegable", L("silla plegadiza|folding chair"), "Silla plegable de metal con asiento de plástico.", { tipo: "plegable", ancho: 0.42, fondo: 0.42, asiento: 0.45, respaldo: 0.38 }],
    ["silla_plastico", "silla de plástico", L("silla de jardín|silla blanca|plastic chair"), "Silla de plástico apilable de una pieza con brazos, de jardín o de fiesta.", { tipo: "jardin", ancho: 0.46, fondo: 0.44, asiento: 0.44, respaldo: 0.42 }],
    ["silla_bebe", "silla alta de bebé", L("silla para comer de bebé|high chair"), "Silla alta para bebé con bandeja delante.", { tipo: "bebe", asiento: 0.6, color2: "#b7bcc2" }],
    ["silla_playa", "silla de playa", L("perezosa|tumbona|deck chair"), "Silla de playa plegable de madera con lona a rayas.", { tipo: "playa", color: "#b9895a", color2: "#2f7fbf" }],
  ]),
  ...lote("mesa", "hogar", "suelo", [
    ["mesa_comedor", "mesa de comedor", L("mesa|mesa de madera|dining table|table"), "Mesa rectangular de madera para seis personas.", {}],
    ["mesa_cocina", "mesa de cocina", L("mesa pequeña|kitchen table"), "Mesa pequeña de cocina con cajón.", { ancho: 1.0, fondo: 0.7, cajon: true, color: "#b98a5a" }],
    ["mesa_redonda", "mesa redonda", L("mesa circular|round table"), "Mesa redonda de cuatro patas.", { tipo: "redonda", ancho: 1.1, color: "#8e6040" }],
    ["mesa_pedestal", "mesa de pedestal", L("mesa de un pie|pedestal table"), "Mesa redonda con pie central torneado y tres pies.", { tipo: "pedestal", ancho: 0.9, color: "#6b4329" }],
    ["mesa_centro", "mesa de centro", L("mesa de sala|mesita|coffee table"), "Mesa baja de sala con repisa inferior.", { ancho: 1.1, fondo: 0.6, alto: 0.42, repisa: true, color: "#5e3d26", cuadradas: true, pataR: 0.025 }],
    ["mesa_noche", "mesa de noche", L("mesita de noche|side table|nightstand"), "Mesita auxiliar pequeña con cajón.", { ancho: 0.45, fondo: 0.4, alto: 0.55, cajon: true, repisa: true, color: "#9b6f47" }],
    ["mesa_mantel", "mesa con mantel", L("mesa servida|mesa con mantel blanco|table with tablecloth"), "Mesa de comedor cubierta con un mantel blanco.", { mantel: "#f3f1ea", ancho: 1.6 }],
    ["mesa_picnic", "mesa de picnic", L("mesa con bancas|picnic table"), "Mesa de picnic de madera con dos bancas unidas.", { ancho: 1.8, fondo: 0.75, bancas: true, cuadradas: true, color: "#a57b4f" }],
    ["mesa_caballete", "mesa de caballetes", L("mesa de taller|mesa rústica|trestle table"), "Mesa rústica larga sobre patas en caballete.", { ancho: 2.0, fondo: 0.8, caballete: true, color: "#8a6440", grosor: 0.05 }],
    ["mesa_metal", "mesa de trabajo metálica", L("mesa de acero|mesa de laboratorio|steel table"), "Mesa de trabajo con tablero y patas de acero inoxidable.", { ancho: 1.5, fondo: 0.7, alto: 0.9, mat: "metal", color: "#b9bec4", matPatas: "metal", color2: "#9aa0a6", repisa: true, cuadradas: true, pataR: 0.02 }],
    ["mesa_jardin", "mesa de plástico", L("mesa de jardín|mesa blanca|plastic table"), "Mesa redonda de plástico blanco para el patio.", { tipo: "redonda", ancho: 0.85, mat: "plastico", color: "#f1f0ea", matPatas: "plastico", grosor: 0.03 }],
  ]),
  ...lote("sofa", "hogar", "suelo", [
    ["sofa", "sofá de tres plazas", L("sofá|sillón grande|mueble de sala|couch|sofa"), "Sofá tapizado de tres plazas con cojines de asiento y respaldo.", { plazas: 3 }],
    ["sofa_dos", "sofá de dos plazas", L("loveseat|sofá pequeño"), "Sofá de dos plazas tapizado en tono mostaza.", { plazas: 2, color: "#c08a3e" }],
    ["sofa_esquinero", "sofá esquinero", L("sofá en L|sofá seccional|sectional sofa"), "Sofá en L con chaise longue y cojines decorativos.", { plazas: 3, ele: true, color: "#8c9096", cojines: 2, color2: "#3f6f8f" }],
    ["sofa_cuero", "sofá de cuero", L("sofá marrón|leather sofa"), "Sofá de cuero marrón de brazos redondeados.", { plazas: 3, mat: "cuero", color: "#5a3322", brazoRedondo: true }],
    ["sofa_cojines", "sofá con cojines", L("sofá de sala|sofá azul"), "Sofá azul de dos plazas con dos cojines de color.", { plazas: 2, color: "#3e5c7a", cojines: 2, color2: "#e0b04a" }],
  ]),
  ...lote("cama", "hogar", "suelo", [
    ["cama_matrimonial", "cama de dos plazas", L("cama|cama matrimonial|double bed|bed"), "Cama de dos plazas con cabecera de madera, sábanas, colcha y dos almohadas.", { ancho: 1.5 }],
    ["cama_individual", "cama de una plaza", L("cama individual|cama simple|single bed"), "Cama de una plaza y media con colcha verde.", { ancho: 1.0, colcha: "#5f8a5b", cabecera: 0.75 }],
    ["cama_piecera", "cama con piecera", L("cama clásica|cama de madera"), "Cama de madera oscura con cabecera alta y piecera.", { ancho: 1.4, piecera: true, color: "#4e3020", colcha: "#a34a3c", cabecera: 1.1 }],
    ["litera", "camarote", L("litera|cama camarote|bunk bed"), "Camarote de madera de dos camas con escalera lateral.", { tipo: "litera", colcha: "#c3573f" }],
    ["cuna", "cuna de bebé", L("cuna|crib|cot"), "Cuna de barrotes blanca con colchón y mantita.", { tipo: "cuna", colcha: "#9ec5e6" }],
    ["catre", "catre", L("cama sencilla|camastro|cot bed"), "Catre sencillo de madera con colchón y frazada.", { tipo: "catre", ancho: 0.9, colcha: "#7a6a58" }],
  ]),
  ...lote("mueble", "hogar", "suelo", [
    ["ropero", "ropero", L("armario|clóset|wardrobe"), "Ropero alto de madera de dos puertas con cajones abajo.", { ancho: 1.1, alto: 2.0, filas: [{ tipo: "cajon", alto: 0.16, n: 2 }, { tipo: "puertas", alto: 0.84, n: 2 }] }],
    ["ropero_espejo", "ropero con espejo", L("armario con espejo|wardrobe with mirror"), "Ropero de tres puertas con espejo en una de ellas.", { ancho: 1.5, alto: 2.0, filas: [{ tipo: "puertas", alto: 1, n: 3 }], espejo: true, color: "#c9a77c" }],
    ["comoda", "cómoda", L("cajonera|chest of drawers|dresser"), "Cómoda de madera de cuatro cajones con tiradores dorados.", { ancho: 0.9, alto: 0.95, fondo: 0.45, patas: true, filas: [{ tipo: "cajon", alto: 0.25 }, { tipo: "cajon", alto: 0.25 }, { tipo: "cajon", alto: 0.25 }, { tipo: "cajon", alto: 0.25, n: 2 }].reverse() }],
    ["velador", "velador", L("mesa de noche con cajones|bedside cabinet"), "Velador de dos cajones junto a la cama.", { ancho: 0.45, alto: 0.55, fondo: 0.4, patas: true, filas: [{ tipo: "cajon", alto: 0.5 }, { tipo: "cajon", alto: 0.5 }], color: "#b58d62" }],
    ["aparador", "aparador", L("bufet|mueble de comedor|sideboard"), "Aparador bajo de comedor con cajones arriba y puertas abajo.", { ancho: 1.6, alto: 0.85, fondo: 0.45, patas: true, filas: [{ tipo: "puertas", alto: 0.7, n: 4 }, { tipo: "cajon", alto: 0.3, n: 4 }], color: "#6e4a30" }],
    ["vitrina", "vitrina", L("alacena con vidrio|cristalero|display cabinet"), "Vitrina alta con puertas de vidrio y platos dentro, cajones abajo.", { ancho: 1.0, alto: 1.9, fondo: 0.42, filas: [{ tipo: "puertas", alto: 0.35, n: 2 }, { tipo: "vidrio", alto: 0.65, n: 2 }], color: "#5c3c26" }],
    ["mueble_tv", "mueble de televisor", L("rack|mueble bajo|tv stand"), "Mueble bajo y largo para la sala, con nichos abiertos y puertas.", { ancho: 1.8, alto: 0.5, fondo: 0.42, filas: [{ tipo: "puertas", alto: 1, n: 4 }], color: "#e9e4da", color2: "#c79b6b", tirador: "metal", colorTirador: "#333" }],
    ["zapatera", "zapatera", L("mueble de zapatos|shoe cabinet"), "Zapatera blanca angosta de puertas abatibles.", { ancho: 0.8, alto: 1.1, fondo: 0.3, filas: [{ tipo: "cajon", alto: 0.5 }, { tipo: "cajon", alto: 0.5 }], mat: "pintura", color: "#f0eee8" }],
    ["alacena", "alacena de cocina", L("mueble de cocina|despensa|kitchen cupboard"), "Alacena alta de cocina pintada de verde suave.", { ancho: 0.9, alto: 1.9, fondo: 0.45, mat: "pintura", color: "#8fae9b", filas: [{ tipo: "puertas", alto: 0.55, n: 2 }, { tipo: "cajon", alto: 0.1, n: 2 }, { tipo: "puertas", alto: 0.35, n: 2 }].reverse(), colorTirador: "#e7e2d4" }],
    ["librero_cerrado", "librero con puertas", L("biblioteca con puertas|bookcase with doors"), "Mueble librero con estantes abiertos llenos de libros y puertas abajo.", { ancho: 1.0, alto: 2.0, fondo: 0.38, libros: true, filas: [{ tipo: "puertas", alto: 0.34, n: 2 }, { tipo: "abierto", alto: 0.22 }, { tipo: "abierto", alto: 0.22 }, { tipo: "abierto", alto: 0.22 }], color: "#5a3a26" }],
  ]),
  ...lote("estante", "hogar", "suelo", [
    ["estante_libros", "estante de libros", L("librero|biblioteca|bookshelf|bookcase"), "Estante abierto de madera con cinco niveles llenos de libros.", {}],
    ["estante_bajo", "estante bajo", L("librero bajo|low bookshelf"), "Estante bajo de tres niveles con libros.", { alto: 0.9, ancho: 1.2, niveles: 3, color: "#d8c2a0" }],
    ["estante_metalico", "estante metálico", L("anaquel|rack metálico|metal shelf"), "Anaquel de metal gris con cajas de cartón en cada nivel.", { metalico: true, ancho: 1.0, alto: 1.8, fondo: 0.4, cajas: true }],
    ["repisa", "repisa de pared", L("estante de pared|wall shelf"), "Repisa de madera con ménsulas de hierro y algunos libros.", { pared: true, ancho: 0.8, fondo: 0.22, objetos: true }, "pared"],
  ]),
  ...lote("alfombra", "hogar", "suelo", [
    ["alfombra", "alfombra", L("tapete|rug|carpet"), "Alfombra rectangular con borde y rombo central.", { rombo: true }],
    ["alfombra_redonda", "alfombra redonda", L("tapete redondo|round rug"), "Alfombra redonda de anillos de color.", { redonda: true, ancho: 1.6, color: "#3f6b8f", color2: "#e7dcc4" }],
    ["alfombra_flecos", "alfombra con flecos", L("tapete tejido|alfombra andina|woven rug"), "Alfombra tejida con flecos en los extremos.", { flecos: true, ancho: 1.6, largo: 0.9, color: "#b8452f", color2: "#f0d18a" }],
    ["tapete_entrada", "tapete de entrada", L("felpudo|doormat"), "Tapete pequeño de entrada en tonos tierra.", { ancho: 0.75, largo: 0.45, color: "#6d5236", color2: "#a68a64" }],
  ]),
  ...lote("cuadro", "hogar", "pared", [
    ["cuadro_paisaje", "cuadro de paisaje", L("cuadro|pintura|marco|painting|picture"), "Cuadro enmarcado con un paisaje de montañas, campo y sol.", {}],
    ["cuadro_grande", "cuadro grande", L("pintura grande|large painting"), "Cuadro grande horizontal de marco dorado.", { ancho: 1.1, alto: 0.7, marco: 0.06, matMarco: "oro", color: "#c9a24a", cielo: "#f0b98a" }],
    ["espejo_pared", "espejo de pared", L("espejo|mirror"), "Espejo rectangular de pared con marco de madera.", { espejo: true, ancho: 0.6, alto: 0.9 }],
    ["pizarra_aula", "pizarra verde", L("pizarra|pizarrón|chalkboard|blackboard"), "Pizarra verde de aula con marco de madera y repisa para tizas.", { pizarra: "#2f4f3e", ancho: 2.4, alto: 1.2, marco: 0.05 }],
    ["pizarra_blanca", "pizarra blanca", L("pizarra acrílica|whiteboard"), "Pizarra blanca acrílica con marco de aluminio.", { pizarra: "#f4f5f2", ancho: 1.8, alto: 1.0, marco: 0.03, matMarco: "metal", color: "#b4b9be" }],
  ]),
  ...lote("puerta", "hogar", "suelo", [
    ["puerta", "puerta de madera", L("puerta|door"), "Puerta de madera de cuatro tableros con marco y perilla.", {}],
    ["puerta_vidrio", "puerta con ventana", L("puerta de entrada|puerta vidriada|door with glass"), "Puerta de entrada con ventana de vidrio en la parte alta.", { ventana: true, color: "#2f4f6f" }],
  ]),
  ...lote("ventana", "hogar", "pared", [
    ["ventana", "ventana", L("ventana de dos hojas|window"), "Ventana de dos hojas con marco blanco y alféizar.", {}],
    ["ventana_cortinas", "ventana con cortinas", L("ventana con cortina|window with curtains"), "Ventana con cortinas recogidas a los lados.", { cortina: "#c46a4a", cruz: true }],
    ["ventana_grande", "ventanal", L("ventana grande|picture window"), "Ventanal de tres hojas con marco oscuro.", { ancho: 2.2, alto: 1.4, hojas: 3, color: "#2c2c2c" }],
  ]),
  ...lote("cortina", "hogar", "pared", [
    ["cortina", "cortina", L("cortinas|visillo|curtain"), "Cortina plisada colgada de una barra.", {}],
    ["cortina_azul", "cortina azul larga", L("cortina larga|drape"), "Cortina azul larga hasta el piso.", { ancho: 2.0, alto: 2.5, color: "#35577a" }],
  ]),
  ...lote("reloj", "hogar", "pared", [
    ["reloj_pared", "reloj de pared", L("reloj|wall clock|clock"), "Reloj redondo de pared con números marcados y agujas.", {}],
    ["reloj_pie", "reloj de pie", L("reloj de péndulo|reloj antiguo|grandfather clock"), "Reloj de pie de madera con péndulo dorado.", { pie: true }, "suelo"],
  ]),
  ...lote("televisor", "hogar", "mesa", [
    ["televisor", "televisor", L("tele|tv|televisión|pantalla plana|television"), "Televisor de pantalla plana con soporte de mesa.", { pulgadas: 50 }],
    ["televisor_pared", "televisor de pared", L("tv de pared|wall tv"), "Televisor grande colgado en la pared.", { pulgadas: 65, pared: true }, "pared"],
  ]),
];
export { FAMILIAS };
