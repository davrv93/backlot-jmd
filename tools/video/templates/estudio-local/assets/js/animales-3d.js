/* Animales de los cuentos infantiles y de las historias bíblicas para niños: oveja (y cordero), burro, camello, león,
 * paloma, gallina, pato, conejo, oso, zorro, rana, cabra, elefante, jirafa y ballena, más el bebé (en su cesta o en el
 * pesebre; en brazos lo pone vestuario-3d.js). Mismo contrato que actores-3d.js:
 *
 *   FABRICAS_ANIMALES[id](m1, m2, e) → { grupo, animar(accion, t), alto, largo, ancho, clase, vel, objetivos }
 *    · grupo mira a +x, pies en y = -1.2, centrado en x = 0, z = 0. animar sólo mueve piezas propias.
 *    · objetivos = { cara: [x, y], cuerpo: [x, y] }: dónde mirar con la cámara, en metros desde los pies (x hacia adelante).
 *    · Tamaños reales (en metros) junto a las personas: un burro es más bajo que un caballo, el elefante es grande y la
 *      gallina, chica. El cordero es la oveja a 0,62 (sale del nombre: «cordero», «corderito»).
 *    · Nada agresivo: el león descansa y gira la cabeza con calma, la ballena sonríe y saluda con la cola.
 *
 * Usa las piezas de actores-3d.js (cuadrúpedos y aves por parámetros). Importa de actores-3d.js sólo funciones que
 * llama al armar (la importación es circular: actores-3d.js agrega estas fábricas a las suyas).
 * Todo sale de t: nada de Date, performance.now, Math.random ni requestAnimationFrame.
 */
import { THREE, col, mat, rng, plan } from "./nucleo-3d.js";
import { fbm3 } from "./texturas-3d.js";
import { cuadrupedo, ave, piv, pon, Geo, pelaje, tono, variar, aclarar, ojitos, ojo, eslabones, pata, casco, pezuna, vel0, esc, cuerpoE, cuerpoX,
  miembro, tuboV, fusionar, deformar, lanudo, manchar, fisico, tela, plastico, luz, placa, paso01, recorrido, PERFIL } from "./actores-3d.js";
import { fichaDe } from "./vestuario-3d.js";

