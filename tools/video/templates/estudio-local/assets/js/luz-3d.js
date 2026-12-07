/* Luz de interiores y de producto de Backlot Local: entornos HDRI (fotos de 360° de estudios y salas reales, CC0),
 * cajas de luz (RectAreaLight) y los muebles de archivo de las salas. Lo usan cine-3d.js y objetos-3d.js.
 * Contrato: backlot/local/3D.md.
 *
 *   entorno(id)                         HDRI ya cargado → { textura (PMREM), media, azimut } o null si el archivo falta
 *   ponerEntorno(escena, h, nivel, az)  lo pone de entorno de la escena, girado para que su luz principal venga de az
 *   cajaDeLuz(escena, o)                una caja de luz (RectAreaLight); cuántas van lo decide quien llama con AJUSTES_LUZ
 *   estudioProducto(escena, e, o)       luz de foto de producto para los visuales sueltos (o null → usar luces() de nucleo)
 *   acabarProducto(escena, post)        sombras y userData.post de un visual suelto que puso su propia luz
 *   piezasMueble(id, o)                 mallas de un mueble de archivo listas para un lote, o null → mueble por código
 *
 * Reglas: el PMREM de cada HDRI se arma UNA vez (al armar la escena, nunca por cuadro) y todo lo demás es fijo o
 * función de t. Si un archivo no cargó, recurso() da null y cada función devuelve null: quien llama sigue con
 * lo que ya hacía por código (entornoEstudio(), entornoInterior(), los muebles de cajas).
 *
 * Costo en el render por software: cambiar el mapa de entorno no cuesta nada por cuadro (los materiales ya lo leían);
 * cada RectAreaLight sí suma cuentas en cada píxel de material Standard/Physical, así que van pocas y las del techo
 * sólo en «alta».
 */
import { THREE, P, renderer, CALIDAD, col, sombraSuave, prepararSombras } from "./nucleo-3d.js";
import { registrar, recurso } from "./recursos-3d.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";

const PI = Math.PI;
// hdri: entornos de archivo · muebles: muebles de archivo · cajas: cajas de luz en los visuales sueltos (el producto ocupa
// poca pantalla: baratas) · cajasCine: cuántas cajas de luz en el set «estudio» (ahí cada una se paga en toda la pantalla)
// · cajasTecho: luminarias del techo de la oficina como luces de área · tope: recorte de los puntos más brillantes
// del HDRI, en veces su media (sin recorte, una bombilla de 3000 nits deja chispas en cada reflejo y dispara el resplandor)
// · focoMedio: pedir profundidad de campo también en el plano medio (el paso de desenfoque de visuales-3d.js cuesta cerca
// de un 25 % en los cuadros que lo usan; con false sólo lo piden el primer plano, el sobre el hombro y los de objeto)
const MIOS = {
  vista: { hdri: true, muebles: true, cajas: true, cajasCine: 1, cajasTecho: false, tope: 40, focoMedio: true },
  final: { hdri: true, muebles: true, cajas: true, cajasCine: 1, cajasTecho: false, tope: 40, focoMedio: true },
  alta: { hdri: true, muebles: true, cajas: true, cajasCine: 2, cajasTecho: true, tope: 40, focoMedio: true },
}[CALIDAD];
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES);   // lets a test force a variant
export const AJUSTES_LUZ = MIOS;

// ── Entornos HDRI ─────────────────────────────────────────────────────────
// Fuente y licencia de cada archivo: assets/hdri/LICENCIAS.txt.
export const HDRI = {
  estudio_suave: "assets/hdri/estudio_suave.hdr",           // set blanco con softboxes y paraguas: luz pareja
  estudio_contraste: "assets/hdri/estudio_contraste.hdr",   // set con fondo negro y dos cajas: reflejos marcados
  aula_dia: "assets/hdri/aula_dia.hdr",                     // cuarto blanco con sol por la ventana
  oficina: "assets/hdri/oficina.hdr",                       // oficina con ventanas y luces de techo
  sala_calida: "assets/hdri/sala_calida.hdr",               // cuarto con lámparas tibias y una ventana
  auditorio: "assets/hdri/auditorio.hdr",                   // teatro: sala en penumbra y escenario iluminado
};
export const LUGARES_INTERIOR = ["aula", "oficina", "estudio", "auditorio", "sala"];
const LUZ_DE_LUGAR = { aula: "aula_dia", oficina: "oficina", estudio: "estudio_suave", auditorio: "calida", sala: "calida" };
const LUCES_CINE = ["estudio_suave", "aula_dia", "oficina", "calida", "dramatica", "producto"];
/** La luz de una escena de cine: la que pide el plan si existe, o la propia del lugar. */
export const luzDeCine = (lugar, luz) => (LUCES_CINE.includes(luz) ? luz : LUZ_DE_LUGAR[lugar] || "estudio_suave");
/** Qué HDRI le toca a una escena de cine: manda el lugar; la luz pedida lo cambia cuando no es la del lugar. */
export function hdriDeCine(lugar, luz) {
  const z = luzDeCine(lugar, luz);
  if (lugar === "estudio") return z === "producto" || z === "dramatica" ? "estudio_contraste" : "estudio_suave";
  if (lugar === "auditorio") return "auditorio";
  if (z === "calida" || z === "dramatica") return "sala_calida";
  if (lugar === "sala") return "aula_dia";                  // la sala con luz de día
  return lugar === "oficina" ? "oficina" : "aula_dia";
}
/** Gradación de color (userData.post.lut) de cada luz de cine. */
export const LUT_DE_LUZ = { estudio_suave: "estudio", producto: "estudio", aula_dia: "dia", oficina: "interior_frio", calida: "interior_calido", dramatica: "interior_calido" };
// Visuales sueltos que se iluminan como foto de producto.
const HDRI_DE_VISUAL = { producto: "estudio_suave", botella: "estudio_suave", podio: "estudio_suave", nudo: "estudio_contraste", cristales: "estudio_suave" };

