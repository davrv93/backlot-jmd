/* Vestuario de tiempos antiguos para las personas (avatares Rocketbox o el cuerpo armado por código) y el bebé en
 * brazos. Lo usa actores-3d.js → bipedo.
 *
 * Rasgo «ropa» (escenas/rasgos.py):
 *   moderna      la ropa del avatar, como siempre (valor por defecto)
 *   tunica       túnica larga hasta el tobillo con faja; manto sobre los hombros y la espalda; velo en las mujeres,
 *                paño en la cabeza (según la semilla) y sandalias en los hombres. Colores de tierra según la semilla.
 *   tunica_real  reyes y reinas: colores más ricos y una corona sencilla. Nunca joyas ni aretes.
 *
 * Dónde se lee (lo primero que aparezca):
 *   1. datos.escena.apariencia.rasgos.ropa (los actores de más de una escena: acciones-3d.js → otrosActores)
 *   2. el personaje de cine con ese id: personaje.rasgos.ropa o personaje.ropa
 *   3. el actor del grafo de la escena (el protagonista, o el extra de ese tipo): rasgos.ropa
 *   4. datos.escena.ropa, y luego plan.ropa (todo el video en una época)
 *   5. si alguien del grafo va de túnica, los demás también (la época es la de la escena)
 *
 * Cómo se arma (sin tocar los huesos del avatar):
 *   · la ropa moderna se tiñe del color de la túnica (máscaras de avatares-3d.js) y los zapatos, de cuero;
 *   · la falda de la túnica es una malla que se rehace en cada cuadro alrededor de las piernas del esqueleto guía
 *     (cadera, rodilla, tobillo): cada anillo encierra a las dos piernas con holgura, así nunca la atraviesan las
 *     rodillas al caminar, correr o sentarse. Pura función de la pose, que es pura función de t;
 *   · el manto va pegado al tronco arriba y, abajo, cuelga por fuera de la falda;
 *   · velo, paño y corona van en el pivote de la cabeza; la cara y las manos quedan a la vista.
 * Las mallas que cambian con t llevan esfera fija (3D.md).
 */
import { THREE, plan, col, mat, rng, CALIDAD } from "./nucleo-3d.js";
import { pon, piv, tela, fisico, plastico, tuboV, cuerpoE, deformar, normalesSuaves, paso01 } from "./actores-3d.js";

const MIOS = { vista: { anillos: 14, lados: 32 }, final: { anillos: 18, lados: 40 }, alta: { anillos: 24, lados: 56 } }[CALIDAD] || { anillos: 18, lados: 40 };
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES.vestuario || {});

const PI = Math.PI, TAU = PI * 2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => { x = lim(x); return x * x * (3 - 2 * x); };
const mez = (a, b, k) => a + (b - a) * k;
const sinT = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const ANTIGUAS = new Set(["tunica", "tunica_real"]);

// ── Ficha del actor: rasgos y nombre que dijo el texto ──────────────────────────
let _cine = null;
function personajesCine() {
  if (_cine) return _cine;
  _cine = new Map();
  for (const e of plan.escenas || []) for (const p of (((e.datos || {}).cine || {}).personajes || [])) if (p && p.id && !_cine.has(p.id)) _cine.set(p.id, p);
  return _cine;
}
/** Ficha del actor que se está armando (protagonista, extra o personaje de cine):
 *  { rasgos, nombre, tipo, id, genero, gesto, ref, conducta, cria, color, grafo, x (la entrada del grafo), protagonista|extra|cine }. */
export function fichaDe(e) {
  const d = (e && e.datos && e.datos.escena) || {}, ap = d.apariencia || {}, g = d.grafo || {}, lista = g.actores || [];
  const de = (x, extra) => {
    const r = { ...((x && x.rasgos) || {}), ...(extra.rasgos || {}) };
    return { rasgos: r, nombre: (extra.nombre ?? (x && x.nombre)) || "", tipo: (x && x.tipo) || extra.tipo || d.actor, id: (x && x.id) || extra.id || null,
      genero: (x && x.genero) || extra.genero || null, gesto: (x && x.gesto) || extra.gesto || null, ref: (x && x.ref) || extra.ref || null,
      conducta: (x && x.conducta) || null, cria: !!(x && x.cria), color: (x && (x.color || r.color_ropa)) || null, grafo: g, x: x || null,
      protagonista: !!extra.protagonista, extra: !!extra.extra, cine: !!extra.cine };
  };
  // extras de acciones-3d.js (otrosActores): traen su entrada del grafo (gid), sus rasgos y su nombre
  if (ap.gid || ap.rasgos || ap.nombre) {
    const x = (ap.gid && lista.find((a) => a.id === ap.gid)) || null;
    return de(x, { rasgos: ap.rasgos, nombre: ap.nombre || undefined, extra: true });
  }
  const extra = /^extra(\d+)-(.+)$/.exec(ap.id || "");
  if (extra) return de(lista.find((a, i) => i > 0 && (a.tipo === extra[2] || a.tupla === extra[2])), { tipo: extra[2], extra: true });
  const p = lista.find((a) => a.protagonista) || lista[0];
  if (p && (p.tipo === d.actor || p.tupla === d.actor || !d.actor)) return de(p, { protagonista: true, genero: d.genero || ap.genero });
  if (ap.id && personajesCine().has(ap.id)) {
    const q = personajesCine().get(ap.id);
    return de(null, { rasgos: { ...(q.rasgos || {}), ...(q.ropa ? { ropa: q.ropa } : {}), ...(q.carga ? { carga: q.carga } : {}), ...(q.edad ? { edad: q.edad } : {}) },
      nombre: q.nombre || q.id || "", tipo: q.actor, id: q.id, genero: q.genero || (q.apariencia || {}).genero, gesto: q.gesto, ref: q.ref, cine: true });
  }
  return de(null, { genero: d.genero || ap.genero });
}

