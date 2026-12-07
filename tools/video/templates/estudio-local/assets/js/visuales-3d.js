/* Visuales three.js de Backlot Local (three r170 copiado en assets/lib).
 * El runtime llama window.__estudio3d(t) desde el setter del reloj GSAP, así
 * que cada cuadro sale del mismo t que p5 y los textos. Sin loops propios,
 * sin Date ni performance.now(), sin descargas: todo se arma con primitivas.
 *
 * Cada escena puede traer datos.aspecto (lo que el pedido describe):
 *   color, color2 (partes), material {rugosidad, metal, opacidad}, escala,
 *   velocidad, suelo, arboles, noche, nieve, techo («plano» o «dos-aguas»).
 * y datos.modelo para el visual «objeto» (avión, auto, cohete, taza…).
 */
import { THREE, plan, P, canvas, renderer, vertical, camara, col, mat, asp, matPrincipal, matParte, luces, piso, etiqueta, rng, malla, CIELO, LARGO, envolver, textura, cielo, pasar, arbolito, nube,
  CALIDAD, AJUSTES, prepararSombras, entornoEstudio } from "./nucleo-3d.js";
import { MODELOS, COLOR_MODELO, METAL_MODELO } from "./modelos-3d.js";
import { MOVIMIENTOS, armarEscena } from "./acciones-3d.js";
import { OBJETOS } from "./objetos-3d.js";
import { armarCine } from "./cine-3d.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { OutputShader } from "three/addons/shaders/OutputShader.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { SimplexNoise } from "three/addons/math/SimplexNoise.js";
import { precargar } from "./recursos-3d.js";

// Archivos (HDRI, modelos, texturas, LUT) que los módulos declararon con registrar(): se cargan antes de armar nada.
await precargar(plan);

// Cada visual devuelve { escena, mover(t, e) } y pone la cámara.
const VISUALES = {
  escena: armarEscena,
  // Personajes que conversan (cine-3d.js): una sala por lugar; mover(t de la escena, e, índice).
  cine: armarCine,
  objeto(e) {
    const escena = new THREE.Scene();
    luces(escena, e);
    piso(escena, e);
    const clave = MODELOS[e.datos.modelo] ? e.datos.modelo : "regalo";
    const m1 = matPrincipal(e, COLOR_MODELO[clave] || P.claro, METAL_MODELO[clave] || {});
    const m2 = matParte(e, P.acento, { roughness: 0.35 });
    const modelo = MODELOS[clave](m1, m2, e);
    const { grupo, mover } = modelo;
    const raiz = new THREE.Group();
    raiz.add(grupo);
    raiz.scale.setScalar(asp(e).escala || 1);
    const accion = MOVIMIENTOS[asp(e).accion];
    if (accion) return accion(e, { ...modelo, raiz }, clave);
    escena.add(raiz);
    return { escena, mover(t) {
      mover(t);
      camara.position.set(Math.sin(t * 0.15) * 0.6, 0.9, vertical ? 8.4 : 7.2);
      camara.lookAt(0, 0, 0);
    } };
  },

  // producto, botella, planeta, ciudad3d, cristales, podio, casa y nudo: objetos-3d.js (materiales físicos y geometría redondeada).
  ...OBJETOS,
};

// Escenas seguidas con la misma clave comparten escena 3D y tiempo continuo.
function claveDe(e) {
  if (e.tres === "objeto") return `objeto:${e.datos.modelo}`;
  // el reparto, el vestuario, el color y el lugar de la historia también: dos tomas con la misma tupla y distinto
  // reparto no comparten armado (las iguales, como la portada y la primera toma, siguen siendo un mismo plano)
  if (e.tres === "escena") { const d = e.datos.escena || {}; return `escena:${d.actor}|${d.accion}|${d.lugar}|${d.momento}|${d.camara}|${d.color || ""}|${JSON.stringify(d.apariencia || null)}|${JSON.stringify(d.grafo || null)}`; }
  if (e.tres === "cine") return `cine:${((e.datos || {}).cine || {}).lugar}`;
  return e.tres;
}
const armados = {};
for (const e of plan.escenas) {
  const clave = claveDe(e);
  if (!e.tres || armados[clave]) continue;
  const fabrica = VISUALES[e.tres];
  if (!fabrica) { console.error(`[estudio] falta el visual 3D «${e.tres}»`); continue; }
  armados[clave] = fabrica(e);
  realzar(armados[clave].escena, e.tres);
}
const vacia = new THREE.Scene();

// Los visuales sueltos (objeto, producto, botella…) reciben sombras y reflejos de estudio.
// La escena animada (acciones-3d.js) arma su propio cielo, entorno y sombras, y deja su post en userData.post.
function realzar(escena, tipo) {
  if (!escena || escena.userData.post) return;
  prepararSombras(escena);
  const fondo = !!escena.background;            // con fondo propio el lienzo es opaco; si no, va sobre p5
  if (!escena.environment) { escena.environment = entornoEstudio(); escena.environmentIntensity = fondo ? 0.2 : 0.35; }
  // Sin bloom: con fondo claro y luz de estudio los blancos pasan el umbral y todo queda velado.
  escena.userData.post = { ao: tipo !== "planeta" && tipo !== "cristales", bloom: null, vineta: fondo ? 0.18 : 0, exposicion: 1 };
}

// ── Postproceso ───────────────────────────────────────────────────────────
// Render (MSAA en la vista previa) → oclusión ambiental (GTAO a resolución reducida, sólo calcula su mapa)
// → profundidad de campo (dos pasos a media resolución, sólo si la escena pide foco) → resplandor (bloom, sólo calcula su
// textura) → salida: un solo paso que mezcla el desenfoque, multiplica la oclusión, suma el resplandor, aplica el
// balance de color, el tono (ACES) y sRGB, la gradación, la viñeta y el grano, con antialias FXAA (versión
// «consola», 9 lecturas) dentro del mismo paso. Juntar todo en la salida ahorra pasadas de pantalla completa, que
// en el render por software (HyperFrames usa SwiftShader) pesan más que todo lo demás.
// Nada acumula entre cuadros: cada uno sale sólo de su t. Los fundidos siguen con la opacidad del lienzo.
//
// Lo que la escena pide en escena.userData.post (además de ao, bloom, vineta, grano y exposicion):
//   foco: { distancia, apertura, rango }   profundidad de campo. distancia = metros de la cámara a lo que debe salir
//         nítido (distancia real, no profundidad: vale camara.position.distanceTo(cara)); apertura 0–1 = cuánto se
//         desenfoca lo lejano (1 = un disco de radio 2 % del lado corto del cuadro); rango (opcional) = metros a
//         cada lado del foco que siguen nítidos (por defecto el 8 % de la distancia). null = todo nítido.
//   lut: nombre de la gradación (GRADOS) · lutFuerza: 0–1, cuánto se aplica (por defecto 1).
//   movimiento: false = sin desenfoque de movimiento en esa escena (sólo existe donde MIOS.muestras > 1).
//   opaco: true / false = fuerza si el lienzo se trata como opaco en la profundidad de campo (ver lienzoOpaco).
const W = plan.ancho, H = plan.alto;