// ── Muebles de archivo ────────────────────────────────────────────────────
// Fuente y licencia: assets/modelos/muebles/LICENCIAS.txt. En su archivo miran a +z; aquí se giran para mirar a +x
// (como los muebles por código de cine-3d.js) y se escalan a medidas de persona de 1,68 m.
//   escala [ancho, alto, fondo] sobre el modelo · giro: vuelta en Y que deja el frente en +x (π/2 si no se dice)
//   asiento: altura a la que queda la cadera sentada (m)
//   cadera: dónde va la cadera, en el eje del frente, respecto del origen del mueble (m)
const RUTA_MUEBLES = "assets/modelos/muebles/";
export const MUEBLES = {
  sillon: { archivo: "sillon.glb", escala: [1, 1, 1], asiento: 0.46, cadera: -0.08 },                  // 0,85 × 1,07 × 0,77; cojín a 0,49
  sofa: { archivo: "sofa.glb", escala: [1.4, 1.4, 1.4], asiento: 0.41, cadera: -0.08 },                 // 2,2 × 1,11 × 0,92; cojín a 0,44
  silla_escolar: { archivo: "silla_escolar.glb", escala: [0.9, 0.876, 0.9], asiento: 0.44, cadera: 0 }, // asiento a 0,44
  pupitre: { archivo: "pupitre.glb", escala: [0.9, 0.822, 0.9] },                                       // 0,64 × 0,725 × 0,49
  mesa_madera: { archivo: "mesa_madera.glb", escala: [1, 1, 1] },                                       // 1,13 × 0,80 × 0,71
  mesa_auxiliar: { archivo: "mesa_auxiliar.glb", escala: [1, 1, 1] },                                   // 0,55 × 0,55 × 0,45
  estante: { archivo: "estante.glb", escala: [1, 1, 1], giro: 0 },                                      // 1,08 × 1,56 × 0,37 (su frente ya es ±x)
  planta: { archivo: "planta.glb", escala: [1, 1, 1], tierra: [0.2, 0.33] },                            // 0,70 × 0,84; tierra: radio y altura
  suculenta: { archivo: "suculenta.glb", escala: [1, 1, 1] },                                           // 0,17 × 0,27
};
/** Muebles de archivo que usa cada lugar (lo que se declara para precargar). */
export const MUEBLES_DE_LUGAR = {
  aula: ["silla_escolar", "pupitre", "mesa_madera", "estante", "planta", "suculenta"],
  oficina: ["mesa_madera", "planta", "suculenta"],
  sala: ["sillon", "sofa", "planta", "mesa_auxiliar", "suculenta"],
  estudio: [],
  auditorio: ["planta"],
};

// Sólo se declara lo que el plan usa: cada archivo declarado se descarga antes del primer cuadro.
registrar((plan) => {
  const rutas = [];
  for (const e of (plan && plan.escenas) || []) {
    if (!e || !e.tres) continue;
    const d = e.datos || {};
    if (e.tres === "cine") {
      const c = d.cine || {};
      if (!LUGARES_INTERIOR.includes(c.lugar)) continue;
      if (MIOS.hdri) rutas.push(HDRI[hdriDeCine(c.lugar, c.luz)]);
      if (MIOS.muebles) for (const id of MUEBLES_DE_LUGAR[c.lugar] || []) rutas.push(RUTA_MUEBLES + MUEBLES[id].archivo);
    } else if (MIOS.hdri && HDRI_DE_VISUAL[e.tres] && !(d.aspecto || {}).noche) rutas.push(HDRI[HDRI_DE_VISUAL[e.tres]]);
  }
  return rutas;
});

