/* Piezas: fuentes de luz (velas, candelabros, lámparas de aceite, faroles, antorchas, fogatas,
 * lámparas de casa y de estudio). Cada una declara b.luz = { color, intensidad, distancia, pos, llama }
 * (PointLight de three.js con decay 2) y pinta su parte luminosa con M("luz", …). */
import { G, M, PI, TAU, lote } from "./base.js";

/** Llama: gota exterior anaranjada translúcida y núcleo amarillo dentro. Base en (x, y, z). */
export function llama(b, x, y, z, h = 0.035, r = h * 0.28, o = {}) {
  const per = (k) => [[0, 0], [r * 0.55 * k, h * 0.07 * k], [r * k, h * 0.28 * k], [r * 0.85 * k, h * 0.52 * k], [r * 0.42 * k, h * 0.8 * k], [0, h * k]];
  b.pon(M("luz", o.color || "#ff6a10", { transp: 0.8, emisivo: 1.7 }), G.torno(per(1), 12), x, y, z, o.giro || null);
  b.pon(M("luz", o.nucleo || "#ffb83a", { emisivo: 1.8 }), G.torno(per(0.58), 10), x, y + h * 0.03, z, o.giro || null);
}
/** Racimo de llamas (fogata, antorcha): n lenguas alrededor de (x, y, z) dentro de un radio rad */
export function fuego(b, R, x, y, z, alto, rad, n = 5) {
  llama(b, x, y, z, alto, alto * 0.32);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.6, d = rad * (0.45 + R() * 0.5), h = alto * (0.45 + R() * 0.4);
    llama(b, x + Math.cos(a) * d, y, z + Math.sin(a) * d, h, h * 0.33, { giro: { rz: -Math.cos(a) * 0.25, rx: Math.sin(a) * 0.25 } });
  }
}
const mecha = (b, x, y, z, h = 0.008) => b.pon(M("mate", "#1d1712"), G.cil(0.0012, 0.0012, h, 5), x, y + h / 2, z);
// Vela de cera con su llama: radio r, alto h, base en (x, y, z)
function vela(b, x, y, z, r, h, color = "#f3ead8", conLlama = true) {
  b.pon(M("cera", color), G.torno([[0, 0], [r, 0], [r, h], [r * 0.8, h - r * 0.12], [0, h - r * 0.2]], 16), x, y, z);
  mecha(b, x, y + h - r * 0.22, z);
  if (conLlama) llama(b, x, y + h - r * 0.2 + 0.006, z, Math.max(0.018, r * 1.1), Math.max(0.005, r * 0.32));
}
const bombilla = (b, x, y, z, r = 0.03, color = "#ffe1b0", o = null) => b.pon(M("luz", color, { emisivo: 2 }), G.torno([[0, 0], [r * 0.38, 0], [r * 0.4, r * 0.5], [r * 0.95, r * 1.2], [r, r * 1.6], [r * 0.7, r * 2.15], [0, r * 2.3]], 14), x, y, z, o);
// Pantalla troncocónica de tela (abierta) iluminada desde dentro
const pantalla = (b, color, rb, rt, h, y, x = 0, z = 0) => b.pon(M("tela", color, { emisivo: 0.45, doble: true }), G.torno([[rb, 0], [rt, h]], 28), x, y, z);

const CALIDA = "#ffb35c", FOCO = "#ffd2a0", FUEGO = "#ff9a3c";

