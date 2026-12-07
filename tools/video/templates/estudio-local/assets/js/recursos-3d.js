/* Recursos de archivo de los visuales 3D: HDRI, modelos GLB/FBX, texturas, tablas de color (LUT) y fuentes 3D.
 *
 * Las escenas se arman de forma síncrona, así que todo archivo se carga ANTES:
 *   1. Cada módulo declara lo que necesita, al importarse:   registrar((plan) => ["assets/hdri/estudio.hdr", …]);
 *   2. visuales-3d.js espera                                 await precargar(plan);
 *   3. Al armar la escena se lee ya cargado                  const tex = recurso("assets/hdri/estudio.hdr");
 *
 * Las rutas son relativas a la página (assets/…): valen igual en el render de HyperFrames y en la vista previa.
 * Si un archivo falta o falla, recurso() devuelve null y el módulo debe seguir con su versión por código:
 * un recurso nunca puede dejar un video sin render.
 */
import * as THREE from "three";

const proveedores = [];
const cache = new Map();      // ruta → recurso cargado, o null si falló
const ADDONS = "three/addons/";

/** Declara recursos: fn(plan) devuelve una lista de rutas (puede repetir; se cargan una vez). */
export function registrar(fn) { proveedores.push(fn); }

/** El recurso ya cargado (textura, { scene, animations } de un GLB, Group de un FBX, fuente…) o null. */
export function recurso(ruta) { return cache.get(ruta) ?? null; }

const url = (ruta) => new URL(ruta, document.baseURI).href;

// Un cargador por extensión. Los addons se importan sólo si hacen falta.
const CARGAR = {
  async hdr(ruta) {
    const { RGBELoader } = await import(ADDONS + "loaders/RGBELoader.js");
    const t = await new RGBELoader().loadAsync(url(ruta));
    t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  },
  async exr(ruta) {
    const { EXRLoader } = await import(ADDONS + "loaders/EXRLoader.js");
    const t = await new EXRLoader().loadAsync(url(ruta));
    t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  },
  // GLB/GLTF: espera también sus texturas (el gestor avisa cuando no queda nada pendiente).
  async glb(ruta) {
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import(ADDONS + "loaders/GLTFLoader.js"), import(ADDONS + "loaders/DRACOLoader.js")]);
    return conGestor((gestor) => {
      const draco = new DRACOLoader(gestor).setDecoderPath(url("assets/lib/addons/libs/draco/"));
      return new GLTFLoader(gestor).setDRACOLoader(draco).loadAsync(url(ruta));
    });
  },
  async fbx(ruta) {
    const { FBXLoader } = await import(ADDONS + "loaders/FBXLoader.js");
    return conGestor((gestor) => new FBXLoader(gestor).loadAsync(url(ruta)));
  },
  async cube(ruta) {
    const { LUTCubeLoader } = await import(ADDONS + "loaders/LUTCubeLoader.js");
    return new LUTCubeLoader().loadAsync(url(ruta));
  },
  async json(ruta) {            // fuente 3D (typeface.json) para TextGeometry
    const { FontLoader } = await import(ADDONS + "loaders/FontLoader.js");
    return new FontLoader().loadAsync(url(ruta));
  },
  async imagen(ruta) { return new THREE.TextureLoader().loadAsync(url(ruta)); },
};
CARGAR.gltf = CARGAR.glb;
for (const ext of ["png", "jpg", "jpeg", "webp"]) CARGAR[ext] = CARGAR.imagen;

// Carga con un LoadingManager propio y resuelve cuando terminó todo lo que el archivo pidió (texturas incluidas).
function conGestor(cargar) {
  return new Promise((resolver, rechazar) => {
    const gestor = new THREE.LoadingManager();
    let resultado, listo = false, enVuelo = 0;
    const cerrar = () => { if (listo && enVuelo === 0) resolver(resultado); };
    // Cuenta propia de lo que está en vuelo: el FBX pide sus texturas y resuelve antes de que lleguen.
    const empezar = gestor.itemStart.bind(gestor), terminar = gestor.itemEnd.bind(gestor);
    gestor.itemStart = (u) => { enVuelo++; empezar(u); };
    gestor.itemEnd = (u) => { enVuelo--; terminar(u); cerrar(); };
    gestor.onError = (u) => console.warn(`[estudio] no cargó ${u}`);
    cargar(gestor).then((r) => { resultado = r; listo = true; cerrar(); }, rechazar);
  });
}

/** Carga todo lo que los módulos declararon para este plan. No rechaza: lo que falla queda en null. */
export async function precargar(plan) {
  const rutas = new Set();
  for (const fn of proveedores) {
    try { for (const r of fn(plan) || []) if (r) rutas.add(r); } catch (err) { console.warn("[estudio] un módulo no pudo declarar sus recursos", err); }
  }
  await Promise.all([...rutas].filter((r) => !cache.has(r)).map(async (ruta) => {
    const ext = ruta.split("?")[0].split(".").pop().toLowerCase();
    const cargar = CARGAR[ext];
    if (!cargar) { console.warn(`[estudio] no sé cargar «${ruta}»`); cache.set(ruta, null); return; }
    try { cache.set(ruta, await cargar(ruta)); } catch (err) { console.warn(`[estudio] no cargó «${ruta}»: se usa la versión por código`, err); cache.set(ruta, null); }
  }));
}
