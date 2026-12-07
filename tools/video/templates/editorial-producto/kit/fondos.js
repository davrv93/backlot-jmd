// Fondos abstractos del anuncio editorial, en three.js y con los colores de cada marca. Cada fondo es una escena de
// estudio: un telón (o un mundo abstracto) y un piso que se junta con él en la fila «horizonte» de la foto, para que
// el producto apoye donde apoyaba el frasco original. Se prerenderizan a JPG (fondos.cjs) y funcionan sin internet.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from './lib/addons/environments/RoomEnvironment.js';
import { RGBELoader } from './lib/addons/loaders/RGBELoader.js';
import { EffectComposer } from './lib/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './lib/addons/postprocessing/RenderPass.js';
import { GTAOPass } from './lib/addons/postprocessing/GTAOPass.js';
import { BokehPass } from './lib/addons/postprocessing/BokehPass.js';
import { ShaderPass } from './lib/addons/postprocessing/ShaderPass.js';
import { OutputPass } from './lib/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from './lib/addons/postprocessing/UnrealBloomPass.js';
import { Reflector } from './lib/addons/objects/Reflector.js';
import { RectAreaLightUniformsLib } from './lib/addons/lights/RectAreaLightUniformsLib.js';
RectAreaLightUniformsLib.init();

export const ESTILOS = ['seda', 'cromo', 'vidrio', 'tunel', 'marmol', 'neon', 'ventana', 'bauhaus', 'dunas', 'pedestal'];

