/* Piezas: instrumentos musicales y audio (guitarras, charango, violín y familia, arpa, lira, cajón,
 * tambores, batería, piano, teclado, acordeón, vientos de madera y metal, zampoña, quena, shofar,
 * micrófono, atril, parlante, audífonos, metrónomo). Sin marcas. */
import { THREE, G, M, PI, TAU, V3, lote } from "./base.js";
import { hacia } from "./deportes.js";

const r4 = (x) => +x.toFixed(4);
/** Contorno de caja de guitarra/violín: dos círculos (bajo y alto) unidos; largo L, anchos wl y wu */
function contornoCaja(L, wl, wu, n = 18) {
  const r1 = wl / 2, r2 = wu / 2, c1 = r1, c2 = L - r2, der = [];
  for (let i = 0; i <= n; i++) {
    const y = (L * i) / n;
    const w1 = Math.abs(y - c1) <= r1 ? Math.sqrt(r1 * r1 - (y - c1) ** 2) : 0;
    const w2 = Math.abs(y - c2) <= r2 ? Math.sqrt(r2 * r2 - (y - c2) ** 2) : 0;
    der.push([Math.max(w1, w2, i === 0 || i === n ? 0.001 : Math.min(r1, r2) * 0.55), y]);
  }
  return [...der.map(([x, y]) => [r4(x), r4(y)]), ...der.slice(1, -1).reverse().map(([x, y]) => [r4(-x), r4(y)])];
}
/** Cuerno que se ensancha a lo largo de una curva (shofar, campana de sax) */
function cuerno(b, mat, pts, r0, r1, seg = 10) {
  const curva = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p)));
  const q = curva.getSpacedPoints(seg);
  for (let i = 0; i < seg; i++) {
    const a = q[i], c = q[i + 1], d = c.clone().sub(a), L = d.length();
    const ra = r0 + (r1 - r0) * Math.pow(i / seg, 1.6), rb = r0 + (r1 - r0) * Math.pow((i + 1) / seg, 1.6);
    b.pon(mat, G.cil(r4(rb), r4(ra), r4(L * 1.04), 12, true), a.x + d.x / 2, a.y + d.y / 2, a.z + d.z / 2, hacia([d.x, d.y, d.z]));
  }
}
const negro = () => M("plastico", "#151515", { r: 0.3 });
const cromo = () => M("cromo", "#d3d7db");
const dorado = () => M("oro", "#d9b24a", { r: 0.18 });

