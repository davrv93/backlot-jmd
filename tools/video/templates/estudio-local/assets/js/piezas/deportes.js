/* Piezas: deportes (pelotas, arcos, canastas, redes, raquetas, pesas, conos, trofeos,
 * patines, tablas, flotadores…). También exporta ayudas que usan juguetes.js y musica.js. */
import { THREE, G, M, PI, TAU, V3, lote } from "./base.js";
import { asa } from "./cocina.js";

// Rotación (rx, ry, rz) que lleva el eje +Y a la dirección d
const _Y = new THREE.Vector3(0, 1, 0);
export function hacia(d) {
  const q = new THREE.Quaternion().setFromUnitVectors(_Y, V3(...d).normalize());
  const e = new THREE.Euler().setFromQuaternion(q, "XYZ");
  return { rx: e.x, ry: e.y, rz: e.z };
}
/** Gajo de esfera (para paneles de pelota): phi en torno a Y, theta desde el polo +Y */
export const gajo = (r, phi0, dphi, th0, dth, w = 8, h = 8) => G.propia("gajo" + [r, phi0, dphi, th0, dth, w, h].map((x) => +x.toFixed(4)).join(","), () => new THREE.SphereGeometry(r, w, h, phi0, dphi, th0, dth));
/** Rejilla de barras finas sobre el cuadrilátero A-B-C-D (A→B = u, A→D = v) */
export function rejilla(b, mat, A, B, C, D, nu, nv, r = 0.006) {
  const P = (u, v) => [0, 1, 2].map((i) => (1 - u) * (1 - v) * A[i] + u * (1 - v) * B[i] + u * v * C[i] + (1 - u) * v * D[i]);
  for (let i = 0; i <= nu; i++) b.pon(mat, G.barra(P(i / nu, 0), P(i / nu, 1), r, 3), 0, 0, 0);
  for (let j = 0; j <= nv; j++) b.pon(mat, G.barra(P(0, j / nv), P(1, j / nv), r, 3), 0, 0, 0);
}
// Costura de pelota de tenis o béisbol (curva cerrada sobre la esfera)
function costura(r, n = 48) {
  const a = 0.62, c = 0.38, pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    const v = V3(a * Math.cos(t) + c * Math.cos(3 * t), a * Math.sin(t) - c * Math.sin(3 * t), 2 * Math.sqrt(a * c) * Math.sin(2 * t)).normalize().multiplyScalar(r);
    pts.push([+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)]);
  }
  return pts;
}
// Parche pentagonal sobre la esfera (pelota de fútbol): bordes subdivididos y proyectados
function pentagono(r, ang) {
  return G.propia("pent" + r.toFixed(4) + ang, () => {
    const pos = [], idx = [], tg = Math.tan(ang), N = 4, anillos = 3;
    const borde = [];
    for (let i = 0; i < 5; i++) for (let j = 0; j < N; j++) {
      const a0 = (i / 5) * TAU, a1 = ((i + 1) / 5) * TAU, k = j / N;
      borde.push([Math.cos(a0) * (1 - k) + Math.cos(a1) * k, Math.sin(a0) * (1 - k) + Math.sin(a1) * k]);
    }
    const P = (x, z) => { const v = V3(x * tg, 1, z * tg).normalize().multiplyScalar(r); pos.push(v.x, v.y, v.z); return pos.length / 3 - 1; };
    const c = P(0, 0), filas = [];
    for (let a = 1; a <= anillos; a++) filas.push(borde.map(([x, z]) => P((x * a) / anillos, (z * a) / anillos)));
    const n = borde.length;
    for (let i = 0; i < n; i++) idx.push(c, filas[0][(i + 1) % n], filas[0][i]);
    for (let a = 1; a < anillos; a++) for (let i = 0; i < n; i++) {
      const p0 = filas[a - 1][i], p1 = filas[a - 1][(i + 1) % n], q0 = filas[a][i], q1 = filas[a][(i + 1) % n];
      idx.push(p0, p1, q0, p1, q1, q0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
// Franja k (0..2) de la cara +Y de un cubo proyectado sobre la esfera
function panelCubo(r, k) {
  return G.propia("panel" + r.toFixed(4) + k, () => {
    const nu = 3, nv = 9, pos = [], idx = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = -1 + (2 * (k + i / nu)) / 3, v = -1 + (2 * j) / nv;
      const p = V3(u, 1, v).normalize().multiplyScalar(r);
      pos.push(p.x, p.y, p.z);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b2 = a + nv + 1;
      idx.push(a, a + 1, b2, a + 1, b2 + 1, b2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO = [[0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI], [1, PHI, 0], [1, -PHI, 0], [-1, PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, 1], [-PHI, 0, -1]];

const FAMILIAS = {
  dep_pelota(b, p, R) {
    const t = p.tipo || "futbol", r = p.radio ?? 0.11, c1 = p.color || "#f4f4f2", c2 = p.color2 || "#1d1d1f";
    const y = r;
    if (t === "rugby") {
      b.pon(M("cuero", c1), G.esf(r, 24, 16), 0, r * 0.62, 0, { s: [0.62, 0.62, 1] });
      b.pon(M("plastico", "#f4f4f2"), G.caja(0.012, 0.006, r * 0.6), 0, r * 1.235, 0);
      for (let i = 0; i < 7; i++) b.pon(M("plastico", "#f4f4f2"), G.caja(0.03, 0.006, 0.006), 0, r * 1.235, -r * 0.26 + i * r * 0.087);
      b.agarre = { pos: [0, r * 0.62, 0], eje: [0, 0, 1] };
      return;
    }
    const base = t === "bolos" || t === "medicinal" ? M("pintura", c1, { r: t === "medicinal" ? 0.7 : 0.15 }) : t === "basquet" ? M("cuero", c1, { r: 0.75 }) : t === "tenis" ? M("tela", c1) : M("plastico", c1, { r: 0.35 });
    if (t !== "playa" && t !== "golf" && t !== "voley") b.pon(base, G.esf(r, 28, 18), 0, y, 0);
    const lin = M("plastico", c2, { r: 0.6 });
    if (t === "futbol") {
      for (const v of ICO) b.pon(lin, pentagono(r * 1.003, 0.37), 0, y, 0, hacia(v));
    } else if (t === "basquet") {
      const tr = Math.max(0.0015, r * 0.012);
      b.pon(lin, G.toro(r * 1.001, tr, 4, 48), 0, y, 0);
      b.pon(lin, G.toro(r * 1.001, tr, 4, 48), 0, y, 0, { ry: PI / 2 });
      for (const s of [-1, 1]) b.pon(lin, G.toro(r * 0.72, tr, 4, 40), s * r * 0.7, y, 0, { ry: PI / 2 });
    } else if (t === "voley") {
      // 6 caras de un cubo proyectado, cada una con 3 franjas (la del medio de color)
      const caras = [[{}, 0], [{ rx: PI }, 0], [{ rz: -PI / 2 }, 1], [{ rz: PI / 2 }, 1], [{ rx: PI / 2 }, 1], [{ rx: -PI / 2 }, 1]];
      caras.forEach(([o, giro], j) => b.en(0, y, 0, o, () => {
        for (let k = 0; k < 3; k++) b.pon(M("plastico", k === 1 ? (j % 2 ? p.color3 || "#f2c230" : p.color2 || "#2c5fb3") : c1, { r: 0.4 }), panelCubo(r, k), 0, 0, 0, giro ? { ry: PI / 2 } : null);
      }));
    } else if (t === "playa") {
      const cs = ["#d9342b", "#f4f4f2", "#2b6cd9", "#f2c230", "#f4f4f2", "#2fa14a"];
      for (let i = 0; i < 6; i++) b.pon(M("plastico", cs[i], { r: 0.25 }), gajo(r, (i * TAU) / 6, TAU / 6, 0, PI, 6, 16), 0, y, 0);
      for (const s of [1, -1]) b.pon(M("plastico", "#f4f4f2"), G.cil(r * 0.16, r * 0.16, 0.004, 16), 0, y + s * r * 0.99, 0);
    } else if (t === "tenis" || t === "beisbol") {
      b.pon(M("plastico", t === "tenis" ? "#f4f4f2" : "#c8282c", { r: 0.7 }), G.tubo(costura(r * 1.003), r * (t === "tenis" ? 0.06 : 0.04), 64, 4, true), 0, y, 0);
    } else if (t === "bolos") {
      for (const [a, d] of [[0, 0.3], [0.35, 0.42], [-0.35, 0.42]]) b.pon(M("mate", "#0c0c0c"), G.cil(r * 0.11, r * 0.11, 0.004, 12), Math.sin(a) * r * 0.4, y + r * 0.92, Math.cos(a) * r * d - r * 0.05, { rx: -0.35 });
    } else if (t === "medicinal") {
      b.pon(lin, G.toro(r * 1.001, r * 0.06, 4, 40), 0, y, 0, { rx: PI / 2 });
    } else if (t === "golf") {
      // sobre su soporte (tee) de madera
      b.pon(M("madera", "#e2c290"), G.torno([[0, 0], [0.002, 0], [0.004, 0.035], [0.01, 0.05], [0.011, 0.053], [0, 0.052]], 12), 0, 0, 0);
      b.pon(M("plastico", "#e6e6e2", { r: 0.5 }), G.esf(r * 0.98, 28, 18), 0, y + 0.05, 0);
    }
    b.agarre = { pos: [0, y, 0], eje: [0, 1, 0] };
  },

  dep_bolo(b, p, R) {
    const H = 0.38, pts = [[0.026, 0], [0.042, 0.03], [0.06, 0.1], [0.058, 0.16], [0.034, 0.23], [0.026, 0.26], [0.034, 0.3], [0.036, 0.34], [0.024, 0.37], [0, 0.38]];
    b.pon(M("pintura", "#f6f4ee"), G.torno([[0, 0], ...pts], 24), 0, 0, 0);
    for (const yy of [0.235, 0.255]) b.pon(M("pintura", "#c8282c"), G.cil(0.028, 0.0275, 0.008, 20), 0, yy, 0);
    b.agarre = { pos: [0, 0.27, 0], eje: [0, 1, 0] };
  },

  dep_palo(b, p, R) {
    const t = p.tipo || "golf";
    if (t === "golf") {
      b.pon(M("cromo", "#cdd2d6"), G.cil(0.006, 0.0045, 0.95, 8), 0, 0.5, 0);
      b.pon(M("goma", "#1c1c1c"), G.cil(0.012, 0.01, 0.26, 10), 0, 0.85, 0);
      b.pon(M("metal", "#9aa0a6", { r: 0.25 }), G.caja(0.1, 0.045, 0.025, 0.01), 0.04, 0.022, 0, { rz: 0.05 });
      b.agarre = { pos: [0, 0.88, 0], eje: [0, 1, 0] };
    } else {
      // paleta de ping-pong
      b.pon(M("madera", "#c8955a"), G.cil(0.075, 0.075, 0.008, 32), 0, 0.075 + 0.1, 0, { rx: PI / 2 });
      b.pon(M("goma", "#c0272d"), G.cil(0.074, 0.074, 0.002, 32), 0, 0.175, 0.005, { rx: PI / 2 });
      b.pon(M("goma", "#1c1c1c"), G.cil(0.074, 0.074, 0.002, 32), 0, 0.175, -0.005, { rx: PI / 2 });
      b.pon(M("madera_pulida", "#8a5a35"), G.caja(0.028, 0.1, 0.022, 0.008), 0, 0.05, 0);
      b.agarre = { pos: [0, 0.05, 0], eje: [0, 1, 0] };
    }
  },

  // Arcos de fútbol con red
  dep_arco(b, p, R) {
    const W = p.ancho ?? 7.32, H = p.alto ?? 2.44, D = p.fondo ?? 1.8, Dt = D * 0.45, r = p.poste ?? 0.06;
    const bl = M("pintura", p.color || "#f6f6f4"), red = M("tela", p.colorRed || "#ececea");
    for (const s of [-1, 1]) {
      b.pon(bl, G.cil(r, r, H, 12), s * (W / 2 + r), H / 2, 0);
      b.pon(M("metal", "#cfd3d7"), G.barra([s * (W / 2 + r), H, -Dt], [s * (W / 2 + r), 0.02, -D], r * 0.35, 6), 0, 0, 0);
      b.pon(M("metal", "#cfd3d7"), G.barra([s * (W / 2 + r), 0.02, 0], [s * (W / 2 + r), 0.02, -D], r * 0.35, 6), 0, 0, 0);
    }
    b.pon(bl, G.cil(r, r, W + 4 * r, 12), 0, H + r, 0, { rz: PI / 2 });
    b.pon(M("metal", "#cfd3d7"), G.barra([-W / 2, H, -Dt], [W / 2, H, -Dt], r * 0.35, 6), 0, 0, 0);
    b.pon(M("metal", "#cfd3d7"), G.barra([-W / 2, 0.02, -D], [W / 2, 0.02, -D], r * 0.35, 6), 0, 0, 0);
    if (p.red !== false) {
      const paso = p.paso ?? 0.3, nu = Math.round(W / paso), rr = Math.max(0.004, r * 0.08);
      const w = W / 2 + r;
      rejilla(b, red, [-w, 0.02, -D], [w, 0.02, -D], [w, H, -Dt], [-w, H, -Dt], nu, Math.round(H / paso), rr);
      rejilla(b, red, [-w, H, -Dt], [w, H, -Dt], [w, H, 0], [-w, H, 0], nu, Math.max(1, Math.round(Dt / paso)), rr);
      for (const s of [-1, 1]) {
        const x = s * w, n = Math.max(2, Math.round(D / paso));
        for (let i = 0; i <= n; i++) {
          const z = -(D * i) / n, top = z > -Dt ? H : H * (1 - (-z - Dt) / (D - Dt));
          b.pon(red, G.barra([x, 0.02, z], [x, Math.max(0.02, top), z], rr, 3), 0, 0, 0);
        }
        for (let j = 1; j < Math.round(H / paso); j++) {
          const yy = (H * j) / Math.round(H / paso), zb = -(Dt + (D - Dt) * (1 - yy / H));
          b.pon(red, G.barra([x, yy, 0], [x, yy, zb], rr, 3), 0, 0, 0);
        }
      }
    }
  },

  dep_canasta(b, p, R) {
    const t = p.tipo || "poste", Hr = p.altura ?? 3.05, k = p.escala ?? 1;
    const bl = M("plastico", "#f4f4f2", { r: 0.25 }), nar = M("pintura", "#e0601f"), gris = M("pintura", p.color || "#3a3f45");
    const zt = t === "pared" ? 0.05 : 1.0 * k, ancho = 1.8 * k, alto = 1.05 * k;
    if (t !== "pared") {
      b.pon(gris, G.cil(0.07 * k, 0.08 * k, Hr + 0.35 * k, 14), 0, (Hr + 0.35 * k) / 2, -0.2 * k);
      b.pon(gris, G.caja(0.6 * k, 0.12 * k, 0.6 * k, 0.02), 0, 0.06 * k, -0.2 * k);
      b.pon(gris, G.barra([0, Hr + 0.25 * k, -0.2 * k], [0, Hr + 0.25 * k, zt - 0.04], 0.04 * k, 8), 0, 0, 0);
      b.pon(gris, G.barra([0, Hr - 0.3 * k, -0.2 * k], [0, Hr + 0.05 * k, zt - 0.04], 0.03 * k, 8), 0, 0, 0);
    }
    const yb = Hr + 0.3 * k;
    b.pon(bl, G.caja(ancho, alto, 0.04 * k, 0.01), 0, yb, zt);
    const e = 0.035 * k;
    const ys = Hr + 0.2 * k, lin = M("plastico", "#d9342b");
    for (const [w, h, x, yy] of [[ancho, e, 0, yb + alto / 2 - e / 2], [ancho, e, 0, yb - alto / 2 + e / 2], [e, alto, -ancho / 2 + e / 2, yb], [e, alto, ancho / 2 - e / 2, yb],
      [0.59 * k, e, 0, ys + 0.225 * k], [0.59 * k, e, 0, ys - 0.225 * k], [e, 0.45 * k, -0.295 * k, ys], [e, 0.45 * k, 0.295 * k, ys]])
      b.pon(lin, G.caja(w, h, 0.005), x, yy, zt + 0.022 * k);
    const rr = 0.225 * k, zr = zt + 0.04 * k + 0.15 * k + rr;
    b.pon(nar, G.toro(rr, 0.01 * k, 6, 32), 0, Hr, zr, { rx: PI / 2 });
    b.pon(nar, G.caja(0.18 * k, 0.012 * k, 0.17 * k), 0, Hr, zt + 0.12 * k);
    const red = M("tela", "#f4f4f2"), n = 12;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a0 = (i / n) * TAU, a1 = ((i + s * 0.5) / n) * TAU;
      b.pon(red, G.barra([Math.cos(a0) * rr, Hr, zr + Math.sin(a0) * rr], [Math.cos(a1) * rr * 0.62, Hr - 0.4 * k, zr + Math.sin(a1) * rr * 0.62], 0.004 * k, 3), 0, 0, 0);
    }
    b.pon(red, G.toro(rr * 0.8, 0.004 * k, 3, 24), 0, Hr - 0.2 * k, zr, { rx: PI / 2 });
  },

  // Redes con postes: vóley, tenis, bádminton
  dep_red(b, p, R) {
    const W = p.ancho ?? 9.5, H = p.alto ?? 2.43, A = p.banda ?? 1.0, poste = M("pintura", p.color || "#2f4f6f");
    for (const s of [-1, 1]) {
      b.pon(poste, G.cil(0.04, 0.045, H + 0.1, 12), s * (W / 2 + 0.25), (H + 0.1) / 2, 0);
      b.pon(poste, G.cil(0.15, 0.17, 0.04, 16), s * (W / 2 + 0.25), 0.02, 0);
    }
    b.pon(M("tela", "#f4f4f2"), G.caja(W, 0.06, 0.008), 0, H - 0.03, 0);
    b.pon(M("plastico", "#222", { r: 0.8 }), G.cil(0.003, 0.003, W + 0.5, 4), 0, H - 0.03, 0, { rz: PI / 2 });
    const paso = p.paso ?? 0.12;
    rejilla(b, M("tela", p.colorRed || "#1f1f1f"), [-W / 2, H - A, 0], [W / 2, H - A, 0], [W / 2, H - 0.06, 0], [-W / 2, H - 0.06, 0], Math.round(W / paso), Math.round(A / paso), 0.004);
    if (p.bandaAbajo) b.pon(M("tela", "#f4f4f2"), G.caja(W, 0.04, 0.008), 0, H - A, 0);
  },

  dep_raqueta(b, p, R) {
    const t = p.tipo || "tenis";
    if (t === "volante") {
      b.pon(M("goma", "#f4f4f2"), G.semi(0.013, 12, 6), 0, 0.013, 0, { rx: PI });
      b.pon(M("plastico", "#f4f4f2", { doble: true, r: 0.7 }), G.cil(0.034, 0.013, 0.06, 16, true), 0, 0.043, 0);
      b.pon(M("plastico", "#e5e5e0"), G.toro(0.028, 0.0015, 3, 16), 0, 0.055, 0, { rx: PI / 2 });
      b.agarre = { pos: [0, 0.01, 0], eje: [0, 1, 0] };
      return;
    }
    const a = p.a ?? (t === "tenis" ? 0.125 : 0.1), c = p.c ?? (t === "tenis" ? 0.16 : 0.12), mango = p.mango ?? (t === "tenis" ? 0.2 : 0.22), cuello = p.cuello ?? (t === "tenis" ? 0.14 : 0.2);
    const marco = M("pintura", p.color || "#2c5fb3"), yc = mango + cuello + c;
    b.pon(M("goma", p.colorMango || "#1d1d1f"), G.cil(t === "tenis" ? 0.015 : 0.012, t === "tenis" ? 0.015 : 0.012, mango, 8), 0, mango / 2, 0);
    if (t === "tenis") for (const s of [-1, 1]) b.pon(marco, G.barra([0, mango, 0], [s * a * 0.55, mango + cuello + 0.02, 0], 0.008, 6), 0, 0, 0);
    else b.pon(M("metal", "#c8ccd0"), G.cil(0.0035, 0.0035, cuello, 6), 0, mango + cuello / 2, 0);
    b.pon(marco, G.toro(c, t === "tenis" ? 0.009 : 0.005, 6, 40), 0, yc, 0, { s: [a / c, 1, 1] });
    const cuerda = M("plastico", p.cuerdas || "#f0f0ea", { r: 0.6 }), n = t === "tenis" ? 9 : 10;
    for (let i = 1; i < n; i++) {
      const x = -a + (2 * a * i) / n, h = c * Math.sqrt(1 - (x / a) ** 2);
      b.pon(cuerda, G.caja(0.0015, h * 2, 0.0015), x, yc, 0);
      const y = -c + (2 * c * i) / n, w = a * Math.sqrt(1 - (y / c) ** 2);
      b.pon(cuerda, G.caja(w * 2, 0.0015, 0.0015), 0, yc + y, 0);
    }
    b.agarre = { pos: [0, mango * 0.5, 0], eje: [0, 1, 0] };
  },

  dep_mesa_pingpong(b, p, R) {
    const W = 2.74, D = 1.525, H = 0.76, top = M("pintura", p.color || "#1f5e8f", { r: 0.45 }), bl = M("pintura", "#f4f4f2"), neg = M("metal", "#2a2a2a", { r: 0.5 });
    b.pon(top, G.caja(W, 0.025, D), 0, H - 0.0125, 0);
    for (const s of [-1, 1]) {
      b.pon(bl, G.caja(W, 0.002, 0.02), 0, H + 0.001, s * (D / 2 - 0.01));
      b.pon(bl, G.caja(0.02, 0.002, D), s * (W / 2 - 0.01), H + 0.001, 0);
      b.pon(neg, G.caja(0.06, H - 0.03, 0.06), s * (W / 2 - 0.3), (H - 0.03) / 2, 0);
      b.pon(neg, G.caja(0.06, 0.05, D - 0.2), s * (W / 2 - 0.3), 0.08, 0);
      b.pon(neg, G.caja(0.06, 0.06, D - 0.3), s * (W / 2 - 0.3), H - 0.06, 0);
      for (const z of [-1, 1]) b.pon(M("goma", "#1a1a1a"), G.cil(0.03, 0.03, 0.025, 10), s * (W / 2 - 0.3), 0.03, z * (D / 2 - 0.12), { rz: PI / 2 });
    }
    b.pon(bl, G.caja(W, 0.002, 0.004), 0, H + 0.001, 0);
    b.pon(M("tela", "#151515"), G.caja(0.004, 0.15, D + 0.3), 0, H + 0.075, 0);
    b.pon(bl, G.caja(0.006, 0.015, D + 0.3), 0, H + 0.15, 0);
    for (const s of [-1, 1]) b.pon(M("metal", "#8a8f94"), G.cil(0.008, 0.008, 0.16, 6), 0, H + 0.08, s * (D / 2 + 0.15));
    b.superficie = { y: H, ancho: W, fondo: D };
  },

  dep_pesa(b, p, R) {
    const t = p.tipo || "mancuerna", neg = M("goma", p.color || "#202224", { r: 0.7 }), cr = M("cromo", "#cfd3d7");
    if (t === "mancuerna") {
      const kg = p.kg ?? 5, rr = 0.04 + kg * 0.005, L = 0.08 + kg * 0.006;
      b.pon(cr, G.cil(0.015, 0.015, 0.14, 10), 0, rr, 0, { rz: PI / 2 });
      for (const s of [-1, 1]) b.pon(neg, G.cil(rr, rr, L, 6), s * (0.07 + L / 2), rr, 0, { rz: PI / 2, rx: PI / 6 });
      b.agarre = { pos: [0, rr, 0], eje: [1, 0, 0] };
    } else if (t === "rusa") {
      const r = 0.1;
      b.pon(M("hierro", p.color || "#26282a"), G.esf(r, 20, 14), 0, r * 0.92, 0, { s: [1, 0.95, 1] });
      b.pon(M("hierro", p.color || "#26282a"), G.cil(r * 0.6, r * 0.6, 0.02, 16), 0, 0.01, 0);
      b.pon(M("hierro", p.color || "#26282a"), G.toro(r * 0.6, 0.019, 8, 20, PI), 0, r * 1.75, 0);
      for (const s of [-1, 1]) b.pon(M("hierro", p.color || "#26282a"), G.cil(0.019, 0.021, r * 0.6, 8), s * r * 0.6, r * 1.47, 0);
      b.agarre = { pos: [0, r * 2.3, 0], eje: [1, 0, 0] };
    } else if (t === "barra") {
      const L = 2.2, rr = 0.225;
      b.pon(cr, G.cil(0.014, 0.014, L, 10), 0, rr, 0, { rz: PI / 2 });
      for (const s of [-1, 1]) {
        b.pon(neg, G.cil(rr, rr, 0.05, 28), s * 0.75, rr, 0, { rz: PI / 2 });
        b.pon(M("pintura", "#c8282c"), G.cil(rr * 0.8, rr * 0.8, 0.04, 24), s * 0.82, rr, 0, { rz: PI / 2 });
        b.pon(cr, G.cil(0.03, 0.03, 0.04, 10), s * 0.66, rr, 0, { rz: PI / 2 });
      }
    } else {
      const rr = 0.225;
      b.pon(neg, G.torno([[0.026, 0], [rr, 0], [rr, 0.045], [rr * 0.9, 0.05], [0.06, 0.03], [0.026, 0.05]], 32), 0, 0, 0);
    }
  },

  dep_soga(b, p, R) {
    const mg = M("plastico", p.color || "#d9342b"), cu = M("plastico", p.color2 || "#2b6cd9", { r: 0.7 });
    for (const s of [-1, 1]) b.pon(mg, G.cil(0.016, 0.014, 0.14, 10), s * 0.2, 0.016, 0.3, { rx: PI / 2 });
    const pts = [[-0.2, 0.012, 0.22], [-0.3, 0.008, -0.1], [-0.15, 0.008, -0.45], [0.15, 0.008, -0.5], [0.32, 0.008, -0.15], [0.2, 0.012, 0.22]];
    b.pon(cu, G.tubo(pts, 0.004, 40, 4), 0, 0, 0);
    b.agarre = { pos: [0.2, 0.016, 0.3], eje: [0, 0, 1] };
  },

  dep_colchoneta(b, p, R) {
    const t = p.tipo || "enrollada", c = p.color || "#6a4fb3";
    if (t === "enrollada") {
      b.pon(M("goma", c, { r: 0.8 }), G.cil(0.07, 0.07, 0.61, 24), 0, 0.07, 0, { rz: PI / 2 });
      for (const s of [-1, 1]) for (const rr of [0.05, 0.03]) b.pon(M("goma", "#3a2a66"), G.toro(rr, 0.0015, 3, 20), s * 0.306, 0.07, 0, { ry: PI / 2 });
      for (const s of [-1, 1]) b.pon(M("tela", "#2a2a2a"), G.toro(0.071, 0.006, 4, 24), s * 0.2, 0.07, 0, { ry: PI / 2 });
      b.agarre = { pos: [0, 0.07, 0], eje: [1, 0, 0] };
    } else if (t === "extendida") {
      b.pon(M("goma", c, { r: 0.8 }), G.caja(0.61, 0.005, 1.6, 0.002), 0, 0.0025, 0.1);
      b.pon(M("goma", c, { r: 0.8 }), G.cil(0.06, 0.06, 0.61, 20), 0, 0.06, -0.76, { rz: PI / 2 });
    } else {
      b.pon(M("cuero", c, { r: 0.6 }), G.caja(1.0, 0.05, 2.0, 0.02), 0, 0.025, 0);
      for (let i = 1; i < 4; i++) b.pon(M("cuero", "#1e4f8a"), G.caja(1.0, 0.052, 0.006), 0, 0.025, -1 + i * 0.5);
    }
  },

  dep_cono(b, p, R) {
    const t = p.tipo || "cono", c = p.color || "#f06a1d";
    if (t === "cono") {
      const H = p.alto ?? 0.45;
      b.pon(M("plastico", c, { r: 0.5 }), G.caja(H * 0.8, 0.02, H * 0.8, 0.01), 0, 0.01, 0);
      b.pon(M("plastico", c, { r: 0.5 }), G.cil(0.02, H * 0.3, H, 20), 0, H / 2, 0);
      b.pon(M("plastico", "#f4f4f2", { r: 0.4 }), G.cil(H * 0.15, H * 0.19, H * 0.18, 20), 0, H * 0.55, 0);
      b.agarre = { pos: [0, H * 0.85, 0], eje: [0, 1, 0] };
    } else if (t === "platito") {
      b.pon(M("plastico", c, { r: 0.5, doble: true }), G.torno([[0.1, 0], [0.09, 0.02], [0.03, 0.05], [0.022, 0.05]], 24), 0, 0, 0);
    } else if (t === "valla") {
      const W = 0.9, H = 0.76, bl = M("pintura", "#f4f4f2"), m = M("metal", "#555a60");
      for (const s of [-1, 1]) {
        b.pon(m, G.caja(0.03, 0.03, 0.7), s * W / 2, 0.015, -0.2);
        b.pon(m, G.caja(0.03, H, 0.03), s * W / 2, H / 2, 0);
      }
      b.pon(bl, G.caja(W + 0.03, 0.07, 0.015), 0, H - 0.035, 0.02);
      for (let i = 0; i < 4; i++) b.pon(M("pintura", "#111"), G.caja(0.09, 0.072, 0.017), -W / 2 + 0.15 + i * 0.22, H - 0.035, 0.02);
    } else if (t === "banderin") {
      b.pon(M("plastico", "#f4f4f2"), G.cil(0.015, 0.015, 1.5, 8), 0, 0.75, 0);
      b.pon(M("tela", c, { doble: true }), G.caja(0.004, 0.35, 0.45), 0, 1.3, 0.23);
      b.pon(M("plastico", "#222"), G.cil(0.04, 0.05, 0.03, 10), 0, 0.015, 0);
    } else {
      // escalera de agilidad sobre el piso
      const n = 8, L = 4;
      for (const s of [-1, 1]) b.pon(M("tela", "#1d1d1f"), G.caja(0.03, 0.006, L), s * 0.22, 0.003, 0);
      for (let i = 0; i < n; i++) b.pon(M("plastico", c), G.caja(0.46, 0.012, 0.035), 0, 0.006, -L / 2 + 0.2 + (i * (L - 0.4)) / (n - 1));
    }
  },

  dep_trofeo(b, p, R) {
    const t = p.tipo || "copa", oro = M("oro", p.color || "#d4ad3c"), mad = M("madera_pulida", "#2a1a12");
    if (t === "copa") {
      const H = p.alto ?? 0.35, k = H / 0.35;
      b.pon(mad, G.caja(0.13 * k, 0.07 * k, 0.13 * k, 0.005), 0, 0.035 * k, 0);
      b.pon(oro, G.caja(0.07 * k, 0.025 * k, 0.002), 0, 0.035 * k, 0.066 * k);
      const pts = [[0.04, 0], [0.04, 0.01], [0.014, 0.03], [0.012, 0.1], [0.03, 0.12], [0.075, 0.16], [0.085, 0.22], [0.09, 0.26]].map(([r, y]) => [r * k, y * k]);
      b.pon(oro, G.torno([[0, 0], ...pts, [0.084 * k, 0.262 * k], [0.08 * k, 0.15 * k], [0, 0.14 * k]], 28), 0, 0.07 * k, 0);
      for (const ry of [0, PI]) asa(b, oro, 0.08 * k, 0.15 * k + 0.07 * k, 0.32 * k, 0.05 * k, 0.007 * k, 0, ry);
      if (p.tapa) {
        b.pon(oro, G.torno([[0, 0], [0.09 * k, 0], [0.07 * k, 0.03 * k], [0.02 * k, 0.05 * k], [0.012 * k, 0.07 * k], [0.025 * k, 0.09 * k], [0, 0.1 * k]], 24), 0, 0.335 * k, 0);
        b.pon(mad, G.caja(0.17 * k, 0.05 * k, 0.17 * k, 0.005), 0, 0.025 * k, 0);
        b.pon(mad, G.caja(0.13 * k, 0.07 * k, 0.13 * k, 0.005), 0, 0.085 * k, 0);
      }
      b.agarre = { pos: [0, 0.14 * k, 0], eje: [0, 1, 0] };
    } else if (t === "medalla") {
      b.pon(oro, G.cil(0.035, 0.035, 0.005, 28), 0, 0.035, 0, { rx: PI / 2 });
      b.pon(M("oro", "#b8922c"), G.cil(0.024, 0.024, 0.0065, 24), 0, 0.035, 0, { rx: PI / 2 });
      for (const s of [-1, 1]) b.pon(M("tela", p.cinta || "#c8282c"), G.caja(0.022, 0.2, 0.002), s * 0.03, 0.16, 0, { rz: -s * 0.28 });
      b.agarre = { pos: [0, 0.25, 0], eje: [0, 1, 0] };
    } else if (t === "estrella") {
      b.pon(mad, G.caja(0.1, 0.12, 0.1, 0.005), 0, 0.06, 0);
      b.pon(oro, G.cil(0.012, 0.016, 0.1, 10), 0, 0.17, 0);
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + PI / 2, rr = i % 2 ? 0.035 : 0.08; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
      b.pon(oro, G.extru(pts, 0.02, 0.004), 0, 0.3, 0);
    } else {
      // podio de tres puestos
      const bl = M("pintura", "#f2f2ee");
      for (const [x, h, c] of [[0, 0.5, "#d4ad3c"], [-0.62, 0.35, "#b9bec4"], [0.62, 0.25, "#b0703c"]]) {
        b.pon(bl, G.caja(0.6, h, 0.6, 0.01), x, h / 2, 0);
        b.pon(M("pintura", c), G.caja(0.602, 0.05, 0.602), x, h - 0.06, 0);
        b.pon(M("pintura", c), G.cil(0.08, 0.08, 0.004, 24), x, h * 0.45, 0.301, { rx: PI / 2 });
      }
      b.superficie = { y: 0.5, ancho: 0.6, fondo: 0.6 };
    }
  },

  dep_mano(b, p, R) {
    const t = p.tipo;
    if (t === "silbato") {
      const m = M(p.mat || "cromo", p.color || "#d3d6da");
      b.pon(m, G.cil(0.013, 0.013, 0.022, 20), 0, 0.013, 0, { rx: PI / 2 });
      b.pon(m, G.caja(0.03, 0.012, 0.016, 0.004), 0.028, 0.018, 0);
      b.pon(m, G.toro(0.008, 0.0015, 4, 12), -0.018, 0.02, 0, { ry: PI / 2 });
      b.pon(M("tela", "#c8282c"), G.tubo([[-0.025, 0.02, 0], [-0.06, 0.004, 0.04], [-0.1, 0.004, 0.0], [-0.07, 0.004, -0.05], [-0.025, 0.02, 0]], 0.002, 24, 3), 0, 0, 0);
      b.agarre = { pos: [0.02, 0.015, 0], eje: [1, 0, 0] };
    } else if (t === "cronometro") {
      b.pon(M("cromo", "#cfd3d7"), G.cil(0.03, 0.03, 0.016, 32), 0, 0.03, 0, { rx: PI / 2 });
      b.pon(M("ceramica", "#f6f4ee"), G.cil(0.025, 0.025, 0.017, 32), 0, 0.03, 0, { rx: PI / 2 });
      b.pon(M("cromo", "#cfd3d7"), G.cil(0.005, 0.005, 0.012, 8), 0, 0.066, 0);
      b.pon(M("cromo", "#cfd3d7"), G.toro(0.007, 0.0015, 4, 12), 0, 0.077, 0);
      for (const s of [-1, 1]) b.pon(M("cromo", "#cfd3d7"), G.cil(0.003, 0.003, 0.008, 6), s * 0.022, 0.056, 0, { rz: -s * 0.7 });
      b.pon(M("mate", "#c8282c"), G.caja(0.0015, 0.02, 0.001), 0.003, 0.038, 0.009, { rz: -0.3 });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.pon(M("mate", "#222"), G.caja(0.0012, 0.004, 0.001), Math.sin(a) * 0.021, 0.03 + Math.cos(a) * 0.021, 0.0088, { rz: -a }); }
      b.agarre = { pos: [0, 0.03, 0], eje: [0, 1, 0] };
    } else if (t === "maletin") {
      const c = p.color || "#1f4f8a";
      b.pon(M("tela", c), G.caja(0.55, 0.28, 0.28, 0.1), 0, 0.14, 0);
      for (const s of [-1, 1]) b.pon(M("tela", "#1d1d1f"), G.cil(0.11, 0.11, 0.004, 20), s * 0.276, 0.14, 0, { rz: PI / 2 });
      b.pon(M("metal", "#c8ccd0"), G.caja(0.4, 0.006, 0.006), 0, 0.28, 0.0);
      for (const s of [-1, 1]) b.pon(M("tela", "#1d1d1f"), G.toro(0.07, 0.008, 4, 16, PI), s * 0.07, 0.275, 0, { ry: PI / 2 });
      b.pon(M("tela", "#1d1d1f"), G.caja(0.555, 0.03, 0.285), 0, 0.06, 0);
      b.agarre = { pos: [0, 0.34, 0], eje: [1, 0, 0] };
    } else if (t === "casco") {
      const c = p.color || "#2b8fd9";
      b.pon(M("pintura", c), G.semi(0.13, 24, 10), 0, 0.03, 0, { s: [0.82, 0.95, 1.08] });
      b.pon(M("plastico", "#1d1d1f"), G.toro(0.13, 0.006, 4, 32), 0, 0.03, 0, { rx: PI / 2, s: [0.82, 1.08, 1] });
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.pon(M("mate", "#1d1d1f"), G.caja(0.018, 0.006, 0.09), s * (0.025 + i * 0.03), 0.14 - i * 0.022, -0.01, { rz: -s * (0.2 + i * 0.35) });
      b.pon(M("plastico", "#1d1d1f"), G.caja(0.12, 0.012, 0.04, 0.004), 0, 0.04, 0.14, { rx: 0.3 });
      for (const s of [-1, 1]) b.pon(M("tela", "#1d1d1f"), G.caja(0.004, 0.08, 0.012), s * 0.1, -0.01, 0.0);
      b.agarre = { pos: [0, 0.05, -0.1], eje: [1, 0, 0] };
    }
  },

  dep_patin(b, p, R) {
    const t = p.tipo || "linea", c = p.color || "#2b2f36", bota = M(t === "hielo" ? "cuero" : "plastico", c, { r: 0.5 });
    const y0 = t === "hielo" ? 0.07 : 0.08;
    b.pon(bota, G.extru([[-0.06, 0], [0.18, 0], [0.19, 0.03], [0.17, 0.06], [0.05, 0.08], [0.04, 0.2], [-0.07, 0.22], [-0.08, 0.04]], 0.095, 0.01), 0, y0, 0, { ry: -PI / 2 });
    b.pon(M("tela", "#e8e8e4"), G.caja(0.095, 0.01, 0.02), 0, y0 + 0.22, 0.0);
    for (let i = 0; i < 4; i++) b.pon(M("tela", "#e8e8e4"), G.caja(0.07, 0.004, 0.006), 0, y0 + 0.09 + i * 0.03, 0.05 - i * 0.002, { rx: 0.1 });
    if (t === "linea") {
      b.pon(M("metal", "#8e949a"), G.caja(0.03, 0.03, 0.28), 0, 0.065, 0.05);
      for (let i = 0; i < 4; i++) b.pon(M("goma", p.ruedas || "#c8e33a", { r: 0.5 }), G.cil(0.034, 0.034, 0.022, 16), 0, 0.034, -0.06 + i * 0.074, { rz: PI / 2 });
    } else if (t === "hielo") {
      b.pon(M("cromo", "#d6dade"), G.extru([[-0.09, 0], [0.18, 0], [0.22, 0.03], [0.2, 0.04], [-0.1, 0.012]], 0.004), 0, 0.02, 0.05, { ry: -PI / 2 });
      for (const z of [-0.05, 0.15]) b.pon(M("cromo", "#d6dade"), G.caja(0.004, 0.05, 0.02), 0, 0.045, z);
    } else {
      b.pon(M("metal", "#8e949a"), G.caja(0.07, 0.015, 0.22), 0, 0.07, 0.05);
      for (const z of [-0.03, 0.14]) for (const s of [-1, 1]) b.pon(M("goma", p.ruedas || "#f2c230", { r: 0.5 }), G.cil(0.03, 0.03, 0.03, 14), s * 0.045, 0.03, z, { rz: PI / 2 });
      b.pon(M("goma", "#d9342b"), G.cil(0.015, 0.018, 0.02, 10), 0, 0.06, 0.2, { rx: PI / 2 });
    }
    b.agarre = { pos: [0, y0 + 0.2, -0.05], eje: [1, 0, 0] };
  },

  dep_tabla(b, p, R) {
    const L = p.largo ?? 2.1, W = p.ancho ?? 0.55, t = p.tipo || "surf", c = p.color || "#f4f2ea";
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24, z = -L / 2 + L * u;
      const w = t === "surf" ? (W / 2) * Math.pow(Math.sin(PI * Math.pow(u, 0.85)), 0.6) : (W / 2) * (u > 0.85 ? Math.sqrt(Math.max(0, 1 - ((u - 0.85) / 0.15) ** 2)) * 0.3 + 0.7 : 1);
      pts.push([Math.max(t === "surf" ? 0.02 : W * 0.35, w || 0), z]);
    }
    const contorno = [...pts.map(([w, z]) => [w, z]), ...pts.slice().reverse().map(([w, z]) => [-w, z])];
    const e = t === "surf" ? 0.06 : 0.05;
    b.pon(M("pintura", c, { r: 0.25 }), G.extru(contorno, e * 0.6, e * 0.2, null, 1), 0, e / 2 + (t === "surf" ? 0.12 : 0), 0, { rx: -PI / 2 });
    b.pon(M("pintura", p.color2 || "#2b8fd9"), G.caja(0.03, e * 0.82, L * 0.9), 0, e / 2 + (t === "surf" ? 0.12 : 0), 0);
    if (t === "surf") {
      b.pon(M("plastico", "#1d1d1f"), G.extru([[0, 0], [0.12, 0], [0.04, 0.12]], 0.008), 0, 0.12, -L / 2 + 0.2, { ry: PI / 2, rz: PI });
      b.agarre = { pos: [W / 2, 0.15, 0], eje: [0, 0, 1] };
    } else b.agarre = { pos: [W / 2, 0.03, 0], eje: [0, 0, 1] };
  },

  dep_inflable(b, p, R) {
    const t = p.tipo || "flotador";
    if (t === "flotador") {
      const R0 = p.radio ?? 0.3, r = R0 * 0.38, cs = [p.color || "#d9342b", "#f4f4f2"];
      for (let i = 0; i < 8; i++) b.pon(M("plastico", cs[i % 2], { r: 0.25 }), G.toro(R0, r, 12, 6, TAU / 8 + 0.001), 0, r, 0, { rx: PI / 2, rz: (i * TAU) / 8 });
      b.agarre = { pos: [R0 + r * 0.8, r, 0], eje: [0, 0, 1] };
    } else if (t === "colchon") {
      const c = p.color || "#2fa1d9";
      for (let i = 0; i < 11; i++) b.pon(M("plastico", i % 2 ? c : "#f2c230", { r: 0.3 }), G.cil(0.075, 0.075, 0.7, 14), 0, 0.075, -0.8 + i * 0.15, { rz: PI / 2 });
      b.pon(M("plastico", c, { r: 0.3 }), G.cil(0.11, 0.11, 0.72, 14), 0, 0.11, -0.98, { rz: PI / 2 });
    } else {
      // flotadores de brazo
      for (const s of [-1, 1]) {
        b.pon(M("plastico", p.color || "#f28c1d", { r: 0.3 }), G.toro(0.06, 0.045, 10, 16), s * 0.12, 0.1, 0, { s: [1, 1, 1.3] });
      }
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("dep_pelota", "deportes", "mano", [
    ["pelota_futbol", "pelota de fútbol", L("balón de fútbol|pelota|balón|soccer ball|football"), "Pelota de fútbol blanca con parches pentagonales negros.", { tipo: "futbol", radio: 0.11 }],
    ["pelota_basquet", "pelota de básquet", L("balón de baloncesto|pelota de básquetbol|basketball"), "Pelota naranja de básquet con costuras negras.", { tipo: "basquet", radio: 0.12, color: "#d9671f" }],
    ["pelota_voley", "pelota de vóley", L("balón de voleibol|volleyball"), "Pelota de vóley con paneles curvos blancos, azules y amarillos.", { tipo: "voley", radio: 0.105 }],
    ["pelota_tenis", "pelota de tenis", L("bola de tenis|tennis ball"), "Pelota de tenis amarillo verdosa con costura blanca.", { tipo: "tenis", radio: 0.033, color: "#d6e63a" }],
    ["pelota_playa", "pelota de playa", L("pelota inflable|beach ball"), "Pelota inflable de gajos de colores.", { tipo: "playa", radio: 0.2 }],
    ["pelota_rugby", "pelota de rugby", L("balón ovalado|rugby ball|american football"), "Balón ovalado de cuero marrón con costura de cordones.", { tipo: "rugby", radio: 0.15, color: "#8a4b26" }],
    ["pelota_beisbol", "pelota de béisbol", L("bola de béisbol|baseball"), "Pelota blanca de béisbol con costura roja.", { tipo: "beisbol", radio: 0.037 }],
    ["pelota_pingpong", "pelota de ping-pong", L("pelotita de tenis de mesa|ping pong ball"), "Pelotita naranja de tenis de mesa.", { tipo: "pingpong", radio: 0.02, color: "#f28c1d" }],
    ["bola_boliche", "bola de boliche", L("bola de bolos|bowling ball"), "Bola de boliche brillante con tres agujeros.", { tipo: "bolos", radio: 0.109, color: "#1f3d8a" }],
    ["pelota_golf", "pelota de golf", L("bola de golf|golf ball"), "Pelotita blanca de golf con hoyuelos.", { tipo: "golf", radio: 0.0215 }],
    ["pelota_pilates", "pelota de pilates", L("fitball|pelota de ejercicio|gym ball"), "Pelota grande de ejercicio para pilates.", { tipo: "lisa", radio: 0.33, color: "#5aa0d9" }, "suelo"],
    ["balon_medicinal", "balón medicinal", L("pelota con peso|medicine ball"), "Balón medicinal pesado de goma negra con franja roja.", { tipo: "medicinal", radio: 0.14, color: "#26282b", color2: "#c8282c" }],
  ]),
  ...lote("dep_bolo", "deportes", "mano", [
    ["bolo", "bolo", L("pino de boliche|bowling pin|skittle"), "Bolo blanco de boliche con franjas rojas en el cuello.", {}],
  ]),
  ...lote("dep_palo", "deportes", "mano", [
    ["palo_golf", "palo de golf", L("bastón de golf|golf club"), "Palo de golf con varilla cromada, empuñadura negra y cabeza de metal.", { tipo: "golf" }],
    ["paleta_pingpong", "paleta de ping-pong", L("raqueta de tenis de mesa|ping pong paddle"), "Paleta de tenis de mesa con goma roja y negra.", { tipo: "paleta" }],
  ]),
  ...lote("dep_arco", "deportes", "suelo", [
    ["arco_futbol", "arco de fútbol", L("portería|arco|meta|soccer goal|goal"), "Arco de fútbol reglamentario con postes blancos y red.", {}],
    ["arco_futsal", "arco de fulbito", L("arco de futsal|portería pequeña|futsal goal"), "Arco de fulbito de 3 por 2 metros con red.", { ancho: 3, alto: 2, fondo: 1.0, poste: 0.05, paso: 0.2 }],
    ["arco_mini", "arco de práctica", L("arco pequeño de niños|mini goal"), "Arco pequeño de práctica para niños, de tubo y red.", { ancho: 1.5, alto: 1.0, fondo: 0.6, poste: 0.025, paso: 0.12, color: "#f2f2ee" }],
  ]),
  ...lote("dep_canasta", "deportes", "suelo", [
    ["canasta_basquet", "canasta de básquet", L("aro de básquet|tablero de básquet|basketball hoop"), "Canasta de básquet con poste, tablero blanco, aro naranja y red.", {}],
    ["canasta_pared", "tablero de básquet de pared", L("aro de pared|wall basketball hoop"), "Tablero de básquet con aro y red, para colgar en la pared.", { tipo: "pared", altura: 0.05 }, "pared"],
    ["canasta_mini", "canasta infantil", L("aro de básquet de niños|mini hoop"), "Canasta pequeña de básquet para niños.", { escala: 0.55, altura: 1.6, color: "#2b6cd9" }],
  ]),
  ...lote("dep_red", "deportes", "suelo", [
    ["red_voley", "red de vóley", L("malla de vóley|volleyball net"), "Red de vóley con dos postes y banda blanca arriba.", { bandaAbajo: true }],
    ["red_tenis", "red de tenis", L("malla de tenis|tennis net"), "Red baja de tenis con postes verdes.", { ancho: 12.8, alto: 1.07, banda: 1.0, color: "#2f5f3f", paso: 0.15 }],
    ["red_badminton", "red de bádminton", L("malla de bádminton|badminton net"), "Red de bádminton angosta a media altura.", { ancho: 6.1, alto: 1.55, banda: 0.76, color: "#3a3f45", paso: 0.1, bandaAbajo: true }],
  ]),
  ...lote("dep_raqueta", "deportes", "mano", [
    ["raqueta_tenis", "raqueta de tenis", L("raqueta|tennis racket"), "Raqueta de tenis con marco azul, cuerdas y mango negro.", { tipo: "tenis" }],
    ["raqueta_badminton", "raqueta de bádminton", L("badminton racket"), "Raqueta liviana de bádminton de varilla delgada.", { tipo: "badminton", color: "#c8282c" }],
    ["raqueta_fronton", "raqueta de frontón", L("paleta de frontón|squash racket"), "Raqueta de frontón de cabeza más redonda y mango corto.", { tipo: "tenis", a: 0.11, c: 0.12, mango: 0.17, cuello: 0.1, color: "#2a2a2a", cuerdas: "#f2c230" }],
    ["volante_badminton", "volante de bádminton", L("pluma de bádminton|gallito|shuttlecock"), "Volante de bádminton con base de corcho y falda blanca.", { tipo: "volante" }],
  ]),
  ...lote("dep_mesa_pingpong", "deportes", "suelo", [
    ["mesa_pingpong", "mesa de ping-pong", L("mesa de tenis de mesa|ping pong table"), "Mesa azul de tenis de mesa con líneas blancas y red.", {}],
  ]),
  ...lote("dep_pesa", "deportes", "mano", [
    ["mancuerna", "mancuerna", L("pesa de mano|dumbbell"), "Mancuerna con mango cromado y pesas hexagonales de goma.", { tipo: "mancuerna", kg: 5 }],
    ["mancuerna_ligera", "mancuerna liviana", L("pesita|light dumbbell"), "Mancuerna liviana de un kilo, de color.", { tipo: "mancuerna", kg: 1, color: "#d94a8a" }],
    ["pesa_rusa", "pesa rusa", L("kettlebell|pesa con asa"), "Pesa rusa de hierro con asa.", { tipo: "rusa" }],
    ["barra_pesas", "barra con discos", L("haltera|barra olímpica|barbell"), "Barra larga de levantamiento con discos a cada lado.", { tipo: "barra" }, "suelo"],
    ["disco_pesa", "disco de pesa", L("plato de pesas|weight plate"), "Disco de pesa de goma negra, echado en el piso.", { tipo: "disco" }, "suelo"],
  ]),
  ...lote("dep_soga", "deportes", "mano", [
    ["soga_saltar", "soga para saltar", L("cuerda de saltar|jump rope|skipping rope"), "Soga de saltar con mangos rojos, en el piso.", {}],
  ]),
  ...lote("dep_colchoneta", "deportes", "suelo", [
    ["mat_yoga", "mat de yoga enrollado", L("colchoneta de yoga|esterilla|yoga mat"), "Mat de yoga enrollado y atado con dos cintas.", { tipo: "enrollada" }, "mano"],
    ["mat_yoga_abierto", "mat de yoga extendido", L("esterilla extendida|yoga mat unrolled"), "Mat de yoga extendido en el piso con un extremo enrollado.", { tipo: "extendida", color: "#3fa07a" }],
    ["colchoneta_gimnasia", "colchoneta de gimnasia", L("colchoneta|gym mat"), "Colchoneta gruesa azul plegable de gimnasio.", { tipo: "gimnasia", color: "#2b5fb3" }],
  ]),
  ...lote("dep_cono", "deportes", "suelo", [
    ["cono_entrenamiento", "cono de entrenamiento", L("cono|conito|traffic cone|training cone"), "Cono naranja con franja blanca y base cuadrada.", { tipo: "cono" }, "mano"],
    ["platito_entrenamiento", "platito de entrenamiento", L("cono plato|disc cone|marker"), "Cono bajo tipo platito para marcar ejercicios.", { tipo: "platito", color: "#f2c230" }],
    ["valla_atletismo", "valla de atletismo", L("vallas|hurdle"), "Valla de atletismo con travesaño blanco y negro.", { tipo: "valla" }],
    ["banderin_corner", "banderín de córner", L("bandera de esquina|corner flag"), "Banderín de esquina de cancha de fútbol.", { tipo: "banderin", color: "#f2c230" }],
    ["escalera_agilidad", "escalera de agilidad", L("escalera de coordinación|agility ladder"), "Escalera de agilidad tendida en el piso con peldaños amarillos.", { tipo: "escalera", color: "#f2c230" }],
  ]),
  ...lote("dep_trofeo", "deportes", "mano", [
    ["trofeo_copa", "trofeo", L("copa de campeón|copa|trophy|cup"), "Copa dorada de trofeo con dos asas sobre base de madera.", { tipo: "copa" }, "mesa"],
    ["trofeo_grande", "copa grande de campeonato", L("trofeo grande|big trophy"), "Copa dorada grande de campeonato.", { tipo: "copa", alto: 0.6, tapa: true }, "mesa"],
    ["trofeo_estrella", "trofeo de estrella", L("premio estrella|star trophy"), "Trofeo con una estrella dorada sobre columna y base.", { tipo: "estrella" }, "mesa"],
    ["medalla", "medalla", L("medalla de oro|medal"), "Medalla dorada con cinta roja.", { tipo: "medalla" }],
    ["medalla_plata", "medalla de plata", L("silver medal"), "Medalla plateada con cinta azul.", { tipo: "medalla", color: "#c3c8cd", cinta: "#2b5fb3" }],
    ["podio", "podio", L("podio de premiación|podium"), "Podio blanco de tres puestos con franjas oro, plata y bronce.", { tipo: "podio" }, "suelo"],
  ]),
  ...lote("dep_mano", "deportes", "mano", [
    ["silbato", "silbato", L("pito|whistle"), "Silbato metálico con cordón rojo.", { tipo: "silbato" }],
    ["cronometro", "cronómetro", L("reloj de mano|stopwatch"), "Cronómetro de mano plateado con botones.", { tipo: "cronometro" }],
    ["maletin_deportivo", "maletín deportivo", L("bolso deportivo|maleta de gimnasio|gym bag|duffel bag"), "Bolso deportivo cilíndrico con asas y cierre.", { tipo: "maletin" }],
    ["casco_bicicleta", "casco de bicicleta", L("casco|bike helmet"), "Casco de ciclismo con ventilaciones y visera.", { tipo: "casco" }, "cabeza"],
  ]),
  ...lote("dep_patin", "deportes", "mano", [
    ["patin_linea", "patín en línea", L("roller|patines en línea|inline skate"), "Patín en línea con cuatro ruedas en fila.", { tipo: "linea" }, "suelo"],
    ["patin_hielo", "patín de hielo", L("patines de hielo|ice skate"), "Patín de hielo blanco con cuchilla de metal.", { tipo: "hielo", color: "#f2f0ea" }, "suelo"],
    ["patin_cuatro", "patín de cuatro ruedas", L("patines clásicos|quad skate|roller skate"), "Patín clásico con dos pares de ruedas y freno delantero.", { tipo: "cuatro", color: "#d9608a" }, "suelo"],
  ]),
  ...lote("dep_tabla", "deportes", "agua", [
    ["tabla_surf", "tabla de surf", L("tabla|surfboard"), "Tabla de surf larga con franja y quilla.", { tipo: "surf" }],
    ["tabla_bodyboard", "tabla de bodyboard", L("bodyboard|tabla corta"), "Tabla corta de bodyboard de espuma.", { tipo: "body", largo: 1.05, ancho: 0.53, color: "#2fa1d9", color2: "#f2c230" }],
  ]),
  ...lote("dep_inflable", "deportes", "agua", [
    ["flotador", "flotador", L("salvavidas|rosca|swim ring|life ring"), "Flotador redondo con gajos rojos y blancos.", { tipo: "flotador" }],
    ["colchon_inflable", "colchón inflable", L("colchoneta de piscina|pool float|air mattress"), "Colchón inflable de piscina a franjas con almohada.", { tipo: "colchon" }],
    ["flotadores_brazo", "flotadores de brazo", L("alitas|manguitos|arm floats"), "Par de flotadores de brazo para niños.", { tipo: "brazos" }, "mano"],
  ]),
];
export { FAMILIAS };
