/* Piezas: animales estilizados y amables (cuadrúpedos, aves, peces y mamíferos marinos, reptiles,
 * bichitos y mamíferos sentados). Cabeza hacia +Z, origen bajo el centro del cuerpo, tamaño real. */
import { THREE, G, M, PI, TAU, lote } from "./base.js";
import { palo, ovo } from "./plantas.js";

// Punto sobre la superficie de un elipsoide de radios r = [x, y, z] en la dirección d
const sup = (r, d) => { const k = 1 / Math.sqrt((d[0] / r[0]) ** 2 + (d[1] / r[1]) ** 2 + (d[2] / r[2]) ** 2); return [d[0] * k, d[1] * k, d[2] * k]; };
const OJO = () => M("plastico", "#121212", { r: 0.12 }), BRILLO = () => M("mate", "#ffffff", { r: 0.3 });
/** Ojos sobre un elipsoide de cabeza (en el marco de la cabeza) */
function ojos(b, r, re, d = [0.55, 0.32, 0.77]) {
  for (const s of [-1, 1]) {
    const p = sup(r, [s * d[0], d[1], d[2]]);
    b.pon(OJO(), G.esf(re, 10, 8), p[0], p[1], p[2]);
    b.pon(BRILLO(), G.esf(re * 0.3, 5, 4), p[0] + s * re * 0.15, p[1] + re * 0.4, p[2] + re * 0.65);
  }
}
// Parche de una esfera unitaria (manchas y rayas que calzan sobre el cuerpo)
const parche = (f0, fl, t0, tl, sg = 6) => G.propia(`parche${[f0, fl, t0, tl, sg].map((x) => (+x).toFixed(2)).join(",")}`, () => new THREE.SphereGeometry(1, sg, Math.max(2, Math.round(sg * 0.6)), f0, fl, t0, tl));
const rotX = (p, a) => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
const suma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// ── Cabeza genérica de mamífero: se arma en el marco actual (centro de la cabeza) ──
function cabezaMamifero(b, p, R, piel, sec) {
  const h = p.cabeza || [0.08, 0.08, 0.1], ho = p.hocico || [h[0] * 0.6, h[1] * 0.5, h[2] * 0.6], caida = p.caidaHocico ?? h[1] * 0.25;
  const mh = p.colorHocico ? M("mate", p.colorHocico, { r: 0.8 }) : piel;
  if (p.lanaCabeza) b.pon(M("pelaje", p.colorLana || "#efe9dc"), G.bulto(1, 21, 0.18, 1), 0, h[1] * 0.35, -h[2] * 0.15, { s: [h[0] * 1.05, h[1] * 0.85, h[2] * 0.9] });
  ovo(b, piel, 0, 0, 0, h[0], h[1], h[2], null, 14);
  const zs = h[2] * 0.7 + ho[2] * 0.55;
  ovo(b, mh, 0, -caida, zs, ho[0], ho[1], ho[2], null, 12);
  if (p.nariz !== false) b.pon(M("plastico", p.colorNariz || "#1e1a18", { r: 0.3 }), G.esf(Math.min(ho[0], ho[1]) * 0.42, 8, 6), 0, -caida + ho[1] * 0.45, zs + ho[2] * 0.88, { s: [1.15, 0.75, 0.8] });
  if (p.fosas) for (const s of [-1, 1]) b.pon(M("mate", "#2a2220"), G.esf(ho[0] * 0.14, 6, 4), s * ho[0] * 0.4, -caida + ho[1] * 0.2, zs + ho[2] * 0.95);
  ojos(b, h, Math.max(h[0], h[1]) * (p.tamOjo ?? 0.16), p.dirOjo);
  // orejas
  const o = p.orejas || "punta", t = p.tamOreja ?? h[1] * 0.8, mo = p.colorOreja ? M("pelaje", p.colorOreja) : sec && p.orejaSec ? sec : piel;
  for (const s of [-1, 1]) {
    if (o === "punta" || o === "larga") {
      const q = sup(h, [s * 0.5, 0.82, -0.2]);
      b.pon(mo, G.cono(t * (o === "larga" ? 0.24 : 0.38), t, 8), q[0] + s * t * 0.08, q[1] + t * 0.42, q[2], { rz: -s * (p.abreOreja ?? 0.25), rx: -0.12, s: [1, 1, 0.5] });
    } else if (o === "caida") {
      const q = sup(h, [s * 0.9, 0.35, -0.1]);
      ovo(b, mo, q[0] + s * t * 0.1, q[1] - t * 0.42, q[2], t * 0.13, t * 0.55, t * 0.32, { rz: s * 0.25 }, 10);
    } else if (o === "lado") {
      const q = sup(h, [s * 0.95, 0.4, -0.25]);
      ovo(b, mo, q[0] + s * t * 0.38, q[1], q[2], t * 0.45, t * 0.12, t * 0.24, { rz: s * 0.35 }, 10);
    } else if (o === "redonda") {
      const q = sup(h, [s * 0.62, 0.78, -0.12]);
      ovo(b, mo, q[0], q[1] + t * 0.15, q[2], t * 0.5, t * 0.5, t * 0.2, { rz: -s * 0.3 }, 10);
    } else if (o === "elefante") {
      const q = sup(h, [s * 0.95, 0.1, -0.3]);
      b.pon(mo, G.esf(1, 12, 10), q[0] + s * t * 0.06, q[1] - t * 0.1, q[2] - t * 0.1, { ry: s * 0.4, s: [t * 0.1, t * 0.75, t * 0.55] });
    }
  }
  // cuernos
  const cu = p.cuernos, mc = M("ceramica", p.colorCuerno || "#e8dcc0", { r: 0.5 });
  if (cu) for (const s of [-1, 1]) {
    const q = sup(h, [s * 0.45, 0.88, -0.15]), L = p.tamCuerno ?? h[1] * 1.2;
    if (cu === "vaca") b.pon(mc, G.tubo([q, suma(q, [s * L * 0.55, L * 0.1, 0]), suma(q, [s * L * 0.8, L * 0.55, L * 0.05])], h[1] * 0.08, 10, 6), 0, 0, 0);
    else if (cu === "cabra") b.pon(mc, G.tubo([q, suma(q, [s * L * 0.05, L * 0.6, -L * 0.2]), suma(q, [s * L * 0.12, L * 0.8, -L * 0.7])], h[1] * 0.07, 10, 6), 0, 0, 0);
    else if (cu === "carnero") {
      const pts = [];
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU * 0.85, rr = L * (0.5 - i * 0.03); pts.push([q[0] + s * (h[0] * 0.15 + i * 0.006), q[1] + Math.sin(a) * rr * 0.9 - rr * 0.1, q[2] - rr + Math.cos(a) * rr]); }
      b.pon(mc, G.tubo(pts, h[1] * 0.12, 24, 6), 0, 0, 0);
    } else if (cu === "ciervo") {
      const m = M("madera", "#8a6a48"), base = q, top = suma(q, [s * L * 0.35, L, -L * 0.3]);
      palo(b, m, base, top, h[1] * 0.06, h[1] * 0.035, 5);
      for (let k = 1; k <= 3; k++) { const pp = [base[0] + (top[0] - base[0]) * k / 4, base[1] + (top[1] - base[1]) * k / 4, base[2] + (top[2] - base[2]) * k / 4]; palo(b, m, pp, suma(pp, [s * L * 0.08, L * 0.35, L * 0.15]), h[1] * 0.035, h[1] * 0.02, 4); }
    } else if (cu === "jirafa") {
      palo(b, piel, q, suma(q, [s * L * 0.1, L, -L * 0.15]), h[1] * 0.09, h[1] * 0.08, 6);
      b.pon(M("pelaje", "#3a2a1e"), G.esf(h[1] * 0.12, 8, 6), q[0] + s * L * 0.1, q[1] + L, q[2] - L * 0.15);
    }
  }
  if (p.rino) {
    b.pon(mc, G.cono(ho[0] * 0.45, ho[1] * 2.2, 10), 0, -caida + ho[1] * 1.5, zs + ho[2] * 0.4, { rx: -0.35 });
    b.pon(mc, G.cono(ho[0] * 0.3, ho[1] * 1.1, 8), 0, -caida + ho[1] * 1.0, zs - ho[2] * 0.4, { rx: -0.2 });
  }
  if (p.trompa) {
    const L = p.trompa, r0 = ho[0] * 0.9;
    b.pon(piel, G.tubo([[0, -caida, zs], [0, -caida - L * 0.35, zs + L * 0.18], [0, -caida - L * 0.75, zs + L * 0.15], [0, -caida - L * 0.95, zs + L * 0.28]], r0 * 0.6, 16, 8), 0, 0, 0);
    if (p.colmillos) for (const s of [-1, 1]) b.pon(mc, G.tubo([[s * ho[0] * 0.7, -caida - ho[1] * 0.4, zs], [s * ho[0] * 0.8, -caida - L * 0.3, zs + L * 0.15], [s * ho[0] * 0.6, -caida - L * 0.38, zs + L * 0.32]], ho[0] * 0.14, 10, 6), 0, 0, 0);
  }
  if (p.melena) b.pon(M("pelaje", p.colorMelena || "#8a5228"), G.bulto(1, 17, 0.25, 2), 0, h[1] * 0.05, -h[2] * 0.35, { s: [h[0] * 1.75, h[1] * 1.75, h[2] * 1.2] });
  if (p.antifaz) for (const s of [-1, 1]) { const q = sup(h, [s * 0.55, 0.3, 0.77]); ovo(b, M("pelaje", p.antifaz), q[0] - s * 0.003, q[1] - h[1] * 0.02, q[2] - h[2] * 0.06, h[0] * 0.3, h[1] * 0.26, h[2] * 0.2, { rz: s * 0.5 }, 10); }
}

