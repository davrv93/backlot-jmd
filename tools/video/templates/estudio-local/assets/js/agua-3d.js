/* Agua de Backlot Local: mar, playa, lago y río con reflejo, brillo del sol o la luna y olas que se mueven.
 *
 *   crearAgua(o)   → { malla, material, mover(t, corre), reflejar(obj), ocultar(obj) }
 *   crearEstela(o) → { malla, mover(x, y, z, ry, rapidez, corre, t) }   la espuma en V detrás de un bote o de quien nada
 *
 * Cómo se arma un píxel de agua (todo sale de t; nada se acumula entre cuadros):
 *   · normal: cuatro lecturas de un mapa de normales repetible (texturas-3d.js) a escalas y rumbos distintos,
 *     que corren con t y con el avance del mundo. Lejos, la normal se aplana (y el brillo se abre): sin chispas sueltas.
 *   · reflejo del cielo: el cubo ya horneado del cielo de la escena (nucleo-3d.js), leído en la dirección reflejada.
 *   · reflejo de las cosas (espejo): la escena se dibuja una vez más desde la cámara reflejada, como hace el addon
 *     Water de three (objects/Water.js: misma cámara espejo y mismo plano de recorte oblicuo), en un lienzo más chico.
 *     El cielo no entra a ese lienzo (ya está en el cubo): sólo lo que está sobre el agua, con su alfa.
 *   · brillo del astro: lóbulo de Blinn sobre la normal de las olas, hacia donde se VE el sol o la luna.
 *   · Fresnel de agua (F0 ≈ 0,045): de frente se ve el color del agua; rasante, el reflejo.
 *
 * Costo (render por software): el espejo es un dibujo más de la escena. Los interruptores están en MIOS.
 */
import { THREE, CALIDAD, camara, renderer, plan } from "./nucleo-3d.js";
import { normalAgua, fbm2P } from "./texturas-3d.js";

// espejo: escala del lienzo del reflejo frente al cuadro (0 = sin espejo: sólo cielo y brillo).
// muestras: antialias (MSAA) del lienzo del espejo · aniso: filtrado anisótropo del mapa de normales.
// todo: el espejo dibuja la escena entera (si no, sólo lo marcado con reflejar()).
// Medido en el render por software (CPU por cuadro, 1280×720, frente al agua de antes, que era un MeshPhysicalMaterial
// con barniz): el espejo cuesta sobre todo por la geometría que vuelve a dibujar, no por su tamaño.
//   mar:  sin espejo −25 % · espejo 0,4 −18 % · espejo 1 −8 % · 0,4 con MSAA×4 −10 %   (el shader nuevo es más barato)
//   lago: sin espejo −14 % · espejo 0,4 −4 %  · espejo 1 +14 % · 0,4 con MSAA×4 +17 %
//   río:  sin espejo +1 %  · espejo 0,4 +11 % · espejo 1 +16 % · 0,4 con MSAA×4 +40 %
// El render normal lleva el espejo completo de la escena a 0,7 del cuadro; la calidad alta, a tamaño real y con MSAA.
const MIOS = {
  vista: { espejo: 0.5, todo: true, aniso: 4, muestras: 0 },
  final: { espejo: 0.7, todo: true, aniso: 1, muestras: 0 },
  alta: { espejo: 1, todo: true, aniso: 4, muestras: 4 },
}[CALIDAD];
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES.agua || {});

const CAPA_REFLEJO = 1;   // capa de three.js de lo que entra al espejo cuando no se dibuja todo

const VERT = /* glsl */`
uniform mat4 matEspejo;
varying vec3 vMundo;
varying vec4 vEspejo;
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
	vMundo = worldPosition.xyz;
	vEspejo = matEspejo * worldPosition;
	vec4 mvPosition = viewMatrix * worldPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <beginnormal_vertex>
	#include <defaultnormal_vertex>
	#include <fog_vertex>
	#include <shadowmap_vertex>
}`;