const PI = Math.PI, TAU = PI * 2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => { x = lim(x); return x * x * (3 - 2 * x); };
const mez = (a, b, k) => a + (b - a) * k;
const ciclo = (t, T) => ((((t / T) % 1) + 1) % 1);
const sinT = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// Color por vértice en RGB (manchas de color de verdad, no sólo más claro u oscuro): fn(x, y, z) → [r, g, b] multiplicadores.
function pintar(geo, fn) {
  const pos = geo.attributes.position, c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const k = fn(pos.getX(i), pos.getY(i), pos.getZ(i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return geo;
}
// Grano suave del pelaje, multiplicado por un color (para pintar()).
const grano = (x, y, z, f = 9, a = 0.12, s = 3) => 1 - a + 2 * a * fbm3(x * f + 11, y * f + 7, z * f + 3, 2, s);
// Material de pelo con color por vértice que manda pintar() (pelaje() trae vertexColors).
const piel = (hex, e, o = {}) => pelaje(mat(hex), e, { amp: 0.08, frec: 9, rug: 0.82, sheen: 0.6, ...o });

// Dónde mira la cámara: la cabeza del animal en reposo, medida en el grupo ya armado.
const _v = new THREE.Vector3();
function conObjetivos(a, cabeza, cuerpo) {
  a.grupo.updateMatrixWorld(true);
  const cara = cabeza ? (cabeza.getWorldPosition(_v), [_v.x, _v.y + 1.2]) : [a.largo * 0.4, a.alto * 0.75];
  a.objetivos = { cara, cuerpo: cuerpo || [0, a.alto * 0.45] };
  return a;
}
// Cuadrúpedo con su objetivo de cámara (la cabeza).
function cuad(e, o) {
  let h = null;
  const cab = o.cabeza;
  o.cabeza = (q) => { h = q; return cab(q); };
  const a = cuadrupedo(e, o);
  a.animar("esperar", 0);
  return conObjetivos(a, h, [0, o.H + (o.oy || 0)]);
}
function pajaro(e, o) {
  let h = null;
  const cab = o.cabeza;
  o.cabeza = (q) => { h = q; return cab(q); };
  const a = ave(e, o);
  return conObjetivos(a, h, [0, o.hp + o.ry]);
}
// Escala un actor alrededor de sus pies (el cordero es una oveja chica).
function escalar(a, s) {
  if (Math.abs(s - 1) < 1e-3) return a;
  const g = new THREE.Group();
  g.add(a.grupo);
  a.grupo.scale.setScalar(s);
  a.grupo.position.y = -1.2 + 1.2 * s;
  const vel = {};
  for (const k in a.vel) vel[k] = a.vel[k] * s;
  return { ...a, grupo: g, alto: a.alto * s, largo: a.largo * s, ancho: a.ancho * s, vel,
    objetivos: a.objetivos && { cara: a.objetivos.cara.map((v) => v * s), cuerpo: a.objetivos.cuerpo.map((v) => v * s) } };
}
// ¿Es una cría? («cordero», «corderito», «pollito», «cabrito», «osito»… o rasgos.edad = nino / cria)
function cria(e, re) {
  const f = fichaDe(e), ed = (f.rasgos || {}).edad;
  return ed === "nino" || ed === "cria" || re.test(sinT(f.nombre));
}
// Mechones curvos unidos en una malla (crines, colas, flecos).
function mechones(n, fn, r, semilla) {
  const R = rng(semilla), g = [];
  for (let i = 0; i < n; i++) g.push(tuboV(fn(i, R), (u) => r * (1 - 0.8 * u) * (0.7 + 0.6 * R()), 12, 6));
  return fusionar(g);
}
// Párpado lento: cierra un instante cada T s (en la fase propia de cada animal).
const parpadeo = (t, T = 4.3, fase = 0.3) => { const u = ciclo(t + fase, T); return u < 0.05 ? 1 - Math.sin((u / 0.05) * PI) * 0.92 : 1; };

export const FABRICAS_ANIMALES = {
  // ── Oveja (y cordero) ──────────────────────────────────────────────────────
  oveja(m1, m2, e) {
    const chica = cria(e, /^(corder|borreguit|ovejit)/);
    const base = tono(m1, e, "#f2ead9", "color", { roughness: 0.95 });
    const lana = pelaje(base, e, { amp: 0.1, frec: 9, rug: 0.97, sheen: 1 }), cara = piel("#5b4a40", e, { amp: 0.05, frec: 14, rug: 0.7 });
    const pezM = plastico("#2c2420", 0.5), boca = plastico("#2a201c", 0.5);
    const L1 = 0.2, L2 = 0.21;
    let orejas = [];
    const a = cuad(e, {
      H: 0.47, L1, L2, P: 0.05, rc: 0.24, lc: 0.4, oy: 0.12, sz: 0.9, xp: 0.24, zp: 0.11, r1: 0.05, r1h: 0.06, r2: 0.028,
      mc: lana, pie: pezuna(pezM, 0.032, 0.045),
      torso: lanudo(cuerpoX([[-0.45, 0.1, 0.11, 0.17], [-0.38, 0.22, 0.23, 0.14], [-0.18, 0.26, 0.27, 0.12], [0.08, 0.26, 0.27, 0.12],
        [0.3, 0.24, 0.25, 0.13], [0.42, 0.16, 0.17, 0.17], [0.47, 0.07, 0.07, 0.2]], { seg: 40, sub: 6 }), 0.05, 9, 5),
      pataSup: (sup) => pon(sup, lanudo(miembro(L1, [[0, 0.075, 0.085], [0.55, 0.05, 0.055], [1, 0.03, 0.032]], { seg: 18, sub: 5 }), 0.014, 16, 7), lana),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.026, 0.028], [0.7, 0.021, 0.023], [1, 0.024, 0.026]], { seg: 12 }), cara),
      cx: 0.4, cy: 0.17, cang: 0.75, cr: 0.09, cl: 0.12, cL: 0.2,
      cuelloGeo: lanudo(cuerpoE([[-0.1, 0.14, 0.16], [0.08, 0.11, 0.12, 0.01], [0.22, 0.085, 0.09, 0.015]], { seg: 24, sub: 5 }), 0.03, 11, 6),
      mcu: lana,
      cabeza(h) {
        pon(h, cuerpoX([[-0.07, 0.055, 0.065, 0.025], [0.02, 0.06, 0.07, 0.012], [0.1, 0.048, 0.056, -0.01], [0.17, 0.038, 0.042, -0.026], [0.2, 0.03, 0.03, -0.03]], { seg: 22 }), cara);
        pon(h, lanudo(new THREE.SphereGeometry(0.075, 20, 14), 0.018, 20, 9), lana, -0.045, 0.07, 0, { s: [1.15, 0.75, 1.05] });
        [1, -1].forEach((l) => pon(h, Geo.esf(1, 10, 8), boca, 0.195, -0.01, l * 0.014, { s: [0.006, 0.008, 0.005] }));
        pon(h, tuboV([[0.18, -0.045, -0.018], [0.192, -0.05, 0], [0.18, -0.045, 0.018]], 0.0035, 10, 5), boca);
        orejas = [1, -1].map((l) => {
          const q = piv(h, -0.02, 0.035, l * 0.06);
          q.rotation.set(l * 1.45, 0, 0.25);
          pon(q, cuerpoE([[0, 0.014, 0.01], [0.04, 0.026, 0.012], [0.095, 0.005, 0.005]], { seg: 14 }), cara);
          return q;
        });
        return { ojos: ojitos(h, 0.017, [0.05, 0.04], 0.052, "#2a1c12", { lado: 0.95, sinBlanco: true, parpado: cara }), orejas };
      },
      colx: -0.45, coly: 0.18,
      cola(c) { pon(c, lanudo(new THREE.SphereGeometry(0.055, 16, 12), 0.014, 18, 8), lana, -0.02, -0.06, 0, { s: [0.8, 1.5, 0.8] }); return [c]; },
      paso: { c: 1.05, A: 0.32, B: 0.7 }, carrera: { c: 1.9, A: 0.55, B: 0.95, tipo: "trote" },
      comer: [1.25, 0.75, 0.16, 0.25], dormir: [1.3, -2.55, 1.15, -2.5, 0.3],
      salto: 0.3, alto: 1.05, largo: 1.1,
      anim(acc, t, p) {
        const tic = ciclo(t + 0.7, 3.4) < 0.12 ? Math.sin(PI * ciclo(t + 0.7, 3.4) / 0.12) : 0;
        orejas.forEach((o, i) => { o.rotation.z = 0.25 + 0.3 * tic * (i ? 0.4 : 1); });
        if (acc === "comer") p.coY = 0.2 * Math.sin(TAU * 1.1 * t);
      },
    });
    return chica ? escalar(a, 0.62) : a;
  },

  // ── Burro: más bajo que el caballo, orejas largas y hocico claro ──────────────
  burro(m1, m2, e) {
    const chico = cria(e, /^(burrit|pollin)/);
    const base = tono(m1, e, "#80786e", "color", { roughness: 0.78 });
    const pelo = pelaje(base, e, { amp: 0.06, frec: 6, rug: 0.75, sheen: 0.6 });
    const claro = piel("#e9e3d8", e, { amp: 0.05 }), oscuro = pelaje(mat("#3a332e"), e, { amp: 0.2, frec: 30, rug: 0.7, sheen: 1 });
    const cascoM = new THREE.MeshPhysicalMaterial({ color: col("#2e2824"), roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }), nariz = plastico("#2a2420", 0.45);
    // vientre y patas por dentro más claros (como los burros de verdad)
    const vientre = (geo) => manchar(geo, 0.06, 6, 3, (x, y) => 1 + 0.45 * paso01((-0.04 - y) / 0.1));
    const L1 = 0.36, L2 = 0.36;
    let orejas = [];
    const a = cuad(e, {
      H: 0.8, L1, L2, P: 0.06, rc: 0.25, lc: 0.62, oy: 0.12, sz: 0.82, xp: 0.34, zp: 0.13, r1: 0.08, r1h: 0.1, r2: 0.042,
      mc: pelo, pie: casco(cascoM, 0.05, 0.06),
      torso: vientre(cuerpoX([[-0.6, 0.08, 0.09, 0.2], [-0.52, 0.18, 0.21, 0.16], [-0.36, 0.21, 0.25, 0.12], [-0.12, 0.215, 0.26, 0.1], [0.14, 0.215, 0.26, 0.1],
        [0.36, 0.2, 0.245, 0.14], [0.48, 0.15, 0.19, 0.18], [0.55, 0.08, 0.09, 0.22]], { seg: 32, sub: 5 })),
      pataSup: (sup, del) => pon(sup, del ? miembro(L1, [[0, 0.08, 0.09, -0.015], [0.4, 0.065, 0.075], [0.85, 0.04, 0.046], [1, 0.04, 0.045]], { seg: 16 })
        : miembro(L1, [[0, 0.1, 0.13, -0.02], [0.4, 0.078, 0.1, -0.01], [0.85, 0.043, 0.052], [1, 0.04, 0.046]], { seg: 16 }), pelo),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.04, 0.045], [0.45, 0.03, 0.036], [0.85, 0.034, 0.04], [1, 0.04, 0.044]], { seg: 14 }), pelo),
      cx: 0.43, cy: 0.17, cang: 0.6, cr: 0.12, cl: 0.36, cL: 0.52, csz: 0.8,
      cuelloGeo: cuerpoE([[-0.1, 0.12, 0.19, 0.02], [0.1, 0.1, 0.16, 0.0], [0.3, 0.08, 0.12, -0.01], [0.52, 0.07, 0.09, 0.0]], { seg: 26, sub: 5 }),
      cabeza(h) {
        const cab = piv(h, 0, 0, 0);
        cab.rotation.z = -0.95;
        pon(cab, cuerpoX([[-0.09, 0.075, 0.09, 0.0], [0.0, 0.082, 0.1, -0.012], [0.1, 0.066, 0.08, 0.0], [0.22, 0.058, 0.066, 0.0], [0.3, 0.06, 0.064, -0.006], [0.36, 0.046, 0.05, -0.01]], { seg: 24 }), pelo);
        pon(cab, cuerpoX([[0.22, 0.06, 0.06, -0.008], [0.3, 0.066, 0.068, -0.008], [0.375, 0.048, 0.048, -0.01]], { seg: 20 }), claro);
        [1, -1].forEach((l) => pon(cab, Geo.esf(1, 12, 8), nariz, 0.37, 0.012, l * 0.026, { s: [0.01, 0.014, 0.007], ry: l * 0.5 }));
        // anillo claro alrededor del ojo
        [1, -1].forEach((l) => pon(cab, Geo.esf(1, 14, 10), claro, 0.015, 0.06, l * 0.072, { s: [0.03, 0.026, 0.012] }));
        pon(cab, mechones(6, (i) => [[-0.07, 0.085, (i - 2.5) * 0.012], [-0.02, 0.105, (i - 2.5) * 0.014], [0.02, 0.1, (i - 2.5) * 0.016]], 0.012, 17), oscuro);
        orejas = [1, -1].map((l) => {
          const q = piv(h, -0.05, 0.1, l * 0.05);
          q.rotation.set(l * 0.32, 0, 0.18);
          // oreja larga con la punta oscura y el interior claro
          pon(q, deformar(cuerpoE([[0, 0.034, 0.024], [0.11, 0.05, 0.028], [0.23, 0.038, 0.022], [0.31, 0.004, 0.006]], { seg: 16 }), (v) => { v.x += 0.2 * v.y * v.y; }), pelo);
          pon(q, cuerpoE([[0.24, 0.03, 0.018], [0.305, 0.006, 0.007]], { seg: 12 }), oscuro, 0.014, 0, 0);
          pon(q, cuerpoE([[0.03, 0.026, 0.006], [0.2, 0.028, 0.006]], { seg: 10 }), claro, 0.022, 0, 0);
          return q;
        });
        return { ojos: ojitos(cab, 0.022, [0.015, 0.062], 0.073, "#22150d", { lado: 0.85, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.58, coly: 0.25,
      cola(c) {
        pon(c, tuboV([[0, 0, 0], [-0.05, -0.15, 0], [-0.07, -0.42, 0]], (u) => 0.025 * (1 - 0.5 * u), 14, 8), pelo);
        pon(c, mechones(8, (i, R) => { const z = (R() - 0.5) * 0.04; return [[-0.07, -0.38, z], [-0.08, -0.5, z * 1.5], [-0.07 - R() * 0.03, -0.6, z * 2]]; }, 0.018, 29), oscuro);
        return [c];
      },
      extra(cuerpo, cuello) {
        // crin corta y erguida a lo largo de la cresta del cuello
        pon(cuello, mechones(16, (i, R) => { const y = 0.03 + (i / 15) * 0.5, x = -(0.11 - 0.05 * (i / 15)); return [[x + 0.02, y, 0], [x - 0.03, y + 0.015, 0], [x - 0.07 - R() * 0.01, y + 0.03, 0]]; }, 0.02, 33), oscuro);
      },
      paso: { c: 1.0, A: 0.3, B: 0.7 }, carrera: { c: 1.8, A: 0.52, B: 0.95, tipo: "trote" },
      comer: [1.75, 0.55, 0.12, 0.2], dormir: [1.3, -2.55, 1.15, -2.5, 0.35],
      salto: 0.4, alto: 1.6, largo: 1.75,
      anim(acc, t, p) {
        if (acc !== "correr") p.coY = 0.22 * Math.sin(TAU * 0.45 * t);
        const tic = ciclo(t + 1.1, 2.9) < 0.14 ? Math.sin(PI * ciclo(t + 1.1, 2.9) / 0.14) : 0;
        orejas.forEach((o, i) => { o.rotation.z = 0.18 + 0.35 * tic * (i ? 1 : 0.3) + 0.05 * Math.sin(TAU * 0.3 * t + i); });
      },
    });
    return chico ? escalar(a, 0.65) : a;
  },

  // ── Camello (dromedario) ──────────────────────────────────────────────────
  camello(m1, m2, e) {
    const base = tono(m1, e, "#c9a46c", "color", { roughness: 0.8 });
    const pelo = pelaje(base, e, { amp: 0.08, frec: 7, rug: 0.85, sheen: 0.8 });
    const claro = piel("#dcc196", e, { amp: 0.05 }), oscuro = pelaje(mat("#7a5634"), e, { amp: 0.18, frec: 28, rug: 0.8 });
    const almohadilla = plastico("#6d5a47", 0.8), nariz = plastico("#3b2d22", 0.5);
    // la joroba más oscura arriba
    const joroba = (geo) => manchar(geo, 0.06, 5, 4, (x, y) => 1 - 0.14 * paso01((y - 0.45) / 0.25) + 0.12 * paso01((-0.02 - y) / 0.12));
    const L1 = 0.64, L2 = 0.62, P = 0.07;
    const a = cuad(e, {
      H: 1.33, L1, L2, P, rc: 0.33, lc: 0.75, oy: 0.15, sz: 0.85, xp: 0.42, zp: 0.15, r1: 0.1, r1h: 0.12, r2: 0.045,
      mc: pelo,
      pie: (inf, L2) => pon(inf, deformar(new THREE.SphereGeometry(1, 18, 12), (v) => v.set(v.x * 0.085, Math.max(v.y, -0.55) * 0.055, v.z * 0.075)), almohadilla, 0.015, -L2 - P + 0.03, 0),
      torso: joroba(cuerpoX([[-0.7, 0.08, 0.1, 0.2], [-0.6, 0.2, 0.23, 0.17], [-0.4, 0.26, 0.3, 0.17], [-0.15, 0.27, 0.42, 0.3], [0.06, 0.27, 0.44, 0.32],
        [0.28, 0.26, 0.33, 0.2], [0.48, 0.22, 0.27, 0.15], [0.62, 0.1, 0.12, 0.18]], { seg: 36, sub: 6 })),
      pataSup: (sup, del) => pon(sup, del ? miembro(L1, [[0, 0.1, 0.13], [0.35, 0.07, 0.08], [0.8, 0.045, 0.05], [1, 0.05, 0.055]], { seg: 16 })
        : miembro(L1, [[0, 0.12, 0.17, -0.02], [0.35, 0.08, 0.1], [0.8, 0.045, 0.052], [1, 0.05, 0.055]], { seg: 16 }), pelo),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.048, 0.052], [0.5, 0.034, 0.037], [0.9, 0.04, 0.042], [1, 0.05, 0.05]], { seg: 14 }), pelo),
      cx: 0.58, cy: 0.12, cang: 1.0, cr: 0.11, cl: 0.75, cL: 0.92,
      // cuello en S: baja hacia adelante y sube a la cabeza
      cuelloGeo: cuerpoE([[-0.1, 0.13, 0.2, 0.0], [0.2, 0.1, 0.15, 0.06], [0.5, 0.075, 0.1, 0.03], [0.78, 0.065, 0.085, -0.08], [0.95, 0.06, 0.075, -0.15]], { seg: 26, sub: 6 }),
      cabeza(h) {
        const cab = piv(h, -0.12, 0.0, 0);
        pon(cab, cuerpoX([[-0.1, 0.068, 0.075, 0.02], [0.02, 0.074, 0.082, 0.012], [0.14, 0.058, 0.066, -0.008], [0.25, 0.05, 0.056, -0.028], [0.31, 0.046, 0.05, -0.04]], { seg: 22 }), pelo);
        // labio de arriba partido y colgante, el de abajo flojo
        pon(cab, cuerpoX([[0.24, 0.05, 0.03, -0.07], [0.31, 0.042, 0.022, -0.075]], { seg: 14 }), claro);
        [1, -1].forEach((l) => pon(cab, tuboV([[0.3, -0.01, l * 0.018], [0.315, -0.02, l * 0.026]], 0.004, 6, 5), nariz));
        pon(cab, lanudo(new THREE.SphereGeometry(0.06, 14, 10), 0.012, 30, 4), oscuro, -0.06, 0.07, 0, { s: [1.2, 0.6, 1] });
        const orejas = [1, -1].map((l) => { const q = piv(cab, -0.08, 0.06, l * 0.055); q.rotation.set(l * 0.7, 0, -0.2); pon(q, cuerpoE([[0, 0.02, 0.012], [0.035, 0.02, 0.012], [0.06, 0.004, 0.004]], { seg: 12 }), pelo); return q; });
        return { ojos: ojitos(cab, 0.02, [0.03, 0.045], 0.07, "#241710", { lado: 0.85, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.68, coly: 0.25,
      cola(c) {
        pon(c, tuboV([[0, 0, 0], [-0.04, -0.2, 0], [-0.05, -0.5, 0]], (u) => 0.025 * (1 - 0.5 * u), 14, 8), pelo);
        pon(c, mechones(7, (i, R) => { const z = (R() - 0.5) * 0.04; return [[-0.05, -0.45, z], [-0.06, -0.58, z * 1.5]]; }, 0.016, 41), oscuro);
        return [c];
      },
      extra(cuerpo, cuello) {
        // pelo más largo bajo el cuello y en la joroba
        pon(cuello, mechones(10, (i, R) => { const y = 0.05 + (i / 9) * 0.55; return [[0.09, y, (R() - 0.5) * 0.05], [0.13, y - 0.06, (R() - 0.5) * 0.06]]; }, 0.022, 51), oscuro);
      },
      paso: { c: 0.75, A: 0.27, B: 0.6 }, carrera: { c: 1.3, A: 0.48, B: 0.9, tipo: "trote" },
      comer: [1.15, 0.55, 0.1, 0.18], dormir: [1.3, -2.55, 1.15, -2.5, 0.2],
      salto: 0.3, alto: 2.45, largo: 2.5,
      anim(acc, t, p) {
        if (acc !== "correr") p.coY = 0.18 * Math.sin(TAU * 0.4 * t);
        p.cu += 0.04 * Math.sin(TAU * 0.2 * t);
      },
    });
    return a;
  },

  // ── León: grande y tranquilo; en reposo se sienta y gira la cabeza despacio ──
  leon(m1, m2, e) {
    const base = tono(m1, e, "#d4a05a", "color", { roughness: 0.8 });
    const pelo = pelaje(base, e, { amp: 0.08, frec: 7, rug: 0.82, sheen: 0.9 });
    const claro = piel("#efd9b4", e, { amp: 0.05 }), melena = pelaje(mat("#8d5426"), e, { amp: 0.18, frec: 14, rug: 0.9, sheen: 1 });
    const nariz = new THREE.MeshPhysicalMaterial({ color: col("#7a4a40"), roughness: 0.4, clearcoat: 0.5 }), boca = plastico("#4a2e26", 0.5);
    const vientre = (geo) => manchar(geo, 0.06, 6, 3, (x, y) => 1 + 0.18 * paso01((-0.05 - y) / 0.12));
    const L1 = 0.3, L2 = 0.3;
    let cola = [], ojosL = [];
    const a = cuad(e, {
      H: 0.64, L1, L2, P: 0.05, rc: 0.26, lc: 0.75, oy: 0.13, sz: 0.85, xp: 0.42, zp: 0.13, r1: 0.1, r1h: 0.12, r2: 0.05,
      mc: pelo, pie: pata(claro, 0.07, 0.06, 0.03),
      torso: vientre(cuerpoX([[-0.62, 0.09, 0.1, 0.14], [-0.54, 0.2, 0.21, 0.12], [-0.36, 0.22, 0.24, 0.12], [-0.1, 0.2, 0.225, 0.14], [0.16, 0.23, 0.27, 0.13],
        [0.38, 0.24, 0.29, 0.12], [0.52, 0.17, 0.21, 0.15], [0.58, 0.08, 0.1, 0.18]], { seg: 32, sub: 5 })),
      pataSup: (sup, del) => pon(sup, del ? miembro(L1, [[0, 0.1, 0.12], [0.5, 0.075, 0.085], [1, 0.055, 0.06]], { seg: 16 })
        : miembro(L1, [[0, 0.12, 0.17, -0.02], [0.45, 0.09, 0.12], [1, 0.05, 0.06, 0.01]], { seg: 16 }), pelo),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.055, 0.06], [0.7, 0.048, 0.052], [1, 0.052, 0.056]], { seg: 14 }), pelo),
      cx: 0.48, cy: 0.16, cang: 0.7, cr: 0.14, cl: 0.14, cL: 0.3,
      cuelloGeo: lanudo(cuerpoE([[-0.14, 0.24, 0.24], [0.08, 0.22, 0.21], [0.26, 0.19, 0.18]], { seg: 28, sub: 5 }), 0.035, 10, 7),
      mcu: melena,
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 30, 22), (v) => v.set(v.x * 0.15 * (v.x < 0 ? 1.1 : 1), v.y * 0.13 * (v.y > 0.5 ? 0.94 : 1), v.z * 0.135)), pelo, 0.0, 0.03, 0);
        // hocico ancho y claro, nariz y mentón
        [1, -1].forEach((l) => pon(h, Geo.esf(1, 16, 12), claro, 0.125, -0.025, l * 0.04, { s: [0.06, 0.05, 0.055] }));
        pon(h, Geo.esf(1, 14, 10), claro, 0.1, -0.075, 0, { s: [0.05, 0.03, 0.05] });
        pon(h, deformar(Geo.esf(1, 16, 12), (v) => { v.z *= 1 - 0.35 * Math.max(0, -v.y); }), nariz, 0.175, 0.012, 0, { s: [0.022, 0.022, 0.04] });
        pon(h, tuboV([[0.16, -0.055, -0.04], [0.172, -0.058, -0.015], [0.175, -0.05, 0], [0.172, -0.058, 0.015], [0.16, -0.055, 0.04]], 0.0035, 14, 5), boca);
        // melena: abrigo lanudo alrededor de la cara (la cara queda adelante)
        pon(h, lanudo(new THREE.SphereGeometry(1, 30, 22), 0.05, 13, 5), melena, -0.12, 0.02, 0, { s: [0.13, 0.25, 0.24] });
        pon(h, lanudo(new THREE.TorusGeometry(0.165, 0.065, 14, 30), 0.035, 12, 9), melena, -0.05, 0.02, 0, { ry: PI / 2 });
        const orejas = [1, -1].map((l) => {
          const q = piv(h, -0.02, 0.12, l * 0.1);
          q.rotation.set(l * 0.35, 0, 0);
          pon(q, new THREE.SphereGeometry(0.035, 14, 10, 0, PI), pelo, 0, 0, 0, { ry: -PI / 2, s: [1, 1, 0.45] });
          return q;
        });
        ojosL = ojitos(h, 0.02, [0.11, 0.045], 0.052, "#b9852a", { lado: 0.25, sinBlanco: true, parpado: pelo });
        return { ojos: ojosL, orejas };
      },
      colx: -0.6, coly: 0.15,
      cola(c) {
        cola = eslabones(c, 4, 0.028, 0.19, pelo, 0.35, 2.6);
        pon(cola[3], lanudo(new THREE.SphereGeometry(0.045, 14, 10), 0.015, 30, 3), melena, 0, 0.22, 0, { s: [0.9, 1.4, 0.9] });
        return cola;
      },
      paso: { c: 0.85, A: 0.32, B: 0.7 }, carrera: { c: 1.8, A: 0.62, B: 1.0, tipo: "galope" },
      comer: [1.3, 0.55, 0.22, 0.6], dormir: [1.45, -0.1, 1.15, -2.45, 0.45], sentado: [0.75, 1.35, -2.4],
      salto: 0.5, alto: 1.5, largo: 2.2,
      anim(acc, t, p) {
        cola.forEach((q, i) => { q.rotation.y = (acc === "dormir" ? 0.05 : 0.18) * Math.sin(TAU * 0.3 * t - i * 0.7); });
        if (cola[3]) cola[3].rotation.z = 0.35 + 0.25 * Math.max(0, Math.sin(TAU * 0.23 * t)) ** 3;
        if (acc === "esperar" || acc === "girar") {
          // gira la cabeza con calma de un lado a otro, con pausas, y parpadea despacio
          const u = Math.sin(TAU * 0.055 * t + 0.4);
          p.cuY = -0.3 + 0.45 * Math.sign(u) * Math.pow(Math.abs(u), 0.6);
          p.ca = 0.06 * Math.sin(TAU * 0.09 * t);
          p.ojos = Math.min(p.ojos, parpadeo(t, 5.1, 1.7));
        }
      },
    });
    return a;
  },

  // ── Oso pardo: redondo y amable ─────────────────────────────────────────────
  oso(m1, m2, e) {
    const chico = cria(e, /^(osit)/);
    const base = tono(m1, e, "#6e4b32", "color", { roughness: 0.85 });
    const pelo = pelaje(base, e, { amp: 0.12, frec: 8, rug: 0.9, sheen: 1 });
    const hocico = piel("#c2a07c", e, { amp: 0.06 }), oscuro = pelaje(variar(base, 0.6), e, { amp: 0.1 }), nariz = new THREE.MeshPhysicalMaterial({ color: col("#1d1715"), roughness: 0.3, clearcoat: 0.7 });
    const L1 = 0.28, L2 = 0.27;
    const a = cuad(e, {
      H: 0.6, L1, L2, P: 0.06, rc: 0.3, lc: 0.62, oy: 0.18, sz: 0.85, xp: 0.36, zp: 0.15, r1: 0.12, r1h: 0.14, r2: 0.08,
      mc: pelo, pie: pata(oscuro, 0.085, 0.06, 0.05),
      torso: lanudo(cuerpoX([[-0.6, 0.1, 0.11, 0.2], [-0.5, 0.25, 0.27, 0.18], [-0.3, 0.3, 0.32, 0.17], [-0.02, 0.3, 0.31, 0.18], [0.24, 0.31, 0.34, 0.22],
        [0.42, 0.27, 0.3, 0.2], [0.54, 0.17, 0.19, 0.18], [0.6, 0.08, 0.09, 0.2]], { seg: 36, sub: 6 }), 0.025, 9, 4),
      pataSup: (sup, del) => pon(sup, lanudo(del ? miembro(L1, [[0, 0.12, 0.14], [0.5, 0.1, 0.11], [1, 0.08, 0.085]], { seg: 18 })
        : miembro(L1, [[0, 0.14, 0.18, -0.02], [0.5, 0.11, 0.13], [1, 0.08, 0.085]], { seg: 18 }), 0.012, 12, 3), pelo),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.08, 0.085], [0.6, 0.075, 0.08], [1, 0.08, 0.085]], { seg: 16 }), pelo),
      cx: 0.5, cy: 0.18, cang: 1.0, cr: 0.17, cl: 0.12, cL: 0.3,
      cuelloGeo: lanudo(cuerpoE([[-0.12, 0.2, 0.22], [0.1, 0.17, 0.18], [0.26, 0.15, 0.15]], { seg: 24 }), 0.02, 9, 5),
      cabeza(h) {
        pon(h, lanudo(deformar(new THREE.SphereGeometry(1, 28, 20), (v) => v.set(v.x * 0.16, v.y * 0.15 * (v.y > 0 ? 1 : 0.92), v.z * 0.155)), 0.012, 12, 6), pelo, -0.01, 0.03, 0);
        pon(h, cuerpoX([[0.06, 0.08, 0.075, -0.01], [0.15, 0.065, 0.06, -0.02], [0.22, 0.05, 0.045, -0.03]], { seg: 20 }), hocico);
        pon(h, deformar(Geo.esf(1, 16, 12), (v) => { v.z *= 1 - 0.3 * Math.max(0, -v.y); }), nariz, 0.225, -0.012, 0, { s: [0.025, 0.022, 0.035] });
        pon(h, tuboV([[0.19, -0.065, -0.03], [0.205, -0.07, 0], [0.19, -0.065, 0.03]], 0.004, 10, 5), plastico("#2a1e18", 0.5));
        const orejas = [1, -1].map((l) => {
          const q = piv(h, -0.04, 0.15, l * 0.1);
          q.rotation.set(l * 0.4, 0, 0);
          pon(q, Geo.esf(1, 14, 10), pelo, 0, 0, 0, { s: [0.035, 0.045, 0.02] });
          pon(q, Geo.esf(1, 12, 8), hocico, 0.012, 0, 0, { s: [0.018, 0.03, 0.012] });
          return q;
        });
        return { ojos: ojitos(h, 0.017, [0.115, 0.06], 0.07, "#1e130c", { lado: 0.35, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.6, coly: 0.24,
      cola(c) { pon(c, lanudo(new THREE.SphereGeometry(0.05, 12, 10), 0.012, 20, 3), pelo); return [c]; },
      paso: { c: 0.8, A: 0.3, B: 0.7 }, carrera: { c: 1.5, A: 0.55, B: 0.95, tipo: "galope" },
      comer: [0.95, 0.6, 0.18, 0.35], dormir: [1.45, -0.1, 1.15, -2.45, 0.6], sentado: [0.9, 1.5, -2.45],
      salto: 0.35, alto: 1.35, largo: 1.9,
      anim(acc, t, p) { if (acc === "esperar") { p.ca = 0.1 * Math.sin(TAU * 0.12 * t); p.cuY = 0.3 * Math.sin(TAU * 0.07 * t); } },
    });
    return chico ? escalar(a, 0.55) : a;
  },

  // ── Zorro ─────────────────────────────────────────────────────────────────
  zorro(m1, m2, e) {
    const base = tono(m1, e, "#d06a2c", "color", { roughness: 0.8 });
    const pelo = pelaje(base, e, { amp: 0.1, frec: 9, rug: 0.82, sheen: 1 });
    const blanco = piel("#f4ece0", e, { amp: 0.05 }), negro = piel("#2a2220", e, { amp: 0.06 }), nariz = plastico("#151210", 0.35);
    const L1 = 0.17, L2 = 0.18;
    let cola = null;
    const a = cuad(e, {
      H: 0.38, L1, L2, P: 0.04, rc: 0.12, lc: 0.4, oy: 0.08, sz: 0.85, xp: 0.2, zp: 0.07, r1: 0.04, r1h: 0.05, r2: 0.026,
      mc: pelo, pie: pata(negro, 0.032, 0.04),
      torso: cuerpoX([[-0.38, 0.05, 0.06, 0.1], [-0.32, 0.095, 0.1, 0.09], [-0.18, 0.105, 0.11, 0.09], [0.04, 0.095, 0.1, 0.1], [0.2, 0.105, 0.12, 0.09],
        [0.3, 0.09, 0.105, 0.1], [0.36, 0.05, 0.06, 0.12]], { seg: 26, sub: 5 }),
      pataSup: (sup, del) => pon(sup, del ? miembro(L1, [[0, 0.045, 0.05], [0.5, 0.032, 0.036], [1, 0.022, 0.024]], { seg: 12 })
        : miembro(L1, [[0, 0.055, 0.08, -0.01], [0.45, 0.04, 0.055], [1, 0.022, 0.026, 0.006]], { seg: 12 }), pelo),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.022, 0.024], [1, 0.019, 0.021]], { seg: 10 }), negro),
      cx: 0.28, cy: 0.1, cang: 0.45, cr: 0.065, cl: 0.08, cL: 0.17,
      cuelloGeo: cuerpoE([[-0.06, 0.08, 0.09], [0.08, 0.065, 0.07], [0.18, 0.055, 0.06]], { seg: 18 }),
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 24, 18), (v) => v.set(v.x * 0.085, v.y * 0.075, v.z * 0.085 * (1 + 0.15 * Math.max(0, -v.y)))), pelo, 0, 0.02, 0);
        pon(h, cuerpoX([[0.03, 0.045, 0.045, 0.0], [0.1, 0.03, 0.03, -0.012], [0.16, 0.016, 0.016, -0.022]], { seg: 18 }), pelo);
        pon(h, cuerpoX([[0.02, 0.06, 0.03, -0.035], [0.1, 0.03, 0.018, -0.03], [0.15, 0.014, 0.01, -0.03]], { seg: 16 }), blanco);
        pon(h, Geo.esf(0.016, 12, 8), nariz, 0.165, -0.02, 0);
        const orejas = [1, -1].map((l) => {
          const q = piv(h, -0.015, 0.07, l * 0.045);
          q.rotation.set(l * 0.3, 0, -0.05);
          pon(q, cuerpoE([[0, 0.032, 0.012], [0.05, 0.022, 0.01], [0.1, 0.003, 0.004]], { seg: 12, kTapaN: 0.3 }), pelo);
          pon(q, cuerpoE([[0.004, 0.02, 0.004], [0.07, 0.008, 0.003]], { seg: 10 }), negro, -0.008, 0, 0);
          return q;
        });
        return { ojos: ojitos(h, 0.014, [0.06, 0.035], 0.04, "#b8781e", { lado: 0.4, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.35, coly: 0.1,
      cola(c) {
        cola = piv(c);
        cola.rotation.z = 2.3;
        pon(cola, lanudo(cuerpoE([[0, 0.035, 0.035], [0.12, 0.07, 0.075], [0.28, 0.065, 0.07], [0.38, 0.03, 0.03]], { seg: 18, sub: 5 }), 0.02, 14, 4), pelo);
        pon(cola, lanudo(cuerpoE([[0.32, 0.05, 0.05], [0.4, 0.02, 0.02]], { seg: 14 }), 0.012, 20, 5), blanco);
        return [c];
      },
      extra(cuerpo) { pon(cuerpo, Geo.esf(1, 16, 12), blanco, 0.26, 0.04, 0, { s: [0.05, 0.08, 0.07] }); },
      paso: { c: 1.4, A: 0.38, B: 0.75 }, carrera: { c: 2.4, A: 0.75, B: 1.1, tipo: "galope" },
      comer: [1.6, 0.8, 0.3, 1.0], dormir: [1.45, -0.1, 1.15, -2.45, 0.6], sentado: [0.95, 1.55, -2.5],
      salto: 0.45, alto: 0.8, largo: 1.1,
      anim(acc, t, p) { if (cola) cola.rotation.y = 0.2 * Math.sin(TAU * 0.4 * t); if (acc === "esperar") p.ca = 0.1 * Math.sin(TAU * 0.2 * t); },
    });
    return a;
  },

  // ── Cabra ─────────────────────────────────────────────────────────────────
  cabra(m1, m2, e) {
    const chica = cria(e, /^(cabrit|chivit)/);
    const pedido = (esc(e).color || ((e && e.datos && e.datos.aspecto) || {}).color);
    const base = tono(m1, e, "#efe8dc", "color", { roughness: 0.8 });
    const pelo = pelaje(base, e, { amp: 0.08, frec: 9, rug: 0.85, sheen: 0.8 });
    // manchas pardas por vértice (si no pidieron un color)
    const mancha = (geo, sem = 5) => pedido ? geo : pintar(geo, (x, y, z) => { const n = fbm3(x * 3.1 + 2, y * 3.1, z * 2 + sem, 3, 17); const k = paso01((n - 0.58) / 0.03); const g = grano(x, y, z); return [g * mez(1, 0.62, k), g * mez(1, 0.44, k), g * mez(1, 0.3, k)]; });
    const cuerno = new THREE.MeshPhysicalMaterial({ color: col("#b8a68a"), roughness: 0.4, clearcoat: 0.4 }), pezM = plastico("#3a302a", 0.5), nariz = plastico("#5e4a44", 0.5);
    const L1 = 0.24, L2 = 0.24;
    let orejas = [], colita = null;
    const a = cuad(e, {
      H: 0.5, L1, L2, P: 0.045, rc: 0.19, lc: 0.42, oy: 0.12, sz: 0.85, xp: 0.25, zp: 0.1, r1: 0.05, r1h: 0.06, r2: 0.026,
      mc: pelo, pie: pezuna(pezM, 0.03, 0.045),
      torso: mancha(cuerpoX([[-0.42, 0.08, 0.09, 0.15], [-0.36, 0.16, 0.18, 0.12], [-0.18, 0.18, 0.21, 0.1], [0.08, 0.18, 0.21, 0.1], [0.28, 0.17, 0.2, 0.12],
        [0.38, 0.11, 0.13, 0.16], [0.43, 0.05, 0.06, 0.19]], { seg: 30, sub: 5 })),
      pataSup: (sup, del) => pon(sup, mancha(del ? miembro(L1, [[0, 0.055, 0.065], [0.5, 0.038, 0.042], [1, 0.026, 0.028]], { seg: 12 })
        : miembro(L1, [[0, 0.065, 0.09, -0.01], [0.45, 0.045, 0.058], [1, 0.026, 0.03]], { seg: 12 }), 9), pelo),
      pataInf: (inf) => pon(inf, miembro(L2, [[0, 0.024, 0.026], [0.8, 0.02, 0.022], [1, 0.022, 0.024]], { seg: 10 }), pelo),
      cx: 0.36, cy: 0.15, cang: 0.42, cr: 0.075, cl: 0.22, cL: 0.3,
      cuelloGeo: mancha(cuerpoE([[-0.08, 0.09, 0.12], [0.1, 0.07, 0.09], [0.26, 0.06, 0.07]], { seg: 20 }), 13),
      cabeza(h) {
        const c = piv(h, 0, 0, 0);
        c.rotation.z = -0.5;
        pon(c, cuerpoX([[-0.08, 0.055, 0.065, 0.015], [0.02, 0.058, 0.07, 0.008], [0.12, 0.042, 0.05, -0.01], [0.2, 0.032, 0.036, -0.022], [0.23, 0.026, 0.028, -0.026]], { seg: 22 }), pelo);
        [1, -1].forEach((l) => pon(c, Geo.esf(1, 10, 8), nariz, 0.226, -0.016, l * 0.012, { s: [0.006, 0.008, 0.005] }));
        // barbita bajo el mentón
        pon(c, mechones(7, (i, R) => [[0.12 + R() * 0.02, -0.045, (R() - 0.5) * 0.02], [0.1, -0.1, (R() - 0.5) * 0.025], [0.09 + R() * 0.01, -0.14, (R() - 0.5) * 0.02]], 0.012, 61), pelo);
        // cuernos cortos que se curvan hacia atrás
        [1, -1].forEach((l) => pon(c, tuboV([[-0.03, 0.06, l * 0.03], [-0.05, 0.12, l * 0.04], [-0.11, 0.16, l * 0.05], [-0.16, 0.15, l * 0.055]], (u) => 0.016 * (1 - 0.75 * u), 14, 8), cuerno));
        orejas = [1, -1].map((l) => {
          const q = piv(c, -0.04, 0.03, l * 0.055);
          q.rotation.set(l * 1.6, 0, 0.35);
          pon(q, cuerpoE([[0, 0.014, 0.008], [0.04, 0.024, 0.01], [0.09, 0.005, 0.005]], { seg: 12 }), pelo);
          return q;
        });
        return { ojos: ojitos(c, 0.016, [0.04, 0.035], 0.055, "#7a5a1e", { lado: 0.95, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.42, coly: 0.2,
      cola(c) { colita = piv(c); pon(colita, cuerpoE([[0, 0.025, 0.02], [0.05, 0.022, 0.018], [0.1, 0.004, 0.004]], { seg: 10 }), pelo); colita.rotation.z = 0.4; return [c]; },
      paso: { c: 1.15, A: 0.32, B: 0.7 }, carrera: { c: 2.0, A: 0.55, B: 0.95, tipo: "trote" },
      comer: [1.3, 0.8, 0.14, 0.2], dormir: [1.3, -2.55, 1.15, -2.5, 0.3],
      salto: 0.5, alto: 1.0, largo: 1.0,
      anim(acc, t) {
        if (colita) colita.rotation.z = 0.4 + 0.3 * Math.max(0, Math.sin(TAU * 1.6 * t)) ** 4;
        orejas.forEach((o, i) => { o.rotation.z = 0.35 + 0.08 * Math.sin(TAU * 0.5 * t + i * 2); });
      },
    });
    return chica ? escalar(a, 0.62) : a;
  },

  // ── Elefante: grande, con trompa y orejas que abanican ─────────────────────
  elefante(m1, m2, e) {
    const chico = cria(e, /^(elefantit)/);
    const base = tono(m1, e, "#7c7774", "color", { roughness: 0.9 });
    const piel0 = fisico(base, { roughness: 0.92, sheen: 0.2, sheenColor: col("#b8b2aa"), specularIntensity: 0.4, vertexColors: true });
    // arrugas: surcos finos por color y relieve
    const arrugas = (geo, f = 16, a = 0.008) => manchar(lanudo(geo, a, f, 7), 0.08, f * 0.6, 5);
    const una = plastico("#d8d2c4", 0.5), marfil = new THREE.MeshPhysicalMaterial({ color: col("#efe6d2"), roughness: 0.35, clearcoat: 0.6 });
    const orejaM = fisico(variar(base, 0.95), { roughness: 0.85, side: THREE.DoubleSide, vertexColors: true });
    const L1 = 0.68, L2 = 0.66, P = 0.08;
    let orejas = [], trompa = [];
    const a = cuad(e, {
      H: 1.42, L1, L2, P, rc: 0.6, lc: 1.2, oy: 0.5, sz: 0.85, xp: 0.62, zp: 0.36, r1: 0.25, r1h: 0.28, r2: 0.18, rp: 0.02,
      mc: piel0,
      pie: (inf, L2) => {
        pon(inf, cuerpoE([[-L2 - P, 0.2, 0.21], [-L2 - P * 0.3, 0.2, 0.215], [-L2 + 0.05, 0.18, 0.19]], { seg: 22, kTapa0: 0.05 }), piel0);
        for (const k of [-1, 0, 1]) pon(inf, Geo.esf(1, 10, 8), una, 0.17 * Math.cos(k * 0.5), -L2 - P + 0.035, 0.17 * Math.sin(k * 0.5), { s: [0.03, 0.03, 0.045] });
      },
      torso: arrugas(cuerpoX([[-1.12, 0.2, 0.22, 0.6], [-1.02, 0.52, 0.58, 0.5], [-0.72, 0.66, 0.74, 0.46], [-0.3, 0.68, 0.78, 0.46], [0.2, 0.68, 0.8, 0.5],
        [0.55, 0.64, 0.77, 0.55], [0.8, 0.48, 0.6, 0.6], [0.9, 0.25, 0.3, 0.62]], { seg: 44, sub: 6 }), 9, 0.012),
      pataSup: (sup, del) => pon(sup, arrugas(miembro(L1, [[0, 0.27, 0.31], [0.5, 0.22, 0.24], [1, 0.185, 0.195]], { seg: 22, sub: 4 })), piel0),
      pataInf: (inf) => pon(inf, arrugas(miembro(L2, [[0, 0.185, 0.195], [0.6, 0.175, 0.185], [1, 0.2, 0.21]], { seg: 22, sub: 4 }), 22, 0.01), piel0),
      cx: 0.82, cy: 0.62, cang: 0.35, cr: 0.3, cl: 0.2, cL: 0.32,
      cuelloGeo: arrugas(cuerpoE([[-0.18, 0.44, 0.44], [0.1, 0.4, 0.4], [0.32, 0.36, 0.36]], { seg: 30 })),
      cabeza(h) {
        // cráneo alto con la frente abombada
        pon(h, arrugas(deformar(new THREE.SphereGeometry(1, 34, 26), (v) => {
          const fr = Math.max(0, v.x) * Math.max(0, v.y);
          v.set(v.x * 0.5 * (1 + 0.1 * fr), v.y * 0.58 * (v.y > 0 ? 1.04 : 0.9), v.z * 0.46 * (1 - 0.12 * Math.max(0, v.x)));
        }), 14, 0.008), piel0, 0.08, 0.1, 0);
        // trompa: eslabones que cuelgan de la cara y se enroscan
        let p = piv(h, 0.5, -0.14, 0);
        p.rotation.z = -0.25;
        const N = 8;
        for (let i = 0; i < N; i++) {
          const r0 = mez(0.18, 0.065, i / N), r1 = mez(0.18, 0.065, (i + 1) / N), l = 0.19;
          const q = piv(p, 0, i ? -0.185 : 0, 0);
          pon(q, arrugas(miembro(l, [[0, r0, r0], [1, r1, r1]], { seg: 18 }), 30, 0.006), piel0);
          trompa.push(q);
          p = q;
        }
        pon(trompa[N - 1], Geo.esf(1, 14, 10), piel0, 0, -0.19, 0, { s: [0.07, 0.03, 0.07] });
        // colmillos cortos
        [1, -1].forEach((l) => pon(h, tuboV([[0.4, -0.24, l * 0.15], [0.5, -0.34, l * 0.17], [0.6, -0.36, l * 0.16]], (u) => 0.04 * (1 - 0.7 * u), 12, 8), marfil));
        // orejas grandes que cuelgan a los lados de la cabeza (placas verticales, sin espejar)
        orejas = [1, -1].map((l) => {
          const q = piv(h, -0.02, 0.18, l * 0.38);
          pon(q, manchar(placa([[0.12, 0.06], [0.1, -0.2], [-0.05, -0.42], [-0.32, -0.5], [-0.62, -0.42], [-0.78, -0.2], [-0.7, 0.0], [-0.4, 0.08]], 0.035, 1, 0.03).rotateX(-PI / 2), 0.08, 9, 4), orejaM);
          return q;
        });
        const ojos = ojitos(h, 0.03, [0.4, 0.14], 0.36, "#2b1b12", { lado: 1.0, sinBlanco: true, parpado: piel0 });
        return { ojos, orejas };
      },
      colx: -1.08, coly: 0.75,
      cola(c) {
        pon(c, tuboV([[0, 0, 0], [-0.08, -0.3, 0], [-0.1, -0.75, 0]], (u) => 0.04 * (1 - 0.6 * u), 16, 8), piel0);
        pon(c, mechones(8, (i, R) => { const z = (R() - 0.5) * 0.04; return [[-0.1, -0.72, z], [-0.11, -0.86, z * 1.3]]; }, 0.012, 71), plastico("#2e2a28", 0.8));
        return [c];
      },
      paso: { c: 0.55, A: 0.24, B: 0.5 }, carrera: { c: 0.95, A: 0.36, B: 0.62, tipo: "trote" },
      comer: [0.25, 0.25, 0.04, 0.0], dormir: [1.3, -2.55, 1.15, -2.5, 0.15],
      salto: 0.2, alto: 3.2, largo: 4.0,
      anim(acc, t, p) {
        if (acc !== "correr") p.coY = 0.2 * Math.sin(TAU * 0.4 * t);
        const abanico = acc === "dormir" ? 0.05 : 0.35;
        orejas.forEach((o, i) => { const l = i ? -1 : 1; o.rotation.set(0, l * (0.2 + abanico * (0.5 + 0.5 * Math.sin(TAU * 0.35 * t + i * 0.8))), 0); });
        // trompa: cuelga y se balancea; al comer se enrosca hacia la boca
        const come = acc === "comer" ? 0.5 - 0.5 * Math.cos(TAU * 0.4 * t) : 0, mueve = acc === "caminar" || acc === "cruzar" || acc === "llegar" || acc === "irse" ? 1 : 0.5;
        trompa.forEach((q, i) => {
          const u = i / (trompa.length - 1);
          q.rotation.z = (i ? 0.08 + 0.05 * Math.sin(TAU * 0.5 * t - i * 0.6) * mueve : -0.15) + come * (i ? 0.48 * u : -0.2);
          q.rotation.x = 0.05 * Math.sin(TAU * 0.3 * t - i * 0.5) * mueve;
        });
      },
    });
    return chico ? escalar(a, 0.45) : a;
  },

  // ── Jirafa: manchas reticuladas, cuello muy largo ──────────────────────────
  jirafa(m1, m2, e) {
    const pedido = (esc(e).color || ((e && e.datos && e.datos.aspecto) || {}).color);
    const base = tono(m1, e, "#f1e2c2", "color", { roughness: 0.8 });
    const pelo = pelaje(base, e, { amp: 0.05, frec: 9, rug: 0.82, sheen: 0.7 });
    // manchas reticuladas: celdas de Voronoi pardas separadas por líneas claras
    const celdas = (geo, tam = 0.16, sem = 1) => {
      if (pedido) return geo;
      const R = (i, j, k, s) => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + s * 19.3) * 43758.5453; return h - Math.floor(h); };
      return pintar(geo, (x, y, z) => {
        const X = x / tam, Y = y / tam, Z = z / tam, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z);
        let d1 = 9, d2 = 9, c1 = 0;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          const cx = ix + i + R(ix + i, iy + j, iz + k, sem), cy = iy + j + R(ix + i, iy + j, iz + k, sem + 1), cz = iz + k + R(ix + i, iy + j, iz + k, sem + 2);
          const d = Math.hypot(X - cx, Y - cy, Z - cz);
          if (d < d1) { d2 = d1; d1 = d; c1 = R(ix + i, iy + j, iz + k, sem + 3); } else if (d < d2) d2 = d;
        }
        const linea = 1 - paso01((d2 - d1 - 0.1) / 0.08), g = grano(x, y, z, 14, 0.06);
        const m = [0.66 - 0.12 * c1, 0.42 - 0.08 * c1, 0.22 - 0.05 * c1];
        return [g * mez(m[0], 1, linea), g * mez(m[1], 1, linea), g * mez(m[2], 1, linea)];
      });
    };
    const oscuro = pelaje(mat("#5a3a22"), e, { amp: 0.15, frec: 30 }), cascoM = plastico("#2a2420", 0.45), nariz = plastico("#4a362a", 0.5);
    const L1 = 0.9, L2 = 0.88, P = 0.08;
    let orejas = [];
    const a = cuad(e, {
      H: 1.86, L1, L2, P, rc: 0.36, lc: 0.9, oy: 0.2, sz: 0.85, xp: 0.48, zp: 0.15, r1: 0.1, r1h: 0.12, r2: 0.045,
      mc: pelo, pie: casco(cascoM, 0.06, 0.08),
      torso: celdas(cuerpoX([[-0.72, 0.12, 0.13, 0.12], [-0.62, 0.26, 0.29, 0.1], [-0.4, 0.29, 0.34, 0.12], [-0.1, 0.29, 0.37, 0.17], [0.2, 0.29, 0.39, 0.23],
        [0.45, 0.26, 0.36, 0.28], [0.6, 0.18, 0.25, 0.33], [0.68, 0.08, 0.1, 0.37]], { seg: 40, sub: 7 }), 0.17, 1),
      pataSup: (sup, del) => pon(sup, celdas(del ? miembro(L1, [[0, 0.1, 0.13], [0.35, 0.07, 0.085], [0.85, 0.045, 0.05], [1, 0.05, 0.055]], { seg: 16, sub: 6 })
        : miembro(L1, [[0, 0.12, 0.17, -0.02], [0.35, 0.08, 0.1], [0.85, 0.045, 0.052], [1, 0.05, 0.055]], { seg: 16, sub: 6 }), 0.1, 2), pelo),
      pataInf: (inf) => pon(inf, celdas(miembro(L2, [[0, 0.048, 0.052], [0.5, 0.036, 0.04], [0.9, 0.04, 0.044], [1, 0.05, 0.052]], { seg: 14, sub: 6 }), 0.07, 3), pelo),
      cx: 0.52, cy: 0.42, cang: 0.38, cr: 0.13, cl: 1.85, cL: 2.0,
      cuelloGeo: celdas(cuerpoE([[-0.15, 0.17, 0.3, 0.02], [0.2, 0.13, 0.2, 0.0], [0.7, 0.1, 0.14, 0.0], [1.3, 0.085, 0.11, 0.0], [1.95, 0.075, 0.09, 0.0]], { seg: 28, sub: 10 }), 0.14, 4),
      cabeza(h) {
        const c = piv(h, 0, 0, 0);
        c.rotation.z = -0.35;
        pon(c, cuerpoX([[-0.12, 0.065, 0.085, 0.02], [0.0, 0.075, 0.095, 0.01], [0.14, 0.058, 0.072, -0.02], [0.28, 0.048, 0.058, -0.05], [0.36, 0.042, 0.048, -0.06]], { seg: 24 }), pelo);
        [1, -1].forEach((l) => pon(c, tuboV([[0.33, -0.03, l * 0.02], [0.35, -0.04, l * 0.03]], 0.005, 6, 5), nariz));
        // osiconos con mechón oscuro
        [1, -1].forEach((l) => { pon(c, tuboV([[-0.07, 0.07, l * 0.035], [-0.08, 0.14, l * 0.045]], 0.016, 8, 8), pelo); pon(c, Geo.esf(0.022, 12, 8), oscuro, -0.08, 0.15, l * 0.046); });
        orejas = [1, -1].map((l) => { const q = piv(c, -0.09, 0.05, l * 0.06); q.rotation.set(l * 1.25, 0, 0.3); pon(q, cuerpoE([[0, 0.014, 0.01], [0.05, 0.026, 0.012], [0.11, 0.004, 0.004]], { seg: 12 }), pelo); return q; });
        return { ojos: ojitos(c, 0.024, [0.06, 0.04], 0.075, "#22150d", { lado: 0.9, sinBlanco: true, parpado: pelo }), orejas };
      },
      colx: -0.7, coly: 0.22,
      cola(c) {
        pon(c, tuboV([[0, 0, 0], [-0.04, -0.3, 0], [-0.05, -0.75, 0]], (u) => 0.025 * (1 - 0.5 * u), 16, 8), pelo);
        pon(c, mechones(8, (i, R) => { const z = (R() - 0.5) * 0.04; return [[-0.05, -0.72, z], [-0.06, -0.92, z * 1.4]]; }, 0.014, 81), oscuro);
        return [c];
      },
      extra(cuerpo, cuello) {
        // crin corta a lo largo de la nuca
        pon(cuello, mechones(26, (i) => { const y = 0.1 + (i / 25) * 1.75, x = -(0.1 - 0.03 * (i / 25)); return [[x + 0.02, y, 0], [x - 0.04, y + 0.01, 0]]; }, 0.02, 91), oscuro);
      },
      paso: { c: 0.6, A: 0.26, B: 0.55 }, carrera: { c: 1.0, A: 0.45, B: 0.9, tipo: "galope" },
      comer: [-0.15, 0.2, 0, 0], dormir: [1.3, -2.55, 1.15, -2.5, -0.2],
      salto: 0.2, alto: 4.8, largo: 2.8,
      anim(acc, t, p) {
        if (acc !== "correr") p.coY = 0.25 * Math.sin(TAU * 0.5 * t);
        if (acc === "comer") p.ca = 0.12 * Math.sin(TAU * 0.9 * t);
        p.cuY *= 0.4;
        orejas.forEach((o, i) => { o.rotation.z = 0.3 + 0.12 * Math.sin(TAU * 0.4 * t + i * 1.7); });
      },
    });
    return a;
  },

  // ── Aves ───────────────────────────────────────────────────────────────────
  // Paloma blanca (la de Noé y la del bautismo): vuela, camina y se posa.
  paloma(m1, m2, e) {
    const base = tono(m1, e, "#f5f3ee", "color", { roughness: 0.7 });
    const pl = pelaje(base, e, { amp: 0.04, frec: 18, rug: 0.6, sheen: 0.8 });
    const gris = pelaje(variar(base, 0.86), e, { amp: 0.06, frec: 24 }), claro = pelaje(aclarar(base, 0.1), e, { amp: 0.04, frec: 24 });
    const pico = new THREE.MeshPhysicalMaterial({ color: col("#c98f86"), roughness: 0.4, clearcoat: 0.5 });
    const k = 0.78;
    // del tamaño de una paloma de verdad (~35 cm) junto a las personas
    return escalar(pajaro(e, {
      hp: 0.13, zp: 0.04, rp: 0.01, mpata: plastico("#d0705e", 0.5),
      rx: 0.2, ry: 0.155, rz: 0.14, mc: pl, mv: pl, ma: pl, mpunta: gris, mcola: claro,
      perfil: (rx, ry, rz, yc) => [[-0.3, 0.02, 0.022, yc + 0.06], [-0.22, 0.07, 0.072, yc + 0.045], [-0.1, 0.14, 0.15, yc + 0.012], [0.04, 0.17, 0.185, yc], [0.15, 0.155, 0.17, yc + 0.012], [0.23, 0.1, 0.12, yc + 0.05], [0.28, 0.05, 0.07, yc + 0.09]].map(([x, w, h, y]) => [x * k, w * k, h * k, y]),
      vientre: (rx, ry, rz, yc) => [[-0.14 * k, 0.1 * k, 0.1 * k, yc - 0.05], [0.03 * k, 0.15 * k, 0.17 * k, yc - 0.022], [0.15 * k, 0.135 * k, 0.145 * k, yc]],
      cab: [0.2, 0.3],
      cuello: (c) => pon(c, tuboV([[0.12, 0.17, 0], [0.17, 0.24, 0], [0.2, 0.29, 0]], (u) => 0.06 - 0.016 * u, 12, 14), pl),
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 26, 18), (v) => v.set(v.x * 0.058 * (v.x < 0 ? 1.08 : 1), v.y * 0.052, v.z * 0.048)), pl);
        pon(h, cuerpoX([[0.04, 0.01, 0.01, 0.0], [0.07, 0.006, 0.006, -0.004], [0.09, 0.0012, 0.0012, -0.01]], { seg: 12, kTapa: 0.3 }), pico);
        pon(h, Geo.esf(1, 10, 8), plastico("#f4f2ee", 0.6), 0.042, 0.006, 0, { s: [0.01, 0.006, 0.01] });
        const ojos = ojitos(h, 0.0105, [0.025, 0.012], 0.037, "#1a120c", { lado: 1.05, sinBlanco: true });
        ojos.forEach((q) => pon(q, Geo.esf(0.0026, 8, 6), luz("#ffffff", 0.6), 0.009, 0.004, 0));
        return { ojos };
      },
      cola: [0.2, 0.1], colaN: 7,
      ala: { x: 0.03, y: 0.06, z: 0.11, cuerda: 0.22, grosor: 0.025, ins: 0.25, ext: 0.3, diedro: 0.12, cobertoras: claro, secundarias: pl, plegadaColores: [claro, pl, gris], plegadaLargo: 1.5 },
      cuelloBase: [0.13, 0.19], cuelloVuelo: 0.55,
      postura: 0.25, aleteo: { c: 3.4, A: 0.66 }, velVuelo: 3.2, alto: 0.5, largo: 0.7,
    }), 0.72);
  },

  // Gallina: no vuela (clase animal_tierra); camina cabeceando y picotea.
  gallina(m1, m2, e) {
    const pollito = cria(e, /^(pollit)/);
    const base = tono(m1, e, pollito ? "#f3d35a" : "#b0612a", "color", { roughness: 0.75 });
    const pl = pelaje(base, e, { amp: 0.08, frec: 16, rug: 0.7, sheen: 0.8 }), oscuro = pelaje(variar(base, 0.55), e, { amp: 0.1, frec: 20 });
    const claro = pelaje(aclarar(base, 0.15), e, { amp: 0.06, frec: 20 });
    const rojo = new THREE.MeshPhysicalMaterial({ color: col("#d2382c"), roughness: 0.45, sheen: 0.4, sheenColor: col("#ff9a8a") });
    const pico = new THREE.MeshPhysicalMaterial({ color: col("#e8b23a"), roughness: 0.35, clearcoat: 0.6 });
    let plumasCola = null;
    const a = pajaro(e, {
      hp: 0.15, zp: 0.05, rp: 0.014, mpata: plastico("#e2b13a", 0.5),
      rx: 0.2, ry: 0.19, rz: 0.16, mc: pl, mv: claro, ma: pl, mpunta: oscuro, mcola: oscuro,
      perfil: (rx, ry, rz, yc) => [[-0.22, 0.04, 0.05, yc + 0.1], [-0.16, 0.12, 0.14, yc + 0.06], [-0.04, 0.16, 0.19, yc + 0.02], [0.08, 0.16, 0.19, yc], [0.16, 0.13, 0.15, yc + 0.03], [0.21, 0.07, 0.08, yc + 0.08]],
      vientre: (rx, ry, rz, yc) => [[-0.1, 0.11, 0.12, yc - 0.06], [0.04, 0.14, 0.16, yc - 0.04], [0.14, 0.11, 0.12, yc - 0.01]],
      cab: [0.2, 0.38],
      cuello: (c) => pon(c, lanudo(tuboV([[0.12, 0.2, 0], [0.18, 0.29, 0], [0.2, 0.36, 0]], (u) => 0.075 - 0.02 * u, 12, 14), 0.008, 30, 3), pl),
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 24, 18), (v) => v.set(v.x * 0.06, v.y * 0.058, v.z * 0.05)), pl);
        pon(h, cuerpoX([[0.045, 0.014, 0.012, -0.004], [0.075, 0.007, 0.006, -0.01], [0.095, 0.001, 0.001, -0.016]], { seg: 12, kTapa: 0.3 }), pico);
        if (!pollito) {
          // cresta de tres lóbulos y barbillas
          [-0.025, 0.0, 0.025].forEach((x, i) => pon(h, Geo.esf(1, 12, 10), rojo, x, 0.062 + (i === 1 ? 0.01 : 0), 0, { s: [0.016, 0.024 + (i === 1 ? 0.006 : 0), 0.008] }));
          pon(h, Geo.esf(1, 12, 10), rojo, 0.045, -0.05, 0, { s: [0.012, 0.022, 0.008] });
        }
        const ojos = ojitos(h, 0.011, [0.03, 0.015], 0.038, "#5a3010", { lado: 1.05, sinBlanco: true });
        return { ojos };
      },
      // la cola de la gallina es un penacho que se levanta
      cola: [0.05, 0.04], colaN: 3,
      extra(cuerpo) {
        plumasCola = piv(cuerpo, -0.17, 0.22, 0);
        for (let i = 0; i < 6; i++) {
          const u = i / 5 - 0.5, q = piv(plumasCola, 0, 0, u * 0.05);
          q.rotation.set(u * 0.5, 0, 0.9 + 0.25 * Math.abs(u));
          pon(q, tuboV([[0, 0, 0], [-0.05, 0.08, 0], [-0.1, 0.14, 0], [-0.17, 0.15, 0]], (s) => 0.022 * (1 - 0.6 * s), 12, 6), i % 2 ? oscuro : variar(oscuro, 0.8), 0, 0, 0, { s: [1, 1, 0.45] });
        }
      },
      ala: { x: 0.02, y: 0.07, z: 0.13, cuerda: 0.22, grosor: 0.03, ins: 0.2, ext: 0.22, diedro: 0.2, cobertoras: claro, secundarias: pl, plegadaColores: [claro, pl, oscuro], plegadaLargo: 1.25 },
      cuelloBase: [0.13, 0.22], cuelloVuelo: 0.3,
      postura: 0.12, aleteo: { c: 5, A: 0.5 }, velVuelo: 1.5, alto: 0.55, largo: 0.5,
    });
    a.clase = "animal_tierra";
    const animar0 = a.animar;
    a.animar = (acc, t) => {
      // aletea un poco al saltar; picotea al comer; cabecea al caminar (lo hace ave())
      animar0(acc === "saltar" ? "despegar" : acc === "correr" ? "caminar" : acc, acc === "saltar" ? ciclo(t, 1.2) * 0.6 : acc === "correr" ? t * 1.6 : t);
      if (plumasCola) plumasCola.rotation.z = 0.08 * Math.sin(TAU * 0.7 * t);
    };
    a.vel = { caminar: 0.35, correr: 0.6 };
    return pollito ? escalar(a, 0.45) : a;
  },

  // Pato: camina balanceándose, nada (flota en la línea del agua) y vuela.
  pato(m1, m2, e) {
    const patito = cria(e, /^(patit)/);
    const base = tono(m1, e, patito ? "#f5d65a" : "#f6f3ec", "color", { roughness: 0.65 });
    const pl = pelaje(base, e, { amp: 0.04, frec: 16, rug: 0.55, sheen: 0.9 }), gris = pelaje(variar(base, 0.88), e, { amp: 0.05, frec: 20 });
    const pico = new THREE.MeshPhysicalMaterial({ color: col("#f0952a"), roughness: 0.38, clearcoat: 0.5 });
    const a = pajaro(e, {
      hp: 0.1, zp: 0.06, rp: 0.014, mpata: plastico("#f0952a", 0.5),
      rx: 0.22, ry: 0.15, rz: 0.15, mc: pl, mv: pl, ma: pl, mpunta: gris, mcola: pl,
      perfil: (rx, ry, rz, yc) => [[-0.27, 0.03, 0.03, yc + 0.1], [-0.2, 0.1, 0.09, yc + 0.05], [-0.06, 0.15, 0.14, yc + 0.01], [0.08, 0.15, 0.14, yc], [0.18, 0.12, 0.12, yc + 0.02], [0.24, 0.06, 0.07, yc + 0.06]],
      cab: [0.26, 0.33],
      cuello: (c) => pon(c, tuboV([[0.17, 0.15, 0], [0.23, 0.25, 0], [0.26, 0.31, 0]], (u) => 0.058 - 0.012 * u, 12, 14), pl),
      cabeza(h) {
        pon(h, deformar(new THREE.SphereGeometry(1, 24, 18), (v) => v.set(v.x * 0.07 * (v.x < 0 ? 1.1 : 1), v.y * 0.06, v.z * 0.055)), pl);
        // pico ancho y chato
        pon(h, cuerpoX([[0.045, 0.03, 0.018, -0.012], [0.09, 0.033, 0.012, -0.018], [0.125, 0.026, 0.008, -0.02]], { seg: 16, kTapa: 0.4 }), pico);
        const ojos = ojitos(h, 0.011, [0.03, 0.018], 0.044, "#140e0a", { lado: 1.05, sinBlanco: true });
        ojos.forEach((q) => pon(q, Geo.esf(0.0026, 8, 6), luz("#ffffff", 0.6), 0.009, 0.004, 0));
        return { ojos };
      },
      cola: [0.12, 0.1], colaN: 5,
      ala: { x: 0.03, y: 0.05, z: 0.13, cuerda: 0.24, grosor: 0.028, ins: 0.28, ext: 0.3, diedro: 0.1, cobertoras: pl, secundarias: pl, plegadaColores: [pl, pl, gris], plegadaLargo: 1.35 },
      cuelloBase: [0.16, 0.16], cuelloVuelo: 0.25,
      postura: 0.02, aleteo: { c: 4.2, A: 0.6 }, velVuelo: 3.5, alto: 0.5, largo: 0.6,
    });
    const raiz = a.grupo.children[0], animar0 = a.animar, k = vel0(e);
    a.animar = (acc, t) => {
      if (acc === "nadar") {
        // flota: el cuerpo en la línea del agua (y = -1.05) y se mece; las patas reman bajo el agua
        animar0("esperar", t);
        raiz.position.y = -1.05 - 0.1 - 0.15 * 0.8 + 0.012 * Math.sin(TAU * 0.8 * t);
        raiz.rotation.x = 0.04 * Math.sin(TAU * 0.5 * t);
        raiz.rotation.z = 0.03 * Math.sin(TAU * 1.6 * k * t);
        return;
      }
      raiz.rotation.x = 0;
      // camina balanceándose de lado a lado
      raiz.rotation.z = 0;
      animar0(acc, t);
      if (acc === "caminar" || acc === "cruzar" || acc === "llegar" || acc === "irse") raiz.rotation.x = 0.1 * Math.sin(TAU * 2 * k * t);
    };
    a.vel = { ...a.vel, nadar: 0.5, caminar: 0.3 };
    return patito ? escalar(a, 0.5) : a;
  },

  // ── Conejo: salta a saltitos y mueve la nariz ──────────────────────────────
  conejo(m1, m2, e) {
    const base = tono(m1, e, "#b9a185", "color", { roughness: 0.85 });
    const pelo = pelaje(base, e, { amp: 0.08, frec: 12, rug: 0.9, sheen: 1 }), blanco = piel("#f4eee6", e, { amp: 0.05 });
    const rosa = new THREE.MeshPhysicalMaterial({ color: col("#e3a2a2"), roughness: 0.5, sheen: 0.4 }), nariz = plastico("#b56a6a", 0.4);
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), cuerpo = piv(raiz, -0.05, 0.12, 0);
    pon(cuerpo, lanudo(cuerpoX([[-0.15, 0.07, 0.07, 0.0], [-0.1, 0.1, 0.1, 0.0], [0.0, 0.095, 0.095, 0.01], [0.09, 0.075, 0.08, 0.03], [0.14, 0.05, 0.05, 0.05]], { seg: 24, sub: 5 }), 0.01, 20, 4), pelo);
    pon(cuerpo, lanudo(new THREE.SphereGeometry(0.04, 12, 10), 0.012, 30, 5), blanco, -0.165, 0.02, 0);
    const cabeza = piv(cuerpo, 0.15, 0.09, 0);
    pon(cabeza, deformar(new THREE.SphereGeometry(1, 22, 16), (v) => v.set(v.x * 0.065 * (v.x > 0 ? 1.15 : 1), v.y * 0.058, v.z * 0.055)), pelo);
    pon(cabeza, Geo.esf(1, 12, 10), blanco, 0.055, -0.02, 0, { s: [0.025, 0.02, 0.03] });
    const naricita = pon(cabeza, Geo.esf(1, 10, 8), nariz, 0.075, 0.0, 0, { s: [0.008, 0.007, 0.01] });
    const orejas = [1, -1].map((l) => {
      const q = piv(cabeza, -0.02, 0.045, l * 0.022);
      pon(q, cuerpoE([[0, 0.014, 0.008], [0.06, 0.022, 0.009], [0.13, 0.016, 0.008], [0.16, 0.003, 0.004]], { seg: 12 }), pelo);
      pon(q, cuerpoE([[0.02, 0.012, 0.003], [0.13, 0.009, 0.003]], { seg: 10 }), rosa, 0.006, 0, 0);
      return q;
    });
    const ojos = ojitos(cabeza, 0.012, [0.03, 0.018], 0.038, "#1c120c", { lado: 1.0, sinBlanco: true });
    // patas: delanteras cortas; traseras con muslo grande y pie largo
    const del = [1, -1].map((l) => { const q = piv(cuerpo, 0.09, -0.02, l * 0.04); pon(q, miembro(0.1, [[0, 0.02, 0.022], [1, 0.016, 0.018]], { seg: 10 }), pelo); pon(q, Geo.esf(1, 10, 8), pelo, 0.01, -0.1, 0, { s: [0.025, 0.012, 0.018] }); return q; });
    const tra = [1, -1].map((l) => {
      const q = piv(cuerpo, -0.08, -0.01, l * 0.065);
      pon(q, Geo.esf(1, 16, 12), pelo, 0.01, -0.02, 0, { s: [0.075, 0.07, 0.035] });
      const pie = piv(q, -0.02, -0.075, 0);
      pon(pie, Geo.esf(1, 12, 8), pelo, 0.05, -0.01, 0, { s: [0.075, 0.016, 0.022] });
      return { q, pie };
    });
    const k = vel0(e), PER = 0.5;
    function animar(accion, t) {
      const anda = ["caminar", "correr", "cruzar", "llegar", "irse", "saltar"].includes(accion);
      const { s: sr, f } = recorrido(accion === "saltar" ? "caminar" : accion, t);
      let alto = 0, pitch = -0.1, estira = 0, cab = 0;
      if (anda && f > 0.01) {
        // un saltito: empuja (0–0.3), vuela (0.3–0.75), cae y se junta (0.75–1)
        const u = ciclo(sr * k * (accion === "correr" ? 1.5 : 1) / PER, 1);
        if (u < 0.3) { estira = suave(u / 0.3); pitch = mez(-0.1, 0.25, estira); }
        else if (u < 0.75) { const w = (u - 0.3) / 0.45; alto = (accion === "saltar" ? 0.18 : 0.09) * 4 * w * (1 - w); estira = 1 - w * 0.6; pitch = mez(0.25, -0.25, w); }
        else { const w = (u - 0.75) / 0.25; estira = 0.4 * (1 - w); pitch = mez(-0.25, -0.1, suave(w)); }
        alto *= f;
      } else if (accion === "comer") {
        cab = -0.35 + 0.05 * Math.sin(TAU * 3 * t);
        pitch = 0.1;
      } else if (accion === "dormir") {
        pitch = 0; cab = -0.2;
      } else {
        // sentado erguido mirando, con las orejas atentas
        pitch = -0.32 + 0.03 * Math.sin(TAU * 0.3 * t);
        cab = 0.25 + 0.05 * Math.sin(TAU * 0.13 * t);
      }
      cuerpo.rotation.z = -pitch;
      raiz.position.y = -1.2 + alto + (pitch < 0 ? -pitch * 0.12 : 0);
      del.forEach((q) => { q.rotation.z = -pitch + mez(0, 0.9, estira); q.position.y = -0.02 - Math.max(0, -pitch) * 0.12; });
      tra.forEach(({ q, pie }) => { q.rotation.z = -mez(0, 0.9, estira) * 0.6; pie.rotation.z = mez(0, -0.8, estira); });
      cabeza.rotation.set(0, accion === "esperar" ? 0.3 * Math.sin(TAU * 0.09 * t) : 0, cab + pitch);
      naricita.scale.y = 0.007 * (1 + 0.25 * Math.max(0, Math.sin(TAU * 4 * t)));
      orejas.forEach((q, i) => { q.rotation.set((i ? -1 : 1) * (accion === "dormir" ? 1.3 : 0.15), 0, accion === "dormir" ? -1.2 : -0.15 - 0.1 * estira + 0.06 * Math.sin(TAU * 0.7 * t + i)); });
      ojos.forEach((m) => (m.scale.y = accion === "dormir" ? 0.15 : parpadeo(t, 3.7, 0.9)));
    }
    animar("esperar", 0);
    return conObjetivos({ grupo: g, animar, alto: 0.45, largo: 0.5, ancho: 0.25, clase: "animal_tierra", vel: { caminar: 0.55, correr: 0.85, saltar: 0.55 } }, cabeza, [0, 0.15]);
  },

  // ── Rana: verde, ojos grandes y amables; salta y nada ───────────────────────
  rana(m1, m2, e) {
    const base = tono(m1, e, "#5fa83a", "color", { roughness: 0.4 });
    const piel0 = fisico(base, { roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3, vertexColors: true });
    const panza = new THREE.MeshPhysicalMaterial({ color: col("#e2e49a"), roughness: 0.45, clearcoat: 0.3 });
    const motas = (geo) => manchar(geo, 0.1, 18, 8, (x, y, z) => 1 - 0.25 * paso01((fbm3(x * 30, y * 30, z * 30, 2, 9) - 0.62) / 0.05));
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), cuerpo = piv(raiz, 0, 0.05, 0);
    const tronco = piv(cuerpo, 0, 0, 0);
    pon(tronco, motas(cuerpoX([[-0.07, 0.035, 0.03, 0.01], [-0.03, 0.06, 0.04, 0.012], [0.03, 0.065, 0.04, 0.018], [0.08, 0.055, 0.032, 0.022], [0.11, 0.035, 0.02, 0.022]], { seg: 22, sub: 5 })), piel0);
    pon(tronco, cuerpoX([[-0.05, 0.045, 0.02, -0.005], [0.04, 0.05, 0.022, 0.0], [0.09, 0.035, 0.015, 0.008]], { seg: 18 }), panza);
    const ojosG = [1, -1].map((l) => {
      const q = piv(tronco, 0.06, 0.05, l * 0.032);
      pon(q, Geo.esf(0.02, 14, 10), piel0);
      return ojo(q, 0.016, 0.008, 0.004, 0, { color: "#d9a422", iris: 0.85, pupila: 0.62, mira: [-l * 0.6, 0.15] });
    });
    // sonrisa
    pon(tronco, tuboV([[0.1, 0.012, -0.04], [0.112, 0.008, -0.02], [0.116, 0.008, 0], [0.112, 0.008, 0.02], [0.1, 0.012, 0.04]], 0.0022, 14, 5), plastico("#2c4a1c", 0.5));
    const brazos = [1, -1].map((l) => { const q = piv(tronco, 0.05, -0.01, l * 0.04); pon(q, miembro(0.05, [[0, 0.01, 0.01], [1, 0.008, 0.008]], { seg: 8 }), piel0); pon(q, Geo.esf(1, 10, 8), piel0, 0.01, -0.052, 0, { s: [0.016, 0.004, 0.014] }); return q; });
    const piernas = [1, -1].map((l) => {
      const muslo = piv(tronco, -0.05, 0.0, l * 0.045);
      pon(muslo, miembro(0.07, [[0, 0.02, 0.022], [1, 0.012, 0.014]], { seg: 10 }), piel0);
      const canilla = piv(muslo, 0, -0.07, 0);
      pon(canilla, miembro(0.065, [[0, 0.012, 0.013], [1, 0.008, 0.009]], { seg: 8 }), piel0);
      const pie = piv(canilla, 0, -0.065, 0);
      pon(pie, Geo.esf(1, 10, 8), piel0, 0.03, 0, 0, { s: [0.035, 0.004, 0.02] });
      return { muslo, canilla, pie, l };
    });
    const k = vel0(e), PER = 0.55;
    function pose(estira, pitch) {
      tronco.rotation.z = pitch;
      piernas.forEach(({ muslo, canilla, pie, l }) => {
        // plegada (zigzag): muslo adelante, canilla atrás, pie plano; estirada: todo hacia atrás
        muslo.rotation.set(l * 0.35, 0, mez(1.7, -0.8, estira));
        canilla.rotation.z = mez(-2.6, -0.3, estira);
        pie.rotation.z = mez(0.9 - pitch, 0.6, estira);
      });
      brazos.forEach((q) => { q.rotation.z = mez(-0.25, 0.9, estira) - pitch; });
    }
    function animar(accion, t) {
      const { s: sr, f } = recorrido(accion === "saltar" ? "caminar" : accion, t);
      let alto = 0, estira = 0, pitch = 0.35;
      raiz.rotation.set(0, 0, 0);
      if (accion === "nadar") {
        const u = ciclo(t * k / 0.9, 1);
        estira = u < 0.35 ? suave(u / 0.35) : 1 - suave((u - 0.35) / 0.65);
        pitch = 0;
        pose(estira, pitch);
        raiz.position.y = -1.05 - 0.05 + 0.006 * Math.sin(TAU * 0.7 * t);
        return;
      }
      if (["caminar", "correr", "cruzar", "llegar", "irse", "saltar"].includes(accion) && f > 0.01) {
        const u = ciclo(sr * k / (accion === "correr" ? PER * 0.75 : PER), 1);
        if (u < 0.25) { estira = suave(u / 0.25); pitch = mez(0.35, 0.1, estira); }
        else if (u < 0.75) { const w = (u - 0.25) / 0.5; alto = (accion === "saltar" ? 0.25 : 0.12) * 4 * w * (1 - w); estira = 1 - 0.5 * w; pitch = mez(0.1, 0.25, w); }
        else { const w = (u - 0.75) / 0.25; estira = 0.5 * (1 - suave(w)); pitch = mez(0.25, 0.35, w); }
        alto *= f;
      } else if (accion === "comer") {
        pitch = 0.35;
      }
      pose(estira, pitch);
      // la garganta respira
      tronco.scale.set(1, 1 + 0.03 * Math.sin(TAU * 1.5 * t), 1);
      // apoyo: lo más bajo del muslo plegado toca el suelo
      raiz.position.y = -1.2 + alto + (1 - estira) * 0.0 + 0.012;
      ojosG.forEach((m) => (m.scale.y = accion === "dormir" ? 0.15 : parpadeo(t, 4.1, 2.2)));
    }
    animar("esperar", 0);
    return conObjetivos({ grupo: g, animar, alto: 0.3, largo: 0.3, ancho: 0.2, clase: "animal_tierra", vel: { caminar: 0.45, correr: 0.7, saltar: 0.5, nadar: 0.3 } }, ojosG[0].parent, [0, 0.08]);
  },

  // ── Ballena: amable; nada en la superficie, resopla y saluda con la cola ────
  ballena(m1, m2, e) {
    const base = tono(m1, e, "#3e5670", "color", { roughness: 0.45 });
    const piel0 = fisico(base, { roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35, vertexColors: true });
    // lomo oscuro, vientre claro con surcos a lo largo de la garganta
    const sombra = (geo) => pintar(geo, (x, y, z) => {
      const v = paso01((-y - 0.05) / 0.35), surco = x > 0.4 ? 0.85 + 0.15 * Math.abs(Math.sin(z * 26)) : 1;
      const g = grano(x, y, z, 2.5, 0.05);
      return [g * mez(0.9, 2.0 * surco, v), g * mez(0.9, 1.75 * surco, v), g * mez(0.92, 1.55 * surco, v)];
    });
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0), c = piv(raiz, 0, 0, 0);
    pon(c, sombra(cuerpoX([[-1.2, 0.48, 0.5, 0.02], [-0.6, 0.78, 0.8, 0.0], [0.4, 0.88, 0.86, -0.04], [1.4, 0.82, 0.76, -0.08], [2.2, 0.6, 0.56, -0.1], [2.75, 0.32, 0.3, -0.12], [2.95, 0.12, 0.1, -0.12]], { seg: 40, sub: 6 })), piel0);
    // sonrisa y ojo amable
    pon(c, tuboV([[2.93, -0.18, 0], [2.7, -0.3, 0.32], [2.25, -0.36, 0.55], [1.9, -0.28, 0.62]], 0.012, 24, 6), plastico("#2b3a48", 0.5));
    pon(c, tuboV([[2.93, -0.18, 0], [2.7, -0.3, -0.32], [2.25, -0.36, -0.55], [1.9, -0.28, -0.62]], 0.012, 24, 6), plastico("#2b3a48", 0.5));
    const ojos = ojitos(c, 0.06, [1.9, 0.22], 0.72, "#141414", { lado: 1.15 });
    ojos.forEach((q) => pon(q, Geo.esf(0.014, 8, 6), luz("#ffffff", 0.7), 0.05, 0.02, 0));
    // aleta dorsal pequeña y aletas pectorales largas (claras por debajo)
    const vertical = (pts, gr) => placa(pts, gr, 1).rotateX(-PI / 2);
    pon(c, vertical([[0, 0.0], [0.22, -0.1], [0.3, -0.42], [0.0, -0.36]], 0.05), piel0, -0.6, 0.72, 0);
    const pect = [1, -1].map((l) => {
      const a = piv(c, 1.3, -0.45, l * 0.7);
      const m = pon(a, pintar(placa([[0, 0.25], [0.6, 0.12], [1.3, -0.1], [1.75, -0.32], [1.6, -0.42], [0.8, -0.3], [0, -0.18]], 0.06, l, 0.03), (x, y) => y < 0 ? [1.9, 1.75, 1.55] : [1, 1, 1]), piel0);
      return { a, l, m };
    });
    // cola con aleta caudal ancha
    const cola = piv(c, -1.15, 0, 0), cola2 = piv(cola, -1.0, 0, 0);
    pon(cola, sombra(cuerpoX([[-1.1, 0.24, 0.26, 0.0], [-0.5, 0.36, 0.4, 0.0], [0.05, 0.5, 0.52, 0.02]], { seg: 28, sub: 5 })), piel0);
    pon(cola2, sombra(cuerpoX([[-0.75, 0.1, 0.09, 0.0], [-0.4, 0.17, 0.16, 0.0], [0.05, 0.25, 0.26, 0.0]], { seg: 24 })), piel0);
    const aleta = piv(cola2, -0.72, 0, 0);
    pon(aleta, placa([[0, 0.1], [0.4, 0.04], [0.95, -0.25], [1.15, -0.55], [0.95, -0.6], [0.45, -0.38], [0, -0.32], [-0.45, -0.38], [-0.95, -0.6], [-1.15, -0.55], [-0.95, -0.25], [-0.4, 0.04]], 0.06, 1, 0.02), piel0);
    // soplido: gotas que suben del espiráculo y se abren (cada una tiene su forma fija: sólo cambian posición y escala)
    const soplo = piv(c, 1.55, 0.7, 0), gotas = [], R = rng(91);
    const gotaM = new THREE.MeshStandardMaterial({ color: col("#f4f8fb"), roughness: 0.9, transparent: true, opacity: 0.6, depthWrite: false });
    for (let i = 0; i < 24; i++) { const m = pon(soplo, new THREE.IcosahedronGeometry(0.07, 1), gotaM); m.userData.sinSombra = true; gotas.push({ m, f: R(), a: R() * TAU, r: 0.3 + R() * 0.7 }); }
    const k = vel0(e);
    // la línea del agua es y = -1.05 (como en escenaNavegar): el centro va 0.55 debajo, así el lomo asoma
    const Y_AGUA = -1.05;
    function animar(accion, t) {
      let y = Y_AGUA - 0.32, pitch = 0.08, ondula = 0.12, fr = 0.35 * k, sopla = -1;
      if (accion === "saltar") {
        // sale a respirar con medio cuerpo fuera y vuelve al agua (cada 6 s)
        const u = ciclo(t, 6);
        if (u < 0.45) { const w = u / 0.45; y = Y_AGUA - 0.4 + 1.5 * Math.sin(PI * w); pitch = 0.55 * Math.cos(PI * w); }
        else { y = Y_AGUA - 0.35 + 0.04 * Math.sin(TAU * 0.4 * t); pitch = 0.08; sopla = (u - 0.55) / 0.3; }
        ondula = 0.2;
      } else if (accion === "nadar" || accion === "cruzar" || accion === "llegar" || accion === "irse") {
        // nada asomando el lomo; cada 9 s se sumerge un poco y saca la cola para despedirse
        const u = ciclo(t, 9);
        y = Y_AGUA - 0.32 + 0.06 * Math.sin(TAU * 0.25 * t);
        if (u > 0.7) { const w = (u - 0.7) / 0.3; pitch = 0.08 - 0.36 * Math.sin(PI * w); y -= 0.35 * Math.sin(PI * w); }
        sopla = u / 0.28;
      } else {
        // descansa en la superficie y resopla de vez en cuando
        y = Y_AGUA - 0.3 + 0.04 * Math.sin(TAU * 0.2 * t);
        ondula = 0.05; fr = 0.2;
        sopla = ciclo(t, 7) / 0.35;
      }
      c.position.y = y + 1.2;
      c.rotation.z = pitch;
      const ph = TAU * fr * t;
      cola.rotation.z = ondula * Math.sin(ph) - pitch * 0.4;
      cola2.rotation.z = ondula * 1.3 * Math.sin(ph - 0.9) - pitch * 0.9;
      aleta.rotation.z = ondula * 1.2 * Math.sin(ph - 1.7);
      pect.forEach(({ a, l }) => a.rotation.set(l * (0.35 + 0.15 * Math.sin(TAU * 0.25 * t)), -l * 0.5, -0.25 + 0.1 * Math.sin(TAU * 0.25 * t + 1)));
      ojos.forEach((m) => (m.scale.y = accion === "dormir" ? 0.15 : parpadeo(t, 5.3, 2.1)));
      // soplido (sopla en 0..1)
      const vis = sopla >= 0 && sopla <= 1;
      gotas.forEach(({ m, f, a, r }) => {
        if (!vis) { m.visible = false; return; }
        const w = lim(sopla * 1.25 - f * 0.25);
        m.visible = w > 0 && w < 1;
        // abanico en V: sube rápido y se abre arriba
        const h = 1.5 * Math.sqrt(w) * (0.75 + 0.25 * r), ab = 0.5 * w * w * r;
        m.position.set(Math.cos(a) * ab * 0.6 - 0.15 * w, h, Math.sin(a) * ab);
        m.scale.setScalar(0.5 + 1.8 * w);
      });
      gotaM.opacity = vis ? 0.55 * (1 - suave((sopla - 0.6) / 0.4)) : 0;
    }
    animar("esperar", 0);
    return conObjetivos({ grupo: g, animar, alto: 1.8, largo: 6.2, ancho: 2.2, clase: "animal_agua", vel: { nadar: 1.8, cruzar: 1.8, llegar: 1.8, irse: 1.8 } }, ojos[0], [0.4, 0.6]);
  },

  // ── Bebé: envuelto en su manta; solo, duerme en una cesta o en el pesebre ───
  bebe(m1, m2, e) {
    const g = new THREE.Group(), raiz = piv(g, 0, -1.2, 0);
    const lugar = pesebreOCesta(e);
    const cont = piv(raiz, 0, 0, 0);
    let alto = 0.45, largo = 0.85, yBebe = 0.2;
    if (lugar === "pesebre") {
      const madera = fisico(mat("#8a6240"), { roughness: 0.75 }), paja = pelaje(mat("#d8b860"), e, { amp: 0.2, frec: 26, rug: 0.95, sheen: 0.8 });
      // pesebre: cajón en V sobre dos pares de patas cruzadas, con paja
      [-0.36, 0.36].forEach((x) => [1, -1].forEach((l) => pon(cont, Geo.caja(0.05, 0.62, 0.05), madera, x, 0.27, l * 0.12, { rx: l * 0.38 })));
      [1, -1].forEach((l) => pon(cont, Geo.caja(0.86, 0.04, 0.26), madera, 0, 0.5, l * 0.12, { rx: -l * 0.75 }));
      [-0.42, 0.42].forEach((x) => pon(cont, Geo.caja(0.04, 0.2, 0.36), madera, x, 0.52, 0));
      pon(cont, lanudo(cuerpoX([[-0.4, 0.13, 0.05, 0.0], [0, 0.17, 0.06, 0.0], [0.4, 0.13, 0.05, 0.0]], { seg: 20, sub: 4 }), 0.03, 30, 3), paja, 0, 0.5, 0);
      alto = 0.85; largo = 1.0; yBebe = 0.6;
    } else {
      const mimbre = pelaje(mat("#b88a52"), e, { amp: 0.12, frec: 4, rug: 0.85, sheen: 0.3 });
      // cesta de mimbre: media cáscara ovalada con trenzado (color por vértice) y borde enrollado
      const cesta = deformar(new THREE.SphereGeometry(1, 40, 14, 0, TAU, PI / 2, PI / 2), (v) => v.set(v.x * 0.42, v.y * 0.2 + 0.2, v.z * 0.26));
      pon(cont, pintar(cesta, (x, y, z) => { const tr = 0.82 + 0.18 * Math.abs(Math.sin(y * 70)) * (0.7 + 0.3 * Math.sin(Math.atan2(z, x) * 30 + y * 40)); return [tr, tr, tr]; }), fisico(mimbre, { side: THREE.DoubleSide, vertexColors: true }));
      pon(cont, new THREE.TorusGeometry(1, 0.06, 10, 48), mimbre, 0, 0.2, 0, { rx: PI / 2, s: [0.42, 0.26, 0.4] });
      // forro de tela que asoma por el borde
      pon(cont, deformar(new THREE.SphereGeometry(1, 32, 10, 0, TAU, PI / 2, PI / 2), (v) => v.set(v.x * 0.39, v.y * 0.15 + 0.215, v.z * 0.235)), fisico(tela(mat("#f1ebe0"), e, 0.9), { side: THREE.DoubleSide }));
      yBebe = 0.23; alto = 0.5; largo = 0.85;
    }
    const b = crearBebe(e);
    b.grupo.position.set(0, yBebe, 0);
    cont.add(b.grupo);
    function animar(accion, t) {
      if (accion === "flotar" || accion === "nadar") {
        // la cesta flota y se mece en la línea del agua (y = -1.05)
        raiz.position.y = -1.05 - 0.1 + 0.02 * Math.sin(TAU * 0.45 * t);
        raiz.rotation.set(0.05 * Math.sin(TAU * 0.3 * t), 0, 0.04 * Math.sin(TAU * 0.37 * t + 1));
      } else { raiz.position.y = -1.2; raiz.rotation.set(0, 0, 0); }
      b.animar(accion === "esperar" || accion === "girar" ? "esperar" : "dormir", t);
    }
    animar("dormir", 0);
    return { grupo: g, animar, alto, largo, ancho: 0.6, clase: "persona", vel: {}, objetivos: { cara: [0.22, yBebe + 0.08], cuerpo: [0, alto * 0.5] } };
  },
};

