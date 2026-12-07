/* Piezas: herramientas y jardín (herramientas de mano, de mango largo, de taller y de jardín).
 * Las de mano van acostadas a lo largo de X (mango hacia -X); las de mango largo, de pie. Sin marcas. */
import { G, M, PI, TAU, lote, rueda } from "./base.js";
import { hueco, asa } from "./cocina.js";

const madM = (c = "#b98a55") => M("madera", c);
const acero = () => M("metal", "#b9bec4", { r: 0.3 });
const hierro = () => M("hierro", "#4a4d52");
const goma = (c) => M("goma", c);

const FAMILIAS = {
  // Herramientas de mano acostadas: mango hacia -X, cabeza hacia +X
  herr_mano(b, p, R) {
    const t = p.tipo, c = p.color || "#d84315", ag = (x, y = 0.012) => (b.agarre = { pos: [x, y, 0], eje: [1, 0, 0] });
    if (t === "martillo" || t === "mazo") {
      const L = 0.32;
      b.pon(madM("#c99a62"), G.caja(L, 0.022, 0.03, 0.009), -0.0, 0.015, 0);
      if (t === "martillo") {
        b.en(L / 2 - 0.02, 0.015, 0, null, () => {
          b.pon(hierro(), G.caja(0.035, 0.03, 0.06, 0.004), 0, 0, 0.0);
          b.pon(hierro(), G.cil(0.015, 0.016, 0.04, 14), 0, 0, 0.05, { rx: PI / 2 });
          b.pon(hierro(), G.extru([[-0.015, 0], [0.015, 0], [0.006, 0.07], [-0.006, 0.07]], 0.028), 0, 0, -0.03, { rx: -PI / 2 - 0.25 });
        });
      } else {
        b.pon(goma(c), G.cil(0.032, 0.032, 0.12, 18), L / 2 - 0.02, 0.032, 0, { rx: PI / 2 });
      }
      b.pon(goma("#222"), G.caja(0.1, 0.026, 0.034, 0.012), -L / 2 + 0.06, 0.015, 0);
      ag(-L / 2 + 0.06, 0.015);
    } else if (t === "destornillador") {
      const L = 0.22;
      b.pon(M("plastico", c), G.torno([[0, 0], [0.012, 0], [0.016, 0.02], [0.015, 0.08], [0.01, 0.1], [0, 0.1]], 8), -L / 2, 0.016, 0, { rz: -PI / 2 });
      b.pon(acero(), G.cil(0.0035, 0.0035, 0.11, 8), -L / 2 + 0.155, 0.016, 0, { rz: PI / 2 });
      b.pon(acero(), G.caja(0.012, 0.0015, 0.006), L / 2 - 0.005, 0.016, 0);
      ag(-L / 2 + 0.05, 0.016);
    } else if (t === "llave_inglesa") {
      const L = 0.25;
      b.pon(acero(), G.caja(L * 0.75, 0.008, 0.022, 0.006), -L * 0.12, 0.004, 0);
      b.pon(acero(), G.extru([[-0.03, -0.02], [0.02, -0.03], [0.04, -0.012], [0.012, -0.008], [0.012, 0.008], [0.04, 0.014], [0.02, 0.03], [-0.03, 0.02]], 0.01, 0.002), L * 0.32, 0.005, 0, { rx: PI / 2 });
      b.pon(acero(), G.cil(0.006, 0.006, 0.014, 10), L * 0.2, 0.005, 0.0, { rx: 0 });
      ag(-L * 0.3, 0.004);
    } else if (t === "alicate") {
      for (const s of [-1, 1]) b.en(0, 0.006, 0, { ry: s * 0.08 }, () => {
        b.pon(M("goma", c), G.caja(0.13, 0.012, 0.016, 0.006), -0.07, 0, s * 0.012);
        b.pon(acero(), G.extru([[0, 0], [0.07, s * 0.004], [0.07, s * 0.008], [0, s * 0.014]].map(([x, y]) => [x, y]), 0.01), 0.0, 0, 0, { rx: PI / 2 });
      });
      b.pon(acero(), G.cil(0.009, 0.009, 0.014, 12), 0, 0.006, 0);
      ag(-0.08, 0.006);
    } else if (t === "serrucho") {
      const pts = [[0, 0.04], [0.42, 0.012], [0.42, -0.01], [0, -0.06]];
      b.pon(acero(), G.extru(pts, 0.0012), 0.0, 0.002, 0, { rx: -PI / 2 });
      for (let i = 0; i < 40; i++) b.pon(acero(), G.extru([[0, 0], [0.01, 0], [0.005, -0.005]], 0.0012), 0.005 + i * 0.0104, 0.002, 0.01 + i * 0.00125 + 0.05 - 0.0, { rx: -PI / 2 });
      b.pon(madM("#a0522d"), G.extru([[-0.13, -0.06], [0.01, -0.07], [0.01, 0.05], [-0.13, 0.06], [-0.15, 0.0]], 0.022, 0.004, [[[-0.1, -0.03], [-0.03, -0.035], [-0.03, 0.025], [-0.1, 0.03]]]), 0, 0.011, 0, { rx: -PI / 2 });
      ag(-0.07, 0.011);
    } else if (t === "sierra_arco") {
      b.pon(M("pintura", c), G.tubo([[-0.16, 0.012, 0], [-0.17, 0.012, -0.08], [0.17, 0.012, -0.08], [0.16, 0.012, 0]], 0.007, 24, 6), 0, 0, 0);
      b.pon(acero(), G.caja(0.33, 0.001, 0.012), 0, 0.012, 0);
      b.pon(M("plastico", "#222"), G.caja(0.03, 0.03, 0.09, 0.01), -0.17, 0.015, 0.02, { ry: 0.2 });
      ag(-0.17, 0.015);
    } else if (t === "taladro") {
      const pl = M("plastico", c);
      b.en(0, 0, 0, null, () => {
        b.pon(pl, G.caja(0.07, 0.06, 0.2, 0.025), 0, 0.2, 0.0);
        b.pon(pl, G.caja(0.045, 0.13, 0.05, 0.018), 0, 0.12, -0.05, { rx: 0.15 });
        b.pon(M("plastico", "#2b2b2b"), G.caja(0.08, 0.06, 0.1, 0.012), 0, 0.03, -0.06);
        b.pon(M("plastico", "#2b2b2b"), G.cil(0.022, 0.026, 0.05, 14), 0, 0.2, 0.12, { rx: PI / 2 });
        b.pon(acero(), G.cil(0.0035, 0.0035, 0.08, 8), 0, 0.2, 0.18, { rx: PI / 2 });
        b.pon(M("plastico", "#2b2b2b"), G.caja(0.015, 0.03, 0.012, 0.005), 0, 0.16, -0.015);
      });
      b.agarre = { pos: [0, 0.12, -0.05], eje: [0, 1, 0] };
    } else if (t === "berbiqui") {
      const pl = M("hierro", "#5a5d62"), y = 0.024;
      b.pon(pl, G.tubo([[-0.27, y, 0], [-0.22, y, 0], [-0.19, y, 0.1], [-0.08, y, 0.1], [-0.05, y, 0], [0.0, y, 0]], 0.006, 30, 6), 0, 0, 0);
      b.pon(madM("#a0522d"), G.cil(0.024, 0.024, 0.035, 14), -0.29, y, 0, { rz: PI / 2 });
      b.pon(madM("#a0522d"), G.cil(0.013, 0.013, 0.07, 10), -0.135, y, 0.1, { rz: PI / 2 });
      b.pon(pl, G.cil(0.014, 0.01, 0.04, 10), 0.02, y, 0, { rz: PI / 2 });
      b.pon(acero(), G.cil(0.004, 0.0015, 0.1, 8), 0.09, y, 0, { rz: PI / 2 });
      ag(-0.29, y);
    } else if (t === "wincha") {
      b.pon(M("plastico", c), G.caja(0.07, 0.07, 0.035, 0.016), 0, 0.035, 0);
      b.pon(M("plastico", "#2b2b2b"), G.cil(0.02, 0.02, 0.037, 16), 0, 0.035, 0, { rx: PI / 2 });
      b.pon(M("pintura", "#f2d22e"), G.caja(0.12, 0.002, 0.018), 0.095, 0.004, 0);
      b.pon(acero(), G.caja(0.003, 0.012, 0.02), 0.155, 0.008, 0);
      b.agarre = { pos: [0, 0.035, 0], eje: [0, 0, 1] };
    } else if (t === "nivel") {
      const L = 0.6;
      b.pon(M("pintura", c), G.caja(L, 0.06, 0.025, 0.003), 0, 0.03, 0);
      for (const x of [-0.2, 0, 0.2]) {
        b.pon(M("mate", "#222"), G.caja(0.07, 0.025, 0.026), x, 0.03, 0);
        b.pon(M("fruta", "#b8e04a", { r: 0.1 }), G.cil(0.008, 0.008, 0.05, 10), x, 0.03, 0, { rz: PI / 2 });
      }
      ag(-0.25, 0.06);
    } else if (t === "cepillo") {
      b.pon(madM("#c49462"), G.caja(0.24, 0.05, 0.06, 0.006), 0, 0.025, 0);
      b.pon(madM("#8a5a35"), G.esf(0.02, 12, 8), 0.08, 0.06, 0, { s: [1.2, 1, 1] });
      b.pon(madM("#8a5a35"), G.extru([[-0.03, 0], [0.03, 0], [0.02, 0.07], [-0.02, 0.07]], 0.02, 0.004, [[[-0.012, 0.015], [0.012, 0.015], [0.008, 0.05], [-0.008, 0.05]]]), -0.07, 0.045, 0, { ry: 0 });
      b.pon(hierro(), G.caja(0.012, 0.05, 0.045), 0.01, 0.055, 0, { rz: 0.8 });
      ag(-0.07, 0.08);
    } else if (t === "espatula_masilla" || t === "llana") {
      const llana = t === "llana";
      if (!llana) b.pon(madM("#b5651d"), G.torno([[0, 0], [0.013, 0], [0.016, 0.06], [0.012, 0.11], [0, 0.11]], 10), -0.15, 0.016, 0, { rz: -PI / 2 });
      if (llana) {
        b.pon(acero(), G.caja(0.28, 0.002, 0.12, 0.004), 0, 0.001, 0);
        b.pon(acero(), G.caja(0.01, 0.05, 0.03), 0, 0.03, 0);
        b.pon(madM("#b5651d"), G.cil(0.014, 0.014, 0.12, 10), 0, 0.075, 0, { rz: PI / 2 });
        b.agarre = { pos: [0, 0.075, 0], eje: [1, 0, 0] };
      } else {
        b.pon(acero(), G.extru([[0, -0.012], [0.08, -0.04], [0.08, 0.04], [0, 0.012]], 0.0015), -0.04, 0.003, 0, { rx: -PI / 2 });
        ag(-0.1, 0.016);
      }
    } else if (t === "cincel") {
      b.pon(madM("#a0522d"), G.torno([[0, 0], [0.012, 0], [0.014, 0.1], [0.008, 0.12], [0, 0.12]], 10), -0.12, 0.014, 0, { rz: -PI / 2 });
      b.pon(acero(), G.caja(0.12, 0.006, 0.018), 0.06, 0.014, 0);
      ag(-0.07, 0.014);
    } else if (t === "candado") {
      b.pon(M("oro", "#c49a3a"), G.caja(0.05, 0.045, 0.02, 0.006), 0, 0.0225, 0);
      b.pon(acero(), G.toro(0.016, 0.0035, 6, 16, PI), 0, 0.055, 0);
      for (const sx of [-1, 1]) b.pon(acero(), G.cil(0.0035, 0.0035, 0.012, 6), sx * 0.016, 0.05, 0);
      b.pon(M("mate", "#222"), G.caja(0.004, 0.01, 0.002), 0, 0.018, 0.0105);
      b.agarre = { pos: [0, 0.02, 0], eje: [0, 1, 0] };
    } else if (t === "llave") {
      const br = M("oro", c === "#d84315" ? "#c9a24a" : c);
      b.pon(br, G.toro(0.012, 0.004, 6, 16), -0.03, 0.002, 0, { rx: PI / 2 });
      b.pon(br, G.caja(0.05, 0.003, 0.008), 0.0, 0.002, 0);
      for (let i = 0; i < 4; i++) b.pon(br, G.caja(0.004, 0.003, 0.005 + (i % 2) * 0.003), 0.008 + i * 0.006, 0.002, 0.006);
      ag(-0.03, 0.002);
    } else if (t === "aceitera") {
      const mt = M("pintura", c);
      b.pon(mt, G.torno([[0, 0], [0.05, 0], [0.052, 0.01], [0.045, 0.05], [0.015, 0.075], [0, 0.075]], 20), 0, 0, 0);
      b.pon(mt, G.cil(0.0025, 0.007, 0.16, 8), 0.04, 0.12, 0, { rz: -0.5 });
      asa(b, mt, -0.03, 0.015, 0.06, 0.04, 0.004, 0, PI);
      b.agarre = { pos: [-0.07, 0.04, 0], eje: [0, 1, 0] };
    } else if (t === "escuadra_carpintero") {
      b.pon(acero(), G.caja(0.3, 0.003, 0.03), 0, 0.0015, 0);
      b.pon(madM("#8a5a35"), G.caja(0.025, 0.02, 0.18), -0.15 + 0.0125, 0.01, 0.09 - 0.015);
      ag(-0.14, 0.01);
    }
  },

  // Herramientas de mango largo, de pie: pala, lampa, rastrillo, azadón, pico, escobas, trapeador
  herr_largo(b, p, R) {
    const t = p.tipo, Lm = p.largo ?? 1.2, mg = madM(p.colorMango || "#c49a62"), mt = p.mat ? M(p.mat, p.color || "#555") : hierro();
    const palo = (y0, y1, r = 0.016) => b.pon(mg, G.cil(r, r, y1 - y0, 10), 0, (y0 + y1) / 2, 0);
    b.agarre = { pos: [0, Lm * 0.75, 0], eje: [0, 1, 0] };
    if (t === "pala") {
      const pts = [[-0.11, 0.25], [0.11, 0.25], [0.12, 0.08], [0.0, -0.02], [-0.12, 0.08]];
      b.pon(mt, G.extru(pts, 0.004, 0.001), 0, 0.02, 0, { rx: -0.25 });
      b.pon(mt, G.cil(0.022, 0.016, 0.12, 10), 0, 0.3, -0.07, { rx: -0.25 });
      b.en(0, 0, -0.08, { rx: -0.25 }, () => { b.pon(mg, G.cil(0.016, 0.016, Lm, 10), 0, 0.3 + Lm / 2, 0.0); b.pon(M("plastico", "#222"), G.tubo([[-0.06, Lm + 0.33, 0], [-0.05, Lm + 0.42, 0], [0.05, Lm + 0.42, 0], [0.06, Lm + 0.33, 0]], 0.012, 12, 6), 0, 0, 0); });
    } else if (t === "lampa") {
      b.pon(mt, G.extru([[-0.15, 0.3], [0.15, 0.3], [0.16, 0.02], [-0.16, 0.02]], 0.004, 0.001), 0, 0.0, 0, { rx: -0.35 });
      b.en(0, 0.27, -0.1, { rx: -0.35 }, () => palo(0, Lm));
    } else if (t === "rastrillo") {
      palo(0.04, Lm + 0.04);
      b.pon(mt, G.caja(0.4, 0.025, 0.025), 0, 0.04, 0);
      for (let i = 0; i < 12; i++) b.pon(mt, G.cil(0.004, 0.003, 0.08, 6), -0.19 + i * 0.0345, 0.0, 0.04, { rx: PI / 2 - 0.3 });
    } else if (t === "rastrillo_hojas") {
      palo(0.35, Lm + 0.35);
      for (let i = 0; i < 15; i++) { const a = -0.7 + (i / 14) * 1.4; b.pon(M("plastico", p.color || "#2e7d32"), G.caja(0.012, 0.004, 0.4), Math.sin(a) * 0.2, 0.18, -Math.cos(a) * 0.0, { ry: a, rx: -1.15 }); }
      b.pon(M("plastico", p.color || "#2e7d32"), G.caja(0.06, 0.04, 0.03, 0.01), 0, 0.35, 0);
    } else if (t === "azadon") {
      palo(0, Lm);
      b.pon(mt, G.caja(0.2, 0.14, 0.006, 0.002), 0, 0.04, 0.09, { rx: -0.2 });
      b.pon(mt, G.cil(0.025, 0.025, 0.07, 10), 0, 0.12, 0.03, { rx: PI / 2 });
    } else if (t === "pico") {
      palo(0, Lm, 0.02);
      b.pon(mt, G.tubo([[0, Lm - 0.04, -0.3], [0, Lm + 0.02, -0.12], [0, Lm + 0.04, 0], [0, Lm + 0.02, 0.12], [0, Lm - 0.04, 0.3]], 0.018, 20, 6), 0, 0, 0);
      for (const sz of [-1, 1]) b.pon(mt, G.cono(0.018, 0.06, 8), 0, Lm - 0.06, sz * 0.32, { rx: sz * (PI / 2 + 0.5) });
      b.pon(mt, G.caja(0.05, 0.07, 0.05, 0.008), 0, Lm + 0.02, 0);
      b.agarre = { pos: [0, Lm * 0.3, 0], eje: [0, 1, 0] };
    } else if (t === "escoba") {
      palo(0.2, Lm + 0.2, 0.013);
      b.pon(M("plastico", p.color || "#c62828"), G.caja(0.3, 0.05, 0.06, 0.012), 0, 0.17, 0);
      b.pon(M("plastico", p.color2 || "#f2c230"), G.caja(0.3, 0.14, 0.05), 0, 0.075, 0, { s: [1, 1, 1] });
      b.pon(M("plastico", p.color2 || "#f2c230"), G.extru([[-0.15, 0], [0.15, 0], [0.18, -0.03], [-0.18, -0.03]], 0.05), 0, 0.03, 0);
    } else if (t === "escoba_paja") {
      palo(0.4, Lm + 0.4, 0.014);
      b.pon(M("mimbre", "#d8b65e"), G.torno([[0.0, 0], [0.16, 0], [0.12, 0.2], [0.04, 0.38], [0.015, 0.42]], 16), 0, 0, 0, { s: [1, 1, 0.3] });
      for (const y of [0.25, 0.32]) b.pon(M("tela", "#b22"), G.cil(0.06, 0.08, 0.015, 12), 0, y, 0, { s: [1, 1, 0.35] });
    } else if (t === "trapeador") {
      palo(0.12, Lm + 0.12, 0.013);
      b.pon(M("plastico", p.color || "#1565c0"), G.cil(0.03, 0.04, 0.05, 12), 0, 0.12, 0);
      for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; b.pon(M("tela", "#e8e2d4"), G.tubo([[0, 0.11, 0], [Math.cos(a) * 0.06, 0.06, Math.sin(a) * 0.06], [Math.cos(a) * 0.13, 0.008, Math.sin(a) * 0.13]], 0.008, 6, 4), 0, 0, 0); }
    } else if (t === "recogedor") {
      const pl = M("plastico", p.color || "#1565c0");
      b.pon(pl, G.caja(0.26, 0.004, 0.22), 0, 0.004, 0.0);
      b.pon(pl, G.caja(0.26, 0.09, 0.006), 0, 0.045, -0.11);
      for (const sx of [-1, 1]) b.pon(pl, G.extru([[-0.11, 0], [0.11, 0], [-0.11, 0.09]], 0.006), sx * 0.13, 0, 0, { ry: PI / 2 });
      b.pon(pl, G.cil(0.013, 0.013, Lm, 10), 0, 0.05 + Lm / 2 * Math.cos(0.3), -0.11 - Lm / 2 * Math.sin(0.3), { rx: -0.3 });
      b.agarre = { pos: [0, Lm * 0.9, -0.11 - Lm * 0.28], eje: [0, 1, 0] };
    } else if (t === "barreta") {
      b.pon(hierro(), G.cil(0.015, 0.015, Lm, 8), 0, Lm / 2, 0);
      b.pon(hierro(), G.cono(0.015, 0.05, 8), 0, -0.02, 0, { rx: PI });
    }
  },

  // Jardín: regadera, carrete de manguera, aspersor, cortacésped, tijeras de podar, desplantador, guantes, macetas, sacos
  herr_jardin(b, p, R) {
    const t = p.tipo, c = p.color || "#2e7d32";
    if (t === "regadera") {
      const mt = M(p.mat || "plastico", c);
      b.pon(mt, G.torno([[0, 0], [0.1, 0], [0.11, 0.02], [0.1, 0.22], [0.06, 0.25], [0, 0.25]], 24), 0, 0, 0);
      b.pon(mt, G.cil(0.012, 0.022, 0.34, 10), 0.2, 0.2, 0, { rz: -1.0 });
      b.pon(mt, G.cil(0.04, 0.015, 0.04, 14), 0.345, 0.3, 0, { rz: -1.0 - 0.5 });
      b.pon(mt, G.tubo([[-0.07, 0.24, 0], [-0.02, 0.33, 0], [0.06, 0.32, 0], [0.07, 0.24, 0]], 0.012, 16, 6), 0, 0, 0);
      b.pon(mt, G.tubo([[-0.1, 0.06, 0], [-0.15, 0.12, 0], [-0.12, 0.22, 0], [-0.07, 0.24, 0]], 0.01, 16, 6), 0, 0, 0);
      b.agarre = { pos: [0, 0.33, 0], eje: [1, 0, 0] };
    } else if (t === "manguera") {
      const mt = M("pintura", "#2b5f9e"), hose = M("goma", c);
      for (const sz of [-1, 1]) b.pon(mt, G.toro(0.2, 0.012, 6, 30), 0, 0.3, sz * 0.12);
      b.pon(mt, G.cil(0.02, 0.02, 0.26, 10), 0, 0.3, 0, { rx: PI / 2 });
      for (let i = 0; i < 6; i++) b.pon(hose, G.toro(0.11 + i * 0.012, 0.009, 5, 26), 0, 0.3, -0.09 + i * 0.03 * 0 + (i % 6) * 0.036);
      for (const sz of [-1, 1]) { b.pon(mt, G.barra([0, 0.3, sz * 0.12], [-0.2, 0, sz * 0.16], 0.012), 0, 0, 0); b.pon(mt, G.barra([0, 0.3, sz * 0.12], [0.2, 0, sz * 0.16], 0.012), 0, 0, 0); }
      b.pon(mt, G.tubo([[0, 0.5, -0.12], [0, 0.6, -0.12], [0, 0.6, 0.12], [0, 0.5, 0.12]], 0.012, 12, 6), 0, 0, 0);
    } else if (t === "aspersor") {
      const mt = M("plastico", c), met = M("metal", "#9ea3a9");
      b.pon(mt, G.cil(0.06, 0.07, 0.02, 16), 0, 0.01, 0);
      b.pon(met, G.cil(0.01, 0.01, 0.12, 8), 0, 0.08, 0);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; b.pon(met, G.tubo([[0, 0.14, 0], [Math.cos(a) * 0.07, 0.15, Math.sin(a) * 0.07], [Math.cos(a + 0.6) * 0.11, 0.13, Math.sin(a + 0.6) * 0.11]], 0.006, 10, 5), 0, 0, 0); }
      b.pon(M("goma", "#2e7d32"), G.tubo([[0, 0.01, -0.06], [0, 0.01, -0.2], [0.1, 0.01, -0.35]], 0.009, 12, 6), 0, 0, 0);
    } else if (t === "cortacesped") {
      const mt = M("pintura", c), neg = M("plastico", "#222");
      b.pon(mt, G.caja(0.46, 0.14, 0.5, 0.05), 0, 0.15, 0);
      b.pon(mt, G.cil(0.14, 0.17, 0.08, 20), 0, 0.25, 0.02);
      b.pon(neg, G.cil(0.08, 0.09, 0.08, 16), 0, 0.32, 0.03);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) rueda(b, sx * 0.24, 0.09, sz * 0.2, 0.09, 0.04, { aro: "#888" });
      for (const sx of [-1, 1]) b.pon(neg, G.barra([sx * 0.18, 0.2, -0.25], [sx * 0.2, 0.95, -0.7], 0.012), 0, 0, 0);
      b.pon(neg, G.cil(0.016, 0.016, 0.44, 10), 0, 0.95, -0.7, { rz: PI / 2 });
      b.pon(M("tela", "#555"), G.caja(0.3, 0.25, 0.3, 0.06), 0, 0.28, -0.38, { rx: 0.3 });
      b.agarre = { pos: [0, 0.95, -0.7], eje: [1, 0, 0] };
    } else if (t === "tijera_podar" || t === "podadora") {
      const largo = t === "tijera_podar";
      const Lh = largo ? 0.32 : 0.12, Lb = largo ? 0.2 : 0.06;
      for (const s of [-1, 1]) b.en(0, 0.012, 0, { ry: s * (largo ? 0.1 : 0.18) }, () => {
        b.pon(largo ? madM("#a0522d") : M("plastico", c), G.caja(Lh, 0.02, 0.022, 0.008), -Lh / 2 - 0.01, 0, s * 0.005);
        b.pon(acero(), G.extru([[0, -0.012], [Lb, -0.004], [Lb * 1.02, 0.004], [0, 0.016]], 0.004), 0, 0, s * 0.003, { rx: PI / 2, s: [1, s, 1] });
      });
      b.pon(acero(), G.cil(0.01, 0.01, 0.02, 10), 0, 0.012, 0);
      b.agarre = { pos: [-Lh * 0.7, 0.012, 0], eje: [1, 0, 0] };
    } else if (t === "desplantador") {
      b.pon(madM("#b5651d"), G.torno([[0, 0], [0.014, 0], [0.017, 0.07], [0.013, 0.11], [0, 0.11]], 10), -0.16, 0.017, 0, { rz: -PI / 2 });
      b.pon(acero(), G.cil(0.006, 0.006, 0.04, 8), -0.035, 0.017, 0, { rz: PI / 2 });
      b.pon(acero(), G.esf(0.045, 14, 8, 0), 0.05, 0.022, 0, { s: [1.5, 0.25, 0.9] });
      b.agarre = { pos: [-0.11, 0.017, 0], eje: [1, 0, 0] };
    } else if (t === "guantes") {
      const tl = M("tela", c);
      for (const s of [-1, 1]) b.en(s * 0.07, 0.012, 0, { ry: s * 0.15 }, () => {
        b.pon(tl, G.caja(0.09, 0.022, 0.11, 0.01), 0, 0, 0);
        b.pon(M("tela", "#6d4c41"), G.caja(0.095, 0.024, 0.06, 0.01), 0, 0, -0.08);
        for (let i = 0; i < 4; i++) b.pon(tl, G.cil(0.009, 0.009, 0.07 - Math.abs(i - 1.5) * 0.01, 8), -0.033 + i * 0.022, 0, 0.09, { rx: PI / 2 });
        b.pon(tl, G.cil(0.01, 0.01, 0.05, 8), s * -0.055, 0, 0.03, { rx: PI / 2, rz: 0, ry: s * -0.7 });
      });
    } else if (t === "macetas") {
      const ba = M("barro", "#b5653b");
      for (let i = 0; i < 4; i++) b.pon(ba, G.torno(hueco([[0.07, 0], [0.095, 0.11], [0.1, 0.12], [0.1, 0.14]], 0.006), 20), 0, i * 0.03, 0);
      b.pon(ba, G.torno(hueco([[0.07, 0], [0.095, 0.11], [0.1, 0.12], [0.1, 0.14]], 0.006), 20), 0.24, 0, 0.02, { rz: PI / 2 - 0.0 });
    } else if (t === "saco_tierra") {
      const sc = M("plastico", c, { r: 0.6 });
      b.pon(sc, G.caja(0.45, 0.14, 0.65, 0.06), 0, 0.07, 0);
      b.pon(sc, G.bulto(0.25, 3, 0.08, 1), 0, 0.09, 0, { s: [0.85, 0.3, 1.15] });
      b.pon(M("papel", "#f2e6c8"), G.caja(0.26, 0.002, 0.2), 0, 0.165, 0.05);
      b.pon(M("plastico", "#6d4c41"), G.caja(0.22, 0.003, 0.06), 0, 0.167, 0.08);
    } else if (t === "carretilla") {
      const mt = M("pintura", c), neg = hierro();
      rueda(b, 0, 0.18, 0.55, 0.18, 0.08, { aro: "#c9ccd1" });
      b.en(0, 0.3, 0.08, { s: [0.85, 1, 1.25] }, () => b.pon(mt, G.torno(hueco([[0.26, 0], [0.42, 0.26], [0.43, 0.27]], 0.012), 4), 0, 0, 0, { ry: PI / 4 }));
      for (const sx of [-1, 1]) {
        b.pon(neg, G.barra([sx * 0.12, 0.18, 0.55], [sx * 0.28, 0.48, -0.75], 0.016), 0, 0, 0);
        b.pon(neg, G.barra([sx * 0.18, 0.3, -0.2], [sx * 0.2, 0, -0.25], 0.014), 0, 0, 0);
        b.pon(M("goma", "#222"), G.cil(0.02, 0.02, 0.12, 10), sx * 0.28 + sx * 0.0, 0.5, -0.82, { rx: PI / 2 - 0.36 });
      }
      b.agarre = { pos: [0.28, 0.5, -0.82], eje: [0, 0, 1] };
    }
  },

  // Taller: cajas de herramientas, bancos, escaleras, baldes, pintura, cuerdas, cadenas…
  herr_taller(b, p, R) {
    const t = p.tipo, c = p.color || "#c62828";
    if (t === "caja_herramientas") {
      const mt = M(p.mat || "pintura", c);
      b.pon(mt, G.caja(0.45, 0.18, 0.22, 0.012), 0, 0.09, 0);
      b.pon(mt, G.caja(0.46, 0.05, 0.23, 0.012), 0, 0.2, 0);
      b.pon(M("metal", "#b9bec4"), G.tubo([[-0.12, 0.225, 0], [-0.1, 0.28, 0], [0.1, 0.28, 0], [0.12, 0.225, 0]], 0.01, 16, 6), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(M("metal", "#b9bec4"), G.caja(0.03, 0.04, 0.01, 0.004), sx * 0.15, 0.18, 0.115);
      b.agarre = { pos: [0, 0.28, 0], eje: [1, 0, 0] };
    } else if (t === "banco_trabajo") {
      const mad = madM("#b98a55");
      b.pon(mad, G.caja(1.6, 0.06, 0.7, 0.006), 0, 0.87, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.caja(0.08, 0.84, 0.08), sx * 0.72, 0.42, sz * 0.28);
      b.pon(mad, G.caja(1.5, 0.03, 0.6), 0, 0.2, 0);
      b.pon(mad, G.caja(1.6, 0.9, 0.025), 0, 1.35, -0.34);
      // tablero de herramientas colgadas
      b.pon(madM("#5a3a22"), G.caja(0.04, 0.3, 0.02), -0.5, 1.4, -0.32);
      b.pon(hierro(), G.caja(0.12, 0.035, 0.03), -0.5, 1.56, -0.32);
      b.pon(M("plastico", "#d84315"), G.cil(0.015, 0.012, 0.22, 8), -0.25, 1.4, -0.32);
      b.pon(acero(), G.extru([[-0.1, 0], [0.1, 0.1], [0.12, 0.08], [-0.08, -0.02]], 0.01), 0.1, 1.4, -0.32);
      b.pon(acero(), G.caja(0.4, 0.08, 0.002), 0.5, 1.35, -0.32, { rz: 0.1 });
      // tornillo de banco
      b.pon(M("pintura", "#2e5c9a"), G.caja(0.16, 0.1, 0.12, 0.01), 0.6, 0.95, 0.25);
      b.pon(acero(), G.cil(0.008, 0.008, 0.2, 8), 0.6, 0.94, 0.36, { rx: PI / 2 });
      b.superficie = { y: 0.9, ancho: 1.6, fondo: 0.7 };
    } else if (t === "caballete") {
      const mad = madM("#c99a62");
      b.pon(mad, G.caja(1.0, 0.09, 0.09), 0, 0.72, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(mad, G.barra([sx * 0.4, 0.7, 0], [sx * 0.46, 0, sz * 0.3], 0.025), 0, 0, 0);
      for (const sx of [-1, 1]) b.pon(mad, G.caja(0.03, 0.18, 0.5), sx * 0.44, 0.25, 0);
      b.superficie = { y: 0.765, ancho: 1.0, fondo: 0.09 };
    } else if (t === "tornillo_banco") {
      const mt = M("pintura", c);
      b.pon(mt, G.caja(0.16, 0.03, 0.14, 0.01), 0, 0.015, 0);
      b.pon(mt, G.caja(0.18, 0.1, 0.06, 0.01), 0, 0.08, -0.04);
      b.pon(mt, G.caja(0.18, 0.1, 0.05, 0.01), 0, 0.08, 0.07);
      b.pon(acero(), G.caja(0.14, 0.02, 0.004), 0, 0.12, 0.045);
      b.pon(acero(), G.cil(0.012, 0.012, 0.22, 10), 0, 0.06, 0.15, { rx: PI / 2 });
      b.pon(acero(), G.cil(0.006, 0.006, 0.18, 8), 0, 0.06, 0.25, { rz: PI / 2 });
    } else if (t === "yunque") {
      const mt = hierro();
      b.pon(mt, G.caja(0.24, 0.06, 0.2, 0.01), 0, 0.03, 0);
      b.pon(mt, G.caja(0.14, 0.12, 0.1, 0.01), 0, 0.12, 0);
      b.pon(mt, G.caja(0.32, 0.08, 0.13, 0.01), -0.03, 0.22, 0);
      b.pon(mt, G.cono(0.045, 0.2, 12), 0.22, 0.235, 0, { rz: -PI / 2, s: [1, 1, 1.3] });
      b.pon(madM("#7a5230"), G.cil(0.2, 0.22, 0.4, 16), 0, -0.2, 0);
    } else if (t === "escalera_tijera") {
      const mt = M(p.mat || "metal", p.color || "#c0c4c8", { r: 0.35 }), H = p.alto ?? 1.5, n = Math.round(H / 0.28);
      for (const sx of [-1, 1]) {
        b.pon(mt, G.barra([sx * 0.22, 0, 0.3], [sx * 0.18, H, 0.02], 0.022), 0, 0, 0);
        b.pon(mt, G.barra([sx * 0.22, 0, -0.35], [sx * 0.18, H - 0.05, -0.03], 0.018), 0, 0, 0);
      }
      for (let i = 1; i < n; i++) { const k = i / n; b.pon(mt, G.caja(0.4 - k * 0.08, 0.02, 0.1), 0, k * H, 0.3 - k * 0.28); }
      b.pon(M("plastico", "#e65100"), G.caja(0.4, 0.06, 0.2, 0.02), 0, H, 0.0);
    } else if (t === "escalera") {
      const mt = M(p.mat || "metal", p.color || "#c0c4c8", { r: 0.35 }), H = p.alto ?? 3.0, n = Math.round(H / 0.3), inc = 0.25;
      for (const sx of [-1, 1]) b.pon(mt, G.caja(0.06, H, 0.025), sx * 0.22, H / 2 * Math.cos(inc), -H / 2 * Math.sin(inc), { rx: -inc });
      for (let i = 1; i <= n; i++) { const y = (i - 0.5) * (H / n); b.pon(mt, G.cil(0.015, 0.015, 0.44, 8), 0, y * Math.cos(inc), -y * Math.sin(inc), { rz: PI / 2 }); }
    } else if (t === "balde") {
      const mt = M(p.mat || "plastico", c);
      b.pon(mt, G.torno(hueco([[0.11, 0], [0.13, 0.26], [0.135, 0.27]], 0.004), 24), 0, 0, 0);
      b.pon(M("metal", "#9ea3a9"), G.toro(0.135, 0.004, 4, 20, PI), 0, 0.26, 0, { rz: 0 });
      if (p.agua) b.pon(M("agua", "#7fb0c8"), G.cil(0.122, 0.122, 0.004, 24), 0, 0.2, 0);
      b.agarre = { pos: [0, 0.39, 0], eje: [1, 0, 0] };
    } else if (t === "pintura") {
      const mt = M("metal", "#c9ccd0", { r: 0.3 });
      b.pon(mt, G.cil(0.09, 0.09, 0.19, 24), 0, 0.095, 0);
      b.pon(M("papel", c), G.cil(0.0905, 0.0905, 0.12, 24, true), 0, 0.09, 0);
      b.pon(M("papel", "#ffffff"), G.cil(0.091, 0.091, 0.03, 24, true), 0, 0.09, 0);
      if (p.abierta) {
        b.pon(M("pintura", c), G.cil(0.085, 0.085, 0.002, 24), 0, 0.185, 0);
        b.pon(mt, G.cil(0.092, 0.092, 0.008, 24), 0.14, 0.004, 0.06);
      } else b.pon(mt, G.cil(0.092, 0.092, 0.008, 24), 0, 0.194, 0);
      b.pon(M("metal", "#9ea3a9"), G.toro(0.09, 0.003, 4, 20, PI), 0, 0.17, 0, { rz: -0.4 });
      b.agarre = { pos: [0, 0.28, 0], eje: [1, 0, 0] };
    } else if (t === "rodillo_pintura") {
      const bt = M("plastico", "#555");
      b.pon(bt, G.extru([[-0.15, 0], [0.15, 0], [0.13, 0.04], [-0.1, 0.06], [-0.15, 0.04]], 0.32, 0.005), 0, 0.0, 0, { ry: PI / 2 });
      b.pon(M("pintura", c), G.caja(0.28, 0.004, 0.16), 0.0, 0.012, 0.03);
      b.pon(M("tela", "#f0ece2"), G.cil(0.03, 0.03, 0.22, 14), 0, 0.095, -0.06, { rz: PI / 2 });
      b.pon(acero(), G.tubo([[0.115, 0.095, -0.06], [0.14, 0.095, -0.06], [0.14, 0.12, 0.05], [0.0, 0.14, 0.14]], 0.004, 16, 5), 0, 0, 0);
      b.pon(M("plastico", "#e65100"), G.cil(0.015, 0.015, 0.12, 10), 0, 0.15, 0.2, { rx: PI / 2 - 0.2 });
    } else if (t === "brocha") {
      b.pon(madM("#c99a62"), G.caja(0.14, 0.014, 0.028, 0.006), -0.08, 0.014, 0);
      b.pon(acero(), G.caja(0.03, 0.024, 0.07, 0.003), 0.02, 0.014, 0);
      b.pon(M("pelaje", "#3a2a1a"), G.caja(0.06, 0.02, 0.068, 0.004), 0.065, 0.014, 0);
      b.agarre = { pos: [-0.09, 0.014, 0], eje: [1, 0, 0] };
    } else if (t === "cuerda") {
      const mt = M("tela", c === "#c62828" ? "#c9a46a" : c);
      for (let i = 0; i < 7; i++) b.pon(mt, G.toro(0.13 - (i % 3) * 0.01, 0.011, 6, 28), 0, 0.011 + i * 0.016, 0, { rx: PI / 2, rz: i * 0.4 });
      b.pon(mt, G.tubo([[0.12, 0.012, 0], [0.2, 0.012, 0.05], [0.26, 0.012, 0.15]], 0.011, 10, 6), 0, 0, 0);
      b.agarre = { pos: [0, 0.12, 0], eje: [0, 1, 0] };
    } else if (t === "cadena") {
      const mt = hierro();
      for (let i = 0; i < 16; i++) b.pon(mt, G.toro(0.016, 0.004, 5, 12), -0.22 + i * 0.028, 0.012, 0.02 * Math.sin(i * 0.5), { rx: i % 2 ? 0 : PI / 2, s: [1.4, 1, 1] });
      b.agarre = { pos: [-0.22, 0.012, 0], eje: [1, 0, 0] };
    } else if (t === "caja_clavos") {
      b.pon(M("papel", c), G.caja(0.1, 0.06, 0.07), 0, 0.03, 0);
      for (let i = 0; i < 9; i++) {
        b.pon(acero(), G.cil(0.0015, 0.0015, 0.06, 4), -0.05 + R() * 0.1 + 0.12, 0.002, -0.03 + R() * 0.06, { rz: PI / 2, ry: R() * 3 });
        b.pon(acero(), G.cil(0.004, 0.004, 0.0015, 8), 0.07 + R() * 0.0, 0.004, -0.03 + i * 0.007);
      }
      for (let i = 0; i < 12; i++) b.pon(acero(), G.cil(0.004, 0.004, 0.0015, 8), -0.04 + (i % 4) * 0.025, 0.061, -0.025 + Math.floor(i / 4) * 0.025);
    } else if (t === "esponja") {
      b.pon(M("plastico", "#f2c230", { r: 0.95 }), G.caja(0.1, 0.03, 0.065, 0.008), 0, 0.015, 0);
      b.pon(M("plastico", "#2e7d32", { r: 0.95 }), G.caja(0.1, 0.01, 0.065, 0.004), 0, 0.035, 0);
      b.agarre = { pos: [0, 0.02, 0], eje: [1, 0, 0] };
    } else if (t === "extintor") {
      const mt = M("pintura", "#c62828");
      b.pon(mt, G.torno([[0, 0], [0.075, 0], [0.08, 0.02], [0.08, 0.45], [0.06, 0.5], [0.025, 0.52], [0, 0.52]], 20), 0, 0, 0);
      b.pon(M("metal", "#2b2b2b"), G.caja(0.03, 0.06, 0.04), 0, 0.55, 0);
      b.pon(M("metal", "#2b2b2b"), G.caja(0.14, 0.012, 0.03, 0.004), 0.04, 0.585, 0, { rz: 0.15 });
      b.pon(M("goma", "#222"), G.tubo([[0.0, 0.55, 0.02], [0.08, 0.5, 0.06], [0.09, 0.3, 0.09], [0.06, 0.15, 0.09]], 0.008, 16, 6), 0, 0, 0);
      b.pon(M("papel", "#ffffff"), G.cil(0.0805, 0.0805, 0.14, 20, true), 0, 0.25, 0);
      b.agarre = { pos: [0, 0.57, 0], eje: [1, 0, 0] };
    }
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
export const PIEZAS = [
  ...lote("herr_mano", "herramientas", "mano", [
    ["martillo", "martillo", L("martillo de carpintero|hammer"), "Martillo de carpintero con mango de madera, cabeza de acero y uña.", { tipo: "martillo" }],
    ["mazo_goma", "mazo de goma", L("comba de goma|rubber mallet"), "Mazo con cabeza de goma negra y mango de madera.", { tipo: "mazo", color: "#2b2b2b" }],
    ["destornillador", "destornillador", L("desarmador|screwdriver"), "Destornillador de mango rojo y punta plana.", { tipo: "destornillador", color: "#d32f2f" }],
    ["llave_inglesa", "llave inglesa", L("llave ajustable|llave francesa|adjustable wrench|wrench"), "Llave ajustable de acero cromado.", { tipo: "llave_inglesa" }],
    ["alicate", "alicate", L("pinza|alicates|pliers"), "Alicate universal con mangos de goma.", { tipo: "alicate", color: "#e53935" }],
    ["serrucho", "serrucho", L("sierra de mano|handsaw|saw"), "Serrucho de carpintero con hoja dentada y mango de madera.", { tipo: "serrucho" }],
    ["sierra_arco", "sierra de arco", L("arco de sierra|hacksaw"), "Sierra de arco para metal con marco azul.", { tipo: "sierra_arco", color: "#1e5aa8" }],
    ["taladro", "taladro eléctrico", L("taladro inalámbrico|drill|power drill"), "Taladro eléctrico con batería y broca.", { tipo: "taladro", color: "#f2a900" }],
    ["berbiqui", "berbiquí", L("taladro manual|brace drill|hand drill"), "Taladro manual antiguo de manivela con pomo de madera.", { tipo: "berbiqui" }],
    ["wincha", "wincha", L("cinta métrica|flexómetro|metro|tape measure"), "Cinta métrica de bolsillo con la cinta amarilla un poco afuera.", { tipo: "wincha", color: "#f2c230" }],
    ["nivel", "nivel de burbuja", L("nivel|spirit level"), "Nivel de aluminio con tres burbujas.", { tipo: "nivel", color: "#f2c230" }],
    ["cepillo_carpintero", "cepillo de carpintero", L("garlopa|wood plane"), "Cepillo de carpintero de madera para alisar tablas.", { tipo: "cepillo" }],
    ["espatula_masilla", "espátula de pintor", L("espátula de masilla|putty knife"), "Espátula ancha de acero con mango de madera.", { tipo: "espatula_masilla" }],
    ["llana", "llana de albañil", L("plancha de albañil|trowel float"), "Llana de acero con asa de madera para enlucir.", { tipo: "llana" }],
    ["cincel", "cincel", L("formón|chisel"), "Cincel de carpintero con mango de madera.", { tipo: "cincel" }],
    ["candado", "candado", L("padlock|cerradura"), "Candado de bronce con arco de acero.", { tipo: "candado" }],
    ["llave_puerta", "llave", L("llave de puerta|key"), "Llave dorada de puerta.", { tipo: "llave" }],
    ["aceitera", "aceitera", L("lata de aceite|oil can"), "Aceitera de metal con pico largo y asa.", { tipo: "aceitera", color: "#2e7d32" }, "mesa"],
    ["escuadra_carpintero", "escuadra de carpintero", L("escuadra de metal|try square"), "Escuadra de carpintero con hoja de acero y mango de madera.", { tipo: "escuadra_carpintero" }],
  ]),
  ...lote("herr_largo", "herramientas", "mano", [
    ["pala", "pala", L("pala de punta|shovel"), "Pala de punta con mango largo y empuñadura en D.", { tipo: "pala", largo: 0.9, mat: "pintura", color: "#3a3d42" }],
    ["lampa", "lampa", L("lampa de obra|pala cuadrada|spade"), "Lampa de hoja ancha y recta con mango largo de madera.", { tipo: "lampa", largo: 1.25 }],
    ["rastrillo", "rastrillo", L("rastrillo de jardín|rake"), "Rastrillo de dientes de acero con mango de madera.", { tipo: "rastrillo", largo: 1.4 }],
    ["rastrillo_hojas", "rastrillo de hojas", L("escoba de jardín|leaf rake"), "Rastrillo en abanico de plástico verde para juntar hojas.", { tipo: "rastrillo_hojas", largo: 1.1 }],
    ["azadon", "azadón", L("azada|hoe"), "Azadón de hoja ancha para cavar la tierra.", { tipo: "azadon", largo: 1.2 }],
    ["pico", "pico", L("zapapico|pickaxe"), "Pico de acero de dos puntas con mango grueso de madera.", { tipo: "pico", largo: 0.9 }],
    ["escoba", "escoba", L("escoba de plástico|broom"), "Escoba de cerdas de plástico con mango largo.", { tipo: "escoba", largo: 1.2 }],
    ["escoba_paja", "escoba de paja", L("escoba de palma|straw broom"), "Escoba tradicional de paja amarrada con hilo rojo.", { tipo: "escoba_paja", largo: 1.0 }],
    ["trapeador", "trapeador", L("mopa|trapero|mop"), "Trapeador de tiras de algodón con mango.", { tipo: "trapeador", largo: 1.2 }],
    ["recogedor", "recogedor", L("pala de basura|dustpan"), "Recogedor de plástico azul con mango largo.", { tipo: "recogedor", largo: 0.8 }],
    ["barreta", "barreta", L("barra de hierro|crowbar"), "Barreta de hierro con punta para cavar.", { tipo: "barreta", largo: 1.5 }],
  ]),
  ...lote("herr_jardin", "herramientas", "suelo", [
    ["regadera", "regadera", L("regadera de jardín|watering can"), "Regadera de plástico verde con pico largo y flor.", { tipo: "regadera" }, "mano"],
    ["regadera_metal", "regadera de metal", L("regadera galvanizada|metal watering can"), "Regadera de metal galvanizado.", { tipo: "regadera", mat: "metal", color: "#b8bdc2" }, "mano"],
    ["manguera", "carrete de manguera", L("manguera|garden hose|hose reel"), "Carrete metálico con una manguera verde enrollada.", { tipo: "manguera" }],
    ["aspersor", "aspersor", L("regador|sprinkler"), "Aspersor giratorio de jardín con su manguera.", { tipo: "aspersor", color: "#f2c230" }],
    ["cortacesped", "cortacésped", L("podadora de césped|cortagrama|lawn mower"), "Cortacésped de empuje con motor, bolsa y manubrio.", { tipo: "cortacesped", color: "#c62828" }],
    ["tijera_podar", "tijera de podar", L("tijerón de jardín|hedge shears"), "Tijera de jardín de hojas largas y mangos de madera.", { tipo: "tijera_podar" }, "mano"],
    ["podadora_mano", "podadora de mano", L("tijera de poda|pruning shears|secateurs"), "Tijera de poda pequeña con mangos rojos.", { tipo: "podadora", color: "#c62828" }, "mano"],
    ["desplantador", "desplantador", L("palita de jardín|trowel"), "Palita de jardín con mango de madera.", { tipo: "desplantador" }, "mano"],
    ["guantes_jardin", "guantes de jardín", L("guantes de trabajo|gloves"), "Par de guantes de tela para el jardín.", { tipo: "guantes", color: "#7cb342" }, "mano"],
    ["macetas_apiladas", "macetas de barro apiladas", L("macetas vacías|stacked pots"), "Macetas de barro vacías, unas dentro de otras y una de costado.", { tipo: "macetas" }],
    ["saco_tierra", "saco de tierra", L("bolsa de abono|compost|bag of soil"), "Saco plástico de tierra de jardín con etiqueta.", { tipo: "saco_tierra", color: "#2e7d32" }],
    ["carretilla", "carretilla", L("carreta de obra|wheelbarrow"), "Carretilla de una rueda con batea metálica y dos mangos.", { tipo: "carretilla", color: "#2e6fb0" }],
  ]),
  ...lote("herr_taller", "herramientas", "suelo", [
    ["caja_herramientas", "caja de herramientas", L("toolbox|maletín de herramientas"), "Caja de herramientas metálica roja con asa.", { tipo: "caja_herramientas" }, "mano"],
    ["caja_herramientas_plastico", "caja de herramientas de plástico", L("plastic toolbox"), "Caja de herramientas de plástico amarillo.", { tipo: "caja_herramientas", mat: "plastico", color: "#f2a900" }, "mano"],
    ["banco_trabajo", "banco de trabajo", L("mesa de carpintero|workbench"), "Banco de carpintero con tablero de herramientas y tornillo de banco.", { tipo: "banco_trabajo" }],
    ["caballete_carpintero", "caballete de carpintero", L("burro de carpintero|sawhorse"), "Caballete de madera de cuatro patas abiertas.", { tipo: "caballete" }],
    ["tornillo_banco", "tornillo de banco", L("prensa de banco|vise"), "Tornillo de banco azul con manivela.", { tipo: "tornillo_banco", color: "#2e5c9a" }, "mesa"],
    ["yunque", "yunque", L("bigornia|anvil"), "Yunque de hierro sobre un tronco.", { tipo: "yunque" }],
    ["escalera_tijera", "escalera de tijera", L("escalera plegable|step ladder"), "Escalera de tijera de aluminio con peldaños y bandeja arriba.", { tipo: "escalera_tijera" }],
    ["escalera_madera", "escalera de madera", L("escalera de mano|escalera simple|ladder"), "Escalera de mano de madera apoyada, de tres metros.", { tipo: "escalera", mat: "madera", color: "#b98a55" }],
    ["escalera_tijera_madera", "escalera de pintor", L("escalera de madera de tijera|painter ladder"), "Escalera de tijera de madera, bajita.", { tipo: "escalera_tijera", mat: "madera", color: "#c49a62", alto: 1.0 }],
    ["balde", "balde", L("cubeta|cubo|bucket|pail"), "Balde de plástico con asa de metal.", { tipo: "balde", color: "#1e88e5" }, "mano"],
    ["balde_agua", "balde con agua", L("cubo con agua|bucket of water"), "Balde de metal lleno de agua.", { tipo: "balde", mat: "metal", color: "#b8bdc2", agua: true }, "mano"],
    ["lata_pintura", "lata de pintura", L("galón de pintura|paint can"), "Lata de pintura cerrada con etiqueta y asa.", { tipo: "pintura", color: "#1e88e5" }, "mano"],
    ["lata_pintura_abierta", "lata de pintura abierta", L("pintura abierta|open paint can"), "Lata de pintura destapada con su tapa al lado.", { tipo: "pintura", color: "#e53935", abierta: true }],
    ["rodillo_pintura", "rodillo y bandeja de pintura", L("rodillo de pintar|paint roller"), "Bandeja de pintura con un rodillo encima.", { tipo: "rodillo_pintura", color: "#43a047" }],
    ["brocha", "brocha", L("brocha de pintar|paint brush"), "Brocha de mango de madera y cerdas oscuras.", { tipo: "brocha" }, "mano"],
    ["cuerda", "rollo de cuerda", L("soga|cuerda|rope"), "Rollo de cuerda gruesa de fibra.", { tipo: "cuerda" }, "mano"],
    ["cadena", "cadena", L("chain|eslabones"), "Tramo de cadena de hierro.", { tipo: "cadena" }, "mano"],
    ["caja_clavos", "caja de clavos", L("clavos|nails"), "Caja de cartón con clavos y algunos sueltos.", { tipo: "caja_clavos", color: "#c49a62" }, "mesa"],
    ["esponja", "esponja", L("esponja de lavar|sponge"), "Esponja amarilla con fibra verde.", { tipo: "esponja" }, "mano"],
    ["extintor", "extintor", L("extinguidor|fire extinguisher"), "Extintor rojo con manguera y palanca.", { tipo: "extintor" }],
  ]),
];
export { FAMILIAS };
