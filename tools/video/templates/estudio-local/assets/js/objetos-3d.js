/* Visuales sueltos de Backlot Local con el acabado de modelos-3d.js: botella, casa, producto, planeta,
 * podio, ciudad3d, cristales y nudo. Cada uno recibe la escena del plan (e) y devuelve { escena, mover(t) }
 * con la cámara puesta; visuales-3d.js los registra y les da luz de estudio, sombras y postproceso.
 * Materiales físicos (barniz, vidrio, metal cepillado, mármol, papel impreso) y geometría redondeada.
 * Luz: producto, botella, podio, nudo y cristales se iluminan como foto de producto (luz-3d.js: entorno HDRI de un
 * estudio real, luz principal con sombra y cajas de luz); ponen su propio userData.post (lut «estudio», sin foco).
 * Si el HDRI falta, siguen con luces() de nucleo y lo que les da realzar() de visuales-3d.js, como antes.
 * planeta, ciudad3d y casa no cambian: no son fotos de estudio.
 * Todo sale de t y de semillas fijas: sin Date, performance.now() ni Math.random.
 */
import { THREE, plan, P, vertical, camara, col, mat, asp, matPrincipal, matParte, luces, piso, rng, malla } from "./nucleo-3d.js";
import { cajaR, fisico, pintura, cromoM, plastico, deformar, normalesSuaves } from "./actores-3d.js";
import { material as materialTextura, fbm3, fbm2P } from "./texturas-3d.js";
import { arbol, materialesArbol, roca, unir } from "./paisaje-3d.js";
import { estudioProducto, acabarProducto } from "./luz-3d.js";
import { registrar, recurso } from "./recursos-3d.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";

// Letras 3D (números del podio). La fuente no trae ñ ni tildes: sólo se usa para cifras.
const FUENTE_3D = "assets/lib/fuentes3d/helvetiker_bold.typeface.json";
registrar((p) => (((p && p.escenas) || []).some((x) => x.tres === "podio") ? [FUENTE_3D] : []));