// ── ¿Qué ropa lleva? ────────────────────────────────────────────────────────────
const TUNICA = ["#d9c9a8", "#c6a97c", "#a8824f", "#8b6b49", "#7d7350", "#9c6c4c", "#b98e5b", "#6f7b63", "#8c5b46", "#61707f", "#cdbb95", "#94815f"];
const MANTO = ["#7a4e33", "#6d7f8f", "#8a3d36", "#6a7550", "#a0703c", "#9b8a6c", "#6b5a44", "#b06a2a", "#5f7a73", "#8c6d4f"];
const VELO = ["#ebe3d1", "#c8d4de", "#d9c8a8", "#b9a48b", "#8fa4b9", "#e2d2b6", "#cfc0a4", "#a9b6a0"];
const FAJA = ["#7b2f23", "#3b4b6b", "#bf8a2f", "#5a3a22", "#2f5a4a", "#6b3a5a", "#9a5a2a"];
const PANO = ["#e8dfcb", "#c9b48f", "#d2c2a0", "#9fb0c0", "#e0cfae"];
const REAL_TUNICA = ["#efe4c9", "#3f508c", "#e9dcc0", "#6e2f3f"];
const REAL_MANTO = ["#5b2a6e", "#8a2332", "#2c3e7a", "#6e2a52"];
const ORO = "#cf9e32";
// Profetas: cabeza siempre cubierta con el manto, túnica lisa, manto pesado de lana (pardo, carbón o sin teñir), faja,
// barba y bastón. Juan el Bautista, de pelo de camello con cinturón de cuero. Samuel niño (con Elí), túnica de lino blanca.
const PROFETAS = /^(samuel|elias|eliseo|isaias|jeremias|natan|moises|juan el bautista|juan bautista|juan_bautista|ezequiel|daniel|jonas|amos|oseas|miqueas|habacuc|ageo|zacarias_profeta|profeta|profetisa|vidente)\b/;
export function esProfeta(f) {
  const r = f.rasgos || {}, txt = sinT(`${r.rol || ""} ${f.ref || ""} ${f.nombre || ""}`).replace(/^(el|la)\s+/, "");
  return r.rol === "profeta" || r.rol === "vidente" || PROFETAS.test(sinT(f.ref || "")) || PROFETAS.test(sinT(f.nombre || "").replace(/^(el|la)\s+/, "")) || /\b(profeta|profetisa|vidente)\b/.test(txt);
}
const esBautista = (f) => /juan.?(el.?)?bautista/.test(sinT(`${f.ref || ""} ${f.nombre || ""}`).replace(/[_\s]+/g, " "));
const MANTO_PROFETA = ["#5b4632", "#3e3a35", "#6b5a44", "#4a3f33", "#7a6a52"];
const TUNICA_PROFETA = ["#d8ccb0", "#c4b496", "#cfc2a6", "#b9aa8c"];
/** Vestuario de este actor, o null si va con su ropa moderna. */
export function vestuarioDe(e, actor) {
  const d = (e && e.datos && e.datos.escena) || {}, f = fichaDe(e), r = f.rasgos || {};
  let ropa = r.ropa || d.ropa || null;
  if (!ropa && f.cine) ropa = null;
  if (!ropa) {
    // la época de la escena: si alguien del grafo va de túnica, los demás también (un extra sin rasgos, la copia del grupo)
    const otros = ((f.grafo || {}).actores || []).map((a) => (a.rasgos || {}).ropa).filter(Boolean);
    if (otros.some((x) => ANTIGUAS.has(x))) ropa = "tunica";
  }
  if (!ropa) ropa = plan.ropa || plan.vestuario || null;
  if (!ANTIGUAS.has(ropa)) return null;
  const ap = d.apariencia || {}, sem = hash(`${ap.id || f.id || ""}|${f.nombre || ""}|${actor}|${d.genero || ap.genero || ""}`);
  const R = rng(1 + (sem % 99991)), elige = (lista) => lista[Math.floor(R() * lista.length) % lista.length];
  const real = ropa === "tunica_real";
  // color pedido: el que dijo el texto para esta persona; el color de la escena sólo vale para el protagonista
  // (a los extras acciones-3d.js les pone colores de ropa moderna, y cine-3d.js uno por defecto)
  const pedido = r.color_ropa || (f.protagonista ? d.color || (((e && e.datos && e.datos.aspecto) || {}).color) : null) || null;
  const tunica = pedido || (real ? elige(REAL_TUNICA) : elige(TUNICA));
  let manto = real ? elige(REAL_MANTO) : elige(MANTO);
  if (manto === tunica) manto = MANTO[(MANTO.indexOf(manto) + 3) % MANTO.length];
  const out = { tipo: ropa, real, semilla: sem, R,
    colores: { tunica, manto, velo: real ? "#efe8da" : elige(VELO), faja: real ? ORO : elige(FAJA), pano: elige(PANO), cordon: elige(["#5a3a22", "#2e2a26", "#7b2f23"]), corona: ORO,
      calzado: "#6e4a2e", suela: "#3c2a1c" },
    panuelo: R() < 0.55, mantoLargo: R() < 0.7, mantoCabeza: R() < 0.5 };
  // profeta adulto: cabeza cubierta por el manto, colores de lana sin teñir o pardos, barba y bastón (actores-3d.js)
  const nino = actor === "nino" || r.edad === "nino";
  if (esProfeta(f) && !nino) {
    Object.assign(out, { profeta: true, panuelo: true, mantoCabeza: true, mantoLargo: true, real: false });
    out.colores.manto = elige(MANTO_PROFETA);
    out.colores.tunica = r.color_ropa || elige(TUNICA_PROFETA);
    out.colores.faja = "#5a3a22";
    if (esBautista(f)) { out.colores.tunica = "#9c7448"; out.colores.faja = "#4a2f1e"; out.bautista = true; out.colores.manto = "#7a5a3a"; }
  } else if (esProfeta(f) && nino) {
    // Samuel niño en el templo: túnica de lino blanca (efod sencillo), sin tocado
    out.colores.tunica = "#efe8d8"; out.colores.faja = "#c9b48f"; out.ninoTemplo = true;
  }
  return out;
}

// ── El bebé en brazos: ¿lo lleva este actor? ────────────────────────────────────
const CARGA = new Set(["carga", "lleva_en_brazos", "en_brazos", "sostiene", "abraza", "arrulla", "carga_a"]);
/** true si esta persona lleva al bebé en brazos (rasgos.carga = "bebe", relación «carga» o bebé «en_brazos»). */
export function llevaBebe(e, actor) {
  if (actor !== "persona") return false;
  const f = fichaDe(e), r = f.rasgos || {};
  if (r.carga === "bebe" || r.bebe === true || r.bebe === "brazos") return true;
  if (f.cine) return f.gesto === "carga";
  const g = f.grafo || {}, lista = g.actores || [], rel = g.relaciones || [];
  const bebes = lista.filter((a) => a.tipo === "bebe");
  if (!bebes.length) return false;
  const ids = new Set(bebes.map((b) => b.id));
  const porRel = rel.find((x) => CARGA.has(x.tipo) && (ids.has(x.a) || ids.has(x.de)));
  if (porRel) return !!f.id && (ids.has(porRel.a) ? porRel.de : porRel.a) === f.id;
  if (f.gesto === "carga" && bebes.some((b) => !rel.some((x) => x.de === b.id && x.tipo === "sobre"))) return true;
  // sin relación: el bebé «en_brazos» (o «encima») lo lleva el primer adulto (el protagonista si es una persona)
  if (!bebes.some((b) => ["en_brazos", "brazos", "encima"].includes(b.posicion) && !rel.some((x) => x.de === b.id && x.tipo === "sobre"))) return false;
  const adulto = lista.find((a) => a.tipo === "persona" && (a.rasgos || {}).edad !== "nino");
  return !!adulto && !!f.id && adulto.id === f.id;
}

