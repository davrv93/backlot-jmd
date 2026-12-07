/* Piezas: juguetes y juegos (peluches, muñeca de trapo, autitos, bloques, rompecabezas, trompo,
 * caballito, barcos y aviones de papel, globos, tableros, dados, juegos de parque…). */
import { G, M, PI, TAU, lote, rueda } from "./base.js";
import { hacia } from "./deportes.js";

const ARCOIRIS = ["#d9342b", "#f28c1d", "#f2c230", "#3fa04a", "#2b6cd9", "#6a4fb3", "#d94a8a", "#2fa1a1"];

// Esferoide (escala por ejes)
const bola = (b, m, r, x, y, z, s = [1, 1, 1], o = {}) => b.pon(m, G.esf(r, 14, 10), x, y, z, { ...o, s });

/** Puzzle: contorno de una pieza de lado a con bordes [arriba, derecha, abajo, izquierda]: 1 lengüeta, -1 hueco, 0 liso */
function contornoPieza(a, bordes) {
  const pts = [], esq = [[-a / 2, -a / 2], [a / 2, -a / 2], [a / 2, a / 2], [-a / 2, a / 2]];
  const orden = [2, 1, 0, 3];   // abajo, derecha, arriba, izquierda (sentido antihorario)
  for (let e = 0; e < 4; e++) {
    const [x0, y0] = esq[e], [x1, y1] = esq[(e + 1) % 4], tipo = bordes[orden[e]];
    const dx = x1 - x0, dy = y1 - y0, nx = dy / a, ny = -dx / a;   // normal hacia afuera
    pts.push([x0, y0]);
    if (tipo) {
      const r = a * 0.16;
      pts.push([x0 + dx * 0.38, y0 + dy * 0.38]);
      for (let i = 0; i <= 10; i++) {
        const t = PI + (i / 10) * PI;   // semicírculo
        const cx = x0 + dx * 0.5 + nx * tipo * r * 0.7, cy = y0 + dy * 0.5 + ny * tipo * r * 0.7;
        const ux = dx / a, uy = dy / a;
        pts.push([cx + ux * Math.cos(t) * -r + nx * tipo * Math.sin(t) * -r, cy + uy * Math.cos(t) * -r + ny * tipo * Math.sin(t) * -r]);
      }
      pts.push([x0 + dx * 0.62, y0 + dy * 0.62]);
    }
  }
  return pts.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)]);
}
// Perfiles de piezas de ajedrez (radio, alto) en unidades de 1 = 1 cm
const AJEDREZ = {
  peon: [[1.1, 0], [1.1, 0.3], [0.8, 0.5], [0.45, 1.6], [0.8, 1.8], [0.4, 2.0], [0.75, 2.4], [0.65, 2.9], [0, 3.1]],
  torre: [[1.2, 0], [1.2, 0.4], [0.9, 0.7], [0.75, 2.6], [1.0, 2.8], [1.0, 3.5], [0, 3.5]],
  alfil: [[1.15, 0], [1.15, 0.35], [0.85, 0.6], [0.5, 2.5], [0.85, 2.7], [0.5, 2.9], [0.75, 3.5], [0.4, 4.1], [0.2, 4.3], [0, 4.4]],
  dama: [[1.25, 0], [1.25, 0.4], [0.9, 0.7], [0.55, 3.0], [1.0, 3.3], [0.6, 3.5], [0.95, 4.4], [0.4, 4.5], [0.3, 4.8], [0, 4.9]],
  rey: [[1.25, 0], [1.25, 0.4], [0.9, 0.7], [0.55, 3.1], [1.0, 3.4], [0.6, 3.6], [0.85, 4.5], [0, 4.6]],
};

