/* Avatares realistas para los actores «persona» y «nino»: Microsoft Rocketbox (licencia MIT, ver
 * assets/modelos/avatares/LICENCIAS.txt). Mallas con esqueleto Biped de 3ds Max (80 huesos, con dedos, ojos y
 * mandíbula) y formas de cara (visemas y gestos) que mueve el MISMO sistema de gestos de actores-3d.js.
 *
 * Cómo se usa (lo hace actores-3d.js → bipedo):
 *   const av = crearAvatar(e, "persona");      // null si el plan no lo pide o si falta algún archivo
 *   av.grupo                                   // va dentro del grupo del actor (mira a +x, pies en y = -1.2)
 *   av.medidas                                 // largos reales del avatar: con ellos se arma el esqueleto guía
 *   av.seguir(guia, extra)                     // copia la pose del esqueleto guía (pivotes de bipedo) a los huesos
 *   av.cara(estado)                            // boca (visemas), sonrisa, cejas, párpados y mirada
 *
 * El esqueleto guía es el de siempre (cadera, rodilla, tobillo, tronco, cabeza, hombro, codo), sin mallas: de él sale
 * una rotación por articulación en el marco del actor, y aquí se lleva a los huesos del avatar (la clavícula cuelga
 * del cuello y los muslos de la columna, como en Biped). Todo sale de t: no hay AnimationMixer ni nada que acumule.
 *
 * Archivos por avatar (assets/modelos/avatares/<clave>/): modelo.glb (malla + huesos + formas), cuerpo.jpg, cabeza.jpg,
 * *_n.jpg (normales), *_r.jpg (rugosidad, sale del mapa especular), *_m.png (máscaras para teñir: R ropa o pelo,
 * G pantalón o falda, B piel) y pelo.webp (láminas de pelo y pestañas con alfa). Si falta el modelo o un color,
 * crearAvatar devuelve null y el actor sale armado por código, igual que antes.
 */
import { THREE, plan, col, CALIDAD } from "./nucleo-3d.js";
import { registrar, recurso } from "./recursos-3d.js";
import { clone as clonarConHuesos } from "three/addons/utils/SkeletonUtils.js";
import { fichaDe } from "./vestuario-3d.js";   // circular: sólo se usa al armar

const MIOS = { vista: { avatares: true, avatarAnis: 4, avatarTinte: true }, final: { avatares: true, avatarAnis: 2, avatarTinte: true }, alta: { avatares: true, avatarAnis: 8, avatarTinte: true } }[CALIDAD];
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES);   // lets a test force a variant

const PI = Math.PI;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sat = (x) => lim(x, 0, 1);
const BASE = "assets/modelos/avatares/";

// ── Reparto ────────────────────────────────────────────────────────────────
// alto: de la planta del pie al tope de la cabeza, en metros (el modelo se escala a eso).
export const AVATARES = {
  mujer_formal: { genero: "f", alto: 1.66, pelo: true },     // Female_Adult_02: chompa clara y falda
  hombre_formal: { genero: "m", alto: 1.76, pelo: false },   // Business_Male_06: camisa blanca y pantalón oscuro
  mujer_casual: { genero: "f", alto: 1.63, pelo: true },     // Female_Adult_14: cárdigan y jean
  hombre_casual: { genero: "m", alto: 1.74, pelo: true },    // Male_Adult_08: camisa remangada y jean
  mujer_mayor: { genero: "f", alto: 1.6, pelo: true },       // Business_Female_02
  hombre_mayor: { genero: "m", alto: 1.72, pelo: true },     // Male_Adult_03: saco y canas
  nina: { genero: "f", alto: 1.22, pelo: false, nino: true },   // Female_Child_01
  nino: { genero: "m", alto: 1.26, pelo: false, nino: true },   // Male_Child_01
};
const ARCHIVOS = (clave) => ["modelo.glb", "cuerpo.jpg", "cuerpo_n.jpg", "cuerpo_r.jpg", "cuerpo_m.png", "cabeza.jpg", "cabeza_n.jpg", "cabeza_r.jpg", "cabeza_m.png"]
  .concat(AVATARES[clave].pelo ? ["pelo.webp"] : []).map((f) => `${BASE}${clave}/${f}`);

const sinTildes = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// Género: el del plan; si falta, el del id en español (la misma regla de cine-3d.js).
function generoDe(p) {
  const g = p.genero || (p.apariencia && p.apariencia.genero);
  if (g) return sinTildes(g).startsWith("f") || sinTildes(g).startsWith("mujer") ? "f" : "m";
  const id = sinTildes(p.id).replace(/[^a-zñ]/g, "");
  if (!id) return null;
  if (/(ista|eta|guia|ia)$/.test(id)) return "m";
  return /a$/.test(id) || /^(mama|abuela|nina|senora|chica)/.test(id) ? "f" : "m";
}
// (se prueban al inicio de cada palabra: «colaboradora» no es «oradora»)
const FORMAL = /^(profe|maestr|miss$|docente|tutor|instructor|capacitador|presentador|conductor|anfitrion|locutor|expositor|ponente|orador|vocer|gerent|jef[ea]|director|supervisor|administrador|duen|doctor|medic|enfermer|psicolog|odontolog|dentista|farmaceut|nutricionista|vendedor|asesor|cajer|abogad|ingenier|arquitect|contador|secretari|recepcionista|coach|entrenador|periodista|reporter)/;
const MAYOR = /^(abuel|ancian|jubilad|viejit|tatara|bisabuel)/;
const alguna = (re, texto) => texto.split(/[^a-zñ]+/).some((w) => w && re.test(w));
const FEMENINO = /\b(senora|senorita|mujer|nina|ninita|chica|chiquilla|muchacha|abuela|abuelita|mama|mami|madre|tia|hermana|hija|nieta|una joven|doctora|profesora|maestra|enfermera|vendedora|clienta|alumna|bailarina|corredora|nadadora|turista joven)\b/;
// ¿El pelo pedido es cano? (claro y casi sin color)
function esCano(hex) {
  if (!hex) return false;
  const c = col(hex), mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b);
  return mx > 0.45 && (mx - mn) / mx < 0.16;
}
// Avatar que le toca a un personaje por su actor, género, papel y pelo.
function arquetipo(p) {
  const g = generoDe(p) || "m";
  if (p.actor === "nino" || p.edad === "nino") return g === "f" ? "nina" : "nino";
  const id = sinTildes(`${p.id || ""} ${p.rol || ""}`);
  // la edad que dice el grafo manda (Noé, Samuel, Isaí: «mayor»); si no, el papel o el pelo cano
  if (p.edad === "mayor" || (!p.edad && (alguna(MAYOR, id) || esCano((p.apariencia || {}).pelo)))) return g === "f" ? "mujer_mayor" : "hombre_mayor";
  return `${g === "f" ? "mujer" : "hombre"}_${alguna(FORMAL, id) ? "formal" : "casual"}`;
}
const OTRO = { mujer_formal: "mujer_casual", mujer_casual: "mujer_formal", hombre_formal: "hombre_casual", hombre_casual: "hombre_formal" };

// Reparto del plan (una vez): id de personaje → avatar. Dos personajes distintos no repiten avatar si hay otro del
// mismo género libre. Las escenas animadas («un señor camina por el parque») no traen género: sale del título.
let _reparto = null;
function reparto() {
  if (_reparto) return _reparto;
  const cine = new Map(), usados = new Set(), sueltos = new Set();
  const titulo = sinTildes(`${plan.titulo || ""} ${plan.titulo_corto || ""}`.replace(/<[^>]+>/g, " "));
  for (const e of plan.escenas || []) {
    const d = e.datos || {};
    if (e.tres === "cine") {
      for (const p of (d.cine || {}).personajes || []) {
        if (!p || !p.id || cine.has(p.id)) continue;
        let a = arquetipo(p);
        if (usados.has(a) && OTRO[a] && !usados.has(OTRO[a])) a = OTRO[a];
        usados.add(a); cine.set(p.id, a);
      }
    } else if (e.tres === "escena" && d.escena) {
      // todo el reparto del grafo (protagonista y extras), con su género y su edad: se precargan justo esos avatares
      const lista = ((d.escena.grafo || {}).actores || []).filter((x) => x && (x.tipo === "persona" || x.tipo === "nino"));
      for (const x of lista) sueltos.add(arquetipo({ actor: x.tipo, genero: x.genero || (x.protagonista ? d.escena.genero : null) || (FEMENINO.test(sinTildes(x.nombre || "")) ? "f" : "m"),
        edad: (x.rasgos || {}).edad, id: x.ref || "" }));
      if (!lista.length && (d.escena.actor === "persona" || d.escena.actor === "nino"))
        sueltos.add(arquetipo({ actor: d.escena.actor, genero: d.escena.genero || (FEMENINO.test(titulo) ? "f" : "m"), id: "" }));
    }
  }
  _reparto = { cine, sueltos, titulo };
  return _reparto;
}
function claveDe(e, actor) {
  const d = (e && e.datos && e.datos.escena) || {}, ap = d.apariencia || {}, R = reparto();
  if (ap.id && R.cine.has(ap.id)) return R.cine.get(ap.id);
  // el actor del grafo (protagonista o extra) trae su género y su edad
  const f = fichaDe(e), edad = (f.rasgos || {}).edad;
  const genero = f.genero || (f.extra ? null : ap.genero || d.genero) || (FEMENINO.test(sinTildes(f.nombre || "")) ? "f" : null) || (f.extra ? "m" : FEMENINO.test(R.titulo) ? "f" : "m");
  return arquetipo({ actor, id: f.ref || (f.extra ? "" : ap.id) || "", rol: ap.rol, genero, edad, apariencia: ap });
}
// Pelo según los rasgos: el canoso es gris (no blanco puro); un color dicho manda.
function peloDe(e) {
  const r = (fichaDe(e).rasgos || {});
  if (r.color_pelo) return r.color_pelo;
  if (r.pelo === "canoso" || r.edad === "mayor") return "#a8a49b";
  return null;
}
// Sólo se declaran los avatares que el plan usa. Un personaje de cine en un lugar exterior no trae id: cae en «sueltos».
registrar((pl) => {
  if (!MIOS.avatares || window.__ESTUDIO_SIN_AVATARES) return [];
  const R = reparto(), claves = new Set([...R.cine.values(), ...R.sueltos]);
  for (const e of pl.escenas || []) {
    if (e.tres !== "cine") continue;
    // lugar exterior de cine: lo arma acciones-3d.js con el personaje que habla (sin id) → su arquetipo directo
    for (const p of ((e.datos || {}).cine || {}).personajes || []) claves.add(arquetipo(p));
  }
  return [...claves].filter((c) => AVATARES[c]).flatMap(ARCHIVOS);
});

