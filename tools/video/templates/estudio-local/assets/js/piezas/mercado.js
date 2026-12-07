/* Piezas: mercado y tiendas (puestos con toldo, cajones y jabas con fruta, sacos, canastas,
 * carritos de venta ambulante, caja registradora, balanzas, mostradores, góndolas…). Sin marcas ni textos. */
import { G, M, PI, TAU, lote, rueda } from "./base.js";
import { hueco } from "./cocina.js";

// Frutas y productos sueltos: [color, radio, material, aplastar]
const PROD = {
  naranja: ["#f08a1c", 0.04, "fruta", 1],
  manzana: ["#c8242b", 0.038, "fruta", 0.9],
  limon: ["#c9d633", 0.028, "fruta", 1],
  tomate: ["#d8321e", 0.035, "fruta", 0.8],
  papa: ["#b8915a", 0.04, "comida", 0.75],
  cebolla: ["#9a3d5c", 0.038, "fruta", 0.9],
  palta: ["#3e5b25", 0.042, "fruta", 1.2],
  mandarina: ["#f39b2a", 0.032, "fruta", 0.85],
  pan: ["#c98a3f", 0.06, "comida", 0.65],
  huevo: ["#efe2c8", 0.022, "ceramica", 1.3],
};
/** Llena un rectángulo (ancho w, fondo d) a la altura y con productos del tipo dado, en una o dos capas */
export function llenar(b, R, tipo, x0, y, z0, w, d, capas = 1, det = 1) {
  const [c, r, mt, ap] = PROD[tipo] || PROD.naranja, m = M(mt, c);
  const nx = Math.max(1, Math.floor(w / (2 * r))), nz = Math.max(1, Math.floor(d / (2 * r)));
  for (let k = 0; k < capas; k++) for (let i = 0; i < nx - k; i++) for (let j = 0; j < nz - k; j++) {
    const x = x0 - w / 2 + r + k * r + (nx > 1 ? (i * (w - 2 * r)) / (nx - 1) : 0), z = z0 - d / 2 + r + k * r + (nz > 1 ? (j * (d - 2 * r)) / (nz - 1) : 0);
    b.pon(m, G.bulto(r, (i * 7 + j * 3 + k) % 5 + 1, 0.06, det), x + (R() - 0.5) * r * 0.3, y + r * ap + k * r * 1.5 * ap, z + (R() - 0.5) * r * 0.3, { s: [1, ap, tipo === "palta" ? 0.8 : 1], ry: R() * 3 });
  }
}
// Racimo de plátanos colgando o acostado (curvas)
function racimo(b, x, y, z, n = 6, ry = 0) {
  const am = M("fruta", "#f2d03b"), pt = M("comida", "#5a4630");
  b.en(x, y, z, { ry }, () => {
    for (let i = 0; i < n; i++) {
      const a = (i / n - 0.5) * 1.4;
      b.pon(am, G.tubo([[0, 0, 0], [Math.sin(a) * 0.05, -0.06, Math.cos(a) * 0.04], [Math.sin(a) * 0.08, -0.15, Math.cos(a) * 0.1], [Math.sin(a) * 0.07, -0.2, Math.cos(a) * 0.17]], 0.016, 10, 6), 0, 0, 0);
    }
    b.pon(pt, G.cil(0.015, 0.012, 0.06, 8), 0, 0.02, 0);
  });
}
// Cajón de madera de listones (abierto arriba)
function cajon(b, mad, w, h, d, x = 0, y = 0, z = 0) {
  b.en(x, y, z, null, () => {
    b.pon(mad, G.caja(w, 0.012, d), 0, 0.006, 0);
    for (let k = 0; k < 3; k++) {
      const yy = 0.02 + k * (h - 0.03) / 2.4 + 0.02;
      for (const sz of [-1, 1]) b.pon(mad, G.caja(w, h * 0.22, 0.012), 0, yy + h * 0.11 - 0.02, sz * (d / 2 - 0.006));
      for (const sx of [-1, 1]) b.pon(mad, G.caja(0.012, h * 0.22, d), sx * (w / 2 - 0.006), yy + h * 0.11 - 0.02, 0);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.03, h, 0.03), sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02));
  });
}
// Toldo a rayas inclinado (ancho w, fondo d) a la altura y, cayendo hacia +Z
function toldo(b, w, d, y, c1, c2, n = 8, cae = 0.25) {
  const inc = Math.atan2(cae, d);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5), m = M("tela", i % 2 ? c2 : c1);
    b.pon(m, G.caja(w / n, 0.01, Math.hypot(d, cae)), x, y - cae / 2, 0, { rx: inc });
    b.pon(m, G.caja(w / n, 0.14, 0.008), x, y - cae - 0.07, d / 2 + 0.004);
    b.pon(m, G.cil(w / n / 2, w / n / 2, 0.008, 10, false), x, y - cae - 0.14, d / 2 + 0.004, { rx: PI / 2, s: [1, 1, 0.6] });
  }
}

