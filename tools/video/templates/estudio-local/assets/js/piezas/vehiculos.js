/* Piezas: vehículos de tierra, agua y aire, sin formas de marca ni logos.
 * Convención: +Z es la nariz / el frente, ruedas apoyadas en y = 0, medidas reales en metros. */
import { THREE, G, M, PI, TAU, lote, rueda, lerp } from "./base.js";

// ── Ayudas ────────────────────────────────────────────────────────────────
const vidrioOsc = () => M("plastico", "#1c2733", { r: 0.08 });
const farol = (c = "#fff4d6", k = 0.9) => M("luz", c, { emisivo: k });
const goma = () => M("goma", "#1d1d1f");
// Perfil lateral (z, y) extruido a lo ancho (X): ry = -PI/2 lleva la x del perfil a +Z.
function lado(b, mat, pts, ancho, x = 0, y = 0, z = 0, bisel = 0) {
  b.pon(mat, G.extru(pts, ancho, bisel), x, y, z, { ry: -PI / 2 });
}
/** Casco de bote (superficie abierta, material de doble cara). popa: ancho relativo en la popa (0 = en punta). */
function casco(L, B, D, o = {}) {
  const popa = o.popa ?? 0, e = o.e ?? 1.6, sube = o.sube ?? 0.15 * D, quilla = o.quilla ?? 0.35;
  return G.propia("casco" + [L, B, D, popa, e, sube, quilla, o.subePopa || 0].join(","), () => {
    const N = 28, S = 14, pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N, z = -L / 2 + L * k;
      const proa = k > 0.5 ? 1 - Math.pow((k - 0.5) / 0.5, 2) : popa + (1 - popa) * (1 - Math.pow((0.5 - k) / 0.5, 2.4));
      const w = (B / 2) * Math.max(0.015, Math.sqrt(Math.max(0, proa)));
      const borda = D + sube * Math.pow(Math.max(0, (k - 0.55) / 0.45), 2) + (o.subePopa || 0) * Math.pow(Math.max(0, (0.35 - k) / 0.35), 2);
      const ext = Math.abs(2 * k - 1);
      const fondo = D * quilla * Math.pow(Math.max(0, (ext - (popa > 0 && k < 0.5 ? 1 : 0.55)) / 0.45), 2);
      for (let j = 0; j <= S; j++) {
        const s = -1 + (2 * j) / S;
        pos.push(w * s, fondo + (borda - fondo) * Math.pow(Math.abs(s), e), z);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) {
      const a = i * (S + 1) + j, c = a + S + 1;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
    if (popa > 0) { // espejo de popa
      const c0 = pos.length / 3;
      pos.push(0, D * 0.9, -L / 2);
      for (let j = 0; j < S; j++) idx.push(c0, j + 1, j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
/** Tubo de radio variable por puntos [[x, y, z, r], …] (fardo de totora, fuselaje curvo) */
function loft(clave, pts, seg = 12) {
  return G.propia("loft:" + clave, () => {
    const pos = [], idx = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]);
      const a = new THREE.Vector3(...pts[Math.max(0, i - 1)].slice(0, 3)), c = new THREE.Vector3(...pts[Math.min(n - 1, i + 1)].slice(0, 3));
      const t = c.sub(a).normalize(), lado = new THREE.Vector3(1, 0, 0), arr = new THREE.Vector3().crossVectors(t, lado).normalize();
      const l2 = new THREE.Vector3().crossVectors(arr, t).normalize();
      for (let j = 0; j <= seg; j++) {
        const ang = (j / seg) * TAU, r = pts[i][3];
        pos.push(p.x + (l2.x * Math.cos(ang) + arr.x * Math.sin(ang)) * r, p.y + (l2.y * Math.cos(ang) + arr.y * Math.sin(ang)) * r, p.z + (l2.z * Math.cos(ang) + arr.z * Math.sin(ang)) * r);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, c = a + seg + 1;
      idx.push(a, a + 1, c, a + 1, c + 1, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
// Rueda de madera con rayos (carretas)
function ruedaMadera(b, x, y, z, r, ancho, rayos = 10, maciza = false) {
  const mad = M("madera", "#7a5432"), hie = M("hierro", "#3a3a3a");
  b.pon(hie, G.toro(r - 0.025, 0.028, 6, 28), x, y, z, { ry: PI / 2 });
  if (maciza) { b.pon(M("madera", "#8a6440"), G.cil(r - 0.02, r - 0.02, ancho, 24), x, y, z, { rz: PI / 2 }); }
  else {
    b.pon(mad, G.toro(r - 0.07, 0.04, 6, 28), x, y, z, { ry: PI / 2 });
    for (let i = 0; i < rayos; i++) b.pon(mad, G.caja(0.035, r * 1.8, 0.035), x, y, z, { rx: (i / rayos) * PI });
  }
  b.pon(mad, G.cil(r * 0.16, r * 0.16, ancho * 1.4, 12), x, y, z, { rz: PI / 2 });
}

// ── Familias ──────────────────────────────────────────────────────────────
const AUTOS = {
  sedan: { L: 4.5, W: 1.8, r: 0.33, cl: 0.2, hb: 0.6, hc: 0.5, zr: -0.3, zf: 0.17, a: 0.17, c: 0.13 },
  hatch: { L: 4.0, W: 1.75, r: 0.32, cl: 0.2, hb: 0.6, hc: 0.55, zr: -0.47, zf: 0.15, a: 0.17, c: 0.07 },
  familiar: { L: 4.7, W: 1.8, r: 0.33, cl: 0.2, hb: 0.6, hc: 0.53, zr: -0.47, zf: 0.17, a: 0.16, c: 0.03 },
  suv: { L: 4.6, W: 1.9, r: 0.38, cl: 0.28, hb: 0.75, hc: 0.62, zr: -0.46, zf: 0.2, a: 0.12, c: 0.03 },
  pickup: { L: 5.2, W: 1.9, r: 0.38, cl: 0.3, hb: 0.72, hc: 0.6, zr: -0.08, zf: 0.22, a: 0.1, c: 0.02 },
  compacto: { L: 3.3, W: 1.65, r: 0.29, cl: 0.17, hb: 0.6, hc: 0.65, zr: -0.47, zf: 0.2, a: 0.18, c: 0.04 },
  clasico: { L: 4.4, W: 1.75, r: 0.33, cl: 0.25, hb: 0.6, hc: 0.47, zr: -0.2, zf: 0.12, a: 0.12, c: 0.15 },
  carrera: { L: 4.4, W: 1.95, r: 0.33, cl: 0.1, hb: 0.5, hc: 0.4, zr: -0.25, zf: 0.12, a: 0.22, c: 0.2 },
  convertible: { L: 4.3, W: 1.8, r: 0.33, cl: 0.17, hb: 0.58, hc: 0, zr: -0.25, zf: 0.12, a: 0.06, c: 0 },
  combi: { L: 4.7, W: 1.85, r: 0.33, cl: 0.22, hb: 0.85, hc: 0.95, zr: -0.49, zf: 0.45, a: 0.06, c: 0.01 },
};
const FAMILIAS = {
  auto(b, p, R) {
    const d = { ...AUTOS[p.tipo || "sedan"], ...(p.medidas || {}) }, { L, W, r, cl, hb, hc } = d;
    const pint = M("pintura", p.color || "#2f5d9a"), neg = M("plastico", "#202124", { r: 0.5 }), cro = M("cromo", "#d6d9dc");
    const y1 = cl + hb, radio = p.tipo === "clasico" ? 0.24 : p.tipo === "combi" ? 0.2 : 0.12;
    b.pon(pint, G.caja(W, hb, L, radio), 0, cl + hb / 2, 0);
    // cabina: vidrio oscuro + techo + pilares
    const zr = d.zr * L, zf = d.zf * L, a = d.a * L, c = d.c * L;
    if (hc > 0) {
      const wc = W * 0.84;
      lado(b, vidrioOsc(), [[zr, 0], [zf, 0], [zf - a, hc], [zr + c, hc]], wc, 0, y1 - 0.02, 0, 0.03);
      b.pon(pint, G.caja(wc + 0.07, 0.05, Math.max(0.2, zf - a - zr - c), 0.02), 0, y1 + hc + 0.01, (zf - a + zr + c) / 2);
      for (const sx of [-1, 1]) {
        const x = sx * (wc / 2 + 0.025);
        b.pon(pint, G.barra([x, y1, zf], [x, y1 + hc, zf - a], 0.045, 6), 0, 0, 0);
        b.pon(pint, G.barra([x, y1, zr], [x, y1 + hc, zr + c], 0.06, 6), 0, 0, 0);
        if (zf - zr > 1.6) b.pon(pint, G.caja(0.04, hc, 0.1), x, y1 + hc / 2, lerp(zr, zf, 0.48));
        if (p.tipo === "combi") b.pon(pint, G.caja(0.04, hc, 0.1), x, y1 + hc / 2, lerp(zr, zf, 0.2));
      }
    } else {
      // descapotable: parabrisas, asientos y volante
      b.pon(vidrioOsc(), G.caja(W * 0.82, 0.32, 0.04), 0, y1 + 0.14, zf - 0.08, { rx: -0.5 });
      const tap = M("cuero", p.color2 || "#c9b48f");
      for (const sx of [-1, 1]) {
        b.pon(tap, G.caja(0.5, 0.12, 0.5, 0.04), sx * 0.4, y1 + 0.02, zf - 1.0);
        b.pon(tap, G.caja(0.5, 0.55, 0.12, 0.05), sx * 0.4, y1 + 0.2, zf - 1.3, { rx: -0.2 });
      }
      b.pon(neg, G.toro(0.17, 0.02, 6, 18), 0.4, y1 + 0.2, zf - 0.55, { rx: -0.9 });
      b.pon(M("plastico", "#2a2423"), G.caja(W * 0.86, 0.04, 1.4), 0, y1 - 0.01, zf - 0.9);
    }
    // ruedas
    const xr = W / 2 - 0.09, zw = L * (p.tipo === "combi" ? 0.36 : 0.32);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rueda(b, sx * xr, r, sz * zw, r, 0.22, { aro: p.aro || "#bfc4c9" });
    if (p.tipo === "clasico") for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(pint, G.esf(r * 1.25, 16, 10), sx * (W / 2 - 0.12), r * 1.05, sz * zw, { s: [0.55, 0.75, 1.2] });
    // paragolpes, parrilla, faros, placa
    for (const sz of [-1, 1]) b.pon(p.tipo === "clasico" ? cro : neg, G.caja(W + 0.04, 0.14, 0.12, 0.05), 0, cl + 0.12, sz * (L / 2 + 0.02));
    b.pon(neg, G.caja(W * 0.45, hb * 0.28, 0.04, 0.02), 0, cl + hb * 0.55, L / 2 + 0.005);
    b.pon(M("mate", "#f2f2ee"), G.caja(0.36, 0.11, 0.02), 0, cl + 0.12, -L / 2 - 0.08);
    for (const sx of [-1, 1]) {
      if (p.tipo === "clasico") b.pon(farol(), G.esf(0.1, 12, 8), sx * W * 0.33, cl + hb * 0.62, L / 2 - 0.02);
      else b.pon(farol(), G.caja(0.32, 0.1, 0.05, 0.02), sx * (W / 2 - 0.25), cl + hb * 0.68, L / 2 - 0.0);
      b.pon(farol("#c41d1d", 0.6), G.caja(0.28, 0.1, 0.05, 0.02), sx * (W / 2 - 0.22), cl + hb * 0.68, -L / 2);
      if (hc > 0) b.pon(pint, G.caja(0.12, 0.08, 0.06, 0.02), sx * (W / 2 + 0.03), y1 + 0.05, zf - 0.15);
    }
    if (p.tipo === "pickup") {
      const zb0 = -L / 2, zb1 = zr - 0.05, lb = zb1 - zb0;
      for (const sx of [-1, 1]) b.pon(pint, G.caja(0.06, 0.45, lb, 0.02), sx * (W / 2 - 0.03), y1 + 0.2, (zb0 + zb1) / 2);
      b.pon(pint, G.caja(W, 0.45, 0.06, 0.02), 0, y1 + 0.2, zb0 + 0.03);
      b.pon(neg, G.caja(W - 0.12, 0.03, lb - 0.06), 0, y1 + 0.0, (zb0 + zb1) / 2);
      if (p.carga) for (let i = 0; i < 3; i++) b.pon(M("papel", "#b48a5a"), G.caja(0.5, 0.4, 0.5, 0.01), (i - 1) * 0.55, y1 + 0.22, zb0 + 0.5);
    }
    if (p.tipo === "carrera") {
      b.pon(neg, G.caja(W * 0.9, 0.04, 0.32), 0, y1 + 0.32, -L / 2 + 0.25);
      for (const sx of [-1, 1]) b.pon(neg, G.caja(0.04, 0.3, 0.2), sx * W * 0.35, y1 + 0.16, -L / 2 + 0.25);
      b.pon(M("pintura", p.color2 || "#f4f4f2"), G.caja(0.35, 0.012, L * 0.98), 0, y1 + 0.003, 0);
      for (const sx of [-1, 1]) b.pon(M("pintura", "#f4f4f2"), G.cil(0.28, 0.28, 0.01, 24), sx * (W / 2 + 0.001), cl + hb * 0.55, 0.15, { rz: PI / 2 });
    }
    if (p.taxi) {
      b.pon(M("plastico", "#f6f1d0"), G.caja(0.55, 0.16, 0.22, 0.04), 0, y1 + hc + 0.12, (zf - a + zr + c) / 2);
      b.pon(M("pintura", "#151515"), G.caja(W + 0.005, 0.07, L * 0.6), 0, cl + hb * 0.45, 0);
    }
    if (p.parrilla) { // canastilla de techo
      for (const sx of [-1, 1]) b.pon(neg, G.caja(0.04, 0.05, 1.6), sx * W * 0.38, y1 + hc + 0.06, -0.2);
      if (p.equipaje) b.pon(M("tela", "#3f5f7f"), G.caja(W * 0.6, 0.25, 1.1, 0.06), 0, y1 + hc + 0.2, -0.2);
    }
    if (p.tipo === "combi" && p.franja) b.pon(M("pintura", p.franja), G.caja(W + 0.005, 0.3, L - 0.3), 0, cl + hb * 0.45, 0);
    b.superficie = null;
  },

  camion(b, p, R) {
    const t = p.tipo || "caja", W = 2.4, Lc = 2.0, L = p.largo ?? 7.5, r = 0.5, cl = 0.55;
    const cab = M("pintura", p.color || "#e8e8e6"), neg = M("plastico", "#222326", { r: 0.5 }), met = M("metal", "#9aa0a6", { r: 0.4 });
    const zc = L / 2 - Lc / 2, Hc = 2.0;
    // chasis y cabina
    b.pon(neg, G.caja(1.0, 0.3, L - 0.2), 0, cl + 0.15, 0);
    b.pon(cab, G.caja(W, Hc, Lc, 0.14), 0, cl + 0.3 + Hc / 2, zc);
    b.pon(vidrioOsc(), G.caja(W - 0.2, 0.75, 0.06, 0.03), 0, cl + 0.3 + Hc * 0.72, L / 2 + 0.0);
    for (const sx of [-1, 1]) b.pon(vidrioOsc(), G.caja(0.06, 0.6, 0.9, 0.02), sx * (W / 2), cl + 0.3 + Hc * 0.72, zc + 0.3);
    b.pon(neg, G.caja(W * 0.7, 0.5, 0.05), 0, cl + 0.6, L / 2 + 0.01);
    b.pon(neg, G.caja(W + 0.05, 0.25, 0.2, 0.05), 0, cl + 0.15, L / 2 + 0.05);
    for (const sx of [-1, 1]) {
      b.pon(farol(), G.caja(0.3, 0.18, 0.05, 0.03), sx * (W / 2 - 0.3), cl + 0.55, L / 2 + 0.03);
      b.pon(neg, G.caja(0.05, 0.35, 0.18), sx * (W / 2 + 0.2), cl + 0.3 + Hc * 0.75, L / 2 - 0.25);
      b.pon(neg, G.barra([sx * W / 2, cl + 0.3 + Hc * 0.85, L / 2 - 0.3], [sx * (W / 2 + 0.2), cl + 0.3 + Hc * 0.85, L / 2 - 0.25], 0.02), 0, 0, 0);
    }
    for (const sx of [-1, 1]) {
      rueda(b, sx * (W / 2 - 0.22), r, L / 2 - 1.1, r, 0.32, { aro: "#c6c9cc" });
      for (const zz of p.ejes3 ? [-L / 2 + 1.0, -L / 2 + 2.1] : [-L / 2 + 1.3]) {
        rueda(b, sx * (W / 2 - 0.2), r, zz, r, 0.32, { aro: "#c6c9cc" });
        rueda(b, sx * (W / 2 - 0.55), r, zz, r, 0.32, { aro: "#c6c9cc" });
      }
    }
    const z0 = -L / 2, z1 = L / 2 - Lc - 0.1, lc = z1 - z0, zm = (z0 + z1) / 2, yb = cl + 0.3;
    const carga = M(p.matCarga || "pintura", p.color2 || "#f2f2f0");
    if (t === "caja" || t === "ambulancia") {
      b.pon(carga, G.caja(W + 0.05, 2.5, lc, 0.05), 0, yb + 1.25, zm);
      b.pon(met, G.caja(0.03, 2.3, 0.02), 0, yb + 1.25, z0 - 0.01);
      if (p.franja) b.pon(M("pintura", p.franja), G.caja(W + 0.06, 0.3, lc - 0.2), 0, yb + 1.1, zm);
    } else if (t === "volquete") {
      b.en(0, yb + 0.1, z0 + 0.3, { rx: -(p.inclinar ?? 0) }, () => {
        const h = 1.1, l = lc - 0.1;
        b.pon(carga, G.caja(W, 0.1, l), 0, 0.05, l / 2 - 0.3);
        for (const sx of [-1, 1]) b.pon(carga, G.extru([[0, 0], [l, 0], [l, h + 0.3], [0, h]], 0.08, 0.01), sx * W / 2, 0, -0.3, { ry: -PI / 2 });
        b.pon(carga, G.caja(W, h + 0.3, 0.1), 0, (h + 0.3) / 2, l - 0.3);
        b.pon(carga, G.caja(W, h, 0.08), 0, h / 2, -0.3);
        b.pon(M("piedra", "#8a7f72"), G.bulto(1.0, 7, 0.25, 1), 0, h * 0.75, l / 2 - 0.3, { s: [1.05, 0.4, 2.2] });
      });
    } else if (t === "cisterna") {
      b.pon(carga, G.torno([[0, 0], [0.7, 0.03], [0.95, 0.25], [1.0, 0.6], [1.0, lc - 0.6], [0.95, lc - 0.25], [0.7, lc - 0.03], [0, lc]], 24), 0, yb + 1.05, z0, { rx: PI / 2 });
      for (let i = 0; i < 3; i++) b.pon(met, G.cil(0.22, 0.22, 0.12, 14), 0, yb + 2.1, z0 + lc * (0.25 + i * 0.25));
      b.pon(met, G.caja(0.5, 0.05, lc - 0.4), 0, yb + 2.12, zm);
    } else if (t === "basura") {
      b.pon(carga, G.caja(W + 0.05, 2.4, lc - 0.6, 0.12), 0, yb + 1.2, zm + 0.3);
      b.pon(carga, G.extru([[0, 0], [0.9, 0], [0.9, 2.3], [0.2, 2.0], [0, 1.2]], W, 0.05), 0, yb, z0 + 0.6, { ry: PI / 2 });
      b.pon(neg, G.caja(W - 0.3, 0.6, 0.1), 0, yb + 0.8, z0 - 0.32);
      if (p.franja) b.pon(M("pintura", p.franja), G.caja(W + 0.06, 0.25, lc - 0.8), 0, yb + 0.9, zm + 0.3);
    } else if (t === "bomberos") {
      b.pon(carga, G.caja(W + 0.05, 1.6, lc, 0.08), 0, yb + 0.8, zm);
      for (let i = 0; i < 3; i++) b.pon(met, G.caja(0.04, 1.2, lc * 0.28), W / 2 + 0.03, yb + 0.85, z0 + lc * (0.2 + i * 0.3));
      b.en(0, yb + 1.75, zm, { rx: 0.04 }, () => {
        for (const sx of [-1, 1]) b.pon(met, G.caja(0.06, 0.1, lc + 1.2), sx * 0.35, 0, -0.3);
        for (let i = 0; i < 16; i++) b.pon(met, G.cil(0.02, 0.02, 0.7, 6), 0, 0, -0.3 - (lc + 1.2) / 2 + 0.2 + i * (lc + 0.8) / 15, { rz: PI / 2 });
      });
      b.pon(M("tela", "#d9d4c6"), G.cil(0.25, 0.25, 0.4, 16), -W / 2 + 0.3, yb + 1.85, z0 + 0.6, { rz: PI / 2 });
    } else if (t === "grua") {
      b.pon(met, G.caja(W, 0.15, lc), 0, yb + 0.08, zm);
      b.en(0, yb + 0.15, z0 + 1.0, { rx: -0.5 }, () => {
        b.pon(carga, G.caja(0.35, 0.35, 3.2, 0.03), 0, 0.2, 1.4);
        b.pon(met, G.cil(0.02, 0.02, 1.0, 6), 0, 0.2 - 0.0, -0.2, { rx: PI / 2 });
      });
      b.pon(M("hierro", "#2b2b2b"), G.barra([0, yb + 0.6, z0 + 0.2], [0, yb - 0.1, z0 - 0.2], 0.03), 0, 0, 0);
      b.pon(M("hierro", "#2b2b2b"), G.toro(0.1, 0.025, 6, 14, PI * 1.5), 0, yb - 0.15, z0 - 0.25, { ry: PI / 2 });
    } else if (t === "mezcladora") {
      b.pon(met, G.caja(W - 0.4, 0.15, lc), 0, yb + 0.08, zm);
      b.en(0, yb + 1.15, zm - 0.1, { rx: PI / 2 - 0.25 }, () => {
        b.pon(carga, G.torno([[0.35, 0], [0.9, 0.5], [1.1, 1.3], [1.05, 2.4], [0.55, lc - 0.4], [0.4, lc - 0.3]], 24), 0, -lc / 2 + 0.1, 0);
        for (let i = 0; i < 3; i++) b.pon(M("pintura", p.franja || "#e2552d"), G.toro(1.07, 0.03, 4, 30), 0, -lc / 2 + 1.3 + i * 0.5, 0, { rx: PI / 2 });
      });
      b.pon(met, G.cil(0.25, 0.15, 0.5, 10, true), 0, yb + 0.8, z0 - 0.0, { rx: 0.9 });
    }
    if (p.sirena || t === "bomberos" || t === "ambulancia") {
      b.pon(M("plastico", "#e6e6e6"), G.caja(1.3, 0.12, 0.3, 0.04), 0, cl + 0.3 + Hc + 0.06, zc + 0.5);
      for (const sx of [-1, 1]) b.pon(M("luz", sx > 0 ? "#ff3030" : "#3060ff", { emisivo: 1.2 }), G.caja(0.5, 0.11, 0.26, 0.04), sx * 0.33, cl + 0.3 + Hc + 0.13, zc + 0.5);
    }
    if (t === "ambulancia") for (const sx of [-1, 1]) {
      b.pon(M("pintura", "#1f9d55"), G.caja(0.01, 0.5, 0.16), sx * (W / 2 + 0.03), yb + 1.6, zm);
      b.pon(M("pintura", "#1f9d55"), G.caja(0.01, 0.16, 0.5), sx * (W / 2 + 0.03), yb + 1.6, zm);
    }
  },

  bus(b, p, R) {
    const t = p.tipo || "urbano", L = p.largo ?? 11, W = 2.5, H = p.alto ?? 3.0, r = 0.5, cl = 0.35;
    const pint = M("pintura", p.color || "#e9e6dc"), neg = M("plastico", "#222326", { r: 0.5 }), vid = vidrioOsc();
    const nariz = t === "escolar" ? 1.2 : 0;
    b.pon(pint, G.caja(W, H - cl, L - nariz, 0.18), 0, cl + (H - cl) / 2, -nariz / 2);
    if (nariz) {
      b.pon(pint, G.caja(W * 0.85, 1.0, nariz + 0.2, 0.12), 0, cl + 0.6, L / 2 - nariz / 2);
      b.pon(neg, G.caja(W * 0.5, 0.5, 0.05), 0, cl + 0.6, L / 2 + 0.02);
    }
    const pisos = t === "dos_pisos" ? 2 : 1, hv = t === "minibus" ? 0.75 : 0.95;
    for (let k = 0; k < pisos; k++) {
      const yv = cl + (H - cl) * (pisos === 2 ? 0.37 + k * 0.42 : 0.66);
      for (const sx of [-1, 1]) b.pon(vid, G.caja(0.04, hv, L - nariz - 0.7), sx * (W / 2 + 0.005), yv, -nariz / 2 - 0.1);
      for (const sx of [-1, 1]) for (let i = 0; i < Math.floor((L - nariz) / 1.2); i++) b.pon(pint, G.caja(0.05, hv, 0.07), sx * (W / 2 + 0.01), yv, -L / 2 + 0.6 + i * 1.2);
      b.pon(vid, G.caja(W - 0.3, k === 0 && pisos === 1 ? 1.3 : hv, 0.05), 0, k === 0 && pisos === 1 ? cl + (H - cl) * 0.62 : yv, L / 2 - nariz + 0.0);
    }
    if (nariz) b.pon(vid, G.caja(W - 0.3, 0.9, 0.05), 0, cl + (H - cl) * 0.66, L / 2 - nariz);
    b.pon(vid, G.caja(0.04, H - cl - 0.4, 0.9), W / 2 + 0.006, cl + (H - cl) / 2 + 0.1, L / 2 - nariz - 0.9);
    if (t === "urbano" || t === "dos_pisos") b.pon(vid, G.caja(0.04, H - cl - 0.4, 1.0), W / 2 + 0.006, cl + (H - cl) / 2 + 0.1, -0.5);
    if (p.franja) b.pon(M("pintura", p.franja), G.caja(W + 0.01, 0.22, L - nariz - 0.1), 0, cl + 0.5, -nariz / 2);
    for (const sx of [-1, 1]) {
      rueda(b, sx * (W / 2 - 0.2), r, L / 2 - nariz - 1.6, r, 0.32);
      rueda(b, sx * (W / 2 - 0.2), r, -L / 2 + 2.4, r, 0.32);
      b.pon(farol(), G.caja(0.28, 0.16, 0.05, 0.03), sx * (W / 2 - 0.3), cl + 0.5, L / 2 + 0.01);
      b.pon(farol("#c41d1d", 0.6), G.caja(0.2, 0.3, 0.05, 0.03), sx * (W / 2 - 0.25), cl + 0.7, -L / 2 - nariz / 2 - 0.0);
    }
    b.pon(neg, G.caja(W + 0.04, 0.25, 0.15, 0.05), 0, cl + 0.15, L / 2 + 0.05);
    b.pon(neg, G.caja(W + 0.04, 0.25, 0.15, 0.05), 0, cl + 0.15, -L / 2 - 0.05);
    b.pon(M("pantalla", "#ffb020", { emisivo: 0.7 }), G.caja(W * 0.6, 0.22, 0.04), 0, H - 0.25, L / 2 - nariz + 0.02);
    if (t === "escolar") b.pon(neg, G.caja(W + 0.01, 0.07, L - nariz - 0.2), 0, cl + (H - cl) * 0.4, -nariz / 2);
  },

  maquina(b, p, R) {
    const t = p.tipo || "tractor", pint = M("pintura", p.color || "#c43a2a"), neg = M("plastico", "#232426", { r: 0.5 }), met = M("metal", "#8d939a", { r: 0.45 });
    if (t === "tractor") {
      const k = p.escalaT ?? 1;
      b.en(0, 0, 0, { s: k }, () => {
        b.pon(pint, G.caja(0.8, 0.75, 1.9, 0.08), 0, 1.05, 0.55);
        b.pon(neg, G.caja(0.7, 0.5, 0.05), 0, 1.0, 1.51);
        b.pon(pint, G.caja(1.0, 0.5, 1.0, 0.06), 0, 0.95, -0.7);
        for (const sx of [-1, 1]) {
          rueda(b, sx * 0.85, 0.75, -0.75, 0.75, 0.45, { aro: p.aro || "#e2c13a" });
          rueda(b, sx * 0.65, 0.45, 1.05, 0.45, 0.28, { aro: p.aro || "#e2c13a" });
          b.pon(pint, G.caja(0.5, 0.06, 1.0, 0.02), sx * 0.85, 1.55, -0.75);
        }
        // cabina abierta con techo
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(neg, G.caja(0.06, 1.2, 0.06), sx * 0.55, 1.75, -0.7 + sz * 0.5);
        b.pon(pint, G.caja(1.3, 0.08, 1.3, 0.03), 0, 2.38, -0.7);
        b.pon(vidrioOsc(), G.caja(1.1, 0.9, 0.03), 0, 1.75, -0.2);
        b.pon(neg, G.caja(0.45, 0.12, 0.45, 0.04), 0, 1.3, -0.9);
        b.pon(neg, G.toro(0.18, 0.02, 6, 16), 0, 1.6, -0.45, { rx: -0.8 });
        b.pon(met, G.cil(0.05, 0.05, 0.9, 8), 0.25, 1.75, 1.2);
      });
    } else if (t === "excavadora") {
      const amar = M("pintura", p.color || "#e8b417");
      for (const sx of [-1, 1]) {
        b.pon(neg, G.caja(0.6, 0.75, 3.6, 0.3), sx * 1.15, 0.38, 0);
        for (let i = 0; i < 5; i++) b.pon(met, G.cil(0.2, 0.2, 0.62, 10), sx * 1.15, 0.3, -1.3 + i * 0.65, { rz: PI / 2 });
      }
      b.pon(met, G.caja(1.8, 0.3, 2.6), 0, 0.6, 0);
      b.pon(amar, G.caja(2.5, 0.9, 2.8, 0.08), 0, 1.25, -0.3);
      b.pon(amar, G.caja(1.0, 1.4, 1.2, 0.08), -0.65, 2.3, 0.4);
      b.pon(vidrioOsc(), G.caja(0.9, 0.9, 0.04), -0.65, 2.45, 1.0);
      b.pon(vidrioOsc(), G.caja(0.04, 0.8, 0.9), -0.12, 2.45, 0.4);
      b.en(0.4, 1.7, 0.6, { rx: -0.75 }, () => {
        b.pon(amar, G.caja(0.35, 0.4, 3.0, 0.05), 0, 0, 1.4);
        b.en(0, 0, 2.85, { rx: 1.9 }, () => {
          b.pon(amar, G.caja(0.3, 0.3, 2.0, 0.04), 0, 0, 0.95);
          b.en(0, 0, 1.95, { rx: 0.4 }, () => {
            b.pon(met, G.extru([[0, 0], [0.7, 0], [0.75, -0.4], [0.2, -0.6]], 0.8, 0.02), 0, 0, 0, { ry: -PI / 2 });
          });
        });
      });
      b.pon(met, G.cil(0.08, 0.08, 1.5, 8), 0.4, 2.3, -0.4, { rx: -0.6 });
    } else if (t === "montacargas") {
      const amar = M("pintura", p.color || "#e8a817");
      b.pon(amar, G.caja(1.1, 0.8, 1.9, 0.08), 0, 0.65, -0.2);
      b.pon(neg, G.caja(1.0, 0.5, 0.5, 0.1), 0, 0.85, -1.05);
      for (const sx of [-1, 1]) {
        rueda(b, sx * 0.48, 0.32, 0.45, 0.32, 0.28);
        rueda(b, sx * 0.45, 0.26, -0.75, 0.26, 0.22);
        for (const sz of [-1, 1]) b.pon(neg, G.caja(0.05, 1.2, 0.05), sx * 0.48, 1.65, -0.2 + sz * 0.55);
        b.pon(met, G.caja(0.09, 2.4, 0.12), sx * 0.35, 1.2, 0.85);
        b.pon(met, G.caja(0.1, 0.04, 1.1), sx * 0.25, 0.12, 1.4);
        b.pon(met, G.caja(0.1, 0.6, 0.04), sx * 0.25, 0.4, 0.88);
      }
      b.pon(neg, G.caja(1.05, 0.05, 1.2, 0.02), 0, 2.27, -0.2);
      b.pon(met, G.caja(0.75, 0.12, 0.06), 0, 0.7, 0.9);
      b.pon(neg, G.caja(0.45, 0.12, 0.45, 0.04), 0, 1.1, -0.4);
      b.pon(neg, G.toro(0.15, 0.02, 6, 16), 0, 1.45, 0.1, { rx: -0.7 });
      if (p.pallet) {
        b.pon(M("madera", "#b18a5a"), G.caja(1.0, 0.12, 1.1), 0, 0.2, 1.45);
        b.pon(M("papel", "#b48a5a"), G.caja(0.95, 0.7, 1.0, 0.01), 0, 0.61, 1.45);
      }
    } else if (t === "aplanadora") {
      const amar = M("pintura", p.color || "#e8b417");
      b.pon(met, G.cil(0.65, 0.65, 1.8, 24), 0, 0.65, 1.2, { rz: PI / 2 });
      b.pon(amar, G.caja(2.0, 0.3, 0.3, 0.04), 0, 1.4, 1.2);
      for (const sx of [-1, 1]) b.pon(amar, G.caja(0.1, 0.8, 0.5), sx * 0.95, 1.05, 1.2);
      b.pon(amar, G.caja(1.6, 1.0, 2.0, 0.1), 0, 1.1, -0.6);
      for (const sx of [-1, 1]) rueda(b, sx * 0.8, 0.55, -1.0, 0.55, 0.45);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(neg, G.caja(0.06, 1.1, 0.06), sx * 0.7, 2.15, -0.6 + sz * 0.6);
      b.pon(amar, G.caja(1.6, 0.08, 1.5, 0.03), 0, 2.72, -0.6);
      b.pon(neg, G.caja(0.45, 0.1, 0.45, 0.04), 0, 1.7, -0.7);
    } else if (t === "cosechadora") {
      const verde = M("pintura", p.color || "#3f8a3a");
      b.pon(verde, G.caja(2.6, 2.2, 5.0, 0.12), 0, 1.9, -0.5);
      b.pon(verde, G.caja(1.6, 1.3, 1.4, 0.08), 0, 3.6, 1.0);
      b.pon(vidrioOsc(), G.caja(1.5, 1.0, 0.04), 0, 3.65, 1.72);
      for (const sx of [-1, 1]) { rueda(b, sx * 1.2, 0.85, 1.0, 0.85, 0.6); rueda(b, sx * 1.1, 0.55, -2.4, 0.55, 0.4); }
      b.pon(met, G.caja(5.0, 0.8, 1.2, 0.05), 0, 0.6, 2.6);
      b.pon(M("pintura", "#e8b417"), G.cil(0.4, 0.4, 4.8, 16), 0, 0.85, 2.7, { rz: PI / 2 });
      b.pon(verde, G.cil(0.2, 0.2, 3.5, 10), 1.6, 3.2, -0.6, { rz: PI / 2 - 0.3 });
    }
  },

  moto(b, p, R) {
    const t = p.tipo || "moto", pint = M("pintura", p.color || "#b8262a"), neg = M("plastico", "#1d1e20", { r: 0.5 }), cro = M("cromo", "#d4d7da");
    if (t === "cuatrimoto") {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rueda(b, sx * 0.48, 0.3, sz * 0.6, 0.3, 0.26, { aro: "#888" });
      b.pon(pint, G.caja(0.7, 0.35, 1.5, 0.12), 0, 0.6, 0);
      b.pon(pint, G.caja(1.1, 0.06, 0.6, 0.03), 0, 0.72, 0.6);
      b.pon(pint, G.caja(1.1, 0.06, 0.55, 0.03), 0, 0.72, -0.62);
      b.pon(neg, G.caja(0.32, 0.12, 0.6, 0.05), 0, 0.85, -0.15);
      b.pon(neg, G.barra([0, 0.8, 0.4], [0, 1.05, 0.33], 0.025), 0, 0, 0);
      b.pon(neg, G.barra([-0.35, 1.05, 0.33], [0.35, 1.05, 0.33], 0.018), 0, 0, 0);
      b.pon(farol(), G.caja(0.3, 0.07, 0.04), 0, 0.72, 0.89);
      return;
    }
    const r = t === "scooter" ? 0.24 : 0.32, eje = t === "scooter" ? 0.62 : 0.72;
    for (const sz of [-1, 1]) rueda(b, 0, r, sz * eje, r, t === "scooter" ? 0.12 : 0.14, { aro: "#9a9ea3" });
    if (t === "scooter" || t === "mototaxi_frente") {
      b.pon(pint, G.caja(0.32, 0.12, 0.75, 0.05), 0, 0.33, -0.05);
      b.pon(pint, G.caja(0.42, 0.42, 0.75, 0.15), 0, 0.55, -0.45);
      b.pon(neg, G.caja(0.32, 0.1, 0.6, 0.05), 0, 0.81, -0.35);
      b.pon(pint, G.caja(0.4, 0.75, 0.15, 0.07), 0, 0.68, 0.42, { rx: -0.25 });
      b.pon(neg, G.barra([0, 0.4, eje], [0, 1.05, 0.5], 0.03), 0, 0, 0);
    } else {
      b.pon(cro, G.barra([0, r, eje], [0, 1.0, 0.45], 0.03), 0, 0, 0);
      b.pon(neg, G.barra([0, 0.45, 0.35], [0, 0.4, -0.35], 0.04), 0, 0, 0);
      b.pon(neg, G.barra([0, 0.4, -0.3], [0, r, -eje], 0.03), 0, 0, 0);
      b.pon(cro, G.caja(0.28, 0.28, 0.35, 0.06), 0, 0.42, 0.05);
      b.pon(pint, G.caja(0.32, 0.22, 0.5, 0.1), 0, 0.82, 0.18);
      b.pon(neg, G.caja(0.28, 0.1, 0.6, 0.05), 0, 0.8, -0.32);
      b.pon(pint, G.caja(0.18, 0.06, 0.4, 0.03), 0, r + 0.32, -eje + 0.15);
      b.pon(cro, G.barra([0.14, 0.35, -0.05], [0.16, 0.45, -0.75], 0.04), 0, 0, 0);
      if (p.carenado) b.pon(pint, G.caja(0.4, 0.5, 0.4, 0.15), 0, 0.82, 0.5, { rx: -0.4 });
    }
    b.pon(neg, G.barra([-0.35, 1.05, 0.45], [0.35, 1.05, 0.45], 0.017), 0, 0, 0);
    b.pon(farol(), G.cil(0.08, 0.08, 0.06, 14), 0, 0.92, 0.6, { rx: PI / 2 });
    b.pon(farol("#c41d1d", 0.6), G.caja(0.1, 0.05, 0.03), 0, 0.72, -0.7);
    if (p.caja) b.pon(M("plastico", "#2a2a2a"), G.caja(0.4, 0.35, 0.4, 0.05), 0, 0.98, -0.6);
  },

  mototaxi(b, p, R) {
    const pint = M("pintura", p.color || "#c62828"), neg = M("plastico", "#1d1e20", { r: 0.5 }), toldo = M("tela", p.color2 || "#1f4f8f");
    rueda(b, 0, 0.27, 1.05, 0.27, 0.13);
    for (const sx of [-1, 1]) rueda(b, sx * 0.62, 0.27, -0.6, 0.27, 0.14);
    b.pon(M("cromo", "#cfd2d5"), G.barra([0, 0.27, 1.05], [0, 1.05, 0.85], 0.03), 0, 0, 0);
    b.pon(pint, G.caja(0.35, 0.4, 0.4, 0.1), 0, 0.82, 0.86, { rx: -0.2 });
    b.pon(neg, G.barra([-0.35, 1.08, 0.8], [0.35, 1.08, 0.8], 0.017), 0, 0, 0);
    b.pon(farol(), G.cil(0.07, 0.07, 0.05, 12), 0, 0.92, 1.08, { rx: PI / 2 });
    b.pon(pint, G.caja(0.32, 0.25, 0.8, 0.08), 0, 0.45, 0.4);
    b.pon(neg, G.caja(0.3, 0.1, 0.45, 0.04), 0, 0.7, 0.35);
    // cabina de pasajeros: piso, asiento, laterales, toldo
    b.pon(pint, G.caja(1.25, 0.12, 1.0, 0.03), 0, 0.42, -0.45);
    b.pon(pint, G.caja(1.3, 0.55, 0.1, 0.03), 0, 0.7, -0.95);
    for (const sx of [-1, 1]) b.pon(pint, G.extru([[0, 0], [1.0, 0], [1.0, 0.25], [0.35, 0.4], [0, 0.4]], 0.05, 0.01), sx * 0.64, 0.45, -0.95, { ry: -PI / 2 });
    b.pon(M("cuero", "#2b2b2b"), G.caja(1.1, 0.14, 0.45, 0.05), 0, 0.62, -0.7);
    b.pon(M("cuero", "#2b2b2b"), G.caja(1.1, 0.45, 0.1, 0.05), 0, 0.95, -0.92);
    for (const sx of [-1, 1]) for (const zz of [-0.92, 0.0]) b.pon(neg, G.cil(0.018, 0.018, 1.05, 6), sx * 0.6, 1.2, zz);
    b.pon(toldo, G.caja(1.32, 0.06, 1.45, 0.02), 0, 1.75, -0.35);
    b.pon(toldo, G.caja(1.3, 0.4, 0.04), 0, 1.55, -0.98);
    b.pon(vidrioOsc(), G.caja(0.9, 0.35, 0.03), 0, 1.45, 0.25, { rx: 0.15 });
  },

  bicicleta(b, p, R) {
    const t = p.tipo || "adulto", k = p.talla ?? 1, r = 0.34 * k, cuadro = M("pintura", p.color || "#2a7a5a"), neg = M("plastico", "#1e1f21", { r: 0.5 }), met = M("metal", "#b9bec3");
    const eje = 0.52 * k, ruedaB = (z) => rueda(b, 0, r, z, r, 0.045, { aro: "#c8cbce", rayos: 12 });
    if (t === "triciclo_carga") {
      ruedaB(-0.75);
      for (const sx of [-1, 1]) rueda(b, sx * 0.42, r, 0.55, r, 0.045, { aro: "#c8cbce", rayos: 12 });
      b.pon(M("madera", "#8a6440"), G.caja(0.95, 0.5, 0.75, 0.01), 0, r + 0.35, 0.55);
      if (p.carga) for (let i = 0; i < 6; i++) b.pon(M("fruta", ["#e2b23a", "#d8452f", "#3f8a3a"][i % 3]), G.esf(0.12, 10, 8), -0.25 + (i % 3) * 0.25, r + 0.68, 0.45 + Math.floor(i / 3) * 0.22);
      b.pon(cuadro, G.barra([0, r, -0.75], [0, 0.55, -0.1], 0.025), 0, 0, 0);
      b.pon(cuadro, G.barra([0, 0.55, -0.1], [0, 0.95, -0.45], 0.025), 0, 0, 0);
      b.pon(cuadro, G.barra([0, 0.55, -0.1], [0, 0.55, 0.15], 0.025), 0, 0, 0);
      b.pon(cuadro, G.barra([0, 0.95, -0.45], [0, 0.95, 0.12], 0.02), 0, 0, 0);
      b.pon(neg, G.caja(0.14, 0.05, 0.25, 0.02), 0, 0.98, -0.45);
      b.pon(neg, G.barra([-0.3, 1.0, 0.12], [0.3, 1.0, 0.12], 0.014), 0, 0, 0);
      return;
    }
    if (t === "triciclo") {
      b.pon(cuadro, G.barra([0, 0.38, 0.3], [0, 0.6, 0.2], 0.022), 0, 0, 0);
      rueda(b, 0, 0.25, 0.32, 0.25, 0.05, { aro: "#e8e8e8" });
      for (const sx of [-1, 1]) rueda(b, sx * 0.25, 0.14, -0.25, 0.14, 0.05, { aro: "#e8e8e8" });
      b.pon(cuadro, G.barra([0, 0.38, 0.3], [0, 0.3, -0.25], 0.025), 0, 0, 0);
      b.pon(cuadro, G.cil(0.02, 0.02, 0.5, 8), 0, 0.14, -0.25, { rz: PI / 2 });
      b.pon(neg, G.caja(0.2, 0.05, 0.2, 0.03), 0, 0.42, -0.12);
      b.pon(neg, G.barra([-0.18, 0.6, 0.2], [0.18, 0.6, 0.2], 0.014), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(neg, G.caja(0.07, 0.02, 0.04), sx * 0.08, 0.25, 0.32);
      return;
    }
    const zs = t === "tandem" ? -0.95 : -eje;
    ruedaB(zs);
    ruedaB(eje);
    const ys = 0.88 * k, yh = 0.95 * k, yp = 0.3 * k;
    const sillines = t === "tandem" ? [-0.55, 0.0] : [-0.12 * k];
    // cuadro: tubo de dirección, tubo superior, diagonal, asiento, vainas
    const zd = eje - 0.08 * k, zc = t === "tandem" ? -0.35 : 0;
    b.pon(cuadro, G.barra([0, r, eje], [0, yh, zd], 0.016), 0, 0, 0);
    for (const zsil of sillines) {
      const zcen = zsil + 0.1 * k;
      b.pon(cuadro, G.barra([0, yp, zcen], [0, ys - 0.05, zsil], 0.02), 0, 0, 0);
      b.pon(cuadro, G.barra([0, ys - 0.08, zsil], [0, r, zs], 0.013), 0, 0, 0);
      b.pon(neg, G.caja(0.13, 0.05, 0.25, 0.025), 0, ys, zsil - 0.02);
      for (const sx of [-1, 1]) {
        b.pon(met, G.barra([sx * 0.03, yp, zcen], [sx * 0.05, yp + sx * 0.15, zcen + sx * 0.05], 0.009), 0, 0, 0);
        b.pon(neg, G.caja(0.09, 0.02, 0.05), sx * 0.09, yp + sx * 0.15, zcen + sx * 0.05);
      }
      b.pon(met, G.cil(0.08 * k, 0.08 * k, 0.02, 16), 0.03, yp, zcen, { rz: PI / 2 });
    }
    const zcen0 = sillines[sillines.length - 1] + 0.1 * k;
    b.pon(cuadro, G.barra([0, yh - 0.12 * k, zd - 0.02], [0, ys - 0.12, sillines[0] + 0.02], 0.019), 0, 0, 0);
    b.pon(cuadro, G.barra([0, yh - 0.2 * k, zd - 0.02], [0, yp, zcen0], 0.022), 0, 0, 0);
    b.pon(cuadro, G.barra([0, yp, sillines[0] + 0.1 * k], [0, r, zs], 0.012), 0, 0, 0);
    b.pon(neg, G.barra([-0.27 * k, yh + 0.05, zd - 0.06], [0.27 * k, yh + 0.05, zd - 0.06], 0.013), 0, 0, 0);
    b.pon(cuadro, G.barra([0, yh, zd], [0, yh + 0.05, zd - 0.06], 0.016), 0, 0, 0);
    if (t === "tandem") b.pon(neg, G.barra([-0.22, ys + 0.08, -0.2], [0.22, ys + 0.08, -0.2], 0.012), 0, 0, 0);
    if (p.canasta) b.pon(M("mimbre", "#b89462"), G.caja(0.35, 0.22, 0.28, 0.02), 0, yh - 0.1, eje + 0.12);
    if (p.ruedines) for (const sx of [-1, 1]) { b.pon(met, G.barra([0, r, zs], [sx * 0.22, 0.1, zs - 0.05], 0.01), 0, 0, 0); rueda(b, sx * 0.22, 0.07, zs - 0.05, 0.07, 0.03, { aro: "#ddd" }); }
  },

  patineta(b, p, R) {
    const t = p.tipo || "skate", neg = M("plastico", "#1f1f21", { r: 0.5 });
    if (t === "skate") {
      const tabla = M("madera_pulida", p.color || "#c9874a");
      b.pon(tabla, G.caja(0.21, 0.014, 0.6, 0.006), 0, 0.09, 0);
      for (const sz of [-1, 1]) b.pon(tabla, G.caja(0.21, 0.014, 0.12, 0.006), 0, 0.105, sz * 0.35, { rx: -sz * 0.35 });
      b.pon(M("mate", "#2a2a2a", { r: 0.95 }), G.caja(0.205, 0.002, 0.58), 0, 0.098, 0);
      for (const sz of [-1, 1]) {
        b.pon(M("metal", "#b9bec3"), G.caja(0.16, 0.035, 0.05), 0, 0.065, sz * 0.23);
        for (const sx of [-1, 1]) b.pon(M("plastico", p.color2 || "#f0e6c8"), G.cil(0.028, 0.028, 0.035, 12), sx * 0.09, 0.028, sz * 0.23, { rz: PI / 2 });
      }
      b.agarre = { pos: [0, 0.09, 0.2], eje: [0, 0, 1] };
    } else {
      const al = M("metal", p.color || "#3a8fd0");
      b.pon(al, G.caja(0.13, 0.04, 0.6, 0.015), 0, 0.09, -0.05);
      b.pon(neg, G.caja(0.12, 0.004, 0.5), 0, 0.112, -0.05);
      rueda(b, 0, 0.1, 0.34, 0.1, 0.035, { aro: "#ddd" });
      rueda(b, 0, 0.1, -0.38, 0.1, 0.035, { aro: "#ddd" });
      b.pon(al, G.barra([0, 0.1, 0.3], [0, 0.95, 0.2], 0.02), 0, 0, 0);
      b.pon(neg, G.barra([-0.22, 0.95, 0.2], [0.22, 0.95, 0.2], 0.016), 0, 0, 0);
      b.pon(al, G.caja(0.12, 0.02, 0.2, 0.01), 0, 0.15, -0.38, { rx: 0.2 });
      b.agarre = { pos: [0.18, 0.95, 0.2], eje: [1, 0, 0] };
    }
  },

  silla_ruedas(b, p, R) {
    const tela = M("tela", p.color || "#2a2d33"), met = M("metal", "#a9afb5");
    for (const sx of [-1, 1]) {
      rueda(b, sx * 0.32, 0.3, -0.12, 0.3, 0.035, { aro: "#c8cbce", rayos: 12 });
      b.pon(met, G.toro(0.27, 0.008, 4, 28), sx * 0.355, 0.3, -0.12, { ry: PI / 2 });
      rueda(b, sx * 0.24, 0.07, 0.32, 0.07, 0.03, { aro: "#ddd" });
      b.pon(met, G.barra([sx * 0.24, 0.5, 0.25], [sx * 0.24, 0.12, 0.32], 0.012), 0, 0, 0);
      b.pon(met, G.barra([sx * 0.24, 0.5, -0.2], [sx * 0.24, 0.5, 0.28], 0.012), 0, 0, 0);
      b.pon(met, G.barra([sx * 0.24, 0.3, -0.18], [sx * 0.24, 0.95, -0.24], 0.012), 0, 0, 0);
      b.pon(met, G.barra([sx * 0.24, 0.95, -0.24], [sx * 0.24, 0.98, -0.38], 0.014), 0, 0, 0);
      b.pon(met, G.barra([sx * 0.24, 0.5, 0.25], [sx * 0.2, 0.15, 0.42], 0.01), 0, 0, 0);
      b.pon(M("plastico", "#222"), G.caja(0.1, 0.012, 0.12), sx * 0.12, 0.14, 0.44);
      b.pon(M("plastico", "#222"), G.caja(0.05, 0.03, 0.3, 0.01), sx * 0.24, 0.72, 0.0);
      b.pon(met, G.cil(0.01, 0.01, 0.2, 6), sx * 0.24, 0.62, 0.12);
    }
    b.pon(tela, G.caja(0.46, 0.03, 0.42), 0, 0.51, 0.04);
    b.pon(tela, G.caja(0.46, 0.42, 0.02), 0, 0.74, -0.22, { rx: -0.08 });
  },

  tren(b, p, R) {
    const t = p.tipo || "vapor", pint = M("pintura", p.color || "#2b2b2b"), neg = M("hierro", "#1e1e20"), met = M("metal", "#9aa0a6");
    const W = 2.6, ruedasT = (zs, rr = 0.45) => { for (const z of zs) for (const sx of [-1, 1]) { b.pon(neg, G.cil(rr, rr, 0.12, 20), sx * 0.75, rr, z, { rz: PI / 2 }); b.pon(met, G.cil(rr * 0.3, rr * 0.3, 0.14, 10), sx * 0.76, rr, z, { rz: PI / 2 }); } };
    if (t === "vapor") {
      const L = 9;
      b.pon(neg, G.caja(W - 0.4, 0.4, L), 0, 1.1, 0);
      b.pon(pint, G.cil(0.85, 0.85, 5.2, 24), 0, 2.15, 1.3, { rx: PI / 2 });
      b.pon(neg, G.cil(0.86, 0.86, 0.3, 24), 0, 2.15, 3.85, { rx: PI / 2 });
      b.pon(neg, G.torno([[0.22, 0], [0.3, 0.5], [0.42, 0.8], [0.45, 0.95]], 14), 0, 2.9, 3.0);
      b.pon(M("oro", "#c9a24a"), G.semi(0.32, 14, 6), 0, 2.95, 1.6);
      b.pon(pint, G.caja(W, 2.2, 2.2, 0.06), 0, 2.4, -2.3);
      b.pon(neg, G.caja(W + 0.2, 0.12, 2.5), 0, 3.55, -2.3);
      for (const sx of [-1, 1]) b.pon(vidrioOsc(), G.caja(0.04, 0.7, 0.8), sx * W / 2, 2.8, -2.0);
      lado(b, M("hierro", "#5a2018"), [[0, 0], [0.8, 0], [0, 0.75]], 1.8, 0, 0.12, 3.9);
      b.pon(farol("#fff0c0", 1.2), G.cil(0.18, 0.18, 0.2, 14), 0, 2.85, 3.95, { rx: PI / 2 });
      ruedasT([-2.6, 0.2, 1.6, 3.0], 0.62);
      ruedasT([-3.8], 0.4);
      for (const sx of [-1, 1]) b.pon(met, G.caja(0.06, 0.12, 2.9), sx * 0.86, 0.62, 1.6);
      // ténder de carbón
      b.pon(pint, G.caja(W - 0.2, 1.5, 2.4, 0.05), 0, 1.75, -4.6 + 0.6 - 0.0);
    } else if (t === "diesel" || t === "tranvia" || t === "pasajeros" || t === "carga") {
      const L = t === "tranvia" ? 14 : t === "diesel" ? 16 : 15, H = t === "carga" ? 3.3 : 3.6;
      const caja = M("pintura", p.color || "#c9422e");
      b.pon(neg, G.caja(W - 0.3, 0.4, L - 0.4), 0, 1.0, 0);
      b.pon(caja, G.caja(W, H - 1.2, L, t === "tranvia" ? 0.4 : 0.15), 0, 1.2 + (H - 1.2) / 2, 0);
      for (const zz of [-L / 2 + 2.2, L / 2 - 2.2]) {
        b.pon(neg, G.caja(2.0, 0.5, 2.6), 0, 0.75, zz);
        ruedasT([zz - 0.8, zz + 0.8], 0.45);
      }
      if (t === "diesel") {
        for (const sx of [-1, 1]) b.pon(vidrioOsc(), G.caja(0.04, 0.8, 1.2), sx * W / 2, 3.0, L / 2 - 1.5);
        b.pon(vidrioOsc(), G.caja(W - 0.5, 0.9, 0.04), 0, 3.0, L / 2);
        b.pon(M("pintura", p.color2 || "#f2c230"), G.caja(W + 0.01, 0.3, L), 0, 1.7, 0);
        for (let i = 0; i < 6; i++) b.pon(neg, G.caja(W + 0.01, 0.7, 0.05), 0, 2.4, -L / 2 + 2 + i * 1.3);
        b.pon(farol(), G.cil(0.15, 0.15, 0.1, 12), 0, 3.4, L / 2 + 0.03, { rx: PI / 2 });
      } else if (t === "carga") {
        for (let i = 0; i < 14; i++) for (const sx of [-1, 1]) b.pon(caja, G.caja(0.06, H - 1.3, 0.08), sx * (W / 2 + 0.02), 1.2 + (H - 1.2) / 2, -L / 2 + 0.5 + i * ((L - 1) / 13));
        for (const sx of [-1, 1]) b.pon(M("hierro", "#3a3a3a"), G.caja(0.05, 2.0, 2.4), sx * (W / 2 + 0.04), 2.3, 0);
      } else {
        const n = Math.floor((L - 2) / 1.4);
        for (const sx of [-1, 1]) for (let i = 0; i < n; i++) b.pon(vidrioOsc(), G.caja(0.04, 0.9, 1.0, 0.02), sx * (W / 2 + 0.0), 2.6, -L / 2 + 1.5 + i * 1.4);
        b.pon(M("pintura", p.color2 || "#f0ece2"), G.caja(W + 0.01, 0.25, L - 0.3), 0, 1.9, 0);
        if (t === "tranvia") {
          b.pon(vidrioOsc(), G.caja(W - 0.4, 1.0, 0.04), 0, 2.7, L / 2 + 0.0);
          b.pon(met, G.barra([0, H, 0], [0, H + 0.9, 0.8], 0.03), 0, 0, 0);
          b.pon(met, G.barra([0, H + 0.9, 0.8], [0, H + 1.4, -0.2], 0.03), 0, 0, 0);
          b.pon(met, G.caja(1.2, 0.04, 0.1), 0, H + 1.4, -0.2);
          b.pon(farol(), G.cil(0.15, 0.15, 0.1, 12), 0, 1.6, L / 2 + 0.03, { rx: PI / 2 });
        }
        b.pon(M("plastico", "#2a2a2a"), G.caja(W - 0.3, 0.15, L - 0.6, 0.05), 0, H + 0.07, 0);
      }
    } else if (t === "teleferico") {
      const caja = M("pintura", p.color || "#d63b2f");
      b.pon(caja, G.caja(1.9, 2.0, 1.9, 0.25), 0, 1.0, 0);
      for (const r of [0, PI / 2, PI, -PI / 2]) b.en(0, 0, 0, { ry: r }, () => b.pon(vidrioOsc(), G.caja(1.5, 0.9, 0.04, 0.02), 0, 1.35, 0.96));
      b.pon(M("metal", "#c0c4c8"), G.caja(1.95, 0.12, 1.95, 0.05), 0, 2.05, 0);
      b.pon(met, G.cil(0.06, 0.06, 1.8, 8), 0, 2.9, 0);
      b.pon(met, G.caja(0.3, 0.4, 1.2, 0.05), 0, 3.9, 0);
      for (const sz of [-1, 1]) b.pon(neg, G.cil(0.12, 0.12, 0.1, 12), 0, 4.0, sz * 0.4, { rz: PI / 2 });
      b.pon(neg, G.cil(0.03, 0.03, 6, 6), 0, 4.15, 0, { rx: PI / 2 });
    }
  },

  bote(b, p, R) {
    const t = p.tipo || "remos", L = p.largo ?? 3.5, B = p.manga ?? 1.4, D = p.puntal ?? 0.55;
    const casc = M(p.mat || "pintura", p.color || "#f2efe6", { doble: true }), mad = M("madera", p.color2 || "#9a6b43"), neg = M("plastico", "#222", { r: 0.5 });
    const linea = (y, c = "#2a5f9a") => b.pon(M("pintura", c), G.toro(1, 0.01, 4, 40), 0, y, 0, { rx: PI / 2, s: [B / 2 * 0.98, L / 2 * 0.98, 1] });
    if (t === "kayak") {
      b.pon(casc, casco(L, B, D * 0.55, { e: 1.4, sube: 0.08, quilla: 0.5 }), 0, 0, 0);
      b.pon(casc, casco(L, B, D * 0.45, { e: 3, sube: 0.0, quilla: 0 }), 0, D * 0.55 * 2 - 0.0, 0, { rz: PI });
      b.pon(neg, G.toro(0.3, 0.025, 6, 20), 0, D * 0.6 + 0.07, -0.1, { rx: PI / 2, s: [0.75, 1.3, 1] });
      b.pon(M("metal", "#c8c8c8"), G.cil(0.015, 0.015, 2.2, 6), 0, D + 0.2, 0.3, { rz: PI / 2 - 0.25 });
      for (const sx of [-1, 1]) b.pon(M("plastico", p.color2 || "#f2c230"), G.caja(0.04, 0.2, 0.5, 0.01), sx * 1.05, D + 0.2 + sx * 0.27, 0.3, { rz: PI / 2 - 0.25 });
      return;
    }
    if (t === "totora") {
      const tot = M("tela", p.color || "#c4ad62");
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const k = i / 16, z = -L / 2 + L * k, ext = Math.abs(2 * k - 1);
        pts.push([0, 0.22 + Math.pow(Math.max(0, k - 0.55) / 0.45, 2.2) * 1.15 + Math.pow(Math.max(0, 0.15 - k) / 0.15, 2) * 0.2, z - (k > 0.85 ? Math.pow((k - 0.85) / 0.15, 2) * 0.12 : 0), 0.24 * (1 - Math.pow(ext, 2.5) * 0.9)]);
      }
      for (const sx of [-1, 1]) b.pon(tot, loft("totora" + L, pts, 10), sx * 0.17, 0, 0);
      b.pon(tot, loft("totora" + L, pts, 10), 0, 0.12, 0, { s: [0.8, 0.9, 0.97] });
      for (let i = 0; i < 4; i++) b.pon(M("tela", "#7a6a3a"), G.toro(0.25, 0.014, 4, 16), 0, 0.25, -L * 0.25 + i * L * 0.15, { s: [1.45, 1, 1] });
      return;
    }
    if (t === "balsa") {
      for (let i = 0; i < 7; i++) b.pon(M("madera", ["#8a6440", "#7a5634", "#9a7048"][i % 3]), G.cil(0.13, 0.13, L, 10), (i - 3) * 0.27, 0.13, 0, { rx: PI / 2 });
      for (const zz of [-L / 3, L / 3]) b.pon(M("tela", "#b8a070"), G.cil(0.02, 0.02, 2.0, 6), 0, 0.27, zz, { rz: PI / 2 });
      b.pon(mad, G.cil(0.05, 0.05, 2.6, 8), 0, 1.5, 0.2);
      b.pon(M("tela", "#efe6cf", { doble: true }), G.caja(1.6, 1.5, 0.02), 0, 1.75, 0.22);
      b.pon(mad, G.cil(0.03, 0.03, 1.8, 6), 0, 2.5, 0.22, { rz: PI / 2 });
      return;
    }
    const conPopa = t === "lancha" || t === "pesquero" || t === "ferry" || t === "carguero" || t === "remos";
    b.pon(casc, casco(L, B, D, { popa: conPopa ? (t === "remos" ? 0.5 : 0.7) : 0, e: t === "canoa" ? 1.3 : t === "velero" ? 1.4 : 1.7, sube: t === "canoa" ? D * 0.45 : D * 0.25, quilla: t === "canoa" ? 0.25 : 0.3 }), 0, 0, 0);
    b.pon(mad, G.toro(1, 0.022, 4, 48), 0, D + 0.005, 0, { rx: PI / 2, s: [B / 2, L / 2 * 0.98, 1] });
    if (p.franja) linea(D * 0.55, p.franja);
    if (t === "remos" || t === "canoa") {
      for (const k of t === "canoa" ? [-0.3, 0.3] : [-0.15, 0.15]) b.pon(mad, G.caja(B * 0.85 * (1 - k * k * 2), 0.03, 0.22), 0, D * 0.72, k * L);
      if (t === "remos") for (const sx of [-1, 1]) {
        b.pon(mad, G.barra([sx * B * 0.45, D + 0.03, 0.1], [sx * (B * 0.45 + 1.2), 0.05, -0.4], 0.02), 0, 0, 0);
        b.pon(mad, G.caja(0.15, 0.015, 0.45), sx * (B * 0.45 + 1.25), 0.03, -0.45, { ry: sx * 0.4 });
      } else {
        b.pon(mad, G.barra([0.2, D + 0.05, -0.6], [0.6, D + 0.1, 0.6], 0.018), 0, 0, 0);
        b.pon(mad, G.caja(0.16, 0.015, 0.45), 0.66, D + 0.1, 0.8, { rx: 0.3, ry: 0.32 });
      }
      return;
    }
    // cubierta
    const deck = M("madera", "#b48a5c");
    b.pon(deck, G.caja(B * 0.86, 0.04, L * 0.86), 0, D * 0.92, -L * 0.02);
    if (t === "velero") {
      b.pon(M("pintura", "#f4f4f2"), G.caja(B * 0.45, 0.35, L * 0.25, 0.05), 0, D + 0.15, -L * 0.1);
      b.pon(M("metal", "#c8ccd0"), G.cil(0.05, 0.06, L * 1.4, 10), 0, D + L * 0.7, L * 0.08);
      b.pon(M("metal", "#c8ccd0"), G.cil(0.035, 0.035, L * 0.55, 8), 0, D + 0.6, L * 0.08 - L * 0.27, { rx: PI / 2 });
      const vela = M("tela", p.vela || "#f6f4ee", { doble: true });
      b.pon(vela, G.extru([[0, 0], [L * 0.52, 0], [0, L * 1.25]], 0.01), 0, D + 0.62, L * 0.07, { ry: PI / 2 });
      b.pon(vela, G.extru([[0, 0], [L * 0.42, 0], [0, L * 1.15]], 0.01), 0, D + 0.4, L * 0.12, { ry: -PI / 2 });
      b.pon(M("plastico", "#333"), G.extru([[-0.3, 0], [0.3, 0], [0.15, -0.9], [-0.1, -0.9]], 0.08), 0, 0.1, -0.1);
    } else if (t === "lancha") {
      b.pon(vidrioOsc(), G.caja(B * 0.8, 0.35, 0.05), 0, D + 0.2, L * 0.08, { rx: -0.5 });
      for (const sx of [-1, 1]) b.pon(M("cuero", "#e9e4d8"), G.caja(0.5, 0.35, 0.5, 0.06), sx * 0.35, D + 0.15, -L * 0.12);
      b.pon(neg, G.caja(0.4, 0.55, 0.4, 0.08), 0, D + 0.15, -L / 2 - 0.15);
      b.pon(neg, G.caja(0.12, 0.6, 0.18), 0, D - 0.3, -L / 2 - 0.2);
      b.pon(neg, G.toro(0.16, 0.02, 6, 16), 0.3, D + 0.35, L * 0.05, { rx: -0.8 });
    } else if (t === "pesquero" || t === "ferry" || t === "carguero") {
      const sup = M("pintura", p.colorCabina || "#f4f2ec");
      if (t === "pesquero") {
        b.pon(sup, G.caja(B * 0.6, 1.6, L * 0.2, 0.05), 0, D + 0.8, -L * 0.18);
        for (const sx of [-1, 1]) b.pon(vidrioOsc(), G.caja(0.04, 0.4, L * 0.14), sx * B * 0.3, D + 1.25, -L * 0.18);
        b.pon(vidrioOsc(), G.caja(B * 0.5, 0.4, 0.04), 0, D + 1.25, -L * 0.08);
        b.pon(M("metal", "#c8ccd0"), G.cil(0.06, 0.08, L * 0.6, 8), 0, D + L * 0.3, L * 0.15);
        b.pon(M("metal", "#c8ccd0"), G.barra([0, D + L * 0.45, L * 0.15], [0, D + 0.4, L * 0.4], 0.04), 0, 0, 0);
        b.pon(M("tela", "#2f6f6a"), G.bulto(0.45, 3, 0.35, 1), 0, D + 0.25, L * 0.3, { s: [1.4, 0.5, 1] });
        for (let i = 0; i < 5; i++) b.pon(M("plastico", "#e85a2a"), G.esf(0.08, 8, 6), (i - 2) * 0.2, D + 0.5, L * 0.32 + (i % 2) * 0.1);
      } else if (t === "ferry") {
        b.pon(sup, G.caja(B * 0.92, 2.2, L * 0.6, 0.1), 0, D + 1.1, -L * 0.05);
        b.pon(sup, G.caja(B * 0.7, 1.6, L * 0.3, 0.1), 0, D + 3.0, 0.05 * L);
        for (const sx of [-1, 1]) for (const [y, l] of [[D + 1.5, L * 0.55], [D + 3.2, L * 0.27]]) b.pon(vidrioOsc(), G.caja(0.05, 0.5, l), sx * (y > D + 2 ? B * 0.35 : B * 0.46), y, y > D + 2 ? 0.05 * L : -L * 0.05);
        b.pon(M("pintura", p.franja || "#2a5f9a"), G.cil(0.5, 0.6, 1.6, 14), 0, D + 4.5, -0.05 * L);
      } else {
        b.pon(sup, G.caja(B * 0.9, 5.0, L * 0.1, 0.05), 0, D + 2.5, -L * 0.4);
        b.pon(vidrioOsc(), G.caja(B * 0.92, 0.6, L * 0.08), 0, D + 4.6, -L * 0.4);
        const cols = ["#c0392b", "#2a6fb0", "#e0a020", "#3f8a3a", "#7a7a7a", "#1f5f6f"];
        for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) b.pon(M("pintura", cols[(i * 3 + j + k) % 6], { r: 0.6 }), G.caja(B * 0.28, 2.5, L * 0.1), (j - 1) * B * 0.3, D + 1.25 + k * 2.5, -L * 0.28 + i * L * 0.11);
        b.pon(M("pintura", "#2b2b2b"), G.cil(0.8, 0.9, 2.5, 14), 0, D + 6.2, -L * 0.43);
      }
    }
  },

  aeronave(b, p, R) {
    const t = p.tipo || "avion", pint = M("pintura", p.color || "#f2f2f2"), part = M("pintura", p.color2 || "#2a5f9a"), neg = M("plastico", "#222", { r: 0.5 }), met = M("metal", "#b9bec3");
    if (t === "avion") {
      const L = 38, Rr = 2.0;
      b.pon(pint, G.torno([[0, 0], [0.9 * Rr, 1.0], [Rr, 4.0], [Rr, 26], [0.75 * Rr, 31], [0.3 * Rr, 35], [0.1, L - 0.5]].map(([r, y]) => [r, L - y]).reverse(), 24), 0, Rr + 1.8, -L / 2, { rx: PI / 2 });
      b.pon(vidrioOsc(), G.caja(1.4, 0.45, 1.0, 0.1), 0, Rr * 1.55 + 1.8, L / 2 - 2.0, { rx: 0.4 });
      for (const sx of [-1, 1]) {
        b.pon(vidrioOsc(), G.caja(0.06, 0.28, 24), sx * Rr * 0.985, Rr * 1.25 + 1.8, 1.0);
        b.pon(part, G.extru([[0, 2.5], [17, -4.5], [17.5, -5.5], [0, -2.5]], 0.35, 0.05), sx * 0.2, 1.5 + 1.0, -1.0, { rx: PI / 2, s: [sx, 1, 1] });
        b.pon(met, G.cil(0.85, 0.75, 3.2, 16), sx * 6.0, 1.1 + 1.0, 1.8, { rx: PI / 2 });
        b.pon(neg, G.cil(0.7, 0.7, 0.1, 16), sx * 6.0, 1.1 + 1.0, 3.4, { rx: PI / 2 });
        b.pon(part, G.extru([[0, 1.5], [6, -1.5], [6.2, -2.4], [0, -1.6]], 0.2, 0.03), sx * 0.2, Rr + 2.2, -L / 2 + 2.5, { rx: PI / 2, s: [sx, 1, 1] });
        rueda(b, sx * 3.0, 0.6, -1.5, 0.6, 0.4);
        b.pon(met, G.cil(0.08, 0.08, 1.4, 8), sx * 3.0, 1.3, -1.5);
      }
      b.pon(part, G.extru([[0, 0], [5, 0], [1.8, 7.0], [0, 7.0]], 0.3, 0.05), 0, Rr * 1.7 + 1.8, -L / 2 + 0.8, { ry: -PI / 2 });
      rueda(b, 0, 0.45, L / 2 - 5, 0.45, 0.3);
      b.pon(met, G.cil(0.07, 0.07, 1.6, 8), 0, 1.3, L / 2 - 5);
    } else if (t === "avioneta") {
      b.pon(pint, G.torno([[0, 0], [0.45, 0.4], [0.62, 1.5], [0.6, 3.5], [0.3, 6.5], [0.12, 7.6]].map(([r, y]) => [r, 7.6 - y]).reverse(), 18), 0, 1.4, -3.8 + 0.0, { rx: PI / 2 });
      b.pon(vidrioOsc(), G.caja(1.1, 0.5, 1.4, 0.1), 0, 1.95, 1.4);
      b.pon(part, G.caja(10.5, 0.14, 1.5, 0.06), 0, 2.25, 1.2);
      for (const sx of [-1, 1]) {
        b.pon(met, G.barra([sx * 0.5, 1.2, 1.1], [sx * 2.4, 2.2, 1.2], 0.04), 0, 0, 0);
        rueda(b, sx * 1.0, 0.3, 1.6, 0.3, 0.16);
        b.pon(met, G.barra([sx * 0.4, 1.0, 1.6], [sx * 1.0, 0.3, 1.6], 0.035), 0, 0, 0);
      }
      b.pon(part, G.caja(3.4, 0.08, 0.9, 0.03), 0, 1.6, -3.3);
      b.pon(part, G.extru([[0, 0], [1.1, 0], [0.5, 1.3], [-0.1, 1.3]], 0.08, 0.02), 0, 1.6, -3.7, { ry: -PI / 2 });
      rueda(b, 0, 0.18, -3.4, 0.18, 0.1);
      b.pon(neg, G.cono(0.22, 0.4, 14), 0, 1.4, 3.95, { rx: PI / 2 });
      for (const r of [0, PI]) b.pon(neg, G.caja(0.14, 1.9, 0.04, 0.02), 0, 1.4, 3.9, { rz: r + 0.3 });
    } else if (t === "helicoptero") {
      b.pon(pint, G.esf(1.2, 20, 14), 0, 1.6, 0.4, { s: [1, 0.95, 1.55] });
      b.pon(vidrioOsc(), G.esf(1.0, 18, 12, 0), 0, 1.75, 1.0, { s: [0.95, 0.8, 1.1] });
      b.pon(pint, G.cil(0.22, 0.4, 4.5, 12), 0, 1.9, -3.0, { rx: PI / 2 - 0.06 });
      b.pon(part, G.extru([[0, 0], [0.8, 0], [0.3, 1.2], [-0.1, 1.2]], 0.08, 0.02), 0, 1.85, -5.0, { ry: -PI / 2 });
      b.pon(neg, G.caja(0.04, 1.4, 0.14), 0.12, 2.4, -5.0);
      b.pon(neg, G.cil(0.12, 0.15, 0.5, 10), 0, 3.0, 0.4);
      for (const r of [0, PI / 2]) b.pon(neg, G.caja(10, 0.05, 0.3, 0.02), 0, 3.25, 0.4, { ry: r + 0.4 });
      for (const sx of [-1, 1]) {
        b.pon(met, G.caja(0.08, 0.08, 3.4, 0.03), sx * 0.9, 0.06, 0.3);
        for (const zz of [-0.4, 1.0]) b.pon(met, G.barra([sx * 0.9, 0.06, zz], [sx * 0.6, 0.75, zz], 0.04), 0, 0, 0);
      }
    } else if (t === "planeador") {
      b.pon(pint, G.torno([[0, 0], [0.38, 0.6], [0.42, 1.6], [0.2, 5.0], [0.08, 7.0]].map(([r, y]) => [r, 7.0 - y]).reverse(), 16), 0, 0.85, -3.8, { rx: PI / 2 });
      b.pon(vidrioOsc(), G.esf(0.4, 14, 10), 0, 1.15, 1.8, { s: [0.85, 0.7, 2.2] });
      b.pon(pint, G.extru([[0, 0.5], [7.5, 0.15], [7.6, -0.25], [0, -0.55]], 0.08, 0.02), 0.1, 1.2, 0.8, { rx: PI / 2 });
      b.pon(pint, G.extru([[0, 0.5], [7.5, 0.15], [7.6, -0.25], [0, -0.55]], 0.08, 0.02), -0.1, 1.2, 0.8, { rx: PI / 2, s: [-1, 1, 1] });
      b.pon(pint, G.extru([[0, 0], [0.8, 0], [0.3, 1.0], [-0.1, 1.0]], 0.06, 0.02), 0, 0.95, -3.7, { ry: -PI / 2 });
      b.pon(pint, G.caja(2.4, 0.05, 0.4, 0.02), 0, 1.95, -3.95);
      rueda(b, 0, 0.18, 0.6, 0.18, 0.1);
      b.pon(part, G.caja(0.05, 0.02, 7), 0, 1.25, 0.8);
    } else if (t === "globo") {
      const colores = p.colores || ["#d8452f", "#f2c230", "#2a6fb0", "#f2f2f2"];
      const perfil = [];
      for (let i = 0; i <= 20; i++) { const a = -PI / 2 + (i / 20) * PI; perfil.push([Math.max(0.3, (Math.cos(a) * 1.0 + (a < 0 ? (a / (PI / 2)) * 0.35 : 0)) * 8.0 * 0.5), (Math.sin(a) + 1) * 8.5 + (a < -1.0 ? (a + 1) * 2 : 0)]); }
      const seg = 24;
      for (let k = 0; k < 8; k++) b.pon(M("tela", colores[k % colores.length], { doble: true }), G.propia("gajo" + k, () => new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg / 8, (k * TAU) / 8, TAU / 8)), 0, 5.2, 0);
      b.pon(M("mimbre", "#a88456"), G.caja(1.3, 1.1, 1.3, 0.06), 0, 0.55, 0);
      b.pon(M("cuero", "#6a4a2a"), G.toro(0.65, 0.05, 6, 4), 0, 1.1, 0, { rx: PI / 2, ry: PI / 4, s: [1.4, 1.4, 1] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(M("tela", "#8a7a5a"), G.barra([sx * 0.6, 1.1, sz * 0.6], [sx * 1.6, 5.5, sz * 1.6], 0.015), 0, 0, 0);
      b.pon(M("metal", "#555"), G.cil(0.25, 0.2, 0.5, 10), 0, 2.3, 0);
    } else if (t === "dirigible") {
      b.pon(pint, G.torno((() => { const a = []; for (let i = 0; i <= 18; i++) { const k = i / 18; a.push([Math.max(0.05, Math.sin(k * PI) ** 0.7 * 3.2 * (k < 0.5 ? 1 : 1 - (k - 0.5) * 0.3)), k * 24]); } return a; })(), 24), 0, 5.5, -12, { rx: PI / 2 });
      b.pon(M("plastico", "#e0e0dc"), G.caja(1.4, 1.0, 4.0, 0.3), 0, 1.9, 1.0);
      b.pon(vidrioOsc(), G.caja(1.42, 0.35, 3.0), 0, 2.0, 1.0);
      for (const r of [0, PI / 2, PI, -PI / 2]) b.en(0, 5.5, -9.5, { rz: r }, () => b.pon(part, G.extru([[0, 0], [3.2, 0], [2.2, 3.0], [0, 2.4]], 0.1, 0.04), 0, 1.5, 0, { ry: -PI / 2, rx: 0 }));
    } else if (t === "cohete") {
      const pts = [[0.9, 0], [1.0, 0.3], [1.0, 11], [0.85, 13], [0.45, 15], [0, 16.5]];
      b.pon(pint, G.torno([[0, 0], ...pts], 24), 0, 1.2, 0);
      b.pon(part, G.torno([[1.005, 9.5], [1.005, 10.5]], 24), 0, 1.2, 0);
      for (let i = 0; i < 4; i++) b.en(0, 0, 0, { ry: (i / 4) * TAU + PI / 4 }, () => b.pon(part, G.extru([[0, 0], [2.0, -0.6], [2.0, 0.3], [0, 3.5]], 0.15, 0.04), 0.95, 1.2, 0, { ry: 0 }));
      b.pon(neg, G.cil(0.6, 0.85, 1.2, 18), 0, 0.6, 0);
      for (let i = 0; i < 3; i++) b.pon(vidrioOsc(), G.cil(0.3, 0.3, 0.06, 16), 0, 9 + i * 1.3, 1.0, { rx: PI / 2 });
    }
  },

  carruaje(b, p, R) {
    const t = p.tipo || "carreta", mad = M("madera", p.color || "#8a6440"), oscuro = M("madera", "#5a3c24");
    if (t === "carreta" || t === "bueyes") {
      const L = t === "bueyes" ? 2.4 : 2.2, rr = t === "bueyes" ? 0.55 : 0.65;
      ruedaMadera(b, 0.85, rr, 0, rr, 0.1, 10, t === "bueyes");
      ruedaMadera(b, -0.85, rr, 0, rr, 0.1, 10, t === "bueyes");
      b.pon(oscuro, G.cil(0.05, 0.05, 1.8, 8), 0, rr, 0, { rz: PI / 2 });
      b.pon(mad, G.caja(1.5, 0.06, L), 0, rr + 0.12, -0.2);
      for (const sx of [-1, 1]) for (let i = 0; i < 2; i++) b.pon(mad, G.caja(0.04, 0.12, L), sx * 0.73, rr + 0.25 + i * 0.18, -0.2);
      for (const sz of [-1, 1]) for (let i = 0; i < 2; i++) b.pon(mad, G.caja(1.5, 0.12, 0.04), 0, rr + 0.25 + i * 0.18, -0.2 + sz * L / 2);
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.pon(mad, G.caja(0.05, 0.45, 0.05), sx * 0.73, rr + 0.3, -0.2 - L / 2 + 0.05 + i * (L - 0.1) / 3);
      if (t === "bueyes") {
        b.pon(oscuro, G.barra([0, rr + 0.1, 0.9], [0, 0.9, 3.2], 0.06), 0, 0, 0);
        b.pon(oscuro, G.caja(1.6, 0.1, 0.12, 0.03), 0, 0.95, 3.1);
      } else for (const sx of [-1, 1]) {
        b.pon(oscuro, G.barra([sx * 0.55, rr + 0.1, 0.9], [sx * 0.4, 0.85, 2.9], 0.045), 0, 0, 0);
      }
      if (p.carga === "heno") b.pon(M("tela", "#d8c070"), G.bulto(0.8, 9, 0.2, 1), 0, rr + 0.6, -0.2, { s: [0.9, 0.5, 1.4] });
      if (p.carga === "sacos") for (let i = 0; i < 5; i++) b.pon(M("tela", "#c8b48a"), G.caja(0.5, 0.25, 0.7, 0.1), ((i % 2) - 0.5) * 0.6, rr + 0.3 + Math.floor(i / 2) * 0.12, -0.7 + (i % 3) * 0.6);
      b.pon(mad, G.caja(0.06, rr + 0.1, 0.06), 0, (rr + 0.1) / 2, -0.2 - L / 2 + 0.1);
    } else {
      // carruaje cerrado de cuatro ruedas con pescante
      const pint = M("pintura", p.color || "#2a2a2e"), oro = M("oro", "#c9a24a");
      for (const sx of [-1, 1]) { ruedaMadera(b, sx * 0.85, 0.7, -1.0, 0.7, 0.08, 12); ruedaMadera(b, sx * 0.75, 0.5, 1.1, 0.5, 0.08, 10); }
      b.pon(M("hierro", "#2b2b2b"), G.caja(0.3, 0.12, 2.6), 0, 0.75, 0);
      b.pon(pint, G.caja(1.4, 1.4, 1.7, 0.12), 0, 1.65, -0.5);
      for (const sx of [-1, 1]) b.pon(vidrioOsc(), G.caja(0.04, 0.5, 0.6), sx * 0.71, 1.95, -0.5);
      b.pon(pint, G.caja(1.5, 0.08, 1.8, 0.04), 0, 2.38, -0.5);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(oro, G.esf(0.06, 8, 6), sx * 0.7, 2.45, -0.5 + sz * 0.85);
      b.pon(pint, G.caja(1.2, 0.5, 0.6, 0.06), 0, 1.4, 0.8);
      b.pon(M("cuero", "#3a2a20"), G.caja(1.1, 0.12, 0.4, 0.04), 0, 1.7, 0.75);
      for (const sx of [-1, 1]) b.pon(M("luz", "#ffd48a", { emisivo: 0.9 }), G.caja(0.12, 0.2, 0.12, 0.02), sx * 0.75, 1.9, 0.3);
      for (const sx of [-1, 1]) b.pon(oscuro, G.barra([sx * 0.4, 0.9, 1.1], [sx * 0.4, 0.85, 3.2], 0.04), 0, 0, 0);
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("auto", "vehiculos", "suelo", [
    ["auto_sedan", "auto sedán", L("auto|carro|coche|sedán|car|sedan"), "Auto sedán de cuatro puertas con maletera, faros y ruedas.", { tipo: "sedan" }],
    ["auto_hatchback", "auto hatchback", L("auto compacto de cinco puertas|carro pequeño|hatchback"), "Auto de cinco puertas con la parte trasera corta y vertical.", { tipo: "hatch", color: "#c43a2a" }],
    ["auto_familiar", "auto station wagon", L("camioneta familiar|station wagon|estate car"), "Auto familiar de techo largo hasta atrás, con canastilla en el techo.", { tipo: "familiar", color: "#6c7a5a", parrilla: true }],
    ["camioneta_suv", "camioneta SUV", L("camioneta|todoterreno|suv|4x4"), "Camioneta alta todoterreno de cinco puertas.", { tipo: "suv", color: "#3b3f45" }],
    ["camioneta_viaje", "camioneta con equipaje", L("camioneta de viaje|suv con maletas"), "Camioneta alta con canastilla y maletas en el techo.", { tipo: "suv", color: "#8a3a2a", parrilla: true, equipaje: true }],
    ["camioneta_pickup", "camioneta pickup", L("pickup|camioneta de carga|chata|pick-up truck"), "Camioneta pickup de cabina doble con tolva abierta atrás.", { tipo: "pickup", color: "#e9e7e2" }],
    ["pickup_carga", "pickup con cajas", L("camioneta con carga|pickup loaded"), "Camioneta pickup con cajas de cartón en la tolva.", { tipo: "pickup", color: "#2e5f8a", carga: true }],
    ["taxi", "taxi", L("auto taxi|cab|taxi"), "Taxi sedán amarillo con letrero en el techo y franja oscura.", { tipo: "sedan", color: "#f2c230", taxi: true }],
    ["auto_compacto", "auto pequeño de ciudad", L("auto chiquito|city car|carro mini"), "Auto muy corto y alto para la ciudad.", { tipo: "compacto", color: "#7ab8c8" }],
    ["auto_clasico", "auto clásico", L("auto antiguo|carro de época|vintage car|classic car"), "Auto antiguo de formas redondeadas, guardabarros abultados y faros redondos.", { tipo: "clasico", color: "#8fb8a0" }],
    ["auto_carrera", "auto de carreras", L("auto deportivo|carro de carrera|race car|sports car"), "Auto deportivo bajo y ancho con alerón trasero y franjas.", { tipo: "carrera", color: "#d02a24" }],
    ["auto_descapotable", "auto descapotable", L("convertible|auto sin techo|cabrio"), "Auto descapotable sin techo con asientos de cuero a la vista.", { tipo: "convertible", color: "#2a8a9a" }],
    ["combi", "combi", L("van|furgoneta|minivan|combi de pasajeros"), "Combi o van de pasajeros alta con ventanas laterales.", { tipo: "combi", color: "#f0efe8", franja: "#2a6fb0" }],
  ]),
  ...lote("camion", "vehiculos", "suelo", [
    ["camion_furgon", "camión furgón", L("camión|camion de carga|box truck|truck|lorry"), "Camión con cabina y furgón cerrado de carga.", { tipo: "caja", color: "#2a5f9a" }],
    ["camion_volquete", "volquete", L("camión volquete|dump truck|tipper"), "Volquete con tolva levantada llena de piedras.", { tipo: "volquete", color: "#e8a817", color2: "#e8a817", inclinar: 0.35, ejes3: true }],
    ["camion_cisterna", "camión cisterna", L("cisterna|tanker truck|camión de agua"), "Camión con tanque cilíndrico de metal.", { tipo: "cisterna", color: "#c0392b", matCarga: "metal", color2: "#c9cdd1", ejes3: true }],
    ["camion_basura", "camión de basura", L("recolector|garbage truck|camión recolector"), "Camión recolector de basura con caja compactadora.", { tipo: "basura", color: "#e9e9e6", color2: "#2f8a4a", franja: "#e9e9e6" }],
    ["camion_bomberos", "carro de bomberos", L("camión de bomberos|autobomba|fire truck|fire engine"), "Camión rojo de bomberos con escalera, mangueras y sirenas.", { tipo: "bomberos", color: "#c8201c", color2: "#c8201c", largo: 8.5 }],
    ["ambulancia", "ambulancia", L("ambulance|camioneta de emergencia"), "Ambulancia blanca con franja, cruz verde de primeros auxilios y sirenas.", { tipo: "ambulancia", color: "#f4f4f2", color2: "#f4f4f2", franja: "#e04a2a", largo: 6.2 }],
    ["camion_grua", "camión grúa", L("grúa|remolcador|tow truck"), "Camión remolcador con plataforma y pluma con gancho.", { tipo: "grua", color: "#e8a817", color2: "#e8a817" }],
    ["camion_mezclador", "camión mezclador", L("mixer|mezcladora de concreto|cement mixer"), "Camión mezclador de concreto con trompo giratorio.", { tipo: "mezcladora", color: "#e9e9e6", color2: "#e9e9e6", ejes3: true }],
  ]),
  ...lote("bus", "vehiculos", "suelo", [
    ["bus_urbano", "bus urbano", L("bus|ómnibus|autobús|micro|city bus"), "Bus urbano largo con ventanas corridas y dos puertas.", { tipo: "urbano", color: "#e9e6dc", franja: "#2a8a5a" }],
    ["bus_escolar", "bus escolar", L("ómnibus escolar|school bus"), "Bus escolar amarillo con trompa delantera y franjas negras.", { tipo: "escolar", color: "#f2b81c", largo: 10 }],
    ["bus_dos_pisos", "bus de dos pisos", L("bus turístico|double-decker|bus panorámico"), "Bus de dos pisos con dos filas de ventanas.", { tipo: "dos_pisos", color: "#c8201c", alto: 4.3 }],
    ["minibus", "minibús", L("coaster|micro pequeño|minibus"), "Minibús corto de pasajeros.", { tipo: "minibus", largo: 7, alto: 2.7, color: "#f2efe6", franja: "#d8452f" }],
  ]),
  ...lote("maquina", "vehiculos", "suelo", [
    ["tractor", "tractor agrícola", L("tractor|farm tractor"), "Tractor de campo con ruedas traseras grandes, capó y techo.", { tipo: "tractor" }],
    ["tractor_pequeno", "tractor pequeño", L("minitractor|tractor verde|compact tractor"), "Tractor pequeño verde de jardinería o chacra.", { tipo: "tractor", escalaT: 0.7, color: "#3f8a3a", aro: "#f2c230" }],
    ["excavadora", "excavadora", L("retroexcavadora|excavator|digger"), "Excavadora de orugas con cabina giratoria, brazo y cucharón.", { tipo: "excavadora" }],
    ["montacargas", "montacargas", L("elevador de carga|forklift|estoca"), "Montacargas con mástil, horquillas y techo de protección.", { tipo: "montacargas" }],
    ["montacargas_pallet", "montacargas con pallet", L("forklift con carga"), "Montacargas que levanta una parihuela con una caja.", { tipo: "montacargas", pallet: true }],
    ["aplanadora", "aplanadora", L("rodillo compactador|road roller|apisonadora"), "Aplanadora con gran rodillo delantero para asfaltar.", { tipo: "aplanadora" }],
    ["cosechadora", "cosechadora", L("trilladora|combine harvester"), "Cosechadora agrícola con cabezal ancho y molinete.", { tipo: "cosechadora" }],
  ]),
  ...lote("moto", "vehiculos", "suelo", [
    ["moto", "motocicleta", L("moto|motocicleta|motorcycle|motorbike"), "Motocicleta de calle con tanque, asiento y escape cromado.", {}],
    ["moto_deportiva", "moto deportiva", L("moto de pista|sport bike"), "Moto deportiva con carenado delantero.", { carenado: true, color: "#2a5fbf" }],
    ["moto_reparto", "moto de reparto", L("moto delivery|moto con caja|delivery bike"), "Moto con caja de reparto atrás.", { caja: true, color: "#e2552d" }],
    ["scooter", "scooter", L("motoneta|vespa|scooter"), "Motoneta de chasis bajo con escudo frontal y piso plano.", { tipo: "scooter", color: "#8fc4b8" }],
    ["cuatrimoto", "cuatrimoto", L("cuatrimoto|quad|atv"), "Cuatrimoto de cuatro ruedas anchas para terreno.", { tipo: "cuatrimoto", color: "#d02a24" }],
  ]),
  ...lote("mototaxi", "vehiculos", "suelo", [
    ["mototaxi", "mototaxi", L("motokar|tuk tuk|trimoto|auto rickshaw"), "Mototaxi peruano de tres ruedas con cabina de pasajeros y toldo.", {}],
    ["mototaxi_amarillo", "mototaxi con toldo rojo", L("motokar de selva"), "Mototaxi amarillo con toldo rojo.", { color: "#e8b417", color2: "#b8262a" }],
  ]),
  ...lote("bicicleta", "vehiculos", "suelo", [
    ["bicicleta", "bicicleta", L("bici|bicycle|bike"), "Bicicleta de adulto con cuadro de tubos, rayos, pedales y manubrio.", {}],
    ["bicicleta_canasta", "bicicleta con canasta", L("bici de paseo|city bike"), "Bicicleta de paseo con canasta de mimbre adelante.", { canasta: true, color: "#c75b7a" }],
    ["bicicleta_nino", "bicicleta de niño", L("bici pequeña|kids bike"), "Bicicleta pequeña de niño con rueditas de apoyo.", { talla: 0.62, ruedines: true, color: "#2a8ad0" }],
    ["tandem", "bicicleta tándem", L("bicicleta doble|tandem bike"), "Bicicleta larga de dos asientos y dos pares de pedales.", { tipo: "tandem", color: "#e08a1a" }],
    ["triciclo_carga", "triciclo de carga", L("triciclo de reparto|cargo tricycle"), "Triciclo con cajón de madera adelante lleno de frutas.", { tipo: "triciclo_carga", carga: true, color: "#3a6ab0" }],
    ["triciclo_nino", "triciclo de niño", L("triciclo|tricycle"), "Triciclo infantil con rueda grande adelante y dos atrás.", { tipo: "triciclo", color: "#d63b2f" }],
  ]),
  ...lote("patineta", "vehiculos", "mano", [
    ["patineta", "patineta", L("skate|skateboard|tabla"), "Patineta de madera con lija y cuatro ruedas.", { tipo: "skate" }],
    ["scooter_patin", "scooter de pie", L("monopatín|scooter de patada|kick scooter"), "Monopatín de dos ruedas con manubrio alto.", { tipo: "scooter" }, "suelo"],
  ]),
  ...lote("silla_ruedas", "vehiculos", "suelo", [
    ["silla_ruedas", "silla de ruedas", L("wheelchair"), "Silla de ruedas con aros de impulso, apoyapiés y respaldo de tela.", {}],
  ]),
  ...lote("tren", "vehiculos", "suelo", [
    ["locomotora_vapor", "locomotora a vapor", L("tren antiguo|locomotora|steam locomotive|train"), "Locomotora de vapor con caldera, chimenea, cabina y ruedas grandes.", { tipo: "vapor" }],
    ["locomotora_diesel", "locomotora diésel", L("locomotora moderna|diesel locomotive"), "Locomotora diésel roja con franja amarilla.", { tipo: "diesel" }],
    ["vagon_pasajeros", "vagón de pasajeros", L("coche de tren|vagón|passenger car"), "Vagón de tren con ventanas a ambos lados.", { tipo: "pasajeros", color: "#2a5f9a" }],
    ["vagon_carga", "vagón de carga", L("furgón de tren|boxcar|freight car"), "Vagón de carga de madera con puerta corrediza.", { tipo: "carga", color: "#8a3a24" }],
    ["tranvia", "tranvía", L("tren eléctrico|tram|streetcar"), "Tranvía eléctrico de esquinas redondeadas con pantógrafo.", { tipo: "tranvia", color: "#e2b23a", color2: "#f4f1e8" }],
    ["teleferico", "cabina de teleférico", L("teleférico|telecabina|cable car|gondola lift"), "Cabina de teleférico colgada de su cable.", { tipo: "teleferico" }, "aire"],
  ]),
  ...lote("bote", "vehiculos", "agua", [
    ["bote_remos", "bote de remos", L("bote|barca|lancha de remos|rowboat"), "Bote de madera con dos bancos y remos.", { tipo: "remos", color: "#f2efe6", franja: "#2a5f9a" }],
    ["canoa", "canoa", L("piragua|canoe"), "Canoa larga y angosta de proa alta, con remo.", { tipo: "canoa", largo: 4.8, manga: 0.85, puntal: 0.38, mat: "madera", color: "#b07a48" }],
    ["kayak", "kayak", L("kayac|kayak"), "Kayak cerrado con cabina y remo de dos palas.", { tipo: "kayak", largo: 3.8, manga: 0.65, puntal: 0.32, color: "#e85a2a" }],
    ["velero", "velero", L("barco de vela|sailboat|yacht"), "Velero con mástil, vela mayor, foque y cabina.", { tipo: "velero", largo: 7, manga: 2.4, puntal: 0.9 }],
    ["lancha", "lancha a motor", L("lancha|motorboat|speedboat"), "Lancha con parabrisas, asientos y motor fuera de borda.", { tipo: "lancha", largo: 5, manga: 1.9, puntal: 0.7, color: "#f4f4f2", franja: "#c8201c" }],
    ["barco_pesquero", "barco pesquero", L("bolichera|lancha pesquera|fishing boat|trawler"), "Barco pesquero con caseta, mástil, pluma y red.", { tipo: "pesquero", largo: 12, manga: 3.8, puntal: 1.4, color: "#2a5f9a", franja: "#f2f2f2" }],
    ["ferry", "ferry", L("transbordador|barco de pasajeros|ferry"), "Ferry de pasajeros con dos cubiertas de ventanas y chimenea.", { tipo: "ferry", largo: 30, manga: 8, puntal: 2.5, color: "#f2f2f0", franja: "#2a5f9a" }],
    ["barco_carguero", "barco carguero", L("buque|portacontenedores|cargo ship|container ship"), "Barco carguero con contenedores de colores y puente de mando atrás.", { tipo: "carguero", largo: 60, manga: 12, puntal: 4, color: "#a82a24", colorCabina: "#f2f2f0" }],
    ["caballito_totora", "caballito de totora", L("totora|reed boat|balsa de totora"), "Embarcación de totora de punta curva hacia arriba, típica de Huanchaco.", { tipo: "totora", largo: 3.5, color: "#c4ad62" }],
    ["balsa_troncos", "balsa de troncos", L("balsa|raft|log raft"), "Balsa de troncos amarrados con un mástil y vela cuadrada.", { tipo: "balsa", largo: 3.0 }],
  ]),
  ...lote("aeronave", "vehiculos", "aire", [
    ["avion_comercial", "avión de pasajeros", L("avión|aeroplano|airliner|airplane|plane"), "Avión comercial de dos motores con ventanillas, alas y tren de aterrizaje.", { tipo: "avion" }],
    ["avioneta", "avioneta", L("avión pequeño|avión de hélice|light aircraft|cessna-like"), "Avioneta de ala alta con hélice delantera.", { tipo: "avioneta", color: "#f2f2f0", color2: "#c8201c" }],
    ["helicoptero", "helicóptero", L("helicopter"), "Helicóptero con cabina de vidrio, rotor de cuatro palas, cola y patines.", { tipo: "helicoptero", color: "#2a5f9a", color2: "#f2c230" }],
    ["planeador", "planeador", L("velero aéreo|glider|sailplane"), "Planeador blanco de alas muy largas y finas.", { tipo: "planeador" }],
    ["globo_aerostatico", "globo aerostático", L("globo|hot air balloon"), "Globo aerostático de gajos de colores con canasta de mimbre.", { tipo: "globo" }],
    ["dirigible", "dirigible", L("zepelín|blimp|airship"), "Dirigible alargado con góndola y aletas en la cola.", { tipo: "dirigible", color: "#d8dadc", color2: "#2a5f9a" }],
    ["cohete", "cohete", L("cohete espacial|rocket|nave espacial"), "Cohete blanco con punta, ventanillas redondas y aletas.", { tipo: "cohete", color: "#f2f2f0", color2: "#d02a24" }, "suelo"],
  ]),
  ...lote("carruaje", "vehiculos", "suelo", [
    ["carreta", "carreta de caballo", L("carreta|carro de caballo|horse cart|wagon"), "Carreta de madera de dos ruedas con varas para el caballo.", { tipo: "carreta" }],
    ["carreta_heno", "carreta con heno", L("carreta cargada|hay cart"), "Carreta de dos ruedas cargada de heno.", { tipo: "carreta", carga: "heno" }],
    ["carreta_bueyes", "carreta de bueyes", L("carreta antigua|ox cart"), "Carreta de ruedas macizas con lanza y yugo para bueyes, con sacos.", { tipo: "bueyes", carga: "sacos" }],
    ["carruaje", "carruaje", L("coche de caballos|diligencia|carriage|coach"), "Carruaje cerrado de cuatro ruedas con pescante y faroles.", { tipo: "carruaje" }],
  ]),
];
export { FAMILIAS };