// Interruptores propios de este archivo, por calidad (los comunes están en AJUSTES de nucleo-3d.js).
//   foco: escala de resolución del paso de profundidad de campo (0 = no hay) · focoLejos / focoCerca: lecturas del
//   disco propio de cada píxel y del que busca lo que está delante del foco · focoRadio: radio del desenfoque de
//   lo lejano con apertura 1, en fracción del lado corto (igual en las tres calidades: cambia la limpieza, no el aspecto)
//   grado: gradación de color por nombre
//   muestras: instantes que se acumulan por cuadro (1 = uno solo). Con más de uno, cada instante se dibuja con un
//   corrimiento de subpíxel distinto (ssaa) y en un momento distinto del obturador (movimiento), y se promedian en
//   HDR lineal antes del tono: el mismo gasto da supermuestreo y desenfoque de movimiento.
//   obturador: grados (180 = la mitad del intervalo entre cuadros, como una cámara de cine)
//   focoTrilineal: mipmaps con interpolación entre niveles (más liso y casi el doble de caro por lectura)
//   focoTipo: "half" deja las texturas del desenfoque en 16 bits (por defecto 32 si se pueden filtrar; ver TIPO_FOCO)
//   hdr32: lienzo HDR de 32 bits por canal en vez de 16 (más rápido por software; ver TIPO_HDR)
const MIOS = {
  vista: { foco: 0.5, focoLejos: 16, focoCerca: 10, focoRadio: 0.02, grado: true, muestras: 1, ssaa: false, movimiento: false, obturador: 180, hdr32: false },
  final: { foco: 0.5, focoLejos: 10, focoCerca: 6, focoRadio: 0.02, grado: true, muestras: 1, ssaa: false, movimiento: false, obturador: 180, hdr32: true },
  alta: { foco: 0.5, focoLejos: 40, focoCerca: 24, focoTrilineal: true, focoRadio: 0.02, grado: true, muestras: 8, ssaa: true, movimiento: true, obturador: 180, hdr32: true },
}[CALIDAD];
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES);   // una prueba puede forzar una variante
MIOS.muestras = Math.max(1, Math.min(64, Math.round(MIOS.muestras) || 1));
if (AJUSTES.msaa > 0) MIOS.muestras = 1;                                      // la acumulación no se mezcla con MSAA (vista previa)

// Gradaciones de color: pocas cuentas por píxel en la salida, sin textura 3D (más barato por software y sin bandas).
//   bal: balance de blancos, en lineal y antes del tono (así las luces altas se lavan solas, como en película)
//   lift / gamma / gain: sombras, medios y luces, ya en sRGB · contraste: curva en S alrededor del gris medio
//   (negativo = más plano) · sat: saturación. Todo suave: es un acabado de película, no un filtro; los tintes van
//   a sombras y luces, y los medios (la piel) casi no cambian de matiz.
const GRADOS = {
  dia: { bal: [1.012, 1.0, 0.985], lift: [-0.004, 0.0, 0.008], gamma: [1.0, 1.0, 1.0], gain: [1.012, 1.004, 0.99], contraste: 0.1, sat: 1.05 },
  atardecer: { bal: [1.055, 1.0, 0.915], lift: [0.004, -0.002, 0.014], gamma: [1.015, 1.0, 0.985], gain: [1.02, 1.0, 0.965], contraste: 0.12, sat: 1.07 },
  amanecer: { bal: [1.025, 0.995, 0.985], lift: [0.012, 0.012, 0.026], gamma: [1.02, 1.0, 1.01], gain: [1.012, 0.995, 0.985], contraste: -0.06, sat: 0.95 },
  noche: { bal: [0.93, 0.99, 1.085], lift: [-0.006, 0.0, 0.016], gamma: [0.975, 0.99, 1.02], gain: [1.0, 1.0, 1.0], contraste: 0.1, sat: 0.84 },
  nublado: { bal: [0.985, 1.0, 1.02], lift: [0.014, 0.016, 0.02], gamma: [1.0, 1.0, 1.0], gain: [0.985, 0.99, 0.995], contraste: -0.1, sat: 0.86 },
  interior_calido: { bal: [1.045, 1.0, 0.925], lift: [0.004, 0.0, 0.004], gamma: [1.01, 1.0, 0.99], gain: [1.012, 1.0, 0.975], contraste: 0.05, sat: 1.02 },
  interior_frio: { bal: [0.97, 1.0, 1.04], lift: [0.0, 0.004, 0.012], gamma: [0.995, 1.0, 1.005], gain: [0.992, 1.0, 1.008], contraste: 0.06, sat: 0.94 },
  estudio: { bal: [1.0, 1.0, 1.0], lift: [-0.006, -0.006, -0.006], gamma: [1.0, 1.0, 1.0], gain: [1.015, 1.015, 1.015], contraste: 0.09, sat: 1.04 },
};
// «neutro» es, a propósito, no tocar nada: no cuesta ni un píxel.
const gradoDe = (nombre) => (MIOS.grado && typeof nombre === "string" && Object.prototype.hasOwnProperty.call(GRADOS, nombre) ? GRADOS[nombre] : null);

