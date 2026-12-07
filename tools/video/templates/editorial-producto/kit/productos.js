// Productos 3D del anuncio editorial (v2, «realismo»): perfume, televisor, celular, laptop y monitor en three.js.
//
// Lo que los hace verse de foto y no de maqueta:
//   - luz y reflejos de un HDRI de estudio real (Poly Haven, CC0), girado en cada toma;
//   - vidrio con transmisión física (refracta lo que tiene detrás), paredes gruesas y líquido con atenuación de color;
//   - metales cepillados con anisotropía, etiquetas con letras metálicas en relieve (mapas de metal y relieve);
//   - pantallas que emiten luz bajo un vidrio que refleja las cajas de luz del estudio;
//   - sombra de contacto suave y oclusión bajo la base, horneadas en el PNG;
//   - render al doble de tamaño (supermuestreo) y tres pasadas: color, silueta y sombra.
// Se prerenderiza una vez (prerender.cjs) y el anuncio usa el PNG como «foto» del producto. Todo local.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './lib/addons/geometries/RoundedBoxGeometry.js';
import { RGBELoader } from './lib/addons/loaders/RGBELoader.js';

const W = 2000, H = 2600; // el doble de lo que se usa: al reducir queda limpio
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
document.body.appendChild(renderer.domElement);
renderer.domElement.style.width = '500px';

const pmrem = new THREE.PMREMGenerator(renderer);
const HDRI = {};
const carga = (n) => new Promise((ok) => new RGBELoader().load(`hdri/${n}.hdr`, (t) => { t.mapping = THREE.EquirectangularReflectionMapping; HDRI[n] = pmrem.fromEquirectangular(t).texture; ok(); }));
const listo = Promise.all([carga('estudio_suave'), carga('estudio_contraste'), document.fonts.ready]);

const C = (h) => new THREE.Color(h);
const mezcla = (a, b, t) => C(a).lerp(C(b), t);
function lienzo(w, h, pintar, cs = THREE.SRGBColorSpace) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  pintar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = cs; t.anisotropy = 16; return t;
}
function ruidoFino(w, h, semilla, fuerza = 18) { // grano para la rugosidad del metal cepillado
  let a = semilla; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  return lienzo(w, h, (g) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) { const fila = r() * fuerza; for (let x = 0; x < w; x++) { const v = 128 + fila + (r() - 0.5) * fuerza; const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } }
    g.putImageData(im, 0, 0);
  }, THREE.NoColorSpace);
}
const CEPILLADO = ruidoFino(512, 512, 7);
CEPILLADO.wrapS = CEPILLADO.wrapT = THREE.RepeatWrapping;

const metal = (c, r = 0.18, anis = 0) => new THREE.MeshPhysicalMaterial({ color: C(c), metalness: 1, roughness: r, roughnessMap: anis ? CEPILLADO : null,
  anisotropy: anis, anisotropyRotation: Math.PI / 2, clearcoat: anis ? 0 : 0.3, clearcoatRoughness: 0.1, envMapIntensity: 1.15 });
const vidrioNegro = () => new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.4 });
// vidrio de cubierta de una pantalla: deja pasar la imagen y refleja el estudio
const cubierta = () => new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.12,
  clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, depthWrite: false });

function rectRedondo(w, h, r) {
  const f = new THREE.Shape(), x = -w / 2, y = -h / 2;
  f.moveTo(x + r, y); f.lineTo(x + w - r, y); f.quadraticCurveTo(x + w, y, x + w, y + r); f.lineTo(x + w, y + h - r);
  f.quadraticCurveTo(x + w, y + h, x + w - r, y + h); f.lineTo(x + r, y + h); f.quadraticCurveTo(x, y + h, x, y + h - r);
  f.lineTo(x, y + r); f.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(f, 24), uv = g.attributes.uv, pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - x) / w, (pos.getY(i) - y) / h);
  return g;
}
function texto(g, t, x, y, tam, color, peso = 700, fam = 'Inter', esp = 0, alin = 'center') {
  g.font = `${peso} ${tam}px ${fam}`; g.fillStyle = color; g.textAlign = alin; g.textBaseline = 'middle';
  g.letterSpacing = `${esp}px`; g.fillText(t, x, y); g.letterSpacing = '0px';
}