const PI = Math.PI, TAU = PI * 2;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const paso = (a, b, x) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const hexDe = (c) => "#" + c.getHexString();
// cajaR deja las uv de la BoxGeometry original, así que la cara plana usa sólo el centro de la textura (la agranda
// unas 7 veces). cajaT proyecta de nuevo cada cara (mismo sentido que BoxGeometry): la textura entera en cada cara.
function cajaT(w, h, d, r = 0.05, seg = 3) {
  const g = cajaR(w, h, d, r, seg), p = g.attributes.position, uv = g.attributes.uv, idx = g.index.array;
  const f = [
    (x, y, z) => [(d / 2 - z) / d, (y + h / 2) / h], (x, y, z) => [(z + d / 2) / d, (y + h / 2) / h],
    (x, y, z) => [(x + w / 2) / w, (d / 2 - z) / d], (x, y, z) => [(x + w / 2) / w, (z + d / 2) / d],
    (x, y, z) => [(x + w / 2) / w, (y + h / 2) / h], (x, y, z) => [(w / 2 - x) / w, (y + h / 2) / h],
  ];
  g.groups.forEach((gr) => { for (let i = gr.start; i < gr.start + gr.count; i++) { const k = idx[i], [u, v] = f[gr.materialIndex](p.getX(k), p.getY(k), p.getZ(k)); uv.setXY(k, u, v); } });
  uv.needsUpdate = true;
  return g;
}
function pon(padre, geo, m, x = 0, y = 0, z = 0, o = {}) {
  const k = malla(geo, m, x, y, z);
  k.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  if (o.s != null) Array.isArray(o.s) ? k.scale.set(...o.s) : k.scale.setScalar(o.s);
  if (o.orden != null) k.renderOrder = o.orden;
  padre.add(k);
  return k;
}
function lienzo(w, h, pintar, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  pintar(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
// Lienzo pintado píxel a píxel (ruido): fn(u, v) → [r, g, b, a] en 0..1.
function lienzoRuido(w, h, fn, srgb = true) {
  return lienzo(w, h, (x) => {
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = fn(i / w, j / h), k = (j * w + i) * 4;
      img.data[k] = lim(c[0]) * 255; img.data[k + 1] = lim(c[1]) * 255; img.data[k + 2] = lim(c[2]) * 255; img.data[k + 3] = (c[3] ?? 1) * 255;
    }
    x.putImageData(img, 0, 0);
  }, srgb);
}
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mezRGB = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// Vidrio sobre el fondo de p5 (el lienzo es transparente): casi invisible de frente, denso en los bordes (Fresnel)
// y opaco donde hay reflejo. Así el vidrio se ve vidrio sin la pasada de transmisión, que no vería el p5.
function vidrioFresnel(m, borde = 0.95, exp = 2.2) {
  m.transparent = true;
  m.depthWrite = false;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `{
		float fres = pow( 1.0 - clamp( abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 0.0, 1.0 ), ${exp.toFixed(2)} );
		float brillo = max( max( outgoingLight.r, outgoingLight.g ), outgoingLight.b );
		diffuseColor.a = clamp( max( mix( diffuseColor.a, ${borde.toFixed(2)}, fres ), smoothstep( 0.3, 1.4, brillo ) ), 0.0, 1.0 );
	}
	#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `vidrio-fresnel-${borde}-${exp}`;
  return m;
}
// Fuente de los rótulos: la del video si cargó; si no, una con serifa del sistema.
const FUENTE = '"JMD Archivo", "Georgia", serif';
// Los rótulos se pintan al armar la escena, a veces antes de que llegue la fuente del video: se pide ya y, cuando
// está, se repintan una vez (el primer cuadro del render espera a document.fonts.ready, así que ya sale con ella).
const PIDE_FUENTE = '400 40px "JMD Archivo"';
try { document.fonts.load(PIDE_FUENTE); } catch (err) { /* sin API de fuentes: queda la del sistema */ }
const _porRepintar = [];
function lienzoTexto(w, h, pintar) {
  const t = lienzo(w, h, pintar);
  let lista = false;
  try { lista = document.fonts.check(PIDE_FUENTE); } catch (err) { lista = true; }
  if (!lista) _porRepintar.push(() => { const c = t.image, x = c.getContext("2d"); x.clearRect(0, 0, w, h); pintar(x, w, h); t.needsUpdate = true; });
  return t;
}
export function repintarRotulos() {
  if (!_porRepintar.length) return;
  let lista = false;
  try { lista = document.fonts.check(PIDE_FUENTE); } catch (err) { lista = true; }
  if (lista) { for (const f of _porRepintar) f(); _porRepintar.length = 0; }
}
// El nombre centrado en (cx, cy) dentro de anchoMax × altoMax: en una línea si entra a buen tamaño; si no, en dos
// (corta donde las dos líneas quedan más parejas). Nunca recorta letras: achica la letra hasta que entra.
function escribirNombre(x, texto, cx, cy, anchoMax, altoMax, tamMax = 1e9) {
  const t = String(texto || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 32);
  if (!t) return 0;
  const ancho = (lineas, tam) => { x.font = `400 ${tam}px ${FUENTE}`; return Math.max(...lineas.map((l) => x.measureText(l).width)); };
  const ajustar = (lineas) => { let tam = Math.floor(Math.min(tamMax, altoMax / (lineas.length * 1.1))); while (tam > 10 && ancho(lineas, tam) > anchoMax) tam -= 2; return tam; };
  let lineas = [t], tam = ajustar(lineas);
  const pals = t.split(" ");
  if (pals.length > 1) {
    let mejor = null;
    for (let k = 1; k < pals.length; k++) { const dos = [pals.slice(0, k).join(" "), pals.slice(k).join(" ")], tm = ajustar(dos); if (!mejor || tm > mejor.tam) mejor = { dos, tam: tm }; }
    if (mejor.tam > tam * 1.2) { lineas = mejor.dos; tam = mejor.tam; }
  }
  x.font = `400 ${tam}px ${FUENTE}`; x.textAlign = "center"; x.textBaseline = "middle";
  lineas.forEach((l, i) => x.fillText(l, cx, cy + (i - (lineas.length - 1) / 2) * tam * 1.06));
  return tam * lineas.length * 1.06;
}

// ── Botella ───────────────────────────────────────────────────────────────
// Rótulo de papel impreso que da la vuelta a la botella. La textura cubre los 360° (u = 0..1), así que el nombre se
// escribe `veces` veces y cada una ocupa sólo el arco que se lee entero de frente (ARCO grados): antes iba una sola
// vez a lo ancho de toda la vuelta y de frente se veía un pedazo. Entre nombre y nombre, un sello.
const ARCO_ROTULO = 86;
export function rotuloCilindro(texto, fondo, tinta, o = {}) {
  const veces = o.veces || 2, W = 2048, H = Math.max(64, Math.round(W * (o.alto || 0.86) / (TAU * (o.radio || 0.676))));
  const oro = o.filete || "rgba(226,190,120,0.95)";
  const t = lienzoTexto(W, H, (x, w, h) => {
    x.fillStyle = fondo; x.fillRect(0, 0, w, h);
    const R = rng(41);
    for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(${R() > 0.5 ? "255,255,255" : "0,0,0"},${0.025 + R() * 0.03})`; x.fillRect(R() * w, R() * h, 2, 2); }
    // filetes arriba y abajo, continuos en toda la vuelta (sin líneas verticales: caerían en la costura)
    x.fillStyle = oro;
    x.fillRect(0, h * 0.045, w, h * 0.016); x.fillRect(0, h * 0.94, w, h * 0.016);
    x.fillRect(0, h * 0.085, w, h * 0.006); x.fillRect(0, h * 0.908, w, h * 0.006);
    const tramo = w / veces, anchoMax = w * (ARCO_ROTULO / 360);
    for (let k = 0; k < veces; k++) {
      const cx = tramo * (k + 0.5);
      x.fillStyle = tinta;
      const alto = escribirNombre(x, texto, cx, h * 0.47, anchoMax, h * 0.56, h * 0.4);
      x.fillStyle = oro; x.fillRect(cx - anchoMax * 0.22, h * 0.47 + alto / 2 + h * 0.05, anchoMax * 0.44, Math.max(2, h * 0.009));
      // sello entre dos nombres (en x = 0 se parte en la costura: se dibuja a ambos lados)
      for (const sx of k === 0 ? [0, w] : [tramo * k]) {
        x.strokeStyle = oro; x.lineWidth = Math.max(2, h * 0.009);
        x.beginPath(); x.arc(sx, h / 2, h * 0.2, 0, TAU); x.stroke(); x.beginPath(); x.arc(sx, h / 2, h * 0.14, 0, TAU); x.stroke();
        x.fillStyle = oro; x.beginPath(); x.arc(sx, h / 2, h * 0.045, 0, TAU); x.fill();
      }
    }
  });
  t.wrapS = THREE.RepeatWrapping;               // la costura filtra con el otro extremo, sin línea
  t.anisotropy = 8;
  return t;
}
// La botella armada (vidrio, líquido, rótulo y tapa) con su base en y = -1,48 y 3,1 de alto. La usan el visual
// «botella» y el objeto «botella» de las salas de cine. El rótulo queda centrado de frente (+z) con el giro en 0.
export function armarBotella(e) {
  const a = asp(e);
  const base = matPrincipal(e, P.acento2), tinte = base.color.clone();
  // perfil exterior (radio, y) de abajo arriba: fondo con picada, hombro, cuello y gollete
  const perfil = [[0, -1.47], [0.5, -1.48], [0.62, -1.46], [0.66, -1.38], [0.665, -1.2], [0.665, 0.25], [0.64, 0.45], [0.55, 0.68], [0.4, 0.9], [0.28, 1.08], [0.245, 1.22], [0.24, 1.42], [0.262, 1.45], [0.262, 1.5], [0.2, 1.52]];
  const torno = (pts, k = 1, dy = 0) => normalesSuaves(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * k, y + dy)), 96));
  const botellaG = new THREE.Group();
  // líquido (tono pedido) hasta el hombro, con menisco
  const liquido = new THREE.MeshPhysicalMaterial({ color: tinte.clone().multiplyScalar(0.85), roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.9, envMapIntensity: 1.2 });
  pon(botellaG, torno([[0, -1.4], [0.6, -1.4], [0.625, -1.3], [0.625, 0.3], [0.0, 0.3]]), liquido, 0, 0, 0, { orden: 1 });
  // vidrio: cara interior (espesor) y exterior, apenas teñidas del tono pedido
  const vidrio = (lado) => vidrioFresnel(new THREE.MeshPhysicalMaterial({ color: tinte.clone().lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(0.05), roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02,
    opacity: 0.07, side: lado, envMapIntensity: 1.8, specularIntensity: 1 }), 0.85, 2.6);
  pon(botellaG, torno(perfil, 0.965), vidrio(THREE.BackSide), 0, 0, 0, { orden: 2 });
  pon(botellaG, torno(perfil), vidrio(THREE.FrontSide), 0, 0, 0, { orden: 4 });
  // rótulo de papel con canto biselado (dos aros finos)
  // con dos nombres, el centro del primero está en u = 0,25 (hacia +x): un cuarto de vuelta lo deja de frente
  const papel = new THREE.MeshPhysicalMaterial({ map: rotuloCilindro(e.datos.marca || plan.titulo_corto || "", a.color2 || P.acento, P.claro, { radio: 0.676, alto: 0.86 }), roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  pon(botellaG, new THREE.CylinderGeometry(0.676, 0.676, 0.86, 96, 1, true), papel, 0, -0.46, 0, { orden: 3, ry: -PI / 2 });
  const canto = new THREE.MeshPhysicalMaterial({ color: col(a.color2 || P.acento).multiplyScalar(0.8), roughness: 0.5, clearcoat: 0.3 });
  [-0.03, -0.89].forEach((y) => pon(botellaG, new THREE.TorusGeometry(0.672, 0.008, 6, 96).rotateX(PI / 2), canto, 0, y, 0));
  // tapa corona: metal con estrías
  const tapaM = fisico(matParte(e, P.acento), { metalness: 0.85, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  pon(botellaG, deformar(new THREE.CylinderGeometry(0.285, 0.3, 0.17, 96, 2), (v) => { const th = Math.atan2(v.z, v.x), k = v.y < 0.08 ? 1 + 0.045 * Math.max(0, Math.sin(th * 21)) : 1; v.x *= k; v.z *= k; }), tapaM, 0, 1.57, 0);
  pon(botellaG, new THREE.CylinderGeometry(0.27, 0.285, 0.03, 64), tapaM, 0, 1.665, 0);
  return botellaG;
}
function botella(e) {
  const escena = new THREE.Scene(), a = asp(e);
  // foto de producto: entorno de estudio, una tira de luz a la izquierda (el brillo vertical del vidrio) y una caja
  // grande arriba a la derecha; la luz principal sigue dando la sombra en el piso
  const est = estudioProducto(escena, e, { nivel: 0.55, claveI: 1.5, hemi: 0.35, contra: 0.9, cajas: [
    { ancho: 0.8, alto: 3.4, pos: [-2.7, 0.5, 2.5], hacia: [0, 0, 0], intensidad: 7 },
    { ancho: 2.4, alto: 2.4, pos: [3.2, 2.6, 3.4], hacia: [0, 0.2, 0], intensidad: 3.2 }] });
  if (!est) luces(escena, e);
  piso(escena, e, 2.6, -1.5);
  const botellaG = armarBotella(e);
  botellaG.scale.setScalar(a.escala || 1);
  escena.add(botellaG);
  // sin foco: detrás del producto sólo está el disco del piso, y el paso de desenfoque se pagaría en cada cuadro
  if (est) acabarProducto(escena);
  return { escena, mover(t) {
    repintarRotulos();
    // se mece en vez de girar sin parar: el rótulo queda siempre hacia la cámara y el nombre se lee entero
    botellaG.rotation.y = 0.3 * Math.sin(t * 0.6);
    camara.position.set(Math.sin(t * 0.2) * 0.6, 0.4, vertical ? 8.6 : 6.6);
    camara.lookAt(0, 0, 0);
  } };
}

// ── Casa ──────────────────────────────────────────────────────────────────
function tejas(colorHex) {
  const c0 = rgb(colorHex);
  return lienzo(256, 256, (x, w, h) => {
    const R = rng(77), filas = 8, cols = 8, fw = w / cols, fh = h / filas;
    for (let f = 0; f < filas; f++) for (let k = 0; k < cols; k++) {
      const v = 0.82 + R() * 0.3, cc = c0.map((q) => Math.round(lim(q * v) * 255));
      const g = x.createLinearGradient(0, f * fh, 0, (f + 1) * fh);
      g.addColorStop(0, `rgb(${cc.map((q) => Math.round(q * 0.62)).join(",")})`); g.addColorStop(0.35, `rgb(${cc.join(",")})`); g.addColorStop(1, `rgb(${cc.map((q) => Math.round(q * 0.82)).join(",")})`);
      x.fillStyle = g;
      x.beginPath(); x.ellipse(k * fw + fw / 2 + (f % 2) * fw * 0.5, (f + 1) * fh, fw * 0.52, fh * 1.05, 0, PI, TAU); x.fill();
      x.fillRect(k * fw + (f % 2) * fw * 0.5, f * fh, fw, fh * 0.05);
    }
  });
}
function ventana(padre, x, y, z, ry, ancho, alto, marcoM, vidrioV, alfeizarM) {
  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = ry;
  const m = 0.05;
  pon(g, cajaR(ancho, m, 0.08, 0.012, 1), marcoM, 0, alto / 2 - m / 2, 0);
  pon(g, cajaR(ancho, m, 0.08, 0.012, 1), marcoM, 0, -alto / 2 + m / 2, 0);
  pon(g, cajaR(m, alto, 0.08, 0.012, 1), marcoM, -ancho / 2 + m / 2, 0, 0);
  pon(g, cajaR(m, alto, 0.08, 0.012, 1), marcoM, ancho / 2 - m / 2, 0, 0);
  pon(g, cajaR(0.025, alto - m, 0.05, 0.008, 1), marcoM, 0, 0, 0.005);
  pon(g, cajaR(ancho - m, 0.025, 0.05, 0.008, 1), marcoM, 0, 0.04, 0.005);
  pon(g, new THREE.PlaneGeometry(ancho - m, alto - m), vidrioV, 0, 0, 0);
  pon(g, cajaT(ancho + 0.12, 0.05, 0.16, 0.015, 1), alfeizarM, 0, -alto / 2 - 0.03, 0.05);
  padre.add(g);
  return g;
}
function casa(e) {
  const escena = new THREE.Scene(), a = asp(e);
  luces(escena, e);
  // jardín: pasto con borde que se deshace sobre el fondo
  const borde = lienzo(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2); g.addColorStop(0, "#fff"); g.addColorStop(0.75, "#fff"); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(0, 0, w, w); }, false);
  const pastoM = a.suelo ? mat(a.suelo, { roughness: 0.95 }) : materialTextura(a.nieve ? "nieve" : "pasto", { repeat: 3, color: a.nieve ? "#e8eef4" : "#5b6d3e", macro: true });
  pastoM.alphaMap = borde; pastoM.transparent = true;
  const suelo = pon(escena, new THREE.CircleGeometry(4.6, 72), pastoM, 0, -1, 0, { rx: -PI / 2 });
  suelo.receiveShadow = true; suelo.userData.noProyecta = true;
  const casaG = new THREE.Group();
  // muros de estuco (color pedido), zócalo de piedra, losa de piso
  const muroM = materialTextura("concreto", { repeat: [1.6, 1], color: hexDe(matPrincipal(e, "#efe9dc").color), relieve: 0.6 });
  const zocaloM = materialTextura("piedra", { repeat: [3, 0.3], color: "#8d877c" });
  pon(casaG, cajaT(2.6, 1.6, 2, 0.03, 2), muroM, 0, -0.2, 0);
  pon(casaG, cajaT(2.68, 0.22, 2.08, 0.03, 2), zocaloM, 0, -0.9, 0);
  const colorTecho = a.color2 || (a.color ? "#5b3a29" : "#a8553a");
  const nieveM = mat("#f4f7fa", { roughness: 0.85 });
  if (a.techo === "plano") {
    pon(casaG, cajaT(2.86, 0.16, 2.26, 0.03, 2), materialTextura("concreto", { repeat: [2, 1.5], color: "#b8b2a6" }), 0, 0.68, 0);
    pon(casaG, cajaT(2.86, 0.14, 0.08, 0.02, 1), muroM, 0, 0.82, 1.09); pon(casaG, cajaT(2.86, 0.14, 0.08, 0.02, 1), muroM, 0, 0.82, -1.09);
    if (a.nieve) pon(casaG, cajaR(2.7, 0.06, 2.1, 0.03, 2), nieveM, 0, 0.78, 0);
  } else {
    // dos aguas: hastiales del mismo estuco, dos faldones de teja con alero y la cumbrera
    const hastial = new THREE.Shape([new THREE.Vector2(-1.3, 0), new THREE.Vector2(1.3, 0), new THREE.Vector2(0, 0.95)]);
    pon(casaG, new THREE.ExtrudeGeometry(hastial, { depth: 2, bevelEnabled: false }).translate(0, 0, -1), muroM, 0, 0.6, 0);
    const tejaM = new THREE.MeshPhysicalMaterial({ map: tejas(colorTecho), roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.4 });
    // hileras de tejas a lo largo de la cumbrera (z): la textura gira 90°
    tejaM.map.wrapS = tejaM.map.wrapT = THREE.RepeatWrapping; tejaM.map.repeat.set(2.4, 1.8); tejaM.map.center.set(0.5, 0.5); tejaM.map.rotation = PI / 2;
    const largoF = Math.hypot(1.3, 0.95) + 0.32, ang = Math.atan2(0.95, 1.3);
    [1, -1].forEach((l) => {
      // centro del faldón: mitad de la pendiente, medio espesor afuera y un poco hacia el alero
      const cx = 0.65 + 0.035 * Math.sin(ang) + 0.08 * Math.cos(ang), cy = 1.075 + 0.035 * Math.cos(ang) - 0.08 * Math.sin(ang);
      pon(casaG, cajaT(largoF, 0.07, 2.4, 0.02, 1), tejaM, l * cx, cy, 0, { rz: -l * ang });
      if (a.nieve) pon(casaG, cajaR(largoF * 0.98, 0.06, 2.36, 0.03, 1), nieveM, l * (cx + 0.04 * Math.sin(ang)), cy + 0.04 * Math.cos(ang), 0, { rz: -l * ang });
    });
    pon(casaG, new THREE.CylinderGeometry(0.07, 0.07, 2.42, 16).rotateX(PI / 2), new THREE.MeshPhysicalMaterial({ color: col(colorTecho).multiplyScalar(0.75), roughness: 0.6 }), 0, 1.6, 0);
    // chimenea de ladrillo
    const ladrillo = materialTextura("adoquin", { repeat: [1, 2], color: "#8a4a36" });
    pon(casaG, cajaT(0.32, 0.8, 0.32, 0.02, 1), ladrillo, 0.62, 1.4, -0.45);
    pon(casaG, cajaR(0.4, 0.07, 0.4, 0.015, 1), plastico("#5a5450", 0.8), 0.62, 1.82, -0.45);
  }
  // ventanas y puerta: marcos blancos, vidrio que refleja (de noche, luz cálida adentro)
  const marcoM = plastico("#f4f1ea", 0.45), alfeizar = materialTextura("concreto", { repeat: 0.3, color: "#d8d2c6" });
  const vidrioV = new THREE.MeshPhysicalMaterial({ color: col(a.noche ? "#ffcf7a" : "#24303c"), roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02,
    emissive: col(a.noche ? "#ffbe5a" : "#000000"), emissiveIntensity: a.noche ? 1.6 : 0, envMapIntensity: 1.4 });
  [-0.78, 0.78].forEach((x) => ventana(casaG, x, -0.05, 1.01, 0, 0.56, 0.62, marcoM, vidrioV, alfeizar));
  [1.31, -1.31].forEach((x) => ventana(casaG, x, -0.05, 0, x > 0 ? PI / 2 : -PI / 2, 0.6, 0.62, marcoM, vidrioV, alfeizar));
  ventana(casaG, 0, -0.05, -1.01, PI, 0.7, 0.62, marcoM, vidrioV, alfeizar);
  const puertaM = materialTextura("madera", { repeat: [0.5, 0.6], color: "#5b3a26", relieve: 0.8 });
  const puerta = new THREE.Group();
  puerta.position.set(0, -0.48, 1.0);
  pon(puerta, cajaR(0.62, 1.02, 0.06, 0.01, 1), marcoM, 0, 0.02, 0);
  pon(puerta, cajaT(0.52, 0.94, 0.06, 0.012, 1), puertaM, 0, 0, 0.02);
  [[0, 0.22], [0, -0.2]].forEach(([px, py]) => pon(puerta, cajaT(0.38, 0.32, 0.02, 0.012, 1), puertaM, px, py, 0.055));
  pon(puerta, new THREE.SphereGeometry(0.03, 16, 12), cromoM(), 0.19, -0.02, 0.08);
  casaG.add(puerta);
  pon(casaG, cajaT(0.9, 0.1, 0.4, 0.02, 1), zocaloM, 0, -0.97, 1.18);
  pon(casaG, new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: col("#fff1c8"), emissive: col("#ffd98a"), emissiveIntensity: a.noche ? 2 : 0.3 }), 0, 0.22, 1.05);
  casaG.scale.setScalar(a.escala || 1);
  escena.add(casaG);
  // árboles y arbustos alrededor (los mismos del paisaje)
  const r = rng(12), n = a.arboles ?? 7, M = materialesArbol();
  for (let i = 0; i < n; i++) {
    const ang = 0.5 + (i / n) * TAU * 0.8 + r() * 0.3, d = 3.0 + r() * 1.1, h = 1.3 + r() * 1.1;
    const g = arbol(a.nieve ? "pino" : "frondoso", i % 3, !!a.nieve), t = new THREE.Group();
    t.add(new THREE.Mesh(g.copa, M.copa));
    if (g.tronco) t.add(new THREE.Mesh(g.tronco, M.tronco));
    t.scale.setScalar(h); t.rotation.y = r() * TAU; t.position.set(Math.cos(ang) * d, -1.02, Math.sin(ang) * d);
    escena.add(t);
  }
  for (let i = 0; i < 5; i++) {
    const g = arbol("arbusto", i % 3), b = new THREE.Mesh(g.copa, M.copa), x = [-1.25, -0.55, 0.55, 1.25, 1.55][i];
    b.scale.setScalar(0.42 + r() * 0.15); b.position.set(x, -1.02, i < 4 ? 1.35 : 0.5); b.rotation.y = r() * TAU;
    escena.add(b);
  }
  return { escena, mover(t) {
    const ang = t * 0.22 + 0.6;
    camara.position.set(Math.sin(ang) * (vertical ? 11 : 8.5), 3.2, Math.cos(ang) * (vertical ? 11 : 8.5));
    camara.lookAt(0, -0.1, 0);
  } };
}