// ¿Pesebre o cesta? Lo dice el grafo («en el pesebre»), el nombre («Niño Jesús») o el título del video.
function pesebreOCesta(e) {
  const d = esc(e), f = fichaDe(e), g = d.grafo || {};
  const textos = [f.nombre, ...(g.objetos || []).map((o) => `${o.tipo || ""} ${o.nombre || ""} ${o.id || ""}`), plan.titulo || "", plan.titulo_corto || "", d.lugar_nombre || ""].map(sinT).join(" ");
  if (/pesebre|establo|belen|jesus|nino dios/.test(textos)) return "pesebre";
  return "cesta";
}

// El bebé envuelto (sin cesta): mira a +x acostado a lo largo de x; la cabeza en +x. Lo usa también vestuario-3d.js
// para ponerlo en brazos. animar("dormir" | "esperar", t).
export function crearBebe(e) {
  const d = esc(e), ap = d.apariencia || {};
  const sem = [...String(ap.id || d.actor || "b")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pielHex = ap.piel || "#e8b48f", mantaHex = d.color2 || ["#f3ede0", "#cddbe8", "#ead8b4", "#e9d6d0"][sem % 4];
  const manta = tela(mat(mantaHex), e, 0.9), pliegue = tela(variar(mat(mantaHex), 0.88), e, 0.9);
  const pielM = new THREE.MeshPhysicalMaterial({ color: col(pielHex), roughness: 0.5, sheen: 0.4, sheenColor: col("#ffd8c8"), clearcoat: 0.05 });
  const mejilla = new THREE.MeshPhysicalMaterial({ color: col(pielHex).lerp(col("#ff8a80"), 0.35), roughness: 0.55 });
  const g = new THREE.Group(), c = piv(g, 0, 0, 0);
  // manta envolvente: más ancha en los hombros, se afina en los pies, con pliegues en espiral
  pon(c, deformar(cuerpoX([[-0.2, 0.045, 0.045, 0.0], [-0.15, 0.078, 0.07, 0.0], [-0.03, 0.092, 0.083, 0.0], [0.08, 0.098, 0.088, 0.004], [0.15, 0.09, 0.084, 0.008]], { seg: 36, sub: 6 }),
    (v) => { const a = Math.atan2(v.z, v.y), r = 1 + 0.03 * Math.sin(a * 2 + v.x * 24); v.y *= r; v.z *= r; }), manta);
  // la punta de la manta que cruza en diagonal
  pon(c, tuboV([[-0.12, 0.06, 0.06], [-0.02, 0.095, 0.03], [0.07, 0.1, -0.03], [0.13, 0.08, -0.07]], (u) => 0.022 * (1 - 0.4 * u), 16, 8), pliegue);
  // capucha detrás de la cabeza
  pon(c, new THREE.SphereGeometry(0.074, 24, 16), manta, 0.17, -0.012, 0, { s: [0.95, 0.8, 1.05] });
  const cab = piv(c, 0.2, 0.018, 0);
  pon(cab, deformar(new THREE.SphereGeometry(1, 26, 20), (v) => v.set(v.x * 0.057, v.y * 0.055, v.z * 0.054)), pielM);
  // cara mirando arriba (+y): ojos, nariz, mejillas y boquita
  const ojosA = [1, -1].map((l) => pon(cab, Geo.esf(1, 10, 8), plastico("#2a1a12", 0.3), 0.024, 0.048, l * 0.018, { s: [0.0065, 0.005, 0.0065] }));
  const ojosC = [1, -1].map((l) => pon(cab, tuboV([[0.025, 0.05, l * 0.01], [0.022, 0.052, l * 0.018], [0.025, 0.05, l * 0.026]], 0.0015, 8, 4), plastico("#5a3a2a", 0.5)));
  pon(cab, Geo.esf(1, 10, 8), pielM, 0.041, 0.05, 0, { s: [0.0075, 0.0065, 0.008] });
  [1, -1].forEach((l) => pon(cab, Geo.esf(1, 10, 8), mejilla, 0.03, 0.036, l * 0.031, { s: [0.013, 0.008, 0.011] }));
  pon(cab, tuboV([[0.052, 0.034, -0.005], [0.054, 0.036, 0], [0.052, 0.034, 0.005]], 0.0017, 6, 4), plastico("#b55a50", 0.5));
  // gira la cabeza para que la cara mire hacia arriba y un poco a +z
  cab.rotation.set(-0.35, 0, -0.9);
  function animar(accion, t) {
    const duerme = accion !== "esperar";
    const resp = Math.sin(TAU * (duerme ? 0.35 : 0.5) * t);
    c.scale.set(1, 1 + 0.02 * resp, 1 + 0.02 * resp);
    const parp = duerme ? 0 : parpadeo(t, 3.3, 0.5);
    ojosA.forEach((m) => { m.visible = !duerme; m.scale.y = 0.006 * Math.max(0.1, parp); });
    ojosC.forEach((m) => { m.visible = duerme; });
    cab.rotation.y = duerme ? 0.05 * Math.sin(TAU * 0.1 * t) : 0.25 * Math.sin(TAU * 0.12 * t);
  }
  animar("dormir", 0);
  return { grupo: g, animar, cabeza: cab };
}