const FAMILIAS = {
  // ── Cuadrúpedos ──────────────────────────────────────────────────────────
  cuadrupedo(b, p, R) {
    const L = p.largo ?? 0.6, Hc = p.alto ?? 0.55, W = p.ancho ?? L * 0.4, D = p.panza ?? L * 0.45, pose = p.pose || "parado";
    const piel = M(p.mat || "pelaje", p.color || "#a8743e"), sec = M("pelaje", p.color2 || "#2a2420"), patasM = p.colorPatas ? M("pelaje", p.colorPatas) : piel;
    const rp = p.pata ?? W * 0.16, rpb = p.pataAbajo ?? rp * 0.6;
    const tilt = pose === "sentado" ? (p.inclina ?? 0.75) : 0;
    let yc = pose === "echado" ? D * 0.48 : Hc - D / 2;
    if (pose === "sentado") yc = (L / 2) * Math.sin(tilt) * 0.8 + (D / 2) * Math.cos(tilt) + 0.01;
    const C = [0, yc, pose === "sentado" ? -L * 0.12 : 0];
    const mundo = (q) => suma(C, rotX(q, -tilt));
    // cuerpo
    b.en(C[0], C[1], C[2], { rx: -tilt }, () => {
      if (p.lana) {
        b.pon(M("pelaje", p.colorLana || "#efe9dc"), G.bulto(1, 7, 0.14, 2), 0, D * 0.04, 0, { s: [W * 0.62, D * 0.6, L * 0.58] });
      } else {
        ovo(b, piel, 0, 0, 0, W / 2, D / 2, L / 2, null, 16);
        ovo(b, piel, 0, D * 0.04, L * 0.27, W * 0.5, D * 0.53, L * 0.24, null, 12);
        ovo(b, piel, 0, D * 0.02, -L * 0.28, W * 0.48, D * 0.5, L * 0.24, null, 12);
      }
      if (p.vientre) ovo(b, M("pelaje", p.vientre), 0, -D * 0.16, 0, W * 0.44, D * 0.38, L * 0.44, null, 12);
      if (p.ubre) { ovo(b, M("mate", "#e8a8a8", { r: 0.6 }), 0, -D * 0.45, -L * 0.2, W * 0.2, D * 0.14, L * 0.1, null, 10); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.pon(M("mate", "#e8a8a8", { r: 0.6 }), G.cil(0.012, 0.01, 0.06, 6), sx * W * 0.08, -D * 0.6, -L * 0.2 + sz * L * 0.04); }
      // manchas y rayas: parches sobre la misma esfera unitaria del cuerpo
      if (p.manchas) {
        const n = p.manchas, tam = p.tamMancha ?? 0.5;
        for (let i = 0; i < n; i++) {
          const f0 = R() * TAU, t0 = 0.25 + R() * 1.5, fl = tam * (0.6 + R() * 0.6), tl = tam * 0.6 * (0.6 + R() * 0.6);
          b.pon(sec, parche(f0, fl, t0, tl), 0, 0, 0, { s: [W / 2 * 1.012, D / 2 * 1.012, L / 2 * 1.012] });
        }
      }
      if (p.rayas) {
        const n = p.rayas;
        for (let i = 0; i < n; i++) {
          const t0 = 0.35 + (i / n) * (PI - 0.7);
          b.pon(sec, parche(0, TAU, t0, (PI - 0.7) / n * 0.45, 14), 0, 0, 0, { rx: PI / 2, s: [W / 2 * 1.012, L / 2 * 1.012, D / 2 * 1.012] });
        }
      }
      if (p.jorobas) {
        const zz = p.jorobas === 2 ? [L * 0.2, -L * 0.18] : [0];
        for (const z of zz) ovo(b, piel, 0, D * 0.42, z, W * 0.32, D * 0.42, L * 0.2, null, 12);
      }
      if (p.puas) for (let i = 0; i < p.puas; i++) {
        const a = R() * PI, t = 0.15 + R() * 1.6, d = [Math.cos(a) * Math.sin(t) * 0.95, Math.sin(a) * Math.sin(t), Math.cos(t)];
        if (d[1] < -0.1) continue;
        const q = sup([W / 2, D / 2, L / 2], d), nn = new THREE.Vector3(d[0] / W, d[1] / D, d[2] / L).normalize(), tgt = suma(q, [nn.x - 0, nn.y, nn.z - 0.6], L * 0.22);
        palo(b, M("pelaje", p.colorPuas || "#5a4636"), q, tgt, L * 0.025, L * 0.004, 4);
      }
      // cola
      const ct = p.cola || "fina", cl = p.largoCola ?? L * 0.5, base = [0, D * 0.2, -L * 0.49];
      const mcola = p.colaSec ? sec : piel;
      if (ct === "fina") {
        b.pon(mcola, G.tubo([base, suma(base, [0, -cl * 0.15, -cl * 0.25]), suma(base, [0, -cl * 0.6, -cl * 0.32]), suma(base, [0, -cl * 0.95, -cl * 0.3])], Math.max(0.004, W * 0.03), 12, 5), 0, 0, 0);
        if (p.borla) ovo(b, sec, 0, base[1] - cl * 0.95, base[2] - cl * 0.3, W * 0.07, cl * 0.13, W * 0.07, null, 8);
      } else if (ct === "arriba") {
        b.pon(mcola, G.tubo([base, suma(base, [0, cl * 0.25, -cl * 0.35]), suma(base, [0, cl * 0.7, -cl * 0.45]), suma(base, [0, cl * 0.9, -cl * 0.3])], Math.max(0.006, W * 0.07), 12, 6), 0, 0, 0);
      } else if (ct === "pelo") {
        b.pon(sec, G.tubo([base, suma(base, [0, -cl * 0.25, -cl * 0.25]), suma(base, [0, -cl * 0.7, -cl * 0.3]), suma(base, [0, -cl, -cl * 0.25])], W * 0.09, 12, 6), 0, 0, 0);
        ovo(b, sec, 0, base[1] - cl * 0.6, base[2] - cl * 0.32, W * 0.12, cl * 0.4, W * 0.14, { rx: 0.2 }, 10);
      } else if (ct === "esponjosa") {
        ovo(b, mcola, 0, base[1] - cl * 0.1, base[2] - cl * 0.45, W * 0.22, W * 0.22, cl * 0.5, { rx: 0.35 }, 12);
        if (p.puntaCola) ovo(b, M("pelaje", p.puntaCola), 0, base[1] - cl * 0.33, base[2] - cl * 0.9, W * 0.13, W * 0.13, cl * 0.12, { rx: 0.35 }, 8);
      } else if (ct === "corta") {
        ovo(b, p.colorColaCorta ? M("pelaje", p.colorColaCorta) : piel, 0, base[1], base[2] - cl * 0.08, cl * 0.12, cl * 0.14, cl * 0.12, null, 8);
      }
    });
    // patas
    const legX = W * (p.abrePatas ?? 0.28), legZ = L * 0.31;
    const pezuna = p.pezuna ? M("plastico", "#2a2420", { r: 0.5 }) : null;
    const pie = (x, z) => {
      if (pezuna) b.pon(pezuna, G.cil(rpb * 1.15, rpb * 1.3, rpb * 1.1, 8), x, rpb * 0.55, z);
      else ovo(b, patasM, x, rpb * 0.9, z + rpb * 0.6, rpb * 1.25, rpb * 0.9, rpb * 1.7, null, 8);
    };
    if (pose === "parado") {
      for (const sz of [1, -1]) for (const sx of [-1, 1]) {
        const x = sx * legX, z = sz * legZ, top = yc - D * 0.05, rod = top * (sz > 0 ? 0.42 : 0.46);
        const dz = sz < 0 ? -L * 0.035 : 0;
        palo(b, patasM, [x, top, z], [x, rod, z + dz], rp, rp * 0.72, 8);
        palo(b, patasM, [x, rod, z + dz], [x, pezuna ? rpb * 1.1 : rpb * 0.9, z], rp * 0.68, rpb, 8);
        if (sz < 0 && !p.lana) ovo(b, piel, x * 1.05, top - D * 0.06, z, W * 0.2, D * 0.36, L * 0.15, null, 10);
        pie(x, z);
      }
    } else if (pose === "echado") {
      for (const sx of [-1, 1]) {
        ovo(b, patasM, sx * W * 0.32, rp * 0.9, L * 0.5, rp * 1.1, rp * 0.9, L * 0.2, null, 10);
        ovo(b, p.lana ? M("pelaje", p.colorLana || "#efe9dc") : piel, sx * W * 0.42, D * 0.28, -L * 0.25, W * 0.18, D * 0.3, L * 0.22, null, 10);
        ovo(b, patasM, sx * W * 0.35, rp * 0.8, -L * 0.1, rp, rp * 0.8, L * 0.12, null, 8);
      }
    } else if (pose === "sentado") {
      for (const sx of [-1, 1]) {
        const hom = mundo([sx * legX, -D * 0.05, L * 0.32]);
        palo(b, patasM, hom, [hom[0], rpb, hom[2] + L * 0.04], rp, rpb, 8);
        pie(hom[0], hom[2] + L * 0.04);
        const cad = mundo([sx * W * 0.36, -D * 0.05, -L * 0.3]);
        ovo(b, piel, cad[0], Math.max(D * 0.34, cad[1] * 0.75), cad[2] + L * 0.05, W * 0.2, D * 0.38, L * 0.24, null, 10);
        pie(sx * W * 0.32, cad[2] + L * 0.3);
      }
    }
    // cuello y cabeza
    const c = p.cuello || { largo: L * 0.2, ang: 0.9, r: W * 0.25 }, ang = c.ang - tilt * 0.7;
    const S = mundo([0, D * 0.18, L * 0.38]), dir = [0, Math.cos(ang), Math.sin(ang)], Hp = suma(S, dir, c.largo);
    if (p.lanaCuello) palo(b, M("pelaje", p.colorLana || "#efe9dc"), suma(S, dir, -c.r * 0.5), Hp, c.r * 1.25, c.r * 1.05, 10);
    else palo(b, piel, S, Hp, c.r, c.r * (c.fin ?? 0.75), 10);
    if (p.crin) {
      const n = 9;
      for (let i = 0; i < n; i++) { const q = suma(suma(S, dir, (c.largo * (i + 0.5)) / n), [0, Math.sin(ang), -Math.cos(ang)], c.r * 0.85); ovo(b, sec, 0, q[1], q[2], c.r * 0.22, c.r * 0.5, c.largo / n * 0.7, { rx: ang - PI / 2 }, 6); }
    }
    const h = p.cabeza || [0.08, 0.08, 0.1];
    b.en(Hp[0], Hp[1] + h[1] * 0.3, Hp[2] + h[2] * 0.25, { rx: p.cabezaInc ?? 0.15, ry: p.giraCabeza ?? 0 }, () => cabezaMamifero(b, p, R, piel, sec));
    b.extra.lomo = [0, Hc, 0];
  },

  // ── Aves ────────────────────────────────────────────────────────────────
  ave(b, p, R) {
    const L = p.largo ?? 0.3, W = p.ancho ?? L * 0.5, D = p.alto ?? L * 0.55, e = p.erguido ?? 0.3, lp = p.patas ?? L * 0.4, vuelo = !!p.vuelo;
    const cuerpo = M("pelaje", p.color || "#c9a06a"), ala = M("pelaje", p.color2 || p.color || "#8a6a40"), pico = M("plastico", p.colorPico || "#e8a22a", { r: 0.45 }), patasM = M("plastico", p.colorPatas || p.colorPico || "#e8a22a", { r: 0.6 });
    const yc = vuelo ? D : lp + D * 0.42;
    const C = [0, yc, 0];
    const mundo = (q) => suma(C, rotX(q, -e));
    b.en(0, yc, 0, { rx: -e }, () => {
      ovo(b, cuerpo, 0, 0, 0, W / 2, D / 2, L / 2, null, 14);
      if (p.pecho) ovo(b, M("pelaje", p.pecho), 0, -D * 0.08, L * 0.16, W * 0.44, D * 0.42, L * 0.38, null, 12);
      // cola
      const ct = p.cola || "corta", cl = p.largoCola ?? L * 0.35, mc = p.colorCola ? M("pelaje", p.colorCola) : ala;
      if (ct === "corta") b.pon(mc, G.cono(W * 0.3, cl, 6), 0, D * 0.08, -L / 2 - cl * 0.3, { rx: -PI / 2 - 0.35, s: [1, 1, 0.35] });
      else if (ct === "larga") b.pon(mc, G.cono(W * 0.22, cl, 6), 0, -D * 0.05, -L / 2 - cl * 0.45, { rx: -PI / 2 + 0.15, s: [1, 1, 0.3] });
      else if (ct === "arriba") b.pon(mc, G.cono(W * 0.25, cl, 6), 0, D * 0.22, -L / 2 - cl * 0.2, { rx: -PI / 2 - 0.9, s: [1, 1, 0.35] });
      else if (ct === "abanico") for (let i = 0; i < 11; i++) { const a = -1.3 + (i / 10) * 2.6; b.en(0, D * 0.15, -L * 0.42, { rx: -0.35 + e * 0.9, rz: a }, () => ovo(b, i % 2 ? mc : M("pelaje", p.colorCola2 || "#5a3a22"), 0, cl * 0.5, -0.0, W * 0.1, cl * 0.5, W * 0.03, null, 8)); }
      else if (ct === "gallo") for (let i = 0; i < 5; i++) b.pon(mc, G.tubo([[0, D * 0.2, -L * 0.42], [0, D * 0.7 + i * 0.02, -L * 0.55 - i * 0.03], [0, D * 0.6 - i * 0.05, -L * 0.85 - i * 0.03], [0, D * 0.1 - i * 0.04, -L * 0.95]], W * 0.06, 12, 4), (i - 2) * W * 0.04, 0, 0);
      // alas plegadas
      if (!vuelo && p.alas !== false) for (const s of [-1, 1]) ovo(b, ala, s * W * 0.43, D * 0.06, -L * 0.04, W * 0.12, D * 0.36, L * 0.43, { ry: s * 0.06, rx: 0.08 }, 10);
    });
    // alas abiertas (en vuelo o batiendo)
    if (vuelo || p.alasArriba) {
      const env = p.envergadura ?? L * 2.2, cuerda = p.cuerda ?? L * 0.45;
      for (const s of [-1, 1]) b.en(s * W * 0.3, yc + D * 0.1, L * 0.05, { rz: s * (p.alasArriba ? 1.1 : 0.12), ry: 0 }, () => {
        const sh = [[0, cuerda * 0.5], [env * 0.25, cuerda * 0.55], [env * 0.45, cuerda * 0.4], [env * 0.5, 0], [env * 0.46, -cuerda * 0.35], [env * 0.3, -cuerda * 0.55], [env * 0.15, -cuerda * 0.6], [0, -cuerda * 0.5]];
        if (p.dedos) { sh.splice(3, 1, [env * 0.5, cuerda * 0.2], [env * 0.42, cuerda * 0.05], [env * 0.5, -cuerda * 0.05], [env * 0.42, -cuerda * 0.15], [env * 0.48, -cuerda * 0.25]); }
        b.pon(ala, G.extru(sh, Math.max(0.004, cuerda * 0.05), 0, null, 2), 0, 0, 0, { rx: -PI / 2, s: [s, 1, 1] });
        if (p.puntaAla) b.pon(M("pelaje", p.puntaAla), G.extru([[env * 0.3, cuerda * 0.45], [env * 0.5, cuerda * 0.2], [env * 0.5, -cuerda * 0.3], [env * 0.3, -cuerda * 0.56]], Math.max(0.004, cuerda * 0.05) * 1.3, 0, null, 2), 0, 0, 0, { rx: -PI / 2, s: [s, 1, 1] });
      });
    }
    // patas
    if (!vuelo) for (const s of [-1, 1]) {
      const cad = mundo([s * W * 0.2, -D * 0.3, -L * 0.05]), x = cad[0], z = cad[2];
      palo(b, patasM, cad, [x, 0.01, z], Math.max(0.0025, L * 0.025), Math.max(0.002, L * 0.018), 5);
      if (p.palmeado) b.pon(patasM, G.extru([[0, 0], [-L * 0.09, L * 0.13], [L * 0.09, L * 0.13]], 0.004), x, 0.002, z, { rx: PI / 2 });
      else for (const a of [-0.5, 0, 0.5, PI]) palo(b, patasM, [x, 0.004, z], [x + Math.sin(a) * L * 0.1, 0.004, z + Math.cos(a) * L * (a === PI ? 0.06 : 0.1)], Math.max(0.002, L * 0.012), Math.max(0.0015, L * 0.008), 4);
    }
    // cuello y cabeza
    const cl = p.cuello ?? 0, hr = p.cabeza ?? L * 0.22, base = mundo([0, D * 0.25, L * 0.38]);
    let cab;
    if (cl > 0) {
      const ese = p.ese ?? 0;
      const pts = [base, suma(base, [0, cl * 0.45, cl * (0.2 + ese * 0.15)]), suma(base, [0, cl * 0.8, cl * (0.05 - ese * 0.3)]), suma(base, [0, cl, cl * (0.18 + ese * 0.05)])];
      b.pon(p.colorCuello ? M("pelaje", p.colorCuello) : cuerpo, G.tubo(pts, p.grosorCuello ?? hr * 0.45, 16, 8), 0, 0, 0);
      cab = pts[3];
    } else cab = suma(base, [0, hr * 0.5, hr * 0.2]);
    const mcab = p.colorCabeza ? M("pelaje", p.colorCabeza) : cuerpo;
    b.en(cab[0], cab[1], cab[2], { rx: p.picoAbajo ?? 0 }, () => {
      const hrz = hr * (p.cabezaLarga ?? 1.05);
      ovo(b, mcab, 0, 0, 0, hr * 0.85, hr, hrz, null, 12);
      if (p.cara) ovo(b, M("pelaje", p.cara), 0, 0, hr * 0.35, hr * 0.8, hr * 0.85, hr * 0.7, null, 12);
      const pt = p.pico || "corto", pl = p.largoPico ?? hr * 0.9;
      if (pt === "corto") b.pon(pico, G.cono(hr * 0.28, pl, 8), 0, -hr * 0.05, hrz + pl * 0.4, { rx: PI / 2 });
      else if (pt === "largo") b.pon(pico, G.cono(hr * 0.15, pl, 8), 0, -hr * 0.05, hrz + pl * 0.45, { rx: PI / 2 + 0.05 });
      else if (pt === "pato") { ovo(b, pico, 0, -hr * 0.2, hrz + pl * 0.35, hr * 0.4, hr * 0.13, pl * 0.55, null, 10); }
      else if (pt === "gancho") { b.pon(pico, G.tubo([[0, hr * 0.15, hrz * 0.75], [0, hr * 0.1, hrz + pl * 0.45], [0, -hr * 0.2, hrz + pl * 0.6], [0, -hr * 0.45, hrz + pl * 0.4]], hr * 0.18, 10, 6), 0, 0, 0); ovo(b, pico, 0, -hr * 0.1, hrz * 0.95, hr * 0.3, hr * 0.32, hr * 0.32, null, 8); }
      else if (pt === "tucan") { ovo(b, pico, 0, -hr * 0.05, hrz + pl * 0.45, hr * 0.38, hr * 0.5, pl * 0.55, { rx: 0.15 }, 12); b.pon(M("plastico", "#1a1a1a"), G.esf(hr * 0.2, 6, 4), 0, -hr * 0.12, hrz + pl * 0.95, { s: [1.2, 1.5, 0.8] }); }
      else if (pt === "flamenco") b.pon(pico, G.tubo([[0, 0, hrz * 0.7], [0, -hr * 0.1, hrz + pl * 0.4], [0, -hr * 0.6, hrz + pl * 0.6], [0, -hr * 0.9, hrz + pl * 0.5]], hr * 0.2, 10, 6), 0, 0, 0);
      ojos(b, [hr * 0.85, hr, hrz], hr * (p.tamOjo ?? 0.17), p.dirOjo || [0.62, 0.3, 0.68]);
      if (p.cresta) for (let i = 0; i < 4; i++) b.pon(M("mate", "#d8201e", { r: 0.5 }), G.esf(hr * (0.24 - i * 0.03), 8, 6), 0, hr * 0.95, hrz * (0.45 - i * 0.32), { s: [0.45, 1, 0.8] });
      if (p.barba) ovo(b, M("mate", "#d8201e", { r: 0.5 }), 0, -hr * 0.6, hrz * 0.75, hr * 0.15, hr * 0.32, hr * 0.15, null, 8);
      if (p.penacho) for (const s of [-1, 1]) b.pon(mcab, G.cono(hr * 0.15, hr * 0.6, 6), s * hr * 0.5, hr * 0.85, -hr * 0.1, { rz: -s * 0.4 });
      if (p.collar) b.pon(M("pelaje", p.collar), G.toro(hr * 0.9, hr * 0.32, 6, 14), 0, -hr * 0.85, -hr * 0.4, { rx: PI / 2 + 0.4 });
    });
  },

  // ── Peces y mamíferos marinos ─────────────────────────────────────────────
  pez(b, p, R) {
    const t = p.tipo || "pez", L = p.largo ?? 0.25, W = p.ancho ?? L * 0.18, D = p.alto ?? L * 0.38;
    const piel = M(p.mat || "fruta", p.color || "#e8822a", { r: 0.35 }), aleta = M("fruta", p.color2 || p.color || "#e8822a", { r: 0.5 }), vientre = p.vientre ? M("fruta", p.vientre, { r: 0.4 }) : null;
    const yc = t === "foca" ? D * 0.45 : D * 0.6;
    b.en(0, yc, 0, null, () => {
      if (t === "foca") {
        b.pon(piel, G.torno([[0, -L * 0.5], [D * 0.18, -L * 0.45], [D * 0.42, -L * 0.15], [D * 0.5, L * 0.08], [D * 0.4, L * 0.28], [0, L * 0.32]], 16), 0, 0, 0, { rx: PI / 2, s: [W / D, 1, 1] });
        const cab = [0, D * 0.5 + (p.erguida ? L * 0.15 : 0), L * 0.38];
        palo(b, piel, [0, 0, L * 0.22], cab, D * 0.36, D * 0.28, 10);
        b.en(cab[0], cab[1], cab[2], null, () => {
          const h = [D * 0.3, D * 0.28, D * 0.34];
          ovo(b, piel, 0, 0, 0, ...h, null, 12);
          ovo(b, piel, 0, -h[1] * 0.25, h[2] * 0.85, h[0] * 0.6, h[1] * 0.5, h[2] * 0.4, null, 10);
          b.pon(M("plastico", "#1a1a1a"), G.esf(h[0] * 0.18, 6, 4), 0, -h[1] * 0.08, h[2] * 1.22);
          ojos(b, h, h[0] * 0.22, [0.5, 0.35, 0.8]);
          if (p.orejitas) for (const s of [-1, 1]) b.pon(piel, G.cono(h[0] * 0.1, h[0] * 0.25, 5), s * h[0] * 0.85, h[1] * 0.3, -h[2] * 0.1, { rz: -s * 1.2 });
        });
        for (const s of [-1, 1]) {
          b.pon(piel, G.esf(1, 10, 6), s * W * 0.55, -D * 0.35, L * 0.12, { s: [W * 0.35, D * 0.06, L * 0.12], ry: s * 0.6 });
          b.pon(piel, G.esf(1, 10, 6), s * W * 0.2, -D * 0.1, -L * 0.52, { s: [W * 0.3, D * 0.06, L * 0.12], ry: s * 0.5 });
        }
        return;
      }
      // cuerpo fusiforme a lo largo de z
      const perfil = t === "globo" ? [[0, -L * 0.5], [L * 0.32, -L * 0.3], [L * 0.45, 0], [L * 0.35, L * 0.3], [0, L * 0.45]]
        : t === "ballena" ? [[0, -L * 0.5], [D * 0.12, -L * 0.42], [D * 0.35, -L * 0.15], [D * 0.5, L * 0.12], [D * 0.5, L * 0.3], [D * 0.35, L * 0.45], [0, L * 0.5]]
        : t === "delfin" ? [[0, -L * 0.5], [D * 0.12, -L * 0.42], [D * 0.42, -L * 0.1], [D * 0.5, L * 0.1], [D * 0.36, L * 0.3], [D * 0.15, L * 0.38], [D * 0.08, L * 0.5], [0, L * 0.5]]
        : [[0, -L * 0.42], [D * 0.15, -L * 0.36], [D * 0.45, -L * 0.1], [D * 0.5, L * 0.08], [D * 0.35, L * 0.32], [0, L * 0.45]];
      const kx = t === "globo" ? 1 : W / D;
      b.pon(piel, G.torno(perfil, 16), 0, 0, 0, { rx: PI / 2, s: [kx, 1, t === "globo" ? 1 : 1] });
      if (vientre) b.pon(vientre, G.torno(perfil.map(([r, z]) => [r * 0.96, z]), 16), 0, t === "globo" ? -L * 0.09 : -D * 0.12, 0.004, { rx: PI / 2, s: [kx * 0.98, 1, 0.92] });
      const zt = t === "globo" ? -L * 0.45 : -L * 0.42, sigue = t === "ballena" || t === "delfin";
      if (sigue) {
        // aleta caudal horizontal y aleta dorsal
        b.pon(aleta, G.extru([[0, 0], [L * 0.16, -L * 0.1], [L * 0.2, -L * 0.04], [L * 0.04, L * 0.01], [-L * 0.04, L * 0.01], [-L * 0.2, -L * 0.04], [-L * 0.16, -L * 0.1]], D * 0.06, 0, null, 2), 0, 0, -L * 0.5, { rx: PI / 2 });
        if (t === "delfin") b.pon(aleta, G.extru([[0, 0], [L * 0.12, 0], [-L * 0.02, D * 0.38]], W * 0.12), 0, D * 0.42, -L * 0.02, { ry: PI / 2 });
        else b.pon(aleta, G.extru([[0, 0], [L * 0.05, 0], [-L * 0.02, D * 0.12]], W * 0.08), 0, D * 0.46, -L * 0.25, { ry: PI / 2 });
        for (const s of [-1, 1]) b.pon(aleta, G.esf(1, 8, 6), s * W * 0.5, -D * 0.25, L * 0.18, { s: [W * 0.4, D * 0.05, L * (t === "ballena" ? 0.15 : 0.08)], ry: s * 0.7, rz: s * 0.4 });
        ojos(b, [W * 0.5, D * 0.5, L * 0.5], D * 0.05, [0.85, 0.05, 0.5]);
        return;
      }
      // aleta caudal vertical
      const cola = p.colaLarga ? [[0, 0], [-L * 0.35, D * 0.55], [-L * 0.28, 0], [-L * 0.35, -D * 0.55]] : [[0, 0], [-L * 0.22, D * 0.42], [-L * 0.17, 0], [-L * 0.22, -D * 0.42]];
      b.pon(aleta, G.extru(cola, W * 0.12, 0, null, 2), 0, 0, zt + L * 0.02, { ry: -PI / 2 });
      // dorsal y ventral
      const alto = t === "angel" ? D * 1.1 : D * 0.35;
      b.pon(aleta, G.extru([[L * 0.12, 0], [-L * 0.18, 0], [-L * 0.25, alto]], W * 0.1, 0, null, 2), 0, D * 0.42, 0, { ry: -PI / 2 });
      b.pon(aleta, G.extru([[L * 0.05, 0], [-L * 0.18, 0], [-L * 0.25, -alto * (t === "angel" ? 1 : 0.6)]], W * 0.1, 0, null, 2), 0, -D * 0.42, 0, { ry: -PI / 2 });
      for (const s of [-1, 1]) b.pon(aleta, G.extru([[0, 0], [-L * 0.1, D * 0.12], [-L * 0.12, -D * 0.05]], 0.002), s * W * 0.45, -D * 0.1, L * 0.12, { ry: -PI / 2 + s * 0.5 });
      if (p.rayas) for (let i = 0; i < p.rayas; i++) b.pon(M("fruta", p.colorRayas || "#ffffff", { r: 0.35 }), G.cil(1, 1, L * 0.05, 16, true), 0, 0, L * (0.18 - i * 0.2), { rx: PI / 2, s: [W * 0.52 * 1.02 * (1 - i * 0.12), 1, D * 0.5 * 1.02 * (1 - i * 0.18)] });
      if (p.espinas) for (let i = 0; i < 26; i++) { const a = R() * TAU, z = (R() - 0.5) * L * 0.6, r = L * 0.45 * Math.sqrt(1 - (z / (L * 0.48)) ** 2); b.pon(M("mate", "#c8a05a"), G.cono(L * 0.015, L * 0.07, 4), Math.cos(a) * r, Math.sin(a) * r, z, { rz: a - PI / 2 }); }
      ojos(b, [t === "globo" ? L * 0.45 : W * 0.5, t === "globo" ? L * 0.45 : D * 0.5, L * 0.45], t === "globo" ? L * 0.07 : D * 0.11, [0.8, 0.25, 0.55]);
      b.pon(M("fruta", "#6a2a1a"), G.esf(D * 0.06, 6, 4), 0, -D * 0.06, L * 0.44, { s: [1.4, 0.6, 0.6] });
    });
  },

  // ── Reptiles y anfibios ──────────────────────────────────────────────────
  reptil(b, p, R) {
    const t = p.tipo, L = p.largo ?? 0.3, piel = M("fruta", p.color || "#6f8a3a", { r: 0.55 }), sec = M("fruta", p.color2 || "#5a3f28", { r: 0.6 });
    if (t === "tortuga" || t === "tortuga_marina") {
      const mar = t === "tortuga_marina", H = mar ? L * 0.22 : L * 0.38, yb = mar ? L * 0.06 : L * 0.12;
      b.pon(sec, G.torno([[0, 0], [L * 0.5, 0], [L * 0.48, H * 0.25], [L * 0.38, H * 0.7], [L * 0.2, H * 0.95], [0, H]], 18), 0, yb, 0, { s: [mar ? 0.85 : 0.8, 1, 1] });
      b.pon(M("fruta", "#c9b27a", { r: 0.6 }), G.cil(L * 0.46, L * 0.46, L * 0.03, 18), 0, yb + L * 0.01, 0, { s: [mar ? 0.85 : 0.8, 1, 1] });
      for (let i = 0; i < 7; i++) { const a = (i / 6) * TAU, d = i === 6 ? 0 : L * 0.24; b.pon(M("fruta", p.colorPlaca || "#7a5a35", { r: 0.6 }), G.cil(L * 0.1, L * 0.11, 0.004, 6), Math.cos(a) * d * 0.8, yb + (i === 6 ? H : H * 0.78), Math.sin(a) * d, { rx: i === 6 ? 0 : Math.sin(a) * 0.55, rz: i === 6 ? 0 : -Math.cos(a) * 0.55 }); }
      // cabeza, patas, cola
      b.en(0, yb + H * 0.3, L * 0.5, null, () => { palo(b, piel, [0, 0, -L * 0.05], [0, L * 0.04, L * 0.1], L * 0.07, L * 0.06, 8); ovo(b, piel, 0, L * 0.06, L * 0.15, L * 0.08, L * 0.07, L * 0.11, null, 12); ojos(b, [L * 0.08, L * 0.07, L * 0.11], L * 0.014, [0.7, 0.3, 0.6]); });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        if (mar) b.pon(piel, G.esf(1, 10, 6), sx * L * 0.42, yb + L * 0.02, sz * L * 0.25, { ry: sx * (sz > 0 ? 0.7 : 0.3), s: [L * (sz > 0 ? 0.3 : 0.16), L * 0.025, L * 0.1] });
        else ovo(b, piel, sx * L * 0.33, yb * 0.6, sz * L * 0.3, L * 0.07, yb * 0.9, L * 0.08, null, 8);
      }
      b.pon(piel, G.cono(L * 0.04, L * 0.12, 6), 0, yb + L * 0.03, -L * 0.52, { rx: -PI / 2 });
      return;
    }
    if (t === "rana") {
      const y0 = L * 0.18;
      ovo(b, piel, 0, y0 + L * 0.12, 0, L * 0.38, L * 0.25, L * 0.42, { rx: -0.45 }, 14);
      ovo(b, M("fruta", "#e6e0a0", { r: 0.6 }), 0, y0 + L * 0.05, L * 0.12, L * 0.3, L * 0.18, L * 0.3, { rx: -0.45 }, 12);
      for (const s of [-1, 1]) {
        b.en(s * L * 0.2, y0 + L * 0.38, L * 0.22, null, () => { ovo(b, piel, 0, 0, 0, L * 0.12, L * 0.11, L * 0.12, null, 10); b.pon(M("plastico", "#121212", { r: 0.12 }), G.esf(L * 0.075, 10, 8), s * L * 0.02, L * 0.03, L * 0.06); b.pon(BRILLO(), G.esf(L * 0.02, 5, 4), s * L * 0.03, L * 0.08, L * 0.12); });
        ovo(b, piel, s * L * 0.38, L * 0.12, -L * 0.15, L * 0.12, L * 0.12, L * 0.28, { ry: s * 0.3 }, 10);
        ovo(b, piel, s * L * 0.42, L * 0.03, L * 0.08, L * 0.12, L * 0.03, L * 0.2, { ry: -s * 0.3 }, 8);
        palo(b, piel, [s * L * 0.25, y0 + L * 0.05, L * 0.28], [s * L * 0.3, L * 0.02, L * 0.38], L * 0.05, L * 0.04, 6);
        ovo(b, piel, s * L * 0.31, L * 0.015, L * 0.42, L * 0.07, L * 0.015, L * 0.07, null, 8);
      }
      return;
    }
    // lagartija / iguana: cuerpo largo, cola que se afina y patas abiertas
    const y0 = L * 0.06;
    ovo(b, piel, 0, y0, 0, L * 0.09, L * 0.06, L * 0.22, null, 12);
    b.pon(piel, G.tubo([[0, y0, -L * 0.18], [L * 0.05, y0 - L * 0.02, -L * 0.4], [-L * 0.06, y0 - L * 0.04, -L * 0.6], [-L * 0.02, y0 - L * 0.045, -L * 0.8]], L * 0.04, 16, 6), 0, 0, 0);
    b.pon(piel, G.cono(L * 0.035, L * 0.12, 6), -L * 0.02, y0 - L * 0.045, -L * 0.86, { rx: -PI / 2 });
    b.en(0, y0 + L * 0.02, L * 0.27, null, () => { ovo(b, piel, 0, 0, 0, L * 0.06, L * 0.045, L * 0.1, null, 12); ojos(b, [L * 0.06, L * 0.045, L * 0.1], L * 0.014, [0.75, 0.4, 0.4]); });
    if (p.cresta) for (let i = 0; i < 10; i++) b.pon(sec, G.cono(L * 0.012, L * 0.05, 4), 0, y0 + L * 0.06 - i * 0.002, L * 0.2 - i * L * 0.05, { rx: -0.3 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = [sx * L * 0.07, y0, sz * L * 0.12], k = [sx * L * 0.17, y0 + L * 0.02, sz * L * 0.15], f = [sx * L * 0.2, 0.004, sz * L * 0.12 + L * 0.04]; palo(b, piel, a, k, L * 0.025, L * 0.02, 5); palo(b, piel, k, f, L * 0.02, L * 0.015, 5); }
  },

  // ── Bichitos: mariposa, abeja, mariquita, hormiga, caracol, cangrejo, libélula, oruga ──
  bichito(b, p, R) {
    const t = p.tipo, L = p.largo ?? 0.05, c1 = M("fruta", p.color || "#e08a1a", { r: 0.45 }), c2 = M("fruta", p.color2 || "#1a1a1a", { r: 0.45 });
    const negro = M("plastico", "#161616", { r: 0.35 });
    const patas6 = (y, r0) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = (i - 1) * L * 0.12, k = [s * L * 0.22, y + L * 0.06, z + (i - 1) * L * 0.05], f = [s * L * 0.34, 0.001, z + (i - 1) * L * 0.12]; palo(b, negro, [s * L * 0.05, y, z], k, r0, r0, 4); palo(b, negro, k, f, r0, r0 * 0.7, 4); } };
    if (t === "mariposa" || t === "libelula") {
      const y = L * 0.3, cuerpo = t === "libelula" ? M("fruta", p.color2 || "#2a6aa8", { r: 0.3 }) : negro;
      ovo(b, cuerpo, 0, y, 0, L * 0.05, L * 0.05, t === "libelula" ? L * 0.15 : L * 0.25, null, 8);
      if (t === "libelula") b.pon(cuerpo, G.cil(L * 0.02, L * 0.035, L * 0.55, 6), 0, y, -L * 0.4, { rx: PI / 2 });
      b.pon(cuerpo, G.esf(L * 0.07, 8, 6), 0, y, L * 0.2);
      if (t === "mariposa") for (const s of [-1, 1]) palo(b, negro, [s * L * 0.02, y + L * 0.03, L * 0.22], [s * L * 0.12, y + L * 0.2, L * 0.4], L * 0.006, L * 0.006, 3);
      const abre = p.abre ?? 0.35;
      for (const s of [-1, 1]) b.en(s * L * 0.03, y, 0, { rz: s * abre }, () => {
        if (t === "mariposa") {
          b.pon(c1, G.extru([[0, L * 0.05], [L * 0.25, L * 0.42], [L * 0.5, L * 0.38], [L * 0.52, L * 0.12], [0, -L * 0.02]], L * 0.006, 0, null, 3), 0, 0, 0, { rx: -PI / 2, s: [s, 1, 1] });
          b.pon(c1, G.extru([[0, -L * 0.02], [L * 0.38, -L * 0.06], [L * 0.34, -L * 0.3], [L * 0.12, -L * 0.36]], L * 0.006, 0, null, 3), 0, 0, 0, { rx: -PI / 2, s: [s, 1, 1] });
          b.pon(c2, G.extru([[L * 0.3, L * 0.38], [L * 0.5, L * 0.38], [L * 0.52, L * 0.18], [L * 0.42, L * 0.3]], L * 0.009, 0, null, 2), 0, 0.0005, 0, { rx: -PI / 2, s: [s, 1, 1] });
          b.pon(M("mate", "#ffffff"), G.cil(L * 0.04, L * 0.04, L * 0.01, 8), s * L * 0.38, 0.001, -L * 0.25, {});
        } else {
          const ala = M("vidrio", "#cfe6f2", { transp: 0.45 });
          b.pon(ala, G.esf(1, 10, 4), s * L * 0.4, 0, L * 0.06, { s: [L * 0.4, 0.002, L * 0.07] });
          b.pon(ala, G.esf(1, 10, 4), s * L * 0.38, 0, -L * 0.08, { s: [L * 0.38, 0.002, L * 0.07] });
        }
      });
      for (const s of [-1, 1]) b.pon(t === "libelula" ? M("fruta", "#1a3a5a") : negro, G.esf(L * 0.035, 6, 4), s * L * 0.04, y + L * 0.02, L * 0.24);
      return;
    }
    if (t === "abeja") {
      const y = L * 0.35;
      ovo(b, c1, 0, y, -L * 0.05, L * 0.22, L * 0.22, L * 0.32, null, 14);
      for (let i = 0; i < 3; i++) b.pon(negro, parche(0, TAU, 1.0 + i * 0.5, 0.22, 14), 0, y, -L * 0.05, { rx: PI / 2, s: [L * 0.222, L * 0.322, L * 0.222] });
      ovo(b, negro, 0, y, L * 0.3, L * 0.14, L * 0.14, L * 0.12, null, 10);
      b.pon(negro, G.cono(L * 0.03, L * 0.08, 5), 0, y, -L * 0.4, { rx: -PI / 2 });
      for (const s of [-1, 1]) { b.pon(M("vidrio", "#e6f2fa", { transp: 0.5 }), G.esf(1, 10, 6), s * L * 0.18, y + L * 0.25, -L * 0.02, { rz: s * 0.5, s: [L * 0.2, L * 0.02, L * 0.12] }); palo(b, negro, [s * L * 0.04, y + L * 0.1, L * 0.38], [s * L * 0.1, y + L * 0.25, L * 0.48], L * 0.012, L * 0.01, 3); }
      ojos(b, [L * 0.14, L * 0.14, L * 0.12], L * 0.035, [0.6, 0.2, 0.75]);
      patas6(y - L * 0.15, L * 0.012);
      return;
    }
    if (t === "mariquita") {
      const y = L * 0.12;
      b.pon(c1, G.semi(L * 0.4, 18, 8), 0, y, 0, { s: [0.9, 0.8, 1] });
      b.pon(negro, G.caja(L * 0.015, L * 0.33, L * 0.8), 0, y + L * 0.01, 0, { s: [1, 1, 0.98] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4, d = L * 0.2; const pp = sup([L * 0.36, L * 0.32, L * 0.4], [Math.cos(a) * 0.6, 0.6, Math.sin(a) * 0.6]); b.pon(negro, G.esf(L * 0.06, 8, 6), pp[0], y + pp[1], pp[2], { s: [1, 0.5, 1] }); }
      ovo(b, negro, 0, y + L * 0.02, L * 0.38, L * 0.2, L * 0.12, L * 0.12, null, 10);
      for (const s of [-1, 1]) b.pon(M("mate", "#ffffff"), G.esf(L * 0.035, 6, 4), s * L * 0.1, y + L * 0.06, L * 0.46);
      patas6(y, L * 0.015);
      return;
    }
    if (t === "hormiga") {
      const y = L * 0.2;
      ovo(b, c1, 0, y + L * 0.03, -L * 0.3, L * 0.13, L * 0.12, L * 0.2, null, 10);
      ovo(b, c1, 0, y, 0, L * 0.07, L * 0.06, L * 0.12, null, 8);
      ovo(b, c1, 0, y + L * 0.02, L * 0.22, L * 0.1, L * 0.09, L * 0.1, null, 10);
      for (const s of [-1, 1]) palo(b, c1, [s * L * 0.03, y + L * 0.08, L * 0.28], [s * L * 0.12, y + L * 0.2, L * 0.42], L * 0.01, L * 0.008, 3);
      ojos(b, [L * 0.1, L * 0.09, L * 0.1], L * 0.025, [0.7, 0.3, 0.6]);
      patas6(y, L * 0.012);
      return;
    }
    if (t === "caracol") {
      const piel = M("fruta", p.color2 || "#c9b28a", { r: 0.5 });
      b.pon(piel, G.tubo([[0, L * 0.04, -L * 0.45], [0, L * 0.05, 0], [0, L * 0.12, L * 0.4], [0, L * 0.3, L * 0.5]], L * 0.08, 16, 8), 0, 0, 0, { s: [1, 0.7, 1] });
      for (const s of [-1, 1]) { palo(b, piel, [s * L * 0.03, L * 0.3, L * 0.5], [s * L * 0.08, L * 0.48, L * 0.56], L * 0.015, L * 0.012, 4); b.pon(negro, G.esf(L * 0.03, 6, 4), s * L * 0.08, L * 0.49, L * 0.56); }
      const pts = [];
      for (let i = 0; i <= 26; i++) { const a = (i / 26) * TAU * 2.4, r = L * 0.33 * (1 - i / 32); pts.push([0, L * 0.38 + Math.sin(a) * r, -L * 0.05 + Math.cos(a) * r]); }
      for (let i = 0; i < pts.length - 1; i++) palo(b, c1, [-L * 0.08 + i * 0.002 * L, pts[i][1], pts[i][2]], [-L * 0.08 + (i + 1) * 0.002 * L, pts[i + 1][1], pts[i + 1][2]], L * 0.17 * (1 - i / 34), L * 0.17 * (1 - (i + 1) / 34), 10);
      return;
    }
    if (t === "cangrejo") {
      const y = L * 0.18;
      ovo(b, c1, 0, y, 0, L * 0.4, L * 0.14, L * 0.3, null, 14);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) { const z = (i - 1.5) * L * 0.12, k = [s * L * 0.55, y + L * 0.1, z * 1.2], f = [s * L * 0.68, 0.002, z * 1.5]; palo(b, c1, [s * L * 0.3, y, z], k, L * 0.03, L * 0.025, 5); palo(b, c1, k, f, L * 0.025, L * 0.01, 5); }
        palo(b, c1, [s * L * 0.3, y, L * 0.2], [s * L * 0.42, y + L * 0.08, L * 0.42], L * 0.04, L * 0.04, 6);
        ovo(b, c1, s * L * 0.42, y + L * 0.1, L * 0.55, L * 0.11, L * 0.08, L * 0.15, null, 10);
        b.pon(c1, G.cono(L * 0.05, L * 0.14, 6), s * L * 0.38, y + L * 0.14, L * 0.7, { rx: PI / 2, rz: s * 0.3 });
        palo(b, c1, [s * L * 0.1, y + L * 0.1, L * 0.25], [s * L * 0.12, y + L * 0.25, L * 0.27], L * 0.015, L * 0.015, 4);
        b.pon(OJO(), G.esf(L * 0.04, 8, 6), s * L * 0.12, y + L * 0.27, L * 0.27);
      }
      return;
    }
    if (t === "oruga") {
      for (let i = 0; i < 9; i++) { const z = (4 - i) * L * 0.1, y = L * 0.07 + (i === 3 || i === 4 ? L * 0.06 : 0); b.pon(i % 2 ? c1 : c2, G.esf(L * 0.075, 10, 8), 0, y, z); if (i > 0) for (const s of [-1, 1]) b.pon(negro, G.esf(L * 0.015, 4, 3), s * L * 0.05, L * 0.01, z); }
      b.en(0, L * 0.1, L * 0.48, null, () => { ovo(b, c1, 0, 0, 0, L * 0.09, L * 0.09, L * 0.08, null, 10); ojos(b, [L * 0.09, L * 0.09, L * 0.08], L * 0.02, [0.5, 0.3, 0.8]); for (const s of [-1, 1]) palo(b, negro, [s * L * 0.03, L * 0.07, 0], [s * L * 0.06, L * 0.16, L * 0.02], L * 0.008, L * 0.006, 3); });
    }
  },

  // ── Mamíferos erguidos o sentados: conejo, ardilla, canguro, mono, oso, panda, suricata, koala ──
  erguido(b, p, R) {
    const H = p.alto ?? 0.3, W = p.ancho ?? H * 0.45, piel = M("pelaje", p.color || "#a88a6a"), sec = M("pelaje", p.color2 || p.color || "#6a4a30"), claro = M("pelaje", p.claro || "#efe6d6");
    const inc = p.inclina ?? 0.1, hr = p.cabeza ?? H * 0.2;
    // patas traseras y pies
    const pieL = p.pie ?? H * 0.18;
    for (const s of [-1, 1]) {
      ovo(b, p.patasSec ? sec : piel, s * W * 0.32, H * 0.14, -W * 0.05, W * 0.24, H * 0.15, W * 0.3, null, 10);
      ovo(b, p.patasSec ? sec : piel, s * W * 0.32, pieL * 0.12, W * 0.05 + pieL * 0.35, W * 0.1, pieL * 0.12, pieL * 0.5, null, 8);
    }
    // cuerpo
    const yb = H * (p.cuerpoY ?? 0.36), by = H * (p.cuerpoAlto ?? 0.3);
    ovo(b, piel, 0, yb, 0, W * 0.45, by, W * 0.4, { rx: inc }, 14);
    if (p.panza !== false) ovo(b, claro, 0, yb - by * 0.1, W * 0.12, W * 0.32, by * 0.75, W * 0.32, { rx: inc }, 12);
    // brazos
    const brazo = p.brazosSec ? sec : piel, la = p.largoBrazo ?? by * 0.95;
    for (const s of [-1, 1]) {
      const a = [s * W * 0.38, yb + by * 0.55, W * 0.1], f = [s * W * 0.25, yb + by * 0.55 - la * 0.8, W * 0.38];
      palo(b, brazo, a, f, W * 0.1, W * 0.08, 8);
      ovo(b, brazo, f[0], f[1], f[2], W * 0.09, W * 0.08, W * 0.1, null, 8);
      if (p.patasSec && p.hombros) ovo(b, sec, s * W * 0.32, yb + by * 0.5, 0, W * 0.2, W * 0.2, W * 0.22, null, 10);
    }
    if (p.objeto === "nuez") b.pon(M("madera", "#8a5a2a"), G.esf(W * 0.12, 10, 8), 0, yb + by * 0.55 - la * 0.75, W * 0.45);
    if (p.objeto === "bambu") palo(b, M("hoja", "#7aa04a"), [-W * 0.3, yb - by * 0.4, W * 0.4], [W * 0.1, yb + by * 0.9, W * 0.45], W * 0.04, W * 0.035, 6);
    // cola
    const ct = p.cola || "corta", mcola = p.colaSec ? sec : piel;
    if (ct === "corta") ovo(b, claro, 0, H * 0.12, -W * 0.45, W * 0.15, W * 0.15, W * 0.12, null, 8);
    else if (ct === "esponjosa") b.pon(mcola, G.tubo([[0, H * 0.12, -W * 0.4], [0, H * 0.25, -W * 0.95], [0, H * 0.65, -W * 0.9], [0, H * 0.85, -W * 0.55], [0, H * 0.82, -W * 0.3]], W * 0.24, 20, 8), 0, 0, 0);
    else if (ct === "gruesa") b.pon(mcola, G.tubo([[0, H * 0.2, -W * 0.3], [0, H * 0.1, -W * 0.9], [0, W * 0.07, -W * 1.6], [0, W * 0.05, -W * 2.2]], W * 0.13, 16, 8), 0, 0, 0, { s: [1, 1, 1] });
    else if (ct === "rizada") b.pon(mcola, G.tubo([[0, H * 0.12, -W * 0.4], [W * 0.1, H * 0.05, -W * 1.0], [W * 0.2, H * 0.25, -W * 1.4], [W * 0.1, H * 0.5, -W * 1.35], [0, H * 0.45, -W * 1.1]], W * 0.05, 20, 6), 0, 0, 0);
    // cabeza
    const hc = [0, yb + by * 0.85 + hr * 0.75, W * (p.cabezaZ ?? 0.12)];
    b.en(hc[0], hc[1], hc[2], { rx: p.cabezaInc ?? 0 }, () => {
      cabezaMamifero(b, { ...p, cabeza: [hr * (p.anchoCabeza ?? 1), hr * 0.92, hr * (p.fondoCabeza ?? 0.95)], hocico: p.hocico || [hr * 0.45, hr * 0.32, hr * 0.35], caidaHocico: p.caidaHocico ?? hr * 0.3, colorOreja: p.colorOreja, orejaSec: p.orejaSec }, R, piel, sec);
      if (p.cara) ovo(b, M("pelaje", p.cara), 0, -hr * 0.1, hr * 0.5, hr * 0.7, hr * 0.62, hr * 0.5, null, 12);
    });
  },
};