// ── Texturas ───────────────────────────────────────────────────────────────
const _puestas = new WeakSet();
function tex(ruta, srgb) {
  const t = recurso(ruta);
  if (!t || !t.isTexture) return null;
  if (!_puestas.has(t)) {
    _puestas.add(t);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = MIOS.avatarAnis; t.needsUpdate = true;
  }
  return t;
}
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
// Lee una imagen (o lienzo) como píxeles al tamaño pedido.
function pixeles(img, W, H) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, W, H);
  return { c, x, id: x.getImageData(0, 0, W, H) };
}
// Promedio de color y de brillo de la imagen bajo un canal de la máscara.
function medio(d, m, canal, conAlfa = false) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) {       // 1 de cada 4 píxeles: basta para un promedio
    const w = m ? m[i + canal] : (conAlfa ? d[i + 3] : 255);
    if (w < 128) continue;
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  }
  return n ? { r: r / n, g: g / n, b: b / n, L: lum(r / n, g / n, b / n), n } : null;
}
// Cambia el color de una prenda o del pelo y conserva sus pliegues: color pedido × (brillo del píxel / brillo medio).
function recolorear(d, m, canal, hex, ref, kMax = 1.6, ex = 0.85, kMin = 0.3) {
  if (!hex || !ref) return;
  const s = new THREE.Color().copy(col(hex)).convertLinearToSRGB(), r0 = s.r * 255, g0 = s.g * 255, b0 = s.b * 255;   // col() da lineal
  const Lr = Math.max(18, ref.L);
  for (let i = 0; i < d.length; i += 4) {
    const w = (m ? m[i + canal] : 255) / 255;
    if (w < 0.02) continue;
    // pliegues y sombras: brillo relativo, comprimido para que una prenda oscura no meta ruido
    const k = lim(Math.pow(lum(d[i], d[i + 1], d[i + 2]) / Lr, ex), kMin, kMax);
    d[i] += (Math.min(255, r0 * k) - d[i]) * w; d[i + 1] += (Math.min(255, g0 * k) - d[i + 1]) * w; d[i + 2] += (Math.min(255, b0 * k) - d[i + 2]) * w;
  }
}
// Tono de piel: multiplica por (pedido / piel del avatar) con tope, para que siga siendo la misma cara.
function razonPiel(hex, ref) {
  if (!hex || !ref) return null;
  const s = new THREE.Color().copy(col(hex)).convertLinearToSRGB();
  return [lim((s.r * 255) / ref.r, 0.5, 1.2), lim((s.g * 255) / ref.g, 0.46, 1.2), lim((s.b * 255) / ref.b, 0.42, 1.2)];
}
function entonarPiel(d, m, canal, k) {
  if (!k) return;
  for (let i = 0; i < d.length; i += 4) {
    const w = m[i + canal] / 255;
    if (w < 0.02) continue;
    d[i] *= 1 + (k[0] - 1) * w; d[i + 1] *= 1 + (k[1] - 1) * w; d[i + 2] *= 1 + (k[2] - 1) * w;
  }
}
function lienzoATextura(c, base) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = base.flipY; t.anisotropy = MIOS.avatarAnis;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT;
  return t;
}
// Texturas de color teñidas para una apariencia (se guardan por clave: dos escenas del mismo personaje no repiten).
const _tintes = new Map();
function coloresDe(clave, T, ap, gltf) {
  const pide = MIOS.avatarTinte && (ap.ropa || ap.pantalon || ap.piel || ap.pelo || ap.calzado);
  if (!pide) return { cuerpo: T.cuerpo, cabeza: T.cabeza, pelo: T.pelo };
  const k = [clave, ap.ropa, ap.pantalon, ap.piel, ap.pelo, ap.calzado].join("|");
  if (_tintes.has(k)) return _tintes.get(k);
  const out = { cuerpo: T.cuerpo, cabeza: T.cabeza, pelo: T.pelo };
  try {
    const mc = T.cuerpoM && T.cuerpoM.image, mk = T.cabezaM && T.cabezaM.image;
    // cabeza: piel (B) y pelo pintado (R)
    let kPiel = null, refPelo = null;
    if (mk && (ap.piel || ap.pelo)) {
      const im = T.cabeza.image, W = im.width, H = im.height, a = pixeles(im, W, H), m = pixeles(mk, W, H).id.data, d = a.id.data;
      kPiel = razonPiel(ap.piel, medio(d, m, 2));
      refPelo = medio(d, m, 0);
      entonarPiel(d, m, 2, kPiel);
      if (ap.pelo && refPelo && refPelo.n > 200) recolorear(d, m, 0, ap.pelo, refPelo, 1.35);
      a.x.putImageData(a.id, 0, 0);
      out.cabeza = lienzoATextura(a.c, T.cabeza);
    }
    // cuerpo: ropa (R), pantalón o falda (G) y piel (B)
    if (mc && (ap.ropa || ap.pantalon || kPiel || ap.calzado)) {
      const im = T.cuerpo.image, W = im.width, H = im.height, a = pixeles(im, W, H), m = pixeles(mc, W, H).id.data, d = a.id.data;
      const rR = medio(d, m, 0), rP = medio(d, m, 1);
      entonarPiel(d, m, 2, kPiel);
      // con túnica la tela sale lisa: se aplanan los estampados y logos de la ropa moderna (quedan los pliegues)
      const [ex, k0, k1] = ap.calzado ? [0.3, 0.72, 1.15] : [0.85, 0.3, 1.6];
      if (ap.calzado && ap.ropa) {
        // túnica: toda la ropa (lo que no es piel) se repinta como tela lisa del color de la túnica —también la camisa bajo
        // el saco, la blusa o la sudadera—: sin estampados, botones ni costuras (se aplana el brillo y, abajo, el relieve)
        const W4 = d.length, mt = new Uint8ClampedArray(W4);
        for (let i = 0; i < W4; i += 4) mt[i] = 255 - m[i + 2];
        const rT = medio(d, mt, 0);
        if (rT && rT.n > 200) recolorear(d, mt, 0, ap.ropa, rT, 1.07, 0.12, 0.9);
        // trama de lana o lino: grano fino y fijo (sale de la posición del píxel)
        for (let i = 0, px = 0; i < W4; i += 4, px++) {
          const w = mt[i] / 255;
          if (w < 0.02) continue;
          const x = px % W, y = (px / W) | 0, h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, n = h - Math.floor(h);
          const k = 1 + w * (0.05 * (n - 0.5) + 0.03 * Math.sin(x * 1.7) * Math.sin(y * 1.9));
          d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
        }
        out.mascaraTela = { mt, W, H };
      } else {
        if (ap.ropa && rR && rR.n > 200) recolorear(d, m, 0, ap.ropa, rR, k1, ex, k0);
        if (ap.pantalon && rP && rP.n > 200) recolorear(d, m, 1, ap.pantalon, rP, k1, ex, k0);
      }
      // calzado de cuero (vestuario antiguo): los triángulos de los pies, pintados en la textura (la suela más oscura)
      if (ap.calzado && gltf) {
        const pm = mascaraPies(clave, gltf, W, H, T.cuerpo.flipY);
        if (pm) {
          const ref = medio(d, pm, 0), refS = medio(d, pm, 1);
          if (ref && ref.n > 20) recolorear(d, pm, 0, ap.calzado, ref, 1.4);
          if (refS && refS.n > 20) recolorear(d, pm, 1, ap.suela || ap.calzado, refS, 1.3);
          // tobillos de piel (el pantalón de abajo ya no existe)
          const pielM = medio(d, m, 2), refT = medio(d, pm, 2);
          if (pielM && refT && refT.n > 20) {
            const hexPiel = "#" + [pielM.r, pielM.g, pielM.b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
            recolorear(d, pm, 2, hexPiel, refT, 1.05, 0.2, 0.92);
          }
        }
      }
      a.x.putImageData(a.id, 0, 0);
      out.cuerpo = lienzoATextura(a.c, T.cuerpo);
    }
    // láminas de pelo: lo que marca el canal G de la máscara de la cabeza (las pestañas se quedan como son)
    if (T.pelo && ap.pelo && mk) {
      const im = T.pelo.image, W = im.width, H = im.height, a = pixeles(im, W, H), d = a.id.data, m = pixeles(mk, W, H).id.data;
      recolorear(d, m, 1, ap.pelo, refPelo || medio(d, m, 1), 1.35);
      a.x.putImageData(a.id, 0, 0);
      const t = lienzoATextura(a.c, T.pelo); t.premultiplyAlpha = false;
      out.pelo = t;
    }
  } catch (err) { console.warn(`[avatares] no se pudo teñir «${clave}»: va con sus colores`, err); }
  // túnica: la tela no tiene el relieve de la ropa moderna (solapas, bolsillos, costuras): normal plana y rugosidad de lana
  if (out.mascaraTela) {
    try {
      const { mt, W, H } = out.mascaraTela;
      if (T.cuerpoN && T.cuerpoN.image) {
        const a = pixeles(T.cuerpoN.image, W, H), d = a.id.data;
        for (let i = 0; i < d.length; i += 4) { const w = mt[i] / 255; if (w < 0.02) continue; d[i] += (128 - d[i]) * w; d[i + 1] += (128 - d[i + 1]) * w; d[i + 2] += (255 - d[i + 2]) * w; }
        a.x.putImageData(a.id, 0, 0);
        const t = new THREE.CanvasTexture(a.c); t.colorSpace = THREE.NoColorSpace; t.flipY = T.cuerpoN.flipY; t.anisotropy = MIOS.avatarAnis;
        out.cuerpoN = t;
      }
      if (T.cuerpoR && T.cuerpoR.image) {
        const a = pixeles(T.cuerpoR.image, W, H), d = a.id.data;
        for (let i = 0; i < d.length; i += 4) { const w = mt[i] / 255; if (w < 0.02) continue; for (let c = 0; c < 3; c++) d[i + c] += (235 - d[i + c]) * w; }
        a.x.putImageData(a.id, 0, 0);
        const t = new THREE.CanvasTexture(a.c); t.colorSpace = THREE.NoColorSpace; t.flipY = T.cuerpoR.flipY; t.anisotropy = MIOS.avatarAnis;
        out.cuerpoR = t;
      }
    } catch (err) { console.warn(`[avatares] sin relieve liso para «${clave}»`, err); }
    delete out.mascaraTela;
  }
  _tintes.set(k, out);
  return out;
}

// Máscara de los pies en la textura del cuerpo (R = calzado, G = suela): los triángulos cuyos tres vértices dependen
// sobre todo de los huesos del pie. Se calcula una vez por avatar y tamaño de textura.
const _pies = new Map();
function mascaraPies(clave, gltf, W, H, flipY) {
  const k = `${clave}|${W}|${H}|${flipY}`;
  if (_pies.has(k)) return _pies.get(k);
  let out = null;
  try {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    gltf.scene.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    let n = 0;
    gltf.scene.traverse((o) => {
      if (!o.isSkinnedMesh || o.name.startsWith("pelo") || o.name.startsWith("cabeza")) return;
      const G = o.geometry, pos = G.attributes.position, uv = G.attributes.uv, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, huesos = o.skeleton && o.skeleton.bones;
      if (!uv || !si || !huesos) return;
      const esPie = new Uint8Array(pos.count), ys = new Float32Array(pos.count);
      let ymin = Infinity, ymax = -Infinity;
      for (let i = 0; i < pos.count; i++) {
        let mx = 0, bi = 0;
        for (let q = 0; q < 4; q++) { const w = sw.getComponent(i, q); if (w > mx) { mx = w; bi = si.getComponent(i, q); } }
        const nb = (huesos[bi] && huesos[bi].name) || "";
        if (/Foot|Toe/.test(nb)) { esPie[i] = 1; v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); ys[i] = v.y; ymin = Math.min(ymin, v.y); ymax = Math.max(ymax, v.y); }
      }
      if (!isFinite(ymin)) return;
      const suela = ymin + (ymax - ymin) * 0.16, tobillo = ymax + (ymax - ymin) * 2.2;
      // todos los vértices (para los tobillos, que se pintan de piel bajo la túnica)
      for (let i = 0; i < pos.count; i++) if (!esPie[i]) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); ys[i] = v.y; }
      const idx = G.index ? G.index.array : null, nt = idx ? idx.length / 3 : pos.count / 3;
      for (let t = 0; t < nt; t++) {
        const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, cc = idx ? idx[t * 3 + 2] : t * 3 + 2;
        if (!esPie[a] || !esPie[b] || !esPie[cc]) {
          if (!esPie[a] && !esPie[b] && !esPie[cc] && ys[a] < tobillo && ys[b] < tobillo && ys[cc] < tobillo) {
            x.fillStyle = "#0000ff"; x.beginPath();
            [a, b, cc].forEach((i, j) => { const px = uv.getX(i) * W, py = (flipY ? 1 - uv.getY(i) : uv.getY(i)) * H; j ? x.lineTo(px, py) : x.moveTo(px, py); });
            x.closePath(); x.fill();
          }
          continue;
        }
        const bajo = (ys[a] + ys[b] + ys[cc]) / 3 < suela;
        x.fillStyle = bajo ? "#00ff00" : "#ff0000";
        x.beginPath();
        [a, b, cc].forEach((i, j) => { const px = uv.getX(i) * W, py = (flipY ? 1 - uv.getY(i) : uv.getY(i)) * H; j ? x.lineTo(px, py) : x.moveTo(px, py); });
        x.closePath(); x.fill();
        // un borde de un píxel para que no queden costuras sin pintar
        x.strokeStyle = x.fillStyle; x.lineWidth = 2; x.stroke();
        n++;
      }
    });
    if (n > 10) out = x.getImageData(0, 0, W, H).data;
  } catch (err) { console.warn(`[avatares] sin máscara de pies para «${clave}»`, err); out = null; }
  _pies.set(k, out);
  return out;
}

