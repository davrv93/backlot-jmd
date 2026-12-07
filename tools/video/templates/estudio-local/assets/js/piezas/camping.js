/* Piezas: camping y viaje (carpas, sacos de dormir, mochilas de viaje, maletas, sillas y mesas
 * plegables, hamacas, conservadoras, termos, brújula, binoculares, sombreros, leña…). */
import { G, M, PI, TAU, lote, rueda } from "./base.js";

const FAMILIAS = {
  // Carpas: domo, canadiense (A), familiar de dos ambientes, iglú de playa (media esfera)
  carpa(b, p, R) {
    const t = p.tipo || "domo", lona = M("tela", p.color || "#d9762b"), lona2 = M("tela", p.color2 || "#3b4a5a"), vara = M("metal", "#2b2d30", { r: 0.4 });
    const W = p.ancho ?? 2.1, D = p.fondo ?? 2.1, H = p.alto ?? 1.25;
    if (t === "canadiense") {
      b.pon(lona, G.extru([[-W / 2, 0], [W / 2, 0], [0, H]], D, 0), 0, 0, 0);
      b.pon(lona2, G.extru([[-W * 0.28, 0], [W * 0.28, 0], [0, H * 0.62]], 0.02), 0, 0, D / 2 + 0.006);
      for (const sz of [-1, 1]) b.pon(M("madera", "#8a6a45"), G.cil(0.02, 0.02, H + 0.15, 8), 0, (H + 0.15) / 2, sz * (D / 2 + 0.02));
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
        b.pon(M("tela", "#d8d2c0"), G.barra([0, H + 0.12, sz * (D / 2 + 0.02)], [sx * 0.25, 0, sz * (D / 2 + 0.6)], 0.004, 4), 0, 0, 0);
        b.pon(M("metal", "#aaa"), G.cil(0.008, 0.004, 0.12, 6), sx * 0.25, 0.04, sz * (D / 2 + 0.6));
      }
      return;
    }
    if (t === "playa") {
      b.pon(lona, G.semi(1, 24, 10), 0, 0, 0, { s: [W / 2, H, D / 2] });
      b.pon(M("plastico", p.color2 || "#3f7fbf"), G.disco(0.5, 20), 0, 0.005, 0, { s: [W, 1, D] });
      b.pon(M("tela", "#2a2a2a"), G.semi(1, 20, 8), 0, 0, 0.03, { s: [W * 0.3, H * 0.72, D * 0.54] });
      return;
    }
    // domo: cúpula con dos varillas cruzadas, puerta en arco y techo de lluvia
    b.pon(lona, G.semi(1, 28, 10), 0, 0, 0, { s: [W / 2, H, D / 2] });
    for (const a of [PI / 4, -PI / 4]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const k = (i / 12) * PI; pts.push([Math.cos(k) * W * 0.5 * 1.01 * Math.cos(a), Math.sin(k) * H * 1.01, Math.cos(k) * D * 0.5 * 1.01 * Math.sin(a)]); }
      b.pon(vara, G.tubo(pts, 0.008, 28, 5), 0, 0, 0);
    }
    b.pon(lona2, G.semi(1, 24, 6), 0, H * 0.55, 0, { s: [W * 0.36, H * 0.48, D * 0.36] });
    // puerta: media cúpula oscura más angosta que asoma por delante
    b.pon(lona2, G.semi(1, 20, 8), 0, 0, 0.02, { s: [W * 0.2, H * 0.78, D * 0.53] });
    if (t === "familiar") {
      b.pon(lona, G.extru([[-W * 0.55, 0], [W * 0.55, 0], [W * 0.4, H * 0.8], [-W * 0.4, H * 0.8]], 1.2), 0, 0, D / 2 + 0.5);
      b.pon(lona2, G.caja(W * 0.5, H * 0.65, 0.02), 0, H * 0.33, D / 2 + 1.1);
    }
  },

  // Saco de dormir: enrollado con correas o extendido con capucha
  saco_dormir(b, p, R) {
    const c = M("tela", p.color || "#2f6f9f"), int = M("tela", p.color2 || "#c94a3a");
    if (p.enrollado) {
      b.pon(c, G.cil(0.13, 0.13, 0.42, 20), 0, 0.13, 0, { rz: PI / 2 });
      b.pon(int, G.cil(0.08, 0.08, 0.425, 16), 0, 0.13, 0, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(M("plastico", "#1d1d1f"), G.toro(0.132, 0.008, 4, 20), sx * 0.12, 0.13, 0, { ry: PI / 2 });
      b.agarre = { pos: [0, 0.26, 0], eje: [1, 0, 0] };
      return;
    }
    b.pon(c, G.caja(0.75, 0.1, 1.9, 0.05), 0, 0.05, 0, { s: [1, 1, 1] });
    b.pon(int, G.caja(0.6, 0.02, 0.5, 0.01), 0, 0.105, -0.55);
    b.pon(c, G.semi(1, 16, 6), 0, 0.02, -0.92, { s: [0.38, 0.14, 0.2] });
    b.pon(c, G.caja(0.7, 0.12, 1.3, 0.06), 0, 0.09, 0.3);
    b.pon(M("plastico", "#b8b8b8"), G.caja(0.01, 0.01, 1.2), 0.3, 0.15, 0.3);
  },

  // Mochila de viaje grande, mochila de día, maleta rígida con ruedas, maletín de lona, maleta antigua
  equipaje(b, p, R) {
    const t = p.tipo || "mochila", c = M(p.mat || "tela", p.color || "#3f6b3f"), c2 = M(p.mat2 || "tela", p.color2 || "#2a2a2a");
    if (t === "mochila") {
      const H = p.alto ?? 0.75, W = 0.36, D = 0.26;
      b.pon(c, G.caja(W, H, D, 0.08), 0, H / 2, 0);
      b.pon(c, G.caja(W * 0.9, H * 0.25, 0.08, 0.04), 0, H * 0.35, D / 2 + 0.03);
      b.pon(c2, G.caja(W * 1.02, 0.12, D * 1.02, 0.05), 0, H - 0.02, 0);
      b.pon(M("tela", "#b04a2f"), G.cil(0.08, 0.08, W + 0.12, 14), 0, H + 0.08, -0.02, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(c2, G.tubo([[sx * 0.1, H * 0.85, -D / 2], [sx * 0.11, H * 0.5, -D / 2 - 0.05], [sx * 0.12, H * 0.2, -D / 2 - 0.01]], 0.018, 12, 5), 0, 0, 0);
      b.pon(c2, G.caja(W * 1.05, 0.08, 0.06, 0.03), 0, H * 0.12, -D / 2 - 0.02);
      for (const sx of [-1, 1]) b.pon(c2, G.caja(0.05, H * 0.4, 0.1, 0.02), sx * (W / 2 + 0.02), H * 0.35, 0);
      b.agarre = { pos: [0, H, -0.02], eje: [1, 0, 0] };
      return;
    }
    if (t === "maleta") {
      const H = p.alto ?? 0.65, W = 0.44, D = 0.26;
      b.pon(c, G.caja(W, H, D, 0.05), 0, H / 2 + 0.05, 0);
      for (let i = -2; i <= 2; i++) b.pon(c, G.caja(0.01, H * 0.9, D + 0.008), i * W * 0.18, H / 2 + 0.05, 0);
      b.pon(M("metal", "#9aa0a6", { r: 0.3 }), G.caja(0.02, 0.3, 0.02), -0.12, H + 0.2, -D / 2 + 0.03);
      b.pon(M("metal", "#9aa0a6", { r: 0.3 }), G.caja(0.02, 0.3, 0.02), 0.12, H + 0.2, -D / 2 + 0.03);
      b.pon(c2, G.caja(0.28, 0.03, 0.035, 0.012), 0, H + 0.36, -D / 2 + 0.03);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(c2, G.cil(0.025, 0.025, 0.02, 10), sx * (W / 2 - 0.05), 0.025, sz * (D / 2 - 0.05), { rz: PI / 2 });
      b.agarre = { pos: [0, H + 0.36, -D / 2 + 0.03], eje: [1, 0, 0] };
      return;
    }
    if (t === "maletin") {
      const L = 0.6, r = 0.15;
      b.pon(c, G.cil(r, r, L, 18), 0, r, 0, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(c2, G.cil(r * 1.01, r * 1.01, 0.03, 18), sx * (L / 2 - 0.02), r, 0, { rz: PI / 2 });
      b.pon(c2, G.tubo([[-0.12, r * 1.9, 0], [-0.06, r * 2.35, 0], [0.06, r * 2.35, 0], [0.12, r * 1.9, 0]], 0.012, 12, 5), 0, 0, 0);
      b.pon(M("metal", "#c8c8c8"), G.caja(L * 0.85, 0.008, 0.012), 0, r * 2 - 0.002, 0.02);
      b.agarre = { pos: [0, r * 2.3, 0], eje: [1, 0, 0] };
      return;
    }
    // maleta antigua de cuero con correas y esquineros
    const W = 0.6, H = 0.4, D = 0.2;
    b.pon(c, G.caja(W, H, D, 0.02), 0, H / 2, 0);
    for (const sx of [-1, 1]) b.pon(c2, G.caja(0.04, H + 0.006, D + 0.006), sx * W * 0.25, H / 2, 0);
    for (const sx of [-1, 1]) for (const sy of [0, 1]) b.pon(M("metal", "#b59a5a", { r: 0.35 }), G.caja(0.05, 0.05, D + 0.01), sx * (W / 2 - 0.02), sy * H + (sy ? -0.02 : 0.02), 0);
    b.pon(c2, G.tubo([[-0.07, H, 0], [-0.04, H + 0.06, 0], [0.04, H + 0.06, 0], [0.07, H, 0]], 0.01, 10, 5), 0, 0, 0);
    b.agarre = { pos: [0, H + 0.06, 0], eje: [1, 0, 0] };
  },

  // Muebles de campamento: silla plegable de tela, mesa plegable de aluminio, banquito, catre plegable
  mueble_campo(b, p, R) {
    const t = p.tipo || "silla", tela = M("tela", p.color || "#2f5f8f"), al = M("metal", "#b9bec4", { r: 0.35 });
    if (t === "silla") {
      const W = 0.55, H = 0.45;
      for (const sx of [-1, 1]) {
        b.pon(al, G.barra([sx * W / 2, 0, 0.25], [sx * W / 2, H, -0.2], 0.011), 0, 0, 0);
        b.pon(al, G.barra([sx * W / 2, 0, -0.25], [sx * W / 2, H, 0.2], 0.011), 0, 0, 0);
        b.pon(al, G.barra([sx * W / 2, H, -0.2], [sx * W / 2, H + 0.45, -0.3], 0.011), 0, 0, 0);
        b.pon(tela, G.caja(0.08, 0.03, 0.38, 0.012), sx * (W / 2 + 0.02), H + 0.2, 0.0);
        b.pon(al, G.barra([sx * W / 2, H, 0.2], [sx * (W / 2 + 0.02), H + 0.19, 0.18], 0.01), 0, 0, 0);
      }
      b.pon(tela, G.extru([[-W / 2, 0], [-W / 4, -0.04], [W / 4, -0.04], [W / 2, 0], [W / 2, 0.008], [-W / 2, 0.008]], 0.42), 0, H, 0);
      b.pon(tela, G.caja(W, 0.4, 0.012), 0, H + 0.23, -0.25, { rx: -0.2 });
      return;
    }
    if (t === "mesa") {
      const W = 0.9, D = 0.6, H = 0.7;
      b.pon(al, G.caja(W, 0.025, D, 0.004), 0, H - 0.012, 0);
      for (let i = 0; i < 6; i++) b.pon(M("metal", "#9fa5ab", { r: 0.3 }), G.caja(W * 0.98, 0.026, 0.004), 0, H - 0.012, -D / 2 + (D * (i + 0.5)) / 6);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(al, G.barra([sx * (W / 2 - 0.08), H - 0.03, sz * (D / 2 - 0.06)], [sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.04)], 0.011), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(al, G.barra([sx * (W / 2 - 0.07), 0.15, -D / 2 + 0.05], [sx * (W / 2 - 0.07), 0.15, D / 2 - 0.05], 0.008), 0, 0, 0);
      b.superficie = { y: H, ancho: W, fondo: D };
      return;
    }
    if (t === "banquito") {
      for (const a of [-0.35, 0.35]) for (const x of [-0.14, 0.14]) b.pon(al, G.barra([0, 0.36, a * 0.5], [0, 0, -a * 0.5], 0.01), x, 0, 0);
      b.pon(tela, G.caja(0.32, 0.015, 0.26, 0.006), 0, 0.36, 0);
      return;
    }
    // catre plegable
    const L = 1.9, W = 0.65, H = 0.42;
    b.pon(tela, G.caja(W, 0.02, L, 0.008), 0, H, 0);
    for (const sx of [-1, 1]) b.pon(al, G.cil(0.014, 0.014, L, 8), sx * W / 2, H, 0, { rx: PI / 2 });
    for (const z of [-L * 0.4, 0, L * 0.4]) for (const s of [-1, 1]) b.pon(al, G.barra([-W / 2, H, z + s * 0.12], [W / 2, 0, z - s * 0.12], 0.01), 0, 0, 0);
  },

  // Hamaca colgada de su soporte o entre dos postes
  hamaca(b, p, R) {
    const L = 2.6, tela = M("tela", p.color || "#d84a3a", { doble: true }), mad = M("madera", "#8a6440");
    const pts = [];
    for (let i = 0; i <= 16; i++) { const k = i / 16, x = -L * 0.38 + k * L * 0.76; pts.push([x, 0.55 + (x / (L * 0.38)) ** 2 * 0.35]); }
    const perfil = pts.concat(pts.slice().reverse().map(([x, y]) => [x, y + 0.012]));
    b.pon(tela, G.extru(perfil, 0.75, 0, null, 1), 0, 0, 0);
    if (p.franjas) for (const z of [-0.2, 0, 0.2]) b.pon(M("tela", p.franjas), G.extru(perfil, 0.07, 0, null, 1), 0, 0.002, z);
    for (const sx of [-1, 1]) {
      for (const z of [-0.35, 0, 0.35]) b.pon(M("tela", "#e8e0c8"), G.barra([sx * L * 0.38, 0.9, z], [sx * L * 0.48, 1.1, 0], 0.004, 4), 0, 0, 0);
    }
    if (p.postes) {
      for (const sx of [-1, 1]) b.pon(mad, G.cil(0.07, 0.08, 1.9, 10), sx * L * 0.5, 0.95, 0);
    } else {
      b.pon(mad, G.caja(L * 1.1, 0.08, 0.08, 0.01), 0, 0.04, 0);
      for (const sx of [-1, 1]) {
        b.pon(mad, G.barra([sx * L * 0.5, 1.15, 0], [sx * L * 0.3, 0.04, 0], 0.04, 8), 0, 0, 0);
        b.pon(mad, G.caja(0.08, 0.06, 0.8), sx * L * 0.3, 0.03, 0);
      }
    }
  },

  // Contenedores de viaje: conservadora, termo, cantimplora metálica, botella térmica
  recipiente_viaje(b, p, R) {
    const t = p.tipo || "conservadora", c = M(p.mat || "plastico", p.color || "#2f6fb0"), bl = M("plastico", p.color2 || "#f2f2ee");
    if (t === "conservadora") {
      const W = 0.55, H = 0.38, D = 0.36;
      b.pon(c, G.caja(W, H * 0.72, D, 0.04), 0, H * 0.36, 0);
      b.pon(bl, G.caja(W + 0.01, H * 0.28, D + 0.01, 0.04), 0, H * 0.86, 0);
      for (const sx of [-1, 1]) b.pon(bl, G.caja(0.03, 0.04, 0.16, 0.012), sx * (W / 2 + 0.015), H * 0.65, 0);
      b.pon(bl, G.tubo([[-0.18, H, 0], [-0.15, H + 0.08, 0], [0.15, H + 0.08, 0], [0.18, H, 0]], 0.012, 12, 5), 0, 0, 0);
      b.agarre = { pos: [0, H + 0.08, 0], eje: [1, 0, 0] };
      b.superficie = { y: H, ancho: W, fondo: D };
      return;
    }
    if (t === "termo") {
      const H = p.alto ?? 0.32, r = p.radio ?? 0.04;
      b.pon(M("metal", p.color || "#2f7f5f", { r: 0.35 }), G.torno([[0, 0], [r, 0], [r, H * 0.82], [r * 0.8, H * 0.88], [0, H * 0.88]], 24), 0, 0, 0);
      b.pon(M("plastico", "#202022"), G.cil(r * 0.85, r * 0.85, H * 0.14, 20), 0, H * 0.88 + H * 0.07, 0);
      b.pon(M("plastico", "#202022"), G.cil(r * 1.01, r * 1.01, H * 0.06, 20), 0, H * 0.04, 0);
      b.agarre = { pos: [0, H * 0.5, 0], eje: [0, 1, 0] };
      return;
    }
    // cantimplora metálica con funda de tela y correa
    b.pon(M("metal", "#8e949a", { r: 0.4 }), G.cil(0.09, 0.09, 0.07, 24), 0, 0.1, 0, { rx: PI / 2, s: [1, 1, 1] });
    b.pon(M("tela", p.color || "#5a6b3f"), G.cil(0.092, 0.092, 0.05, 24), 0, 0.1, 0, { rx: PI / 2 });
    b.pon(M("metal", "#8e949a", { r: 0.4 }), G.cil(0.018, 0.02, 0.04, 10), 0, 0.2, 0);
    b.pon(M("plastico", "#2a2a2a"), G.cil(0.022, 0.022, 0.02, 10), 0, 0.225, 0);
    b.pon(M("tela", "#3a3a2a"), G.toro(0.11, 0.006, 4, 30), 0, 0.3, 0, { s: [1, 1.1, 1] });
    b.agarre = { pos: [0, 0.38, 0], eje: [1, 0, 0] };
  },

  // Instrumentos de orientación: brújula, binoculares, mapa doblado, catalejo
  orientacion(b, p, R) {
    const t = p.tipo || "brujula";
    if (t === "brujula") {
      b.pon(M("metal", "#b8963f", { r: 0.3 }), G.cil(0.035, 0.035, 0.014, 28), 0, 0.007, 0);
      b.pon(M("ceramica", "#f2efe6"), G.cil(0.03, 0.03, 0.002, 28), 0, 0.0145, 0);
      b.pon(M("pintura", "#c23a2a"), G.extru([[0, 0], [0.003, -0.002], [0, 0.024], [-0.003, -0.002]], 0.001), 0, 0.016, 0, { rx: -PI / 2 });
      b.pon(M("pintura", "#2a2a2a"), G.extru([[0, 0], [0.003, 0.002], [0, -0.024], [-0.003, 0.002]], 0.001), 0, 0.016, 0, { rx: -PI / 2 });
      b.pon(M("metal", "#b8963f"), G.toro(0.006, 0.0015, 4, 12), 0, 0.007, -0.038, { rx: 0 });
      b.agarre = { pos: [0, 0.007, 0], eje: [0, 0, 1] };
      return;
    }
    if (t === "binoculares") {
      const neg = M("goma", "#202124"), met = M("metal", "#2f3134", { r: 0.4 });
      for (const sx of [-1, 1]) {
        b.pon(neg, G.cil(0.03, 0.026, 0.12, 16), sx * 0.04, 0.032, 0, { rx: PI / 2 });
        b.pon(met, G.cil(0.034, 0.034, 0.025, 16), sx * 0.04, 0.032, 0.065, { rx: PI / 2 });
        b.pon(M("vidrio", "#4a6a8a", { transp: 0.8 }), G.cil(0.028, 0.028, 0.002, 16), sx * 0.04, 0.032, 0.078, { rx: PI / 2 });
      }
      b.pon(met, G.cil(0.008, 0.008, 0.05, 8), 0, 0.045, 0, { rz: PI / 2 });
      b.agarre = { pos: [0, 0.032, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "catalejo") {
      b.pon(M("oro", "#b9933f"), G.cil(0.018, 0.018, 0.22, 16), 0, 0.022, -0.11, { rx: PI / 2 });
      b.pon(M("oro", "#b9933f"), G.cil(0.022, 0.022, 0.2, 16), 0, 0.022, 0.08, { rx: PI / 2 });
      b.pon(M("cuero", "#5a3a22"), G.cil(0.0225, 0.0225, 0.12, 16), 0, 0.022, 0.08, { rx: PI / 2 });
      b.pon(M("oro", "#b9933f"), G.cil(0.026, 0.026, 0.02, 16), 0, 0.022, 0.18, { rx: PI / 2 });
      b.agarre = { pos: [0, 0.022, 0.06], eje: [0, 0, 1] };
      return;
    }
    // mapa: hoja con pliegues en zigzag y manchas de tierra y agua
    const W = p.abierto ? 0.6 : 0.24, D = p.abierto ? 0.42 : 0.14, n = p.abierto ? 4 : 1;
    for (let i = 0; i < n; i++) b.pon(M("papel", "#e8dfc6"), G.caja(W / n, 0.002, D), -W / 2 + (W / n) * (i + 0.5), 0.002 + (i % 2) * 0.008, 0, { rz: (i % 2 ? -1 : 1) * 0.06 });
    b.pon(M("papel", "#9cc3d6"), G.caja(W * 0.3, 0.0025, D * 0.4), -W * 0.2, 0.004, D * 0.15);
    b.pon(M("papel", "#a6c48a"), G.caja(W * 0.25, 0.0025, D * 0.35), W * 0.15, 0.006, -D * 0.1);
    b.pon(M("papel", "#c0392b"), G.caja(W * 0.4, 0.0028, 0.004), 0, 0.007, 0, { ry: 0.5 });
    b.agarre = { pos: [W / 2 - 0.03, 0.004, 0], eje: [0, 0, 1] };
  },

  // Sombreros y gorros (sobre la cabeza): paja, gorra, chullo, explorador, ala ancha, sombrero de chalán
  sombrero(b, p, R) {
    const t = p.tipo || "paja", c = M(p.mat || "tela", p.color || "#d9c27a"), cinta = M("tela", p.color2 || "#3a2a1a");
    if (t === "gorra") {
      b.pon(c, G.semi(0.095, 20, 8), 0, 0, 0, { s: [1, 0.85, 1.05] });
      b.pon(c, G.extru([[-0.08, 0], [0.08, 0], [0.07, 0.07], [0, 0.085], [-0.07, 0.07]], 0.006, 0.002), 0, 0.01, 0.09, { rx: PI / 2 - 0.15 });
      b.pon(M("tela", p.color2 || "#ffffff"), G.esf(0.01, 8, 6), 0, 0.08, 0);
      return;
    }
    if (t === "chullo") {
      b.pon(c, G.torno([[0, 0], [0.098, 0], [0.1, 0.06], [0.085, 0.12], [0.05, 0.16], [0, 0.17]], 20), 0, 0, 0);
      for (let i = 0; i < 4; i++) b.pon(M("tela", ["#c0392b", "#f2c14e", "#2e86ab", "#ffffff"][i]), G.cil(0.1, 0.1, 0.012, 20, true), 0, 0.02 + i * 0.025, 0, { s: [1 - i * 0.04, 1, 1 - i * 0.04] });
      for (const sx of [-1, 1]) {
        b.pon(c, G.extru([[-0.035, 0], [0.035, 0], [0.0, -0.09]], 0.01), sx * 0.095, 0.01, 0, { ry: PI / 2 });
        b.pon(M("tela", "#c0392b"), G.tubo([[sx * 0.095, -0.08, 0], [sx * 0.1, -0.18, 0.01]], 0.006, 4, 4), 0, 0, 0);
        b.pon(M("tela", "#f2c14e"), G.esf(0.016, 8, 6), sx * 0.1, -0.19, 0.01);
      }
      b.pon(M("tela", "#f2c14e"), G.esf(0.025, 10, 8), 0, 0.18, 0);
      return;
    }
    // sombreros de ala
    const ala = t === "ancho" ? 0.25 : t === "explorador" ? 0.17 : t === "chalan" ? 0.22 : 0.2, copa = t === "explorador" ? 0.11 : t === "chalan" ? 0.13 : 0.11;
    b.pon(c, G.torno([[0, 0], [ala, 0], [ala, 0.006], [0.1, 0.012], [0.098, copa * 0.5], [0.09, copa], [0, copa + (t === "explorador" ? 0.01 : 0)]], 28), 0, 0, 0, t === "chalan" ? { s: [1, 1, 0.92] } : null);
    if (t === "ancho") b.pon(c, G.toro(ala, 0.006, 4, 32), 0, 0.012, 0, { rx: PI / 2 });
    b.pon(cinta, G.cil(0.1, 0.1, 0.025, 28, true), 0, 0.025, 0);
    if (t === "chalan") b.pon(c, G.caja(0.09, 0.015, 0.16), 0, copa + 0.003, 0);
    b.agarre = { pos: [ala, 0.005, 0], eje: [0, 0, 1] };
  },

  // Leña: pila de troncos partidos, haz de ramas, tronco para sentarse
  lena(b, p, R) {
    const mad = M("madera", "#7a5432"), corte = M("madera", "#c49a64");
    if (p.tipo === "haz") {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU, r = 0.05 + R() * 0.05;
        b.pon(mad, G.cil(0.012, 0.015, 0.9 + R() * 0.2, 5), Math.cos(a) * r, 0.08 + Math.sin(a) * r * 0.8, (R() - 0.5) * 0.05, { rz: PI / 2, ry: (R() - 0.5) * 0.15 });
      }
      for (const sx of [-1, 1]) b.pon(M("tela", "#b89a60"), G.toro(0.105, 0.008, 4, 16), sx * 0.25, 0.08, 0, { ry: PI / 2 });
      b.agarre = { pos: [0, 0.18, 0], eje: [1, 0, 0] };
      return;
    }
    if (p.tipo === "asiento") {
      b.pon(mad, G.cil(0.2, 0.22, 1.4, 14), 0, 0.2, 0, { rz: PI / 2 });
      for (const sx of [-1, 1]) b.pon(corte, G.cil(0.195, 0.195, 0.004, 14), sx * 0.701, 0.2, 0, { rz: PI / 2 });
      b.pon(corte, G.caja(1.2, 0.01, 0.2), 0, 0.395, 0);
      return;
    }
    // pila: filas de leños partidos (medio cilindro) con la cara cortada hacia +Z
    const filas = p.filas ?? 4;
    for (let f = 0; f < filas; f++) for (let i = 0; i < 6 - (f % 2); i++) {
      const x = (i - (5 - (f % 2)) / 2) * 0.17, y = 0.075 + f * 0.13;
      b.pon(mad, G.cil(0.075, 0.075, 0.5, 7), x, y, 0, { rx: PI / 2, ry: R() * 0.3 });
      b.pon(corte, G.cil(0.07, 0.07, 0.004, 7), x, y, 0.251, { rx: PI / 2 });
    }
  },

  // Cocina de campamento: trípode con olla, parrilla, cocinilla a gas, tetera de campamento
  cocina_campo(b, p, R) {
    const t = p.tipo || "tripode", hierro = M("hierro", "#2b2b2b");
    if (t === "tripode") {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(hierro, G.barra([0, 1.25, 0], [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55], 0.012), 0, 0, 0); }
      b.pon(hierro, G.barra([0, 1.25, 0], [0, 0.65, 0], 0.004, 4), 0, 0, 0);
      b.pon(M("hierro", "#1e1e1e"), G.torno([[0, 0], [0.1, 0.01], [0.15, 0.08], [0.15, 0.22], [0.14, 0.23]], 20), 0, 0.42, 0);
      b.pon(hierro, G.toro(0.15, 0.005, 4, 20, PI), 0, 0.65, 0, { rz: 0 });
      return;
    }
    if (t === "parrilla") {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(hierro, G.cil(0.008, 0.008, 0.3, 6), sx * 0.25, 0.15, sz * 0.18);
      b.pon(hierro, G.caja(0.54, 0.008, 0.4), 0, 0.3, 0);
      for (let i = 0; i < 10; i++) b.pon(M("hierro", "#4a4a4a"), G.cil(0.004, 0.004, 0.5, 4), 0, 0.31, -0.18 + i * 0.04, { rz: PI / 2 });
      return;
    }
    if (t === "cocinilla") {
      b.pon(M("pintura", p.color || "#2f6fb0"), G.cil(0.055, 0.055, 0.12, 20), 0, 0.06, 0);
      b.pon(M("metal", "#9aa0a6"), G.cil(0.02, 0.025, 0.04, 12), 0, 0.14, 0);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(M("metal", "#9aa0a6"), G.caja(0.09, 0.006, 0.012), Math.cos(a) * 0.05, 0.17, Math.sin(a) * 0.05, { ry: -a }); }
      b.pon(M("luz", "#3f8cff", { emisivo: 1.5 }), G.cono(0.03, 0.025, 12), 0, 0.17, 0);
      b.luz = { color: "#6fa8ff", intensidad: 0.5, distancia: 1.5, pos: [0, 0.2, 0], llama: true };
      return;
    }
    // tetera esmaltada de campamento (pava enlozada)
    b.pon(M("pintura", p.color || "#2f6fb0"), G.torno([[0, 0], [0.09, 0], [0.1, 0.05], [0.085, 0.13], [0.05, 0.16], [0, 0.16]], 20), 0, 0, 0);
    b.pon(M("pintura", p.color || "#2f6fb0"), G.cil(0.012, 0.022, 0.12, 8), -0.11, 0.1, 0, { rz: PI / 3.2 });
    b.pon(M("metal", "#c8c8c8"), G.tubo([[0, 0.16, -0.06], [0, 0.26, 0], [0, 0.16, 0.06]], 0.005, 10, 4), 0, 0, 0);
    b.pon(M("ceramica", "#f2f2ee"), G.cil(0.03, 0.03, 0.01, 12), 0, 0.165, 0);
    b.agarre = { pos: [0, 0.25, 0], eje: [0, 0, 1] };
  },

  // Remos y bastones: remo de canoa, remo de kayak (doble), bastón de trekking
  remo(b, p, R) {
    const t = p.tipo || "canoa", mad = M(t === "kayak" ? "plastico" : "madera_pulida", p.color || (t === "kayak" ? "#d94a2a" : "#c08a52")), negro = M("metal", "#2b2d30", { r: 0.4 });
    if (t === "baston") {
      b.pon(M("metal", p.color || "#3f7fbf", { r: 0.3 }), G.cil(0.009, 0.009, 1.2, 10), 0, 0.6, 0);
      b.pon(M("goma", "#202020"), G.cil(0.018, 0.016, 0.13, 10), 0, 1.15, 0);
      b.pon(M("plastico", "#202020"), G.cil(0.03, 0.03, 0.006, 12), 0, 0.08, 0);
      b.pon(M("metal", "#cfcfcf"), G.cono(0.005, 0.03, 6), 0, 0.015, 0, { rx: PI });
      b.agarre = { pos: [0, 1.12, 0], eje: [0, 1, 0] };
      return;
    }
    const L = t === "kayak" ? 2.2 : 1.45;
    // vertical: pala abajo (canoa) o dos palas (kayak)
    if (t === "kayak") b.pon(negro, G.cil(0.015, 0.015, L * 0.75, 10), 0, L / 2, 0);
    else b.pon(mad, G.cil(0.015, 0.015, L - 0.4, 10), 0, 0.4 + (L - 0.4) / 2, 0);
    const pala = G.extru([[-0.09, 0], [0.09, 0], [0.1, 0.32], [0.04, 0.45], [-0.04, 0.45], [-0.1, 0.32]], 0.012, 0.004);
    if (t === "kayak") { b.pon(mad, pala, 0, 0, 0); b.pon(mad, pala, 0, L, 0, { rz: PI, ry: PI / 2 }); }
    else { b.pon(mad, pala, 0, 0, 0); b.pon(mad, G.caja(0.1, 0.03, 0.03, 0.012), 0, L, 0); }
    b.agarre = { pos: [0, L * 0.7, 0], eje: [0, 1, 0] };
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("carpa", "camping", "suelo", [
    ["carpa_domo", "carpa iglú", L("carpa|tienda de campaña|carpa domo|tent|dome tent"), "Carpa de domo para dos personas con varillas cruzadas, techo de lluvia y puerta en arco.", {}],
    ["carpa_canadiense", "carpa canadiense", L("carpa triangular|tienda canadiense|a-frame tent"), "Carpa triangular de lona con dos parantes y vientos tensados.", { tipo: "canadiense", color: "#5f7f3f", color2: "#3f4f2a", alto: 1.3 }],
    ["carpa_familiar", "carpa familiar", L("carpa grande|carpa con toldo|family tent"), "Carpa grande de domo con un ambiente delantero.", { tipo: "familiar", ancho: 3, fondo: 2.6, alto: 1.8, color: "#2f6fa0", color2: "#2a3a4a" }],
    ["carpa_playa", "carpa de playa", L("toldo de playa|beach tent"), "Carpa baja de playa en media cúpula con piso y abertura grande.", { tipo: "playa", ancho: 2, fondo: 1.4, alto: 1.1, color: "#f2c14e", color2: "#2f7fbf" }],
  ]),
  ...lote("saco_dormir", "camping", "suelo", [
    ["saco_dormir", "saco de dormir", L("bolsa de dormir|sleeping bag"), "Saco de dormir extendido en el piso con capucha y cierre.", {}],
    ["saco_dormir_enrollado", "saco de dormir enrollado", L("bolsa de dormir enrollada|rolled sleeping bag"), "Saco de dormir enrollado y atado con dos correas.", { enrollado: true, color: "#c94a3a", color2: "#3a3a3a" }, "mano"],
  ]),
  ...lote("equipaje", "viaje", "espalda", [
    ["mochila_viaje", "mochila de viaje", L("mochila de trekking|mochilero|backpack|hiking backpack"), "Mochila grande de viaje con saco enrollado encima, bolsillos y correas.", {}],
    ["maleta_ruedas", "maleta con ruedas", L("maleta|valija|suitcase|trolley"), "Maleta rígida con ruedas y asa extensible.", { tipo: "maleta", mat: "plastico", color: "#2f5f9f", mat2: "plastico" }, "mano"],
    ["maletin_lona", "maletín de lona", L("bolso de viaje|duffel bag"), "Bolso cilíndrico de lona con asas.", { tipo: "maletin", color: "#5a6b3f", color2: "#3a2a1a", mat2: "cuero" }, "mano"],
    ["maleta_antigua", "maleta antigua", L("baúl de mano|maleta de cuero|vintage suitcase"), "Maleta de cuero marrón con correas y esquineros de metal.", { tipo: "antigua", mat: "cuero", color: "#7a4a2a", mat2: "cuero", color2: "#3a2416" }, "mano"],
  ]),
  ...lote("mueble_campo", "camping", "suelo", [
    ["silla_camping", "silla de camping", L("silla plegable de tela|camping chair"), "Silla plegable de tela con brazos y patas cruzadas de aluminio.", {}],
    ["mesa_camping", "mesa plegable de camping", L("mesa de aluminio|folding table"), "Mesa plegable de listones de aluminio.", { tipo: "mesa" }],
    ["banquito_plegable", "banquito plegable", L("banco de pesca|folding stool"), "Banquito plegable de tela con patas en tijera.", { tipo: "banquito", color: "#3a5a3a" }],
    ["catre_camping", "catre de campaña", L("catre plegable|camp bed|cot"), "Catre plegable de lona sobre patas cruzadas.", { tipo: "catre", color: "#4a5a3a" }],
  ]),
  ...lote("hamaca", "camping", "suelo", [
    ["hamaca", "hamaca con soporte", L("hamaca|chinchorro|hammock"), "Hamaca de tela colgada de su soporte de madera.", {}],
    ["hamaca_postes", "hamaca entre postes", L("hamaca de playa|hammock between posts"), "Hamaca a rayas atada entre dos postes de madera.", { postes: true, color: "#f2efe6", franjas: "#2f7fbf" }],
  ]),
  ...lote("recipiente_viaje", "camping", "mano", [
    ["conservadora", "conservadora", L("cooler|nevera portátil|hielera"), "Conservadora portátil azul con tapa blanca y asa.", {}],
    ["termo", "termo", L("termo de café|botella térmica|thermos"), "Termo metálico verde con tapa que sirve de vaso.", { tipo: "termo" }],
    ["termo_grande", "termo grande", L("termo de agua caliente|termo de emoliente"), "Termo grande de acero para agua caliente.", { tipo: "termo", alto: 0.42, radio: 0.06, color: "#b9bec4" }],
    ["cantimplora", "cantimplora", L("caramañola|canteen|water flask"), "Cantimplora metálica con funda de tela y correa.", { tipo: "cantimplora" }],
  ]),
  ...lote("orientacion", "viaje", "mano", [
    ["brujula", "brújula", L("compás|compass"), "Brújula dorada de bolsillo con aguja roja y negra.", {}],
    ["binoculares", "binoculares", L("prismáticos|largavista|binoculars"), "Binoculares negros con lentes azuladas.", { tipo: "binoculares" }],
    ["catalejo", "catalejo", L("telescopio de mano|spyglass"), "Catalejo de bronce con funda de cuero.", { tipo: "catalejo" }],
    ["mapa_doblado", "mapa doblado", L("mapa|plano|map"), "Mapa de papel doblado.", { tipo: "mapa" }],
    ["mapa_abierto", "mapa abierto", L("mapa desplegado|open map"), "Mapa desplegado con pliegues, ríos, campos y una ruta roja.", { tipo: "mapa", abierto: true }, "mesa"],
  ]),
  ...lote("sombrero", "viaje", "cabeza", [
    ["sombrero_paja", "sombrero de paja", L("sombrero|sun hat|straw hat"), "Sombrero de paja de ala media con cinta oscura.", {}],
    ["sombrero_ala_ancha", "sombrero de ala ancha", L("sombrero de playa|wide brim hat"), "Sombrero de ala ancha con borde enrollado.", { tipo: "ancho", color: "#e6d4a8", color2: "#c0392b" }],
    ["sombrero_explorador", "sombrero de explorador", L("sombrero safari|bush hat"), "Sombrero de explorador color caqui.", { tipo: "explorador", color: "#b8a77a", color2: "#5a4a2a" }],
    ["sombrero_chalan", "sombrero de chalán", L("sombrero de paja toquilla|sombrero peruano"), "Sombrero de paja de ala ancha y copa alta de chalán.", { tipo: "chalan", color: "#efe2c0", color2: "#2a2a2a" }],
    ["gorra", "gorra", L("gorro con visera|cap|baseball cap"), "Gorra de tela con visera.", { tipo: "gorra", color: "#c0392b" }],
    ["chullo", "chullo", L("gorro andino|gorro de lana|chullo hat"), "Chullo andino de lana con orejeras, franjas de colores y borlas.", { tipo: "chullo", color: "#7a2a4a" }],
  ]),
  ...lote("lena", "camping", "suelo", [
    ["pila_lena", "pila de leña", L("leña|leños|firewood|woodpile"), "Pila de leños partidos apilados con la cara cortada al frente.", {}],
    ["haz_lena", "atado de ramas", L("haz de leña|bundle of sticks"), "Atado de ramas secas amarrado con soga.", { tipo: "haz" }, "espalda"],
    ["tronco_asiento", "tronco para sentarse", L("banca de tronco|log seat"), "Tronco grueso partido arriba para sentarse junto a la fogata.", { tipo: "asiento" }],
  ]),
  ...lote("cocina_campo", "camping", "suelo", [
    ["tripode_olla", "trípode con olla", L("olla colgante|olla de campamento|cooking tripod"), "Trípode de hierro con una olla colgando de su cadena.", {}],
    ["parrilla_campo", "parrilla de campamento", L("parrilla|grill|camp grill"), "Parrilla baja de hierro sobre cuatro patas.", { tipo: "parrilla" }],
    ["cocinilla_gas", "cocinilla a gas", L("cocinilla portátil|camp stove"), "Cocinilla de un quemador sobre su cartucho de gas, con llama azul.", { tipo: "cocinilla" }, "mesa"],
    ["pava_enlozada", "tetera enlozada", L("tetera de campamento|camp kettle"), "Tetera de metal enlozado azul con asa de alambre.", { tipo: "pava" }, "mano"],
  ]),
  ...lote("remo", "camping", "mano", [
    ["remo_canoa", "remo de canoa", L("remo|canalete|paddle|oar"), "Remo de madera de una pala para canoa.", {}],
    ["remo_kayak", "remo de kayak", L("remo doble|kayak paddle"), "Remo de doble pala para kayak.", { tipo: "kayak" }],
    ["baston_trekking", "bastón de trekking", L("bastón de caminata|trekking pole|walking stick"), "Bastón de aluminio con mango de goma y punta.", { tipo: "baston" }],
  ]),
];
export { FAMILIAS };