// ── Medidas del cuerpo en reposo (marco de raiz: pies en y = 0, mira a +x, derecha en +z) ─────────────
// Del avatar se miden la cadera, el tronco, las piernas y la cabeza en la pose de reposo; del cuerpo por código se
// usan proporciones. Todo en metros.
function medirAvatar(av) {
  const out = { cadera: [], tronco: [], pierna: [[], []], cabeza: null };
  try {
    const caja = av.grupo;
    caja.updateMatrixWorld(true);
    const v = new THREE.Vector3(), v2 = new THREE.Vector3();
    // el centro de las caderas del avatar en reposo va al origen del esqueleto guía (x = z = 0)
    av.huesos.R_Thigh.getWorldPosition(v); av.huesos.L_Thigh.getWorldPosition(v2);
    const ox = (v.x + v2.x) / 2, oz = (v.z + v2.z) / 2;
    for (const m of av.mallas.cuerpo || []) {
      const pos = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, huesos = m.skeleton.bones;
      for (let i = 0; i < pos.count; i += 2) {
        let mx = 0, bi = 0;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > mx) { mx = w; bi = si.getComponent(i, k); } }
        const n = (huesos[bi] && huesos[bi].name) || "", pierna = /Thigh|Calf|Foot|Toe|HorseLink/.test(n);
        if (!pierna && /Arm|Hand|Finger|Clavicle|Fore|Twist|Prop/.test(n)) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const p = [v.x - ox, v.y + 1.2, v.z - oz];
        if (pierna) out.pierna[/^Bip01_?L/.test(n) ? 1 : 0].push(p);
        else out.tronco.push(p);
        if (/Thigh|Pelvis|Spine$/.test(n) || /Bip01_Spine$/.test(n)) out.cadera.push(p);
      }
    }
    const cab = [];
    for (const m of (av.mallas.cabeza || [])) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); cab.push([v.x - ox, v.y + 1.2, v.z - oz]); }
    }
    out.cabezaPts = cab;
    // la boca: los vértices que más mueve el visema «vA» (abrir la boca), en reposo
    for (const m of (av.mallas.cabeza || [])) {
      const dic = m.morphTargetDictionary, mp = m.geometry.morphAttributes && m.geometry.morphAttributes.position;
      if (!dic || dic.vA == null || !mp || !mp[dic.vA]) continue;
      const dl = mp[dic.vA], pos = m.geometry.attributes.position;
      let mx = 0;
      for (let i = 0; i < dl.count; i++) mx = Math.max(mx, Math.hypot(dl.getX(i), dl.getY(i), dl.getZ(i)));
      let sx = 0, sy = 0, sz = 0, n = 0, xmax = -9;
      for (let i = 0; i < dl.count; i++) {
        if (Math.hypot(dl.getX(i), dl.getY(i), dl.getZ(i)) < 0.35 * mx) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        sx += v.x - ox; sy += v.y + 1.2; sz += v.z - oz; n++; xmax = Math.max(xmax, v.x - ox);
      }
      if (n > 5) { out.boca = [sx / n, sy / n, sz / n, xmax]; break; }
    }
  } catch (err) { console.warn("[vestuario] no se pudo medir el avatar; uso proporciones", err); return null; }
  return out;
}
// Perfil del cuerpo: funciones de la altura (marco de raiz, de pie).
function perfilCuerpo(ctx) {
  const { M, H, L1, L2, PIE, av } = ctx, g = M.g;
  const P = {
    // cadera y vientre: [centro x, semieje x, semieje z]
    // silueta natural (la misma que la túnica cosida de avatares-3d.js): cadera, y cintura más marcada en la mujer
    cadera: (y) => { const k = suave((y - (H - 0.1 * g)) / (0.1 * g + M.cinturaY)), zs = M.zs || 0.19 * g, f = ctx.fem;
      return [0.0, mez(f ? 0.118 : 0.108, f ? 0.1 : 0.098, k) * g, mez(zs * (f ? 0.92 : 0.8), zs * (f ? 0.68 : 0.76), k) + 0.004 * g]; },
    // tronco (marco del tronco: y desde la cadera): [centro x, semieje x, semieje z]
    tronco: (yT) => { const k = lim(yT / Math.max(0.1, M.hombroY)); return [-0.005 * g, mez(0.11, 0.12, k) * g, mez(0.145, 0.16, k) * g]; },
    // radio de la pierna según s (0 cadera … 1 tobillo)
    pierna: (s) => g * (s < 0.5 ? mez(0.09, 0.06, s / 0.5) : s < 0.75 ? mez(0.06, 0.055, (s - 0.5) / 0.25) : mez(0.055, 0.042, (s - 0.75) / 0.25)),
    cabeza: null,
  };
  const med = av ? medirAvatar(av) : null;
  if (med) { if (med.cabezaPts && med.cabezaPts.length > 50) P.cabezaPts = med.cabezaPts; if (med.boca) P.boca = med.boca; }
  if (med && !av.conchas) {
    // bandas: medio ancho y medio fondo de lo que hay a cada altura
    const bandas = (pts, y0, y1, n, fn) => {
      const out = [];
      for (let b = 0; b < n; b++) {
        const a = mez(y0, y1, b / n), c = mez(y0, y1, (b + 1) / n);
        let xmin = 9, xmax = -9, zmax = 0, k = 0;
        for (const p of pts) if (p[1] >= a && p[1] < c) { xmin = Math.min(xmin, p[0]); xmax = Math.max(xmax, p[0]); zmax = Math.max(zmax, Math.abs(p[2])); k++; }
        out.push(k > 6 ? fn(xmin, xmax, zmax) : null);
      }
      return out;
    };
    const yC0 = H - 0.12 * g, yC1 = H + M.cinturaY + 0.06 * g;
    const bc = bandas(med.tronco.concat(med.cadera), yC0, yC1, 6, (a, b, z) => [(a + b) / 2, (b - a) / 2, z]);
    if (bc.every(Boolean)) P.cadera = (y) => { const u = lim((y - yC0) / (yC1 - yC0)) * (bc.length - 1), i = Math.min(bc.length - 2, Math.floor(u)), f = u - i; return bc[i].map((v, j) => mez(v, bc[i + 1][j], f) + (j ? 0.004 : 0)); };
    const yT0 = H + M.cinturaY * 0.5, yT1 = H + M.hombroY + 0.06 * g;
    const bt = bandas(med.tronco, yT0, yT1, 6, (a, b, z) => [(a + b) / 2, (b - a) / 2, z]);
    if (bt.every(Boolean)) P.tronco = (yT) => { const u = lim((yT + H - yT0) / (yT1 - yT0)) * (bt.length - 1), i = Math.min(bt.length - 2, Math.floor(u)), f = u - i; return bt[i].map((v, j) => mez(v, bt[i + 1][j], f)); };
    // pierna: distancia al eje cadera-tobillo de reposo, por tramos
    const radios = new Array(8).fill(0), H0 = H, tob = PIE;
    for (let l = 0; l < 2; l++) {
      const grupos = Array.from({ length: 8 }, () => []);
      for (const p of med.pierna[l]) { if (p[1] <= tob || p[1] > H0) continue; grupos[Math.min(7, Math.floor(lim((H0 - p[1]) / (H0 - tob)) * 8))].push(p); }
      grupos.forEach((G, i) => {
        if (G.length < 4) return;
        let cx = 0, cz = 0;
        for (const p of G) { cx += p[0]; cz += p[2]; }
        cx /= G.length; cz /= G.length;
        const ds = G.map((p) => Math.hypot(p[0] - cx, p[2] - cz)).sort((a, b) => a - b);
        radios[i] = Math.max(radios[i], ds[Math.floor(ds.length * 0.97)]);
      });
    }
    if (radios.every((r) => r > 0.02)) P.pierna = (s) => { const u = lim(s) * 7, i = Math.min(6, Math.floor(u)), f = u - i; return Math.min(0.16 * g, mez(radios[i], radios[i + 1], f)); };
    if (med.cabezaPts && med.cabezaPts.length > 50) P.cabezaPts = med.cabezaPts;
    if (med.boca) P.boca = med.boca;
  }
  return P;
}

