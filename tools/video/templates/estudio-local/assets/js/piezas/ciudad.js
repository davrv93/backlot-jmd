/* Piezas: ciudad y calle (casas, edificios, puentes, postes de luz, semáforos, señales sin texto,
 * mobiliario urbano, cercos y muros, gradas, pisos, faro, tanque elevado, carteles sin marca). */
import { G, M, PI, TAU, lote, lerp } from "./base.js";

const vidrioV = (c = "#3a5068") => M("plastico", c, { r: 0.07 });
const muroM = (c, tipo = "mate") => M(tipo, c, tipo === "mate" ? { r: 0.88 } : null);
// Ventanas en la cara z = zc (normal +Z), centradas en x; filas desde y0 cada dy.
function ventanas(b, cols, filas, w, y0, dy, zc, o = {}) {
  const vw = o.vw ?? 1.0, vh = o.vh ?? 1.2, marco = M(o.matMarco || "pintura", o.marco || "#f2efe8"), vid = vidrioV(o.vidrio);
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
    if (o.saltar && o.saltar(f, c)) continue;
    const x = -w / 2 + (w * (c + 0.5)) / cols, y = y0 + f * dy;
    b.pon(marco, G.caja(vw + 0.12, vh + 0.12, 0.06), x, y, zc + 0.02);
    b.pon(vid, G.caja(vw, vh, 0.06), x, y, zc + 0.04);
    if (o.cruz) { b.pon(marco, G.caja(0.05, vh, 0.08), x, y, zc + 0.05); b.pon(marco, G.caja(vw, 0.05, 0.08), x, y + vh * 0.12, zc + 0.05); }
    if (o.alfeizar) b.pon(marco, G.caja(vw + 0.25, 0.06, 0.18), x, y - vh / 2 - 0.08, zc + 0.08);
    if (o.reja) for (let i = 1; i < 5; i++) b.pon(M("hierro", "#2b2b2b"), G.caja(0.025, vh, 0.025), x - vw / 2 + (vw * i) / 5, y, zc + 0.12);
  }
}
function puertaF(b, x, zc, w = 1.0, h = 2.1, color = "#6b4428", vidrio = false) {
  b.pon(M("pintura", "#ece8de"), G.caja(w + 0.16, h + 0.08, 0.08), x, h / 2 + 0.04, zc + 0.02);
  b.pon(M(vidrio ? "plastico" : "madera", vidrio ? "#3a5068" : color, vidrio ? { r: 0.07 } : null), G.caja(w, h, 0.08), x, h / 2, zc + 0.04);
  if (!vidrio) b.pon(M("metal", "#c9b170", { r: 0.3 }), G.esf(0.035, 10, 8), x + w * 0.38, h * 0.48, zc + 0.1);
}
// Techo a dos aguas sobre un rectángulo W × D (cumbrera a lo largo de Z) con alero
function dosAguas(b, mat, W, D, y, alto, alero = 0.35) {
  b.pon(mat, G.extru([[-W / 2 - alero, 0], [W / 2 + alero, 0], [0, alto]], D + alero * 2, 0.02), 0, y, 0);
}
// Esfera de reloj simple (para torres): carátula, marcas y agujas
function caratula(b, r, x, y, z, ry = 0) {
  b.en(x, y, z, { ry }, () => {
    b.pon(M("ceramica", "#f6f2e6"), G.cil(r, r, 0.06, 32), 0, 0, 0, { rx: PI / 2 });
    b.pon(M("oro", "#b8963e"), G.toro(r, r * 0.06, 6, 32), 0, 0, 0.03);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.pon(M("mate", "#222"), G.caja(r * 0.05, r * 0.16, 0.02), Math.sin(a) * r * 0.8, Math.cos(a) * r * 0.8, 0.04, { rz: -a }); }
    b.pon(M("mate", "#111"), G.caja(r * 0.06, r * 0.5, 0.02), Math.sin(-PI / 3) * r * 0.22, Math.cos(-PI / 3) * r * 0.22, 0.05, { rz: PI / 3 });
    b.pon(M("mate", "#111"), G.caja(r * 0.045, r * 0.72, 0.02), Math.sin(PI / 3) * r * 0.33, Math.cos(PI / 3) * r * 0.33, 0.06, { rz: -PI / 3 });
  });
}