// Concha de la túnica: los triángulos de ropa del cuerpo (máscara B < 0,5, sin pies), soldados por posición, suavizados
// (Taubin: no se encogen) para borrar cuellos, solapas, puños, botones y costuras, e inflados por su normal. Conserva
// los índices y pesos de los huesos de cada vértice. Una vez por avatar.
const _conchas = new Map();
// Cuellos y solapas: lo que está cerca del eje del cuello y sobre los hombros baja y se pega al cuello (un escote redondo).
function aplastarCuello(x, y, z, C, out) {
  const rn = 0.062 * C.s, dx = x - C.x, dz = z - C.z, r = Math.hypot(dx, dz);
  out[0] = x; out[1] = y; out[2] = z;
  if (r > 0.12 * C.s || y < C.yS - 0.06 * C.s) return out;
  const t = Math.min(1, Math.max(0, (y - (C.yS - 0.06 * C.s)) / (0.05 * C.s)));
  const lejos = Math.min(1, Math.max(0, (0.12 * C.s - r) / (0.03 * C.s)));   // nada en el borde del hombro
  const w = t * lejos;
  if (r > rn + 0.018 * C.s) { const r2 = rn + 0.018 * C.s + 0.25 * (r - rn - 0.018 * C.s), k = 1 + (r2 / r - 1) * w; out[0] = C.x + dx * k; out[2] = C.z + dz * k; }
  const yTope = C.yS + 0.025 * C.s;
  if (y > yTope && r > rn) out[1] = y + (yTope + 0.3 * (y - yTope) - y) * w;
  return out;
}
function conchaTela(clave, malla, mascara, flipY, alto, cuello = null) {
  const k = `${clave}|${malla.name}`;
  if (_conchas.has(k)) return _conchas.get(k);
  let out = null;
  const G = malla.geometry, pos = G.attributes.position, uv = G.attributes.uv, si = G.attributes.skinIndex, sw = G.attributes.skinWeight;
  const huesos = malla.skeleton.bones, idx = G.index ? G.index.array : null;
  if (uv && si && sw && mascara.image !== undefined) {
    const img = mascara.image || mascara, W = Math.min(512, img.width), H = Math.min(512, img.height), md = pixeles(img, W, H).id.data;
    const n = pos.count, tela = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let mx = 0, bi = 0;
      for (let q = 0; q < 4; q++) { const w = sw.getComponent(i, q); if (w > mx) { mx = w; bi = si.getComponent(i, q); } }
      const nb = (huesos[bi] && huesos[bi].name) || "";
      if (/Foot|Toe|Head|Finger|Hand/.test(nb)) continue;
      const px = Math.min(W - 1, Math.max(0, Math.floor(uv.getX(i) * W))), py = Math.min(H - 1, Math.max(0, Math.floor((flipY ? 1 - uv.getY(i) : uv.getY(i)) * H)));
      if (md[(py * W + px) * 4 + 2] < 110) tela[i] = 1;
    }
    const nt = idx ? idx.length / 3 : n / 3, tris = [];
    for (let t = 0; t < nt; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; if (tela[a] && tela[b] && tela[c]) tris.push(a, b, c); }
    if (tris.length > 300) {
      // soldar por posición (las costuras de UV parten vértices) y armar vecinos
      const clv = new Map(), grupo = new Int32Array(n).fill(-1), P = [];
      for (const i of tris) {
        if (grupo[i] >= 0) continue;
        const kk = `${Math.round(pos.getX(i) * 200)},${Math.round(pos.getY(i) * 200)},${Math.round(pos.getZ(i) * 200)}`;
        let gI = clv.get(kk);
        if (gI == null) { gI = P.length / 3; clv.set(kk, gI); P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); }
        grupo[i] = gI;
      }
      // cuello y solapas aplastados (en el marco del actor) antes de suavizar; lo mismo en la ropa del cuerpo
      let cuerpoNuevo = null;
      if (cuello) {
        malla.updateMatrixWorld(true);
        const Mw = malla.matrixWorld, inv = Mw.clone().invert(), v = new THREE.Vector3(), o3 = [0, 0, 0];
        const tuck = (x, y, z) => { v.set(x, y, z).applyMatrix4(Mw); aplastarCuello(v.x, v.y, v.z, cuello, o3); return v.set(o3[0], o3[1], o3[2]).applyMatrix4(inv); };
        for (let gI = 0; gI < P.length / 3; gI++) { const q = tuck(P[gI * 3], P[gI * 3 + 1], P[gI * 3 + 2]); P[gI * 3] = q.x; P[gI * 3 + 1] = q.y; P[gI * 3 + 2] = q.z; }
        const pc = new Float32Array(pos.array.length);
        for (let i = 0; i < pos.count; i++) {
          if (tela[i]) { const q = tuck(pos.getX(i), pos.getY(i), pos.getZ(i)); pc.set([q.x, q.y, q.z], i * 3); }
          else pc.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3);
        }
        cuerpoNuevo = G.clone();
        cuerpoNuevo.setAttribute("position", new THREE.BufferAttribute(pc, 3));
      }
      const NG = P.length / 3, vec = Array.from({ length: NG }, () => new Set()), arista = new Map();
      for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) {
        const a = grupo[tris[t + e]], b = grupo[tris[t + (e + 1) % 3]];
        vec[a].add(b); vec[b].add(a);
        const ka = a < b ? `${a}_${b}` : `${b}_${a}`; arista.set(ka, (arista.get(ka) || 0) + 1);
      }
      const borde = new Uint8Array(NG);
      for (const [ka, c] of arista) if (c === 1) { const [a, b] = ka.split("_").map(Number); borde[a] = borde[b] = 1; }
      const V = vec.map((s2) => Int32Array.from(s2));
      let X = Float32Array.from(P);
      const paso = (f) => {
        const Y = Float32Array.from(X);
        for (let gI = 0; gI < NG; gI++) {
          const ns = V[gI];
          if (!ns.length) continue;
          let sx = 0, sy = 0, sz = 0;
          for (const j of ns) { sx += X[j * 3]; sy += X[j * 3 + 1]; sz += X[j * 3 + 2]; }
          const k2 = borde[gI] ? f * 0.35 : f;
          Y[gI * 3] += k2 * (sx / ns.length - X[gI * 3]); Y[gI * 3 + 1] += k2 * (sy / ns.length - X[gI * 3 + 1]); Y[gI * 3 + 2] += k2 * (sz / ns.length - X[gI * 3 + 2]);
        }
        X = Y;
      };
      for (let it = 0; it < 14; it++) { paso(0.55); paso(-0.58); }
      // normales del cuerpo suavizado y nueva malla con los vértices de tela
      const usados = new Int32Array(n).fill(-1), nuevos = [];
      for (const i of tris) if (usados[i] < 0) { usados[i] = nuevos.length; nuevos.push(i); }
      const g2 = new THREE.BufferGeometry(), M2 = nuevos.length;
      const p2 = new Float32Array(M2 * 3), s2 = new Float32Array(M2 * 4), w2 = new Float32Array(M2 * 4), u2 = new Float32Array(M2 * 2);
      nuevos.forEach((i, j) => {
        const gI = grupo[i];
        p2.set([X[gI * 3], X[gI * 3 + 1], X[gI * 3 + 2]], j * 3);
        for (let q = 0; q < 4; q++) { s2[j * 4 + q] = si.getComponent(i, q); w2[j * 4 + q] = sw.getComponent(i, q); }
        u2[j * 2] = uv.getX(i); u2[j * 2 + 1] = uv.getY(i);
      });
      g2.setAttribute("position", new THREE.BufferAttribute(p2, 3));
      g2.setAttribute("uv", new THREE.BufferAttribute(u2, 2));
      g2.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(s2, 4));
      g2.setAttribute("skinWeight", new THREE.BufferAttribute(w2, 4));
      g2.setIndex(tris.map((i) => usados[i]));
      // normales por grupo soldado (sin costuras) e inflado
      g2.computeVertexNormals();
      const nrm = g2.attributes.normal, acc = new Float32Array(NG * 3);
      nuevos.forEach((i, j) => { const gI = grupo[i]; acc[gI * 3] += nrm.getX(j); acc[gI * 3 + 1] += nrm.getY(j); acc[gI * 3 + 2] += nrm.getZ(j); });
      // 1,5 cm hacia afuera (el modelo está en centímetros)
      // unidades del modelo por metro: el cuerpo (sin la cabeza) mide ~0,87 de la estatura
      let y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const upm = (y1 - y0) / (0.87 * alto), d = 0.014 * upm;
      nuevos.forEach((i, j) => {
        const gI = grupo[i], l = Math.hypot(acc[gI * 3], acc[gI * 3 + 1], acc[gI * 3 + 2]) || 1;
        p2[j * 3] += (acc[gI * 3] / l) * d; p2[j * 3 + 1] += (acc[gI * 3 + 1] / l) * d; p2[j * 3 + 2] += (acc[gI * 3 + 2] / l) * d;
      });
      g2.computeVertexNormals();
      const n3 = g2.attributes.normal;
      nuevos.forEach((i, j) => { const gI = grupo[i], l = Math.hypot(acc[gI * 3], acc[gI * 3 + 1], acc[gI * 3 + 2]) || 1; n3.setXYZ(j, acc[gI * 3] / l, acc[gI * 3 + 1] / l, acc[gI * 3 + 2] / l); });
      g2.userData.cuerpo = cuerpoNuevo;
      out = g2;
    }
  }
  _conchas.set(k, out);
  return out;
}