// Elipsoide de la cabeza en el marco del pivote «cab» (en reposo): { c: [x, y, z], r: [rx, ry, rz] }.
function elipsoideCabeza(ctx, P) {
  const { M, H, cab } = ctx, g = M.g;
  const cy = H + cab.position.y, cx = cab.position.x;            // pivote de la cabeza en el marco de raiz (tronco en y = H)
  const yMenton = H + (M.mentonY ?? (M.cabY - 0.3 * M.hh));
  const pts = P.cabezaPts ? P.cabezaPts.filter((p) => p[1] > yMenton + 0.02 * g) : null;
  if (pts && pts.length > 40) {
    let a = [9, 9, 9], b = [-9, -9, -9];
    for (const p of pts) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); }
    return { c: [(a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy, 0], r: [(b[0] - a[0]) / 2 * 0.94, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2], menton: yMenton - cy };
  }
  // por código: el pivote de la cabeza está 0,18 hh sobre el mentón (medidas() de actores-3d.js)
  const hh = M.hh;
  return { c: [0.012 * g, 0.32 * hh, 0], r: [0.42 * hh, 0.5 * hh, 0.37 * hh], menton: -0.18 * hh };
}

// ── Malla que se rehace en cada cuadro (esfera fija) ──────────────────────────
function mallaViva(nu, nv, material, radio, cerrada = true) {
  const n = nu * nv, pos = new Float32Array(n * 3), idx = [];
  const W = cerrada ? nv : nv - 1;
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < W; j++) {
    const a = i * nv + j, b = i * nv + ((j + 1) % nv), c = a + nv, d = b + nv;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, radio.y, 0), radio.r);   // fija: no depende del cuadro
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(-radio.r, radio.y - radio.r, -radio.r), new THREE.Vector3(radio.r, radio.y + radio.r, radio.r));
  const m = new THREE.Mesh(geo, material);
  return { m, pos, geo, nu, nv };
}
// Color por vértice: tela con leve variación y una franja bordada cerca del ruedo.
function colorear(geo, nu, nv, fn) {
  const c = new Float32Array(nu * nv * 3);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = fn(i / (nu - 1), j / nv); c.set(k, (i * nv + j) * 3); }
  geo.setAttribute("color", new THREE.BufferAttribute(c, 3));
}
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _m4 = new THREE.Matrix4();

/** Arma el vestuario sobre el esqueleto guía de bipedo. ctx = { raiz, cad, rod, tob, tronco, cab, hom, M, L1, L2, PIE, H, av, nino, fem, e }.
 *  Devuelve { mover() } (llamar después de poner la pose de cada cuadro) o null. */
