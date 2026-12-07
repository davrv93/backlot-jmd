// Motor 3D del anuncio 9PM (versión «realista»).
//
// Cada plano deja de ser una foto que se mueve entera. Se arma en Three.js por capas a distinta
// profundidad, así cada objeto se mueve por su cuenta y la cámara produce paralaje real:
//   - fondo sin frasco (inpaint), desplazado en profundidad por zonas (pared, piso, cielo, agua);
//   - frasco recortado, en su propio plano, con destellos que lo recorren;
//   - cintas cromadas 3D con reflejos de estudio, que pasan por delante y por detrás del frasco;
//   - humo, niebla, nubes que fluyen, agua con ondas, polvo en la luz y chispas.
// El tiempo sale siempre de la línea de tiempo (hf-seek / onUpdate): mismo cuadro, misma imagen.
import * as THREE from 'three';

const W = 1080, H = 1350, D = 2400;
const FOV = (2 * Math.atan(H / 2 / D) * 180) / Math.PI;

/* ---------------- utilidades deterministas ---------------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sineIO = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
const expoOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t, 0, 1)));
const cubicIO = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
function tramos(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  }
  return pts[pts.length - 1][1];
}
// destello que cruza: 0 → 1 → 0 entre a y b
const pulso = (a, b, t) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)));

/* ---------------- render ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // las fotos pasan tal cual, sin recodificar
renderer.toneMapping = THREE.NoToneMapping;

const pendientes = [];
const cargador = new THREE.TextureLoader();
function textura(url) {
  let t;
  pendientes.push(new Promise((ok, ko) => { t = cargador.load(url, () => ok(), undefined, ko); }));
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

const GLSL_RUIDO = /* glsl */ `
  float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
  float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
`;

const GLSL_GRADO = /* glsl */ `
  vec3 grado(vec3 c){
    if (uGrado.w <= 0.) return c;
    float l = dot(c, vec3(.299,.587,.114));
    vec3 t = mix(uGrado.rgb * l * 1.18, mix(vec3(l), uGrado.rgb * l * 1.05 + .08, .45), smoothstep(.55, 1., l));
    return mix(c, clamp(t, 0., 1.), uGrado.w);
  }
`;

/* ---------------- entorno de estudio para el cromo ---------------- */
function entornoCromo(claro) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const fondo = g.createLinearGradient(0, 0, 0, 512);
  if (claro) { fondo.addColorStop(0, '#f4f6f8'); fondo.addColorStop(0.38, '#aeb5bf'); fondo.addColorStop(0.5, '#3b4048'); fondo.addColorStop(0.62, '#15181c'); fondo.addColorStop(1, '#08090b'); }
  else { fondo.addColorStop(0, '#8e98a6'); fondo.addColorStop(0.4, '#2b3038'); fondo.addColorStop(0.52, '#0c0e11'); fondo.addColorStop(1, '#030304'); }
  g.fillStyle = fondo; g.fillRect(0, 0, 1024, 512);
  // cajas de luz: franjas blancas suaves en varias direcciones (dan el reflejo de cromo)
  const caja = (x, y, w, h, a) => {
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.75, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  };
  caja(60, 40, 120, 360, 1); caja(280, 100, 40, 300, 0.95); caja(470, 20, 200, 150, 1); caja(720, 70, 70, 340, 1);
  caja(880, 180, 120, 110, 0.9); caja(0, 236, 1024, 14, 0.7); caja(380, 300, 60, 160, 0.6);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.NoColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(t).texture;
  pm.dispose();
  return env;
}
const ENV_CLARO = entornoCromo(true), ENV_OSCURO = entornoCromo(false);
const CROMOS = [];
const cromo = (tinte = 0xe9eef4, rugosidad = 0.12, env = ENV_OSCURO, intensidad = 1.35) => {
  if (!REALISTA) return new THREE.MeshStandardMaterial({ color: tinte, metalness: 1, roughness: rugosidad, envMap: env, envMapIntensity: intensidad, side: THREE.DoubleSide });
  const color = TINTE_CINTA ? new THREE.Color(tinte).lerp(new THREE.Color(TINTE_CINTA), 0.55) : new THREE.Color(tinte);
  const m = new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: Math.max(0.05, rugosidad * 0.7), envMap: env, envMapIntensity: intensidad * 1.1,
    clearcoat: 0.6, clearcoatRoughness: 0.08, side: THREE.DoubleSide });
  // cinta_luz (opcional, por marca): la cinta brilla en su color y no se ve negra donde refleja la parte oscura del estudio
  if (TINTE_CINTA && PROPIAS.cinta_luz) { m.emissive = new THREE.Color(TINTE_CINTA); m.emissiveIntensity = PROPIAS.cinta_luz; }
  CROMOS.push(m);
  return m;
};