const FAMILIAS = {
  jug_peluche(b, p, R) {
    const t = p.tipo || "oso", c = p.color || "#a0703f", cl = M("pelaje", p.color2 || "#e6c9a0"), pe = M("pelaje", c), ojo = M("plastico", "#111", { r: 0.2 });
    const k = p.escala ?? 1;
    b.en(0, 0, 0, { s: k }, () => {
      bola(b, pe, 0.1, 0, 0.115, 0, [1, 1.15, 0.9]);
      bola(b, cl, 0.065, 0, 0.11, 0.055, [1, 1.2, 0.5]);
      bola(b, pe, 0.078, 0, 0.29, 0.01);
      for (const s of [-1, 1]) {
        bola(b, pe, 0.04, s * 0.1, 0.16, 0.03, [0.8, 1.6, 0.8], { rz: s * 0.6, rx: -0.4 });
        bola(b, pe, 0.045, s * 0.06, 0.045, 0.08, [0.9, 0.8, 1.6]);
        bola(b, cl, 0.028, s * 0.06, 0.045, 0.145, [1, 1, 0.4]);
        bola(b, ojo, 0.009, s * 0.028, 0.31, 0.075);
        if (t === "oso") { bola(b, pe, 0.028, s * 0.06, 0.355, 0, [1, 1, 0.6]); bola(b, cl, 0.016, s * 0.06, 0.355, 0.012, [1, 1, 0.5]); }
        if (t === "conejo") bola(b, pe, 0.025, s * 0.03, 0.42, -0.01, [0.8, 3.2, 0.5], { rz: s * 0.15 });
        if (t === "perro") bola(b, M("pelaje", p.color3 || "#5a3a22"), 0.03, s * 0.075, 0.28, 0, [0.6, 1.8, 0.9], { rz: s * 0.3 });
      }
      bola(b, cl, 0.034, 0, 0.27, 0.07, [1.1, 0.8, 0.9]);
      bola(b, ojo, 0.012, 0, 0.285, 0.1, [1.2, 0.8, 1]);
      if (t === "conejo") bola(b, cl, 0.03, 0, 0.06, -0.09);
      if (p.lazo) for (const s of [-1, 1]) bola(b, M("tela", p.lazo), 0.022, s * 0.025, 0.22, 0.06, [1.2, 0.7, 0.5], { rz: s * 0.3 });
    });
    b.agarre = { pos: [0, 0.18 * k, 0], eje: [1, 0, 0] };
  },

  jug_muneca(b, p, R) {
    const piel = M("tela", p.piel || "#f1c9a5"), vest = M("tela", p.color || "#d9534f"), pelo = M("tela", p.pelo || "#8a4b26"), ojo = M("plastico", "#2a1a12");
    b.pon(vest, G.torno([[0, 0.05], [0.09, 0.05], [0.075, 0.12], [0.045, 0.2], [0.04, 0.22], [0, 0.22]], 16), 0, 0, 0);
    b.pon(M("tela", "#f4f1e8"), G.toro(0.088, 0.008, 4, 20), 0, 0.055, 0, { rx: PI / 2 });
    for (const s of [-1, 1]) {
      b.pon(M("tela", "#f4f1e8"), G.cil(0.017, 0.017, 0.12, 8), s * 0.04, 0.05, 0.06, { rx: PI / 2 - 0.15 });
      for (let i = 0; i < 3; i++) b.pon(M("tela", "#d9534f"), G.cil(0.0175, 0.0175, 0.012, 8), s * 0.04, 0.04 - i * 0.0015, 0.04 + i * 0.03, { rx: PI / 2 - 0.15 });
      bola(b, M("cuero", "#2a2a2a"), 0.02, s * 0.04, 0.03, 0.125, [1, 0.9, 1.3]);
      b.pon(vest, G.cil(0.014, 0.016, 0.09, 8), s * 0.05, 0.17, 0.0, { rz: s * 0.5 });
      bola(b, piel, 0.016, s * 0.075, 0.13, 0.0);
      bola(b, ojo, 0.007, s * 0.02, 0.29, 0.054);
      bola(b, M("tela", "#e89a9a"), 0.01, s * 0.032, 0.274, 0.048, [1, 0.7, 0.4]);
      b.pon(pelo, G.tubo([[s * 0.05, 0.31, -0.01], [s * 0.075, 0.27, -0.01], [s * 0.07, 0.22, 0.0]], 0.013, 10, 6), 0, 0, 0);
      bola(b, M("tela", "#3f7fbf"), 0.012, s * 0.07, 0.23, 0.0);
    }
    bola(b, piel, 0.06, 0, 0.28, 0);
    b.pon(pelo, G.semi(0.064, 16, 8), 0, 0.285, -0.005, { rx: -0.35 });
    b.pon(M("tela", "#b5373a"), G.toro(0.013, 0.0025, 4, 10, PI), 0, 0.265, 0.056, { rz: PI });
    b.agarre = { pos: [0, 0.15, 0], eje: [1, 0, 0] };
  },

  jug_vehiculo(b, p, R) {
    const t = p.tipo || "auto", c = p.color || "#d9342b", pint = M(p.mat || "plastico", c, { r: 0.3 }), c2 = M("plastico", p.color2 || "#2b6cd9", { r: 0.3 });
    if (t === "auto") {
      b.pon(pint, G.caja(0.14, 0.045, 0.26, 0.02), 0, 0.05, 0);
      b.pon(pint, G.caja(0.12, 0.05, 0.13, 0.025), 0, 0.09, -0.02);
      b.pon(M("vidrio", "#bfe0f0", { transp: 0.7 }), G.caja(0.122, 0.035, 0.132, 0.015), 0, 0.093, -0.02);
      for (const s of [-1, 1]) for (const z of [-0.08, 0.08]) rueda(b, s * 0.07, 0.033, z, 0.033, 0.025, { aro: "#f2c230", aroTipo: "plastico" });
      for (const s of [-1, 1]) b.pon(M("plastico", "#fff7c0", { emisivo: 0.3 }), G.cil(0.009, 0.009, 0.004, 10), s * 0.045, 0.055, 0.13, { rx: PI / 2 });
    } else if (t === "madera") {
      const mad = M("madera_pulida", c);
      b.pon(mad, G.caja(0.11, 0.05, 0.22, 0.012), 0, 0.045, 0);
      b.pon(mad, G.cil(0.045, 0.045, 0.11, 16), 0, 0.07, -0.02, { rz: PI / 2 });
      b.pon(M("madera", "#d9b07a"), G.esf(0.022, 12, 10), 0, 0.11, -0.02);
      for (const s of [-1, 1]) for (const z of [-0.075, 0.075]) b.pon(M("madera", "#3a2a1a"), G.cil(0.03, 0.03, 0.018, 16), s * 0.064, 0.03, z, { rz: PI / 2 });
    } else if (t === "volquete") {
      b.pon(c2, G.caja(0.16, 0.035, 0.36, 0.01), 0, 0.055, 0);
      b.pon(pint, G.caja(0.16, 0.1, 0.1, 0.02), 0, 0.12, 0.12);
      b.pon(M("vidrio", "#bfe0f0", { transp: 0.7 }), G.caja(0.14, 0.045, 0.004), 0, 0.14, 0.171);
      b.pon(M("plastico", "#f2c230", { r: 0.35 }), G.caja(0.17, 0.08, 0.2, 0.01), 0, 0.12, -0.07, { rx: 0.3 });
      for (const s of [-1, 1]) for (const z of [-0.12, 0.0, 0.12]) rueda(b, s * 0.085, 0.037, z, 0.037, 0.03, { aro: "#c9ccd1", aroTipo: "plastico" });
    } else if (t === "tren") {
      // locomotora y dos vagones sobre un tramo de vía de madera
      const via = M("madera", "#c49462");
      for (const s of [-1, 1]) b.pon(via, G.caja(0.012, 0.012, 1.0), s * 0.03, 0.006, 0);
      const carro = (z, cuerpo) => {
        b.pon(M("madera_pulida", "#2a2a2a"), G.caja(0.07, 0.016, 0.13, 0.005), 0, 0.025, z);
        for (const s of [-1, 1]) for (const dz of [-0.04, 0.04]) b.pon(M("plastico", "#c8282c"), G.cil(0.018, 0.018, 0.01, 12), s * 0.04, 0.03, z + dz, { rz: PI / 2 });
        cuerpo();
      };
      carro(0.3, () => {
        b.pon(M("madera_pulida", "#2b6cd9"), G.cil(0.032, 0.032, 0.09, 16), 0, 0.068, 0.32, { rx: PI / 2 });
        b.pon(M("madera_pulida", "#d9342b"), G.caja(0.07, 0.08, 0.05, 0.008), 0, 0.075, 0.25);
        b.pon(M("madera_pulida", "#f2c230"), G.cil(0.012, 0.016, 0.04, 10), 0, 0.12, 0.34);
      });
      carro(0.12, () => b.pon(M("madera_pulida", "#3fa04a"), G.caja(0.07, 0.05, 0.12, 0.008), 0, 0.058, 0.12));
      carro(-0.06, () => { b.pon(M("madera_pulida", "#f2c230"), G.caja(0.07, 0.03, 0.12, 0.008), 0, 0.048, -0.06); for (let i = 0; i < 3; i++) b.pon(M("madera_pulida", ARCOIRIS[i * 2]), G.caja(0.025, 0.025, 0.025), -0.02 + i * 0.02, 0.075, -0.06 + (i - 1) * 0.03); });
    }
    b.agarre = { pos: [0, 0.08, 0], eje: [1, 0, 0] };
  },

  jug_bloques(b, p, R) {
    const t = p.tipo || "pila", a = p.lado ?? 0.05;
    if (t === "pila" || t === "letras") {
      const pos = [[0, 0, 0], [a * 1.05, 0, 0.01], [-a * 1.1, 0, 0.02], [a * 0.5, 1, 0.0], [-a * 0.55, 1, 0.01], [0, 2, 0], [a * 2.6, 0, a * 1.2], [-a * 2.3, 0, a * 0.9]];
      pos.forEach(([x, n, z], i) => {
        const ry = (R() - 0.5) * 0.4, col = ARCOIRIS[i % ARCOIRIS.length];
        if (t === "pila") b.pon(M("madera_pulida", i % 3 === 0 ? "#e2c290" : col), G.caja(a, a, a, a * 0.06), x, a / 2 + n * a, z, { ry });
        else {
          b.pon(M("madera_pulida", "#efe2c2"), G.caja(a, a, a, a * 0.06), x, a / 2 + n * a, z, { ry });
          b.en(x, a / 2 + n * a, z, { ry }, () => {
            const forma = i % 3;
            const m = M("pintura", col);
            if (forma === 0) b.pon(m, G.cil(a * 0.3, a * 0.3, 0.002, 16), 0, 0, a / 2, { rx: PI / 2 });
            else if (forma === 1) b.pon(m, G.extru([[-a * 0.3, -a * 0.25], [a * 0.3, -a * 0.25], [0, a * 0.3]], 0.002), 0, 0, a / 2);
            else b.pon(m, G.caja(a * 0.5, a * 0.5, 0.002), 0, 0, a / 2);
            b.pon(M("pintura", ARCOIRIS[(i + 3) % 8]), G.cil(a * 0.28, a * 0.28, 0.002, 4), 0, a / 2, 0);
            b.pon(M("pintura", ARCOIRIS[(i + 5) % 8]), G.caja(0.002, a * 0.5, a * 0.5), a / 2, 0, 0);
          });
        }
      });
    } else if (t === "encajables") {
      // ladrillos con botones, torre y piezas sueltas
      const ladrillo = (x, y, z, col, ry = 0, n = 4) => b.en(x, y, z, { ry }, () => {
        const w = 0.016 * n, m = M("plastico", col, { r: 0.25 });
        b.pon(m, G.caja(w, 0.019, 0.032), 0, 0.0095, 0);
        for (let i = 0; i < n / 2; i++) for (const s of [-1, 1]) b.pon(m, G.cil(0.0048, 0.0048, 0.004, 10), -w / 2 + 0.008 + i * 0.016 * 2 + 0.008, 0.021, s * 0.008);
      });
      for (let i = 0; i < 6; i++) ladrillo(((i % 2) - 0.5) * 0.016, i * 0.019, 0, ARCOIRIS[i % 6], 0);
      ladrillo(0.09, 0, 0.03, "#2b6cd9", 0.6);
      ladrillo(-0.08, 0, 0.05, "#f2c230", -0.4, 2);
      ladrillo(0.04, 0, 0.09, "#3fa04a", 1.2);
    } else if (t === "arco") {
      const m = M("madera_pulida", "#e2c290");
      for (const s of [-1, 1]) b.pon(M("madera_pulida", "#d9342b"), G.caja(0.04, 0.12, 0.04), s * 0.07, 0.06, 0);
      b.pon(m, G.extru([[-0.11, 0], [-0.05, 0], [-0.05, 0.02], [-0.03, 0.038], [0, 0.045], [0.03, 0.038], [0.05, 0.02], [0.05, 0], [0.11, 0], [0.11, 0.06], [-0.11, 0.06]], 0.04), 0, 0.12, 0);
      b.pon(M("madera_pulida", "#2b6cd9"), G.cil(0.02, 0.02, 0.1, 16), 0, 0.23, 0);
      b.pon(M("madera_pulida", "#3fa04a"), G.extru([[-0.035, 0], [0.035, 0], [0, 0.06]], 0.04), 0, 0.28, 0);
    }
  },

  jug_rompecabezas(b, p, R) {
    const a = 0.06, n = 3, e = 0.004, cols = ["#3f7fbf", "#5fa043", "#f2c230", "#e26a3a", "#6a4fb3", "#2fa1a1", "#d94a8a", "#c8282c", "#8a5a35"];
    const bordeH = [], bordeV = [];
    for (let i = 0; i < n * n; i++) { bordeH.push(R() < 0.5 ? 1 : -1); bordeV.push(R() < 0.5 ? 1 : -1); }
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) {
      const i = f * n + c;
      if (p.sueltas && i % 3 === 2) continue;
      const arriba = f === n - 1 ? 0 : bordeH[i], abajo = f === 0 ? 0 : -bordeH[i - n], der = c === n - 1 ? 0 : bordeV[i], izq = c === 0 ? 0 : -bordeV[i - 1];
      b.pon(M("papel", cols[i]), G.extru(contornoPieza(a, [arriba, der, abajo, izq]), e, 0, null, 2), (c - 1) * a, e / 2, -(f - 1) * a, { rx: -PI / 2 });
    }
    if (p.sueltas) for (let k = 0; k < 3; k++) b.pon(M("papel", cols[k * 3 + 2]), G.extru(contornoPieza(a, [1, -1, 1, -1]), e, 0, null, 2), 0.14 + k * 0.03, e / 2, 0.04 - k * 0.07, { rx: -PI / 2, rz: k * 0.8 });
  },

  jug_trompo(b, p, R) {
    const t = p.tipo || "trompo";
    if (t === "trompo") {
      const m = M("madera_pulida", p.color || "#c8282c");
      b.pon(M("cromo", "#cfd3d7"), G.cono(0.004, 0.015, 8), 0, 0.0075, 0, { rx: PI });
      b.pon(m, G.torno([[0.005, 0.012], [0.025, 0.03], [0.034, 0.05], [0.03, 0.062], [0.012, 0.068], [0.008, 0.085], [0, 0.088]], 20), 0, 0, 0);
      for (const [yy, col] of [[0.04, "#f2c230"], [0.052, "#2b6cd9"]]) b.pon(M("pintura", col), G.cil(0.0335, 0.0335 - 0.004, 0.006, 20), 0, yy, 0);
      b.pon(M("tela", "#e8e0c8"), G.tubo([[0.034, 0.045, 0], [0.06, 0.02, 0.03], [0.09, 0.004, 0.0], [0.13, 0.004, -0.04], [0.18, 0.004, 0.0]], 0.0015, 24, 3), 0, 0, 0);
      b.agarre = { pos: [0, 0.06, 0], eje: [0, 1, 0] };
    } else if (t === "yoyo") {
      const m = M("plastico", p.color || "#2b6cd9", { r: 0.25 });
      for (const s of [-1, 1]) b.pon(m, G.torno([[0, 0], [0.028, 0], [0.03, 0.006], [0.026, 0.014], [0.006, 0.016], [0, 0.016]], 24), s * 0.002, 0.03, 0, { rz: -s * PI / 2 });
      b.pon(M("tela", "#f4f1e8"), G.tubo([[0, 0.03, 0], [0.0, 0.08, 0.0], [0.01, 0.15, 0], [0.0, 0.2, 0]], 0.001, 12, 3), 0, 0, 0);
      b.pon(M("tela", "#f4f1e8"), G.toro(0.006, 0.0015, 4, 10), 0, 0.205, 0);
      b.agarre = { pos: [0, 0.205, 0], eje: [0, 1, 0] };
    } else {
      // perinola de seis caras
      const m = M("madera_pulida", p.color || "#e2c290");
      b.pon(m, G.cil(0.02, 0.02, 0.025, 6), 0, 0.03, 0);
      b.pon(m, G.cono(0.02, 0.02, 6), 0, 0.0075, 0, { rx: PI });
      b.pon(m, G.cil(0.004, 0.004, 0.03, 8), 0, 0.055, 0);
      for (let i = 0; i < 6; i++) b.pon(M("pintura", ARCOIRIS[i]), G.caja(0.017, 0.016, 0.001), Math.sin((i / 6) * TAU + PI / 6) * 0.0174, 0.03, Math.cos((i / 6) * TAU + PI / 6) * 0.0174, { ry: (i / 6) * TAU + PI / 6 });
      b.agarre = { pos: [0, 0.06, 0], eje: [0, 1, 0] };
    }
  },

  jug_caballito(b, p, R) {
    const mad = M("madera_pulida", p.color || "#e8dcc4"), ac = M("pintura", p.color2 || "#c8282c"), crin = M("tela", "#6b4426");
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const z = -0.45 + (0.9 * i) / 10; pts.push([s * 0.13, 0.02 + z * z * 0.45, z]); }
      b.pon(ac, G.tubo(pts, 0.018, 24, 6), 0, 0, 0);
      for (const z of [-0.22, 0.22]) b.pon(mad, G.barra([s * 0.13, 0.04, z], [s * 0.05, 0.32, z * 0.7], 0.018, 8), 0, 0, 0);
    }
    bola(b, mad, 0.1, 0, 0.38, 0, [0.8, 0.85, 1.9]);
    b.pon(mad, G.cil(0.05, 0.065, 0.24, 12), 0, 0.5, 0.17, { rx: 0.45 });
    bola(b, mad, 0.07, 0, 0.62, 0.25, [0.75, 0.85, 1.5], { rx: 0.5 });
    for (const s of [-1, 1]) {
      b.pon(mad, G.cono(0.018, 0.05, 8), s * 0.03, 0.7, 0.2, { rx: -0.2 });
      bola(b, M("plastico", "#111"), 0.01, s * 0.05, 0.64, 0.27);
      b.pon(M("madera", "#3a2a1a"), G.cil(0.01, 0.01, 0.06, 8), s * 0.065, 0.58, 0.2, { rz: PI / 2 });
    }
    for (let i = 0; i < 7; i++) b.pon(crin, G.caja(0.02, 0.07, 0.03), 0, 0.68 - i * 0.035, 0.18 - i * 0.04, { rx: 0.45 });
    b.pon(crin, G.tubo([[0, 0.4, -0.18], [0, 0.32, -0.28], [0, 0.18, -0.3]], 0.025, 10, 6), 0, 0, 0);
    b.pon(ac, G.caja(0.17, 0.03, 0.18, 0.01), 0, 0.47, -0.02);
  },

  jug_papel(b, p, R) {
    const t = p.tipo || "barco", pap = M("papel", p.color || "#f4f1e8", { doble: true });
    if (t === "barco") {
      b.pon(pap, G.extru([[-0.07, 0.035], [0.07, 0.035], [0.045, 0], [-0.045, 0]], 0.05, 0), 0, 0, 0, { ry: PI / 2 });
      for (const s of [-1, 1]) b.pon(pap, G.extru([[-0.045, 0.035], [0.045, 0.035], [0, 0.095]], 0.002, 0), s * 0.008, 0, 0, { ry: PI / 2, rx: 0, rz: 0, s: [1, 1, 1] });
      b.agarre = { pos: [0, 0.09, 0], eje: [0, 1, 0] };
    } else if (t === "avion") {
      for (const s of [-1, 1]) b.pon(pap, G.extru([[0, 0.14], [s * 0.065, -0.1], [s * 0.012, -0.1]], 0.0015), 0, 0.03, 0, { rx: -PI / 2, rz: 0, ry: 0, s: [1, 1, 1] });
      b.pon(pap, G.extru([[0.14, 0.03], [-0.1, 0.03], [-0.1, 0.0]], 0.002), 0, 0, 0, { ry: PI / 2 });
      b.agarre = { pos: [0, 0.015, 0], eje: [0, 0, 1] };
    } else if (t === "velero") {
      const casco = M("madera_pulida", p.color || "#2b6cd9");
      b.pon(casco, G.extru([[-0.04, -0.1], [0.04, -0.1], [0.045, 0.05], [0, 0.12], [-0.045, 0.05]], 0.035, 0.006), 0, 0.0175, 0, { rx: -PI / 2 });
      b.pon(M("madera", "#d9b07a"), G.cil(0.004, 0.004, 0.22, 8), 0, 0.14, 0.0);
      b.pon(M("tela", "#f4f1e8", { doble: true }), G.extru([[0, 0.04], [0, 0.24], [-0.1, 0.05]], 0.002), 0, 0, 0.0, { ry: PI / 2 });
      b.pon(M("tela", "#d9342b", { doble: true }), G.extru([[0, 0.24], [0, 0.21], [0.03, 0.225]], 0.002), 0, 0, 0, { ry: PI / 2 });
      b.agarre = { pos: [0, 0.1, 0], eje: [0, 1, 0] };
    } else if (t === "molinete") {
      b.pon(M("madera", "#e2c290"), G.cil(0.004, 0.004, 0.3, 6), 0, 0.15, 0);
      b.en(0, 0.3, 0.008, null, () => {
        for (let i = 0; i < 4; i++) b.pon(M("plastico", ARCOIRIS[i * 2], { doble: true, r: 0.4 }), G.extru([[0, 0], [0.07, 0.0], [0.0, 0.07]], 0.001), 0, 0, 0, { rz: (i * PI) / 2, rx: 0.25 });
        b.pon(M("plastico", "#f2c230"), G.esf(0.008, 10, 8), 0, 0, 0.004);
      });
      b.agarre = { pos: [0, 0.08, 0], eje: [0, 1, 0] };
    }
  },

  jug_globo(b, p, R) {
    const t = p.tipo || "uno";
    const globo = (x, y, z, col, r = 0.12) => {
      const m = M("plastico", col, { r: 0.18 });
      b.pon(m, G.torno([[0, 0], [r * 0.25, r * 0.15], [r * 0.75, r * 0.6], [r, r * 1.2], [r * 0.85, r * 1.8], [r * 0.4, r * 2.1], [0, r * 2.15]], 20), x, y, z);
      b.pon(m, G.cono(r * 0.1, r * 0.12, 8), x, y - r * 0.02, z, { rx: PI });
    };
    if (t === "uno") {
      globo(0, 0.9, 0, p.color || "#d9342b");
      b.pon(M("tela", "#f4f1e8"), G.tubo([[0, 0.88, 0], [0.03, 0.6, 0.01], [-0.02, 0.3, 0], [0, 0.0, 0]], 0.0012, 24, 3), 0, 0, 0);
      b.agarre = { pos: [0, 0.02, 0], eje: [0, 1, 0] };
    } else if (t === "ramo") {
      const pos = [[0, 1.15, 0], [-0.2, 1.02, 0.05], [0.2, 1.0, -0.04], [-0.1, 0.88, 0.17], [0.12, 0.92, 0.16], [0.02, 0.95, -0.18]];
      pos.forEach(([x, y, z], i) => {
        globo(x, y, z, ARCOIRIS[(i * 3) % 8], 0.11);
        b.pon(M("tela", "#f4f1e8"), G.tubo([[x, y, z], [x * 0.5, y * 0.5, z * 0.5], [0, 0, 0]], 0.0012, 10, 3), 0, 0, 0);
      });
      b.agarre = { pos: [0, 0.02, 0], eje: [0, 1, 0] };
    } else {
      const pts = [];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * TAU;
        pts.push([+(0.016 * 16 * Math.sin(a) ** 3 * 0.5).toFixed(4), +(0.016 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.5).toFixed(4)]);
      }
      b.pon(M("plastico", p.color || "#d9342b", { r: 0.15 }), G.extru(pts, 0.03, 0.025, null, 2), 0, 0.95, 0);
      b.pon(M("tela", "#f4f1e8"), G.tubo([[0, 0.8, 0], [0.03, 0.5, 0.01], [-0.02, 0.25, 0], [0, 0.0, 0]], 0.0012, 24, 3), 0, 0, 0);
      b.agarre = { pos: [0, 0.02, 0], eje: [0, 1, 0] };
    }
  },

  jug_sonido(b, p, R) {
    const t = p.tipo || "tambor";
    if (t === "tambor") {
      const c = M("plastico", p.color || "#d9342b", { r: 0.3 }), aro = M("plastico", "#f2c230", { r: 0.3 });
      b.pon(c, G.cil(0.1, 0.1, 0.11, 24, true), 0, 0.065, 0);
      b.pon(M("papel", "#f4f1e8"), G.cil(0.1, 0.1, 0.112, 24), 0, 0.065, 0, { s: [0.995, 1, 0.995] });
      for (const yy of [0.012, 0.118]) b.pon(aro, G.toro(0.101, 0.008, 6, 28), 0, yy, 0, { rx: PI / 2 });
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * TAU, a1 = ((i + 0.5) / 8) * TAU, a2 = ((i + 1) / 8) * TAU;
        b.pon(M("tela", "#f4f1e8"), G.barra([Math.cos(a0) * 0.102, 0.018, Math.sin(a0) * 0.102], [Math.cos(a1) * 0.102, 0.112, Math.sin(a1) * 0.102], 0.0015, 3), 0, 0, 0);
        b.pon(M("tela", "#f4f1e8"), G.barra([Math.cos(a1) * 0.102, 0.112, Math.sin(a1) * 0.102], [Math.cos(a2) * 0.102, 0.018, Math.sin(a2) * 0.102], 0.0015, 3), 0, 0, 0);
      }
      for (const s of [-1, 1]) {
        b.pon(M("madera", "#e2c290"), G.cil(0.004, 0.004, 0.2, 6), s * 0.05, 0.128, 0.05, { rz: PI / 2, ry: s * 0.4 });
        b.pon(M("madera", "#e2c290"), G.esf(0.009, 8, 6), s * 0.05 - 0.09 * Math.cos(0.4), 0.128, 0.05 + s * 0.09 * Math.sin(0.4) * -1);
      }
    } else {
      // metalófono arcoíris con baquetas
      const mad = M("madera_pulida", "#e2c290");
      for (const s of [-1, 1]) b.pon(mad, G.caja(0.3, 0.025, 0.02), 0, 0.02, s * 0.06, { ry: s * 0.12 });
      for (let i = 0; i < 8; i++) {
        const L = 0.17 - i * 0.012, x = -0.13 + i * 0.037;
        b.pon(M("metal", ARCOIRIS[i], { r: 0.35, m: 0.6 }), G.caja(0.03, 0.008, L, 0.002), x, 0.037, 0);
        for (const s of [-1, 1]) b.pon(M("cromo", "#ddd"), G.cil(0.003, 0.003, 0.004, 6), x, 0.043, s * (L / 2 - 0.012));
      }
      for (const s of [-1, 1]) {
        b.pon(M("madera", "#e2c290"), G.cil(0.004, 0.004, 0.18, 6), s * 0.05, 0.006, 0.13, { rz: PI / 2, ry: s * 0.3 });
        b.pon(M("plastico", s > 0 ? "#d9342b" : "#2b6cd9"), G.esf(0.012, 10, 8), s * 0.05 + 0.085, 0.012, 0.13 - s * 0.027);
      }
    }
  },

  jug_bebe(b, p, R) {
    const t = p.tipo || "aros";
    if (t === "aros") {
      const m = M("plastico", "#f2c230", { r: 0.3 });
      b.pon(M("plastico", "#d9342b", { r: 0.3 }), G.cil(0.08, 0.085, 0.025, 24), 0, 0.0125, 0);
      b.pon(m, G.cil(0.012, 0.014, 0.2, 12), 0, 0.12, 0);
      for (let i = 0; i < 5; i++) { const r = 0.07 - i * 0.009; b.pon(M("plastico", ARCOIRIS[(i + 1) % 8], { r: 0.3 }), G.toro(r - 0.018, 0.018, 10, 24), 0, 0.04 + i * 0.034, 0, { rx: PI / 2, s: [1, 1, 0.9] }); }
      b.pon(M("plastico", "#d94a8a", { r: 0.3 }), G.esf(0.025, 14, 10), 0, 0.22, 0);
    } else if (t === "encaje") {
      const caja = M("plastico", "#2b6cd9", { r: 0.35 }), hueco = M("mate", "#123a7a");
      b.pon(caja, G.caja(0.2, 0.15, 0.2, 0.012), 0, 0.075, 0);
      b.pon(hueco, G.cil(0.025, 0.025, 0.002, 18), -0.045, 0.151, -0.045);
      b.pon(hueco, G.caja(0.045, 0.002, 0.045), 0.045, 0.151, -0.045);
      b.pon(hueco, G.extru([[-0.025, -0.02], [0.025, -0.02], [0, 0.025]], 0.002), -0.045, 0.151, 0.045, { rx: -PI / 2 });
      const est = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + PI / 2, r = i % 2 ? 0.011 : 0.026; est.push([+(Math.cos(a) * r).toFixed(4), +(Math.sin(a) * r).toFixed(4)]); }
      b.pon(hueco, G.extru(est, 0.002), 0.045, 0.151, 0.045, { rx: -PI / 2 });
      b.pon(M("plastico", "#d9342b"), G.cil(0.024, 0.024, 0.04, 18), 0.15, 0.02, 0.06);
      b.pon(M("plastico", "#f2c230"), G.caja(0.04, 0.04, 0.04, 0.004), -0.15, 0.02, 0.08, { ry: 0.4 });
      b.pon(M("plastico", "#3fa04a"), G.extru(est, 0.03), 0.12, 0.015, 0.15, { rx: -PI / 2, rz: 0.3 });
      b.pon(M("plastico", "#6a4fb3"), G.extru([[-0.024, -0.02], [0.024, -0.02], [0, 0.024]], 0.035), -0.1, 0.0175, 0.16, { rx: -PI / 2 });
    } else if (t === "patito") {
      const am = M("plastico", p.color || "#f6cb1d", { r: 0.25 });
      bola(b, am, 0.05, 0, 0.042, 0, [1, 0.8, 1.25]);
      bola(b, am, 0.032, 0, 0.1, 0.03);
      b.pon(am, G.cono(0.02, 0.04, 10), 0, 0.06, -0.065, { rx: -2.2 });
      bola(b, M("plastico", "#f28c1d", { r: 0.3 }), 0.016, 0, 0.095, 0.063, [1.2, 0.45, 1.3]);
      for (const s of [-1, 1]) { bola(b, M("plastico", "#111"), 0.006, s * 0.016, 0.112, 0.055); bola(b, am, 0.025, s * 0.04, 0.05, -0.005, [0.5, 0.8, 1.1], { rz: s * 0.2 }); }
      b.agarre = { pos: [0, 0.05, 0], eje: [1, 0, 0] };
    } else if (t === "robot") {
      const gris = M("metal", p.color || "#9fb4c8", { r: 0.35, m: 0.5 }), az = M("pantalla", "#6fd6ff", { emisivo: 0.8 }), roj = M("plastico", "#d9342b");
      b.pon(gris, G.caja(0.12, 0.13, 0.08, 0.015), 0, 0.12, 0);
      b.pon(gris, G.caja(0.1, 0.08, 0.08, 0.02), 0, 0.235, 0);
      for (const s of [-1, 1]) {
        b.pon(az, G.cil(0.013, 0.013, 0.004, 14), s * 0.024, 0.24, 0.041, { rx: PI / 2 });
        b.pon(gris, G.cil(0.012, 0.012, 0.09, 8), s * 0.075, 0.12, 0.0, { rz: s * 0.25 });
        b.pon(roj, G.toro(0.014, 0.005, 4, 10, PI * 1.4), s * 0.087, 0.07, 0.0, { rx: PI / 2 });
        b.pon(gris, G.caja(0.035, 0.05, 0.05, 0.008), s * 0.03, 0.03, 0);
        b.pon(M("goma", "#222"), G.caja(0.04, 0.012, 0.065, 0.004), s * 0.03, 0.006, 0.005);
      }
      b.pon(M("pantalla", "#6fd6ff", { emisivo: 0.5 }), G.caja(0.06, 0.04, 0.003), 0, 0.13, 0.041);
      b.pon(M("mate", "#333"), G.caja(0.03, 0.006, 0.003), 0, 0.215, 0.041);
      b.pon(gris, G.cil(0.003, 0.003, 0.04, 6), 0, 0.29, 0);
      bola(b, roj, 0.01, 0, 0.312, 0);
      b.agarre = { pos: [0, 0.12, 0], eje: [1, 0, 0] };
    } else if (t === "balde") {
      const m = M("plastico", p.color || "#2fa1d9", { r: 0.35 });
      b.pon(m, G.torno([[0, 0], [0.07, 0], [0.09, 0.14], [0.084, 0.142], [0.064, 0.006], [0, 0.006]], 20), 0, 0, 0);
      b.pon(M("plastico", "#f2c230"), G.toro(0.09, 0.004, 4, 20, PI), 0, 0.14, 0, { rx: 0 });
      b.pon(M("comida", "#e2cc98"), G.bulto(0.06, 3, 0.25, 1), 0, 0.12, 0, { s: [1, 0.4, 1] });
      b.pon(M("plastico", "#d9342b"), G.cil(0.007, 0.007, 0.14, 6), 0.15, 0.007, 0.04, { rz: PI / 2 });
      b.pon(M("plastico", "#d9342b"), G.caja(0.06, 0.006, 0.05, 0.004), 0.06, 0.007, 0.04);
      b.agarre = { pos: [0, 0.23, 0], eje: [1, 0, 0] };
    }
  },

  jug_tablero(b, p, R) {
    const t = p.tipo || "ajedrez", L = 0.4, c1 = p.color || "#ede0c4", c2 = p.color2 || "#6b4426";
    const casilla = L / 8;
    if (t === "ludo") {
      b.pon(M("madera", "#f4f1e8"), G.caja(L, 0.012, L), 0, 0.006, 0);
      const cs = ["#d9342b", "#2fa14a", "#f2c230", "#2b6cd9"];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sz], i) => {
        b.pon(M("pintura", cs[i]), G.caja(L * 0.38, 0.002, L * 0.38), sx * L * 0.31, 0.013, sz * L * 0.31);
        b.pon(M("pintura", "#f4f1e8"), G.caja(L * 0.24, 0.0025, L * 0.24), sx * L * 0.31, 0.013, sz * L * 0.31);
        for (let k = 0; k < 4; k++) b.pon(M("plastico", cs[i]), G.torno([[0, 0], [0.009, 0], [0.006, 0.012], [0.004, 0.016], [0.006, 0.022], [0, 0.026]], 10), sx * L * 0.31 + ((k % 2) - 0.5) * 0.04, 0.015, sz * L * 0.31 + (Math.floor(k / 2) - 0.5) * 0.04);
        b.pon(M("pintura", cs[i]), G.caja(L * 0.38, 0.002, L * 0.06), sx * L * 0.19 * 0, 0.013, 0, { ry: (i * PI) / 2, s: 1 }) ;
      });
      b.pon(M("pintura", "#333"), G.caja(L * 0.24, 0.0022, L * 0.24), 0, 0.013, 0, { ry: PI / 4, s: [0.7, 1, 0.7] });
      return;
    }
    b.pon(M("madera_pulida", c2), G.caja(L + 0.04, 0.02, L + 0.04, 0.005), 0, 0.01, 0);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) b.pon(M("madera_pulida", c1), G.caja(casilla, 0.002, casilla), (i - 3.5) * casilla, 0.021, (j - 3.5) * casilla);
    const y0 = 0.021;
    if (t === "ajedrez") {
      const bla = M("madera_pulida", "#f2ead8"), neg = M("madera_pulida", "#2a1a12"), k = 0.009;
      const fila = ["torre", "caballo", "alfil", "dama", "rey", "alfil", "caballo", "torre"];
      for (const [mat, zf, zp] of [[bla, 0, 1], [neg, 7, 6]]) {
        for (let i = 0; i < 8; i++) {
          const x = (i - 3.5) * casilla;
          b.pon(mat, G.torno(AJEDREZ.peon.map(([r, y]) => [r * k * 0.95, y * k]), 10), x, y0, (zp - 3.5) * casilla);
          const tipo = fila[i], z = (zf - 3.5) * casilla;
          if (tipo === "caballo") {
            b.pon(mat, G.torno([[1.15 * k, 0], [1.15 * k, 0.35 * k], [0.85 * k, 0.6 * k], [0.7 * k, 1.4 * k], [0, 1.5 * k]], 10), x, y0, z);
            b.pon(mat, G.caja(0.9 * k, 2.4 * k, 1.4 * k, 0.3 * k), x, y0 + 2.4 * k, z, { rx: zf ? 0.3 : -0.3 });
            b.pon(mat, G.caja(0.85 * k, 1.0 * k, 1.9 * k, 0.3 * k), x, y0 + 3.2 * k, z + (zf ? -0.6 : 0.6) * k);
          } else b.pon(mat, G.torno(AJEDREZ[tipo].map(([r, y]) => [r * k, y * k]), 10), x, y0, z);
          if (tipo === "rey") { b.pon(mat, G.caja(0.25 * k, 1.1 * k, 0.25 * k), x, y0 + 5.1 * k, z); b.pon(mat, G.caja(0.8 * k, 0.25 * k, 0.25 * k), x, y0 + 5.2 * k, z); }
        }
      }
    } else if (t === "damas") {
      const bla = M("plastico", "#efe6d0", { r: 0.35 }), roj = M("plastico", "#b52f26", { r: 0.35 });
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        if ((i + j) % 2 === 0) continue;
        if (j < 3 || j > 4) b.pon(j < 3 ? bla : roj, G.cil(casilla * 0.38, casilla * 0.38, 0.008, 16), (i - 3.5) * casilla, y0 + 0.004, (j - 3.5) * casilla);
      }
    }
    b.superficie = { y: 0.022, ancho: L, fondo: L };
  },

  jug_azar(b, p, R) {
    const t = p.tipo || "dado";
    const dado = (x, y, z, ry, a = 0.022) => b.en(x, y + a / 2, z, { ry }, () => {
      b.pon(M("plastico", p.color || "#f4f2ec", { r: 0.25 }), G.caja(a, a, a, a * 0.15), 0, 0, 0);
      const punto = M("mate", p.color2 || "#151515"), d = a * 0.26, f = a / 2 + 0.0002;
      const caras = [[[0, 0]], [[-d, -d], [d, d]], [[-d, -d], [0, 0], [d, d]], [[-d, -d], [d, -d], [-d, d], [d, d]], [[-d, -d], [d, -d], [0, 0], [-d, d], [d, d]], [[-d, -d], [-d, 0], [-d, d], [d, -d], [d, 0], [d, d]]];
      const g = G.cil(a * 0.085, a * 0.085, 0.0006, 8);
      caras[0].forEach(([u, v]) => b.pon(punto, g, u, f, v));
      caras[5].forEach(([u, v]) => b.pon(punto, g, u, -f, v));
      caras[1].forEach(([u, v]) => b.pon(punto, g, u, v, f, { rx: PI / 2 }));
      caras[4].forEach(([u, v]) => b.pon(punto, g, u, v, -f, { rx: PI / 2 }));
      caras[2].forEach(([u, v]) => b.pon(punto, g, f, u, v, { rz: PI / 2 }));
      caras[3].forEach(([u, v]) => b.pon(punto, g, -f, u, v, { rz: PI / 2 }));
    });
    if (t === "dado") { dado(0, 0, 0, 0.3, p.lado ?? 0.022); b.agarre = { pos: [0, 0.011, 0], eje: [0, 1, 0] }; }
    else if (t === "dados") { dado(-0.016, 0, 0, 0.3); dado(0.018, 0, 0.012, -0.5); }
    else if (t === "naipes") {
      const carta = (x, z, ry, i) => {
        b.pon(M("papel", "#f7f5ef"), G.caja(0.063, 0.0006, 0.088, 0.0003), x, 0.0003 + i * 0.0007, z, { ry });
        b.en(x, 0.0007 + i * 0.0007, z, { ry }, () => {
          const m = M("mate", i % 2 ? "#c8282c" : "#151515");
          b.pon(m, G.caja(0.012, 0.0004, 0.012), 0, 0, 0, { ry: PI / 4 });
          for (const s of [-1, 1]) b.pon(m, G.caja(0.005, 0.0004, 0.005), s * 0.022, 0, s * 0.034, { ry: PI / 4 });
        });
      };
      for (let i = 0; i < 5; i++) carta(-0.03 + i * 0.018, 0.0, -0.5 + i * 0.25, i);
      b.pon(M("papel", "#2b4f8a"), G.caja(0.065, 0.02, 0.09, 0.002), 0.13, 0.01, -0.02, { ry: 0.2 });
    } else if (t === "canicas") {
      const pos = [[0, 0], [0.03, 0.01], [-0.025, 0.02], [0.012, -0.03], [-0.04, -0.015], [0.05, -0.02], [0.02, 0.045]];
      pos.forEach(([x, z], i) => b.pon(M("ceramica", ARCOIRIS[i]), G.esf(0.008, 12, 8), x, 0.008, z));
      b.pon(M("ceramica", "#3fa0d9"), G.esf(0.013, 14, 10), -0.06, 0.013, 0.04);
      b.pon(M("tela", "#7a4f2e"), G.torno([[0, 0], [0.02, 0.003], [0.026, 0.02], [0.013, 0.036], [0.01, 0.04], [0.015, 0.046], [0, 0.045]], 14), 0.09, 0, 0.04);
    }
  },

  jug_parque(b, p, R) {
    const t = p.tipo, mt = M("pintura", p.color || "#2b6cd9"), am = M("pintura", p.color2 || "#f2c230"), roj = M("pintura", "#d9342b"), cad = M("metal", "#9aa0a6");
    if (t === "columpio") {
      const W = 2.4, H = 2.1;
      for (const s of [-1, 1]) for (const dz of [-1, 1]) b.pon(mt, G.barra([s * W / 2, H, 0], [s * (W / 2 + 0.15), 0, dz * 0.75], 0.04, 10), 0, 0, 0);
      b.pon(mt, G.cil(0.045, 0.045, W + 0.1, 12), 0, H, 0, { rz: PI / 2 });
      for (const x of [-0.55, 0.55]) {
        for (const s of [-1, 1]) b.pon(cad, G.barra([x + s * 0.2, H, 0], [x + s * 0.2, 0.45, 0], 0.006, 4), 0, 0, 0);
        b.pon(x < 0 ? roj : am, G.caja(0.46, 0.03, 0.18, 0.01), x, 0.44, 0);
      }
    } else if (t === "tobogan") {
      const H = 1.5;
      for (const s of [-1, 1]) {
        b.pon(mt, G.barra([s * 0.25, 0, -0.9], [s * 0.25, H + 0.6, -0.55], 0.03, 8), 0, 0, 0);
        b.pon(mt, G.barra([s * 0.25, 0, -0.05], [s * 0.25, H + 0.6, -0.05], 0.03, 8), 0, 0, 0);
        b.pon(mt, G.barra([s * 0.25, H + 0.4, -0.55], [s * 0.25, H + 0.4, -0.05], 0.025, 8), 0, 0, 0);
      }
      for (let i = 1; i < 7; i++) { const k = i / 7; b.pon(am, G.caja(0.5, 0.03, 0.06), 0, H * k, -0.9 + 0.3 * k); }
      b.pon(am, G.caja(0.56, 0.05, 0.55), 0, H, -0.3);
      const L = 2.4, ang = Math.atan2(H - 0.3, L * 0.9);
      b.en(0, H, -0.05, { rx: ang }, () => {
        b.pon(roj, G.caja(0.5, 0.03, L), 0, 0, L / 2);
        for (const s of [-1, 1]) b.pon(roj, G.caja(0.03, 0.15, L), s * 0.25, 0.07, L / 2);
      });
      for (const s of [-1, 1]) b.pon(mt, G.barra([s * 0.25, 0, L * 0.82], [s * 0.25, 0.32, L * 0.82], 0.03, 8), 0, 0, 0);
    } else if (t === "subeybaja") {
      b.pon(mt, G.extru([[-0.25, 0], [0.25, 0], [0.06, 0.45], [-0.06, 0.45]], 0.3, 0.01), 0, 0, 0, { ry: PI / 2 });
      b.en(0, 0.48, 0, { rx: 0.18 }, () => {
        b.pon(am, G.caja(0.3, 0.05, 3.0, 0.01), 0, 0, 0);
        for (const s of [-1, 1]) {
          b.pon(roj, G.caja(0.3, 0.05, 0.35, 0.02), 0, 0.05, s * 1.2);
          b.pon(roj, G.tubo([[-0.12, 0.03, s * 0.95], [-0.12, 0.25, s * 0.95], [0.12, 0.25, s * 0.95], [0.12, 0.03, s * 0.95]], 0.018, 12, 6), 0, 0, 0);
        }
      });
    } else if (t === "carrusel") {
      b.pon(mt, G.cil(1.0, 1.0, 0.08, 32), 0, 0.18, 0);
      b.pon(M("pintura", "#f4f1e8"), G.cil(0.95, 0.95, 0.082, 8), 0, 0.18, 0, { s: [1, 1, 1] }) ;
      for (let i = 0; i < 8; i++) b.pon(i % 2 ? roj : am, G.caja(0.95, 0.083, 0.06), 0, 0.18, 0, { ry: (i * PI) / 4, s: [1, 1, 1] }) ;
      b.pon(cad, G.cil(0.06, 0.06, 0.9, 10), 0, 0.5, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2;
        b.pon(cad, G.tubo([[Math.cos(a) * 0.9, 0.22, Math.sin(a) * 0.9], [Math.cos(a) * 0.85, 0.75, Math.sin(a) * 0.85], [Math.cos(a) * 0.1, 0.85, Math.sin(a) * 0.1]], 0.02, 12, 6), 0, 0, 0);
      }
      b.pon(cad, G.cil(0.1, 0.12, 0.14, 12), 0, 0.07, 0);
    } else if (t === "arenero") {
      const mad = M("madera", "#a57b4f");
      for (const s of [-1, 1]) { b.pon(mad, G.caja(1.6, 0.25, 0.08), 0, 0.125, s * 0.76); b.pon(mad, G.caja(0.08, 0.25, 1.6), s * 0.76, 0.125, 0); }
      b.pon(M("comida", "#e6cf9a"), G.caja(1.44, 0.16, 1.44), 0, 0.08, 0);
      b.pon(M("comida", "#e6cf9a"), G.bulto(0.3, 9, 0.2, 1), 0.3, 0.16, -0.2, { s: [1, 0.35, 1] });
      b.pon(M("plastico", "#d9342b", { r: 0.35 }), G.torno([[0, 0], [0.06, 0], [0.08, 0.12], [0.075, 0.12], [0.055, 0.005], [0, 0.005]], 16), -0.3, 0.16, 0.3);
      b.pon(M("plastico", "#2b6cd9"), G.caja(0.05, 0.005, 0.18, 0.003), 0.0, 0.165, 0.35, { ry: 0.5 });
    } else if (t === "trepar") {
      const H = 1.8, L = 2.4;
      for (const z of [-L / 2, L / 2]) {
        for (const s of [-1, 1]) b.pon(mt, G.cil(0.03, 0.03, H, 8), s * 0.25, H / 2, z);
        for (let i = 1; i < 6; i++) b.pon(am, G.cil(0.018, 0.018, 0.5, 8), 0, (H * i) / 6, z, { rz: PI / 2 });
      }
      for (const s of [-1, 1]) b.pon(mt, G.cil(0.03, 0.03, L, 8), s * 0.25, H, 0, { rx: PI / 2 });
      for (let i = 1; i < 8; i++) b.pon(roj, G.cil(0.018, 0.018, 0.5, 8), 0, H, -L / 2 + (L * i) / 8, { rz: PI / 2 });
    } else if (t === "casita") {
      // casa de muñecas con frente abierto
      const pared = M("pintura", p.color || "#f2e6d0"), techo = M("pintura", p.color2 || "#c8473a"), W = 0.6, D = 0.3, H = 0.6;
      b.pon(pared, G.caja(W, 0.02, D), 0, 0.01, 0);
      b.pon(pared, G.caja(W, 0.015, D), 0, H / 2, 0);
      b.pon(pared, G.caja(W, H, 0.015), 0, H / 2, -D / 2);
      for (const s of [-1, 1]) b.pon(pared, G.caja(0.015, H, D), s * W / 2, H / 2, 0);
      b.pon(pared, G.caja(0.012, H / 2 - 0.02, D), 0.05, H * 0.75, 0);
      for (const s of [-1, 1]) b.pon(techo, G.caja(W * 0.6, 0.015, D + 0.04), s * W * 0.25, H + 0.13, 0, { rz: -s * 0.72 });
      b.pon(pared, G.extru([[-W / 2, 0], [W / 2, 0], [0, 0.26]], 0.012), 0, H, -D / 2);
      b.pon(M("vidrio", "#bfe0f0"), G.caja(0.09, 0.08, 0.004), -0.16, H * 0.75, -D / 2 + 0.008);
      b.pon(M("madera", "#a07050"), G.caja(0.12, 0.05, 0.08), -0.15, 0.045, -0.05);
      b.pon(M("tela", "#5b7fa6"), G.caja(0.14, 0.03, 0.09, 0.008), 0.17, H / 2 + 0.023, -0.05);
      b.pon(M("tela", "#d9534f"), G.caja(0.1, 0.06, 0.05, 0.01), 0.15, 0.05, -0.08);
      b.pon(M("madera", "#a07050"), G.cil(0.04, 0.04, 0.008, 16), -0.15, H / 2 + 0.05, 0);
      b.pon(M("madera", "#a07050"), G.cil(0.006, 0.006, 0.04, 6), -0.15, H / 2 + 0.03, 0);
      b.superficie = null;
    } else if (t === "baul") {
      const mad = M("madera_pulida", p.color || "#2b6cd9");
      b.pon(mad, G.caja(0.6, 0.35, 0.36, 0.015), 0, 0.175, 0);
      b.en(0, 0.35, -0.18, { rx: -1.9 }, () => b.pon(mad, G.caja(0.6, 0.04, 0.36, 0.015), 0, 0.02, 0.18));
      b.pon(M("plastico", "#f2c230"), G.esf(0.08, 16, 12), -0.13, 0.33, 0.02);
      b.pon(M("plastico", "#d9342b"), G.caja(0.12, 0.08, 0.1, 0.02), 0.1, 0.33, 0.04, { rz: 0.3 });
      b.pon(M("pelaje", "#a0703f"), G.esf(0.06, 12, 10), 0.03, 0.37, -0.05);
      for (const s of [-1, 1]) b.pon(M("pelaje", "#a0703f"), G.esf(0.022, 8, 6), 0.03 + s * 0.045, 0.42, -0.05);
      for (const s of [-1, 1]) b.pon(M("pintura", "#f2c230"), G.caja(0.06, 0.04, 0.02, 0.005), s * 0.3, 0.25, 0, { ry: PI / 2 });
    } else if (t === "pinata") {
      const cs = ["#d9342b", "#f2c230", "#2fa14a", "#2b6cd9", "#d94a8a", "#f28c1d", "#6a4fb3"];
      b.pon(M("papel", "#d94a8a"), G.esf(0.18, 16, 12), 0, 0.8, 0);
      const dirs = [[0, 1, 0], [0.95, 0.3, 0], [-0.95, 0.3, 0], [0.6, -0.8, 0], [-0.6, -0.8, 0], [0, 0.3, 0.95], [0, 0.3, -0.95]];
      dirs.forEach((d, i) => {
        const L = 0.32, n = Math.hypot(...d), u = d.map((x) => x / n);
        b.pon(M("papel", cs[i]), G.cono(0.09, L, 12), u[0] * (0.16 + L / 2), 0.8 + u[1] * (0.16 + L / 2), u[2] * (0.16 + L / 2), hacia(u));
        for (let k = 0; k < 3; k++) b.pon(M("papel", cs[(i + k + 1) % 7], { doble: true }), G.caja(0.012, 0.18, 0.002), u[0] * (0.18 + L) + (k - 1) * 0.012, 0.8 + u[1] * (0.18 + L) - 0.09, u[2] * (0.18 + L));
      });
      b.pon(M("tela", "#e8e0c8"), G.cil(0.003, 0.003, 0.5, 4), 0, 1.38, 0);
      b.agarre = null;
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("jug_peluche", "juguetes", "mano", [
    ["osito_peluche", "osito de peluche", L("oso de peluche|peluche|teddy bear"), "Osito de peluche marrón sentado, con hocico claro y orejas redondas.", { tipo: "oso", lazo: "#c8282c" }],
    ["conejo_peluche", "conejito de peluche", L("conejo de peluche|bunny plush"), "Conejito de peluche blanco con orejas largas y colita.", { tipo: "conejo", color: "#f0ece4", color2: "#f3c6cf" }],
    ["perrito_peluche", "perrito de peluche", L("perro de peluche|puppy plush"), "Perrito de peluche crema con orejas caídas marrones.", { tipo: "perro", color: "#e2c290", color2: "#f4ead8" }],
    ["oso_grande", "oso de peluche grande", L("peluche gigante|big teddy bear"), "Oso de peluche grande, casi del tamaño de un niño.", { tipo: "oso", escala: 2.6, color: "#c89a64", color2: "#f0dcc0", lazo: "#2b6cd9" }, "suelo"],
  ]),
  ...lote("jug_muneca", "juguetes", "mano", [
    ["muneca_trapo", "muñeca de trapo", L("muñeca|muñeca de tela|rag doll|doll"), "Muñeca de trapo sentada con vestido rojo, trenzas y medias a rayas.", {}],
    ["muneca_trapo_azul", "muñeca de trapo de vestido azul", L("muñeca rubia|rag doll blue"), "Muñeca de trapo con vestido azul y cabello amarillo.", { color: "#3f6fbf", pelo: "#e8c25a" }],
  ]),
  ...lote("jug_vehiculo", "juguetes", "mano", [
    ["auto_juguete", "autito de juguete", L("carrito|auto de juguete|toy car"), "Autito de plástico rojo con ruedas grandes y faros.", { tipo: "auto" }],
    ["auto_madera", "autito de madera", L("carrito de madera|wooden toy car"), "Autito de madera con conductor redondo y ruedas negras.", { tipo: "madera", color: "#d9342b" }],
    ["volquete_juguete", "volquete de juguete", L("camión de juguete|toy dump truck|toy truck"), "Camión volquete de juguete con tolva amarilla levantada.", { tipo: "volquete", color: "#d9342b", color2: "#3a3f45" }],
    ["tren_juguete", "tren de madera", L("trencito|tren de juguete|toy train"), "Trencito de madera con locomotora y dos vagones sobre la vía.", { tipo: "tren" }, "suelo"],
  ]),
  ...lote("jug_bloques", "juguetes", "suelo", [
    ["bloques_madera", "bloques de madera", L("cubos de madera|wooden blocks|building blocks"), "Pila de cubos de madera de colores.", { tipo: "pila" }],
    ["cubos_figuras", "cubos con figuras", L("cubos didácticos|picture blocks|abc blocks"), "Cubos de madera con círculos, triángulos y cuadrados pintados.", { tipo: "letras" }],
    ["bloques_encajables", "bloques encajables", L("ladrillos de juguete|bloques de construcción|toy bricks"), "Torre de ladrillos de plástico encajables con botones, y piezas sueltas.", { tipo: "encajables" }],
    ["torre_arco", "torre de bloques con arco", L("castillo de bloques|block tower"), "Torre de bloques de madera con columnas, arco, cilindro y triángulo.", { tipo: "arco" }],
  ]),
  ...lote("jug_rompecabezas", "juguetes", "mesa", [
    ["rompecabezas", "rompecabezas", L("puzzle|rompecabezas armado|jigsaw puzzle"), "Rompecabezas de nueve piezas armado.", {}],
    ["rompecabezas_piezas", "piezas de rompecabezas", L("puzzle a medio armar|puzzle pieces"), "Rompecabezas a medio armar con piezas sueltas al lado.", { sueltas: true }],
  ]),
  ...lote("jug_trompo", "juguetes", "mano", [
    ["trompo", "trompo", L("peonza|spinning top"), "Trompo de madera pintado con punta de metal y su cordel.", { tipo: "trompo" }],
    ["yoyo", "yoyó", L("yo-yo|yoyo"), "Yoyó de plástico azul con su cuerda.", { tipo: "yoyo" }],
    ["perinola", "perinola", L("pirinola|dreidel|spinning dice"), "Perinola de madera de seis caras de colores.", { tipo: "perinola" }],
  ]),
  ...lote("jug_caballito", "juguetes", "suelo", [
    ["caballito_balancin", "caballito balancín", L("caballito de madera|caballo mecedor|rocking horse"), "Caballito de madera con balancines rojos, crin y montura.", {}],
  ]),
  ...lote("jug_papel", "juguetes", "mano", [
    ["barco_papel", "barquito de papel", L("barco de papel|paper boat"), "Barquito de papel doblado.", { tipo: "barco" }, "agua"],
    ["avion_papel", "avión de papel", L("avioncito de papel|paper plane"), "Avión de papel doblado con alas en flecha.", { tipo: "avion" }, "aire"],
    ["velero_juguete", "velero de juguete", L("barquito de vela|toy sailboat"), "Velero de juguete de madera con vela blanca y banderín.", { tipo: "velero" }, "agua"],
    ["molinete", "molinete de viento", L("rehilete|remolino|pinwheel"), "Molinete de papel de colores en un palito.", { tipo: "molinete" }],
  ]),
  ...lote("jug_globo", "juguetes", "mano", [
    ["globo", "globo", L("globo de fiesta|balloon"), "Globo rojo de fiesta con su cinta.", { tipo: "uno" }, "aire"],
    ["ramo_globos", "ramo de globos", L("globos|racimo de globos|balloon bunch"), "Ramo de seis globos de colores atados juntos.", { tipo: "ramo" }, "aire"],
    ["globo_corazon", "globo de corazón", L("globo con forma de corazón|heart balloon"), "Globo metalizado con forma de corazón.", { tipo: "corazon" }, "aire"],
  ]),
  ...lote("jug_sonido", "juguetes", "mano", [
    ["tambor_juguete", "tambor de juguete", L("tamborcito|toy drum"), "Tambor de juguete rojo con cuerdas en zigzag y dos palillos.", { tipo: "tambor" }],
    ["metalofono_juguete", "metalófono de juguete", L("xilófono de colores|toy xylophone"), "Metalófono de juguete con láminas de colores del arcoíris y baquetas.", { tipo: "metalofono" }, "mesa"],
  ]),
  ...lote("jug_bebe", "juguetes", "mano", [
    ["aros_apilables", "aros apilables", L("torre de aros|stacking rings"), "Torre de aros de colores de mayor a menor en un poste.", { tipo: "aros" }],
    ["caja_figuras", "caja de encaje", L("encajable|clasificador de figuras|shape sorter"), "Caja con agujeros de figuras y piezas para encajar.", { tipo: "encaje" }, "suelo"],
    ["patito_goma", "patito de hule", L("patito de goma|pato de baño|rubber duck"), "Patito amarillo de hule para la tina.", { tipo: "patito" }, "agua"],
    ["robot_juguete", "robot de juguete", L("robotito|toy robot"), "Robot de juguete amable con ojos de luz, antena y orugas.", { tipo: "robot" }],
    ["balde_playa", "baldecito de playa", L("balde y pala|cubeta de arena|sand bucket"), "Baldecito de playa con arena y una palita.", { tipo: "balde" }],
  ]),
  ...lote("jug_tablero", "juguetes", "mesa", [
    ["ajedrez", "tablero de ajedrez", L("ajedrez|chess|chessboard"), "Tablero de ajedrez de madera con las piezas en su posición inicial.", { tipo: "ajedrez" }],
    ["damas", "juego de damas", L("damas|checkers|draughts"), "Tablero con las fichas de damas blancas y rojas.", { tipo: "damas", color: "#e9e0c8", color2: "#2a2a2a" }],
    ["ludo", "ludo", L("tablero de ludo|parchís|ludo board"), "Tablero de ludo con sus cuatro colores y fichas.", { tipo: "ludo" }],
  ]),
  ...lote("jug_azar", "juguetes", "mesa", [
    ["dado", "dado", L("dado de juego|die|dice"), "Dado blanco con puntos negros.", { tipo: "dado", lado: 0.03 }, "mano"],
    ["dados", "par de dados", L("dos dados|pair of dice"), "Dos dados blancos sobre la mesa.", { tipo: "dados" }],
    ["dado_grande", "dado gigante", L("dado de espuma|giant die"), "Dado grande de espuma para juegos en el piso.", { tipo: "dado", lado: 0.3, color: "#d9342b", color2: "#f4f2ec" }, "suelo"],
    ["naipes", "naipes", L("cartas|baraja|playing cards"), "Cartas de juego abiertas en abanico junto a su caja.", { tipo: "naipes" }],
    ["canicas", "canicas", L("bolitas|tiros|marbles"), "Canicas de colores junto a su bolsita de tela.", { tipo: "canicas" }],
  ]),
  ...lote("jug_parque", "parque", "suelo", [
    ["columpio", "columpio", L("columpios|hamaca de parque|swing set"), "Columpio de parque de tubo con dos asientos.", { tipo: "columpio" }],
    ["tobogan", "tobogán", L("resbaladera|resbalín|slide"), "Tobogán de parque con escalera y rampa roja.", { tipo: "tobogan" }],
    ["sube_baja", "sube y baja", L("balancín|subibaja|seesaw"), "Sube y baja de parque con asientos y agarraderas.", { tipo: "subeybaja" }],
    ["carrusel_parque", "carrusel de parque", L("tiovivo|calesita|merry-go-round"), "Plataforma giratoria de parque con barandas.", { tipo: "carrusel" }],
    ["arenero", "arenero", L("caja de arena|sandbox"), "Arenero de madera con arena, baldecito y pala.", { tipo: "arenero" }],
    ["pasamanos", "pasamanos", L("barras de mono|juego de trepar|monkey bars"), "Pasamanos de parque con escaleras a los lados.", { tipo: "trepar" }],
    ["casa_munecas", "casa de muñecas", L("casita de muñecas|doll house"), "Casa de muñecas de dos pisos con frente abierto y muebles.", { tipo: "casita" }, "mesa"],
    ["baul_juguetes", "baúl de juguetes", L("caja de juguetes|toy box|toy chest"), "Baúl de juguetes abierto con pelota, osito y bloques.", { tipo: "baul" }],
    ["pinata", "piñata de estrella", L("piñata|star piñata"), "Piñata de estrella con picos de colores y flecos.", { tipo: "pinata" }, "aire"],
  ]),
];
export { FAMILIAS };
