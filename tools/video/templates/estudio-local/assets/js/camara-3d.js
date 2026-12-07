/* Cámara por texto (conductor): convierte la pista que arma backlot/local/camara_texto.py en la posición de la
 * cámara three.js para cualquier instante. Es una función pura de t: nada pasa de un cuadro al otro, y el temblor de
 * la «cámara en mano» sale de ruido con semilla en función de t. Sin Date, sin performance.now(), sin Math.random.
 *
 *   const mover = camaraPorTexto(pista, { camara, objetivos, escena, base, limites, suelo, duracion, fovBase });
 *   const info = mover(tLocal);   // pone la cámara; info = { distancia, foco: {distancia, apertura}, fov, segmento }
 *
 * objetivos(objetivo, t) → { pos: [x, y, z] | Vector3, tam, ancho?, frente: [x, z] } | null
 *   La escena dice dónde está, en el instante t, lo que la pista nombra: { tipo: "protagonista" | "actor" | "objeto" |
 *   "parte" | "lugar" | "horizonte", id, parte: "cara" | "manos" | "pies" | "ruedas" | "alas" | "cuerpo", palabra }.
 *   Con «parte» en un objetivo de otro tipo (actor, protagonista) se pide esa parte de ese sujeto: el conductor pide
 *   {…, parte: "cara"} para centrar un plano medio o un primer plano en la cara. Debe ser PURA: no puede mover al
 *   actor para contestar (el conductor pregunta también por otros instantes, p. ej. el comienzo del segmento).
 *   tam = tamaño del sujeto (alto de la persona, largo útil del carro): los planos se miden con él (un primer plano
 *   muestra 0,42 × tam de alto). frente = hacia dónde mira el sujeto en el piso. null = no lo conoce: se usa el
 *   protagonista (y para «lugar», el horizonte).
 * base: { plano, azimut, elevacion } de la cámara con nombre de la escena (BASE_CAMARA): lo que la pista no dice.
 * limites: { min: [x, y, z], max: [x, y, z] } (un cuarto de cine): la cámara no sale de esa caja.
 * suelo: número o (x, z) → y: la cámara no baja de ahí.
 * duracion: segundos que valen las fracciones de la pista (la escena, o el tramo del video para alcance «video»).
 */
import * as THREE from "three";

export const PLANOS = { gran_general: 9.0, general: 4.2, conjunto: 1.9, americano: 1.15, medio: 0.78, primer_plano: 0.42, primerisimo: 0.27, detalle: 0.16 };
// Las cámaras con nombre de escenas/ (acciones-3d.js) y de cine (cine-3d.js), dichas en el idioma de la pista.
export const BASE_CAMARA = {
  lateral: { plano: "conjunto", azimut: -90, elevacion: 8 },
  frente: { plano: "conjunto", azimut: 0, elevacion: 8 },
  persecucion: { plano: "conjunto", azimut: 165, elevacion: 20 },
  cenital: { plano: "general", azimut: -90, elevacion: 80 },
  general: { plano: "general", azimut: -70, elevacion: 18 },
  orbita: { plano: "conjunto", azimut: -60, elevacion: 14 },
  medio: { plano: "medio", azimut: -25, elevacion: 3 },
  primer_plano: { plano: "primer_plano", azimut: -20, elevacion: 1 },
  sobre_hombro: { plano: "medio", azimut: -35, elevacion: 4 },
  dos_personajes: { plano: "conjunto", azimut: -10, elevacion: 6 },
};
const D2R = Math.PI / 180;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mez = (a, b, k) => a + (b - a) * k;
const envolver = (g) => ((((g + 180) % 360) + 360) % 360) - 180;
const CURVAS = {
  suave: (x) => x * x * x * (x * (x * 6 - 15) + 10),
  lineal: (x) => x,
  brusca: (x) => 1 - Math.pow(1 - x, 3),
};