export function vestir(ctx, ves) {
  if (!ves) return null;
  const { raiz, cad, rod, tronco, cab, M, L1, L2, PIE, H, av, nino, fem } = ctx, g = M.g;
  const P = perfilCuerpo(ctx);
  const piezas = [];
  const NR = MIOS.anillos, NS = MIOS.lados;
  const C = ves.colores, cTun = col(C.tunica);
  // ── túnica (falda que sigue a las piernas) ──
  // la falda arranca en la cadera (arriba la túnica va cosida al tronco: una sola prenda); la faja, en la cintura
  const yFaja = H + M.cinturaY * 0.72, yTop = av ? yFaja : H + M.cinturaY * 0.8, yHem = PIE + 0.035 * g;
  const matTun = tela(mat(C.tunica), null, 0.86);
  matTun.vertexColors = true; matTun.side = THREE.DoubleSide;
  const fal = mallaViva(NR + 1, NS, matTun, { y: (yTop + yHem) / 2, r: (yTop - yHem) * 0.75 + 0.6 * g });
  const banda = col(ves.real ? C.corona : C.faja), RB = rng(7 + (ves.semilla % 997));
  colorear(fal.geo, NR + 1, NS, (u, v) => {
    const n = 0.95 + 0.1 * RB();
    if (u > 0.9 && u < 0.955) return [n * banda.r / Math.max(0.05, cTun.r), n * banda.g / Math.max(0.05, cTun.g), n * banda.b / Math.max(0.05, cTun.b)].map((x) => Math.min(3, x));
    return [n, n, n];
  });
  raiz.add(fal.m);
  piezas.push(fal.m);
  // faja: anillo grueso en la cintura (encima del borde de la falda)
  const matFaja = tela(mat(ves.real ? C.corona : C.faja), null, 0.7);
  if (ves.real) { matFaja.metalness = 0.35; matFaja.roughness = 0.45; }
  const faja = mallaViva(4, NS, matFaja, { y: yFaja, r: 0.4 * g });   // cordón / faja angosta
  raiz.add(faja.m);
  piezas.push(faja.m);
  // ── manto (adultos) ──
  const conManto = !nino;
  const NU = 16, NV = 13;
  let manto = null;
  const yMantoHem = ves.mantoLargo ? PIE + 0.42 * L2 : H - 0.05 * g;
  if (conManto) {
    const mm = tela(mat(C.manto), null, 0.9);
    mm.side = THREE.DoubleSide; mm.vertexColors = true;
    manto = mallaViva(NU, NV, mm, { y: (H + M.hombroY + yMantoHem) / 2, r: (H + M.hombroY - yMantoHem) * 0.75 + 0.4 * g }, false);
    const borde = col(ves.real ? C.corona : C.manto).clone().multiplyScalar(ves.real ? 1 : 0.7), cm = col(C.manto);
    colorear(manto.geo, NU, NV, (u, v) => {
      const orilla = v < 0.05 || v > (NV - 1.5) / NV || u > 0.95;
      return orilla ? [borde.r / Math.max(0.04, cm.r), borde.g / Math.max(0.04, cm.g), borde.b / Math.max(0.04, cm.b)].map((x) => Math.min(3, x)) : [1, 1, 1];
    });
    raiz.add(manto.m);
    piezas.push(manto.m);
    // el manto cae por delante sobre los dos hombros (tapa solapas, cuellos y botones de la ropa de abajo)
    // (sin caídas por delante: la concha de la túnica ya tapa solapas y cuellos, y las manos quedan libres)
  }
  // ── cabeza: velo (mujer adulta), paño (hombre adulto, según la semilla) y corona (rey o reina) ──
  const E = elipsoideCabeza(ctx, P);
  const velo = !nino && fem, pano = !nino && !fem && (ves.profeta || (!ves.real && ves.panuelo));
  if (velo || pano) {
    if (av && av.mallas && av.mallas.pelo) av.mallas.pelo.forEach((m) => { m.visible = false; });
    // hombre: el manto (o un paño de lana) sobre la cabeza, sin cordón (nada de kufiya con agal)
    cab.add(tocado(E, M, velo ? C.velo : ves.mantoCabeza ? C.manto : C.pano, true, ves, ves.profeta ? 1.25 : 1));
  }
  if (ves.real) cab.add(corona(E, g, C.corona, velo));

  // ── cada cuadro ──
  // muestras de las piernas: 10 por pierna (cadera → rodilla → tobillo) con su radio
  const NM = 11, mx = new Float32Array(2 * NM), my = new Float32Array(2 * NM), mr = new Float32Array(2 * NM);
  const radios = Array.from({ length: NM }, (_, k) => P.pierna(k / (NM - 1)));
  const anillo = Array.from({ length: NR + 1 }, () => ({ y: 0, x0: 0, x1: 0, z: 0 }));
  for (let j = 0; j <= NR; j++) anillo[j].y = mez(yTop, yHem, j / NR);
  const superelipse = (th, n = 2.15) => { const c = Math.cos(th), s = Math.sin(th); return [Math.sign(c) * Math.pow(Math.abs(c), 2 / n), Math.sign(s) * Math.pow(Math.abs(s), 2 / n)]; };
  const SE = Array.from({ length: NS }, (_, j) => superelipse((j / NS) * TAU));
  const pliegue = Array.from({ length: NS }, (_, j) => Math.sin((j / NS) * TAU * 7 + 0.6) * 0.6 + Math.sin((j / NS) * TAU * 11 + 2.1) * 0.4);
  function piernas() {
    for (let i = 0; i < 2; i++) {
      const a = cad[i].rotation.z, b = rod[i].rotation.z, z0 = cad[i].position.z;
      const kx = L1 * Math.sin(a), ky = H - L1 * Math.cos(a), tx = kx + L2 * Math.sin(a + b), ty = ky - L2 * Math.cos(a + b);
      for (let k = 0; k < NM; k++) {
        const s = k / (NM - 1), q = i * NM + k;
        if (s <= 0.5) { const w = s / 0.5; mx[q] = mez(0, kx, w); my[q] = mez(H, ky, w); }
        else { const w = (s - 0.5) / 0.5; mx[q] = mez(kx, tx, w); my[q] = mez(ky, ty, w); }
        mr[q] = radios[k];
      }
      void z0;
    }
  }
  function falda() {
    piernas();
    // sentado (la cadera bajó): el ruedo no atraviesa el piso
    const piso = -1.2 - raiz.position.y, yH = Math.abs(raiz.rotation.z) < 0.3 ? Math.max(yHem, piso + yHem) : yHem;
    for (let j = 0; j <= NR; j++) anillo[j].y = mez(yTop, yH, j / NR);
    let prev = null;
    for (let j = 0; j <= NR; j++) {
      const A = anillo[j], y = A.y, u = j / NR;
      let x0 = 9, x1 = -9, z = 0;
      // cadera (arriba de la entrepierna)
      if (y > H - 0.16 * g) { const c = P.cadera(Math.min(y, H + M.cinturaY + 0.05 * g)), w = suave((y - (H - 0.16 * g)) / (0.12 * g)); x0 = c[0] - c[1] * w; x1 = c[0] + c[1] * w; z = c[2] * w; }
      for (let q = 0; q < 2 * NM; q++) {
        // la parte alta del muslo está dentro de la cadera: ahí manda el perfil de la cadera (sin bolsa en el vientre)
        if (av && my[q] > H - 0.1 * g) continue;
        const dy = Math.abs(my[q] - y), r = mr[q] + 0.012 * g;
        if (dy >= r) continue;
        const rr = Math.sqrt(r * r - dy * dy);
        x0 = Math.min(x0, mx[q] - rr); x1 = Math.max(x1, mx[q] + rr); z = Math.max(z, M.zh + rr);
      }
      // segmentos entre muestras que cruzan esta altura (piernas casi horizontales al sentarse o correr)
      for (let i = 0; i < 2; i++) for (let k = 0; k < NM - 1; k++) {
        const a = i * NM + k, b = a + 1;
        if ((my[a] - y) * (my[b] - y) > 0) continue;
        if (av && Math.min(my[a], my[b]) > H - 0.1 * g) continue;
        const w = (y - my[a]) / ((my[b] - my[a]) || 1e-6), x = mez(mx[a], mx[b], lim(w)), r = mez(mr[a], mr[b], lim(w)) + 0.012 * g;
        x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z = Math.max(z, M.zh + r);
      }
      if (x1 < x0) { if (prev) { x0 = prev.x0; x1 = prev.x1; z = prev.z; } else { x0 = -0.1 * g; x1 = 0.1 * g; z = 0.15 * g; } }
      // la tela cae: no se cierra de golpe bajo lo que está arriba (línea A)
      // (se afina un poco hacia las rodillas y vuelve a abrirse en el ruedo: no es una caja)
      // bajo la cadera la tela cae recta (no se mete hacia los muslos: eso hacía una «bolsa» en el vientre)
      const cae = y < H - 0.02 * g;
      if (prev) { x0 = Math.min(x0, mez(prev.x0, x0, cae ? 0.08 : 0.62)); x1 = Math.max(x1, mez(prev.x1, x1, cae ? 0.08 : 0.62)); z = Math.max(z, prev.z * (cae ? 0.992 : 0.955)); }
      A.x0 = x0; A.x1 = x1; A.z = z;
      prev = A;
      // holgura: poca en la cintura, más en el ruedo (vuelo)
      const vuelo = suave((u - 0.6) / 0.4);
      // arriba ajustada a la túnica cosida (sin escalón en la cadera); se suelta hacia el ruedo
      const hol = (0.003 + 0.02 * u + 0.05 * vuelo) * g, cx = (x0 + x1) / 2, ax = (x1 - x0) / 2 + hol, az = z * mez(1, 0.94, u * (1 - vuelo)) + hol * 0.85;
      const fp = 0.022 * g * Math.pow(u, 1.5);
      for (let s = 0; s < NS; s++) {
        const [c, sn] = SE[s], f = 1 + (fp / Math.max(ax, az)) * pliegue[s];
        fal.pos.set([cx + ax * c * f, y + (j === NR ? 0.008 * g * pliegue[s] : 0), az * sn * f], (j * NS + s) * 3);
      }
      A.cx = cx; A.ax = ax; A.az = az;
    }
    fal.geo.attributes.position.needsUpdate = true;
    fal.geo.computeVertexNormals();
    // faja: dos anillos un poco más anchos que el de la cintura, de arriba hacia abajo
    const alto = 0.035 * g, cf = P.cadera(yFaja), ax = cf[1] + 0.012 * g, az = cf[2] + 0.004 * g;
    for (let j = 0; j < 4; j++) {
      const k = 1 + (j === 1 || j === 2 ? 0.03 : 0), y = yFaja + alto * (0.5 - j / 3);
      for (let s = 0; s < NS; s++) { const [c, sn] = SE[s]; faja.pos.set([cf[0] + ax * k * c, y, az * k * sn], (j * NS + s) * 3); }
    }
    faja.geo.attributes.position.needsUpdate = true;
    faja.geo.computeVertexNormals();
  }
  // punto del anillo de la falda a la altura y, en el ángulo th (para colgar el manto por fuera)
  function enFalda(y, th, extra, out) {
    const t = lim((y - anillo[0].y) / (anillo[NR].y - anillo[0].y)) * NR, j = Math.min(NR - 1, Math.floor(t)), f = t - j, a = anillo[j], b = anillo[j + 1];
    const cx = mez(a.cx, b.cx, f), ax = mez(a.ax, b.ax, f) + extra, az = mez(a.az, b.az, f) + extra;
    const [c, s] = superelipse(th);
    return out.set(cx + ax * c, y, az * s);
  }
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function mantoMover() {
    if (!manto) return;
    tronco.updateMatrix();
    const yS = H + M.hombroY + 0.075 * g;                  // arriba de los hombros (de pie)
    for (let i = 0; i < NU; i++) {
      const u = i / (NU - 1), y = mez(yS, yMantoHem, u), w = suave((u - 0.28) / 0.3);
      // abre de hombro a hombro arriba; más angosto en la espalda (los brazos pasan por fuera)
      const anchoU = mez(1.0, 0.8, suave(u / 0.3)) + 0.06 * suave((u - 0.5) / 0.5);
      for (let j = 0; j < NV; j++) {
        const v = (j / (NV - 1)) * 2 - 1;
        // arriba: pegado al tronco (marco del tronco); sobre los hombros apenas detrás del centro
        const yT = y - H, tr = P.tronco(Math.min(yT, M.hombroY));
        const sobreHombro = 1 - suave(u / 0.12);
        const th = PI - v * mez(1.15, 1.05, sobreHombro);
        const c = Math.cos(th), s = Math.sin(th), ex = 0.03 * g;
        _a.set(tr[0] + (tr[1] + ex) * c * (1 - 0.5 * sobreHombro) - 0.03 * g * sobreHombro, yT - 0.025 * g * sobreHombro * v * v, mez((tr[2] + ex) * s, v * M.zs * anchoU, 0.6));
        _a.y += 0.01 * g * Math.cos(v * PI / 2) * sobreHombro;
        _a.applyMatrix4(tronco.matrix);
        // abajo: por fuera de la falda, envolviendo la mitad de atrás
        if (w > 0) {
          enFalda(Math.min(y, yTop), PI - v * 1.15, 0.03 * g + 0.01 * g * u, _b);
          if (y > yTop) { const k = (y - yTop) / Math.max(0.01, yS - yTop); _b.x = mez(_b.x, _a.x, k); }
          _b.y = y;
          _a.lerp(_b, w);
        }
        // pliegues verticales que crecen hacia abajo (hacia afuera de la espalda) y ruedo curvo (más corto a los lados)
        const pl = 0.014 * g * suave((u - 0.15) / 0.6) * (0.5 + 0.5 * Math.cos(v * PI * 3.5 + 0.4));
        _a.x -= pl * (1 - 0.6 * Math.abs(v));
        if (u > 0.8) _a.y += 0.06 * g * v * v * suave((u - 0.8) / 0.2);
        manto.pos.set([_a.x, _a.y, _a.z], (i * NV + j) * 3);
      }
    }
    manto.geo.attributes.position.needsUpdate = true;
    manto.geo.computeVertexNormals();
  }
  function mover() { falda(); mantoMover(); }
  mover();
  if (MIOS.depurar) (window.__vestuario = window.__vestuario || []).push({ H, L1, L2, PIE, zh: M.zh, zs: M.zs, g, cinturaY: M.cinturaY, hombroY: M.hombroY,
    cadera: [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => P.cadera(mez(H - 0.16 * g, yTop, k)).map((v) => +v.toFixed(3))), pierna: [0, 0.25, 0.5, 0.75, 1].map((k) => +P.pierna(k).toFixed(3)),
    anillos: anillo.map((A) => [A.y, A.cx, A.ax, A.az].map((v) => +v.toFixed(3))), E: elipsoideCabeza(ctx, P), medido: !!av });
  return { mover, piezas, colores: C };
}