// Lee el HDRI (una vez): su radiancia media (para que «nivel» signifique lo mismo en todos), hacia dónde está su
// luz principal (para girarlo) y recorta los puntos más brillantes. Modifica los datos antes de que suban a la GPU.
function medir(tex) {
  const img = tex.image, w = img.width, h = img.height, d = img.data;
  const medio = tex.type === THREE.HalfFloatType, lee = medio ? THREE.DataUtils.fromHalfFloat : (x) => x, pon = medio ? THREE.DataUtils.toHalfFloat : (x) => x;
  const cosLat = new Float32Array(h);
  for (let j = 0; j < h; j++) cosLat[j] = Math.cos((0.5 - (j + 0.5) / h) * PI);
  // media ponderada por ángulo sólido (los polos de la foto equirectangular pesan menos)
  let suma = 0, peso = 0;
  for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) {
    const k = (j * w + i) * 4, l = 0.2126 * lee(d[k]) + 0.7152 * lee(d[k + 1]) + 0.0722 * lee(d[k + 2]);
    suma += l * cosLat[j]; peso += cosLat[j];
  }
  const media0 = Math.max(1e-4, suma / peso), tope = media0 * MIOS.tope;
  // recorte y dirección de lo más brillante (softbox, ventana): suma de direcciones pesadas por lo que pasa de 4 medias.
  // La media que se devuelve es la de después del recorte: es la luz que de verdad queda en el entorno.
  let sx = 0, sz = 0;
  suma = 0; peso = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4;
    const r = lee(d[k]), g = lee(d[k + 1]), b = lee(d[k + 2]);
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    suma += Math.min(l, tope) * cosLat[j]; peso += cosLat[j];
    if (l <= media0 * 4) continue;
    if (l > tope) { const f = tope / l; d[k] = pon(r * f); d[k + 1] = pon(g * f); d[k + 2] = pon(b * f); }
    const fi = ((i + 0.5) / w - 0.5) * 2 * PI, p = (Math.min(l, tope) - media0 * 4) * cosLat[j];
    sx += Math.cos(fi) * p; sz += Math.sin(fi) * p;
  }
  tex.needsUpdate = true;
  // azimut con la convención de three para un equirectangular: dirección (cos fi, ·, sin fi)
  return { media: Math.max(1e-4, suma / peso), azimut: Math.atan2(sz, sx) };
}
let _pmrem = null;
const _entornos = new Map();
/** El entorno de un HDRI (por id de HDRI o por ruta): { textura, media, azimut }, o null si el archivo no está. */
export function entorno(id) {
  const ruta = HDRI[id] || id;
  if (_entornos.has(ruta)) return _entornos.get(ruta);
  let h = null;
  const tex = MIOS.hdri && ruta ? recurso(ruta) : null;
  if (tex && tex.isTexture && tex.image && tex.image.data) {
    try {
      const m = medir(tex);
      if (!_pmrem) _pmrem = new THREE.PMREMGenerator(renderer);
      h = { id, textura: _pmrem.fromEquirectangular(tex).texture, media: m.media, azimut: m.azimut };
    } catch (err) { console.warn(`[estudio] no se pudo armar el entorno «${ruta}»: se usa el de código`, err); h = null; }
  }
  _entornos.set(ruta, h);
  return h;
}
/** Pone el entorno h en la escena. nivel = radiancia media que aporta (1 ≈ un cuarto blanco bien iluminado);
 *  azimut = ángulo en planta (atan2(z, x)) del que debe venir su luz principal. Devuelve h, o null si no hay. */
export function ponerEntorno(escena, h, nivel = 0.6, azimut = null) {
  if (!h) return null;
  escena.environment = h.textura;
  escena.environmentIntensity = nivel / h.media;
  // girar el entorno en Y por θ lleva el azimut fi a fi − θ
  escena.environmentRotation.set(0, azimut == null ? 0 : h.azimut - azimut, 0);
  return h;
}

// ── Cajas de luz ──────────────────────────────────────────────────────────
let _areaLista = false;
/** Caja de luz: o = { ancho, alto, pos [x, y, z], hacia [x, y, z], intensidad, color }. No da sombra y sólo ilumina
 *  materiales Standard/Physical: siempre va junto a una luz principal con sombra. Devuelve la luz. */
export function cajaDeLuz(escena, o) {
  if (!_areaLista) { RectAreaLightUniformsLib.init(); _areaLista = true; }
  const luz = new THREE.RectAreaLight(col(o.color || "#ffffff"), o.intensidad ?? 5, o.ancho ?? 1, o.alto ?? 1);
  luz.position.set(...o.pos);
  luz.lookAt(...(o.hacia || [0, 0, 0]));
  escena.add(luz);
  return luz;
}