// El ruido de la eliminación de ruido de GTAO sale de un SimplexNoise con semilla fija (el original usa Math.random).
class GTAOFijo extends GTAOPass {
  generateNoise(size = 64) {
    let s = 0x9e3779b9;
    const simplex = new SimplexNoise({ random: () => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return s / 4294967296; } });
    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) {
      const k = (i * size + j) * 4;
      data[k] = (simplex.noise(i, j) * 0.5 + 0.5) * 255;
      data[k + 1] = (simplex.noise(i + size, j) * 0.5 + 0.5) * 255;
      data[k + 2] = (simplex.noise(i, j + size) * 0.5 + 0.5) * 255;
      data[k + 3] = (simplex.noise(i + size, j + size) * 0.5 + 0.5) * 255;
    }
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }
  // El G-buffer no dibuja cielo, partículas, halos ni lo muy transparente; tampoco vuelve a calcular las sombras.
  overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      cache.set(o, o.visible);
      const m = o.material;
      if (o.isPoints || o.isLine || o.isSprite || o.userData.sinAO || (m && !Array.isArray(m) && (m.isShadowMaterial || (m.transparent && (m.opacity < 0.85 || m.depthWrite === false))))) o.visible = false;
    });
  }
  renderOverride(renderer, ...resto) {
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    super.renderOverride(renderer, ...resto);
    renderer.shadowMap.autoUpdate = auto;
  }
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w * AJUSTES.ao)), Math.max(1, Math.round(h * AJUSTES.ao))); }
}
// El resplandor sin su mezcla final: la salida suma la textura (mismo render que UnrealBloomPass de r170, sin el último paso).
class BloomTextura extends UnrealBloomPass {
  render(renderer, writeBuffer, readBuffer) {
    renderer.getClearColor(this._oldClearColor);
    this.oldClearAlpha = renderer.getClearAlpha();
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);
    this.highPassUniforms.tDiffuse.value = readBuffer.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    this.fsQuad.material = this.materialHighPassFilter;
    renderer.setRenderTarget(this.renderTargetBright);
    renderer.clear();
    this.fsQuad.render(renderer);
    let entrada = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      this.fsQuad.material = m;
      m.uniforms.colorTexture.value = entrada.texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      renderer.clear();
      this.fsQuad.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      renderer.clear();
      this.fsQuad.render(renderer);
      entrada = this.renderTargetsVertical[i];
    }
    this.fsQuad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    renderer.clear();
    this.fsQuad.render(renderer);
    renderer.setClearColor(this._oldClearColor, this.oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }
  get textura() { return this.renderTargetsHorizontal[0].texture; }
  setSize(w, h) { super.setSize(Math.round(w * AJUSTES.bloom), Math.round(h * AJUSTES.bloom)); }
}

// ── La escena: un instante, o varios acumulados (supermuestreo + desenfoque de movimiento) ──
// Con muestras > 1 dibuja la escena N veces dentro del mismo cuadro —cada una en su instante del obturador
// (alInstante(k) mueve la escena) y con su corrimiento de subpíxel— y las suma con peso 1/N en HDR lineal.
// Es una función pura de t: los N instantes salen de t y nada queda de un cuadro para el siguiente.
const VERT_PANTALLA = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }";
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
class PasoEscena extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.muestras = 1;            // cuántos instantes se acumulan
    this.jitter = false;          // corrimiento de subpíxel por instante (supermuestreo)
    this.alInstante = null;       // (k) => mueve la escena al instante k; (-1) => la devuelve al centro del cuadro. null = quieta
    this.profundidad = null;      // textura de profundidad del último render (la lee la profundidad de campo)
    this.rtMuestra = null;
    this.suma = new FullScreenQuad(new THREE.ShaderMaterial({
      name: "SumaInstantes", uniforms: { tDiffuse: { value: null }, peso: { value: 1 } }, vertexShader: VERT_PANTALLA,
      fragmentShader: "uniform sampler2D tDiffuse; uniform float peso; varying vec2 vUv; void main() { gl_FragColor = texture2D( tDiffuse, vUv ) * peso; }",
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      depthTest: false, depthWrite: false, toneMapped: false,
    }));
    this._color = new THREE.Color();
  }
  render(renderer, writeBuffer, readBuffer) {
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    const n = this.jitter || this.alInstante ? this.muestras : 1;   // sin corrimiento ni movimiento, todos los instantes serían iguales
    if (n <= 1) {
      renderer.setRenderTarget(readBuffer);
      renderer.clear();
      renderer.render(this.scene, this.camera);
      this.profundidad = readBuffer.depthTexture;
      renderer.autoClear = autoClear;
      return;
    }
    if (!this.rtMuestra) this.rtMuestra = new THREE.WebGLRenderTarget(readBuffer.width, readBuffer.height, { type: readBuffer.texture.type, depthTexture: readBuffer.depthTexture ? new THREE.DepthTexture(readBuffer.width, readBuffer.height) : null });
    const cam = this.camera, vista0 = cam.view ? { ...cam.view } : null, sombras = renderer.shadowMap.autoUpdate;
    const v = vista0 && vista0.enabled ? vista0 : { fullWidth: readBuffer.width, fullHeight: readBuffer.height, offsetX: 0, offsetY: 0, width: readBuffer.width, height: readBuffer.height };
    const alfa = renderer.getClearAlpha();
    renderer.getClearColor(this._color);
    renderer.setRenderTarget(readBuffer);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.setClearColor(this._color, alfa);
    const u = this.suma.material.uniforms;
    u.tDiffuse.value = this.rtMuestra.texture;
    u.peso.value = 1 / n;
    for (let k = 0; k < n; k++) {
      if (this.alInstante) this.alInstante(k);
      else if (k === 1) renderer.shadowMap.autoUpdate = false;       // escena quieta: las sombras del primer instante valen para todos
      if (this.jitter) cam.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX + halton(k + 1, 2) - 0.5, v.offsetY + halton(k + 1, 3) - 0.5, v.width, v.height);
      renderer.setRenderTarget(this.rtMuestra);
      renderer.clear();
      renderer.render(this.scene, cam);
      renderer.setRenderTarget(readBuffer);
      this.suma.render(renderer);
    }
    renderer.shadowMap.autoUpdate = sombras;
    if (this.jitter) { if (vista0 && vista0.enabled) cam.setViewOffset(vista0.fullWidth, vista0.fullHeight, vista0.offsetX, vista0.offsetY, vista0.width, vista0.height); else cam.clearViewOffset(); }
    if (this.alInstante) this.alInstante(-1);                          // de vuelta al centro del cuadro: la oclusión se calcula ahí
    this.profundidad = this.rtMuestra.depthTexture;
    renderer.autoClear = autoClear;
  }
  dispose() { if (this.rtMuestra) this.rtMuestra.dispose(); this.suma.material.dispose(); }
}