// Velo o manto sobre la cabeza: capucha que sigue el cráneo (ceñida), deja la cara al aire (abertura de la frente al
// mentón) y cae sobre los hombros con pliegues. En el pivote de la cabeza.
function tocado(E, M, hex, largo, ves, caida = 1) {
  const g = M.g, mtl = tela(mat(hex), null, 0.88);
  mtl.side = THREE.DoubleSide;
  const NU = 30, NV = 40, pos = new Float32Array(NU * NV * 3), idx = [];
  const [cx0, cy0] = E.c, [rx0, ry0, rz0] = E.r;
  // el cráneo (sin la nariz): un poco más atrás y arriba que la caja de la cabeza
  const cx = cx0 - 0.08 * rx0, cy = cy0 + 0.05 * ry0, rx = rx0 * 0.92, ry = ry0 * 1.02, rz = rz0 * 1.02, k = 1.13;
  // (el profeta: el manto sobre la cabeza cae más, sobre la espalda)
  const yHombro = M.hombroY - M.cabY + 0.035 * g, yFin = largo ? yHombro - (0.05 + 0.25 * (caida - 1)) * g : yHombro + 0.02 * g;
  const EL_FIN = -0.32, U_CAP = 0.5;
  for (let i = 0; i < NU; i++) {
    const u = i / (NU - 1);
    for (let j = 0; j < NV; j++) {
      const s = (j / (NV - 1)) * 2 - 1;                    // -1 … 1 alrededor (0 = la nuca)
      let x, y, z;
      // abertura de la cara: cerrada en la coronilla (cubre la frente), se abre desde la frente hasta el mentón
      const abre = (w) => mez(PI * 0.985, PI * 0.64, suave((w - 0.28) / 0.55));
      if (u < U_CAP) {
        const w = u / U_CAP, el = mez(PI / 2, EL_FIN, w), az = PI + s * abre(w);
        x = cx + rx * k * Math.cos(el) * Math.cos(az); y = cy + ry * k * Math.sin(el); z = rz * k * Math.cos(el) * Math.sin(az);
      } else {
        // cae sobre los hombros: se abre rápido y luego cuelga; los bordes de adelante bajan junto al cuello
        const w = (u - U_CAP) / (1 - U_CAP), az = PI + s * abre(1) * mez(1, 0.95, w);
        const x0 = cx + rx * k * Math.cos(EL_FIN) * Math.cos(az), y0 = cy + ry * k * Math.sin(EL_FIN), z0 = rz * k * Math.cos(EL_FIN) * Math.sin(az);
        const ab = Math.sin(w * PI / 2) ** 0.8;
        // sección sobre los hombros (el profeta: el manto cubre también los omóplatos)
        const rxF = 0.15 * g * (caida > 1 ? 1.15 : 1), rzF = M.zs * (largo ? 1.02 : 0.92) * (caida > 1 ? 1.16 : 1);
        const x1 = -0.035 * g + rxF * Math.cos(az), z1 = rzF * Math.sin(az);
        x = mez(x0, x1, ab); z = mez(z0, z1, ab); y = mez(y0, yFin, w);
        const pl = 1 + 0.035 * w * Math.sin(s * 10 + 0.7);
        x = (x + 0.035 * g) * pl - 0.035 * g; z *= pl;
      }
      pos.set([x, y, z], (i * NV + j) * 3);
    }
  }
  for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV - 1; j++) { const a = i * NV + j, b = a + 1, c = a + NV, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  normalesSuaves(geo);
  const grupo = new THREE.Group();
  grupo.name = largo ? "velo" : "pano";
  grupo.add(new THREE.Mesh(geo, mtl));
  // borde enrollado alrededor de la cara (da grosor a la tela)
  const borde = [];
  for (let q = 0; q <= 40; q++) {
    const s = q / 40 * 2 - 1, i2 = Math.round((1 - Math.abs(s)) * (NU - 1) * U_CAP * 0.999), j2 = s < 0 ? 0 : NV - 1;
    const iE = Math.max(0, Math.min(NU - 1, Math.round(mez(U_CAP * (NU - 1), 0, 1 - Math.abs(s)))));
    void i2;
    borde.push([pos[(iE * NV + j2) * 3], pos[(iE * NV + j2) * 3 + 1], pos[(iE * NV + j2) * 3 + 2]]);
  }
  // borde limpio: la orilla de la abertura (columnas s = ±1), sin la coronilla (donde se juntan)
  const orilla = [];
  for (let i = NU - 1; i >= 3; i--) orilla.push([pos[(i * NV) * 3], pos[(i * NV) * 3 + 1], pos[(i * NV) * 3 + 2]]);
  for (let i = 3; i < NU; i++) orilla.push([pos[(i * NV + NV - 1) * 3], pos[(i * NV + NV - 1) * 3 + 1], pos[(i * NV + NV - 1) * 3 + 2]]);
  void borde;
  if (orilla.length > 6) grupo.add(new THREE.Mesh(tuboV(orilla, 0.0075 * g, 90, 8), mtl));
  return grupo;
}
// Cordón que sujeta el paño en la frente.
function cordon(E, g, hex) {
  const [cx, cy] = E.c, [rx, ry, rz] = E.r, y = cy + ry * 0.45, k = 1.17;
  const pts = [];
  for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU; pts.push([cx + rx * k * Math.cos(a) * 0.93, y + 0.006 * Math.sin(a * 2), rz * k * Math.sin(a) * 0.93]); }
  const m = new THREE.Mesh(tuboV(pts, 0.011 * g, 64, 8, true), tela(mat(hex), null, 0.7));
  m.name = "cordon";
  return m;
}
// Corona sencilla: aro con puntas redondeadas (sin piedras ni joyas).
function corona(E, g, hex, sobreVelo) {
  const [cx, cy] = E.c, [rx, ry, rz] = E.r, k = sobreVelo ? 1.2 : 1.04, y0 = cy + ry * 0.55;
  const oro = new THREE.MeshPhysicalMaterial({ color: col(hex), metalness: 0.55, roughness: 0.38, clearcoat: 0.3 });
  const grupo = new THREE.Group();
  grupo.name = "corona";
  const N = 7, alto = 0.05 * g, puntas = 0.045 * g, seg = 70, pos = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * TAU, fr = Math.pow(Math.abs(Math.cos(a * N / 2)), 6);
    const x = cx + rx * k * Math.cos(a), z = rz * k * Math.sin(a);
    pos.push(x, y0, z, x * 1.0 + (x - cx) * 0.06, y0 + alto + puntas * fr, z * 1.06);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const aro = new THREE.Mesh(geo, oro.clone());
  aro.material.side = THREE.DoubleSide;
  grupo.add(aro);
  // borde inferior redondeado
  const pts = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * TAU; pts.push([cx + rx * k * Math.cos(a), y0, rz * k * Math.sin(a)]); }
  grupo.add(new THREE.Mesh(tuboV(pts, 0.008 * g, 80, 8, true), oro));
  // bolitas en las puntas (de metal, no piedras)
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.009 * g, 10, 8), oro);
    b.position.set(cx + rx * k * Math.cos(a) * 1.06, y0 + alto + puntas, rz * k * Math.sin(a) * 1.06);
    grupo.add(b);
  }
  return grupo;
}