/* ---------------- capas ---------------- */
// Pasa de píxel de la foto a coordenadas de cuadro (centro del video = 0, y hacia abajo).
function mapeo(iw, ih, sc, ox, oy) {
  return (px, py) => [(px - iw / 2) * sc + ox, (py - ih / 2) * sc + oy];
}
// Fondo: malla densa; cada vértice va a su profundidad y se agranda (D−z)/D para que, con la
// cámara en reposo, la foto se vea idéntica. Al moverse la cámara aparece el paralaje.
function placa({ tex, iw, ih, sc, ox = 0, oy = 0, prof, frag, uniforms = {}, margen = 0.08, seg = [56, 96] }) {
  const g = new THREE.PlaneGeometry(1, 1, seg[0], seg[1]);
  const pos = g.attributes.position, uv = g.attributes.uv;
  const img = new Float32Array(pos.count * 2);
  const aFrame = mapeo(iw, ih, sc, ox, oy);
  for (let i = 0; i < pos.count; i++) {
    const u = -margen + uv.getX(i) * (1 + 2 * margen);
    const v = -margen + (1 - uv.getY(i)) * (1 + 2 * margen);
    const px = u * iw, py = v * ih;
    const z = prof(clamp(px, 0, iw), clamp(py, 0, ih));
    const k = (D - z) / D;
    const [fx, fy] = aFrame(px, py);
    pos.setXYZ(i, fx * k, -fy * k, z);
    img[i * 2] = u; img[i * 2 + 1] = v;
  }
  g.setAttribute('aImg', new THREE.BufferAttribute(img, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uT: { value: 0 }, uRes: { value: new THREE.Vector2(iw, ih) }, uGrado: { value: new THREE.Vector4(...GRADO) }, ...uniforms },
    vertexShader: `attribute vec2 aImg; varying vec2 vImg; void main(){ vImg = aImg; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uTex; uniform float uT; uniform vec2 uRes; uniform vec4 uGrado; varying vec2 vImg;
      ${GLSL_RUIDO}
      ${GLSL_GRADO}
      vec4 foto(vec2 im){ im = clamp(im, vec2(.001), vec2(.999)); vec4 c = texture2D(uTex, vec2(im.x, 1.-im.y)); c.rgb = grado(c.rgb); return c; }
      ${frag}`,
    depthTest: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 0;
  return mesh;
}

// Frasco: plano propio. El pivote (px de la foto) queda en el origen del grupo: ahí gira y flota.
function frasco({ tex, crop, iw, ih, sc, ox = 0, oy = 0, pivote, z = 0, escala = 1, corte = 2 }) {
  const [bx, by, bw, bh] = crop;
  const aFrame = mapeo(iw, ih, sc, ox, oy);
  const [cfx, cfy] = aFrame(bx + bw / 2, by + bh / 2);
  const [pfx, pfy] = aFrame(pivote[0], pivote[1]);
  const g = new THREE.PlaneGeometry(bw * sc, bh * sc);
  g.translate(cfx - pfx, -(cfy - pfy), 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: tex }, uBrillo: { value: -5 }, uAncho: { value: 0.09 }, uDir: { value: new THREE.Vector2(0.78, 0.62) },
      uLuz: { value: 1 }, uCorte: { value: corte }, uAlfa: { value: 1 }, uReflejo: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uTex; uniform float uBrillo, uAncho, uLuz, uCorte, uAlfa, uReflejo; uniform vec2 uDir; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(uTex, vUv);
        float yTop = 1. - vUv.y;
        c.a *= 1. - smoothstep(uCorte - .006, uCorte, yTop);
        if (uReflejo > .5) c.a *= smoothstep(uCorte - .30, uCorte - .01, yTop);
        if (c.a < .004) discard;
        float lum = dot(c.rgb, vec3(.299,.587,.114));
        float d = dot(vec2(vUv.x, yTop), normalize(uDir)) - uBrillo;
        float banda = exp(-d*d/(uAncho*uAncho));
        float m = smoothstep(.22, .85, lum);
        vec3 col = c.rgb * uLuz + banda * (m * .8 + .05) * vec3(1., .99, .97);
        gl_FragColor = vec4(col, c.a * uAlfa);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 4;
  const k = (D - z) / D;
  const grupo = new THREE.Group();
  grupo.add(mesh);
  grupo.position.set(pfx * k, -pfy * k, z);
  grupo.scale.setScalar(k * escala);
  grupo.userData = { mat, base: grupo.position.clone(), k };
  return grupo;
}

// Cinta cromada 3D. Se reconstruye en cada cuadro a lo largo de un camino; los tramos que quedan
// delante del frasco (z > zCorte) se dibujan después del frasco y los de atrás, antes.
class Cinta {
  constructor({ n = 260, material = cromo(), zCorte = 0, cruz = REALISTA ? 10 : 1, curva = 1.1 } = {}) {
    this.n = n; this.zCorte = zCorte; this.cruz = cruz; this.curva = curva;
    this.geoA = new THREE.BufferGeometry(); this.geoF = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array((n + 1) * (cruz + 1) * 3), 3);
    this.nor = new THREE.BufferAttribute(new Float32Array((n + 1) * (cruz + 1) * 3), 3);
    this.pos.setUsage(THREE.DynamicDrawUsage); this.nor.setUsage(THREE.DynamicDrawUsage);
    for (const g of [this.geoA, this.geoF]) { g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); }
    this.atras = new THREE.Mesh(this.geoA, material); this.atras.renderOrder = 3; this.atras.frustumCulled = false;
    this.frente = new THREE.Mesh(this.geoF, material); this.frente.renderOrder = 5; this.frente.frustumCulled = false;
  }
  // camino(s) → [x, y, z] en coordenadas de cuadro (y hacia abajo); ancho(s) en px; giro(s) en radianes
  actualizar(camino, s0, s1, ancho, giro, arriba = [0, 1, 0]) {
    const n = this.n, P = [], up = new THREE.Vector3(...arriba);
    for (let i = 0; i <= n; i++) {
      const s = lerp(s0, s1, i / n);
      const [x, y, z] = camino(s);
      P.push(new THREE.Vector3(x, -y, z));
    }
    const T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), q = new THREE.Quaternion();
    const idxA = [], idxF = [];
    for (let i = 0; i <= n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)];
      T.subVectors(b, a).normalize();
      B.crossVectors(T, up).normalize();
      const s = lerp(s0, s1, i / n), u = i / n;
      q.setFromAxisAngle(T, giro(s)); B.applyQuaternion(q);
      N.crossVectors(B, T).normalize();
      const fin = suave(0, 0.08, u) * suave(1, 0.92, u); // puntas afinadas
      const w = (ancho(s) * fin) / 2;
      const p = P[i], c = this.cruz, fila = c + 1;
      for (let j = 0; j <= c; j++) {
        const f = 1 - (2 * j) / c; // +1 … −1 a lo ancho
        // sección curva: el borde se curva hacia atrás (la cinta tiene cuerpo) y la normal gira, así el brillo rueda
        const comba = c > 1 ? (1 - f * f) * w * 0.18 : 0;
        this.pos.setXYZ(i * fila + j, p.x + B.x * w * f + N.x * comba, p.y + B.y * w * f + N.y * comba, p.z + B.z * w * f + N.z * comba);
        if (c > 1) { const a = f * this.curva * 0.5, ca = Math.cos(a), sa = Math.sin(a); this.nor.setXYZ(i * fila + j, N.x * ca + B.x * sa, N.y * ca + B.y * sa, N.z * ca + B.z * sa); }
        else this.nor.setXYZ(i * fila + j, N.x, N.y, N.z);
      }
      if (i < n) {
        const zm = (P[i].z + P[i + 1].z) / 2, lista = zm > this.zCorte ? idxF : idxA;
        for (let j = 0; j < c; j++) { const a = i * fila + j, b = a + 1, d = a + fila, e = d + 1; lista.push(a, b, d, b, e, d); }
      }
    }
    this.pos.needsUpdate = true; this.nor.needsUpdate = true;
    this.geoA.setIndex(idxA); this.geoF.setIndex(idxF);
  }
  ocultar() { this.geoA.setIndex([]); this.geoF.setIndex([]); }
}