// Barba en la cara del avatar: se mide la boca (los vértices que más mueve el visema «vA»), se eligen los triángulos de la
// mandíbula, el mentón, las patillas y el bigote, y se inflan medio centímetro con un relieve de mechones.
const _barbas = new Map();
function barbaConcha(clave, malla) {
  if (_barbas.has(clave)) return _barbas.get(clave);
  let out = null;
  const G = malla.geometry, pos = G.attributes.position, dic = malla.morphTargetDictionary, mp = G.morphAttributes && G.morphAttributes.position;
  if (dic && dic.vA != null && mp && mp[dic.vA]) {
    malla.updateMatrixWorld(true);
    const M = malla.matrixWorld, n = pos.count, W = new Float32Array(n * 3), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); W.set([v.x, v.y, v.z], i * 3); }
    const dl = mp[dic.vA];
    let mx = 0;
    for (let i = 0; i < n; i++) mx = Math.max(mx, Math.hypot(dl.getX(i), dl.getY(i), dl.getZ(i)));
    let bx = 0, by = 0, bz = 0, bn = 0, bxMax = -9;
    for (let i = 0; i < n; i++) if (Math.hypot(dl.getX(i), dl.getY(i), dl.getZ(i)) > 0.35 * mx) { bx += W[i * 3]; by += W[i * 3 + 1]; bz += W[i * 3 + 2]; bn++; bxMax = Math.max(bxMax, W[i * 3]); }
    if (bn > 5) {
      bx /= bn; by /= bn; bz /= bn;
      const sel = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const x = W[i * 3], dy = W[i * 3 + 1] - by, adz = Math.abs(W[i * 3 + 2] - bz), atras = bxMax - x;
        if (atras > 0.12 || dy < -0.1) continue;                                   // nuca y cuello
        const tope = -0.02 + Math.min(1, Math.max(0, (adz - 0.024) / 0.03)) * 0.065;   // bajo el labio al centro, patillas a los lados
        let es = dy < tope && (dy < 0 || atras > 0.035);
        if (dy < -0.055 && atras > 0.085) es = false;                               // bajo el mentón, no el cuello
        if (dy > 0.005 && dy < 0.021 && adz < 0.03 && atras < 0.03) es = true;      // bigote
        if (dy > -0.02 && dy < 0.005 && adz < 0.026 && atras < 0.025) es = false;    // los labios quedan libres
        sel[i] = es ? 1 : 0;
      }
      const idx = G.index ? G.index.array : null, nt = idx ? idx.length / 3 : n / 3, tris = [];
      for (let t = 0; t < nt; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; if (sel[a] && sel[b] && sel[c]) tris.push(a, b, c); }
      if (tris.length > 30) {
        const usados = new Int32Array(n).fill(-1), nuevos = [];
        for (const i of tris) if (usados[i] < 0) { usados[i] = nuevos.length; nuevos.push(i); }
        const M2 = nuevos.length, g2 = new THREE.BufferGeometry(), p2 = new Float32Array(M2 * 3), s2 = new Float32Array(M2 * 4), w2 = new Float32Array(M2 * 4), c2 = new Float32Array(M2 * 3);
        const si = G.attributes.skinIndex, sw = G.attributes.skinWeight;
        nuevos.forEach((i, j) => { p2.set([pos.getX(i), pos.getY(i), pos.getZ(i)], j * 3); for (let q = 0; q < 4; q++) { s2[j * 4 + q] = si.getComponent(i, q); w2[j * 4 + q] = sw.getComponent(i, q); } });
        g2.setAttribute("position", new THREE.BufferAttribute(p2, 3));
        g2.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(s2, 4));
        g2.setAttribute("skinWeight", new THREE.BufferAttribute(w2, 4));
        g2.setIndex(tris.map((i) => usados[i]));
        g2.computeVertexNormals();
        // escala del modelo (unidades por metro) y relieve de mechones; más espesa en el mentón
        const sc = new THREE.Vector3().setFromMatrixScale(M).x || 1, nr = g2.attributes.normal;
        nuevos.forEach((i, j) => {
          const dy = W[i * 3 + 1] - by, h = Math.sin(i * 12.9898) * 43758.5453, r = h - Math.floor(h);
          const grosor = (0.002 + 0.003 * Math.min(1, Math.max(0, (-dy - 0.02) / 0.05)) + 0.0008 * r) / sc;
          p2[j * 3] += nr.getX(j) * grosor; p2[j * 3 + 1] += nr.getY(j) * grosor; p2[j * 3 + 2] += nr.getZ(j) * grosor;
          const k = 0.78 + 0.3 * r; c2.set([k, k, k], j * 3);
        });
        g2.setAttribute("color", new THREE.BufferAttribute(c2, 3));
        g2.computeVertexNormals();
        out = g2;
      }
    }
  }
  _barbas.set(clave, out);
  return out;
}

// ── Ropa de época cosida al esqueleto ──────────────────────────────────────
// El cuerpo sin la ropa moderna: se quitan los triángulos de tela (máscara B < 0,5) salvo los pies (cuero) y los
// tobillos (que asoman bajo la túnica: se pintan de piel). Una geometría por avatar, compartida.
const _sinRopa = new Map();
function sinRopa(clave, malla, mascara, flipY, alto) {
  const k = `${clave}|${malla.name}`;
  if (_sinRopa.has(k)) return _sinRopa.get(k);
  let out = null;
  const G = malla.geometry, pos = G.attributes.position, uv = G.attributes.uv, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, huesos = malla.skeleton.bones;
  const img = mascara.image || mascara;
  if (uv && si && sw && img) {
    const W = Math.min(512, img.width), H = Math.min(512, img.height), md = pixeles(img, W, H).id.data, n = pos.count;
    malla.updateMatrixWorld(true);
    const v = new THREE.Vector3(), piel = new Uint8Array(n), pie = new Uint8Array(n), ys = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let mx = 0, bi = 0;
      for (let q = 0; q < 4; q++) { const w = sw.getComponent(i, q); if (w > mx) { mx = w; bi = si.getComponent(i, q); } }
      const nb = (huesos[bi] && huesos[bi].name) || "";
      if (/Foot|Toe/.test(nb)) pie[i] = 1;
      if (/Spine|Pelvis|Clavicle|Thigh|UpperArm/.test(nb)) { ys[i] = 99; continue; }   // pecho, hombros y muslos: bajo la túnica
      const px = Math.min(W - 1, Math.max(0, Math.floor(uv.getX(i) * W))), py = Math.min(H - 1, Math.max(0, Math.floor((flipY ? 1 - uv.getY(i) : uv.getY(i)) * H)));
      if (md[(py * W + px) * 4 + 2] >= 110) piel[i] = 1;
      ys[i] = v.fromBufferAttribute(pos, i).applyMatrix4(malla.matrixWorld).y + 1.2;
    }
    const tob = 0.17 * alto;                       // altura de tobillo (sobre el suelo, en m)
    const idx = G.index ? G.index.array : null, nt = idx ? idx.length / 3 : n / 3, quedan = [];
    for (let t = 0; t < nt; t++) {
      const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
      const deja = (piel[a] && piel[b] && piel[c]) || pie[a] || pie[b] || pie[c] || (ys[a] < tob && ys[b] < tob && ys[c] < tob);
      if (deja) quedan.push(a, b, c);
    }
    if (quedan.length > 100) { out = G.clone(); out.setIndex(quedan); }
  }
  _sinRopa.set(k, out);
  return out;
}

// Cabeza sin la piel del pecho (bajo el escote de la túnica). Conserva las formas de la cara (visemas).
const _sinPecho = new Map();
function sinPecho(clave, malla, yCorte) {
  const k = `${clave}|${malla.name}`;
  if (_sinPecho.has(k)) return _sinPecho.get(k);
  let out = null;
  const G = malla.geometry, pos = G.attributes.position, idx = G.index ? G.index.array : null, n = pos.count;
  malla.updateMatrixWorld(true);
  const v = new THREE.Vector3(), ys = new Float32Array(n);
  for (let i = 0; i < n; i++) ys[i] = v.fromBufferAttribute(pos, i).applyMatrix4(malla.matrixWorld).y;
  const nt = idx ? idx.length / 3 : n / 3, quedan = [];
  let quitados = 0;
  for (let t = 0; t < nt; t++) {
    const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    if (ys[a] < yCorte && ys[b] < yCorte && ys[c] < yCorte) { quitados++; continue; }
    quedan.push(a, b, c);
  }
  if (quitados > 0) { out = G.clone(); out.setIndex(quedan); }
  _sinPecho.set(k, out);
  return out;
}