// Ruido de valor 1D con semilla: suave, acotado en [-1, 1], el mismo para el mismo (t, semilla).
function hash(i, s) {
  let h = Math.imul((i | 0) ^ Math.imul(s | 0, 0x27d4eb2d), 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}
function ruido(t, s) {
  const i = Math.floor(t), f = t - i, u = f * f * f * (f * (f * 6 - 15) + 10);
  return mez(hash(i, s), hash(i + 1, s), u);
}
const temblor = (t, s) => ruido(t * 0.9, s) * 0.7 + ruido(t * 2.3, s + 101) * 0.3;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
const aV = (p) => (p ? (p.isVector3 ? p.clone() : V(p[0], p[1], p[2])) : null);

// Tiempo de la pista en el video: alcance «escena» = la escena; «video» = desde la primera a la última escena que la llevan.
export function relojPista(plan, e) {
  const p = e && e.datos && e.datos.pista_camara;
  if (!p || !p.segmentos || !p.segmentos.length) return null;
  if (p.alcance !== "video") return { inicio: e.inicio, dur: e.dur };
  // Sólo cuentan las escenas que la llevan: si otra escena en medio trae su propia cámara, la pista del video no corre
  // durante ella (si no, «luego sube» ocurriría en una escena que no la usa y nunca se vería). inicio es por escena,
  // de modo que tPista = t del video − inicio siga contando sin saltos de una escena de la pista a la siguiente.
  const mismas = plan.escenas.filter((x) => x.datos && x.datos.pista_camara && x.datos.pista_camara.id === p.id);
  const antes = mismas.filter((x) => x.inicio < e.inicio).reduce((a, x) => a + x.dur, 0);
  return { inicio: e.inicio - antes, dur: mismas.reduce((a, x) => a + x.dur, 0) };
}
// Escena animada: visuales-3d.js mueve el tramo (escenas seguidas con la misma tupla) con t desde su primera escena.
// Misma clave que claveDe() de visuales-3d.js para tres «escena».
const claveEscena = (e) => { const d = (e.datos && e.datos.escena) || {}; return `${e.tres}:${d.actor}|${d.accion}|${d.lugar}|${d.momento}|${d.camara}`; };
export function inicioTramo(plan, e) {
  let i = plan.escenas.indexOf(e);
  if (i < 0) return e.inicio || 0;
  const k = claveEscena(e);
  while (i > 0 && claveEscena(plan.escenas[i - 1]) === k) i--;
  return plan.escenas[i].inicio;
}

export function camaraPorTexto(pista, opciones) {
  if (!pista || !pista.segmentos || !pista.segmentos.length) return null;
  const { camara, objetivos } = opciones;
  const base = { plano: "conjunto", azimut: -90, elevacion: 8, ...(opciones.base || {}) };
  const fovBase = opciones.fovBase || camara.fov;
  const dur = Math.max(0.1, opciones.duracion || 6);
  const semilla = (pista.semilla | 0) + 17;
  const suelo = opciones.suelo;
  const caja = opciones.limites ? { min: aV(opciones.limites.min), max: aV(opciones.limites.max) } : null;

  // Segmentos con sus instantes en segundos (ordenados y dentro de la duración).
  const segs = pista.segmentos.map((s) => ({ ...s, t0: s.inicio.f * dur + s.inicio.s, t1: s.fin.f * dur + s.fin.s }));
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k];
    s.t0 = lim(s.t0, k ? segs[k - 1].t0 : 0, dur);
    s.t1 = lim(s.t1, s.t0, dur);
    let c = k;                       // primera de la cadena sin cortes: su instante fija hacia dónde es «el frente»
    while (c > 0 && segs[c].entrada === "continua") c--;
    s.cadena = c;
  }
  const elegir = (t) => { let k = 0; for (let j = 0; j < segs.length; j++) if (segs[j].t0 <= t + 1e-9) k = j; return k; };
  const progreso = (s, t) => {
    const largo = s.t1 - s.t0;
    if (largo <= 1e-6) return t >= s.t0 ? 1 : 0;
    const tramo = s.velocidad === "rapida" ? Math.min(largo, Math.max(0.6, 0.35 * largo)) : largo;
    return (CURVAS[s.curva] || CURVAS.suave)(lim((t - s.t0) / tramo));
  };

  const PROTA = { tipo: "protagonista", id: null, parte: null, palabra: "" };
  const soloMirada = (o) => o && (o.tipo === "lugar" || o.tipo === "horizonte");
  function resolver(o, t) {
    let r = o && o.tipo !== "horizonte" ? objetivos(o, t) : null;
    if (!r && o && o.tipo === "parte") r = objetivos({ ...PROTA, parte: o.parte }, t);
    if (!r && !soloMirada(o)) r = objetivos(PROTA, t);
    if (!r) return null;
    return { pos: aV(r.pos), tam: r.tam || 1.7, ancho: r.ancho || 0, frente: r.frente ? V(r.frente[0], 0, r.frente[1]).normalize() : V(1, 0, 0) };
  }
  // El ancla (respecto de qué se coloca la cámara) es el objetivo, o el protagonista si el objetivo solo se mira.
  // En planos cerrados de un sujeto entero (plano medio, primer plano) el ancla sube hacia su cara, como lo haría un
  // camarógrafo: se pide el mismo objetivo con parte «cara» (la escena puede devolver null si no tiene cara).
  const ancla = (o, t, k = 9) => {
    const ob = soloMirada(o) ? PROTA : o;
    const A = resolver(ob, t) || { pos: V(), tam: 1.7, ancho: 0, frente: V(1, 0, 0) };
    if (ob.tipo !== "parte" && k < PLANOS.americano) {
      const r = objetivos({ ...ob, parte: "cara" }, t);
      if (r && r.pos) A.pos.lerp(aV(r.pos), lim((PLANOS.americano - k) / (PLANOS.americano - PLANOS.primer_plano)));
    }
    return A;
  };

  const altoVisible = (enc) => (PLANOS[enc.plano || base.plano] || PLANOS.conjunto) * (enc.dist ?? 1);
  // Encuadre de un segmento en el progreso u (sin la mirada todavía).
  function encuadreEn(s, u) {
    const de = s.de, a = s.a;
    const azD = de.azimut ?? base.azimut, azA = a.azimut ?? base.azimut;
    const elD = de.elevacion ?? base.elevacion, elA = a.elevacion ?? base.elevacion;
    const hD = altoVisible(de), hA = altoVisible(a);
    return {
      k: Math.exp(mez(Math.log(hD), Math.log(hA), u)),           // alto visible / tam
      az: azD + envolver(azA - azD) * u + mez(de.giro || 0, a.giro || 0, u),
      el: mez(elD, elA, u) + mez(de.alza || 0, a.alza || 0, u),
      fovL: mez(de.fov ?? fovBase, a.fov ?? fovBase, u),
      zoom: Math.exp(mez(Math.log(de.zoom || 1), Math.log(a.zoom || 1), u)),
      paneo: mez(de.paneo || 0, a.paneo || 0, u), inclina: mez(de.inclina || 0, a.inclina || 0, u),
      lateral: mez(de.lateral || 0, a.lateral || 0, u), holandes: mez(de.holandes || 0, a.holandes || 0, u),
    };
  }
  const distancia = (alto, fov) => alto / (2 * Math.tan((fov * D2R) / 2));
  const dentroCaja = (p) => p.x >= caja.min.x && p.x <= caja.max.x && p.y >= caja.min.y && p.y <= caja.max.y && p.z >= caja.min.z && p.z <= caja.max.z;
  const alturaSuelo = (x, z) => (typeof suelo === "function" ? suelo(x, z) : suelo);

  // Cámara completa del segmento s en el instante t (tO = instante del que salen los objetivos).
  function pose(s, t, tO, u) {
    const E = encuadreEn(s, u);
    const o0 = s.objetivo, o1 = s.objetivo_fin || s.objetivo;
    const A0 = ancla(o0, tO, E.k), A1 = o1 === o0 ? A0 : ancla(o1, tO, E.k);
    const pos = A0.pos.clone().lerp(A1.pos, u), tam = mez(A0.tam, A1.tam, u), ancho = mez(A0.ancho, A1.ancho, u);
    // zoom óptico: la cámara no se mueve (se queda donde estaba al empezar el segmento); solo el lente sigue al sujeto
    const zoomOptico = s.movimiento && s.movimiento.tipo === "zoom";
    const sitio = zoomOptico ? ancla(o0, s.t0, encuadreEn(s, 0).k).pos : pos;
    // frente: el del instante (seguir) o el del comienzo de la cadena sin cortes
    const ref = s.seguir ? A0 : ancla(segs[s.cadena].objetivo, segs[s.cadena].t0);
    const fr = ref.frente.clone();
    // distancia: el plano pide un alto visible; el lente decide a cuánto queda la cámara
    const tanAsp = (camara.aspect || 1);
    let d = distancia(E.k * tam, E.fovL);
    if (E.k >= PLANOS.conjunto && ancho > 0) d = Math.max(d, distancia((E.k / PLANOS.conjunto) * ancho * 1.15 / tanAsp, E.fovL));
    let fovR = 2 * Math.atan(Math.tan((E.fovL * D2R) / 2) * E.zoom) / D2R;
    if (zoomOptico) {
      // zoom óptico: la cámara se queda a la distancia del comienzo y el lente cambia para el plano pedido
      const E0 = encuadreEn(s, 0);
      const d0 = distancia(E0.k * tam, E0.fovL);
      fovR = 2 * Math.atan((E.k * tam) / (2 * d0) * E.zoom) / D2R;
      d = d0;
    }
    const el = lim(E.el, -60, 86) * D2R, az = E.az * D2R;
    const o = fr.clone().applyAxisAngle(V(0, 1, 0), az);           // dirección horizontal del sujeto a la cámara
    const C = sitio.clone().addScaledVector(o, Math.cos(el) * d).add(V(0, Math.sin(el) * d, 0));
    // a dónde mira: el punto del objetivo, o el horizonte / el lugar
    const mira = (ob, A) => {
      if (ob && ob.tipo === "horizonte") return null;
      if (ob && ob.tipo === "lugar") { const r = resolver(ob, tO); return r ? r.pos : null; }
      return A.pos;
    };
    let M0 = mira(o0, A0), M1 = o1 === o0 ? M0 : mira(o1, A1);
    const horizonte = (desde) => {
      const h = pos.clone().sub(desde).setY(0);
      if (h.lengthSq() < 1e-6) h.copy(fr);
      h.normalize();
      return desde.clone().addScaledVector(h, 60).add(V(0, 60 * Math.tan(4 * D2R), 0));
    };
    if (!M0) M0 = horizonte(C);
    if (!M1) M1 = horizonte(C);
    // la mirada pasa de un objetivo al otro girando (dirección esférica), no deslizando un punto: así un objetivo
    // cercano y otro lejano (la persona y las montañas) se reparten el giro de forma pareja
    const d0 = M0.clone().sub(C), d1 = M1.clone().sub(C), L0 = d0.length() || 1, L1 = d1.length() || 1;
    let M;
    if (o1 === o0 || u <= 0) M = M0.clone();
    else if (u >= 1 && !(soloMirada(o1) && !soloMirada(o0))) M = M1.clone();
    else {
      _q0.setFromUnitVectors(V(0, 0, -1), d0.clone().normalize()); _q1.setFromUnitVectors(V(0, 0, -1), d1.clone().normalize());
      // Del sujeto al paisaje («sube para mostrar las montañas»): la mirada gira hacia el paisaje sólo hasta dejar al
      // sujeto en el borde de abajo del cuadro, como una grúa de revelación; si girara del todo, el sujeto saldría.
      let uM = u;
      if (soloMirada(o1) && !soloMirada(o0)) {
        const ang = d0.angleTo(d1) / D2R, deja = fovR * 0.36;
        if (ang > deja) uM = u * (deja / ang);
      }
      const dir = V(0, 0, -1).applyQuaternion(_q0.slerp(_q1, uM));
      M = C.clone().addScaledVector(dir, mez(L0, L1, u));
    }
    const enfoca = (ob, Mx, A) => (ob.tipo === "horizonte" || ob.tipo === "lugar") ? Mx : A.pos;
    const foco = o1 === o0 ? enfoca(o0, M0, A0).clone() : enfoca(o0, M0, A0).clone().lerp(enfoca(o1, M1, A1), u);
    // travelling: cámara y mirada se corren juntas hacia la derecha de la cámara
    if (E.lateral) {
      const ancho2 = 2 * d * Math.tan((fovR * D2R) / 2) * tanAsp;
      const der = V().subVectors(M, C).setY(0).normalize().cross(V(0, 1, 0)).normalize();
      C.addScaledVector(der, E.lateral * ancho2); M.addScaledVector(der, E.lateral * ancho2);
    }
    return { C, M, E, fovR, d, foco, ancla: pos, k: E.k };
  }

  // Corrige la posición: sobre el suelo y dentro de la caja del cuarto (se acerca al sujeto por la misma línea).
  function contener(C, ancla) {
    if (caja && dentroCaja(ancla) && !dentroCaja(C)) {
      let lo = 0, hi = 1;
      const P = V();
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; P.copy(ancla).lerp(C, m); if (dentroCaja(P)) lo = m; else hi = m; }
      const fuera = C.clone();
      C.copy(ancla).lerp(fuera, lo * 0.98);
    }
    if (suelo != null) { const y0 = alturaSuelo(C.x, C.z); if (Number.isFinite(y0)) C.y = Math.max(C.y, y0 + 0.25); }
    return C;
  }

    return function mover(tLocal) {
    const t = Math.max(0, tLocal);
    const k = elegir(t), s = segs[k];
    const fijo = s.movimiento && s.movimiento.tipo === "fijo";
    const u = fijo ? 0 : progreso(s, t);
    const P = pose(s, fijo ? s.t0 : t, fijo ? s.t0 : t, u);
    const C = contener(P.C, P.ancla);
    // cámara en mano: un poco de posición y de giro, siempre los mismos para el mismo t
    const mano = s.mano || 0;
    if (mano > 0) {
      const a = mano * (0.012 * P.d + 0.012);
      C.add(V(temblor(t, semilla) * a, temblor(t, semilla + 7) * a * 0.8, temblor(t, semilla + 13) * a));
    }
    camara.position.copy(C);
    camara.up.set(0, 1, 0);
    camara.lookAt(P.M);                                              // horizonte nivelado
    if (P.E.paneo) camara.rotateOnWorldAxis(V(0, 1, 0), P.E.paneo * D2R);
    if (P.E.inclina) camara.rotateX(P.E.inclina * D2R);
    if (mano > 0) { camara.rotateOnWorldAxis(V(0, 1, 0), temblor(t, semilla + 29) * mano * 0.9 * D2R); camara.rotateX(temblor(t, semilla + 31) * mano * 0.7 * D2R); }
    if (P.E.holandes) camara.rotateZ(P.E.holandes * D2R);           // solo si la pista pide el plano holandés
    if (Math.abs(camara.fov - P.fovR) > 1e-6) { camara.fov = P.fovR; camara.updateProjectionMatrix(); }
    camara.updateMatrixWorld();
    const dist = C.distanceTo(P.foco);
    // apertura de la profundidad de campo: nada en los planos abiertos, más cuanto más cerrado y más largo el lente
    const apertura = lim(0.62 - 0.32 * Math.log2(P.k / 0.3) + (P.fovR < 25 ? 0.15 : 0), 0, 0.8);
    const info = { distancia: dist, foco: apertura > 0.02 ? { distancia: dist, apertura } : null, fov: P.fovR, segmento: k };
    if (opciones.escena && opciones.escena.userData && opciones.escena.userData.post && opciones.ponerFoco) opciones.escena.userData.post.foco = info.foco;
    return info;
  };
}

// Conductor por escena del video (cacheado por objeto de escena: se arma una vez y sigue siendo función pura de t).
// opciones puede ser una función (reloj) => opciones, para armar los objetivos con el desfase de tiempo de la escena.
// Devuelve { mover(tPista), reloj: { inicio, dur } } o null si la escena no trae pista: tPista = t del video − reloj.inicio.
const _cache = new WeakMap();
export function conductorDe(plan, e, opciones) {
  const p = e && e.datos && e.datos.pista_camara;
  if (!p || !p.segmentos || !p.segmentos.length) return null;
  if (_cache.has(e)) return _cache.get(e);
  const reloj = relojPista(plan, e);
  const op = typeof opciones === "function" ? opciones(reloj) : opciones;
  const f = camaraPorTexto(p, { ...op, duracion: reloj.dur });
  const c = f ? { mover: f, reloj } : null;
  _cache.set(e, c);
  return c;
}