// Partículas (chispas, polvo, gotas finas): posiciones sembradas, derivan con el tiempo.
function particulas({ n, semilla, caja, tam = [2, 6], color = [1, 1, 1], deriva = [0, -20, 0], vaiven = 14, brillo = 1, orden = 2, parpadeo = 1 }) {
  const r = mulberry32(semilla);
  const base = new Float32Array(n * 3), rnd = new Float32Array(n * 4);
  const [x0, x1, y0, y1, z0, z1] = caja;
  for (let i = 0; i < n; i++) {
    base[i * 3] = lerp(x0, x1, r()); base[i * 3 + 1] = -lerp(y0, y1, r()); base[i * 3 + 2] = lerp(z0, z1, r());
    rnd[i * 4] = r(); rnd[i * 4 + 1] = r(); rnd[i * 4 + 2] = r(); rnd[i * 4 + 3] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uDeriva: { value: new THREE.Vector3(deriva[0], -deriva[1], deriva[2]) }, uVaiven: { value: vaiven },
      uTam: { value: new THREE.Vector2(...tam) }, uColor: { value: new THREE.Color(...color) }, uBrillo: { value: brillo }, uParpadeo: { value: parpadeo } },
    vertexShader: `attribute vec4 aRnd; uniform float uT, uVaiven, uBrillo, uParpadeo; uniform vec3 uDeriva; uniform vec2 uTam; varying float vA;${REALISTA ? ' varying float vDesenfoque; varying float vEstrella;' : ''}
      void main(){
        vec3 p = position + uDeriva * uT * (.6 + .8*aRnd.x);
        p.x += sin(uT*(.6+aRnd.y) + aRnd.z*6.28) * uVaiven;
        p.y += cos(uT*(.5+aRnd.w) + aRnd.x*6.28) * uVaiven * .6;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        float tam = mix(uTam.x, uTam.y, aRnd.w*aRnd.w);
        gl_PointSize = tam * ${D.toFixed(1)} / -mv.z;
        vA = uBrillo * mix(1., .35 + .65*pow(.5+.5*sin(uT*(2.+3.*aRnd.y) + aRnd.z*40.), 3.), uParpadeo);
        ${REALISTA ? `float fuera = clamp(abs(-mv.z - ${D.toFixed(1)}) / 900., 0., 1.); // distancia al plano de foco (el producto)
        vDesenfoque = fuera; gl_PointSize *= 1. + fuera * 3.2; vA *= mix(1., .32, fuera);
        vEstrella = step(.93, aRnd.y) * (1. - fuera) * vA; if (vEstrella > 0.) gl_PointSize *= 3.;` : ''}
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: REALISTA ? `uniform vec3 uColor; varying float vA; varying float vDesenfoque; varying float vEstrella;
      void main(){
        vec2 q = gl_PointCoord - .5; float d = length(q);
        // bokeh: disco de borde nítido con el aro un poco más brillante (como un lente abierto); los enfocados, puntos suaves
        float disco = smoothstep(.5, .46, d) * (.55 + .45 * smoothstep(.18, .44, d));
        float punto = smoothstep(.5, .0, d); punto *= punto;
        float a = mix(punto, disco * .6, vDesenfoque);
        // unos pocos brillan en cruz (estrella de difracción)
        float cruz = vEstrella * (exp(-abs(q.x) * 60.) + exp(-abs(q.y) * 60.)) * smoothstep(.5, .0, d) * .8;
        vec3 col = uColor * (1. + .08 * vec3(smoothstep(.3, .5, d), 0., -smoothstep(.3, .5, d)) * vDesenfoque); // leve aberración cromática en el borde
        gl_FragColor = vec4(col, (a + cruz) * vA);
      }` : `uniform vec3 uColor; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .0, d); a *= a; gl_FragColor = vec4(uColor, a * vA); }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(g, m);
  pts.renderOrder = orden; pts.frustumCulled = false;
  return pts;
}

// Humo / niebla procedural en un plano (fbm con dominio deformado), mezcla aditiva.
function humo({ ancho, alto, x, y, z, color = [0.8, 0.84, 0.9], alfa = 0.3, escala = [2.2, 1.4], vel = [0.06, -0.02], semilla = 1, orden = 1, umbral = [0.42, 0.85] }) {
  const k = (D - z) / D;
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uAlfa: { value: alfa }, uColor: { value: new THREE.Color(...color) }, uEsc: { value: new THREE.Vector2(...escala) },
      uVel: { value: new THREE.Vector2(...vel) }, uSem: { value: semilla }, uUmbral: { value: new THREE.Vector2(...umbral) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uT, uAlfa, uSem; uniform vec3 uColor; uniform vec2 uEsc, uVel, uUmbral; varying vec2 vUv;
      ${GLSL_RUIDO}
      void main(){
        vec2 p = vUv * uEsc + uSem * 13.1;
        vec2 q = vec2(fbm(p + vec2(0., uT*.21)), fbm(p + vec2(5.2, 1.3) - uT*.17));
        float n = fbm(p + 2.3*q - uVel * uT * 4.);
        float a = smoothstep(uUmbral.x, uUmbral.y, n);
        a *= smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x) * smoothstep(0., .25, vUv.y) * smoothstep(1., .75, vUv.y);
        gl_FragColor = vec4(uColor, a * uAlfa);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ancho * k, alto * k), m);
  mesh.position.set(x * k, -y * k, z);
  mesh.renderOrder = orden;
  return mesh;
}