// Trama de lino o lana: un lienzo pequeño que se repite (hilos cruzados con un poco de irregularidad).
let _trama = null;
function trama() {
  if (_trama) return _trama;
  const N = 128, c = document.createElement("canvas"); c.width = c.height = N;
  const x = c.getContext("2d"), id = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, r = h - Math.floor(h);
    const hilo = 0.5 + 0.25 * Math.sin(i * PI / 2) + 0.25 * Math.sin(j * PI / 2 + 1.1), g = Math.round(255 * (0.86 + 0.1 * hilo + 0.04 * r));
    const p = (j * N + i) * 4; id.data[p] = id.data[p + 1] = id.data[p + 2] = g; id.data[p + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  _trama = new THREE.CanvasTexture(c);
  _trama.wrapS = _trama.wrapT = THREE.RepeatWrapping; _trama.colorSpace = THREE.SRGBColorSpace; _trama.anisotropy = MIOS.avatarAnis;
  return _trama;
}
// Torso y mangas de la túnica: un tubo por el tronco (cadera → cuello, escote redondo) con la silueta natural (cintura
// más marcada en la mujer) y dos mangas anchas que se abren en el puño. Se arma en la pose de reposo, en el marco del
// actor, y se cose a los mismos huesos (pesos por altura en el tronco y por tramo en el brazo). Sin cuello, solapas,
// botones ni hombreras.
function prendaTunica(huesos, sk, def, caja, hex) {
  const B = (n) => huesos[n] ? huesos[n].getWorldPosition(new THREE.Vector3()) : null;
  const iB = (n) => Math.max(0, sk.bones.indexOf(huesos[n]));
  const pel = B("Pelvis"), sp = B("Spine"), sp1 = B("Spine1") || sp, sp2 = B("Spine2") || sp1, cu = B("Neck"), hR = B("R_UpperArm"), hL = B("L_UpperArm");
  if (!pel || !sp || !cu || !hR || !hL) return null;
  const fem = def.genero === "f", g = def.alto / 1.72, zs = Math.abs(hR.z - hL.z) / 2, zc = (hR.z + hL.z) / 2, yS = (hR.y + hL.y) / 2;
  const P = [], N = [], SI = [], SW = [], UV = [], IDX = [];
  const vert = (p, uvx, uvy, pesos) => {
    P.push(p.x, p.y, p.z); UV.push(uvx, uvy);
    const w = pesos.slice().sort((a, b) => b[1] - a[1]).slice(0, 4); let t = 0; for (const q of w) t += q[1];
    for (let k = 0; k < 4; k++) { SI.push(w[k] ? w[k][0] : 0); SW.push(w[k] ? w[k][1] / t : 0); }
    return P.length / 3 - 1;
  };
  // ── tronco ──
  // termina justo bajo la faja, dentro de la falda (más abajo asomaba como un delantal); escote redondo un poco más alto
  const muslo = B("R_Thigh"), y0 = (muslo ? muslo.y : pel.y) + 0.08 * def.alto, yC = cu.y + 0.022 * g, NS = 32;
  // silueta: [y, semiancho (z), semifondo (x), adelante (x)]
  const perfil = [
    // abajo, angosta como la cintura: queda dentro de la falda, que arranca en la faja
    [y0, zs * (fem ? 0.6 : 0.68), 0.088 * g, 0.0],
    [Math.max(sp.y, y0 + 0.04 * g), zs * (fem ? 0.64 : 0.74), 0.093 * g, 0.0],
    [sp2.y, zs * (fem ? 0.84 : 0.9), (fem ? 0.118 : 0.112) * g, (fem ? 0.012 : 0.004) * g],
    [yS - 0.05 * g, zs * 1.0, 0.1 * g, 0.004 * g],
    [yS + 0.035 * g, zs * 0.8, 0.074 * g, -0.004 * g],
    [yC - 0.035 * g, 0.105 * g, 0.068 * g, 0.0],
    [yC, 0.072 * g, 0.062 * g, 0.004 * g],
  ];
  const en = (y) => {
    let i = 0;
    while (i < perfil.length - 2 && y > perfil[i + 1][0]) i++;
    const a = perfil[i], b = perfil[i + 1], t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), s = t * t * (3 - 2 * t);
    return [a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, a[3] + (b[3] - a[3]) * s];
  };
  const eje = (y) => { const lista = [pel, sp, sp1, sp2, cu]; let i = 0; while (i < lista.length - 2 && y > lista[i + 1].y) i++; const a = lista[i], b = lista[i + 1], t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))); return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t]; };
  const huesosY = [["Pelvis", pel.y], ["Spine", sp.y], ["Spine1", sp1.y], ["Spine2", sp2.y], ["Neck", cu.y]];
  const pesoTronco = (y) => {
    let i = 0;
    while (i < huesosY.length - 2 && y > huesosY[i + 1][1]) i++;
    const a = huesosY[i], b = huesosY[i + 1], t = Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1])));
    return [[iB(a[0]), 1 - t], [iB(b[0]), t]];
  };
  const NR = 26, base = [];
  for (let r = 0; r < NR; r++) {
    const y = y0 + (yC - y0) * (r / (NR - 1)), [wz, dx, ax] = en(y), [ex, ez] = eje(y), fila = [];
    for (let k = 0; k < NS; k++) {
      const th = (k / NS) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      const px = ex + ax + dx * Math.sign(c) * Math.pow(Math.abs(c), 0.9), pz = ez + wz * Math.sign(sn) * Math.pow(Math.abs(sn), 0.85);
      let pesos = pesoTronco(y);
      // hombros: la tela de los costados sigue un poco a la clavícula y al brazo
      const lado = (pz - zc) / zs;
      if (y > yS - 0.08 * g && Math.abs(lado) > 0.6) {
        const w = Math.min(1, (Math.abs(lado) - 0.6) / 0.35) * Math.min(1, (y - (yS - 0.08 * g)) / (0.06 * g)) * 0.6, s2 = lado > 0 ? "R" : "L";
        pesos = pesos.map(([bi, ww]) => [bi, ww * (1 - w)]).concat([[iB(`${s2}_Clavicle`), w * 0.6], [iB(`${s2}_UpperArm`), w * 0.4]]);
      }
      fila.push(vert(new THREE.Vector3(px, y, pz), k / NS * 4, y * 4, pesos));
    }
    base.push(fila);
  }
  for (let r = 0; r < NR - 1; r++) for (let k = 0; k < NS; k++) { const a = base[r][k], b = base[r][(k + 1) % NS], c = base[r + 1][k], d = base[r + 1][(k + 1) % NS]; IDX.push(a, c, b, b, c, d); }
  // ── mangas anchas ──
  for (const s2 of ["R", "L"]) {
    const S = B(`${s2}_UpperArm`), E = B(`${s2}_Forearm`), Wm = B(`${s2}_Hand`);
    if (!S || !E || !Wm) continue;
    const hacia = new THREE.Vector3(0, 0, zc - S.z).normalize();
    const S0 = S.clone().addScaledVector(hacia, 0.07 * g).add(new THREE.Vector3(0, -0.02 * g, 0));
    const fin = Wm.clone().addScaledVector(Wm.clone().sub(E).normalize(), 0.012 * g);
    const S1 = S.clone().add(new THREE.Vector3(0, -0.018 * g, 0));
    const pts = [S0, S1, E, fin], L = [0, S0.distanceTo(S1), S0.distanceTo(S1) + S1.distanceTo(E), S0.distanceTo(S1) + S1.distanceTo(E) + E.distanceTo(fin)];
    const radio = (u) => (u < 0.12 ? 0.045 + 0.01 * (u / 0.12) : u < 0.45 ? 0.055 + 0.003 * ((u - 0.12) / 0.33) : 0.058 + 0.034 * Math.pow((u - 0.45) / 0.55, 1.6)) * g;
    const NA = 18, NM = 14, filas = [];
    let perp = new THREE.Vector3();
    for (let r = 0; r < NA; r++) {
      const u = r / (NA - 1), d = u * L[3];
      let seg = 0; while (seg < 2 && d > L[seg + 1]) seg++;
      const t = (d - L[seg]) / Math.max(1e-6, L[seg + 1] - L[seg]), c0 = pts[seg].clone().lerp(pts[seg + 1], t);
      const dir = pts[Math.min(3, seg + 1)].clone().sub(pts[seg]).normalize();
      if (r === 0) perp.set(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();
      else perp.sub(dir.clone().multiplyScalar(perp.dot(dir))).normalize();
      const bi = new THREE.Vector3().crossVectors(dir, perp);
      // pesos: hombro → brazo → (codo mezclado) → antebrazo
      const dCodo = d - L[2];
      let pesos;
      if (seg === 0) pesos = [[iB("Spine2"), 1 - t], [iB(`${s2}_UpperArm`), t]];
      else if (dCodo < -0.05 * g) pesos = [[iB(`${s2}_UpperArm`), 1]];
      else if (dCodo > 0.05 * g) pesos = [[iB(`${s2}_Forearm`), 1]];
      else { const w = (dCodo + 0.05 * g) / (0.1 * g); pesos = [[iB(`${s2}_UpperArm`), 1 - w], [iB(`${s2}_Forearm`), w]]; }
      const rr = radio(u), fila = [];
      for (let k = 0; k < NM; k++) {
        const th = (k / NM) * Math.PI * 2, q = c0.clone().addScaledVector(perp, Math.cos(th) * rr).addScaledVector(bi, Math.sin(th) * rr * (u > 0.5 ? 1 : 0.95));
        // la manga ancha cuelga: el lado de abajo se aleja más del brazo hacia el puño
        if (u > 0.5 && q.y < c0.y) q.y -= 0.02 * g * (u - 0.5) * (c0.y - q.y) / rr;
        fila.push(vert(q, k / NM * 2, u * 3, pesos));
      }
      filas.push(fila);
    }
    for (let r = 0; r < NA - 1; r++) for (let k = 0; k < NM; k++) { const a = filas[r][k], b = filas[r][(k + 1) % NM], c = filas[r + 1][k], d = filas[r + 1][(k + 1) % NM]; IDX.push(a, b, c, b, d, c); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(IDX);
  geo.computeVertexNormals();
  const tun = col(hex);
  const m = new THREE.MeshPhysicalMaterial({ name: "tunica", color: tun, map: trama(), roughness: 0.92, metalness: 0, sheen: 0.7, sheenRoughness: 0.6,
    sheenColor: tun.clone().lerp(new THREE.Color(1, 1, 1), 0.35), side: THREE.DoubleSide });
  const malla = new THREE.SkinnedMesh(geo, m);
  malla.name = "tunica";
  malla.frustumCulled = false;
  // la geometría está en el marco del actor; bindMatrix la lleva al espacio de reposo del glTF (donde valen boneInverses)
  caja.updateMatrixWorld(true);
  malla.bind(sk, caja.matrixWorld.clone().invert());
  return malla;
}

// Barba de mechones: tarjetas finas con textura de hebras (borde suave por alfa) que nacen de la mandíbula, el mentón
// y el labio de arriba (bigote), en el hueso de la cabeza. Gris o blanca en los mayores, oscura en los demás.
let _hebras = null;
function texHebras() {
  if (_hebras) return _hebras;
  const W = 64, H = 256, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.clearRect(0, 0, W, H);
  let s = 7;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 40; i++) {
    const x0 = 3 + R() * (W - 6), cur = (R() - 0.5) * 6, ancho = 0.9 + R() * 1.4, largo = H * (0.55 + 0.45 * R()), luz = Math.round(200 + 55 * R());
    const gr = x.createLinearGradient(0, 0, 0, largo);
    gr.addColorStop(0, `rgba(${luz},${luz},${luz},0.95)`); gr.addColorStop(0.75, `rgba(${luz},${luz},${luz},0.8)`); gr.addColorStop(1, `rgba(${luz},${luz},${luz},0)`);
    x.strokeStyle = gr; x.lineWidth = ancho; x.lineCap = "round";
    x.beginPath(); x.moveTo(x0, 0); x.quadraticCurveTo(x0 + cur, largo * 0.5, x0 + cur * 0.6, largo); x.stroke();
  }
  _hebras = new THREE.CanvasTexture(c);
  _hebras.colorSpace = THREE.SRGBColorSpace;
  return _hebras;
}
function barbaMechones(clave, malla, cabeza, hex, def) {
  const G = malla.geometry, pos = G.attributes.position, dic = malla.morphTargetDictionary, mp = G.morphAttributes && G.morphAttributes.position;
  if (!dic || dic.vA == null || !mp || !mp[dic.vA] || !cabeza) return null;
  malla.updateMatrixWorld(true);
  const M = malla.matrixWorld, n = pos.count, W = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(M); W.set([v.x, v.y, v.z], i * 3); }
  const dl = mp[dic.vA];
  let mx = 0;
  for (let i = 0; i < n; i++) mx = Math.max(mx, Math.hypot(dl.getX(i), dl.getY(i), dl.getZ(i)));
  let bx = 0, by = 0, bz = 0, bn = 0, bxMax = -9;
  for (let i = 0; i < n; i++) if (Math.hypot(dl.getX(i), dl.getY(i), dl.getZ(i)) > 0.35 * mx) { bx += W[i * 3]; by += W[i * 3 + 1]; bz += W[i * 3 + 2]; bn++; bxMax = Math.max(bxMax, W[i * 3]); }
  if (bn < 6) return null;
  bx /= bn; by /= bn; bz /= bn;
  const s = def.alto / 1.72;
  // zona de cada punto: 0 = nada, 1 = barba, 2 = bigote
  const zona = (x, y, z) => {
    const dy = y - by, adz = Math.abs(z - bz), atras = bxMax - x;
    if (dy > 0.006 * s && dy < 0.02 * s && adz < 0.027 * s && atras < 0.03 * s) return 2;
    if (atras > 0.115 * s || dy < -0.085 * s) return 0;
    if (dy > -0.018 * s && adz < 0.028 * s && atras < 0.03 * s) return 0;                // labios
    const tope = (-0.018 + Math.min(1, Math.max(0, (adz - 0.022 * s) / (0.03 * s))) * 0.055) * s;
    if (dy > tope) return 0;
    if (dy > -0.005 * s && atras < 0.04 * s) return 0;                                  // mejillas cerca de la nariz
    if (dy < -0.05 * s && atras > 0.08 * s) return 0;                                   // cuello
    return 1;
  };
  // triángulos de la cara en esa zona; se siembran mechones por área (semilla fija)
  const idx = G.index ? G.index.array : null, nt = idx ? idx.length / 3 : n / 3;
  const tris = [];
  let area = 0;
  const A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let t = 0; t < nt; t++) {
    const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
    A.fromArray(W, a * 3); Bv.fromArray(W, b * 3); Cv.fromArray(W, c * 3);
    const cx = (A.x + Bv.x + Cv.x) / 3, cy = (A.y + Bv.y + Cv.y) / 3, cz = (A.z + Bv.z + Cv.z) / 3, z = zona(cx, cy, cz);
    if (!z) continue;
    const ar = Bv.clone().sub(A).cross(Cv.clone().sub(A)).length() / 2;
    tris.push({ a, b, c, z, ar }); area += ar;
  }
  if (tris.length < 10) return null;
  let sem = 11;
  const R = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };
  const mayor = /mayor/.test(clave), P = [], UV = [], CL = [], IDX = [];
  const N0 = 1400;
  const acum = [];
  let ac = 0;
  for (const t of tris) { ac += t.ar; acum.push(ac); }
  const centro = new THREE.Vector3(bx - 0.06 * s, by, bz);
  for (let k = 0; k < N0; k++) {
    const r = R() * ac;
    let lo = 0, hi = acum.length - 1;
    while (lo < hi) { const md = (lo + hi) >> 1; if (acum[md] < r) lo = md + 1; else hi = md; }
    const t = tris[lo];
    let u = R(), w = R(); if (u + w > 1) { u = 1 - u; w = 1 - w; }
    A.fromArray(W, t.a * 3); Bv.fromArray(W, t.b * 3); Cv.fromArray(W, t.c * 3);
    const p = A.clone().multiplyScalar(1 - u - w).addScaledVector(Bv, u).addScaledVector(Cv, w);
    // normal de la superficie (del triángulo), hacia afuera de la cara
    nrm.copy(Bv).sub(A).cross(Cv.clone().sub(A)).normalize();
    if (nrm.dot(p.clone().sub(centro)) < 0) nrm.negate();
    const bigote = t.z === 2, dy = p.y - by, adz = Math.abs(p.z - bz);
    // largo: largo en el mentón, corto en las patillas (se funde con el pelo); los mayores, barba más larga
    const menton = Math.min(1, Math.max(0, (-dy - 0.005 * s) / (0.05 * s))) * Math.max(0, 1 - adz / (0.07 * s));
    const L = (bigote ? 0.012 : (0.012 + (mayor ? 0.045 : 0.032) * menton)) * s * (0.85 + 0.3 * R());
    const ancho = (bigote ? 0.005 : 0.0075) * s * (0.8 + 0.4 * R());
    // peinada sobre la cara: hacia abajo por la superficie (tangente) y un poco hacia adentro; el bigote, hacia los lados
    const abajo = new THREE.Vector3(0, -1, 0);
    if (bigote) abajo.z += Math.sign(p.z - bz) * 0.8;
    const d = abajo.clone().addScaledVector(nrm, -abajo.dot(nrm)).normalize().addScaledVector(nrm, -0.12).normalize();
    const lado = new THREE.Vector3().crossVectors(d, nrm).normalize().multiplyScalar(ancho / 2);
    // la masa de la barba: la raíz sale un poco de la piel (más en el mentón) y la punta se recoge
    const raiz = p.clone().addScaledVector(nrm, (0.0015 + (bigote ? 0.001 : 0.004 * menton)) * s), i0 = P.length / 3, NS = 3;
    for (let q = 0; q <= NS; q++) {
      const f = q / NS, c0 = raiz.clone().addScaledVector(d, L * f).addScaledVector(nrm, (bigote ? 0.001 : 0.003 * menton) * s * Math.sin(f * Math.PI));
      const an = 1 - 0.35 * f;
      P.push(c0.x - lado.x * an, c0.y - lado.y * an, c0.z - lado.z * an, c0.x + lado.x * an, c0.y + lado.y * an, c0.z + lado.z * an);
      UV.push(0, f, 1, f);
      const kk = 0.75 + 0.3 * R(); CL.push(kk, kk, kk, kk, kk, kk);
    }
    for (let q = 0; q < NS; q++) { const a = i0 + q * 2; IDX.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(CL, 3));
  geo.setIndex(IDX);
  geo.computeVertexNormals();
  const color = col(hex);
  const mtl = new THREE.MeshStandardMaterial({ name: "barba", color, map: texHebras(), alphaTest: 0.22, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true });
  const malla2 = new THREE.Mesh(geo, mtl);
  malla2.name = "barba";
  malla2.userData.sinAO = true;
  // del marco del actor (reposo) al hueso de la cabeza
  cabeza.updateMatrixWorld(true);
  malla2.applyMatrix4(cabeza.matrixWorld.clone().invert());
  cabeza.add(malla2);
  return malla2;
}

