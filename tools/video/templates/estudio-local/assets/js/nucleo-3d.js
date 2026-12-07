/* Núcleo compartido de los visuales three.js de Backlot Local: renderer, cámara,
 * paleta, materiales, utilidades y piezas de escenario (cielo, nubes, árboles).
 * Lo importan visuales-3d.js, modelos-3d.js, actores-3d.js y acciones-3d.js.
 * Reglas: todo es función de t (sin Date ni performance.now()), sin descargas.
 *
 * Realismo (luz, cielo, sombras): sol con sombras suaves que se encuadran alrededor del
 * actor, cielo físico (Preetham, addon Sky de three r170) o degradado, mapa de entorno
 * (PMREM) armado UNA vez por escena desde su propio cielo, y la calidad (CALIDAD/AJUSTES)
 * para que la vista previa del tablero sea más barata que el render final.
 */
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const plan = window.__ESTUDIO_PLAN;
const P = plan.paleta;
const canvas = document.getElementById("tres");
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(plan.ancho, plan.alto, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// ACES frente a AgX (comparados en las mismas escenas): AgX lava los colores (la botella roja sale rosada,
// el atardecer gris); ACES da el contraste y la saturación de una foto o de una película animada.
// Lo aplica el OutputPass del postproceso (plan.tono = "agx" lo cambia).
renderer.toneMapping = (plan.tono || window.__ESTUDIO_TONO) === "agx" ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Calidad: «final» (render de HyperFrames) o «vista» (vista previa en vivo del tablero, más barata).
// La pide plan.calidad; si no, la vista previa se reconoce por su <base href="/local-plantilla/">.
const CALIDAD = (() => {
  const pedida = plan.calidad || window.__ESTUDIO_CALIDAD;
  if (pedida === "final" || pedida === "vista" || pedida === "alta") return pedida;
  return document.querySelector('base[href*="local-plantilla"]') ? "vista" : "final";
})();
// «alta» = el render final con todo encendido (más muestras, más resolución en sombras y cielo). Tarda varias veces más.
// Cada módulo guarda sus propios interruptores por calidad (desenfoque, agua, sombras en cascada…) con este mismo patrón.
const AJUSTES = {
  alta: { sombra: 4096, ao: 0.5, aoMuestras: 12, bloom: 0.5, aa: "fxaa", msaa: 0, grano: 1.6, cielo: 1024 },
  // sombra: lado del mapa de sombras · ao: escala de resolución de la oclusión (0 = sin AO)
  // bloom: escala de resolución del resplandor · aa: «fxaa» (un paso, barato en CPU), «smaa» (mejor y ~4× más
  // caro en el render por software) o «msaa» (en la vista previa, con GPU: msaa = muestras)
  // cielo: lado del cubo en el que se hornea el cielo (una vez por escena)
  // grano: amplitud del grano/dither en niveles de 8 bits
  final: { sombra: 2048, ao: 0.33, aoMuestras: 8, bloom: 0.42, aa: "fxaa", msaa: 0, grano: 1.6, cielo: 512 },
  vista: { sombra: 1024, ao: 0, aoMuestras: 8, bloom: 0.3, aa: "msaa", msaa: 4, grano: 0, cielo: 256 },
}[CALIDAD];
if (window.__ESTUDIO_AJUSTES) Object.assign(AJUSTES, window.__ESTUDIO_AJUSTES);   // para medir variantes

const vertical = plan.formato === "vertical";
// En 9:16 el ancho manda: un campo vertical más abierto evita cortar el objeto a los lados.
const camara = new THREE.PerspectiveCamera(vertical ? 44 : 40, plan.ancho / plan.alto, 0.1, 200);
const col = (hex) => new THREE.Color(hex);
const mat = (hex, o = {}) => new THREE.MeshStandardMaterial({ color: col(hex), roughness: 0.42, metalness: 0.1, ...o });
const asp = (e) => (e && e.datos && e.datos.aspecto) || {};

// Material del cuerpo principal: color y material pedidos, o el de la paleta.
function matPrincipal(e, defecto, extra = {}) {
  const a = asp(e), m = a.material || {};
  return new THREE.MeshStandardMaterial({
    color: col(a.color || defecto), roughness: m.rugosidad ?? extra.roughness ?? 0.42, metalness: m.metal ?? extra.metalness ?? 0.1,
    transparent: m.opacidad != null || !!extra.transparent, opacity: m.opacidad ?? extra.opacity ?? 1, flatShading: !!extra.flatShading,
  });
}
// Material de las partes («techo verde», «anillos dorados»).
const matParte = (e, defecto, extra = {}) => mat(asp(e).color2 || defecto, extra);

// Luz de estudio de los visuales sueltos (objeto, producto, botella…): cielo/suelo, clave con
// sombra suave sobre el piso y contraluz. El brillo de los reflejos lo pone el entorno de estudio.
function luces(escena, e) {
  const noche = asp(e).noche;
  escena.add(new THREE.HemisphereLight(col(noche ? "#9fb4ff" : P.claro), col(noche ? "#1a2150" : P.fondo2), noche ? 0.8 : 1.15));
  const clave = new THREE.DirectionalLight(noche ? 0xcfdcff : 0xffffff, noche ? 1.5 : 2.4);
  clave.position.set(4, 6, 5);
  sombraSuave(clave, 5, 0.6);
  escena.add(clave);
  const contra = new THREE.DirectionalLight(col(noche ? "#ffb347" : P.acento), noche ? 1.6 : 1.2);
  contra.position.set(-5, 3, -4);
  escena.add(contra);
}

// Suelo: disco suave de la paleta, o el del entorno pedido (pasto, arena, nieve…) con árboles.
// Encima, un disco que sólo pinta la sombra (ShadowMaterial): el fondo sigue transparente.
function piso(escena, e, r = 3.2, y = -1.2, arbolesPorDefecto = 0) {
  const a = asp(e);
  const suelo = a.suelo
    ? new THREE.Mesh(new THREE.CircleGeometry(r * 1.4, 64), mat(a.suelo, { roughness: 0.95 }))
    : new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshBasicMaterial({ color: col(P.tinta), transparent: true, opacity: 0.18 }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.position.y = y;
  suelo.receiveShadow = true;
  suelo.userData.noProyecta = true;
  escena.add(suelo);
  if (!a.suelo) {
    const sombra = new THREE.Mesh(new THREE.CircleGeometry(r * 1.25, 64), new THREE.ShadowMaterial({ color: col(P.tinta), opacity: 0.32, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.y = y + 0.002;
    sombra.receiveShadow = true;
    sombra.userData.noProyecta = true;
    escena.add(sombra);
  }
  const n = a.arboles ?? arbolesPorDefecto;
  const azar = rng(12);
  for (let i = 0; i < n; i++) {
    const ang = azar() * 6.28, d = r * 0.85 + azar() * r * 0.45, h = 0.6 + azar() * 0.7;
    const arbol = new THREE.Mesh(new THREE.ConeGeometry(0.3, h, 12), mat(a.nieve ? "#e8eef5" : a.suelo ? "#2f6b34" : P.suave, { flatShading: true }));
    arbol.position.set(Math.cos(ang) * d, y + h / 2, Math.sin(ang) * d);
    escena.add(arbol);
  }
}

function etiqueta(texto, ancho = 512, alto = 256, fondo = P.acento, tinta = P.claro) {
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  const x = c.getContext("2d");
  x.fillStyle = fondo;
  x.fillRect(0, 0, ancho, alto);
  x.fillStyle = tinta;
  x.font = `400 ${Math.round(alto * 0.34)}px "JMD Archivo", sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(String(texto).slice(0, 18), ancho / 2, alto / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rng(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const malla = (geo, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
};

// ── Escenas en movimiento ─────────────────────────────────────────────────
// «Un auto manejando por la carretera»: el objeto se queda cerca del centro y el
// mundo pasa a su lado (pista que corre, árboles, postes, edificios, nubes, olas).
// Todo sale de t: cada pieza vuelve a entrar por el otro lado con un módulo.
const CIELO = { dia: "#cfe3f4", tarde: "#f6c9a0", noche: "#0b1430" };
const LARGO = 64;
const envolver = (x) => ((((x + LARGO / 2) % LARGO) + LARGO) % LARGO) - LARGO / 2;

function textura(ancho, alto, pintar, rx = 1, ry = 1) {
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  pintar(c.getContext("2d"), ancho, alto);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

function cielo(escena, a, lejos = 48) {
  const fondo = col(a.noche ? CIELO.noche : a.entorno === "desierto" ? "#f2dfbd" : a.entorno === "nieve" ? "#e6edf5" : CIELO.dia);
  escena.background = fondo;
  escena.fog = new THREE.Fog(fondo, 12, lejos);
  if (a.noche) {
    const azar = rng(7), pos = [];
    for (let i = 0; i < 400; i++) pos.push((azar() - 0.5) * 160, 6 + azar() * 40, -30 - azar() * 30);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    escena.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
  }
}

// Piezas que pasan: [{ obj, x0, capa }] — capa 1 = al lado, 0.3 = al fondo (paralaje).
function pasar(piezas, avance) {
  for (const p of piezas) p.obj.position.x = envolver(p.x0 - avance * p.capa);
}

function arbolito(alto, color) {
  const g = new THREE.Group();
  g.add(malla(new THREE.CylinderGeometry(0.08, 0.1, alto * 0.35, 8), mat("#6b4a2f"), 0, alto * 0.17));
  g.add(malla(new THREE.ConeGeometry(alto * 0.28, alto * 0.8, 10), mat(color, { flatShading: true }), 0, alto * 0.7));
  return g;
}

function nube(azar) {
  const g = new THREE.Group(), m = mat("#ffffff", { roughness: 1 });
  const n = 3 + Math.floor(azar() * 3);
  for (let i = 0; i < n; i++) {
    const b = malla(new THREE.SphereGeometry(0.6 + azar() * 0.6, 16, 12), m, i * 0.8 - n * 0.4, azar() * 0.3, azar() * 0.4);
    g.add(b);
  }
  return g;
}

// ── Realismo: sombras, cielo y entorno ────────────────────────────────────
// Sombra suave (PCFSoftShadowMap) de una luz direccional. r = medio lado de la caja que cubre.
function sombraSuave(luz, r = 8, intensidad = 1) {
  luz.castShadow = true;
  const s = luz.shadow;
  s.mapSize.set(AJUSTES.sombra, AJUSTES.sombra);
  s.bias = -0.0004;
  s.normalBias = 0.025;
  s.intensity = intensidad;
  const c = s.camera;
  c.left = c.bottom = -r;
  c.right = c.top = r;
  c.near = 0.5;
  c.far = 120;
  c.updateProjectionMatrix();
  return luz;
}

// Encaja la caja de sombra alrededor del foco: la luz mira al foco desde `dir` (unitario, hacia el sol).
// El centro se ajusta a la rejilla de texeles del mapa, así la sombra no tiembla cuando la cámara sigue al actor.
const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3(), _arriba = new THREE.Vector3(0, 1, 0);
function encuadrarSombra(luz, dir, foco, r, lejos = 50) {
  const c = luz.shadow.camera;
  if (Math.abs(c.right - r) > 1e-3) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
  _d.copy(dir).normalize();
  _r.crossVectors(_arriba, _d);
  if (_r.lengthSq() < 1e-8) _r.set(1, 0, 0);
  _r.normalize();
  _u.crossVectors(_d, _r);
  const texel = (2 * r) / luz.shadow.mapSize.x;
  const a = Math.round(foco.dot(_r) / texel) * texel, b = Math.round(foco.dot(_u) / texel) * texel, k = foco.dot(_d);
  _c.copy(_r).multiplyScalar(a).addScaledVector(_u, b).addScaledVector(_d, k);
  luz.target.position.copy(_c);
  luz.position.copy(_c).addScaledVector(_d, lejos);
  luz.target.updateMatrixWorld();
}

// Marca quién proyecta y quién recibe sombra. userData.noProyecta (pisos, capas lejanas) y
// userData.sinSombra (partículas, halos) mandan; lo transparente o sin luz no proyecta.
function prepararSombras(escena) {
  escena.traverse((o) => {
    if (!o.isMesh || o.userData.sinSombra) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    const conLuz = ms.some((m) => m && !m.isMeshBasicMaterial && !m.isShaderMaterial && !m.isSpriteMaterial);
    if (!conLuz) return;
    const opaco = ms.every((m) => m && (!m.transparent || m.opacity >= 0.85) && m.depthWrite !== false);
    o.receiveShadow = true;
    if (!o.userData.noProyecta && opaco && !o.isShadowMaterial) o.castShadow = true;
  });
}

// Cielo físico (Preetham): el shader del addon Sky con tres agregados que hacen falta aquí:
// ganancia (brillo del cielo frente a la luz de la escena), saturacion y tinte (el Preetham sale pálido con el sol
// bajo: se le da el color de una foto de atardecer), disco (el sol se dibuja o no:
// en el mapa de entorno no, para no duplicar el brillo de la luz direccional) y suelo (bajo
// el horizonte, el color del suelo; sólo para el mapa de entorno).
const SKY_FRAG = Sky.SkyShader.fragmentShader
  .replace("uniform vec3 up;", "uniform vec3 up;\n\t\tuniform float ganancia;\n\t\tuniform float saturacion;\n\t\tuniform vec3 tinte;\n\t\tuniform float disco;\n\t\tuniform vec3 suelo;\n\t\tuniform float conSuelo;")
  .replace("* sundisk;", "* sundisk * disco;")
  .replace("gl_FragColor = vec4( retColor, 1.0 );", "retColor *= ganancia;\n\t\t\tretColor = max( vec3( 0.0 ), mix( vec3( dot( retColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ), retColor, saturacion ) ) * tinte;\n\t\t\tif ( conSuelo > 0.5 ) retColor = mix( retColor, suelo, smoothstep( 0.0, -0.06, direction.y ) );\n\t\t\tgl_FragColor = vec4( retColor, 1.0 );");
if (!SKY_FRAG.includes("ganancia;") || !SKY_FRAG.includes("* disco;") || !SKY_FRAG.includes("retColor *= ganancia")) console.warn("[estudio] el shader de Sky cambió: el cielo sale sin ajustes");

// Cielo degradado (noche, lluvia, niebla, nieve): cenit → horizonte, con el resplandor del sol o la luna detrás de las nubes.
const DEG_VERT = `varying vec3 vMundo;
void main() { vec4 p = modelMatrix * vec4(position, 1.0); vMundo = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; gl_Position.z = gl_Position.w; }`;
// El cielo horneado: una sola lectura de cubo por píxel de cielo (el Preetham por píxel sale caro en CPU).
// desnivel: en el cielo abierto (avión entre nubes) la cámara está alta y el horizonte queda más abajo.
const CUBO_FRAG = `uniform samplerCube cubo; uniform float desnivel; varying vec3 vMundo;
void main() { vec3 d = normalize(vMundo - cameraPosition); d = normalize(vec3(d.x, d.y + desnivel, d.z)); gl_FragColor = vec4(textureCube(cubo, d).rgb, 1.0); }`;
const DEG_FRAG = `uniform vec3 cenit; uniform vec3 horiz; uniform vec3 suelo; uniform float conSuelo; uniform vec3 solDir; uniform vec3 solColor; uniform float ganancia;
varying vec3 vMundo;
void main() {
  vec3 d = normalize(vMundo - cameraPosition);
  vec3 c = mix(horiz, cenit, pow(max(d.y, 0.0), 0.5));
  float k = max(dot(d, solDir), 0.0);
  c += solColor * (pow(k, 6.0) * 0.35 + pow(k, 60.0) * 0.6);
  c *= ganancia;
  if (conSuelo > 0.5) c = mix(c, suelo, smoothstep(0.0, -0.06, d.y));
  gl_FragColor = vec4(c, 1.0);
}`;

const _cl = (x, a, b) => Math.min(b, Math.max(a, x));
const TR = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
const MC = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];
// Mismo cálculo que el fragment shader de Sky (sin disco solar), en JS: el color de la niebla
// sale del cielo que se ve detrás de las cosas, así lo lejano se funde con el horizonte.
function radianciaPreetham(u, d, out) {
  const s = u.sunPosition.value, sy = s.y / (s.length() || 1);
  const sunE = 1000 * Math.max(0, 1 - Math.exp(-((1.6110731556870734 - Math.acos(_cl(sy, -1, 1))) / 1.5)));
  const fade = 1 - _cl(1 - Math.exp(s.y / 450000), 0, 1), rc = u.rayleigh.value - (1 - fade);
  const cM = 0.2 * u.turbidity.value * 10e-18, mie = u.mieCoefficient.value, g = u.mieDirectionalG.value;
  const z = Math.acos(Math.max(0, d.y)), inv = 1 / (Math.cos(z) + 0.15 * Math.pow(93.885 - (z * 180) / Math.PI, -1.253));
  const sl = s.length() || 1, cosT = (d.x * s.x + d.y * s.y + d.z * s.z) / sl;
  const rP = 0.05968310365946075 * (1 + (cosT * 0.5 + 0.5) ** 2), mP = 0.07957747154594767 * ((1 - g * g) / Math.pow(1 - 2 * g * cosT + g * g, 1.5));
  const k = _cl(Math.pow(1 - sy, 5), 0, 1), v = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const bR = TR[i] * rc, bM = 0.434 * cM * MC[i] * mie, Fex = Math.exp(-(bR * 8400 * inv + bM * 1250 * inv)), r = (bR * rP + bM * mP) / (bR + bM);
    let Lin = Math.pow(sunE * r * (1 - Fex), 1.5);
    Lin *= 1 + (Math.pow(sunE * r * Fex, 0.5) - 1) * k;
    v[i] = Math.pow((Lin + 0.1 * Fex) * 0.04 + [0, 0.0003, 0.00075][i], 1 / (1.2 + 1.2 * fade)) * u.ganancia.value;
  }
  const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], k2 = u.saturacion.value, ti = u.tinte.value;
  return out.setRGB(Math.max(0, l + (v[0] - l) * k2) * ti.x, Math.max(0, l + (v[1] - l) * k2) * ti.y, Math.max(0, l + (v[2] - l) * k2) * ti.z, THREE.LinearSRGBColorSpace);
}

// Arma el cielo de una escena exterior. o = { fisico, sol (Vector3 hacia el sol), turbidez, rayleigh, mie, mieG,
// ganancia, saturacion, tinte [r, g, b], desnivel, cenit, horiz, solColor, suelo (color del suelo para el entorno) }.
// Devuelve { malla, colorHacia(dir, out), entorno() }: la malla sigue a la cámara (mover la pone en camara.position).
function cieloEscena(o) {
  const solDir = (o.sol || new THREE.Vector3(0.4, 0.8, 0.4)).clone().normalize();
  let material;
  if (o.fisico) {
    material = new THREE.ShaderMaterial({
      name: "CieloFisico", vertexShader: Sky.SkyShader.vertexShader, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
      uniforms: { ...THREE.UniformsUtils.clone(Sky.SkyShader.uniforms), ganancia: { value: o.ganancia ?? 0.5 }, saturacion: { value: o.saturacion ?? 1 }, tinte: { value: new THREE.Vector3(...(o.tinte || [1, 1, 1])) }, disco: { value: 1 }, suelo: { value: new THREE.Color(0, 0, 0) }, conSuelo: { value: 0 } },
    });
    const u = material.uniforms;
    u.turbidity.value = o.turbidez ?? 2.5;
    u.rayleigh.value = o.rayleigh ?? 1.2;
    u.mieCoefficient.value = o.mie ?? 0.005;
    u.mieDirectionalG.value = o.mieG ?? 0.8;
    u.sunPosition.value.copy(solDir);
  } else {
    material = new THREE.ShaderMaterial({
      name: "CieloDegradado", vertexShader: DEG_VERT, fragmentShader: DEG_FRAG, side: THREE.BackSide, depthWrite: false,
      uniforms: { cenit: { value: col(o.cenit || "#6f8fb0") }, horiz: { value: col(o.horiz || "#cfd8e0") }, suelo: { value: new THREE.Color(0, 0, 0) }, conSuelo: { value: 0 },
        solDir: { value: solDir }, solColor: { value: col(o.solColor || "#000000") }, ganancia: { value: o.ganancia ?? 1 } },
    });
  }
  // Se hornea una vez en un cubo; la malla que se ve sólo lee ese cubo.
  const cuboRT = new THREE.WebGLCubeRenderTarget(AJUSTES.cielo, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  {
    const s = new THREE.Scene(), caja = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    caja.scale.setScalar(40);
    s.add(caja);
    const sombras = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    new THREE.CubeCamera(0.1, 100, cuboRT).update(renderer, s);
    renderer.shadowMap.autoUpdate = sombras;
    caja.geometry.dispose();
  }
  const visible = new THREE.ShaderMaterial({ name: "CieloHorneado", vertexShader: DEG_VERT, fragmentShader: CUBO_FRAG, side: THREE.BackSide, depthWrite: false, uniforms: { cubo: { value: cuboRT.texture }, desnivel: { value: o.desnivel || 0 } } });
  const malla = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), visible);
  malla.scale.setScalar(80);
  malla.frustumCulled = false;
  malla.renderOrder = 1e6;                       // se dibuja al final de lo opaco: sólo donde no hay nada (prueba de profundidad)
  malla.userData.sinSombra = malla.userData.sinAO = true;
  const u = material.uniforms;
  const _dd = new THREE.Vector3();
  const colorHacia = (d0, out) => {
    const d = _dd.set(d0.x, d0.y + (o.desnivel || 0), d0.z).normalize();
    if (o.fisico) return radianciaPreetham(u, d, out);
    const h = Math.pow(Math.max(d.y, 0), 0.5), k = Math.max(0, d.dot(solDir));
    out.copy(u.horiz.value).lerp(u.cenit.value, h);
    out.r += u.solColor.value.r * Math.pow(k, 6) * 0.35; out.g += u.solColor.value.g * Math.pow(k, 6) * 0.35; out.b += u.solColor.value.b * Math.pow(k, 6) * 0.35;
    return out.multiplyScalar(u.ganancia.value);
  };
  // Mapa de entorno: el mismo cielo sin disco solar y con el suelo abajo, prefiltrado con PMREM una sola vez.
  const entorno = () => {
    const m2 = material.clone();
    m2.uniforms.conSuelo.value = 1;
    m2.uniforms.suelo.value = o.suelo ? o.suelo.clone() : new THREE.Color(0.08, 0.08, 0.08);
    if (m2.uniforms.disco) m2.uniforms.disco.value = 0;
    const s = new THREE.Scene(), caja = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m2);
    caja.scale.setScalar(40);
    s.add(caja);
    const tex = mapaEntorno(s);
    m2.dispose();
    caja.geometry.dispose();
    return tex;
  };
  return { malla, material, colorHacia, entorno, solDir };
}

// PMREM de una escena (cielo + suelo). Se arma una vez por escena; nunca por cuadro.
let _pmrem = null;
function mapaEntorno(escenaEnv) {
  if (!_pmrem) _pmrem = new THREE.PMREMGenerator(renderer);
  const sombras = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  const rt = _pmrem.fromScene(escenaEnv, 0, 0.1, 100);   // cubo de 256 (fijo en r170)
  renderer.shadowMap.autoUpdate = sombras;
  return rt.texture;
}
// Entorno de estudio (RoomEnvironment) para los visuales sueltos: reflejos de softbox en vidrio y metal.
let _estudio = null;
function entornoEstudio() {
  if (!_estudio) {
    if (!_pmrem) _pmrem = new THREE.PMREMGenerator(renderer);
    const sala = new RoomEnvironment();
    _estudio = _pmrem.fromScene(sala, 0.04).texture;
    sala.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  return _estudio;
}

export { THREE, plan, P, canvas, renderer, vertical, camara, col, mat, asp, matPrincipal, matParte, luces, piso, etiqueta, rng, malla, CIELO, LARGO, envolver, textura, cielo, pasar, arbolito, nube,
  CALIDAD, AJUSTES, sombraSuave, encuadrarSombra, prepararSombras, cieloEscena, mapaEntorno, entornoEstudio };