let renderer, ENV, LISTO;
// Grano de película y viñeta: lo último que se aplica, como en una foto.
const GRANO = { uniforms: { tDiffuse: { value: null }, uSemilla: { value: 1 } }, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSemilla; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uSemilla) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float v = smoothstep(.95, .35, length((vUv - .5) * vec2(1., 1.15))); c.rgb *= mix(.82, 1., v);
      c.rgb += (h(vUv * 1733.) - .5) * .035; gl_FragColor = c; }` };
function motor() {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  ENV = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  // luz y reflejos de un estudio de verdad (HDRI de Poly Haven, CC0) cuando termina de cargar
  LISTO = new Promise((ok) => new RGBELoader().load('hdri/estudio_suave.hdr', (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping; ENV = new THREE.PMREMGenerator(renderer).fromEquirectangular(t).texture; ok();
  }, undefined, () => ok()));
}

function semilla(n) { let a = n | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const C = (h) => new THREE.Color(h);
const mezcla = (a, b, t) => C(a).lerp(C(b), t);
function lienzo(w, h, pintar, cs = THREE.SRGBColorSpace) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  pintar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = cs; t.anisotropy = 8; return t;
}
function degradadoVertical(colores) {
  return lienzo(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); colores.forEach((c, i) => gr.addColorStop(i / (colores.length - 1), c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
}
// Ciclorama (fondo infinito de estudio): piso y pared unidos por una curva, sin línea de horizonte.
function ciclorama(z0 = -3, R = 1.6) {
  const perfil = [];
  for (let i = 0; i <= 24; i++) perfil.push([0, 20 - i * ((20 - (z0 + R)) / 24)]); // piso: [y, z]
  for (let i = 1; i <= 40; i++) { const a = (i / 40) * Math.PI / 2; perfil.push([R - R * Math.cos(a), z0 + R - R * Math.sin(a)]); }
  for (let i = 1; i <= 24; i++) perfil.push([R + i * (26 / 24), z0]);
  let total = 0; const s = [0];
  for (let i = 1; i < perfil.length; i++) { total += Math.hypot(perfil[i][0] - perfil[i - 1][0], perfil[i][1] - perfil[i - 1][1]); s.push(total); }
  const g = new THREE.PlaneGeometry(60, 1, 8, perfil.length - 1), pos = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < pos.count; k++) { const fila = Math.round((0.5 - pos.getY(k)) * (perfil.length - 1)); const [y, z] = perfil[fila]; pos.setXYZ(k, pos.getX(k), y, z); uv.setY(k, s[fila] / total); }
  g.computeVertexNormals();
  return g;
}
const telon = (mat, z = -3) => {
  // un material plano no recibe luz: se pasa a uno de papel mate, así la luz del estudio lo modela
  const m = mat.isMeshBasicMaterial ? new THREE.MeshStandardMaterial({ color: mat.color, map: mat.map, roughness: 0.92,
    emissive: mat.color.clone().multiplyScalar(0.38), emissiveMap: mat.map }) : mat; // la mitad del tono es propio; la otra mitad, luz del estudio
  m.side = THREE.DoubleSide; // el perfil queda con las caras hacia atrás: sin esto la cámara no lo dibuja
  const malla = new THREE.Mesh(ciclorama(z), m); malla.receiveShadow = true; return malla;
};
// Piso brillante: una capa de color que se funde con el ciclorama y, debajo, un espejo que suma el reflejo.
function piso(color, rug = 0.25, z = -3) {
  const g = new THREE.Group();
  const fundido = lienzo(4, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000'); gr.addColorStop(0.18, '#fff'); gr.addColorStop(1, '#fff'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }, THREE.NoColorSpace);
  const capa = new THREE.Mesh(new THREE.PlaneGeometry(60, 22), new THREE.MeshPhysicalMaterial({ color: C(color), roughness: rug, clearcoat: 0.9, clearcoatRoughness: 0.12,
    envMapIntensity: 0.8, transparent: true, alphaMap: fundido }));
  capa.rotation.x = -Math.PI / 2; capa.position.set(0, 0.004, z + 1.6 + 11); capa.receiveShadow = true;
  const espejo = new Reflector(new THREE.PlaneGeometry(60, 22), { textureWidth: 1024, textureHeight: 1024, color: new THREE.Color(rug < 0.2 ? 0x5a5a5a : 0x363636) });
  espejo.material.blending = THREE.AdditiveBlending; espejo.material.transparent = true; espejo.material.depthWrite = false; espejo.renderOrder = 2;
  espejo.rotation.x = -Math.PI / 2; espejo.position.set(0, 0.008, z + 1.6 + 11);
  g.add(capa, espejo);
  return g;
}
function luces(escena, c1 = 0xffffff, fuerza = 2.4, desde = [-4, 7, 6]) {
  const k = new THREE.DirectionalLight(c1, fuerza * 0.55); k.position.set(...desde); k.castShadow = true;
  k.shadow.mapSize.set(2048, 2048); k.shadow.radius = 10; k.shadow.blurSamples = 20; Object.assign(k.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
  // caja de luz grande arriba y adelante (luces suaves y degradé en la pared), y un recorte detrás
  const caja = new THREE.RectAreaLight(c1, fuerza * 6, 8, 3); caja.position.set(desde[0] * 0.4, 7.5, 4); caja.lookAt(0, 1.5, -2);
  const frente = new THREE.RectAreaLight(c1, fuerza * 3.5, 10, 6); frente.position.set(0, 3, 9); frente.lookAt(0, 2, -3);
  escena.add(frente);
  const recorte = new THREE.RectAreaLight(0xffffff, fuerza * 4, 2, 8); recorte.position.set(-desde[0], 4, -1.2); recorte.lookAt(0, 3, -3);
  escena.add(k, caja, recorte, new THREE.HemisphereLight(0xffffff, 0x222222, 0.35));
}

/* ---------------- estilos ---------------- */
const HACER = {
  seda(e, p, r) { // telas de satén que caen en ondas
    e.add(telon(new THREE.MeshBasicMaterial({ map: degradadoVertical([p.c3, p.c2]) })), piso(p.c1, 0.3));
    for (let i = 0; i < 3; i++) {
      const g = new THREE.PlaneGeometry(14, 7, 220, 110), pos = g.attributes.position, f = 0.6 + r() * 0.5, fase = r() * 6;
      for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k); pos.setZ(k, Math.sin(x * f + fase + y * 0.35) * 0.55 + Math.sin(x * 0.27 + y * 0.9) * 0.4); }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: mezcla(p.c1, p.c2, i * 0.4), roughness: 0.35, sheen: 1, sheenColor: C(p.c3), sheenRoughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 0.9 }));
      m.position.set((i - 1) * 1.3, 2.6 + i * 1.0, -2.2 - i * 0.4); m.rotation.set(-0.35, 0.25 * (i - 1), 0.25 * (r() - 0.5)); m.castShadow = true;
      e.add(m);
    }
    luces(e, 0xfff6ec, 2.6);
  },
  cromo(e, p, r) { // gotas de metal líquido flotando
    e.add(telon(new THREE.MeshBasicMaterial({ map: degradadoVertical([p.c2, p.c1]) })), piso(p.c1, 0.12));
    for (let i = 0; i < 9; i++) {
      const rad = 0.18 + r() * 0.5, m = new THREE.Mesh(new THREE.SphereGeometry(rad, 64, 48), new THREE.MeshStandardMaterial({ color: mezcla('#ffffff', p.c3, 0.35), metalness: 1, roughness: 0.05 }));
      const lado = i % 2 ? 1 : -1;
      m.position.set(lado * (1.0 + r() * 1.5), 0.5 + r() * 5.5, -2.5 + r() * 1.8); m.scale.set(1, 0.8 + r() * 0.5, 1); m.castShadow = true; e.add(m);
    }
    const anillo = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.09, 32, 160), new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 1, roughness: 0.08 }));
    anillo.position.set(0, 4.2, -2.6); anillo.rotation.x = 0.3; e.add(anillo);
    luces(e, 0xffffff, 2.2);
  },
  vidrio(e, p, r) { // paneles de vidrio esmerilado con luz de color detrás
    e.add(telon(new THREE.MeshBasicMaterial({ map: degradadoVertical([p.c3, p.c1, p.c2]) })), piso(p.c2, 0.2));
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new RoundedBoxGeometry(0.7 + r() * 0.9, 1.6 + r() * 2.6, 0.06, 4, 0.05), new THREE.MeshPhysicalMaterial({ color: mezcla('#ffffff', p.c3, 0.3), transmission: 1, roughness: 0.35, thickness: 0.4, ior: 1.45, envMapIntensity: 1.2 }));
      m.position.set(-2.7 + i * 0.9 + r() * 0.2, 1.2 + r() * 3, -2 + r() * 0.8); m.rotation.y = (r() - 0.5) * 0.9; m.rotation.z = (r() - 0.5) * 0.3; e.add(m);
    }
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.6, 64), new THREE.MeshBasicMaterial({ color: C(p.c3) })); halo.position.set(0.9, 4.6, -2.95); e.add(halo);
    luces(e, 0xffffff, 1.8);
  },
  tunel(e, p) { // arcos que se alejan con un filo de luz
    e.add(telon(new THREE.MeshBasicMaterial({ color: C(p.c1).multiplyScalar(0.35) }), -14), piso(p.c1, 0.18, -14));
    for (let i = 0; i < 9; i++) {
      const forma = new THREE.Shape(); const w = 5.2, h = 6.5, rr = 2.4;
      forma.moveTo(-w / 2, 0); forma.lineTo(-w / 2, h - rr); forma.absarc(0, h - rr, w / 2, Math.PI, 0, true); forma.lineTo(w / 2, 0);
      const hueco = new THREE.Path(); const wi = w - 0.3, hi = h - 0.15, ri = rr - 0.15;
      hueco.moveTo(-wi / 2, 0); hueco.lineTo(-wi / 2, hi - ri); hueco.absarc(0, hi - ri, wi / 2, Math.PI, 0, true); hueco.lineTo(wi / 2, 0);
      forma.holes.push(hueco);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: 0.08, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: C(p.c2), emissive: C(p.c3), emissiveIntensity: 1.6 - i * 0.15, roughness: 0.4 }));
      m.position.set(0, 0, -1.5 - i * 1.4); m.scale.setScalar(1 + i * 0.02); e.add(m);
    }
    luces(e, 0xffffff, 1.0);
  },
  marmol(e, p, r) { // mármol con vetas en el color de la marca y un plinto
    const veta = lienzo(1024, 1024, (g, w, h) => {
      g.fillStyle = mezcla('#f4f1ec', p.c3, 0.12).getStyle(); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = (i % 3 ? mezcla('#8d8882', p.c1, 0.4) : C(p.c2)).getStyle(); g.globalAlpha = 0.3 + r() * 0.45; g.lineWidth = 1 + r() * 5;
        g.beginPath(); let x = r() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (r() - 0.5) * 60; y += 12 + r() * 20; g.lineTo(x, y); } g.stroke();
      }
      g.globalAlpha = 1;
    });
    const mat = new THREE.MeshPhysicalMaterial({ map: veta, roughness: 0.25, clearcoat: 0.7 });
    e.add(telon(mat));
    const ps = piso("#ffffff", 0.2); ps.children[0].visible = false; e.add(ps); // el ciclorama ya es de mármol: solo el reflejo
    const plinto = new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.5, 1.0, 4, 0.04), mat); plinto.position.set(-2.0, 0.75, -2.3); plinto.castShadow = true; e.add(plinto);
    const esfera = new THREE.Mesh(new THREE.SphereGeometry(0.42, 64, 48), new THREE.MeshStandardMaterial({ color: C(p.c2), metalness: 0.9, roughness: 0.2 })); esfera.position.set(-1.95, 1.92, -2.2); esfera.castShadow = true; e.add(esfera);
    luces(e, 0xfff4e6, 2.8, [5, 8, 6]);
  },
  neon(e, p, r) { // tubos de neón sobre telón oscuro y piso que brilla
    e.add(telon(new THREE.MeshBasicMaterial({ color: 0x07070b })), piso('#0b0b10', 0.08));
    const tubo = (pts, color) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 200, 0.05, 12, false), new THREE.MeshBasicMaterial({ color: C(color).multiplyScalar(2.2) })); e.add(m); };
    tubo([[-2.6, 0.4, -2.8], [-1.9, 4.2, -2.8], [-0.6, 6.2, -2.8]], p.c3);
    tubo([[2.6, 0.8, -2.8], [1.8, 4.8, -2.8], [0.5, 5.9, -2.8]], p.c2);
    for (let i = 0; i < 3; i++) tubo([[-4, 6.9 - i * 0.35, -2.9], [4, 7.1 - i * 0.35, -2.9]], i ? p.c2 : p.c3);
    const brillo = new THREE.PointLight(C(p.c3), 30, 12); brillo.position.set(-1.6, 3.5, -2); e.add(brillo);
    const brillo2 = new THREE.PointLight(C(p.c2), 30, 12); brillo2.position.set(1.6, 3.5, -2); e.add(brillo2);
  },
  ventana(e, p) { // pared y mesa con la sombra de una ventana (sustituye a la foto con la caja de 9PM)
    e.add(telon(new THREE.MeshStandardMaterial({ color: mezcla('#ece6dc', p.c3, 0.12), roughness: 0.92 })), piso(mezcla('#f2efe9', p.c3, 0.08).getStyle(), 0.2));
    const mascara = lienzo(512, 512, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
      for (let cx = 0; cx < 3; cx++) for (let cy = 0; cy < 3; cy++) g.fillRect(70 + cx * 128, 70 + cy * 128, 112, 112);
    }, THREE.NoColorSpace);
    const sol = new THREE.SpotLight(0xfff0d8, 900, 60, 0.33, 0.55, 1.1);
    sol.position.set(-14, 13, 9); sol.target.position.set(1.5, 3, -3); sol.map = mascara;
    sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
    e.add(sol, sol.target, new THREE.HemisphereLight(0xfffaf2, 0xd8d0c4, 1.0));
  },
  bauhaus(e, p, r) { // discos y medias lunas planas, a lo Bauhaus
    e.add(telon(new THREE.MeshBasicMaterial({ color: mezcla(p.c3, '#ffffff', 0.55) })), piso(mezcla(p.c3, '#ffffff', 0.4).getStyle(), 0.5));
    const cols = [p.c1, p.c2, p.c3, '#1b1b1f', '#f4efe6'];
    for (let i = 0; i < 9; i++) {
      const rad = 0.4 + r() * 1.0, medio = r() > 0.5;
      const m = new THREE.Mesh(new THREE.CircleGeometry(rad, 64, 0, medio ? Math.PI : Math.PI * 2), new THREE.MeshStandardMaterial({ color: C(cols[i % cols.length]), roughness: 0.8 }));
      m.position.set(-2.7 + r() * 5.4, 1 + r() * 6, -2.9 + i * 0.01); m.rotation.z = Math.floor(r() * 4) * Math.PI / 2; m.castShadow = true; e.add(m);
    }
    luces(e, 0xffffff, 2.0, [-3, 6, 8]);
  },
  dunas(e, p, r) { // dunas suaves bajo un cielo degradado
    e.add(telon(new THREE.MeshBasicMaterial({ map: degradadoVertical([mezcla(p.c3, '#ffffff', 0.3).getStyle(), p.c2]) }), -20));
    const g = new THREE.PlaneGeometry(60, 40, 240, 160), pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) { const x = pos.getX(k), y = pos.getY(k); pos.setZ(k, Math.max(0, Math.sin(x * 0.18 + y * 0.12) * 1.6 + Math.sin(x * 0.07 - y * 0.2) * 1.2) * smooth(y)); }
    function smooth(y) { return Math.min(1, Math.max(0, (y - 3) / 12)); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: mezcla(p.c1, '#e9d8b8', 0.55), roughness: 0.95 }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.03, -8); m.receiveShadow = true; m.castShadow = true; e.add(m);
    const sol = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshBasicMaterial({ color: mezcla(p.c3, '#ffffff', 0.6) })); sol.position.set(2.5, 9, -19.9); e.add(sol);
    luces(e, 0xfff0dc, 3.0, [-12, 5, -6]);
  },
  pedestal(e, p) { // podios escalonados en los colores de la marca
    e.add(telon(new THREE.MeshBasicMaterial({ map: degradadoVertical([mezcla(p.c3, '#ffffff', 0.25).getStyle(), p.c1]) })), piso(p.c1, 0.3));
    const podio = (rad, alto, x, z, color) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, alto, 96), new THREE.MeshPhysicalMaterial({ color: C(color), roughness: 0.3, clearcoat: 0.6 })); m.position.set(x, alto / 2, z); m.castShadow = m.receiveShadow = true; e.add(m); };
    podio(1.5, 0.3, 0, -0.6, p.c2); podio(0.8, 1.5, -2.0, -2.1, p.c3); podio(0.65, 2.6, 2.0, -2.3, p.c2); podio(0.4, 0.8, 1.3, -1.3, p.c3);
    luces(e, 0xffffff, 2.4, [3, 8, 6]);
  },
};

// Fondo de w × h con el piso juntándose con el telón en la fila `horizonte` (fracción desde arriba).
export async function renderFondo({ w, h, horizonte, estilo, colores, n = 1 }) {
  motor();
  await LISTO;
  renderer.setPixelRatio(2); // supermuestreo: se dibuja al doble y se reduce al guardar
  renderer.setSize(w, h, false);
  const e = new THREE.Scene(); e.environment = ENV; e.environmentIntensity = 0.9;
  HACER[estilo](e, { c1: colores[0], c2: colores[1], c3: colores[2] }, semilla(n * 7919 + estilo.length));
  const fov = 50, tz = 3, dist = 9;
  const camY = (horizonte - 0.5) * 2 * dist * Math.tan((fov * Math.PI) / 360); // la junta piso-telón cae en `horizonte`
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 200);
  cam.position.set(0, camY, dist - tz); cam.lookAt(0, camY, -tz);
  // posproceso de foto: oclusión ambiental en los rincones, profundidad de campo enfocada en el producto, grano y viñeta
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(2); composer.setSize(w, h);
  composer.addPass(new RenderPass(e, cam));
  const ao = new GTAOPass(e, cam, w * 2, h * 2);
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.4 });
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
  if (['neon', 'tunel', 'vidrio', 'cromo'].includes(estilo)) composer.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), estilo === 'neon' ? 1.1 : estilo === 'cromo' ? 0.25 : 0.45, 0.6, estilo === 'cromo' ? 0.9 : 0.72));
  composer.addPass(new BokehPass(e, cam, { focus: dist - 0.2, aperture: estilo === 'tunel' || estilo === 'dunas' ? 0.0012 : 0.0028, maxblur: 0.012 }));
  composer.addPass(new OutputPass());
  const grano = new ShaderPass(GRANO); grano.uniforms.uSemilla.value = n * 1.37; composer.addPass(grano);
  composer.render();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, w, h);
  composer.dispose();
  return c.toDataURL('image/jpeg', 0.94);
}
window.__fondos = { renderFondo, ESTILOS };