// ── Huesos ─────────────────────────────────────────────────────────────────
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _m = new THREE.Matrix4();
const ABAJO = new THREE.Vector3(0, -1, 0), EJE_X = new THREE.Vector3(1, 0, 0), EJE_Y = new THREE.Vector3(0, 1, 0), EJE_Z = new THREE.Vector3(0, 0, 1);
const ID = new THREE.Quaternion();
// Dedos: curva de cada falange (rad) por forma de mano. Orden: [pulgar, índice, medio, anular, meñique] × [base, media, punta].
const MANO = {
  reposo: [[0.18, 0.12, 0.2], [0.3, 0.42, 0.25], [0.38, 0.5, 0.3], [0.46, 0.56, 0.32], [0.52, 0.58, 0.32]],
  abierta: [[0.02, 0.02, 0.05], [0.06, 0.08, 0.05], [0.07, 0.1, 0.06], [0.09, 0.12, 0.07], [0.12, 0.14, 0.08]],
  puno: [[0.5, 0.55, 0.75], [1.35, 1.55, 1.0], [1.4, 1.6, 1.0], [1.45, 1.6, 1.0], [1.5, 1.6, 1.0]],
  indice: [[0.55, 0.6, 0.8], [0.02, 0.05, 0.04], [1.4, 1.6, 1.0], [1.45, 1.6, 1.0], [1.5, 1.6, 1.0]],
  taza: [[0.3, 0.3, 0.35], [0.55, 0.7, 0.45], [0.6, 0.75, 0.5], [0.65, 0.8, 0.5], [0.7, 0.8, 0.5]],
};
const ABRIR = [0, -0.1, 0, 0.09, 0.2];       // separación de los dedos con la mano abierta (rad, alrededor de la normal de la palma)

/** Avatar listo para un actor, o null (el plan no lo usa, falta un archivo, o window.__ESTUDIO_SIN_AVATARES).
 *  ves (opcional, vestuario-3d.js): ropa antigua → la ropa moderna se tiñe del color de la túnica y los zapatos, de cuero. */
export function crearAvatar(e, actor, ves = null, extra = {}) {
  if (!MIOS.avatares || window.__ESTUDIO_SIN_AVATARES) return null;
  try {
    const clave = claveDe(e, actor), def = AVATARES[clave];
    if (!def) return null;
    const gltf = recurso(`${BASE}${clave}/modelo.glb`);
    const T = { cuerpo: tex(`${BASE}${clave}/cuerpo.jpg`, true), cabeza: tex(`${BASE}${clave}/cabeza.jpg`, true),
      cuerpoN: tex(`${BASE}${clave}/cuerpo_n.jpg`), cabezaN: tex(`${BASE}${clave}/cabeza_n.jpg`), cuerpoR: tex(`${BASE}${clave}/cuerpo_r.jpg`), cabezaR: tex(`${BASE}${clave}/cabeza_r.jpg`),
      cuerpoM: recurso(`${BASE}${clave}/cuerpo_m.png`), cabezaM: recurso(`${BASE}${clave}/cabeza_m.png`), pelo: def.pelo ? tex(`${BASE}${clave}/pelo.webp`, true) : null };
    if (!gltf || !gltf.scene || !T.cuerpo || !T.cabeza) return null;
    const d = (e && e.datos && e.datos.escena) || {}, a0 = (e && e.datos && e.datos.aspecto) || {}, ap = d.apariencia || {};
    const C = ves && ves.colores;
    return armar(clave, def, gltf, T, { ropa: C ? C.tunica : d.color || a0.color || null, pantalon: C ? C.tunica : d.color2 || a0.color2 || null, piel: ap.piel || null, pelo: ap.pelo || peloDe(e),
      calzado: C ? C.calzado : null, suela: C ? C.suela : null, barba: extra.barba || null });
  } catch (err) {
    console.warn("[avatares] no se pudo armar el avatar: sale el actor por código", err);
    return null;
  }
}