// ── Profundidad de campo ──────────────────────────────────────────────────
// Dos pasos a media resolución, y la salida mezcla el resultado con la imagen nítida:
//   1. «previo»: baja el color HDR a la mitad y lo deja multiplicado por su peso (0 = en foco; crece con el círculo
//      de confusión), en dos texturas: todo lo desenfocado, y sólo lo que está delante del foco. Las dos llevan
//      mipmaps: el desenfoque lee niveles ya promediados, así pocas lecturas dan un disco liso, y como lo nítido
//      pesa 0 nunca se derrama sobre el fondo (sin halo alrededor de quien está en foco).
//   2. «discos»: dos discos de lecturas por píxel.
//      · el propio: del tamaño del círculo de confusión del píxel, sobre «todo lo desenfocado».
//      · «cerca»: de tamaño fijo, sobre «lo de delante»: lo que está delante del foco se derrama sobre lo que
//        tiene detrás (el hombro desenfocado encima de quien habla).
//      Deja el color desenfocado (multiplicado por su peso) y los dos pesos: lo fuera de foco y lo que se derrama.
// El círculo de confusión sale de la distancia real a la cámara (no de la profundidad z), así lo enfocado sigue
// nítido aunque esté a un lado del cuadro. El color es premultiplicado: el alfa del lienzo se desenfoca igual.
// Con el lienzo opaco (lo normal en una escena con fondo) el alfa del color ES el peso y cada lectura es una sola
// textura; con el lienzo transparente (visuales sueltos sobre p5) el peso se lee aparte: el doble de lecturas.
const COC_GLSL = `
	uniform highp sampler2D tProf;
	uniform vec2 fPlanos;   // cerca y lejos de la cámara
	uniform vec4 fProy;     // 1 / P00, 1 / P11, P20, P21 de la proyección (con su corrimiento de vista)
	uniform vec4 fLente;    // distancia de foco, rango nítido, radio de lo lejano (px), radio máximo de lo cercano (px)
	// Círculo de confusión en píxeles del cuadro, con signo: > 0 detrás del foco, < 0 delante.
	// «p» es lo que TEX sabe leer: uv en la salida, índice de píxel (centro) en el paso previo; UV( p ) lo pasa a uv.
	float circulo( vec2 p ) {
		float d = TEX( tProf, p ).r;
		float z = fPlanos.x * fPlanos.y / ( fPlanos.y - d * ( fPlanos.y - fPlanos.x ) );
		vec2 n = ( UV( p ) * 2.0 - 1.0 + fProy.zw ) * fProy.xy;
		float rho = z * sqrt( 1.0 + dot( n, n ) );
		float s = max( abs( rho - fLente.x ) - fLente.y, 0.0 ) / rho;
		return rho > fLente.x ? fLente.z * min( s, 1.0 ) : - min( fLente.z * s, fLente.w );
	}`;
const FOCO_VERT = "precision highp float; in vec3 position; in vec2 uv; out vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }";
const focoPrevio = (opaco) => `precision highp float;
	#define TEX( t, uv ) texelFetch( t, ivec2( uv ), 0 )
	#define UV( p ) ( ( p ) * texel )
	uniform sampler2D tColor;
	uniform vec2 texel;
	in vec2 vUv;
	layout( location = 0 ) out vec4 oTodo;
	layout( location = 1 ) out vec4 oCerca;
	${opaco ? "" : "layout( location = 2 ) out vec4 oDatos;"}
	${COC_GLSL}
	void main() {
		// los cuatro píxeles del render que caen en este (leídos por su índice, sin filtro): cada uno con su propio peso
		vec2 p0 = floor( vUv / texel - 0.5 ) + 0.5, p1 = p0 + vec2( 1.0, 0.0 ), p2 = p0 + vec2( 0.0, 1.0 ), p3 = p0 + 1.0;
		vec4 c = vec4( circulo( p0 ), circulo( p1 ), circulo( p2 ), circulo( p3 ) ), a = abs( c );
		// peso proporcional al círculo (0 = en foco): promediado en un mipmap sigue diciendo cuánto se desenfoca esa zona,
		// y es lo que el paso de discos usa para decidir si esa lectura alcanza al píxel
		vec4 w = smoothstep( 0.5, 1.5, a ) * min( a / fLente.w, 1.0 ), wc = w * step( c, vec4( 0.0 ) );
		vec4 c0 = TEX( tColor, p0 ), c1 = TEX( tColor, p1 ), c2 = TEX( tColor, p2 ), c3 = TEX( tColor, p3 );
		oTodo = ( c0 * w.x + c1 * w.y + c2 * w.z + c3 * w.w ) * 0.25;
		oCerca = ( c0 * wc.x + c1 * wc.y + c2 * wc.z + c3 * wc.w ) * 0.25;
		${opaco ? "" : "oDatos = vec4( 0.0, dot( w, vec4( 0.25 ) ), dot( wc, vec4( 0.25 ) ), 1.0 );"}
	}`;