/* ---------------- perfume ---------------- */
function etiquetaPerfume(m, w, h) {
  // Mismo dibujo en tres mapas: color, metal (letras y filetes metálicos) y relieve (letras en bajorrelieve).
  const dibujar = (g, modo) => {
    const c = m.colores;
    g.fillStyle = modo === 'color' ? c.primario : '#000'; g.fillRect(0, 0, w, h);
    const tinta = modo === 'color' ? c.secundario : '#fff';
    g.strokeStyle = tinta; g.lineWidth = 7; g.strokeRect(30, 30, w - 60, h - 60);
    g.lineWidth = 2; g.strokeRect(46, 46, w - 92, h - 92);
    const p = m.marca.split(' ');
    p.forEach((pal, i) => texto(g, pal, w / 2, h * 0.42 + (i - (p.length - 1) / 2) * 120, pal.length > 7 ? 96 : 120, tinta, 400, 'Didot', 10));
    texto(g, 'EAU DE PARFUM', w / 2, h * 0.78, 34, tinta, 400, 'Inter', 10);
    texto(g, '100 ml · 3.4 fl.oz', w / 2, h * 0.85, 26, tinta, 400, 'Inter', 4);
    if (modo === 'color') { // papel con fibra
      const im = g.getImageData(0, 0, w, h);
      let a = 3; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
      for (let i = 0; i < im.data.length; i += 4) { const n = (r() - 0.5) * 8; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; }
      g.putImageData(im, 0, 0);
    }
  };
  const map = lienzo(w, h, (g) => dibujar(g, 'color'));
  const metalMap = lienzo(w, h, (g) => dibujar(g, 'metal'), THREE.NoColorSpace);
  const relieve = lienzo(w, h, (g) => { dibujar(g, 'metal'); g.filter = 'blur(2px)'; g.drawImage(g.canvas, 0, 0); }, THREE.NoColorSpace);
  return new THREE.MeshPhysicalMaterial({ map, metalnessMap: metalMap, metalness: 1, roughness: 0.42, bumpMap: relieve, bumpScale: -1.2,
    clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 1.2 });
}

function perfume(m) {
  const g = new THREE.Group(), c = m.colores, f = m.forma;
  const dims = { rect: [1.0, 1.25, 0.46, 0.07], oval: [1.05, 1.12, 0.52, 0.24], alto: [0.74, 1.55, 0.4, 0.08], redondo: [1.0, 1.0, 0.56, 0.46] }[f.cuerpo] || [1, 1.25, 0.46, 0.07];
  const [bw, bh, bd, br] = dims;
  const vidrio = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.015, transmission: 1, thickness: 0.6, ior: 1.52,
    specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 1.5, attenuationColor: mezcla('#ffffff', c.liquido, 0.15), attenuationDistance: 3 });
  const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, bd, 8, Math.min(br, bd / 2 - 0.01)), vidrio);
  cuerpo.position.y = bh / 2; cuerpo.castShadow = true;
  // líquido: deja un fondo grueso de vidrio abajo y aire arriba, como un frasco de verdad
  const lh = bh * 0.7, liquido = new THREE.Mesh(new RoundedBoxGeometry(bw * 0.84, lh, bd * 0.78, 6, Math.min(br * 0.8, bd * 0.36)),
    new THREE.MeshPhysicalMaterial({ color: mezcla(c.liquido, '#ffffff', 0.12), roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
      sheen: 0.4, sheenColor: mezcla(c.liquido, '#ffffff', 0.5), envMapIntensity: 0.9 }));
  liquido.position.y = bh * 0.14 + lh / 2;
  const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, bh * 0.85, 12), new THREE.MeshPhysicalMaterial({ color: 0xf4f4f4, roughness: 0.1, clearcoat: 1, transparent: true, opacity: 0.5 }));
  tubo.position.y = bh * 0.55;
  const etiqueta = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.66, bh * 0.6), etiquetaPerfume(m, 900, 1120));
  etiqueta.position.set(0, bh * 0.5, bd / 2 + 0.003);
  const cuello = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.17, 64), metal(c.secundario, 0.22, 0.8));
  cuello.position.y = bh + 0.085; cuello.castShadow = true;
  const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 24, 96), metal(c.secundario, 0.1));
  anillo.rotation.x = Math.PI / 2; anillo.position.y = bh + 0.012;
  let tapa;
  if (f.tapa === 'esfera') { tapa = new THREE.Mesh(new THREE.SphereGeometry(0.28, 96, 64), metal(c.secundario, 0.06)); tapa.position.y = bh + 0.17 + 0.26; }
  else if (f.tapa === 'cubo') { tapa = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.44, 0.44, 6, 0.035), metal(c.secundario, 0.14, 0.6)); tapa.position.y = bh + 0.17 + 0.22; tapa.rotation.y = 0.785; }
  else { tapa = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.52, 96, 1), metal(c.secundario, 0.2, 0.9)); tapa.position.y = bh + 0.17 + 0.26; }
  tapa.castShadow = true;
  g.add(liquido, tubo, cuerpo, etiqueta, cuello, anillo, tapa);
  return { grupo: g, alto: bh + 0.75, ancho: bw, hdri: 'estudio_suave' };
}

