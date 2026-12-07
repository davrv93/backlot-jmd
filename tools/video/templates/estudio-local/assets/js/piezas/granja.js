/* Piezas: granja (granero, cobertizo, gallinero, casitas de animales, silo, molinos de viento,
 * fardos de heno, bebederos y comederos, cercas y tranqueras, arado, lecheras, espantapájaros,
 * nido, bomba de agua, invernadero). */
import { G, M, PI, TAU, lote } from "./base.js";

// Tablas verticales de una pared (frente en +Z), de ancho W y alto H, en z
function tablas(b, mat, W, H, z, n, R) {
  const w = W / n;
  for (let i = 0; i < n; i++) b.pon(mat, G.caja(w * 0.96, H, 0.03), -W / 2 + w * (i + 0.5), H / 2, z, { rz: (R() - 0.5) * 0.004 });
}

const FAMILIAS = {
  // Granero de techo quebrado, cobertizo de una caída y establo abierto
  granero(b, p, R) {
    const t = p.tipo || "granero", rojo = M("pintura", p.color || "#a8322a", { r: 0.7, cc: 0 }), blanco = M("pintura", "#f2efe6", { r: 0.6, cc: 0 });
    const techo = M(p.matTecho || "metal", p.colorTecho || "#5a5f66", { r: 0.55 });
    if (t === "granero") {
      const W = p.ancho ?? 7, D = p.fondo ?? 9, H = 3.6, Hc = 6;
      const perfil = [[-W / 2, 0], [W / 2, 0], [W / 2, H], [W * 0.32, H + (Hc - H) * 0.62], [0, Hc], [-W * 0.32, H + (Hc - H) * 0.62], [-W / 2, H]];
      b.pon(rojo, G.extru(perfil, D), 0, 0, 0);
      // techo: cuatro paños inclinados sobre el perfil
      const pts = [[-W / 2 - 0.25, H - 0.15], [-W * 0.32, H + (Hc - H) * 0.62], [0, Hc + 0.05], [W * 0.32, H + (Hc - H) * 0.62], [W / 2 + 0.25, H - 0.15]];
      for (let i = 0; i < 4; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0);
        b.pon(techo, G.caja(L + 0.08, 0.08, D + 0.5), (x0 + x1) / 2, (y0 + y1) / 2 + 0.04, 0, { rz: Math.atan2(y1 - y0, x1 - x0) });
      }
      // portón con aspa blanca y ventana del pajar
      const pw = 3, ph = 3.2, z = D / 2 + 0.02;
      b.pon(rojo, G.caja(pw, ph, 0.06), 0, ph / 2, z);
      for (const [a, bb] of [[[-pw / 2, 0], [pw / 2, ph]], [[pw / 2, 0], [-pw / 2, ph]]]) b.pon(blanco, G.barra([a[0], a[1], z + 0.05], [bb[0], bb[1], z + 0.05], 0.07, 4), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(blanco, G.caja(0.16, ph, 0.08), sx * pw / 2, ph / 2, z + 0.04);
      b.pon(blanco, G.caja(pw + 0.16, 0.16, 0.08), 0, ph, z + 0.04);
      b.pon(blanco, G.caja(0.06, ph, 0.08), 0, ph / 2, z + 0.04);
      b.pon(M("madera", "#3a2a1c"), G.caja(1.3, 1.1, 0.05), 0, H + 0.9, z);
      for (const sx of [-1, 1]) b.pon(blanco, G.caja(0.1, 1.3, 0.08), sx * 0.7, H + 0.9, z + 0.03);
      for (const sy of [-1, 1]) b.pon(blanco, G.caja(1.5, 0.1, 0.08), 0, H + 0.9 + sy * 0.6, z + 0.03);
      for (const sx of [-1, 1]) b.pon(blanco, G.caja(0.14, H, 0.14), sx * (W / 2 - 0.05), H / 2, z - 0.05);
      return;
    }
    if (t === "cobertizo") {
      const W = 3, D = 2.2, H1 = 2.4, H2 = 2;
      const mad = M("madera", p.color || "#7a5a3a");
      b.pon(mad, G.extru([[-D / 2, 0], [D / 2, 0], [D / 2, H1], [-D / 2, H2]], W), 0, 0, 0, { ry: PI / 2 });
      for (let i = 0; i < 12; i++) b.pon(M("madera", "#6a4a2e"), G.caja(0.015, H2 * 0.98, 0.04), -W / 2 + (W * (i + 0.5)) / 12, H2 / 2, D / 2 + 0.01);
      b.pon(M("madera", "#4a3220"), G.caja(0.9, 1.9, 0.05), -0.5, 0.95, D / 2 + 0.04);
      b.pon(techo, G.caja(W + 0.3, 0.06, D + 0.4), 0, (H1 + H2) / 2 + 0.06, 0, { rx: Math.atan2(H1 - H2, D) });
      b.pon(M("vidrio", "#9fb8c4"), G.caja(0.6, 0.5, 0.05), 0.8, 1.4, D / 2 + 0.03);
      return;
    }
    // establo abierto: techo a dos aguas sobre postes, pesebre largo y paja
    const W = 4, D = 3, H = 2.3, mad = M("madera", p.color || "#6e4e30");
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) b.pon(mad, G.caja(0.14, H, 0.14), sx * (W / 2 - 0.1), H / 2, sz * (D / 2 - 0.1));
    tablas(b, mad, W, H * 0.9, -D / 2 + 0.05, 14, R);
    for (const sx of [-1, 1]) {
      b.pon(M(p.matTecho || "madera", p.colorTecho || "#8a6a45"), G.caja(W * 0.62, 0.06, D + 0.5), sx * W * 0.27, H + 0.45, 0, { rz: -sx * 0.55 });
      b.pon(mad, G.caja(0.06, 0.6, D), sx * (W / 2 - 0.1), H * 0.4, 0);
    }
    b.pon(mad, G.caja(0.12, 0.12, D + 0.3), 0, H + 0.85, 0);
    b.pon(M("comida", "#d9b65a"), G.caja(W * 0.9, 0.08, D * 0.9), 0, 0.04, 0);
    b.pon(mad, G.caja(W * 0.6, 0.45, 0.5, 0.02), 0, 0.3, -D / 2 + 0.4);
    b.pon(M("comida", "#e0c06a"), G.bulto(0.4, 4, 0.3, 1), 0, 0.5, -D / 2 + 0.4, { s: [2.6, 0.4, 0.55] });
  },

  // Casitas de animales: gallinero, casa de perro, conejera, pajarera con poste, colmena, palomar
  casita(b, p, R) {
    const t = p.tipo || "perro", mad = M(p.mat || "madera", p.color || "#a5713f"), techo = M("pintura", p.colorTecho || "#b03a2e", { r: 0.6, cc: 0 }), hueco = M("mate", "#1d1712", { r: 1 });
    const casa = (W, D, H, Ht, y0 = 0) => {
      b.pon(mad, G.extru([[-W / 2, 0], [W / 2, 0], [W / 2, H], [0, H + Ht], [-W / 2, H]], D), 0, y0, 0);
      const L = Math.hypot(W / 2, Ht) + 0.06;
      for (const sx of [-1, 1]) b.pon(techo, G.caja(L, 0.03, D + 0.12), sx * W / 4, y0 + H + Ht / 2 + 0.02, 0, { rz: -sx * Math.atan2(Ht, W / 2) });
    };
    if (t === "perro") {
      casa(0.8, 1.0, 0.6, 0.35);
      const pts = [];
      for (let i = 0; i <= 10; i++) { const k = (i / 10) * PI; pts.push([Math.cos(k) * 0.17, 0.3 + Math.sin(k) * 0.17]); }
      b.pon(hueco, G.extru([[0.17, 0], ...pts, [-0.17, 0]], 0.01), 0, 0, 0.5);
      b.pon(M("plastico", "#2f6fb0"), G.torno([[0, 0], [0.08, 0], [0.1, 0.05], [0.095, 0.055]], 16), 0.4, 0, 0.75);
      return;
    }
    if (t === "gallinero") {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.08, 0.6, 0.08), sx * 0.7, 0.3, sz * 0.5);
      casa(1.5, 1.1, 0.9, 0.5, 0.6);
      b.pon(hueco, G.caja(0.3, 0.35, 0.01), 0.35, 0.8, 0.555);
      b.pon(mad, G.caja(0.32, 0.03, 1.1), 0.35, 0.3, 0.95, { rx: 0.58 });
      for (let i = 0; i < 6; i++) b.pon(mad, G.caja(0.3, 0.02, 0.02), 0.35, 0.08 + i * 0.09, 1.38 - i * 0.14, { rx: 0.58 });
      for (const sz of [-1, 1]) b.pon(M("madera", "#8a5a30"), G.caja(0.3, 0.3, 0.3), -0.9, 0.9, sz * 0.25);
      b.pon(techo, G.caja(0.34, 0.03, 0.75), -0.9, 1.07, 0, { rz: 0.3 });
      return;
    }
    if (t === "conejera") {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.06, 0.5, 0.06), sx * 0.55, 0.25, sz * 0.28);
      casa(1.2, 0.65, 0.55, 0.25, 0.5);
      b.pon(M("metal", "#b8bcc0", { r: 0.5 }), G.caja(0.62, 0.45, 0.01), 0.25, 0.78, 0.33);
      for (let i = 0; i < 8; i++) b.pon(M("metal", "#8e949a"), G.caja(0.006, 0.45, 0.012), 0.25 - 0.27 + i * 0.077, 0.78, 0.338);
      b.pon(mad, G.caja(0.5, 0.48, 0.02), -0.3, 0.78, 0.335);
      return;
    }
    if (t === "pajarera") {
      b.pon(M("madera", "#5a4030"), G.cil(0.035, 0.04, 1.6, 8), 0, 0.8, 0);
      casa(0.25, 0.22, 0.25, 0.12, 1.6);
      b.pon(hueco, G.cil(0.035, 0.035, 0.01, 14), 0, 1.75, 0.115, { rx: PI / 2 });
      b.pon(M("madera", "#5a4030"), G.cil(0.006, 0.006, 0.08, 6), 0, 1.68, 0.14, { rx: PI / 2 });
      return;
    }
    if (t === "colmena") {
      const bl = M("pintura", p.color || "#f0e6c8", { r: 0.6, cc: 0 });
      b.pon(M("madera", "#5a4030"), G.caja(0.6, 0.25, 0.5), 0, 0.125, 0);
      for (let i = 0; i < 3; i++) {
        b.pon(bl, G.caja(0.5, 0.24, 0.42, 0.005), 0, 0.37 + i * 0.245, 0);
        b.pon(M("pintura", "#e0d2a8", { cc: 0 }), G.caja(0.2, 0.03, 0.02), 0, 0.37 + i * 0.245, 0.215);
      }
      b.pon(M("metal", "#b8bcc0"), G.caja(0.56, 0.06, 0.48, 0.01), 0, 1.12, 0);
      b.pon(hueco, G.caja(0.25, 0.02, 0.01), 0, 0.27, 0.212);
      return;
    }
    // palomar: torre de nidos
    const bl = M("pintura", p.color || "#f2efe6", { r: 0.6, cc: 0 });
    b.pon(M("madera", "#5a4030"), G.cil(0.06, 0.07, 2.2, 8), 0, 1.1, 0);
    b.pon(bl, G.cil(0.45, 0.45, 0.8, 6), 0, 2.6, 0);
    b.pon(techo, G.cono(0.6, 0.5, 6), 0, 3.25, 0);
    for (let f = 0; f < 2; f++) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + PI / 6;
      b.pon(hueco, G.cil(0.07, 0.07, 0.02, 12), Math.cos(a) * 0.4, 2.4 + f * 0.35, Math.sin(a) * 0.4, { rx: PI / 2, ry: 0, rz: 0, orden: "YXZ" });
      b.pon(bl, G.caja(0.18, 0.015, 0.1), Math.cos(a) * 0.47, 2.32 + f * 0.35, Math.sin(a) * 0.47, { ry: -a });
    }
  },

  // Silo de granos y tanque elevado de agua de granja
  silo(b, p, R) {
    const r = p.radio ?? 1.6, H = p.alto ?? 9, met = M("metal", p.color || "#c9ccd0", { r: 0.4 });
    if (p.ladrillo) {
      b.pon(M("barro", "#9c4a35"), G.cil(r, r, H, 24), 0, H / 2, 0);
      for (let i = 1; i < 10; i++) b.pon(M("piedra", "#cfc8b8"), G.cil(r * 1.01, r * 1.01, 0.06, 24, true), 0, (H * i) / 10, 0);
      b.pon(M("metal", "#6a7078"), G.semi(r * 1.02, 24, 8), 0, H, 0);
    } else {
      b.pon(met, G.cil(r, r, H, 28), 0, H / 2, 0);
      for (let i = 1; i < 8; i++) b.pon(M("metal", "#aeb2b8", { r: 0.4 }), G.cil(r * 1.008, r * 1.008, 0.05, 28, true), 0, (H * i) / 8, 0);
      b.pon(met, G.cono(r * 1.05, r * 0.7, 28), 0, H + r * 0.35, 0);
    }
    // escalera de gato
    for (const sx of [-1, 1]) b.pon(M("metal", "#555a60"), G.cil(0.02, 0.02, H, 6), sx * 0.2, H / 2, r + 0.15);
    for (let i = 0; i < Math.floor(H / 0.35); i++) b.pon(M("metal", "#555a60"), G.cil(0.012, 0.012, 0.4, 4), 0, 0.3 + i * 0.35, r + 0.15, { rz: PI / 2 });
  },

  // Molinos de viento: holandés de aspas de tela y de bombeo de agua con rueda de paletas
  molino_viento(b, p, R) {
    if (p.tipo === "bombeo") {
      const met = M("metal", "#9aa0a6", { r: 0.45 }), H = 8;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(met, G.barra([sx * 1.2, 0, sz * 1.2], [sx * 0.2, H, sz * 0.2], 0.04, 6), 0, 0, 0);
      for (let k = 1; k < 5; k++) { const y = (H * k) / 5, w = 1.2 - (k / 5) * 1.0; for (const sz of [-1, 1]) { b.pon(met, G.cil(0.02, 0.02, w * 2, 4), 0, y, sz * w, { rz: PI / 2 }); b.pon(met, G.cil(0.02, 0.02, w * 2, 4), sz * w, y, 0, { rx: PI / 2 }); } }
      b.pon(met, G.caja(0.3, 0.3, 0.6), 0, H + 0.15, 0);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        b.pon(M("metal", "#c8ccd0", { r: 0.4 }), G.caja(0.18, 1.1, 0.01), Math.cos(a) * 0.85, H + 0.15 + Math.sin(a) * 0.85, 0.45, { rz: a - PI / 2, ry: 0.35 });
      }
      b.pon(met, G.toro(1.35, 0.02, 4, 32), 0, H + 0.15, 0.45);
      b.pon(met, G.caja(0.03, 0.8, 1.6), 0, H + 0.15, -1.2);
      b.pon(M("piedra", "#b8b2a4"), G.cil(1.2, 1.2, 0.6, 20), 2.2, 0.3, 0);
      return;
    }
    const piedra = M("pintura", p.color || "#efe8d8", { r: 0.8, cc: 0 }), mad = M("madera", "#5a3f2a"), tela = M("tela", "#efe6d0");
    const H = 9;
    b.pon(piedra, G.torno([[0, 0], [2.4, 0], [2.2, H * 0.3], [1.7, H * 0.95], [1.6, H]], 12), 0, 0, 0);
    b.pon(mad, G.cono(1.9, 2, 12), 0, H + 1, 0);
    b.pon(mad, G.caja(1.0, 2.0, 0.08), 0, 1.0, 2.3 - 0.01, { rx: -0.05 });
    for (let k = 0; k < 2; k++) b.pon(M("vidrio", "#4a5a66", { transp: 0.85 }), G.caja(0.5, 0.6, 0.08), 0, 3.5 + k * 2.5, 2.05 - k * 0.35, { rx: -0.06 });
    b.pon(mad, G.cil(0.15, 0.2, 1.2, 8), 0, H + 0.9, 1.7, { rx: PI / 2 + 0.1 });
    b.en(0, H + 0.9, 2.3, { rz: 0.4 }, () => {
      for (let i = 0; i < 4; i++) b.en(0, 0, 0, { rz: (i / 4) * TAU }, () => {
        b.pon(mad, G.caja(0.18, 5.4, 0.12), 0, 2.7, 0);
        b.pon(tela, G.caja(1.1, 4.0, 0.03), 0.62, 3.0, -0.02);
        for (let j = 0; j < 6; j++) b.pon(mad, G.caja(1.2, 0.05, 0.05), 0.62, 1.2 + j * 0.75, 0.02);
      });
    });
  },

  // Heno: fardo rectangular, fardo redondo, parva cónica, fardos apilados
  heno(b, p, R) {
    const t = p.tipo || "fardo", paja = M("comida", p.color || "#d8b85a"), cuerda = M("tela", "#8a6a3a");
    if (t === "redondo") {
      b.pon(paja, G.cil(0.75, 0.75, 1.2, 24), 0, 0.75, 0, { rz: PI / 2 });
      for (let i = 0; i < 3; i++) b.pon(M("comida", "#c9a74c"), G.toro(0.4 + i * 0.12, 0.02, 4, 24), 0.6, 0.75, 0, { ry: PI / 2 });
      for (let i = 0; i < 3; i++) b.pon(M("comida", "#c9a74c"), G.toro(0.4 + i * 0.12, 0.02, 4, 24), -0.6, 0.75, 0, { ry: PI / 2 });
      return;
    }
    if (t === "parva") {
      b.pon(paja, G.torno([[0, 0], [1.4, 0], [1.45, 0.4], [1.2, 1.4], [0.6, 2.3], [0, 2.6]], 14), 0, 0, 0);
      b.pon(M("madera", "#5a4030"), G.cil(0.04, 0.04, 0.6, 6), 0, 2.75, 0);
      return;
    }
    const bala = (x, y, z, ry = 0) => {
      b.en(x, y, z, { ry }, () => {
        b.pon(paja, G.caja(0.9, 0.38, 0.48, 0.05), 0, 0.19, 0);
        for (const sx of [-1, 1]) b.pon(cuerda, G.caja(0.015, 0.39, 0.49), sx * 0.22, 0.19, 0);
      });
    };
    if (t === "pila") {
      bala(-0.46, 0, 0); bala(0.46, 0, 0); bala(-0.46, 0, 0.5); bala(0.46, 0, 0.5);
      bala(0, 0.38, 0.25, 0.08); bala(-0.6, 0.38, 0.25, PI / 2); bala(0, 0.76, 0.25, -0.1);
      return;
    }
    bala(0, 0, 0);
  },

  // Bebederos y comederos: abrevadero de madera, tina de metal, comedero de gallinas, pesebre de pasto
  bebedero(b, p, R) {
    const t = p.tipo || "abrevadero";
    if (t === "tina") {
      const met = M("metal", "#a9afb5", { r: 0.5 });
      b.pon(met, G.torno([[0, 0], [0.5, 0], [0.55, 0.05], [0.62, 0.5], [0.64, 0.52], [0.6, 0.52], [0.56, 0.08], [0, 0.08]], 28), 0, 0, 0, { s: [1.6, 1, 1] });
      b.pon(M("agua", "#6fa0b8"), G.cil(0.57, 0.57, 0.01, 28), 0, 0.42, 0, { s: [1.6, 1, 1] });
      return;
    }
    if (t === "gallinas") {
      const pl = M("plastico", p.color || "#c94a2a");
      b.pon(pl, G.torno([[0, 0], [0.2, 0], [0.22, 0.04], [0.18, 0.06], [0.1, 0.06], [0.1, 0.32], [0.04, 0.4], [0, 0.4]], 24), 0, 0, 0);
      b.pon(M("comida", "#d9b65a"), G.cil(0.19, 0.19, 0.02, 24), 0, 0.03, 0);
      b.pon(pl, G.toro(0.03, 0.006, 4, 12), 0, 0.42, 0);
      return;
    }
    if (t === "pasto") {
      const mad = M("madera", "#7a5432");
      for (const sx of [-1, 1]) b.pon(mad, G.extru([[-0.35, 0], [0.35, 0], [0.5, 1.0], [-0.5, 1.0]], 0.06), sx * 0.9, 0, 0, { ry: PI / 2 });
      for (let i = 0; i < 8; i++) for (const sz of [-1, 1]) b.pon(mad, G.cil(0.015, 0.015, 1.8, 5), 0, 0.35 + i * 0.09, sz * (0.35 + i * 0.019), { rz: PI / 2 });
      b.pon(M("comida", "#9cae4a"), G.bulto(0.4, 8, 0.35, 1), 0, 0.85, 0, { s: [2.0, 0.5, 1.0] });
      return;
    }
    // abrevadero de tablas con agua
    const mad = M("madera", "#7a5432"), W = 1.8, D = 0.5, H = 0.5;
    b.pon(mad, G.caja(W, 0.05, D), 0, 0.15, 0);
    for (const sz of [-1, 1]) b.pon(mad, G.caja(W, H - 0.1, 0.05), 0, 0.15 + (H - 0.1) / 2, sz * D / 2);
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.05, H - 0.1, D + 0.05), sx * W / 2, 0.15 + (H - 0.1) / 2, 0);
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.1, 0.2, D + 0.2), sx * (W / 2 - 0.2), 0.1, 0);
    b.pon(M("agua", "#6fa0b8"), G.caja(W - 0.06, 0.01, D - 0.06), 0, H * 0.8, 0);
  },

  // Cercas de campo: de troncos (rancho), alambre de púas con postes, tranquera, corral redondo
  cerca(b, p, R) {
    const t = p.tipo || "rancho", mad = M("madera", p.color || "#8a6a45");
    const L = p.largo ?? 3;
    if (t === "rancho") {
      for (const x of [-L / 2, L / 2]) b.pon(mad, G.cil(0.07, 0.08, 1.3, 8), x, 0.65, 0);
      for (const y of [0.45, 0.85, 1.2]) b.pon(mad, G.cil(0.05, 0.055, L + 0.2, 7), 0, y, 0.08, { rz: PI / 2, rx: (R() - 0.5) * 0.04 });
      return;
    }
    if (t === "alambre") {
      for (let i = 0; i <= 3; i++) b.pon(mad, G.cil(0.05, 0.06, 1.3, 7), -L / 2 + (L * i) / 3, 0.65, 0);
      for (const y of [0.35, 0.65, 0.95, 1.2]) b.pon(M("hierro", "#6a6a6a"), G.cil(0.003, 0.003, L, 4), 0, y, 0.06, { rz: PI / 2 });
      return;
    }
    if (t === "tranquera") {
      for (const x of [-1.9, 1.9]) b.pon(mad, G.cil(0.1, 0.11, 1.6, 8), x, 0.8, 0);
      b.en(-1.8, 0, 0, null, () => {
        for (const y of [0.25, 0.55, 0.85, 1.15]) b.pon(mad, G.caja(3.4, 0.1, 0.05), 1.7, y, 0.08);
        for (const x of [0.05, 3.35]) b.pon(mad, G.caja(0.1, 1.05, 0.05), x, 0.7, 0.13);
        b.pon(mad, G.barra([0.1, 0.25, 0.13], [3.3, 1.15, 0.13], 0.04, 5), 0, 0, 0);
      });
      return;
    }
    // corral redondo de troncos
    const r = p.radio ?? 3, n = 12;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
      b.pon(mad, G.cil(0.07, 0.08, 1.3, 7), Math.cos(a0) * r, 0.65, Math.sin(a0) * r);
      if (i === 0) continue;   // abertura de la puerta hacia +X
      for (const y of [0.45, 0.85, 1.2]) b.pon(mad, G.barra([Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(a1) * r, y, Math.sin(a1) * r], 0.045, 6), 0, 0, 0);
    }
  },

  // Aperos: arado de mano, horquilla de heno, rastrillo de madera, yugo con arado, hoz no (filo)
  apero(b, p, R) {
    const t = p.tipo || "arado", mad = M("madera", "#7a5432"), hierro = M("hierro", "#3a3a3a");
    if (t === "arado") {
      b.pon(mad, G.barra([0, 0.25, -0.2], [0, 0.6, 2.2], 0.045, 7), 0, 0, 0);
      b.pon(mad, G.barra([0, 0.25, -0.2], [0, 1.0, -0.8], 0.035, 7), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(mad, G.barra([0, 0.55, -0.55], [sx * 0.25, 0.95, -0.95], 0.025, 6), 0, 0, 0);
      b.pon(hierro, G.extru([[0, 0], [0.35, 0.02], [0.2, 0.25], [0, 0.25]], 0.05), 0, 0, -0.1, { ry: -PI / 2 });
      b.pon(mad, G.barra([0, 0.03, -0.25], [0, 0.32, -0.1], 0.03, 6), 0, 0, 0);
      return;
    }
    if (t === "horquilla") {
      b.pon(mad, G.cil(0.017, 0.017, 1.3, 8), 0, 0.65 + 0.32, 0);
      b.pon(hierro, G.caja(0.2, 0.03, 0.02), 0, 0.33, 0);
      for (let i = 0; i < 4; i++) b.pon(hierro, G.tubo([[-0.09 + i * 0.06, 0.33, 0], [-0.09 + i * 0.06, 0.15, 0.02], [-0.09 + i * 0.06, 0.0, 0.06]], 0.006, 6, 4), 0, 0, 0);
      b.agarre = { pos: [0, 1.2, 0], eje: [0, 1, 0] };
      return;
    }
    // rastrillo de madera para heno
    b.pon(mad, G.cil(0.017, 0.017, 1.5, 8), 0, 0.78, 0);
    b.pon(mad, G.caja(0.6, 0.04, 0.04), 0, 0.04, 0.0);
    for (let i = 0; i < 10; i++) b.pon(mad, G.cil(0.006, 0.006, 0.09, 4), -0.27 + i * 0.06, 0.0, 0.045, { rx: PI / 2 });
    b.agarre = { pos: [0, 1.3, 0], eje: [0, 1, 0] };
  },

  // Lechería: porongo de leche, balde de ordeño con banquito, mantequera de émbolo
  lecheria(b, p, R) {
    const t = p.tipo || "porongo", met = M("metal", "#c3c8cd", { r: 0.3 });
    if (t === "porongo") {
      b.pon(met, G.torno([[0, 0], [0.16, 0], [0.165, 0.02], [0.16, 0.38], [0.1, 0.5], [0.08, 0.58], [0.1, 0.6], [0, 0.6]], 24), 0, 0, 0);
      b.pon(met, G.cil(0.11, 0.11, 0.05, 20), 0, 0.62, 0);
      for (const sx of [-1, 1]) b.pon(met, G.toro(0.04, 0.008, 4, 12, PI), sx * 0.1, 0.5, 0, { rz: -sx * PI / 2, rx: PI / 2 });
      b.agarre = { pos: [0.14, 0.5, 0], eje: [0, 0, 1] };
      return;
    }
    if (t === "ordeño") {
      b.pon(met, G.torno([[0, 0], [0.13, 0], [0.16, 0.3], [0.165, 0.31], [0.155, 0.31], [0.125, 0.015], [0, 0.015]], 24), 0, 0, 0);
      b.pon(M("ceramica", "#f8f7f2"), G.cil(0.15, 0.13, 0.01, 24), 0, 0.24, 0);
      b.pon(met, G.toro(0.16, 0.005, 4, 20, PI), 0, 0.3, 0, { rx: 0 });
      const mad = M("madera", "#8a6a45");
      b.pon(mad, G.cil(0.14, 0.14, 0.04, 16), 0.45, 0.3, 0);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(mad, G.barra([0.45 + Math.cos(a) * 0.08, 0.28, Math.sin(a) * 0.08], [0.45 + Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16], 0.015), 0, 0, 0); }
      return;
    }
    // mantequera de madera con émbolo
    const mad = M("madera", "#a5713f");
    b.pon(mad, G.torno([[0, 0], [0.16, 0], [0.14, 0.55], [0.12, 0.6], [0, 0.6]], 20), 0, 0, 0);
    for (const y of [0.1, 0.48]) b.pon(M("hierro", "#3a3a3a"), G.cil(0.162 - y * 0.035, 0.162 - y * 0.035, 0.03, 20, true), 0, y, 0);
    b.pon(mad, G.cil(0.015, 0.015, 0.6, 8), 0, 0.9, 0);
    b.pon(mad, G.cil(0.13, 0.13, 0.03, 16), 0, 0.615, 0);
  },

  // Espantapájaros amable: cruz de palos, camisa de cuadros, sombrero de paja, cara de costal sonriente
  espantapajaros(b, p, R) {
    const mad = M("madera", "#6a4a2e"), cam = M("tela", p.color || "#b0402e"), paja = M("comida", "#d8b85a"), costal = M("tela", "#d9c39a");
    b.pon(mad, G.cil(0.035, 0.04, 2.0, 7), 0, 1.0, 0);
    b.pon(mad, G.cil(0.03, 0.03, 1.5, 7), 0, 1.45, 0, { rz: PI / 2 });
    b.pon(cam, G.caja(0.5, 0.6, 0.25, 0.08), 0, 1.25, 0);
    for (const sx of [-1, 1]) {
      b.pon(cam, G.cil(0.08, 0.07, 0.55, 10), sx * 0.45, 1.45, 0, { rz: PI / 2 });
      b.pon(paja, G.cono(0.08, 0.15, 7), sx * 0.78, 1.45, 0, { rz: sx * PI / 2 });
    }
    b.pon(M("tela", "#3a4a6a"), G.caja(0.46, 0.35, 0.24, 0.06), 0, 0.85, 0);
    for (const sx of [-1, 1]) b.pon(paja, G.cono(0.06, 0.15, 7), sx * 0.12, 0.62, 0, { rx: PI });
    b.pon(costal, G.esf(0.17, 14, 10), 0, 1.75, 0);
    for (const sx of [-1, 1]) b.pon(M("mate", "#2a2a2a"), G.esf(0.02, 8, 6), sx * 0.06, 1.79, 0.155);
    b.pon(M("mate", "#2a2a2a"), G.toro(0.06, 0.008, 4, 12, PI * 0.8), 0, 1.72, 0.15, { rz: PI + PI * 0.1 });
    b.pon(paja, G.torno([[0, 0], [0.32, 0], [0.32, 0.01], [0.15, 0.03], [0.14, 0.15], [0, 0.17]], 18), 0, 1.86, 0, { rz: 0.1 });
    for (let i = 0; i < 6; i++) b.pon(paja, G.cono(0.025, 0.12, 5), (i - 2.5) * 0.06, 1.62, 0.12, { rx: PI + 0.3 });
  },

  // Nido con huevos, canasta de huevos y saco de semillas abierto
  nido(b, p, R) {
    const t = p.tipo || "nido";
    if (t === "nido") {
      b.pon(M("comida", "#8a6a3a"), G.toro(0.07, 0.03, 6, 18), 0, 0.03, 0, { rx: PI / 2 });
      b.pon(M("comida", "#7a5a32"), G.cil(0.07, 0.05, 0.02, 14), 0, 0.012, 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.pon(M("comida", "#a07a42"), G.cil(0.003, 0.003, 0.12, 3), Math.cos(a) * 0.09, 0.045, Math.sin(a) * 0.09, { rx: PI / 2, rz: a }); }
      for (let i = 0; i < 3; i++) b.pon(M("ceramica", p.color || "#cfe3e8"), G.esf(0.022, 12, 8), (i - 1) * 0.03, 0.04, (i % 2) * 0.02, { s: [1, 1.3, 1], rz: 0.6 });
      return;
    }
    // saco de semillas abierto con semillas y pala de mano
    b.pon(M("tela", "#c9b088", { r: 0.95 }), G.torno([[0, 0], [0.22, 0], [0.25, 0.1], [0.24, 0.45], [0.27, 0.5], [0.25, 0.52]], 16), 0, 0, 0);
    b.pon(M("comida", p.color || "#e0c060"), G.bulto(0.22, 3, 0.15, 2), 0, 0.45, 0, { s: [1, 0.3, 1] });
  },

  // Bomba de agua manual sobre su base con balde
  bomba_agua(b, p, R) {
    const hierro = M("hierro", p.color || "#2f5f3f");
    b.pon(M("piedra", "#9a958a"), G.cil(0.4, 0.45, 0.25, 12), 0, 0.125, 0);
    b.pon(hierro, G.cil(0.06, 0.07, 0.9, 12), 0, 0.7, 0);
    b.pon(hierro, G.cil(0.07, 0.06, 0.08, 12), 0, 1.18, 0);
    b.pon(hierro, G.cil(0.025, 0.035, 0.3, 8), 0, 0.95, 0.15, { rx: PI / 2 - 0.2 });
    b.pon(hierro, G.barra([0, 1.2, 0], [0, 1.45, -0.55], 0.018), 0, 0, 0);
    b.pon(M("metal", "#a9afb5", { r: 0.45 }), G.torno([[0, 0], [0.1, 0], [0.13, 0.25], [0.12, 0.25], [0.09, 0.012], [0, 0.012]], 16), 0, 0.25, 0.3);
    b.pon(M("agua", "#6fa0b8"), G.cil(0.11, 0.11, 0.005, 16), 0, 0.45, 0.3);
  },

  // Invernadero de arco con plástico y camas de cultivo
  invernadero(b, p, R) {
    const W = 3, L = 5, H = 2.3, met = M("metal", "#c8ccd0", { r: 0.4 });
    b.pon(M("vidrio", "#e6f2ee", { transp: 0.35 }), G.cil(1, 1, L, 20, true), 0, 0, 0, { rx: PI / 2, s: [W / 2, 1, H] });
    for (let i = 0; i <= 5; i++) {
      const z = -L / 2 + (L * i) / 5, pts = [];
      for (let k = 0; k <= 10; k++) { const a = (k / 10) * PI; pts.push([Math.cos(a) * W / 2, Math.sin(a) * H, z]); }
      b.pon(met, G.tubo(pts, 0.02, 20, 5), 0, 0, 0);
    }
    for (const sx of [-1, 1]) {
      b.pon(M("madera", "#7a5432"), G.caja(0.6, 0.25, L - 0.4), sx * 0.75, 0.125, 0);
      b.pon(M("barro", "#5a3f2a"), G.caja(0.56, 0.02, L - 0.44), sx * 0.75, 0.255, 0);
      for (let i = 0; i < 8; i++) b.pon(M("hoja", "#4f8f3a"), G.bulto(0.12, i + 1, 0.3, 1), sx * 0.75, 0.32, -L / 2 + 0.5 + i * 0.57);
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("granero", "granja", "suelo", [
    ["granero", "granero", L("granero rojo|establo grande|barn"), "Granero rojo de techo quebrado con portón de aspa blanca y ventana del pajar.", {}],
    ["cobertizo", "cobertizo", L("galpón|depósito de madera|shed"), "Cobertizo de tablas con techo de una caída, puerta y ventana.", { tipo: "cobertizo" }],
    ["establo_abierto", "establo abierto", L("corral techado|cuadra|stable"), "Establo abierto de madera con techo a dos aguas, pesebre y paja en el piso.", { tipo: "establo" }],
  ]),
  ...lote("casita", "granja", "suelo", [
    ["casa_perro", "casa de perro", L("caseta|perrera|doghouse|kennel"), "Casita de madera para perro con techo rojo, puerta en arco y plato de agua.", {}],
    ["gallinero", "gallinero", L("casa de gallinas|chicken coop"), "Gallinero elevado con rampa de escalones y nidos al costado.", { tipo: "gallinero", colorTecho: "#5a6066" }],
    ["conejera", "conejera", L("jaula de conejos|rabbit hutch"), "Conejera de madera sobre patas con malla y compartimento cerrado.", { tipo: "conejera", colorTecho: "#3f6b4a" }],
    ["pajarera", "pajarera", L("casita de pájaros|birdhouse"), "Casita de pájaros sobre un poste con su agujero y percha.", { tipo: "pajarera", colorTecho: "#2f5f8f", color: "#e8d6b0" }],
    ["colmena", "colmena", L("caja de abejas|panal|beehive"), "Colmena de cajas apiladas sobre su base, con techo metálico.", { tipo: "colmena" }],
    ["palomar", "palomar", L("casa de palomas|dovecote"), "Palomar hexagonal blanco sobre un poste, con nidos y techo en punta.", { tipo: "palomar" }],
  ]),
  ...lote("silo", "granja", "suelo", [
    ["silo", "silo de granos", L("silo metálico|grain silo"), "Silo metálico de granos con techo cónico y escalera.", {}],
    ["silo_ladrillo", "silo de ladrillo", L("silo antiguo|brick silo"), "Silo alto de ladrillo con cúpula metálica.", { ladrillo: true, radio: 2, alto: 11 }],
  ]),
  ...lote("molino_viento", "granja", "suelo", [
    ["molino_viento", "molino de viento", L("molino holandés|molino de aspas|windmill"), "Molino de viento de torre blanca con cuatro aspas de tela y techo cónico.", {}],
    ["molino_bombeo", "molino de bombeo", L("molino de agua|aerobomba|wind pump"), "Molino de bombeo de agua con torre metálica, rueda de paletas y veleta, junto a su tanque.", { tipo: "bombeo" }],
  ]),
  ...lote("heno", "granja", "suelo", [
    ["fardo_heno", "fardo de paja", L("fardo de heno|paca|hay bale"), "Fardo rectangular de paja atado con dos cuerdas.", {}],
    ["rollo_heno", "rollo de heno", L("fardo redondo|round bale"), "Rollo grande de heno enrollado.", { tipo: "redondo" }],
    ["parva_heno", "parva de heno", L("almiar|montón de heno|haystack"), "Parva cónica de heno con su palo en la punta.", { tipo: "parva" }],
    ["fardos_apilados", "fardos apilados", L("pila de pacas|stacked hay bales"), "Fardos de paja apilados en dos niveles.", { tipo: "pila" }],
  ]),
  ...lote("bebedero", "granja", "suelo", [
    ["abrevadero", "abrevadero", L("bebedero de animales|water trough"), "Abrevadero de tablas con agua para los animales.", {}],
    ["tina_agua", "tina de agua", L("bebedero metálico|stock tank"), "Tina ovalada de metal galvanizado con agua.", { tipo: "tina" }],
    ["comedero_gallinas", "comedero de gallinas", L("tolva|chicken feeder"), "Comedero de plástico para gallinas con maíz en la base.", { tipo: "gallinas" }],
    ["pesebre_pasto", "comedero de pasto", L("pesebre de establo|hay rack"), "Comedero de barrotes de madera lleno de pasto verde.", { tipo: "pasto" }],
  ]),
  ...lote("cerca", "granja", "suelo", [
    ["cerca_rancho", "cerca de troncos", L("cerca de madera|valla de rancho|split rail fence"), "Tramo de cerca de troncos con tres travesaños.", {}],
    ["cerca_alambre", "cerca de alambre", L("alambrado|cerco|wire fence"), "Tramo de cerca de postes de madera con cuatro hilos de alambre.", { tipo: "alambre", largo: 4 }],
    ["tranquera", "tranquera", L("portón de campo|puerta de chacra|farm gate"), "Tranquera de madera de cuatro tablas con diagonal, entre dos postes.", { tipo: "tranquera" }],
    ["corral", "corral redondo", L("corral|redil|round pen"), "Corral redondo de troncos con la puerta abierta.", { tipo: "corral" }],
  ]),
  ...lote("apero", "granja", "suelo", [
    ["arado", "arado", L("arado de palo|plough|plow"), "Arado de madera con reja de hierro y mancera, para tirar con bueyes.", {}],
    ["horquilla_heno", "horquilla", L("horca|bieldo|pitchfork"), "Horquilla de cuatro dientes para mover heno.", { tipo: "horquilla" }, "mano"],
    ["rastrillo_heno", "rastrillo de madera", L("rastrillo de paja|hay rake"), "Rastrillo de madera con dientes de palo para juntar heno.", { tipo: "rastrillo" }, "mano"],
  ]),
  ...lote("lecheria", "granja", "mano", [
    ["porongo_leche", "porongo de leche", L("lechera|cántaro de leche|milk can"), "Porongo metálico de leche con tapa y dos asas.", {}],
    ["balde_ordeno", "balde de ordeño", L("balde de leche|milking pail"), "Balde metálico con leche junto a un banquito de ordeñar de tres patas.", { tipo: "ordeño" }, "suelo"],
    ["mantequera", "mantequera", L("batidora de mantequilla|butter churn"), "Mantequera de madera con aros de hierro y émbolo.", { tipo: "mantequera" }, "suelo"],
  ]),
  ...lote("espantapajaros", "granja", "suelo", [
    ["espantapajaros", "espantapájaros", L("espantapájaros sonriente|scarecrow"), "Espantapájaros amable con camisa roja, sombrero de paja y cara de costal sonriente.", {}],
  ]),
  ...lote("nido", "granja", "mano", [
    ["nido_huevos", "nido con huevos", L("nido|bird nest"), "Nido de ramitas con tres huevos celestes.", {}],
    ["saco_semillas", "saco de semillas", L("costal de maíz|seed sack"), "Saco abierto lleno de semillas con una pala de mano.", { tipo: "saco" }, "suelo"],
  ]),
  ...lote("bomba_agua", "granja", "suelo", [
    ["bomba_agua", "bomba de agua manual", L("bomba de mano|pozo con bomba|hand water pump"), "Bomba manual de hierro verde con palanca, sobre base de piedra, con balde.", {}],
  ]),
  ...lote("invernadero", "granja", "suelo", [
    ["invernadero", "invernadero", L("vivero|greenhouse"), "Invernadero de arcos metálicos y plástico con dos camas de cultivo.", {}],
  ]),
];
export { FAMILIAS };