// Estrella de luz (destello del cristal o de la tapa).
function destello({ tam = 220, orden = 7 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uRot: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uI, uRot; varying vec2 vUv;
      void main(){
        vec2 p = vUv*2.-1.; float c = cos(uRot), s = sin(uRot); p = mat2(c,-s,s,c)*p; float r = length(p);
        float nucleo = exp(-r*r*55.);
        float rayos = exp(-abs(p.x)*70.)*exp(-abs(p.y)*2.6) + exp(-abs(p.y)*70.)*exp(-abs(p.x)*2.6);
        float diag = (exp(-abs(p.x+p.y)*90.) + exp(-abs(p.x-p.y)*90.)) * exp(-r*5.) * .4;
        float a = (nucleo + rayos*.75 + diag + exp(-r*7.)*.18) * uI;
        gl_FragColor = vec4(vec3(1., .985, .96) * a, 1.);
      }`,
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(tam, tam), m);
  mesh.renderOrder = orden;
  return mesh;
}
// Coloca algo en un punto del cuadro (fx, fy) a profundidad z, con la escala que conserva su tamaño.
function colocar(obj, fx, fy, z) { const k = (D - z) / D; obj.position.set(fx * k, -fy * k, z); obj.scale.setScalar(k); }

function camara() { const c = new THREE.PerspectiveCamera(FOV, W / H, 10, 30000); c.position.set(0, 0, D); return c; }
function moverCamara(c, x, y, dz, rollGrados = 0) {
  c.position.set(x, -y, D + dz);
  c.lookAt(x, -y, 0);
  c.rotation.z = (rollGrados * Math.PI) / 180;
}

const CAPAS = {
  cromo: { w: 1024, h: 1536, frasco: [316, 553, 393, 886] },
  luna: { w: 1086, h: 1448, frasco: [334, 294, 566, 978] },
  luz: { w: 1104, h: 1424, frasco: [74, 368, 633, 869] },
};
// Fotos propias (Backlot, capas_js/capas.mjs): cada plano puede traer su fondo, su frasco y lo medido en la foto
// (base donde apoya y tapa). Las posiciones a mano de abajo se corren lo que se movió el producto respecto de la
// foto original (REF, medida con el mismo programa). Sin fotos propias el corrimiento es 0 y nada cambia.
const REF = { cromo: { base: [520, 1387], tapa: [512, 624] }, luna: { base: [638, 1261], tapa: [554, 374] }, luz: { base: [371, 1225], tapa: [226, 438] } };
const PROPIAS = (typeof window !== 'undefined' && window.__CAPAS_9PM) || {};
for (const [k, v] of Object.entries(PROPIAS)) if (k !== 'grado') CAPAS[k] = { ...CAPAS[k], ...v };
// Gama de color de la marca: tiñe los fondos (sombras al color, luces casi blancas). [r, g, b, fuerza]; 0 = sin teñir.
const GRADO = PROPIAS.grado || [1, 1, 1, 0];
// Modo realista (marcas del kit): cintas con sección curva y reflejo de un estudio real, partículas como bokeh de lente.
const REALISTA = !!PROPIAS.realismo;
const TINTE_CINTA = PROPIAS.cinta || null;
if (REALISTA) { // el estudio real (HDRI de Poly Haven, CC0) reemplaza al entorno dibujado
  pendientes.push(import('./lib/addons/loaders/RGBELoader.js').then(({ RGBELoader }) => new Promise((ok) => new RGBELoader().load('assets/hdri/estudio_contraste.hdr', (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(t).texture; pm.dispose();
    for (const m of CROMOS) { m.envMap = env; m.needsUpdate = true; }
    ok();
  }, undefined, () => ok()))));
}
const mov = (n) => (CAPAS[n].base ? [CAPAS[n].base[0] - REF[n].base[0], CAPAS[n].base[1] - REF[n].base[1]] : [0, 0]);
const movTapa = (n) => (CAPAS[n].tapa ? [CAPAS[n].tapa[0] - REF[n].tapa[0], CAPAS[n].tapa[1] - REF[n].tapa[1]] : [0, 0]);
const foto = (n, tipo, defecto) => (CAPAS[n][tipo] || defecto);

/* =====================================================================================
   1 · CROMO (0–4,5 s): una cinta cromada barre la pantalla y abre el plano; el frasco gira
   apenas sobre su eje (±4°, no un giro completo), la luz recorre el vidrio y la tapa, el humo
   se desplaza, las chispas flotan y la cámara avanza con paralaje.
   ===================================================================================== */
function escenaCromo() {
  const e = new THREE.Scene();
  const cam = camara();
  const { w: iw, h: ih, frasco: crop } = CAPAS.cromo;
  const [mx, my] = mov('cromo'), [tx, ty] = movTapa('cromo');
  const sc = (1080 / iw) * 1.06, oy = -96;
  const aFrame = mapeo(iw, ih, sc, 0, oy);
  const prof = (px, py) => tramos([[0, -1700], [560, -1700], [820, -420], [1330, -420], [1395, 0], [1536, 260]], py - my);
  const fondo = placa({
    tex: textura(foto('cromo', 'url_fondo', 'assets/fondo-cromo.jpg')), iw, ih, sc, oy, prof,
    uniforms: { uBarrido: { value: -1 } },
    frag: `uniform float uBarrido;
      void main(){
        vec2 im = vImg;
        // el piso brillante tiembla apenas con la luz que pasa
        vec4 c = foto(im);
        float lum = dot(c.rgb, vec3(.299,.587,.114));
        float zona = smoothstep(.40, .50, im.y);
        float metal = smoothstep(.42, .9, lum) * zona;
        float d = im.x*.75 + im.y*.66 - uBarrido;
        c.rgb += exp(-d*d/.0045) * metal * .55;
        // reflejos del piso que corren
        float piso = smoothstep(.87, .92, im.y);
        c.rgb += piso * metal * .18 * (.5 + .5*sin(im.x*38. - uT*2.4 + fbm(im*vec2(6.,30.))*5.));
        gl_FragColor = vec4(c.rgb, 1.);
      }`,
  });
  e.add(fondo);

  const humoAtras1 = humo({ ancho: 1400, alto: 620, x: -60, y: 330, z: -420, alfa: 0.26, escala: [2.6, 1.3], vel: [0.05, -0.01], semilla: 2, orden: 1 });
  const humoAtras2 = humo({ ancho: 1300, alto: 480, x: 120, y: 470, z: -300, alfa: 0.18, escala: [3.2, 1.5], vel: [-0.04, -0.015], semilla: 5, orden: 1 });
  const humoFrente = humo({ ancho: 1500, alto: 320, x: 0, y: 610, z: 250, alfa: 0.10, escala: [2.4, 1.2], vel: [0.07, 0], semilla: 9, orden: 6, umbral: [0.5, 0.9] });
  e.add(humoAtras1, humoAtras2, humoFrente);

  const pivote = [512 + mx, 1395 + my];
  const fr = frasco({ tex: textura(foto('cromo', 'url_frasco', 'assets/frasco-cromo.png')), crop, iw, ih, sc, oy, pivote, z: 0 });
  e.add(fr);

  const chispasAtras = particulas({ n: 90, semilla: 11, caja: [-620, 620, -560, 640, -900, -60], tam: [3, 9], color: [0.92, 0.95, 1], deriva: [6, -18, 0], brillo: 0.9, orden: 2 });
  const chispasFrente = particulas({ n: 16, semilla: 12, caja: [-560, 560, -300, 620, 300, 900], tam: [10, 34], color: [0.9, 0.94, 1], deriva: [10, -14, 0], brillo: 0.35, orden: 6, parpadeo: 0.5 });
  e.add(chispasAtras, chispasFrente);

  // Cinta 1: barrido de apertura muy cerca de cámara (abajo-izquierda → arriba-derecha).
  const barrido = new Cinta({ n: 300, material: cromo(0xf2f5f8, 0.07, ENV_CLARO, 1.1), zCorte: 0 });
  e.add(barrido.atras, barrido.frente);
  // Cinta 2: fina, se desenrolla por detrás del frasco a media altura.
  const fina = new Cinta({ n: 240, material: cromo(0xe4e9ef, 0.1, ENV_CLARO, 1.1), zCorte: 0 });
  e.add(fina.atras, fina.frente);

  const flash = destello({ tam: 260 });
  const [tfx, tfy] = aFrame(466 + tx, 616 + ty); // brillo de la tapa
  colocar(flash, tfx, tfy, 2);
  e.add(flash);

  const [bx, by] = aFrame(pivote[0], pivote[1]);
  function actualizar(t) {
    const u = sineIO(t / 4.5);
    moverCamara(cam, lerp(-40, 30, u), lerp(40, -12, u), lerp(0, -160, u));
    fondo.material.uniforms.uT.value = t;
    fondo.material.uniforms.uBarrido.value = lerp(-0.2, 1.9, suave(0.6, 3.6, t));
    for (const h of [humoAtras1, humoAtras2, humoFrente]) h.material.uniforms.uT.value = t;
    for (const p of [chispasAtras, chispasFrente]) p.material.uniforms.uT.value = t;
    // el frasco gira unos grados sobre su eje (2,5D, sin giro completo) y la luz lo recorre
    fr.rotation.y = lerp(-0.075, 0.06, sineIO(t / 4.5));
    const m = fr.userData.mat.uniforms;
    m.uBrillo.value = t < 2.4 ? lerp(-0.4, 1.7, suave(0.7, 2.0, t)) : lerp(-0.4, 1.7, suave(3.0, 4.2, t));
    flash.material.uniforms.uI.value = 1.25 * pulso(1.15, 1.75, t) + 0.8 * pulso(3.55, 4.05, t);
    flash.material.uniforms.uRot.value = t * 0.5;
    // cinta de apertura: entra rozando la cámara y sale por arriba
    const cab = lerp(0.22, 1.55, expoOut(t / 1.25));
    if (cab < 1.5) {
      barrido.actualizar((s) => {
        const a = s * Math.PI;
        return [lerp(-900, 900, s) + Math.sin(a * 2.0) * 160, lerp(820, -760, s) + Math.sin(a * 1.4 + 0.6) * 140, 650 + Math.sin(a) * 650];
      }, cab - 0.55, cab, () => 190, (s) => 1.2 + s * 4.2 + t * 2.0);
    } else barrido.ocultar();
    // cinta fina por detrás: crece y fluye a lo largo de su recorrido
    const crece = expoOut((t - 0.5) / 2.2);
    if (crece > 0.001) {
      fina.actualizar((s) => {
        const a = s * Math.PI * 2;
        return [bx - 40 + Math.cos(a) * 520, by - 520 + Math.sin(a * 0.5) * 120 + Math.sin(a) * 60, -260 - Math.sin(a) * 160];
      }, -0.05 + t * 0.05, -0.05 + t * 0.05 + 0.62 * crece, () => 48, (s) => 0.4 + Math.sin(s * 9 + t) * 0.5 + 1.3);
    } else fina.ocultar();
  }
  return { escena: e, camara: cam, actualizar, muestras: (t) => (t < 1.3 ? 5 : 1), obturador: 1 / 50 };
}

/* =====================================================================================
   2 · LUNA (4,5–8,5 s): las nubes fluyen, la niebla cruza delante de la luna, el agua ondula y
   deforma el reflejo del frasco; cae una gota y abre un anillo. La cámara sube despacio.
   ===================================================================================== */
function escenaLuna() {
  const e = new THREE.Scene();
  const cam = camara();
  const { w: iw, h: ih, frasco: crop } = CAPAS.luna;
  const [mx, my] = mov('luna'), [tx, ty] = movTapa('luna');
  const sc = Math.max(1080 / iw, 1350 / ih) * 1.04, oy = 60;
  const aFrame = mapeo(iw, ih, sc, 0, oy);
  const prof = (px, py) => tramos([[0, -3200], [955, -3000], [1005, -1500], [1262, 0], [1448, 300]], py - my);
  const fondo = placa({
    tex: textura(foto('luna', 'url_fondo', 'assets/fondo-luna.jpg')), iw, ih, sc, oy, prof,
    // con un fondo del kit no hay cielo con nubes ni luna: se apagan (el agua sigue)
    uniforms: { uGota: { value: new THREE.Vector3(330 / 1086, 1335 / 1448, -9) }, uNubes: { value: CAPAS.luna.sin_caja ? 0 : 1 } },
    frag: `uniform vec3 uGota; uniform float uNubes;
      void main(){
        vec2 im = vImg;
        vec2 px = im * uRes;
        // cielo: las nubes se arrastran y se enroscan (la luna queda firme)
        float luna = 1. - smoothstep(250., 300., distance(px, vec2(252., 168.)));
        float cielo = uNubes * (1. - smoothstep(.645, .69, im.y)) * (1. - luna);
        vec2 flujo = vec2(.010, -.0012) + (vec2(fbm(im*3.1 + 4.), fbm(im*3.1 + 9.)) - .5) * .02;
        vec2 imC = im - flujo * uT * cielo;
        // agua: ondas con perspectiva (más juntas hacia el horizonte)
        float agua = smoothstep(.685, .71, im.y);
        float p = max(im.y - .68, .0) / .32;
        float fase = 26. / (im.y - .655) - uT * 2.6;
        vec2 onda = vec2(sin(fase + im.x*14. + fbm(im*vec2(8.,40.) + uT*.3)*6.) * .0045,
                         cos(fase*.7 + im.x*9.) * .0016) * (.25 + p);
        // anillo de la gota
        float tg = uT - uGota.z;
        vec2 dg = (im - uGota.xy) * vec2(1., 3.2);
        float r = tg * .07, dd = length(dg);
        float anillo = tg > 0. ? exp(-pow((dd - r) / .011, 2.)) * exp(-tg * 1.6) : 0.;
        onda += normalize(dg + 1e-5) * anillo * .012;
        vec2 imA = im + onda * agua;
        vec4 c = foto(mix(imC, imA, agua));
        // brillo que corre por la superficie
        float lum = dot(c.rgb, vec3(.299,.587,.114));
        c.rgb *= 1. + agua * (sin(fase*1.3 + im.x*20.) * .10 + anillo * .9) * smoothstep(.15, .6, lum);
        // halo de la luna que respira
        c.rgb += uNubes * luna * .03 * (.5 + .5*sin(uT*1.4));
        gl_FragColor = vec4(c.rgb, 1.);
      }`,
  });
  e.add(fondo);
  // niebla que pasa delante de la luna y sobre el agua
  const niebla1 = humo({ ancho: 1600, alto: 520, x: -120, y: -440, z: -1600, color: [0.72, 0.78, 0.88], alfa: 0.30, escala: [2.0, 1.1], vel: [-0.09, 0], semilla: 21, orden: 1 });
  const niebla2 = humo({ ancho: 1700, alto: 420, x: 100, y: -120, z: -1200, color: [0.62, 0.70, 0.82], alfa: 0.20, escala: [2.6, 1.2], vel: [-0.06, 0.01], semilla: 23, orden: 1 });
  const nieblaAgua = humo({ ancho: 1800, alto: 300, x: 0, y: 420, z: -500, color: [0.66, 0.74, 0.86], alfa: 0.20, escala: [3.0, 1.0], vel: [-0.05, 0], semilla: 27, orden: 2 });
  e.add(niebla1, niebla2, nieblaAgua);

  const pivote = [655 + mx, 1262 + my];
  const fr = frasco({ tex: textura(foto('luna', 'url_frasco', 'assets/frasco-luna.png')), crop, iw, ih, sc, oy, pivote, z: 0 });
  e.add(fr);
  const brisa = particulas({ n: 50, semilla: 31, caja: [-600, 600, 150, 650, -700, 200], tam: [2, 6], color: [0.8, 0.88, 1], deriva: [-16, -6, 0], vaiven: 10, brillo: 0.6, orden: 6 });
  e.add(brisa);
  const flash = destello({ tam: 240 });
  const [tfx, tfy] = aFrame(606 + tx, 352 + ty);
  colocar(flash, tfx, tfy, 2);
  e.add(flash);

  function actualizar(t) {
    const u = sineIO(t / 4.1);
    moverCamara(cam, lerp(30, -26, u), lerp(8, -10, u), lerp(0, -100, u));
    fondo.material.uniforms.uT.value = t;
    fondo.material.uniforms.uGota.value.z = 1.15;
    for (const h of [niebla1, niebla2, nieblaAgua]) h.material.uniforms.uT.value = t + 3;
    brisa.material.uniforms.uT.value = t;
    const m = fr.userData.mat.uniforms;
    m.uDir.value.set(0.5, 0.86);
    m.uBrillo.value = lerp(-0.4, 1.6, suave(1.4, 2.9, t));
    flash.material.uniforms.uI.value = 1.1 * pulso(2.0, 2.7, t);
    flash.material.uniforms.uRot.value = 0.3 + t * 0.4;
  }
  return { escena: e, camara: cam, actualizar };
}

/* =====================================================================================
   3 · LUZ (8,5–12,5 s): la cámara se desliza y el frasco se separa de la caja (paralaje); la luz
   de la ventana se corre como cuando avanza el sol, una nube la baja y la sube, las cáusticas
   del vidrio brillan sobre la mesa y el polvo flota en los haces.
   ===================================================================================== */
function escenaLuz() {
  const e = new THREE.Scene();
  const cam = camara();
  const { w: iw, h: ih, frasco: crop } = CAPAS.luz;
  const [mx, my] = mov('luz'), [tx, ty] = movTapa('luz');
  const sc = Math.max(1080 / iw, 1350 / ih) * 1.05, oy = 18;
  const aFrame = mapeo(iw, ih, sc, 0, oy);
  // la caja de 9PM del fondo original tiene su propia profundidad; un fondo del kit no la trae
  const hayCaja = !CAPAS.luz.sin_caja;
  const enCaja = (px, py) => hayCaja && px > 486 && py > 170 && py < 1012;
  const prof = (px, py) => (py >= 1005 + my ? tramos([[1005, -1350], [1215, 0], [1424, 340]], py - my) : enCaja(px, py) ? -1340 : -1520);
  const fondo = placa({
    tex: textura(foto('luz', 'url_fondo', 'assets/fondo-luz.jpg')), iw, ih, sc, oy, prof, seg: [72, 110],
    uniforms: { uNube: { value: 0 }, uCaja: { value: hayCaja ? 1 : 0 } },
    frag: `uniform float uNube, uCaja;
      float caja(vec2 px){ return uCaja * step(486., px.x) * step(170., px.y) * step(px.y, 1012.); }
      void main(){
        vec2 im = vImg; vec2 px = im * uRes;
        // la luz de la ventana avanza: la pared (no la caja) se corre en diagonal
        float pared = (1. - caja(px)) * (1. - smoothstep(.70, .72, im.y));
        vec4 c = foto(im - vec2(.010, -.004) * uT * pared);
        float lum = dot(c.rgb, vec3(.299,.587,.114));
        float lit = smoothstep(.55, .85, lum);
        // una nube tapa el sol y lo suelta
        float sombra = smoothstep(.35, .75, fbm(im*vec2(1.4, .9) + vec2(uT*.16 - .3, uT*.03)));
        c.rgb *= 1. - lit * (.16 * sombra + .10 * uNube);
        // cáusticas del vidrio sobre la mesa
        float mesa = smoothstep(.76, .82, im.y) * (1. - smoothstep(.62, .70, im.x));
        vec2 q = im * vec2(18., 11.);
        float cau = pow(abs(sin(fbm(q + uT*.45)*7. + uT*1.1)), 10.);
        float manchas = smoothstep(.45, .7, fbm(im*4. + 3.));
        c.rgb += mesa * smoothstep(.55, .92, lum) * cau * manchas * .16;
        gl_FragColor = vec4(c.rgb, 1.);
      }`,
  });
  e.add(fondo);
  const pivote = [520 + mx, 1190 + my];
  const zF = prof(pivote[0], pivote[1]);
  const fr = frasco({ tex: textura(foto('luz', 'url_frasco', 'assets/frasco-luz.png')), crop, iw, ih, sc, oy, pivote, z: zF });
  e.add(fr);
  const polvoAtras = particulas({ n: 120, semilla: 41, caja: [-620, 620, -560, 560, -1300, -200], tam: [2, 6], color: [1, 0.95, 0.86], deriva: [8, -10, 0], vaiven: 18, brillo: 0.75, orden: 2 });
  const polvoFrente = particulas({ n: 22, semilla: 42, caja: [-560, 560, -400, 600, 200, 900], tam: [8, 28], color: [1, 0.95, 0.86], deriva: [10, -8, 0], vaiven: 20, brillo: 0.32, orden: 6, parpadeo: 0.4 });
  e.add(polvoAtras, polvoFrente);
  const flash = destello({ tam: 240 });
  const [tfx, tfy] = aFrame(196 + tx, 428 + ty);
  colocar(flash, tfx, tfy, zF + 40);
  e.add(flash);

  function actualizar(t) {
    const u = sineIO(t / 4.1);
    moverCamara(cam, lerp(50, -40, u), lerp(10, -14, u), lerp(0, -130, u));
    const nube = pulso(1.2, 3.4, t);
    fondo.material.uniforms.uT.value = t;
    fondo.material.uniforms.uNube.value = nube;
    for (const p of [polvoAtras, polvoFrente]) p.material.uniforms.uT.value = t;
    const m = fr.userData.mat.uniforms;
    m.uLuz.value = 1 - 0.07 * nube;
    m.uDir.value.set(0.9, 0.42);
    m.uBrillo.value = lerp(-0.3, 1.6, suave(0.5, 1.9, t));
    flash.material.uniforms.uI.value = 1.0 * pulso(0.9, 1.5, t) + 0.7 * pulso(3.0, 3.6, t);
    flash.material.uniforms.uRot.value = t * 0.35;
  }
  return { escena: e, camara: cam, actualizar };
}

/* =====================================================================================
   4 · ONDAS (12,5–17 s): el frasco cae suave y flota sobre su reflejo; tres cintas cromadas 3D
   lo rodean: una pasa por delante solo por debajo de la etiqueta, las otras por detrás.
   ===================================================================================== */
function escenaOndas() {
  const e = new THREE.Scene();
  const cam = camara();
  const fondoMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uGrado: { value: new THREE.Vector4(...GRADO) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uT; uniform vec4 uGrado; varying vec2 vUv;
      ${GLSL_RUIDO}
      ${GLSL_GRADO}
      void main(){
        vec2 p = vUv - vec2(.5, .43);
        p.x *= 1.35;
        float r = length(p);
        vec3 c = mix(vec3(.239,.275,.322), vec3(.114,.133,.173), smoothstep(.0, .33, r));
        c = mix(c, vec3(.035,.043,.055), smoothstep(.33, .75, r));
        // un haz de luz que gira despacio por detrás
        float ang = atan(p.y, p.x) - uT*.22;
        c += vec3(.55,.6,.68) * pow(max(cos(ang*2.), 0.), 18.) * smoothstep(.75, .1, r) * .10;
        c += (fbm(vUv*vec2(3.,5.) + vec2(uT*.05, -uT*.03)) - .5) * .035;
        if (uGrado.w > 0.) c = mix(c, uGrado.rgb * dot(c, vec3(.299,.587,.114)) * 1.5, uGrado.w * .8);
        gl_FragColor = vec4(c, 1.);
      }`,
    depthTest: false, depthWrite: false,
  });
  const zFondo = -2400, kF = (D - zFondo) / D;
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.3 * kF, H * 1.3 * kF), fondoMat);
  fondo.position.z = zFondo; fondo.renderOrder = 0;
  e.add(fondo);

  // el frasco limpio (el mismo del plano cromado), sin el piso que traía debajo
  const { w: iw, h: ih, frasco: crop } = CAPAS.cromo;
  const [mx, my] = mov('cromo'), [tx, ty] = movTapa('cromo');
  // alto en pantalla fijo para el producto (no para su caja, que con fotos propias puede traer más o menos aire)
  // y ancho tope: un televisor o una laptop no pueden salirse del cuadro
  const esc = CAPAS.cromo.caja ? Math.min((760 / 886) * (821 / CAPAS.cromo.caja[3]), 820 / CAPAS.cromo.caja[2]) : 760 / crop[3];
  const corte = (1396 + my - crop[1]) / crop[3];
  const base = [0, 1160 - 675]; // base del frasco en el cuadro (relativo al centro)
  const opts = { tex: textura(foto('cromo', 'url_frasco', 'assets/frasco-cromo.png')), crop: [0, 0, crop[2], crop[3]], iw: crop[2], ih: crop[3], sc: esc, ox: 0, oy: 0, pivote: [crop[2] / 2, 1395 + my - crop[1]], z: 0, corte };
  const fr = frasco(opts);
  // reflejo: el mismo frasco invertido bajo la base, tenue
  const refl = frasco(opts);
  refl.userData.mat.uniforms.uReflejo.value = 1;
  refl.userData.mat.uniforms.uAlfa.value = 0.22;
  refl.children[0].renderOrder = 1;
  e.add(refl, fr);

  const chispas = particulas({ n: 110, semilla: 51, caja: [-640, 640, -620, 640, -1400, -150], tam: [2, 8], color: [0.85, 0.9, 1], deriva: [0, -22, 0], brillo: 0.85, orden: 2 });
  const chispasF = particulas({ n: 14, semilla: 52, caja: [-560, 560, -560, 600, 300, 900], tam: [12, 36], color: [0.85, 0.9, 1], deriva: [0, -16, 0], brillo: 0.3, orden: 6, parpadeo: 0.5 });
  e.add(chispas, chispasF);

  const anillo = new Cinta({ n: 320, material: cromo(0xf0f3f7, 0.07, ENV_OSCURO, 1.6), zCorte: 0 });
  const arco = new Cinta({ n: 300, material: cromo(0xdfe5ec, 0.1, ENV_OSCURO, 1.5), zCorte: 0 });
  const latigo = new Cinta({ n: 260, material: cromo(0xf4f6f9, 0.06, ENV_OSCURO, 1.6), zCorte: 0 });
  for (const c of [anillo, arco, latigo]) e.add(c.atras, c.frente);
  const flash = destello({ tam: 250 });
  e.add(flash);

  const rotX = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
  const rotZ = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];

  function actualizar(t) {
    const u = sineIO(t / 4.1);
    moverCamara(cam, lerp(-30, 30, u), lerp(0, -10, u), lerp(0, -120, u));
    fondoMat.uniforms.uT.value = t;
    for (const p of [chispas, chispasF]) p.material.uniforms.uT.value = t;
    // el frasco baja y se posa en el aire; luego flota (la caída se frena, sin rebote)
    const caida = (1 - expoOut(t / 0.9)) * 80; // sube desde abajo y se posa
    const flota = Math.sin((t - 0.6) * 1.9) * 9 * suave(0.5, 1.2, t);
    const y = base[1] + caida + flota;
    fr.position.set(base[0], -y, 0);
    fr.rotation.set(0, lerp(-0.14, 0.12, sineIO(t / 4.1)), Math.sin(t * 1.3) * 0.012);
    // el reflejo baja cuando el frasco sube (como sobre un piso espejado)
    refl.position.set(base[0], -(2 * (base[1] + 22) - y), -1);
    refl.rotation.set(0, fr.rotation.y, -fr.rotation.z);
    refl.scale.set(1, -1, 1);
    const m = fr.userData.mat.uniforms;
    m.uBrillo.value = t < 2.6 ? lerp(-0.4, 1.7, suave(0.9, 2.2, t)) : lerp(-0.4, 1.7, suave(3.0, 4.2, t));
    // destello en la tapa: sigue al frasco
    const cap = [-(crop[2] / 2 - (466 + tx - crop[0])) * esc, (616 + ty - (1395 + my)) * esc];
    flash.position.set(cap[0], -(y + cap[1]), 4);
    flash.material.uniforms.uI.value = 1.2 * pulso(1.7, 2.3, t) + 0.8 * pulso(3.6, 4.1, t);
    flash.material.uniforms.uRot.value = t * 0.4;

    // anillo bajo: inclinado 26° hacia la cámara; por delante pasa debajo de la etiqueta
    const fase = t * 0.16;
    anillo.actualizar((s) => {
      const a = (s + fase) * Math.PI * 2;
      let v = [Math.cos(a) * 470, 0, Math.sin(a) * 260];
      v = rotX(v, -0.40); v = rotZ(v, -0.05);
      return [v[0], 367 + (y - base[1]) + v[1] + Math.sin(a * 3 + t) * 8, v[2]];
    }, 0, 0.78 * expoOut(t / 1.4), () => 40, (s) => 0.25 * Math.sin(s * 12 + t * 1.5));
    // arco grande, siempre detrás del frasco
    arco.actualizar((s) => {
      const a = s * Math.PI * 1.6 - 0.3 + t * 0.12;
      return [Math.cos(a) * 620, -20 + Math.sin(a * 1.3) * 200 + Math.cos(a * 2) * 40, -420 - Math.abs(Math.sin(a)) * 240];
    }, 0.05, 0.05 + 0.85 * expoOut((t - 0.15) / 1.8), () => 66, (s) => 0.9 + s * 2.5 + t * 0.6);
    // látigo de entrada: cruza delante, rápido, y se va antes de que el frasco se pose
    const cab = lerp(-0.05, 1.6, expoOut(t / 0.85));
    if (cab < 1.55) {
      latigo.actualizar((s) => [lerp(780, -820, s), lerp(-720, 640, s) + Math.sin(s * 5) * 90, 500 + Math.sin(s * Math.PI) * 300], cab - 0.5, cab, () => 120, (s) => s * 6 + t * 3);
    } else latigo.ocultar();
  }
  return { escena: e, camara: cam, actualizar, muestras: (t) => (t < 0.9 ? 5 : 1), obturador: 1 / 50 };
}