const disco = (n) => Array.from({ length: n }, (_, k) => { const r = Math.sqrt((k + 0.5) / n), a = k * 2.399963229728653; return [Math.cos(a) * r, Math.sin(a) * r, r].map((x) => x.toFixed(5)); });
function focoDiscos(nPropio, nCerca, opaco) {
  // nivel de mipmap = separación entre lecturas, en píxeles de media resolución (disco de radio R: R · √(π/n))
  const kP = (0.5 * Math.sqrt(Math.PI / nPropio)).toFixed(5), kC = (0.5 * Math.sqrt(Math.PI / nCerca)).toFixed(5);
  // Una lectura: color · peso, y el peso (el alfa del color si el lienzo es opaco; si no, de la textura de datos).
  // Del peso sale el círculo de esa zona; cuenta si alcanza al píxel (círculo ≥ distancia), todas por igual.
  const lee = (tex, nivel, canal) => `t = textureLod( ${tex}, uv, ${nivel} ); a = ${opaco ? "t.a" : `textureLod( tDatos, uv, ${nivel} ).${canal}`};`;
  const propio = disco(nPropio).map(([x, y, r]) => `		uv = vUv + vec2( ${x}, ${y} ) * rc * texel; ${lee("tTodo", "nivel", "g")} w = smoothstep( max( ${r} * rc - e, 0.0 ), ${r} * rc + e, a * fLente.w ); acum += t / max( a, 1e-6 ) * w; peso += w;`).join("\n");
  const cerca = disco(nCerca).map(([x, y, r]) => `		uv = vUv + vec2( ${x}, ${y} ) * fLente.w * texel; ${lee("tCerca", "nivelC", "b")} w = smoothstep( max( ${r} * fLente.w - eC, 0.0 ), ${r} * fLente.w + eC, a * fLente.w ); cAcum += t / max( a, 1e-6 ) * w; cPeso += w;`).join("\n");
  return `precision highp float;
	uniform sampler2D tTodo;
	uniform sampler2D tCerca;
	${opaco ? "" : "uniform sampler2D tDatos;"}
	uniform vec2 texel;
	uniform vec4 fLente;
	in vec2 vUv;
	layout( location = 0 ) out vec4 oColor;
	layout( location = 1 ) out vec2 oFactor;
	void main() {
		vec2 uv; vec4 t; float a, w;
		// el círculo del propio píxel sale de su peso (peso = círculo / radio máximo)
		uv = vUv; ${lee("tTodo", "0.0", "g")}
		float rc = a * fLente.w;
		float nivel = log2( max( rc * ${kP}, 1.0 ) ), nivelC = log2( max( fLente.w * ${kC}, 1.0 ) );
		// cada lectura ya es el promedio de su zona (mipmap): el corte «¿su círculo me alcanza?» se ablanda otro tanto
		float e = max( exp2( nivel ), 1.0 ), eC = max( exp2( nivelC ), 1.0 );
		// la lectura del centro sale del mismo nivel que las demás (si no, deja una copia nítida debajo del desenfoque)
		uv = vUv; ${lee("tTodo", "nivel", "g")}
		float peso = step( 1e-6, a ), cPeso = 0.0;
		vec4 acum = t / max( a, 1e-6 ) * peso, cAcum = vec4( 0.0 );
${propio}
${cerca}
		float fA = smoothstep( 0.5, 2.5, rc ) * step( 1e-4, peso );
		// lo de delante se derrama el doble de lo que cubre: en su borde ya tapa del todo, y se apaga hacia fuera
		float alfaC = clamp( 2.0 * cPeso / ${nCerca.toFixed(1)}, 0.0, 1.0 );
		alfaC = alfaC * alfaC * ( 3.0 - 2.0 * alfaC );
		// color ya multiplicado por su peso: al ampliar, los píxeles nítidos (peso 0) no ensucian el desenfoque
		oColor = acum / max( peso, 1e-4 ) * fA * ( 1.0 - alfaC ) + cAcum / max( cPeso, 1e-4 ) * alfaC;
		oFactor = vec2( fA * ( 1.0 - alfaC ), alfaC );
	}`;
}
// Las texturas del desenfoque van en coma flotante de 32 bits cuando se pueden filtrar: por software, leer una de
// 16 bits cuesta casi el doble (hay que convertir cada texel), y aquí todo son lecturas. focoTipo: «half» lo impide.
const TIPO_FOCO = MIOS.focoTipo !== "half" && renderer.extensions.has("OES_texture_float_linear") ? THREE.FloatType : THREE.HalfFloatType;
class PasoFoco extends Pass {
  constructor(escala, nPropio, nCerca) {
    super();
    this.needsSwap = false;
    this.escala = escala;
    this.opaco = true;             // lo decide renderizar() en cada cuadro, según la escena
    this.tam = [1, 1];
    this.cuentas = [nPropio, nCerca];
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: TIPO_FOCO, count: 2, depthBuffer: false });
    this.rt.textures[1].format = THREE.RGFormat;          // los dos pesos: dos canales
    this.uniforms = { tColor: { value: null }, tProf: { value: null }, texel: { value: new THREE.Vector2(1 / W, 1 / H) },
      fPlanos: { value: new THREE.Vector2(0.1, 200) }, fProy: { value: new THREE.Vector4(1, 1, 0, 0) }, fLente: { value: new THREE.Vector4(1, 0, 0, 0) } };
    this.variantes = {};           // por lienzo opaco o transparente: { rt, previo, discos }, armadas al primer uso
    this.fsQuad = new FullScreenQuad(null);
    this.fuente = null;            // el paso de la escena: de ahí sale la profundidad
  }
  variante(opaco) {
    if (!this.variantes[opaco]) {
      const filtro = MIOS.focoTrilineal ? THREE.LinearMipmapLinearFilter : THREE.LinearMipmapNearestFilter;   // el trilineal cuesta casi el doble por software
      // lienzo opaco: dos texturas (el alfa del color es el peso); transparente: una tercera con los pesos
      const rt = new THREE.WebGLRenderTarget(this.tam[0], this.tam[1], { type: TIPO_FOCO, count: opaco ? 2 : 3, depthBuffer: false, generateMipmaps: true, minFilter: filtro });
      const base = { glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: FOCO_VERT }, u = this.uniforms;
      const previo = new THREE.RawShaderMaterial({ ...base, name: opaco ? "FocoPrevioOpaco" : "FocoPrevio", uniforms: u, fragmentShader: focoPrevio(opaco) });
      const discos = new THREE.RawShaderMaterial({ ...base, name: opaco ? "FocoDiscosOpaco" : "FocoDiscos", fragmentShader: focoDiscos(this.cuentas[0], this.cuentas[1], opaco),
        uniforms: { tTodo: { value: rt.textures[0] }, tCerca: { value: rt.textures[1] }, tDatos: { value: rt.textures[2] || null }, texel: u.texel, fLente: u.fLente } });
      this.variantes[opaco] = { rt, previo, discos };
    }
    return this.variantes[opaco];
  }
  get color() { return this.rt.textures[0]; }
  get factor() { return this.rt.textures[1]; }
  setSize(w, h) {
    this.tam = [Math.max(1, Math.round(w * this.escala)), Math.max(1, Math.round(h * this.escala))];
    this.rt.setSize(...this.tam);
    for (const v of Object.values(this.variantes)) v.rt.setSize(...this.tam);
  }
  render(renderer, writeBuffer, readBuffer) {
    const v = this.variante(!!this.opaco);
    this.uniforms.tColor.value = readBuffer.texture;
    this.uniforms.tProf.value = this.fuente.profundidad;
    this.fsQuad.material = v.previo;
    renderer.setRenderTarget(v.rt);
    this.fsQuad.render(renderer);
    this.fsQuad.material = v.discos;
    renderer.setRenderTarget(this.rt);
    this.fsQuad.render(renderer);
  }
  dispose() { this.rt.dispose(); for (const v of Object.values(this.variantes)) { v.rt.dispose(); v.previo.dispose(); v.discos.dispose(); } }
}

