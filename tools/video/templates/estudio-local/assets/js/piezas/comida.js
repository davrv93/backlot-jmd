/* Piezas: comida (panes, tortas, frituras, pizza, sándwiches, platos servidos, sopas, huevos, quesos,
 * postres, empaques, brochetas, golosinas, envueltos y canastas). Sin cerdo, sin alcohol, sin mariscos. */
import { THREE, G, M, PI, TAU, lote, lerp } from "./base.js";
import { hueco } from "./cocina.js";
import { tornoMod, tuboMod, hojaGeo, cuerpoFruta, FAMILIAS as FRUTAS } from "./frutas.js";

// ── Piezas sueltas que se combinan ────────────────────────────────────────
const C = {
  miga: "#f3e6c8", corteza: "#b8742f", arroz: "#f4f0e4", papa: "#efc24a", res: "#6a3a22", pollo: "#c98a3e",
  tomate: "#d62b1e", lechuga: "#6fae3a", queso: "#f2c53d", salsa: "#c7301f", huancaina: "#f2c230",
};
/** Plato blanco bajo de radio R; devuelve la altura donde se apoya la comida */
function platoBase(b, R, color = "#f4f2ec") {
  const H = R * 0.12;
  b.pon(M("ceramica", color), G.torno(hueco([[R * 0.55, 0], [R * 0.6, H * 0.15], [R * 0.63, H * 0.35], [R * 0.95, H * 0.8], [R, H]], 0.004), 36), 0, 0, 0);
  b.superficie = { y: 0.005, ancho: R * 1.3, fondo: R * 1.3 };
  return 0.0045;
}
const monton = (b, mat, r, x, y, z, alto = 0.55, semilla = 3, rug = 0.12) => b.pon(mat, G.bulto(r, semilla, rug, 2), x, y + r * alto * 0.55, z, { s: [1, alto, 1] });
function papas(b, R, x, y, z, n, rad) {
  const m = M("comida", C.papa);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * rad, l = 0.045 + R() * 0.03;
    b.pon(m, G.caja(0.009, 0.009, l), x + Math.cos(a) * d, y + 0.005 + (i / n) * 0.02, z + Math.sin(a) * d, { ry: R() * PI, rx: (R() - 0.5) * 0.4 });
  }
}
function tiras(b, R, mat, x, y, z, n, rad, l = 0.04) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * rad;
    b.pon(mat, G.caja(l, 0.011, 0.016, 0.004), x + Math.cos(a) * d, y + 0.007 + (i / n) * 0.012, z + Math.sin(a) * d, { ry: R() * PI, rz: (R() - 0.5) * 0.4 });
  }
}
function presaPollo(b, x, y, z, s = 1, ry = 0) {
  b.en(x, y, z, { ry, s }, () => {
    b.pon(M("comida", C.pollo, { r: 0.5 }), G.bulto(0.032, 21, 0.14, 2), 0, 0.016, 0, { s: [1.35, 0.6, 1] });
    b.pon(M("ceramica", "#efe6d2"), G.cil(0.006, 0.007, 0.04, 8), 0.05, 0.012, 0, { rz: PI / 2 });
    b.pon(M("ceramica", "#efe6d2"), G.esf(0.009, 8, 6), 0.07, 0.012, 0);
  });
}
function rodajaTomate(b, x, y, z, r = 0.018) {
  b.pon(M("fruta", C.tomate), G.cil(r, r, 0.005, 16), x, y + 0.0025, z);
  b.pon(M("fruta", "#ee6a52", { r: 0.5 }), G.cil(r * 0.8, r * 0.8, 0.001, 16), x, y + 0.0055, z);
}
function hojaLechuga(b, x, y, z, l = 0.05, ry = 0) {
  b.pon(M("hoja", C.lechuga), hojaGeo(l, l * 0.8, -0.2, 0.3, 0.8, 0.6, 0.3), x, y, z, { rx: -PI / 2 + 0.2, ry });
}
function fideos(b, R, mat, x, y, z, rad, n = 14) {
  for (let i = 0; i < n; i++) {
    const pts = [];
    let a = R() * TAU;
    for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 2; const d = rad * (0.2 + R() * 0.8); pts.push([x + Math.cos(a) * d, y + 0.004 + R() * 0.018 * (1 - d / rad), z + Math.sin(a) * d]); }
    b.pon(mat, G.tubo(pts, 0.0022, 24, 4), 0, 0, 0);
  }
}
// Ruedas de colores de una pastelería
const chispas = (b, R, x, y, z, rad, n, cols = ["#e94b6a", "#f2c53d", "#4aa3df", "#6cc04a", "#f5f2ea"]) => {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * rad;
    b.pon(M("plastico", cols[i % cols.length]), G.caja(0.006, 0.0018, 0.0018), x + Math.cos(a) * d, y, z + Math.sin(a) * d, { ry: R() * PI });
  }
};