// ── Luz de producto (visuales sueltos) ────────────────────────────────────
/** Luz de foto de producto: entorno de estudio (HDRI), luz principal con sombra, contraluz del color de la paleta y
 *  las cajas de luz que pida el visual. o = { hdri, nivel, clave [x, y, z], claveI, hemi, contra, radioSombra, cajas }.
 *  Devuelve { clave, contra, hemi, cajas } o null (sin HDRI, o de noche): entonces el visual usa luces() de nucleo. */
export function estudioProducto(escena, e, o = {}) {
  const a = (e && e.datos && e.datos.aspecto) || {};
  if (a.noche) return null;
  const h = entorno(o.hdri || "estudio_suave");
  if (!h) return null;
  const dir = new THREE.Vector3(...(o.clave || [4, 6, 5]));
  ponerEntorno(escena, h, o.nivel ?? 0.6, Math.atan2(dir.z, dir.x));
  // el hemisferio de la paleta se queda, bajo: ata el objeto al fondo de p5
  const hemi = new THREE.HemisphereLight(col(P.claro), col(P.fondo2), o.hemi ?? 0.4);
  const clave = new THREE.DirectionalLight(0xffffff, o.claveI ?? 1.6);
  clave.position.copy(dir);
  sombraSuave(clave, o.radioSombra ?? 5, 0.6);
  const contra = new THREE.DirectionalLight(col(P.acento), o.contra ?? 1.0);
  contra.position.set(-5, 3, -4);
  escena.add(hemi, clave, contra);
  const cajas = MIOS.cajas ? (o.cajas || []).map((c) => cajaDeLuz(escena, c)) : [];
  return { hemi, clave, contra, cajas, entorno: h };
}
/** Cierra un visual suelto que puso su propia luz: sombras y lo que pide al postproceso (visuales-3d.js ya no lo toca). */
export function acabarProducto(escena, post = {}) {
  prepararSombras(escena);
  escena.userData.post = { ao: true, bloom: null, vineta: 0, exposicion: 1, lut: "estudio", foco: null, ...post };
  return escena.userData.post;
}

// ── Muebles ───────────────────────────────────────────────────────────────
const _muebles = new Map();
let _tierra = null;
/** Piezas de un mueble de archivo: [{ geo, mat, m4 }] con m4 = giro a +x · escala · nodo. Una lista por id (se comparte:
 *  no modificar las geometrías). o.escala multiplica la de la tabla (número o [ancho, alto, fondo]).
 *  null si el archivo no cargó o los muebles de archivo están apagados. */
export function piezasMueble(id, o = {}) {
  const def = MUEBLES[id];
  if (!def || !MIOS.muebles) return null;
  if (!_muebles.has(id)) {
    const g = recurso(RUTA_MUEBLES + def.archivo);
    let piezas = null;
    if (g && g.scene) {
      piezas = [];
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((k) => {
        if (!k.isMesh || !k.geometry || !k.geometry.attributes.position) return;
        const m = k.material;
        m.envMapIntensity = 1;
        if (m.alphaTest > 0) m.alphaTest = 0.4;                     // hojas recortadas: borde un poco más lleno
        // Los glTF vienen a dos caras; estos muebles son cuerpos cerrados (revisados uno por uno desde todos los lados),
        // así que basta la cara de afuera: el render por software deja de pintar el interior de cada pieza.
        else m.side = THREE.FrontSide;
        piezas.push({ geo: k.geometry, mat: m, nodo: k.matrixWorld.clone() });
      });
      if (def.tierra) {
        if (!_tierra) _tierra = new THREE.MeshStandardMaterial({ color: col("#3a2a1e"), roughness: 1, metalness: 0 });
        piezas.push({ geo: new THREE.CircleGeometry(def.tierra[0], 24).rotateX(-PI / 2), mat: _tierra, nodo: new THREE.Matrix4().makeTranslation(0, def.tierra[1], 0) });
      }
      if (!piezas.length) piezas = null;
    }
    _muebles.set(id, piezas);
  }
  const base = _muebles.get(id);
  if (!base) return null;
  const e0 = def.escala, e1 = o.escala == null ? [1, 1, 1] : Array.isArray(o.escala) ? o.escala : [o.escala, o.escala, o.escala];
  const S = new THREE.Matrix4().makeScale(e0[0] * e1[0], e0[1] * e1[1], e0[2] * e1[2]);
  const G = new THREE.Matrix4().makeRotationY(def.giro ?? PI / 2).multiply(S);
  return base.map((p) => ({ geo: p.geo, mat: p.mat, m4: G.clone().multiply(p.nodo) }));
}
