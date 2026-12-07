/* Sol de Backlot Local: sombras en cascada, destello de lente y resplandor de faros.
 *
 *   crearCascadas(escena, sol)  → { luces, encuadrar(dir, foco, adelante), vestir() } | null
 *   crearDestello(escena, o)    → { mover(t, oclusion) }          el sol bajo, cuando entra al cuadro
 *   crearResplandor(escena, o)  → { sprite, poner(x, y, z, fuerza) }   halo suave de un faro de auto o de un faro de costa
 *
 * SOMBRAS EN CASCADA. Parten de la idea del addon CSM de three (csm/CSM.js): varias luces direccionales con el
 * mismo rumbo, cada una con su mapa de sombras, y un parche al shader para que entre todas cuenten como UN sol.
 * No se usa la clase del addon por tres razones medidas aquí:
 *   1. CSM.setupMaterial pisa material.onBeforeCompile (los suelos de texturas-3d.js ya tienen el suyo) y
 *      cambia ShaderChunk para toda la página.
 *   2. Sus defines (USE_CSM) rompen un material que también se usa en otra escena sin cascadas (los materiales
 *      de árboles, matas, relieve y avatares son únicos por página). Aquí el parche es inocuo fuera de una escena
 *      con cascadas: una bandera uniforme (csmOn) que la escena enciende sólo mientras se dibuja.
 *   3. Sus cascadas parten el frustum de la cámara por profundidad. Aquí son cajas anidadas alrededor del actor:
 *      la primera es la misma caja y el mismo mapa de siempre (la sombra cerca de la cámara no cambia) y las
 *      de afuera sólo agregan sombras lejos. El píxel elige la primera caja en la que cae (por sus coordenadas
 *      de sombra) y se funde con la siguiente en el borde.
 * Cada caja se centra con encuadrarSombra (nucleo-3d.js), que ajusta el centro a la rejilla de texeles: la
 * sombra no tiembla cuando la cámara sigue al actor. Todo sale de la cámara y del foco del cuadro: nada se acumula.
 */
import { THREE, CALIDAD, camara, sombraSuave, encuadrarSombra, textura } from "./nucleo-3d.js";

// cascadas: cuántas cajas (1 = sólo la de siempre; 2 usa el último radio; 3 los dos) · mapa: lado del mapa de las cajas
// de afuera · radios: medio lado de las cajas de afuera, en metros · destello: el destello de lente se dibuja
// Medido en el render por software (CPU por cuadro, 1280×720, frente a la sombra de una sola caja): cada caja de
// afuera cuesta entre +20 % y +30 % (desierto +24 % y +38 % con 2 y 3 cajas; campo +30 % y +52 %; carretera +31 % y
// +49 %; montaña +5 % y +19 %): es un dibujo más de todos los árboles por caja. No cabe en el 25 % del render
// normal, así que las cascadas quedan para la calidad alta.
const MIOS = {
  vista: { cascadas: 1, mapa: 1024, radios: [34, 100], destello: true },
  final: { cascadas: 1, mapa: 1024, radios: [34, 100], destello: true },
  alta: { cascadas: 3, mapa: 2048, radios: [34, 100], destello: true },
}[CALIDAD];
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES.sol || {});

// ── Sombras en cascada ────────────────────────────────────────────────────
const CSM_U = { csmOn: { value: 0 }, csmBanda: { value: 0.1 } };
const N_MAX = Math.min(3, Math.max(1, MIOS.cascadas | 0));   // el shader se escribe para este número de cajas (con menos luces de sombra, queda el código de siempre)

