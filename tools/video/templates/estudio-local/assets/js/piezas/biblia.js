/* Piezas: historias bíblicas para videos infantiles (arca, tiendas, tabernáculo, barcas de Galilea,
 * rollos, tablas, cántaros, panes y peces, pesebre, pozo, casas de la época, ropa y utensilios).
 * Respetuosas y de época: sin armas, sin ídolos, sin querubines ni figuras humanas. */
import { G, M, PI, TAU, lote } from "./base.js";
import { hueco, asa } from "./cocina.js";
import { llama, fuego } from "./luces.js";

const MAD = "#7a5332", BARRO = "#b06a40", PIEDRA = "#b9ad98", ORO = "#c9a24a", BRONCE = "#a8743c", LINO = "#efe9dc", CUERO = "#6e4a2e", PAN = "#c98a43";

// Pez estilizado a lo largo de +Z (largo L): cuerpo, cola y ojo
function pez(b, x, y, z, L, o = null) {
  b.en(x, y, z, o, () => {
    b.pon(M("fruta", "#9aa6ad", { r: 0.35 }), G.esf(1, 14, 10), 0, 0, 0, { s: [L * 0.12, L * 0.2, L * 0.42] });
    b.pon(M("fruta", "#7c878e", { r: 0.4 }), G.extru([[0, 0], [L * 0.24, L * 0.14], [L * 0.2, 0], [L * 0.24, -L * 0.14]], 0.004), 0, 0, -L * 0.36, { ry: PI / 2 });
    b.pon(M("fruta", "#7c878e"), G.extru([[0, 0], [L * 0.2, 0], [L * 0.05, L * 0.1]], 0.003), 0, L * 0.17, L * 0.05, { ry: PI / 2 });
    for (const sx of [-1, 1]) b.pon(M("plastico", "#111"), G.esf(L * 0.025, 8, 6), sx * L * 0.08, L * 0.05, L * 0.3);
  });
}
// Pan redondo
const panRedondo = (b, x, y, z, r, o = null) => b.pon(M("comida", PAN), G.esf(r, 16, 10), x, y + r * 0.4, z, o || { s: [1, 0.55, 1] });
// Taza de barro sencilla
const tazaBarro = (b, x, y, z, s = 1) => b.pon(M("barro", "#a8643c"), G.torno(hueco([[0.028 * s, 0], [0.034 * s, 0.01 * s], [0.04 * s, 0.07 * s]], 0.004), 16), x, y, z);
// Paredes de muro con hiladas
function hiladas(b, w, h, z, x0 = 0, paso = 0.32) {
  for (let y = paso; y < h - 0.05; y += paso) b.pon(M("piedra", "#8f8470"), G.caja(w + 0.004, 0.02, 0.01), x0, y, z);
}

