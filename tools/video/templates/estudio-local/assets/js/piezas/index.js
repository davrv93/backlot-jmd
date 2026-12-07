/* Biblioteca de piezas 3D procedurales de Backlot Local.
 *
 *   crearPieza(id, opciones) → { grupo, id, nombre, familia, caja, tamano, agarre, superficie, luz, triangulos, mover }
 *     opciones: { color, color2, semilla, escala, luz: true (agrega la PointLight), parametros: {...} }
 *     · grupo: THREE.Group en metros, origen en el centro de la base, +Z adelante. Las mallas comparten
 *       geometría y material con las demás copias de la misma pieza (caché): llamarla muchas veces cuesta poco.
 *     · agarre: { pos: [x, y, z], eje: [x, y, z] } punto donde la mano la toma (null si no se lleva en la mano).
 *     · superficie: { y, ancho, fondo } donde se apoyan otras piezas (mesa, estante, mostrador) o null.
 *     · luz: { color, intensidad, distancia, pos } o null. Con opciones.luz = true se agrega una PointLight sin sombra.
 *     · mover(t): parpadeo de la llama (si la pieza tiene luz encendida); función pura de t.
 *   LISTA        entradas del catálogo ({ id, familia, nombre, sinonimos, descripcion, categoria, se_une_a, parametros, area })
 *   buscarPieza(texto) → id o null (por id, nombre o sinónimo, sin tildes)
 *   FAMILIAS     generadores por familia: (b: Armado, p: parámetros, R: rng) → void
 * Determinista: el azar sale de rng(hash(id) ^ semilla).
 */
import { THREE, Armado, rng, hashTexto } from "./base.js";
import * as hogar from "./hogar.js";
import * as cocina from "./cocina.js";
import * as oficina from "./oficina.js";
import * as herramientas from "./herramientas.js";
import * as comida from "./comida.js";
import * as frutas from "./frutas.js";
import * as plantas from "./plantas.js";
import * as animales from "./animales.js";
import * as vehiculos from "./vehiculos.js";
import * as ciudad from "./ciudad.js";
import * as mercado from "./mercado.js";
import * as deportes from "./deportes.js";
import * as juguetes from "./juguetes.js";
import * as musica from "./musica.js";
import * as camping from "./camping.js";
import * as granja from "./granja.js";
import * as clima from "./clima.js";
import * as luces from "./luces.js";
import * as biblia from "./biblia.js";

const AREAS = { hogar, cocina, oficina, herramientas, comida, frutas, plantas, animales, vehiculos, ciudad, mercado, deportes, juguetes, musica, camping, granja, clima, luces, biblia };

export const FAMILIAS = {};
export const LISTA = [];
const POR_ID = new Map();
for (const [area, mod] of Object.entries(AREAS)) {
  for (const [f, fn] of Object.entries(mod.FAMILIAS || {})) {
    if (FAMILIAS[f]) console.warn(`[piezas] familia repetida: ${f} (${area})`);
    FAMILIAS[f] = fn;
  }
  for (const e of mod.PIEZAS || []) {
    if (POR_ID.has(e.id)) { console.warn(`[piezas] id repetido: ${e.id} (${area})`); continue; }
    const entrada = { ...e, area };
    POR_ID.set(e.id, entrada);
    LISTA.push(entrada);
  }
}

const sinTildes = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[_-]+/g, " ").trim();
const INDICE = new Map();
for (const e of LISTA) for (const n of [e.id, e.nombre, ...(e.sinonimos || [])]) { const c = sinTildes(n); if (!INDICE.has(c)) INDICE.set(c, e.id); }
/** id de la pieza que corresponde a un texto («lámpara de aceite», «oil lamp», «lampara_aceite») o null */
export function buscarPieza(texto) {
  if (!texto) return null;
  if (POR_ID.has(texto)) return texto;
  return INDICE.get(sinTildes(texto)) || null;
}
export const infoPieza = (id) => POR_ID.get(id) || null;