// ── Salida ────────────────────────────────────────────────────────────────
// El OutputShader de three (tono + sRGB) con todo lo demás dentro del mismo paso. Cada combinación de piezas
// (FXAA, FOCO, GRADO) es un shader aparte que se compila la primera vez que hace falta: lo que una escena no pide,
// no cuesta nada (un «if» con un uniforme no garantiza que el render por software se salte ese trabajo).
const SALIDA_FRAG = OutputShader.fragmentShader
  .replace("gl_FragColor = texture2D( tDiffuse, vUv );", `gl_FragColor = muestra( vUv );
			#ifdef FOCO
				// profundidad de campo: el desenfoque de media resolución entra donde el píxel está fuera de foco
				// (su propio círculo, a resolución completa) o donde algo de delante se derrama encima (el factor).
				// El factor trae dos pesos: .r lo que está fuera de foco (del mismo lado) y .g lo de delante que se derrama.
				// Lo primero se vuelve a decidir aquí con la profundidad a resolución completa (si no, el borde de lo
				// nítido sale mordido en escalones de dos píxeles); lo segundo se acepta tal cual, porque cae encima.
				vec2 fb = texture2D( tFocoF, vUv ).rg;
				float fr = abs( circulo( vUv ) ), fp = smoothstep( 0.5, 2.5, fr );
				float fT = fb.r + fb.g, ff = fT > 0.02 ? fp * ( 1.0 - fb.g ) + fb.g : 0.0;
				gl_FragColor = gl_FragColor * ( 1.0 - ff ) + texture2D( tFoco, vUv ) * ( ff / max( fT, 0.02 ) );
				// la oclusión también se abre donde hay desenfoque (dos lecturas en diagonal, separadas según el círculo)
				vec2 fo = texel * ( 0.7 * fr * ff );
				float oclu = 0.5 * ( texture2D( tAO, vUv + fo ).r + texture2D( tAO, vUv - fo ).r );
			#else
				float oclu = texture2D( tAO, vUv ).r;
			#endif
			gl_FragColor.rgb *= mix( 1.0, clamp( oclu, 0.0, 1.0 ), aoFuerza );
			gl_FragColor.rgb += texture2D( tBloom, vUv ).rgb * bloomFuerza;
			#ifdef GRADO
				gl_FragColor.rgb *= gBal;
			#endif`)
  .replace("uniform sampler2D tDiffuse;", `uniform sampler2D tDiffuse;
		uniform sampler2D tAO; uniform float aoFuerza; uniform sampler2D tBloom; uniform float bloomFuerza;
		uniform float vineta; uniform float grano; uniform float semilla; uniform float aspecto; uniform vec2 texel;
		#ifdef FOCO
			#define TEX texture2D
			#define UV( p ) ( p )
			uniform sampler2D tFoco; uniform sampler2D tFocoF;
			${COC_GLSL}
		#endif
		#ifdef GRADO
			uniform vec3 gBal; uniform vec3 gLift; uniform vec3 gGamma; uniform vec3 gGain; uniform float gContraste; uniform float gSat;
		#endif
		float lumaP( vec3 c ) { float l = dot( c, vec3( 0.299, 0.587, 0.114 ) ); return l / ( 1.0 + l ); }
		// FXAA «consola» (la de three.js antes de r155, MIT) sobre el color HDR, con luma perceptual.
		vec4 muestra( vec2 uv ) {
		#ifdef FXAA
			vec4 cM = texture2D( tDiffuse, uv );
			float lNW = lumaP( texture2D( tDiffuse, uv + vec2( -0.5, -0.5 ) * texel ).rgb ), lNE = lumaP( texture2D( tDiffuse, uv + vec2( 0.5, -0.5 ) * texel ).rgb );
			float lSW = lumaP( texture2D( tDiffuse, uv + vec2( -0.5, 0.5 ) * texel ).rgb ), lSE = lumaP( texture2D( tDiffuse, uv + vec2( 0.5, 0.5 ) * texel ).rgb );
			float lM = lumaP( cM.rgb ), lMin = min( lM, min( min( lNW, lNE ), min( lSW, lSE ) ) ), lMax = max( lM, max( max( lNW, lNE ), max( lSW, lSE ) ) );
			if ( lMax - lMin < max( 0.0312, lMax * 0.125 ) ) return cM;
			vec2 dir = vec2( -( ( lNW + lNE ) - ( lSW + lSE ) ), ( lNW + lSW ) - ( lNE + lSE ) );
			float reduce = max( ( lNW + lNE + lSW + lSE ) * 0.03125, 1.0 / 128.0 );
			dir = clamp( dir / ( min( abs( dir.x ), abs( dir.y ) ) + reduce ), -8.0, 8.0 ) * texel;
			vec4 a = 0.5 * ( texture2D( tDiffuse, uv + dir * ( 1.0 / 3.0 - 0.5 ) ) + texture2D( tDiffuse, uv + dir * ( 2.0 / 3.0 - 0.5 ) ) );
			vec4 b = a * 0.5 + 0.25 * ( texture2D( tDiffuse, uv - dir * 0.5 ) + texture2D( tDiffuse, uv + dir * 0.5 ) );
			float lB = lumaP( b.rgb );
			return ( lB < lMin || lB > lMax ) ? a : b;
		#else
			return texture2D( tDiffuse, uv );
		#endif
		}
		float azar( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }`)
  .replace(/(#ifdef SRGB_TRANSFER[\s\S]*?#endif)/, `$1
			#ifdef GRADO
				// gradación en sRGB, sobre el color sin premultiplicar (el lienzo puede ser transparente)
				float ga = max( gl_FragColor.a, 1e-4 );
				vec3 gc = clamp( gl_FragColor.rgb / ga, 0.0, 1.0 );
				gc = pow( max( gc * gGain + gLift * ( 1.0 - gc ), 0.0 ), 1.0 / gGamma );
				gc = mix( gc, gc * gc * ( 3.0 - 2.0 * gc ), gContraste );
				gc = mix( vec3( dot( gc, vec3( 0.2126, 0.7152, 0.0722 ) ) ), gc, gSat );
				gl_FragColor.rgb = clamp( gc, 0.0, 1.0 ) * gl_FragColor.a;
			#endif
			vec2 q = ( vUv - 0.5 ) * vec2( aspecto, 1.0 ) / max( aspecto, 1.0 );
			gl_FragColor.rgb *= 1.0 - vineta * smoothstep( 0.25, 0.75, length( q ) * 1.15 );
			// grano/dither triangular: cambia en cada cuadro pero es fijo para cada t (semilla = f(t))
			float n = azar( gl_FragCoord.xy + semilla ) + azar( gl_FragCoord.yx * 1.37 + semilla * 0.61 ) - 1.0;
			gl_FragColor.rgb += n * grano / 255.0 * gl_FragColor.a;
			gl_FragColor.rgb = clamp( min( gl_FragColor.rgb, vec3( gl_FragColor.a ) ), 0.0, 1.0 ); // premultiplicado: sin color donde el lienzo es transparente`);
if (!SALIDA_FRAG.includes("vineta * smoothstep") || !SALIDA_FRAG.includes("aoFuerza )") || !SALIDA_FRAG.includes("vec4 muestra(")) console.warn("[estudio] el OutputShader cambió: sin oclusión, resplandor, foco, gradación, viñeta ni grano");
const BLANCO = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), NEGRO = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
BLANCO.needsUpdate = NEGRO.needsUpdate = true;
const TONOS = { [THREE.LinearToneMapping]: "LINEAR_TONE_MAPPING", [THREE.ReinhardToneMapping]: "REINHARD_TONE_MAPPING", [THREE.CineonToneMapping]: "CINEON_TONE_MAPPING",
  [THREE.ACESFilmicToneMapping]: "ACES_FILMIC_TONE_MAPPING", [THREE.AgXToneMapping]: "AGX_TONE_MAPPING", [THREE.NeutralToneMapping]: "NEUTRAL_TONE_MAPPING" };
class SalidaAcabado extends Pass {
  constructor() {
    super();
    // Los mismos uniformes para todas las variantes del shader.
    this.uniforms = { tDiffuse: { value: null }, toneMappingExposure: { value: 1 },
      tAO: { value: BLANCO }, aoFuerza: { value: 0 }, tBloom: { value: NEGRO }, bloomFuerza: { value: 0 },
      vineta: { value: 0 }, grano: { value: 0 }, semilla: { value: 0 }, aspecto: { value: W / H }, texel: { value: new THREE.Vector2(1 / W, 1 / H) },
      tFoco: { value: NEGRO }, tFocoF: { value: NEGRO }, tProf: { value: null }, fPlanos: { value: new THREE.Vector2(0.1, 200) }, fProy: { value: new THREE.Vector4(1, 1, 0, 0) }, fLente: { value: new THREE.Vector4(1, 0, 0, 0) },
      gBal: { value: new THREE.Vector3(1, 1, 1) }, gLift: { value: new THREE.Vector3(0, 0, 0) }, gGamma: { value: new THREE.Vector3(1, 1, 1) }, gGain: { value: new THREE.Vector3(1, 1, 1) }, gContraste: { value: 0 }, gSat: { value: 1 } };
    this.fxaa = AJUSTES.aa === "fxaa";
    this.foco = false;
    this.grado = false;
    this.fuente = null;            // el paso de la escena: de ahí sale la profundidad
    this.variantes = {};
    this.fsQuad = new FullScreenQuad(null);
  }
  get material() { return this.fsQuad.material; }
  variante(renderer) {
    const piezas = [this.fxaa && "FXAA", this.foco && "FOCO", this.grado && "GRADO", THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer && "SRGB_TRANSFER", TONOS[renderer.toneMapping]].filter(Boolean);
    const clave = piezas.join(" ");
    if (!this.variantes[clave]) {
      // Los defines van escritos en el texto: es un RawShaderMaterial y así cada variante es un programa distinto.
      const cab = piezas.map((p) => `#define ${p}\n\t\t`).join("");
      this.variantes[clave] = new THREE.RawShaderMaterial({ name: `Salida ${clave}`, uniforms: this.uniforms, vertexShader: OutputShader.vertexShader,
        fragmentShader: SALIDA_FRAG.replace("uniform sampler2D tDiffuse;", cab + "uniform sampler2D tDiffuse;"), depthTest: false, depthWrite: false });
    }
    return this.variantes[clave];
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    if (this.foco) this.uniforms.tProf.value = this.fuente.profundidad;
    this.fsQuad.material = this.variante(renderer);
    if (this.renderToScreen) renderer.setRenderTarget(null);
    else { renderer.setRenderTarget(writeBuffer); if (this.clear) renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil); }
    this.fsQuad.render(renderer);
  }
  dispose() { for (const m of Object.values(this.variantes)) m.dispose(); }
}