// El bucle de luces direccionales de three r170, con las cajas anidadas. Devuelve null si el texto de three cambió.
function parcheLuces() {
  const base = THREE.ShaderChunk.lights_fragment_begin;
  const ini = base.indexOf("#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )");
  const fin = ini < 0 ? -1 : base.indexOf("#pragma unroll_loop_end", ini);
  if (ini < 0 || fin < 0) return null;
  let b = base.slice(ini, fin);
  const sombra = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]+?\)) : 1\.0;/.exec(b);
  const re = /RE_Direct\( directLight, [^;]+;/.exec(b);
  if (!sombra || !re || !b.includes("#pragma unroll_loop_start")) return null;
  b = b.replace("#pragma unroll_loop_start", "vec3 csmUV; float csmW = 0.0; float csmResto = 1.0; float csmLuz = 1.0; bool csmUltima = true;\n\t#pragma unroll_loop_start");
  b = b.replace(sombra[0], `#if ( NUM_DIR_LIGHT_SHADOWS >= CSM_N )
		if ( csmOn > 0.5 && UNROLLED_LOOP_INDEX < CSM_N ) {
			csmUV = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
			csmW = csmResto * smoothstep( 0.0, csmBanda, min( min( csmUV.x, 1.0 - csmUV.x ), min( csmUV.y, 1.0 - csmUV.y ) ) ) * step( csmUV.z, 1.0 );
			if ( csmW > 0.001 && receiveShadow ) csmLuz -= csmW * ( 1.0 - ${sombra[1]} );
			csmResto -= csmW;
			directLight.color *= csmLuz;
			csmUltima = ( UNROLLED_LOOP_INDEX >= CSM_N - 1 );
		} else {
			csmUltima = true;
			${sombra[0]}
		}
		#else
		${sombra[0]}
		#endif`);
  b = b.replace(re[0], "if ( csmUltima ) " + re[0]);
  return base.slice(0, ini) + b + base.slice(fin);
}
let _parche;
const parche = () => (_parche === undefined ? (_parche = parcheLuces()) : _parche);

// Parcha un material con luces (Standard, Physical, Lambert, Phong, Toon) sin perder su onBeforeCompile.
function vestirMaterial(m) {
  if (!m || m.userData.csm || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial)) return;
  const antes = m.onBeforeCompile, claveAntes = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (antes) antes.call(this, sh, r);
    if (!sh.fragmentShader.includes("#include <lights_fragment_begin>")) return;
    sh.uniforms.csmOn = CSM_U.csmOn;
    sh.uniforms.csmBanda = CSM_U.csmBanda;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n#define CSM_N ${N_MAX}\nuniform float csmOn; uniform float csmBanda;`)
      .replace("#include <lights_fragment_begin>", parche());
  };
  m.customProgramCacheKey = function () { return (claveAntes ? claveAntes.call(this) : "") + "|csm" + N_MAX; };
  m.userData.csm = true;
  m.needsUpdate = true;
}

/** Agrega al sol (que ya tiene su sombra) las cajas de afuera. null si la calidad no las pide o three cambió. */
export function crearCascadas(escena, sol) {
  if (N_MAX < 2 || !parche()) return null;
  const luces = [sol], radios = N_MAX === 2 ? [MIOS.radios[MIOS.radios.length - 1]] : MIOS.radios;
  for (let i = 1; i < N_MAX; i++) {
    const l = sombraSuave(new THREE.DirectionalLight(sol.color.clone(), sol.intensity), radios[i - 1], sol.shadow.intensity);
    l.shadow.mapSize.set(MIOS.mapa, MIOS.mapa);
    l.shadow.camera.far = 300;
    l.shadow.bias = -0.0006;
    // Con el sol bajo el suelo queda rasante a la luz: hace falta apartar el punto unos dos texeles (más el radio del
    // filtro suave) para que no se haga sombra a sí mismo en rayas.
    l.shadow.normalBias = 0.03 + ((2 * radios[i - 1]) / MIOS.mapa) * 2.2;
    l.shadow.camera.updateProjectionMatrix();
    escena.add(l, l.target);
    luces.push(l);
  }
  const _c = new THREE.Vector3();
  let vestida = false;
  return {
    luces,
    /** dir: hacia el sol · foco: el centro de la caja de siempre · adelante: hacia dónde mira la cámara en el suelo */
    encuadrar(dir, foco, adelante) {
      for (let i = 1; i < N_MAX; i++) {
        const r = radios[i - 1];
        _c.copy(foco).addScaledVector(adelante, r * 0.5);
        encuadrarSombra(luces[i], dir, _c, r, 140);
      }
    },
    /** Parcha todos los materiales con luz de la escena y enciende la bandera sólo mientras ESTA escena se dibuja. */
    vestir() {
      if (vestida) return;
      vestida = true;
      escena.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) [].concat(o.material).forEach(vestirMaterial); });
      const antes = escena.onBeforeRender, despues = escena.onAfterRender;
      // (un dibujo anidado de la misma escena, como el espejo del agua, no apaga la bandera del de afuera)
      let hondo = 0;
      escena.onBeforeRender = function (...a) { hondo++; CSM_U.csmOn.value = 1; if (antes) antes.apply(this, a); };
      escena.onAfterRender = function (...a) { hondo = Math.max(0, hondo - 1); CSM_U.csmOn.value = hondo > 0 ? 1 : 0; if (despues) despues.apply(this, a); };
    },
  };
}