// ── Barba (rasgos.barba): concha de pelo en la mandíbula y bigote, en el pivote de la cabeza ─────────────
// Gris en las personas mayores (no blanco puro). La boca queda libre entre el bigote y la barba.
export function barbaDe(av, cab, tronco, M, H, L1, L2, PIE, hex) {
  const g = M.g, ctx = { av, cab, tronco, M, H, L1, L2, PIE };
  const P = perfilCuerpo(ctx), E = elipsoideCabeza(ctx, P);
  const [cx, cy] = E.c, [rx, ry, rz] = E.r;
  // boca en el marco de la cabeza (medida del visema; si no hay, a un cuarto de la cabeza sobre el mentón)
  const boca = P.boca ? [P.boca[3] - cab.position.x, P.boca[1] - (H + cab.position.y)] : [cx + rx * 0.86, cy - ry * 0.55];
  const pelo = new THREE.MeshPhysicalMaterial({ color: col(hex), roughness: 0.9, sheen: 0.8, sheenRoughness: 0.5, sheenColor: col(hex).lerp(new THREE.Color(1, 1, 1), 0.4), side: THREE.DoubleSide, vertexColors: true });
  const grupo = new THREE.Group();
  grupo.name = "barba";
  const NU = 14, NV = 26, pos = new Float32Array(NU * NV * 3), idx = [];
  for (let i = 0; i < NU; i++) {
    const u = i / (NU - 1);
    for (let j = 0; j < NV; j++) {
      const s = (j / (NV - 1)) * 2 - 1, az = s * 1.75;                 // 0 = adelante
      // de bajo el labio de abajo (al frente) y de la patilla (a los lados) hasta bajo el mentón; la boca queda libre
      const a = Math.pow(Math.abs(s), 1.3);
      const yArriba = boca[1] - mez(0.022, -0.045, a) * g, yAbajo = boca[1] - mez(0.1, 0.045, a) * g, y0 = mez(yArriba, yAbajo, u);
      // sección de la cara a esa altura: frente en la boca, ancho de la cabeza que se angosta hacia el mentón
      const fr = boca[0] - cx + 0.012 * g, an = rz * mez(1.02, 0.55, lim((boca[1] - y0) / (0.1 * g))) + 0.01 * g;
      const k = 1 + 0.08 * Math.sin(PI * u);
      let x = cx + fr * k * Math.cos(az), y = y0, z = an * k * Math.sin(az);
      // la punta de la barba cae un poco bajo el mentón, más al frente
      const frente = Math.cos(az * 0.9) ** 2;
      y -= 0.025 * g * u * u * frente; x += 0.008 * g * u * frente;
      pos.set([x, y, z], (i * NV + j) * 3);
    }
  }
  for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV - 1; j++) { const a = i * NV + j, b = a + 1, c = a + NV, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  normalesSuaves(geo);
  // mechones: relieve y color por vértice (más oscuro hacia adentro y en vetas)
  const nor = geo.attributes.normal, cc = new Float32Array(NU * NV * 3), R = rng(17);
  for (let i = 0; i < NU * NV; i++) {
    const veta = 0.5 + 0.5 * Math.sin(i * 2.7 + (i % NV) * 1.3), dd = (0.004 + 0.004 * veta) * g;
    pos[i * 3] += nor.getX(i) * dd; pos[i * 3 + 1] += nor.getY(i) * dd; pos[i * 3 + 2] += nor.getZ(i) * dd;
    const k = 0.78 + 0.3 * veta * (0.8 + 0.4 * R());
    cc.set([k, k, k * 0.98], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cc, 3));
  normalesSuaves(geo);
  grupo.add(new THREE.Mesh(geo, pelo));
  // bigote: sobre el labio de arriba, caído a los lados
  const yb = boca[1] + 0.014 * g, xb = boca[0] + 0.004 * g;
  const bigote = [];
  for (let k = 0; k <= 10; k++) { const s = k / 10 * 2 - 1, az = s * 0.5; bigote.push([cx + (xb - cx) * Math.cos(az), yb - 0.02 * g * s * s, (xb - cx) * 0.75 * Math.sin(az)]); }
  const bg = tuboV(bigote, (u) => 0.0055 * g * (0.5 + 0.5 * Math.sin(PI * u)), 24, 8);
  bg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(bg.attributes.position.count * 3).fill(0.85), 3));
  grupo.add(new THREE.Mesh(bg, pelo));
  return grupo;
}