const conFoco = MIOS.foco > 0;
// El lienzo HDR va en coma flotante de 32 bits en el render por software: leer texturas de 16 bits obliga a convertir
// cada texel, y la salida hace muchas lecturas (medido: el cuadro entero sale entre un 6 y un 10 % más rápido, con la
// misma imagen salvo redondeos). Hace falta poder filtrarlas y mezclar sobre ellas; si no, 16 bits como antes.
const TIPO_HDR = MIOS.hdr32 && AJUSTES.msaa === 0 && renderer.extensions.has("OES_texture_float_linear") && renderer.extensions.has("EXT_float_blend") ? THREE.FloatType : THREE.HalfFloatType;
const rtPrincipal = new THREE.WebGLRenderTarget(W, H, { type: TIPO_HDR, samples: AJUSTES.msaa, depthTexture: conFoco ? new THREE.DepthTexture(W, H) : null });
const composer = new EffectComposer(renderer, rtPrincipal);
const pasoRender = new PasoEscena(vacia, camara);
composer.addPass(pasoRender);
const pasoAO = AJUSTES.ao > 0 ? new GTAOFijo(vacia, camara, W, H, undefined, { radius: 0.5, distanceExponent: 1.6, thickness: 1.2, scale: 1, samples: AJUSTES.aoMuestras, distanceFallOff: 1 }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, samples: 8, rings: 2 }) : null;
if (pasoAO) { pasoAO.output = GTAOPass.OUTPUT.Off; pasoAO.needsSwap = false; composer.addPass(pasoAO); }
const pasoFoco = conFoco ? new PasoFoco(MIOS.foco, Math.max(1, Math.round(MIOS.focoLejos)), Math.max(1, Math.round(MIOS.focoCerca))) : null;
if (pasoFoco) { pasoFoco.fuente = pasoRender; pasoFoco.enabled = false; composer.addPass(pasoFoco); }
const pasoBloom = new BloomTextura(new THREE.Vector2(Math.round(W * AJUSTES.bloom), Math.round(H * AJUSTES.bloom)), 0.2, 0.5, 1.2);
composer.addPass(pasoBloom);
const pasoSalida = new SalidaAcabado();
pasoSalida.fuente = pasoRender;
// Con supermuestreo de verdad (4 instantes o más con corrimiento) el FXAA sobra y quita nitidez.
if (MIOS.ssaa && MIOS.muestras >= 4) pasoSalida.fxaa = false;
composer.addPass(pasoSalida);
const pasoSMAA = AJUSTES.aa === "smaa" ? new SMAAPass(W, H) : null;
if (pasoSMAA) composer.addPass(pasoSMAA);
composer.setSize(W, H);

// SMAA trae sus dos tablas como imágenes data:URI que cargan solas: el primer cuadro las espera.
function smaaListo() {
  if (!pasoSMAA) return Promise.resolve();
  const espera = (tex) => { const img = tex.image; return (img.complete && img.naturalWidth ? Promise.resolve() : new Promise((r) => { img.addEventListener("load", r, { once: true }); img.addEventListener("error", r, { once: true }); })).then(() => { tex.needsUpdate = true; }); };
  return Promise.all([espera(pasoSMAA.areaTexture), espera(pasoSMAA.searchTexture)]);
}

// Lo que pide la escena. window.__ESTUDIO_POST (pruebas) pisa claves: { foco: {...}, lut: "noche", movimiento: false }.
const postDe = (escena) => (window.__ESTUDIO_POST ? { ...(escena.userData.post || {}), ...window.__ESTUDIO_POST } : escena.userData.post || {});
const _id3 = [1, 1, 1], _cero3 = [0, 0, 0];
const mezcla3 = (v, a, b, k) => v.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);

// ¿El lienzo queda opaco con esta escena? Con fondo propio, sí; con el cielo de nucleo-3d.js (una caja que lo cubre
// todo), también. Si no se sabe, se supone transparente, que es más lento pero nunca sale mal. post.opaco lo fuerza.
const _cielo = new WeakMap();
function lienzoOpaco(escena, p) {
  if (p.opaco === true || p.opaco === false) return p.opaco;
  if (escena.background) return true;
  if (!_cielo.has(escena)) { let hay = false; escena.traverse((o) => { if (o.isMesh && o.material && o.material.name === "CieloHorneado") hay = true; }); _cielo.set(escena, hay); }
  return _cielo.get(escena);
}