const FAMILIAS = {
  casa(b, p, R) {
    const t = p.tipo || "dos_aguas", W = p.ancho ?? 7, D = p.fondo ?? 6, pisos = p.pisos ?? 1, hp = p.altoPiso ?? 2.8, H = hp * pisos;
    const muro = muroM(p.color || "#efe3c8", t === "adobe" ? "barro" : "mate"), techo = M(t === "cabana" ? "madera" : "barro", p.color2 || "#a8553a");
    const marco = { marco: p.marco || "#f4f1ea" }, zf = D / 2;
    if (t === "cabana") {
      const tronco = M("madera", p.color || "#8a5e38");
      for (let i = 0; i < Math.round(H / 0.26); i++) {
        b.pon(tronco, G.cil(0.14, 0.14, W + 0.4, 10), 0, 0.14 + i * 0.26, zf - 0.07, { rz: PI / 2 });
        b.pon(tronco, G.cil(0.14, 0.14, W + 0.4, 10), 0, 0.14 + i * 0.26, -zf + 0.07, { rz: PI / 2 });
        for (const sx of [-1, 1]) b.pon(tronco, G.cil(0.14, 0.14, D + 0.4, 10), sx * (W / 2 - 0.07), 0.27 + i * 0.26, 0, { rx: PI / 2 });
      }
      b.pon(tronco, G.caja(W - 0.2, H, D - 0.2), 0, H / 2, 0);
      b.en(0, 0, 0, { ry: PI / 2 }, () => dosAguas(b, techo, D, W, H, 2.0, 0.5));
      for (const sx of [-1, 1]) b.pon(tronco, G.extru([[-D / 2, 0], [D / 2, 0], [0, 1.9]], 0.15), sx * (W / 2 - 0.1), H, 0, { ry: PI / 2 });
      puertaF(b, -W * 0.2, zf + 0.05, 0.9, 2.0, "#5a3a20");
      ventanas(b, 1, 1, W * 0.5, 1.5, 0, zf + 0.05, { ...marco, marco: "#5a3a20", cruz: true, vw: 0.8, vh: 0.8 });
      b.pon(M("piedra", "#8a847a"), G.caja(0.8, H + 2.4, 0.7), W / 2 - 0.9, (H + 2.4) / 2, -D / 4);
      return;
    }
    const redondo = t === "adobe" ? 0.12 : 0.02;
    b.pon(muro, G.caja(W, H, D, redondo), 0, H / 2, 0);
    b.pon(M("piedra", "#9b968c"), G.caja(W + 0.04, 0.35, D + 0.04), 0, 0.17, 0);
    if (pisos > 1 && t !== "adobe") b.pon(M("mate", p.franja || "#d9cdb4", { r: 0.8 }), G.caja(W + 0.08, 0.18, D + 0.08), 0, hp, 0);
    if (t === "dos_aguas" || t === "colonial") {
      b.en(0, 0, 0, { ry: PI / 2 }, () => dosAguas(b, techo, D, W, H, p.altoTecho ?? 1.8));
      if (p.chimenea) b.pon(M("piedra", "#8a5a48"), G.caja(0.6, 1.8, 0.6), W * 0.3, H + 1.5, D * 0.12);
    } else if (t === "cuatro_aguas") {
      b.pon(techo, G.cono(Math.hypot(W, D) / 2 + 0.4, p.altoTecho ?? 1.8, 4), 0, H + (p.altoTecho ?? 1.8) / 2, 0, { ry: PI / 4, s: [W / Math.hypot(W, D) * 1.414, 1, D / Math.hypot(W, D) * 1.414] });
    } else if (t === "plano" || t === "adobe") {
      b.pon(t === "adobe" ? muro : muroM(p.color || "#efe3c8"), G.caja(W + 0.1, 0.5, D + 0.1, redondo), 0, H + 0.2, 0);
      b.pon(M("mate", "#9a9488", { r: 0.95 }), G.caja(W - 0.2, 0.05, D - 0.2), 0, H + 0.36, 0);
      if (t === "adobe") for (let i = 0; i < Math.floor(W / 0.7); i++) b.pon(M("madera", "#6a4a2a"), G.cil(0.08, 0.08, 0.6, 8), -W / 2 + 0.4 + i * 0.7, H - 0.15, zf + 0.1, { rx: PI / 2 });
      if (p.tanque) {
        b.pon(M("plastico", "#2b2b2d", { r: 0.5 }), G.cil(0.55, 0.55, 1.1, 18), W * 0.3, H + 0.95, -D * 0.25);
        b.pon(M("plastico", "#2b2b2d", { r: 0.5 }), G.cil(0.35, 0.5, 0.2, 18), W * 0.3, H + 1.6, -D * 0.25);
      }
      if (p.toldo) b.pon(M("tela", p.toldo), G.caja(W * 0.6, 0.06, 1.2), -W * 0.15, hp - 0.1, zf + 0.6, { rx: 0.3 });
    }
    // fachada
    const colsV = Math.max(1, Math.round(W / 2.4));
    for (let k = 0; k < pisos; k++) {
      const y = k * hp + hp * 0.55;
      if (k === 0) {
        puertaF(b, p.puertaX ?? 0, zf, 1.0, 2.15, p.colorPuerta || "#6b4428");
        ventanas(b, 2, 1, W * 0.75, y + 0.05, 0, zf, { ...marco, vw: t === "adobe" ? 0.6 : 1.1, vh: t === "adobe" ? 0.7 : 1.2, cruz: t !== "plano", alfeizar: true, reja: p.reja, saltar: () => false });
      } else ventanas(b, colsV, 1, W * 0.85, y + 0.1, 0, zf, { ...marco, vw: 1.0, vh: 1.3, cruz: true, alfeizar: true, saltar: (f, c) => t === "colonial" && Math.abs(c - (colsV - 1) / 2) < 0.6 });
    }
    for (const sx of [-1, 1]) b.en(sx * W / 2, 0, 0, { ry: sx * PI / 2 }, () => ventanas(b, Math.max(1, Math.round(D / 3)), pisos, D * 0.6, hp * 0.6, hp, 0, { ...marco, vw: 0.9, vh: 1.1, cruz: true }));
    if (t === "colonial") {
      // balcón cerrado de madera (balcón limeño)
      const bal = M("madera", p.colorBalcon || "#5a3420"), bw = Math.min(W * 0.55, 3.6);
      b.pon(bal, G.caja(bw, 2.0, 0.8, 0.03), 0, hp + 1.1, zf + 0.4);
      b.pon(bal, G.caja(bw + 0.2, 0.15, 1.0), 0, hp + 0.05, zf + 0.45);
      b.pon(bal, G.caja(bw + 0.25, 0.15, 1.05), 0, hp + 2.15, zf + 0.45);
      for (let i = 0; i < 12; i++) b.pon(M("madera", "#3a2414"), G.caja(0.03, 1.1, 0.03), -bw / 2 + 0.15 + (i * (bw - 0.3)) / 11, hp + 1.35, zf + 0.81);
      for (let i = 0; i < 4; i++) b.pon(M("madera", "#3a2414"), G.caja(bw - 0.2, 0.03, 0.03), 0, hp + 0.85 + i * 0.36, zf + 0.82);
      for (const sx of [-1, 0, 1]) b.pon(bal, G.extru([[0, 0], [0.7, 0], [0, -0.5]], 0.15), sx * bw * 0.4, hp, zf, { ry: -PI / 2 });
    }
    if (p.porche) {
      const mad = M("madera", "#e9e3d6");
      b.pon(techo, G.caja(W * 0.7, 0.12, 1.8), 0, hp * 0.92, zf + 0.9, { rx: 0.12 });
      for (const sx of [-1, 1]) b.pon(mad, G.cil(0.08, 0.08, hp * 0.9, 10), sx * W * 0.32, hp * 0.45, zf + 1.7);
      b.pon(M("piedra", "#b8b2a6"), G.caja(W * 0.7, 0.3, 1.9), 0, 0.15, zf + 0.95);
    }
  },

  edificio(b, p, R) {
    const t = p.tipo || "departamentos", W = p.ancho ?? 12, D = p.fondo ?? 10, pisos = p.pisos ?? 5, hp = p.altoPiso ?? 3, H = pisos * hp;
    const muro = muroM(p.color || "#e8e2d4"), zf = D / 2, mc = { marco: p.marco || "#d8d2c4" };
    if (t === "oficina") {
      const vid = M("cromo", p.colorVidrio || "#7f9cb4", { r: 0.12 }), est = M("metal", "#9aa0a6", { r: 0.45 });
      b.pon(vid, G.caja(W, H, D), 0, H / 2, 0);
      for (let i = 0; i <= pisos; i++) b.pon(est, G.caja(W + 0.1, 0.18, D + 0.1), 0, i * hp, 0);
      for (let i = 0; i <= Math.round(W / 1.8); i++) for (const sz of [-1, 1]) b.pon(est, G.caja(0.08, H, 0.1), -W / 2 + (i * W) / Math.round(W / 1.8), H / 2, sz * zf);
      for (let i = 0; i <= Math.round(D / 1.8); i++) for (const sx of [-1, 1]) b.pon(est, G.caja(0.1, H, 0.08), sx * W / 2, H / 2, -zf + (i * D) / Math.round(D / 1.8));
      b.pon(M("piedra", "#5a5c60"), G.caja(W * 0.4, 0.3, 2.5), 0, 0.15, zf + 1.2);
      b.pon(est, G.caja(W * 0.42, 0.15, 2.4), 0, 3.4, zf + 1.2);
      b.pon(M("metal", "#6a7078"), G.caja(W * 0.3, 1.6, D * 0.3), W * 0.2, H + 0.8, -D * 0.1);
      return;
    }
    if (t === "iglesia") {
      const nave = M("mate", p.color || "#f2ede0", { r: 0.85 }), tej = M("barro", p.color2 || "#9a4a32");
      b.pon(nave, G.caja(W, H, D), 0, H / 2, -1);
      b.en(0, 0, -1, null, () => dosAguas(b, tej, W, D, H, W * 0.45, 0.4));
      b.pon(nave, G.extru([[-W / 2, 0], [W / 2, 0], [0, W * 0.45]], 0.3), 0, H, zf - 0.85);
      const tw = W * 0.38;
      b.pon(nave, G.caja(tw, H + 6, tw), 0, (H + 6) / 2, zf + tw / 2 - 0.3);
      b.pon(tej, G.cono(tw * 0.78, 3.5, 4), 0, H + 7.75, zf + tw / 2 - 0.3, { ry: PI / 4 });
      for (const r of [0, PI / 2, PI, -PI / 2]) b.en(0, H + 4.4, zf + tw / 2 - 0.3, { ry: r }, () => {
        b.pon(M("mate", "#2a2a2a"), G.extru([[-0.5, -1], [0.5, -1], [0.5, 0.4], [0, 0.9], [-0.5, 0.4]], 0.2), 0, 0, tw / 2);
      });
      b.pon(M("oro", "#b8963e"), G.cil(0.5, 0.25, 0.7, 12), 0, H + 4.1, zf + tw / 2 - 0.3);
      const cruz = M("hierro", "#2b2b2b");
      b.pon(cruz, G.caja(0.12, 1.4, 0.12), 0, H + 10.1, zf + tw / 2 - 0.3);
      b.pon(cruz, G.caja(0.8, 0.12, 0.12), 0, H + 10.3, zf + tw / 2 - 0.3);
      b.pon(M("madera", "#5a3420"), G.extru([[-0.9, 0], [0.9, 0], [0.9, 2.4], [0, 3.1], [-0.9, 2.4]], 0.15), 0, 0, zf + tw - 0.25);
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) b.en(sx * W / 2, 0, -1 - D / 3 + i * (D / 3), { ry: sx * PI / 2 }, () => b.pon(vidrioV("#5a7090"), G.extru([[-0.5, 0], [0.5, 0], [0.5, 2.0], [0, 2.6], [-0.5, 2.0]], 0.1), 0, H * 0.35, 0.02));
      return;
    }
    if (t === "torre_reloj") {
      const pie = M("piedra", p.color || "#c9b99a"), tw = W;
      b.pon(pie, G.caja(tw + 0.6, 1.0, tw + 0.6), 0, 0.5, 0);
      b.pon(pie, G.caja(tw, H, tw), 0, H / 2, 0);
      b.pon(pie, G.caja(tw + 0.4, 0.4, tw + 0.4), 0, H, 0);
      b.pon(pie, G.caja(tw - 0.2, 3, tw - 0.2), 0, H + 1.7, 0);
      for (const r of [0, PI / 2, PI, -PI / 2]) caratula(b, tw * 0.32, Math.sin(r) * (tw / 2 - 0.08), H + 1.7, Math.cos(r) * (tw / 2 - 0.08), r);
      b.pon(M("barro", p.color2 || "#6a3a2a"), G.cono(tw * 0.85, 4.5, 4), 0, H + 5.45, 0, { ry: PI / 4 });
      b.pon(M("oro", "#b8963e"), G.esf(0.25, 10, 8), 0, H + 7.8, 0);
      puertaF(b, 0, tw / 2, 1.2, 2.5, "#4a2c18");
      return;
    }
    if (t === "tienda" || t === "bodega" || t === "panaderia") {
      b.pon(muro, G.caja(W, H, D), 0, H / 2, 0);
      b.pon(muroM(p.color2 || "#f2efe8"), G.caja(W + 0.2, 0.7, D + 0.2), 0, H + 0.1, 0);
      b.pon(M("pintura", p.letrero || "#2a6fb0"), G.caja(W * 0.7, 0.8, 0.12), 0, hp - 0.2, zf + 0.06);
      if (t === "bodega") {
        b.pon(M("metal", "#a5aab0", { r: 0.5 }), G.caja(W * 0.5, 2.3, 0.08), -W * 0.18, 1.15, zf + 0.04);
        for (let i = 0; i < 14; i++) b.pon(M("metal", "#8a9098", { r: 0.5 }), G.caja(W * 0.5, 0.02, 0.1), -W * 0.18, 0.1 + i * 0.16, zf + 0.06);
        puertaF(b, W * 0.3, zf, 1.0, 2.2, "#3a5a7a", true);
      } else {
        b.pon(vidrioV("#4a6278"), G.caja(W * 0.55, 2.0, 0.06), -W * 0.15, 1.4, zf + 0.03);
        b.pon(M("metal", "#2b2b2b"), G.caja(W * 0.57, 0.08, 0.1), -W * 0.15, 0.38, zf + 0.05);
        puertaF(b, W * 0.33, zf, 1.0, 2.3, "#3a5a7a", true);
        // vitrina con productos
        for (let i = 0; i < 5; i++) b.pon(M("plastico", ["#d8452f", "#f2c230", "#3f8a3a", "#2a6fb0", "#e08a1a"][i]), G.caja(0.3, 0.4, 0.3, 0.02), -W * 0.15 - W * 0.22 + i * W * 0.11, 0.65, zf - 0.3);
        if (t === "panaderia") b.pon(M("comida", "#c8873f"), G.bulto(0.35, 4, 0.2, 1), -W * 0.15, 1.0, zf - 0.3, { s: [3, 0.6, 1] });
      }
      const toldo = M("tela", p.toldo || "#c8201c", { doble: true });
      const n = 8, tw = W * 0.95;
      for (let i = 0; i < n; i++) b.pon(i % 2 ? M("tela", "#f4f1ea", { doble: true }) : toldo, G.caja(tw / n, 0.04, 1.3), -tw / 2 + (tw * (i + 0.5)) / n, hp - 0.75, zf + 0.6, { rx: 0.35 });
      if (pisos > 1) ventanas(b, Math.round(W / 2.5), pisos - 1, W * 0.8, hp + hp * 0.55, hp, zf, { ...mc, vw: 1.0, vh: 1.3, alfeizar: true });
      return;
    }
    b.pon(muro, G.caja(W, H, D), 0, H / 2, 0);
    b.pon(muroM(p.color2 || "#cfc6b4"), G.caja(W + 0.15, 0.4, D + 0.15), 0, H + 0.2, 0);
    const cols = Math.round(W / (t === "escuela" ? 3 : 2.6));
    if (t === "departamentos") {
      ventanas(b, cols, pisos - 1, W * 0.88, hp * 1.5, hp, zf, { ...mc, vw: 1.2, vh: 1.4 });
      for (let f = 1; f < pisos; f++) for (let c = 0; c < cols; c += 2) {
        const x = -W * 0.44 + (W * 0.88 * (c + 0.5)) / cols;
        b.pon(muroM(p.color2 || "#cfc6b4"), G.caja(2.0, 0.15, 1.0), x, f * hp + 0.05, zf + 0.5);
        b.pon(M("hierro", "#3a3a3a"), G.caja(2.0, 0.05, 0.05), x, f * hp + 1.0, zf + 0.98);
        for (let k = 0; k < 9; k++) b.pon(M("hierro", "#3a3a3a"), G.caja(0.025, 0.9, 0.025), x - 0.96 + k * 0.24, f * hp + 0.55, zf + 0.98);
      }
      puertaF(b, 0, zf, 1.6, 2.4, "#3a5a7a", true);
      ventanas(b, cols, 1, W * 0.88, hp * 0.55, 0, zf, { ...mc, vw: 1.2, vh: 1.4, saltar: (f, c) => Math.abs(c - (cols - 1) / 2) < 0.7 });
    } else if (t === "escuela") {
      for (let f = 0; f < pisos; f++) b.pon(vidrioV(), G.caja(W * 0.86, 1.3, 0.06), 0, f * hp + hp * 0.6, zf + 0.03);
      for (let f = 0; f < pisos; f++) for (let c = 0; c <= cols * 2; c++) b.pon(M("pintura", "#f2efe8"), G.caja(0.1, 1.4, 0.1), -W * 0.43 + (W * 0.86 * c) / (cols * 2), f * hp + hp * 0.6, zf + 0.06);
      b.pon(M("pintura", p.franja || "#8a2a2a"), G.caja(W + 0.02, 0.5, D + 0.02), 0, hp * 0.18, 0);
      puertaF(b, 0, zf + 0.06, 2.0, 2.4, "#5a3a24");
      b.pon(muroM(p.color2 || "#cfc6b4"), G.caja(3.2, 0.2, 1.6), 0, 2.8, zf + 0.8);
      for (const sx of [-1, 1]) b.pon(muroM("#f2efe8"), G.caja(0.25, 2.8, 0.25), sx * 1.5, 1.4, zf + 1.5);
    } else if (t === "hospital") {
      ventanas(b, cols, pisos, W * 0.88, hp * 0.6, hp, zf, { ...mc, vw: 1.4, vh: 1.2, saltar: (f, c) => f === 0 && Math.abs(c - (cols - 1) / 2) < 0.7 });
      b.pon(M("pintura", "#f4f4f2"), G.caja(4, 0.25, 3), 0, 3.0, zf + 1.5);
      for (const sx of [-1, 1]) b.pon(M("metal", "#c0c4c8"), G.cil(0.1, 0.1, 3, 10), sx * 1.8, 1.5, zf + 2.8);
      puertaF(b, 0, zf, 2.2, 2.6, "#3a5a7a", true);
      const roja = M("pintura", p.cruz || "#1f9d55");
      b.pon(M("pintura", "#f4f4f2"), G.caja(2.0, 2.0, 0.2), 0, H - 1.3, zf + 0.1);
      b.pon(roja, G.caja(0.5, 1.6, 0.25), 0, H - 1.3, zf + 0.12);
      b.pon(roja, G.caja(1.6, 0.5, 0.25), 0, H - 1.3, zf + 0.12);
    }
    for (const sx of [-1, 1]) b.en(sx * W / 2, 0, 0, { ry: sx * PI / 2 }, () => ventanas(b, Math.max(1, Math.round(D / 3)), pisos, D * 0.7, hp * 0.6, hp, 0, { ...mc, vw: 1.1, vh: 1.3 }));
  },

  puente(b, p, R) {
    const t = p.tipo || "arco", L = p.largo ?? 12, W = p.ancho ?? 3;
    if (t === "arco") {
      const pie = M("piedra", p.color || "#a89c88"), H = L * 0.3;
      const arco = [];
      for (let i = 0; i <= 16; i++) { const a = PI - (i / 16) * PI; arco.push([Math.cos(a) * L * 0.33, Math.sin(a) * H * 0.72]); }
      b.pon(pie, G.extru([[-L / 2, 0], ...arco.map(([x, y]) => [x, y]), [L / 2, 0], [L / 2, H], [-L / 2, H]].filter((v, i, a) => i === 0 || v[0] !== a[i - 1][0] || v[1] !== a[i - 1][1]), W, 0.03), 0, 0, 0, { ry: -PI / 2 });
      for (const sx of [-1, 1]) b.pon(pie, G.caja(0.3, 0.6, L), sx * (W / 2 - 0.15), H + 0.3, 0);
      b.pon(M("piedra", "#8a8070"), G.caja(W - 0.6, 0.05, L), 0, H + 0.02, 0);
    } else if (t === "peatonal") {
      const met = M("pintura", p.color || "#2a6fb0"), H = 4.5;
      b.pon(M("piedra", "#a8a49c"), G.caja(W, 0.3, L), 0, H, 0);
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.pon(met, G.cil(0.15, 0.15, H, 12), sx * (W / 2 - 0.3), H / 2, sz * L * 0.3);
      for (const sx of [-1, 1]) {
        b.pon(met, G.caja(0.06, 0.06, L), sx * (W / 2 - 0.05), H + 1.1, 0);
        for (let i = 0; i <= 24; i++) b.pon(met, G.caja(0.03, 0.95, 0.03), sx * (W / 2 - 0.05), H + 0.62, -L / 2 + (i * L) / 24);
      }
      for (const sz of [-1, 1]) {
        const n = 16;
        for (let i = 0; i < n; i++) b.pon(M("piedra", "#b8b4ac"), G.caja(W, 0.18, 0.35), 0, (H * (i + 1)) / (n + 1), sz * (L / 2 + 0.35 * (n - i)));
      }
    } else {
      // colgante: dos torres, cables y péndolas
      const mad = M("madera", "#8a6440"), soga = M("tela", "#b89a6a"), H = 5;
      b.pon(mad, G.caja(W, 0.12, L), 0, 1.5, 0);
      for (let i = 0; i < Math.round(L / 0.3); i++) b.pon(M("madera", "#7a5432"), G.caja(W + 0.1, 0.05, 0.22), 0, 1.58, -L / 2 + 0.15 + i * 0.3);
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.pon(mad, G.caja(0.3, H, 0.3), sx * (W / 2 + 0.2), H / 2, sz * L / 2);
      for (const sx of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 12; i++) { const z = -L / 2 + (L * i) / 12; pts.push([sx * (W / 2 + 0.15), H - 0.2 - (H - 2.7) * (1 - Math.pow((2 * z) / L, 2)), z]); }
        b.pon(soga, G.tubo(pts, 0.04, 40, 6), 0, 0, 0);
        for (let i = 1; i < 12; i++) b.pon(soga, G.barra([pts[i][0], pts[i][1], pts[i][2]], [pts[i][0], 1.55, pts[i][2]], 0.015, 4), 0, 0, 0);
        b.pon(soga, G.caja(0.04, 0.04, L), sx * (W / 2 + 0.1), 2.4, 0);
      }
    }
    b.superficie = null;
  },

  pileta(b, p, R) {
    const Rr = p.radio ?? 2.2, pie = M("piedra", p.color || "#c9c0ae"), agua = M("agua", "#6fa8c4");
    b.pon(pie, G.torno([[Rr, 0], [Rr + 0.1, 0.05], [Rr + 0.1, 0.55], [Rr - 0.25, 0.6], [Rr - 0.3, 0.15], [0, 0.15]].reverse().map(([r, y]) => [r, y]), 40), 0, 0, 0);
    b.pon(agua, G.cil(Rr - 0.3, Rr - 0.3, 0.02, 40), 0, 0.45, 0);
    b.pon(pie, G.torno([[0.35, 0], [0.25, 0.4], [0.2, 1.2], [0.3, 1.4]], 16), 0, 0.1, 0);
    b.pon(pie, G.torno([[0, 0], [0.3, 0], [Rr * 0.45, 0.25], [Rr * 0.48, 0.35], [Rr * 0.4, 0.33], [0, 0.15]], 28), 0, 1.45, 0);
    b.pon(agua, G.cil(Rr * 0.4, Rr * 0.4, 0.02, 28), 0, 1.75, 0);
    if (p.pisos !== 1) {
      b.pon(pie, G.torno([[0.15, 0], [0.12, 0.6], [0.2, 0.7]], 12), 0, 1.75, 0);
      b.pon(pie, G.torno([[0, 0], [0.15, 0], [Rr * 0.22, 0.15], [Rr * 0.24, 0.22], [0, 0.1]], 20), 0, 2.4, 0);
      b.pon(pie, G.esf(0.12, 10, 8), 0, 2.75, 0);
    }
    // chorros: gotas transparentes cayendo
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.pon(agua, G.tubo([[Math.cos(a) * Rr * 0.44, 1.78, Math.sin(a) * Rr * 0.44], [Math.cos(a) * Rr * 0.55, 1.2, Math.sin(a) * Rr * 0.55], [Math.cos(a) * Rr * 0.6, 0.46, Math.sin(a) * Rr * 0.6]], 0.025, 8, 4), 0, 0, 0); }
  },

  poste_luz(b, p, R) {
    const t = p.tipo || "moderno", met = M(t === "colonial" ? "hierro" : "metal", p.color || (t === "colonial" ? "#1f2224" : "#7d848b"), t === "colonial" ? null : { r: 0.45 });
    const luzC = p.luzColor || "#ffe2a8";
    if (t === "colonial") {
      const H = 3.6;
      b.pon(met, G.torno([[0.22, 0], [0.18, 0.3], [0.1, 0.5], [0.07, 1.0], [0.06, H - 0.4], [0.1, H - 0.3]], 12), 0, 0, 0);
      b.pon(met, G.cil(0.17, 0.12, 0.08, 6), 0, H - 0.25, 0);
      b.pon(M("luz", luzC, { emisivo: 1.6 }), G.cil(0.17, 0.12, 0.5, 6), 0, H + 0.04, 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.pon(met, G.barra([Math.cos(a) * 0.12, H - 0.2, Math.sin(a) * 0.12], [Math.cos(a) * 0.18, H + 0.3, Math.sin(a) * 0.18], 0.012, 4), 0, 0, 0); }
      b.pon(met, G.cono(0.26, 0.3, 6), 0, H + 0.45, 0);
      b.pon(met, G.esf(0.05, 8, 6), 0, H + 0.62, 0);
      b.luz = { color: luzC, intensidad: 12, distancia: 10, pos: [0, H + 0.05, 0] };
      return;
    }
    const H = p.alto ?? 6.5, brazos = t === "doble" ? [-1, 1] : [1];
    b.pon(met, G.cil(0.07, 0.12, H, 12), 0, H / 2, 0);
    b.pon(met, G.cil(0.16, 0.18, 0.5, 12), 0, 0.25, 0);
    for (const s of brazos) {
      b.pon(met, G.tubo([[0, H - 0.4, 0], [0, H, s * 0.4], [0, H + 0.08, s * 1.3]], 0.04, 12, 6), 0, 0, 0);
      b.pon(met, G.caja(0.32, 0.12, 0.7, 0.04), 0, H + 0.05, s * 1.55);
      b.pon(M("luz", luzC, { emisivo: 2.0 }), G.caja(0.26, 0.03, 0.6), 0, H - 0.02, s * 1.55);
    }
    if (t === "solar") {
      b.pon(M("plastico", "#1d2f4a", { r: 0.15 }), G.caja(0.9, 0.04, 0.6), 0, H + 0.5, -0.1, { rx: 0.4 });
      b.pon(met, G.cil(0.03, 0.03, 0.5, 6), 0, H + 0.25, -0.1);
    }
    b.luz = { color: luzC, intensidad: 30, distancia: 15, pos: [0, H - 0.2, brazos.length > 1 ? 0 : 1.55] };
  },

  semaforo(b, p, R) {
    const met = M("metal", "#5a6068", { r: 0.5 }), caja = M("plastico", "#1f2224", { r: 0.5 }), peaton = p.tipo === "peatonal";
    const H = peaton ? 2.4 : 3.2, enc = p.encendida || (peaton ? "verde" : "rojo");
    b.pon(met, G.cil(0.06, 0.08, H, 10), 0, H / 2, 0);
    const luces = peaton ? [["rojo", "#ff3b2f"], ["verde", "#3bd16f"]] : [["rojo", "#ff3b2f"], ["ambar", "#ffb020"], ["verde", "#3bd16f"]];
    const n = luces.length, hc = n * 0.32 + 0.1, yc = H + hc / 2 - 0.1;
    b.pon(caja, G.caja(0.38, hc, 0.25, 0.04), 0, yc, 0.15);
    luces.forEach(([nom, c], i) => {
      const y = yc + hc / 2 - 0.21 - i * 0.32, on = nom === enc;
      b.pon(on ? M("luz", c, { emisivo: 2.4 }) : M("plastico", c, { r: 0.3, m: 0 }), peaton ? G.caja(0.22, 0.22, 0.03) : G.cil(0.11, 0.11, 0.04, 18), 0, y, 0.285, peaton ? null : { rx: PI / 2 });
      if (!on) b.pon(M("plastico", "#111", { r: 0.6 }), G.cil(0.115, 0.115, 0.02, 18), 0, y, 0.272, { rx: PI / 2 });
      b.pon(caja, G.cil(0.14, 0.14, 0.12, 14, true), 0, y + 0.02, 0.33, { rx: PI / 2, s: [1, 1, 1] });
      if (on) b.luz = { color: c, intensidad: 3, distancia: 6, pos: [0, y, 0.45] };
    });
  },

  // Mobiliario urbano: banca, tacho, buzón, hidrante, paradero, cabina, bicicletero, bolardo, macetero, kiosco, asta, pedestal
  mobiliario(b, p, R) {
    const t = p.tipo, met = M("hierro", p.color2 || "#2b2e30");
    if (t === "banca") {
      const mad = M("madera", p.color || "#9a6b43"), W = 1.8;
      for (const sx of [-1, 1]) b.pon(met, G.extru([[-0.3, 0], [-0.22, 0], [-0.18, 0.42], [0.22, 0.42], [0.28, 0], [0.32, 0], [0.26, 0.46], [-0.2, 0.46], [-0.25, 0.85], [-0.29, 0.85], [-0.24, 0.46]], 0.05), sx * (W / 2 - 0.15), 0, 0, { ry: -PI / 2 });
      for (let i = 0; i < 4; i++) b.pon(mad, G.caja(W, 0.035, 0.1, 0.01), 0, 0.46, -0.16 + i * 0.12);
      for (let i = 0; i < 3; i++) b.pon(mad, G.caja(W, 0.1, 0.03, 0.01), 0, 0.58 + i * 0.12, -0.235 - i * 0.012, { rx: -0.1 });
      b.superficie = { y: 0.48, ancho: W, fondo: 0.45 };
    } else if (t === "tacho") {
      const c = M("plastico", p.color || "#3f8a3a");
      b.pon(met, G.cil(0.04, 0.04, 1.0, 8), 0, 0.5, -0.22);
      b.pon(c, G.torno([[0, 0], [0.2, 0], [0.24, 0.6], [0.25, 0.62]], 18), 0, 0.25, 0);
      b.pon(c, G.torno([[0.27, 0], [0.26, 0.06], [0.12, 0.13], [0, 0.14]], 18), 0, 0.87, 0);
    } else if (t === "contenedor") {
      const c = M("plastico", p.color || "#2f6f3a");
      b.pon(c, G.caja(1.3, 1.1, 0.9, 0.05), 0, 0.75, 0);
      b.pon(c, G.caja(1.35, 0.08, 0.95, 0.03), 0, 1.33, -0.02, { rx: -0.08 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.pon(met, G.cil(0.08, 0.08, 0.05, 12), sx * 0.5, 0.08, sz * 0.32, { rz: PI / 2 }); b.pon(met, G.caja(0.04, 0.12, 0.04), sx * 0.5, 0.18, sz * 0.32); }
    } else if (t === "buzon") {
      const c = M("pintura", p.color || "#c8201c");
      b.pon(met, G.cil(0.05, 0.05, 0.9, 8), 0, 0.45, 0);
      b.pon(c, G.caja(0.45, 0.6, 0.38, 0.03), 0, 1.2, 0);
      b.pon(c, G.cil(0.225, 0.225, 0.38, 16, false), 0, 1.5, 0, { rx: PI / 2, s: [1, 1, 1] });
      b.pon(M("plastico", "#111"), G.caja(0.3, 0.035, 0.02), 0, 1.3, 0.2);
    } else if (t === "hidrante") {
      const c = M("pintura", p.color || "#d8a017");
      b.pon(c, G.torno([[0.16, 0], [0.16, 0.06], [0.11, 0.08], [0.11, 0.55], [0.14, 0.58], [0.14, 0.62], [0.1, 0.7], [0.03, 0.78], [0, 0.78]], 16), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(c, G.cil(0.05, 0.05, 0.12, 10), sx * 0.15, 0.42, 0, { rz: PI / 2 });
      b.pon(c, G.cil(0.065, 0.065, 0.1, 10), 0, 0.42, 0.14, { rx: PI / 2 });
    } else if (t === "paradero") {
      const c = M("metal", p.color || "#7d848b", { r: 0.4 }), W = 3.2;
      for (const sx of [-1, 1]) b.pon(c, G.caja(0.08, 2.5, 0.08), sx * (W / 2 - 0.1), 1.25, -0.5);
      b.pon(c, G.caja(W + 0.2, 0.1, 1.5, 0.02), 0, 2.55, 0, { rx: 0.06 });
      b.pon(M("vidrio", "#c6dde6"), G.caja(W - 0.2, 1.9, 0.02), 0, 1.25, -0.52);
      b.pon(M("vidrio", "#c6dde6"), G.caja(0.02, 1.9, 1.0), W / 2 - 0.1, 1.25, -0.05);
      b.pon(M("madera", "#9a6b43"), G.caja(W * 0.7, 0.05, 0.35), 0, 0.48, -0.3);
      b.pon(c, G.caja(0.06, 0.45, 0.06), 0, 0.24, -0.3);
      b.pon(c, G.cil(0.04, 0.04, 2.8, 8), -W / 2 - 0.4, 1.4, 0.4);
      b.pon(M("pintura", "#2a6fb0"), G.caja(0.5, 0.5, 0.03, 0.02), -W / 2 - 0.4, 2.65, 0.43);
      b.pon(M("pintura", "#f4f4f2"), G.caja(0.32, 0.2, 0.035, 0.03), -W / 2 - 0.4, 2.68, 0.44);
    } else if (t === "cabina") {
      const c = M("pintura", p.color || "#2a5f9a");
      b.pon(c, G.caja(1.0, 0.12, 1.0), 0, 0.06, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(c, G.caja(0.08, 2.3, 0.08), sx * 0.46, 1.25, sz * 0.46);
      b.pon(c, G.caja(1.05, 0.3, 1.05, 0.03), 0, 2.5, 0);
      for (const r of [PI / 2, PI, -PI / 2]) b.en(0, 0, 0, { ry: r }, () => b.pon(M("vidrio", "#c6dde6"), G.caja(0.86, 1.8, 0.02), 0, 1.3, 0.46));
      b.pon(M("plastico", "#2b2b2b"), G.caja(0.25, 0.35, 0.1, 0.02), 0, 1.4, -0.4);
      b.pon(M("plastico", "#222"), G.caja(0.06, 0.2, 0.06), 0.08, 1.42, -0.33);
    } else if (t === "bicicletero") {
      const c = M("metal", p.color || "#9aa0a6", { r: 0.35 });
      for (let i = 0; i < 5; i++) b.pon(c, G.tubo([[0, 0, -0.35], [0, 0.7, -0.35], [0, 0.85, -0.15], [0, 0.85, 0.15], [0, 0.7, 0.35], [0, 0, 0.35]], 0.025, 20, 6), (i - 2) * 0.5, 0, 0);
      b.pon(c, G.caja(2.2, 0.04, 0.06), 0, 0.02, 0);
    } else if (t === "bolardo") {
      b.pon(M("hierro", p.color || "#2b2b2b"), G.torno([[0.12, 0], [0.11, 0.7], [0.13, 0.75], [0.1, 0.85], [0, 0.88]], 14), 0, 0, 0);
      b.pon(M("pintura", "#e8c020"), G.cil(0.112, 0.112, 0.08, 14), 0, 0.62, 0);
    } else if (t === "macetero") {
      b.pon(M("piedra", p.color || "#b8b0a2"), G.caja(1.6, 0.6, 0.6, 0.03), 0, 0.3, 0);
      b.pon(M("piedra", "#5a4030"), G.caja(1.5, 0.05, 0.5), 0, 0.58, 0);
      for (let i = 0; i < 4; i++) b.pon(M("hoja", ["#3f7a34", "#4a8a3a", "#2f6a2a"][i % 3]), G.bulto(0.3, i + 2, 0.3, 1), -0.55 + i * 0.37, 0.8, (R() - 0.5) * 0.1);
      for (let i = 0; i < 5; i++) b.pon(M("fruta", ["#e2552d", "#f2c230", "#d84a8a"][i % 3]), G.esf(0.05, 8, 6), -0.6 + i * 0.3, 1.05 + R() * 0.1, 0.2);
    } else if (t === "kiosco") {
      const c = M("pintura", p.color || "#2a7a5a"), W = 2.2;
      b.pon(c, G.caja(W, 1.1, 1.6, 0.03), 0, 0.55, 0);
      b.pon(M("madera", "#c8a070"), G.caja(W + 0.1, 0.06, 1.8), 0, 1.13, 0.05);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(c, G.caja(0.08, 1.3, 0.08), sx * (W / 2 - 0.05), 1.8, sz * 0.75);
      b.pon(c, G.caja(W, 1.2, 0.05), 0, 1.8, -0.78);
      b.en(0, 0, 0, { ry: PI / 2 }, () => dosAguas(b, M("pintura", p.color2 || "#c8201c"), 1.7, W, 2.45, 0.6, 0.3));
      if (p.periodicos) for (let i = 0; i < 18; i++) b.pon(M("papel", ["#e8e2d0", "#d8452f", "#2a6fb0", "#f2c230", "#3f8a3a"][i % 5]), G.caja(0.2, 0.28, 0.01), -W / 2 + 0.2 + (i % 9) * 0.22, 1.5 + Math.floor(i / 9) * 0.35, -0.74);
      else for (let i = 0; i < 6; i++) b.pon(M("plastico", ["#d8452f", "#f2c230", "#2a6fb0"][i % 3]), G.caja(0.18, 0.25, 0.12, 0.02), -0.7 + i * 0.28, 1.29, 0.4);
      b.superficie = { y: 1.16, ancho: W, fondo: 1.8 };
    } else if (t === "asta") {
      const H = p.alto ?? 6;
      b.pon(M("piedra", "#b8b0a2"), G.caja(0.8, 0.3, 0.8), 0, 0.15, 0);
      b.pon(M("metal", "#c8ccd0", { r: 0.3 }), G.cil(0.04, 0.06, H, 10), 0, H / 2, 0);
      b.pon(M("oro", "#c9a24a"), G.esf(0.08, 10, 8), 0, H + 0.05, 0);
      const cs = p.franjas || ["#d32020", "#f4f4f2", "#d32020"], fw = 1.8, fh = 1.2;
      cs.forEach((c, i) => {
        const pts = [];
        for (let k = 0; k <= 12; k++) pts.push([(k / 12) * (fw / cs.length) + (i * fw) / cs.length, 0.1 * Math.sin(((k / 12 + i) / cs.length) * TAU * 1.5)]);
        const ida = pts.map(([x, z]) => [x, z]), vuelta = pts.slice().reverse().map(([x, z]) => [x, z + 0.01]);
        b.pon(M("tela", c, { doble: true }), G.extru(ida.concat(vuelta), fh, 0, null, 1), 0.05, H - 0.1 - fh / 2, 0, { rx: PI / 2 });
      });
    } else if (t === "pedestal") {
      const pie = M("piedra", p.color || "#c9c0ae");
      b.pon(pie, G.caja(3, 0.4, 3), 0, 0.2, 0);
      b.pon(pie, G.caja(2.4, 0.4, 2.4), 0, 0.6, 0);
      b.pon(pie, G.caja(1.4, 2.2, 1.4, 0.03), 0, 1.9, 0);
      b.pon(pie, G.caja(1.7, 0.3, 1.7), 0, 3.15, 0);
      b.pon(M("oro", "#a88a3e"), G.caja(0.8, 0.5, 0.03), 0, 1.9, 0.72);
      b.superficie = { y: 3.3, ancho: 1.7, fondo: 1.7 };
    } else if (t === "reloj_calle") {
      const c = M("hierro", "#1f2a24");
      b.pon(c, G.torno([[0.25, 0], [0.18, 0.3], [0.1, 0.5], [0.08, 2.8], [0.14, 3.0]], 12), 0, 0, 0);
      b.pon(c, G.cil(0.5, 0.5, 0.25, 24), 0, 3.5, 0, { rx: PI / 2 });
      caratula(b, 0.42, 0, 3.5, 0.13, 0);
      caratula(b, 0.42, 0, 3.5, -0.13, PI);
      b.pon(c, G.esf(0.1, 8, 6), 0, 4.05, 0);
    } else if (t === "farol_jardin") {
      b.pon(M("hierro", "#222"), G.cil(0.03, 0.04, 0.6, 8), 0, 0.3, 0);
      b.pon(M("luz", "#fff1c8", { emisivo: 1.2 }), G.esf(0.12, 14, 10), 0, 0.72, 0);
      b.luz = { color: "#fff1c8", intensidad: 2, distancia: 4, pos: [0, 0.72, 0] };
    }
  },

  // Señales de tránsito sin texto: forma, borde y un símbolo simple
  senal(b, p, R) {
    const met = M("metal", "#9aa0a6", { r: 0.45 }), H = p.alto ?? 2.2, f = p.forma || "octogono";
    b.pon(met, G.cil(0.035, 0.035, H + 0.3, 8), 0, (H + 0.3) / 2, -0.03);
    const blanco = M("pintura", "#f4f4f2"), fondo = M("pintura", p.color || "#c8201c"), sim = M("pintura", p.simbolo || "#f4f4f2");
    b.en(0, H, 0, null, () => {
      if (f === "octogono") {
        b.pon(blanco, G.cil(0.4, 0.4, 0.02, 8), 0, 0, 0, { rx: PI / 2, ry: PI / 8 });
        b.pon(fondo, G.cil(0.37, 0.37, 0.024, 8), 0, 0, 0, { rx: PI / 2, ry: PI / 8 });
        b.pon(sim, G.caja(0.46, 0.1, 0.03), 0, 0, 0);
      } else if (f === "triangulo") {
        b.pon(fondo, G.extru([[-0.45, 0.26], [0.45, 0.26], [0, -0.52]], 0.02), 0, 0, 0);
        b.pon(blanco, G.extru([[-0.3, 0.18], [0.3, 0.18], [0, -0.34]], 0.026), 0, 0, 0);
      } else if (f === "circulo" || f === "prohibido") {
        b.pon(fondo, G.cil(0.38, 0.38, 0.02, 28), 0, 0, 0, { rx: PI / 2 });
        b.pon(M("pintura", p.interior || "#f4f4f2"), G.cil(0.3, 0.3, 0.025, 28), 0, 0, 0, { rx: PI / 2 });
        if (f === "prohibido") b.pon(fondo, G.caja(0.6, 0.07, 0.03), 0, 0, 0, { rz: PI / 4 });
        if (p.flecha != null) {
          b.pon(sim, G.extru([[-0.04, -0.2], [0.04, -0.2], [0.04, 0.05], [0.12, 0.05], [0, 0.2], [-0.12, 0.05], [-0.04, 0.05]], 0.03), 0, 0, 0.02, { rz: p.flecha });
        }
      } else if (f === "cuadrado") {
        b.pon(fondo, G.caja(0.65, 0.65, 0.02, 0.03), 0, 0, 0);
        b.pon(blanco, G.extru([[-0.24, -0.2], [0.24, -0.2], [0, 0.22]], 0.026), 0, 0, 0);
        b.pon(M("pintura", "#111"), G.esf(0.035, 8, 6), 0, 0.02, 0.016);
        b.pon(M("pintura", "#111"), G.caja(0.04, 0.12, 0.01), 0, -0.08, 0.016);
      } else if (f === "rombo") {
        b.pon(M("pintura", "#111"), G.caja(0.62, 0.62, 0.02), 0, 0, 0, { rz: PI / 4 });
        b.pon(fondo, G.caja(0.57, 0.57, 0.024), 0, 0, 0, { rz: PI / 4 });
        b.pon(M("pintura", "#111"), G.tubo([[-0.05, -0.22, 0.015], [-0.06, 0, 0.015], [0.05, 0.08, 0.015], [0.05, 0.2, 0.015]], 0.025, 12, 4), 0, 0, 0);
      }
    });
  },

  // Obras y tránsito: cono, barrera de obra, valla peatonal, tranquera de estacionamiento
  obra_vial(b, p, R) {
    const t = p.tipo || "cono", nar = M("plastico", "#ec5a1e", { r: 0.45 }), bla = M("plastico", "#f4f4f2", { r: 0.4 });
    if (t === "cono") {
      const k = p.alto ?? 0.7;
      b.pon(M("plastico", "#1f1f21"), G.caja(k * 0.55, 0.03, k * 0.55, 0.01), 0, 0.015, 0);
      b.pon(nar, G.cil(k * 0.03, k * 0.2, k * 0.95, 18), 0, k * 0.5, 0);
      b.pon(bla, G.cil(k * 0.105, k * 0.135, k * 0.15, 18), 0, k * 0.55, 0);
      if (k > 0.6) b.pon(bla, G.cil(k * 0.07, k * 0.09, k * 0.1, 18), 0, k * 0.78, 0);
      b.agarre = { pos: [0, k * 0.9, 0], eje: [0, 1, 0] };
    } else if (t === "barrera") {
      const W = 1.6;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(M("metal", "#9aa0a6"), G.barra([sx * W / 2, 1.0, 0], [sx * W / 2, 0, sz * 0.35], 0.025), 0, 0, 0);
      for (const y of [0.55, 0.9]) {
        b.pon(bla, G.caja(W + 0.1, 0.18, 0.03), 0, y, 0.03);
        for (let i = 0; i < 5; i++) b.pon(nar, G.caja(0.14, 0.18, 0.035), -W / 2 + 0.12 + i * 0.36, y, 0.03, { rz: 0.0 });
      }
    } else if (t === "valla") {
      const met = M("metal", "#b0b6bc", { r: 0.35 }), W = 2.2, H = 1.1;
      b.pon(met, G.tubo([[-W / 2, 0.15, 0], [-W / 2, H, 0], [W / 2, H, 0], [W / 2, 0.15, 0]], 0.022, 20, 6), 0, 0, 0);
      b.pon(met, G.barra([-W / 2, 0.2, 0], [W / 2, 0.2, 0], 0.02), 0, 0, 0);
      for (let i = 1; i < 14; i++) b.pon(met, G.cil(0.008, 0.008, H - 0.2, 4), -W / 2 + (i * W) / 14, 0.6, 0);
      for (const sx of [-1, 1]) b.pon(met, G.caja(0.04, 0.03, 0.6), sx * (W / 2 - 0.05), 0.02, 0);
      for (const sx of [-1, 1]) b.pon(met, G.barra([sx * (W / 2 - 0.05), 0.02, -0.28], [sx * W / 2, 0.2, 0], 0.012), 0, 0, 0);
    } else if (t === "tranquera") {
      const caja = M("pintura", "#e8c020");
      b.pon(caja, G.caja(0.35, 1.0, 0.3, 0.03), 0, 0.5, 0);
      b.en(0.17, 0.9, 0, { rz: p.abierta ? PI / 2.3 : 0 }, () => {
        for (let i = 0; i < 8; i++) b.pon(i % 2 ? M("pintura", "#d82020") : bla, G.caja(0.4, 0.07, 0.07), 0.2 + i * 0.4, 0, 0);
      });
    }
  },

  // Cercos y muros: estacas, reja de hierro, muro de ladrillo, muro de piedra, portón, malla
  vallado(b, p, R) {
    const t = p.tipo || "estacas", W = p.largo ?? 3, H = p.alto ?? 1.0;
    if (t === "estacas") {
      const mad = M(p.mat || "pintura", p.color || "#f2efe8");
      for (let i = 0; i < Math.round(W / 0.14); i++) b.pon(mad, G.extru([[-0.045, 0], [0.045, 0], [0.045, H - 0.08], [0, H], [-0.045, H - 0.08]], 0.02), -W / 2 + 0.07 + i * 0.14, 0, 0.03);
      for (const y of [H * 0.25, H * 0.7]) b.pon(mad, G.caja(W, 0.08, 0.025), 0, y, 0);
      for (const sx of [-1, 1]) b.pon(mad, G.caja(0.09, H + 0.05, 0.09), sx * (W / 2 - 0.05), (H + 0.05) / 2, -0.04);
    } else if (t === "rejas") {
      const hie = M("hierro", p.color || "#1f2224");
      b.pon(M("piedra", "#b8b0a2"), G.caja(W, 0.35, 0.3), 0, 0.17, 0);
      for (let i = 0; i < Math.round(W / 0.15); i++) {
        const x = -W / 2 + 0.075 + i * 0.15;
        b.pon(hie, G.cil(0.012, 0.012, H, 6), x, 0.35 + H / 2, 0);
        b.pon(hie, G.cono(0.03, 0.09, 4), x, 0.35 + H + 0.04, 0);
      }
      for (const y of [0.45, 0.35 + H - 0.1]) b.pon(hie, G.caja(W, 0.03, 0.03), 0, y, 0);
      for (const sx of [-1, 1]) b.pon(M("piedra", "#b8b0a2"), G.caja(0.35, H + 0.6, 0.35), sx * (W / 2), (H + 0.6) / 2, 0);
    } else if (t === "ladrillo") {
      const tonos = ["#a6533a", "#b25e42", "#984a32", "#b86a4c"], hl = 0.075, wl = 0.24;
      b.pon(M("piedra", "#bab2a6"), G.caja(W - 0.02, H - 0.01, 0.2), 0, H / 2, 0);
      for (let f = 0; f < Math.round(H / hl); f++) {
        const off = f % 2 ? wl / 2 : 0;
        for (let i = 0; i < Math.ceil(W / wl) + 1; i++) {
          let x0 = -W / 2 + i * wl - off, x1 = x0 + wl - 0.012;
          x0 = Math.max(x0, -W / 2); x1 = Math.min(x1, W / 2);
          if (x1 - x0 < 0.03) continue;
          const m = M("barro", tonos[(f * 7 + i * 3) % 4]);
          b.pon(m, G.caja(x1 - x0, hl - 0.012, 0.215), (x0 + x1) / 2, f * hl + hl / 2, 0);
        }
      }
      b.pon(M("piedra", "#9b968c"), G.caja(W + 0.04, 0.06, 0.26), 0, H + 0.03, 0);
    } else if (t === "piedra") {
      const pie = M("piedra", "#8f877a");
      b.pon(M("piedra", "#6f685e"), G.caja(W - 0.2, H * 0.92, 0.25), 0, H * 0.46, 0);
      let x = -W / 2;
      for (let f = 0; f < Math.round(H / 0.28); f++) for (x = -W / 2 + (f % 2) * 0.18; x < W / 2 - 0.1; x += 0.36 + R() * 0.1) b.pon(pie, G.bulto(0.2, (f * 13 + Math.round(x * 10)) % 9, 0.25, 0), x + 0.18, 0.15 + f * 0.27, 0, { s: [1.15, 0.75, 1.0] });
    } else if (t === "porton") {
      const hie = M("hierro", p.color || "#1f2224");
      for (const sx of [-1, 1]) b.pon(M("piedra", "#c9c0ae"), G.caja(0.5, H + 0.6, 0.5), sx * (W / 2 + 0.25), (H + 0.6) / 2, 0);
      for (const sx of [-1, 1]) b.pon(M("piedra", "#c9c0ae"), G.caja(0.6, 0.12, 0.6), sx * (W / 2 + 0.25), H + 0.66, 0);
      for (const sx of [-1, 1]) {
        const x0 = sx * W / 4;
        b.pon(hie, G.caja(W / 2 - 0.04, 0.05, 0.04), x0, 0.1, 0);
        b.pon(hie, G.caja(W / 2 - 0.04, 0.05, 0.04), x0, H - 0.05, 0);
        const pts = [];
        for (let i = 0; i <= 8; i++) pts.push([x0 - sx * (W / 4 - 0.02) + sx * (i * (W / 2 - 0.04)) / 8, H + 0.25 * Math.sin((i / 8) * PI) * (sx > 0 ? 1 : 1), 0]);
        b.pon(hie, G.tubo(sx > 0 ? pts : pts, 0.02, 16, 4), 0, 0, 0);
        for (let i = 0; i < 10; i++) { const x = x0 - W / 4 + 0.06 + i * ((W / 2 - 0.1) / 9); b.pon(hie, G.cil(0.012, 0.012, H + 0.25 * Math.sin(((x - x0 + W / 4) / (W / 2)) * PI) - 0.1, 6), x, (H + 0.25 * Math.sin(((x - x0 + W / 4) / (W / 2)) * PI)) / 2 + 0.05, 0); }
      }
    } else if (t === "malla") {
      const met = M("metal", "#a9afb5", { r: 0.4 });
      for (let i = 0; i <= Math.round(W / 2.5); i++) b.pon(met, G.cil(0.03, 0.03, H + 0.1, 8), -W / 2 + (i * W) / Math.round(W / 2.5), (H + 0.1) / 2, 0);
      b.pon(met, G.cil(0.02, 0.02, W, 6), 0, H, 0, { rz: PI / 2 });
      const n = Math.round(W / 0.12);
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) b.pon(met, G.barra([-W / 2 + i * (W / n), 0.05, 0.005], [-W / 2 + i * (W / n) + s * 0.0 + (W / n) * (s > 0 ? 1 : 0) + s * (H - 0.1) * 0.0, H - 0.05, 0.005], 0.004, 3), 0, 0, 0);
      for (let k = 0; k < Math.round(H / 0.12); k++) b.pon(met, G.cil(0.004, 0.004, W, 3), 0, 0.08 + k * 0.12, 0.005, { rz: PI / 2 });
    } else if (t === "muro_pintado") {
      b.pon(muroM(p.color || "#e8d8b8"), G.caja(W, H, 0.25, 0.02), 0, H / 2, 0);
      b.pon(muroM(p.color2 || "#a84a32"), G.caja(W + 0.04, 0.3, 0.29), 0, 0.15, 0);
      b.pon(muroM("#f0ebe0"), G.caja(W + 0.06, 0.08, 0.32), 0, H + 0.04, 0);
    }
  },

  gradas(b, p, R) {
    const n = p.escalones ?? 8, W = p.ancho ?? 2.5, h = 0.17, d = 0.3, pie = M(p.mat || "piedra", p.color || "#b8b2a6");
    for (let i = 0; i < n; i++) b.pon(pie, G.caja(W, h * (i + 1), d), 0, (h * (i + 1)) / 2, -i * d + (n * d) / 2 - d / 2);
    if (p.baranda) for (const sx of [-1, 1]) {
      const met = M("hierro", "#2b2b2b"), x = sx * (W / 2 - 0.08);
      const z0 = (n * d) / 2 - d / 2, z1 = z0 - (n - 1) * d;
      b.pon(met, G.barra([x, h + 0.9, z0], [x, h * n + 0.9, z1], 0.025), 0, 0, 0);
      for (let i = 0; i < n; i += 2) b.pon(met, G.cil(0.015, 0.015, 0.9, 6), x, h * (i + 1) + 0.45, z0 - i * d);
    }
    b.superficie = { y: h * n, ancho: W, fondo: d };
  },

  suelo_urbano(b, p, R) {
    const t = p.tipo || "vereda", W = p.ancho ?? 3, L = p.largo ?? 3;
    if (t === "vereda") {
      const tonos = ["#c8c4bb", "#bdb9b0", "#cfcbc2"];
      const n = Math.round(W / 0.6), m = Math.round(L / 0.6);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.pon(M("piedra", tonos[(i * 5 + j * 3) % 3]), G.caja(0.58, 0.1, 0.58), -W / 2 + 0.3 + i * 0.6, 0.05, -L / 2 + 0.3 + j * 0.6);
      b.pon(M("piedra", "#a8a49c"), G.caja(W, 0.18, 0.15), 0, 0.09, L / 2 + 0.07);
    } else if (t === "cruce") {
      b.pon(M("mate", "#3a3c3f", { r: 0.92 }), G.caja(W, 0.03, L), 0, 0.015, 0);
      for (let i = 0; i < Math.floor(W / 0.9); i++) b.pon(M("mate", "#ecebe6", { r: 0.7 }), G.caja(0.5, 0.008, L * 0.8), -W / 2 + 0.45 + i * 0.9, 0.034, 0);
    } else if (t === "pista") {
      b.pon(M("mate", "#3a3c3f", { r: 0.92 }), G.caja(W, 0.03, L), 0, 0.015, 0);
      for (let i = 0; i < Math.floor(L / 3); i++) b.pon(M("mate", "#ecebe6", { r: 0.7 }), G.caja(0.15, 0.008, 1.5), 0, 0.034, -L / 2 + 1.5 + i * 3);
      for (const sx of [-1, 1]) b.pon(M("mate", "#e8c020", { r: 0.7 }), G.caja(0.12, 0.008, L), sx * (W / 2 - 0.3), 0.034, 0);
    } else if (t === "adoquin") {
      for (let i = 0; i < Math.round(W / 0.22); i++) for (let j = 0; j < Math.round(L / 0.12); j++) b.pon(M("piedra", ["#8a8478", "#7d776c", "#968f82"][(i + j * 2) % 3]), G.caja(0.2, 0.08, 0.1), -W / 2 + 0.11 + i * 0.22 + (j % 2) * 0.055, 0.04, -L / 2 + 0.06 + j * 0.12);
    }
  },

  faro(b, p, R) {
    const H = p.alto ?? 18, r0 = 2.2, r1 = 1.3, bla = M("pintura", "#f4f2ec"), roj = M("pintura", p.color || "#c8201c");
    b.pon(M("piedra", "#8f877a"), G.cil(r0 + 1.2, r0 + 1.5, 1.2, 20), 0, 0.6, 0);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const ya = 1.2 + ((H - 1.2) * i) / n, yb = 1.2 + ((H - 1.2) * (i + 1)) / n;
      const ra = lerp(r0, r1, (ya - 1.2) / (H - 1.2)), rb = lerp(r0, r1, (yb - 1.2) / (H - 1.2));
      b.pon(i % 2 ? roj : bla, G.cil(rb, ra, yb - ya, 24), 0, (ya + yb) / 2, 0);
    }
    for (let i = 0; i < 3; i++) b.pon(M("plastico", "#2a3a4a", { r: 0.1 }), G.caja(0.5, 0.8, 0.2), 0, 4 + i * 4.5, lerp(r0, r1, (3.6 + i * 4.5) / H) - 0.05);
    b.pon(M("hierro", "#2b2b2b"), G.cil(r1 + 0.7, r1 + 0.7, 0.25, 24), 0, H + 0.12, 0);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; b.pon(M("hierro", "#2b2b2b"), G.cil(0.03, 0.03, 0.9, 4), Math.cos(a) * (r1 + 0.6), H + 0.7, Math.sin(a) * (r1 + 0.6)); }
    b.pon(M("hierro", "#2b2b2b"), G.toro(r1 + 0.6, 0.04, 4, 24), 0, H + 1.15, 0, { rx: PI / 2 });
    b.pon(M("vidrio", "#e8f2f4"), G.cil(r1 * 0.75, r1 * 0.75, 2.0, 16), 0, H + 1.25, 0);
    b.pon(M("luz", p.luzColor || "#fff0b8", { emisivo: 3 }), G.esf(0.5, 12, 8), 0, H + 1.25, 0);
    b.pon(roj, G.semi(r1 * 0.85, 16, 6), 0, H + 2.25, 0);
    b.pon(M("hierro", "#2b2b2b"), G.cil(0.05, 0.05, 0.8, 6), 0, H + 3.3, 0);
    puertaF(b, 0, r0 - 0.08, 1.0, 2.0, "#2a3a4a");
    b.luz = { color: p.luzColor || "#fff0b8", intensidad: 300, distancia: 60, pos: [0, H + 1.25, 0] };
  },

  tanque_elevado(b, p, R) {
    const H = p.alto ?? 12, met = M("metal", p.color || "#a8b0b8", { r: 0.5 });
    if (p.tipo === "concreto") {
      const con = M("mate", p.color || "#cfc8ba", { r: 0.9 });
      b.pon(con, G.cil(1.2, 1.5, H, 20), 0, H / 2, 0);
      b.pon(con, G.torno([[1.2, 0], [4.5, 2.2], [4.5, 5.5], [0, 6.2]], 28), 0, H, 0);
      return;
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(met, G.barra([sx * 2.4, 0, sz * 2.4], [sx * 1.6, H, sz * 1.6], 0.12), 0, 0, 0);
    for (const y of [H * 0.33, H * 0.66]) {
      const k = lerp(2.4, 1.6, y / H);
      for (const r of [0, PI / 2, PI, -PI / 2]) b.en(0, 0, 0, { ry: r }, () => b.pon(met, G.caja(2 * k, 0.12, 0.12), 0, y, k));
    }
    b.pon(met, G.torno([[0, 0], [2.0, 0.5], [2.6, 1.2], [2.6, 4.5], [2.2, 5.2], [0, 5.6]], 28), 0, H, 0);
    b.pon(met, G.cil(0.15, 0.15, H, 8), 0, H / 2, 0);
  },

  cartel(b, p, R) {
    const W = p.ancho ?? 6, Hc = p.alto ?? 3, y0 = p.elevado ?? 3, met = M("metal", "#7d848b", { r: 0.5 });
    for (const sx of p.unPoste ? [0] : [-1, 1]) b.pon(met, G.caja(0.25, y0 + Hc / 2, 0.25), sx * W * 0.3, (y0 + Hc / 2) / 2, -0.2);
    b.pon(M("mate", "#e8e6e0", { r: 0.8 }), G.caja(W + 0.2, Hc + 0.2, 0.15), 0, y0 + Hc / 2, 0);
    // afiche abstracto: fondo de color, círculo y franjas (sin texto ni marca)
    b.pon(M("mate", p.color || "#2a6fb0", { r: 0.7 }), G.caja(W, Hc, 0.02), 0, y0 + Hc / 2, 0.08);
    b.pon(M("mate", p.color2 || "#f2c230", { r: 0.7 }), G.cil(Hc * 0.3, Hc * 0.3, 0.02, 28), W * 0.25, y0 + Hc / 2, 0.095, { rx: PI / 2 });
    for (let i = 0; i < 3; i++) b.pon(M("mate", "#f4f4f2", { r: 0.7 }), G.caja(W * (0.4 - i * 0.08), Hc * 0.08, 0.02), -W * 0.2, y0 + Hc * (0.7 - i * 0.18), 0.095);
    b.pon(met, G.caja(W, 0.08, 0.6), 0, y0 - 0.1, 0.3);
    for (let i = 0; i < 3; i++) b.pon(M("luz", "#fff4d6", { emisivo: 0.8 }), G.caja(0.3, 0.1, 0.15), -W / 3 + (i * W) / 3, y0 - 0.02, 0.55);
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("casa", "ciudad", "suelo", [
    ["casa", "casa", L("casita|vivienda|house|home"), "Casa de un piso con techo a dos aguas de tejas, puerta y ventanas.", {}],
    ["casa_chimenea", "casa con chimenea", L("casa de campo|cottage"), "Casa de un piso con techo de tejas y chimenea de ladrillo.", { chimenea: true, color: "#f2e6cc", color2: "#8a3a2a", ancho: 8 }],
    ["casa_dos_pisos", "casa de dos pisos", L("casa grande|two-storey house"), "Casa de dos pisos con techo a dos aguas y cornisa entre pisos.", { pisos: 2, color: "#d8e2ea", color2: "#5a5f66", ancho: 8, marco: "#ffffff" }],
    ["casa_porche", "casa con porche", L("casa con terraza|house with porch"), "Casa de un piso con porche techado y columnas.", { porche: true, color: "#e8d8b8", color2: "#6a4a3a", ancho: 9 }],
    ["casa_cuatro_aguas", "casa de techo a cuatro aguas", L("casa con techo piramidal|hip roof house"), "Casa de un piso con techo a cuatro aguas.", { tipo: "cuatro_aguas", color: "#f0d9b5", color2: "#9a4a32", ancho: 8, fondo: 8 }],
    ["casa_azotea", "casa de azotea", L("casa de techo plano|casa limeña moderna|flat roof house"), "Casa de dos pisos de techo plano con tanque de agua en la azotea.", { tipo: "plano", pisos: 2, color: "#e9c9a0", tanque: true, reja: true }],
    ["casa_tienda", "casa con tienda abajo", L("casa con negocio|casa con toldo"), "Casa de techo plano con toldo sobre la ventana de la tienda del primer piso.", { tipo: "plano", pisos: 2, color: "#b8d0c0", toldo: "#2a6fb0" }],
    ["casa_andina", "casa andina de adobe", L("casa de adobe|casa de barro|casa de la sierra|adobe house"), "Casa de adobe de esquinas redondeadas, techo plano y vigas de madera.", { tipo: "adobe", color: "#b98a5c", ancho: 6, fondo: 5, altoPiso: 2.6, colorPuerta: "#4a6a8a" }],
    ["casa_colonial", "casona colonial", L("casona|casa con balcón|balcón limeño|colonial house"), "Casona de dos pisos con balcón cerrado de madera en la fachada.", { tipo: "colonial", pisos: 2, color: "#e8c25a", color2: "#8a3a2a", ancho: 10, altoPiso: 3.2 }],
    ["cabana", "cabaña de troncos", L("cabaña|casa de madera|log cabin"), "Cabaña de troncos con techo a dos aguas y chimenea de piedra.", { tipo: "cabana", ancho: 6, fondo: 5, altoPiso: 2.6, color2: "#6a4a2a" }],
  ]),
  ...lote("edificio", "ciudad", "suelo", [
    ["edificio_departamentos", "edificio de departamentos", L("edificio|condominio|apartment building|building"), "Edificio de cinco pisos con ventanas y balcones.", {}],
    ["edificio_alto", "edificio alto", L("torre de departamentos|high-rise"), "Edificio alto de diez pisos.", { pisos: 10, ancho: 14, color: "#d8d0c4", color2: "#a8a094" }],
    ["edificio_oficinas", "edificio de oficinas", L("torre de vidrio|oficinas|office tower|skyscraper"), "Edificio de oficinas de muro cortina de vidrio.", { tipo: "oficina", pisos: 12, ancho: 16, fondo: 14, altoPiso: 3.5 }],
    ["escuela", "colegio", L("escuela|colegio|school"), "Colegio de dos pisos con ventanales corridos y entrada techada.", { tipo: "escuela", pisos: 2, ancho: 22, fondo: 9, altoPiso: 3.4, color: "#f0e6c8" }],
    ["hospital", "hospital", L("clínica|posta médica|hospital"), "Hospital blanco con cruz verde de primeros auxilios y entrada techada.", { tipo: "hospital", pisos: 4, ancho: 18, color: "#f2f2f0", color2: "#d8dadc" }],
    ["tienda", "tienda", L("tiendita|negocio|shop|store"), "Tienda de un piso con vitrina, toldo a rayas y letrero sin texto.", { tipo: "tienda", pisos: 1, ancho: 7, fondo: 6, altoPiso: 3.6, color: "#f4efe4" }],
    ["tienda_dos_pisos", "tienda con vivienda", L("local comercial|shop with flat"), "Tienda con toldo y un piso de vivienda encima.", { tipo: "tienda", pisos: 2, ancho: 7, fondo: 7, altoPiso: 3.4, color: "#c8d8e4", toldo: "#2a7a5a", letrero: "#c8201c" }],
    ["bodega", "bodega de barrio", L("bodeguita|minimarket|corner shop"), "Bodega de barrio con cortina metálica enrollable y puerta de vidrio.", { tipo: "bodega", pisos: 1, ancho: 6, fondo: 6, altoPiso: 3.4, color: "#e8d8b8", toldo: "#e2552d", letrero: "#f2c230" }],
    ["panaderia", "panadería", L("panadería|bakery"), "Panadería con vitrina de panes y toldo.", { tipo: "panaderia", pisos: 1, ancho: 7, fondo: 6, altoPiso: 3.6, color: "#f2e2c4", toldo: "#8a4a2a", letrero: "#8a4a2a" }],
    ["capilla", "capilla", L("iglesia|templo|church|chapel"), "Capilla de muros blancos, techo de tejas, campanario con cruz sencilla y puerta de arco.", { tipo: "iglesia", ancho: 8, fondo: 14, pisos: 1, altoPiso: 6 }],
    ["torre_reloj", "torre del reloj", L("reloj de la plaza|clock tower"), "Torre de piedra con un reloj en cada cara y techo en punta.", { tipo: "torre_reloj", ancho: 3.2, pisos: 1, altoPiso: 12 }],
  ]),
  ...lote("puente", "ciudad", "suelo", [
    ["puente_piedra", "puente de piedra", L("puente de arco|stone bridge|bridge"), "Puente de piedra de un arco con pretiles.", { tipo: "arco", largo: 14, ancho: 4 }],
    ["puente_peatonal", "puente peatonal", L("pasarela|footbridge|pedestrian bridge"), "Puente peatonal elevado con escaleras y barandas.", { tipo: "peatonal", largo: 14, ancho: 2.5 }],
    ["puente_colgante", "puente colgante", L("puente de sogas|suspension bridge|rope bridge"), "Puente colgante de tablas con torres de madera y sogas.", { tipo: "colgante", largo: 16, ancho: 1.6 }],
  ]),
  ...lote("pileta", "ciudad", "suelo", [
    ["pileta", "pileta de plaza", L("fuente de agua|pila|fountain"), "Pileta de piedra de dos platos con chorros de agua.", {}],
    ["pileta_simple", "pileta pequeña", L("fuente de jardín|small fountain"), "Pileta redonda de un plato.", { radio: 1.4, pisos: 1 }],
  ]),
  ...lote("poste_luz", "ciudad", "suelo", [
    ["poste_luz", "poste de luz", L("farola|alumbrado público|street lamp|streetlight"), "Poste de alumbrado público con brazo curvo y luminaria encendida.", {}],
    ["poste_doble", "poste de luz doble", L("farola doble|double street lamp"), "Poste de alumbrado con dos brazos, para avenidas.", { tipo: "doble", alto: 8 }],
    ["farol_colonial", "farol colonial", L("farol de plaza|lamppost|farol antiguo"), "Farol de hierro negro de plaza con linterna de vidrio encendida.", { tipo: "colonial" }],
    ["poste_solar", "poste solar", L("farola solar|solar street light"), "Poste de luz con panel solar arriba.", { tipo: "solar", alto: 5.5, luzColor: "#e8f0ff" }],
  ]),
  ...lote("semaforo", "ciudad", "suelo", [
    ["semaforo", "semáforo", L("semáforo en rojo|traffic light"), "Semáforo vehicular de tres luces con la luz roja encendida.", {}],
    ["semaforo_verde", "semáforo en verde", L("luz verde|green light"), "Semáforo vehicular con la luz verde encendida.", { encendida: "verde" }],
    ["semaforo_peatonal", "semáforo peatonal", L("semáforo de peatones|pedestrian light"), "Semáforo peatonal de dos luces cuadradas con el verde encendido.", { tipo: "peatonal" }],
  ]),
  ...lote("mobiliario", "ciudad", "suelo", [
    ["banca_parque", "banca de parque", L("banca|banco de plaza|park bench|bench"), "Banca de parque de listones de madera con patas de hierro fundido.", { tipo: "banca" }],
    ["tacho_basura", "tacho de basura", L("papelera|basurero|trash can|litter bin"), "Tacho de basura de calle sujeto a un poste, con tapa.", { tipo: "tacho" }],
    ["contenedor_basura", "contenedor de basura", L("contenedor|dumpster|bin"), "Contenedor grande de basura con ruedas y tapa.", { tipo: "contenedor" }],
    ["buzon", "buzón", L("buzón de correo|mailbox|postbox"), "Buzón de correo rojo sobre un poste, sin marca.", { tipo: "buzon" }],
    ["hidrante", "grifo contra incendios", L("hidrante|fire hydrant"), "Hidrante amarillo de vereda con tres bocas.", { tipo: "hidrante" }],
    ["paradero", "paradero de bus", L("parada de bus|bus stop"), "Paradero techado con banca, paneles de vidrio y señal azul.", { tipo: "paradero" }],
    ["cabina_telefono", "cabina telefónica", L("teléfono público|phone booth"), "Cabina telefónica de vidrio con teléfono dentro.", { tipo: "cabina" }],
    ["bicicletero", "estacionamiento de bicicletas", L("bicicletero|bike rack"), "Bicicletero de arcos de metal.", { tipo: "bicicletero" }],
    ["bolardo", "bolardo", L("poste bajo|bollard"), "Bolardo de hierro con franja amarilla.", { tipo: "bolardo" }],
    ["macetero_calle", "jardinera de calle", L("macetero|planter|jardinera"), "Jardinera de concreto con plantas y flores.", { tipo: "macetero" }],
    ["kiosco", "kiosco", L("quiosco|caseta de venta|kiosk"), "Kiosco de venta con mostrador, techo a dos aguas y golosinas.", { tipo: "kiosco" }],
    ["puesto_periodicos", "puesto de periódicos", L("kiosco de revistas|newsstand"), "Kiosco con revistas y periódicos de colores colgados, sin texto.", { tipo: "kiosco", periodicos: true, color: "#2a5f9a", color2: "#2a5f9a" }],
    ["asta_bandera", "asta con bandera", L("bandera|mástil|flagpole|flag"), "Asta de metal con una bandera de franjas roja y blanca ondeando.", { tipo: "asta" }],
    ["pedestal", "pedestal de monumento", L("pedestal|plinto|monument base"), "Pedestal escalonado de piedra con placa, sin estatua.", { tipo: "pedestal" }],
    ["reloj_calle", "reloj de calle", L("reloj de plaza|street clock"), "Reloj de dos caras sobre un poste de hierro.", { tipo: "reloj_calle" }],
    ["farol_jardin", "farol de jardín", L("lámpara de jardín|garden light"), "Farol bajo de jardín con globo encendido.", { tipo: "farol_jardin" }],
  ]),
  ...lote("senal", "ciudad", "suelo", [
    ["senal_pare", "señal de pare", L("señal de alto|stop sign|pare"), "Señal octogonal roja de alto con borde blanco, sin letras.", { forma: "octogono" }],
    ["senal_ceda", "señal de ceda el paso", L("ceda el paso|yield sign"), "Señal triangular invertida blanca con borde rojo.", { forma: "triangulo" }],
    ["senal_flecha", "señal de dirección obligatoria", L("flecha|sentido obligatorio|arrow sign"), "Señal circular azul con una flecha blanca.", { forma: "circulo", color: "#1f5fb0", interior: "#1f5fb0", flecha: 0 }],
    ["senal_prohibido", "señal de prohibido", L("prohibido estacionar|no parking|prohibición"), "Señal circular azul con anillo y raya rojos.", { forma: "prohibido", color: "#c8201c", interior: "#1f5fb0" }],
    ["senal_velocidad", "señal de límite", L("señal circular|speed limit sign"), "Señal circular blanca con anillo rojo, sin número.", { forma: "circulo", color: "#c8201c" }],
    ["senal_peatones", "señal de cruce peatonal", L("cruce de peatones|crosswalk sign"), "Señal cuadrada azul con triángulo blanco.", { forma: "cuadrado", color: "#1f5fb0" }],
    ["senal_curva", "señal de curva", L("curva peligrosa|curve sign|warning sign"), "Señal de advertencia amarilla en rombo con una curva negra.", { forma: "rombo", color: "#f2c230" }],
  ]),
  ...lote("obra_vial", "ciudad", "suelo", [
    ["cono", "cono de tránsito", L("cono|cono naranja|traffic cone"), "Cono naranja de tránsito con franjas blancas.", { tipo: "cono" }, "mano"],
    ["barrera_obra", "barrera de obra", L("caballete de obra|road barrier"), "Barrera de obra con tablones a rayas naranjas y blancas.", { tipo: "barrera" }],
    ["valla_peatonal", "valla metálica", L("valla de contención|crowd barrier"), "Valla metálica móvil de barrotes.", { tipo: "valla" }],
    ["tranquera_estacionamiento", "pluma de estacionamiento", L("barrera levadiza|boom barrier"), "Barrera levadiza de franjas rojas y blancas sobre su caja amarilla.", { tipo: "tranquera" }],
  ]),
  ...lote("vallado", "ciudad", "suelo", [
    ["cerco_estacas", "cerco de estacas", L("cerca blanca|picket fence|cerco de madera"), "Tramo de cerco de estacas puntiagudas pintadas de blanco.", { tipo: "estacas" }],
    ["reja_hierro", "reja de hierro", L("rejas|enrejado|iron fence"), "Reja de barrotes de hierro con puntas sobre murete y pilares.", { tipo: "rejas", alto: 1.4 }],
    ["muro_ladrillo", "muro de ladrillo", L("pared de ladrillo|brick wall"), "Tramo de muro de ladrillo rojo con remate.", { tipo: "ladrillo", alto: 1.8 }],
    ["pirca", "muro de piedra", L("pirca|stone wall"), "Muro bajo de piedras apiladas.", { tipo: "piedra", alto: 0.9, largo: 3 }],
    ["porton", "portón de hierro", L("portón|reja de entrada|gate"), "Portón de dos hojas de hierro con arco, entre pilares de piedra.", { tipo: "porton", largo: 3, alto: 1.8 }],
    ["malla_metalica", "cerco de malla", L("malla|alambrado|chain-link fence"), "Cerco de malla metálica con postes.", { tipo: "malla", largo: 5, alto: 1.8 }],
    ["muro_pintado", "muro pintado", L("pared|muro|wall"), "Tramo de muro enlucido y pintado con zócalo.", { tipo: "muro_pintado", largo: 4, alto: 2.2 }],
  ]),
  ...lote("gradas", "ciudad", "suelo", [
    ["gradas", "escalinata", L("gradas|escaleras de piedra|stairs|steps"), "Escalinata de piedra de ocho escalones.", {}],
    ["gradas_baranda", "escalera con baranda", L("escalera exterior|stairs with railing"), "Escalera de concreto con barandas de hierro a ambos lados.", { baranda: true, escalones: 10, ancho: 1.6, mat: "mate", color: "#c8c2b6" }],
  ]),
  ...lote("suelo_urbano", "ciudad", "suelo", [
    ["vereda", "vereda", L("acera|banqueta|sidewalk"), "Tramo de vereda de losetas con sardinel.", {}],
    ["cruce_peatonal", "cruce peatonal", L("paso de cebra|crosswalk|zebra crossing"), "Tramo de pista con franjas blancas de cruce peatonal.", { tipo: "cruce", ancho: 6, largo: 4 }],
    ["tramo_pista", "tramo de pista", L("pista|carretera|calle|road"), "Tramo de pista de asfalto con línea central discontinua.", { tipo: "pista", ancho: 7, largo: 12 }],
    ["adoquinado", "piso de adoquines", L("adoquines|empedrado|cobblestones"), "Tramo de calle de adoquines.", { tipo: "adoquin", ancho: 2.5, largo: 2.5 }],
  ]),
  ...lote("faro", "ciudad", "suelo", [
    ["faro", "faro", L("faro de costa|lighthouse"), "Faro de franjas blancas y rojas con linterna encendida y balcón.", {}],
  ]),
  ...lote("tanque_elevado", "ciudad", "suelo", [
    ["tanque_elevado", "tanque elevado", L("reservorio|torre de agua|water tower"), "Tanque de agua metálico sobre cuatro patas.", {}],
    ["tanque_concreto", "reservorio de concreto", L("tanque de concreto|water tower concrete"), "Reservorio de agua de concreto en forma de copa.", { tipo: "concreto", alto: 14 }],
  ]),
  ...lote("cartel", "ciudad", "suelo", [
    ["panel_publicitario", "panel publicitario", L("cartel|valla publicitaria|billboard"), "Panel grande sobre dos postes con un afiche abstracto sin texto.", {}],
    ["cartel_poste", "letrero en poste", L("letrero|panel en poste|sign board"), "Letrero mediano sobre un solo poste, con afiche de colores.", { ancho: 3, alto: 1.6, elevado: 2.5, unPoste: true, color: "#3f8a3a", color2: "#f4f4f2" }],
  ]),
];
export { FAMILIAS };