const HECHAS = new Map();
function armar(e, opciones) {
  const p = { ...e.parametros, ...(opciones.parametros || {}) };
  if (opciones.color) p.color = opciones.color;
  if (opciones.color2) p.color2 = opciones.color2;
  const semilla = opciones.semilla | 0;
  const clave = e.id + "|" + semilla + "|" + JSON.stringify(p);
  let h = HECHAS.get(clave);
  if (h) return h;
  const b = new Armado();
  FAMILIAS[e.familia](b, p, rng((hashTexto(e.id) ^ Math.imul(semilla, 2654435761)) >>> 0));
  const r = b.fin();
  // La base siempre en y = 0 (las familias ya arman centradas en x/z).
  const dy = Number.isFinite(r.caja.min.y) ? -r.caja.min.y : 0;
  if (Math.abs(dy) > 1e-5) {
    for (const m of r.mallas) { m.geo.translate(0, dy, 0); m.geo.computeBoundingBox(); m.geo.computeBoundingSphere(); }
    r.caja.translate(new THREE.Vector3(0, dy, 0));
  }
  const sube = (v) => (v ? [v[0], v[1] + dy, v[2]] : v);
  h = {
    mallas: r.mallas, caja: r.caja, tri: r.tri,
    agarre: b.agarre ? { pos: sube(b.agarre.pos), eje: b.agarre.eje || [0, 1, 0] } : null,
    superficie: b.superficie ? { ...b.superficie, y: b.superficie.y + dy } : null,
    luz: b.luz ? { ...b.luz, pos: sube(b.luz.pos) } : null,
  };
  HECHAS.set(clave, h);
  return h;
}

/** Crea una pieza del catálogo. Devuelve null (y avisa) si el id no existe. */
export function crearPieza(id, opciones = {}) {
  const e = POR_ID.get(id) || POR_ID.get(buscarPieza(id));
  if (!e) { console.warn(`[piezas] no existe: ${id}`); return null; }
  const h = armar(e, opciones);
  const s = opciones.escala || 1;
  const grupo = new THREE.Group();
  grupo.name = "pieza:" + e.id;
  for (const { geo, mat } of h.mallas) {
    const k = new THREE.Mesh(geo, mat);
    k.castShadow = !mat.transparent && !(mat.emissiveIntensity > 1);
    k.receiveShadow = !mat.transparent;
    grupo.add(k);
  }
  if (s !== 1) grupo.scale.setScalar(s);
  const esc = (v) => (v ? v.map((x) => x * s) : v);
  const caja = h.caja.clone();
  caja.min.multiplyScalar(s);
  caja.max.multiplyScalar(s);
  const tam = caja.getSize(new THREE.Vector3());
  let luz = h.luz ? { ...h.luz, pos: esc(h.luz.pos), distancia: h.luz.distancia * s } : null;
  let mover = null;
  if (luz && opciones.luz) {
    const L = new THREE.PointLight(luz.color, luz.intensidad, luz.distancia, 2);
    L.position.set(...h.luz.pos);
    L.castShadow = false;
    grupo.add(L);
    if (luz.llama) {
      const fase = (hashTexto(e.id) % 100) / 17 + (opciones.semilla | 0);
      mover = (t) => { L.intensity = luz.intensidad * (1 + 0.09 * Math.sin(t * 13.1 + fase) + 0.05 * Math.sin(t * 29.7 + fase * 2) + 0.03 * Math.sin(t * 7.3)); };
    }
  }
  const info = {
    id: e.id, nombre: e.nombre, familia: e.familia, categoria: e.categoria, se_une_a: e.se_une_a,
    caja, tamano: [tam.x, tam.y, tam.z],
    agarre: h.agarre ? { pos: esc(h.agarre.pos), eje: h.agarre.eje } : null,
    superficie: h.superficie ? { y: h.superficie.y * s, ancho: h.superficie.ancho * s, fondo: h.superficie.fondo * s } : null,
    luz, triangulos: h.tri, mover,
  };
  grupo.userData.pieza = info;
  return { grupo, ...info };
}

/** Pone una pieza sobre la superficie de otra (taza sobre mesa). dx, dz: desplazamiento en la superficie. */
export function ponerSobre(pieza, base, dx = 0, dz = 0) {
  const y = base.superficie ? base.superficie.y : base.tamano[1];
  pieza.grupo.position.set(base.grupo.position.x + dx, base.grupo.position.y + y, base.grupo.position.z + dz);
  return pieza;
}