function armar(clave, def, gltf, T, ap) {
  const inst = clonarConHuesos(gltf.scene);
  let med0 = {};
  gltf.scene.traverse((o) => { if (o.userData && o.userData.medidas) med0 = o.userData.medidas; });
  const C = coloresDe(clave, T, ap, gltf);
  const mCuerpo = new THREE.MeshStandardMaterial({ name: "avatar-cuerpo", map: C.cuerpo, normalMap: C.cuerpoN || T.cuerpoN, roughnessMap: C.cuerpoR || T.cuerpoR, roughness: T.cuerpoR ? 1 : 0.8, metalness: 0 });
  const mCabeza = new THREE.MeshStandardMaterial({ name: "avatar-cabeza", map: C.cabeza, normalMap: T.cabezaN, roughnessMap: T.cabezaR, roughness: T.cabezaR ? 1 : 0.62, metalness: 0 });
  // láminas de pelo y pestañas: recorte por alfa (sin transparencia: ordena bien y da sombra de contacto correcta)
  const mPelo = C.pelo ? new THREE.MeshStandardMaterial({ name: "avatar-pelo", map: C.pelo, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62, metalness: 0 }) : null;
  const mallas = {}, huesos = {};
  inst.traverse((o) => {
    if (/^Bip01/.test(o.name)) huesos[o.name.replace(/^Bip01_?/, "") || "Bip01"] = o;
    if (!o.isSkinnedMesh) return;
    const rol = o.name.startsWith("pelo") ? "pelo" : o.name.startsWith("cabeza") ? "cabeza" : "cuerpo";
    (mallas[rol] = mallas[rol] || []).push(o);
    o.frustumCulled = false;
    if (rol === "pelo" && !mPelo) { o.visible = false; return; }
    o.material = rol === "pelo" ? mPelo : rol === "cabeza" ? mCabeza : mCuerpo;
    if (rol === "pelo") o.userData.sinAO = o.userData.sinSombra = true;
  });
  if (!huesos.Pelvis || !huesos.Head || !huesos.L_UpperArm || !huesos.R_Thigh || !mallas.cuerpo || !mallas.cabeza) return null;
  // un solo esqueleto para todas las mallas (una sola textura de huesos por cuadro)
  const todas = Object.values(mallas).flat(), sk = mallas.cuerpo[0].skeleton;
  for (const m of todas) if (m.skeleton !== sk) m.bind(sk, m.bindMatrix);
  // Túnica: una concha de tela pegada a los mismos huesos tapa la ropa moderna (cuello, solapas, puños, botones y el
  // borde de la camisa): la tela del avatar, suavizada e inflada 1,5 cm. Sigue a los brazos sin atravesarlos.

  // Caja: del modelo (cm, mira a +z, izquierda en +x) al actor (m, mira a +x, derecha en +z, pies en y = -1.2).
  const tope = med0.tope ?? 172, piso = med0.piso ?? 0, k = def.alto / (tope - piso);
  const caja = new THREE.Group();
  caja.name = `avatar:${clave}`;
  caja.rotation.y = PI / 2; caja.scale.setScalar(k); caja.position.set(0, -1.2 - piso * k, 0);
  caja.add(inst);
  caja.updateMatrixWorld(true);
  // Túnica: la ropa moderna se QUITA del cuerpo (quedan la piel —cabeza, cuello, manos—, los pies y los tobillos) y
  // la única ropa es la prenda de época: torso y mangas anchas cosidos a los huesos (prendaTunica) más la falda, la faja,
  // el manto y el tocado de vestuario-3d.js.
  const conchas = [];
  if (ap.calzado && T.cuerpoM) {
    try {
      for (const m of mallas.cuerpo) { const sin = sinRopa(clave, m, T.cuerpoM, T.cuerpo.flipY, def.alto); if (sin) m.geometry = sin; }
      // la cabeza trae el cuello y, en los hombres de camisa, la V del pecho: lo que queda bajo el escote no se dibuja
      const yCorte = huesos.Neck.getWorldPosition(new THREE.Vector3()).y - 0.012 * def.alto / 1.72;
      for (const m of mallas.cabeza) { const sin = sinPecho(clave, m, yCorte); if (sin) m.geometry = sin; }
      const prenda = prendaTunica(huesos, sk, def, caja, ap.ropa);
      if (prenda) { caja.add(prenda); conchas.push(prenda); }
    } catch (err) { console.warn(`[avatares] sin túnica cosida para «${clave}»`, err); }
  }

  // Reposo de cada hueso en el marco del actor (S): rotación y posición.
  const S0 = new Map(), P0 = new Map(), L0 = new Map();
  // (todos los nodos, no sólo los huesos: el nodo raíz «Bip01» no es articulación de la malla y trae su propio giro)
  inst.traverse((o) => { if (!o.isMesh) { S0.set(o, o.getWorldQuaternion(new THREE.Quaternion())); P0.set(o, o.getWorldPosition(new THREE.Vector3())); L0.set(o, o.quaternion.clone()); } });
  const H = (n) => huesos[n], pos = (n) => P0.get(huesos[n]);
  const LADOS = [["R", 1], ["L", -1]];                // i = 0 derecho (+z), i = 1 izquierdo
  // Corrección que deja brazos y piernas del reposo (pose en A) colgando rectos, como el reposo del esqueleto guía.
  const R = new Map();                                // hueso → rotación de reposo «canónica» en S
  const recto = (cadena) => {
    const fix = new THREE.Quaternion();
    for (let j = 0; j < cadena.length - 1; j++) {
      const dir = pos(cadena[j + 1]).clone().sub(pos(cadena[j])).normalize().applyQuaternion(fix);
      fix.premultiply(new THREE.Quaternion().setFromUnitVectors(dir, ABAJO));
      R.set(H(cadena[j]), fix.clone().multiply(S0.get(H(cadena[j]))));
    }
    return fix;
  };
  const dedosDe = (s) => [0, 1, 2, 3, 4].map((f) => [`${s}_Finger${f}`, `${s}_Finger${f}1`, `${s}_Finger${f}2`].map(H));
  const manos = [];
  for (const [s, l] of LADOS) {
    recto([`${s}_Thigh`, `${s}_Calf`, `${s}_Foot`]);
    R.set(H(`${s}_Foot`), S0.get(H(`${s}_Foot`)).clone());                  // el pie queda como está: plano en el piso
    const fixB = recto([`${s}_UpperArm`, `${s}_Forearm`, `${s}_Hand`]);
    // la mano sigue recta con el antebrazo: eje muñeca → nudillo del medio hacia abajo
    const mano = H(`${s}_Hand`), ded = dedosDe(s);
    const haciaDedos = P0.get(ded[2][0]).clone().sub(pos(`${s}_Hand`)).normalize().applyQuaternion(fixB);
    const fixM = new THREE.Quaternion().setFromUnitVectors(haciaDedos, ABAJO).multiply(fixB);
    // se corrige sólo la mitad: la muñeca del reposo viene algo quebrada y así queda natural
    const fixMano = fixB.clone().slerp(fixM, 0.6);
    R.set(mano, fixMano.clone().multiply(S0.get(mano)));
    // palma: normal (hacia donde cierra la mano) y ejes de los dedos, en el marco local de cada hueso
    const aS = (v) => v.clone().applyQuaternion(fixMano);                    // vector de reposo → reposo canónico (S)
    const p = (b) => P0.get(b);
    const largo = aS(p(ded[2][0]).clone().sub(p(mano))).normalize(), ancho = aS(p(ded[4][0]).clone().sub(p(ded[1][0]))).normalize();
    const normal = new THREE.Vector3().crossVectors(largo, ancho).normalize();
    // signo: los dedos del reposo ya vienen algo curvados hacia la palma
    const d1 = aS(p(ded[2][1]).clone().sub(p(ded[2][0]))).normalize(), d2 = aS(p(ded[2][2]).clone().sub(p(ded[2][1]))).normalize();
    const curva = d2.clone().sub(d1);
    if (curva.lengthSq() > 1e-4 ? curva.dot(normal) < 0 : normal.z * l > 0) normal.negate();
    const falanges = [];
    ded.forEach((cadena, f) => {
      cadena.forEach((b, j) => {
        if (!b) return;
        const sig = cadena[j + 1] ? p(cadena[j + 1]) : null, ant = j ? p(cadena[j - 1]) : p(mano);
        const dir = aS(sig ? sig.clone().sub(p(b)) : p(b).clone().sub(ant)).normalize();
        // el pulgar cierra cruzando la palma; los demás, hacia la palma
        const hacia = f === 0 ? normal.clone().multiplyScalar(0.55).addScaledVector(ancho, 0.85).normalize() : normal;
        const eje = new THREE.Vector3().crossVectors(dir, hacia).normalize();
        const rS = fixMano.clone().multiply(S0.get(b));                      // reposo canónico del hueso en S
        const inv = rS.clone().invert();
        falanges.push({ b, f, j, l0: L0.get(b).clone(), eje: eje.applyQuaternion(inv), abre: normal.clone().applyQuaternion(inv) });
      });
    });
    manos.push({ mano, falanges, normal0: normal, lado: l, largoMano: p(ded[2][2] || ded[2][1]).distanceTo(p(mano)) * 1.25 });
  }
  for (const n of ["Pelvis", "Spine", "Spine1", "Spine2", "Neck", "Head", "R_Clavicle", "L_Clavicle"]) if (H(n)) R.set(H(n), S0.get(H(n)).clone());

  // Medidas para el esqueleto guía (m). Marco del tronco: origen en el centro de las caderas, x al frente, z a la derecha.
  const cad0 = pos("R_Thigh").clone().add(pos("L_Thigh")).multiplyScalar(0.5);
  const sueloY = -1.2, hombro = pos("R_UpperArm");
  const L1 = pos("R_Thigh").distanceTo(pos("R_Calf")), L2 = pos("R_Calf").distanceTo(pos("R_Foot")), PIE = pos("R_Foot").y - sueloY;
  const ojo = H("REye") ? pos("REye") : null, topeY = sueloY + def.alto, mentonY = sueloY + ((med0.menton ?? tope - 22) - piso) * k;
  const medidas = {
    L1, L2, PIE, Ht: def.alto,
    M: {
      zh: Math.abs(pos("R_Thigh").z - cad0.z), zs: Math.abs(hombro.z - cad0.z), hombroX: hombro.x - cad0.x, hombroY: hombro.y - cad0.y,
      Lu: pos("R_UpperArm").distanceTo(pos("R_Forearm")), Lf: pos("R_Forearm").distanceTo(pos("R_Hand")), Lh: manos[0].largoMano,
      cabX: pos("Head").x - cad0.x, cabY: pos("Head").y - cad0.y, mentonY: mentonY - cad0.y, hh: topeY - mentonY,
      ojoX: ojo ? ojo.x - cad0.x : null, ojoY: ojo ? ojo.y - cad0.y : null,
    },
    cine: { ojos: ojo ? ojo.y - sueloY : def.alto - 0.11, tope: def.alto + 0.01, hombros: hombro.y - sueloY },
  };
  // Pelvis: dónde queda respecto del centro de las caderas, y el marco de su padre (fijo) para ponerle posición.
  const pelvis = H("Pelvis"), dPelvis = P0.get(pelvis).clone().sub(cad0);
  pelvis.parent.updateMatrixWorld(true);
  const invPadrePelvis = pelvis.parent.matrixWorld.clone().invert();      // S → marco del padre de la pelvis (la caja no se mueve)

  // Orden de arriba hacia abajo; S de cada hueso puesto en este cuadro.
  const S = new Map();
  const sFija = new Map();                             // ancestros que nunca se mueven (Bip01)
  const sPadre = (b) => {
    const p = b.parent;
    if (S.has(p)) return S.get(p);
    if (!sFija.has(p)) sFija.set(p, p && S0.has(p) ? S0.get(p).clone() : new THREE.Quaternion());
    return sFija.get(p);
  };
  const guardados = new Map();
  function poner(b, W, extra) {                        // T = W · [extra ·] R  → local
    if (!b) return;
    let t = guardados.get(b); if (!t) { t = new THREE.Quaternion(); guardados.set(b, t); }
    t.copy(W); if (extra) t.multiply(extra); t.multiply(R.get(b));
    S.set(b, t);
    b.quaternion.copy(_qi.copy(sPadre(b)).invert()).multiply(t);
  }
  const Wr = new THREE.Quaternion(), Wt = new THREE.Quaternion(), Wc = new THREE.Quaternion(), Wa = new THREE.Quaternion(), Wb = new THREE.Quaternion(), Wm = new THREE.Quaternion();
  const qt = new THREE.Quaternion(), qc = new THREE.Quaternion(), qx = new THREE.Quaternion(), eje = new THREE.Vector3(), u = new THREE.Vector3();
  const ojosB = [H("REye"), H("LEye")].filter(Boolean).map((b) => ({ b, l0: L0.get(b).clone(), s0: S0.get(b).clone(), inv: S0.get(b).clone().invert() }));

  /** Copia la pose del esqueleto guía. guia = { raiz, cad[2], rod[2], tob[2], tronco, cab, hom[2], codo[2], H };
   *  extra = { giro[2] (rad: + palma abajo), muneca[2] (rad: + hacia el dorso), vaiven[2] (rad), arrastre[2] (Vector3 en el marco del tronco),
   *            dedos[2] ({ forma: peso }), resp } */
  function seguir(G, X = {}) {
    S.clear();
    Wr.copy(G.raiz.quaternion);
    Wt.copy(Wr).multiply(G.tronco.quaternion);
    // pelvis y base de la columna con la cadera; la columna reparte el giro del tronco
    poner(H("Pelvis"), Wr); poner(H("Spine"), Wr);
    qt.copy(G.tronco.quaternion);
    poner(H("Spine1"), Wr, _q.copy(ID).slerp(qt, 0.5));
    const resp = X.resp || 0;
    poner(H("Spine2"), Wt, resp ? _q.setFromAxisAngle(EJE_Z, resp * 1.1) : null);
    // posición: el centro de las caderas del avatar va donde el del guía
    _v.set(0, G.H, 0).applyQuaternion(Wr).add(G.raiz.position);
    _v2.copy(dPelvis).applyQuaternion(Wr).add(_v);
    pelvis.position.copy(_v2.applyMatrix4(invPadrePelvis));
    // cuello y cabeza
    qc.copy(G.cab.quaternion);
    Wc.copy(Wt).multiply(qc);
    poner(H("Neck"), Wt, _q.copy(ID).slerp(qc, 0.4));
    poner(H("Head"), Wc);
    for (let i = 0; i < 2; i++) {
      const s = i ? "L" : "R", l = i ? -1 : 1;
      // piernas
      Wa.copy(Wr).multiply(G.cad[i].quaternion); poner(H(`${s}_Thigh`), Wa);
      Wa.multiply(G.rod[i].quaternion); poner(H(`${s}_Calf`), Wa);
      Wa.multiply(G.tob[i].quaternion); poner(H(`${s}_Foot`), Wa);
      // brazo: la clavícula acompaña cuando el brazo sube (y con la respiración)
      u.set(0, -1, 0).applyQuaternion(G.hom[i].quaternion);                 // dirección del brazo en el marco del tronco
      const sube = lim((u.y + 0.25) * 0.42, 0, 0.42) + resp * 0.8, adelante = lim(u.x * 0.18, -0.08, 0.18);
      qx.setFromAxisAngle(EJE_X, -l * sube).multiply(_q.setFromAxisAngle(EJE_Y, l * adelante));
      poner(H(`${s}_Clavicle`), Wt, qx);
      Wa.copy(Wt).multiply(G.hom[i].quaternion);
      Wb.copy(Wa).multiply(G.codo[i].quaternion);
      // El codo del avatar sólo dobla en su plano: el giro del brazo sale de hacia dónde dobla de verdad (con la IK de los
      // gestos ya coincide; en las acciones que giran el codo por otros ejes, como saludar o bailar, se corrige aquí).
      u.set(0, -1, 0).applyQuaternion(Wa); _v.set(0, -1, 0).applyQuaternion(Wb);
      const cosF = lim(u.dot(_v), -1, 1), flex = Math.acos(cosF);
      if (flex > 0.05) {
        _v2.copy(_v).addScaledVector(u, -cosF).normalize(); _v3.copy(u).negate();
        _m.makeBasis(_v2, _v3, eje.crossVectors(_v2, _v3));
        const w = lim((flex - 0.05) / 0.3); Wa.slerp(_q.setFromRotationMatrix(_m), w * w * (3 - 2 * w));
        Wb.setFromUnitVectors(u, _v).multiply(Wa);
      }
      // giro del antebrazo (pronación) alrededor de su eje: parte en el brazo, parte en el antebrazo y el resto en la mano
      const giro = (X.giro && X.giro[i]) || 0;
      eje.set(0, -1, 0);
      poner(H(`${s}_UpperArm`), Wa);
      poner(H(`${s}_Forearm`), Wb, giro ? _q.setFromAxisAngle(eje, -l * giro * 0.45) : null);
      const M = manos[i], mu = (X.muneca && X.muneca[i]) || 0, va = (X.vaiven && X.vaiven[i]) || 0;
      Wm.copy(Wb).multiply(_q.setFromAxisAngle(eje, -l * giro));
      if (mu) Wm.multiply(_q2.setFromAxisAngle(EJE_X, mu));              // + dobla la mano hacia el dorso
      if (va) Wm.multiply(_q2.setFromAxisAngle(EJE_Z, va));              // vaivén de lado a lado (saludar)
      // arrastre: la mano apunta un poco hacia donde estaba la muñeca un instante antes
      const ar = X.arrastre && X.arrastre[i];
      if (ar && ar.lengthSq() > 1e-6) {
        _v.set(0, -1, 0).applyQuaternion(Wm); _v2.copy(ar).applyQuaternion(Wt).add(_v).normalize();
        Wm.premultiply(_q.setFromUnitVectors(_v, _v2));
      }
      poner(M.mano, Wm);
      // dedos
      const F = (X.dedos && X.dedos[i]) || null;
      for (const k2 of M.falanges) {
        let ang = 0, abre = 0;
        if (F) { for (const n in F) { const w = F[n]; if (!w) continue; ang += w * MANO[n][k2.f][k2.j]; if (n === "abierta" && k2.j === 0) abre += w * ABRIR[k2.f]; } }
        else ang = MANO.reposo[k2.f][k2.j];
        k2.b.quaternion.copy(k2.l0).multiply(_q.setFromAxisAngle(k2.eje, ang));
        if (abre) k2.b.quaternion.multiply(_q.setFromAxisAngle(k2.abre, l * abre));
      }
    }
  }

  // ── Cara ──
  const conFormas = todas.filter((m) => m.visible && m.morphTargetDictionary && m.morphTargetInfluences);
  const forma = (n, v) => { for (const m of conFormas) { const i = m.morphTargetDictionary[n]; if (i != null) m.morphTargetInfluences[i] = v; } };
  /** c = { abre, ancho, redondo, f, m, sonrisa, triste, cejas (sube), ceno, asim (ceja izq. − der.), ojos (1 = normal, 0 = cerrados, > 1 muy abiertos),
   *        miraY (rad: + a su izquierda), miraZ (rad: + arriba) } */
  function cara(c) {
    const abre = sat(c.abre || 0), ancho = sat(c.ancho || 0), red = sat(c.redondo || 0), f = sat(c.f || 0), m = sat(c.m || 0);
    // del espacio (abre, ancho, redondo) de los visemas de cine-3d.js a los visemas del avatar
    const kO = sat((abre - 0.25) / 0.37), vO = sat(red / 0.85) * kO, vU = red * (1 - kO);
    const vI = sat((ancho - 0.7) / 0.3), vE = sat(ancho / 0.7) * (1 - vI);
    const vA = sat((abre - 0.62 * vO - 0.25 * vU - 0.45 * vE - 0.28 * vI - 0.1 * f) / 0.95);
    const habla = (1 - 0.75 * m) * 0.85;           // los visemas del avatar son amplios: al 85 % la boca no «mastica»
    forma("vA", vA * habla * 0.9); forma("vE", vE * habla); forma("vI", vI * habla); forma("vO", vO * habla); forma("vU", vU * habla);
    forma("vM", m); forma("vF", f);
    forma("mandibula", 0);
    const son = sat(c.sonrisa || 0), tri = sat(c.triste || 0);
    forma("sonrisa", son * 1.3); forma("mejillas", son * 0.65); forma("triste", tri * 0.8);
    const sube = c.cejas || 0, ceno = c.ceno || 0, asim = c.asim || 0;
    forma("cejaInt", sat(sube * 0.9 - 0.3 * Math.max(0, ceno))); forma("cejaExt", sat(sube * 0.7 - Math.abs(asim) * 0.3));
    forma("cejaExtI", sat(asim)); forma("cejaExtD", sat(-asim));
    forma("ceno", sat(ceno));
    const ojos = c.ojos ?? 1, mz = c.miraZ || 0;
    // párpado: en reposo cae un poco (sin eso el avatar mira con los ojos muy abiertos); se cierra al parpadear y al mirar abajo
    // (una emoción que entorna los ojos —feliz, pensativo— pesa la mitad que un parpadeo, que sí llega a cerrar)
    const x = Math.max(0, 0.96 - ojos), cierra = x < 0.2 ? x * 0.55 : 0.11 + (x - 0.2) * (0.89 / 0.7);
    forma("parpado", sat(0.1 + cierra + Math.max(0, -mz) * 0.5 - Math.max(0, ojos - 1) * 1.3));
    forma("ojosAbiertos", sat((ojos - 1.04) / 0.1) * 0.5);
    forma("entrecerrar", son * 0.2);
    // mirada: los ojos giran sobre sus huesos (en el marco de la cabeza)
    const my = c.miraY || 0;
    _q.setFromAxisAngle(EJE_Y, my).multiply(_q2.setFromAxisAngle(EJE_Z, mz));
    for (const o of ojosB) o.b.quaternion.copy(o.l0).multiply(_q3.copy(o.inv).multiply(_q).multiply(o.s0));
  }

  // Barba (rasgos.barba): concha pegada a la cara (los triángulos de la mandíbula y del bigote de la propia cabeza,
  // medidos desde la boca), con los mismos huesos: sigue a la cabeza y no flota.
  let barba = null;
  if (ap.barba) {
    for (const m of mallas.cabeza) {
      try {
        barba = barbaMechones(clave, m, huesos.Head, ap.barba, def);
        if (!barba) continue;
        // base: una capa pegada a la piel del mismo color (un poco más oscura) para que entre los mechones no se vea la piel
        const geo = barbaConcha(clave, m);
        if (geo) {
          const pel = col(ap.barba).multiplyScalar(0.7);
          const base = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ name: "barba-base", color: pel, roughness: 0.95, vertexColors: true }));
          base.position.copy(m.position); base.quaternion.copy(m.quaternion); base.scale.copy(m.scale);
          m.parent.add(base); base.bind(sk, m.bindMatrix); base.frustumCulled = false;
        }
        break;
      } catch (err) { console.warn(`[avatares] sin barba para «${clave}»`, err); barba = null; }
    }
  }
  return { clave, grupo: caja, medidas, seguir, cara, huesos, mallas, conchas, barba, materiales: [mCuerpo, mCabeza, mPelo].filter(Boolean) };
}