// ── Producto ──────────────────────────────────────────────────────────────
// Logo de la empresa («Tu empresa», backlot/local/empresa.py): e.datos.logo3d es un PNG que se imprime en la cara de
// la caja. Se declara aquí para que esté cargado antes de armar la escena; si falta, la caja lleva el nombre como antes.
registrar((p) => [...new Set(((p && p.escenas) || []).filter((x) => x.tres === "producto" && x.datos && x.datos.logo3d).map((x) => x.datos.logo3d))]);
function logoDe(e) {
  const r = e && e.datos && e.datos.logo3d ? recurso(e.datos.logo3d) : null;
  return r && r.image && r.image.width ? r.image : null;
}
// Cara impresa de la caja (el lienzo guarda la proporción de la cara: frente 1.5 × 2, costado 0.9 × 2).
// Con logo: el logo arriba, sin deformarlo (encaja en su caja con su proporción), y el nombre en la franja.
// k = 2 en calidad alta y con logo: el doble de resolución para que el logo salga nítido.
function caraCaja(texto, fondo, banda, tinta, lado, logo = null, k = 1) {
  const W = 512 * k;
  return lienzoTexto((lado ? 310 : 512) * k, 704 * k, (x, w, h) => {
    x.fillStyle = fondo; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "rgba(255,255,255,0.12)"); g.addColorStop(1, "rgba(0,0,0,0.08)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = banda;
    x.fillRect(0, h * 0.36, w, h * 0.27);
    x.fillStyle = "rgba(255,255,255,0.85)"; x.fillRect(w * 0.1, h * 0.38, w * 0.8, 3 * k); x.fillRect(w * 0.1, h * 0.605, w * 0.8, 3 * k);
    x.fillStyle = tinta;
    escribirNombre(x, texto, w / 2, h * 0.495, w * 0.84, h * 0.2, W * 0.14);
    if (logo && !lado) {
      const cajaW = w * 0.74, cajaH = h * 0.27, r = logo.width / logo.height;
      const lw = Math.min(cajaW, cajaH * r), lh = lw / r;
      x.imageSmoothingQuality = "high";
      x.drawImage(logo, w / 2 - lw / 2, h * 0.185 - lh / 2, lw, lh);
      x.fillStyle = banda; x.fillRect(w * 0.3, h * 0.84, w * 0.4, h * 0.012);
      return;
    }
    x.fillStyle = banda; x.beginPath(); x.arc(w / 2, h * 0.2, W * 0.09 * (lado ? 0.7 : 1), 0, TAU); x.fill();
    x.fillRect(w * 0.3, h * 0.84, w * 0.4, h * 0.012);
  });
}
// La caja del producto armada (2,3 de alto con la tapa, base en y = -1,06). La usan el visual «producto» y el objeto
// «caja» de las salas de cine.
export function armarCaja(e) {
  const a = asp(e), logo = logoDe(e), k = logo && plan.calidad === "alta" ? 2 : 1;
  const caja = new THREE.Group(), fondo = hexDe(matPrincipal(e, P.claro).color), banda = a.color2 || P.acento, marca = e.datos.marca || plan.titulo_corto || "";
  const carton = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.18 });
  const frente = carton(caraCaja(marca, fondo, banda, P.claro, false, logo, k)), costado = carton(caraCaja(marca, fondo, banda, P.claro, true, null, k)), arriba = carton(null);
  if (k > 1) { frente.map.anisotropy = 16; costado.map.anisotropy = 16; }
  arriba.color = col(fondo);
  // caja con aristas redondeadas: frente y fondo impresos, costados con franja
  pon(caja, cajaT(1.5, 2.0, 0.9, 0.035, 3), [costado, costado, arriba, arriba, frente, frente], 0, -0.06, 0);
  // tapa satinada con su canto (la junta se ve como una línea de sombra)
  const tapaM = fisico(matParte(e, banda), { roughness: 0.32, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.1 });
  pon(caja, cajaR(1.56, 0.26, 0.96, 0.04, 3), tapaM, 0, 1.06, 0);
  pon(caja, cajaR(1.52, 0.012, 0.92, 0.004, 1), plastico("#141414", 0.8), 0, 0.93, 0);
  return caja;
}
// Cámara del producto (e.datos.camara3d, «Otra versión» la cambia): giro (la caja gira, cámara quieta), acerca (la
// cámara se acerca despacio), picado (desde arriba) y lateral (la cámara se desliza de costado). Todo sale de t.
const suaveT = (a, b, x) => paso(a, b, x);
const CAMARAS_PRODUCTO = {
  giro: (t, caja, z) => { caja.rotation.y = t * 0.7 + 0.4; camara.position.set(0, 0.9, z); camara.lookAt(0, 0.1, 0); },
  acerca: (t, caja, z) => { caja.rotation.y = 0.55 + Math.sin(t * 0.45) * 0.42; const k = suaveT(0, 14, t); camara.position.set(0.5 - k * 0.5, 1.1 - k * 0.2, z * (1.25 - k * 0.27)); camara.lookAt(0, 0.15, 0); },
  picado: (t, caja, z) => { caja.rotation.y = t * 0.45 + 0.7; camara.position.set(0, 3.3, z * 0.9); camara.lookAt(0, -0.05, 0); },
  lateral: (t, caja, z) => { caja.rotation.y = 0.35 + t * 0.12; const k = suaveT(0, 16, t); camara.position.set(-1.9 + k * 3.8, 0.8, z * 0.98); camara.lookAt(0, 0.1, 0); },
};
function producto(e) {
  const escena = new THREE.Scene(), a = asp(e);
  // caja grande arriba a la derecha (la cara que mira a la cámara) y una tira a la izquierda que dibuja el canto
  const est = estudioProducto(escena, e, { nivel: 0.42, claveI: 1.6, hemi: 0.35, contra: 0.9, cajas: [
    { ancho: 2.8, alto: 2.8, pos: [3.4, 3.2, 4.2], hacia: [0, 0.2, 0], intensidad: 2.6 },
    { ancho: 0.8, alto: 3.2, pos: [-3.8, 1.2, -0.6], hacia: [0, 0.2, 0], intensidad: 1.2 }] });
  if (!est) luces(escena, e);
  piso(escena, e);
  const caja = armarCaja(e);
  caja.scale.setScalar(a.escala || 1);
  escena.add(caja);
  if (est) acabarProducto(escena);
  const mover = CAMARAS_PRODUCTO[(e.datos && e.datos.camara3d) || "giro"] || CAMARAS_PRODUCTO.giro;
  return { escena, mover(t) {
    repintarRotulos();
    caja.position.y = Math.sin(t * 1.4) * 0.08;
    mover(t, caja, vertical ? 8.2 : 6.4);
  } };
}