const L = (s) => s.split("|").map((x) => x.trim()).filter(Boolean);
const perro = (o) => ({ largo: 0.6, alto: 0.55, ancho: 0.22, panza: 0.27, cuello: { largo: 0.14, ang: 0.6, r: 0.07 }, cabeza: [0.075, 0.08, 0.1], hocico: [0.045, 0.04, 0.07], caidaHocico: 0.03, orejas: "caida", tamOreja: 0.11, cola: "arriba", largoCola: 0.25, color: "#b5793e", ...o });
const gato = (o) => ({ largo: 0.42, alto: 0.3, ancho: 0.15, panza: 0.16, pata: 0.022, cuello: { largo: 0.06, ang: 0.4, r: 0.05 }, cabeza: [0.058, 0.055, 0.055], hocico: [0.03, 0.02, 0.025], caidaHocico: 0.018, orejas: "punta", tamOreja: 0.05, abreOreja: 0.15, cola: "arriba", largoCola: 0.3, tamOjo: 0.2, color: "#9a9590", colorNariz: "#d08a8a", ...o });
const vaca = (o) => ({ largo: 1.7, alto: 1.4, ancho: 0.62, panza: 0.72, pata: 0.075, pezuna: true, cuello: { largo: 0.28, ang: 1.05, r: 0.2 }, cabeza: [0.17, 0.2, 0.22], hocico: [0.15, 0.12, 0.13], caidaHocico: 0.12, cabezaInc: 0.5, colorHocico: "#e0a0a0", nariz: false, fosas: true, orejas: "lado", tamOreja: 0.2, cuernos: "vaca", tamCuerno: 0.18, cola: "fina", largoCola: 0.85, borla: true, color: "#f2efe8", color2: "#1f1c1a", ...o });
const caballo = (o) => ({ largo: 1.45, alto: 1.55, ancho: 0.48, panza: 0.62, pata: 0.06, pataAbajo: 0.04, pezuna: true, cuello: { largo: 0.62, ang: 0.55, r: 0.16, fin: 0.6 }, cabeza: [0.1, 0.13, 0.17], hocico: [0.085, 0.1, 0.17], caidaHocico: 0.03, cabezaInc: 1.0, nariz: false, fosas: true, orejas: "punta", tamOreja: 0.12, crin: true, cola: "pelo", largoCola: 0.75, color: "#8a5530", color2: "#2a1a12", ...o });
const camelido = (o) => ({ largo: 1.1, alto: 1.15, ancho: 0.4, panza: 0.5, pata: 0.05, pataAbajo: 0.035, cuello: { largo: 0.7, ang: 0.15, r: 0.09, fin: 0.85 }, cabeza: [0.08, 0.09, 0.12], hocico: [0.06, 0.055, 0.07], caidaHocico: 0.02, cabezaInc: 0.3, nariz: false, fosas: true, orejas: "larga", tamOreja: 0.13, abreOreja: 0.12, cola: "corta", largoCola: 0.2, color: "#c9a37a", ...o });
export const PIEZAS = [
  ...lote("cuadrupedo", "animales", "suelo", [
    ["perro", "perro", L("perro|can|dog|perrito"), "Perro mediano marrón de pie, con orejas caídas y cola levantada.", perro({})],
    ["perro_sentado", "perro sentado", L("perro sentado|sitting dog"), "Perro sentado sobre las patas traseras, atento.", perro({ pose: "sentado", color: "#d9b27a" })],
    ["perro_echado", "perro echado", L("perro acostado|perro durmiendo|lying dog"), "Perro echado en el suelo con las patas delanteras estiradas.", perro({ pose: "echado", color: "#6a4a32" })],
    ["cachorro", "cachorro", L("perrito|cachorrito|puppy"), "Cachorro pequeño de cabeza grande y patas cortas.", perro({ largo: 0.32, alto: 0.28, ancho: 0.14, panza: 0.15, pata: 0.026, cuello: { largo: 0.05, ang: 0.5, r: 0.045 }, cabeza: [0.06, 0.062, 0.065], hocico: [0.03, 0.026, 0.035], caidaHocico: 0.018, tamOreja: 0.07, largoCola: 0.1, tamOjo: 0.2, color: "#e8d2a8" })],
    ["perro_salchicha", "perro salchicha", L("salchicha|teckel|dachshund"), "Perro salchicha de cuerpo largo y patas muy cortas.", perro({ largo: 0.55, alto: 0.25, ancho: 0.15, panza: 0.15, pata: 0.022, cuello: { largo: 0.08, ang: 0.6, r: 0.05 }, cabeza: [0.045, 0.05, 0.07], hocico: [0.03, 0.03, 0.06], tamOreja: 0.09, cola: "fina", largoCola: 0.2, color: "#7a3e1e" })],
    ["perro_pastor", "perro grande", L("pastor|perro pastor|perro guardián|shepherd dog|big dog"), "Perro grande de orejas paradas, hocico largo y cola esponjosa.", perro({ largo: 0.8, alto: 0.68, ancho: 0.27, panza: 0.33, pata: 0.04, cuello: { largo: 0.2, ang: 0.55, r: 0.09 }, cabeza: [0.08, 0.085, 0.11], hocico: [0.045, 0.04, 0.1], orejas: "punta", tamOreja: 0.1, cola: "esponjosa", largoCola: 0.38, color: "#b07a3a", manchas: 4, tamMancha: 0.9, color2: "#2a2018" })],
    ["dalmata", "perro de manchas", L("dálmata|perro manchado|dalmatian"), "Perro esbelto blanco con muchas manchas negras.", perro({ largo: 0.68, alto: 0.6, ancho: 0.2, panza: 0.26, pata: 0.03, color: "#f4f2ee", color2: "#1c1c1c", manchas: 40, tamMancha: 0.22, cola: "fina", largoCola: 0.35, colorOreja: "#2a2a2a" })],
    ["gato", "gato", L("gato|minino|michi|cat|kitten"), "Gato gris de pie con la cola levantada.", gato({})],
    ["gato_sentado", "gato sentado", L("gato sentado|sitting cat"), "Gato atigrado anaranjado sentado y erguido.", gato({ pose: "sentado", inclina: 0.95, color: "#d98a3a", rayas: 7, color2: "#a85a20" })],
    ["gato_echado", "gato echado", L("gato acostado|gato durmiendo|lying cat"), "Gato negro echado con las patas recogidas.", gato({ pose: "echado", color: "#2a2828", colorNariz: "#5a4848", cola: "fina" })],
    ["vaca", "vaca", L("vaca lechera|cow"), "Vaca lechera blanca con manchas negras, cuernos cortos y ubre.", vaca({ manchas: 8, tamMancha: 0.8, ubre: true })],
    ["vaca_marron", "vaca de campo", L("vaca criolla|brown cow"), "Vaca marrón de campo sin manchas, de cuernos más largos.", vaca({ color: "#8a5a34", tamCuerno: 0.3, colorHocico: "#c9a080" })],
    ["toro", "toro", L("toro manso|bull|ox|buey"), "Toro manso y robusto de cuello grueso y cuernos curvos.", vaca({ largo: 1.9, alto: 1.5, ancho: 0.78, panza: 0.82, color: "#3a2a20", colorHocico: "#5a4038", cuello: { largo: 0.3, ang: 1.15, r: 0.28 }, cabeza: [0.2, 0.22, 0.24], tamCuerno: 0.32, jorobas: 1 })],
    ["ternero", "ternero", L("becerro|vaquita|calf"), "Ternero pequeño de patas largas y cabeza grande.", vaca({ largo: 0.9, alto: 0.85, ancho: 0.32, panza: 0.38, pata: 0.035, cuello: { largo: 0.14, ang: 0.9, r: 0.1 }, cabeza: [0.1, 0.12, 0.13], hocico: [0.08, 0.07, 0.07], caidaHocico: 0.07, tamOreja: 0.12, cuernos: null, largoCola: 0.45, color: "#c88a5a", manchas: 4, tamMancha: 0.7, color2: "#f4f0ea" })],
    ["oveja", "oveja", L("oveja|borrego|sheep|ewe"), "Oveja de lana blanca y esponjosa con cara y patas oscuras.", { largo: 0.95, alto: 0.82, ancho: 0.45, panza: 0.5, pata: 0.03, pataAbajo: 0.025, pezuna: true, lana: true, colorLana: "#f0ebe0", color: "#2e2a28", cuello: { largo: 0.14, ang: 1.0, r: 0.09 }, cabeza: [0.075, 0.09, 0.12], hocico: [0.06, 0.06, 0.06], caidaHocico: 0.04, cabezaInc: 0.45, nariz: false, orejas: "lado", tamOreja: 0.11, lanaCabeza: true, cola: "corta", largoCola: 0.2 }],
    ["cordero", "cordero", L("corderito|ovejita|lamb"), "Cordero pequeño de lana blanca y patas finas.", { largo: 0.5, alto: 0.5, ancho: 0.26, panza: 0.28, pata: 0.018, pataAbajo: 0.014, pezuna: true, lana: true, colorLana: "#f6f2ea", color: "#f0e6da", cuello: { largo: 0.08, ang: 0.8, r: 0.06 }, cabeza: [0.055, 0.06, 0.075], hocico: [0.04, 0.035, 0.04], caidaHocico: 0.025, cabezaInc: 0.25, nariz: false, orejas: "lado", tamOreja: 0.07, lanaCabeza: true, tamOjo: 0.2, cola: "corta", largoCola: 0.12 }],
    ["oveja_echada", "oveja echada", L("oveja descansando|lying sheep"), "Oveja echada sobre el pasto, descansando.", { largo: 0.95, alto: 0.82, ancho: 0.48, panza: 0.48, pata: 0.03, pose: "echado", lana: true, colorLana: "#efe8da", color: "#3a3430", cuello: { largo: 0.16, ang: 0.6, r: 0.09 }, cabeza: [0.075, 0.09, 0.12], hocico: [0.06, 0.06, 0.06], caidaHocico: 0.04, cabezaInc: 0.05, nariz: false, orejas: "lado", tamOreja: 0.11, lanaCabeza: true, cola: "corta" }],
    ["carnero", "carnero", L("carnero con cuernos|ram"), "Carnero lanudo con cuernos en espiral.", { largo: 1.0, alto: 0.88, ancho: 0.48, panza: 0.52, pata: 0.035, pezuna: true, lana: true, colorLana: "#e6ddcc", color: "#5a4a3e", cuello: { largo: 0.15, ang: 1.0, r: 0.1 }, cabeza: [0.085, 0.1, 0.13], hocico: [0.065, 0.065, 0.06], caidaHocico: 0.04, cabezaInc: 0.4, nariz: false, orejas: "lado", tamOreja: 0.09, cuernos: "carnero", tamCuerno: 0.2, colorCuerno: "#c8b48a", cola: "corta" }],
    ["cabra", "cabra", L("chivo|cabrita|goat"), "Cabra de pelo corto con cuernos hacia atrás y barbita.", { largo: 0.85, alto: 0.78, ancho: 0.3, panza: 0.36, pata: 0.03, pataAbajo: 0.022, pezuna: true, color: "#e8e2d6", color2: "#7a5a40", manchas: 3, tamMancha: 0.8, cuello: { largo: 0.24, ang: 0.6, r: 0.07 }, cabeza: [0.06, 0.075, 0.1], hocico: [0.045, 0.05, 0.07], caidaHocico: 0.03, cabezaInc: 0.7, nariz: false, fosas: true, orejas: "lado", tamOreja: 0.1, cuernos: "cabra", tamCuerno: 0.18, colorCuerno: "#8a7a6a", cola: "arriba", largoCola: 0.1 }],
    ["caballo", "caballo", L("caballo|yegua|horse|mare"), "Caballo castaño de crin y cola oscuras.", caballo({})],
    ["caballo_blanco", "caballo blanco", L("caballo tordillo|white horse"), "Caballo blanco esbelto de cuello alto y crin gris.", caballo({ color: "#f0eeea", color2: "#a8a49e", alto: 1.62, largo: 1.4, cuello: { largo: 0.7, ang: 0.45, r: 0.15, fin: 0.6 } })],
    ["potro", "potro", L("potrillo|caballito|foal|pony"), "Potro joven de patas largas y cuerpo corto.", caballo({ largo: 0.9, alto: 1.1, ancho: 0.3, panza: 0.38, pata: 0.035, pataAbajo: 0.025, cuello: { largo: 0.38, ang: 0.5, r: 0.09, fin: 0.65 }, cabeza: [0.07, 0.09, 0.12], hocico: [0.06, 0.07, 0.11], tamOreja: 0.09, largoCola: 0.4, color: "#b5753e", color2: "#5a3a22", tamOjo: 0.2 })],
    ["burro", "burro", L("asno|borrico|burrito|donkey"), "Burro gris de orejas largas, hocico claro y cola con borla.", caballo({ largo: 1.1, alto: 1.15, ancho: 0.4, panza: 0.52, pata: 0.045, pataAbajo: 0.03, cuello: { largo: 0.38, ang: 0.75, r: 0.13, fin: 0.7 }, cabeza: [0.09, 0.11, 0.14], hocico: [0.08, 0.08, 0.12], colorHocico: "#e6e0d8", cabezaInc: 0.9, orejas: "larga", tamOreja: 0.24, abreOreja: 0.35, crin: true, cola: "fina", borla: true, largoCola: 0.5, color: "#8e8780", color2: "#3a3430", vientre: "#d8d2ca" })],
    ["camello", "camello", L("dromedario|camello de una joroba|camel|dromedary"), "Camello de una joroba, cuello largo curvado y patas largas.", { largo: 1.5, alto: 1.9, ancho: 0.55, panza: 0.62, pata: 0.06, pataAbajo: 0.045, cuello: { largo: 0.8, ang: 0.95, r: 0.12, fin: 0.7 }, cabeza: [0.1, 0.11, 0.17], hocico: [0.08, 0.08, 0.1], caidaHocico: 0.02, cabezaInc: -0.4, nariz: false, fosas: true, orejas: "redonda", tamOreja: 0.05, jorobas: 1, cola: "fina", largoCola: 0.5, borla: true, color: "#c9a06a", color2: "#8a6a40" }],
    ["camello_bactriano", "camello de dos jorobas", L("camello bactriano|bactrian camel"), "Camello lanudo de dos jorobas, de cuerpo más bajo y pesado.", { largo: 1.6, alto: 1.75, ancho: 0.62, panza: 0.7, pata: 0.07, pataAbajo: 0.05, cuello: { largo: 0.7, ang: 0.95, r: 0.14, fin: 0.7 }, cabeza: [0.1, 0.11, 0.17], hocico: [0.08, 0.08, 0.1], caidaHocico: 0.02, cabezaInc: -0.4, nariz: false, fosas: true, orejas: "redonda", tamOreja: 0.05, jorobas: 2, cola: "fina", largoCola: 0.45, borla: true, color: "#9a7448", color2: "#5a4228" }],
    ["camello_echado", "camello echado", L("camello descansando|resting camel"), "Camello echado en la arena con el cuello erguido.", { pose: "echado", largo: 1.5, alto: 1.9, ancho: 0.58, panza: 0.62, pata: 0.06, cuello: { largo: 0.75, ang: 0.6, r: 0.12, fin: 0.7 }, cabeza: [0.1, 0.11, 0.17], hocico: [0.08, 0.08, 0.1], caidaHocico: 0.02, cabezaInc: -0.2, nariz: false, fosas: true, orejas: "redonda", tamOreja: 0.05, jorobas: 1, cola: "corta", color: "#c9a06a" }],
    ["llama", "llama", L("llamita|llama"), "Llama de lana marrón y blanca con orejas largas en forma de banana.", camelido({ lana: true, colorLana: "#f0e8dc", lanaCuello: true, color: "#8a5a34", colorOreja: "#8a5a34" })],
    ["alpaca", "alpaca", L("paco|alpaca"), "Alpaca de lana esponjosa, cuello corto y cabeza lanuda.", camelido({ largo: 0.95, alto: 0.95, ancho: 0.42, panza: 0.5, cuello: { largo: 0.48, ang: 0.15, r: 0.1, fin: 0.9 }, lana: true, colorLana: "#e8d8b8", lanaCuello: true, lanaCabeza: true, color: "#c8b088", tamOreja: 0.09, cabeza: [0.075, 0.08, 0.1] })],
    ["vicuna", "vicuña", L("vicuna|vicuña andina"), "Vicuña esbelta de pelo canela y pecho blanco, patas finas.", camelido({ largo: 0.95, alto: 0.95, ancho: 0.3, panza: 0.38, pata: 0.025, pataAbajo: 0.018, cuello: { largo: 0.55, ang: 0.25, r: 0.06, fin: 0.85 }, cabeza: [0.06, 0.065, 0.09], hocico: [0.045, 0.04, 0.05], tamOreja: 0.1, color: "#c8884a", vientre: "#f4ece0" })],
    ["cuy", "cuy", L("cobayo|conejillo de indias|guinea pig"), "Cuy redondito de patas cortas y orejas pequeñas, como mascota.", { largo: 0.24, alto: 0.12, ancho: 0.13, panza: 0.12, pata: 0.012, pataAbajo: 0.01, cuello: { largo: 0.01, ang: 1.2, r: 0.05 }, cabeza: [0.045, 0.045, 0.05], hocico: [0.028, 0.022, 0.02], caidaHocico: 0.012, orejas: "redonda", tamOreja: 0.018, cola: "ninguna", tamOjo: 0.2, color: "#e8dcc8", color2: "#b5652a", manchas: 4, tamMancha: 1.0, colorNariz: "#c88a8a" }],
    ["conejo", "conejo", L("conejito|liebre|rabbit|bunny"), "Conejo de orejas largas y cola de pompón, en cuatro patas.", { largo: 0.3, alto: 0.2, ancho: 0.15, panza: 0.17, pata: 0.016, cuello: { largo: 0.03, ang: 0.7, r: 0.05 }, cabeza: [0.045, 0.045, 0.055], hocico: [0.028, 0.025, 0.025], caidaHocico: 0.015, orejas: "larga", tamOreja: 0.11, abreOreja: 0.1, cola: "corta", largoCola: 0.18, colorColaCorta: "#ffffff", tamOjo: 0.22, color: "#b8a490", colorNariz: "#d89a9a" }],
    ["raton", "ratón", L("ratoncito|mouse"), "Ratón pequeño de orejas redondas y cola larga y fina.", { largo: 0.08, alto: 0.045, ancho: 0.04, panza: 0.04, pata: 0.004, cuello: { largo: 0.005, ang: 1.2, r: 0.015 }, cabeza: [0.014, 0.014, 0.02], hocico: [0.008, 0.007, 0.012], caidaHocico: 0.003, orejas: "redonda", tamOreja: 0.012, cola: "fina", largoCola: 0.09, tamOjo: 0.2, color: "#9a948e", colorOreja: "#e8b0b0", colorNariz: "#e09090" }],
    ["elefante", "elefante", L("elefante africano|elephant"), "Elefante gris de orejas grandes, trompa larga y colmillos.", { largo: 2.7, alto: 3.0, ancho: 1.3, panza: 1.5, pata: 0.24, pataAbajo: 0.21, mat: "piedra", color: "#8f8a86", cuello: { largo: 0.2, ang: 1.3, r: 0.5 }, cabeza: [0.42, 0.5, 0.45], hocico: [0.2, 0.22, 0.15], caidaHocico: 0.15, cabezaInc: 0.2, nariz: false, orejas: "elefante", tamOreja: 0.95, trompa: 1.6, colmillos: true, cola: "fina", largoCola: 0.9, borla: true, tamOjo: 0.08 }],
    ["elefante_bebe", "elefante bebé", L("elefantito|baby elephant"), "Elefante bebé redondeado, de trompa corta y sin colmillos.", { largo: 1.1, alto: 1.0, ancho: 0.62, panza: 0.62, pata: 0.11, pataAbajo: 0.1, mat: "piedra", color: "#9c9692", cuello: { largo: 0.08, ang: 1.3, r: 0.25 }, cabeza: [0.24, 0.26, 0.25], hocico: [0.1, 0.1, 0.08], caidaHocico: 0.08, cabezaInc: 0.1, nariz: false, orejas: "elefante", tamOreja: 0.42, trompa: 0.45, cola: "fina", largoCola: 0.3, tamOjo: 0.12 }],
    ["jirafa", "jirafa", L("giraffe"), "Jirafa de cuello muy largo con manchas marrones y cuernitos.", { largo: 1.5, alto: 2.9, ancho: 0.5, panza: 0.7, pata: 0.06, pataAbajo: 0.04, pezuna: true, color: "#e8c27a", color2: "#9a5a2a", manchas: 34, tamMancha: 0.38, cuello: { largo: 2.0, ang: 0.32, r: 0.13, fin: 0.55 }, cabeza: [0.1, 0.11, 0.18], hocico: [0.08, 0.08, 0.1], caidaHocico: 0.03, cabezaInc: 1.2, nariz: false, fosas: true, orejas: "lado", tamOreja: 0.12, cuernos: "jirafa", tamCuerno: 0.13, crin: true, cola: "fina", largoCola: 0.8, borla: true }],
    ["cebra", "cebra", L("zebra"), "Cebra de rayas negras y blancas con crin corta.", caballo({ largo: 1.35, alto: 1.35, color: "#f2f0ea", color2: "#1c1c1c", rayas: 9, cola: "fina", borla: true, largoCola: 0.6, cuello: { largo: 0.5, ang: 0.55, r: 0.15, fin: 0.6 } })],
    ["leon", "león", L("leon|lion"), "León amable de melena grande, sentado tranquilo.", { pose: "sentado", inclina: 0.6, largo: 1.6, alto: 1.1, ancho: 0.5, panza: 0.6, pata: 0.07, cuello: { largo: 0.2, ang: 0.7, r: 0.18 }, cabeza: [0.17, 0.17, 0.18], hocico: [0.1, 0.08, 0.1], caidaHocico: 0.06, orejas: "redonda", tamOreja: 0.07, melena: true, colorMelena: "#8a4e22", cola: "fina", borla: true, largoCola: 0.85, color: "#d6a35a", color2: "#6a3a18", colorHocico: "#efd8b0" }],
    ["leona", "leona", L("lioness"), "Leona de pie, esbelta y sin melena.", { largo: 1.5, alto: 1.0, ancho: 0.42, panza: 0.5, pata: 0.06, cuello: { largo: 0.25, ang: 0.85, r: 0.14 }, cabeza: [0.13, 0.13, 0.16], hocico: [0.08, 0.06, 0.09], caidaHocico: 0.05, orejas: "redonda", tamOreja: 0.06, cola: "fina", borla: true, largoCola: 0.8, color: "#d4a660", color2: "#6a4220", colorHocico: "#f0dcbc" }],
    ["tigre", "tigre", L("tiger"), "Tigre anaranjado de rayas negras, echado y tranquilo.", { pose: "echado", largo: 1.7, alto: 1.0, ancho: 0.48, panza: 0.55, pata: 0.07, cuello: { largo: 0.2, ang: 0.8, r: 0.16 }, cabeza: [0.16, 0.15, 0.17], hocico: [0.09, 0.07, 0.09], caidaHocico: 0.05, orejas: "redonda", tamOreja: 0.06, cola: "fina", largoCola: 0.9, color: "#e0812a", color2: "#1e1a16", rayas: 10, colorHocico: "#f4ece0", vientre: "#f2e8da" }],
    ["oso", "oso pardo", L("oso|oso de anteojos|bear"), "Oso pardo grande y redondo caminando en cuatro patas.", { largo: 1.5, alto: 1.1, ancho: 0.7, panza: 0.75, pata: 0.11, pataAbajo: 0.09, cuello: { largo: 0.15, ang: 1.25, r: 0.25 }, cabeza: [0.2, 0.19, 0.2], hocico: [0.1, 0.08, 0.1], caidaHocico: 0.05, cabezaInc: 0.2, orejas: "redonda", tamOreja: 0.08, cola: "corta", largoCola: 0.4, color: "#6a4630", colorHocico: "#b08a68" }],
    ["panda", "panda", L("oso panda|panda bear"), "Panda blanco y negro en cuatro patas con manchas en los ojos.", { largo: 1.3, alto: 0.85, ancho: 0.65, panza: 0.65, pata: 0.1, pataAbajo: 0.09, colorPatas: "#1c1c1c", cuello: { largo: 0.1, ang: 1.25, r: 0.24 }, cabeza: [0.2, 0.18, 0.18], hocico: [0.09, 0.07, 0.08], caidaHocico: 0.05, orejas: "redonda", tamOreja: 0.07, colorOreja: "#1c1c1c", antifaz: "#1c1c1c", cola: "corta", color: "#f2f0ea", tamOjo: 0.1 }],
    ["ciervo", "ciervo", L("venado|ciervo con astas|deer|stag"), "Ciervo esbelto con astas ramificadas y cola corta blanca.", { largo: 1.1, alto: 1.15, ancho: 0.34, panza: 0.45, pata: 0.035, pataAbajo: 0.025, pezuna: true, cuello: { largo: 0.45, ang: 0.45, r: 0.09, fin: 0.7 }, cabeza: [0.07, 0.08, 0.12], hocico: [0.05, 0.05, 0.07], caidaHocico: 0.025, cabezaInc: 0.6, nariz: true, orejas: "punta", tamOreja: 0.12, abreOreja: 0.7, cuernos: "ciervo", tamCuerno: 0.45, cola: "corta", largoCola: 0.25, colorColaCorta: "#ffffff", color: "#a8703e", vientre: "#e8d8c0", manchas: 0 }],
    ["venado_cria", "cervatillo", L("bambi|cría de venado|fawn"), "Cervatillo de patas largas con manchas blancas en el lomo.", { largo: 0.6, alto: 0.7, ancho: 0.2, panza: 0.26, pata: 0.02, pataAbajo: 0.015, pezuna: true, cuello: { largo: 0.25, ang: 0.4, r: 0.05, fin: 0.7 }, cabeza: [0.05, 0.055, 0.075], hocico: [0.035, 0.035, 0.04], caidaHocico: 0.018, cabezaInc: 0.5, orejas: "punta", tamOreja: 0.09, abreOreja: 0.7, cola: "corta", largoCola: 0.15, tamOjo: 0.22, color: "#b77a40", color2: "#f6efe2", manchas: 16, tamMancha: 0.18 }],
    ["zorro", "zorro", L("zorrito|fox"), "Zorro anaranjado de orejas en punta y cola esponjosa de punta blanca.", { largo: 0.55, alto: 0.4, ancho: 0.18, panza: 0.2, pata: 0.02, colorPatas: "#2a2220", cuello: { largo: 0.1, ang: 0.6, r: 0.06 }, cabeza: [0.06, 0.06, 0.07], hocico: [0.035, 0.03, 0.08], caidaHocico: 0.02, orejas: "punta", tamOreja: 0.08, colorHocico: "#f4ece0", cola: "esponjosa", largoCola: 0.45, puntaCola: "#f4f0ea", color: "#d46a22" }],
    ["erizo", "erizo", L("puerco espín pequeño|hedgehog"), "Erizo pequeño con púas en el lomo y carita clara.", { largo: 0.2, alto: 0.12, ancho: 0.14, panza: 0.11, pata: 0.008, cuello: { largo: 0.01, ang: 1.2, r: 0.03 }, cabeza: [0.03, 0.03, 0.04], hocico: [0.015, 0.014, 0.025], caidaHocico: 0.008, orejas: "redonda", tamOreja: 0.012, cola: "ninguna", puas: 120, color: "#d8c0a0", colorPuas: "#5a4636" }],
    ["hipopotamo", "hipopótamo", L("hipopotamo|hippo|hippopotamus"), "Hipopótamo de cuerpo enorme, patas cortas y hocico ancho.", { largo: 2.6, alto: 1.45, ancho: 1.2, panza: 1.1, pata: 0.18, pataAbajo: 0.16, mat: "fruta", color: "#8a7488", cuello: { largo: 0.15, ang: 1.35, r: 0.45 }, cabeza: [0.35, 0.3, 0.35], hocico: [0.34, 0.25, 0.25], caidaHocico: 0.12, cabezaInc: 0.2, nariz: false, fosas: true, orejas: "redonda", tamOreja: 0.06, cola: "corta", largoCola: 0.3, tamOjo: 0.12, colorHocico: "#c89aa8" }],
    ["rinoceronte", "rinoceronte", L("rino|rhinoceros|rhino"), "Rinoceronte gris de piel gruesa con dos cuernos en el hocico.", { largo: 2.6, alto: 1.6, ancho: 1.0, panza: 1.0, pata: 0.16, pataAbajo: 0.14, mat: "piedra", color: "#8c8782", cuello: { largo: 0.2, ang: 1.4, r: 0.38 }, cabeza: [0.25, 0.25, 0.4], hocico: [0.2, 0.18, 0.2], caidaHocico: 0.12, cabezaInc: 0.55, nariz: false, rino: true, orejas: "punta", tamOreja: 0.14, cola: "fina", largoCola: 0.5, borla: true, tamOjo: 0.08 }],
    ["mapache", "mapache", L("raccoon"), "Mapache gris con antifaz negro y cola anillada.", { largo: 0.5, alto: 0.32, ancho: 0.22, panza: 0.24, pata: 0.022, colorPatas: "#2a2622", cuello: { largo: 0.04, ang: 0.9, r: 0.07 }, cabeza: [0.065, 0.06, 0.065], hocico: [0.03, 0.025, 0.045], caidaHocico: 0.02, orejas: "punta", tamOreja: 0.05, antifaz: "#1c1a18", colorHocico: "#f0ece6", cola: "esponjosa", largoCola: 0.3, color: "#8a8680" }],
  ]),
  ...lote("ave", "animales", "suelo", [
    ["gallina", "gallina", L("gallinita|hen|chicken"), "Gallina marrón de cresta roja pequeña.", { largo: 0.32, ancho: 0.2, alto: 0.24, patas: 0.12, erguido: 0.25, cabeza: 0.055, cuello: 0.1, grosorCuello: 0.035, cresta: true, barba: true, cola: "arriba", largoCola: 0.12, color: "#a8622a", color2: "#7a4218", colorPico: "#e8b03a" }],
    ["gallo", "gallo", L("gallo de corral|rooster"), "Gallo de colores con cresta grande y cola de plumas arqueadas.", { largo: 0.36, ancho: 0.2, alto: 0.26, patas: 0.2, erguido: 0.45, cabeza: 0.055, cuello: 0.15, grosorCuello: 0.04, cresta: true, barba: true, cola: "gallo", color: "#c45a1e", color2: "#2a4a2a", colorCola: "#1a3a2a", colorCuello: "#e0a02a", colorPico: "#e8b03a" }],
    ["pollito", "pollito", L("pollo bebé|chick"), "Pollito amarillo redondo y esponjoso.", { largo: 0.07, ancho: 0.06, alto: 0.065, patas: 0.025, erguido: 0.4, cabeza: 0.025, cola: "corta", largoCola: 0.015, color: "#f4d23a", color2: "#f0c42a", colorPico: "#e89a2a", tamOjo: 0.22 }],
    ["pato", "pato", L("patito|duck"), "Pato blanco de pico ancho y patas palmeadas naranjas.", { largo: 0.4, ancho: 0.22, alto: 0.2, patas: 0.08, erguido: 0.1, cabeza: 0.055, cuello: 0.1, grosorCuello: 0.03, pico: "pato", largoPico: 0.06, palmeado: true, cola: "arriba", largoCola: 0.06, color: "#f4f2ec", color2: "#e8e4da", colorPico: "#f09a2a" }],
    ["pato_silvestre", "pato silvestre", L("ánade|mallard"), "Pato silvestre de cabeza verde, pecho castaño y collar blanco.", { largo: 0.45, ancho: 0.22, alto: 0.2, patas: 0.08, erguido: 0.05, cabeza: 0.055, cuello: 0.08, grosorCuello: 0.03, pico: "pato", largoPico: 0.06, palmeado: true, cola: "arriba", largoCola: 0.06, color: "#a8a49a", color2: "#7a6a5a", pecho: "#7a3a22", colorCabeza: "#1e5a3a", colorCuello: "#1e5a3a", colorPico: "#d8c02a" }, "agua"],
    ["ganso", "ganso", L("oca|goose"), "Ganso grande de cuello largo y pico naranja.", { largo: 0.6, ancho: 0.3, alto: 0.28, patas: 0.14, erguido: 0.25, cabeza: 0.06, cuello: 0.28, grosorCuello: 0.035, ese: 0.2, pico: "corto", largoPico: 0.07, palmeado: true, cola: "arriba", largoCola: 0.07, color: "#f2f0ea", color2: "#dcd8d0", colorPico: "#f0882a" }],
    ["pavo", "pavo", L("pavo de corral|turkey"), "Pavo con la cola abierta en abanico y moco rojo.", { largo: 0.55, ancho: 0.35, alto: 0.4, patas: 0.25, erguido: 0.3, cabeza: 0.05, cuello: 0.2, grosorCuello: 0.03, colorCuello: "#c8a0a0", colorCabeza: "#8aa0c8", barba: true, cola: "abanico", largoCola: 0.4, color: "#4a3428", color2: "#6a4a32", colorCola: "#7a5a3a", colorCola2: "#3a2618", colorPico: "#d8c08a", colorPatas: "#c8a080" }],
    ["paloma", "paloma", L("tórtola|pigeon|dove"), "Paloma gris de cuello tornasol y patas rosadas.", { largo: 0.3, ancho: 0.15, alto: 0.15, patas: 0.05, erguido: 0.25, cabeza: 0.035, cuello: 0.04, grosorCuello: 0.025, cola: "larga", largoCola: 0.12, color: "#9a9ca4", color2: "#8a8c94", colorCuello: "#5a7a6a", colorPico: "#3a3438", colorPatas: "#d8807a" }],
    ["paloma_blanca", "paloma blanca en vuelo", L("paloma de la paz|white dove|dove flying"), "Paloma blanca con las alas abiertas en vuelo.", { largo: 0.3, ancho: 0.14, alto: 0.14, vuelo: true, erguido: 0, envergadura: 0.6, cuerda: 0.15, cabeza: 0.035, cola: "larga", largoCola: 0.12, color: "#f6f6f2", color2: "#eeeee8", colorPico: "#e8b080" }, "aire"],
    ["loro", "loro", L("perico|guacamayo|parrot|macaw"), "Guacamayo rojo de cola larga, alas azules y pico curvo.", { largo: 0.3, ancho: 0.15, alto: 0.16, patas: 0.06, erguido: 1.0, cabeza: 0.05, pico: "gancho", largoPico: 0.05, cola: "larga", largoCola: 0.45, color: "#d8221e", color2: "#2a5ab8", colorCola: "#d8221e", colorPico: "#e8e2d8", colorPatas: "#4a4440", cara: "#f4f0ea" }],
    ["condor", "cóndor en vuelo", L("cóndor andino|condor"), "Cóndor andino planeando con las alas abiertas, collar blanco y plumas en las puntas.", { largo: 1.1, ancho: 0.35, alto: 0.3, vuelo: true, erguido: 0, envergadura: 3.0, cuerda: 0.55, dedos: true, puntaAla: "#e8e4dc", cabeza: 0.09, pico: "gancho", largoPico: 0.07, colorCabeza: "#8a5a4a", collar: "#f4f0ea", cola: "corta", largoCola: 0.25, color: "#1c1c1e", color2: "#222224", colorPico: "#d8c8a8" }, "aire"],
    ["aguila", "águila", L("aguila|eagle"), "Águila de cabeza blanca posada, de pico curvo amarillo.", { largo: 0.75, ancho: 0.32, alto: 0.32, patas: 0.12, erguido: 0.85, cabeza: 0.08, pico: "gancho", largoPico: 0.06, cola: "larga", largoCola: 0.3, color: "#4a3222", color2: "#3a2618", colorCabeza: "#f6f4ee", colorCola: "#f2f0ea", colorPico: "#f0c02a" }],
    ["colibri", "colibrí", L("picaflor|hummingbird"), "Colibrí verde tornasol de pico largo con las alas arriba.", { largo: 0.08, ancho: 0.03, alto: 0.03, vuelo: true, alasArriba: true, erguido: 0.6, envergadura: 0.1, cuerda: 0.025, cabeza: 0.012, pico: "largo", largoPico: 0.04, cola: "corta", largoCola: 0.025, color: "#2a9a6a", color2: "#3aa87a", colorPico: "#1a1a1a", pecho: "#e8f0e8" }, "aire"],
    ["buho", "búho", L("lechuza|owl"), "Búho erguido de ojos grandes, disco facial y penachos.", { largo: 0.32, ancho: 0.28, alto: 0.3, patas: 0.03, erguido: 1.4, cabeza: 0.11, cabezaLarga: 0.85, pico: "gancho", largoPico: 0.025, tamOjo: 0.28, dirOjo: [0.45, 0.15, 0.88], cara: "#e8d8b8", penacho: true, cola: "corta", largoCola: 0.06, color: "#8a6a4a", color2: "#6a4a30", colorPico: "#4a3a2a", colorPatas: "#c8b080" }],
    ["pinguino", "pingüino", L("pinguino|penguin"), "Pingüino erguido negro con pecho blanco y patas naranjas.", { largo: 0.42, ancho: 0.3, alto: 0.3, patas: 0.04, erguido: 1.5, cabeza: 0.085, pico: "corto", largoPico: 0.06, pecho: "#f6f4ee", palmeado: true, cola: "corta", largoCola: 0.05, color: "#1c1e22", color2: "#22252a", colorPico: "#f09a2a" }],
    ["flamenco", "flamenco", L("parihuana|flamingo"), "Flamenco rosado de patas y cuello muy largos y pico curvo.", { largo: 0.42, ancho: 0.2, alto: 0.24, patas: 0.75, erguido: 0.15, cabeza: 0.04, cuello: 0.5, ese: 1, grosorCuello: 0.02, pico: "flamenco", largoPico: 0.08, cola: "corta", largoCola: 0.06, color: "#f2908a", color2: "#e8707a", colorPico: "#2a2224", colorPatas: "#e88a8a" }],
    ["cisne", "cisne", L("swan"), "Cisne blanco nadando con el cuello en S.", { largo: 0.85, ancho: 0.42, alto: 0.36, patas: 0.01, alas: true, erguido: 0.0, cabeza: 0.055, cuello: 0.55, ese: 1, grosorCuello: 0.04, pico: "corto", largoPico: 0.08, cola: "arriba", largoCola: 0.1, color: "#f6f6f2", color2: "#f0f0ea", colorPico: "#f07a2a" }, "agua"],
    ["gorrion", "gorrión", L("pajarito|pájaro|sparrow|bird"), "Pajarito marrón posado de pico corto.", { largo: 0.12, ancho: 0.06, alto: 0.07, patas: 0.03, erguido: 0.45, cabeza: 0.025, cola: "larga", largoCola: 0.05, color: "#9a7a5a", color2: "#6a4a2a", pecho: "#e0d4c0", colorPico: "#3a3430", colorPatas: "#c09a7a" }],
    ["tucan", "tucán", L("tucan|toucan"), "Tucán negro de pecho amarillo y pico enorme anaranjado.", { largo: 0.4, ancho: 0.15, alto: 0.17, patas: 0.06, erguido: 0.9, cabeza: 0.06, pico: "tucan", largoPico: 0.16, cola: "larga", largoCola: 0.15, color: "#1c1c1c", color2: "#22201e", cara: "#f4d02a", colorPico: "#f0882a", colorPatas: "#4a6ab0" }],
    ["avestruz", "avestruz", L("ñandú|ostrich"), "Avestruz de patas y cuello largos, cuerpo de plumas negras.", { largo: 1.0, ancho: 0.6, alto: 0.6, patas: 0.95, erguido: 0.2, cabeza: 0.07, cuello: 0.75, grosorCuello: 0.045, pico: "corto", largoPico: 0.07, cola: "arriba", largoCola: 0.25, colorCola: "#f2f0ea", color: "#1e1c1a", color2: "#2a2624", colorCuello: "#e8c8b0", colorCabeza: "#e8c8b0", colorPico: "#d8b8a0", colorPatas: "#e0b8a0" }],
  ]),
  ...lote("pez", "animales", "agua", [
    ["pez", "pez", L("pescadito|pececito|fish"), "Pez anaranjado de aletas y cola en V.", {}],
    ["pez_dorado", "pez dorado", L("carpa dorada|goldfish"), "Pez dorado de cuerpo redondo y cola larga ondulante.", { largo: 0.12, alto: 0.06, color: "#f0a02a", colaLarga: true }],
    ["pez_payaso", "pez payaso", L("clownfish"), "Pez payaso anaranjado con franjas blancas.", { largo: 0.1, alto: 0.045, ancho: 0.025, color: "#f07a1a", rayas: 3 }],
    ["pez_angel", "pez ángel", L("escalar|angelfish"), "Pez ángel alto y plano de aletas largas.", { tipo: "angel", largo: 0.12, alto: 0.07, ancho: 0.015, color: "#e8d84a", color2: "#3a5ab0" }],
    ["pez_globo", "pez globo", L("puffer fish|pufferfish"), "Pez globo inflado y redondo con espinitas.", { tipo: "globo", largo: 0.22, color: "#d8c07a", espinas: true }],
    ["delfin", "delfín", L("delfin|dolphin"), "Delfín gris de hocico alargado y aleta dorsal curva.", { tipo: "delfin", largo: 2.2, alto: 0.45, ancho: 0.42, mat: "ceramica", color: "#7a8a9a", vientre: "#e6ecf0", color2: "#6a7a8a" }],
    ["ballena", "ballena", L("ballena jorobada|whale"), "Ballena grande de cabeza ancha y aletas pectorales largas.", { tipo: "ballena", largo: 12, alto: 2.6, ancho: 2.6, mat: "ceramica", color: "#3a4a5a", vientre: "#c8d0d6", color2: "#34424f" }],
    ["foca", "foca", L("seal"), "Foca gris echada con aletas y bigotes, de cabeza redonda.", { tipo: "foca", largo: 1.5, alto: 0.5, ancho: 0.5, mat: "ceramica", color: "#8a8a88" }, "suelo"],
    ["lobo_marino", "lobo marino", L("león marino|sea lion"), "Lobo marino marrón erguido sobre sus aletas, con orejitas.", { tipo: "foca", largo: 1.7, alto: 0.55, ancho: 0.5, mat: "ceramica", color: "#6a4a32", erguida: true, orejitas: true }, "suelo"],
  ]),
  ...lote("reptil", "animales", "suelo", [
    ["tortuga", "tortuga", L("tortuga de tierra|turtle|tortoise"), "Tortuga de tierra de caparazón alto con placas.", { tipo: "tortuga", largo: 0.35, color: "#8a9a5a", color2: "#6a5232" }],
    ["tortuga_marina", "tortuga marina", L("tortuga de mar|sea turtle"), "Tortuga marina de caparazón plano y aletas grandes.", { tipo: "tortuga_marina", largo: 0.9, color: "#7a9a7a", color2: "#5a6a3a", colorPlaca: "#4a5a2a" }, "agua"],
    ["rana", "rana", L("sapito|frog"), "Rana verde sentada de ojos saltones.", { tipo: "rana", largo: 0.1, color: "#4aa03a" }],
    ["lagartija", "lagartija", L("lagarto pequeño|gecko|lizard"), "Lagartija de cola larga y patas abiertas.", { tipo: "lagartija", largo: 0.2, color: "#8a8a4a" }],
    ["iguana", "iguana", L("iguana verde"), "Iguana verde con cresta de púas en el lomo.", { tipo: "iguana", largo: 1.2, color: "#5a9a4a", color2: "#3a6a2a", cresta: true }],
  ]),
  ...lote("bichito", "animales", "suelo", [
    ["mariposa", "mariposa", L("butterfly"), "Mariposa anaranjada de alas abiertas con bordes negros.", { tipo: "mariposa", largo: 0.08, color: "#f08a1a" }, "aire"],
    ["mariposa_azul", "mariposa azul grande", L("morfo azul|blue butterfly"), "Mariposa grande azul con las alas casi planas.", { tipo: "mariposa", largo: 0.13, color: "#2a6ad8", color2: "#121a2a", abre: 0.1 }, "aire"],
    ["abeja", "abeja", L("abejita|bee"), "Abeja amarilla con franjas negras y alas transparentes.", { tipo: "abeja", largo: 0.03, color: "#f2c21e" }, "aire"],
    ["mariquita", "mariquita", L("vaquita de san antonio|ladybug"), "Mariquita roja con puntos negros.", { tipo: "mariquita", largo: 0.02, color: "#d8221e" }],
    ["hormiga", "hormiga", L("ant"), "Hormiga de tres segmentos y seis patas.", { tipo: "hormiga", largo: 0.015, color: "#5a2a1a" }],
    ["caracol", "caracol", L("snail"), "Caracol de concha en espiral y cuernitos.", { tipo: "caracol", largo: 0.06, color: "#b5753e", color2: "#c9b28a" }],
    ["cangrejo", "cangrejo", L("crab"), "Cangrejo rojo de pinzas grandes y ojos en antenas.", { tipo: "cangrejo", largo: 0.15, color: "#d8462a" }],
    ["libelula", "libélula", L("caballito del diablo|dragonfly"), "Libélula azul de cuerpo largo y cuatro alas transparentes.", { tipo: "libelula", largo: 0.08, color2: "#2a7ac8" }, "aire"],
    ["oruga", "oruga", L("gusanito|caterpillar"), "Oruga verde de anillos con antenitas.", { tipo: "oruga", largo: 0.06, color: "#7ac83a", color2: "#5aa82a" }],
  ]),
  ...lote("erguido", "animales", "suelo", [
    ["conejo_sentado", "conejo sentado", L("conejo parado|sitting rabbit"), "Conejo blanco sentado con las orejas largas paradas.", { alto: 0.26, ancho: 0.15, color: "#f2eee8", claro: "#fbf8f4", orejas: "larga", tamOreja: 0.12, abreOreja: 0.15, colorOreja: "#f0c8c8", pie: 0.12, hocico: [0.022, 0.018, 0.018], tamOjo: 0.2, colorNariz: "#e89a9a", cola: "corta" }],
    ["ardilla", "ardilla", L("squirrel"), "Ardilla sentada sosteniendo una nuez, con cola esponjosa.", { alto: 0.22, ancho: 0.1, color: "#b5652a", claro: "#f0dcc0", orejas: "punta", tamOreja: 0.03, cola: "esponjosa", objeto: "nuez", tamOjo: 0.22 }],
    ["canguro", "canguro", L("kangaroo"), "Canguro de pie sobre patas grandes, con cola gruesa apoyada en el suelo.", { alto: 1.5, ancho: 0.4, color: "#b5814a", claro: "#e8d0b0", inclina: 0.25, cuerpoY: 0.5, cuerpoAlto: 0.28, cabeza: 0.11, cabezaZ: 0.45, hocico: [0.05, 0.045, 0.08], orejas: "punta", tamOreja: 0.12, pie: 0.4, cola: "gruesa", largoBrazo: 0.25 }],
    ["mono", "mono", L("monito|chimpancé|monkey"), "Mono marrón sentado de cara clara y cola larga enroscada.", { alto: 0.55, ancho: 0.3, color: "#6a4630", claro: "#d8b890", cara: "#e8c8a0", orejas: "redonda", tamOreja: 0.05, colorOreja: "#d8b890", hocico: [0.05, 0.035, 0.04], cola: "rizada", largoBrazo: 0.3 }],
    ["oso_sentado", "osito sentado", L("oso de peluche|osito|teddy bear"), "Osito marrón sentado de panza clara, tierno y redondo.", { alto: 0.8, ancho: 0.45, color: "#8a5a34", claro: "#d8b890", orejas: "redonda", tamOreja: 0.06, hocico: [0.06, 0.045, 0.05], colorHocico: "#d8b890", cola: "corta" }],
    ["panda_sentado", "panda sentado", L("panda comiendo bambú|sitting panda"), "Panda sentado comiendo un tallo de bambú.", { alto: 0.9, ancho: 0.55, color: "#f2f0ea", color2: "#1c1c1c", claro: "#f2f0ea", patasSec: true, brazosSec: true, hombros: true, orejas: "redonda", tamOreja: 0.07, colorOreja: "#1c1c1c", antifaz: "#1c1c1c", hocico: [0.07, 0.05, 0.05], objeto: "bambu", panza: false, tamOjo: 0.1, cola: "corta" }],
    ["suricata", "suricata", L("suricato|meerkat"), "Suricata de pie, alta y atenta, con antifaz oscuro.", { alto: 0.32, ancho: 0.09, color: "#c8a878", claro: "#e8d8b8", cuerpoY: 0.45, cuerpoAlto: 0.32, cabeza: 0.032, hocico: [0.015, 0.012, 0.025], orejas: "redonda", tamOreja: 0.012, antifaz: "#3a2a1e", cola: "gruesa", pie: 0.06, largoBrazo: 0.06 }],
    ["koala", "koala", L("koala bear"), "Koala gris sentado de orejas peludas y nariz grande.", { alto: 0.7, ancho: 0.42, color: "#9a9692", claro: "#e8e4de", orejas: "redonda", tamOreja: 0.09, colorOreja: "#e8e4de", hocico: [0.04, 0.05, 0.03], colorNariz: "#2a2624", cola: "corta" }],
  ]),
];
export { FAMILIAS };