const FAMILIAS = {
  com_pan(b, p, R) {
    const t = p.tipo, crt = M("comida", p.color || C.corteza, { r: 0.6 }), miga = M("comida", C.miga);
    if (t === "hogaza") {
      const Rr = p.radio ?? 0.1;
      b.pon(crt, cuerpoFruta({ huevo: -0.2, hoyoAbajo: -0.05, rugoso: 0.03, semilla: 4 }, Rr, Rr * 1.15), 0, 0, 0, { s: [1, 1, p.largo ?? 1] });
      const harina = M("comida", "#efe2c4");
      for (let i = 0; i < (p.cortes ?? 3); i++) b.pon(harina, G.caja(Rr * 1.1, 0.004, 0.008, 0.003), 0, Rr * 1.13, (i - ((p.cortes ?? 3) - 1) / 2) * Rr * 0.4 * (p.largo ?? 1), { rx: (i - 1) * 0.35 });
      b.agarre = { pos: [0, Rr * 0.6, 0], eje: [1, 0, 0] };
    } else if (t === "molde") {
      const W = 0.11, H = 0.1, L = 0.24;
      b.pon(crt, G.caja(W, H * 0.7, L, 0.012), 0, H * 0.35, 0);
      b.pon(crt, G.cil(W * 0.55, W * 0.55, L - 0.004, 20), 0, H * 0.7, 0, { rx: PI / 2, s: [1, 1, 0.55] });
      if (p.rebanado) for (let i = 0; i < 5; i++) b.pon(miga, G.caja(W - 0.006, H * 1.0, 0.002), 0, H * 0.55, L / 2 - 0.02 - i * 0.022);
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 0, 1] };
    } else if (t === "baguette") {
      const L = p.largo ?? 0.55;
      b.pon(crt, tuboMod("baguette" + L, 14, 26, (v) => [L * (v - 0.5), 0.028, 0], (th, v) => 0.03 * Math.pow(Math.sin(PI * v), 0.3) * (Math.sin(th) < 0 ? 0.85 : 1), 1), 0, 0, 0);
      const harina = M("comida", "#e9c98a");
      for (let i = 0; i < 5; i++) b.pon(harina, G.esf(0.022, 10, 6), -L * 0.32 + i * L * 0.16, 0.053, 0, { s: [1.6, 0.12, 0.35], ry: 0.5 });
      b.agarre = { pos: [-L * 0.3, 0.03, 0], eje: [1, 0, 0] };
    } else if (t === "frances") {
      // pan francés peruano: bollo partido en dos lóbulos a lo largo
      for (const sx of [-1, 1]) b.pon(crt, cuerpoFruta({ huevo: -0.2, hoyoAbajo: -0.05, rugoso: 0.04, semilla: 5 + sx }, 0.032, 0.045), sx * 0.02, 0, 0, { s: [1, 1, 1.25], rz: -sx * 0.12 });
      b.agarre = { pos: [0, 0.025, 0], eje: [1, 0, 0] };
    } else if (t === "bollo") {
      const Rr = p.radio ?? 0.045, glaseado = M("fruta", p.color || "#c47a2c", { r: 0.35 });
      b.pon(glaseado, cuerpoFruta({ huevo: -0.45, hoyoAbajo: -0.1 }, Rr, Rr * 1.15), 0, 0, 0);
      if (p.ajonjoli) for (let i = 0; i < 24; i++) { const v = 0.6 + 0.35 * ((i * 0.618) % 1), a = i * 2.39996, r = Math.sin(PI * v) * Rr * (1 - 0.45 * (v - 0.5)); b.pon(M("comida", "#f3e2b0"), G.esf(0.0025, 4, 3), Math.sin(a) * r, Rr * 1.15 * (1 - Math.cos(PI * v)) / 2, Math.cos(a) * r, { s: [1, 0.5, 1.8] }); }
      b.agarre = { pos: [0, Rr * 0.5, 0], eje: [0, 1, 0] };
    } else if (t === "croissant") {
      const L = 0.16;
      b.pon(M("fruta", "#d18a35", { r: 0.4 }), tuboMod("croissant", 14, 28, (v) => { const a = (v - 0.5) * 2.4; return [Math.sin(a) * L * 0.42, 0.024, -Math.cos(a) * L * 0.42 + L * 0.3]; }, (th, v) => 0.03 * Math.pow(Math.sin(PI * v), 0.7) * (0.86 + 0.14 * Math.abs(Math.cos(v * PI * 7))) * (Math.sin(th) < 0 ? 0.6 : 1), 1), 0, 0, 0);
      b.agarre = { pos: [0, 0.02, 0], eje: [1, 0, 0] };
    } else if (t === "rebanada" || t === "tostada") {
      const W = 0.1, H = 0.1, e = 0.012, forma = [[-W / 2, 0], [W / 2, 0], [W / 2, H * 0.72], [W * 0.38, H * 0.92], [0, H], [-W * 0.38, H * 0.92], [-W / 2, H * 0.72]];
      const dentro = forma.map(([x, y]) => [x * 0.88, 0.006 + y * 0.88]);
      b.pon(crt, G.extru(forma, e, 0, null, 1), 0, 0, 0, { rx: -PI / 2 });
      b.pon(M("comida", t === "tostada" ? "#d9973f" : C.miga), G.extru(dentro, e + 0.002, 0, null, 1), 0, 0, 0, { rx: -PI / 2 });
      if (t === "tostada") b.pon(M("fruta", "#f6dc7a", { r: 0.3 }), G.caja(0.03, 0.006, 0.025, 0.002), 0, e / 2 + 0.004, -H * 0.5, { ry: 0.4 });
      b.agarre = { pos: [0, 0, -H * 0.2], eje: [1, 0, 0] };
    } else if (t === "paneton") {
      const Rr = 0.075;
      b.pon(M("papel", "#c8a26a"), G.cil(Rr * 1.02, Rr * 1.02, 0.1, 28, true), 0, 0.05, 0);
      b.pon(crt, G.cil(Rr, Rr, 0.1, 28), 0, 0.05, 0);
      b.pon(M("fruta", "#8a4a1e", { r: 0.4 }), G.semi(Rr * 1.06, 28, 10), 0, 0.1, 0, { s: [1, 0.85, 1] });
      const frutos = ["#c4161c", "#3f8a2e", "#e8a12a", "#4a2a1a"];
      for (let i = 0; i < 14; i++) { const a = i * 2.39996, v = (i * 0.618) % 1; b.pon(M("fruta", frutos[i % 4]), G.caja(0.008, 0.008, 0.008), Math.sin(a) * Rr * 0.9 * Math.cos(v), 0.1 + Math.sin(v) * Rr * 0.7, Math.cos(a) * Rr * 0.9 * Math.cos(v)); }
      b.agarre = { pos: [0, 0.08, 0], eje: [0, 1, 0] };
    } else if (t === "pita") {
      b.pon(crt, cuerpoFruta({ hoyo: 0.05, rugoso: 0.04, semilla: 8 }, 0.09, 0.025), 0, 0, 0);
      b.agarre = { pos: [0.08, 0.01, 0], eje: [0, 0, 1] };
    }
  },

  com_pastel(b, p, R) {
    const t = p.tipo, bizc = M("comida", p.bizcocho || "#e9c27a"), crema = M("fruta", p.crema || "#fbf4ea", { r: 0.45 });
    if (t === "torta") {
      const Rr = p.radio ?? 0.12, pisos = p.pisos ?? 1;
      b.pon(M("ceramica", "#f4f2ec"), G.torno([[0, 0], [Rr * 0.4, 0], [Rr * 0.25, 0.06], [Rr * 0.3, 0.075], [Rr * 1.25, 0.08], [Rr * 1.25, 0.088], [0, 0.088]], 28), 0, 0, 0);
      let y = 0.088, r = Rr;
      for (let k = 0; k < pisos; k++) {
        const h = 0.08 - k * 0.01;
        b.pon(crema, G.cil(r, r, h, 36), 0, y + h / 2, 0);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; b.pon(crema, G.esf(r * 0.09, 8, 6), Math.sin(a) * r * 0.86, y + h + r * 0.03, Math.cos(a) * r * 0.86); }
        if (p.fresas) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; b.pon(M("fruta", "#d01f2a"), G.esf(r * 0.07, 10, 8), Math.sin(a) * r * 0.86, y + h + r * 0.1, Math.cos(a) * r * 0.86, { s: [1, 1.2, 1] }); }
        b.pon(M("fruta", p.borde || "#f2a6b8", { r: 0.4 }), G.toro(r, 0.008, 6, 36), 0, y + 0.006, 0, { rx: PI / 2 });
        y += h; r *= 0.68;
      }
      if (p.velas) for (let i = 0; i < p.velas; i++) {
        const a = (i / p.velas) * TAU, d = r * 0.6 / 0.68 * 0.55;
        b.pon(M("cera", ["#4aa3df", "#f2c53d", "#e94b6a"][i % 3]), G.cil(0.004, 0.004, 0.06, 6), Math.sin(a) * d, y + 0.03, Math.cos(a) * d);
        b.pon(M("luz", "#ffb547"), G.esf(0.005, 6, 4), Math.sin(a) * d, y + 0.068, Math.cos(a) * d, { s: [1, 1.8, 1] });
      }
      if (p.velas) b.luz = { color: "#ffb35c", intensidad: 0.6, distancia: 2, pos: [0, y + 0.08, 0], llama: true };
      b.superficie = { y: 0.088, ancho: Rr * 2.5, fondo: Rr * 2.5 };
    } else if (t === "tajada") {
      // tajada en su platito: sector con capas de bizcocho y crema
      platoBase(b, 0.085);
      const a = 0.38, r = 0.11, sector = (k) => { const pts = [[0, 0]]; for (let i = 0; i <= 8; i++) { const t2 = -a + (2 * a * i) / 8; pts.push([Math.cos(t2) * r * k, Math.sin(t2) * r * k]); } return pts; };
      const capas = p.chocolate ? ["#5a3220", "#3a1f14", "#5a3220", "#3a1f14", "#5a3220"] : ["#e9c27a", "#fbf4ea", "#e9c27a", "#f2a6b8", "#e9c27a"];
      let y = 0.005;
      b.en(-r * 0.45, 0, 0, null, () => {
        capas.forEach((c, i) => { const h = i % 2 ? 0.008 : 0.018; b.pon(M(i % 2 ? "fruta" : "comida", c, { r: 0.5 }), G.extru(sector(1), h, 0, null, 1), 0, y + h / 2, 0, { rx: -PI / 2 }); y += h; });
        b.pon(M("fruta", p.chocolate ? "#2e180f" : "#fbf4ea", { r: 0.35 }), G.extru(sector(1.01), 0.006, 0.002, null, 1), 0, y + 0.003, 0, { rx: -PI / 2 });
        b.pon(M("fruta", "#d01f2a"), G.esf(0.012, 10, 8), r * 0.75, y + 0.016, 0);
      });
    } else if (t === "cupcake") {
      const Rr = 0.03, pap = M("papel", p.papel || "#4aa3df");
      b.pon(pap, tornoMod("cupcapel", 48, 4, (th, v) => [Rr * (0.78 + 0.22 * v) * (1 + 0.04 * Math.abs(Math.cos(12 * th))), 0.035 * v]), 0, 0, 0);
      b.pon(pap, G.cil(Rr * 0.78, Rr * 0.78, 0.002, 20), 0, 0.001, 0);
      b.pon(bizc, G.semi(Rr * 1.05, 20, 8), 0, 0.034, 0, { s: [1, 0.6, 1] });
      const cr = M("fruta", p.crema || "#f6b6c8", { r: 0.4 });
      for (let i = 0; i < 4; i++) b.pon(cr, G.toro(Rr * (0.82 - i * 0.2), 0.011 - i * 0.0015, 8, 24), 0, 0.048 + i * 0.012, 0, { rx: PI / 2 });
      b.pon(cr, G.cono(0.01, 0.02, 10), 0, 0.1, 0);
      if (p.cereza) b.pon(M("fruta", "#b0101e", { r: 0.15 }), G.esf(0.009, 10, 8), 0, 0.112, 0);
      else chispas(b, R, 0, 0.07, 0, 0.02, 14);
      b.agarre = { pos: [0, 0.02, 0], eje: [0, 1, 0] };
    } else if (t === "pie") {
      const Rr = 0.12, mas = M("comida", "#d9a256");
      b.pon(mas, G.torno(hueco([[Rr * 0.8, 0], [Rr * 0.85, 0.005], [Rr, 0.035], [Rr * 1.04, 0.038]], 0.006), 36), 0, 0, 0);
      b.pon(M("fruta", p.relleno || "#7a1a3a", { r: 0.3 }), G.cil(Rr * 0.95, Rr * 0.85, 0.028, 32), 0, 0.018, 0);
      for (let i = 0; i < 5; i++) for (const ry of [0, PI / 2]) { const off = (i - 2) * Rr * 0.36, l = 2 * Math.sqrt(Math.max(0.001, Rr * Rr - off * off)) * 0.95; b.en(0, 0, 0, { ry }, () => b.pon(mas, G.caja(0.016, 0.006, l, 0.002), off, 0.034 + (ry ? 0.003 : 0), 0)); }
      b.pon(mas, G.toro(Rr * 0.97, 0.008, 6, 36), 0, 0.037, 0, { rx: PI / 2 });
      b.superficie = null;
    } else if (t === "keke") {
      const Rr = 0.1;
      b.pon(M("comida", "#c98a3e"), tornoMod("keke", 64, 12, (th, v) => { const a = v * PI; return [Rr * (0.62 + 0.38 * Math.sin(a)) * (0.93 + 0.07 * Math.abs(Math.cos(5 * th))), 0.04 * (1 - Math.cos(a)) * (v < 0.95 ? 1 : 1)]; }), 0, 0, 0);
      b.pon(M("comida", "#c98a3e"), G.cil(Rr * 0.3, Rr * 0.3, 0.075, 16, true), 0, 0.038, 0);
      b.pon(M("fruta", "#fbf4ea", { r: 0.3 }), G.toro(Rr * 0.65, 0.016, 8, 40), 0, 0.074, 0, { rx: PI / 2, s: [1, 1, 0.6] });
    } else if (t === "brownie") {
      platoBase(b, 0.09);
      for (let i = 0; i < 3; i++) b.pon(M("comida", "#4a2a18", { r: 0.55 }), G.caja(0.05, 0.025, 0.05, 0.004), (i - 1) * 0.04, 0.018 + (i === 1 ? 0.02 : 0), (i % 2) * 0.02, { ry: i * 0.5 });
    } else if (t === "alfajor") {
      const Rr = 0.03;
      for (const y of [0, 0.018]) b.pon(M("comida", "#e6c48a"), G.cil(Rr, Rr * 0.97, 0.01, 24), 0, y + 0.005, 0);
      b.pon(M("fruta", "#a8662a", { r: 0.35 }), G.cil(Rr * 0.97, Rr * 0.97, 0.008, 24), 0, 0.014, 0);
      b.pon(M("comida", "#fbfbf6"), G.cil(Rr * 0.9, Rr * 0.95, 0.002, 24), 0, 0.0285, 0);
      b.agarre = { pos: [0, 0.014, 0], eje: [0, 0, 1] };
    }
  },

  // Frituras y masas dulces: dona, churro, picarones, panqueques, waffle, galletas
  com_frito(b, p, R) {
    const t = p.tipo;
    if (t === "dona") {
      const Rr = 0.042, mas = M("comida", "#d79a4a");
      b.pon(mas, G.toro(Rr * 0.62, Rr * 0.38, 12, 28), 0, Rr * 0.36, 0, { rx: PI / 2, s: [1, 1, 0.85] });
      b.pon(M("fruta", p.glaseado || "#f2a6c8", { r: 0.3 }), tornoMod("glaseado", 28, 8, (th, v) => { const a = PI * (0.08 + 0.84 * v); return [Rr * 0.62 + Math.cos(a) * Rr * 0.39 * (1 + 0.06 * Math.sin(th * 7) * (v < 0.15 || v > 0.85 ? 1 : 0)), Rr * 0.36 + Math.sin(a) * Rr * 0.34]; }), 0, 0, 0);
      chispas(b, R, 0, Rr * 0.71, 0, Rr * 0.85, 22);
      b.agarre = { pos: [Rr, Rr * 0.36, 0], eje: [0, 0, 1] };
    } else if (t === "churro") {
      const L = 0.2;
      b.pon(M("comida", "#c98a3e"), tuboMod("churro", 24, 24, (v) => [L * (v - 0.5), 0.012 + 0.03 * Math.sin(v * PI) * 0, 0.025 * Math.sin(v * PI * 1.2)], (th, v) => 0.011 * Math.pow(Math.sin(PI * v), 0.15) * (0.82 + 0.18 * Math.pow(Math.abs(Math.cos(4 * th)), 0.4))), 0, 0, 0);
      chispas(b, R, 0, 0.022, 0, 0.06, 12, ["#f7f2e6"]);
      b.agarre = { pos: [-L * 0.4, 0.012, 0], eje: [1, 0, 0] };
    } else if (t === "picarones") {
      platoBase(b, 0.11);
      for (let i = 0; i < 3; i++) b.pon(M("comida", "#b8632a", { r: 0.5 }), tornoMod("picaron" + i, 16, 8, (th, v) => { const a = v * TAU; const ra = 0.03 * (1 + 0.15 * Math.sin(th * 3 + i)); return [ra + Math.cos(a) * 0.011, 0.012 + Math.sin(a) * 0.009 * (1 + 0.3 * Math.sin(th * 2 + i))]; }), (i - 1) * 0.045, 0.006 + i * 0.008, (i % 2) * 0.03 - 0.01, { rz: (i - 1) * 0.15 });
      b.pon(M("fruta", "#5a2410", { r: 0.1 }), G.bulto(0.06, 9, 0.2, 1), 0, 0.006, 0, { s: [1, 0.05, 1] });
    } else if (t === "panqueques") {
      platoBase(b, 0.12);
      const n = p.n ?? 5;
      for (let i = 0; i < n; i++) b.pon(M("comida", "#d9a256"), G.cil(0.065 - (i % 2) * 0.002, 0.066, 0.011, 28), (R() - 0.5) * 0.006, 0.01 + i * 0.011, (R() - 0.5) * 0.006);
      const y = 0.01 + n * 0.011;
      b.pon(M("fruta", "#8a4210", { r: 0.08 }), G.bulto(0.06, 13, 0.25, 1), 0, y - 0.004, 0, { s: [1, 0.06, 1] });
      b.pon(M("fruta", "#f8e07a", { r: 0.3 }), G.caja(0.025, 0.012, 0.02, 0.003), 0, y + 0.006, 0);
    } else if (t === "waffle") {
      platoBase(b, 0.11);
      const W = 0.12, m = M("comida", "#d6973e");
      b.pon(m, G.caja(W, 0.008, W, 0.004), 0, 0.009, 0);
      for (let i = 0; i < 6; i++) { const o = -W / 2 + 0.01 + (i * (W - 0.02)) / 5; b.pon(m, G.caja(0.006, 0.01, W), o, 0.015, 0); b.pon(m, G.caja(W, 0.01, 0.006), 0, 0.015, o); }
      b.pon(M("fruta", "#d01f2a"), G.esf(0.012, 10, 8), 0.02, 0.026, 0.01);
      b.pon(M("fruta", "#fbf6ec", { r: 0.4 }), G.bulto(0.022, 3, 0.2, 1), -0.02, 0.026, -0.01, { s: [1, 0.6, 1] });
    } else if (t === "galleta") {
      const Rr = 0.035, n = p.n ?? 1, mt = M("comida", p.color || "#d9a256");
      for (let k = 0; k < n; k++) {
        const y = 0.004 + k * 0.009, rot = k * 0.7;
        b.pon(mt, G.bulto(Rr, 17 + k, 0.08, 1), (R() - 0.5) * 0.004, y, 0, { s: [1, 0.12, 1], ry: rot });
        if (p.chips) for (let i = 0; i < 7; i++) { const a = i * 2.39996 + k, d = Rr * 0.75 * Math.sqrt((i + 0.5) / 7); b.pon(M("comida", "#3a1f12"), G.esf(0.0045, 5, 4), Math.cos(a) * d, y + 0.004, Math.sin(a) * d); }
      }
      b.agarre = { pos: [Rr, 0.004, 0], eje: [0, 0, 1] };
    } else if (t === "soda") {
      for (let k = 0; k < 4; k++) {
        b.pon(M("comida", "#e8c88e"), G.caja(0.055, 0.005, 0.055, 0.002), 0, 0.003 + k * 0.0055, 0, { ry: k * 0.12 });
      }
      for (let i = 0; i < 9; i++) b.pon(M("comida", "#c79a5a"), G.cil(0.0015, 0.0015, 0.001, 5), (i % 3 - 1) * 0.015, 0.0245, (Math.floor(i / 3) - 1) * 0.015);
      b.agarre = { pos: [0.027, 0.01, 0], eje: [0, 0, 1] };
    }
  },

  com_pizza(b, p, R) {
    const Rr = p.radio ?? 0.15, masa = M("comida", "#d9a256"), queso = M("fruta", "#f4cc5a", { r: 0.5 }), salsa = M("fruta", C.salsa, { r: 0.4 });
    const ingredientes = (filtro) => {
      const n = p.n ?? 14;
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996, d = Math.sqrt((i + 0.5) / n) * Rr * 0.78, x = Math.cos(a) * d, z = Math.sin(a) * d;
        if (filtro && !filtro(x, z)) continue;
        const k = i % 4, y = 0.017;
        if (k === 0) b.pon(M("fruta", "#1e1a1c"), G.toro(0.006, 0.0025, 4, 10), x, y, z, { rx: PI / 2 });
        else if (k === 1) b.pon(M("comida", "#e8dcc8"), G.cil(0.012, 0.012, 0.003, 10, false), x, y, z, { s: [1, 1, 0.6], ry: a });
        else if (k === 2) b.pon(M("fruta", p.verdura || "#3f8a2e"), G.toro(0.012, 0.0028, 4, 10, PI), x, y, z, { rx: PI / 2, rz: a });
        else b.pon(M("hoja", "#2f6a2a"), G.esf(0.008, 6, 4), x, y, z, { s: [1, 0.2, 0.6], ry: a });
      }
    };
    if (p.tajada) {
      const a = 0.42, sector = (k) => { const pts = [[0, 0]]; for (let i = 0; i <= 8; i++) { const t = -a + (2 * a * i) / 8; pts.push([Math.cos(t) * Rr * k, Math.sin(t) * Rr * k]); } return pts; };
      b.en(-Rr * 0.5, 0, 0, null, () => {
        b.pon(masa, G.extru(sector(1), 0.008, 0, null, 1), 0, 0.004, 0, { rx: -PI / 2 });
        b.pon(masa, G.tubo([[Math.cos(-a) * Rr, 0.01, Math.sin(-a) * Rr], [Rr * 1.01, 0.011, 0], [Math.cos(a) * Rr, 0.01, Math.sin(a) * Rr]], 0.009, 12, 6), 0, 0, 0);
        b.pon(queso, G.extru(sector(0.93), 0.004, 0, null, 1), 0, 0.01, 0, { rx: -PI / 2 });
        ingredientes((x, z) => Math.abs(Math.atan2(z, x)) < a * 0.75 && Math.hypot(x, z) < Rr * 0.85 && Math.hypot(x, z) > Rr * 0.12);
      });
      b.agarre = { pos: [Rr * 0.45, 0.01, 0], eje: [1, 0, 0] };
      return;
    }
    if (p.tabla) {
      b.pon(M("madera", "#b88a5a"), G.cil(Rr * 1.15, Rr * 1.15, 0.015, 40), 0, 0.0075, 0);
      b.pon(M("madera", "#b88a5a"), G.caja(0.08, 0.015, 0.05, 0.006), Rr * 1.15 + 0.03, 0.0075, 0);
    }
    const y0 = p.tabla ? 0.015 : 0;
    b.en(0, y0, 0, null, () => {
      b.pon(masa, G.cil(Rr, Rr, 0.008, 40), 0, 0.004, 0);
      b.pon(masa, G.toro(Rr * 0.97, 0.011, 8, 40), 0, 0.01, 0, { rx: PI / 2 });
      b.pon(salsa, G.cil(Rr * 0.93, Rr * 0.93, 0.004, 40), 0, 0.009, 0);
      b.pon(queso, G.bulto(Rr * 0.9, 5, 0.06, 2), 0, 0.012, 0, { s: [1, 0.0035 / (Rr * 0.9), 1] });
      ingredientes(null);
      if (p.cortes) for (let i = 0; i < 4; i++) b.pon(M("comida", "#c9893e"), G.caja(Rr * 1.9, 0.0025, 0.002), 0, 0.0175, 0, { ry: (i / 4) * PI });
    });
    b.superficie = null;
  },

  com_sandwich(b, p, R) {
    const t = p.tipo;
    if (t === "hamburguesa" || t === "hamburguesa_pollo") {
      const Rr = 0.05, pan = M("fruta", "#c47a2c", { r: 0.35 });
      b.pon(pan, cuerpoFruta({ huevo: -0.6, hoyoAbajo: -0.15 }, Rr, 0.022), 0, 0, 0);
      let y = 0.02;
      if (t === "hamburguesa") {
        b.pon(M("comida", "#5a321e", { r: 0.7 }), G.bulto(Rr * 1.03, 31, 0.05, 2), 0, y + 0.008, 0, { s: [1, 0.16, 1] }); y += 0.016;
        b.pon(M("fruta", C.queso, { r: 0.4 }), G.caja(Rr * 1.7, 0.003, Rr * 1.7, 0.001), 0, y + 0.0015, 0, { ry: 0.4 }); y += 0.003;
      } else {
        b.pon(M("comida", "#d79a4a", { r: 0.8 }), G.bulto(Rr * 1.08, 37, 0.14, 2), 0, y + 0.009, 0, { s: [1.15, 0.18, 0.95] }); y += 0.018;
      }
      rodajaTomate(b, 0.012, y, 0.01, Rr * 0.6); rodajaTomate(b, -0.02, y, -0.01, Rr * 0.6); y += 0.006;
      b.pon(M("hoja", C.lechuga), G.bulto(Rr * 1.05, 41, 0.25, 1), 0, y + 0.002, 0, { s: [1, 0.06, 1] }); y += 0.004;
      b.pon(pan, cuerpoFruta({ huevo: -0.55, hoyoAbajo: 0 }, Rr * 1.02, 0.045), 0, y, 0);
      for (let i = 0; i < 20; i++) { const v = 0.6 + 0.35 * ((i * 0.618) % 1), a = i * 2.39996, r = Math.sin(PI * v) * Rr * (1 - 0.55 * (v - 0.5)) * 1.02; b.pon(M("comida", "#f3e2b0"), G.esf(0.0022, 4, 3), Math.sin(a) * r, y + 0.045 * (1 - Math.cos(PI * v)) / 2, Math.cos(a) * r, { s: [1, 0.5, 1.8] }); }
      b.agarre = { pos: [0, y * 0.6, 0], eje: [0, 0, 1] };
    } else if (t === "triangulo") {
      const L = 0.1, tri = [[-L / 2, 0], [L / 2, 0], [0, L * 0.85]];
      const capa = (mat, h, y, k = 1) => b.pon(mat, G.extru(tri.map(([x, z]) => [x * k, z * k - (k - 1) * L * 0.3]), h, 0, null, 1), 0, y + h / 2, 0, { rx: -PI / 2 });
      const tajadaPan = (y) => { capa(M("comida", C.corteza), 0.011, y, 1); capa(M("comida", C.miga), 0.013, y - 0.001, 0.94); };
      b.en(0, 0, -L * 0.4, null, () => {
        tajadaPan(0);
        capa(M("hoja", C.lechuga), 0.004, 0.011, 1.05);
        capa(M("fruta", p.relleno || "#f2d79a", { r: 0.6 }), 0.008, 0.015, 1.0);
        capa(M("fruta", C.tomate, { r: 0.4 }), 0.004, 0.023, 0.97);
        tajadaPan(0.027);
      });
      b.agarre = { pos: [0, 0.02, 0], eje: [1, 0, 0] };
    } else if (t === "pan_pollo") {
      b.pon(M("comida", C.corteza), cuerpoFruta({ hoyoAbajo: -0.05 }, 0.045, 0.03), 0, 0, 0, { s: [1.3, 1, 0.95] });
      tiras(b, R, M("comida", "#e7c79a", { r: 0.6 }), 0, 0.026, 0, 6, 0.025, 0.045);
      b.pon(M("hoja", C.lechuga), G.bulto(0.05, 45, 0.3, 1), 0, 0.036, 0, { s: [1.1, 0.08, 0.8] });
      b.pon(M("comida", C.corteza), cuerpoFruta({ huevo: -0.4, rugoso: 0.03 }, 0.046, 0.04), 0, 0.038, -0.004, { s: [1.3, 1, 0.95], rx: -0.2 });
      b.agarre = { pos: [0, 0.03, 0], eje: [1, 0, 0] };
    } else if (t === "wrap") {
      const L = 0.16, tort = M("comida", "#efd9a8");
      b.pon(tort, G.cil(0.028, 0.028, L, 20, true), 0, 0.028, 0, { rz: PI / 2 });
      b.pon(M("hoja", C.lechuga), G.cil(0.024, 0.024, 0.002, 16), L / 2, 0.028, 0, { rz: PI / 2 });
      b.pon(M("fruta", C.pollo, { r: 0.6 }), G.cil(0.018, 0.018, 0.003, 14), L / 2 + 0.0005, 0.028, 0.003, { rz: PI / 2 });
      b.pon(M("fruta", C.tomate), G.cil(0.006, 0.006, 0.004, 8), L / 2 + 0.001, 0.035, -0.008, { rz: PI / 2 });
      b.pon(M("papel", "#f4f1ea"), G.cil(0.0295, 0.0295, L * 0.45, 20, true), -L * 0.28, 0.028, 0, { rz: PI / 2 });
      b.agarre = { pos: [-L * 0.3, 0.028, 0], eje: [1, 0, 0] };
    } else if (t === "taco") {
      const tort = M("comida", "#e8c27a");
      b.pon(M("comida", "#e8c27a", { doble: true }), tornoMod("taco", 20, 2, (th, v) => [0.05, 0.1 * v - 0.05], PI, TAU), 0, 0.05, 0, { rz: PI / 2, s: [1, 1, 0.55] });
      tiras(b, R, M("comida", C.res), 0, 0.03, 0, 5, 0.012, 0.035);
      b.pon(M("hoja", C.lechuga), G.bulto(0.04, 47, 0.35, 1), 0, 0.05, 0, { s: [1.3, 0.25, 0.35] });
      for (let i = 0; i < 4; i++) b.pon(M("fruta", C.tomate), G.caja(0.008, 0.008, 0.008), (i - 1.5) * 0.02, 0.058, 0.004 * (i % 2));
      b.agarre = { pos: [0, 0.02, 0], eje: [1, 0, 0] };
    }
  },

  // Platos servidos sobre un plato blanco
  com_plato(b, p, R) {
    const t = p.tipo, y = platoBase(b, p.radio ?? 0.13, p.colorPlato);
    const arroz = M("comida", C.arroz);
    if (t === "arroz_pollo") {
      monton(b, M("comida", "#6f9a3a"), 0.05, -0.02, y, 0.01, 0.5, 3);
      presaPollo(b, 0.035, y + 0.008, -0.01, 1, 0.5);
      for (let i = 0; i < 8; i++) b.pon(M("fruta", ["#e8762a", "#4f9a35", "#f2c53d"][i % 3]), G.caja(0.006, 0.006, 0.006), -0.04 + (i % 4) * 0.015, y + 0.026, -0.01 + Math.floor(i / 4) * 0.02);
    } else if (t === "lomo_saltado") {
      monton(b, arroz, 0.035, -0.045, y, 0.02, 0.85, 5, 0.05);
      papas(b, R, 0.03, y, 0.03, 12, 0.025);
      tiras(b, R, M("fruta", C.res, { r: 0.45 }), 0.02, y + 0.006, -0.02, 8, 0.03);
      for (let i = 0; i < 4; i++) b.pon(M("fruta", "#7c2a4a", { r: 0.5 }), G.toro(0.015, 0.003, 4, 10, PI), 0.015 + (i % 2) * 0.02, y + 0.02, -0.02 + Math.floor(i / 2) * 0.02, { ry: i, rx: PI / 2 });
      for (let i = 0; i < 4; i++) b.pon(M("fruta", C.tomate), G.caja(0.016, 0.01, 0.01, 0.003), 0.03 - (i % 2) * 0.025, y + 0.024, -0.025 + i * 0.008, { ry: i * 0.8 });
    } else if (t === "tallarines") {
      monton(b, M("comida", "#e9c878"), 0.055, 0, y, 0, 0.22, 7, 0.1);
      fideos(b, R, M("comida", "#ecd08a"), 0, y + 0.006, 0, 0.068, 22);
      b.pon(M("fruta", p.salsa || C.salsa, { r: 0.35 }), G.bulto(0.035, 19, 0.25, 1), 0, y + 0.026, 0, { s: [1, 0.3, 1] });
      if (p.salsa) b.pon(M("hoja", "#2f6a2a"), G.esf(0.006, 6, 4), 0.01, y + 0.036, 0.005, { s: [1, 0.3, 0.6] });
      else b.pon(M("comida", "#f4eee0"), G.bulto(0.01, 9, 0.3, 1), 0.008, y + 0.035, 0, { s: [1, 0.5, 1] });
    } else if (t === "pollo_brasa") {
      b.en(-0.02, y, 0, null, () => {
        b.pon(M("fruta", "#8a4a1a", { r: 0.45 }), G.bulto(0.045, 53, 0.12, 2), 0, 0.022, 0, { s: [1.2, 0.6, 0.95] });
        b.pon(M("ceramica", "#efe6d2"), G.cil(0.006, 0.007, 0.03, 8), -0.055, 0.02, 0, { rz: PI / 2 });
      });
      papas(b, R, 0.045, y, 0.0, 14, 0.03);
      for (let i = 0; i < 3; i++) hojaLechuga(b, -0.03 + i * 0.02, y + 0.003, 0.06, 0.035, i);
    } else if (t === "papa_huancaina") {
      for (let i = 0; i < 4; i++) b.pon(M("comida", "#f2d48a"), G.cil(0.028, 0.028, 0.012, 18), Math.cos(i * 1.6) * 0.035, y + 0.006, Math.sin(i * 1.6) * 0.035);
      b.pon(M("fruta", C.huancaina, { r: 0.35 }), G.bulto(0.075, 23, 0.12, 2), 0, y + 0.012, 0, { s: [1, 0.12, 1] });
      for (let i = 0; i < 2; i++) {
        b.pon(M("ceramica", "#f8f6f0"), G.esf(0.015, 12, 8), -0.025 + i * 0.05, y + 0.021, 0.0, { s: [1, 0.55, 1.3] });
        b.pon(M("fruta", "#f2b62a", { r: 0.5 }), G.cil(0.008, 0.008, 0.002, 12), -0.025 + i * 0.05, y + 0.029, 0);
      }
      b.pon(M("fruta", "#2a1f26"), G.esf(0.007, 8, 6), 0, y + 0.024, 0.03, { s: [1, 1.3, 1] });
      for (let i = 0; i < 3; i++) hojaLechuga(b, -0.06 + i * 0.05, y + 0.002, -0.07, 0.04, i);
    } else if (t === "chaufa") {
      monton(b, M("comida", "#c9984a"), 0.06, 0, y, 0, 0.6, 11, 0.06);
      for (let i = 0; i < 16; i++) { const a = i * 2.39996, d = 0.045 * Math.sqrt((i + 0.5) / 16); b.pon(M("fruta", i % 3 ? "#f2c53d" : "#4f9a35"), G.caja(0.009, 0.005, i % 3 ? 0.009 : 0.004), Math.cos(a) * d, y + 0.052 * (1 - (d / 0.066) ** 2) + 0.011, Math.sin(a) * d, { ry: a }); }
    } else if (t === "causa") {
      b.pon(M("comida", "#f4cf4a", { r: 0.6 }), G.cil(0.035, 0.035, 0.022, 28), 0, y + 0.011, 0);
      b.pon(M("fruta", "#f2ead6", { r: 0.6 }), G.cil(0.034, 0.034, 0.008, 28), 0, y + 0.026, 0);
      b.pon(M("comida", "#f4cf4a", { r: 0.6 }), G.cil(0.035, 0.035, 0.02, 28), 0, y + 0.04, 0);
      b.pon(M("fruta", "#9cbd4a", { r: 0.5 }), G.cil(0.03, 0.03, 0.004, 24), 0, y + 0.052, 0);
      b.pon(M("ceramica", "#f8f6f0"), G.esf(0.01, 10, 8), 0, y + 0.058, 0, { s: [1, 0.6, 1] });
      b.pon(M("fruta", "#2a1f26"), G.esf(0.005, 8, 6), 0.012, y + 0.058, 0.008);
    } else if (t === "desayuno") {
      huevoFrito(b, -0.03, y, 0.01, 0.75);
      b.en(0.045, y, 0, { ry: 0.4 }, () => FAMILIAS.com_pan(b, { tipo: "tostada" }, R));
      b.agarre = null;
    } else if (t === "ensalada") {
      for (let i = 0; i < 9; i++) hojaLechuga(b, Math.cos(i * 2.4) * 0.03, y + 0.003 + i * 0.001, Math.sin(i * 2.4) * 0.03, 0.05, i * 0.7);
      for (let i = 0; i < 4; i++) rodajaTomate(b, Math.cos(i * 1.57 + 0.4) * 0.045, y + 0.01, Math.sin(i * 1.57 + 0.4) * 0.045, 0.016);
      for (let i = 0; i < 4; i++) b.pon(M("fruta", "#f6f0dc", { r: 0.5 }), G.toro(0.01, 0.0025, 4, 12), Math.cos(i * 1.57) * 0.02, y + 0.02, Math.sin(i * 1.57) * 0.02, { rx: PI / 2 + 0.3 });
      for (let i = 0; i < 5; i++) b.pon(M("fruta", "#2f5a24", { r: 0.3 }), G.cil(0.009, 0.009, 0.004, 12), Math.cos(i * 1.26) * 0.06, y + 0.012, Math.sin(i * 1.26) * 0.06, { rz: 0.3 });
    } else if (t === "menestra") {
      monton(b, arroz, 0.035, -0.035, y, 0.0, 0.85, 5, 0.05);
      monton(b, M("fruta", "#7a4a2a", { r: 0.5 }), 0.045, 0.035, y, 0.0, 0.3, 27, 0.2);
      for (let i = 0; i < 14; i++) { const a = i * 2.39996, d = 0.035 * Math.sqrt((i + 0.5) / 14); b.pon(M("fruta", "#5e3418", { r: 0.4 }), G.esf(0.0055, 6, 4), 0.035 + Math.cos(a) * d, y + 0.012, Math.sin(a) * d, { s: [1.4, 0.8, 1] }); }
      b.pon(M("fruta", "#c9a26a", { r: 0.5 }), G.caja(0.04, 0.012, 0.02, 0.005), 0.0, y + 0.01, 0.06, { ry: 0.2 });
    }
  },

  com_sopa(b, p, R) {
    const Rr = p.radio ?? 0.085, H = Rr * 0.65, mt = M("ceramica", p.colorPlato || "#f4f2ec");
    const pts = [[Rr * 0.5, 0], [Rr * 0.55, H * 0.06], [Rr * 0.85, H * 0.45], [Rr, H]];
    b.pon(mt, G.torno(hueco(pts, 0.004), 36), 0, 0, 0);
    if (p.asas) for (const sx of [-1, 1]) b.pon(mt, G.caja(0.03, 0.006, 0.03, 0.003), sx * (Rr + 0.01), H - 0.004, 0);
    const y = H * 0.8, rl = Rr * 0.92;
    b.pon(M("fruta", p.caldo || "#e8b84a", { r: 0.2 }), G.cil(rl, rl, 0.002, 32), 0, y, 0);
    if (p.tipo === "caldo") {
      presaPollo(b, 0.005, y - 0.012, 0, 0.85, 1.2);
      fideos(b, R, M("comida", "#f2dc9a"), 0, y - 0.006, 0, rl * 0.8, 8);
      for (let i = 0; i < 10; i++) { const a = i * 2.39996, d = rl * 0.85 * Math.sqrt((i + 0.5) / 10); b.pon(M("hoja", "#4f9a35"), G.cil(0.002, 0.002, 0.004, 6), Math.cos(a) * d, y + 0.002, Math.sin(a) * d); }
    } else if (p.tipo === "verduras") {
      for (let i = 0; i < 18; i++) { const a = i * 2.39996, d = rl * 0.85 * Math.sqrt((i + 0.5) / 18); const c = ["#e8762a", "#f2d48a", "#5fa83a"][i % 3]; b.pon(M("fruta", c, { r: 0.5 }), i % 3 === 2 ? G.esf(0.0045, 6, 4) : G.caja(0.01, 0.008, 0.01), Math.cos(a) * d, y + 0.001, Math.sin(a) * d, { ry: a }); }
    } else if (p.tipo === "crema") {
      b.pon(M("fruta", "#fbf6ec", { r: 0.3 }), G.toro(rl * 0.35, 0.003, 4, 24, PI * 1.6), 0, y + 0.0015, 0, { rx: PI / 2 });
      for (let i = 0; i < 6; i++) b.pon(M("comida", "#d9a256"), G.caja(0.009, 0.009, 0.009), Math.cos(i) * rl * 0.6, y + 0.002, Math.sin(i) * rl * 0.6, { ry: i });
    }
    b.agarre = { pos: [Rr, H * 0.6, 0], eje: [0, 0, 1] };
  },

  com_huevo(b, p, R) {
    const t = p.tipo, cas = M("ceramica", p.color || "#f1e7d8", { r: 0.55 });
    const huevoGeo = cuerpoFruta({ huevo: -0.35, nu: 14, nv: 10 }, 0.021, 0.058);
    if (t === "entero") { b.pon(cas, cuerpoFruta({ huevo: -0.35 }, 0.021, 0.058), 0, 0, 0); b.agarre = { pos: [0, 0.03, 0], eje: [0, 1, 0] }; }
    else if (t === "frito") { huevoFrito(b, 0, 0, 0, 1); b.agarre = null; }
    else if (t === "duro") {
      platoBase(b, 0.07);
      for (const sx of [-1, 1]) {
        b.pon(M("ceramica", "#f8f6f0", { r: 0.5 }), G.semi(0.02, 16, 8), sx * 0.024, 0.005 + 0.014, 0, { rx: PI, s: [1, 0.7, 1.4] });
        b.pon(M("ceramica", "#f8f6f0", { r: 0.5 }), G.cil(0.02, 0.02, 0.001, 16), sx * 0.024, 0.0195, 0, { s: [1, 1, 1.4] });
        b.pon(M("fruta", "#f2b62a", { r: 0.6 }), G.semi(0.011, 12, 6), sx * 0.024, 0.0198, 0.002, { s: [1, 0.35, 1.2] });
      }
    } else if (t === "maple") {
      const n = p.n ?? 6, cols = n / 2, carton = M("papel", "#c9b28a", { r: 0.95 });
      const W = cols * 0.05 + 0.01, D = 0.11;
      b.pon(carton, G.caja(W, 0.035, D, 0.004), 0, 0.0175, 0);
      if (p.tapa) b.pon(carton, G.caja(W, 0.025, D, 0.004), 0, 0.03, -D / 2 - 0.035, { rx: -1.9 });
      for (let i = 0; i < n; i++) { const x = -W / 2 + 0.03 + (i % cols) * 0.05, z = (Math.floor(i / cols) - 0.5) * 0.05; b.pon(cas, huevoGeo, x, 0.02, z); }
      b.superficie = null;
    } else if (t === "huevera") {
      b.pon(M("ceramica", "#3a74b8"), G.torno([[0, 0], [0.022, 0], [0.02, 0.006], [0.008, 0.012], [0.008, 0.025], [0.02, 0.035], [0.022, 0.05], [0.019, 0.05], [0.017, 0.038], [0, 0.03]], 20), 0, 0, 0);
      b.pon(cas, huevoGeo, 0, 0.03, 0);
    }
  },

  com_queso(b, p, R) {
    const t = p.tipo, q = M("fruta", p.color || "#f2c53d", { r: 0.55 }), cort = M("comida", p.corteza || "#d9a23a");
    if (t === "rueda") {
      const Rr = p.radio ?? 0.15, H = p.alto ?? 0.1;
      b.pon(cort, G.torno([[0, 0], [Rr * 0.95, 0], [Rr, H * 0.15], [Rr * 1.01, H * 0.5], [Rr, H * 0.85], [Rr * 0.95, H], [0, H]], 36), 0, 0, 0);
      b.agarre = null;
    } else if (t === "cuna") {
      const L = 0.12, H = 0.07, W = 0.07;
      b.pon(q, G.extru([[0, 0], [L, -W / 2], [L, W / 2]], H, 0, null, 1), -L / 2, H / 2, 0, { rx: -PI / 2 });
      b.pon(cort, G.caja(0.006, H, W, 0.002), L / 2 + 0.002, H / 2, 0);
      const hoyos = [[0.02, 0.02], [0.05, 0.045], [0.08, 0.02], [0.06, 0.012]];
      for (const [x, y] of hoyos) for (const s of [-1, 1]) {
        const z = s * ((x / L) * W / 2);
        b.pon(M("fruta", "#d9a630", { r: 0.7 }), G.esf(0.007, 8, 6), -L / 2 + x, y, z, { s: [1, 1, 0.25] });
      }
      b.pon(M("fruta", "#d9a630", { r: 0.7 }), G.esf(0.008, 8, 6), -L / 2 + 0.07, H, 0.0, { s: [1, 0.25, 1] });
      b.agarre = { pos: [0, H / 2, 0], eje: [0, 0, 1] };
    } else if (t === "fresco") {
      b.pon(M("fruta", "#f8f5ec", { r: 0.75 }), G.torno([[0, 0], [0.07, 0], [0.074, 0.01], [0.074, 0.035], [0.07, 0.045], [0, 0.045]], 32), 0, 0.005, 0);
      b.pon(M("plastico", "#e8ecef"), G.cil(0.085, 0.085, 0.005, 32), 0, 0.0025, 0);
    } else if (t === "mantequilla") {
      b.pon(M("ceramica", "#f4f2ec"), G.caja(0.15, 0.008, 0.08, 0.004), 0, 0.004, 0);
      b.pon(M("fruta", "#f8e07a", { r: 0.35 }), G.caja(0.1, 0.03, 0.045, 0.004), 0, 0.023, 0);
      b.pon(M("metal", "#c8ccd0"), G.caja(0.12, 0.002, 0.012, 0.001), 0.01, 0.012, 0.032, { ry: 0.15 });
    }
  },

  com_postre(b, p, R) {
    const t = p.tipo;
    if (t === "cono") {
      const n = p.bolas ?? 1, cols = p.sabores || ["#f6d6e0", "#7a4a2a", "#f8f1dc"];
      b.pon(M("comida", "#d6a35a"), tornoMod("conoHelado", 32, 10, (th, v) => [0.028 * v * (1 + 0.04 * Math.abs(Math.sin(8 * th + v * 10))), 0.11 * v]), 0, 0, 0);
      for (let i = 0; i < n; i++) b.pon(M("fruta", cols[i % cols.length], { r: 0.6 }), G.bulto(0.03, 61 + i, 0.08, 2), (i % 2) * 0.004, 0.125 + i * 0.038, 0);
      b.agarre = { pos: [0, 0.05, 0], eje: [0, 1, 0] };
    } else if (t === "copa") {
      const v = M("vidrio", "#e8f2f4");
      b.pon(v, G.torno(hueco([[0.03, 0], [0.008, 0.008], [0.007, 0.05], [0.045, 0.07], [0.055, 0.095]], 0.0025), 24), 0, 0, 0);
      const cols = ["#f6d6e0", "#7a4a2a", "#f8f1dc"];
      for (let i = 0; i < 3; i++) b.pon(M("fruta", cols[i], { r: 0.6 }), G.bulto(0.028, 71 + i, 0.08, 2), Math.cos(i * 2.1) * 0.018, 0.1 + (i === 2 ? 0.025 : 0), Math.sin(i * 2.1) * 0.018);
      b.pon(M("comida", "#e6b86a"), G.caja(0.012, 0.06, 0.03, 0.002), 0.025, 0.13, 0, { rz: -0.3 });
      b.pon(M("fruta", "#b0101e", { r: 0.15 }), G.esf(0.01, 10, 8), 0, 0.16, 0);
    } else if (t === "paleta") {
      b.pon(M("madera", "#e2c79a"), G.caja(0.01, 0.06, 0.003, 0.001), 0, 0.03, 0);
      b.pon(M("fruta", p.color || "#e94b4b", { r: 0.35 }), G.caja(0.045, 0.085, 0.022, 0.011), 0, 0.1, 0);
      if (p.bano) b.pon(M("fruta", "#4a2416", { r: 0.3 }), G.caja(0.047, 0.035, 0.024, 0.011), 0, 0.128, 0);
      b.agarre = { pos: [0, 0.02, 0], eje: [0, 1, 0] };
    } else if (t === "gelatina") {
      platoBase(b, 0.09);
      b.pon(M("fruta", p.color || "#d0202c", { r: 0.08, transp: 0.88 }), tornoMod("gelatina", 48, 10, (th, v) => [0.055 * (1 - 0.35 * v) * (0.9 + 0.1 * Math.abs(Math.cos(4 * th))), 0.06 * v]), 0, 0.005, 0);
      b.pon(M("fruta", p.color || "#d0202c", { r: 0.08, transp: 0.88 }), G.cil(0.036, 0.036, 0.002, 24), 0, 0.066, 0);
    } else if (t === "flan") {
      platoBase(b, 0.08);
      b.pon(M("fruta", "#f2d07a", { r: 0.35 }), G.cil(0.032, 0.042, 0.04, 28), 0, 0.025, 0);
      b.pon(M("fruta", "#8a3e10", { r: 0.1 }), G.cil(0.033, 0.033, 0.004, 28), 0, 0.046, 0);
      b.pon(M("fruta", "#8a3e10", { r: 0.1 }), G.bulto(0.055, 17, 0.2, 1), 0, 0.005, 0, { s: [1, 0.04, 1] });
    } else if (t === "mazamorra" || t === "arroz_leche") {
      const v = M("vidrio", "#e8f2f4");
      b.pon(v, G.torno(hueco([[0.03, 0], [0.04, 0.01], [0.05, 0.05], [0.052, 0.06]], 0.003), 24), 0, 0, 0);
      const c = t === "mazamorra" ? "#4a1440" : "#f6eedc";
      b.pon(M(t === "mazamorra" ? "fruta" : "comida", c, { r: 0.4 }), G.cil(0.046, 0.034, 0.042, 24), 0, 0.025, 0);
      if (t === "mazamorra") for (let i = 0; i < 6; i++) b.pon(M("fruta", ["#f2c53d", "#2a1f26"][i % 2]), G.caja(0.007, 0.005, 0.007), Math.cos(i) * 0.025, 0.047, Math.sin(i) * 0.025);
      else b.pon(M("madera", "#8a4a22"), G.cil(0.004, 0.004, 0.06, 8), 0, 0.05, 0, { rz: PI / 2 - 0.2, ry: 0.4 });
      b.pon(M("comida", "#9a5a2a"), G.cil(0.02, 0.02, 0.0015, 16), 0.005, 0.0465, 0);
      b.agarre = { pos: [0, 0.03, 0], eje: [0, 1, 0] };
    }
  },

  // Empaques: sacos, bolsas, cajas y latas sin marca
  com_empaque(b, p, R) {
    const t = p.tipo;
    if (t === "saco") {
      const W = p.ancho ?? 0.4, H = p.alto ?? 0.6, mt = M("tela", p.color || "#e8e0cc");
      if (!p.abierto) {
        // saco cosido: sección casi cuadrada que se aplana arriba en la costura
        const D = W * 0.6;
        b.pon(mt, G.propia("saco" + [W, H], () => bolsa(W, H, D)), 0, 0, 0);
        for (let i = 0; i < 9; i++) b.pon(M("tela", "#8a6a3a"), G.caja(0.004, 0.014, 0.02), -W * 0.36 + i * W * 0.09, H - 0.008, 0);
        if (p.franja) b.pon(M("tela", p.franja), G.propia("sacoF" + [W, H], () => bolsa(W * 1.012, H * 0.1, D * 1.012, H * 0.4, H)), 0, 0, 0);
        b.agarre = { pos: [0, H, 0], eje: [1, 0, 0] };
      } else {
        b.pon(mt, tornoMod("costal" + [W, H], 24, 12, (th, v) => {
          const k = 1 - 0.18 * Math.pow(Math.abs(Math.sin(th)), 3);
          const r = (W / 2) * k * (0.9 + 0.12 * Math.sin(PI * Math.min(1, v * 1.2)));
          return [r * (1 + 0.04 * Math.sin(th * 5 + v * 7)), H * v];
        }), 0, 0, 0, { s: [1, 1, 0.7] });
        b.pon(M("tela", p.color || "#c9b48a"), G.toro(W * 0.45, 0.02, 6, 24), 0, H * 0.99, 0, { rx: PI / 2, s: [1, 0.7, 1] });
        for (let i = 0; i < 9; i++) { const a = i * 2.39996, d = W * 0.32 * Math.sqrt((i + 0.5) / 9); b.pon(M("comida", p.contenido || "#c9a26a"), G.bulto(0.045, 81 + i, 0.15, 1), Math.cos(a) * d, H * 0.98, Math.sin(a) * d * 0.7, { s: [1, 0.8, 0.8] }); }
        b.agarre = { pos: [0, H * 0.85, 0], eje: [1, 0, 0] };
      }
    } else if (t === "bolsa_pan") {
      const W = 0.16, H = 0.24, D = 0.1, pap = M("papel", "#c9a273");
      b.pon(pap, G.caja(W, H, D, 0.004), 0, H / 2, 0);
      for (let i = 0; i < 3; i++) b.pon(M("comida", C.corteza), cuerpoFruta({ lobulos: 2, prof: 0.18, nu: 16, nv: 10 }, 0.04, 0.045), (i - 1) * 0.045, H - 0.02, (i % 2) * 0.01, { s: [1, 1, 0.95], rz: (i - 1) * 0.2 });
      if (p.baguette) b.pon(M("comida", C.corteza), G.cil(0.025, 0.028, 0.25, 14), 0.03, H + 0.06, 0, { rz: -0.25 });
      b.agarre = { pos: [0, H * 0.6, 0], eje: [0, 1, 0] };
    } else if (t === "caja_cereal") {
      const W = 0.2, H = 0.29, D = 0.07;
      b.pon(M("papel", p.color || "#e5462e", { r: 0.5 }), G.caja(W, H, D, 0.002), 0, H / 2, 0);
      b.pon(M("papel", "#f6efe0"), G.cil(0.065, 0.065, 0.002, 24), 0, H * 0.4, D / 2 + 0.0005, { rx: PI / 2 });
      b.pon(M("ceramica", "#3a74b8"), G.cil(0.055, 0.04, 0.002, 24), 0, H * 0.36, D / 2 + 0.0012, { rx: PI / 2, s: [1, 1, 0.5] });
      for (let i = 0; i < 7; i++) b.pon(M("comida", "#e8b04a"), G.toro(0.009, 0.004, 4, 10), -0.03 + (i % 4) * 0.02, H * 0.42 + Math.floor(i / 4) * 0.015, D / 2 + 0.003);
      b.pon(M("papel", "#f2c53d"), G.caja(W * 0.8, 0.045, 0.002), 0, H * 0.82, D / 2 + 0.001);
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
    } else if (t === "caja_leche") {
      const W = 0.07, H = 0.19;
      b.pon(M("papel", "#f4f4f0", { r: 0.5 }), G.caja(W, H, W, 0.002), 0, H / 2, 0);
      b.pon(M("papel", "#f4f4f0", { r: 0.5 }), G.extru([[-W / 2, 0], [W / 2, 0], [0, 0.03]], W, 0, null, 1), 0, H, 0);
      b.pon(M("papel", "#f4f4f0", { r: 0.5 }), G.caja(0.004, 0.015, W, 0.001), 0, H + 0.036, 0);
      b.pon(M("papel", p.color || "#3a74b8"), G.caja(W + 0.001, H * 0.35, W + 0.001), 0, H * 0.3, 0);
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
    } else if (t === "cajita_jugo") {
      const W = 0.06, H = 0.1, D = 0.04;
      b.pon(M("papel", p.color || "#f39a1e", { r: 0.5 }), G.caja(W, H, D, 0.003), 0, H / 2, 0);
      b.pon(M("fruta", "#f6a12a"), G.cil(0.016, 0.016, 0.002, 18), -0.005, H * 0.45, D / 2 + 0.001, { rx: PI / 2 });
      b.pon(M("plastico", "#f2f2ee"), G.cil(0.0025, 0.0025, 0.07, 6), 0.015, H + 0.025, 0, { rz: -0.25 });
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
    } else if (t === "lata") {
      const Rr = p.radio ?? 0.038, H = p.alto ?? 0.11, met = M("metal", "#c8ccd0", { r: 0.25 });
      b.pon(met, G.torno([[0, 0], [Rr * 0.92, 0], [Rr, 0.004], [Rr, H - 0.004], [Rr * 0.92, H], [0, H]], 28), 0, 0, 0);
      b.pon(M("papel", p.color || "#2f7f3a"), G.cil(Rr * 1.005, Rr * 1.005, H * 0.7, 28, true), 0, H / 2, 0);
      b.pon(M("papel", "#f6efe0"), G.cil(Rr * 1.008, Rr * 1.008, H * 0.2, 28, true, 0), 0, H / 2, 0);
      for (const y of [0.01, H - 0.01]) b.pon(met, G.toro(Rr, 0.0015, 4, 28), 0, y, 0, { rx: PI / 2 });
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
    } else if (t === "canchita") {
      const r0 = 0.05, r1 = 0.075, H = 0.17;
      const rayas = 16;
      for (let i = 0; i < rayas; i++) b.pon(M("papel", i % 2 ? "#f6f2ea" : "#d0202c"), tornoMod("canch" + i, 2, 2, (th, v) => [lerp(r0, r1, v), H * v], (i / rayas) * TAU, ((i + 1) / rayas) * TAU), 0, 0, 0);
      b.pon(M("papel", "#f6f2ea"), G.cil(r0, r0, 0.002, 20), 0, 0.001, 0);
      for (let i = 0; i < 26; i++) { const a = i * 2.39996, d = r1 * 0.85 * Math.sqrt((i + 0.5) / 26); b.pon(M("comida", "#f8ecc4"), G.bulto(0.014, 90 + (i % 5), 0.35, 0), Math.cos(a) * d, H + 0.01 + 0.03 * (1 - d / r1), Math.sin(a) * d); }
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
    }
  },

  com_brocheta(b, p, R) {
    const L = 0.26, palo = M("madera", "#d9b98a"), t = p.tipo;
    const n = p.n ?? 1;
    for (let k = 0; k < n; k++) b.en(0, 0.02, (k - (n - 1) / 2) * 0.05, null, () => {
      b.pon(palo, G.cil(0.0025, 0.0025, L, 6), 0, 0, 0, { rz: PI / 2 });
      for (let i = 0; i < 4; i++) {
        const x = -L * 0.15 + i * 0.04;
        if (t === "anticucho") b.pon(M("fruta", "#5a2414", { r: 0.5 }), G.bulto(0.017, 100 + i + k, 0.18, 1), x, 0, 0, { s: [0.8, 1, 1.25] });
        else {
          const c = ["#e7c79a", "#c4161c", "#e7c79a", "#4f9a35"][i];
          if (i % 2) b.pon(M("fruta", c, { r: 0.35 }), G.caja(0.012, 0.034, 0.034, 0.004), x, 0, 0);
          else b.pon(M("comida", c), G.bulto(0.021, 110 + i, 0.15, 1), x, 0, 0);
        }
      }
      if (t === "anticucho") b.pon(M("comida", "#f2d48a"), G.cil(0.02, 0.02, 0.012, 14), L * 0.22, 0, 0, { rz: PI / 2 });
    });
    b.agarre = { pos: [-L * 0.42, 0.02, 0], eje: [1, 0, 0] };
  },

  com_golosina(b, p, R) {
    const t = p.tipo;
    if (t === "caramelo") {
      const env = M("plastico", p.color || "#e94b4b", { r: 0.2 });
      b.pon(env, G.cil(0.009, 0.009, 0.025, 12), 0, 0.009, 0, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(env, G.cono(0.009, 0.016, 8), sx * 0.02, 0.009, 0, { rz: (sx * PI) / 2 });
      b.agarre = { pos: [0, 0.009, 0], eje: [1, 0, 0] };
    } else if (t === "chupetin") {
      b.pon(M("plastico", "#f4f2ec"), G.cil(0.003, 0.003, 0.12, 6), 0, 0.06, 0);
      const cols = ["#e94b4b", "#f6f2ea", "#4aa3df", "#f2c53d"];
      for (let i = 0; i < 5; i++) b.pon(M("fruta", cols[i % 4], { r: 0.15 }), G.toro(0.006 + i * 0.008, 0.0045, 6, 24), 0, 0.16, 0);
      b.pon(M("fruta", "#e94b4b", { r: 0.15 }), G.cil(0.005, 0.005, 0.008, 10), 0, 0.16, 0, { rx: PI / 2 });
      b.agarre = { pos: [0, 0.04, 0], eje: [0, 1, 0] };
    } else if (t === "chocolate") {
      const W = 0.08, L = 0.16;
      b.pon(M("papel", p.color || "#7a1a2a", { r: 0.5 }), G.caja(W + 0.004, 0.013, L * 0.55, 0.002), 0, 0.0065, L * 0.22);
      b.pon(M("metal", "#c8ccd0", { r: 0.3 }), G.caja(W + 0.002, 0.0115, L, 0.001), 0, 0.006, 0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.pon(M("comida", "#4a2416", { r: 0.45 }), G.caja(W / 3 - 0.004, 0.006, 0.025, 0.002), (i - 1) * (W / 3), 0.014, -L / 2 + 0.017 + j * 0.028);
      b.agarre = { pos: [0, 0.006, L * 0.3], eje: [0, 0, 1] };
    } else if (t === "bombones") {
      const W = 0.16, D = 0.11;
      b.pon(M("papel", "#7a1a2a", { r: 0.5 }), G.caja(W, 0.02, D, 0.004), 0, 0.01, 0);
      b.pon(M("papel", "#c9a24a", { r: 0.4 }), G.caja(W - 0.01, 0.002, D - 0.01), 0, 0.02, 0);
      for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 0.045, z = (Math.floor(i / 3) - 0.5) * 0.045; b.pon(M("papel", "#5a2a1a"), G.cil(0.018, 0.014, 0.012, 14, true), x, 0.026, z); b.pon(M("fruta", i % 2 ? "#4a2416" : "#f1e2c8", { r: 0.35 }), G.semi(0.016, 14, 8), x, 0.024, z); }
    } else if (t === "algodon") {
      b.pon(M("madera", "#e2c79a"), G.cil(0.004, 0.004, 0.3, 6), 0, 0.15, 0);
      b.pon(M("pelaje", p.color || "#f6a6c8"), G.bulto(0.09, 7, 0.22, 2), 0, 0.33, 0, { s: [0.95, 1.25, 0.95] });
      b.agarre = { pos: [0, 0.1, 0], eje: [0, 1, 0] };
    } else if (t === "manzana_caramelo") {
      b.en(0, 0, 0, null, () => FRUTAS.fruta(b, { radio: 0.04, alto: 0.95, hoyo: 0.13, hoyoAbajo: 0.06, huevo: 0.12, color: "#a80d18", rug: 0.08 }, R));
      b.agarre = null;
      b.pon(M("madera", "#e2c79a"), G.cil(0.004, 0.004, 0.13, 6), 0, 0.12, 0);
      b.pon(M("fruta", "#8a0a14", { r: 0.05 }), G.bulto(0.045, 4, 0.1, 1), 0, 0.002, 0, { s: [1, 0.08, 1] });
      b.agarre = { pos: [0, 0.16, 0], eje: [0, 1, 0] };
    } else if (t === "turron") {
      b.pon(M("papel", "#f4f2ec"), G.caja(0.22, 0.004, 0.12, 0.001), 0, 0.002, 0);
      for (let i = 0; i < 3; i++) b.pon(M("comida", "#d9a256"), G.caja(0.2, 0.012, 0.1, 0.003), 0, 0.01 + i * 0.016, 0);
      for (let i = 0; i < 2; i++) b.pon(M("fruta", "#5a2410", { r: 0.2 }), G.caja(0.2, 0.004, 0.1, 0.001), 0, 0.018 + i * 0.016, 0);
      b.pon(M("fruta", "#5a2410", { r: 0.15 }), G.caja(0.2, 0.004, 0.1, 0.001), 0, 0.044, 0);
      chispas(b, R, 0, 0.047, 0, 0.045, 40, ["#e94b6a", "#f2c53d", "#4aa3df", "#6cc04a", "#f5f2ea", "#7a3fa0"]);
    }
  },

  // Envueltos: tamal, humita, empanada, papa rellena, tequeños
  com_envuelto(b, p, R) {
    const t = p.tipo;
    if (t === "tamal" || t === "humita") {
      const hoja = M("hoja", t === "tamal" ? "#3f6a2a" : "#b9c98a", { r: 0.6 });
      const W = t === "tamal" ? 0.12 : 0.06, L = t === "tamal" ? 0.16 : 0.13, H = t === "tamal" ? 0.05 : 0.04;
      b.pon(hoja, G.caja(W, H, L, H * 0.45), 0, H / 2, 0);
      if (t === "tamal") { for (let i = 0; i < 3; i++) b.pon(M("hoja", "#557a35", { r: 0.6 }), G.caja(W * 0.98, 0.002, L * 0.3), 0, H + 0.0005, -L * 0.3 + i * L * 0.3, { rx: (i - 1) * 0.05 }); }
      else for (const sz of [-1, 1]) b.pon(hoja, G.cono(W * 0.35, 0.04, 8), 0, H / 2, sz * (L / 2 + 0.015), { rx: (sz * PI) / 2 });
      for (const sz of [-1, 1]) b.pon(M("tela", "#d9c79a"), G.cil(W * 0.47, W * 0.47, 0.004, 12, true), 0, H / 2, sz * L * 0.22, { rx: PI / 2, s: [1, 1, H / W * 1.05] });
      b.agarre = { pos: [0, H / 2, 0], eje: [0, 0, 1] };
    } else if (t === "empanada") {
      // media luna rellena: planta en «D» (arco adelante, pliegue recto atrás) e hinchada al centro
      const Rr = 0.065, Dz = Rr * 0.8, zc = Dz * 0.38, H = 0.032;
      const rD = (th) => {
        const dx = Math.sin(th), dz = Math.cos(th);
        let t = Infinity;
        if (dz < 0) t = zc / -dz;
        const a = (dx * dx) / (Rr * Rr) + (dz * dz) / (Dz * Dz), bq = (2 * zc * dz) / (Dz * Dz), c = (zc * zc) / (Dz * Dz) - 1;
        const te = (-bq + Math.sqrt(bq * bq - 4 * a * c)) / (2 * a);
        return Math.min(t, te);
      };
      b.pon(M("fruta", "#d18a35", { r: 0.45 }), tornoMod("empanada", 40, 12, (th, v) => [rD(th) * Math.pow(Math.sin(PI * v), 0.7), H * (1 - Math.cos(PI * v)) / 2]), 0, 0, -zc);
      for (let i = 0; i < 15; i++) {
        const a = -PI / 2 + 0.25 + (i / 14) * (PI - 0.5), r = rD(a) + 0.004;
        b.pon(M("comida", "#c47a2c"), G.esf(0.0065, 6, 4), Math.sin(a) * r, H * 0.5, Math.cos(a) * r - zc, { s: [0.9, 0.6, 1.5], ry: a });
      }
      for (let i = 0; i < 3; i++) b.pon(M("comida", "#9a5a22"), G.caja(0.012, 0.002, 0.003), -0.015 + i * 0.015, H - 0.001, 0.0);
      b.agarre = { pos: [0, H / 2, -zc], eje: [1, 0, 0] };
    } else if (t === "papa_rellena") {
      platoBase(b, 0.09);
      b.pon(M("comida", "#9a5a22", { r: 0.75 }), G.bulto(0.04, 121, 0.1, 2), 0, 0.03, 0, { s: [1.4, 0.7, 0.95] });
      b.pon(M("fruta", "#7c2a4a", { r: 0.4 }), G.bulto(0.025, 125, 0.3, 1), 0.045, 0.012, 0.03, { s: [1, 0.3, 1] });
    } else if (t === "tequenos") {
      platoBase(b, 0.1);
      for (let i = 0; i < 5; i++) b.pon(M("comida", "#e0a24a", { r: 0.6 }), G.caja(0.016, 0.016, 0.07, 0.007), -0.035 + i * 0.018, 0.013 + (i % 2) * 0.004, -0.01, { ry: (i - 2) * 0.12 });
      b.pon(M("ceramica", "#f4f2ec"), G.torno(hueco([[0.012, 0], [0.018, 0.015], [0.02, 0.02]], 0.002), 16), 0.03, 0.005, 0.045);
      b.pon(M("fruta", "#c9e07a", { r: 0.3 }), G.cil(0.017, 0.017, 0.002, 16), 0.03, 0.022, 0.045);
    }
  },

  // Canastas y fruteros con comida dentro
  com_canasta(b, p, R) {
    const t = p.tipo, mimbre = M("mimbre", p.color || "#b8894e");
    if (t === "panera" || t === "huevos") {
      const Rr = 0.12, H = 0.07;
      b.pon(mimbre, G.torno(hueco([[Rr * 0.7, 0], [Rr * 0.85, H * 0.4], [Rr, H]], 0.006), 24), 0, 0, 0, { s: [1, 1, 0.75] });
      b.pon(mimbre, G.toro(Rr, 0.008, 6, 24), 0, H, 0, { rx: PI / 2, s: [1, 0.75, 1] });
      if (t === "panera") {
        b.pon(M("tela", "#d94a3a"), G.bulto(Rr * 0.95, 131, 0.25, 1), 0, H * 0.75, 0, { s: [1, 0.15, 0.75] });
        for (let i = 0; i < 5; i++) b.pon(M("comida", C.corteza), cuerpoFruta({ lobulos: 2, prof: 0.18, hoyoAbajo: -0.05, nu: 16, nv: 10 }, 0.04, 0.045), Math.cos(i * 1.25) * 0.05, H * 0.75, Math.sin(i * 1.25) * 0.035, { s: [1.3, 1, 0.95], ry: i * 0.9, rx: 0.15 * (i % 2) });
      } else {
        const g = cuerpoFruta({ huevo: -0.35, nu: 14, nv: 10 }, 0.021, 0.058);
        for (let i = 0; i < 9; i++) { const a = i * 2.39996, d = 0.075 * Math.sqrt((i + 0.5) / 9); b.pon(M("ceramica", i % 3 ? "#f1e7d8" : "#c9925a", { r: 0.55 }), g, Math.cos(a) * d, 0.012 + (i % 2) * 0.008, Math.sin(a) * d * 0.75, { rx: PI / 2 - 0.3, ry: a }); }
      }
      b.pon(mimbre, G.toro(Rr * 0.9, 0.007, 6, 20, PI), 0, H, 0, { s: [1, 1.1, 1] });
      b.agarre = { pos: [0, H + Rr * 0.95, 0], eje: [1, 0, 0] };
    } else if (t === "frutero") {
      const Rr = 0.14, mt = M("ceramica", p.color || "#f2efe6");
      b.pon(mt, G.torno(hueco([[0.05, 0], [0.05, 0.03], [Rr * 0.5, 0.04], [Rr * 0.9, 0.07], [Rr, 0.09]], 0.005), 32), 0, 0, 0);
      const pon = (fam, par, x, y, z, o) => b.en(x, y, z, o, () => FRUTAS[fam](b, par, R));
      pon("fruta", { radio: 0.04, alto: 0.95, hoyo: 0.13, hoyoAbajo: 0.06, huevo: 0.12, color: "#b81d24", tallo: 0.45, rug: 0.35, nu: 18, nv: 12 }, -0.045, 0.045, 0.02);
      pon("fruta", { radio: 0.04, alto: 0.95, hoyo: 0.03, rugoso: 0.015, semilla: 2, color: "#f08a14", rug: 0.55, nu: 18, nv: 12 }, 0.04, 0.045, 0.03);
      pon("fruta", { radio: 0.036, alto: 1.5, pera: 0.85, color: "#c9c94a", tallo: 0.6, rug: 0.45, nu: 18, nv: 12 }, 0.0, 0.045, -0.05);
      pon("racimo", { tipo: "platanos" }, 0.02, 0.07, 0.0, { ry: 0.6, rz: 0.2 });
      b.agarre = null;
      b.superficie = null;
    }
  },
};
// Saco relleno: superficie paramétrica; y0/y1 permiten sacar sólo una franja del mismo saco.
function bolsa(W, H, D, y0 = 0, Htot = H) {
  const nu = 32, nv = 14, pos = [], idx = [], uv = [];
  const Ht = Htot, ya = y0, yb = y0 + H;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const th = (i / nu) * TAU, yy = ya + ((yb - ya) * j) / nv, v = yy / Ht;
    const se = 1 / Math.pow(Math.pow(Math.abs(Math.cos(th)), 4) + Math.pow(Math.abs(Math.sin(th)), 4), 0.25);
    const panza = 0.88 + 0.12 * Math.sin(PI * Math.min(1, v * 1.1));
    const base = Math.min(1, v / 0.05) ** 0.4;
    const fx = panza * base * (1 - 0.06 * Math.max(0, v - 0.85) / 0.15), fz = panza * base * (v > 0.75 ? 1 - 0.9 * ((v - 0.75) / 0.25) ** 1.4 : 1);
    pos.push((W / 2) * se * Math.sin(th) * fx, yy, (D / 2) * se * Math.cos(th) * fz);
    uv.push(i / nu, v);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b2 = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b2, c, b2, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function huevoFrito(b, x, y, z, s) {
  b.en(x, y, z, { s }, () => {
    b.pon(M("ceramica", "#fbfaf6", { r: 0.3 }), G.bulto(0.055, 141, 0.18, 2), 0, 0.002, 0, { s: [1, 0.05, 0.9] });
    b.pon(M("fruta", "#f5a514", { r: 0.15 }), G.semi(0.019, 16, 8), 0.005, 0.003, 0, { s: [1, 0.7, 1] });
  });
}

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
const F = (id, nombre, sin, desc, par, une) => [id, nombre, L(sin), desc, par, une];
export const PIEZAS = [
  ...lote("com_pan", "comida", "mesa", [
    F("hogaza", "hogaza de pan", "pan redondo|pan campesino|bread loaf", "Pan redondo grande de corteza dorada con cortes enharinados.", { tipo: "hogaza" }),
    F("pan_largo", "pan de molde artesanal", "pan alargado|bâtard", "Pan alargado ovalado de corteza oscura con cortes.", { tipo: "hogaza", largo: 1.6, radio: 0.08, cortes: 4, color: "#9a5a24" }),
    F("pan_molde", "pan de molde", "pan de caja|pan blanco|sandwich bread", "Pan de molde rectangular con la tapa redondeada y rebanadas a la vista.", { tipo: "molde", rebanado: true }),
    F("baguette", "baguette", "pan baguette|flauta|french bread", "Pan largo y delgado con cortes diagonales.", { tipo: "baguette" }),
    F("pan_frances", "pan francés", "pan de batalla|pan de bodega|bread roll", "Pan francés peruano de dos lóbulos, crujiente.", { tipo: "frances" }, "mano"),
    F("pan_yema", "pan de yema", "bollo|bollo dulce|bun", "Bollo redondo dorado y brillante.", { tipo: "bollo" }, "mano"),
    F("pan_ajonjoli", "pan con ajonjolí", "pan de hamburguesa|sesame bun", "Pan redondo con semillas de ajonjolí encima.", { tipo: "bollo", radio: 0.05, ajonjoli: true, color: "#c98a3e" }, "mano"),
    F("croissant", "croissant", "cachito|medialuna|cuernito", "Croissant dorado en forma de media luna.", { tipo: "croissant" }, "mano"),
    F("rebanada_pan", "rebanada de pan", "tajada de pan|slice of bread", "Rebanada de pan de molde con corteza.", { tipo: "rebanada" }, "mano"),
    F("tostada", "tostada con mantequilla", "pan tostado|toast", "Rebanada tostada con un trozo de mantequilla.", { tipo: "tostada" }, "mano"),
    F("paneton", "panetón", "panettone|pan de pascua", "Panetón alto con su papel y frutas confitadas.", { tipo: "paneton" }),
    F("pan_pita", "pan árabe", "pan pita|pan plano|flatbread", "Pan plano redondo ligeramente inflado.", { tipo: "pita", color: "#d9a256" }, "mano"),
  ]),
  ...lote("com_pastel", "comida", "mesa", [
    F("torta", "torta", "pastel|torta de cumpleaños|cake", "Torta redonda con crema, borde rosado y fresas, sobre su base.", { tipo: "torta", fresas: true }),
    F("torta_cumpleanos", "torta de cumpleaños con velas", "pastel con velas|birthday cake", "Torta de cumpleaños con velas encendidas.", { tipo: "torta", velas: 5, borde: "#7ac8e8" }),
    F("torta_pisos", "torta de dos pisos", "torta de boda|torta de bodas|wedding cake", "Torta blanca de dos pisos para celebraciones.", { tipo: "torta", pisos: 2, radio: 0.14, borde: "#f1e2c8" }),
    F("tajada_torta", "tajada de torta", "porción de torta|slice of cake", "Porción triangular de torta con capas de crema y una fresa.", { tipo: "tajada" }),
    F("tajada_chocolate", "tajada de torta de chocolate", "porción de chocolate|chocolate cake slice", "Porción de torta de chocolate de capas oscuras.", { tipo: "tajada", chocolate: true }),
    F("cupcake", "cupcake", "quequito|magdalena|muffin", "Cupcake en su papel con crema en espiral y chispas.", { tipo: "cupcake" }, "mano"),
    F("cupcake_cereza", "cupcake con cereza", "cupcake decorado|cherry cupcake", "Cupcake de crema blanca con una cereza.", { tipo: "cupcake", crema: "#fbf4ea", cereza: true, papel: "#e94b6a" }, "mano"),
    F("pie", "pie de frutas", "tarta|pay|pie", "Pie redondo con relleno de frutas y enrejado de masa.", { tipo: "pie" }),
    F("keke", "keke", "queque|bizcocho|bundt cake", "Keke en forma de corona con glaseado blanco.", { tipo: "keke" }),
    F("brownies", "brownies", "brownie|chocolate brownie", "Tres cuadrados de brownie en un plato.", { tipo: "brownie" }),
    F("alfajor", "alfajor", "alfajor de manjar|alfajores", "Alfajor de dos galletas con manjar blanco y azúcar en polvo.", { tipo: "alfajor" }, "mano"),
  ]),
  ...lote("com_frito", "comida", "mesa", [
    F("dona", "dona", "rosquilla|donut|doughnut", "Dona con glaseado rosado y chispas de colores.", { tipo: "dona" }, "mano"),
    F("dona_chocolate", "dona de chocolate", "chocolate donut", "Dona cubierta de chocolate.", { tipo: "dona", glaseado: "#4a2416" }, "mano"),
    F("churro", "churro", "churro con azúcar|churros", "Churro estriado espolvoreado con azúcar.", { tipo: "churro" }, "mano"),
    F("picarones", "picarones", "buñuelos|picarón", "Plato de picarones en aros con miel de chancaca.", { tipo: "picarones" }),
    F("panqueques", "panqueques", "pancakes|tortitas|hotcakes", "Torre de panqueques con miel y mantequilla.", { tipo: "panqueques" }),
    F("waffle", "waffle", "gofre|wafle", "Waffle cuadriculado con fresa y crema en un plato.", { tipo: "waffle" }),
    F("galleta", "galleta con chispas", "galleta|cookie|chocolate chip cookie", "Galleta redonda con chispas de chocolate.", { tipo: "galleta", chips: true }, "mano"),
    F("galletas_pila", "pila de galletas", "galletas|stack of cookies", "Pila de cinco galletas de vainilla.", { tipo: "galleta", n: 5, color: "#e3b46a" }),
    F("galleta_soda", "galletas de soda", "galletas saladas|crackers", "Pila de galletas cuadradas de soda.", { tipo: "soda" }),
  ]),
  ...lote("com_pizza", "comida", "mesa", [
    F("pizza", "pizza de verduras", "pizza|pizza vegetariana|pizza margarita", "Pizza entera con queso, aceitunas, champiñones, pimiento y albahaca.", { cortes: true }),
    F("pizza_tabla", "pizza en tabla", "pizza servida|pizza on board", "Pizza grande sobre una tabla de madera con mango.", { tabla: true, radio: 0.17, n: 18, verdura: "#c4161c" }),
    F("tajada_pizza", "tajada de pizza", "porción de pizza|pizza slice", "Porción triangular de pizza con borde dorado.", { tajada: true, n: 30 }, "mano"),
  ]),
  ...lote("com_sandwich", "comida", "mano", [
    F("hamburguesa", "hamburguesa", "hamburguesa de carne|burger|hamburger", "Hamburguesa de carne con queso, tomate, lechuga y pan con ajonjolí.", { tipo: "hamburguesa" }),
    F("hamburguesa_pollo", "hamburguesa de pollo", "sánguche de pollo frito|chicken burger", "Hamburguesa de pollo apanado crocante con tomate y lechuga.", { tipo: "hamburguesa_pollo" }),
    F("sandwich", "sándwich triple", "sánguche|emparedado|sandwich", "Sándwich triangular con lechuga, palta y tomate.", { tipo: "triangulo" }),
    F("pan_pollo", "pan con pollo", "sánguche de pollo|chicken sandwich", "Pan francés relleno de pollo deshilachado y lechuga.", { tipo: "pan_pollo" }),
    F("wrap", "wrap", "burrito|tortilla enrollada", "Tortilla enrollada con pollo, lechuga y tomate, envuelta en papel.", { tipo: "wrap" }),
    F("taco", "taco", "taco de carne|tacos", "Tortilla doblada rellena de carne, lechuga y tomate.", { tipo: "taco" }),
  ]),
  ...lote("com_plato", "comida", "mesa", [
    F("arroz_con_pollo", "arroz con pollo", "plato de arroz verde|chicken and rice", "Plato de arroz verde con una presa de pollo y verduras.", { tipo: "arroz_pollo" }),
    F("lomo_saltado", "lomo saltado", "saltado de carne|beef stir fry", "Plato con tiras de carne, cebolla, tomate, papas fritas y arroz.", { tipo: "lomo_saltado" }),
    F("tallarines_rojos", "tallarines rojos", "fideos con salsa|spaghetti", "Plato de tallarines con salsa roja de tomate y queso.", { tipo: "tallarines" }),
    F("tallarines_verdes", "tallarines verdes", "fideos al pesto|pesto pasta", "Plato de tallarines con salsa verde de albahaca.", { tipo: "tallarines", salsa: "#4f8a2e" }),
    F("pollo_brasa", "pollo a la brasa con papas", "cuarto de pollo|roast chicken", "Cuarto de pollo dorado con papas fritas y ensalada.", { tipo: "pollo_brasa" }),
    F("papa_huancaina", "papa a la huancaína", "papas con crema amarilla|huancaina", "Rodajas de papa cubiertas de crema amarilla con huevo y aceituna.", { tipo: "papa_huancaina" }),
    F("arroz_chaufa", "arroz chaufa", "arroz frito|fried rice", "Montón de arroz frito con huevo y cebolla china.", { tipo: "chaufa" }),
    F("causa", "causa", "causa limeña|causa de pollo", "Causa amarilla en capas con palta, huevo y aceituna.", { tipo: "causa", radio: 0.1 }),
    F("desayuno", "huevo frito con tostada", "desayuno|breakfast plate", "Plato de desayuno con huevo frito y tostada con mantequilla.", { tipo: "desayuno" }),
    F("ensalada", "ensalada", "plato de ensalada|salad", "Ensalada de lechuga, tomate, cebolla y pepino en un plato.", { tipo: "ensalada" }),
    F("menestra", "menestra con arroz", "frejoles con arroz|beans and rice", "Plato de frejoles con arroz y plátano frito.", { tipo: "menestra" }),
  ]),
  ...lote("com_sopa", "comida", "mesa", [
    F("caldo_gallina", "caldo de gallina", "sopa de pollo|chicken soup", "Plato hondo de caldo con presa de pollo, fideos y cebolla china.", { tipo: "caldo" }),
    F("sopa_verduras", "sopa de verduras", "sopa|vegetable soup", "Plato hondo con sopa de verduras en cubitos.", { tipo: "verduras", caldo: "#d9a24a" }),
    F("crema_zapallo", "crema de zapallo", "crema|pumpkin soup", "Tazón con asas de crema anaranjada y crutones.", { tipo: "crema", caldo: "#ec8a2a", asas: true, radio: 0.07 }),
  ]),
  ...lote("com_huevo", "comida", "mesa", [
    F("huevo", "huevo", "huevo de gallina|egg", "Huevo entero de cáscara clara.", { tipo: "entero" }, "mano"),
    F("huevo_frito", "huevo frito", "huevo estrellado|fried egg", "Huevo frito con la yema entera.", { tipo: "frito" }),
    F("huevo_duro", "huevo duro partido", "huevo sancochado|boiled egg", "Huevo duro partido por la mitad en un platito.", { tipo: "duro" }),
    F("maple_huevos", "maple de huevos", "cartón de huevos|egg carton", "Cartón abierto con seis huevos.", { tipo: "maple", tapa: true }),
    F("bandeja_huevos", "bandeja de huevos", "maple de doce|tray of eggs", "Bandeja de cartón con doce huevos.", { tipo: "maple", n: 12 }),
    F("huevera", "huevo en huevera", "huevo pasado|egg cup", "Huevo en su huevera de cerámica azul.", { tipo: "huevera" }),
  ]),
  ...lote("com_queso", "comida", "mesa", [
    F("rueda_queso", "rueda de queso", "queso entero|cheese wheel", "Rueda grande de queso maduro.", { tipo: "rueda" }),
    F("cuna_queso", "cuña de queso", "trozo de queso|queso con huecos|cheese wedge", "Cuña de queso amarillo con agujeros.", { tipo: "cuna" }, "mano"),
    F("queso_fresco", "queso fresco", "quesillo|fresh cheese", "Queso fresco blanco y redondo sobre su base.", { tipo: "fresco" }),
    F("mantequilla", "mantequilla", "mantequillera|butter", "Barra de mantequilla en su platillo con un cuchillo de untar.", { tipo: "mantequilla" }),
  ]),
  ...lote("com_postre", "comida", "mano", [
    F("helado_cono", "helado de cono", "cono de helado|ice cream cone", "Cono de barquillo con una bola de helado de fresa.", { tipo: "cono" }),
    F("helado_triple", "helado de tres bolas", "cono triple|triple scoop", "Cono con tres bolas de helado de sabores.", { tipo: "cono", bolas: 3 }),
    F("copa_helado", "copa de helado", "sundae|copa helada", "Copa de vidrio con tres bolas de helado, barquillo y cereza.", { tipo: "copa" }, "mesa"),
    F("paleta_helado", "helado de palito", "paleta helada|popsicle", "Helado de palito de fresa.", { tipo: "paleta" }),
    F("paleta_chocolate", "paleta bañada", "helado bañado en chocolate|ice cream bar", "Helado de palito de vainilla con baño de chocolate.", { tipo: "paleta", color: "#f6eedc", bano: true }),
    F("gelatina", "gelatina", "jello|jelly", "Gelatina roja brillante en forma de molde.", { tipo: "gelatina" }, "mesa"),
    F("flan", "flan", "flan con caramelo|crème caramel", "Flan con caramelo sobre un platito.", { tipo: "flan" }, "mesa"),
    F("mazamorra", "mazamorra morada", "postre morado|purple corn pudding", "Pocillo de vidrio con mazamorra morada y canela.", { tipo: "mazamorra" }, "mesa"),
    F("arroz_con_leche", "arroz con leche", "rice pudding", "Pocillo de arroz con leche y una rama de canela.", { tipo: "arroz_leche" }, "mesa"),
  ]),
  ...lote("com_empaque", "comida", "suelo", [
    F("costal_arroz", "saco de arroz cerrado", "costal de arroz|sack of rice", "Saco de tela cerrado y amarrado arriba, con una franja.", { tipo: "saco", franja: "#3a74b8" }),
    F("saco_harina", "saco de harina", "costal de harina|flour sack", "Saco blanco de harina, más bajo y ancho.", { tipo: "saco", ancho: 0.45, alto: 0.45, color: "#f4f1ea", franja: "#c4161c" }),
    F("costal_papas", "costal de papas", "saco abierto|sack of potatoes", "Costal abierto lleno de papas.", { tipo: "saco", abierto: true, color: "#b89a6a", alto: 0.55 }),
    F("bolsa_pan", "bolsa de pan", "bolsa de papel|paper bag of bread", "Bolsa de papel con panes asomando.", { tipo: "bolsa_pan", baguette: true }, "mano"),
    F("caja_cereal", "caja de cereal", "cereal|cereal box", "Caja de cereal sin marca con un tazón dibujado.", { tipo: "caja_cereal" }, "mesa"),
    F("caja_leche", "caja de leche", "leche en caja|milk carton", "Envase de cartón de leche con tapa en techo.", { tipo: "caja_leche" }, "mesa"),
    F("cajita_jugo", "cajita de jugo", "juguito|juice box", "Cajita de jugo con su cañita.", { tipo: "cajita_jugo" }, "mano"),
    F("lata_conserva", "lata de conserva", "lata|enlatado|tin can", "Lata de conserva con etiqueta sin marca.", { tipo: "lata" }, "mesa"),
    F("canchita", "canchita", "pop corn|palomitas|popcorn", "Balde de rayas rojas y blancas lleno de canchita.", { tipo: "canchita" }, "mano"),
  ]),
  ...lote("com_brocheta", "comida", "mano", [
    F("anticuchos", "anticuchos", "brochetas de carne|beef skewers", "Dos palitos de anticucho de carne con papa dorada.", { tipo: "anticucho", n: 2 }),
    F("brocheta", "brocheta de pollo", "brocheta de verduras|chicken kebab", "Brocheta de pollo con pimiento y verduras.", { tipo: "pollo" }),
  ]),
  ...lote("com_golosina", "comida", "mano", [
    F("caramelo", "caramelo", "dulce|golosina|candy", "Caramelo envuelto en papel brillante.", { tipo: "caramelo" }),
    F("chupetin", "chupetín", "chupete|paleta de caramelo|lollipop", "Chupetín de espiral de colores en un palito.", { tipo: "chupetin" }),
    F("chocolate", "barra de chocolate", "chocolate|chocolate bar", "Barra de chocolate a medio desenvolver.", { tipo: "chocolate" }),
    F("bombones", "caja de bombones", "chocolates|bombones|box of chocolates", "Caja con seis bombones de chocolate.", { tipo: "bombones" }, "mesa"),
    F("algodon_azucar", "algodón de azúcar", "algodón dulce|cotton candy", "Algodón de azúcar rosado en un palo.", { tipo: "algodon" }),
    F("manzana_caramelo", "manzana acaramelada", "manzana de caramelo|candy apple", "Manzana cubierta de caramelo rojo en un palito.", { tipo: "manzana_caramelo" }),
    F("turron", "turrón", "turrón de doña pepa|nougat", "Turrón de capas con miel y grageas de colores.", { tipo: "turron" }, "mesa"),
  ]),
  ...lote("com_envuelto", "comida", "mesa", [
    F("tamal", "tamal", "tamales|tamale", "Tamal envuelto en hoja de plátano y amarrado.", { tipo: "tamal" }),
    F("humita", "humita", "humitas|tamal de choclo", "Humita envuelta en panca de choclo.", { tipo: "humita" }),
    F("empanada", "empanada", "empanada de carne|empanadas|turnover", "Empanada horneada en media luna con borde repulgado.", { tipo: "empanada" }, "mano"),
    F("papa_rellena", "papa rellena", "croqueta de papa|stuffed potato", "Papa rellena frita con salsa criolla en un plato.", { tipo: "papa_rellena" }),
    F("tequenos", "tequeños", "dedos de queso|cheese sticks", "Tequeños fritos con su salsa de guacamole.", { tipo: "tequenos" }),
  ]),
  ...lote("com_canasta", "comida", "mesa", [
    F("panera", "panera", "canasta de pan|bread basket", "Canasta de mimbre con mantel rojo y panes.", { tipo: "panera" }),
    F("canasta_huevos", "canasta de huevos", "cesta de huevos|egg basket", "Canasta de mimbre con huevos blancos y marrones.", { tipo: "huevos" }, "mano"),
    F("frutero", "frutero", "frutera|bowl de frutas|fruit bowl", "Frutero de cerámica con manzana, naranja, pera y plátanos.", { tipo: "frutero" }),
  ]),
];
export { FAMILIAS };
