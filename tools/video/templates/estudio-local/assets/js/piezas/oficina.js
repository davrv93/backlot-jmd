/* Piezas: escuela y oficina (escritorios, pupitres, computadoras, teléfonos, libros, útiles,
 * globo terráqueo, mochila, archivador, laboratorio escolar, ábaco…). Sin marcas ni textos. */
import { THREE, G, M, PI, TAU, lote, patas } from "./base.js";
import { hueco, asa } from "./cocina.js";

// ── Textura del mapamundi (continentes inventados con ruido, una vez por página) ──
let _mapa = null;
function h2(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + 977; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vr(x, y, px) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = (a) => ((a % px) + px) % px;
  const a = h2(w(i), j), b = h2(w(i + 1), j), c = h2(w(i), j + 1), d = h2(w(i + 1), j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function matMapa() {
  if (_mapa) return _mapa;
  const W = 256, H = 128, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d"), img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = vr(i / 32, j / 32, 8) * 0.6 + vr(i / 12, j / 12, 21.33) * 0.3 + vr(i / 5, j / 5, 51.2) * 0.1;
    const lat = Math.abs(j / H - 0.5) * 2, k = (j * W + i) * 4;
    let col = [46, 104, 168];
    if (lat > 0.88) col = [236, 240, 244];
    else if (n > 0.55) col = n > 0.66 ? [150, 122, 78] : lat < 0.35 && n < 0.6 ? [70, 140, 64] : [104, 156, 82];
    img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  _mapa = new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0 });
  _mapa.name = "pieza:mapamundi";
  return _mapa;
}

const COLS = ["#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#2e86c1", "#8e44ad", "#6d4c41", "#222222", "#ec407a", "#16a085", "#f5f5f5", "#7f8c8d"];

// Teclas en rejilla sobre un plano (x0, z0 = esquina), filas × columnas
function teclas(b, mat, x0, y, z0, cols, filas, paso, lado, alto = 0.006) {
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) b.pon(mat, G.caja(lado, alto, lado), x0 + c * paso + paso / 2, y + alto / 2, z0 + f * paso + paso / 2);
}
// Pantalla con imagen: rectángulo emisivo suave
const pant = (c = "#3d6f9e", e = 0.45) => M("pantalla", c, { emisivo: e });