const FAMILIAS = {
  luz_vela(b, p, R) {
    const t = p.tipo || "pilar", oro = M("oro", p.color2 || "#c9a24a");
    if (t === "pilar") {
      const r = p.radio ?? 0.035, h = p.alto ?? 0.1;
      vela(b, 0, 0, 0, r, h, p.color);
      if (p.gotas) for (let i = 0; i < p.gotas; i++) { const a = R() * TAU, l = 0.015 + R() * 0.03; b.pon(M("cera", p.color || "#f3ead8"), G.cil(0.0045, 0.006, l, 6), Math.cos(a) * r, h - l / 2 - 0.004, Math.sin(a) * r); }
      if (p.plato) b.pon(M("ceramica", "#f2efe8"), G.torno([[0, 0], [r * 1.8, 0], [r * 2, 0.012], [r * 2.1, 0.016]], 24), 0, -0.016, 0);
      b.luz = { color: CALIDA, intensidad: r > 0.05 ? 1 : 0.7, distancia: 3, pos: [0, h + 0.02, 0], llama: true };
      b.agarre = { pos: [0, h * 0.4, 0], eje: [0, 1, 0] };
    } else if (t === "candelero") {
      b.pon(oro, G.torno([[0, 0], [0.055, 0], [0.05, 0.012], [0.018, 0.03], [0.012, 0.06], [0.022, 0.075], [0.011, 0.09], [0.01, 0.15], [0.02, 0.16], [0.028, 0.175], [0.026, 0.18], [0.012, 0.178], [0, 0.178]], 20), 0, 0, 0);
      vela(b, 0, 0.178, 0, 0.011, 0.2, p.color);
      b.luz = { color: CALIDA, intensidad: 0.7, distancia: 3, pos: [0, 0.4, 0], llama: true };
      b.agarre = { pos: [0, 0.1, 0], eje: [0, 1, 0] };
    } else if (t === "palmatoria") {
      b.pon(oro, G.torno([[0, 0], [0.065, 0], [0.072, 0.012], [0.068, 0.016], [0.06, 0.006], [0, 0.006]], 24), 0, 0, 0);
      b.pon(oro, G.cil(0.018, 0.02, 0.03, 14), 0, 0.02, 0);
      b.pon(oro, G.toro(0.018, 0.004, 6, 14), 0.075, 0.014, 0);
      vela(b, 0, 0.035, 0, 0.014, 0.09, p.color);
      b.luz = { color: CALIDA, intensidad: 0.6, distancia: 3, pos: [0, 0.14, 0], llama: true };
      b.agarre = { pos: [0.075, 0.014, 0], eje: [0, 0, 1] };
    } else if (t === "te") {
      b.pon(M("metal", "#c9ccd0", { r: 0.25 }), G.torno([[0, 0], [0.019, 0], [0.02, 0.016], [0.018, 0.016], [0.017, 0.002], [0, 0.002]], 20), 0, 0, 0);
      b.pon(M("cera", "#f6f1e4"), G.cil(0.0175, 0.0175, 0.012, 20), 0, 0.008, 0);
      mecha(b, 0, 0.014, 0, 0.005);
      llama(b, 0, 0.018, 0, 0.02, 0.0055);
      b.luz = { color: CALIDA, intensidad: 0.5, distancia: 2.5, pos: [0, 0.03, 0], llama: true };
    } else if (t === "vaso") {
      b.pon(M("vidrio", p.color2 || "#e7d9c4"), G.torno([[0, 0], [0.042, 0], [0.045, 0.11], [0.041, 0.11], [0.038, 0.004], [0, 0.004]], 24), 0, 0, 0);
      b.pon(M("cera", p.color || "#c84a3c"), G.cil(0.038, 0.038, 0.06, 24), 0, 0.034, 0);
      mecha(b, 0, 0.064, 0);
      llama(b, 0, 0.07, 0, 0.03, 0.008);
      b.luz = { color: CALIDA, intensidad: 0.7, distancia: 3, pos: [0, 0.1, 0], llama: true };
    } else if (t === "cumple") {
      // cupcake con una velita en espiral
      const pliegues = [];
      for (let k = 0; k <= 4; k++) pliegues.push([0.028 + k * 0.004, k * 0.009]);
      b.pon(M("papel", p.color2 || "#e2552d"), G.torno(pliegues, 18), 0, 0, 0);
      b.pon(M("comida", "#c98a43"), G.cil(0.042, 0.03, 0.036, 18), 0, 0.02, 0);
      b.pon(M("ceramica", p.color || "#f4b6c8"), G.torno([[0, 0], [0.047, 0], [0.05, 0.012], [0.04, 0.026], [0.028, 0.038], [0.014, 0.05], [0, 0.056]], 20), 0, 0.036, 0);
      for (let k = 0; k < 7; k++) { const a = R() * TAU, d = 0.02 + R() * 0.02; b.pon(M("plastico", ["#3d7fd1", "#f2c230", "#4caf50"][k % 3]), G.caja(0.008, 0.003, 0.003), Math.cos(a) * d, 0.07 - d * 0.7, Math.sin(a) * d, { ry: a }); }
      b.pon(M("cera", "#3d7fd1"), G.cil(0.004, 0.004, 0.06, 8), 0, 0.115, 0);
      for (let k = 0; k < 5; k++) b.pon(M("cera", "#f6f1e6"), G.toro(0.0042, 0.0012, 4, 10), 0, 0.093 + k * 0.01, 0, { rx: PI / 2 + 0.4 });
      mecha(b, 0, 0.145, 0, 0.006);
      llama(b, 0, 0.149, 0, 0.018, 0.005);
      b.luz = { color: CALIDA, intensidad: 0.6, distancia: 2.5, pos: [0, 0.18, 0], llama: true };
      b.agarre = { pos: [0, 0.03, 0], eje: [0, 1, 0] };
    }
  },

  luz_candelabro(b, p, R) {
    const n = p.brazos ?? 3, oro = M(p.mat || "oro", p.color || "#c9a24a");
    if (p.menora) {
      const H = 0.6;
      b.pon(oro, G.torno([[0, 0], [0.12, 0], [0.11, 0.02], [0.05, 0.05], [0.025, 0.1], [0.02, H - 0.02], [0, H - 0.02]], 20), 0, 0, 0);
      for (let i = 1; i <= 3; i++) {
        const r = i * 0.085;
        b.pon(oro, G.toro(r, 0.011, 6, 28, PI), 0, H - 0.02, 0, { rz: PI });
      }
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.085;
        b.pon(oro, G.torno([[0, 0], [0.012, 0], [0.026, 0.025], [0.028, 0.032], [0, 0.03]], 14), x, H - 0.025, 0);
        mecha(b, x, H + 0.005, 0, 0.006);
        llama(b, x, H + 0.008, 0, 0.035, 0.009);
      }
      b.luz = { color: CALIDA, intensidad: 2, distancia: 5, pos: [0, H + 0.06, 0], llama: true };
      return;
    }
    const H = 0.26, sep = n === 3 ? 0.12 : 0.1;
    b.pon(oro, G.torno([[0, 0], [0.08, 0], [0.075, 0.015], [0.025, 0.035], [0.016, 0.08], [0.028, 0.1], [0.014, 0.12], [0.013, H], [0.024, H + 0.015], [0, H + 0.03]], 20), 0, 0, 0);
    const brazos = n === 3 ? [-1, 1] : [-2, -1, 1, 2];
    const cima = H + 0.1;
    for (const k of brazos) {
      const x = k * sep;
      b.pon(oro, G.tubo([[0, H - 0.04, 0], [x * 0.5, H - 0.07, 0], [x, H - 0.02, 0], [x, cima - 0.03, 0]], 0.008, 20, 6), 0, 0, 0);
      b.pon(oro, G.torno([[0, 0], [0.01, 0], [0.026, 0.018], [0.024, 0.03], [0, 0.026]], 14), x, cima - 0.03, 0);
      vela(b, x, cima - 0.004, 0, 0.0105, 0.17, p.colorVela);
    }
    b.pon(oro, G.torno([[0, 0], [0.012, 0], [0.026, 0.06], [0.024, 0.075], [0, 0.07]], 14), 0, H + 0.03, 0);
    vela(b, 0, H + 0.1, 0, 0.0105, 0.19, p.colorVela);
    b.luz = { color: CALIDA, intensidad: 0.6 * (n + 1) * 0.8, distancia: 4, pos: [0, cima + 0.2, 0], llama: true };
    b.agarre = { pos: [0, 0.1, 0], eje: [0, 1, 0] };
  },

  // Lámparas de aceite de barro: la bíblica (pellizcada, con pico) y la redonda con asa
  luz_aceite(b, p, R) {
    const barro = M("barro", p.color || "#b06a40");
    if (p.redonda) {
      b.pon(barro, G.torno([[0, 0], [0.025, 0], [0.04, 0.008], [0.045, 0.018], [0.04, 0.026], [0.012, 0.03], [0.01, 0.024], [0, 0.024]], 24), 0, 0, 0);
      b.pon(barro, G.cil(0.008, 0.012, 0.04, 10), 0.055, 0.018, 0, { rz: PI / 2, s: [1, 1, 0.8] });
      b.pon(M("mate", "#2b1c12"), G.cil(0.01, 0.01, 0.002, 12), 0, 0.03, 0);
      b.pon(barro, G.toro(0.016, 0.005, 6, 14), -0.05, 0.025, 0);
      mecha(b, 0.078, 0.02, 0, 0.006);
      llama(b, 0.078, 0.024, 0, 0.035, 0.009);
      b.luz = { color: CALIDA, intensidad: 1.2, distancia: 4, pos: [0.078, 0.06, 0], llama: true };
      b.agarre = { pos: [-0.05, 0.025, 0], eje: [0, 0, 1] };
      return;
    }
    // bíblica: platillo de barro con el borde pellizcado en pico
    b.pon(barro, G.torno([[0, 0], [0.022, 0], [0.04, 0.012], [0.046, 0.026], [0.043, 0.03], [0.036, 0.022], [0, 0.016]], 24), 0, 0, 0, { s: [1, 1, 0.85] });
    b.pon(M("fruta", "#6b4a12", { r: 0.1 }), G.cil(0.034, 0.034, 0.002, 18), 0, 0.02, 0, { s: [1, 1, 0.85] });
    b.pon(barro, G.cono(0.02, 0.06, 12), 0.05, 0.022, 0, { rz: -PI / 2, s: [1, 1, 0.55] });
    mecha(b, 0.075, 0.024, 0, 0.007);
    llama(b, 0.075, 0.03, 0, 0.038, 0.01);
    b.luz = { color: CALIDA, intensidad: 1.2, distancia: 4, pos: [0.075, 0.07, 0], llama: true };
    b.agarre = { pos: [-0.04, 0.02, 0], eje: [0, 0, 1] };
  },

  luz_farol(b, p, R) {
    const t = p.tipo;
    const met = M("metal", p.color || "#2d2f33", { r: 0.45 });
    if (t === "queroseno") {
      const roj = M("pintura", p.color || "#b8322a");
      b.pon(roj, G.torno([[0, 0], [0.075, 0], [0.08, 0.02], [0.07, 0.05], [0.04, 0.06], [0, 0.06]], 24), 0, 0, 0);
      b.pon(M("vidrio", "#e8eef0"), G.torno([[0.035, 0], [0.05, 0.02], [0.062, 0.07], [0.05, 0.12], [0.03, 0.14]], 24), 0, 0.06, 0);
      b.pon(roj, G.torno([[0.035, 0], [0.045, 0.008], [0.03, 0.025], [0.012, 0.032], [0, 0.033]], 20), 0, 0.2, 0);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; b.pon(roj, G.tubo([[Math.cos(a) * 0.055, 0.055, Math.sin(a) * 0.055], [Math.cos(a) * 0.075, 0.13, Math.sin(a) * 0.075], [Math.cos(a) * 0.05, 0.205, Math.sin(a) * 0.05]], 0.003, 12, 4), 0, 0, 0); }
      b.pon(met, G.toro(0.08, 0.0025, 4, 20, PI), 0, 0.22, 0);
      llama(b, 0, 0.1, 0, 0.035, 0.012);
      b.luz = { color: CALIDA, intensidad: 3, distancia: 6, pos: [0, 0.13, 0], llama: true };
      b.agarre = { pos: [0, 0.3, 0], eje: [1, 0, 0] };
    } else if (t === "camping") {
      const gris = M("plastico", p.color || "#3c4a3f");
      b.pon(gris, G.cil(0.06, 0.065, 0.05, 20), 0, 0.025, 0);
      b.pon(M("luz", "#eef2f8", { emisivo: 1.6 }), G.cil(0.05, 0.05, 0.11, 20), 0, 0.105, 0);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.pon(gris, G.caja(0.012, 0.11, 0.012), Math.cos(a) * 0.052, 0.105, Math.sin(a) * 0.052); }
      b.pon(gris, G.cil(0.055, 0.06, 0.03, 20), 0, 0.175, 0);
      b.pon(gris, G.toro(0.04, 0.005, 6, 16, PI), 0, 0.19, 0);
      b.luz = { color: "#eaf0ff", intensidad: 3, distancia: 6, pos: [0, 0.11, 0], llama: false };
      b.agarre = { pos: [0, 0.23, 0], eje: [1, 0, 0] };
    } else if (t === "papel") {
      const r = p.radio ?? 0.16, pap = M("papel", p.color || "#d8402f", { emisivo: 0.8 });
      const pts = [];
      for (let i = 0; i <= 10; i++) { const a = -PI / 2 + (i / 10) * PI; pts.push([Math.max(0.05 * r, Math.cos(a) * r), r + Math.sin(a) * r * 0.85]); }
      b.pon(pap, G.torno(pts, 24), 0, 0, 0);
      for (let i = 1; i < 6; i++) { const a = -PI / 2 + (i / 6) * PI; b.pon(M("mate", "#5a1a12"), G.toro(Math.cos(a) * r * 1.005, 0.0015, 4, 28), 0, r + Math.sin(a) * r * 0.85, 0, { rx: PI / 2 }); }
      b.pon(M("mate", "#1d1d1d"), G.cil(r * 0.32, r * 0.32, 0.03, 18), 0, r * 1.85 + 0.01, 0);
      b.pon(M("mate", "#1d1d1d"), G.cil(r * 0.32, r * 0.32, 0.025, 18), 0, r * 0.15, 0);
      b.pon(M("mate", "#1d1d1d"), G.cil(0.002, 0.002, 0.4, 4), 0, r * 1.85 + 0.22, 0);
      b.pon(M("tela", "#c9a24a"), G.cil(0.006, 0.012, 0.08, 6), 0, r * 0.15 - 0.05, 0);
      b.luz = { color: "#ff9a6a", intensidad: 2, distancia: 5, pos: [0, r, 0], llama: false };
    } else if (t === "colgante") {
      const H = 0.24, r = 0.075;
      b.pon(met, G.cil(r * 1.05, r * 1.05, 0.02, 6), 0, 0.01, 0);
      b.pon(M("vidrio", "#f2e6c8"), G.cil(r, r, H - 0.02, 6), 0, 0.01 + (H - 0.02) / 2, 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.pon(met, G.caja(0.008, H, 0.008), Math.cos(a) * r, H / 2, Math.sin(a) * r); }
      b.pon(met, G.cono(r * 1.2, 0.08, 6), 0, H + 0.04, 0);
      b.pon(met, G.toro(0.02, 0.004, 6, 14), 0, H + 0.1, 0);
      vela(b, 0, 0.02, 0, 0.018, 0.08);
      b.luz = { color: CALIDA, intensidad: 2.5, distancia: 6, pos: [0, 0.13, 0], llama: true };
      b.agarre = { pos: [0, H + 0.11, 0], eje: [0, 0, 1] };
    } else if (t === "caja") {
      const mad = M("madera", p.color || "#6b4a2c"), W = 0.13, H = 0.26;
      b.pon(mad, G.caja(W + 0.02, 0.02, W + 0.02), 0, 0.01, 0);
      b.pon(mad, G.caja(W + 0.02, 0.02, W + 0.02), 0, H, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.016, H, 0.016), sx * W / 2, H / 2, sz * W / 2);
      b.pon(M("vidrio", "#eef2f2"), G.caja(W, H - 0.02, W), 0, H / 2, 0);
      b.pon(mad, G.extru([[-W / 2 - 0.01, 0], [W / 2 + 0.01, 0], [0, 0.05]], W + 0.02), 0, H + 0.01, 0);
      b.pon(M("hierro", "#2b2b2b"), G.toro(0.03, 0.004, 6, 14, PI), 0, H + 0.06, 0);
      vela(b, 0, 0.02, 0, 0.022, 0.09);
      b.luz = { color: CALIDA, intensidad: 2, distancia: 5, pos: [0, 0.14, 0], llama: true };
      b.agarre = { pos: [0, H + 0.09, 0], eje: [1, 0, 0] };
    } else if (t === "estrella") {
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = PI / 2 + (i / 10) * TAU, r = i % 2 ? 0.075 : 0.18; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      b.pon(M("papel", p.color || "#f2c230", { emisivo: 0.9 }), G.extru(pts, 0.06, 0.02, null, 1), 0, 0.2, 0);
      b.pon(M("tela", "#e2552d"), G.cil(0.008, 0.012, 0.15, 6), 0, -0.02, 0);
      b.pon(M("mate", "#222"), G.cil(0.002, 0.002, 0.3, 4), 0, 0.53, 0);
      b.luz = { color: "#ffc96a", intensidad: 2, distancia: 5, pos: [0, 0.2, 0], llama: false };
    } else if (t === "calle") {
      const H = p.alto ?? 3.2, neg = M("hierro", p.color || "#1f2326", { r: 0.5 });
      b.pon(neg, G.torno([[0, 0], [0.18, 0], [0.17, 0.05], [0.12, 0.1], [0.1, 0.35], [0.07, 0.45], [0.06, H - 0.4], [0.075, H - 0.36], [0.05, H - 0.3], [0, H - 0.3]], 16), 0, 0, 0);
      for (let i = 0; i < 4; i++) b.pon(neg, G.tubo([[0, H - 0.6, 0], [0.12, H - 0.55, 0], [0.14, H - 0.4, 0], [0.09, H - 0.33, 0]], 0.012, 12, 5), 0, 0, 0, { ry: (i / 4) * TAU });
      b.pon(neg, G.cil(0.13, 0.1, 0.05, 4), 0, H - 0.27, 0, { ry: PI / 4 });
      b.pon(M("luz", "#ffe0a8", { emisivo: 1.6 }), G.cil(0.15, 0.1, 0.36, 4), 0, H - 0.07, 0, { ry: PI / 4 });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.pon(neg, G.barra([Math.cos(a) * 0.1, H - 0.25, Math.sin(a) * 0.1], [Math.cos(a) * 0.15, H + 0.11, Math.sin(a) * 0.15], 0.008, 4), 0, 0, 0); }
      b.pon(neg, G.cono(0.24, 0.18, 4), 0, H + 0.2, 0, { ry: PI / 4 });
      b.pon(neg, G.esf(0.035, 10, 8), 0, H + 0.31, 0);
      b.luz = { color: "#ffd9a0", intensidad: 30, distancia: 15, pos: [0, H - 0.05, 0], llama: false };
    } else if (t === "jardin") {
      const neg = M("plastico", "#2a2c2e");
      b.pon(neg, G.cono(0.012, 0.12, 8), 0, 0.06, 0, { rx: PI });
      b.pon(neg, G.cil(0.012, 0.012, 0.3, 8), 0, 0.27, 0);
      b.pon(M("luz", "#f4efe2", { emisivo: 1.3 }), G.cil(0.04, 0.035, 0.07, 16), 0, 0.455, 0);
      b.pon(neg, G.cil(0.05, 0.05, 0.015, 16), 0, 0.5, 0);
      b.pon(M("vidrio", "#1b2a4a", { transp: 0.95, r: 0.15 }), G.cil(0.042, 0.042, 0.004, 16), 0, 0.509, 0);
      b.luz = { color: "#fff1d8", intensidad: 0.8, distancia: 3, pos: [0, 0.45, 0], llama: false };
    }
  },

  luz_antorcha(b, p, R) {
    const mad = M("madera", p.color || "#6b4528"), tela = M("tela", "#4a3a2a");
    if (p.pared) {
      const hie = M("hierro", "#2a2a2a");
      b.pon(hie, G.caja(0.08, 0.2, 0.012, 0.004), 0, 0.1, 0);
      b.pon(hie, G.barra([0, 0.06, 0], [0, 0.1, 0.12], 0.008), 0, 0, 0);
      b.pon(hie, G.toro(0.028, 0.006, 6, 14), 0, 0.12, 0.13, { rx: PI / 2 - 0.35 });
      b.en(0, 0.12, 0.13, { rx: 0.35 }, () => {
        b.pon(mad, G.cil(0.02, 0.014, 0.4, 8), 0, 0.05, 0);
        b.pon(tela, G.cil(0.032, 0.026, 0.08, 10), 0, 0.27, 0);
        fuego(b, R, 0, 0.31, 0, 0.16, 0.02, 4);
      });
      b.luz = { color: FUEGO, intensidad: 4, distancia: 8, pos: [0, 0.5, 0.25], llama: true };
      return;
    }
    if (p.bambu) {
      const bam = M("madera_pulida", "#c9a35a");
      b.pon(bam, G.cil(0.02, 0.022, 1.5, 10), 0, 0.75, 0);
      for (let i = 1; i < 5; i++) b.pon(bam, G.toro(0.022, 0.004, 4, 12), 0, i * 0.3, 0, { rx: PI / 2 });
      b.pon(M("mimbre", "#a8834a"), G.torno([[0.02, 0], [0.045, 0.03], [0.05, 0.14], [0.04, 0.16]], 14), 0, 1.5, 0);
      b.pon(M("metal", "#3a3a3a"), G.cil(0.02, 0.02, 0.03, 10), 0, 1.67, 0);
      fuego(b, R, 0, 1.68, 0, 0.16, 0.02, 3);
      b.luz = { color: FUEGO, intensidad: 4, distancia: 8, pos: [0, 1.78, 0], llama: true };
      return;
    }
    // de mano: mango de madera, trapo envuelto y llama
    b.pon(mad, G.cil(0.022, 0.016, 0.5, 8), 0, 0.25, 0);
    b.pon(tela, G.cil(0.036, 0.03, 0.1, 10), 0, 0.53, 0);
    for (let i = 0; i < 3; i++) b.pon(M("tela", "#5a4632"), G.toro(0.035, 0.006, 4, 14), 0, 0.5 + i * 0.03, 0, { rx: PI / 2 + (R() - 0.5) * 0.2 });
    fuego(b, R, 0, 0.58, 0, 0.2, 0.025, 4);
    b.luz = { color: FUEGO, intensidad: 4, distancia: 8, pos: [0, 0.7, 0], llama: true };
    b.agarre = { pos: [0, 0.2, 0], eje: [0, 1, 0] };
  },

  luz_lampara(b, p, R) {
    const t = p.tipo, met = M("metal", p.color2 || "#2f3236", { r: 0.4 });
    if (t === "escritorio") {
      const c = M("pintura", p.color || "#2d5c8a");
      b.pon(c, G.cil(0.08, 0.085, 0.025, 24), 0, 0.012, 0);
      b.pon(met, G.esf(0.016, 10, 8), 0, 0.03, -0.03);
      b.pon(c, G.barra([0, 0.03, -0.03], [0, 0.3, -0.1], 0.01), 0, 0, 0);
      b.pon(met, G.esf(0.016, 10, 8), 0, 0.3, -0.1);
      b.pon(c, G.barra([0, 0.3, -0.1], [0, 0.4, 0.15], 0.009), 0, 0, 0);
      b.en(0, 0.4, 0.15, { rx: 0.9 }, () => {
        b.pon(M("pintura", p.color || "#2d5c8a", { doble: true }), G.torno([[0.07, -0.08], [0.06, -0.04], [0.03, 0], [0.025, 0.02]], 20), 0, 0, 0);
        bombilla(b, 0, -0.07, 0, 0.022, FOCO);
      });
      b.luz = { color: FOCO, intensidad: 4, distancia: 5, pos: [0, 0.34, 0.2], llama: false };
    } else if (t === "mesa" || t === "noche") {
      const s = t === "noche" ? 0.7 : 1, base = M(p.mat || "ceramica", p.color || "#2f6f7f");
      if (t === "noche") b.pon(base, G.esf(0.07, 18, 12), 0, 0.07, 0, { s: [1, 1.05, 1] });
      else b.pon(base, G.torno([[0, 0], [0.07, 0], [0.09, 0.05], [0.1, 0.13], [0.07, 0.22], [0.03, 0.26], [0.025, 0.29], [0, 0.29]], 24), 0, 0, 0);
      const yb = t === "noche" ? 0.14 : 0.29;
      b.pon(met, G.cil(0.008, 0.008, 0.08 * s, 6), 0, yb + 0.04 * s, 0);
      bombilla(b, 0, yb + 0.06 * s, 0, 0.022, FOCO);
      pantalla(b, p.colorPantalla || "#efe4cc", 0.2 * s, 0.13 * s, 0.2 * s, yb + 0.02);
      b.luz = { color: FOCO, intensidad: t === "noche" ? 2 : 4, distancia: 5, pos: [0, yb + 0.1 * s, 0], llama: false };
    } else if (t === "pie") {
      b.pon(met, G.cil(0.15, 0.16, 0.025, 28), 0, 0.012, 0);
      b.pon(met, G.cil(0.012, 0.012, 1.4, 8), 0, 0.72, 0);
      bombilla(b, 0, 1.38, 0, 0.026, FOCO);
      pantalla(b, p.colorPantalla || "#ece3cf", 0.23, 0.2, 0.32, 1.34);
      b.luz = { color: FOCO, intensidad: 8, distancia: 7, pos: [0, 1.5, 0], llama: false };
    } else if (t === "arco") {
      b.pon(M("piedra", "#e9e6e0", { r: 0.3 }), G.caja(0.26, 0.2, 0.26, 0.01), 0, 0.1, -0.6);
      b.pon(M("cromo", "#d6d9dc"), G.tubo([[0, 0.2, -0.6], [0, 1.4, -0.5], [0, 1.95, 0.0], [0, 1.85, 0.45], [0, 1.6, 0.6]], 0.014, 40, 6), 0, 0, 0);
      b.pon(M("cromo", "#d6d9dc", { doble: true }), G.torno([[0.2, 0], [0.18, 0.08], [0.1, 0.16], [0.02, 0.18]], 28), 0, 1.42, 0.6);
      bombilla(b, 0, 1.43, 0.6, 0.026, FOCO);
      b.luz = { color: FOCO, intensidad: 8, distancia: 7, pos: [0, 1.35, 0.6], llama: false };
    } else if (t === "colgante") {
      const c = M("pintura", p.color || "#1f3a2f", { doble: true });
      b.pon(c, G.torno([[0.2, 0], [0.19, 0.04], [0.14, 0.12], [0.05, 0.2], [0.025, 0.22]], 32), 0, 0, 0);
      b.pon(M("metal", "#c9a24a"), G.cil(0.025, 0.025, 0.04, 12), 0, 0.23, 0);
      b.pon(M("mate", "#111"), G.cil(0.003, 0.003, 0.8, 4), 0, 0.65, 0);
      bombilla(b, 0, 0.12, 0, 0.03, FOCO, { rx: PI });
      b.luz = { color: FOCO, intensidad: 6, distancia: 7, pos: [0, 0.02, 0], llama: false };
    } else if (t === "arana") {
      const oro = M("oro", p.color || "#c9a24a");
      b.pon(oro, G.torno([[0, 0], [0.04, 0.01], [0.06, 0.06], [0.03, 0.12], [0.05, 0.2], [0.02, 0.26], [0.015, 0.7], [0, 0.7]], 20), 0, 0, 0);
      b.pon(oro, G.toro(0.035, 0.006, 6, 14), 0, 0.72, 0);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, cx = Math.cos(a), cz = Math.sin(a);
        b.pon(oro, G.tubo([[cx * 0.04, 0.1, cz * 0.04], [cx * 0.2, 0.06, cz * 0.2], [cx * 0.3, 0.12, cz * 0.3], [cx * 0.32, 0.2, cz * 0.32]], 0.008, 20, 5), 0, 0, 0);
        b.pon(oro, G.torno([[0, 0], [0.015, 0], [0.03, 0.02], [0, 0.02]], 12), cx * 0.32, 0.2, cz * 0.32);
        b.pon(M("cera", "#f6f1e6"), G.cil(0.01, 0.01, 0.08, 8), cx * 0.32, 0.26, cz * 0.32);
        b.pon(M("luz", "#ffd8a0", { emisivo: 2 }), G.torno([[0, 0], [0.012, 0.012], [0.01, 0.03], [0, 0.045]], 10), cx * 0.32, 0.3, cz * 0.32);
      }
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.pon(M("vidrio", "#f4f6f8", { transp: 0.6 }), G.esf(0.012, 8, 6), Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2, { s: [0.7, 1.4, 0.7] }); }
      b.luz = { color: FOCO, intensidad: 8, distancia: 8, pos: [0, 0.3, 0], llama: false };
    } else if (t === "foco") {
      b.pon(M("mate", "#111"), G.cil(0.003, 0.003, 0.6, 4), 0, 0.42, 0);
      b.pon(M("plastico", "#1f1f1f"), G.cil(0.016, 0.018, 0.05, 12), 0, 0.1, 0);
      bombilla(b, 0, 0.095, 0, 0.03, "#ffd79a", { rx: PI });
      b.luz = { color: "#ffd79a", intensidad: 4, distancia: 6, pos: [0, 0.04, 0], llama: false };
    } else if (t === "fluorescente") {
      const bl = M("pintura", "#f1f1ee");
      b.pon(bl, G.caja(1.24, 0.05, 0.16, 0.01), 0, 0.075, 0);
      for (const sz of [-1, 1]) b.pon(M("luz", "#eef4ff", { emisivo: 2 }), G.cil(0.013, 0.013, 1.18, 10), 0, 0.035, sz * 0.04, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(bl, G.caja(0.03, 0.05, 0.14), sx * 0.6, 0.035, 0);
      b.luz = { color: "#eef4ff", intensidad: 10, distancia: 8, pos: [0, -0.05, 0], llama: false };
    } else if (t === "plafon") {
      b.pon(M("pintura", "#f1f1ee"), G.cil(0.17, 0.17, 0.02, 32), 0, 0.09, 0);
      b.pon(M("luz", "#fbf3e4", { emisivo: 1.4 }), G.semi(0.16, 32, 10), 0, 0.08, 0, { rx: PI, s: [1, 0.5, 1] });
      b.luz = { color: FOCO, intensidad: 8, distancia: 8, pos: [0, 0, 0], llama: false };
    } else if (t === "pinza") {
      const c = M("pintura", p.color || "#c33b2e");
      b.pon(c, G.caja(0.03, 0.06, 0.05, 0.006), 0, 0.03, 0);
      b.pon(c, G.caja(0.07, 0.01, 0.05, 0.003), 0.02, 0.06, 0);
      b.pon(c, G.caja(0.07, 0.01, 0.05, 0.003), 0.02, 0.0, 0);
      b.pon(met, G.tubo([[0, 0.06, 0], [0, 0.2, -0.02], [0.02, 0.32, 0.05], [0.04, 0.33, 0.12]], 0.007, 24, 6), 0, 0, 0);
      b.en(0.04, 0.33, 0.12, { rx: 1.2 }, () => {
        b.pon(M("pintura", p.color || "#c33b2e", { doble: true }), G.torno([[0.045, -0.06], [0.03, -0.01], [0.015, 0.01]], 18), 0, 0, 0);
        bombilla(b, 0, -0.05, 0, 0.015, FOCO);
      });
      b.luz = { color: FOCO, intensidad: 3, distancia: 4, pos: [0.04, 0.28, 0.17], llama: false };
    } else if (t === "lava") {
      const c = M("metal", "#c0c4c8", { r: 0.3 });
      b.pon(c, G.torno([[0, 0], [0.06, 0], [0.035, 0.1], [0.04, 0.11], [0, 0.11]], 20), 0, 0, 0);
      b.pon(M("vidrio", "#ff6a8a", { transp: 0.55 }), G.torno([[0.038, 0], [0.055, 0.14], [0.03, 0.24]], 20), 0, 0.11, 0);
      for (const [y, r] of [[0.02, 0.03], [0.12, 0.018], [0.18, 0.012], [0.07, 0.014]]) b.pon(M("luz", "#ff8a2a", { emisivo: 1.8 }), G.esf(r, 12, 8), (R() - 0.5) * 0.02, 0.11 + y, 0, { s: [1, 1.3, 1] });
      b.pon(c, G.torno([[0.031, 0], [0.012, 0.05], [0, 0.052]], 16), 0, 0.35, 0);
      b.luz = { color: "#ff7a5a", intensidad: 1.5, distancia: 3, pos: [0, 0.2, 0], llama: false };
    }
  },

  luz_portatil(b, p, R) {
    const t = p.tipo;
    if (t === "linterna") {
      const c = M("plastico", p.color || "#2a2c30"), al = M("metal", "#9aa0a6", { r: 0.3 });
      b.pon(c, G.cil(0.016, 0.016, 0.13, 16), 0, 0.024, -0.02, { rx: PI / 2 });
      b.pon(c, G.torno([[0.016, 0], [0.024, 0.035], [0.025, 0.05]], 18), 0, 0.024, 0.045, { rx: PI / 2 });
      b.pon(al, G.toro(0.024, 0.003, 6, 18), 0, 0.024, 0.095);
      b.pon(M("luz", "#f4f6ff", { emisivo: 2.5 }), G.cil(0.022, 0.022, 0.004, 18), 0, 0.024, 0.094, { rx: PI / 2 });
      b.pon(M("goma", "#8a1d1a"), G.caja(0.008, 0.006, 0.02, 0.002), 0, 0.042, 0.0);
      b.luz = { color: "#f2f4ff", intensidad: 3, distancia: 6, pos: [0, 0.024, 0.13], llama: false };
      b.agarre = { pos: [0, 0.024, -0.03], eje: [0, 0, 1] };
    } else if (t === "cabeza") {
      b.pon(M("tela", p.color || "#2c6fb0"), G.toro(0.085, 0.012, 4, 32), 0, 0.012, 0, { rx: PI / 2, s: [0.85, 1, 1] });
      b.pon(M("plastico", "#2a2a2a"), G.caja(0.06, 0.04, 0.03, 0.01), 0, 0.012, 0.09);
      b.pon(M("luz", "#f4f6ff", { emisivo: 2.5 }), G.cil(0.013, 0.013, 0.004, 16), 0, 0.012, 0.106, { rx: PI / 2 });
      b.luz = { color: "#f2f4ff", intensidad: 2, distancia: 5, pos: [0, 0.012, 0.14], llama: false };
    } else if (t === "proyector") {
      // proyector de cine antiguo: cuerpo, lente al frente y dos bobinas de película
      const c = M("pintura", "#3a3f45"), al = M("metal", "#b9bec4", { r: 0.3 });
      b.pon(c, G.caja(0.14, 0.18, 0.3, 0.02), 0, 0.13, 0);
      b.pon(c, G.caja(0.2, 0.04, 0.34, 0.01), 0, 0.02, 0);
      b.pon(al, G.cil(0.035, 0.03, 0.1, 18), 0, 0.15, 0.2, { rx: PI / 2 });
      b.pon(M("luz", "#fff1d0", { emisivo: 2.5 }), G.cil(0.028, 0.028, 0.004, 18), 0, 0.15, 0.252, { rx: PI / 2 });
      for (const [y, z] of [[0.36, 0.1], [0.34, -0.14]]) {
        b.pon(al, G.barra([0, 0.2, z * 0.6], [0, y, z], 0.008), 0, 0, 0);
        b.pon(al, G.cil(0.12, 0.12, 0.012, 28), 0.012, y, z, { rz: PI / 2 });
        b.pon(M("plastico", "#2a2622"), G.cil(0.09, 0.09, 0.014, 24), 0.012, y, z, { rz: PI / 2 });
      }
      b.luz = { color: "#fff1d0", intensidad: 3, distancia: 6, pos: [0, 0.15, 0.32], llama: false };
    }
  },

  // Luces de estudio: foco de cine en trípode y aro de luz
  luz_estudio(b, p, R) {
    const neg = M("metal", "#1f2124", { r: 0.5 }), H = p.alto ?? 1.6;
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(neg, G.barra([0, 0.45, 0], [Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45], 0.011, 6), 0, 0, 0); }
    b.pon(neg, G.cil(0.016, 0.016, H - 0.4, 8), 0, 0.4 + (H - 0.4) / 2, 0);
    if (p.aro) {
      b.pon(neg, G.caja(0.03, 0.12, 0.03), 0, H + 0.02, 0);
      b.pon(neg, G.toro(0.23, 0.03, 8, 36), 0, H + 0.3, 0);
      b.pon(M("luz", "#f6f4ff", { emisivo: 2 }), G.toro(0.23, 0.022, 8, 36), 0, H + 0.3, 0.012);
      b.pon(M("plastico", "#1d1d1d"), G.caja(0.08, 0.15, 0.01, 0.006), 0, H + 0.3, 0.02);
      b.luz = { color: "#f4f2ff", intensidad: 6, distancia: 6, pos: [0, H + 0.3, 0.2], llama: false };
      return;
    }
    b.pon(neg, G.toro(0.11, 0.01, 6, 16, PI), 0, H + 0.02, 0, { ry: PI / 2, rz: PI });
    b.en(0, H + 0.1, 0, { rx: 0.25 }, () => {
      b.pon(neg, G.cil(0.11, 0.1, 0.24, 20), 0, 0, -0.02, { rx: PI / 2 });
      b.pon(M("luz", "#fff1d8", { emisivo: 2.5 }), G.cil(0.095, 0.095, 0.004, 20), 0, 0, 0.102, { rx: PI / 2 });
      for (const [x, y, rz] of [[0, 0.11, 0], [0, -0.11, 0], [0.11, 0, PI / 2], [-0.11, 0, PI / 2]]) b.pon(neg, G.caja(0.18, 0.004, 0.12), x, y, 0.15, { rz, rx: y > 0 ? -0.4 : y < 0 ? 0.4 : 0, ry: x > 0 ? 0.4 : x < 0 ? -0.4 : 0 });
    });
    b.luz = { color: "#fff1d8", intensidad: 12, distancia: 9, pos: [0, H + 0.13, 0.35], llama: false };
  },

  luz_guirnalda(b, p, R) {
    const W = p.ancho ?? 2, cae = p.caida ?? 0.25, n = p.focos ?? 12;
    const pts = [];
    for (let i = 0; i <= 12; i++) { const k = i / 12; pts.push([-W / 2 + W * k, cae + 0.02 - cae * 4 * k * (1 - k), 0]); }
    b.pon(M("mate", "#1a1a1a"), G.tubo(pts, 0.005, 36, 4), 0, 0, 0);
    const cols = p.colores ? ["#ff6a4a", "#ffd24a", "#5ad1ff", "#7aff8a", "#ff8ad8"] : ["#ffd79a"];
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, x = -W / 2 + W * k, y = cae + 0.02 - cae * 4 * k * (1 - k);
      b.pon(M("plastico", "#1a1a1a"), G.cil(0.01, 0.01, 0.02, 6), x, y - 0.012, 0);
      b.pon(M("luz", cols[i % cols.length], { emisivo: 2 }), G.esf(0.024, 10, 8), x, y - 0.04, 0, { s: [1, 1.35, 1] });
    }
    for (const sx of [-1, 1]) b.pon(M("metal", "#777"), G.cil(0.004, 0.004, 0.03, 6), sx * W / 2, cae + 0.02, -0.015, { rx: PI / 2 });
    b.luz = { color: cols[1] || cols[0], intensidad: 3, distancia: 5, pos: [0, 0, 0.1], llama: false };
  },
};