// instantes: null, o (k) => mueve la escena al instante k del obturador (k = -1: al centro del cuadro).
function renderizar(escena, t, instantes = null) {
  const p = postDe(escena);
  pasoRender.scene = escena;
  pasoRender.muestras = MIOS.muestras;
  pasoRender.jitter = !!MIOS.ssaa;
  pasoRender.alInstante = MIOS.muestras > 1 && MIOS.movimiento && p.movimiento !== false ? instantes : null;
  const u = pasoSalida.uniforms;
  const conAO = !!pasoAO && p.ao !== false;
  if (pasoAO) { pasoAO.scene = escena; pasoAO.enabled = conAO; }
  u.tAO.value = conAO ? pasoAO.gtaoMap : BLANCO;
  u.aoFuerza.value = conAO ? 0.8 : 0;
  const b = p.bloom;
  pasoBloom.enabled = !!b;
  if (b) { pasoBloom.strength = b[0]; pasoBloom.radius = b[1]; pasoBloom.threshold = b[2]; }
  u.tBloom.value = b ? pasoBloom.textura : NEGRO;
  u.bloomFuerza.value = b ? 1 : 0;
  renderer.toneMappingExposure = p.exposicion || 1;
  // Entorno sólo en los materiales que lo lucen (actor, agua): el mismo material puede estar en dos escenas,
  // así que se pone en cada cuadro. Pisos, árboles y cerros se quedan con la luz de hemisferio (mucho más barata).
  const env = escena.userData.env;
  if (env) for (const m of env.materiales) {
    if (m.userData.envBase === undefined) m.userData.envBase = m.envMapIntensity ?? 1;
    m.envMap = env.textura;
    m.envMapIntensity = m.userData.envBase * env.intensidad;
  }
  // Profundidad de campo: sólo si la escena da un foco válido y el radio pasa de medio píxel.
  const f = p.foco, radio = f && f.distancia > 0 ? Math.min(1, Math.max(0, +f.apertura || 0)) * MIOS.focoRadio * Math.min(W, H) : 0;
  const enfoca = !!pasoFoco && radio > 0.5;
  if (pasoFoco) { pasoFoco.enabled = enfoca; if (enfoca) pasoFoco.opaco = lienzoOpaco(escena, p); }
  pasoSalida.foco = enfoca;
  if (enfoca) {
    const pe = camara.projectionMatrix.elements, rango = f.rango >= 0 ? +f.rango : f.distancia * 0.08;
    for (const uu of [pasoFoco.uniforms, u]) {
      uu.fPlanos.value.set(camara.near, camara.far);
      uu.fProy.value.set(1 / pe[0], 1 / pe[5], pe[8], pe[9]);
      uu.fLente.value.set(f.distancia, rango, radio, radio * 1.5);
    }
    u.tFoco.value = pasoFoco.color;
    u.tFocoF.value = pasoFoco.factor;
  }
  // Gradación de color.
  const g = gradoDe(p.lut), gk = g ? Math.min(1, Math.max(0, p.lutFuerza ?? 1)) : 0;
  pasoSalida.grado = gk > 0;
  if (gk > 0) {
    const l = 0.2126 * g.bal[0] + 0.7152 * g.bal[1] + 0.0722 * g.bal[2];   // el balance no cambia la luminancia
    mezcla3(u.gBal.value, _id3, g.bal.map((x) => x / l), gk);
    mezcla3(u.gLift.value, _cero3, g.lift, gk);
    mezcla3(u.gGamma.value, _id3, g.gamma, gk);
    mezcla3(u.gGain.value, _id3, g.gain, gk);
    u.gContraste.value = g.contraste * gk;
    u.gSat.value = 1 + (g.sat - 1) * gk;
  }
  u.vineta.value = p.vineta || 0;
  u.grano.value = AJUSTES.grano * (p.grano ?? 1);
  u.semilla.value = (Math.round(t * 30) % 251) * 7.31;
  composer.render();
}

// El texto va abajo: el objeto sube un poco (más en vertical, donde el panel ocupa más alto).
if (plan.escenas.some((e) => e.tres)) camara.setViewOffset(plan.ancho, plan.alto, 0, plan.alto * (vertical ? 0.13 : 0.08), plan.ancho, plan.alto);

const E = plan.escenas;
function indiceEn(t) {
  let i = 0;
  for (let k = 0; k < E.length; k++) if (E[k].inicio <= t + 1e-6) i = k;
  return i;
}

// Pone la escena del tramo en el instante t. Sólo depende de t (y del tramo, que también sale de t).
function posar(s, t) {
  // Cine: la misma sala para todo el tramo, pero cámara, gestos y bocas van con el tiempo de cada escena.
  if (s.e.tres === "cine") s.v.mover(Math.max(0, t - s.e.inicio), s.e, s.i);
  else s.v.mover(Math.max(0, t - s.ini) * (asp(s.e).velocidad || 1), s.e);
}

// Escenas seguidas con el mismo objeto forman un tramo: tiempo continuo y un
// solo fundido de entrada y de salida, sin saltos en los cortes.
function dibujar(t) {
  const i = indiceEn(t);
  const e = E[i];
  const v = e && e.tres ? armados[claveDe(e)] : null;
  if (!v) { canvas.style.opacity = "0"; renderer.setRenderTarget(null); renderer.render(vacia, camara); return; }
  let a = i, b = i;
  while (a > 0 && claveDe(E[a - 1]) === claveDe(e)) a--;
  while (b < E.length - 1 && claveDe(E[b + 1]) === claveDe(e)) b++;
  const ini = E[a].inicio, fin = E[b].inicio + E[b].dur;
  const local = Math.max(0, t - ini);
  const s = { v, e, i, ini };
  posar(s, t);
  const entra = a === 0 ? 1 : Math.min(1, local / 0.35);
  const sale = b === E.length - 1 ? 1 : Math.min(1, Math.max(0, fin - t) / 0.3);
  canvas.style.opacity = String(Math.min(entra, sale));
  // Desenfoque de movimiento: N instantes repartidos en el obturador, centrado en t. Todos dentro de la misma
  // escena del video (misma cámara y mismo «e»): un corte sigue siendo un corte, no un fundido de un cuadro.
  // Al empezar la escena la ventana se corre hacia adelante en vez de salirse por detrás.
  const N = MIOS.muestras, obt = (MIOS.obturador / 360) / (plan.fps || 30);
  const t0 = Math.max(t - obt / 2, e.tres === "cine" ? e.inicio : ini);
  renderizar(v.escena, t, (k) => posar(s, k < 0 ? t : t0 + ((((k + 1 + (N >> 1)) % N) + 0.5) / N) * obt));
}

window.__estudio3d = dibujar;
window.__estudio3dPost = { composer, pasoRender, pasoAO, pasoFoco, pasoBloom, pasoSMAA, pasoSalida, renderer, MIOS, GRADOS };   // para medir y depurar
Promise.all([document.fonts.ready, smaaListo()]).then(() => {
  // Las etiquetas usan la fuente del video: se redibujan ya cargada.
  dibujar(window.__hfThreeTime || 0);
  if (window.__estudio3dListo) window.__estudio3dListo(true);
});