const FRAG = /* glsl */`
uniform sampler2D tNormal;
uniform samplerCube tCielo;
uniform sampler2D tEspejo;
uniform float tiempo;
uniform vec2 corre;
uniform vec4 capas;          // metros por repetición de cada lectura
uniform float fuerza;        // pendiente de las olas
uniform float aplana;        // cuánto se aplanan con la distancia
uniform float distorsion;    // cuánto mueven las olas el reflejo del espejo
uniform float brillo;        // exponente del brillo del astro
uniform float espec;         // fuerza del brillo
uniform float sombraEspec;   // 1 = la sombra del sol apaga el brillo
uniform float f0;
uniform float opacidad;
uniform vec3 astroDir;
uniform vec3 astroColor;
uniform vec3 colorAgua;
uniform vec3 colorBajo;
uniform vec3 luzCielo;
uniform vec3 luzSol;
uniform vec3 orilla;         // z de la orilla, ancho de la franja baja, signo (+1 = la tierra queda hacia +z; 0 = sin orilla)
uniform float cieloGana;
varying vec3 vMundo;
varying vec4 vEspejo;
#include <common>
#include <packing>
#include <bsdfs>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	vec2 p = vMundo.xz + corre;
	vec3 aOjo = cameraPosition - vMundo;
	float dist = length( aOjo );
	vec3 V = aOjo / dist;
	vec2 s = texture2D( tNormal, p / capas.x + tiempo * vec2( 0.021, 0.013 ) ).xy
		+ texture2D( tNormal, p.yx / capas.y + tiempo * vec2( -0.017, 0.024 ) ).xy
		+ texture2D( tNormal, p / capas.z + tiempo * vec2( 0.006, -0.009 ) ).xy
		+ texture2D( tNormal, p.yx / capas.w + tiempo * vec2( 0.031, 0.027 ) ).xy;
	s = s * 0.5 - 1.0;
	float lejos = 1.0 / ( 1.0 + dist * aplana );
	vec3 N = normalize( vec3( s.x * fuerza * lejos, 1.0, s.y * fuerza * lejos ) );
	float cosT = max( dot( V, N ), 0.0 );
	float F = f0 + ( 1.0 - f0 ) * pow( 1.0 - cosT, 5.0 );
	vec3 R = reflect( -V, N );
	R.y = abs( R.y ) + 0.02;
	vec3 reflejo = textureCube( tCielo, R ).rgb * cieloGana;
	#ifdef CON_ESPEJO
		vec2 uvE = vEspejo.xy / vEspejo.w + N.xz * distorsion / ( 1.0 + dist * 0.06 );
		vec4 e = texture2D( tEspejo, uvE );
		reflejo = mix( reflejo, e.rgb, clamp( e.a, 0.0, 1.0 ) );
	#endif
	float sombra = getShadowMask();
	// Brillo del sol o la luna: más ancho y más suave a lo lejos (las olas ya no se resuelven: sería ruido).
	vec3 Hm = normalize( astroDir + V );
	float sp = pow( max( dot( N, Hm ), 0.0 ), brillo * ( 0.25 + 0.75 * lejos ) ) * espec * ( 0.35 + 0.65 * lejos );
	// Agua baja junto a la orilla: más clara y transparente.
	float bajo = orilla.z == 0.0 ? 0.0 : 1.0 - smoothstep( 0.0, orilla.y, ( orilla.x - vMundo.z ) * orilla.z );
	vec3 cuerpo = mix( colorAgua, colorBajo, bajo ) * ( luzCielo + luzSol * sombra );
	vec3 c = mix( cuerpo, reflejo, F ) + astroColor * sp * mix( 1.0, sombra, sombraEspec );
	gl_FragColor = vec4( c, opacidad * ( 1.0 - bajo * bajo * 0.92 ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`;