// ── Planeta ───────────────────────────────────────────────────────────────
// Superficie procedural en un lienzo equirectangular: continentes (si el color pedido es de océano) o bandas
// de gigante gaseoso; nubes en otra esfera, atmósfera (brillo de Fresnel en el borde) y anillos con bandas.
function dirDe(u, v) { const lon = u * TAU, lat = (0.5 - v) * PI; return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)]; }
function planeta(e) {
  const escena = new THREE.Scene(), a = asp(e);
  luces(escena, e);
  escena.traverse((o) => { if (o.isHemisphereLight) o.intensity *= 0.3; });   // con el sol de costado se lee el terminador
  const base = matPrincipal(e, P.acento2).color, hsl = {};
  base.getHSL(hsl);
  const oceano = hsl.h > 0.42 && hsl.h < 0.72 && hsl.s > 0.2;
  const cBase = rgb(hexDe(base)), cParte = rgb(a.color2 || P.acento);
  let mapa, rugosa;
  if (oceano) {
    const hondo = cBase.map((q) => q * 0.45), costa = mezRGB(cBase, [0.55, 0.8, 0.85], 0.35), verde = rgb("#4c6b34"), seco = rgb("#a48a5e"), monte = rgb("#7d7466"), hielo = [0.93, 0.95, 0.97];
    const datos = [];
    mapa = lienzoRuido(512, 256, (u, v) => {
      const [x, y, z] = dirDe(u, v), n = fbm3(x * 1.6 + 3, y * 1.6, z * 1.6, 5, 7), polo = Math.abs(y);
      const tierra = n > 0.53, k = (n - 0.53) / 0.2;
      let c;
      if (!tierra) c = mezRGB(hondo, costa, paso(0.42, 0.53, n));
      else { const humedo = fbm3(x * 3, y * 3 + 5, z * 3, 3, 11); c = mezRGB(mezRGB(verde, seco, paso(0.42, 0.62, humedo + (0.35 - polo) * 0.3)), monte, paso(0.5, 1, k)); }
      if (polo > 0.82 + 0.06 * (n - 0.5)) c = hielo;
      datos.push(tierra || polo > 0.85 ? 1 : 0);
      return c;
    });
    let i = 0;
    rugosa = lienzoRuido(512, 256, () => { const t = datos[i++]; const r = t ? 0.85 : 0.32; return [r, r, r]; }, false);
  } else {
    mapa = lienzoRuido(512, 256, (u, v) => {
      const [x, y, z] = dirDe(u, v), w = fbm3(x * 2, y * 2, z * 2, 3, 5) * 0.35;
      const b = 0.5 + 0.5 * Math.sin((y + w * 0.6) * 22), b2 = 0.5 + 0.5 * Math.sin((y + w) * 9 + 1.3);
      let c = mezRGB(cBase.map((q) => q * 0.7), mezRGB(cBase, [1, 1, 1], 0.4), b);
      c = mezRGB(c, cParte, 0.25 * paso(0.6, 1, b2));
      return c;
    });
  }
  const sup = new THREE.MeshPhysicalMaterial({ map: mapa, roughness: 1, roughnessMap: rugosa || null, metalness: 0, clearcoat: oceano ? 0.3 : 0, clearcoatRoughness: 0.4 });
  if (!rugosa) sup.roughness = 0.75;
  const esfera = new THREE.Mesh(new THREE.SphereGeometry(1.3, 96, 64), sup);
  const nubes = oceano ? new THREE.Mesh(new THREE.SphereGeometry(1.325, 96, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, depthWrite: false,
    alphaMap: lienzoRuido(512, 256, (u, v) => { const [x, y, z] = dirDe(u, v), n = fbm3(x * 2.4 + 9, y * 4, z * 2.4, 5, 21); const c = 0.85 * paso(0.56, 0.72, n); return [c, c, c]; }, false) })) : null;
  if (nubes) nubes.userData.sinSombra = true;
  const atmos = new THREE.Mesh(new THREE.SphereGeometry(1.42, 64, 48), new THREE.ShaderMaterial({
    uniforms: { tono: { value: oceano ? new THREE.Color(0.35, 0.6, 1.0) : base.clone().lerp(new THREE.Color(1, 1, 1), 0.4) } },
    vertexShader: "varying vec3 vN; varying vec3 vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: "uniform vec3 tono; varying vec3 vN; varying vec3 vV; void main() { float k = pow(clamp(1.0 - abs(dot(vN, vV)), 0.0, 1.0), 3.0); float a = smoothstep(0.0, 1.0, k) * 0.6; gl_FragColor = vec4(tono * a, a); }",
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  atmos.userData.sinSombra = atmos.userData.sinAO = true;
  // anillos: bandas finas con huecos (uv radial)
  const anilloG = new THREE.RingGeometry(1.7, 2.55, 128, 1), uvA = anilloG.attributes.uv, pA = anilloG.attributes.position;
  for (let i = 0; i < uvA.count; i++) uvA.setXY(i, (Math.hypot(pA.getX(i), pA.getY(i)) - 1.7) / 0.85, 0.5);
  const cAn = rgb(a.color2 || P.acento);
  const anilloM = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, roughness: 0.8,
    map: lienzoRuido(512, 4, (u) => { const n = fbm2P(u * 40, 0.5, 40, 3, 61), hueco = paso(0.44, 0.46, u) * (1 - paso(0.5, 0.52, u)); const al = (0.25 + 0.7 * n) * (1 - 0.9 * hueco) * paso(0, 0.05, u) * (1 - paso(0.94, 1, u)); return [...mezRGB(cAn, [1, 1, 1], 0.3 * n), al]; }) });
  const anillo = new THREE.Mesh(anilloG, anilloM);
  anillo.rotation.x = PI / 2.4;
  anillo.userData.sinSombra = true;
  const piedraM = materialTextura("piedra", { repeat: [2, 1], color: "#a7a39b" });
  const lunas = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16 + i * 0.05, 32, 24), piedraM); escena.add(m); return m; });
  const r = rng(9), estrellas = new THREE.BufferGeometry(), pos = new Float32Array(900);
  for (let i = 0; i < 900; i += 3) { pos[i] = (r() - 0.5) * 60; pos[i + 1] = (r() - 0.5) * 60; pos[i + 2] = -10 - r() * 30; }
  estrellas.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  escena.add(new THREE.Points(estrellas, new THREE.PointsMaterial({ color: col(P.claro), size: 0.08 })));
  const grupo = new THREE.Group();
  grupo.add(esfera, atmos, anillo);
  if (nubes) grupo.add(nubes);
  grupo.scale.setScalar(a.escala || 1);
  escena.add(grupo);
  return { escena, mover(t) {
    esfera.rotation.y = t * 0.3;
    if (nubes) nubes.rotation.y = t * 0.36;
    anillo.rotation.z = t * 0.05;
    lunas.forEach((l, i) => { const ang = t * (0.5 + i * 0.25) + i * 2; l.position.set(Math.cos(ang) * (2.9 + i * 0.6), Math.sin(ang * 0.7) * 0.4, Math.sin(ang) * (2.9 + i * 0.6)); l.rotation.y = t * 0.4; });
    camara.position.set(0, 1.2, vertical ? 11 : 8);
    camara.lookAt(0, 0, 0);
  } };
}