// ── Jinetes: quien «monta» (relación del grafo) va sentado en el burro, el caballo, el camello o la barca ─────
// Sentados de lado en los animales (mirando a la cámara, las piernas cuelgan por el flanco) y mirando adelante en la barca.
// [x, alto del lomo] en el marco de los pies del animal (m).
const SILLA = { burro: [-0.06, 1.17], caballo: [-0.12, 1.49], camello: [-0.44, 1.8], elefante: [0.1, 2.72], llama: [-0.08, 1.33], vaca: [-0.1, 1.3] };
const BANCOS = [1.05, -1.12, 0.0];
/** El actor con sus jinetes encima (o null si nadie lo monta). ACTORES se pasa para armar a las personas. */
export function conJinetes(id, a, e, ACTORES) {
  if (!SILLA[id] && id !== "canoa") return null;
  const f = fichaDe(e);
  if (!f.id) return null;
  const g = f.grafo || {}, lista = g.actores || [], rel = g.relaciones || [];
  const jinetes = [];
  for (const r of rel) {
    if (r.tipo !== "monta" || r.a !== f.id) continue;
    const x = lista.find((y) => y.id === r.de);
    if (!x || (x.tipo !== "persona" && x.tipo !== "nino")) continue;
    for (let k = 0; k < Math.min(id === "canoa" ? 3 : 1, x.cantidad || 1); k++) jinetes.push({ x, k });
  }
  if (!jinetes.length) return null;
  let raiz = a.grupo.children[0];
  if (raiz && Math.abs(raiz.scale.x - 1) > 1e-3 && raiz.children[0]) raiz = raiz.children[0];   // actor escalado (escalar() de animales-3d.js)
  const d = (e && e.datos && e.datos.escena) || {};
  // la raíz del animal sube y baja con el paso: los jinetes van con ella, medidos desde el suelo en reposo
  a.animar("esperar", 0);
  const raizReposo = raiz.position.y;
  const sentados = [];
  jinetes.slice(0, id === "canoa" ? 3 : 2).forEach(({ x, k }, n) => {
    const eJ = { ...e, datos: { ...(e.datos || {}), escena: { ...d, actor: x.tipo, color: null, color2: null,
      apariencia: { id: `jinete${n}-${x.id}`, gid: x.id, rasgos: x.rasgos || {}, nombre: x.nombre || "" } } } };
    const p = ACTORES[x.tipo === "nino" ? "nino" : "persona"](mat("#8a7a66"), mat("#6a5e50"), eJ);
    if (!p || !p.actuar) return;
    const gm = p.alto / (x.tipo === "nino" ? 1.25 : 1.7), sostiene = new THREE.Group();
    sostiene.add(p.grupo);
    raiz.add(sostiene);
    let asiento, yLomo, xs;
    if (id === "canoa") { asiento = 0.24; yLomo = 0.36; xs = BANCOS[n % BANCOS.length]; }
    else { asiento = 0.5; [xs, yLomo] = SILLA[id]; xs += n * -0.42; sostiene.rotation.y = -PI / 2; }
    // la cadera del jinete (asiento + 0,09 g sobre sus pies) va a la altura del lomo o del banco
    p.grupo.position.y = yLomo - (asiento + 0.09 * gm) + 1.2;
    sostiene.position.set(xs, -1.2 - raizReposo, id === "canoa" ? 0 : -0.04);
    sentados.push({ p, asiento, sem: 3 + n * 7, habla: x.gesto === "habla", ora: x.gesto === "ora" });
  });
  if (!sentados.length) return null;
  const animar0 = a.animar;
  const animar = (accion, t, avance) => {
    animar0(accion, t, avance);
    for (const s of sentados) s.p.actuar({ accion: s.habla ? "hablar" : s.ora ? "pensar" : "escuchar", postura: "sentado", asiento: s.asiento, t, tg: t, semilla: s.sem, emocion: "amable", entra: 1, voz: s.habla ? 0.5 : 0 });
  };
  animar("esperar", 0);
  return { ...a, animar, alto: Math.max(a.alto, (id === "canoa" ? 0.4 : SILLA[id][1]) + 1.0), jinetes: sentados.length };
}

/** ¿La escena es de tiempos antiguos? (alguien del grafo va de túnica, o el plan entero) */
export function epocaAntigua(e) {
  const d = (e && e.datos && e.datos.escena) || {};
  return ((d.grafo || {}).actores || []).some((a) => ANTIGUAS.has((a.rasgos || {}).ropa)) || ANTIGUAS.has(plan.ropa) || ANTIGUAS.has(plan.vestuario);
}

// Las dos caídas del manto por delante: pasan por encima del hombro (entre el cuello y el brazo) y caen pegadas al pecho,
// angostas, con pliegues, hasta el arranque del muslo (más abajo las rodillas las atravesarían al caminar). Van en el
// tronco: se mueven con él. Las manos y los antebrazos quedan por delante.
function estola(P, M, material) {
  const g = M.g, NU = 22, NV = 7, grupo = new THREE.Group();
  grupo.name = "estola";
  for (const l of [1, -1]) {
    const pos = new Float32Array(NU * NV * 3), idx = [];
    for (let i = 0; i < NU; i++) {
      const u = i / (NU - 1), yT = mez(M.hombroY + 0.07 * g, -0.06 * g, u);
      const tr = P.tronco(Math.max(Math.min(yT, M.hombroY), M.cinturaY * 0.4)), sobre = 1 - suave(u / 0.14);
      const ancho = mez(0.075, 0.1, suave(u / 0.5)) * g, centro = l * mez(0.085, 0.095, u) * g;
      for (let j = 0; j < NV; j++) {
        const v = j / (NV - 1), z = centro + (v - 0.5) * ancho * l;
        const k = Math.sqrt(Math.max(0.05, 1 - (z / (tr[2] + 0.012 * g)) ** 2));
        // pegada al pecho (1,4 cm), se abomba un poco en el centro de la caída y abajo se separa del cuerpo
        let x = tr[0] + tr[1] * k + (0.014 + 0.01 * Math.sin(v * PI) + 0.03 * suave((u - 0.6) / 0.4)) * g;
        x = mez(x, tr[0] - 0.03 * g, sobre);                     // arriba pasa por encima del hombro hacia la espalda
        const pliegue = 0.006 * g * Math.sin(v * PI * 3 + u * 2) * suave((u - 0.15) / 0.5);
        pos.set([x + pliegue, yT + 0.015 * g * sobre * Math.sin(v * PI), z], (i * NV + j) * 3);
      }
    }
    for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV - 1; j++) { const a = i * NV + j, b = a + 1, c = a + NV, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const cc = new Float32Array(NU * NV * 3);
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const kk = 0.92 + 0.08 * Math.sin((j / (NV - 1)) * PI) - (i === NU - 1 ? 0.12 : 0); cc.set([kk, kk, kk], (i * NV + j) * 3); }
    geo.setAttribute("color", new THREE.BufferAttribute(cc, 3));
    geo.setIndex(idx);
    normalesSuaves(geo);
    grupo.add(new THREE.Mesh(geo, material));
  }
  return grupo;
}