// Piezas de trabajo de la cámara espejo (mismo cálculo que objects/Water.js de three r170, con el plano en y).
const _normal = new THREE.Vector3(0, 1, 0), _plano = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4();
const _pos = new THREE.Vector3(), _ojo = new THREE.Vector3(), _vista = new THREE.Vector3(), _mira = new THREE.Vector3(), _obj = new THREE.Vector3(), _rot = new THREE.Matrix4();
const _color0 = new THREE.Color();

/** o = { ancho, z0, z1, y, cubo (cielo horneado), astroDir, astroColor, espec, brillo, sombraEspec, colorAgua, colorBajo,
 *        luzCielo (Color), luzSol (Color), orilla: { z, ancho, tierra: ±1 } | null, opacidad, fuerza, capas [4], calma, cieloGana } */
export function crearAgua(o) {
  const W = plan.ancho, H = plan.alto;
  const conEspejo = MIOS.espejo > 0;
  const rt = conEspejo ? new THREE.WebGLRenderTarget(Math.max(8, Math.round(W * MIOS.espejo)), Math.max(8, Math.round(H * MIOS.espejo)), { type: THREE.HalfFloatType, depthBuffer: true, samples: MIOS.muestras || 0 }) : null;
  const matEspejo = new THREE.Matrix4();
  const tNormal = normalAgua(MIOS.aniso);
  const orilla = o.orilla ? new THREE.Vector3(o.orilla.z, o.orilla.ancho, o.orilla.tierra) : new THREE.Vector3(0, 1, 0);
  const transparente = !!o.orilla || (o.opacidad ?? 1) < 1;
  const material = new THREE.ShaderMaterial({
    name: "AguaReal", vertexShader: VERT, fragmentShader: FRAG, lights: true, fog: true, transparent: transparente,
    defines: conEspejo ? { CON_ESPEJO: 1 } : {},
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, {
      tNormal: { value: null }, tCielo: { value: null }, tEspejo: { value: null }, matEspejo: { value: null },
      tiempo: { value: 0 }, corre: { value: new THREE.Vector2() }, capas: { value: new THREE.Vector4(...(o.capas || [3.1, 5.3, 23, 1.37])) },
      fuerza: { value: (o.fuerza ?? (o.calma ? 0.7 : 1.6)) * (MIOS.fuerzaK || 1) }, aplana: { value: o.aplana ?? 0.035 }, distorsion: { value: (o.distorsion ?? (o.calma ? 0.05 : 0.09)) * (MIOS.distK || 1) },
      brillo: { value: o.brillo ?? 260 }, espec: { value: o.espec ?? 1 }, sombraEspec: { value: o.sombraEspec ?? 1 }, f0: { value: 0.045 }, opacidad: { value: o.opacidad ?? 1 },
      astroDir: { value: new THREE.Vector3(0, 1, 0) }, astroColor: { value: new THREE.Color(1, 1, 1) },
      colorAgua: { value: new THREE.Color(0x0b3a55) }, colorBajo: { value: new THREE.Color(0x3fa7a0) }, luzCielo: { value: new THREE.Color(1, 1, 1) }, luzSol: { value: new THREE.Color(0, 0, 0) },
      orilla: { value: orilla }, cieloGana: { value: o.cieloGana ?? 1 },
    }]),
  });
  const u = material.uniforms;
  u.tNormal.value = tNormal;
  u.tCielo.value = o.cubo || null;
  u.tEspejo.value = rt ? rt.texture : null;
  u.matEspejo.value = matEspejo;
  if (o.astroDir) u.astroDir.value.copy(o.astroDir).normalize();
  for (const k of ["astroColor", "colorAgua", "colorBajo", "luzCielo", "luzSol"]) if (o[k]) u[k].value.copy(o[k]);

  const malla = new THREE.Mesh(new THREE.PlaneGeometry(o.ancho, Math.abs(o.z1 - o.z0)), material);
  malla.rotation.x = -Math.PI / 2;
  malla.position.set(0, o.y, (o.z0 + o.z1) / 2);
  malla.receiveShadow = true;
  malla.userData.noProyecta = true;
  malla.userData.sinSombra = true;               // prepararSombras no la toca (es ShaderMaterial): recibe sombra por su cuenta
  malla.renderOrder = -2;                        // antes que la espuma y las demás transparencias
  const espejoCam = new THREE.PerspectiveCamera();
  if (!MIOS.todo) espejoCam.layers.set(CAPA_REFLEJO);
  const ocultos = [];                            // lo que nunca entra al espejo (el cielo, destellos de lente)
  let pendiente = false;                         // un espejo por cuadro: lo pide mover(t) y lo gasta el primer dibujo de verdad

  malla.onBeforeRender = (r, escena, cam) => {
    if (!rt || !pendiente || cam !== camara || escena.overrideMaterial) return;
    pendiente = false;
    const y = malla.position.y;
    _ojo.setFromMatrixPosition(cam.matrixWorld);
    if (_ojo.y <= y) return;                     // la cámara bajo el agua: sin espejo
    _pos.set(_ojo.x, 2 * y - _ojo.y, _ojo.z);
    _rot.extractRotation(cam.matrixWorld);
    _mira.set(0, 0, -1).applyMatrix4(_rot).add(_ojo);
    _mira.y = 2 * y - _mira.y;
    espejoCam.position.copy(_pos);
    espejoCam.up.set(0, 1, 0).applyMatrix4(_rot);
    espejoCam.up.y *= -1;
    espejoCam.lookAt(_mira);
    espejoCam.far = cam.far;
    espejoCam.updateMatrixWorld();
    espejoCam.projectionMatrix.copy(cam.projectionMatrix);
    matEspejo.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    matEspejo.multiply(espejoCam.projectionMatrix).multiply(espejoCam.matrixWorldInverse);
    // Plano de recorte oblicuo: sólo se dibuja lo que está sobre el agua (Lengyel, como en Water.js).
    _obj.set(0, y, 0);
    _plano.setFromNormalAndCoplanarPoint(_normal, _obj).applyMatrix4(espejoCam.matrixWorldInverse);
    _clip.set(_plano.normal.x, _plano.normal.y, _plano.normal.z, _plano.constant);
    const pm = espejoCam.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + pm[8]) / pm[0], (Math.sign(_clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    pm[2] = _clip.x; pm[6] = _clip.y; pm[10] = _clip.z + 1 - 0.003; pm[14] = _clip.w;

    const rtPrevio = r.getRenderTarget(), sombras = r.shadowMap.autoUpdate, alfa = r.getClearAlpha(), autoClear = r.autoClear;
    r.getClearColor(_color0);
    const vis = ocultos.map((x) => x.visible);
    ocultos.forEach((x) => { x.visible = false; });
    malla.visible = false;
    r.shadowMap.autoUpdate = false;              // las sombras de este cuadro ya están hechas
    r.setRenderTarget(rt);
    r.state.buffers.depth.setMask(true);
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    r.render(escena, espejoCam);
    r.autoClear = autoClear;
    r.setClearColor(_color0, alfa);
    malla.visible = true;
    ocultos.forEach((x, i) => { x.visible = vis[i]; });
    r.shadowMap.autoUpdate = sombras;
    r.setRenderTarget(rtPrevio);
  };

  return {
    malla, material, conEspejo,
    /** t: tiempo de la escena · corre: metros que avanzó el mundo (más la corriente) a lo largo de x */
    mover(t, corre) { u.tiempo.value = t; u.corre.value.set(corre, 0); pendiente = true; },
    /** Marca un objeto (y sus hijos) para que entre al espejo cuando no se dibuja la escena entera. */
    reflejar(obj) { if (obj) obj.traverse((x) => x.layers.enable(CAPA_REFLEJO)); },
    /** Lo que nunca debe verse en el espejo. */
    ocultar(obj) { if (obj) ocultos.push(obj); },
  };
}