// Fogata, hoguera, brasero y chimenea
FAMILIAS.luz_fuego = function (b, p, R) {
  const t = p.tipo || "fogata", lena = M("madera", "#5a3a22"), brasa = M("luz", "#ff4d14", { emisivo: 1.6 });
  if (t === "fogata") {
    const r = 0.38;
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; b.pon(M("piedra", i % 3 ? "#8a8781" : "#6f6c66"), G.bulto(0.07, i + 3, 0.3, 1), Math.cos(a) * r, 0.04, Math.sin(a) * r, { s: [1, 0.7, 1] }); }
    for (let i = 0; i < 4; i++) b.en(0, 0, 0, { ry: (i / 4) * TAU + 0.3 }, () => b.pon(lena, G.cil(0.035, 0.04, 0.5, 8), 0, 0.12, 0.12, { rx: -1.05 }));
    for (let i = 0; i < 6; i++) b.pon(brasa, G.bulto(0.04, i + 20, 0.4, 0), (R() - 0.5) * 0.2, 0.02, (R() - 0.5) * 0.2, { s: [1, 0.5, 1] });
    fuego(b, R, 0, 0.04, 0, 0.42, 0.08, 6);
    b.luz = { color: FUEGO, intensidad: 12, distancia: 10, pos: [0, 0.3, 0], llama: true };
  } else if (t === "hoguera") {
    for (let i = 0; i < 9; i++) b.en(0, 0, 0, { ry: (i / 9) * TAU + R() * 0.2 }, () => b.pon(lena, G.cil(0.05, 0.065, 1.4, 8), 0, 0.62, 0.3, { rx: -0.45 }));
    for (let i = 0; i < 8; i++) b.pon(brasa, G.bulto(0.07, i + 40, 0.4, 0), (R() - 0.5) * 0.5, 0.03, (R() - 0.5) * 0.5, { s: [1, 0.5, 1] });
    fuego(b, R, 0, 0.05, 0, 1.1, 0.25, 8);
    b.luz = { color: FUEGO, intensidad: 30, distancia: 16, pos: [0, 0.8, 0], llama: true };
  } else if (t === "brasero") {
    const hie = M("hierro", "#2b2a29");
    b.pon(hie, G.torno([[0.05, 0], [0.18, 0.06], [0.26, 0.16], [0.27, 0.18], [0.25, 0.18], [0.16, 0.08], [0, 0.03]], 24), 0, 0.42, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(hie, G.barra([Math.cos(a) * 0.1, 0.46, Math.sin(a) * 0.1], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.014, 6), 0, 0, 0); }
    for (let i = 0; i < 10; i++) b.pon(i % 3 ? brasa : M("piedra", "#2a2522"), G.bulto(0.04, i + 60, 0.35, 0), (R() - 0.5) * 0.3, 0.55, (R() - 0.5) * 0.3, { s: [1, 0.6, 1] });
    fuego(b, R, 0, 0.56, 0, 0.25, 0.08, 4);
    b.luz = { color: FUEGO, intensidad: 8, distancia: 8, pos: [0, 0.75, 0], llama: true };
  } else if (t === "chimenea") {
    const pie = M("piedra", p.color || "#a69c8e"), W = 1.4, H = 1.15, D = 0.45;
    for (const sx of [-1, 1]) b.pon(pie, G.caja(0.35, H, D, 0.01), sx * (W / 2 - 0.175), H / 2, 0);
    b.pon(pie, G.caja(W, 0.3, D, 0.01), 0, H - 0.15, 0);
    b.pon(M("madera_pulida", "#5a3a24"), G.caja(W + 0.16, 0.07, D + 0.1, 0.01), 0, H + 0.035, 0.03);
    b.pon(pie, G.caja(W + 0.1, 0.06, D + 0.25, 0.01), 0, 0.03, 0.1);
    b.pon(M("piedra", "#2a2725"), G.caja(W - 0.7, H - 0.3, 0.04), 0, (H - 0.3) / 2, -D / 2 + 0.02);
    b.pon(pie, G.caja(W * 0.7, 0.9, 0.35), 0, H + 0.5, -0.05);
    for (const dx of [-0.12, 0.12]) b.pon(lena, G.cil(0.045, 0.05, 0.5, 8), 0, 0.11, dx * 0.6, { rz: PI / 2 + dx * 0.6 });
    for (let i = 0; i < 5; i++) b.pon(brasa, G.bulto(0.04, i + 80, 0.4, 0), (R() - 0.5) * 0.4, 0.07, (R() - 0.5) * 0.15, { s: [1, 0.5, 1] });
    fuego(b, R, 0, 0.1, 0, 0.35, 0.12, 5);
    b.luz = { color: FUEGO, intensidad: 12, distancia: 9, pos: [0, 0.35, 0.3], llama: true };
    b.superficie = { y: H + 0.07, ancho: W + 0.16, fondo: D + 0.1 };
  }
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("luz_vela", "luces", "mesa", [
    ["vela", "vela", L("vela encendida|cirio|candle"), "Vela gruesa de cera blanca encendida.", { tipo: "pilar" }],
    ["vela_derretida", "vela derretida en plato", L("vela con gotas|melted candle"), "Vela gruesa con gotas de cera derretida sobre un platito.", { tipo: "pilar", radio: 0.04, alto: 0.085, gotas: 7, plato: true, color: "#efe2c6" }],
    ["velon", "velón", L("vela grande|vela alta|pillar candle"), "Vela alta y ancha de cera color marfil.", { tipo: "pilar", radio: 0.06, alto: 0.3, gotas: 4, color: "#f0e6cf" }],
    ["candelero", "candelero con vela", L("candelabro de una vela|vela larga|candlestick|taper candle"), "Candelero de bronce torneado con una vela larga encendida.", { tipo: "candelero" }],
    ["palmatoria", "palmatoria", L("portavelas con asa|candle holder|chamberstick"), "Platillo de bronce con asa y una vela corta, para llevar en la mano.", { tipo: "palmatoria" }, "mano"],
    ["vela_te", "vela de té", L("velita|tealight|tea light"), "Velita en cápsula de aluminio.", { tipo: "te" }],
    ["vela_vaso", "vela en vaso", L("vela en frasco|vela aromática|jar candle"), "Vela de cera roja dentro de un vaso de vidrio.", { tipo: "vaso" }],
    ["cupcake_vela", "cupcake con velita", L("ponquecito con vela|magdalena con vela|vela de cumpleaños|birthday cupcake"), "Cupcake con glaseado rosado, grageas y una velita en espiral encendida.", { tipo: "cumple" }],
  ]),
  ...lote("luz_candelabro", "luces", "mesa", [
    ["candelabro", "candelabro de tres velas", L("candelabro|candelabra"), "Candelabro dorado de tres brazos con velas encendidas.", { brazos: 3 }],
    ["candelabro_cinco", "candelabro de cinco velas", L("candelabro grande|five-arm candelabra"), "Candelabro de plata de cinco brazos con velas.", { brazos: 5, mat: "metal", color: "#d0d3d6" }],
    ["menora", "candelabro de siete brazos", L("menorá|menora|candelero del templo|lampstand|menorah"), "Candelabro de oro de siete brazos con lamparitas de aceite encendidas, del tabernáculo.", { menora: true }],
  ]),
  ...lote("luz_aceite", "luces", "mano", [
    ["lampara_aceite", "lámpara de aceite", L("lámpara de barro|candil|lamparita|oil lamp|clay lamp"), "Lámpara de aceite de barro con el borde pellizcado y la llama en el pico.", {}],
    ["lampara_aceite_asa", "lámpara de aceite con asa", L("lucerna|lámpara romana|roman oil lamp"), "Lámpara de aceite redonda de barro con pico largo y asa de anillo.", { redonda: true, color: "#a35d36" }],
  ]),
  ...lote("luz_farol", "luces", "mano", [
    ["farol_queroseno", "farol de queroseno", L("lámpara de kerosene|farol de mecha|quinqué|hurricane lantern"), "Farol de queroseno con tanque rojo, globo de vidrio, rejilla y asa.", { tipo: "queroseno" }],
    ["farol_camping", "lámpara de camping", L("farol led|linterna de campamento|camping lantern"), "Lámpara de camping a pilas con difusor encendido y asa.", { tipo: "camping" }],
    ["farol_papel", "farol de papel", L("linterna de papel|lámpara de papel|paper lantern"), "Farol redondo de papel rojo con costillas, colgado de un hilo.", { tipo: "papel" }, "aire"],
    ["farol_colgante", "farol de vela colgante", L("farol hexagonal|farol de metal|hanging lantern"), "Farol hexagonal de metal y vidrio con una vela dentro y anillo para colgar.", { tipo: "colgante" }],
    ["farol_madera", "farol de madera", L("farol de vela|candle lantern"), "Farol cuadrado de madera y vidrio con techo de dos aguas y una vela.", { tipo: "caja" }],
    ["farol_estrella", "farol de estrella", L("estrella luminosa|estrella de papel|star lantern"), "Estrella de papel amarilla iluminada por dentro, colgada.", { tipo: "estrella" }, "aire"],
    ["farol_calle", "farol colonial de calle", L("poste de luz antiguo|farol de plaza|street lamp|lamppost"), "Poste de hierro negro con farol colonial de cuatro caras encendido.", { tipo: "calle" }, "suelo"],
    ["lampara_solar_jardin", "lámpara solar de jardín", L("luz de jardín|garden solar light"), "Estaca de jardín con lamparita solar encendida.", { tipo: "jardin" }, "suelo"],
  ]),
  ...lote("luz_antorcha", "luces", "mano", [
    ["antorcha", "antorcha", L("tea|antorcha encendida|torch"), "Antorcha de madera con trapo envuelto y llama viva, para llevar en la mano.", {}],
    ["antorcha_pared", "antorcha de pared", L("antorcha en soporte|wall torch|sconce torch"), "Antorcha encendida sostenida por un soporte de hierro en la pared.", { pared: true }, "pared"],
    ["antorcha_bambu", "antorcha de bambú", L("antorcha de jardín|tiki torch"), "Antorcha alta de bambú clavada en el suelo, con depósito y llama.", { bambu: true }, "suelo"],
  ]),
  ...lote("luz_fuego", "luces", "suelo", [
    ["fogata", "fogata", L("fuego de campamento|hoguera pequeña|campfire|fire"), "Fogata de leños cruzados dentro de un círculo de piedras, con brasas y llamas.", { tipo: "fogata" }],
    ["hoguera", "hoguera grande", L("fogón|fuego grande|bonfire"), "Hoguera alta de troncos en forma de cono con grandes llamas.", { tipo: "hoguera" }],
    ["brasero", "brasero", L("brasero de hierro|fire pit|brazier"), "Brasero de hierro sobre tres patas con brasas y llamas.", { tipo: "brasero" }],
    ["chimenea", "chimenea", L("hogar de leña|fireplace"), "Chimenea de piedra con repisa de madera y fuego de leños encendido.", { tipo: "chimenea" }, "pared"],
  ]),
  ...lote("luz_lampara", "luces", "mesa", [
    ["lampara_escritorio", "lámpara de escritorio", L("flexo|lámpara articulada|desk lamp"), "Lámpara de escritorio articulada con brazo de dos tramos y pantalla de metal.", { tipo: "escritorio" }],
    ["lampara_mesa", "lámpara de mesa", L("lámpara con pantalla|table lamp"), "Lámpara de mesa con base de cerámica y pantalla de tela encendida.", { tipo: "mesa" }],
    ["lampara_noche", "lámpara de noche", L("lamparita de velador|bedside lamp"), "Lamparita de velador con base redonda y pantalla pequeña.", { tipo: "noche", color: "#f0ede6", colorPantalla: "#f4e2b8" }],
    ["lampara_pie", "lámpara de pie", L("lámpara de piso|floor lamp"), "Lámpara de pie alta con pantalla de tela.", { tipo: "pie" }, "suelo"],
    ["lampara_arco", "lámpara de arco", L("lámpara arqueada|arc floor lamp"), "Lámpara de pie con arco cromado y pantalla colgando sobre el sofá.", { tipo: "arco" }, "suelo"],
    ["lampara_colgante", "lámpara colgante", L("lámpara de techo|pendant lamp"), "Lámpara de techo colgante con pantalla de campana verde.", { tipo: "colgante" }, "aire"],
    ["arana", "araña de luces", L("candil de techo|lámpara de araña|chandelier"), "Araña dorada de seis brazos con velas eléctricas y cristales.", { tipo: "arana" }, "aire"],
    ["foco_colgante", "foco colgante", L("bombilla|foco|bombillo|light bulb"), "Foco desnudo encendido colgando de su cable.", { tipo: "foco" }, "aire"],
    ["fluorescente", "fluorescente", L("tubo fluorescente|lámpara de oficina|fluorescent light"), "Lámpara de techo con dos tubos fluorescentes.", { tipo: "fluorescente" }, "aire"],
    ["plafon", "plafón", L("luz de techo|lámpara de techo redonda|ceiling light"), "Plafón redondo de techo con difusor blanco encendido.", { tipo: "plafon" }, "aire"],
    ["lampara_pinza", "lámpara de pinza", L("lámpara de lectura|clamp lamp"), "Lámpara de lectura roja con pinza y cuello flexible.", { tipo: "pinza" }],
    ["lampara_lava", "lámpara de lava", L("lámpara decorativa|lava lamp"), "Lámpara de lava con burbujas anaranjadas encendidas.", { tipo: "lava" }],
  ]),
  ...lote("luz_portatil", "luces", "mano", [
    ["linterna", "linterna de mano", L("linterna|flashlight|torch light"), "Linterna de mano a pilas con el foco encendido.", { tipo: "linterna" }],
    ["linterna_cabeza", "linterna de cabeza", L("frontal|headlamp"), "Linterna frontal con cinta elástica, para la cabeza.", { tipo: "cabeza" }, "cabeza"],
    ["proyector_cine", "proyector de cine antiguo", L("proyector de películas|proyector de bobinas|film projector"), "Proyector de cine antiguo con dos bobinas de película y el lente encendido.", { tipo: "proyector" }, "mesa"],
  ]),
  ...lote("luz_estudio", "luces", "suelo", [
    ["reflector_cine", "reflector de estudio", L("foco de cine|luz de filmación|spotlight|studio light"), "Reflector de filmación con viseras sobre un trípode.", {}],
    ["aro_luz", "aro de luz", L("ring light|luz de aro|lámpara para videos"), "Aro de luz LED sobre trípode con soporte para el celular.", { aro: true, alto: 1.4 }],
  ]),
  ...lote("luz_guirnalda", "luces", "pared", [
    ["guirnalda_luces", "guirnalda de luces", L("luces colgantes|serie de luces|string lights|fairy lights"), "Cadena de focos cálidos colgada en curva.", {}],
    ["guirnalda_colores", "serie de luces de colores", L("luces de navidad|luces de fiesta|party lights"), "Cadena de focos de colores para una fiesta.", { colores: true, ancho: 2.6, caida: 0.35, focos: 16 }],
  ]),
];
export { FAMILIAS };