const ESCENAS = { cromo: escenaCromo(), luna: escenaLuna(), luz: escenaLuz(), ondas: escenaOndas() };

/* ---------------- obturador (desenfoque de movimiento real por acumulación) ---------------- */
const rtTmp = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadAcc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { tex: { value: null }, peso: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `uniform sampler2D tex; uniform float peso; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb * peso, 1.); }`,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
}));
const escenaAcc = new THREE.Scene(); escenaAcc.add(quadAcc);
const quadCopia = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { tex: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: `uniform sampler2D tex; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb, 1.); }`,
  depthTest: false, depthWrite: false,
}));
const escenaCopia = new THREE.Scene(); escenaCopia.add(quadCopia);

function dibujar(nombre, t, lienzo) {
  const E = ESCENAS[nombre];
  if (!E) return;
  const n = E.muestras ? E.muestras(t) : 1;
  renderer.setClearColor(0x000000, 1);
  if (n <= 1) {
    E.actualizar(t);
    renderer.setRenderTarget(null);
    renderer.render(E.escena, E.camara);
  } else {
    renderer.setRenderTarget(rtAcc); renderer.clear();
    for (let i = 0; i < n; i++) {
      E.actualizar(Math.max(0, t - (E.obturador * i) / (n - 1)));
      renderer.setRenderTarget(rtTmp); renderer.render(E.escena, E.camara);
      renderer.setRenderTarget(rtAcc);
      quadAcc.material.uniforms.tex.value = rtTmp.texture; quadAcc.material.uniforms.peso.value = 1 / n;
      renderer.autoClear = false; renderer.render(escenaAcc, orto); renderer.autoClear = true;
    }
    renderer.setRenderTarget(null);
    quadCopia.material.uniforms.tex.value = rtAcc.texture;
    renderer.render(escenaCopia, orto);
  }
  const ctx = lienzo.getContext('2d');
  ctx.drawImage(renderer.domElement, 0, 0, lienzo.width, lienzo.height);
}

let ultimo = -1;
function renderTodo(t) {
  if (Math.abs(t - ultimo) < 1e-6) return;
  ultimo = t;
  for (const c of document.querySelectorAll('canvas[data-escena]')) {
    const host = c.closest('[data-start]');
    if (!host) continue;
    const s = +host.dataset.start, d = +host.dataset.duration;
    if (t < s - 1e-6 || t >= s + d) continue;
    dibujar(c.dataset.escena, t - s, c);
  }
}
window.__motor9pm = { renderTodo, dibujar, ESCENAS };

const listo = Promise.all(pendientes).then(() => { ultimo = -1; renderTodo(window.__hfTime || 0); });
window.__hf = window.__hf || {};
window.__hf.buildReady = window.__hf.buildReady || {};
window.__hf.buildReady['motor-9pm'] = listo;
window.addEventListener('hf-seek', (e) => renderTodo(e.detail.time));
const tl = window.__timelines && window.__timelines.main;
if (tl) tl.eventCallback('onUpdate', () => renderTodo(tl.time()));