const FAMILIAS = {
  // Cuerdas pulsadas: guitarra, eléctrica, bajo, charango, ukelele
  mus_guitarra(b, p, R) {
    const Lb = p.largoCaja ?? 0.5, wl = p.anchoBajo ?? 0.38, wu = p.anchoAlto ?? 0.29, e = p.fondo ?? 0.1, Lm = p.mastil ?? 0.45, n = p.cuerdas ?? 6;
    const caja = M(p.mat || "madera_pulida", p.color || "#c98a4a"), tapa = M(p.matTapa || "madera_pulida", p.colorTapa || p.color || "#d9a868");
    const electrica = !!p.electrica;
    if (electrica) b.pon(caja, G.extru(contornoCaja(Lb, wl, wu), e, 0.006), 0, 0, 0);
    else {
      b.pon(caja, G.extru(contornoCaja(Lb, wl, wu), e, 0.004), 0, 0, 0);
      b.pon(tapa, G.extru(contornoCaja(Lb, wl, wu), 0.004), 0, 0, e / 2 + 0.002);
      b.pon(M("mate", "#1a120c"), G.cil(wu * 0.28, wu * 0.28, 0.003, 24), 0, Lb * 0.64, e / 2 + 0.0045, { rx: PI / 2 });
      b.pon(M("madera", "#3a2414"), G.toro(wu * 0.3, 0.004, 4, 24), 0, Lb * 0.64, e / 2 + 0.004);
    }
    // puente, mástil, diapasón y clavijero
    b.pon(M("madera", "#2a1a10"), G.caja(wl * 0.4, 0.025, 0.01, 0.003), 0, Lb * 0.22, e / 2 + 0.008);
    if (electrica) {
      for (const yy of [0.3, 0.42]) b.pon(negro(), G.caja(0.075, 0.02, 0.01, 0.003), 0, Lb * yy, e / 2 + 0.006);
      for (let i = 0; i < 3; i++) b.pon(cromo(), G.cil(0.009, 0.009, 0.012, 12), wl * 0.25 + (i % 2) * 0.03, Lb * (0.12 + i * 0.07), e / 2 + 0.006, { rx: PI / 2 });
      b.pon(M("plastico", p.colorGolpe || "#f2f0ea"), G.extru(contornoCaja(Lb * 0.55, wl * 0.6, wu * 0.45), 0.002), wl * 0.08, Lb * 0.1, e / 2 + 0.002);
    }
    const anchoM = p.anchoMastil ?? 0.05, y0 = Lb - 0.02;
    b.pon(M("madera_pulida", "#8a5a32"), G.caja(anchoM, Lm, 0.022), 0, y0 + Lm / 2, 0.01);
    b.pon(M("madera_pulida", "#2a1a10"), G.caja(anchoM + 0.004, Lm + 0.05, 0.006), 0, y0 + Lm / 2 - 0.025, 0.024);
    for (let i = 1; i < 12; i++) b.pon(cromo(), G.caja(anchoM + 0.004, 0.002, 0.008), 0, y0 + Lm - Lm * (1 - Math.pow(0.944, i)) * 1.3, 0.025);
    const yc = y0 + Lm;
    b.pon(M("madera_pulida", p.colorClavijero || "#2a1a10"), G.caja(anchoM * 1.5, 0.17, 0.018, 0.006), 0, yc + 0.085, 0.0, { rx: electrica ? 0 : -0.25 });
    const porLado = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const lado = i < porLado ? -1 : 1, k = i % porLado;
      b.pon(cromo(), G.cil(0.004, 0.004, 0.03, 6), lado * anchoM * 0.9, yc + 0.03 + k * (0.13 / porLado), -0.008 - k * 0.006 * (electrica ? 0 : 1), { rz: PI / 2 });
    }
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * ((anchoM * 0.75) / Math.max(1, n - 1));
      b.pon(M("metal", "#e0d6c0", { r: 0.3 }), G.caja(0.0012, yc - Lb * 0.22, 0.0012), x, (yc + Lb * 0.22) / 2, e / 2 + 0.014);
    }
    b.agarre = { pos: [0, y0 + Lm * 0.6, 0.01], eje: [0, 1, 0] };
  },

  // Cuerdas frotadas: violín, violonchelo, contrabajo (con arco)
  mus_violin(b, p, R) {
    const k = p.escala ?? 1, Lb = 0.355 * k, e = 0.045 * k;
    const caja = M("madera_pulida", p.color || "#8a3e16"), neg = M("madera_pulida", "#151010");
    const pie = p.pica ? 0.25 * k : 0;
    b.en(0, pie, 0, null, () => {
      b.pon(caja, G.extru(contornoCaja(Lb, 0.205 * k, 0.165 * k * (p.hombros ?? 1), 24), e, 0.004 * k), 0, 0, 0);
      for (const s of [-1, 1]) {
        b.pon(M("mate", "#120a06"), G.caja(0.004 * k, 0.06 * k, 0.002), s * 0.045 * k, Lb * 0.45, e / 2 + 0.003 * k, { rz: s * 0.15 });
        b.pon(M("mate", "#120a06"), G.cil(0.004 * k, 0.004 * k, 0.002, 6), s * 0.042 * k, Lb * 0.53, e / 2 + 0.003 * k, { rx: PI / 2 });
      }
      b.pon(neg, G.caja(0.03 * k, 0.27 * k, 0.012 * k), 0, Lb * 0.62 + 0.1 * k, e / 2 + 0.01 * k, { rx: -0.07 });
      b.pon(caja, G.caja(0.026 * k, 0.13 * k, 0.02 * k), 0, Lb + 0.065 * k, 0);
      b.pon(caja, G.caja(0.03 * k, 0.07 * k, 0.022 * k, 0.006 * k), 0, Lb + 0.165 * k, 0);
      b.pon(caja, G.toro(0.014 * k, 0.007 * k, 6, 14), 0, Lb + 0.215 * k, 0, { ry: PI / 2 });
      for (let i = 0; i < 4; i++) b.pon(neg, G.cil(0.003 * k, 0.003 * k, 0.05 * k, 6), 0, Lb + 0.14 * k + (i % 2) * 0.03 * k, 0, { rz: PI / 2 });
      b.pon(M("madera", "#d9b07a"), G.caja(0.05 * k, 0.022 * k, 0.004 * k), 0, Lb * 0.35, e / 2 + 0.012 * k);
      b.pon(neg, G.extru([[-0.02, 0], [0.02, 0], [0.008, 0.11], [-0.008, 0.11]].map(([x, y]) => [x * k, y * k]), 0.004 * k), 0, Lb * 0.06, e / 2 + 0.006 * k);
      for (let i = 0; i < 4; i++) b.pon(M("metal", "#ddd", { r: 0.3 }), G.caja(0.0008, Lb * 0.72 + 0.04 * k, 0.0008), (i - 1.5) * 0.0055 * k, Lb * 0.36 + (Lb * 0.72) / 2, e / 2 + 0.017 * k);
      if (!p.pica) b.pon(neg, G.cil(0.03 * k, 0.03 * k, 0.012 * k, 14), 0.035 * k, 0.02 * k, e / 2, { rx: PI / 2 });
    });
    if (p.pica) b.pon(cromo(), G.cil(0.004 * k, 0.002 * k, pie + 0.02, 6), 0, pie / 2, 0);
    // arco apoyado al lado
    const La = 0.75 * k * (p.pica ? 0.9 : 1), xa = 0.16 * k;
    b.pon(M("madera_pulida", "#5a2a12"), G.cil(0.004 * k, 0.003 * k, La, 6), xa, La / 2, 0.02 * k, { rz: 0.0 });
    b.pon(M("plastico", "#f4f0e2", { r: 0.7 }), G.caja(0.006 * k, La * 0.86, 0.0012), xa - 0.012 * k, La / 2, 0.02 * k);
    b.pon(neg, G.caja(0.012 * k, 0.04 * k, 0.012 * k), xa - 0.008 * k, 0.06 * k, 0.02 * k);
    b.agarre = { pos: [0, pie + Lb + 0.06 * k, 0], eje: [0, 1, 0] };
  },

  mus_arpa(b, p, R) {
    const mad = M("madera_pulida", p.color || "#a06a32"), oro = dorado();
    if (p.tipo === "lira") {
      b.pon(mad, G.caja(0.22, 0.12, 0.06, 0.015), 0, 0.06, 0);
      for (const s of [-1, 1]) b.pon(mad, G.tubo([[s * 0.08, 0.1, 0], [s * 0.13, 0.25, 0], [s * 0.1, 0.38, 0], [s * 0.13, 0.48, 0]], 0.014, 16, 6), 0, 0, 0);
      b.pon(mad, G.cil(0.012, 0.012, 0.3, 8), 0, 0.44, 0, { rz: PI / 2 });
      for (let i = 0; i < 7; i++) b.pon(M("metal", "#e8dcc0", { r: 0.3 }), G.caja(0.0012, 0.31, 0.0012), -0.06 + i * 0.02, 0.27, 0.032);
      b.pon(M("madera", "#3a2414"), G.caja(0.16, 0.008, 0.01), 0, 0.11, 0.032);
      b.agarre = { pos: [0.13, 0.25, 0], eje: [0, 1, 0] };
      return;
    }
  },

  mus_tambor(b, p, R) {
    const t = p.tipo || "tarola", cas = M(p.mat || "pintura", p.color || "#b52f26"), parche = M("papel", "#f2ede0"), met = cromo();
    const tambor = (x, y, z, r, h, o = {}) => b.en(x, y, z, o, () => {
      b.pon(cas, G.cil(r, r, h, 28, true), 0, 0, 0);
      b.pon(parche, G.cil(r * 0.995, r * 0.995, h * 1.002, 28), 0, 0, 0, { s: [0.99, 1, 0.99] });
      for (const s of [-1, 1]) b.pon(met, G.toro(r * 1.005, Math.max(0.004, r * 0.03), 4, 28), 0, s * h / 2, 0, { rx: PI / 2 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.pon(met, G.caja(0.008, h * 0.8, 0.008), Math.cos(a) * r * 1.02, 0, Math.sin(a) * r * 1.02); }
    });
    const tripode = (x, z, alto, r = 0.25) => {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; b.pon(met, G.barra([x, alto * 0.25, z], [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], 0.008, 4), 0, 0, 0); }
      b.pon(met, G.cil(0.01, 0.01, alto, 6), x, alto / 2, z);
    };
    if (t === "cajon") {
      const mad = M("madera", p.color || "#c49462");
      b.pon(mad, G.caja(0.3, 0.48, 0.3, 0.006), 0, 0.24, 0);
      b.pon(M("madera_pulida", "#6b3f22"), G.caja(0.29, 0.47, 0.004), 0, 0.24, 0.151);
      b.pon(M("mate", "#100a06"), G.cil(0.055, 0.055, 0.004, 20), 0, 0.3, -0.151, { rx: PI / 2 });
      b.superficie = { y: 0.48, ancho: 0.3, fondo: 0.3 };
    } else if (t === "bombo") {
      tambor(0, 0.32, 0, 0.28, 0.4, { rx: PI / 2 });
      for (const s of [-1, 1]) b.pon(met, G.barra([s * 0.18, 0.15, 0.1], [s * 0.3, 0, 0.25], 0.008, 4), 0, 0, 0);
    } else if (t === "tarola") {
      tripode(0, 0, 0.5);
      tambor(0, 0.57, 0, 0.18, 0.13);
      for (const s of [-1, 1]) b.pon(M("madera", "#e2c290"), G.cil(0.006, 0.004, 0.4, 6), s * 0.05, 0.65, 0.12, { rz: PI / 2 - 0.15, ry: s * 0.5 });
    } else if (t === "bongos") {
      tambor(-0.1, 0.09, 0, 0.1, 0.18);
      tambor(0.11, 0.08, 0, 0.085, 0.16);
      b.pon(M("madera", "#5a3820"), G.caja(0.06, 0.04, 0.04), 0.0, 0.12, 0);
      b.agarre = { pos: [0, 0.12, 0], eje: [1, 0, 0] };
    } else if (t === "conga") {
      b.pon(cas, G.torno([[0.11, 0], [0.15, 0.25], [0.16, 0.45], [0.14, 0.7], [0.14, 0.75]], 24), 0, 0, 0);
      b.pon(parche, G.cil(0.14, 0.14, 0.006, 24), 0, 0.752, 0);
      b.pon(met, G.toro(0.145, 0.008, 4, 24), 0, 0.745, 0, { rx: PI / 2 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.pon(met, G.caja(0.008, 0.1, 0.008), Math.cos(a) * 0.15, 0.68, Math.sin(a) * 0.15); }
    } else if (t === "bateria") {
      tambor(0, 0.28, -0.1, 0.25, 0.38, { rx: PI / 2 });
      tripode(-0.42, 0.25, 0.5);
      tambor(-0.42, 0.56, 0.25, 0.17, 0.13);
      tambor(-0.16, 0.66, 0.02, 0.12, 0.2, { rx: 0.4 });
      tambor(0.16, 0.66, 0.02, 0.13, 0.2, { rx: 0.4 });
      tambor(0.5, 0.35, 0.2, 0.19, 0.4);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(met, G.cil(0.008, 0.008, 0.2, 4), 0.5 + Math.cos(a) * 0.2, 0.1, 0.2 + Math.sin(a) * 0.2); }
      const platillo = (x, z, alto, r) => { tripode(x, z, alto, 0.22); b.pon(dorado(), G.torno([[0, 0.02], [0.03, 0.015], [r, 0], [r, -0.003], [0.03, 0.012], [0, 0.016]], 24), x, alto, z); };
      platillo(-0.7, 0.05, 0.85, 0.18);
      b.pon(dorado(), G.torno([[0, 0.02], [0.03, 0.015], [0.18, 0], [0.18, -0.003], [0.03, 0.012], [0, 0.016]], 24), -0.7, 0.88, 0.05);
      platillo(0.45, -0.25, 1.15, 0.22);
      b.pon(M("cuero", "#1a1a1a"), G.cil(0.17, 0.17, 0.08, 18), 0, 0.5, 0.65);
      b.pon(met, G.cil(0.02, 0.02, 0.45, 8), 0, 0.23, 0.65);
    } else if (t === "pandereta") {
      b.pon(M("madera", p.color || "#c8955a"), G.cil(0.12, 0.12, 0.05, 28, true), 0, 0.025, 0);
      b.pon(parche, G.cil(0.118, 0.118, 0.002, 28), 0, 0.05, 0);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; for (const dy of [-0.008, 0.008]) b.pon(cromo(), G.cil(0.017, 0.017, 0.003, 12), Math.cos(a) * 0.12, 0.025 + dy, Math.sin(a) * 0.12, hacia([Math.cos(a), 0, Math.sin(a)])); }
      b.agarre = { pos: [0.12, 0.025, 0], eje: [0, 0, 1] };
    } else if (t === "platillo") {
      tripode(0, 0, 1.0, 0.28);
      b.pon(dorado(), G.torno([[0, 0.025], [0.04, 0.02], [0.23, 0], [0.23, -0.004], [0.04, 0.016], [0, 0.02]], 28), 0, 1.0, 0, { rx: 0.15 });
    }
  },

  mus_mano(b, p, R) {
    const t = p.tipo;
    if (t === "maracas") {
      for (const s of [-1, 1]) b.en(s * 0.05, 0, 0, { rz: s * 0.15 }, () => {
        b.pon(M("madera_pulida", "#e2c290"), G.cil(0.012, 0.014, 0.12, 8), 0, 0.06, 0);
        b.pon(M("pintura", s > 0 ? "#d9342b" : "#2fa14a"), G.esf(0.045, 16, 12), 0, 0.15, 0, { s: [1, 1.15, 1] });
        b.pon(M("pintura", "#f2c230"), G.toro(0.045, 0.006, 4, 20), 0, 0.15, 0, { rx: PI / 2 });
      });
      b.agarre = { pos: [0.05, 0.05, 0], eje: [0, 1, 0] };
    } else if (t === "triangulo") {
      const r = 0.1, pts = [];
      for (let i = 0; i < 3; i++) { const a = PI / 2 + (i * TAU) / 3; pts.push([Math.cos(a) * r, 0.11 + Math.sin(a) * r, 0]); }
      b.pon(cromo(), G.barra(pts[0], pts[1], 0.004, 8), 0, 0, 0);
      b.pon(cromo(), G.barra(pts[1], pts[2], 0.004, 8), 0, 0, 0);
      b.pon(cromo(), G.barra([pts[2][0], pts[2][1], 0], [pts[0][0] + 0.012, pts[0][1] - 0.02, 0], 0.004, 8), 0, 0, 0);
      b.pon(cromo(), G.cil(0.0025, 0.0025, 0.16, 6), 0.1, 0.08, 0.04, { rz: 0.9 });
      b.pon(M("tela", "#c8282c"), G.cil(0.0015, 0.0015, 0.06, 4), 0, 0.24, 0);
      b.agarre = { pos: [0, 0.27, 0], eje: [0, 1, 0] };
    } else if (t === "armonica") {
      b.pon(cromo(), G.caja(0.1, 0.022, 0.026, 0.004), 0, 0.011, 0);
      b.pon(M("plastico", "#1d1d1f"), G.caja(0.094, 0.012, 0.028), 0, 0.011, 0);
      for (let i = 0; i < 10; i++) b.pon(M("mate", "#000"), G.caja(0.005, 0.005, 0.002), -0.042 + i * 0.0093, 0.011, 0.0141);
      b.agarre = { pos: [0, 0.011, 0], eje: [1, 0, 0] };
    } else if (t === "metronomo") {
      const mad = M("madera_pulida", "#6b3f22");
      b.pon(mad, G.cil(0.02, 0.075, 0.22, 4), 0, 0.11, 0, { ry: PI / 4 });
      b.pon(M("madera", "#f2e6c8"), G.caja(0.04, 0.15, 0.002), 0, 0.12, 0.042, { rx: -0.15 });
      b.pon(cromo(), G.caja(0.003, 0.16, 0.003), 0.015, 0.13, 0.048, { rz: -0.2 });
      b.pon(cromo(), G.caja(0.016, 0.014, 0.008), 0.03, 0.18, 0.05, { rz: -0.2 });
    } else if (t === "audifonos") {
      const neg = negro();
      b.pon(neg, G.toro(0.085, 0.008, 6, 24, PI), 0, 0.09, 0, { s: [1, 1.15, 1] });
      for (const s of [-1, 1]) {
        b.pon(M("plastico", p.color || "#2a2a2c", { r: 0.35 }), G.cil(0.045, 0.045, 0.03, 20), s * 0.09, 0.05, 0, { rz: PI / 2 });
        b.pon(M("cuero", "#1a1a1a"), G.toro(0.035, 0.012, 6, 16), s * 0.072, 0.05, 0, { ry: PI / 2 });
      }
      b.agarre = { pos: [0, 0.19, 0], eje: [1, 0, 0] };
    } else if (t === "microfono") {
      b.pon(negro(), G.cil(0.016, 0.012, 0.16, 12), 0, 0.08, 0);
      b.pon(M("metal", "#7c8288", { r: 0.5 }), G.esf(0.027, 14, 10), 0, 0.185, 0);
      b.pon(cromo(), G.cil(0.022, 0.016, 0.02, 12), 0, 0.165, 0);
      b.agarre = { pos: [0, 0.07, 0], eje: [0, 1, 0] };
    } else if (t === "pie_microfono") {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(negro(), G.barra([0, 0.25, 0], [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], 0.01, 6), 0, 0, 0); }
      b.pon(negro(), G.cil(0.012, 0.012, 1.4, 8), 0, 0.7, 0);
      b.en(0, 1.42, 0.0, { rx: 0.6 }, () => {
        b.pon(negro(), G.cil(0.016, 0.012, 0.16, 12), 0, 0.08, 0);
        b.pon(M("metal", "#7c8288", { r: 0.5 }), G.esf(0.027, 14, 10), 0, 0.185, 0);
      });
    } else if (t === "atril") {
      const neg = M("metal", "#1d1d1f", { r: 0.5 });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(neg, G.barra([0, 0.2, 0], [Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28], 0.007, 4), 0, 0, 0); }
      b.pon(neg, G.cil(0.009, 0.009, 1.05, 6), 0, 0.52, 0);
      b.en(0, 1.12, 0, { rx: -0.35 }, () => {
        b.pon(neg, G.caja(0.48, 0.32, 0.006), 0, 0, 0);
        b.pon(neg, G.caja(0.48, 0.03, 0.04), 0, -0.16, 0.02);
        for (const s of [-1, 1]) b.en(s * 0.11, 0.01, 0.006, null, () => {
          b.pon(M("papel", "#f6f3ea"), G.caja(0.21, 0.29, 0.002), 0, 0, 0);
          for (let k = 0; k < 6; k++) for (let l = 0; l < 5; l++) b.pon(M("mate", "#333"), G.caja(0.18, 0.0012, 0.001), 0, 0.12 - k * 0.045 - l * 0.005, 0.0015);
        });
      });
    } else if (t === "parlante") {
      const H = p.alto ?? 0.6, W = H * 0.55;
      b.pon(M("madera", "#1d1d1f", { r: 0.7 }), G.caja(W, H, W * 0.9, 0.01), 0, H / 2, 0);
      b.pon(M("mate", "#111"), G.cil(W * 0.38, W * 0.38, 0.01, 28), 0, H * 0.33, W * 0.45, { rx: PI / 2 });
      b.pon(M("goma", "#2a2a2a"), G.torno([[0, -0.01], [W * 0.1, 0], [W * 0.33, 0.025], [W * 0.36, 0.022], [0, 0.0]], 24), 0, H * 0.33, W * 0.45, { rx: PI / 2 });
      b.pon(M("mate", "#111"), G.cil(W * 0.15, W * 0.15, 0.01, 20), 0, H * 0.75, W * 0.45, { rx: PI / 2 });
      b.pon(M("metal", "#8a8f94"), G.esf(W * 0.08, 12, 8), 0, H * 0.75, W * 0.45, { s: [1, 1, 0.5] });
    } else if (t === "shofar") {
      cuerno(b, M("cuero", p.color || "#c9a77a", { r: 0.45 }), [[0, 0.02, -0.14], [0.02, 0.04, -0.05], [0, 0.06, 0.05], [-0.04, 0.13, 0.13], [-0.03, 0.24, 0.16]], 0.008, 0.045, 14);
      b.agarre = { pos: [0.01, 0.05, 0.0], eje: [0, 0, 1] };
    }
  },

  mus_xilofono(b, p, R) {
    const n = p.barras ?? 15, mad = M("madera_pulida", p.color || "#8a4f2a"), pata = M("metal", "#2a2a2a", { r: 0.5 }), H = p.alto ?? 0.8;
    const W = n * 0.055;
    for (const s of [-1, 1]) {
      b.pon(pata, G.barra([s * (W / 2), H - 0.04, -0.08], [s * (W / 2 + 0.05), 0, -0.2], 0.012, 6), 0, 0, 0);
      b.pon(pata, G.barra([s * (W / 2), H - 0.04, 0.08], [s * (W / 2 + 0.05), 0, 0.2], 0.012, 6), 0, 0, 0);
    }
    for (const z of [-0.1, 0.1]) b.pon(M("madera", "#3a2414"), G.caja(W + 0.04, 0.03, 0.03), 0, H - 0.03, z, { ry: z > 0 ? 0.08 : -0.08 });
    for (let i = 0; i < n; i++) {
      const L = 0.38 - (i * 0.2) / n, x = -W / 2 + 0.03 + i * 0.055;
      b.pon(mad, G.caja(0.045, 0.022, L, 0.004), x, H, 0);
      if (p.tubos) b.pon(cromo(), G.cil(0.017, 0.017, 0.3 - i * 0.012, 10), x, H - 0.2 + i * 0.006, 0);
    }
    for (const s of [-1, 1]) {
      b.pon(M("madera", "#e2c290"), G.cil(0.004, 0.004, 0.3, 6), s * 0.1, H + 0.02, 0.15, { rz: PI / 2, ry: s * 0.3 });
      b.pon(M("tela", "#2b4f8a"), G.esf(0.016, 10, 8), s * 0.1 + Math.cos(0.3) * 0.15 * s, H + 0.02, 0.15 - Math.sin(0.3) * 0.15);
    }
    b.superficie = null;
  },

  mus_piano(b, p, R) {
    const t = p.tipo || "vertical", neg = M("madera_pulida", p.color || "#141212", { r: 0.15 }), bl = M("plastico", "#f6f4ee", { r: 0.25 }), ne = M("plastico", "#111", { r: 0.3 });
    const teclado = (x, y, z, W, prof = 0.15) => {
      b.pon(bl, G.caja(W, 0.022, prof), x, y, z);
      const nb = Math.round(W / 0.0235);
      for (let i = 0; i < nb; i++) b.pon(M("mate", "#c9c6bd"), G.caja(0.0012, 0.0225, prof), x - W / 2 + (i * W) / nb, y + 0.0002, z);
      for (let i = 0; i < nb - 1; i++) { const m = i % 7; if (m === 2 || m === 6) continue; b.pon(ne, G.caja(0.013, 0.012, prof * 0.62), x - W / 2 + ((i + 1) * W) / nb, y + 0.016, z - prof * 0.19); }
    };
    if (t === "vertical") {
      const W = 1.48;
      b.pon(neg, G.caja(W, 1.22, 0.38, 0.01), 0, 0.61, -0.12);
      b.pon(neg, G.caja(W, 0.08, 0.3), 0, 0.68, 0.18);
      teclado(0, 0.73, 0.18, W - 0.12, 0.16);
      for (const s of [-1, 1]) {
        b.pon(neg, G.caja(0.06, 0.25, 0.4), s * (W / 2 - 0.03), 0.8, 0.1);
        b.pon(neg, G.caja(0.06, 0.66, 0.06), s * (W / 2 - 0.03), 0.33, 0.33);
      }
      b.pon(neg, G.caja(W - 0.12, 0.14, 0.03), 0, 0.92, 0.12, { rx: -0.25 });
      for (let i = 0; i < 3; i++) b.pon(dorado(), G.caja(0.025, 0.008, 0.06), (i - 1) * 0.06, 0.06, 0.1);
      b.superficie = { y: 1.22, ancho: W, fondo: 0.38 };
    } else if (t === "cola") {
      const contorno = [[-0.75, 0], [0.75, 0], [0.75, -0.7], [0.55, -1.0], [0.25, -1.3], [0.2, -1.7], [0.05, -1.95], [-0.25, -2.0], [-0.6, -1.85], [-0.75, -1.5]];
      b.pon(neg, G.extru(contorno, 0.3, 0.01), 0, 0.85, 0.75, { rx: PI / 2 });
      b.en(-0.75, 1.0, 0.75, { rz: 0.6 }, () => b.pon(neg, G.extru(contorno.map(([x, z]) => [x + 0.75, z]), 0.02), 0, 0, 0, { rx: PI / 2 }));
      b.pon(neg, G.barra([0.55, 1.0, -0.5], [0.45, 1.8, -0.5], 0.008, 4), 0, 0, 0);
      b.pon(neg, G.caja(1.5, 0.1, 0.25), 0, 0.68, 0.87);
      teclado(0, 0.74, 0.85, 1.38, 0.15);
      for (const [x, z] of [[-0.68, 0.85], [0.68, 0.85], [-0.25, -1.1]]) b.pon(neg, G.torno([[0.04, 0], [0.06, 0.05], [0.05, 0.5], [0.07, 0.6], [0.07, 0.7]], 12), x, 0, z);
      b.pon(neg, G.caja(0.3, 0.4, 0.05), 0, 0.2, 0.8);
      for (let i = 0; i < 3; i++) b.pon(dorado(), G.caja(0.025, 0.008, 0.06), (i - 1) * 0.06, 0.03, 0.85);
    } else if (t === "teclado") {
      const W = 1.0;
      for (const s of [-1, 1]) for (const zz of [-0.12, 0.12]) b.pon(M("metal", "#2a2a2a", { r: 0.5 }), G.barra([-s * 0.25, 0, zz], [s * 0.25, 0.75, zz], 0.015, 6), 0, 0, 0);
      b.pon(M("plastico", "#1f2022", { r: 0.35 }), G.caja(W, 0.09, 0.3, 0.015), 0, 0.8, 0);
      teclado(0, 0.84, 0.05, W - 0.1, 0.14);
      b.pon(M("pantalla", "#6fd6ff", { emisivo: 0.5 }), G.caja(0.1, 0.002, 0.03), 0, 0.846, -0.09);
      for (let i = 0; i < 6; i++) b.pon(M("plastico", "#555"), G.cil(0.008, 0.008, 0.01, 8), -0.4 + i * 0.04, 0.846, -0.09);
      b.pon(M("mate", "#111"), G.caja(0.2, 0.002, 0.08), 0.33, 0.846, -0.08);
    } else if (t === "acordeon") {
      const rojo = M("pintura", p.color || "#a3202a", { r: 0.25 });
      for (const s of [-1, 1]) b.pon(rojo, G.caja(0.09, 0.4, 0.2, 0.012), s * 0.17, 0.2, 0);
      for (let i = 0; i < 7; i++) b.pon(M("tela", i % 2 ? "#1d1d1f" : "#e8e0c8"), G.caja(0.034, 0.38 - (i % 2) * 0.02, 0.19 - (i % 2) * 0.02), -0.105 + i * 0.035, 0.2, 0);
      b.pon(M("plastico", "#f6f4ee"), G.caja(0.03, 0.36, 0.06), 0.225, 0.2, 0.05);
      for (let i = 0; i < 9; i++) b.pon(ne, G.caja(0.012, 0.02, 0.035), 0.235, 0.05 + i * 0.035, 0.06);
      for (let i = 0; i < 18; i++) b.pon(M("plastico", "#f4f1e8"), G.cil(0.006, 0.006, 0.01, 8), -0.215, 0.07 + (i % 6) * 0.05, -0.06 + Math.floor(i / 6) * 0.04, { rz: PI / 2 });
      b.pon(M("cuero", "#2a1a12"), G.caja(0.32, 0.03, 0.01), 0, 0.41, 0);
      b.agarre = { pos: [0.22, 0.2, 0], eje: [0, 1, 0] };
    }
  },

  mus_viento(b, p, R) {
    const t = p.tipo;
    if (t === "flauta") {
      const pl = M("cromo", "#d9dde0");
      b.pon(pl, G.cil(0.0095, 0.0095, 0.67, 14), 0, 0.0095, 0, { rz: PI / 2 });
      b.pon(pl, G.cil(0.008, 0.008, 0.012, 10), -0.29, 0.02, 0);
      for (let i = 0; i < 9; i++) b.pon(pl, G.cil(0.006, 0.006, 0.004, 10), -0.05 + i * 0.035, 0.021, 0);
      b.agarre = { pos: [0.05, 0.0095, 0], eje: [1, 0, 0] };
    } else if (t === "flauta_dulce" || t === "quena" || t === "clarinete") {
      const L = t === "clarinete" ? 0.66 : t === "quena" ? 0.38 : 0.32;
      const m = t === "clarinete" ? M("plastico", "#121212", { r: 0.25 }) : t === "quena" ? M("madera", "#d9bb7a") : M("plastico", p.color || "#f0e8d6", { r: 0.3 });
      const perfil = t === "clarinete" ? [[0.018, 0], [0.042, 0.0], [0.032, 0.04], [0.016, 0.1], [0.014, L - 0.08], [0.016, L - 0.06], [0.012, L - 0.03], [0.006, L], [0, L]]
        : t === "quena" ? [[0.012, 0], [0.012, L], [0, L]]
        : [[0.012, 0], [0.016, 0.02], [0.012, 0.05], [0.011, L - 0.08], [0.014, L - 0.07], [0.014, L - 0.02], [0.006, L], [0, L]];
      b.pon(m, G.torno([[0, 0], ...perfil], 14), 0, 0, 0);
      const nh = t === "quena" ? 6 : 7;
      for (let i = 0; i < nh; i++) b.pon(M("mate", "#0d0d0d"), G.cil(0.003, 0.003, 0.003, 8), 0, L * 0.3 + i * L * 0.075, t === "clarinete" ? 0.0145 : 0.0125, { rx: PI / 2 });
      if (t === "clarinete") for (let i = 0; i < 5; i++) b.pon(cromo(), G.toro(0.0145, 0.0012, 3, 14), 0, 0.12 + i * 0.1, 0, { rx: PI / 2 });
      if (t === "flauta_dulce") b.pon(M("mate", "#111"), G.caja(0.008, 0.006, 0.002), 0, L - 0.045, 0.0145);
      if (t === "quena") { b.pon(M("mate", "#111"), G.caja(0.006, 0.008, 0.004), 0, L - 0.004, 0.009); for (const yy of [0.02, L - 0.03]) b.pon(M("tela", "#c8282c"), G.cil(0.0125, 0.0125, 0.008, 12), 0, yy, 0); }
      b.agarre = { pos: [0, L * 0.5, 0], eje: [0, 1, 0] };
    } else if (t === "zampona") {
      const n = p.tubos ?? 8, caña = M("madera", "#d4b06a");
      for (let i = 0; i < n; i++) {
        const L = 0.32 - i * 0.025;
        b.pon(caña, G.cil(0.009, 0.009, L, 10, true), -0.07 + i * 0.02, 0.32 - L / 2, 0);
        b.pon(M("mate", "#2a1a0a"), G.cil(0.007, 0.007, 0.002, 10), -0.07 + i * 0.02, 0.321, 0);
      }
      for (const yy of [0.27, 0.23]) b.pon(M("tela", "#c8282c"), G.caja(n * 0.02 + 0.01, 0.012, 0.022), -0.07 + (n - 1) * 0.01, yy, 0);
      b.agarre = { pos: [0, 0.24, 0], eje: [1, 0, 0] };
    } else if (t === "saxofon") {
      const or = dorado();
      b.pon(or, G.tubo([[0, 0.6, 0], [0, 0.4, 0], [0, 0.2, 0], [0.02, 0.08, 0], [0.08, 0.05, 0], [0.12, 0.1, 0]], 0.022, 24, 10), 0, 0, 0);
      cuerno(b, or, [[0.12, 0.1, 0], [0.135, 0.18, 0], [0.14, 0.28, 0]], 0.025, 0.065, 6);
      b.pon(or, G.tubo([[0, 0.6, 0], [0, 0.66, 0], [-0.03, 0.7, 0], [-0.08, 0.7, 0]], 0.012, 12, 6), 0, 0, 0);
      b.pon(M("plastico", "#111"), G.cil(0.006, 0.01, 0.04, 8), -0.1, 0.7, 0, { rz: PI / 2 });
      for (let i = 0; i < 6; i++) b.pon(M("ceramica", "#f2ede0"), G.cil(0.007, 0.007, 0.004, 10), 0, 0.22 + i * 0.06, 0.022, { rx: PI / 2 });
      b.agarre = { pos: [0, 0.4, 0], eje: [0, 1, 0] };
    } else if (t === "trompeta") {
      const or = dorado(), y = 0.07;
      b.pon(or, G.cil(0.006, 0.006, 0.3, 10), 0, y + 0.03, -0.05, { rx: PI / 2 });
      cuerno(b, or, [[0, y + 0.03, 0.1], [0, y + 0.03, 0.2], [0, y + 0.03, 0.27]], 0.007, 0.06, 6);
      b.pon(or, G.tubo([[0, y + 0.03, -0.2], [0, y + 0.03, -0.26], [0, y - 0.02, -0.29], [0, y - 0.05, -0.24], [0, y - 0.05, 0.05], [0, y - 0.03, 0.1], [0, y, 0.08]], 0.006, 30, 6), 0, 0, 0);
      for (let i = 0; i < 3; i++) {
        b.pon(or, G.cil(0.01, 0.01, 0.09, 12), 0, y, -0.03 + i * 0.025);
        b.pon(M("ceramica", "#f2ede0"), G.cil(0.008, 0.008, 0.008, 10), 0, y + 0.05, -0.03 + i * 0.025);
      }
      b.pon(cromo(), G.cil(0.005, 0.008, 0.04, 8), 0, y + 0.03, -0.31, { rx: PI / 2 });
      b.agarre = { pos: [0, y, -0.005], eje: [0, 0, 1] };
    } else if (t === "trombon") {
      const or = dorado(), y = 0.06;
      for (const dy of [0, 0.06]) b.pon(or, G.cil(0.006, 0.006, 0.7, 10), 0, y + dy, 0, { rx: PI / 2 });
      b.pon(or, G.toro(0.03, 0.006, 6, 12, PI), 0, y + 0.03, 0.35, { ry: -PI / 2, rz: -PI / 2 });
      b.pon(or, G.cil(0.007, 0.007, 0.5, 10), 0, y + 0.12, -0.08, { rx: PI / 2 });
      b.pon(or, G.toro(0.03, 0.007, 6, 12, PI), 0, y + 0.09, -0.33, { ry: PI / 2, rz: -PI / 2 });
      cuerno(b, or, [[0, y + 0.12, 0.17], [0, y + 0.12, 0.28], [0, y + 0.12, 0.34]], 0.008, 0.09, 6);
      b.pon(or, G.barra([0, y + 0.06, -0.3], [0, y + 0.12, -0.3], 0.005, 6), 0, 0, 0);
      b.agarre = { pos: [0, y + 0.09, -0.25], eje: [0, 0, 1] };
    } else if (t === "tuba") {
      const or = dorado();
      b.pon(or, G.torno([[0.07, 0], [0.11, 0.05], [0.12, 0.2], [0.1, 0.35], [0.08, 0.5]], 20), 0, 0.06, 0);
      b.pon(or, G.toro(0.1, 0.045, 10, 24), 0, 0.06, 0, { rx: PI / 2, s: [1, 1, 0.7] });
      cuerno(b, or, [[0, 0.56, 0], [0, 0.7, 0], [0, 0.85, 0]], 0.08, 0.24, 6);
      for (let i = 0; i < 4; i++) b.pon(or, G.cil(0.015, 0.015, 0.14, 10), 0.12, 0.35 + 0, -0.05 + i * 0.035);
      b.pon(or, G.tubo([[0.12, 0.28, 0.08], [0.25, 0.4, 0.05], [0.18, 0.6, 0.0], [0.05, 0.6, 0.0]], 0.02, 16, 8), 0, 0, 0);
      b.pon(cromo(), G.cil(0.008, 0.015, 0.05, 8), 0.28, 0.42, 0.06, { rz: -0.4 });
      b.agarre = { pos: [0.12, 0.35, 0], eje: [0, 1, 0] };
    }
  },
};
// Arpa de pie: columna, caja de resonancia inclinada, cuello curvo y cuerdas rectas (la lira va en la función de arriba)
FAMILIAS.mus_arpa = ((orig) => (b, p, R) => {
  if (p.tipo === "lira") return orig(b, p, R);
  const mad = M("madera_pulida", p.color || "#a06a32"), H = p.alto ?? 1.7, D = p.largo ?? 0.75;
  const xc = -D / 2;
  b.pon(mad, G.caja(D * 0.55, 0.08, 0.36, 0.02), xc + D * 0.22, 0.04, 0);
  // columna vertical adelante
  b.pon(mad, G.torno([[0.045, 0], [0.05, 0.1], [0.035, H * 0.5], [0.04, H * 0.8], [0.06, H * 0.86], [0.03, H * 0.9], [0, H * 0.91]], 12), xc, 0.06, 0);
  // caja de resonancia: sube en diagonal desde la base hasta el cuello, atrás
  const A = [xc + 0.12, 0.1, 0], B = [xc + D, H * 0.78, 0];
  const d = [B[0] - A[0], B[1] - A[1], 0], Lc = Math.hypot(d[0], d[1]);
  b.pon(mad, G.cil(0.05, 0.12, Lc, 4), (A[0] + B[0]) / 2 + 0.03, (A[1] + B[1]) / 2 - 0.03, 0, { ...hacia(d) });
  // cuello curvo arriba, de la columna a la caja
  const cuello = [[xc, H * 0.93], [xc + D * 0.3, H * 0.86], [xc + D * 0.6, H * 0.92], [xc + D, H * 0.82]];
  b.pon(mad, G.tubo(cuello.map(([x, y]) => [x, y, 0]), 0.035, 24, 6), 0, 0, 0);
  const yNeck = (x) => { for (let i = 1; i < cuello.length; i++) if (x <= cuello[i][0]) { const [x0, y0] = cuello[i - 1], [x1, y1] = cuello[i], k = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * k; } return cuello[cuello.length - 1][1]; };
  for (let i = 0; i < 22; i++) {
    const k = (i + 0.5) / 22, xa = A[0] + d[0] * k, ya = A[1] + d[1] * k + 0.02, yt = yNeck(xa) - 0.03;
    if (yt - ya < 0.04) continue;
    b.pon(M("metal", i % 7 === 0 ? "#c8282c" : "#efe6cf", { r: 0.4 }), G.caja(0.0015, yt - ya, 0.0015), xa - 0.02, (ya + yt) / 2, 0);
  }
})(FAMILIAS.mus_arpa);

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("mus_guitarra", "musica", "mano", [
    ["guitarra", "guitarra acústica", L("guitarra|guitarra criolla|acoustic guitar|guitar"), "Guitarra acústica de madera con boca redonda y seis cuerdas.", {}],
    ["guitarra_electrica", "guitarra eléctrica", L("eléctrica|electric guitar"), "Guitarra eléctrica de cuerpo sólido rojo con pastillas y perillas.", { electrica: true, largoCaja: 0.44, anchoBajo: 0.33, anchoAlto: 0.25, fondo: 0.045, mat: "pintura", color: "#b52f26", mastil: 0.47 }],
    ["bajo_electrico", "bajo eléctrico", L("bajo|electric bass|bass guitar"), "Bajo eléctrico de cuatro cuerdas con mástil largo.", { electrica: true, largoCaja: 0.46, anchoBajo: 0.33, anchoAlto: 0.24, fondo: 0.045, mat: "pintura", color: "#1f3d6b", mastil: 0.66, cuerdas: 4, anchoMastil: 0.045 }],
    ["charango", "charango", L("charango andino|charango"), "Charango andino pequeño de diez cuerdas y caja de madera.", { largoCaja: 0.26, anchoBajo: 0.17, anchoAlto: 0.13, fondo: 0.07, mastil: 0.3, cuerdas: 10, anchoMastil: 0.045, color: "#7a4a24", colorTapa: "#d9b07a" }],
    ["ukelele", "ukelele", L("ukulele|ukelele"), "Ukelele pequeño de cuatro cuerdas.", { largoCaja: 0.24, anchoBajo: 0.18, anchoAlto: 0.14, fondo: 0.06, mastil: 0.22, cuerdas: 4, anchoMastil: 0.036, color: "#b8763a", colorTapa: "#e0b47a" }],
  ]),
  ...lote("mus_violin", "musica", "mano", [
    ["violin", "violín", L("violin|violín con arco|fiddle"), "Violín de madera barnizada con su arco al lado.", {}],
    ["violonchelo", "violonchelo", L("chelo|cello"), "Violonchelo de pie sobre su pica, con arco.", { escala: 2.1, pica: true }, "suelo"],
    ["contrabajo", "contrabajo", L("bajo de pie|double bass|upright bass"), "Contrabajo grande de madera sobre su pica, con arco.", { escala: 3.1, pica: true, color: "#6b2f12", hombros: 0.78 }, "suelo"],
  ]),
  ...lote("mus_arpa", "musica", "suelo", [
    ["arpa", "arpa", L("arpa de pie|harp"), "Arpa de pie de madera con columna, cuello curvo y cuerdas.", {}],
    ["arpa_andina", "arpa andina", L("arpa peruana|andean harp"), "Arpa andina más baja y de caja ancha.", { alto: 1.3, largo: 0.6, color: "#c48a4a" }],
    ["lira", "lira", L("arpa de David|lira antigua|lyre|kinnor"), "Lira antigua de madera con dos brazos y siete cuerdas, como la del rey David.", { tipo: "lira" }, "mano"],
  ]),
  ...lote("mus_tambor", "musica", "suelo", [
    ["cajon_peruano", "cajón peruano", L("cajón|cajón flamenco|cajon"), "Cajón peruano de madera con tapa de golpe y boca atrás.", { tipo: "cajon" }],
    ["bombo", "bombo", L("bombo de banda|bass drum"), "Bombo grande de banda apoyado de lado.", { tipo: "bombo", color: "#1f3d8a" }],
    ["tarola", "tarola", L("caja|redoblante|snare drum"), "Tarola sobre su trípode con dos baquetas.", { tipo: "tarola", mat: "cromo", color: "#d3d7db" }],
    ["bongos", "bongós", L("bongo|bongos"), "Par de bongós unidos de madera.", { tipo: "bongos", mat: "madera_pulida", color: "#a0602f" }, "mano"],
    ["conga", "conga", L("tumbadora|conga drum"), "Conga alta de madera con parche y tensores.", { tipo: "conga", mat: "madera_pulida", color: "#8a4a20" }],
    ["bateria", "batería", L("batería de música|drum kit|drum set"), "Batería completa con bombo, tarola, toms, platillos y banquito.", { tipo: "bateria", color: "#2a2f8a" }],
    ["pandereta", "pandereta", L("pandero|tambourine"), "Pandereta de madera con parche y sonajas metálicas.", { tipo: "pandereta" }, "mano"],
    ["platillo", "platillo con pie", L("címbalo|cymbal"), "Platillo dorado sobre su pie.", { tipo: "platillo" }],
  ]),
  ...lote("mus_mano", "musica", "mano", [
    ["maracas", "maracas", L("maraca|maracas"), "Par de maracas de colores con mango de madera.", { tipo: "maracas" }],
    ["triangulo_musical", "triángulo", L("triángulo de percusión|triangle"), "Triángulo de metal con su varilla.", { tipo: "triangulo" }],
    ["armonica", "armónica", L("rondín|harmonica"), "Armónica metálica de diez agujeros.", { tipo: "armonica" }],
    ["metronomo", "metrónomo", L("metronome"), "Metrónomo de madera en forma de pirámide con péndulo.", { tipo: "metronomo" }, "mesa"],
    ["audifonos", "audífonos", L("auriculares|cascos|headphones"), "Audífonos de diadema con almohadillas.", { tipo: "audifonos" }, "cabeza"],
    ["microfono", "micrófono", L("micro|microphone|mic"), "Micrófono de mano con rejilla metálica.", { tipo: "microfono" }],
    ["microfono_pie", "micrófono con pie", L("pedestal de micrófono|mic stand"), "Micrófono sobre su pie de trípode.", { tipo: "pie_microfono" }, "suelo"],
    ["atril", "atril con partitura", L("atril|music stand"), "Atril metálico con una partitura abierta.", { tipo: "atril" }, "suelo"],
    ["parlante", "parlante", L("altavoz|bafle|speaker"), "Parlante de caja negra con woofer y tweeter.", { tipo: "parlante" }, "suelo"],
    ["parlante_chico", "parlante de escritorio", L("parlante pequeño|bookshelf speaker"), "Parlante pequeño para escritorio.", { tipo: "parlante", alto: 0.25 }, "mesa"],
    ["shofar", "shofar", L("cuerno de carnero|trompeta de cuerno|shofar|ram's horn"), "Shofar: cuerno de carnero curvo que se toca como trompeta, para escenas bíblicas.", { tipo: "shofar" }],
  ]),
  ...lote("mus_xilofono", "musica", "suelo", [
    ["xilofono", "xilófono", L("xilofón|xylophone"), "Xilófono de láminas de madera sobre pie, con dos baquetas.", {}],
    ["marimba", "marimba", L("marimba con tubos|marimba"), "Marimba de madera con tubos resonadores debajo de cada lámina.", { barras: 20, tubos: true, alto: 0.85, color: "#9a5a2a" }],
  ]),
  ...lote("mus_piano", "musica", "suelo", [
    ["piano", "piano vertical", L("piano|upright piano"), "Piano vertical negro con teclado y pedales dorados.", { tipo: "vertical" }],
    ["piano_cola", "piano de cola", L("piano de concierto|grand piano"), "Piano de cola negro con la tapa abierta.", { tipo: "cola" }],
    ["piano_madera", "piano de madera", L("piano antiguo|wooden piano"), "Piano vertical de madera marrón.", { tipo: "vertical", color: "#5a3620" }],
    ["teclado_musical", "teclado electrónico", L("órgano|keyboard|teclado musical"), "Teclado electrónico sobre soporte en X.", { tipo: "teclado" }],
    ["acordeon", "acordeón", L("acordeon|accordion"), "Acordeón rojo con fuelle, teclas y botones.", { tipo: "acordeon" }, "mano"],
  ]),
  ...lote("mus_viento", "musica", "mano", [
    ["flauta_traversa", "flauta traversa", L("flauta|flauta plateada|flute"), "Flauta traversa plateada con llaves.", { tipo: "flauta" }],
    ["flauta_dulce", "flauta dulce", L("flauta de colegio|recorder"), "Flauta dulce de plástico de colegio con agujeros.", { tipo: "flauta_dulce" }],
    ["quena", "quena", L("quena andina|kena|andean flute"), "Quena andina de caña con agujeros y franjas tejidas.", { tipo: "quena" }],
    ["clarinete", "clarinete", L("clarinet"), "Clarinete negro con anillos plateados y campana.", { tipo: "clarinete" }],
    ["zampona", "zampoña", L("siku|antara|flauta de pan|panpipes"), "Zampoña de cañas de distinto largo atadas con cinta roja.", { tipo: "zampona" }],
    ["zampona_doble", "zampoña grande", L("siku grande|large panpipes"), "Zampoña grande de trece cañas.", { tipo: "zampona", tubos: 13 }],
    ["saxofon", "saxofón", L("saxo|saxophone|sax"), "Saxofón dorado con campana y llaves.", { tipo: "saxofon" }],
    ["trompeta", "trompeta", L("trumpet"), "Trompeta dorada de tres pistones.", { tipo: "trompeta" }],
    ["trombon", "trombón", L("trombón de vara|trombone"), "Trombón dorado con vara larga y campana.", { tipo: "trombon" }],
    ["tuba", "tuba", L("bombardino|tuba"), "Tuba grande dorada con campana hacia arriba.", { tipo: "tuba" }, "suelo"],
  ]),
];
export { FAMILIAS };