/* ---------------- pantallas ---------------- */
function arteTV(m, w, h) { // una «foto» de paisaje al atardecer en la gama de la marca
  const [a, b, c] = m.colores.pantalla;
  return lienzo(w, h, (g) => {
    const cielo = g.createLinearGradient(0, 0, 0, h * 0.62);
    cielo.addColorStop(0, a); cielo.addColorStop(0.55, b); cielo.addColorStop(1, c);
    g.fillStyle = cielo; g.fillRect(0, 0, w, h);
    const sol = g.createRadialGradient(w * 0.62, h * 0.5, 0, w * 0.62, h * 0.5, h * 0.5);
    sol.addColorStop(0, 'rgba(255,255,240,1)'); sol.addColorStop(0.08, 'rgba(255,245,220,.95)'); sol.addColorStop(0.3, 'rgba(255,220,180,.25)'); sol.addColorStop(1, 'rgba(255,200,150,0)');
    g.fillStyle = sol; g.fillRect(0, 0, w, h);
    const sierra = (base, amp, col, sem) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) { const y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.004 + sem) * Math.sin(x * 0.0013 + sem * 2) + 0.15 * Math.sin(x * 0.03 + sem)); g.lineTo(x, y); } g.lineTo(w, h); g.fill(); };
    g.filter = 'blur(7px)'; sierra(h * 0.58, h * 0.24, 'rgba(60,50,90,.35)', 1);
    g.filter = 'blur(3px)'; sierra(h * 0.63, h * 0.17, 'rgba(28,22,52,.62)', 3);
    g.filter = 'blur(0.6px)'; sierra(h * 0.68, h * 0.11, 'rgba(8,8,18,.96)', 5); g.filter = 'none';
    const bruma = g.createLinearGradient(0, h * 0.45, 0, h * 0.7); bruma.addColorStop(0, 'rgba(255,230,210,0)'); bruma.addColorStop(1, 'rgba(255,225,205,.22)');
    g.fillStyle = bruma; g.fillRect(0, h * 0.45, w, h * 0.25);
    const agua = g.createLinearGradient(0, h * 0.68, 0, h); agua.addColorStop(0, c); agua.addColorStop(1, a);
    g.fillStyle = agua; g.globalAlpha = 0.9; g.fillRect(0, h * 0.68, w, h * 0.32); g.globalAlpha = 1;
    let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,240,210,${0.5 - i / 160})`; g.fillRect(w * 0.62 - (60 - i) * 2, h * 0.69 + i * 4, (60 - i) * 4 * r(), 2); }
    const im = g.getImageData(0, 0, w, h); // grano de sensor
    for (let i = 0; i < im.data.length; i += 4) { const n = (r() - 0.5) * 10; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; }
    g.putImageData(im, 0, 0);
  });
}
function arteCelular(m, w, h) {
  const [a, b, c] = m.colores.pantalla;
  return lienzo(w, h, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    for (const [x, y, r, col] of [[0.2, 0.3, 0.9, b], [0.9, 0.75, 0.8, c], [0.4, 0.95, 0.6, b], [0.8, 0.15, 0.5, c]]) {
      const gr = g.createRadialGradient(w * x, h * y, 0, w * x, h * y, w * r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.85; g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    g.globalAlpha = 1;
    texto(g, '9:41', w / 2, h * 0.19, w * 0.25, 'rgba(255,255,255,.96)', 400, 'Inter');
    texto(g, 'domingo 22 de noviembre', w / 2, h * 0.115, w * 0.045, 'rgba(255,255,255,.85)', 700, 'Inter');
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(w * 0.06, h * 0.62, w * 0.88, h * 0.08, 36); g.fill();
    texto(g, `${m.marca} · Mensajes`, w * 0.11, h * 0.645, w * 0.034, 'rgba(255,255,255,.95)', 700, 'Inter', 0, 'left');
    texto(g, 'Tu pedido llega hoy entre 3 y 5 p. m.', w * 0.11, h * 0.675, w * 0.032, 'rgba(255,255,255,.85)', 400, 'Inter', 0, 'left');
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.roundRect(w * 0.35, h * 0.975, w * 0.3, 9, 5); g.fill();
  });
}
function arteTablero(m, w, h) {
  const [oscuro, acento, claro] = m.colores.pantalla;
  return lienzo(w, h, (x) => {
    x.fillStyle = '#f4f5f7'; x.fillRect(0, 0, w, h);
    x.fillStyle = oscuro; x.fillRect(0, 0, w * 0.16, h);
    texto(x, m.marca.split(' ')[0], w * 0.08, h * 0.065, h * 0.036, '#fff', 700, 'Inter', 2);
    ['Inicio', 'Ventas', 'Inventario', 'Clientes', 'Reportes', 'Ajustes'].forEach((t, i) => {
      if (i === 1) { x.fillStyle = acento; x.beginPath(); x.roundRect(w * 0.012, h * (0.14 + i * 0.07), w * 0.136, h * 0.05, 8); x.fill(); }
      texto(x, t, w * 0.03, h * (0.165 + i * 0.07), h * 0.026, i === 1 ? '#fff' : 'rgba(255,255,255,.72)', 400, 'Inter', 0, 'left');
    });
    const et = { erp: ['Ventas del mes', 'Stock valorizado', 'Caja', 'Por cobrar'], crm: ['Clientes activos', 'Oportunidades', 'Cierres', 'Tareas'],
      analitica: ['Ingresos', 'Usuarios', 'Conversión', 'Retención'], nube: ['Almacenamiento', 'Usuarios', 'Disponibilidad', 'Copias'] }[m.forma.panel] || ['A', 'B', 'C', 'D'];
    const val = ['S/ 84 210', 'S/ 312 940', 'S/ 12 480', 'S/ 9 860'];
    et.forEach((e, i) => {
      const cx = w * (0.19 + i * 0.2), cy = h * 0.05;
      x.shadowColor = 'rgba(0,0,0,.08)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(cx, cy, w * 0.185, h * 0.16, 14); x.fill(); x.shadowColor = 'transparent';
      texto(x, e, cx + 22, cy + h * 0.04, h * 0.024, '#7a808a', 400, 'Inter', 0, 'left');
      texto(x, val[i], cx + 22, cy + h * 0.095, h * 0.042, i === 0 ? acento : '#1f232a', 700, 'Inter', 0, 'left');
      texto(x, i % 2 ? '▼ 2,1 %' : '▲ 8,4 %', cx + 22, cy + h * 0.135, h * 0.02, i % 2 ? '#d64545' : '#1f9d55', 700, 'Inter', 0, 'left');
    });
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(w * 0.19, h * 0.25, w * 0.5, h * 0.7, 14); x.fill();
    texto(x, 'Ventas por semana', w * 0.21, h * 0.29, h * 0.026, '#1f232a', 700, 'Inter', 0, 'left');
    for (let k = 1; k < 5; k++) { x.strokeStyle = '#eceef2'; x.lineWidth = 2; x.beginPath(); x.moveTo(w * 0.21, h * (0.34 + k * 0.12)); x.lineTo(w * 0.67, h * (0.34 + k * 0.12)); x.stroke(); }
    for (let i = 0; i < 12; i++) { const bh = h * (0.12 + 0.42 * Math.abs(Math.sin(i * 1.3 + 0.6))); const gr = x.createLinearGradient(0, h * 0.9 - bh, 0, h * 0.9); gr.addColorStop(0, i === 9 ? acento : claro); gr.addColorStop(1, i === 9 ? acento : mezcla(claro, '#ffffff', 0.4).getStyle()); x.fillStyle = gr; x.beginPath(); x.roundRect(w * (0.215 + i * 0.037), h * 0.9 - bh, w * 0.024, bh, 6); x.fill(); }
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(w * 0.71, h * 0.25, w * 0.27, h * 0.7, 14); x.fill();
    texto(x, 'Tendencia', w * 0.73, h * 0.29, h * 0.026, '#1f232a', 700, 'Inter', 0, 'left');
    const pts = []; for (let k = 0; k <= 14; k++) pts.push([w * (0.73 + k * 0.016), h * (0.82 - 0.03 * k - 0.05 * Math.sin(k * 0.9))]);
    const area = x.createLinearGradient(0, h * 0.4, 0, h * 0.9); area.addColorStop(0, mezcla(acento, '#ffffff', 0.55).getStyle()); area.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = area; x.beginPath(); x.moveTo(pts[0][0], h * 0.9); pts.forEach(([a, b]) => x.lineTo(a, b)); x.lineTo(pts[pts.length - 1][0], h * 0.9); x.fill();
    x.strokeStyle = acento; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); pts.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
  });
}
function pantalla(tex, w, h, radio = 0) {
  const geo = () => (radio ? rectRedondo(w, h, radio) : new THREE.PlaneGeometry(w, h));
  const scr = new THREE.Mesh(geo(), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const vid = new THREE.Mesh(geo(), cubierta()); vid.position.z = 0.004;
  const gr = new THREE.Group(); gr.add(scr, vid); return gr;
}

function tv(m) {
  const g = new THREE.Group(), c = m.colores, ancho = 2.4, alto = 1.36, fondo = 0.035;
  const marco = new THREE.Mesh(new RoundedBoxGeometry(ancho, alto, fondo, 6, 0.012), metal(c.primario, 0.32, 0.7));
  marco.position.y = 0.45 + alto / 2; marco.castShadow = true;
  const bisel = new THREE.Mesh(new THREE.PlaneGeometry(ancho - 0.012, alto - 0.012), vidrioNegro());
  bisel.position.set(0, 0.45 + alto / 2, fondo / 2 + 0.0005);
  const scr = pantalla(arteTV(m, 2400, 1350), ancho - 0.03, alto - 0.03);
  scr.position.set(0, 0.45 + alto / 2, fondo / 2 + 0.001);
  const lomo = new THREE.Mesh(new RoundedBoxGeometry(ancho * 0.7, alto * 0.6, 0.09, 6, 0.04), metal(c.primario, 0.45));
  lomo.position.set(0, 0.45 + alto * 0.45, -0.05); lomo.castShadow = true;
  g.add(marco, bisel, scr, lomo);
  if (m.forma.pie === 'patas') {
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.5, 0.38, 3, 0.02), metal(c.primario, 0.25, 0.8));
      p.position.set(s * ancho * 0.4, 0.25, 0); p.rotation.z = s * 0.12; p.castShadow = true; g.add(p);
    }
  } else {
    const cuello = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.48, 0.05, 3, 0.02), metal(c.primario, 0.25, 0.8)); cuello.position.set(0, 0.24, -0.05); cuello.castShadow = true;
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.03, 0.42, 4, 0.012), metal(c.primario, 0.2, 0.8)); base.position.y = 0.015; base.castShadow = true;
    g.add(cuello, base);
  }
  return { grupo: g, alto: 0.45 + alto, ancho, hdri: 'estudio_contraste' };
}

function celular(m) {
  const g = new THREE.Group(), c = m.colores, ancho = 0.78, alto = 1.62, fondo = 0.082;
  const marco = new THREE.Mesh(new RoundedBoxGeometry(ancho, alto, fondo, 10, 0.04), metal(c.primario, 0.28, 0.9));
  marco.position.y = alto / 2; marco.castShadow = true;
  const frente = new THREE.Mesh(rectRedondo(ancho - 0.012, alto - 0.012, 0.1), vidrioNegro());
  frente.position.set(0, alto / 2, fondo / 2 + 0.001);
  const scr = pantalla(arteCelular(m, 1080, 2240), ancho - 0.05, alto - 0.05, 0.085);
  scr.position.set(0, alto / 2, fondo / 2 + 0.003);
  const isla = new THREE.Mesh(rectRedondo(0.2, 0.052, 0.026), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  isla.position.set(0, alto - 0.075, fondo / 2 + 0.009);
  for (const [x, y, l] of [[ancho / 2 + 0.004, alto * 0.7, 0.2], [-ancho / 2 - 0.004, alto * 0.74, 0.1], [-ancho / 2 - 0.004, alto * 0.64, 0.1]]) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.012, l, 0.03, 3, 0.005), metal(c.primario, 0.2)); b.position.set(x, y, 0); g.add(b);
  }
  g.add(marco, frente, scr, isla);
  return { grupo: g, alto, ancho, hdri: 'estudio_contraste' };
}

function laptop(m) {
  const g = new THREE.Group(), c = m.colores, ancho = 2.0, prof = 1.36, alto = 1.28;
  const alu = metal(c.primario, 0.32, 0.6);
  const base = new THREE.Mesh(new RoundedBoxGeometry(ancho, 0.055, prof, 6, 0.024), alu); base.position.y = 0.028; base.castShadow = true;
  // teclado: teclas una por una (instanciadas)
  const tecla = new THREE.InstancedMesh(new RoundedBoxGeometry(0.115, 0.012, 0.105, 3, 0.005), new THREE.MeshPhysicalMaterial({ color: 0x17181b, roughness: 0.55, clearcoat: 0.2 }), 6 * 14);
  const mtx = new THREE.Matrix4(); let k = 0;
  for (let f = 0; f < 6; f++) for (let i = 0; i < 14; i++) { mtx.makeTranslation(-0.86 + i * 0.1325, 0.058, -0.52 + f * 0.122); tecla.setMatrixAt(k++, mtx); }
  const panel = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.004, 0.46, 4, 0.002), new THREE.MeshPhysicalMaterial({ color: mezcla(c.primario, '#ffffff', 0.15), roughness: 0.25, clearcoat: 0.6 }));
  panel.position.set(0, 0.057, 0.38);
  const tapa = new THREE.Group();
  const marco = new THREE.Mesh(new RoundedBoxGeometry(ancho, alto, 0.03, 6, 0.014), alu); marco.position.y = alto / 2; marco.castShadow = true;
  const bisel = new THREE.Mesh(new RoundedBoxGeometry(ancho - 0.02, alto - 0.02, 0.002, 4, 0.001), vidrioNegro()); bisel.position.set(0, alto / 2, 0.016);
  const scr = pantalla(arteTablero(m, 2400, 1500), ancho - 0.09, alto - 0.11); scr.position.set(0, alto / 2 + 0.01, 0.018);
  tapa.add(marco, bisel, scr); tapa.position.set(0, 0.055, -prof / 2 + 0.02); tapa.rotation.x = -0.2;
  g.add(base, tecla, panel, tapa);
  return { grupo: g, alto: alto + 0.06, ancho, hdri: 'estudio_contraste' };
}

function monitor(m) {
  const g = new THREE.Group(), c = m.colores, ancho = 2.3, alto = 1.38;
  const alu = metal(c.primario, 0.3, 0.7);
  const marco = new THREE.Mesh(new RoundedBoxGeometry(ancho, alto, 0.04, 6, 0.015), alu); marco.position.y = 0.52 + alto / 2; marco.castShadow = true;
  const bisel = new THREE.Mesh(new THREE.PlaneGeometry(ancho - 0.016, alto - 0.016), vidrioNegro()); bisel.position.set(0, 0.52 + alto / 2, 0.0205);
  const scr = pantalla(arteTablero(m, 2400, 1440), ancho - 0.04, alto - 0.04); scr.position.set(0, 0.52 + alto / 2, 0.021);
  const brazo = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.7, 0.07, 3, 0.03), alu); brazo.position.set(0, 0.36, -0.1); brazo.rotation.x = -0.12; brazo.castShadow = true;
  const pie = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.028, 0.52, 4, 0.012), alu); pie.position.set(0, 0.014, -0.08); pie.castShadow = true;
  g.add(marco, bisel, scr, brazo, pie);
  return { grupo: g, alto: 0.52 + alto, ancho, hdri: 'estudio_contraste' };
}

// Barra de chocolate en envoltura flow-pack. La cara es la foto real de la envoltura (kit/<id>/cara.jpg, ya
// enderezada): va sin tono de luz para que los colores sean los del empaque, con un plástico encima que refleja el
// estudio, un leve abombado y los sellos prensados en las puntas.
const cargarTextura = (url) => new Promise((ok, mal) => new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; ok(t); }, undefined, mal));
async function barra(m) {
  const g = new THREE.Group(), c = m.colores;
  const cara = await cargarTextura(`${m.id}/cara.jpg`);
  const ancho = 2.4, alto = (ancho * cara.image.height) / cara.image.width, fondo = 0.16;
  const plastico = (col, r = 0.3) => new THREE.MeshPhysicalMaterial({ color: C(col), roughness: r, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.9 });
  const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(ancho, alto, fondo, 8, 0.05), plastico(c.sello || c.primario));
  cuerpo.position.y = alto / 2; cuerpo.castShadow = true;
  const abombar = (geo, w, h, z) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w / 2), v = p.getY(i) / (h / 2); p.setZ(i, z * (1 - u * u) * (1 - v * v)); }
    geo.computeVertexNormals(); return geo;
  };
  const wc = ancho - 0.01, hc = alto - 0.01;
  const foto = new THREE.Mesh(abombar(new THREE.PlaneGeometry(wc, hc, 64, 32), wc, hc, 0.02), new THREE.MeshBasicMaterial({ map: cara, toneMapped: false }));
  // plástico: solo suma los reflejos del estudio (mezcla aditiva sobre negro), sin velar los colores del empaque
  const film = new THREE.Mesh(abombar(new THREE.PlaneGeometry(wc, hc, 64, 32), wc, hc, 0.02), new THREE.MeshPhysicalMaterial({ color: 0x000000,
    roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  foto.position.set(0, alto / 2, fondo / 2 + 0.002); film.position.set(0, alto / 2, fondo / 2 + 0.004);
  const prensado = lienzo(96, 512, (x, w, h) => {
    x.fillStyle = c.sello || c.primario; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 8) { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(i, 0, 3, h); x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(i + 4, 0, 2, h); }
  });
  for (const s of [-1, 1]) {
    const sello = new THREE.Mesh(new RoundedBoxGeometry(0.15, alto * 0.94, 0.014, 2, 0.005), new THREE.MeshPhysicalMaterial({ map: prensado, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
    sello.position.set(s * (ancho / 2 + 0.065), alto / 2, 0); sello.castShadow = true; g.add(sello);
  }
  g.add(cuerpo, foto, film);
  return { grupo: g, alto, ancho: ancho + 0.3, hdri: 'estudio_suave' };
}

const HACER = { perfume, tv, celular, laptop, monitor, barra };
const TOMAS = {
  cromo: { giro: -0.22, alt: 0.1, rotEnv: 0.6, luz: [1.6, 9, 3.5] },
  luna: { giro: 0.32, alt: 0.05, rotEnv: 2.4, luz: [-1.8, 9, 3] },
  luz: { giro: -0.5, alt: 0.14, rotEnv: 4.2, luz: [-2.6, 8, 1.5] },
};

function telonRefraccion(m) { // lo que el vidrio deja ver detrás (en el PNG no aparece: lo corta la silueta)
  const c = m.colores, cols = c.pantalla || [c.primario, c.liquido || c.secundario, c.secundario];
  return lienzo(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, mezcla(cols[2], '#ffffff', 0.5).getStyle()); gr.addColorStop(0.6, cols[1]); gr.addColorStop(1, cols[0]); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
}

// Tres pasadas sobre el mismo encuadre: color (con telón detrás para que el vidrio refracte), silueta y sombra.
export async function renderProducto(m, toma) {
  await listo;
  const t = TOMAS[toma];
  const escena = new THREE.Scene();
  const { grupo, alto, ancho, hdri } = await HACER[m.forma.tipo](m);
  escena.environment = HDRI[hdri];
  escena.environmentRotation.y = t.rotEnv;
  grupo.rotation.y = t.giro;
  escena.add(grupo);
  const clave = new THREE.DirectionalLight(0xffffff, 1.4); clave.position.set(...t.luz); clave.castShadow = true;
  clave.shadow.mapSize.set(2048, 2048); clave.shadow.radius = 22; clave.shadow.blurSamples = 32;
  Object.assign(clave.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 30 });
  const contra = new THREE.DirectionalLight(0xdfe8ff, 0.9); contra.position.set(-t.luz[0] * 2, 3, -5);
  escena.add(clave, contra);
  const telon = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), new THREE.MeshBasicMaterial({ map: telonRefraccion(m) }));
  telon.position.set(0, 4, -6);
  const piso = new THREE.Mesh(new THREE.CircleGeometry(4, 96), new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.5 }));
  piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true;
  escena.add(telon, piso);
  const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 100);
  const tg = Math.tan((22 * Math.PI) / 360);
  const dist = Math.max(alto / (2 * tg), (ancho * 1.08) / (2 * tg * (W / H))) * 1.22;
  cam.position.set(0, alto / 2 + dist * Math.sin(t.alt), dist * Math.cos(t.alt));
  cam.lookAt(0, alto / 2, 0);

  const capturar = () => { renderer.render(escena, cam); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, W, H); };
  // 1 · color
  renderer.setClearColor(0x000000, 1);
  const color = capturar();
  // 2 · silueta: el producto en blanco, sin telón ni piso
  telon.visible = piso.visible = false;
  escena.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const silueta = capturar();
  // 3 · sombra: el piso solo recibe sombra; el producto la proyecta sin verse; más una oclusión de contacto
  escena.overrideMaterial = null; piso.visible = true;
  piso.material = new THREE.ShadowMaterial({ opacity: 0.5 });
  grupo.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; o.material = new THREE.MeshBasicMaterial({ colorWrite: false }); } });
  const ao = new THREE.Mesh(new THREE.PlaneGeometry(ancho * 1.25, ancho * 0.7), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false,
    map: lienzo(256, 256, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.45, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }) }));
  ao.rotation.x = -Math.PI / 2; ao.position.y = 0.002; ao.scale.set(1, 0.6, 1); escena.add(ao);
  renderer.setClearColor(0xffffff, 1);
  const sombra = capturar();
  grupo.traverse((o) => { if (o.isMesh && o.userData.mat) o.material = o.userData.mat; });
  renderer.setClearColor(0x000000, 0);
  // composición: producto donde está la silueta; fuera, solo la sombra (negra, con su alfa)
  const out = new ImageData(W, H);
  for (let i = 0; i < W * H * 4; i += 4) {
    const a = silueta.data[i] / 255, s = 1 - sombra.data[i] / 255, alfa = a + (1 - a) * s, k = a / Math.max(alfa, 1e-3);
    out.data[i] = color.data[i] * k; out.data[i + 1] = color.data[i + 1] * k; out.data[i + 2] = color.data[i + 2] * k;
    out.data[i + 3] = Math.round(alfa * 255);
  }
  const lienzoSalida = (img) => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(img, 0, 0); return c.toDataURL('image/png'); };
  return { png: lienzoSalida(out), silueta: lienzoSalida(silueta) };
}

window.__productos = { renderProducto, listo };