// ── Estela ────────────────────────────────────────────────────────────────
// Dos texturas: la forma (una V que se abre y se apaga hacia atrás, fija al bote) y la espuma (encaje repetible,
// fija al agua: corre con el avance). El alfa final es el producto, así la espuma queda atrás mientras el bote avanza.
let _forma = null, _encaje = null;
const paso = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function texForma() {
  if (_forma) return _forma;
  const W = 256, Hh = 128, c = document.createElement("canvas");
  c.width = W; c.height = Hh;
  const x = c.getContext("2d"), img = x.createImageData(W, Hh);
  for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
    // u: 0 = lejos atrás, 1 = la proa · v: -1..1 a lo ancho
    const u = i / (W - 1), v = (j / (Hh - 1)) * 2 - 1, k = (j * W + i) * 4, atras = 1 - u;
    const medio = 0.1 + 0.9 * Math.pow(atras, 0.8);                       // medio ancho de la V a esa distancia
    const brazo = Math.exp(-Math.pow((Math.abs(v) - medio * 0.82) / (0.05 + 0.1 * atras), 2));   // los dos brazos
    const centro = Math.exp(-Math.pow(v / (0.1 + 0.28 * atras), 2)) * (1 - paso(0.25, 0.9, atras));   // el agua revuelta de la hélice
    const proa = Math.exp(-Math.pow((u - 0.93) / 0.05, 2)) * Math.exp(-Math.pow(v / 0.2, 2));     // el bigote de la proa
    const a = Math.min(1, (0.85 * brazo * (1 - paso(0.35, 1, atras)) + 0.9 * centro + proa) * paso(0, 0.06, atras + 0.02) * (1 - paso(0.97, 1, u)));
    img.data[k] = img.data[k + 1] = img.data[k + 2] = a * 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  _forma = new THREE.CanvasTexture(c);
  _forma.colorSpace = THREE.NoColorSpace;
  return _forma;
}
function texEncaje() {
  if (_encaje) return _encaje;
  const N = 128, c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d"), img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, k = (j * N + i) * 4;
    const n = fbm2P(u * 6, v * 6, 6, 4, 811), m = fbm2P(u * 14, v * 14, 14, 2, 813);
    const a = 0.12 + 0.88 * paso(0.36, 0.6, n * 0.7 + m * 0.3);
    img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  _encaje = new THREE.CanvasTexture(c);
  _encaje.wrapS = _encaje.wrapT = THREE.RepeatWrapping;
  _encaje.colorSpace = THREE.SRGBColorSpace;
  return _encaje;
}
/** o = { largo, ancho (del bote), color } → la V mide ~4 largos hacia atrás. */
export function crearEstela(o) {
  const L = Math.max(3, o.largo * 3.6), A = Math.max(1.2, o.ancho * 3.4);
  const encaje = texEncaje().clone();
  encaje.repeat.set(L / 2.2, A / 2.2);
  encaje.needsUpdate = true;
  // con luz (la espuma de noche no brilla sola)
  const m = new THREE.MeshStandardMaterial({ map: encaje, alphaMap: texForma(), color: new THREE.Color(o.color || "#eef5f8"), transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.7,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const geo = new THREE.PlaneGeometry(L, A);
  geo.rotateX(-Math.PI / 2);
  geo.translate(-L / 2 + o.largo * 0.52, 0, 0);        // la proa de la V, en la proa del bote
  const malla = new THREE.Mesh(geo, m);
  malla.userData.sinSombra = malla.userData.sinAO = malla.userData.noProyecta = true;
  malla.receiveShadow = true;
  malla.renderOrder = -1;
  return {
    malla,
    /** rapidez: 0..1 (0 = quieto: sin estela) · corre: metros que avanzó el agua bajo el bote */
    mover(x, y, z, ry, rapidez, corre, t) {
      malla.position.set(x, y, z);
      malla.rotation.y = ry;
      malla.visible = rapidez > 0.02;
      m.opacity = 0.62 * Math.min(1, rapidez) * (0.9 + 0.1 * Math.sin(t * 5.1));
      encaje.offset.set(corre / 2.2, Math.sin(t * 0.7) * 0.04);
    },
  };
}

export const AGUA = MIOS;