// ── Podio ─────────────────────────────────────────────────────────────────
let _marmol = null;
function marmol() {
  if (_marmol) return _marmol;
  _marmol = lienzoRuido(512, 512, (u, v) => {
    const w = fbm2P(u * 4, v * 4, 4, 5, 91), vena = Math.abs(Math.sin((u * 3 + v * 5 + w * 3.2) * PI)), fina = Math.abs(Math.sin((u * 7 - v * 4 + w * 6) * PI));
    const k = 0.93 - 0.32 * Math.pow(1 - vena, 14) - 0.16 * Math.pow(1 - fina, 24) - 0.05 * fbm2P(u * 16, v * 16, 16, 3, 93);
    return [k * 0.98, k * 0.97, k * 0.95];
  });
  _marmol.wrapS = _marmol.wrapT = THREE.RepeatWrapping;
  return _marmol;
}
function placaNumero(n, hexMetal, sem = n) {
  const c = rgb(hexMetal).map((q) => Math.round(q * 255));
  return lienzoTexto(256, 160, (x, w, h) => {
    const R = rng(sem * 7);
    x.fillStyle = `rgb(${c.join(",")})`; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${R() > 0.5 ? "255,255,255" : "0,0,0"},${0.05 + R() * 0.06})`; x.fillRect(0, R() * h, w, 1); }   // cepillado
    x.textAlign = "center"; x.textBaseline = "middle"; x.font = `700 ${Math.round(h * 0.72)}px ${FUENTE}`;
    x.fillStyle = "rgba(255,255,255,0.45)"; x.fillText(String(n), w / 2 + 2, h / 2 + 4);
    x.fillStyle = `rgb(${c.map((q) => Math.round(q * 0.35)).join(",")})`; x.fillText(String(n), w / 2, h / 2 + 2);
  });
}
// Número en relieve: letras 3D de metal pulido (TextGeometry). null si la fuente no cargó (queda la placa pintada).
function numero3D(n, hexMetal) {
  const fuente = recurso(FUENTE_3D);
  if (!fuente || !fuente.isFont) return null;
  const g = new TextGeometry(String(n), { font: fuente, size: 0.27, depth: 0.035, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2 });
  g.computeBoundingBox();
  const b = g.boundingBox;
  g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z);
  return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: col(hexMetal), metalness: 1, roughness: 0.24, clearcoat: 0.4, clearcoatRoughness: 0.1, envMapIntensity: 1.7 }));
}
function podio(e) {
  const escena = new THREE.Scene(), a = asp(e);
  // una caja de luz ancha arriba y al frente: el brillo largo del mármol pulido
  const est = estudioProducto(escena, e, { nivel: 0.55, claveI: 1.5, hemi: 0.35, contra: 0.8, cajas: [
    { ancho: 5.0, alto: 2.0, pos: [0.5, 5.2, 5.0], hacia: [0, 0, 0], intensidad: 2.6 }] });
  if (!est) luces(escena, e);
  piso(escena, e, 4, -1.2);
  const alturas = [1.6, 2.2, 1.2], orden = [2, 1, 3], metales = ["#c9ccd2", "#d8ae4a", "#b9784a"], bloques = [];
  const marmolM = new THREE.MeshPhysicalMaterial({ map: marmol(), roughness: 0.16, clearcoat: 0.7, clearcoatRoughness: 0.08 });
  const granito = materialTextura("piedra", { repeat: [3, 1], color: "#3c3a38" });
  pon(escena, cajaT(4.6, 0.12, 1.8, 0.04, 2), granito, 0, -1.14, 0).userData.noProyecta = true;
  alturas.forEach((h, i) => {
    const g = new THREE.Group();
    const color = i === 1 ? a.color || P.acento : a.color2 || P.acento2;
    const m = marmolM.clone();
    m.map = marmol().clone(); m.map.offset.set(i * 0.37, i * 0.21); m.map.repeat.set(0.6, 0.6 * h / 1.3); m.map.needsUpdate = true;
    pon(g, cajaT(1.3, h, 1.3, 0.05, 3), m, 0, h / 2 - 1.2 + 0.08, 0);
    // franja de color (laca) y placa de metal cepillado con el número grabado
    pon(g, cajaR(1.32, 0.12, 1.32, 0.02, 2), new THREE.MeshPhysicalMaterial({ color: col(color), roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 }), 0, h - 1.2 + 0.06 - 0.16, 0);
    const metal = metales[i], num = numero3D(orden[i], metal);
    // con la fuente 3D: placa oscura cepillada y el número de metal en relieve; sin ella, la placa con el número pintado
    pon(g, cajaT(0.62, 0.42, 0.04, 0.015, 2), new THREE.MeshStandardMaterial({ map: placaNumero(num ? "" : orden[i], num ? "#3a3d44" : metal, orden[i]), metalness: 1, roughness: num ? 0.42 : 0.32 }), 0, h - 1.2 + 0.06 - 0.55, 0.66);
    if (num) { num.position.set(0, h - 1.2 + 0.06 - 0.55, 0.68); g.add(num); }
    [-0.25, 0.25].forEach((dx) => [-0.16, 0.16].forEach((dy) => pon(g, new THREE.SphereGeometry(0.014, 10, 8), cromoM(), dx, h - 1.2 + 0.06 - 0.55 + dy, 0.685)));
    g.position.x = (i - 1) * 1.45;
    bloques.push(g);
    escena.add(g);
  });
  if (est) acabarProducto(escena);
  return { escena, mover(t) {
    repintarRotulos();
    bloques.forEach((b, i) => { const k = Math.min(1, Math.max(0, (t - 0.2 - i * 0.25) / 0.8)); b.scale.y = 0.001 + (1 - Math.pow(1 - k, 3)); });
    camara.position.set(Math.sin(t * 0.25) * 2, 1.4, vertical ? 10.5 : 7.5);
    camara.lookAt(0, 0, 0);
  } };
}

// ── Ciudad ────────────────────────────────────────────────────────────────
// Fachadas con ventanas a escala (uv por metro), torres de vidrio, azoteas con equipos, calles y veredas.
function fachada(muro, vidrio, prendidas, semilla) {
  const R = rng(semilla), map = lienzo(256, 256, (x, w, h) => {
    x.fillStyle = muro; x.fillRect(0, 0, w, h);
    const c = 8, f = 8, cw = w / c, fh = h / f;
    for (let j = 0; j < f; j++) {
      x.fillStyle = "rgba(0,0,0,0.12)"; x.fillRect(0, j * fh + fh - 3, w, 3);
      for (let i = 0; i < c; i++) {
        const luz = prendidas && R() > 0.55;
        const g = x.createLinearGradient(0, j * fh, 0, j * fh + fh);
        g.addColorStop(0, luz ? "#ffe2a0" : vidrio); g.addColorStop(1, luz ? "#f0b860" : "#1c2530");
        x.fillStyle = g; x.fillRect(i * cw + cw * 0.18, j * fh + fh * 0.2, cw * 0.64, fh * 0.58);
      }
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}
function ciudad3d(e) {
  const escena = new THREE.Scene(), a = asp(e);
  luces(escena, e);
  escena.fog = new THREE.Fog(col(P.fondo), 12, 34);
  const r = rng(31);
  const muros = [hexDe(matPrincipal(e, P.claro).color), "#c9c2b4", "#a7aaae", "#b98f7a", "#d8d2c4"];
  const tipos = muros.map((m, i) => ({ geos: [], mat: new THREE.MeshStandardMaterial({ map: fachada(m, "#56677a", !!a.noche, 40 + i), roughness: 0.8, emissive: col(a.noche ? "#ffffff" : "#000000"), emissiveIntensity: a.noche ? 0.35 : 0 }) }));
  const vidrioMap = lienzo(128, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#9fb7cc"); g.addColorStop(1, "#4a6178"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#2a3440"; for (let i = 0; i <= 4; i++) { x.fillRect(i * 32 - 1, 0, 3, h); x.fillRect(0, i * 32 - 1, w, 3); } });
  vidrioMap.wrapS = vidrioMap.wrapT = THREE.RepeatWrapping;
  const torres = { geos: [], mat: new THREE.MeshStandardMaterial({ map: vidrioMap, color: col(a.color2 || "#ffffff").lerp(new THREE.Color(1, 1, 1), 0.6), metalness: 0.55, roughness: 0.1, envMapIntensity: 1.6 }) };
  const azoteas = [], veredas = [], equipos = [];
  // caja de 4 caras con uv por metro (ventanas de 0.25 × 0.3 m) y la tapa aparte
  const caras = (x0, z0, w, d, h, y0, uw, uh, lista) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x0, y0 + h / 2, z0), uv = g.attributes.uv, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const ancho = Math.abs(n.getX(i)) > 0.5 ? d : w;
      uv.setXY(i, uv.getX(i) * ancho / uw, uv.getY(i) * h / uh);
    }
    const idx = g.index.array, quedan = [];
    for (let i = 0; i < idx.length; i += 3) { if (Math.abs(n.getY(idx[i])) < 0.5) quedan.push(idx[i], idx[i + 1], idx[i + 2]); }
    g.setIndex(quedan);
    lista.push(g);
    azoteas.push(new THREE.BoxGeometry(w, 0.06, d).translate(x0, y0 + h + 0.02, z0));
  };
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
    veredas.push(new THREE.BoxGeometry(1.02, 0.05, 1.02).translate(x * 1.1, -0.975, z * 1.1));
    if (Math.abs(x) < 1 && z > -6) continue;
    const h = 0.4 + r() * r() * 5, w = 0.7 + r() * 0.12, d = 0.7 + r() * 0.12, px = x * 1.1, pz = z * 1.1;
    if (h > 2.8 && r() < 0.5) {
      caras(px, pz, w * 0.95, d * 0.95, h, -0.95, 0.5, 0.5, torres.geos);
    } else {
      const t = tipos[(x * 7 + z * 3 + 99) % tipos.length];
      caras(px, pz, w, d, h, -0.95, 2, 2.4, t.geos);
      // retranqueo: un cuerpo más angosto arriba en los altos
      if (h > 2.2 && r() < 0.6) { const h2 = 0.4 + r() * 1.2; caras(px, pz, w * 0.7, d * 0.7, h2, -0.95 + h, 2, 2.4, t.geos); }
    }
    if (r() < 0.7) equipos.push(new THREE.BoxGeometry(0.18, 0.12, 0.14).translate(px + (r() - 0.5) * 0.4, -0.95 + h + 0.1, pz + (r() - 0.5) * 0.4));
  }
  const grupo = new THREE.Group();
  [...tipos, torres].forEach((t) => { if (t.geos.length) grupo.add(new THREE.Mesh(unirSimple(t.geos), t.mat)); });
  grupo.add(new THREE.Mesh(unirSimple(azoteas), plastico("#8d8a85", 0.85)));
  grupo.add(new THREE.Mesh(unirSimple(equipos), plastico("#b8bcc0", 0.6)));
  const vereda = new THREE.Mesh(unirSimple(veredas), materialTextura("concreto", { repeat: 0.5, color: "#bdb8af" }));
  vereda.userData.noProyecta = true;
  grupo.add(vereda);
  const asfalto = materialTextura("asfalto", { repeat: 10, color: a.suelo || "#4a4d52" });
  const suelo = pon(grupo, new THREE.PlaneGeometry(40, 40), asfalto, 0, -1, 0, { rx: -PI / 2 });
  suelo.userData.noProyecta = true;
  escena.add(grupo);
  return { escena, mover(t) {
    const ang = t * 0.18;
    camara.position.set(Math.sin(ang) * 11, 4.5 + Math.sin(t * 0.3) * 0.5, Math.cos(ang) * 11);
    camara.lookAt(0, 0.5, 0);
  } };
}
// Une geometrías sin color (posición, normal, uv).
function unirSimple(geos) {
  const g = unir(geos);
  g.deleteAttribute("color");
  return g;
}

// ── Cristales ─────────────────────────────────────────────────────────────
// Prisma hexagonal con punta (cuarzo): base en y = 0, punta en y = alto.
function prisma(r, alto, punta = 0.28) {
  const cuerpo = new THREE.CylinderGeometry(r, r * 1.05, alto * (1 - punta), 6, 1).translate(0, alto * (1 - punta) / 2, 0);
  const cono = new THREE.ConeGeometry(r, alto * punta, 6, 1).translate(0, alto * (1 - punta) + alto * punta / 2, 0);
  const g = unir([cuerpo.toNonIndexed(), cono.toNonIndexed()]);
  g.deleteAttribute("color");
  g.computeVertexNormals();
  return g;
}
function cristales(e) {
  const escena = new THREE.Scene(), a = asp(e);
  // el set blanco: el cristal toma su opacidad del brillo del reflejo, y con un entorno oscuro los trozos se pierden
  const est = estudioProducto(escena, e, { nivel: 0.62, claveI: 2.0, hemi: 0.5, contra: 1.1 });
  if (!est) luces(escena, e);
  const r = rng(5), base = matPrincipal(e, P.acento);
  const cristal = (c) => vidrioFresnel(new THREE.MeshPhysicalMaterial({ color: col(c).multiplyScalar(0.75), roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02,
    iridescence: 0.6, iridescenceIOR: 1.4, opacity: 0.55, envMapIntensity: 2, flatShading: true, specularIntensity: 1 }), 0.97, 1.6);
  const mC = cristal(hexDe(base.color)), mC2 = cristal(a.color2 || P.acento2), mC3 = cristal(P.claro);
  const grupo = new THREE.Group(), centro = new THREE.Group();
  // drusa: roca madre con un manojo de prismas que salen en abanico
  const piedra = materialTextura("piedra", { repeat: [2, 1], color: "#6a6460" });
  piedra.vertexColors = true;
  pon(centro, roca(1), piedra, 0, -0.55, 0, { s: [0.95, 0.5, 0.8] });
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * TAU + r() * 0.4, inc = i === 0 ? 0 : 0.25 + r() * 0.55, alto = (i === 0 ? 1.9 : 0.8 + r() * 1.0), rad = 0.13 + r() * 0.1;
    const k = pon(centro, prisma(rad, alto), i % 4 === 3 ? mC3 : mC, Math.cos(ang) * 0.25 * (i ? 1 : 0), -0.55, Math.sin(ang) * 0.25 * (i ? 1 : 0), { orden: 2 });
    k.rotation.set(Math.sin(ang) * inc, r() * PI, -Math.cos(ang) * inc);
  }
  grupo.add(centro);
  const trozos = [];
  for (let i = 0; i < 26; i++) {
    const s = 0.12 + r() * 0.25;
    const m = pon(grupo, new THREE.OctahedronGeometry(1, 0), i % 2 ? mC2 : mC3, 0, 0, 0, { s: [s * 0.45, s * 1.3, s * 0.45], orden: 3 });
    m.userData = { r: 1.9 + r() * 1.6, v: 0.2 + r() * 0.5, f: r() * 6.28, y: (r() - 0.5) * 2.4 };
    trozos.push(m);
  }
  grupo.scale.setScalar(a.escala || 1);
  escena.add(grupo);
  if (est) acabarProducto(escena, { ao: false });
  return { escena, mover(t) {
    centro.rotation.set(Math.sin(t * 0.3) * 0.25, t * 0.5, 0);
    trozos.forEach((m) => { const d = m.userData, ang = t * d.v + d.f; m.position.set(Math.cos(ang) * d.r, d.y + Math.sin(t + d.f) * 0.2, Math.sin(ang) * d.r); m.rotation.set(t, t * 1.3, 0); });
    camara.position.set(0, 0.6, vertical ? 10 : 7.4);
    camara.lookAt(0, 0, 0);
  } };
}

// ── Nudo ──────────────────────────────────────────────────────────────────
function nudo(e) {
  const escena = new THREE.Scene(), a = asp(e);
  const est = estudioProducto(escena, e, { hdri: "estudio_contraste", nivel: 0.46, claveI: 1.9, hemi: 0.45, contra: 1.1 });
  if (!est) luces(escena, e);
  // pintura metalizada con barniz: el color pedido, reflejos del estudio, un leve tornasol en los bordes
  const m = pintura(matPrincipal(e, P.acento, { metalness: 0.75, roughness: 0.22 }), e, 0.7, 0.24);
  m.iridescence = 0.25; m.iridescenceIOR = 1.5;
  const nudoM = new THREE.Mesh(new THREE.TorusKnotGeometry(1.05, 0.34, 320, 48, 2, 3), m);
  nudoM.scale.setScalar(a.escala || 1);
  escena.add(nudoM);
  if (est) acabarProducto(escena);
  return { escena, mover(t) {
    nudoM.rotation.set(t * 0.35, t * 0.55, 0);
    camara.position.set(0, 0, vertical ? 10 : 7);
    camara.lookAt(0, 0, 0);
  } };
}

export const OBJETOS = { producto, botella, planeta, ciudad3d, cristales, podio, casa, nudo };
// Fuera de los visuales: armarBotella, armarCaja, rotuloCilindro y repintarRotulos (los usa cine-3d.js en sus objetos).