// ── Destello de lente ─────────────────────────────────────────────────────
// Hecho a mano, sin el addon Lensflare: ése lee el framebuffer con copyFramebufferToTexture para saber si el sol
// está tapado, y aquí la escena se dibuja en un lienzo de media precisión dentro del EffectComposer (y con MSAA en
// la vista previa): la copia a su textura de 8 bits no es válida en WebGL 2. Aquí la oclusión la calcula la escena
// (altura del relieve, árboles y el actor sobre el rayo cámara → sol) y llega como un número de 0 a 1.
// Piezas: un velo suave sobre el sol y unos pocos reflejos internos (discos, un aro y un hexágono del diafragma)
// sobre la recta sol → centro óptico. Tenue, como un lente de verdad.
let _texDisco = null, _texAro = null, _texHex = null;
function texSuave(tipo) {
  const N = 128;
  return textura(N, N, (x, w) => {
    x.clearRect(0, 0, w, w);
    const c = w / 2;
    if (tipo === "disco") {
      const g = x.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,0.55)"); g.addColorStop(0.6, "rgba(255,255,255,0.14)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, w, w);
    } else if (tipo === "aro") {
      const g = x.createRadialGradient(c, c, c * 0.55, c, c, c);
      g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.72, "rgba(255,255,255,0.12)"); g.addColorStop(0.88, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, w, w);
    } else {
      // hexágono del diafragma: relleno parejo con el borde apenas más claro y difuso
      x.filter = "blur(3px)";
      x.beginPath();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26; x[i ? "lineTo" : "moveTo"](c + Math.cos(a) * c * 0.8, c + Math.sin(a) * c * 0.8); }
      x.closePath();
      x.fillStyle = "rgba(255,255,255,0.55)"; x.fill();
      x.lineWidth = 3; x.strokeStyle = "rgba(255,255,255,0.5)"; x.stroke();
      x.filter = "none";
    }
  });
}
const texDe = (tipo) => {
  if (tipo === "disco") return _texDisco || (_texDisco = fija(texSuave("disco")));
  if (tipo === "aro") return _texAro || (_texAro = fija(texSuave("aro")));
  return _texHex || (_texHex = fija(texSuave("hex")));
};
const fija = (t) => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };

// k: posición sobre la recta (0 = el sol, 1 = el centro óptico, 2 = el punto opuesto) · tam: fracción del alto del cuadro
const PIEZAS = [
  { k: 0, tam: 0.5, tipo: "disco", color: [1.0, 0.82, 0.6], f: 0.1 },
  { k: 0, tam: 0.16, tipo: "disco", color: [1.0, 0.93, 0.8], f: 0.22 },
  { k: 0.42, tam: 0.045, tipo: "hex", color: [1.0, 0.7, 0.4], f: 0.1 },
  { k: 0.68, tam: 0.09, tipo: "hex", color: [0.55, 0.9, 0.6], f: 0.05 },
  { k: 0.93, tam: 0.03, tipo: "disco", color: [0.7, 0.8, 1.0], f: 0.12 },
  { k: 1.3, tam: 0.15, tipo: "hex", color: [1.0, 0.6, 0.5], f: 0.045 },
  { k: 1.62, tam: 0.06, tipo: "disco", color: [0.6, 0.75, 1.0], f: 0.07 },
  { k: 1.95, tam: 0.3, tipo: "aro", color: [1.0, 0.75, 0.55], f: 0.06 },
];
const _sol = new THREE.Vector3(), _eje = new THREE.Vector3(), _p = new THREE.Vector3(), _ad = new THREE.Vector3();
const paso = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** o = { dir: Vector3 hacia el sol, color, fuerza } → mover(visible 0..1) coloca las piezas según la cámara de ESTE cuadro. */
export function crearDestello(escena, o) {
  if (!MIOS.destello) return null;
  const tinte = new THREE.Color(o.color || "#ffd9a8"), fuerza = o.fuerza ?? 1, grupo = new THREE.Group();
  const piezas = PIEZAS.map((d) => {
    const m = new THREE.SpriteMaterial({ map: texDe(d.tipo), color: new THREE.Color(d.color[0] * tinte.r, d.color[1] * tinte.g, d.color[2] * tinte.b), transparent: true, opacity: 0,
      depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m);
    s.renderOrder = 2e6;
    s.frustumCulled = false;
    s.userData.sinAO = s.userData.sinSombra = true;
    grupo.add(s);
    return { s, m, d };
  });
  grupo.userData.destello = true;
  escena.add(grupo);
  const dir = o.dir.clone().normalize(), PROF = 6;
  return {
    grupo,
    /** visible: 0 = el sol está tapado, 1 = se ve entero (número, o función que lo calcula). Devuelve cuánto se dibujó (0..1). */
    mover(visible) {
      camara.getWorldDirection(_ad);
      const delante = dir.dot(_ad);
      _sol.copy(camara.position).addScaledVector(dir, 100).project(camara);
      _eje.copy(camara.position).addScaledVector(_ad, 100).project(camara);
      // dentro del cuadro (con un margen: al salir, el destello se apaga suave)
      const enCuadro = delante > 0.2 ? (1 - paso(0.92, 1.12, Math.abs(_sol.x))) * (1 - paso(0.92, 1.12, Math.abs(_sol.y))) : 0;
      const vis = enCuadro <= 0 ? 0 : typeof visible === "function" ? visible() : visible;   // la oclusión sólo se calcula si el sol está en cuadro
      const v = Math.max(0, Math.min(1, vis)) * enCuadro * fuerza;
      grupo.visible = v > 0.004;
      if (!grupo.visible) return 0;
      const altoEn = 2 * PROF * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
      for (const { s, m, d } of piezas) {
        const x = _sol.x + (_eje.x - _sol.x) * d.k, y = _sol.y + (_eje.y - _sol.y) * d.k;
        _p.set(x, y, 0.5).unproject(camara).sub(camara.position);
        _p.multiplyScalar(PROF / Math.max(1e-4, _p.dot(_ad))).add(camara.position);
        s.position.copy(_p);
        s.scale.setScalar(d.tam * altoEn);
        // los reflejos internos se notan más con el sol cerca del centro; el velo, siempre
        m.opacity = d.f * v * (d.k === 0 ? 1 : 0.55 + 0.45 * (1 - Math.min(1, Math.hypot(_sol.x - _eje.x, _sol.y - _eje.y))));
      }
      return v;
    },
  };
}

// ── Resplandor de un faro ─────────────────────────────────────────────────
/** Halo suave (aditivo, lo tapan las cosas) para un faro de auto o la linterna de un faro de costa. */
export function crearResplandor(escena, o = {}) {
  const m = new THREE.SpriteMaterial({ map: texDe("disco"), color: new THREE.Color(o.color || "#fff1c8"), transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const sprite = new THREE.Sprite(m);
  sprite.userData.sinAO = sprite.userData.sinSombra = true;
  sprite.frustumCulled = false;
  sprite.visible = false;
  escena.add(sprite);
  return {
    sprite,
    /** fuerza 0..1+ (opacidad) y tam en metros */
    poner(x, y, z, fuerza, tam) {
      sprite.visible = fuerza > 0.003;
      sprite.position.set(x, y, z);
      sprite.scale.setScalar(tam);
      m.opacity = Math.min(1, fuerza);
    },
  };
}

export const SOL = MIOS;