const FAMILIAS = {
  // Puestos de mercado: mesa con toldo y mercadería
  merc_puesto(b, p, R) {
    const t = p.tipo || "frutas", W = p.ancho ?? 2.0, D = p.fondo ?? 1.0, H = 0.85, mad = M("madera", p.colorMadera || "#a57b4f");
    if (t === "sombrilla") {
      const met = M("metal", "#c0c4c8");
      b.pon(mad, G.caja(1.2, 0.03, 0.7, 0.006), 0, H, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(met, G.cil(0.015, 0.015, H, 8), sx * 0.55, H / 2, sz * 0.3);
      b.pon(met, G.cil(0.018, 0.018, 2.2, 8), 0, 1.1, -0.2);
      b.pon(M("tela", p.color || "#d32f2f", { doble: true }), G.cono(1.1, 0.35, 16), 0, 2.1, -0.2);
      llenar(b, R, p.producto || "limon", 0, H + 0.015, 0, 1.0, 0.55, 1, 0);
      b.superficie = { y: H + 0.015, ancho: 1.2, fondo: 0.7 };
      return;
    }
    // mesa del puesto
    b.pon(mad, G.caja(W, 0.04, D, 0.006), 0, H, 0);
    b.pon(mad, G.caja(W, 0.6, 0.02), 0, H - 0.3, D / 2 - 0.01);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.06, H, 0.06), sx * (W / 2 - 0.03), H / 2, sz * (D / 2 - 0.03));
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.06, 1.4, 0.06), sx * (W / 2 - 0.03), H + 0.7, -D / 2 + 0.03);
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.05, 1.15, 0.05), sx * (W / 2 - 0.03), H + 0.575, D / 2 + 0.12);
    toldo(b, W + 0.2, D + 0.4, H + 1.4, p.color || "#d32f2f", p.color2 || "#f5f1e6", 10, 0.3);
    const y = H + 0.02;
    if (t === "frutas" || t === "verduras") {
      const tipos = t === "frutas" ? ["naranja", "manzana", "limon", "mandarina"] : ["papa", "tomate", "cebolla", "palta"];
      const n = 4, cw = (W - 0.2) / n;
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + 0.1 + cw * (i + 0.5);
        cajon(b, M("madera", "#c49a62"), cw - 0.05, 0.16, D * 0.7, x, y, 0.05);
        llenar(b, R, tipos[i], x, y + 0.1, 0.05, cw - 0.1, D * 0.62, 2, 0);
      }
      if (t === "frutas") for (let i = 0; i < 3; i++) racimo(b, -W / 2 + 0.4 + i * 0.6, H + 1.15, D / 2 + 0.05, 6, i);
    } else if (t === "pan") {
      for (let i = 0; i < 3; i++) {
        const x = -W / 2 + 0.35 + i * (W - 0.7) / 2;
        b.pon(M("mimbre", "#b88a4a"), G.torno(hueco([[0.18, 0], [0.24, 0.1]], 0.012), 20), x, y, 0.05, { s: [1, 1, 0.7] });
        llenar(b, R, "pan", x, y + 0.04, 0.05, 0.36, 0.24, 2, 0);
      }
    } else if (t === "flores") {
      const cols = ["#e53935", "#f2c230", "#ffffff", "#ec407a", "#8e24aa", "#fb8c00"];
      for (let i = 0; i < 6; i++) {
        const x = -W / 2 + 0.2 + (i % 3) * 0.75, z = i < 3 ? -0.2 : 0.2, yy = i < 3 ? y + 0.1 : y;
        b.pon(M("metal", "#b8bdc2"), G.torno(hueco([[0.09, 0], [0.12, 0.25]], 0.004), 16), x, yy, z);
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * TAU, rr = 0.05 + R() * 0.04, h = 0.45 + R() * 0.15;
          b.pon(M("hoja", "#3d7a2c"), G.cil(0.004, 0.004, h, 4), x + Math.cos(a) * rr * 0.5, yy + h / 2, z + Math.sin(a) * rr * 0.5, { rz: -Math.cos(a) * 0.15, rx: Math.sin(a) * 0.15 });
          b.pon(M("fruta", cols[(i + k) % 6]), G.bulto(0.035, k + 1, 0.3, 1), x + Math.cos(a) * rr * 1.3, yy + h, z + Math.sin(a) * rr * 1.3, { s: [1, 0.7, 1] });
        }
      }
    } else if (t === "telas") {
      const cols = ["#c62828", "#1565c0", "#f9a825", "#2e7d32", "#6a1b9a", "#ef6c00"];
      for (let i = 0; i < 6; i++) {
        let yy = y;
        for (let k = 0; k < 4; k++) { const e = 0.04; b.pon(M("tela", cols[(i + k) % 6]), G.caja(0.28, e, 0.4, 0.015), -W / 2 + 0.2 + i * 0.32, yy + e / 2, 0, { ry: (R() - 0.5) * 0.1 }); yy += e; }
      }
      for (let i = 0; i < 4; i++) b.pon(M("tela", cols[i + 1], { doble: true }), G.caja(0.4, 0.9, 0.01), -W / 2 + 0.3 + i * 0.48, H + 0.85, -D / 2 + 0.06);
    }
    b.superficie = { y: H + 0.02, ancho: W, fondo: D };
  },

  // Cajones, jabas, cajas de cartón y bandejas de huevos (vacíos o llenos)
  merc_caja(b, p, R) {
    const t = p.tipo || "cajon";
    if (t === "cajon") {
      const w = p.ancho ?? 0.5, h = p.alto ?? 0.3, d = p.fondo ?? 0.35;
      cajon(b, M("madera", p.color || "#c49a62"), w, h, d);
      if (p.producto) llenar(b, R, p.producto, 0, h * 0.55, 0, w - 0.06, d - 0.06, 2);
    } else if (t === "jaba") {
      const w = 0.55, h = 0.3, d = 0.36, pl = M("plastico", p.color || "#1e88e5");
      b.pon(pl, G.caja(w, 0.02, d), 0, 0.01, 0);
      for (const sz of [-1, 1]) b.pon(pl, G.extru([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], 0.015, 0, [[[-w * 0.42, 0.04], [-w * 0.05, 0.04], [-w * 0.05, h * 0.6], [-w * 0.42, h * 0.6]], [[w * 0.05, 0.04], [w * 0.42, 0.04], [w * 0.42, h * 0.6], [w * 0.05, h * 0.6]], [[-0.07, h * 0.72], [0.07, h * 0.72], [0.07, h * 0.88], [-0.07, h * 0.88]]]), 0, 0, sz * (d / 2 - 0.0075));
      for (const sx of [-1, 1]) b.pon(pl, G.extru([[-d / 2, 0], [d / 2, 0], [d / 2, h], [-d / 2, h]], 0.015, 0, [[[-d * 0.4, 0.04], [d * 0.4, 0.04], [d * 0.4, h * 0.6], [-d * 0.4, h * 0.6]]]), sx * (w / 2 - 0.0075), 0, 0, { ry: PI / 2 });
      if (p.producto) llenar(b, R, p.producto, 0, h * 0.5, 0, w - 0.06, d - 0.06, 2);
      b.agarre = { pos: [0, h * 0.8, d / 2], eje: [1, 0, 0] };
    } else if (t === "carton") {
      const cs = M("papel", p.color || "#b8895a"), cin = M("plastico", "#d8c9a6", { r: 0.3 });
      const pila = p.pila || [[0.5, 0.35, 0.4]];
      let y = 0;
      pila.forEach(([w, h, d], i) => {
        const ry = (R() - 0.5) * 0.3, x = (R() - 0.5) * 0.05;
        b.pon(cs, G.caja(w, h, d, 0.006), x, y + h / 2, 0, { ry });
        b.pon(cin, G.caja(0.06, 0.002, d + 0.002), x, y + h + 0.001, 0, { ry });
        if (p.abierta && i === pila.length - 1) for (const sz of [-1, 1]) b.pon(cs, G.caja(w, 0.004, d / 2), x, y + h + d * 0.18, sz * (d / 2 + d * 0.17), { rx: sz * 1.0, ry });
        y += h;
      });
    } else if (t === "huevos") {
      const pa = M("papel", "#cdb79a");
      for (let k = 0; k < (p.pisos || 4); k++) {
        b.pon(pa, G.caja(0.3, 0.03, 0.3, 0.004), 0, 0.015 + k * 0.06, 0);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
          const x = -0.12 + i * 0.06, z = -0.125 + j * 0.05;
          if (k === (p.pisos || 4) - 1 || i % 4 === 0 || j % 5 === 0) b.pon(M("ceramica", "#efe2c8", { r: 0.5 }), G.esf(0.021, 8, 6), x, 0.05 + k * 0.06, z, { s: [1, 1.3, 1] });
        }
      }
    }
  },

  // Sacos de arpillera o rafia: cerrados, abiertos con producto
  merc_saco(b, p, R) {
    const c = M("tela", p.color || "#c9b48a"), W = p.ancho ?? 0.5, H = p.alto ?? 0.75;
    if (p.abierto) {
      b.pon(c, G.torno(hueco([[W * 0.38, 0], [W * 0.5, H * 0.1], [W * 0.52, H * 0.5], [W * 0.46, H * 0.8], [W * 0.55, H * 0.86], [W * 0.62, H * 0.82]], 0.01), 18), 0, 0, 0, { s: [1, 1, 0.8] });
      const pr = p.producto || "papa";
      if (PROD[pr]) llenar(b, R, pr, 0, H * 0.72, 0, W * 0.75, W * 0.6, 1);
      else b.pon(M("comida", p.grano || "#f3efe2"), G.semi(W * 0.45, 18, 8), 0, H * 0.72, 0, { s: [1, 0.35, 0.8] });
      return;
    }
    b.pon(c, G.torno([[0, 0], [W * 0.4, 0], [W * 0.5, H * 0.07], [W * 0.53, H * 0.35], [W * 0.5, H * 0.62], [W * 0.32, H * 0.78], [W * 0.13, H * 0.84], [0, H * 0.84]], 20), 0, 0, 0, { s: [1, 1, 0.62] });
    b.pon(c, G.cil(W * 0.2, W * 0.11, H * 0.08, 12), 0, H * 0.9, 0, { s: [1, 1, 0.7] });
    b.pon(M("tela", "#8a6d3e"), G.toro(W * 0.13, 0.01, 6, 14), 0, H * 0.84, 0, { rx: PI / 2, s: [1, 0.7, 1] });
    b.pon(c, G.bulto(W * 0.12, 3, 0.4, 1), 0, H * 0.98, 0, { s: [1, 0.7, 1] });
    if (p.franja) for (const y of [0.3, 0.38]) b.pon(M("tela", p.franja), G.cil(W * 0.536, W * 0.536, 0.03, 20, true), 0, H * y, 0, { s: [1, 1, 0.62] });
    b.agarre = { pos: [0, H * 0.85, 0], eje: [0, 1, 0] };
  },

  // Canastas de mimbre y de plástico
  merc_canasta(b, p, R) {
    const t = p.tipo || "redonda", mt = M(p.mat || "mimbre", p.color || "#b88a4a"), r = p.radio ?? 0.18, h = p.alto ?? 0.14;
    if (t === "compras") {
      const pl = M("plastico", p.color || "#c62828"), w = 0.42, d = 0.3, hh = 0.22;
      b.pon(pl, G.caja(w - 0.04, 0.015, d - 0.04), 0, 0.008, 0);
      for (const sz of [-1, 1]) b.pon(pl, G.extru([[-w / 2 + 0.02, 0], [w / 2 - 0.02, 0], [w / 2, hh], [-w / 2, hh]], 0.012, 0, [[[-0.15, 0.04], [-0.05, 0.04], [-0.05, 0.16], [-0.15, 0.16]], [[0.05, 0.04], [0.15, 0.04], [0.15, 0.16], [0.05, 0.16]]]), 0, 0, sz * (d / 2 - 0.006), { rx: sz * 0.06 });
      for (const sx of [-1, 1]) b.pon(pl, G.extru([[-d / 2 + 0.02, 0], [d / 2 - 0.02, 0], [d / 2, hh], [-d / 2, hh]], 0.012, 0, [[[-0.08, 0.04], [0.08, 0.04], [0.08, 0.16], [-0.08, 0.16]]]), sx * (w / 2 - 0.006), 0, 0, { ry: PI / 2, rz: 0 });
      for (const sz of [-1, 1]) b.pon(M("plastico", "#2b2b2b"), G.tubo([[-0.12, hh, sz * 0.14], [-0.1, hh + 0.12, sz * 0.05], [0.1, hh + 0.12, sz * 0.05], [0.12, hh, sz * 0.14]], 0.008, 14, 5), 0, 0, 0);
      if (p.producto) llenar(b, R, p.producto, 0, 0.1, 0, w - 0.1, d - 0.08, 1);
      b.agarre = { pos: [0, hh + 0.12, 0], eje: [1, 0, 0] };
      return;
    }
    const prof = t === "alta" ? [[r * 0.8, 0], [r, h], [r * 1.02, h]] : t === "plana" ? [[r * 0.8, 0], [r, h * 0.35], [r * 1.03, h * 0.38]] : [[r * 0.7, 0], [r * 0.95, h * 0.6], [r, h]];
    const H = t === "plana" ? h * 0.38 : h;
    b.en(0, 0, 0, t === "rect" ? { s: [1.3, 1, 0.8] } : null, () => {
      b.pon(mt, G.torno(hueco(prof, 0.012), t === "rect" ? 4 : 24), 0, 0, 0, t === "rect" ? { ry: PI / 4 } : null);
      b.pon(M(p.mat || "mimbre", p.color2 || "#8a6234"), G.toro(prof[prof.length - 1][0], 0.012, 6, t === "rect" ? 4 : 28), 0, H, 0, { rx: PI / 2, rz: t === "rect" ? PI / 4 : 0 });
    });
    if (p.asa) b.pon(M(p.mat || "mimbre", p.color2 || "#8a6234"), G.toro(r * 0.92, 0.014, 6, 24, PI), 0, H, 0);
    if (p.asas) for (const sx of [-1, 1]) b.pon(M(p.mat || "mimbre", p.color2 || "#8a6234"), G.toro(0.035, 0.01, 6, 12, PI), sx * r * 1.02, H - 0.01, 0, { ry: PI / 2 });
    if (p.tela) b.pon(M("tela", p.tela, { doble: true }), G.bulto(r * 0.9, 9, 0.25, 1), 0, H * 0.85, 0, { s: [1, 0.25, 1] });
    if (p.producto) llenar(b, R, p.producto, 0, H * 0.45, 0, r * 1.3, r * 1.3, 2);
    b.agarre = p.asa ? { pos: [0, H + r * 0.92, 0], eje: [0, 0, 1] } : { pos: [r, H * 0.8, 0], eje: [0, 0, 1] };
  },

  // Carritos: de supermercado, de emoliente, de helados, de carga
  merc_carrito(b, p, R) {
    const t = p.tipo, met = M("cromo", "#c9ccd0", { r: 0.25 });
    if (t === "compras") {
      const L = 0.85, W = 0.52, H = 0.95;
      // cesta de alambre: marco + varillas
      const y0 = 0.42, y1 = H;
      for (const [x0, x1] of [[-L / 2, L / 2]]) {
        for (const sz of [-1, 1]) {
          b.pon(met, G.barra([x0 + 0.08, y0, sz * W * 0.38], [x1, y0, sz * W / 2], 0.007), 0, 0, 0);
          b.pon(met, G.barra([x0, y1, sz * W / 2], [x1, y1, sz * W / 2], 0.008), 0, 0, 0);
          for (let i = 0; i <= 8; i++) { const k = i / 8; b.pon(met, G.barra([x0 + 0.08 * (1 - k) + k * (x1 - x0) * 0, y0, sz * W * 0.38], [x0, y1, sz * W / 2], 0.004), (x1 - x0) * k * 0.98, 0, 0); }
        }
        for (const x of [x0, x1]) { b.pon(met, G.barra([x, y1, -W / 2], [x, y1, W / 2], 0.008), 0, 0, 0); for (let i = 0; i <= 6; i++) b.pon(met, G.barra([x + (x === x0 ? 0.08 : 0), y0, -W * 0.38 + i * W * 0.76 / 6], [x, y1, -W / 2 + i * W / 6], 0.004), 0, 0, 0); }
        for (let i = 0; i <= 6; i++) b.pon(met, G.barra([x0 + 0.08, y0, -W * 0.38 + i * W * 0.76 / 6], [x1, y0, -W / 2 + i * W / 6], 0.004), 0, 0, 0);
      }
      for (const sz of [-1, 1]) {
        b.pon(met, G.barra([L / 2, 0.08, sz * 0.25], [L / 2 + 0.05, y0 + 0.1, sz * 0.25], 0.01), 0, 0, 0);
        b.pon(met, G.barra([-L / 2 + 0.1, 0.08, sz * 0.2], [-L / 2 + 0.08, y0, sz * 0.2], 0.01), 0, 0, 0);
        b.pon(met, G.barra([-L / 2 + 0.1, 0.08, sz * 0.2], [L / 2, 0.08, sz * 0.25], 0.01), 0, 0, 0);
        b.pon(met, G.barra([L / 2, y1, sz * W / 2], [L / 2 + 0.12, y1 + 0.08, sz * W / 2], 0.009), 0, 0, 0);
      }
      b.pon(M("plastico", "#c62828"), G.cil(0.018, 0.018, W + 0.04, 10), L / 2 + 0.12, y1 + 0.08, 0, { rx: PI / 2 });
      for (const [x, z] of [[-L / 2 + 0.1, -0.2], [-L / 2 + 0.1, 0.2], [L / 2, -0.25], [L / 2, 0.25]]) { b.pon(M("goma", "#222"), G.cil(0.05, 0.05, 0.03, 12), x, 0.05, z, { rx: PI / 2 }); }
      b.agarre = { pos: [L / 2 + 0.12, y1 + 0.08, 0], eje: [0, 0, 1] };
    } else if (t === "emoliente" || t === "helados") {
      const cuerpo = M("pintura", p.color || (t === "helados" ? "#f2f2ee" : "#2e6fb0")), W = 1.1, D = 0.6, H = 0.85;
      b.pon(cuerpo, G.caja(W, 0.5, D, 0.03), 0, H - 0.25, 0);
      b.pon(M("metal", "#b8bdc2"), G.caja(W + 0.02, 0.02, D + 0.02, 0.006), 0, H + 0.01, 0);
      rueda(b, 0.2, 0.25, D / 2 + 0.04, 0.25, 0.05, { rayos: 10, aro: "#a0a4a8" });
      rueda(b, 0.2, 0.25, -D / 2 - 0.04, 0.25, 0.05, { rayos: 10, aro: "#a0a4a8" });
      b.pon(M("hierro", "#333"), G.cil(0.012, 0.012, D + 0.1, 8), 0.2, 0.25, 0, { rx: PI / 2 });
      b.pon(M("hierro", "#333"), G.barra([-W / 2 + 0.05, 0.35, 0], [-W / 2 - 0.05, 0, 0], 0.02), 0, 0, 0);
      for (const sz of [-1, 1]) b.pon(M("hierro", "#333"), G.barra([-W / 2, H - 0.1, sz * 0.2], [-W / 2 - 0.35, H + 0.05, sz * 0.22], 0.015), 0, 0, 0);
      if (t === "emoliente") {
        for (let i = 0; i < 4; i++) b.pon(M("vidrio", "#e4eef2"), G.torno(hueco([[0.07, 0], [0.08, 0.2], [0.06, 0.25]], 0.003), 16), -0.35 + i * 0.22, H + 0.02, -0.12);
        for (let i = 0; i < 4; i++) b.pon(M("fruta", ["#6a3b1f", "#3a6b2a", "#c45a1f", "#7a1f3d"][i], { r: 0.15 }), G.cil(0.068, 0.072, 0.15, 16), -0.35 + i * 0.22, H + 0.1, -0.12);
        for (let i = 0; i < 6; i++) b.pon(M("vidrio", "#eef4f6"), G.torno(hueco([[0.025, 0], [0.032, 0.09]], 0.002), 12), -0.3 + i * 0.12, H + 0.02, 0.17);
        b.pon(M("metal", "#c0c4c8"), G.cil(0.03, 0.03, 0.9, 8), W / 2 - 0.05, H + 0.45, -D / 2 + 0.05);
        b.pon(M("tela", "#f2c230", { doble: true }), G.cono(0.8, 0.25, 16), W / 2 - 0.05, H + 0.95, -D / 2 + 0.05);
      } else {
        for (let i = 0; i < 2; i++) b.pon(M("metal", "#c9ccd0"), G.cil(0.13, 0.13, 0.04, 20), -0.25 + i * 0.5, H + 0.04, 0);
        for (const sx of [-1, 1]) b.pon(M("metal", "#c0c4c8"), G.cil(0.015, 0.015, 0.9, 8), sx * (W / 2 - 0.04), H + 0.45, -D / 2 + 0.04);
        b.pon(M("tela", "#f2f2ee"), G.caja(W + 0.1, 0.02, D + 0.2, 0.01), 0, H + 0.92, -0.05);
        b.pon(M("tela", "#ec407a"), G.caja(W + 0.1, 0.12, 0.01), 0, H + 0.85, D / 2 + 0.05);
        for (let i = 0; i < 5; i++) b.pon(M("fruta", ["#ec407a", "#f2c230", "#8d6e63", "#81c784", "#fff8e1"][i]), G.esf(0.05, 10, 8), -0.42 + i * 0.21, H - 0.25, D / 2 + 0.01, { s: [1, 1, 0.4] });
      }
      b.superficie = { y: H + 0.02, ancho: W, fondo: D };
      b.agarre = { pos: [-W / 2 - 0.35, H + 0.05, 0], eje: [0, 0, 1] };
    } else if (t === "carga") {
      const neg = M("pintura", p.color || "#c62828");
      b.pon(neg, G.caja(0.36, 0.015, 0.2), 0, 0.0075, 0.12);
      for (const sx of [-1, 1]) b.pon(neg, G.tubo([[sx * 0.16, 0.0, 0.03], [sx * 0.16, 0.6, -0.02], [sx * 0.14, 1.15, -0.08], [sx * 0.08, 1.22, -0.1]], 0.014, 18, 6), 0, 0, 0);
      b.pon(neg, G.cil(0.014, 0.014, 0.2, 8), 0, 1.22, -0.1, { rz: PI / 2 });
      for (const y of [0.35, 0.7]) b.pon(neg, G.cil(0.01, 0.01, 0.32, 8), 0, y, -0.0, { rz: PI / 2 });
      for (const sx of [-1, 1]) rueda(b, sx * 0.21, 0.1, -0.02, 0.1, 0.05, { aro: "#ddd" });
      if (p.carga) { const cs = M("papel", "#b8895a"); b.pon(cs, G.caja(0.34, 0.3, 0.28, 0.006), 0, 0.165, 0.12); b.pon(cs, G.caja(0.3, 0.25, 0.26, 0.006), 0, 0.44, 0.12, { ry: 0.1 }); }
      b.agarre = { pos: [0, 1.22, -0.1], eje: [1, 0, 0] };
    }
  },

  // Mobiliario y aparatos de tienda
  merc_tienda(b, p, R) {
    const t = p.tipo;
    if (t === "registradora") {
      const mt = M("plastico", p.color || "#3a3d42"), cl = M("plastico", "#d9d9d4");
      b.pon(mt, G.caja(0.4, 0.1, 0.42, 0.01), 0, 0.05, 0);
      b.pon(mt, G.extru([[-0.2, 0], [0.2, 0], [0.2, 0.06], [-0.05, 0.14], [-0.2, 0.14]], 0.4, 0.005), 0, 0.1, 0, { ry: -PI / 2 });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) b.pon(cl, G.caja(0.035, 0.012, 0.03), -0.08 + i * 0.045, 0.14 + 0.02 * (3 - j) * 0.6, 0.06 + j * 0.035, { rx: -0.3 });
      b.pon(mt, G.caja(0.04, 0.16, 0.04), 0.1, 0.26, -0.15);
      b.pon(M("pantalla", "#6fd08c", { emisivo: 0.8 }), G.caja(0.18, 0.06, 0.015), 0.1, 0.36, -0.15, { rx: -0.2 });
      b.pon(cl, G.caja(0.38, 0.06, 0.01), 0, 0.05, 0.212);
      b.pon(M("metal", "#999"), G.caja(0.08, 0.012, 0.012), 0, 0.05, 0.22);
    } else if (t === "balanza_mostrador") {
      const mt = M("pintura", p.color || "#f2f2ee"), met = M("metal", "#c0c4c8", { r: 0.25 });
      b.pon(mt, G.caja(0.32, 0.08, 0.34, 0.02), 0, 0.04, 0);
      b.pon(met, G.caja(0.32, 0.012, 0.28, 0.004), 0, 0.09, 0.02);
      b.pon(mt, G.caja(0.06, 0.22, 0.05, 0.01), 0, 0.19, -0.15);
      b.pon(mt, G.caja(0.26, 0.12, 0.06, 0.02), 0, 0.33, -0.15);
      b.pon(M("pantalla", "#8fe08a", { emisivo: 0.8 }), G.caja(0.2, 0.05, 0.004), 0, 0.33, -0.12);
      b.pon(M("pantalla", "#8fe08a", { emisivo: 0.8 }), G.caja(0.12, 0.03, 0.004), 0, 0.055, 0.171);
    } else if (t === "balanza_colgante") {
      const met = M("metal", "#c0c4c8", { r: 0.3 });
      b.pon(met, G.toro(0.03, 0.005, 6, 14), 0, 0.72, 0);
      b.pon(M("pintura", "#e0e0dc"), G.cil(0.09, 0.09, 0.05, 24), 0, 0.6, 0, { rx: PI / 2 });
      b.pon(M("ceramica", "#ffffff"), G.cil(0.082, 0.082, 0.003, 24), 0, 0.6, 0.026, { rx: PI / 2 });
      b.pon(M("mate", "#c62828"), G.caja(0.004, 0.07, 0.002), 0, 0.62, 0.029, { rz: 0.4 });
      b.pon(met, G.cil(0.004, 0.004, 0.12, 6), 0, 0.5, 0);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(met, G.barra([0, 0.44, 0], [Math.cos(a) * 0.16, 0.06, Math.sin(a) * 0.16], 0.002, 4), 0, 0, 0); }
      b.pon(met, G.torno(hueco([[0.12, 0], [0.17, 0.06]], 0.003), 24), 0, 0.0, 0);
      llenar(b, R, p.producto || "tomate", 0, 0.01, 0, 0.18, 0.18, 1);
      b.agarre = { pos: [0, 0.72, 0], eje: [0, 1, 0] };
    } else if (t === "mostrador" || t === "vitrina") {
      const W = p.ancho ?? 1.8, D = 0.6, H = 0.95, mad = M("madera", p.color || "#8a5a35");
      if (t === "vitrina") {
        b.pon(mad, G.caja(W, 0.35, D, 0.01), 0, 0.175, 0);
        b.pon(M("vidrio", "#cfe2e8"), G.caja(W - 0.02, H - 0.37, D - 0.02), 0, 0.35 + (H - 0.37) / 2, 0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(M("metal", "#c0c4c8"), G.caja(0.02, H - 0.35, 0.02), sx * (W / 2 - 0.01), 0.35 + (H - 0.35) / 2, sz * (D / 2 - 0.01));
        b.pon(M("metal", "#c0c4c8"), G.caja(W, 0.012, D - 0.04), 0, 0.62, 0);
        for (let i = 0; i < 6; i++) b.pon(M("comida", ["#d59a4f", "#f2d6a0", "#8d5a3a", "#f6c8d8"][i % 4]), G.cil(0.08, 0.08, 0.06, 16), -W / 2 + 0.2 + i * (W - 0.4) / 5, 0.38, 0.05);
        for (let i = 0; i < 5; i++) b.pon(M("comida", ["#e8b26a", "#c27b44", "#f5e1b0"][i % 3]), G.bulto(0.06, i + 1, 0.2, 1), -W / 2 + 0.3 + i * (W - 0.6) / 4, 0.66, 0.02, { s: [1.3, 0.6, 1] });
        b.pon(M("vidrio", "#cfe2e8"), G.caja(W, 0.012, D), 0, H, 0);
      } else {
        b.pon(mad, G.caja(W, H - 0.04, D, 0.01), 0, (H - 0.04) / 2, 0);
        b.pon(M("madera_pulida", p.color2 || "#e7dcc8"), G.caja(W + 0.06, 0.04, D + 0.06, 0.008), 0, H - 0.02, 0);
        for (let i = 0; i < 3; i++) b.pon(mad, G.caja((W - 0.12) / 3 - 0.03, H - 0.2, 0.015, 0.006), -W / 2 + 0.06 + ((W - 0.12) / 3) * (i + 0.5), (H - 0.04) / 2, D / 2 + 0.006);
      }
      b.superficie = { y: H, ancho: W, fondo: D };
    } else if (t === "gondola") {
      const W = 1.2, H = 1.6, D = 0.5, mt = M("pintura", p.color || "#e9e9e4");
      b.pon(mt, G.caja(W, H, 0.04), 0, H / 2, 0);
      b.pon(mt, G.caja(W, 0.12, D), 0, 0.06, 0);
      const prods = ["#c62828", "#1565c0", "#f9a825", "#2e7d32", "#ef6c00", "#6a1b9a", "#ffffff", "#5d4037"];
      for (let k = 0; k < 4; k++) {
        const y = 0.12 + k * 0.36;
        for (const sz of [-1, 1]) {
          if (k > 0) b.pon(mt, G.caja(W, 0.02, D / 2 - 0.02), 0, y, sz * D / 4);
          let x = -W / 2 + 0.04;
          while (x < W / 2 - 0.12) {
            const c = prods[Math.floor(R() * prods.length)], lata = R() < 0.4, w = lata ? 0.08 : 0.07 + R() * 0.06, h = lata ? 0.12 : 0.16 + R() * 0.1;
            for (let j = 0; j < 2; j++) {
              const z = sz * (0.07 + j * 0.1);
              if (lata) b.pon(M("metal", c, { r: 0.4, m: 0.6 }), G.cil(0.038, 0.038, h, 12), x + 0.04, y + 0.01 + h / 2, z);
              else b.pon(M("papel", c), G.caja(w, h, 0.08), x + w / 2, y + 0.01 + h / 2, z);
            }
            x += w + 0.012;
          }
        }
      }
    } else if (t === "refrigerador") {
      const W = 0.65, H = 1.95, D = 0.65, mt = M("pintura", p.color || "#c62828");
      b.pon(mt, G.caja(W, H, D, 0.02), 0, H / 2, 0);
      b.pon(M("pantalla", "#f6f6f2", { emisivo: 0.25 }), G.caja(W - 0.1, H - 0.4, 0.01), 0, H / 2 + 0.05, D / 2 - 0.005);
      for (let k = 0; k < 5; k++) {
        const y = 0.4 + k * 0.29;
        b.pon(M("metal", "#c0c4c8"), G.caja(W - 0.12, 0.01, D - 0.15), 0, y, 0);
        for (let i = 0; i < 6; i++) {
          const c = ["#c62828", "#f9a825", "#2e7d32", "#ef6c00", "#1e88e5", "#6a1b9a"][(i + k) % 6];
          b.pon(M("vidrio", c, { transp: 0.85 }), G.torno([[0.03, 0], [0.03, 0.15], [0.012, 0.2], [0.012, 0.22]], 10), -W / 2 + 0.1 + i * 0.09, y + 0.005, 0.1);
          b.pon(M("plastico", "#f2f2ee"), G.cil(0.013, 0.013, 0.015, 8), -W / 2 + 0.1 + i * 0.09, y + 0.23, 0.1);
        }
      }
      b.pon(M("vidrio", "#d8ecf2", { transp: 0.25 }), G.caja(W - 0.08, H - 0.32, 0.02), 0, H / 2 + 0.03, D / 2 + 0.01);
      b.pon(M("metal", "#c0c4c8"), G.caja(0.025, 0.4, 0.03, 0.01), W / 2 - 0.08, H * 0.55, D / 2 + 0.04);
      b.pon(M("pantalla", "#ffffff", { emisivo: 0.6 }), G.caja(W - 0.04, 0.16, 0.01), 0, H - 0.1, D / 2 + 0.005);
    } else if (t === "letrero") {
      // caballete de pizarra («pizarrita» de precios) sin texto
      const mad = M("madera", "#a57b4f"), H = 0.8;
      for (const sz of [-1, 1]) b.en(0, 0, sz * 0.12, { rx: sz * 0.22 }, () => {
        b.pon(mad, G.caja(0.5, H, 0.025, 0.006), 0, H / 2, 0);
        b.pon(M("mate", "#2f3a33", { r: 0.85 }), G.caja(0.42, H - 0.08, 0.004), 0, H / 2, sz * 0.013);
        for (let i = 0; i < 4; i++) b.pon(M("mate", ["#f4f3ee", "#f2c230", "#f4f3ee", "#ec8fa0"][i], { r: 0.9 }), G.caja(0.15 + R() * 0.18, 0.012, 0.002), -0.04, H * (0.78 - i * 0.15), sz * 0.0155);
      });
    } else if (t === "toldo_pared") {
      toldo(b, p.ancho ?? 2.4, 1.0, 2.6, p.color || "#2e7d32", p.color2 || "#f5f1e6", 12, 0.45);
      for (const sx of [-1, 1]) b.pon(M("metal", "#555"), G.barra([sx * (p.ancho ?? 2.4) / 2 * 0.95, 2.6, -0.5], [sx * (p.ancho ?? 2.4) / 2 * 0.95, 2.15, 0.5], 0.012), 0, 0, 0);
    } else if (t === "frascos") {
      const mad = M("madera", "#8a5a35"), W = 0.9, H = 1.2, D = 0.28;
      for (const sx of [-1, 1]) b.pon(mad, G.caja(0.03, H, D), sx * (W / 2 - 0.015), H / 2, 0);
      b.pon(mad, G.caja(W, H, 0.012), 0, H / 2, -D / 2 + 0.006);
      const fill = ["#f39a1e", "#8c1c2a", "#e3b52d", "#5fa043", "#d9921a", "#a33b2a"];
      for (let k = 0; k < 4; k++) {
        const y = 0.02 + k * 0.3;
        b.pon(mad, G.caja(W - 0.06, 0.02, D), 0, y, 0);
        for (let i = 0; i < 6; i++) {
          const x = -W / 2 + 0.1 + i * 0.14, hh = 0.14 + ((i + k) % 3) * 0.03;
          b.pon(M("vidrio", "#e4eef2"), G.cil(0.05, 0.05, hh, 14), x, y + 0.01 + hh / 2, 0.02);
          b.pon(M("comida", fill[(i * 2 + k) % 6]), G.cil(0.044, 0.044, hh * 0.75, 12), x, y + 0.012 + hh * 0.375, 0.02);
          b.pon(M("metal", "#c9a24a"), G.cil(0.052, 0.052, 0.018, 14), x, y + 0.01 + hh + 0.009, 0.02);
        }
      }
    } else if (t === "latas") {
      const n = p.n ?? 5, r = 0.038, h = 0.11, cols = ["#c62828", "#f9a825", "#2e7d32"];
      for (let k = 0; k < n; k++) for (let i = 0; i < n - k; i++) {
        const x = -((n - k - 1) * r * 2.05) / 2 + i * r * 2.05;
        const c = cols[(k + (p.mezcla ? i : 0)) % 3];
        b.pon(M("metal", "#c0c4c8", { r: 0.3 }), G.cil(r, r, h, 14), x, k * h + h / 2, 0);
        b.pon(M("papel", c), G.cil(r + 0.0005, r + 0.0005, h * 0.7, 14, true), x, k * h + h / 2, 0);
      }
    } else if (t === "platanos") {
      const mad = M("madera", "#8a5a35");
      b.pon(mad, G.cil(0.12, 0.14, 0.03, 16), 0, 0.015, 0);
      b.pon(mad, G.cil(0.015, 0.015, 0.45, 8), 0, 0.24, 0);
      b.pon(mad, G.tubo([[0, 0.45, 0], [0.03, 0.5, 0], [0.12, 0.48, 0], [0.14, 0.42, 0]], 0.008, 12, 5), 0, 0, 0);
      racimo(b, 0.14, 0.4, 0, 7, PI / 2);
    } else if (t === "flores_baldes") {
      const cols = ["#e53935", "#f2c230", "#ffffff", "#ec407a", "#8e24aa"];
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 0.28, z = (i % 2) * 0.2;
        b.pon(M("metal", "#b8bdc2"), G.torno(hueco([[0.1, 0], [0.13, 0.3]], 0.004), 16), x, 0, z);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * TAU, rr = 0.04 + R() * 0.05, h = 0.5 + R() * 0.15;
          b.pon(M("hoja", "#3d7a2c"), G.cil(0.004, 0.004, h, 4), x + Math.cos(a) * rr * 0.5, h / 2, z + Math.sin(a) * rr * 0.5, { rz: -Math.cos(a) * 0.15, rx: Math.sin(a) * 0.15 });
          b.pon(M("fruta", cols[i]), G.bulto(0.035, k + 2, 0.3, 1), x + Math.cos(a) * rr * 1.3, h, z + Math.sin(a) * rr * 1.3, { s: [1, 0.7, 1] });
        }
      }
    } else if (t === "monedas") {
      const oro = M("oro", "#d2b04c"), pla = M("metal", "#c9ccd0", { r: 0.25 });
      for (let s = 0; s < 4; s++) {
        const n = 4 + Math.floor(R() * 8), x = (s % 2) * 0.05 - 0.025, z = Math.floor(s / 2) * 0.05 - 0.025;
        for (let i = 0; i < n; i++) b.pon(s % 2 ? pla : oro, G.cil(0.0125, 0.0125, 0.0022, 18), x + (R() - 0.5) * 0.002, 0.0011 + i * 0.0023, z);
      }
      for (let i = 0; i < 5; i++) b.pon(oro, G.cil(0.0125, 0.0125, 0.0022, 18), 0.06 + R() * 0.04, 0.0011, -0.04 + R() * 0.08, { rx: (R() - 0.5) * 0.1 });
    } else if (t === "billetes") {
      for (let i = 0; i < 6; i++) {
        const c = ["#7bb36a", "#6f9fcf", "#c99a5a"][i % 3];
        b.en((R() - 0.5) * 0.02, 0.0008 + i * 0.0009, (R() - 0.5) * 0.01, { ry: (R() - 0.5) * 0.4 }, () => {
          b.pon(M("papel", c), G.caja(0.14, 0.0006, 0.065), 0, 0, 0);
          b.pon(M("papel", "#f2efe2"), G.cil(0.018, 0.018, 0.0007, 14), 0.035, 0.0001, 0);
          b.pon(M("papel", "#f2efe2"), G.caja(0.12, 0.0007, 0.004), 0, 0.0001, 0.026);
        });
      }
      b.pon(M("goma", "#c8a26a"), G.toro(0.033, 0.002, 4, 16), 0, 0.003, 0, { rx: PI / 2, s: [1, 1.05, 0.15] });
    } else if (t === "bolsa_papel") {
      const pa = M("papel", "#b8895a");
      b.pon(pa, G.torno(hueco([[0.14, 0], [0.145, 0.32]], 0.002), 4), 0, 0, 0, { ry: PI / 4, s: [1, 1, 0.6] });
      racimo(b, -0.02, 0.4, 0.0, 5, 0.3);
      b.pon(M("hoja", "#3d8a2c"), G.bulto(0.06, 4, 0.35, 1), 0.05, 0.33, 0.01);
      b.pon(M("comida", "#d59a4f"), G.cil(0.03, 0.03, 0.3, 10), -0.06, 0.38, -0.02, { rz: 0.2 });
      b.agarre = { pos: [0, 0.2, 0], eje: [0, 1, 0] };
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("merc_puesto", "mercado", "suelo", [
    ["puesto_frutas", "puesto de frutas", L("puesto de mercado|frutería|fruit stall|market stall"), "Puesto de mercado con toldo a rayas, cajones de naranjas, manzanas y limones, y plátanos colgados.", { tipo: "frutas" }],
    ["puesto_verduras", "puesto de verduras", L("verdulería|vegetable stall"), "Puesto con toldo verde y cajones de papas, tomates, cebollas y paltas.", { tipo: "verduras", color: "#2e7d32" }],
    ["puesto_pan", "puesto de pan", L("panadería ambulante|bread stall"), "Puesto con toldo y canastas llenas de pan.", { tipo: "pan", color: "#ef6c00", ancho: 1.8 }],
    ["puesto_flores", "puesto de flores", L("florería|flower stall"), "Puesto de mercado con baldes de flores de colores.", { tipo: "flores", color: "#ec407a", ancho: 2.2 }],
    ["puesto_telas", "puesto de telas", L("tienda de tejidos|textile stall"), "Puesto con telas dobladas de colores y mantas colgadas.", { tipo: "telas", color: "#1565c0", color2: "#f2c230" }],
    ["puesto_sombrilla", "puesto con sombrilla", L("mesa con sombrilla|umbrella stall"), "Mesa de venta con sombrilla roja y limones.", { tipo: "sombrilla" }],
  ]),
  ...lote("merc_caja", "mercado", "suelo", [
    ["cajon_madera", "cajón de madera", L("caja de madera|cajón de fruta|wooden crate"), "Cajón de listones de madera, vacío.", { tipo: "cajon" }],
    ["cajon_naranjas", "cajón de naranjas", L("caja de naranjas|crate of oranges"), "Cajón de madera lleno de naranjas.", { tipo: "cajon", producto: "naranja" }],
    ["cajon_tomates", "cajón de tomates", L("caja de tomates|crate of tomatoes"), "Cajón bajo de madera con tomates.", { tipo: "cajon", producto: "tomate", alto: 0.18, ancho: 0.45 }],
    ["jaba_plastico", "jaba de plástico", L("cajón plástico|plastic crate"), "Jaba de plástico calada para transportar, vacía.", { tipo: "jaba" }],
    ["jaba_manzanas", "jaba con manzanas", L("jaba de manzanas|crate of apples"), "Jaba plástica verde llena de manzanas.", { tipo: "jaba", color: "#2e7d32", producto: "manzana" }],
    ["caja_carton", "caja de cartón", L("caja|cartón|cardboard box|box"), "Caja de cartón cerrada con cinta de embalaje.", { tipo: "carton" }],
    ["cajas_apiladas", "cajas de cartón apiladas", L("pila de cajas|stacked boxes"), "Tres cajas de cartón de distinto tamaño apiladas.", { tipo: "carton", pila: [[0.6, 0.4, 0.45], [0.5, 0.35, 0.4], [0.35, 0.25, 0.3]] }],
    ["caja_abierta", "caja de cartón abierta", L("caja destapada|open box"), "Caja de cartón con las solapas abiertas.", { tipo: "carton", abierta: true, pila: [[0.45, 0.32, 0.35]] }],
    ["bandejas_huevos", "bandejas de huevos", L("maples de huevos|egg trays"), "Pila de bandejas de cartón con huevos.", { tipo: "huevos" }, "mesa"],
  ]),
  ...lote("merc_saco", "mercado", "suelo", [
    ["saco_arroz", "saco de arroz", L("costal de arroz|bolsa de arroz|rice sack"), "Saco cerrado de rafia blanca con franjas azules, amarrado arriba.", { color: "#efeae0", franja: "#1e5aa8" }],
    ["saco_yute", "costal de yute", L("costal|saco de arpillera|burlap sack"), "Costal de yute cerrado y amarrado.", { color: "#b8955c", ancho: 0.55, alto: 0.8 }],
    ["saco_papas", "saco de papas abierto", L("costal de papas|sack of potatoes"), "Saco de arpillera abierto lleno de papas.", { abierto: true, producto: "papa", color: "#b8955c" }],
    ["saco_granos", "saco de granos abierto", L("costal de maíz|saco de frejoles|grain sack"), "Saco abierto con granos claros a la vista.", { abierto: true, producto: "grano", grano: "#f0d58a", color: "#c9b48a", alto: 0.6 }],
  ]),
  ...lote("merc_canasta", "mercado", "mano", [
    ["canasta_asa", "canasta con asa", L("canasta|cesta|basket"), "Canasta de mimbre redonda con asa arriba.", { asa: true }],
    ["canasta_frutas", "canasta de frutas", L("frutero de mimbre|fruit basket"), "Canasta de mimbre con asa llena de naranjas y manzanas.", { asa: true, producto: "manzana", radio: 0.2 }],
    ["canasta_pan", "panera de mimbre", L("canasta de pan|bread basket"), "Canasta baja de mimbre llena de panes.", { tipo: "plana", radio: 0.2, alto: 0.22, producto: "pan" }, "mesa"],
    ["cesto_alto", "cesto alto", L("cesto de ropa|canasto|hamper"), "Cesto alto de mimbre con dos asas.", { tipo: "alta", radio: 0.22, alto: 0.5, asas: true }, "suelo"],
    ["canasta_rectangular", "canasta rectangular", L("canasta de picnic|picnic basket"), "Canasta rectangular de mimbre con asa.", { tipo: "rect", radio: 0.2, alto: 0.18, asa: true }],
    ["canasta_compras", "canasta de supermercado", L("cesta de compras|shopping basket"), "Canasta plástica de supermercado con dos asas.", { tipo: "compras" }],
    ["canasta_compras_llena", "canasta de compras con naranjas", L("canasta llena|full shopping basket"), "Canasta plástica azul con naranjas.", { tipo: "compras", color: "#1565c0", producto: "naranja" }],
  ]),
  ...lote("merc_carrito", "mercado", "suelo", [
    ["carrito_compras", "carrito de supermercado", L("carro de compras|shopping cart|trolley"), "Carrito de supermercado de alambre cromado con ruedas.", { tipo: "compras" }],
    ["carrito_emoliente", "carretilla de emolientero", L("carrito de emoliente|puesto ambulante de bebidas|street drink cart"), "Carretilla de emoliente con jarras de vidrio, vasos y sombrilla.", { tipo: "emoliente" }],
    ["carrito_helados", "carrito de helados", L("heladero|ice cream cart"), "Carrito de helados blanco con toldo y ruedas grandes.", { tipo: "helados" }],
    ["carretilla_carga", "carretilla de carga", L("diablito|carretilla de mano|hand truck"), "Carretilla de dos ruedas para cargar cajas.", { tipo: "carga" }],
    ["carretilla_con_cajas", "carretilla con cajas", L("diablito cargado|hand truck with boxes"), "Carretilla de mano roja cargando dos cajas.", { tipo: "carga", carga: true, color: "#1e5aa8" }],
  ]),
  ...lote("merc_tienda", "mercado", "suelo", [
    ["caja_registradora", "caja registradora", L("registradora|cash register"), "Caja registradora con teclado, pantalla y cajón.", { tipo: "registradora" }, "mesa"],
    ["balanza_mostrador", "balanza de mostrador", L("balanza electrónica|counter scale"), "Balanza electrónica de mostrador con plato de acero y pantalla.", { tipo: "balanza_mostrador" }, "mesa"],
    ["balanza_colgante", "balanza colgante", L("romana|balanza de plato|hanging scale"), "Balanza de reloj colgante con plato y tomates.", { tipo: "balanza_colgante" }, "aire"],
    ["mostrador", "mostrador", L("mostrador de tienda|counter|shop counter"), "Mostrador de tienda de madera con tablero claro.", { tipo: "mostrador" }],
    ["vitrina_mostrador", "vitrina mostrador", L("vitrina de panadería|display counter"), "Mostrador de vidrio con pasteles y panes a la vista.", { tipo: "vitrina", ancho: 1.6 }],
    ["gondola", "góndola con productos", L("estante de bodega|anaquel de supermercado|grocery shelf"), "Góndola de dos caras con cajas y latas sin marca.", { tipo: "gondola" }],
    ["refrigerador_bebidas", "refrigeradora de bebidas", L("congeladora vertical|frigorífico de tienda|drinks fridge"), "Refrigeradora vertical de puerta de vidrio con botellas de colores.", { tipo: "refrigerador" }],
    ["pizarra_precios", "pizarrita de precios", L("letrero de pizarra|caballete de menú|sandwich board"), "Pizarra de caballete para escribir precios u ofertas.", { tipo: "letrero" }],
    ["toldo_tienda", "toldo de tienda", L("toldo|marquesina|awning"), "Toldo a rayas verde y blanco para la fachada de una tienda.", { tipo: "toldo_pared" }, "pared"],
    ["estante_frascos", "estante con frascos", L("frascos de conserva|jars on shelf"), "Estante de madera con frascos de mermeladas y encurtidos.", { tipo: "frascos" }],
    ["piramide_latas", "pirámide de latas", L("latas apiladas|stack of cans"), "Latas de conserva apiladas en pirámide.", { tipo: "latas", mezcla: true }, "mesa"],
    ["colgador_platanos", "colgador de plátanos", L("soporte de plátanos|banana stand"), "Soporte de madera con un racimo de plátanos colgado.", { tipo: "platanos" }, "mesa"],
    ["baldes_flores", "baldes de flores", L("flores en cubetas|flower buckets"), "Cinco baldes con ramos de flores de colores.", { tipo: "flores_baldes" }],
    ["pila_monedas", "monedas", L("monedas|pila de monedas|sencillo|coins"), "Pilas de monedas doradas y plateadas.", { tipo: "monedas" }, "mesa"],
    ["billetes", "fajo de billetes", L("billetes|dinero|cash|money"), "Fajo de billetes genéricos de colores sujetos con una liga.", { tipo: "billetes" }, "mano"],
    ["bolsa_compras", "bolsa de papel con compras", L("bolsa de mercado|grocery bag"), "Bolsa de papel con plátanos, verduras y pan asomando.", { tipo: "bolsa_papel" }, "mano"],
  ]),
];
export { FAMILIAS };