const FAMILIAS = {
  bib_arca(b, p, R) {
    const L = 11, W = 3.4, H = 2.4, mad = M("madera", MAD), osc = M("madera", "#4f3520"), techo = M("madera", "#5e3f26");
    b.pon(mad, G.extru([[-L / 2 + 1.3, 0], [L / 2 - 1.3, 0], [L / 2 - 0.5, 0.5], [L / 2, H * 0.85], [L / 2 + 0.2, H], [-L / 2 - 0.2, H], [-L / 2, H * 0.85], [-L / 2 + 0.5, 0.5]], W, 0.04, null, 2), 0, 0, 0, { ry: PI / 2 });
    for (let i = 1; i < 6; i++) for (const sx of [-1, 1]) b.pon(osc, G.caja(0.04, 0.05, L * (0.55 + i * 0.07)), sx * (W / 2 + 0.04), i * (H / 6), 0);
    b.pon(osc, G.caja(W + 0.2, 0.12, L + 0.3, 0.02), 0, H + 0.04, 0);
    const Lc = L * 0.62, Wc = W * 0.8, Hc = 1.6;
    b.pon(mad, G.caja(Wc, Hc, Lc, 0.02), 0, H + Hc / 2, 0);
    for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) b.pon(M("mate", "#1e1710"), G.caja(0.02, 0.32, 0.42), sx * (Wc / 2 + 0.005), H + Hc * 0.68, -Lc / 2 + 0.6 + i * ((Lc - 1.2) / 6));
    b.pon(techo, G.extru([[-Wc / 2 - 0.35, 0], [Wc / 2 + 0.35, 0], [0, 1.1]], Lc + 0.5, 0.03), 0, H + Hc, 0);
    // puerta lateral (+x) y rampa
    if (p.rampa) {
      b.pon(M("mate", "#1a120b"), G.caja(0.03, 1.5, 1.3), W / 2 + 0.05, H * 0.55, 0.8);
      b.pon(osc, G.caja(4.2, 0.1, 1.3), W / 2 + 1.9, H * 0.3, 0.8, { rz: -Math.atan2(H * 0.6, 3.8) });
      for (let i = 0; i < 9; i++) b.pon(mad, G.caja(0.06, 0.05, 1.3), W / 2 + 0.3 + i * 0.42, H * 0.6 - (i + 0.6) * (H * 0.6 / 9.3) + 0.08, 0.8);
    } else b.pon(osc, G.caja(0.06, 1.5, 1.3, 0.01), W / 2 + 0.06, H * 0.55, 0.8);
    b.superficie = { y: H + 0.1, ancho: W, fondo: L };
  },

  bib_tienda(b, p, R) {
    const t = p.tipo || "beduina";
    if (t === "tabernaculo") {
      const L = 12, W = 6, lino = M("tela", LINO), bron = M("metal", BRONCE, { r: 0.4 });
      const postes = [];
      for (let z = -L / 2; z <= L / 2 + 1e-6; z += 1.5) for (const sx of [-1, 1]) postes.push([sx * W / 2, z]);
      for (let x = -W / 2 + 1.5; x < W / 2 - 1e-6; x += 1.5) postes.push([x, -L / 2], [x, L / 2]);
      for (const [x, z] of postes) { b.pon(M("madera", "#8a6440"), G.cil(0.05, 0.05, 1.9, 8), x, 0.95, z); b.pon(bron, G.esf(0.07, 8, 6), x, 1.92, z); }
      for (const sx of [-1, 1]) b.pon(lino, G.caja(0.02, 1.5, L), sx * W / 2, 1.0, 0);
      b.pon(lino, G.caja(W, 1.5, 0.02), 0, 1.0, -L / 2);
      for (const sx of [-1, 1]) b.pon(lino, G.caja(1.0, 1.5, 0.02), sx * (W / 2 - 0.5), 1.0, L / 2);
      ["#2f4f9a", "#5a2f7a", "#a8302a", LINO].forEach((c, i) => b.pon(M("tela", c), G.caja(4.0, 0.38, 0.02), 0, 1.6 - i * 0.38, L / 2 + 0.02));
      // la tienda del santuario y la fuente de bronce
      b.pon(M("madera", ORO), G.caja(2.2, 2.4, 5.4), 0, 1.2, -2.6);
      b.pon(M("tela", "#6d3a2a"), G.caja(2.5, 0.15, 5.8, 0.05), 0, 2.48, -2.6);
      for (const sx of [-1, 1]) b.pon(M("tela", "#6d3a2a"), G.caja(0.06, 1.9, 5.8), sx * 1.24, 1.5, -2.6);
      ["#2f4f9a", "#5a2f7a", "#a8302a"].forEach((c, i) => b.pon(M("tela", c), G.caja(0.66, 2.3, 0.03), (i - 1) * 0.68, 1.15, 0.12));
      b.pon(bron, G.torno([[0, 0], [0.25, 0], [0.12, 0.1], [0.1, 0.6], [0.4, 0.75], [0.45, 0.9], [0, 0.82]], 20), 0, 0, 2.5);
      return;
    }
    const pat = t === "patriarca", W = pat ? 6 : 5, L = pat ? 4 : 3.2, h1 = 1.2, h2 = pat ? 2.3 : 1.9;
    const tela = M("tela", p.color || (pat ? "#7a5a3a" : "#2a2420"), { doble: true }), palo = M("madera", "#6a4a2a");
    const perfil = [[-W / 2, h1], [-W / 4, h2 * 0.92], [0, h2], [W / 4, h2 * 0.92], [W / 2, h1]];
    const pts = perfil.concat(perfil.slice().reverse().map(([x, y]) => [x, y - 0.04]));
    b.pon(tela, G.extru(pts, L, 0, null, 1), 0, 0, 0);
    for (const x of [-W / 4, 0, W / 4]) for (const z of [-L / 3, L / 3]) b.pon(palo, G.cil(0.04, 0.04, x === 0 ? h2 : h2 * 0.92, 6), x, (x === 0 ? h2 : h2 * 0.92) / 2, z);
    // paredes atrás y a los lados; adelante abierto
    b.pon(tela, G.extru([[-W / 2, 0], [W / 2, 0], ...perfil.slice().reverse()], 0.03, 0, null, 1), 0, 0, -L / 2);
    for (const sx of [-1, 1]) b.pon(tela, G.caja(0.03, h1, L), sx * W / 2, h1 / 2, 0);
    if (pat) {
      b.pon(tela, G.extru([[-W / 2, h1], [W / 2, h1], [W / 2, h1 + 0.03], [-W / 2, h1 + 0.03]], 1.4, 0, null, 1), 0, 0.15, L / 2 + 0.6, { rx: -0.12 });
      for (const sx of [-1, 1]) b.pon(palo, G.cil(0.035, 0.035, 1.5, 6), sx * (W / 2 - 0.2), 0.75, L / 2 + 1.2);
      for (let i = 0; i < 4; i++) b.pon(M("tela", i % 2 ? "#d9c7a0" : "#9a3a2a"), G.caja(W * 0.6, 0.004, 0.35), 0, 0.006, -0.5 + i * 0.35);
    } else b.pon(M("tela", "#a8452f"), G.caja(2.2, 0.01, 1.6), 0, 0.005, 0.2);
    for (const sx of [-1, 1]) for (const z of [-L / 3, L / 3]) b.pon(M("tela", "#8a7a5a"), G.barra([sx * W / 2, h1, z], [sx * (W / 2 + 1.0), 0, z], 0.008, 4), 0, 0, 0);
  },

  bib_arca_pacto(b, p, R) {
    const oro = M("oro", ORO), W = 1.15, D = 0.7, H = 0.7;
    b.pon(oro, G.caja(W, H - 0.06, D, 0.01), 0, 0.06 + (H - 0.06) / 2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(oro, G.caja(0.08, 0.06, 0.08), sx * (W / 2 - 0.05), 0.03, sz * (D / 2 - 0.05));
    b.pon(oro, G.caja(W + 0.05, 0.04, D + 0.05, 0.01), 0, H - 0.12, 0);
    b.pon(oro, G.caja(W + 0.06, 0.07, D + 0.06, 0.012), 0, H + 0.035, 0);
    b.pon(oro, G.caja(W * 0.8, 0.012, D * 0.7), 0, 0.3, D / 2 + 0.001);
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) b.pon(oro, G.toro(0.045, 0.012, 6, 14), sx * (W / 2 + 0.01), 0.18, sz * (D / 2 - 0.12), { ry: PI / 2 });
      b.pon(oro, G.cil(0.028, 0.028, 2.3, 10), 0, 0.18, sz * (D / 2 - 0.12), { rz: PI / 2 });
    }
  },

  bib_tinajas(b, p, R) {
    const n = p.n ?? 6, pie = M("piedra", "#cfc6b2");
    const jarra = (x, z, lleno) => {
      b.pon(pie, G.torno(hueco([[0.17, 0], [0.2, 0.05], [0.22, 0.4], [0.2, 0.62], [0.18, 0.66], [0.21, 0.7]], 0.035), 20), x, 0, z);
      for (const sx of [-1, 1]) b.pon(pie, G.caja(0.06, 0.05, 0.07, 0.01), x + sx * 0.23, 0.5, z);
      for (let i = 0; i < 6; i++) b.pon(M("piedra", "#a89f8c"), G.caja(0.008, 0.5, 0.015), x + Math.cos((i / 6) * TAU) * 0.215, 0.3, z + Math.sin((i / 6) * TAU) * 0.215, { ry: -(i / 6) * TAU });
      if (lleno) b.pon(M(lleno === "agua" ? "agua" : "fruta", lleno === "agua" ? "#7fb0c8" : lleno, { r: 0.1 }), G.cil(0.17, 0.17, 0.01, 20), x, 0.64, z);
    };
    if (n === 1) { jarra(0, 0, "agua"); return; }
    for (let i = 0; i < n; i++) jarra((i % 3 - 1) * 0.5, Math.floor(i / 3) * 0.5 - 0.25, i === p.vino ? "#5a0c1a" : "agua");
  },

  bib_odre(b, p, R) {
    const cu = M("cuero", p.color || CUERO);
    if (p.cantimplora) {
      b.pon(cu, G.cil(0.13, 0.13, 0.07, 24), 0, 0.15, 0, { rx: PI / 2, s: [1, 1, 1] });
      b.pon(M("cuero", "#4e321e"), G.toro(0.13, 0.01, 6, 24), 0, 0.15, 0);
      b.pon(M("madera", "#a07a4c"), G.cil(0.018, 0.022, 0.05, 10), 0, 0.3, 0);
      b.pon(M("cuero", "#4e321e"), G.tubo([[-0.12, 0.2, 0], [-0.16, 0.38, 0], [0, 0.48, 0], [0.16, 0.38, 0], [0.12, 0.2, 0]], 0.008, 24, 4), 0, 0, 0);
      b.agarre = { pos: [0, 0.5, 0], eje: [1, 0, 0] };
      return;
    }
    // bolsa de cuero en forma de gota, recostada, con el cuello atado hacia +Z
    b.pon(cu, G.torno([[0, 0], [0.08, 0.02], [0.15, 0.09], [0.17, 0.18], [0.15, 0.27], [0.1, 0.34], [0.05, 0.39], [0.035, 0.44], [0.04, 0.47], [0, 0.48]], 20), 0, 0.15, -0.22, { rx: PI / 2, s: [1, 1, 0.82] });
    b.pon(M("tela", "#d9c79a"), G.toro(0.038, 0.009, 4, 12), 0, 0.15, 0.2);
    b.pon(M("cuero", "#4e321e"), G.toro(0.15, 0.006, 4, 24), 0, 0.15, -0.04, { s: [1, 0.82, 1] });
    if (p.correa) b.pon(M("cuero", "#4e321e"), G.tubo([[0, 0.25, -0.18], [0, 0.42, -0.12], [0, 0.48, 0.02], [0, 0.4, 0.14], [0, 0.2, 0.19]], 0.012, 24, 4), 0, 0, 0);
    b.agarre = { pos: [0, 0.29, 0.3], eje: [0, 0, 1] };
  },

  bib_rollo(b, p, R) {
    const per = M("papel", "#e6d6b0"), mad = M("madera_pulida", "#6e4527"), tinta = M("mate", "#3a2a1c");
    const rollo = (x, y, z, r, h, o) => { b.pon(per, G.cil(r, r, h, 20), x, y, z, o); };
    if (p.tipo === "cerrado") {
      rollo(0, 0.04, 0, 0.04, 0.3, { rz: PI / 2 });
      for (const sx of [-1, 1]) { b.pon(mad, G.cil(0.012, 0.012, 0.06, 8), sx * 0.18, 0.04, 0, { rz: PI / 2 }); b.pon(mad, G.esf(0.02, 10, 8), sx * 0.215, 0.04, 0); }
      b.pon(M("tela", "#a8302a"), G.toro(0.042, 0.006, 4, 20), 0, 0.04, 0, { ry: PI / 2 });
      b.agarre = { pos: [0, 0.04, 0], eje: [1, 0, 0] };
      return;
    }
    // abierto: dos rodillos con la hoja entre ellos
    const W = p.tipo === "tora" ? 0.55 : 0.42, H = p.tipo === "tora" ? 0.42 : 0.3, r = p.tipo === "tora" ? 0.055 : 0.035;
    const hoja = () => {
      b.pon(per, G.caja(W, 0.003, H * 0.98), 0, r * 0.4, 0);
      for (let c = 0; c < 2; c++) for (let i = 0; i < 9; i++) b.pon(tinta, G.caja(W * 0.36, 0.0015, 0.006), (c - 0.5) * W * 0.46, r * 0.4 + 0.002, -H * 0.4 + i * (H * 0.8 / 8));
      for (const sx of [-1, 1]) {
        rollo(sx * (W / 2 + r * 0.8), r, 0, r, H, { rx: PI / 2 });
        if (p.tipo === "tora") {
          for (const sz of [-1, 1]) {
            b.pon(mad, G.cil(0.012, 0.012, 0.1, 8), sx * (W / 2 + r * 0.8), r, sz * (H / 2 + 0.05), { rx: PI / 2 });
            b.pon(mad, G.cil(0.05, 0.05, 0.012, 16), sx * (W / 2 + r * 0.8), r, sz * (H / 2 + 0.004), { rx: PI / 2 });
            b.pon(mad, G.esf(0.02, 10, 8), sx * (W / 2 + r * 0.8), r, sz * (H / 2 + 0.11));
          }
        } else for (const sz of [-1, 1]) b.pon(mad, G.cil(0.009, 0.009, 0.04, 8), sx * (W / 2 + r * 0.8), r, sz * (H / 2 + 0.02), { rx: PI / 2 });
      }
    };
    if (p.tipo === "atril") {
      const m = M("madera", "#7a5332");
      b.pon(m, G.cil(0.2, 0.22, 0.04, 16), 0, 0.02, 0);
      b.pon(m, G.cil(0.03, 0.04, 0.95, 8), 0, 0.5, -0.05);
      b.pon(m, G.caja(0.6, 0.03, 0.42, 0.01), 0, 1.02, 0, { rx: 0.35 });
      b.en(0, 1.04, 0, { rx: 0.35 }, hoja);
      return;
    }
    hoja();
    b.agarre = null;
  },

  bib_tablas(b, p, R) {
    const pie = M("piedra", p.color || "#a9a294"), surco = M("piedra", "#6f685c");
    const tabla = (x, rz) => b.en(x, 0, 0, { rz }, () => {
      const w = 0.3, h = 0.45, e = 0.05, pts = [[-w / 2, 0], [w / 2, 0], [w / 2, h - w / 2]];
      for (let i = 1; i < 10; i++) { const a = (i / 10) * PI; pts.push([Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2]); }
      pts.push([-w / 2, h - w / 2]);
      b.pon(pie, G.extru(pts, e, 0.008, null, 1), 0, 0, 0);
      for (let i = 0; i < 5; i++) b.pon(surco, G.caja(w * 0.62, 0.008, 0.004), 0, 0.06 + i * 0.055, e / 2 + 0.007);
      b.pon(surco, G.caja(0.06, 0.008, 0.004), 0, 0.37, e / 2 + 0.007);
    });
    if (p.una) { tabla(0, 0); b.agarre = { pos: [0, 0.22, 0], eje: [0, 1, 0] }; return; }
    tabla(-0.165, 0.02);
    tabla(0.165, -0.02);
    b.agarre = { pos: [0, 0.22, 0], eje: [0, 1, 0] };
  },

  bib_barca(b, p, R) {
    const L = p.largo ?? 7, W = p.ancho ?? 2.1, D = p.hondo ?? 0.95, mad = M("madera", p.color || "#7a5332", { doble: true }), osc = M("madera", "#4f3520");
    b.pon(mad, G.semi(1, 28, 8), 0, D, 0, { rx: PI, s: [W / 2, D, L / 2] });
    const borde = [];
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; borde.push([Math.cos(a) * W / 2, D, Math.sin(a) * L / 2]); }
    b.pon(osc, G.tubo(borde, 0.045, 56, 6, true), 0, 0, 0);
    for (let i = 1; i < 4; i++) { const k = 0.08 * i; b.pon(osc, G.tubo(borde.map(([x, , z]) => [x * Math.sqrt(1 - k * k * 3), D * (1 - k * 1.6), z * (1 - k * 0.15)]), 0.012, 56, 4, true), 0, 0, 0); }
    for (const sz of [-1, 1]) b.pon(osc, G.cil(0.06, 0.07, 0.6, 8), 0, D + 0.1, sz * (L / 2 - 0.05), { rx: sz * 0.35 });
    const bancos = [-0.25, 0.05, 0.3];
    for (const k of bancos) { const z = k * L, w = W * Math.sqrt(1 - (2 * k) ** 2); b.pon(osc, G.caja(w - 0.08, 0.05, 0.25), 0, D * 0.72, z); }
    if (p.mastil) {
      const zm = L * 0.15, Hm = p.mastil;
      b.pon(osc, G.cil(0.06, 0.08, Hm, 8), 0, D * 0.3 + Hm / 2, zm);
      b.pon(osc, G.cil(0.035, 0.035, 3.6, 8), 0, D * 0.3 + Hm - 0.3, zm + 0.05, { rz: PI / 2 });
      if (p.vela) {
        b.pon(M("tela", "#e8dcc0", { doble: true }), G.extru([[-1.75, 0], [1.75, 0], [1.6, -Hm * 0.62], [-1.6, -Hm * 0.62]], 0.02, 0, null, 1), 0, D * 0.3 + Hm - 0.32, zm + 0.08);
        for (const sx of [-1, 1]) b.pon(M("tela", "#9a8a6a"), G.barra([sx * 1.6, D * 0.3 + Hm * 0.36, zm + 0.08], [sx * W * 0.4, D, zm - 1.2], 0.01, 4), 0, 0, 0);
      } else b.pon(M("tela", "#d9cba8"), G.cil(0.11, 0.09, 3.3, 10), 0, D * 0.3 + Hm - 0.42, zm + 0.08, { rz: PI / 2 });
      b.pon(M("tela", "#9a8a6a"), G.barra([0, D * 0.3 + Hm, zm], [0, D + 0.1, L / 2 - 0.2], 0.01, 4), 0, 0, 0);
      b.pon(M("tela", "#9a8a6a"), G.barra([0, D * 0.3 + Hm, zm], [0, D + 0.1, -L / 2 + 0.2], 0.01, 4), 0, 0, 0);
    }
    if (p.remos) for (const sx of [-1, 1]) {
      b.pon(osc, G.barra([sx * 0.2, D * 0.8, -0.5], [sx * (W / 2 + 1.3), D * 0.35, -0.2], 0.03, 6), 0, 0, 0);
      b.pon(osc, G.caja(0.5, 0.03, 0.16), sx * (W / 2 + 1.25), D * 0.34, -0.2, { ry: sx * 0.15 });
    }
    if (p.red) {
      b.pon(M("tela", "#8c7c5c"), G.bulto(0.6, 9, 0.35, 1, true), 0, D * 0.55, -L * 0.22, { s: [1.1, 0.6, 1.3] });
      for (let i = 0; i < 6; i++) b.pon(M("madera", "#c9a46a"), G.cil(0.04, 0.04, 0.08, 8), (R() - 0.5) * 0.9, D * 0.85, -L * 0.22 + (R() - 0.5) * 1.2, { rz: PI / 2 });
      for (let i = 0; i < 5; i++) pez(b, 0.4 + (R() - 0.5) * 0.3, D * 0.62, L * 0.05 + (R() - 0.5) * 0.4, 0.3, { rz: PI / 2, ry: R() * PI });
    }
    b.superficie = { y: D * 0.75, ancho: W * 0.8, fondo: L * 0.6 };
  },

  bib_red(b, p, R) {
    const hilo = M("tela", "#8c7c5c"), corcho = M("madera", "#c9a46a");
    if (p.tendida) {
      const W = 2.2, H = 1.8, palo = M("madera", "#6a4a2a");
      for (const sx of [-1, 1]) b.pon(palo, G.cil(0.05, 0.06, H, 8), sx * W / 2, H / 2, 0);
      b.pon(palo, G.cil(0.04, 0.04, W + 0.3, 8), 0, H - 0.05, 0, { rz: PI / 2 });
      const top = H - 0.1, bot = 0.25, n = 22;
      for (let i = 0; i <= n; i++) { const x = -W / 2 + 0.1 + ((W - 0.2) * i) / n; b.pon(hilo, G.caja(0.008, top - bot - 0.1 * Math.sin((i / n) * PI), 0.008), x, (top + bot + 0.1 * Math.sin((i / n) * PI)) / 2, 0.02); }
      for (let j = 0; j < 12; j++) { const y = bot + 0.1 + j * ((top - bot - 0.1) / 11); b.pon(hilo, G.caja(W - 0.2, 0.008, 0.008), 0, y, 0.02); }
      for (let i = 0; i < 9; i++) b.pon(corcho, G.cil(0.04, 0.04, 0.08, 8), -W / 2 + 0.2 + i * ((W - 0.4) / 8), top, 0.05, { rx: PI / 2 });
      for (let i = 0; i < 7; i++) b.pon(M("piedra", "#6f6c66"), G.esf(0.035, 8, 6), -W / 2 + 0.25 + i * ((W - 0.5) / 6), bot + 0.08, 0.03);
      return;
    }
    b.pon(M("mimbre", "#7f7052"), G.bulto(0.45, 13, 0.35, 2, true), 0, 0.12, 0, { s: [1.2, 0.55, 1] });
    for (let i = 0; i < 8; i++) { const a = R() * TAU, d = 0.2 + R() * 0.3; b.pon(corcho, G.cil(0.04, 0.04, 0.08, 8), Math.cos(a) * d, 0.12 + R() * 0.12, Math.sin(a) * d * 0.8, { rz: PI / 2, ry: a }); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + R(); b.pon(hilo, G.tubo([[Math.cos(a) * 0.15, 0.25, Math.sin(a) * 0.15], [Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.4], [Math.cos(a) * 0.7, 0.01, Math.sin(a) * 0.6]], 0.012, 12, 4), 0, 0, 0); }
  },

  bib_canasta(b, p, R) {
    const t = p.tipo || "panes_peces", mimbre = M("mimbre", "#b48a55");
    if (t === "moises") {
      const pts = [[0.2, 0], [0.26, 0.05], [0.3, 0.22], [0.31, 0.26]];
      b.pon(mimbre, G.torno(hueco(pts, 0.015), 28), 0, 0, 0, { s: [1, 1, 1.7] });
      b.pon(M("mimbre", "#8a6a40"), G.toro(0.31, 0.02, 6, 28), 0, 0.26, 0, { rx: PI / 2, s: [1, 1.7, 1] });
      b.pon(M("tela", "#e9e1cf"), G.bulto(0.24, 3, 0.15, 1, true), 0, 0.2, -0.05, { s: [1, 0.25, 1.6] });
      b.pon(M("tela", "#8fb0c8"), G.caja(0.44, 0.04, 0.42, 0.02), 0, 0.24, 0.2, { rx: -0.08 });
      b.pon(M("mimbre", "#a07a48"), G.semi(0.3, 20, 8), 0, 0.25, -0.33, { s: [1, 0.9, 0.7], rx: -0.4 });
      return;
    }
    const pts = [[0.16, 0], [0.2, 0.03], [0.25, 0.14], [0.27, 0.17]];
    b.pon(mimbre, G.torno(hueco(pts, 0.012), 28), 0, 0, 0);
    b.pon(M("mimbre", "#8a6a40"), G.toro(0.27, 0.018, 6, 28), 0, 0.17, 0, { rx: PI / 2 });
    if (t === "panes_peces") {
      b.pon(M("tela", "#e8dcc0"), G.caja(0.42, 0.01, 0.42), 0, 0.15, 0, { ry: 0.4 });
      [[-0.09, -0.08], [0.09, -0.09], [0, 0.04], [-0.12, 0.1], [0.12, 0.08]].forEach(([x, z]) => panRedondo(b, x, 0.13, z, 0.075));
      pez(b, -0.05, 0.2, 0.0, 0.26, { rz: PI / 2, ry: 0.5 });
      pez(b, 0.06, 0.21, 0.02, 0.24, { rz: -PI / 2, ry: -0.4 });
      b.agarre = { pos: [0.27, 0.17, 0], eje: [0, 0, 1] };
    } else {
      for (let i = 0; i < 3; i++) {
        const cx = (i - 1) * 0.12, cz = (R() - 0.5) * 0.1;
        for (let k = 0; k < 14; k++) { const a = R() * TAU, h = R(); b.pon(M("fruta", "#4b2a5a"), G.esf(0.018, 8, 6), cx + Math.cos(a) * 0.04 * (1 - h * 0.6), 0.17 + h * 0.06, cz + Math.sin(a) * 0.04 * (1 - h * 0.6)); }
      }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.pon(M("fruta", "#6a4a5a"), G.torno([[0, 0], [0.025, 0.01], [0.03, 0.03], [0.018, 0.05], [0.004, 0.06], [0, 0.06]], 10), Math.cos(a) * 0.17, 0.15, Math.sin(a) * 0.15, { rz: Math.cos(a) * 0.6, rx: -Math.sin(a) * 0.6 }); }
      b.pon(M("hoja", "#4f7a3a"), G.extru([[0, 0], [0.06, 0.05], [0.1, 0.0], [0.06, -0.05]], 0.002), 0.05, 0.25, 0.05, { rx: -PI / 2 + 0.3 });
    }
  },

  bib_pan(b, p, R) {
    const pan = M("comida", p.color || "#dcb27a"), tost = M("comida", "#8a5a2a");
    if (p.hogazas) {
      b.pon(M("tela", "#e8dcc0"), G.caja(0.5, 0.006, 0.4), 0, 0.003, 0, { ry: 0.2 });
      [[-0.12, -0.05, 0.1], [0.12, -0.02, 0.095], [0, 0.11, 0.09]].forEach(([x, z, r]) => {
        panRedondo(b, x, 0.006, z, r);
        for (let i = -1; i <= 1; i++) b.pon(tost, G.caja(r * 1.2, 0.006, 0.01), x, 0.006 + r * 0.95, z + i * r * 0.35, { ry: 0.3 });
      });
      return;
    }
    for (let i = 0; i < 5; i++) {
      b.pon(pan, G.cil(0.13, 0.13, 0.012, 24), (R() - 0.5) * 0.02, 0.006 + i * 0.013, (R() - 0.5) * 0.02, { s: [1, 1, 0.97] });
      for (let k = 0; k < 4; k++) { const a = R() * TAU, d = R() * 0.1; b.pon(tost, G.cil(0.012, 0.012, 0.002, 8), Math.cos(a) * d, 0.0125 + i * 0.013, Math.sin(a) * d); }
    }
  },

  bib_pesebre(b, p, R) {
    const mad = M("madera", "#7a5332"), paja = M("comida", "#d9b45a");
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.pon(mad, G.barra([sx * 0.4, 0.55, sz * 0.05], [sx * 0.45, 0, sz * 0.3], 0.035, 6), 0, 0, 0);
    for (const sz of [-1, 1]) b.pon(mad, G.caja(1.0, 0.3, 0.04, 0.01), 0, 0.6, sz * 0.19, { rx: sz * 0.45 });
    b.pon(mad, G.caja(1.0, 0.04, 0.2), 0, 0.47, 0);
    for (const sx of [-1, 1]) b.pon(mad, G.extru([[-0.32, 0], [0.32, 0], [0.22, 0.3], [-0.22, 0.3]], 0.04), sx * 0.5, 0.46, 0, { ry: PI / 2 });
    b.pon(paja, G.bulto(0.3, 21, 0.4, 2, true), 0, 0.7, 0, { s: [1.6, 0.5, 0.8] });
    for (let i = 0; i < 16; i++) b.pon(paja, G.cil(0.004, 0.004, 0.25, 4), (R() - 0.5) * 0.9, 0.75 + R() * 0.06, (R() - 0.5) * 0.35, { rz: PI / 2 + (R() - 0.5) * 0.8, ry: (R() - 0.5) * 1.2 });
    b.superficie = { y: 0.8, ancho: 0.9, fondo: 0.35 };
  },

  bib_baculo(b, p, R) {
    const mad = M("madera", p.color || "#7a5434"), H = p.alto ?? 1.75;
    if (p.cayado) {
      b.pon(mad, G.tubo([[0, 0, 0], [0.01, H * 0.5, 0], [0, H - 0.1, 0], [0.04, H + 0.02, 0], [0.13, H + 0.06, 0], [0.2, H, 0], [0.19, H - 0.1, 0]], 0.018, 40, 6), 0, 0, 0);
    } else b.pon(mad, G.cil(0.02, 0.016, H, 8), 0, H / 2, 0);
    if (p.pomo) b.pon(mad, G.esf(0.035, 10, 8), 0, H + 0.02, 0);
    if (p.flores) {
      for (let i = 0; i < 9; i++) {
        const y = H * (0.55 + R() * 0.42), a = R() * TAU;
        b.pon(M("hoja", "#5f8f45"), G.esf(0.025, 8, 6), Math.cos(a) * 0.03, y, Math.sin(a) * 0.03, { s: [0.5, 1, 0.2], ry: a });
        if (i % 2) b.pon(M("hoja", "#f6e7ee"), G.esf(0.02, 8, 6), Math.cos(a + 1) * 0.03, y + 0.02, Math.sin(a + 1) * 0.03, { s: [1, 0.6, 1] });
        if (i % 3 === 0) b.pon(M("fruta", "#9fae6a"), G.esf(0.015, 8, 6), Math.cos(a + 2) * 0.03, y - 0.03, Math.sin(a + 2) * 0.03, { s: [0.8, 1.2, 0.8] });
      }
    }
    b.agarre = { pos: [0, H * 0.62, 0], eje: [0, 1, 0] };
  },

  bib_pozo(b, p, R) {
    const pie = M("piedra", PIEDRA), mad = M("madera", "#6a4a2a");
    b.pon(pie, G.torno(hueco([[0.75, 0], [0.75, 0.8]], 0.2), 28), 0, 0, 0);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; b.pon(M("piedra", i % 2 ? "#a69c88" : "#c2b8a4"), G.caja(0.24, 0.12, 0.24), Math.cos(a) * 0.65, 0.84, Math.sin(a) * 0.65, { ry: -a }); }
    b.pon(M("agua", "#2c4a5a"), G.cil(0.54, 0.54, 0.01, 24), 0, 0.5, 0);
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.1, 1.2, 0.1), sx * 0.7, 1.4, 0);
    b.pon(mad, G.cil(0.07, 0.07, 1.5, 12), 0, 1.75, 0, { rz: PI / 2 });
    b.pon(M("tela", "#a8946a"), G.cil(0.085, 0.085, 0.4, 12), 0, 1.75, 0, { rz: PI / 2 });
    b.pon(mad, G.extru([[-0.95, 0], [0.95, 0], [0, 0.45]], 0.9, 0.02), 0, 2.05, 0);
    b.pon(mad, G.tubo([[0.78, 1.75, 0], [0.95, 1.75, 0], [0.95, 1.55, 0]], 0.02, 8, 4), 0, 0, 0);
    b.pon(M("tela", "#a8946a"), G.cil(0.008, 0.008, 0.62, 4), 0, 1.38, 0.08);
    b.pon(M("madera", "#7a5332"), G.torno(hueco([[0.1, 0], [0.13, 0.18]], 0.012), 14), 0, 0.9, 0.08);
    b.pon(M("hierro", "#3a3a3a"), G.toro(0.13, 0.006, 4, 14, PI), 0, 1.08, 0.08);
  },

  bib_molino(b, p, R) {
    const pie = M("piedra", "#8f8a80");
    if (p.grande) {
      b.pon(M("piedra", "#a8a090"), G.torno(hueco([[1.0, 0], [1.05, 0.5]], 0.15), 32), 0, 0, 0);
      b.pon(pie, G.cil(0.15, 0.15, 0.9, 12), 0, 0.85, 0);
      b.pon(pie, G.cil(0.6, 0.6, 0.3, 28), 0, 0.95, 0.3, { rz: PI / 2, ry: PI / 2 });
      b.pon(M("madera", "#6a4a2a"), G.cil(0.06, 0.06, 2.8, 8), 0, 0.95, 0.7, { rx: PI / 2 });
      b.pon(M("fruta", "#5a6a2a"), G.cil(0.88, 0.88, 0.02, 28), 0, 0.42, 0);
      for (let i = 0; i < 20; i++) { const a = R() * TAU, d = 0.3 + R() * 0.5; b.pon(M("fruta", "#2f3a1a"), G.esf(0.03, 8, 6), Math.cos(a) * d, 0.45, Math.sin(a) * d); }
      return;
    }
    b.pon(pie, G.cil(0.24, 0.26, 0.09, 24), 0, 0.045, 0);
    b.pon(M("piedra", "#9e978a"), G.cil(0.2, 0.21, 0.08, 24), 0, 0.13, 0);
    b.pon(M("mate", "#2a2622"), G.cil(0.03, 0.03, 0.002, 12), 0, 0.171, 0);
    b.pon(M("madera", "#6a4a2a"), G.cil(0.018, 0.018, 0.16, 8), 0.14, 0.24, 0);
    b.pon(M("comida", "#ece2cc"), G.torno([[0.26, 0], [0.32, 0], [0.28, 0.02]], 24), 0, 0.0, 0);
  },

  bib_horno(b, p, R) {
    const barro = M("barro", "#b88560");
    b.pon(barro, G.torno([[0, 0], [0.5, 0], [0.48, 0.4], [0.38, 0.72], [0.2, 0.86], [0.12, 0.88], [0, 0.88]], 24), 0, 0, 0);
    b.pon(M("mate", "#1d140e"), G.caja(0.34, 0.3, 0.04, 0.03), 0, 0.2, 0.47, { rx: -0.05 });
    b.pon(M("luz", "#ff5a1a", { emisivo: 1.2 }), G.caja(0.26, 0.06, 0.02), 0, 0.09, 0.48);
    b.pon(M("piedra", "#7a7065"), G.cil(0.14, 0.14, 0.04, 16), 0, 0.9, 0);
    for (let i = 0; i < 3; i++) b.pon(M("comida", "#dcb27a"), G.cil(0.11, 0.11, 0.01, 20), 0.5 + i * 0.02, 0.005 + i * 0.011, 0.25);
    b.luz = { color: "#ff7a2a", intensidad: 1.5, distancia: 3, pos: [0, 0.15, 0.6], llama: true };
  },

  bib_gavillas(b, p, R) {
    const paja = M("comida", "#d9b45a"), espiga = M("comida", "#c99a3a");
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      b.en(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, { rz: -Math.cos(a) * 0.18, rx: Math.sin(a) * 0.18 }, () => {
        for (let i = 0; i < 26; i++) {
          const r = Math.sqrt(R()) * 0.09, t = R() * TAU, x = Math.cos(t) * r, z = Math.sin(t) * r, h = 0.95 + R() * 0.1;
          b.pon(paja, G.cil(0.004, 0.004, h, 4), x * 1.4, h / 2, z * 1.4, { rz: -x * 0.5, rx: z * 0.5 });
          b.pon(espiga, G.cono(0.012, 0.07, 5), x * 1.4 - x * 0.5 * h * 0.5, h + 0.03, z * 1.4 + z * 0.5 * h * 0.5, null);
        }
        b.pon(M("tela", "#9a7a3a"), G.toro(0.11, 0.014, 6, 16), 0, 0.45, 0, { rx: PI / 2 });
      });
    }
  },

  bib_rama(b, p, R) {
    if (p.palma) {
      const verde = M("hoja", "#4f8a3a"), L = 1.6, pts = [];
      for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push([0, k * L, -0.4 * k * k]); }
      b.pon(M("madera", "#8a7a3a"), G.tubo(pts, 0.012, 24, 5), 0, 0, 0);
      for (let i = 3; i < 34; i++) {
        const k = i / 34, y = k * L, z = -0.4 * k * k, l = 0.38 * Math.sin(Math.min(1, k * 1.25) * PI * 0.92) + 0.05;
        for (const sx of [-1, 1]) b.pon(verde, G.caja(l, 0.003, 0.025), sx * l * 0.48, y + l * 0.15, z, { rz: sx * 0.35, ry: sx * 0.15 });
      }
      b.agarre = { pos: [0, 0.12, 0], eje: [0, 1, 0] };
      return;
    }
    const tallo = M("madera", "#6a5a3a"), hoja = M("hoja", "#7a8f6a");
    b.pon(tallo, G.tubo([[0, 0, 0], [0.01, 0.2, 0], [-0.02, 0.4, 0.02], [0.01, 0.55, 0]], 0.006, 16, 5), 0, 0, 0);
    b.pon(tallo, G.tubo([[0, 0.25, 0], [0.08, 0.35, 0], [0.12, 0.42, 0.02]], 0.004, 8, 4), 0, 0, 0);
    for (let i = 0; i < 22; i++) {
      const y = 0.08 + R() * 0.47, sx = i % 2 ? 1 : -1, x = (y > 0.3 && R() < 0.4 ? 0.07 : 0) + sx * 0.03;
      b.pon(hoja, G.esf(0.03, 8, 5), x, y, (R() - 0.5) * 0.03, { s: [1.3, 0.25, 0.4], rz: sx * 0.5, ry: (R() - 0.5) * 0.8 });
    }
    for (let i = 0; i < 5; i++) b.pon(M("fruta", "#3c4a2a"), G.esf(0.01, 8, 6), (R() - 0.5) * 0.08, 0.2 + R() * 0.3, 0.015, { s: [0.8, 1.15, 0.8] });
    b.agarre = { pos: [0, 0.04, 0], eje: [0, 1, 0] };
  },

  bib_ropa(b, p, R) {
    const t = p.tipo, tela = M("tela", p.color || "#c9b48a");
    if (t === "tunica") {
      const mad = M("madera", "#6a4a2a");
      b.pon(mad, G.cil(0.2, 0.22, 0.04, 16), 0, 0.02, 0);
      b.pon(mad, G.cil(0.02, 0.02, 1.55, 8), 0, 0.8, -0.05);
      b.pon(mad, G.cil(0.015, 0.015, 0.6, 8), 0, 1.5, -0.03, { rz: PI / 2 });
      b.pon(tela, G.extru([[-0.25, 0], [0.25, 0], [0.2, 0.82], [0.48, 0.78], [0.5, 0.92], [0.12, 1.0], [-0.12, 1.0], [-0.5, 0.92], [-0.48, 0.78], [-0.2, 0.82]], 0.08, 0.02), 0, 0.5, 0.02);
      b.pon(M("tela", "#7a4a2a"), G.caja(0.46, 0.05, 0.12), 0, 0.92, 0.02);
      return;
    }
    if (t === "manto") {
      for (let i = 0; i < 4; i++) b.pon(tela, G.caja(0.4, 0.035, 0.32, 0.015), 0, 0.02 + i * 0.034, 0, { ry: (R() - 0.5) * 0.06 });
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) b.pon(M("tela", p.color2 || "#2f4f8a"), G.cil(0.004, 0.006, 0.05, 5), sx * 0.2, 0.06, -0.13 + i * 0.052, { rz: PI / 2 });
      b.pon(M("tela", p.color2 || "#2f4f8a"), G.caja(0.402, 0.012, 0.04), 0, 0.12, 0.1);
      return;
    }
    if (t === "sandalias") {
      for (const sx of [-1, 1]) b.en(sx * 0.07, 0, 0, { ry: sx * 0.08 }, () => {
        b.pon(M("cuero", "#8a5a32"), G.extru([[-0.04, -0.12], [0.04, -0.12], [0.048, 0.02], [0.042, 0.1], [0, 0.13], [-0.042, 0.1], [-0.048, 0.02]], 0.015, 0.003), 0, 0.008, 0, { rx: -PI / 2 });
        for (const z of [0.07, -0.02]) b.pon(M("cuero", "#5a3a22"), G.toro(0.045, 0.006, 4, 12, PI), 0, 0.016, z, { ry: PI / 2, s: [1, 0.6, 1] });
        b.pon(M("cuero", "#5a3a22"), G.toro(0.04, 0.006, 4, 12, PI), 0, 0.016, -0.09, { s: [1, 0.9, 1] });
      });
      return;
    }
    if (t === "turbante") {
      b.pon(tela, G.semi(0.1, 20, 8), 0, 0.03, 0, { s: [1, 0.85, 1.1] });
      for (let i = 0; i < 3; i++) b.pon(tela, G.toro(0.1, 0.028, 8, 24), 0, 0.035 + i * 0.03, 0, { rx: PI / 2 + (i % 2 ? 0.18 : -0.12), rz: (i - 1) * 0.12, s: [1, 1.1, 1] });
      b.pon(tela, G.caja(0.12, 0.16, 0.01, 0.005), 0, 0.06, -0.12, { rx: 0.2 });
      return;
    }
    if (t === "cinto") {
      const pts = [];
      for (let i = 0; i <= 30; i++) { const a = (i / 30) * TAU * 1.6; const r = 0.15 - i * 0.002; pts.push([Math.cos(a) * r, 0.012, Math.sin(a) * r]); }
      b.pon(M("cuero", p.color || "#7a4a2a"), G.tubo(pts, 0.012, 60, 4), 0, 0, 0, { s: [1, 0.4, 1] });
      b.pon(M("metal", BRONCE), G.toro(0.022, 0.005, 4, 12), 0.15, 0.012, 0, { rx: PI / 2 });
      return;
    }
    if (t === "zurron") {
      const cu = M("cuero", p.color || "#8a5a32");
      b.pon(cu, G.caja(0.3, 0.26, 0.1, 0.04), 0, 0.13, 0);
      b.pon(M("cuero", "#6a4024"), G.caja(0.31, 0.14, 0.02, 0.01), 0, 0.2, 0.055, { rx: 0.1 });
      b.pon(M("cuero", "#6a4024"), G.toro(0.36, 0.01, 4, 32, PI), 0, 0.22, 0, { s: [0.45, 1, 1] });
      b.agarre = { pos: [0, 0.58, 0], eje: [1, 0, 0] };
      return;
    }
    if (t === "bolsa") {
      b.pon(M("cuero", p.color || "#7a4e2c"), G.torno([[0, 0], [0.04, 0.005], [0.065, 0.04], [0.06, 0.08], [0.03, 0.11], [0.022, 0.12], [0.035, 0.15], [0, 0.145]], 18), 0, 0, 0);
      b.pon(M("tela", "#c9a46a"), G.toro(0.024, 0.005, 4, 12), 0, 0.115, 0, { rx: PI / 2 });
      for (let i = 0; i < 3; i++) b.pon(M("metal", i ? "#c9ccd0" : ORO, { r: 0.3 }), G.cil(0.012, 0.012, 0.0025, 14), 0.07 + i * 0.02, 0.0013 + i * 0.0025, 0.03);
      b.agarre = { pos: [0, 0.13, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "monedas") {
      const cols = [ORO, "#c9ccd0", "#b07a4a"];
      for (let i = 0; i < 9; i++) b.pon(M("metal", cols[i % 3], { r: 0.3 }), G.cil(0.012, 0.012, 0.0025, 14), (R() - 0.5) * 0.12, 0.0013 + (i > 5 ? 0.0025 * (i - 5) : 0), (R() - 0.5) * 0.1, i > 5 ? null : { rx: (R() - 0.5) * 0.1 });
      return;
    }
    if (t === "corona") {
      const oro = M("oro", ORO);
      b.pon(oro, G.torno([[0.09, 0], [0.095, 0.0], [0.095, 0.05], [0.088, 0.05], [0.088, 0.004]], 32), 0, 0, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        b.pon(oro, G.cono(0.018, 0.05, 6), Math.cos(a) * 0.092, 0.073, Math.sin(a) * 0.092);
        b.pon(oro, G.esf(0.008, 8, 6), Math.cos(a) * 0.092, 0.1, Math.sin(a) * 0.092);
        b.pon(M("fruta", i % 2 ? "#a8202a" : "#2a4aa8", { r: 0.1 }), G.esf(0.009, 8, 6), Math.cos(a + PI / 8) * 0.096, 0.025, Math.sin(a + PI / 8) * 0.096);
      }
    }
  },

  bib_escritura(b, p, R) {
    if (p.tipo === "tintero") {
      b.pon(M("ceramica", "#2a2a30"), G.torno([[0, 0], [0.035, 0], [0.04, 0.03], [0.03, 0.05], [0.016, 0.055], [0.018, 0.062], [0, 0.06]], 18), 0, 0, 0);
      b.pon(M("madera", "#c9b07a"), G.cil(0.004, 0.003, 0.22, 6), 0.02, 0.12, 0, { rz: -0.35 });
      b.pon(M("papel", "#e6d6b0"), G.caja(0.24, 0.002, 0.18), -0.17, 0.001, 0.02, { ry: 0.2 });
      for (let i = 0; i < 7; i++) b.pon(M("mate", "#3a2a1c"), G.caja(0.16, 0.0015, 0.005), -0.17, 0.0025, -0.05 + i * 0.022, { ry: 0.2 });
      return;
    }
    const mad = M("madera", "#8a6440"), cera = M("cera", "#3a2e22");
    for (const sx of [-1, 1]) {
      b.pon(mad, G.caja(0.14, 0.014, 0.2, 0.003), sx * 0.072, 0.007, 0);
      b.pon(cera, G.caja(0.11, 0.004, 0.17), sx * 0.072, 0.014, 0);
      for (let i = 0; i < 5; i++) b.pon(M("cera", "#c9b48a"), G.caja(0.07, 0.001, 0.003), sx * 0.072, 0.0165, -0.06 + i * 0.03);
    }
    b.pon(M("metal", BRONCE), G.cil(0.003, 0.002, 0.14, 6), 0.08, 0.02, 0.13, { rz: PI / 2, ry: 0.3 });
  },

  bib_telar(b, p, R) {
    const mad = M("madera", "#7a5a3a");
    if (p.rueca) {
      b.pon(mad, G.cil(0.012, 0.015, 0.9, 8), 0, 0.45, 0);
      b.pon(M("tela", "#efe9dc"), G.bulto(0.09, 31, 0.3, 1), 0, 0.85, 0, { s: [1, 1.6, 1] });
      b.pon(M("tela", "#e6dfcf"), G.cil(0.002, 0.002, 0.3, 4), 0.06, 0.62, 0, { rz: 0.15 });
      b.pon(mad, G.cil(0.005, 0.005, 0.22, 6), 0.1, 0.38, 0);
      b.pon(mad, G.cil(0.03, 0.03, 0.012, 14), 0.1, 0.3, 0);
      b.pon(M("tela", "#efe9dc"), G.esf(0.022, 10, 8), 0.1, 0.42, 0, { s: [1, 1.5, 1] });
      b.agarre = { pos: [0, 0.4, 0], eje: [0, 1, 0] };
      return;
    }
    const W = 1.3, H = 1.9;
    for (const sx of [-1, 1]) b.pon(mad, G.cil(0.045, 0.05, H, 8), sx * W / 2, H / 2, 0, { rx: -0.12 });
    b.en(0, 0, 0, { rx: -0.12 }, () => {
      b.pon(mad, G.cil(0.04, 0.04, W + 0.2, 8), 0, H - 0.1, 0, { rz: PI / 2 });
      b.pon(mad, G.cil(0.025, 0.025, W, 8), 0, H * 0.55, 0.04, { rz: PI / 2 });
      const tejido = M("tela", "#a8452f");
      b.pon(tejido, G.caja(W - 0.15, 0.5, 0.012), 0, H - 0.38, 0);
      for (let i = 0; i < 4; i++) b.pon(M("tela", i % 2 ? "#e9dcc0" : "#2f4f8a"), G.caja(W - 0.15, 0.04, 0.014), 0, H - 0.2 - i * 0.12, 0);
      for (let i = 0; i < 24; i++) {
        const x = -W / 2 + 0.1 + (i * (W - 0.2)) / 23;
        b.pon(M("tela", "#efe6d0"), G.caja(0.004, H * 0.7, 0.004), x, H * 0.34 + 0.08, 0.01);
        if (i % 2 === 0) b.pon(M("barro", "#9c5a36"), G.torno([[0, 0], [0.03, 0.01], [0.035, 0.05], [0.015, 0.07], [0, 0.07]], 10), x, 0.22, 0.01);
      }
    });
  },

  bib_edificio(b, p, R) {
    const t = p.tipo;
    if (t === "adobe") {
      const W = 5, D = 4, H = 3, ad = M("barro", p.color || "#c9a57a"), mad = M("madera", "#6a4a2a");
      b.pon(ad, G.caja(W, H, D, 0.06), 0, H / 2, 0);
      for (const [w, d, x, z] of [[W, 0.2, 0, D / 2 - 0.1], [W, 0.2, 0, -D / 2 + 0.1], [0.2, D, W / 2 - 0.1, 0], [0.2, D, -W / 2 + 0.1, 0]]) b.pon(ad, G.caja(w, 0.4, d, 0.03), x, H + 0.2, z);
      for (let i = 0; i < 6; i++) b.pon(mad, G.cil(0.07, 0.07, 0.4, 8), -W / 2 + 0.5 + i * 0.8, H - 0.15, D / 2 + 0.1, { rx: PI / 2 });
      b.pon(mad, G.caja(1.0, 1.9, 0.08), -0.9, 0.95, D / 2 + 0.01);
      b.pon(M("mate", "#2a1d12"), G.caja(0.5, 0.5, 0.06), 1.0, 1.9, D / 2 + 0.01);
      b.pon(mad, G.caja(0.6, 0.06, 0.1), 1.0, 1.62, D / 2 + 0.04);
      const n = 10, hs = H / n;
      for (let i = 0; i < n; i++) b.pon(ad, G.caja(0.8, hs * (i + 1), 0.36, 0.02), W / 2 + 0.4, (hs * (i + 1)) / 2, D / 2 - 0.2 - i * 0.36);
      b.superficie = { y: H, ancho: W - 0.4, fondo: D - 0.4 };
      return;
    }
    if (t === "piedra") {
      const W = 4.5, D = 4, H = 3.2, pie = M("piedra", p.color || "#d8ccb2");
      b.pon(pie, G.caja(W, H, D, 0.04), 0, H / 2, 0);
      hiladas(b, W, H, D / 2 + 0.003);
      b.pon(pie, G.caja(W + 0.1, 0.25, D + 0.1, 0.03), 0, H + 0.12, 0);
      b.pon(pie, G.semi(1.1, 24, 8), 0.6, H + 0.25, -0.3);
      const arco = [[-0.55, 0], [0.55, 0], [0.55, 1.6]];
      for (let i = 1; i < 10; i++) { const a = (i / 10) * PI; arco.push([Math.cos(a) * 0.55, 1.6 + Math.sin(a) * 0.55]); }
      arco.push([-0.55, 1.6]);
      b.pon(M("madera", "#5a3a22"), G.extru(arco, 0.06), -0.8, 0, D / 2 + 0.01);
      for (const x of [0.9, 1.7]) b.pon(M("mate", "#2a2218"), G.extru(arco.map(([a, c]) => [a * 0.35, c * 0.3]), 0.06), x, 1.6, D / 2 + 0.01);
      return;
    }
    if (t === "puerta") {
      const pie = M("piedra", p.color || "#cbbd9e"), W = 4.4, H = 6, Dd = 3;
      const hueco = [[-1.2, 0], [1.2, 0], [1.2, 3.2]];
      for (let i = 1; i < 12; i++) { const a = (i / 12) * PI; hueco.push([Math.cos(a) * 1.2, 3.2 + Math.sin(a) * 1.2]); }
      hueco.push([-1.2, 3.2]);
      b.pon(pie, G.extru([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]], Dd, 0, [hueco.map(([x, y]) => [x, y + 0.001])], 6), 0, 0, 0);
      for (const sx of [-1, 1]) {
        b.pon(pie, G.caja(2.6, 7.5, 3.6, 0.05), sx * (W / 2 + 1.3), 3.75, 0);
        for (let i = 0; i < 4; i++) b.pon(pie, G.caja(0.5, 0.5, 0.5), sx * (W / 2 + 0.4 + i * 0.6), 7.75, 1.55);
        b.pon(M("madera", "#5a3a22"), G.caja(1.2, 3.6, 0.12), sx * 1.75, 1.8, Dd / 2 + 0.55, { ry: sx * 1.2 });
      }
      for (let i = 0; i < 6; i++) b.pon(pie, G.caja(0.45, 0.45, 0.45), -W / 2 + 0.4 + i * 0.72, H + 0.22, Dd / 2 - 0.25);
      hiladas(b, W, H, Dd / 2 + 0.003);
      return;
    }
    if (t === "muro") {
      const pie = M("piedra", p.color || "#c2b59a"), L = 6, H = 3, E = 0.9;
      b.pon(pie, G.caja(L, H, E, 0.03), 0, H / 2, 0);
      for (let i = 0; i < 8; i++) b.pon(pie, G.caja(0.45, 0.45, E, 0.02), -L / 2 + 0.3 + i * 0.77, H + 0.22, 0);
      for (const sz of [-1, 1]) {
        hiladas(b, L, H, sz * (E / 2 + 0.003));
        for (let f = 0; f < 9; f++) for (let i = 0; i < 6; i++) b.pon(M("piedra", "#8f8470"), G.caja(0.01, 0.3, 0.01), -L / 2 + 0.5 + i * 1.0 + (f % 2) * 0.5, 0.16 + f * 0.32, sz * (E / 2 + 0.003));
      }
      return;
    }
    if (t === "establo") {
      const mad = M("madera", "#6e4a2c"), paja = M("mimbre", "#b8955a");
      for (const sx of [-1, 1]) for (const z of [-1.2, 1.2]) b.pon(mad, G.cil(0.08, 0.09, z < 0 ? 2.5 : 2.1, 8), sx * 1.8, (z < 0 ? 2.5 : 2.1) / 2, z);
      for (let i = 0; i < 14; i++) b.pon(M("madera", i % 2 ? "#6e4a2c" : "#5e3e24"), G.caja(0.24, 2.4, 0.05), -1.6 + i * 0.25, 1.2, -1.25);
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.pon(mad, G.caja(0.05, 0.18, 2.4), sx * 1.82, 0.3 + i * 0.25, 0);
      b.pon(paja, G.caja(4.2, 0.18, 3.2, 0.05), 0, 2.4, 0, { rx: 0.14 });
      for (let i = 0; i < 20; i++) b.pon(M("comida", "#c9a85a"), G.cil(0.01, 0.01, 0.3, 4), -2 + i * 0.21, 2.12, 1.57, { rx: 0.2 });
      b.pon(M("comida", "#d9b45a"), G.bulto(1.0, 41, 0.3, 1, true), 0, 0, -0.2, { s: [1.7, 0.12, 1.0] });
      b.en(0.8, 0, -0.4, null, () => FAMILIAS.bib_pesebre(b, {}, R));
      return;
    }
    if (t === "sepulcro") {
      const roca = M("piedra", "#b3a68e");
      b.pon(roca, G.caja(4, 2.8, 2.2, 0.3), 0, 1.4, 0);
      for (let i = 0; i < 6; i++) b.pon(M("piedra", i % 2 ? "#a69a82" : "#b8ac94"), G.bulto(1.0 + R() * 0.4, i + 50, 0.3, 1), -2 + i * 0.8, 2.6 + R() * 0.3, -0.2 + (R() - 0.5) * 0.6, { s: [1, 0.7, 1] });
      for (const sx of [-1, 1]) b.pon(roca, G.bulto(1.0, 60 + sx, 0.3, 1), sx * 2.1, 1.0, 0, { s: [0.6, 1.1, 1] });
      b.pon(M("mate", "#1c1712"), G.caja(0.9, 1.3, 0.06, 0.05), -0.4, 0.65, 1.1);
      b.pon(M("piedra", "#9a8e78"), G.caja(1.2, 0.2, 0.15), -0.4, 1.38, 1.12);
      b.pon(M("piedra", "#a89c84"), G.cil(0.9, 0.9, 0.3, 28), 1.25, 0.9, 1.3, { rx: PI / 2 });
      b.pon(M("piedra", "#8f846e"), G.caja(3.6, 0.08, 0.35), 0.3, 0.04, 1.3);
      for (let i = 0; i < 5; i++) b.pon(M("hoja", "#3f6a2f", { r: 0.8 }), G.bulto(0.22, 70 + i, 0.45, 1), -1.8 + i * 0.9, 0.08, 1.6 + R() * 0.3, { s: [1.1, 0.5, 1] });
    }
  },

  bib_mesa_cena(b, p, R) {
    const mad = M("madera", "#7a5332"), W = 3.2, D = 0.85, H = 0.45;
    b.pon(mad, G.caja(W, 0.06, D, 0.01), 0, H - 0.03, 0);
    for (const sx of [-1, 1]) b.pon(mad, G.caja(0.12, H - 0.06, D - 0.1), sx * (W / 2 - 0.2), (H - 0.06) / 2, 0);
    b.pon(M("tela", LINO), G.caja(W - 0.3, 0.004, 0.4), 0, H + 0.002, 0);
    for (let i = 0; i < 6; i++) b.pon(M("tela", i % 2 ? "#a8452f" : "#2f4f8a"), G.caja(0.5, 0.12, 0.5, 0.05), -W / 2 + 0.4 + i * 0.48, 0.06, -D / 2 - 0.4);
    for (let i = 0; i < 4; i++) panRedondo(b, -1.1 + i * 0.75, H + 0.004, 0.05, 0.07);
    for (let i = 0; i < 6; i++) tazaBarro(b, -1.3 + i * 0.52, H + 0.004, -0.22);
    b.pon(M("barro", BARRO), G.torno(hueco([[0.06, 0], [0.09, 0.08], [0.08, 0.16], [0.04, 0.22], [0.045, 0.25]], 0.006), 18), 0.1, H + 0.004, 0.25);
    asa(b, M("barro", BARRO), 0.17, H + 0.1, H + 0.22, 0.05, 0.008, 0.25);
    for (const x of [-0.6, 0.9]) {
      b.pon(M("barro", "#a8643c"), G.torno(hueco([[0.08, 0], [0.14, 0.02], [0.15, 0.03]], 0.005), 20), x, H + 0.004, 0.22);
      b.pon(M("comida", "#dcb27a"), G.cil(0.1, 0.1, 0.008, 18), x, H + 0.02, 0.22);
    }
    b.superficie = { y: H, ancho: W, fondo: D };
  },

  bib_jarra_palangana(b, p, R) {
    const cobre = M("metal", "#b5713f", { r: 0.35 });
    b.pon(cobre, G.torno(hueco([[0.12, 0], [0.2, 0.05], [0.26, 0.12], [0.28, 0.13]], 0.005), 32), 0, 0, 0);
    b.pon(M("agua", "#8fb8c8"), G.cil(0.22, 0.22, 0.004, 28), 0, 0.08, 0);
    b.pon(cobre, G.torno(hueco([[0.05, 0], [0.08, 0.06], [0.085, 0.14], [0.05, 0.22], [0.04, 0.27], [0.055, 0.3]], 0.004), 20), 0.42, 0, 0);
    asa(b, cobre, 0.49, 0.1, 0.27, 0.06, 0.008);
    b.pon(cobre, G.cono(0.02, 0.06, 8), 0.36, 0.3, 0, { rz: PI / 2.6 });
    b.pon(M("tela", LINO), G.caja(0.3, 0.004, 0.5, 0.002), -0.32, 0.002, 0.05, { ry: 0.3 });
    b.pon(M("tela", LINO), G.caja(0.06, 0.12, 0.3, 0.02), -0.26, 0.07, 0.08, { ry: 0.3, rz: -0.6 });
  },

  bib_estrella(b, p, R) {
    const oro = M("luz", "#ffd24a", { emisivo: 1.6 }), H = p.alto ?? 2.4;
    b.pon(M("madera", "#5a3a22"), G.cil(0.03, 0.04, H, 8), 0, H / 2, 0);
    b.pon(M("madera", "#5a3a22"), G.cil(0.25, 0.28, 0.05, 16), 0, 0.025, 0);
    const pts = [];
    for (let i = 0; i < 16; i++) { const a = PI / 2 + (i / 16) * TAU, r = i % 2 ? 0.1 : i % 4 === 0 ? 0.38 : 0.24; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    b.pon(oro, G.extru(pts, 0.05, 0.02, null, 1), 0, H + 0.3, 0);
    b.pon(M("luz", "#fff0b0", { emisivo: 2 }), G.esf(0.07, 12, 8), 0, H + 0.3, 0.04);
    b.luz = { color: "#ffd98a", intensidad: 4, distancia: 7, pos: [0, H + 0.3, 0.2], llama: false };
  },

  bib_cruz(b, p, R) {
    const mad = M("madera", "#6e4a2c");
    b.pon(mad, G.caja(0.18, 2.6, 0.15, 0.02), 0, 1.3, 0);
    b.pon(mad, G.caja(1.4, 0.16, 0.15, 0.02), 0, 1.95, 0.002);
    b.pon(M("piedra", "#a89c84"), G.bulto(0.35, 90, 0.3, 1, true), 0, 0.05, 0, { s: [1.2, 0.5, 1.1] });
  },

  bib_trono(b, p, R) {
    const mad = M("madera_pulida", "#6e4527"), oro = M("oro", ORO), coj = M("tela", "#5a2a6a");
    b.pon(mad, G.caja(1.1, 0.15, 0.7, 0.02), 0, 0.075, 0.1);
    b.pon(mad, G.caja(0.8, 0.45, 0.6, 0.02), 0, 0.375, 0);
    b.pon(coj, G.caja(0.7, 0.08, 0.55, 0.03), 0, 0.64, 0.02);
    const resp = [[-0.4, 0], [0.4, 0], [0.4, 0.9]];
    for (let i = 1; i < 10; i++) { const a = (i / 10) * PI; resp.push([Math.cos(a) * 0.4, 0.9 + Math.sin(a) * 0.25]); }
    resp.push([-0.4, 0.9]);
    b.pon(mad, G.extru(resp, 0.08, 0.02), 0, 0.6, -0.28);
    b.pon(coj, G.caja(0.6, 0.7, 0.04, 0.02), 0, 1.05, -0.22);
    for (const sx of [-1, 1]) {
      b.pon(mad, G.caja(0.1, 0.35, 0.55, 0.02), sx * 0.45, 0.78, 0.02);
      b.pon(oro, G.esf(0.05, 12, 8), sx * 0.45, 0.98, 0.28);
      b.pon(oro, G.esf(0.05, 12, 8), sx * 0.38, 1.78, -0.28);
    }
    b.pon(oro, G.caja(0.82, 0.03, 0.62), 0, 0.6, 0);
    b.pon(oro, G.esf(0.06, 12, 8), 0, 1.78, -0.28);
  },

  bib_barco_util(b, p, R) {
    const t = p.tipo;
    if (t === "ancla") {
      const pie = M("piedra", "#7d7870");
      b.pon(pie, G.extru([[-0.22, 0], [0.22, 0], [0.16, 0.42], [0.1, 0.5], [-0.1, 0.5], [-0.16, 0.42]], 0.14, 0.02, [[[-0.045, 0.34], [0.045, 0.34], [0.045, 0.43], [-0.045, 0.43]]]), 0, 0, 0);
      b.pon(M("tela", "#a8946a"), G.tubo([[0, 0.38, 0.09], [0, 0.48, 0.12], [0.1, 0.5, 0.2], [0.35, 0.02, 0.4], [0.6, 0.02, 0.2]], 0.015, 24, 5), 0, 0, 0);
      return;
    }
    if (t === "cuerda") {
      const c = M("tela", "#b8a06a");
      for (let i = 0; i < 5; i++) b.pon(c, G.toro(0.2 - i * 0.012, 0.02, 6, 28), (R() - 0.5) * 0.02, 0.02 + i * 0.035, (R() - 0.5) * 0.02, { rx: PI / 2 + (R() - 0.5) * 0.1 });
      b.pon(c, G.tubo([[0.19, 0.18, 0], [0.3, 0.12, 0.1], [0.42, 0.02, 0.25], [0.6, 0.02, 0.3]], 0.02, 16, 6), 0, 0, 0);
      b.agarre = { pos: [0, 0.18, 0.2], eje: [1, 0, 0] };
      return;
    }
    if (t === "remo") {
      const m = M("madera", "#8a6440");
      b.pon(m, G.cil(0.025, 0.025, 2.4, 8), 0, 0.03, 0, { rz: PI / 2 });
      b.pon(m, G.caja(0.6, 0.02, 0.16, 0.008), 1.35, 0.03, 0);
      b.pon(m, G.cil(0.03, 0.03, 0.15, 8), -1.2, 0.03, 0, { rz: PI / 2 });
      b.agarre = { pos: [-0.9, 0.03, 0], eje: [1, 0, 0] };
    }
  },

  // Vasijas de la época: jarrita de aceite, tinaja de almacenar con cuatro asas, olla sobre tres piedras al fuego
  bib_vasija(b, p, R) {
    const t = p.tipo, barro = M("barro", p.color || BARRO);
    if (t === "jarrita") {
      const pts = [[0.02, 0], [0.04, 0.02], [0.045, 0.05], [0.03, 0.09], [0.012, 0.12], [0.012, 0.15], [0.02, 0.16]];
      b.pon(barro, G.torno(hueco(pts, 0.004), 18), 0, 0, 0);
      asa(b, barro, 0.025, 0.07, 0.14, 0.035, 0.006);
      b.agarre = { pos: [0.05, 0.1, 0], eje: [0, 1, 0] };
      return;
    }
    if (t === "almacen") {
      const pts = [[0.08, 0], [0.18, 0.05], [0.25, 0.25], [0.24, 0.48], [0.16, 0.6], [0.1, 0.64], [0.1, 0.7], [0.12, 0.72]];
      b.pon(barro, G.torno(hueco(pts, 0.012), 24), 0, 0, 0);
      for (let i = 0; i < 4; i++) asa(b, barro, 0.2, 0.5, 0.6, 0.05, 0.012, 0, (i / 4) * TAU);
      b.pon(M("barro", "#8a4a2a"), G.toro(0.25, 0.006, 4, 28), 0, 0.3, 0, { rx: PI / 2 });
      return;
    }
    // olla al fuego sobre tres piedras
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(M("piedra", "#77736c"), G.bulto(0.09, i + 7, 0.3, 1), Math.cos(a) * 0.18, 0.08, Math.sin(a) * 0.18, { s: [1, 1.1, 1] }); }
    for (let i = 0; i < 3; i++) b.en(0, 0, 0, { ry: (i / 3) * TAU + 1 }, () => b.pon(M("madera", "#5a3a22"), G.cil(0.025, 0.03, 0.4, 6), 0, 0.03, 0.18, { rx: PI / 2 - 0.15 }));
    fuego(b, R, 0, 0.02, 0, 0.13, 0.05, 4);
    b.pon(M("barro", "#4a3428"), G.torno(hueco([[0.06, 0], [0.16, 0.06], [0.18, 0.14], [0.14, 0.22], [0.15, 0.24]], 0.008), 22), 0, 0.17, 0);
    b.pon(M("comida", "#9a6a2a"), G.cil(0.13, 0.13, 0.01, 18), 0, 0.37, 0);
    b.luz = { color: "#ff9a3c", intensidad: 3, distancia: 5, pos: [0, 0.15, 0], llama: true };
  },

  bib_balanza(b, p, R) {
    const br = M("metal", BRONCE, { r: 0.35 }), mad = M("madera", "#6a4a2a");
    b.pon(mad, G.caja(0.3, 0.04, 0.16, 0.01), 0, 0.02, 0);
    b.pon(br, G.cil(0.01, 0.012, 0.48, 8), 0, 0.28, 0);
    b.pon(br, G.caja(0.52, 0.012, 0.012), 0, 0.52, 0);
    b.pon(br, G.cono(0.02, 0.04, 6), 0, 0.555, 0);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(br, G.barra([sx * 0.26, 0.52, 0], [sx * 0.26 + Math.cos(a) * 0.07, 0.24, Math.sin(a) * 0.07], 0.0015, 3), 0, 0, 0); }
      b.pon(br, G.torno(hueco([[0.03, 0], [0.07, 0.02], [0.08, 0.025]], 0.003), 20), sx * 0.26, 0.22, 0);
    }
  },

  bib_yugo(b, p, R) {
    const mad = M("madera", "#7a5332");
    b.pon(mad, G.caja(1.6, 0.1, 0.12, 0.03), 0, 0.42, 0);
    for (const sx of [-1, 1]) {
      b.pon(mad, G.toro(0.16, 0.022, 6, 16, PI), sx * 0.45, 0.42, 0, { rz: PI });
      b.pon(mad, G.semi(0.09, 12, 6), sx * 0.45, 0.47, 0, { s: [1.5, 0.6, 0.8] });
    }
    b.pon(M("hierro", "#3a3a3a"), G.toro(0.05, 0.01, 6, 14), 0, 0.53, 0);
  },

  bib_lampara_pie(b, p, R) {
    const mad = M("madera", "#6a4a2a"), barro = M("barro", BARRO), H = 1.25;
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(mad, G.barra([0, 0.3, 0], [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25], 0.02, 6), 0, 0, 0); }
    b.pon(mad, G.cil(0.025, 0.03, H - 0.1, 8), 0, (H - 0.1) / 2 + 0.05, 0);
    b.pon(mad, G.cil(0.09, 0.07, 0.03, 16), 0, H, 0);
    b.pon(barro, G.torno([[0, 0], [0.022, 0], [0.04, 0.012], [0.046, 0.026], [0.043, 0.03], [0.036, 0.022], [0, 0.016]], 24), 0, H + 0.015, 0);
    b.pon(barro, G.cono(0.02, 0.06, 12), 0.05, H + 0.037, 0, { rz: -PI / 2, s: [1, 1, 0.55] });
    llama(b, 0.075, H + 0.042, 0, 0.04, 0.01);
    b.luz = { color: "#ffb35c", intensidad: 1.5, distancia: 5, pos: [0.075, H + 0.08, 0], llama: true };
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("bib_arca", "biblia", "suelo", [
    ["arca_noe", "arca de Noé", L("arca|el arca|barco de Noé|noah's ark|ark"), "Gran barca de madera con casa en la cubierta, ventanas y la puerta abierta con rampa.", { rampa: true }],
    ["arca_flotando", "arca de Noé flotando", L("arca en el agua|arca cerrada|ark on water"), "El arca de Noé con la puerta cerrada, flotando sobre el agua.", { rampa: false }, "agua"],
  ]),
  ...lote("bib_tienda", "biblia", "suelo", [
    ["tienda_beduina", "tienda de pelo de cabra", L("tienda del desierto|carpa de pastores|bedouin tent"), "Tienda negra de pelo de cabra, baja y ancha, abierta adelante, con postes y cuerdas.", { tipo: "beduina" }],
    ["tienda_patriarca", "tienda de Abraham", L("tienda de los patriarcas|tienda grande|patriarch tent"), "Tienda grande de tela marrón con toldo delantero y alfombras, como la de Abraham.", { tipo: "patriarca" }],
    ["tabernaculo", "tabernáculo", L("santuario del desierto|tienda de reunión|tabernacle"), "Atrio de lino blanco con postes, entrada de colores, la tienda del santuario y la fuente de bronce.", { tipo: "tabernaculo" }],
  ]),
  ...lote("bib_arca_pacto", "biblia", "suelo", [
    ["arca_pacto", "arca del pacto", L("arca de la alianza|arca del testimonio|ark of the covenant"), "Cofre de oro con tapa lisa, anillos y dos varas para cargarlo.", {}],
  ]),
  ...lote("bib_tinajas", "biblia", "suelo", [
    ["tinajas_cana", "tinajas de Caná", L("seis tinajas|tinajas de piedra|bodas de caná|water jars of cana"), "Seis tinajas de piedra para el agua de la purificación; una ya convertida en vino.", { n: 6, vino: 1 }],
    ["tinaja_piedra", "tinaja de piedra", L("vasija de piedra|stone jar"), "Tinaja alta de piedra con agua y dos asideros.", { n: 1 }],
  ]),
  ...lote("bib_odre", "biblia", "mano", [
    ["odre", "odre de vino", L("odre|cuero de vino|wineskin"), "Odre de cuero de cabra, lleno y atado en el cuello.", {}],
    ["odre_agua", "odre de agua con correa", L("cuero de agua|waterskin"), "Odre de cuero para agua con correa para llevarlo al hombro.", { correa: true, color: "#7e5a3a" }, "espalda"],
    ["cantimplora_cuero", "cantimplora de cuero", L("botija de viaje|leather flask|canteen"), "Cantimplora redonda y plana de cuero con tapón de madera y correa.", { cantimplora: true }],
  ]),
  ...lote("bib_rollo", "biblia", "mesa", [
    ["rollo", "rollo de pergamino", L("pergamino|rollo de las escrituras|scroll"), "Rollo de pergamino cerrado con una cinta roja.", { tipo: "cerrado" }, "mano"],
    ["rollo_abierto", "rollo abierto", L("pergamino abierto|open scroll"), "Rollo de pergamino abierto sobre la mesa, con columnas de escritura.", { tipo: "abierto" }],
    ["rollo_atril", "rollo en el atril", L("lectura en la sinagoga|scroll on lectern"), "Rollo abierto sobre un atril de madera, para leer en la sinagoga.", { tipo: "atril" }, "suelo"],
    ["rollo_tora", "rollo de la Ley", L("torá|rollo de la ley|torah scroll"), "Rollo grande de la Ley con dos varas de madera y discos en los extremos.", { tipo: "tora" }],
  ]),
  ...lote("bib_tablas", "biblia", "mano", [
    ["tablas_ley", "tablas de la ley", L("tablas de piedra|diez mandamientos|stone tablets|ten commandments"), "Dos tablas de piedra de arriba redondeada con renglones grabados.", {}],
    ["tabla_piedra", "tabla de piedra", L("tabla grabada|stone tablet"), "Una tabla de piedra de arriba redondeada con renglones grabados.", { una: true, color: "#b4ad9f" }],
  ]),
  ...lote("bib_barca", "biblia", "agua", [
    ["barca_galilea", "barca de pesca de Galilea", L("barca de pedro|barca de pescadores|fishing boat|galilee boat"), "Barca de madera del mar de Galilea con mástil, vela recogida y remos.", { mastil: 4.5, remos: true }],
    ["barca_vela", "barca con la vela desplegada", L("barca a vela|velero antiguo|sailing boat"), "Barca de pesca de madera navegando con la vela cuadrada abierta.", { mastil: 4.5, vela: true }],
    ["barca_red", "barca con red y peces", L("pesca milagrosa|barca llena de peces|boat with net"), "Barca de pescadores sin mástil con la red amontonada, corchos y peces.", { red: true, remos: true }],
    ["bote_remos_antiguo", "bote de remos de madera", L("barquita|bote pequeño|small rowing boat"), "Bote pequeño de madera con dos remos.", { largo: 3.2, ancho: 1.25, hondo: 0.55, remos: true }],
  ]),
  ...lote("bib_red", "biblia", "suelo", [
    ["red_pesca", "red de pesca", L("red|red amontonada|fishing net"), "Red de pescar amontonada con corchos de flotar.", {}],
    ["red_tendida", "red tendida a secar", L("red colgada|net drying"), "Red de pesca colgada de dos postes para secar, con corchos y pesas de piedra.", { tendida: true }],
  ]),
  ...lote("bib_canasta", "biblia", "mano", [
    ["panes_peces", "canasta de panes y peces", L("cinco panes y dos peces|multiplicación de los panes|loaves and fishes"), "Canasta de mimbre con cinco panes redondos y dos peces.", { tipo: "panes_peces" }],
    ["canasta_moises", "canasta de Moisés", L("cesta de juncos|moisés|basket in the reeds"), "Canasta ovalada de juncos con capota y una mantita, como la del bebé Moisés.", { tipo: "moises" }, "agua"],
    ["canasta_higos_uvas", "canasta de higos y uvas", L("frutos de la tierra|canasta de frutas|figs and grapes"), "Canasta de mimbre con racimos de uvas e higos.", { tipo: "higos" }],
  ]),
  ...lote("bib_pan", "biblia", "mesa", [
    ["pan_sin_levadura", "panes sin levadura", L("pan ázimo|matzá|pan plano|unleavened bread"), "Pila de panes planos y redondos tostados al fuego.", {}],
    ["hogazas", "hogazas de pan", L("panes redondos|loaves of bread"), "Tres panes redondos con cortes encima, sobre un paño.", { hogazas: true, color: PAN }],
  ]),
  ...lote("bib_pesebre", "biblia", "suelo", [
    ["pesebre", "pesebre", L("comedero con paja|manger|crib"), "Pesebre de madera sobre patas abiertas, lleno de paja.", {}],
  ]),
  ...lote("bib_baculo", "biblia", "mano", [
    ["cayado", "cayado de pastor", L("báculo|bastón de pastor|shepherd's staff|crook"), "Bastón largo de madera con el extremo curvo del pastor.", { cayado: true }],
    ["vara", "vara de madera", L("vara de moisés|bastón|rod|staff"), "Vara recta de madera con un pomo arriba.", { pomo: true, alto: 1.6, color: "#6a4a2a" }],
    ["vara_florecida", "vara florecida", L("vara de aarón|budding rod"), "Vara de almendro con hojas, flores y almendras, como la de Aarón.", { flores: true, alto: 1.5, color: "#7a5a3a" }],
  ]),
  ...lote("bib_pozo", "biblia", "suelo", [
    ["pozo_piedra", "pozo de piedra", L("pozo de jacob|pozo con balde|stone well|well"), "Pozo redondo de piedra con techito, rodillo, soga y balde de madera.", {}],
  ]),
  ...lote("bib_molino", "biblia", "suelo", [
    ["molino_mano", "molino de mano", L("piedras de moler|molino de piedra|hand mill|quern"), "Dos piedras redondas de moler grano con su manija de madera y harina alrededor.", {}],
    ["molino_aceite", "molino de aceitunas", L("prensa de aceite|almazara|olive press"), "Pileta de piedra con una gran rueda de piedra y una vara para moler aceitunas.", { grande: true }],
  ]),
  ...lote("bib_horno", "biblia", "suelo", [
    ["horno_tabun", "horno de barro", L("tabún|horno antiguo|clay oven"), "Horno de barro en forma de cúpula con brasas en la boca y panes planos al lado.", {}],
  ]),
  ...lote("bib_gavillas", "biblia", "suelo", [
    ["gavillas_pie", "gavillas en pie", L("gavillas de rut|parva|sheaves|stook"), "Tres gavillas de trigo atadas, de pie y apoyadas entre sí en el campo.", {}],
  ]),
  ...lote("bib_rama", "biblia", "mano", [
    ["rama_palma", "rama de palma", L("palma|hoja de palmera|domingo de ramos|palm branch"), "Rama larga de palmera con hojitas a los dos lados.", { palma: true }],
    ["rama_olivo", "rama de olivo", L("ramita de olivo|olive branch"), "Ramita de olivo con hojas plateadas y aceitunas, como la que trajo la paloma.", {}],
  ]),
  ...lote("bib_ropa", "biblia", "mano", [
    ["tunica", "túnica", L("túnica en el perchero|vestido de la época|tunic"), "Túnica de lino colgada en un perchero de madera, con cinto.", { tipo: "tunica" }, "suelo"],
    ["manto_doblado", "manto doblado", L("manto|capa|cloak"), "Manto de lana doblado con flecos azules en las orillas.", { tipo: "manto", color: "#a8452f" }, "mesa"],
    ["sandalias", "sandalias", L("sandalias de cuero|sandals"), "Par de sandalias de cuero con tiras.", { tipo: "sandalias" }, "suelo"],
    ["turbante", "turbante", L("tocado|pañuelo de cabeza|turban|headscarf"), "Turbante de tela enrollada con una punta que cae atrás.", { tipo: "turbante", color: "#e3d5b4" }, "cabeza"],
    ["cinto_cuero", "cinto de cuero", L("cinturón|cinto|belt"), "Cinto de cuero enrollado con hebilla de bronce.", { tipo: "cinto" }, "mesa"],
    ["zurron", "zurrón de pastor", L("bolsa de pastor|morral|shepherd's bag"), "Bolsa de cuero con tapa y correa larga para el hombro.", { tipo: "zurron" }, "espalda"],
    ["bolsa_monedas", "bolsa de monedas", L("bolsita de cuero|monedero|coin pouch"), "Bolsita de cuero atada con cordón y unas monedas al lado.", { tipo: "bolsa" }],
    ["monedas_antiguas", "monedas antiguas", L("denarios|monedas|coins"), "Puñado de monedas de oro, plata y bronce sobre la mesa.", { tipo: "monedas" }, "mesa"],
    ["corona_rey", "corona de rey", L("corona|corona de oro|crown"), "Corona de oro con puntas y piedras rojas y azules.", { tipo: "corona" }, "cabeza"],
  ]),
  ...lote("bib_escritura", "biblia", "mesa", [
    ["tablilla_cera", "tablilla de cera", L("tablilla para escribir|wax tablet"), "Tablilla doble de madera con cera para escribir y un punzón.", {}],
    ["tintero_calamo", "tintero y cálamo", L("tintero|pluma de caña|ink and reed pen"), "Tintero de cerámica con una caña para escribir y una hoja de papiro.", { tipo: "tintero" }],
  ]),
  ...lote("bib_telar", "biblia", "suelo", [
    ["telar_antiguo", "telar de pesas", L("telar|loom"), "Telar vertical de madera con hilos tensos, pesas de barro y tela a medio tejer.", {}],
    ["rueca", "rueca y huso", L("rueca|huso|distaff and spindle"), "Rueca con lana blanca y un huso colgando del hilo.", { rueca: true }, "mano"],
  ]),
  ...lote("bib_edificio", "biblia", "suelo", [
    ["casa_nazaret", "casa de adobe de techo plano", L("casa de barro|casa de nazaret|casa bíblica|mud brick house"), "Casa de adobe de la época, de techo plano con parapeto, vigas, puerta y escalera por fuera.", { tipo: "adobe" }],
    ["casa_piedra_antigua", "casa de piedra", L("casa de jerusalén|stone house"), "Casa de piedra clara con puerta en arco, ventanitas y una pequeña cúpula.", { tipo: "piedra" }],
    ["puerta_ciudad", "puerta de la ciudad", L("puerta de jerusalén|portón de la muralla|city gate"), "Puerta de ciudad amurallada con arco, dos torres almenadas y hojas de madera abiertas.", { tipo: "puerta" }],
    ["muro_piedra", "muralla de piedra", L("muro|muralla|stone wall"), "Tramo de muralla de piedra con hiladas y almenas.", { tipo: "muro" }],
    ["establo_belen", "establo de Belén", L("establo|portal de belén|stable"), "Cobertizo de madera con techo de paja, paja en el suelo y un pesebre.", { tipo: "establo" }],
    ["sepulcro_vacio", "sepulcro vacío", L("tumba vacía|resurrección|empty tomb"), "Sepulcro cavado en la roca con la gran piedra redonda corrida a un lado y plantas en la entrada.", { tipo: "sepulcro" }],
  ]),
  ...lote("bib_mesa_cena", "biblia", "suelo", [
    ["mesa_ultima_cena", "mesa de la última cena", L("santa cena|cena del señor|last supper table"), "Mesa larga y baja con panes, copas de barro, jarra, platos y cojines alrededor.", {}],
  ]),
  ...lote("bib_jarra_palangana", "biblia", "suelo", [
    ["jarra_palangana", "jarra y palangana", L("lavatorio de pies|lebrillo|pitcher and basin"), "Palangana de cobre con agua, jarra y una toalla de lino, para lavar los pies.", {}],
  ]),
  ...lote("bib_estrella", "biblia", "suelo", [
    ["estrella_belen", "estrella de Belén", L("estrella|estrella de los magos|star of bethlehem"), "Estrella dorada luminosa sobre un poste, para la escena del nacimiento.", {}],
  ]),
  ...lote("bib_cruz", "biblia", "suelo", [
    ["cruz_madera", "cruz de madera", L("cruz|cruz vacía|wooden cross"), "Cruz sencilla de madera, vacía, clavada entre piedras.", {}],
  ]),
  ...lote("bib_trono", "biblia", "suelo", [
    ["trono_rey", "trono del rey", L("trono|silla del rey|throne"), "Trono de madera con respaldo alto, cojín morado y adornos de oro, sobre una tarima.", {}],
  ]),
  ...lote("bib_barco_util", "biblia", "suelo", [
    ["ancla_piedra", "ancla de piedra", L("ancla antigua|stone anchor"), "Ancla de piedra con un agujero y su soga.", { tipo: "ancla" }],
    ["cuerda_rollo", "rollo de soga", L("cuerda|soga|rope"), "Soga gruesa enrollada con una punta suelta.", { tipo: "cuerda" }],
    ["remo_madera", "remo de madera", L("remo|oar"), "Remo largo de madera con pala plana.", { tipo: "remo" }, "mano"],
  ]),
  ...lote("bib_vasija", "biblia", "mesa", [
    ["jarrita_aceite", "jarrita de aceite", L("frasco de aceite|aceite de la viuda|oil juglet"), "Jarrita de barro de cuello angosto y asa, para el aceite.", { tipo: "jarrita" }, "mano"],
    ["vasija_almacen", "vasija de almacenar", L("tinaja de granos|storage jar"), "Vasija alta de barro con cuatro asas en los hombros, para guardar grano o aceite.", { tipo: "almacen", color: "#c08a5a" }, "suelo"],
    ["olla_tres_piedras", "olla sobre tres piedras", L("fogón de piedras|olla al fuego|cooking pot on stones"), "Olla de barro cocinando sobre tres piedras y un fuego de leña.", { tipo: "fuego" }, "suelo"],
  ]),
  ...lote("bib_balanza", "biblia", "mesa", [
    ["balanza_antigua", "balanza de platillos", L("balanza de mercader|pesas|balance scale"), "Balanza de bronce con dos platillos colgando de un brazo.", {}],
  ]),
  ...lote("bib_yugo", "biblia", "suelo", [
    ["yugo", "yugo de bueyes", L("yugo de madera|ox yoke"), "Yugo de madera para dos bueyes con sus dos arcos.", {}],
  ]),
  ...lote("bib_lampara_pie", "biblia", "suelo", [
    ["lampara_candelero", "lámpara sobre el candelero", L("lámpara en alto|luz sobre el candelero|lamp on a stand"), "Lámpara de aceite de barro encendida sobre un pie alto de madera.", {}],
  ]),
];
export { FAMILIAS };