const FAMILIAS = {
  of_escritorio(b, p, R) {
    const t = p.tipo || "oficina", W = p.ancho ?? 1.4, D = p.fondo ?? 0.7, H = p.alto ?? 0.75;
    const mad = M(p.mat || "madera", p.color || "#9a7350"), tir = M("metal", "#b8bcc0", { r: 0.3 }), tubo = M("metal", p.color2 || "#3b3f44", { r: 0.45 });
    if (t === "pupitre" || t === "pupitre1") {
      const mp = M("madera_pulida", p.color || "#c99a62");
      b.pon(mp, G.caja(W, 0.022, D, 0.006), 0, H - 0.011, 0);
      b.pon(mp, G.caja(W - 0.06, 0.012, D * 0.7), 0, H - 0.13, -D * 0.1);
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 - 0.03);
        for (const sz of [-1, 1]) b.pon(tubo, G.barra([x, 0, sz * (D / 2 - 0.04)], [x, H - 0.02, sz * (D / 2 - 0.06)], 0.013), 0, 0, 0);
        b.pon(tubo, G.barra([x, 0.12, -D / 2 + 0.04], [x, 0.12, D / 2 - 0.04], 0.011), 0, 0, 0);
        b.pon(tubo, G.barra([x, H - 0.13, -D / 2 + 0.05], [x, H - 0.13, D / 2 - 0.05], 0.011), 0, 0, 0);
      }
      b.pon(tubo, G.barra([-W / 2 + 0.03, H - 0.13, -D * 0.45], [W / 2 - 0.03, H - 0.13, -D * 0.45], 0.011), 0, 0, 0);
      b.superficie = { y: H, ancho: W, fondo: D };
      return;
    }
    if (t === "pie") {
      b.pon(mad, G.caja(W, 0.03, D, 0.008), 0, H - 0.015, 0);
      for (const sx of [-1, 1]) {
        b.pon(tubo, G.caja(0.07, H - 0.06, 0.05, 0.01), sx * (W / 2 - 0.15), (H - 0.06) / 2 + 0.02, 0);
        b.pon(tubo, G.caja(0.06, 0.04, D * 0.95, 0.01), sx * (W / 2 - 0.15), 0.02, 0);
        b.pon(tubo, G.caja(0.06, 0.03, D * 0.8), sx * (W / 2 - 0.15), H - 0.045, 0);
      }
      b.pon(tubo, G.caja(W - 0.3, 0.06, 0.03), 0, H - 0.07, -D * 0.3);
      b.pon(M("plastico", "#222"), G.caja(0.08, 0.02, 0.04, 0.006), W / 2 - 0.12, H - 0.04, D / 2 - 0.01);
      b.superficie = { y: H, ancho: W, fondo: D };
      return;
    }
    // tablero
    b.pon(mad, G.caja(W, 0.03, D, 0.006), 0, H - 0.015, 0);
    const cajonera = (x) => {
      const cw = 0.42;
      b.pon(mad, G.caja(cw, H - 0.03, D - 0.04), x, (H - 0.03) / 2, -0.01);
      for (let i = 0; i < 3; i++) {
        const y = 0.06 + i * ((H - 0.12) / 3) + (H - 0.12) / 6;
        b.pon(mad, G.caja(cw - 0.03, (H - 0.12) / 3 - 0.015, 0.018, 0.004), x, y, D / 2 - 0.02);
        b.pon(tir, G.caja(0.1, 0.012, 0.018, 0.005), x, y + 0.03, D / 2 + 0.002);
      }
    };
    if (t === "oficina" || t === "computadora") {
      cajonera(W / 2 - 0.21);
      b.pon(mad, G.caja(0.025, H - 0.03, D - 0.04), -W / 2 + 0.0125, (H - 0.03) / 2, -0.01);
      b.pon(mad, G.caja(W - 0.45, 0.35, 0.018), -0.21, H - 0.2, -D / 2 + 0.04);
    } else if (t === "profesor") {
      cajonera(W / 2 - 0.21);
      cajonera(-W / 2 + 0.21);
      b.pon(mad, G.caja(W - 0.84, 0.5, 0.018), 0, H - 0.27, -D / 2 + 0.03);
      b.pon(mad, G.caja(W - 0.86, 0.1, 0.018, 0.004), 0, H - 0.08, D / 2 - 0.02);
    }
    if (t === "computadora") {
      // bandeja del teclado, monitor y teclado
      const neg = M("plastico", "#202124", { r: 0.35 });
      b.en(-0.25, H, -D * 0.22, null, () => {
        b.pon(neg, G.caja(0.24, 0.012, 0.18, 0.004), 0, 0.006, 0);
        b.pon(neg, G.caja(0.04, 0.12, 0.03), 0, 0.07, -0.02);
        b.pon(neg, G.caja(0.56, 0.34, 0.03, 0.006), 0, 0.3, 0);
        b.pon(pant("#4a7fb5"), G.caja(0.53, 0.31, 0.004), 0, 0.3, 0.016);
      });
      b.pon(neg, G.caja(0.44, 0.018, 0.14, 0.004), -0.25, H + 0.009, D * 0.18);
      teclas(b, M("plastico", "#3a3c40"), -0.25 - 0.205, H + 0.018, D * 0.18 - 0.06, 15, 4, 0.0273, 0.022);
      b.pon(neg, G.caja(0.18, 0.42, 0.4, 0.01), W / 2 - 0.65, 0.21, -0.05);
      b.pon(M("plastico", "#2c2f33"), G.esf(0.025, 12, 8), 0.12, H + 0.008, D * 0.2, { s: [0.8, 0.5, 1.2] });
    }
    b.superficie = { y: H, ancho: W, fondo: D };
  },

  // Computadoras y aparatos: laptop, monitor, torre, teclado, mouse, impresora, teléfonos, tablet, proyector
  of_aparato(b, p, R) {
    const t = p.tipo, neg = M("plastico", p.color || "#24262a", { r: 0.35 }), gris = M("metal", p.color || "#9ea3a9", { r: 0.35 }), osc = M("plastico", "#3a3c40");
    if (t === "laptop") {
      const W = 0.33, D = 0.23;
      b.pon(gris, G.caja(W, 0.016, D, 0.005), 0, 0.008, 0);
      b.pon(M("plastico", "#2a2b2e"), G.caja(W * 0.86, 0.002, D * 0.42), 0, 0.016, -D * 0.12);
      teclas(b, osc, -W * 0.42, 0.016, -D * 0.33, 14, 5, W * 0.84 / 14, W * 0.84 / 14 - 0.004, 0.002);
      b.pon(M("plastico", "#7b8087"), G.caja(0.09, 0.001, 0.06), 0, 0.0165, D * 0.3);
      if (p.cerrada) { b.pon(gris, G.caja(W, 0.008, D, 0.004), 0, 0.02, 0); b.agarre = { pos: [W / 2, 0.012, 0], eje: [0, 0, 1] }; return; }
      b.en(0, 0.016, -D / 2 + 0.004, { rx: -0.28 }, () => {
        b.pon(gris, G.caja(W, D - 0.01, 0.007, 0.004), 0, (D - 0.01) / 2, 0);
        b.pon(pant("#3e75b0"), G.caja(W - 0.025, D - 0.04, 0.002), 0, (D - 0.01) / 2 + 0.004, 0.0037);
      });
      b.agarre = { pos: [0, 0.008, D / 2], eje: [1, 0, 0] };
    } else if (t === "monitor") {
      b.pon(neg, G.caja(0.24, 0.012, 0.18, 0.005), 0, 0.006, 0);
      b.pon(neg, G.caja(0.04, 0.16, 0.025, 0.006), 0, 0.09, -0.04);
      b.pon(neg, G.caja(0.6, 0.36, 0.035, 0.006), 0, 0.3, -0.01);
      b.pon(neg, G.caja(0.2, 0.14, 0.03, 0.01), 0, 0.3, -0.035);
      b.pon(pant("#5d8fc2"), G.caja(0.575, 0.335, 0.004), 0, 0.3, 0.008);
    } else if (t === "torre") {
      b.pon(neg, G.caja(0.19, 0.42, 0.42, 0.01), 0, 0.21, 0);
      b.pon(osc, G.caja(0.15, 0.08, 0.004), 0, 0.34, 0.21);
      b.pon(M("pantalla", "#56b8ff", { emisivo: 1.2 }), G.cil(0.008, 0.008, 0.004, 12), 0, 0.27, 0.211, { rx: PI / 2 });
      for (let i = 0; i < 6; i++) b.pon(osc, G.caja(0.12, 0.006, 0.004), 0, 0.06 + i * 0.022, 0.211);
    } else if (t === "teclado") {
      b.pon(neg, G.caja(0.44, 0.02, 0.15, 0.005), 0, 0.01, 0, { rx: -0.04 });
      teclas(b, M("plastico", "#e9e9e6"), -0.205, 0.02, -0.06, 15, 5, 0.0273, 0.023, 0.008);
      b.pon(M("plastico", "#e9e9e6"), G.caja(0.16, 0.008, 0.022), 0.0, 0.024, 0.06);
      b.agarre = { pos: [0.22, 0.01, 0], eje: [0, 0, 1] };
    } else if (t === "mouse") {
      b.pon(neg, G.semi(0.032, 16, 8), 0, 0, 0, { s: [0.95, 0.65, 1.7] });
      b.pon(osc, G.caja(0.002, 0.008, 0.03), 0, 0.019, 0.02);
      b.pon(osc, G.cil(0.005, 0.005, 0.008, 10), 0, 0.02, 0.02, { rz: PI / 2 });
      b.agarre = { pos: [0, 0.02, -0.01], eje: [0, 0, 1] };
    } else if (t === "impresora") {
      const bl = M("plastico", p.color || "#e8e8e4");
      b.pon(bl, G.caja(0.45, 0.22, 0.36, 0.02), 0, 0.11, 0);
      b.pon(M("plastico", "#2c2d30"), G.caja(0.32, 0.03, 0.02), 0, 0.12, 0.18);
      b.pon(bl, G.caja(0.3, 0.01, 0.16), 0, 0.08, 0.25, { rx: 0.1 });
      b.pon(M("papel", "#ffffff"), G.caja(0.21, 0.004, 0.18), 0, 0.236, -0.1, { rx: -0.6 });
      b.pon(bl, G.caja(0.24, 0.02, 0.12), 0, 0.235, -0.18, { rx: -0.6 });
      b.pon(M("papel", "#ffffff"), G.caja(0.21, 0.003, 0.15), 0, 0.09, 0.27, { rx: 0.1 });
      b.pon(pant("#9fd27a", 0.5), G.caja(0.05, 0.004, 0.03), 0.16, 0.222, 0.12);
    } else if (t === "telefono") {
      const c = M("plastico", p.color || "#2b2d31");
      b.pon(c, G.extru([[-0.1, 0], [0.1, 0], [0.09, 0.055], [-0.09, 0.08]], 0.18, 0.008), 0, 0, 0, { ry: PI / 2 });
      teclas(b, M("plastico", "#d9d9d6"), 0.0, 0.06, -0.05, 3, 4, 0.02, 0.014, 0.006);
      b.pon(c, G.caja(0.21, 0.03, 0.05, 0.015), 0, 0.095, -0.01);
      for (const sx of [-1, 1]) b.pon(c, G.caja(0.05, 0.03, 0.055, 0.012), sx * 0.09, 0.08, -0.01);
      b.pon(c, G.tubo([[-0.09, 0.07, 0.07], [-0.12, 0.03, 0.08], [-0.1, 0.0, 0.09]], 0.004, 12, 4), 0, 0, 0);
      b.agarre = { pos: [0, 0.095, -0.01], eje: [1, 0, 0] };
    } else if (t === "celular" || t === "tablet") {
      const W = t === "tablet" ? 0.17 : 0.072, Hh = t === "tablet" ? 0.25 : 0.152, e = t === "tablet" ? 0.007 : 0.008;
      // de pie, pantalla hacia +Z
      b.pon(M("metal", p.color || "#2b2d31", { r: 0.3 }), G.caja(W, Hh, e, 0.0035), 0, Hh / 2, 0);
      b.pon(pant(p.pantalla || "#4f86c6", 0.55), G.caja(W - 0.008, Hh - (t === "tablet" ? 0.02 : 0.012), 0.001), 0, Hh / 2, e / 2 + 0.0002);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) b.pon(M("pantalla", COLS[(i * 4 + j) % COLS.length], { emisivo: 0.4 }), G.caja(W * 0.15, W * 0.15, 0.0005), -W * 0.3 + i * W * 0.2, Hh * 0.75 - j * W * 0.22, e / 2 + 0.0008);
      b.pon(M("vidrio", "#111", { transp: 0.95 }), G.cil(0.005, 0.005, 0.002, 12), 0, Hh - 0.008, e / 2 + 0.0005, { rx: PI / 2 });
      b.agarre = { pos: [0, Hh * 0.35, 0], eje: [0, 1, 0] };
    } else if (t === "proyector") {
      const bl = M("plastico", "#ececea");
      b.pon(bl, G.caja(0.3, 0.09, 0.24, 0.02), 0, 0.055, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(neg, G.cil(0.012, 0.012, 0.012, 8), sx * 0.12, 0.006, sz * 0.09);
      b.pon(neg, G.cil(0.038, 0.04, 0.03, 20), 0.07, 0.055, 0.125, { rx: PI / 2 });
      b.pon(M("vidrio", "#6e8fb3", { transp: 0.8 }), G.cil(0.03, 0.03, 0.004, 20), 0.07, 0.055, 0.141, { rx: PI / 2 });
      for (let i = 0; i < 5; i++) b.pon(neg, G.caja(0.004, 0.05, 0.002), -0.12 + i * 0.012, 0.055, 0.121);
    }
  },

  // Libros, cuadernos, resmas y diccionarios
  of_libro(b, p, R) {
    const t = p.tipo || "libro", W = p.ancho ?? 0.15, D = p.fondo ?? 0.22, E = p.grosor ?? 0.03, tapa = M(p.matTapa || "cuero", p.color || "#2e4a7a"), hoja = M("papel", "#f4efe2");
    const libro = (w, d, e, mt, x = 0, y = 0, z = 0, ry = 0) => b.en(x, y, z, { ry }, () => {
      const c = 0.003;
      b.pon(mt, G.caja(w, c, d), 0, c / 2, 0);
      b.pon(mt, G.caja(w, c, d), 0, e - c / 2, 0);
      b.pon(mt, G.caja(c * 2, e, d, 0.0012), -w / 2 + c, e / 2, 0);
      b.pon(hoja, G.caja(w - 0.008, e - 2 * c, d - 0.008), 0.002, e / 2, 0);
    });
    if (t === "libro") { libro(W, D, E, tapa); if (p.cinta) b.pon(M("tela", "#b22"), G.caja(0.006, 0.001, 0.05), 0.03, 0.001, D / 2 + 0.02); }
    else if (t === "pila") {
      let y = 0;
      for (let i = 0; i < (p.n || 5); i++) {
        const w = W * (0.85 + R() * 0.3), d = D * (0.85 + R() * 0.25), e = 0.018 + R() * 0.03;
        libro(w, d, e, M("cuero", COLS[Math.floor(R() * 8)]), (R() - 0.5) * 0.02, y, (R() - 0.5) * 0.02, (R() - 0.5) * 0.35);
        y += e;
      }
    } else if (t === "abierto") {
      for (const sx of [-1, 1]) b.en(sx * W / 2, 0, 0, { rz: -sx * 0.06 }, () => {
        b.pon(tapa, G.caja(W + 0.004, 0.003, D + 0.006), 0, 0.0015, 0);
        b.pon(hoja, G.caja(W - 0.004, 0.012, D - 0.004), 0, 0.009, 0);
        for (let i = 0; i < 9; i++) b.pon(M("mate", "#555"), G.caja(W * (0.6 + R() * 0.25), 0.0006, 0.003), 0, 0.0153, -D * 0.38 + i * D * 0.085);
      });
      b.pon(hoja, G.cil(0.01, 0.01, D - 0.004, 8), 0, 0.012, 0, { rx: PI / 2 });
    } else if (t === "espiral") {
      b.pon(tapa, G.caja(W, 0.002, D), 0, 0.001, 0);
      b.pon(hoja, G.caja(W - 0.004, E - 0.004, D - 0.004), 0.001, E / 2, 0);
      b.pon(tapa, G.caja(W, 0.002, D), 0, E - 0.001, 0);
      for (let i = 0; i < 18; i++) b.pon(M("metal", "#c9cdd2"), G.toro(E * 0.55, 0.0012, 4, 10), -W / 2 + 0.002, E / 2, -D / 2 + 0.01 + i * ((D - 0.02) / 17), { ry: 0 });
      if (p.franja) b.pon(M("plastico", p.franja), G.caja(W * 0.5, 0.0005, 0.03), 0.01, E + 0.0002, -D * 0.2);
    } else if (t === "resma") {
      b.pon(M("papel", p.color || "#3c74b5"), G.caja(W, E, D, 0.003), 0, E / 2, 0);
      b.pon(M("papel", "#ffffff"), G.caja(W + 0.001, E * 0.5, D * 0.4), 0, E / 2, 0);
      b.pon(M("papel", "#ffffff"), G.caja(W * 0.6, 0.001, D * 0.4), 0, E + 0.0005, 0);
    }
    b.agarre = { pos: [-W / 2, E / 2, 0], eje: [0, 0, 1] };
  },

  // Útiles de escritorio y escolares (piezas pequeñas de mano)
  of_util(b, p, R) {
    const t = p.tipo, c = p.color || "#2e86c1";
    if (t === "lapiz" || t === "lapicero" || t === "plumon" || t === "pincel") {
      const L = p.largo ?? 0.175, r = p.radio ?? 0.0038;
      // acostado a lo largo de X, punta hacia +X
      if (t === "lapiz") {
        b.pon(M("pintura", c), G.cil(r, r, L * 0.82, 6), 0, r, 0, { rz: PI / 2 });
        b.pon(M("madera", "#e4c08e"), G.cono(r, L * 0.1, 6), L * 0.46, r, 0, { rz: -PI / 2 });
        b.pon(M("mate", "#2a2a2a"), G.cono(r * 0.35, L * 0.035, 6), L * 0.5 + 0.004, r, 0, { rz: -PI / 2 });
        b.pon(M("metal", "#c9b27a"), G.cil(r * 1.05, r * 1.05, 0.012, 10), -L * 0.42, r, 0, { rz: PI / 2 });
        b.pon(M("goma", "#ef8a9a"), G.cil(r, r, 0.01, 10), -L * 0.42 - 0.011, r, 0, { rz: PI / 2 });
      } else if (t === "lapicero") {
        b.pon(M("plastico", "#f0f0ee"), G.cil(r, r, L * 0.7, 12), -L * 0.05, r, 0, { rz: PI / 2 });
        b.pon(M("plastico", c), G.cil(r * 1.1, r * 1.1, L * 0.3, 12), -L * 0.38, r, 0, { rz: PI / 2 });
        b.pon(M("plastico", c), G.caja(L * 0.18, 0.002, 0.003), -L * 0.36, r * 2.2, 0);
        b.pon(M("plastico", "#f0f0ee"), G.cono(r, L * 0.08, 12), L * 0.34, r, 0, { rz: -PI / 2 });
        b.pon(M("metal", "#999"), G.esf(r * 0.3, 6, 4), L * 0.385, r, 0);
      } else if (t === "plumon") {
        b.pon(M("plastico", "#f4f4f2"), G.cil(r, r, L * 0.75, 14), -L * 0.12, r, 0, { rz: PI / 2 });
        b.pon(M("plastico", c), G.cil(r * 1.08, r * 1.08, L * 0.25, 14), L * 0.37, r, 0, { rz: PI / 2 });
        b.pon(M("plastico", c), G.cil(r * 1.08, r * 1.08, 0.01, 14), -L * 0.5, r, 0, { rz: PI / 2 });
        b.pon(M("plastico", c), G.caja(L * 0.38, 0.6 * r, 0.6 * r), -L * 0.2, r * 1.0, 0);
      } else {
        b.pon(M("pintura", c), G.torno([[0, 0], [r * 0.6, 0], [r * 1.1, L * 0.45], [r * 0.9, L * 0.62], [0, L * 0.62]], 8), -L * 0.5, r * 1.1, 0, { rz: -PI / 2 });
        b.pon(M("metal", "#c8ccd0"), G.cil(r * 1.2, r * 0.9, L * 0.12, 10), L * 0.18, r * 1.1, 0, { rz: -PI / 2 });
        b.pon(M("pelaje", p.color2 || "#5a3d22"), G.torno([[r * 1.15, 0], [r * 1.5, L * 0.12], [r * 0.6, L * 0.24], [0, L * 0.26]], 10), L * 0.24, r * 1.1, 0, { rz: -PI / 2 });
      }
      b.agarre = { pos: [L * 0.25, r, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "crayones") {
      const caja = M("papel", c);
      b.pon(caja, G.caja(0.1, 0.09, 0.03), 0, 0.045, 0);
      b.pon(M("papel", "#2e7d32"), G.caja(0.1, 0.03, 0.031), 0, 0.03, 0);
      for (let i = 0; i < 8; i++) {
        const x = -0.042 + i * 0.012, h = 0.1 + (i % 3) * 0.006, cc = M("cera", COLS[i]);
        b.pon(cc, G.cil(0.0045, 0.0045, h - 0.012, 8), x, (h - 0.012) / 2, 0.006 * (i % 2 ? 1 : -1));
        b.pon(cc, G.cono(0.0045, 0.012, 8), x, h - 0.006, 0.006 * (i % 2 ? 1 : -1));
      }
      b.agarre = { pos: [0, 0.04, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "regla") {
      const L = p.largo ?? 0.3, mt = M(p.mat || "plastico", c, p.mat ? null : { transp: 0.7 });
      b.pon(mt, G.caja(L, 0.002, 0.032), 0, 0.001, 0);
      const tick = M("mate", "#222");
      for (let i = 0; i <= L * 100; i++) b.pon(tick, G.caja(0.0008, 0.0004, i % 5 ? 0.004 : 0.008), -L / 2 + 0.005 + i * ((L - 0.01) / (L * 100)), 0.0022, -0.016 + (i % 5 ? 0.002 : 0.004));
      b.agarre = { pos: [-L * 0.3, 0.001, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "escuadra") {
      const s = 0.2, mt = M("plastico", c, { transp: 0.88 });
      b.pon(mt, G.extru([[0, 0], [s, 0], [0, s]], 0.003, 0, [[[0.035, 0.03], [s - 0.07, 0.03], [0.035, s - 0.075]]]), -s / 3, 0.0015, s / 3, { rx: -PI / 2 });
      b.agarre = { pos: [0, 0.0015, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "transportador") {
      const r = 0.075, mt = M("plastico", c, { transp: 0.88 }), pts = [], hole = [];
      for (let i = 0; i <= 20; i++) { const a = (i / 20) * PI; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      for (let i = 20; i >= 0; i--) { const a = (i / 20) * PI; hole.push([Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55 + 0.012]); }
      b.pon(mt, G.extru(pts, 0.003, 0, [hole.reverse()]), 0, 0.0015, r / 2, { rx: -PI / 2 });
      for (let i = 0; i <= 18; i++) { const a = (i / 18) * PI; b.pon(M("mate", "#222"), G.caja(0.0008, 0.0004, 0.008), Math.cos(a) * r * 0.9, 0.0032, r / 2 - Math.sin(a) * r * 0.9, { ry: a - PI / 2 }); }
      b.agarre = { pos: [0, 0.0015, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "tijera") {
      const met = M("metal", "#c9cdd2", { r: 0.2 }), mg = M("plastico", c);
      for (const s of [-1, 1]) b.en(0, 0.003 + (s > 0 ? 0.002 : 0), 0, { ry: s * 0.12 }, () => {
        b.pon(met, G.extru([[0, -0.006], [0.1, -0.001], [0.1, 0.001], [0, 0.007]], 0.0015), 0.0, 0, 0, { rx: PI / 2, s: [1, s, 1] });
        b.pon(mg, G.toro(0.016, 0.004, 6, 16), -0.03, 0, s * 0.018, { rx: PI / 2, s: [1.3, 1, 1] });
      });
      b.pon(met, G.cil(0.004, 0.004, 0.008, 10), 0, 0.004, 0);
      b.agarre = { pos: [-0.03, 0.003, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "engrapadora") {
      const mt = M("plastico", c), met = M("metal", "#b9bec4", { r: 0.3 });
      b.pon(mt, G.caja(0.16, 0.012, 0.04, 0.006), 0, 0.006, 0);
      b.pon(met, G.caja(0.13, 0.02, 0.026, 0.003), 0.005, 0.022, 0, { rz: -0.04 });
      b.pon(mt, G.caja(0.15, 0.022, 0.034, 0.01), 0.004, 0.042, 0, { rz: -0.05 });
      b.pon(met, G.cil(0.004, 0.004, 0.036, 8), -0.07, 0.02, 0, { rx: PI / 2 });
      b.agarre = { pos: [0.02, 0.05, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "cinta") {
      const mt = M("plastico", c);
      b.pon(mt, G.extru([[-0.07, 0], [0.07, 0], [0.07, 0.035], [0.055, 0.07], [0.04, 0.035], [-0.045, 0.03], [-0.07, 0.035]], 0.04, 0.004), 0, 0, 0);
      b.pon(M("vidrio", "#e9dfb5", { transp: 0.9 }), G.cil(0.034, 0.034, 0.02, 24), -0.005, 0.068, 0, { rx: PI / 2 });
      b.pon(M("papel", "#c8a26a"), G.cil(0.019, 0.019, 0.021, 16), -0.005, 0.068, 0, { rx: PI / 2 });
      b.pon(M("metal", "#999"), G.caja(0.004, 0.012, 0.022), 0.058, 0.075, 0);
      return;
    }
    if (t === "calculadora") {
      const mt = M("plastico", c);
      b.pon(mt, G.caja(0.085, 0.014, 0.15, 0.006), 0, 0.007, 0);
      b.pon(M("pantalla", "#a9b89a", { emisivo: 0.1 }), G.caja(0.068, 0.002, 0.03), 0, 0.0145, -0.05);
      teclas(b, M("plastico", "#d8d8d4"), -0.038, 0.014, -0.025, 4, 5, 0.019, 0.014, 0.003);
      b.agarre = { pos: [0, 0.007, 0.04], eje: [0, 0, 1] };
      return;
    }
    if (t === "goma_borrar") {
      b.pon(M("goma", "#f7f4ee"), G.caja(0.05, 0.012, 0.02, 0.003), 0.008, 0.006, 0);
      b.pon(M("papel", c), G.caja(0.032, 0.0125, 0.0205), -0.006, 0.006, 0);
      b.agarre = { pos: [0, 0.006, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "tajador") {
      const mt = M("plastico", c);
      b.pon(mt, G.caja(0.025, 0.016, 0.018, 0.003), 0, 0.008, 0);
      b.pon(M("mate", "#222"), G.cil(0.0045, 0.0045, 0.0185, 10), -0.002, 0.008, 0, { rx: PI / 2 });
      b.pon(M("metal", "#b9bec4"), G.caja(0.018, 0.0012, 0.008), 0.0, 0.0165, 0.003);
      b.agarre = { pos: [0, 0.008, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "goma_pegar") {
      b.pon(M("plastico", "#f6f5f0"), G.torno([[0, 0], [0.022, 0], [0.023, 0.07], [0.012, 0.085], [0, 0.085]], 18), 0, 0, 0);
      b.pon(M("papel", c), G.cil(0.0232, 0.0232, 0.035, 18, true), 0, 0.035, 0);
      b.pon(M("plastico", "#e67e22"), G.torno([[0, 0], [0.012, 0], [0.008, 0.025], [0.002, 0.035], [0, 0.035]], 12), 0, 0.083, 0);
      b.agarre = { pos: [0, 0.04, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "estuche") {
      const mt = M("tela", c);
      b.pon(mt, G.cil(0.032, 0.032, 0.2, 14), 0, 0.03, 0, { rz: PI / 2, s: [1, 1, 0.9] });
      for (const sx of [-1, 1]) b.pon(mt, G.esf(0.032, 12, 8), sx * 0.1, 0.03, 0, { s: [0.3, 1, 0.9] });
      b.pon(M("metal", "#c9cdd2"), G.caja(0.19, 0.003, 0.004), 0, 0.061, 0);
      b.pon(M("metal", "#c9cdd2"), G.caja(0.008, 0.02, 0.004), 0.07, 0.055, 0.004);
      b.agarre = { pos: [0, 0.03, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "sobre") {
      const pa = M("papel", c);
      b.pon(pa, G.caja(0.22, 0.003, 0.11), 0, 0.0015, 0);
      b.pon(M("papel", "#d8c49a"), G.extru([[-0.11, 0], [0.11, 0], [0, 0.06]], 0.001), 0, 0.0035, -0.055, { rx: -PI / 2 + 0.0 });
      b.pon(M("cera", "#9b1c1c"), G.cil(0.009, 0.009, 0.003, 14), 0, 0.005, 0.0);
      b.agarre = { pos: [0.08, 0.002, 0], eje: [0, 0, 1] };
      return;
    }
    if (t === "folder") {
      const pa = M("papel", c);
      b.pon(pa, G.caja(0.23, 0.002, 0.31), 0, 0.001, 0);
      b.pon(M("papel", "#ffffff"), G.caja(0.21, 0.006, 0.29), 0.004, 0.005, 0.002);
      b.pon(pa, G.caja(0.23, 0.002, 0.3), 0, 0.009, 0.005, { rz: 0.02 });
      b.pon(pa, G.caja(0.06, 0.002, 0.02), 0.06, 0.009, -0.16);
      b.agarre = { pos: [0.11, 0.005, 0], eje: [0, 0, 1] };
      return;
    }
    if (t === "archivador_palanca") {
      const pa = M("plastico", c, { r: 0.6 });
      // de pie: lomo hacia +Z
      b.pon(pa, G.caja(0.075, 0.32, 0.003), 0, 0.16, 0.14);
      for (const sx of [-1, 1]) b.pon(pa, G.caja(0.003, 0.32, 0.285), sx * 0.036, 0.16, 0);
      b.pon(M("papel", "#ffffff"), G.caja(0.068, 0.3, 0.27), 0, 0.155, -0.005);
      b.pon(M("papel", "#f4f1e6"), G.caja(0.05, 0.1, 0.001), 0, 0.21, 0.142);
      b.pon(M("metal", "#c9cdd2"), G.toro(0.012, 0.003, 6, 14), 0, 0.07, 0.142);
      b.agarre = { pos: [0, 0.07, 0.14], eje: [1, 0, 0] };
      return;
    }
    if (t === "tablilla") {
      b.pon(M("madera", c), G.caja(0.23, 0.005, 0.32, 0.01), 0, 0.0025, 0);
      b.pon(M("papel", "#ffffff"), G.caja(0.21, 0.001, 0.28), 0, 0.0055, 0.012);
      for (let i = 0; i < 10; i++) b.pon(M("mate", "#555"), G.caja(0.15 - (i % 3) * 0.02, 0.0004, 0.003), -0.01, 0.0062, -0.08 + i * 0.022);
      b.pon(M("metal", "#c0c4c8", { r: 0.25 }), G.caja(0.1, 0.012, 0.035, 0.004), 0, 0.011, -0.14);
      b.agarre = { pos: [0, 0.003, 0.14], eje: [1, 0, 0] };
      return;
    }
    if (t === "tizas") {
      b.pon(M("papel", c), G.caja(0.09, 0.04, 0.07), 0, 0.02, 0);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.pon(M("mate", i === 0 && j === 0 ? "#f3c64a" : "#f4f3ee", { r: 0.95 }), G.cil(0.0055, 0.0055, 0.082, 8), -0.03 + i * 0.02, 0.041 + 0.006 * ((i + j) % 2), -0.02 + j * 0.02);
      return;
    }
    if (t === "mota") {
      b.pon(M("madera", c), G.caja(0.14, 0.03, 0.055, 0.008), 0, 0.025, 0);
      b.pon(M("tela", "#5a5a5a"), G.caja(0.14, 0.012, 0.055), 0, 0.006, 0);
      b.pon(M("madera", c), G.caja(0.09, 0.02, 0.03, 0.009), 0, 0.045, 0);
      b.agarre = { pos: [0, 0.045, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "paleta") {
      const pts = [];
      for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; pts.push([Math.cos(a) * 0.15 * (1 + 0.1 * Math.cos(2 * a)), Math.sin(a) * 0.11 + 0.012 * Math.sin(3 * a)]); }
      const hole = [];
      for (let i = 0; i < 10; i++) { const a = -(i / 10) * TAU; hole.push([-0.09 + Math.cos(a) * 0.016, 0.02 + Math.sin(a) * 0.022]); }
      b.pon(M("madera", "#c9a06a"), G.extru(pts, 0.006, 0.002, [hole]), 0, 0.004, 0, { rx: -PI / 2 });
      for (let i = 0; i < 6; i++) { const a = -0.6 + i * 0.32; b.pon(M("cera", COLS[[0, 2, 4, 3, 5, 10][i]], { r: 0.3 }), G.bulto(0.014, i + 3, 0.3, 1), Math.cos(a) * 0.1, 0.009, -Math.sin(a) * 0.075, { s: [1, 0.35, 1] }); }
      b.agarre = { pos: [-0.09, 0.004, -0.02], eje: [0, 1, 0] };
      return;
    }
    if (t === "portalapices") {
      b.pon(M(p.mat || "metal", c, { r: 0.35 }), G.torno(hueco([[0.035, 0], [0.036, 0.1]], 0.002), 20), 0, 0, 0);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU, x = Math.cos(a) * 0.017, z = Math.sin(a) * 0.017;
        b.pon(M(i % 3 ? "pintura" : "plastico", COLS[(i * 5) % 9]), G.cil(0.0038, 0.0038, 0.16, 6), x, 0.08, z, { rz: -x * 6, rx: z * 6 });
      }
      return;
    }
  },

  of_globo(b, p, R) {
    const r = p.radio ?? 0.15, base = M(p.matBase || "madera_pulida", p.color || "#5a3a22"), met = M("oro", "#c9a64a");
    const hb = p.piso ? 0.62 : 0.1;
    if (p.piso) {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(base, G.barra([0, 0.35, 0], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], 0.02), 0, 0, 0); }
      b.pon(base, G.torno([[0, 0.3], [0.05, 0.3], [0.035, 0.4], [0.03, hb], [0, hb]], 16), 0, 0, 0);
    } else b.pon(base, G.torno([[0, 0], [0.09, 0], [0.085, 0.02], [0.03, 0.04], [0.02, 0.1], [0, 0.1]], 24), 0, 0, 0);
    const cy = hb + r + 0.03;
    b.en(0, cy, 0, { rz: 0.41 }, () => {
      b.pon(matMapa(), G.esf(r, 32, 20), 0, 0, 0);
      b.pon(met, G.toro(r + 0.012, 0.005, 6, 40, PI * 1.25), 0, 0, 0, { rz: -PI * 0.62 });
      b.pon(met, G.cil(0.004, 0.004, 2 * r + 0.04, 8), 0, 0, 0);
    });
    b.pon(met, G.barra([0, hb - 0.01, 0], [Math.sin(0.41) * (r + 0.012), cy - Math.cos(0.41) * (r + 0.012), 0], 0.006), 0, 0, 0);
    b.agarre = { pos: [0, 0.06, 0], eje: [0, 1, 0] };
  },

  of_bolso(b, p, R) {
    const t = p.tipo || "mochila", c = M(p.mat || "tela", p.color || "#2e5c9a"), c2 = M(p.mat || "tela", p.color2 || "#1f3f6b"), cierre = M("metal", "#cfd2d6");
    if (t === "mochila") {
      b.pon(c, G.caja(0.3, 0.42, 0.14, 0.06), 0, 0.21, 0);
      b.pon(c2, G.caja(0.24, 0.18, 0.06, 0.03), 0, 0.12, 0.08);
      b.pon(cierre, G.caja(0.2, 0.004, 0.004), 0, 0.2, 0.111);
      b.pon(c2, G.tubo([[-0.04, 0.42, -0.02], [0, 0.47, -0.02], [0.04, 0.42, -0.02]], 0.008, 10, 5), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(c2, G.tubo([[sx * 0.08, 0.4, -0.07], [sx * 0.1, 0.3, -0.11], [sx * 0.11, 0.12, -0.1], [sx * 0.12, 0.04, -0.07]], 0.014, 16, 5), 0, 0, 0, { s: [1, 1, 1] });
      if (p.laterales) for (const sx of [-1, 1]) b.pon(M("tela", "#4a4a4a"), G.caja(0.05, 0.16, 0.1, 0.02), sx * 0.165, 0.1, 0);
      b.pon(cierre, G.caja(0.26, 0.004, 0.004), 0, 0.37, 0.07);
      b.agarre = { pos: [0, 0.46, -0.02], eje: [1, 0, 0] };
      b.extra.espalda = [0, 0.3, -0.08];
    } else if (t === "maletin") {
      const cu = M("cuero", p.color || "#4a2e1c");
      b.pon(cu, G.caja(0.42, 0.3, 0.1, 0.015), 0, 0.15, 0);
      b.pon(M("cuero", "#3a2314"), G.caja(0.425, 0.08, 0.105, 0.012), 0, 0.27, 0);
      for (const sx of [-1, 1]) b.pon(M("oro", "#c9a64a"), G.caja(0.03, 0.03, 0.01, 0.004), sx * 0.12, 0.25, 0.054);
      b.pon(cu, G.tubo([[-0.06, 0.3, 0], [-0.05, 0.345, 0], [0.05, 0.345, 0], [0.06, 0.3, 0]], 0.009, 12, 6), 0, 0, 0);
      b.agarre = { pos: [0, 0.345, 0], eje: [1, 0, 0] };
    }
  },

  // Muebles y piezas de aula/oficina
  of_aula(b, p, R) {
    const t = p.tipo;
    if (t === "archivador") {
      const mt = M("pintura", p.color || "#8f969c", { r: 0.45 }), n = p.cajones ?? 4, H = 0.33 * n + 0.04;
      b.pon(mt, G.caja(0.47, H, 0.62, 0.008), 0, H / 2, 0);
      for (let i = 0; i < n; i++) {
        const y = 0.04 + i * 0.33 + 0.16;
        b.pon(mt, G.caja(0.43, 0.3, 0.02, 0.006), 0, y, 0.315);
        b.pon(M("metal", "#c8ccd0", { r: 0.3 }), G.caja(0.12, 0.018, 0.02, 0.006), 0, y + 0.06, 0.33);
        b.pon(M("papel", "#f4f1e6"), G.caja(0.07, 0.03, 0.002), 0, y + 0.1, 0.326);
      }
      b.superficie = { y: H, ancho: 0.47, fondo: 0.62 };
    } else if (t === "papelera") {
      b.pon(M(p.mat || "plastico", p.color || "#3b3f44"), G.torno(hueco([[0.11, 0], [0.14, 0.3]], 0.004), 24), 0, 0, 0);
      for (let i = 0; i < 3; i++) b.pon(M("papel", "#f4f4f0"), G.bulto(0.035, 11 + i, 0.35, 1), (i - 1) * 0.045, 0.27, (i % 2) * 0.03 - 0.015);
    } else if (t === "corcho") {
      const W = p.ancho ?? 0.9, H = p.alto ?? 0.6;
      b.pon(M("madera_pulida", "#6b4a2b"), G.caja(W, H, 0.025, 0.006), 0, H / 2, 0);
      b.pon(M("barro", "#b98a56", { r: 0.95 }), G.caja(W - 0.05, H - 0.05, 0.004), 0, H / 2, 0.0125);
      for (let i = 0; i < 7; i++) {
        const x = -W * 0.38 + (i % 4) * W * 0.24 + (R() - 0.5) * 0.04, y = H * (i < 4 ? 0.68 : 0.3) + (R() - 0.5) * 0.05;
        b.pon(M("papel", ["#ffffff", "#fff176", "#80deea", "#f8bbd0"][i % 4]), G.caja(0.13 + R() * 0.05, 0.12 + R() * 0.05, 0.001), x, y, 0.0155, { rz: (R() - 0.5) * 0.2 });
        b.pon(M("plastico", COLS[i]), G.esf(0.006, 8, 6), x, y + 0.06, 0.02);
      }
    } else if (t === "caballete") {
      const mad = M("madera", "#b98d5c");
      b.pon(mad, G.barra([-0.3, 0, 0.18], [0, 1.7, 0], 0.016), 0, 0, 0);
      b.pon(mad, G.barra([0.3, 0, 0.18], [0, 1.7, 0], 0.016), 0, 0, 0);
      b.pon(mad, G.barra([0, 0, -0.5], [0, 1.6, -0.02], 0.016), 0, 0, 0);
      b.pon(mad, G.caja(0.6, 0.03, 0.08), 0, 0.72, 0.13);
      // lienzo inclinado sobre el apoyo
      b.en(0, 0.74, 0.12, { rx: -0.1 }, () => {
        b.pon(M("tela", "#f6f3ea"), G.caja(0.6, 0.5, 0.02), 0, 0.25, 0);
        b.pon(M("mate", "#8fc0e0"), G.caja(0.56, 0.24, 0.002), 0, 0.37, 0.011);
        b.pon(M("mate", "#6aa55a"), G.caja(0.56, 0.12, 0.002), 0, 0.08, 0.011);
        b.pon(M("mate", "#e3a33a"), G.cil(0.05, 0.05, 0.002, 18), 0.15, 0.36, 0.012, { rx: PI / 2 });
        b.pon(M("mate", "#5c7086"), G.extru([[-0.28, 0], [-0.08, 0.16], [0.05, 0.05], [0.18, 0.2], [0.28, 0.05], [0.28, 0], [-0.28, 0]], 0.002), 0, 0.14, 0.0115);
      });
    } else if (t === "pantalla") {
      const met = M("metal", "#3a3d42", { r: 0.4 });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + PI / 2; b.pon(met, G.barra([0, 0.35, -0.05], [Math.cos(a) * 0.4, 0, -0.05 + Math.sin(a) * 0.4], 0.012), 0, 0, 0); }
      b.pon(met, G.cil(0.015, 0.015, 1.9, 8), 0, 0.95 + 0.0, -0.05);
      b.pon(met, G.caja(1.6, 0.06, 0.06, 0.02), 0, 0.82, 0);
      b.pon(M("tela", "#f7f7f4"), G.caja(1.55, 1.15, 0.005), 0, 0.82 + 0.6, 0.0);
      b.pon(M("plastico", "#222"), G.caja(1.55, 0.03, 0.012), 0, 0.82 + 1.18, 0);
      for (const sx of [-1, 1]) b.pon(M("plastico", "#222"), G.caja(0.02, 1.15, 0.008), sx * 0.785, 1.42, 0.0);
    } else if (t === "mapa") {
      const W = 1.3, H = 0.9, mad = M("madera_pulida", "#6b4a2b");
      b.pon(mad, G.cil(0.015, 0.015, W + 0.1, 12), 0, H, 0, { rz: PI / 2 });
      b.pon(mad, G.cil(0.012, 0.012, W + 0.06, 12), 0, 0.012, 0, { rz: PI / 2 });
      b.pon(matMapa(), G.plano(W, H - 0.02), 0, H / 2, 0.0);
      b.pon(M("papel", "#efe6cf"), G.caja(W, H - 0.02, 0.002), 0, H / 2, -0.002);
      b.pon(M("hierro", "#333"), G.tubo([[-0.3, H, 0], [0, H + 0.2, 0], [0.3, H, 0]], 0.002, 10, 3), 0, 0, 0);
    } else if (t === "campana") {
      const br = M("oro", "#c49a3a");
      b.pon(br, G.torno(hueco([[0.07, 0], [0.068, 0.012], [0.055, 0.04], [0.045, 0.08], [0.038, 0.1], [0.02, 0.11]], 0.004), 28), 0, 0, 0);
      b.pon(br, G.esf(0.012, 10, 8), 0, 0.022, 0);
      b.pon(M("madera_pulida", "#3e2716"), G.torno([[0, 0], [0.015, 0], [0.02, 0.03], [0.016, 0.1], [0.022, 0.13], [0, 0.14]], 14), 0, 0.105, 0);
      b.agarre = { pos: [0, 0.18, 0], eje: [0, 1, 0] };
    }
  },

  // Laboratorio escolar y ábaco
  of_lab(b, p, R) {
    const t = p.tipo;
    if (t === "microscopio") {
      const neg = M("pintura", "#24272b"), bl = M("pintura", "#eceeee"), met = M("cromo", "#d0d3d6");
      b.pon(bl, G.caja(0.14, 0.03, 0.2, 0.012), 0, 0.015, 0);
      b.pon(bl, G.tubo([[0, 0.03, -0.07], [0, 0.16, -0.08], [0, 0.26, -0.04]], 0.022, 16, 8), 0, 0, 0);
      b.pon(neg, G.caja(0.11, 0.008, 0.1), 0, 0.13, 0.01);
      b.pon(M("vidrio", "#e8f0f4"), G.caja(0.07, 0.002, 0.025), 0, 0.135, 0.01);
      b.en(0, 0.27, 0.0, { rx: 0.35 }, () => {
        b.pon(bl, G.cil(0.022, 0.022, 0.1, 16), 0, -0.02, 0);
        b.pon(neg, G.cil(0.013, 0.016, 0.06, 14), 0, 0.06, 0);
        b.pon(met, G.cil(0.028, 0.028, 0.02, 16), 0, -0.075, 0);
        for (let i = 0; i < 3; i++) b.pon(met, G.cil(0.007, 0.005, 0.03, 8), Math.cos(i * 2.1) * 0.017, -0.095, Math.sin(i * 2.1) * 0.017);
      });
      for (const sx of [-1, 1]) b.pon(neg, G.cil(0.017, 0.017, 0.012, 14), sx * 0.03, 0.18, -0.075, { rz: PI / 2 });
    } else if (t === "matraz") {
      const v = M("vidrio", "#e4eef2"), pts = [[0.055, 0], [0.056, 0.01], [0.02, 0.11], [0.017, 0.15], [0.019, 0.155]];
      b.pon(v, G.torno(hueco(pts, 0.0025), 24), 0, 0, 0);
      b.pon(M("fruta", p.color || "#3fa0d8", { r: 0.15 }), G.torno([[0, 0.003], [0.052, 0.003], [0.035, 0.055], [0, 0.055]], 24), 0, 0, 0);
      b.agarre = { pos: [0, 0.13, 0], eje: [0, 1, 0] };
    } else if (t === "gradilla") {
      const mad = M("madera", "#c4996a");
      b.pon(mad, G.caja(0.24, 0.012, 0.07), 0, 0.006, 0);
      b.pon(mad, G.caja(0.24, 0.012, 0.07), 0, 0.08, 0);
      for (const sx of [-1, 1]) b.pon(mad, G.caja(0.012, 0.09, 0.07), sx * 0.114, 0.045, 0);
      const liq = ["#e53935", "#43a047", "#1e88e5", "#fdd835", "#8e24aa", "#fb8c00"];
      for (let i = 0; i < 6; i++) {
        const x = -0.09 + i * 0.036;
        b.pon(M("vidrio", "#e6f0f4"), G.cil(0.009, 0.009, 0.15, 12, true), x, 0.087, 0);
        b.pon(M("vidrio", "#e6f0f4"), G.esf(0.009, 10, 6), x, 0.012, 0);
        b.pon(M("fruta", liq[i], { r: 0.15 }), G.cil(0.0075, 0.0075, 0.04 + (i % 3) * 0.015, 10), x, 0.03 + (0.04 + (i % 3) * 0.015) / 2, 0);
      }
    } else if (t === "abaco") {
      const mad = M("madera_pulida", "#8a5a35"), filas = 10;
      b.pon(mad, G.caja(0.04, 0.32, 0.04), -0.2, 0.16, 0);
      b.pon(mad, G.caja(0.04, 0.32, 0.04), 0.2, 0.16, 0);
      b.pon(mad, G.caja(0.44, 0.03, 0.06), 0, 0.31, 0);
      b.pon(mad, G.caja(0.5, 0.03, 0.12), 0, 0.015, 0);
      const cols = ["#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5"];
      for (let f = 0; f < filas; f++) {
        const y = 0.05 + f * 0.025;
        b.pon(M("metal", "#c9cdd2"), G.cil(0.002, 0.002, 0.38, 4), 0, y, 0, { rz: PI / 2 });
        const n = 10, mov = Math.floor(R() * 10);
        for (let i = 0; i < n; i++) {
          const x = i < mov ? -0.165 + i * 0.018 : 0.165 - (n - 1 - i) * 0.018;
          b.pon(M("plastico", cols[f % 5]), G.cil(0.011, 0.011, 0.016, 8), x, y, 0, { rz: PI / 2 });
        }
      }
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("of_escritorio", "oficina", "suelo", [
    ["escritorio_oficina", "escritorio de oficina", L("escritorio|desk|office desk"), "Escritorio de madera con cajonera de tres cajones a un lado.", { tipo: "oficina" }],
    ["escritorio_profesor", "escritorio del profesor", L("pupitre del profesor|teacher desk"), "Escritorio amplio con dos cajoneras y panel frontal, para el profesor.", { tipo: "profesor", ancho: 1.5, color: "#6e4a2e" }],
    ["escritorio_computadora", "escritorio con computadora", L("computadora de escritorio|puesto de trabajo|computer desk|workstation"), "Escritorio con monitor encendido, teclado, mouse y CPU debajo.", { tipo: "computadora", color: "#d9cbb3" }],
    ["escritorio_pie", "escritorio de pie", L("mesa alta de trabajo|standing desk"), "Escritorio alto de patas metálicas para trabajar de pie.", { tipo: "pie", alto: 1.08, ancho: 1.3, color: "#e7dcc8" }],
    ["pupitre_doble", "carpeta escolar doble", L("pupitre doble|carpeta bipersonal|school desk"), "Carpeta de colegio para dos alumnos con tablero de madera, estructura de tubo y rejilla para libros.", { tipo: "pupitre", ancho: 1.2, fondo: 0.5, alto: 0.72 }],
    ["pupitre_individual", "carpeta escolar individual", L("pupitre|carpeta|single school desk"), "Carpeta de colegio individual con tablero de madera y estructura de tubo verde.", { tipo: "pupitre1", ancho: 0.6, fondo: 0.45, alto: 0.7, color2: "#2f6b46" }],
  ]),
  ...lote("of_aparato", "oficina", "mesa", [
    ["laptop", "laptop", L("portátil|computadora portátil|notebook computer|laptop"), "Laptop plateada abierta con la pantalla encendida.", { tipo: "laptop" }],
    ["laptop_cerrada", "laptop cerrada", L("portátil cerrada|closed laptop"), "Laptop plateada cerrada, lista para llevar.", { tipo: "laptop", cerrada: true }, "mano"],
    ["monitor", "monitor", L("pantalla de computadora|computer monitor|screen"), "Monitor de computadora con pie y pantalla encendida.", { tipo: "monitor" }],
    ["computadora_torre", "CPU", L("torre|computadora|case|desktop tower|pc"), "Torre de computadora negra con luz de encendido.", { tipo: "torre" }, "suelo"],
    ["teclado", "teclado", L("teclado de computadora|keyboard"), "Teclado negro de computadora con teclas claras.", { tipo: "teclado" }],
    ["mouse", "mouse", L("ratón|ratón de computadora|computer mouse"), "Mouse de computadora con rueda.", { tipo: "mouse" }, "mano"],
    ["impresora", "impresora", L("printer|impresora con hojas"), "Impresora de oficina con hojas en la bandeja.", { tipo: "impresora" }],
    ["telefono_fijo", "teléfono fijo", L("teléfono de mesa|desk phone|telephone"), "Teléfono fijo de escritorio con auricular y teclado.", { tipo: "telefono" }],
    ["celular", "celular", L("teléfono celular|smartphone|móvil|phone"), "Teléfono celular de pantalla táctil encendida.", { tipo: "celular" }, "mano"],
    ["tablet", "tablet", L("tableta|tablet|ipad genérico"), "Tablet de pantalla grande encendida con íconos.", { tipo: "tablet", color: "#c8ccd0" }, "mano"],
    ["proyector", "proyector multimedia", L("proyector|data|projector"), "Proyector multimedia blanco con lente al frente.", { tipo: "proyector" }],
  ]),
  ...lote("of_libro", "oficina", "mesa", [
    ["libro", "libro", L("libro cerrado|book"), "Libro de tapa dura cerrado.", {}, "mano"],
    ["diccionario", "diccionario", L("libro grueso|enciclopedia|dictionary"), "Libro grueso de tapa roja con marcador de tela.", { grosor: 0.07, ancho: 0.17, fondo: 0.25, color: "#7a1f1f", cinta: true }, "mano"],
    ["libro_abierto", "libro abierto", L("libro leyendo|open book"), "Libro abierto sobre la mesa con renglones de texto.", { tipo: "abierto", color: "#5b3f72" }],
    ["pila_libros", "pila de libros", L("libros apilados|stack of books"), "Pila de cinco libros de colores, uno sobre otro.", { tipo: "pila", n: 5 }],
    ["cuaderno", "cuaderno anillado", L("cuaderno|libreta|spiral notebook|notebook"), "Cuaderno de espiral con tapa azul y etiqueta.", { tipo: "espiral", ancho: 0.21, fondo: 0.28, grosor: 0.012, matTapa: "plastico", color: "#2e6fb0", franja: "#ffffff" }, "mano"],
    ["libreta", "libreta de apuntes", L("agenda|libreta pequeña|pocket notebook"), "Libreta pequeña de tapa de cuero con espiral.", { tipo: "espiral", ancho: 0.1, fondo: 0.15, grosor: 0.015, color: "#3a2a20" }, "mano"],
    ["resma", "resma de papel", L("paquete de hojas|hojas bond|ream of paper"), "Paquete de quinientas hojas de papel con su envoltura.", { tipo: "resma", ancho: 0.21, fondo: 0.297, grosor: 0.05 }],
  ]),
  ...lote("of_util", "oficina", "mano", [
    ["lapiz", "lápiz", L("lapiz|lápiz de grafito|pencil"), "Lápiz amarillo hexagonal con borrador rosado.", { tipo: "lapiz", color: "#f2c230" }],
    ["lapicero", "lapicero", L("bolígrafo|pluma|pen"), "Lapicero de tinta azul con capuchón.", { tipo: "lapicero", color: "#1f4fa8" }],
    ["plumon", "plumón", L("marcador|plumón de pizarra|marker"), "Plumón grueso de pizarra con tapa roja.", { tipo: "plumon", color: "#d32f2f", radio: 0.008, largo: 0.135 }],
    ["pincel", "pincel", L("pincel de pintura|brocha fina|paintbrush"), "Pincel de pintar con mango rojo y virola metálica.", { tipo: "pincel", color: "#b03a2e", largo: 0.2, radio: 0.004 }],
    ["caja_crayones", "caja de crayones", L("crayolas|colores de cera|crayons"), "Caja de crayones de colores con las puntas asomando.", { tipo: "crayones", color: "#f2c230" }, "mesa"],
    ["regla", "regla", L("regla de 30 cm|ruler"), "Regla transparente de treinta centímetros con marcas.", { tipo: "regla", color: "#cfe6f2" }],
    ["regla_madera", "regla de madera", L("regla larga|metro de madera|wooden ruler"), "Regla de madera de un metro para la pizarra.", { tipo: "regla", largo: 1.0, mat: "madera", color: "#d9b47e" }],
    ["escuadra", "escuadra", L("cartabón|set square|triangle ruler"), "Escuadra triangular de plástico transparente.", { tipo: "escuadra", color: "#4fae7f" }],
    ["transportador", "transportador", L("medidor de ángulos|protractor"), "Transportador semicircular de plástico con grados marcados.", { tipo: "transportador", color: "#f6d5a5" }],
    ["tijera", "tijera escolar", L("tijeras|scissors"), "Tijera de punta roma con mangos de plástico.", { tipo: "tijera", color: "#e53935" }],
    ["engrapadora", "engrapadora", L("grapadora|corchetera|stapler"), "Engrapadora de escritorio negra.", { tipo: "engrapadora", color: "#2b2d31" }, "mesa"],
    ["dispensador_cinta", "porta cinta adhesiva", L("cinta scotch|cinta adhesiva|tape dispenser"), "Dispensador de cinta adhesiva con su rollo.", { tipo: "cinta", color: "#2b2d31" }, "mesa"],
    ["calculadora", "calculadora", L("calculator"), "Calculadora de bolsillo con pantalla y teclas.", { tipo: "calculadora", color: "#33363b" }],
    ["borrador", "borrador", L("goma de borrar|eraser"), "Borrador blanco con funda de papel.", { tipo: "goma_borrar", color: "#1f5fbf" }],
    ["tajador", "tajador", L("sacapuntas|afilador|pencil sharpener"), "Tajador pequeño de plástico con cuchilla.", { tipo: "tajador", color: "#e53935" }],
    ["goma_pegar", "goma en frasco", L("pegamento|cola|silicona líquida|glue bottle"), "Frasco de goma blanca con pico naranja.", { tipo: "goma_pegar", color: "#1f5fbf" }],
    ["estuche", "cartuchera", L("estuche|portalápices de tela|pencil case"), "Cartuchera de tela con cierre.", { tipo: "estuche", color: "#7b3fa0" }],
    ["sobre", "sobre de carta", L("carta|sobre cerrado|envelope|letter"), "Sobre de papel cerrado con sello de lacre.", { tipo: "sobre", color: "#f1e7cf" }],
    ["folder", "fólder con hojas", L("carpeta de papel|folder|file folder"), "Fólder de cartulina con hojas dentro.", { tipo: "folder", color: "#e8c46a" }],
    ["archivador_palanca", "archivador de palanca", L("file|archivador|binder"), "Archivador de palanca de lomo ancho con etiqueta.", { tipo: "archivador_palanca", color: "#1e5aa8" }, "mesa"],
    ["tablilla", "tablilla con hoja", L("sujetapapeles|tabla de apuntes|clipboard"), "Tablilla de madera con pinza metálica y una hoja escrita.", { tipo: "tablilla", color: "#a6774a" }],
    ["caja_tizas", "caja de tizas", L("tizas|gises|chalk box"), "Caja de cartón con tizas blancas y una amarilla.", { tipo: "tizas", color: "#2f6fb0" }, "mesa"],
    ["mota", "mota", L("borrador de pizarra|motita|board eraser"), "Mota de madera con fieltro para borrar la pizarra.", { tipo: "mota", color: "#b98d5c" }],
    ["paleta_pintor", "paleta de pintor", L("paleta de colores|paint palette"), "Paleta de madera con agujero para el pulgar y manchas de pintura.", { tipo: "paleta" }],
    ["portalapices", "lapicero de mesa con lápices", L("vaso de lápices|pencil cup|pen holder"), "Vaso metálico con lápices y lapiceros de colores.", { tipo: "portalapices", color: "#5d6d7e" }, "mesa"],
  ]),
  ...lote("of_globo", "oficina", "mesa", [
    ["globo_terraqueo", "globo terráqueo", L("mapamundi|esfera terrestre|globe"), "Globo terráqueo de mesa con eje inclinado, meridiano dorado y base de madera.", {}],
    ["globo_grande", "globo terráqueo de piso", L("globo grande|floor globe"), "Globo terráqueo grande sobre pedestal alto.", { radio: 0.3, color: "#3e2716", piso: true }, "suelo"],
  ]),
  ...lote("of_bolso", "oficina", "espalda", [
    ["mochila", "mochila escolar", L("mochila|morral|backpack|school bag"), "Mochila escolar con bolsillo frontal, cierres y tirantes.", {}],
    ["mochila_roja", "mochila con bolsillos laterales", L("mochila de colegio|bookbag"), "Mochila roja con bolsillos de malla a los costados.", { color: "#c0392b", color2: "#7b1f16", laterales: true }],
    ["maletin", "maletín", L("portafolio|maleta de oficina|briefcase"), "Maletín de cuero marrón con asa y cerraduras doradas.", { tipo: "maletin" }, "mano"],
  ]),
  ...lote("of_aula", "oficina", "suelo", [
    ["archivador_metal", "archivador metálico", L("archivero|kardex|filing cabinet"), "Archivador metálico gris de cuatro cajones con etiquetas.", { tipo: "archivador" }],
    ["archivador_bajo", "archivador de dos cajones", L("cajonera metálica|low filing cabinet"), "Archivador metálico bajo de dos cajones.", { tipo: "archivador", cajones: 2, color: "#5b6f84" }],
    ["papelera", "papelera", L("tacho de basura de oficina|cesto de papeles|wastebasket"), "Papelera de oficina con papeles arrugados.", { tipo: "papelera" }],
    ["tablero_corcho", "tablero de corcho", L("periódico mural|corcho|bulletin board|corkboard"), "Tablero de corcho con avisos de colores clavados con chinches.", { tipo: "corcho" }, "pared"],
    ["caballete_pintura", "caballete con lienzo", L("caballete|atril de pintor|easel"), "Caballete de madera de tres patas con un lienzo pintado.", { tipo: "caballete" }],
    ["pantalla_proyeccion", "ecran", L("pantalla de proyección|écran|projection screen"), "Pantalla blanca de proyección sobre trípode.", { tipo: "pantalla" }],
    ["mapa_mural", "mapa mural", L("mapa colgado|mapa del mundo|wall map"), "Mapa del mundo colgado con varillas de madera.", { tipo: "mapa" }, "pared"],
    ["campana_escolar", "campana de mano", L("campana del colegio|campanilla|school bell|hand bell"), "Campana de bronce con mango de madera para el recreo.", { tipo: "campana" }, "mano"],
  ]),
  ...lote("of_lab", "oficina", "mesa", [
    ["microscopio", "microscopio", L("microscope"), "Microscopio escolar con oculares, objetivos y platina.", { tipo: "microscopio" }],
    ["matraz", "matraz", L("frasco de laboratorio|erlenmeyer|flask"), "Matraz de vidrio con líquido azul.", { tipo: "matraz" }, "mano"],
    ["gradilla_tubos", "gradilla con tubos de ensayo", L("tubos de ensayo|test tubes rack"), "Gradilla de madera con seis tubos de ensayo de colores.", { tipo: "gradilla" }],
    ["abaco", "ábaco", L("contador de bolitas|abacus"), "Ábaco de madera con cuentas de colores en diez varillas.", { tipo: "abaco" }],
  ]),
];
export { FAMILIAS };
