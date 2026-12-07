/* Piezas: clima y cielo (nubes, sol, luna, estrellas, arcoíris, gota, copo de nieve, rayo,
 * paraguas y sombrillas, veleta, termómetro, anemómetro, manga de viento, cometas, muñeco de nieve,
 * iglú, charco, botas de lluvia, globo meteorológico, reloj de sol). Los astros y nubes son
 * piezas de escenario (se_une_a «aire»): se cuelgan en el cielo a la altura que pida la escena. */
import { G, M, PI, TAU, V2, THREE, lote } from "./base.js";

function estrella(n, re, ri) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) { const a = PI / 2 + (i / (n * 2)) * TAU, r = i % 2 ? ri : re; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return pts;
}

const FAMILIAS = {
  // Nubes: cúmulo blanco, nubecita, nube de lluvia gris con gotas, nubarrón de tormenta con rayo
  nube(b, p, R) {
    const t = p.tipo || "cumulo", c = M("mate", p.color || (t === "cumulo" || t === "chica" ? "#f7f8fa" : t === "lluvia" ? "#9aa3ad" : "#5d6672"), { r: 1 });
    const W = p.ancho ?? (t === "chica" ? 1.6 : 4), n = t === "chica" ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), x = (k - 0.5) * W * 0.8, r = W * (0.16 + 0.1 * Math.sin(k * PI)) * (0.85 + R() * 0.3);
      b.pon(c, G.esf(r, 16, 10), x, r * 0.55 + Math.sin(k * PI) * W * 0.06, (R() - 0.5) * W * 0.12);
    }
    b.pon(c, G.esf(W * 0.3, 18, 10), W * 0.05, W * 0.2, 0, { s: [1.3, 0.7, 0.8] });
    // base plana: un disco aplasta la parte de abajo
    b.pon(c, G.cil(W * 0.42, W * 0.42, W * 0.04, 20), 0, W * 0.04, 0, { s: [1, 1, 0.5] });
    if (t === "lluvia" || t === "tormenta") {
      const gota = M("agua", "#7fb0d0", { transp: 0.8 });
      for (let i = 0; i < 14; i++) b.pon(gota, G.cil(0.012, 0.012, 0.35, 4), (R() - 0.5) * W * 0.7, -0.3 - R() * 0.9, (R() - 0.5) * W * 0.2, { rz: 0.15 });
    }
    if (t === "tormenta") {
      b.pon(M("luz", "#ffcc1f", { emisivo: 1.0 }), G.extru([[0, 0], [0.25, 0], [0.1, 0.45], [0.35, 0.45], [-0.15, 1.3], [0.0, 0.6], [-0.22, 0.6]], 0.06), W * 0.1, -1.5, 0.3);
      b.luz = { color: "#fff2b0", intensidad: 40, distancia: 20, pos: [W * 0.1, -0.8, 0.4], llama: false };
    }
  },

  // Astros: sol con rayos, sol de dibujo, luna llena con cráteres, luna creciente, estrella, lucero
  astro(b, p, R) {
    const t = p.tipo || "sol";
    if (t === "sol") {
      const r = p.radio ?? 0.8, oro = M("luz", "#ffb81f", { emisivo: 0.75 }), rayo = M("luz", "#ff9a1a", { emisivo: 0.7 });
      b.pon(oro, G.esf(r, 28, 18), 0, r * 1.6, 0);
      const n = p.rayos ?? 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, l = r * (i % 2 ? 0.45 : 0.7);
        b.pon(rayo, G.cono(r * 0.14, l, 8), Math.cos(a) * (r * 1.15 + l / 2), r * 1.6 + Math.sin(a) * (r * 1.15 + l / 2), 0, { rz: a - PI / 2 });
      }
      b.luz = { color: "#ffd27a", intensidad: 60, distancia: 30, pos: [0, r * 1.6, r * 1.5], llama: false };
      return;
    }
    if (t === "luna") {
      const r = p.radio ?? 0.8, gris = M("piedra", "#d9d6cc", { r: 0.95 }), crater = M("piedra", "#b9b5aa", { r: 1 });
      b.pon(gris, G.esf(r, 28, 18), 0, r, 0);
      for (let i = 0; i < 9; i++) {
        const u = (R() - 0.5) * 2.4, v = (R() - 0.4) * 1.3, x = Math.cos(v) * Math.sin(u), y = Math.sin(v), z = Math.cos(v) * Math.cos(u), rc = r * (0.1 + R() * 0.16);
        b.pon(crater, G.esf(rc, 12, 8), x * (r - rc * 0.75), r + y * (r - rc * 0.75), z * (r - rc * 0.75));
      }
      b.luz = { color: "#cfdcff", intensidad: 8, distancia: 20, pos: [0, r, r * 1.5], llama: false };
      return;
    }
    if (t === "creciente") {
      const r = p.radio ?? 0.8, pts = [];
      for (let i = 0; i <= 24; i++) { const a = -PI / 2 + (i / 24) * PI; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      for (let i = 24; i >= 0; i--) { const a = -PI / 2 + (i / 24) * PI; pts.push([Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.92]); }
      b.pon(M("luz", "#f2dc7a", { emisivo: 0.6 }), G.extru(pts, r * 0.25, r * 0.06, null, 4), 0, r, 0);
      b.luz = { color: "#e8ecff", intensidad: 6, distancia: 15, pos: [r * 0.5, r, r], llama: false };
      return;
    }
    // estrella de cinco puntas (lucero) o de cuatro puntas (destello)
    const n = t === "destello" ? 4 : 5, re = p.radio ?? 0.4;
    b.pon(M("luz", p.color || "#ffc21f", { emisivo: 0.8 }), G.extru(estrella(n, re, re * (n === 4 ? 0.28 : 0.42)), re * 0.18, re * 0.06, null, 1), 0, re, 0);
    b.luz = { color: "#ffe9a0", intensidad: 3, distancia: 6, pos: [0, re, re * 0.6], llama: false };
  },

  // Arcoíris: siete bandas en arco, con o sin nubes en los extremos
  arcoiris(b, p, R) {
    const Rr = p.radio ?? 3, cols = ["#e63b3b", "#f28c28", "#f6d32d", "#4cb84c", "#2f8fd8", "#4b4fb8", "#8a4fc0"], w = Rr * 0.045;
    cols.forEach((c, i) => b.pon(M("luz", c, { emisivo: 0.6 }), G.toro(Rr - i * w * 2, w, 6, 48, PI), 0, 0, 0));
    if (p.nubes) for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) b.pon(M("mate", "#f7f8fa", { r: 1 }), G.esf(Rr * (0.14 + i * 0.03), 14, 10), sx * (Rr - w * 6) + (i - 1) * Rr * 0.15, Rr * 0.06, 0);
  },

  // Meteoros: gota de agua, copo de nieve, rayo, granizo no (gota y copo son de tamaño de lámina)
  meteoro(b, p, R) {
    const t = p.tipo || "gota";
    if (t === "gota") {
      const r = p.radio ?? 0.15, pts = [];
      for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI; const y = -Math.cos(a); pts.push([Math.sin(a) * r * (y > 0 ? 1 - y * 0.85 : 1) * (1 - Math.max(0, y) * 0.1), (y + 1) * r * (y > 0 ? 1.6 : 1)]); }
      b.pon(M("agua", "#5fa8e0", { transp: 0.75 }), G.torno(pts, 24), 0, 0, 0);
      return;
    }
    if (t === "copo") {
      const r = p.radio ?? 0.3, hielo = M("luz", "#dff1ff", { emisivo: 0.5 });
      for (let i = 0; i < 6; i++) b.en(0, r, 0, { rz: (i / 6) * TAU }, () => {
        b.pon(hielo, G.caja(r * 0.08, r, r * 0.05), 0, r / 2, 0);
        for (const k of [0.45, 0.72]) for (const s of [-1, 1]) b.pon(hielo, G.caja(r * 0.06, r * 0.3 * (1.1 - k), r * 0.05), s * r * 0.09, r * k + r * 0.05, 0, { rz: -s * 0.8 });
      });
      b.pon(hielo, G.cil(r * 0.12, r * 0.12, r * 0.05, 6), 0, r, 0, { rx: PI / 2 });
      return;
    }
    // rayo
    const h = p.alto ?? 1.6;
    b.pon(M("luz", "#ffcc1f", { emisivo: 1.0 }), G.extru([[0, 0], [0.18, 0.55], [0.05, 0.55], [0.28, 1], [-0.02, 1], [-0.12, 0.42], [0.02, 0.42], [-0.08, 0]].map(([x, y]) => [x * h, y * h]), h * 0.06, 0, null, 1), 0, 0, 0);
    b.luz = { color: "#fff2b0", intensidad: 20, distancia: 10, pos: [0, h * 0.5, 0.3], llama: false };
  },

  // Paraguas abierto, cerrado y sombrilla de playa con mástil
  paraguas(b, p, R) {
    const t = p.tipo || "abierto", tela = M("tela", p.color || "#c0392b", { doble: true }), mango = M("plastico", "#2a2220"), var_ = M("metal", "#7a7f85");
    const n = 8;
    if (t === "cerrado") {
      b.pon(tela, G.torno([[0, 0.08], [0.03, 0.15], [0.035, 0.5], [0.012, 0.78], [0.006, 0.8]], 8), 0, 0, 0);
      b.pon(var_, G.cil(0.004, 0.004, 0.08, 6), 0, 0.04, 0);
      b.pon(mango, G.tubo([[0, 0.8, 0], [0, 0.88, 0], [0.04, 0.94, 0], [0.08, 0.9, 0]], 0.012, 10, 6), 0, 0, 0);
      b.agarre = { pos: [0, 0.86, 0], eje: [0, 1, 0] };
      return;
    }
    const big = t === "playa", Rr = big ? 1.1 : 0.5, H = big ? 2.1 : 0.82, alto = big ? 0.35 : 0.2;
    // lona: conos de paños con borde ondulado (faceteado = varillas)
    const pts = [];
    for (let i = 0; i <= 6; i++) { const k = i / 6; pts.push([Rr * k, H - alto * k * k]); }
    const lona = G.torno(pts, n);
    b.pon(tela, lona, 0, 0, 0);
    if (big || p.franjas) {
      const cuna = G.propia(`cuna_paraguas_${Rr}_${H}_${n}`, () => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r * 1.004, y + 0.003)), 1, 0, TAU / n));
      for (let i = 0; i < n; i += 2) b.pon(M("tela", p.color2 || "#f4f1e8", { doble: true }), cuna, 0, 0, 0, { ry: (i / n) * TAU });
    }
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; b.pon(var_, G.barra([0, H, 0], [Math.cos(a) * Rr, H - alto, Math.sin(a) * Rr], big ? 0.008 : 0.004, 4), 0, 0, 0); }
    b.pon(var_, G.cil(big ? 0.022 : 0.006, big ? 0.022 : 0.006, H + (big ? 0.15 : 0.05), 8), 0, (H + (big ? 0.15 : 0.05)) / 2 + (big ? -0.15 : 0.0), 0);
    b.pon(var_, G.esf(big ? 0.04 : 0.012, 8, 6), 0, H + 0.02, 0);
    if (big) {
      b.pon(M("plastico", "#e8e4da"), G.cil(0.2, 0.25, 0.1, 16), 0, 0.05, 0);
    } else {
      b.pon(mango, G.tubo([[0, 0.12, 0], [0, 0.04, 0], [0.04, -0.01, 0], [0.08, 0.03, 0]], 0.012, 10, 6), 0, 0, 0);
      b.agarre = { pos: [0, 0.1, 0], eje: [0, 1, 0] };
    }
  },

  // Instrumentos del clima: veleta con gallo, termómetro de pared, anemómetro, manga de viento, reloj de sol
  instrumento_clima(b, p, R) {
    const t = p.tipo || "veleta", hierro = M("hierro", "#2b2b2b");
    if (t === "veleta") {
      b.pon(hierro, G.cil(0.015, 0.015, 1.0, 8), 0, 0.5, 0);
      for (let i = 0; i < 4; i++) b.en(0, 0.55, 0, { ry: (i / 4) * TAU }, () => { b.pon(hierro, G.caja(0.5, 0.012, 0.012), 0.25, 0, 0); b.pon(hierro, G.cono(0.03, 0.06, 4), 0.5, 0, 0, { rz: -PI / 2 }); });
      b.pon(hierro, G.caja(0.7, 0.015, 0.015), 0, 0.82, 0);
      b.pon(hierro, G.extru([[0, 0], [0.12, -0.08], [0.12, 0.08]], 0.01), -0.35, 0.82, 0, { rz: PI });
      b.pon(hierro, G.extru([[0, -0.1], [0.12, -0.1], [0.12, 0.1], [0, 0.04]], 0.01), 0.32, 0.82, 0);
      // gallo de chapa
      b.pon(M("oro", "#b8933a"), G.extru([[-0.18, 0], [0.12, 0], [0.16, 0.06], [0.14, 0.14], [0.2, 0.18], [0.14, 0.22], [0.1, 0.18], [0.04, 0.1], [-0.08, 0.1], [-0.2, 0.25], [-0.24, 0.12], [-0.22, 0.04]], 0.012), 0, 0.84, 0);
      b.pon(M("oro", "#b8933a"), G.esf(0.02, 8, 6), 0, 0.98, 0);
      return;
    }
    if (t === "termometro") {
      b.pon(M("madera_pulida", "#d8c4a0"), G.caja(0.1, 0.42, 0.015, 0.01), 0, 0.21, 0);
      b.pon(M("vidrio", "#eef6f6"), G.cil(0.007, 0.007, 0.33, 8), 0, 0.23, 0.012);
      b.pon(M("fruta", "#d02a2a"), G.cil(0.004, 0.004, 0.2, 6), 0, 0.165, 0.012);
      b.pon(M("fruta", "#d02a2a"), G.esf(0.014, 10, 8), 0, 0.055, 0.012);
      for (let i = 0; i < 10; i++) b.pon(M("mate", "#2a2a2a"), G.caja(i % 2 ? 0.015 : 0.025, 0.002, 0.002), -0.025, 0.09 + i * 0.03, 0.009);
      return;
    }
    if (t === "anemometro") {
      const met = M("metal", "#c8ccd0", { r: 0.35 });
      b.pon(met, G.cil(0.025, 0.03, 2.2, 10), 0, 1.1, 0);
      b.pon(met, G.cil(0.03, 0.03, 0.08, 10), 0, 2.24, 0);
      for (let i = 0; i < 3; i++) b.en(0, 2.3, 0, { ry: (i / 3) * TAU }, () => {
        b.pon(met, G.cil(0.006, 0.006, 0.25, 6), 0.125, 0, 0, { rz: PI / 2 });
        b.pon(M("plastico", "#e8e4da"), G.semi(0.05, 12, 6), 0.25, 0, 0, { rx: PI / 2 });
      });
      b.pon(met, G.caja(0.5, 0.012, 0.012), 0, 2.05, 0, { ry: 0.4 });
      b.pon(M("plastico", "#e8e4da"), G.caja(0.004, 0.12, 0.15), -0.22, 2.05, 0.09, { ry: 0.4 });
      b.pon(M("plastico", "#f2efe6"), G.caja(0.3, 0.35, 0.25, 0.01), 0, 1.3, 0.2);
      for (let i = 0; i < 5; i++) b.pon(M("plastico", "#dcd8ce"), G.caja(0.31, 0.01, 0.26), 0, 1.15 + i * 0.07, 0.2);
      return;
    }
    if (t === "manga") {
      b.pon(M("metal", "#b8bcc0"), G.cil(0.03, 0.035, 3.2, 10), 0, 1.6, 0);
      b.pon(M("metal", "#b8bcc0"), G.toro(0.18, 0.01, 4, 16), 0.0, 3.05, 0.18, { rx: 0 });
      b.en(0, 3.05, 0.18, { rz: -0.35, ry: PI / 2 }, () => {
        for (let i = 0; i < 5; i++) {
          const r0 = 0.18 - i * 0.022, r1 = 0.18 - (i + 1) * 0.022;
          b.pon(M("tela", i % 2 ? "#f4f1e8" : "#e8552a", { doble: true }), G.cil(r1, r0, 0.25, 14, true), 0.125 + i * 0.25, 0, 0, { rz: -PI / 2 });
        }
      });
      return;
    }
    // reloj de sol de piedra
    b.pon(M("piedra", "#b8b2a4"), G.torno([[0, 0], [0.25, 0], [0.22, 0.1], [0.13, 0.15], [0.12, 0.8], [0.25, 0.85], [0.25, 0.9], [0, 0.9]], 20), 0, 0, 0);
    b.pon(M("oro", "#a8863a"), G.cil(0.24, 0.24, 0.015, 32), 0, 0.905, 0);
    b.pon(M("oro", "#a8863a"), G.extru([[0, 0], [0.18, 0], [0, 0.14]], 0.012), 0, 0.912, 0, { ry: -PI / 2 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.pon(M("mate", "#3a2a1a"), G.caja(0.01, 0.003, 0.04), Math.cos(a) * 0.2, 0.913, Math.sin(a) * 0.2, { ry: -a }); }
  },

  // Cometas: rombo con cola de lazos, hexagonal peruana, delta, cajón
  cometa(b, p, R) {
    const t = p.tipo || "rombo", c1 = M("papel", p.color || "#e23b3b", { doble: true }), c2 = M("papel", p.color2 || "#2f6fd0", { doble: true }), palo = M("madera", "#c49a64");
    const y0 = 0.9;
    if (t === "cajon") {
      for (const yy of [0.15, 0.65]) for (let i = 0; i < 4; i++) b.pon(i % 2 ? c1 : c2, G.caja(0.3, 0.25, 0.004), Math.cos((i / 4) * TAU) * 0.15, y0 + yy - 0.3, Math.sin((i / 4) * TAU) * 0.15, { ry: -(i / 4) * TAU + PI / 2 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(palo, G.cil(0.006, 0.006, 0.95, 4), sx * 0.15, y0 + 0.1, sz * 0.15);
      return;
    }
    let pts;
    if (t === "hexagonal") pts = [[0, 0.5], [0.3, 0.3], [0.3, -0.2], [0, -0.45], [-0.3, -0.2], [-0.3, 0.3]];
    else if (t === "delta") pts = [[0, 0.45], [0.55, -0.25], [0, -0.12], [-0.55, -0.25]];
    else pts = [[0, 0.55], [0.32, 0.1], [0, -0.5], [-0.32, 0.1]];
    b.en(0, y0, 0, { rx: -0.25 }, () => {
      b.pon(c1, G.extru(pts, 0.004), 0, 0, 0);
      if (t === "rombo") { b.pon(c2, G.extru([[0, 0.55], [0.32, 0.1], [0, 0.1]], 0.005), 0, 0, 0.001); b.pon(c2, G.extru([[0, -0.5], [-0.32, 0.1], [0, 0.1]], 0.005), 0, 0, 0.001); }
      if (t === "hexagonal") b.pon(c2, G.extru(estrella(6, 0.2, 0.12), 0.005), 0, 0.03, 0.001);
      b.pon(palo, G.cil(0.005, 0.005, t === "delta" ? 0.6 : 1.0, 5), 0, t === "delta" ? 0.1 : 0.02, -0.005);
      b.pon(palo, G.cil(0.005, 0.005, t === "delta" ? 1.1 : 0.62, 5), 0, t === "delta" ? -0.2 : 0.1, -0.005, { rz: PI / 2 });
      const yc = t === "delta" ? -0.12 : t === "hexagonal" ? -0.45 : -0.5;
      const cola = [];
      for (let i = 0; i <= 8; i++) cola.push([Math.sin(i * 0.9) * 0.08, yc - i * 0.11, 0]);
      b.pon(M("tela", "#2a2a2a"), G.tubo(cola, 0.003, 16, 3), 0, 0, 0);
      for (let i = 1; i <= 4; i++) b.pon(i % 2 ? c2 : c1, G.extru([[-0.05, 0.02], [0.05, -0.02], [0.05, 0.02], [-0.05, -0.02]], 0.004), Math.sin(i * 2 * 0.9) * 0.08, yc - i * 0.22, 0);
    });
    b.agarre = { pos: [0, y0, 0], eje: [0, 1, 0] };
  },

  // Nieve: muñeco de nieve, iglú, montículo de nieve
  nieve(b, p, R) {
    const t = p.tipo || "muneco", nieve = M("mate", "#f4f8fc", { r: 0.9 });
    if (t === "muneco") {
      b.pon(nieve, G.esf(0.4, 20, 14), 0, 0.36, 0);
      b.pon(nieve, G.esf(0.3, 20, 14), 0, 0.92, 0);
      b.pon(nieve, G.esf(0.21, 18, 12), 0, 1.36, 0);
      for (const sx of [-1, 1]) b.pon(M("mate", "#1d1d1d"), G.esf(0.025, 8, 6), sx * 0.07, 1.42, 0.18);
      b.pon(M("fruta", "#f07a1a"), G.cono(0.03, 0.16, 10), 0, 1.36, 0.27, { rx: PI / 2 });
      for (let i = 0; i < 3; i++) b.pon(M("mate", "#1d1d1d"), G.esf(0.025, 8, 6), 0, 0.82 + i * 0.12, 0.29 - Math.abs(i - 1) * 0.01);
      for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.3; b.pon(M("mate", "#1d1d1d"), G.esf(0.012, 6, 4), Math.sin(a) * 0.12, 1.3 - Math.cos(a) * 0.02 - 0.03 * (1 - Math.abs(i - 2) / 2), 0.18); }
      b.pon(M("tela", p.color || "#c0392b"), G.toro(0.17, 0.045, 8, 20), 0, 1.18, 0, { rx: PI / 2 });
      b.pon(M("tela", p.color || "#c0392b"), G.caja(0.08, 0.25, 0.03, 0.01), 0.1, 1.05, 0.2, { rz: 0.15 });
      for (const sx of [-1, 1]) b.pon(M("madera", "#5a3f2a"), G.tubo([[sx * 0.25, 0.98, 0], [sx * 0.45, 1.1, 0.02], [sx * 0.62, 1.25, 0]], 0.012, 8, 4), 0, 0, 0);
      b.pon(M("tela", "#2a2a2a"), G.cil(0.15, 0.15, 0.02, 18), 0, 1.53, 0);
      b.pon(M("tela", "#2a2a2a"), G.cil(0.1, 0.1, 0.16, 18), 0, 1.62, 0);
      return;
    }
    if (t === "iglu") {
      const r = 1.4;
      b.pon(nieve, G.semi(r, 28, 10), 0, 0, 0);
      for (let i = 1; i < 6; i++) { const a = (i / 6) * (PI / 2); b.pon(M("mate", "#d8e2ec", { r: 1 }), G.toro(Math.cos(a) * r * 1.002, 0.012, 3, 40), 0, Math.sin(a) * r, 0, { rx: PI / 2 }); }
      b.pon(nieve, G.cil(0.5, 0.5, 0.9, 16, false), 0, 0, r - 0.1, { rx: PI / 2, s: [1, 1, 1.1] });
      b.pon(M("mate", "#2a3440", { r: 1 }), G.cil(0.36, 0.36, 0.05, 16), 0, 0.1, r + 0.36, { rx: PI / 2 });
      return;
    }
    // montículo de nieve
    b.pon(nieve, G.bulto(1, 6, 0.25, 2, true), 0, 0.15, 0, { s: [1.3, 0.5, 1] });
  },

  // Charco de lluvia y botas de lluvia
  lluvia_suelo(b, p, R) {
    if (p.tipo === "botas") {
      const c = M("goma", p.color || "#f2c12e", { r: 0.35 });
      for (const sx of [-1, 1]) b.en(sx * 0.07, 0, 0, { ry: sx * 0.1 }, () => {
        b.pon(c, G.caja(0.09, 0.05, 0.27, 0.025), 0, 0.025, 0.04);
        b.pon(c, G.cil(0.05, 0.048, 0.3, 14), 0, 0.17, -0.02, { s: [1, 1, 1.15] });
        b.pon(M("goma", "#2a2a2a"), G.caja(0.092, 0.012, 0.272, 0.005), 0, 0.006, 0.04);
      });
      return;
    }
    const pts = [];
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, r = 0.6 * (0.75 + R() * 0.4); pts.push([Math.cos(a) * r * 1.4, Math.sin(a) * r]); }
    b.pon(M("agua", "#7a98a8", { transp: 0.75 }), G.extru(pts, 0.006, 0, null, 1), 0, 0.003, 0, { rx: -PI / 2 });
  },

  // Globo meteorológico con su caja de instrumentos
  globo_sonda(b, p, R) {
    b.pon(M("plastico", "#f4f2ec", { r: 0.3 }), G.esf(0.9, 24, 16), 0, 3.0, 0, { s: [1, 1.1, 1] });
    b.pon(M("plastico", "#e4e0d6"), G.cono(0.12, 0.25, 12), 0, 1.95, 0, { rx: PI });
    b.pon(M("tela", "#d8d2c0"), G.cil(0.003, 0.003, 1.3, 4), 0, 1.2, 0);
    b.pon(M("plastico", "#e05a2a"), G.caja(0.2, 0.15, 0.15, 0.01), 0, 0.5, 0);
    b.pon(M("metal", "#b8bcc0"), G.cil(0.002, 0.002, 0.3, 4), 0.08, 0.3, 0);
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("nube", "clima", "aire", [
    ["nube", "nube", L("nube blanca|cúmulo|cloud"), "Nube blanca esponjosa de base plana.", {}],
    ["nubecita", "nubecita", L("nube pequeña|small cloud"), "Nube pequeña y redonda.", { tipo: "chica" }],
    ["nube_lluvia", "nube de lluvia", L("nube gris|nube con lluvia|rain cloud"), "Nube gris con gotas de lluvia cayendo.", { tipo: "lluvia" }],
    ["nube_tormenta", "nube de tormenta", L("nubarrón|tormenta|storm cloud"), "Nubarrón oscuro con lluvia y un rayo amarillo.", { tipo: "tormenta" }],
  ]),
  ...lote("astro", "clima", "aire", [
    ["sol", "sol", L("sol brillante|sun"), "Sol amarillo con rayos alrededor.", {}],
    ["sol_grande", "sol radiante", L("sol de verano|big sun"), "Sol grande con muchos rayos largos y cortos.", { radio: 1.4, rayos: 20 }],
    ["luna_llena", "luna llena", L("luna|full moon|moon"), "Luna llena gris con cráteres.", { tipo: "luna" }],
    ["luna_creciente", "luna creciente", L("media luna|cuarto creciente|crescent moon"), "Luna en cuarto creciente que brilla.", { tipo: "creciente" }],
    ["estrella", "estrella", L("estrella de cinco puntas|lucero|star"), "Estrella dorada de cinco puntas que brilla.", { tipo: "estrella" }],
    ["destello", "destello", L("estrella de cuatro puntas|brillo|sparkle"), "Destello de cuatro puntas finas.", { tipo: "destello", color: "#fff2b0", radio: 0.3 }],
  ]),
  ...lote("arcoiris", "clima", "aire", [
    ["arcoiris", "arcoíris", L("arco iris|rainbow"), "Arcoíris de siete bandas de color.", {}, "suelo"],
    ["arcoiris_nubes", "arcoíris con nubes", L("arcoíris de dibujo|rainbow with clouds"), "Arcoíris con nubes blancas en los dos extremos.", { nubes: true, radio: 2.5 }, "suelo"],
  ]),
  ...lote("meteoro", "clima", "aire", [
    ["gota_agua", "gota de agua", L("gota|gota de lluvia|water drop|raindrop"), "Gota de agua azul transparente con punta arriba.", {}],
    ["copo_nieve", "copo de nieve", L("copo|cristal de hielo|snowflake"), "Copo de nieve de seis brazos ramificados.", { tipo: "copo" }],
    ["rayo", "rayo", L("relámpago|lightning bolt"), "Rayo amarillo en zigzag que brilla.", { tipo: "rayo" }],
  ]),
  ...lote("paraguas", "clima", "mano", [
    ["paraguas", "paraguas", L("paraguas abierto|umbrella"), "Paraguas rojo abierto con varillas y mango curvo.", {}],
    ["paraguas_cerrado", "paraguas cerrado", L("paraguas plegado|closed umbrella"), "Paraguas cerrado con mango de bastón.", { tipo: "cerrado", color: "#2a3a5a" }],
    ["sombrilla_playa", "sombrilla de playa", L("sombrilla|quitasol|beach umbrella|parasol"), "Sombrilla de playa grande sobre su mástil y base.", { tipo: "playa", color: "#e8552a" }, "suelo"],
  ]),
  ...lote("instrumento_clima", "clima", "suelo", [
    ["veleta", "veleta", L("veleta con gallo|weathervane"), "Veleta de hierro con gallo de chapa, flecha y los cuatro puntos cardinales.", {}],
    ["termometro_pared", "termómetro", L("termómetro de pared|thermometer"), "Termómetro de pared con columna roja y marcas.", { tipo: "termometro" }, "pared"],
    ["anemometro", "estación meteorológica", L("anemómetro|weather station"), "Mástil con anemómetro de cazoletas, veleta y caseta de instrumentos.", { tipo: "anemometro" }],
    ["manga_viento", "manga de viento", L("manga de aeródromo|windsock"), "Manga de viento naranja y blanca en su mástil.", { tipo: "manga" }],
    ["reloj_sol", "reloj de sol", L("reloj solar|sundial"), "Reloj de sol de bronce sobre un pedestal de piedra.", { tipo: "reloj_sol" }],
  ]),
  ...lote("cometa", "clima", "mano", [
    ["cometa", "cometa", L("cometa rombo|barrilete|papalote|kite"), "Cometa de papel en rombo con cruz de palitos y cola de lazos.", {}],
    ["cometa_hexagonal", "cometa hexagonal", L("cometa peruana|cometa de seis lados|hexagonal kite"), "Cometa hexagonal de papel con estrella al centro y cola.", { tipo: "hexagonal", color: "#f2c12e", color2: "#2f9f4f" }],
    ["cometa_delta", "cometa delta", L("cometa triangular|delta kite"), "Cometa en delta de alas anchas.", { tipo: "delta", color: "#7a3fc0", color2: "#f2f2ee" }],
    ["cometa_cajon", "cometa de cajón", L("cometa caja|box kite"), "Cometa de cajón con dos celdas de papel.", { tipo: "cajon", color: "#e8552a", color2: "#f2c12e" }],
  ]),
  ...lote("nieve", "clima", "suelo", [
    ["muneco_nieve", "muñeco de nieve", L("hombre de nieve|snowman"), "Muñeco de nieve sonriente con bufanda, sombrero, nariz de zanahoria y brazos de rama.", {}],
    ["iglu", "iglú", L("casa de hielo|igloo"), "Iglú de bloques de nieve con túnel de entrada.", { tipo: "iglu" }],
    ["monticulo_nieve", "montículo de nieve", L("nieve|snow pile"), "Montículo de nieve suave.", { tipo: "monticulo" }],
  ]),
  ...lote("lluvia_suelo", "clima", "suelo", [
    ["charco", "charco", L("charco de lluvia|puddle"), "Charco de agua irregular en el suelo.", {}],
    ["botas_lluvia", "botas de lluvia", L("botas de jebe|galochas|rain boots"), "Par de botas de lluvia amarillas.", { tipo: "botas" }],
  ]),
  ...lote("globo_sonda", "clima", "aire", [
    ["globo_meteorologico", "globo meteorológico", L("globo sonda|weather balloon"), "Globo meteorológico blanco con su caja de instrumentos colgando.", {}],
  ]),
];
export { FAMILIAS };
