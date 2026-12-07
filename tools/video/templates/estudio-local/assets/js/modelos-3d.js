/* Los objetos del visual «objeto» (avión, auto, taza…), con geometría redondeada y materiales físicos:
 * pintura con barniz, vidrio oscuro, cromo, caucho, cerámica esmaltada, madera, tela.
 * Cada uno recibe (m1, m2, e) y devuelve { grupo, mover(t) } apoyado cerca de y = -1.2, mirando a +x.
 * m1 = material principal (color pedido), m2 = partes (color2). Todas las mallas dan sombra.
 */
import { THREE, plan, P, col, mat, asp, etiqueta, rng, malla } from "./nucleo-3d.js";
import { material as materialTextura, fbm3 } from "./texturas-3d.js";
import { cajaR, cuerpoE, cuerpoX, tuboV, fusionar, deformar, normalesSuaves, placa, lanudo, manchar, fisico, tela, pintura, plastico, vidrioM, cromoM, gomaM, luz, llantaGeo, aroGeo, faro, espejo, guardabarro, gauss, paso01, sombras } from "./actores-3d.js";

const PI = Math.PI, TAU = PI * 2;
const V2 = (x, y) => new THREE.Vector2(x, y);
const mez = (a, b, k) => a + (b - a) * k;
function pon(padre, geo, m, x = 0, y = 0, z = 0, o = {}) {
  const k = malla(geo, m, x, y, z);
  k.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  if (o.s != null) Array.isArray(o.s) ? k.scale.set(o.s[0], o.s[1], o.s[2]) : k.scale.setScalar(o.s);
  padre.add(k);
  return k;
}
const piv = (padre, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); padre.add(g); return g; };
const torno = (pts, seg = 64) => normalesSuaves(new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg));
// Cerámica o esmalte: el color pedido con barniz brillante.
const esmalte = (m, e, rug = 0.25) => fisico(m, { roughness: asp(e).material?.rugosidad ?? rug, metalness: asp(e).material?.metal ?? 0, clearcoat: 1, clearcoatRoughness: 0.06 });
const metalM = (m, e, metal = 0.9, rug = 0.25) => fisico(m, { metalness: asp(e).material?.metal ?? metal, roughness: asp(e).material?.rugosidad ?? rug, clearcoat: 0.5, clearcoatRoughness: 0.15 });
// Pantalla: textura de fondo con degradado e íconos; brilla con el color de las partes.
function pantalla(ancho, alto, semilla = 3) {
  const W = 256, H = Math.round((256 * alto) / ancho), c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d"), gr = x.createLinearGradient(0, 0, W * 0.4, H);
  gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#5a6a8a");
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  const R = rng(semilla), cols = 4, lado = W / (cols + 1.4), m = lado * 0.22;
  for (let f = 0; f < Math.floor((H * 0.7) / (lado + m)); f++) for (let k = 0; k < cols; k++) {
    const px = m * 1.6 + k * (lado + m * 0.35), py = H * 0.18 + f * (lado + m);
    x.fillStyle = `rgba(255,255,255,${0.35 + R() * 0.5})`;
    x.beginPath(); x.roundRect(px, py, lado * 0.82, lado * 0.82, lado * 0.2); x.fill();
  }
  x.fillStyle = "rgba(255,255,255,0.8)"; x.fillRect(W * 0.3, H * 0.06, W * 0.4, H * 0.018);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ── Modelos ───────────────────────────────────────────────────────────────
const FABRICAS = {
  avion(m1, m2, e) {
    const g = new THREE.Group(), pint = pintura(m1, e, 0.35, 0.3), part = pintura(m2, e, 0.35, 0.3), vidrio = vidrioM(), gris = plastico("#3a3d42", 0.4);
    // fuselaje afinado: nariz redonda, cola que sube
    pon(g, cuerpoX([[-2.2, 0.03, 0.06, 0.16], [-1.95, 0.11, 0.15, 0.09], [-1.45, 0.24, 0.27, 0.02], [-0.6, 0.3, 0.3, 0], [0.9, 0.3, 0.3, 0], [1.5, 0.26, 0.26, -0.01], [1.85, 0.16, 0.15, -0.03], [2.0, 0.05, 0.05, -0.04]], { seg: 40, sub: 6 }), pint);
    pon(g, cuerpoX([[1.48, 0.21, 0.05, 0.16], [1.62, 0.18, 0.06, 0.13], [1.76, 0.12, 0.05, 0.09]], { seg: 24 }), vidrio);
    const ventanas = [];
    for (let i = 0; i < 16; i++) for (const l of [1, -1]) ventanas.push(cajaR(0.07, 0.09, 0.02, 0.03, 1).translate(-1.05 + i * 0.15, 0.08, l * 0.296));
    pon(g, fusionar(ventanas), vidrio);
    pon(g, cuerpoX([[-1.2, 0.302, 0.02, -0.1], [1.4, 0.302, 0.02, -0.1]], { seg: 40, kTapa: 0.3 }), part);
    // alas en flecha con winglets y luces de navegación (roja a la izquierda, verde a la derecha)
    [1, -1].forEach((l) => {
      const ala = pon(g, placa([[0.2, 0.5], [1.62, -0.28], [1.7, -0.5], [0.2, -0.3]], 0.07, l, 0.02), part, 0.1, -0.12, 0, { rx: l * 0.06 });
      pon(g, placa([[0, 0.05], [0.25, -0.12], [0.25, -0.25], [0, -0.22]], 0.03, 1, 0).rotateX(-PI / 2), part, -0.4, -0.02, l * 1.79, { rx: l * 0.2 });
      pon(g, Geo().esf(0.035), luz(l > 0 ? "#2fd36b" : "#ff3b3b", 1.4), -0.42, -0.02, l * 1.8);
      pon(g, placa([[0.05, 0.1], [0.64, -0.18], [0.66, -0.33], [0.05, -0.3]], 0.045, l, 0.01), part, -1.75, 0.08, 0);
      // motor: góndola, labio cromado, ventilador oscuro, torre de unión
      const mo = piv(g, 0.3, -0.33, l * 0.85);
      pon(mo, cuerpoX([[-0.32, 0.1, 0.1], [-0.1, 0.15, 0.15], [0.22, 0.15, 0.15], [0.3, 0.14, 0.14]], { seg: 32, kTapa0: 0.5, kTapaN: 0.05 }), pint);
      pon(mo, new THREE.TorusGeometry(0.135, 0.018, 10, 36).rotateY(PI / 2), cromoM(), 0.3, 0, 0);
      pon(mo, new THREE.CylinderGeometry(0.125, 0.125, 0.02, 32).rotateZ(PI / 2), gris, 0.27, 0, 0);
      pon(mo, cajaR(0.3, 0.16, 0.05, 0.02, 1), pint, 0.0, 0.15, 0);
    });
    pon(g, placa([[0, 0.25], [0.72, -0.18], [0.74, -0.42], [0, -0.45]], 0.05, 1, 0).rotateX(-PI / 2), part, -1.55, 0.22, 0);
    g.position.y = 0.2;
    return { grupo: g, mover(t) { g.rotation.y = t * 0.6; g.rotation.x = Math.sin(t * 1.2) * 0.1; g.position.y = 0.2 + Math.sin(t * 1.5) * 0.12; } };
  },

  auto(m1, m2, e) {
    const g = new THREE.Group(), pint = pintura(m1, e), vidrio = vidrioM(), negro = plastico("#17181a", 0.5), cromo = cromoM();
    const aro = fisico(m2, { metalness: 0.85, roughness: 0.25, clearcoat: 0.6 });
    // carrocería baja con capó que cae; cabina de vidrio con techo y parantes pintados
    pon(g, deformar(cajaR(2.6, 0.52, 1.25, 0.15, 4), (v) => { if (v.y > 0) v.y -= 0.07 * paso01((v.x - 0.55) / 0.7) + 0.04 * paso01((-v.x - 0.9) / 0.4); }), pint, 0, -0.5, 0);
    const cabina = (k) => deformar(cajaR(1.5 * k, 0.5, 1.12 * k, 0.12, 3), (v) => { const t = (v.y + 0.25) / 0.5; v.x = v.x * (1 - 0.2 * t) - 0.05 * t; v.z *= 1 - 0.1 * t; });
    pon(g, cabina(1), vidrio, -0.15, -0.03, 0);
    pon(g, deformar(cajaR(1.04, 0.05, 0.93, 0.025, 2), (v) => { v.y += 0.03 * (1 - (v.z / 0.47) ** 2); }), pint, -0.2, 0.215, 0);
    [[0.42, 0.5, -0.36], [-0.17, 0.0, 0], [-0.72, -0.62, 0.32]].forEach(([xb, xt, inc]) => [1, -1].forEach((l) => pon(g, cajaR(0.07, 0.5, 0.05, 0.02, 1), pint, (xb + xt) / 2 - 0.12, -0.03, l * 0.52, { rz: inc, rx: -l * 0.11 })));
    // pasos de rueda oscuros (simulan el corte de la carrocería) y ruedas
    const ruedas = [];
    [[0.85, 0.62], [0.85, -0.62], [-0.85, 0.62], [-0.85, -0.62]].forEach(([x, z]) => {
      const l = Math.sign(z);
      pon(g, new THREE.CircleGeometry(0.39, 32, 0, PI), negro, x, -0.85, l * 0.628, { ry: l > 0 ? 0 : PI });
      const rueda = new THREE.Group();
      rueda.position.set(x, -0.85, z);
      pon(rueda, llantaGeo(0.33, 0.26), gomaM());
      pon(rueda, aroGeo(0.2, 0.26, l, 5), aro);
      pon(rueda, new THREE.CylinderGeometry(0.19, 0.19, 0.12, 28).rotateX(PI / 2), negro);
      pon(rueda, new THREE.CylinderGeometry(0.04, 0.05, 0.2, 16).rotateX(PI / 2).translate(0, 0, l * 0.05), cromo);
      ruedas.push(rueda);
      g.add(rueda);
    });
    // frente: faros, parrilla, parachoques, placa; atrás: calaveras
    [-0.42, 0.42].forEach((z) => faro(g, 1.27, -0.42, z, 0.07, "#fff6d8", 1.2, 1, [0.7, 1.6]));
    pon(g, cajaR(0.04, 0.16, 0.6, 0.03, 1), negro, 1.3, -0.53, 0);
    pon(g, fusionar([0, 1, 2].map((i) => cajaR(0.02, 0.02, 0.56, 0.008, 1).translate(0, -0.05 + i * 0.05, 0))), cromo, 1.32, -0.53, 0);
    pon(g, cajaR(0.12, 0.14, 1.27, 0.05, 2), negro, 1.28, -0.72, 0);
    pon(g, cajaR(0.12, 0.14, 1.27, 0.05, 2), negro, -1.28, -0.72, 0);
    [1, -1].forEach((x) => pon(g, cajaR(0.012, 0.1, 0.32, 0.01, 1), plastico("#f2f0ea", 0.5), x * 1.345, -0.67, 0));
    [-0.45, 0.45].forEach((z) => pon(g, cajaR(0.03, 0.09, 0.26, 0.015, 1), luz("#d62828", 0.7), -1.3, -0.4, z));
    // puertas: líneas finas y manijas cromadas; espejos
    [1, -1].forEach((l) => {
      pon(g, fusionar([cajaR(0.012, 0.46, 0.008, 0.003, 1).translate(0.42, 0, 0), cajaR(0.012, 0.46, 0.008, 0.003, 1).translate(-0.3, 0, 0), cajaR(0.012, 0.4, 0.008, 0.003, 1).translate(-0.88, 0.03, 0)]), negro, 0, -0.5, l * 0.627);
      pon(g, fusionar([cajaR(0.12, 0.025, 0.02, 0.01, 1).translate(0.25, 0, 0), cajaR(0.12, 0.025, 0.02, 0.01, 1).translate(-0.45, 0, 0)]), cromo, 0, -0.33, l * 0.632);
      espejo(g, [0.47, -0.2, l * 0.58], [0.42, -0.14, l * 0.72], 0.06, pint);
    });
    return { grupo: g, ruedas, mover(t) { g.rotation.y = t * 0.5 + 0.6; } };
  },

  barco(m1, m2, e) {
    const g = new THREE.Group(), pint = pintura(m1, e, 0.1, 0.25), part = pintura(m2, e, 0.2, 0.3);
    // casco: media sección que se afina en la proa, con la cubierta de madera encima
    const Lb = 1.4, B = 0.42, nu = 48, nv = 16, pos = [], idx = [], borde = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, xx = (u - 0.5) * 2 * Lb, q = u > 0.5 ? (u - 0.5) * 2 : (0.5 - u) * 2 * 0.35;
      const ancho = B * Math.pow(Math.max(0, 1 - Math.pow(q, 1.6)), 0.55), hondo = 0.62 * Math.pow(Math.max(0, 1 - Math.pow(q, 2.2)), 0.4) + 0.05;
      borde.push([xx, ancho]);
      for (let j = 0; j <= nv; j++) { const v = (j / nv) * PI; pos.push(xx, -0.52 - hondo * Math.sin(v) * (1 - 0.25 * Math.cos(v) ** 2), ancho * Math.cos(v)); }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const casco = new THREE.BufferGeometry();
    casco.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    casco.setIndex(idx);
    casco.computeVertexNormals();
    pon(g, casco, fisico(pint, { side: THREE.DoubleSide }));
    const cub = new THREE.Shape([...borde.map(([x, w]) => V2(x, w)), ...borde.slice().reverse().map(([x, w]) => V2(x, -w))]);
    const cubierta = new THREE.ShapeGeometry(cub, 4).rotateX(-PI / 2);
    const madera = materialTextura("madera", { repeat: [1.5, 1.5], color: "#b98a5a" });
    pon(g, cubierta, madera, 0, -0.52, 0);
    pon(g, tuboV(borde.filter((_, i) => i % 3 === 0).map(([x, w]) => [x, -0.53, w]).concat(borde.filter((_, i) => i % 3 === 0).reverse().map(([x, w]) => [x, -0.53, -w])), 0.018, 96, 6, true), cromoM());
    const linea = borde.filter((_, i) => i % 2 === 0 && i > 0 && i < nu).map(([x, w]) => [x, -0.66, w * 0.985]);
    pon(g, tuboV(linea.concat(linea.slice().reverse().map(([x, y, z]) => [x, y, -z])), 0.03, 120, 6, true), part);
    // cabina con ventanas, mástil, botavara y vela curva de tela
    pon(g, cajaR(0.9, 0.36, 0.6, 0.08, 3), pint, -0.5, -0.33, 0);
    pon(g, fusionar([-0.75, -0.5, -0.25].map((x) => cajaR(0.16, 0.1, 0.62, 0.04, 1).translate(x, 0, 0))), vidrioM(), 0, -0.28, 0);
    pon(g, new THREE.CylinderGeometry(0.035, 0.045, 2.2, 16), cromoM(), 0, 0.58, 0);
    pon(g, new THREE.CylinderGeometry(0.025, 0.025, 1.2, 12).rotateZ(PI / 2), cromoM(), -0.55, -0.22, 0);
    const vela = new THREE.ShapeGeometry(new THREE.Shape([V2(0, 0), V2(1.1, 0), V2(0.05, 1.9)]), 12);
    const vp = vela.attributes.position;
    for (let i = 0; i < vp.count; i++) { const x = vp.getX(i), y = vp.getY(i); vp.setZ(i, 0.14 * Math.sin((PI * x) / Math.max(0.1, 1.1 - 0.55 * (y / 1.9))) * (1 - y / 1.9)); }
    normalesSuaves(vela);
    pon(g, vela, tela(mat("#fbfbf7"), e, 0.7), 0.05, -0.25, 0);
    pon(g, tuboV([[0.05, -0.25, 0], [0.6, -0.25, 0.02], [1.15, -0.25, 0]], 0.012, 12, 6), part);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.45; g.rotation.z = Math.sin(t * 1.6) * 0.06; g.position.y = Math.sin(t * 1.3) * 0.08; } };
  },

  cohete(m1, m2, e) {
    const g = new THREE.Group(), pint = pintura(m1, e, 0.2, 0.28), part = pintura(m2, e, 0.3, 0.28);
    pon(g, torno([[0, -1.12], [0.34, -1.12], [0.42, -0.98], [0.42, 0.88], [0, 0.88]], 64), pint);
    pon(g, torno([[0.421, 0.86], [0.42, 0.95], [0.36, 1.2], [0.25, 1.45], [0.12, 1.65], [0, 1.76]], 64), part);
    pon(g, torno([[0.425, -0.66], [0.43, -0.64], [0.43, -0.52], [0.425, -0.5]], 64), part);
    // aletas en flecha, tobera, ojo de buey con aro cromado
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU, q = piv(g, 0, 0, 0);
      q.rotation.y = -a;
      pon(q, placa([[0, 0.25], [0.32, -0.08], [0.34, -0.32], [0, -0.22]], 0.05, 1, 0).rotateX(-PI / 2).rotateY(PI / 2), part, 0, -0.78, 0.4);
    }
    pon(g, torno([[0.16, -1.1], [0.19, -1.14], [0.25, -1.19], [0.27, -1.2], [0.24, -1.2], [0.16, -1.15], [0.12, -1.1]], 48), new THREE.MeshStandardMaterial({ color: col("#3b3d42"), metalness: 0.9, roughness: 0.35 }));
    pon(g, new THREE.SphereGeometry(0.15, 24, 12, 0, TAU, 0, PI / 2).rotateX(PI / 2), new THREE.MeshPhysicalMaterial({ color: col("#9fd3ff"), emissive: col("#5aa9ff"), emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.05, clearcoat: 1 }), 0, 0.35, 0.405, { s: [1, 1, 0.35] });
    pon(g, new THREE.TorusGeometry(0.165, 0.028, 12, 40), cromoM(), 0, 0.35, 0.41);
    const fuego = pon(g, new THREE.ConeGeometry(0.24, 0.7, 28), new THREE.MeshStandardMaterial({ color: col("#ff9a3c"), emissive: col("#ff7a1a"), emissiveIntensity: 1.6, transparent: true, opacity: 0.85, depthWrite: false }), 0, -1.55, 0);
    fuego.rotation.x = PI;
    pon(fuego, new THREE.ConeGeometry(0.13, 0.5, 20), new THREE.MeshStandardMaterial({ color: col("#ffe07a"), emissive: col("#ffd24a"), emissiveIntensity: 2.2 }), 0, 0.12, 0);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.5; g.position.y = 0.1 + Math.sin(t * 1.4) * 0.12; fuego.scale.y = 1 + 0.25 * Math.sin(t * 22); } };
  },

  dron(m1, m2, e) {
    const g = new THREE.Group(), pint = pintura(m1, e, 0.2, 0.35), part = pintura(m2, e, 0.4, 0.3), negro = plastico("#151618", 0.45);
    pon(g, cajaR(0.8, 0.2, 0.8, 0.09, 3), pint, 0, 0.2, 0);
    pon(g, deformar(new THREE.SphereGeometry(1, 32, 16, 0, TAU, 0, PI / 2), (v) => v.set(v.x * 0.34, v.y * 0.1, v.z * 0.34)), pint, 0, 0.29, 0);
    // cámara en cardán con lente de vidrio
    pon(g, cajaR(0.16, 0.08, 0.16, 0.03, 1), negro, 0, 0.08, 0.3);
    pon(g, Geo().esf(0.12), negro, 0, 0.02, 0.38);
    pon(g, new THREE.CylinderGeometry(0.065, 0.075, 0.06, 28).rotateX(PI / 2), vidrioM("#0b1724"), 0, 0.02, 0.49);
    pon(g, new THREE.TorusGeometry(0.07, 0.01, 8, 28), cromoM(), 0, 0.02, 0.5);
    const helices = [];
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z], i) => {
      const brazo = pon(g, cajaR(1.0, 0.07, 0.1, 0.03, 2), pint, x * 0.55, 0.22, z * 0.55);
      brazo.rotation.y = Math.atan2(z, x) * -1;
      pon(g, new THREE.CylinderGeometry(0.1, 0.11, 0.16, 28), part, x * 0.95, 0.3, z * 0.95);
      pon(g, new THREE.CylinderGeometry(0.04, 0.04, 0.05, 16), cromoM(), x * 0.95, 0.4, z * 0.95);
      pon(g, Geo().esf(0.028), luz(x > 0 ? "#2fd36b" : "#ff3b3b", 1.4), x * 0.95, 0.2, z * 0.95);
      pon(g, new THREE.CylinderGeometry(0.015, 0.015, 0.25, 8), negro, x * 0.62, 0.05, z * 0.62);
      const helice = piv(g, x * 0.95, 0.42, z * 0.95);
      [1, -1].forEach((s) => pon(helice, deformar(cajaR(0.36, 0.012, 0.07, 0.006, 1), (v) => { v.y += 0.02 * v.z * s * (i % 2 ? 1 : -1) / 0.035; v.z *= 1 - 0.4 * Math.abs(v.x) / 0.18; }).translate(s * 0.19, 0, 0), plastico("#dcdcdc", 0.4)));
      helices.push(helice);
    });
    return { grupo: g, mover(t) { g.rotation.y = t * 0.4; g.position.y = 0.2 + Math.sin(t * 1.8) * 0.15; helices.forEach((h, i) => { h.rotation.y = t * 30 * (i % 2 ? 1 : -1); }); } };
  },

  arbol(m1, m2, e) {
    const g = new THREE.Group();
    const corteza = materialTextura("madera", { repeat: [0.6, 2], color: "#5a4230", relieve: 2 });
    pon(g, deformar(new THREE.CylinderGeometry(0.13, 0.24, 1.2, 24, 6), (v) => { const k = 1 + 0.08 * (fbm3(v.x * 8, v.y * 3, v.z * 8, 2, 5) - 0.5); v.x *= k; v.z *= k; }), corteza, 0, -0.6, 0);
    const hojas = fisico(m1, { roughness: 0.8, sheen: 0.5, sheenColor: m1.color.clone().lerp(new THREE.Color(1, 1, 0.8), 0.4), vertexColors: true });
    // tres pisos de ramas: conos con el borde caído y dentado, ruido de follaje y color variado
    [0, 0.55, 1.05].forEach((y, i) => {
      const R = 1.0 - i * 0.25, H = 1.05;
      const geo = deformar(new THREE.ConeGeometry(R, H, 48, 8), (v) => {
        const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z), u = r / R;
        const k = 1 + 0.12 * Math.sin(a * 11 + i) * u + 0.1 * (fbm3(v.x * 4, v.y * 4, v.z * 4, 3, 9 + i) - 0.5);
        v.x *= k; v.z *= k; v.y -= 0.12 * u * u;
      });
      manchar(geo, 0.22, 3.5, 7 + i, (x, yy) => 0.8 + 0.3 * paso01((yy + 0.3) / 0.8));
      pon(g, geo, hojas, 0, y + 0.1, 0);
    });
    return { grupo: g, mover(t) { g.rotation.y = t * 0.3; g.rotation.z = Math.sin(t * 1.1) * 0.03; } };
  },

  taza(m1, m2, e) {
    const g = new THREE.Group(), cer = esmalte(m1, e);
    // taza con espesor: pie, pared exterior, borde redondeado y pared interior
    pon(g, torno([[0, -1.1], [0.56, -1.1], [0.6, -1.08], [0.6, -1.02], [0.67, -0.6], [0.75, 0.15], [0.755, 0.2], [0.74, 0.22], [0.71, 0.19], [0.63, -0.5], [0.57, -0.9], [0, -0.92]], 72), cer);
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const x = c.getContext("2d"), gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, "#6b3f22"); gr.addColorStop(0.55, "#8a5a32"); gr.addColorStop(0.85, "#c39466"); gr.addColorStop(1, "#d9b38a");
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const tc = new THREE.CanvasTexture(c);
    tc.colorSpace = THREE.SRGBColorSpace;
    pon(g, new THREE.CircleGeometry(0.69, 48).rotateX(-PI / 2), new THREE.MeshPhysicalMaterial({ map: tc, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2 }), 0, 0.05, 0);
    pon(g, tuboV([[0.7, 0.0, 0], [0.98, -0.05, 0], [1.08, -0.35, 0], [0.98, -0.65, 0], [0.66, -0.72, 0]], (u) => 0.07 * (1 - 0.15 * Math.sin(PI * u)), 40, 16), esmalte(m2, e));
    return { grupo: g, mover(t) { g.rotation.y = t * 0.6; } };
  },

  celular(m1, m2, e) {
    const g = new THREE.Group(), marco = metalM(m1, e, 0.8, 0.3), negro = plastico("#0b0c0e", 0.3);
    pon(g, cajaR(1.15, 2.3, 0.12, 0.14, 4), marco);
    pon(g, cajaR(1.11, 2.26, 0.012, 0.13, 3), new THREE.MeshPhysicalMaterial({ color: col("#07090c"), roughness: 0.05, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 }), 0, 0, 0.056);
    pon(g, new THREE.PlaneGeometry(1.03, 2.15), new THREE.MeshStandardMaterial({ color: col("#0b1220"), emissive: m2.color.clone(), emissiveMap: pantalla(1.03, 2.15), emissiveIntensity: 0.75, roughness: 0.2 }), 0, 0, 0.0635);
    pon(g, cajaR(0.22, 0.05, 0.01, 0.025, 1), negro, 0, 1.0, 0.065);
    // cámaras atrás y botones laterales
    pon(g, cajaR(0.42, 0.42, 0.04, 0.09, 2), marco, -0.27, 0.8, -0.075);
    [[-0.36, 0.89], [-0.18, 0.89], [-0.36, 0.71]].forEach(([x, y]) => {
      pon(g, new THREE.CylinderGeometry(0.07, 0.07, 0.03, 28).rotateX(PI / 2), cromoM(), x, y, -0.1);
      pon(g, new THREE.CylinderGeometry(0.05, 0.05, 0.032, 28).rotateX(PI / 2), vidrioM("#0a1420"), x, y, -0.103);
    });
    pon(g, fusionar([cajaR(0.03, 0.22, 0.05, 0.012, 1).translate(0, 0.45, 0), cajaR(0.03, 0.3, 0.05, 0.012, 1).translate(0, 0.0, 0)]), marco, 0.58, 0, 0);
    g.position.y = 0.1;
    return { grupo: g, mover(t) { g.rotation.y = Math.sin(t * 0.6) * 0.9; g.rotation.x = -0.12; } };
  },

  laptop(m1, m2, e) {
    const g = new THREE.Group(), alu = metalM(m1, e, 0.75, 0.32), negro = plastico("#15161a", 0.5);
    pon(g, cajaR(2.3, 0.08, 1.55, 0.04, 3), alu, 0, -0.85, 0);
    pon(g, cajaR(1.95, 0.01, 0.7, 0.02, 1), plastico("#202226", 0.6), 0, -0.807, 0.08);
    const teclas = [];
    for (let f = 0; f < 5; f++) for (let k = 0; k < 13; k++) teclas.push(cajaR(0.12, 0.018, 0.11, 0.02, 1).translate(-0.87 + k * 0.145, 0, -0.2 + f * 0.135));
    pon(g, fusionar(teclas), negro, 0, -0.8, 0.08);
    pon(g, cajaR(0.7, 0.006, 0.42, 0.03, 1), metalM(m1, e, 0.6, 0.2), 0, -0.809, 0.53);
    const tapa = new THREE.Group();
    pon(tapa, cajaR(2.3, 1.5, 0.05, 0.04, 3), alu, 0, 0.75, -0.005);
    pon(tapa, cajaR(2.22, 1.42, 0.01, 0.03, 2), new THREE.MeshPhysicalMaterial({ color: col("#07090c"), roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 }), 0, 0.75, 0.022);
    pon(tapa, new THREE.PlaneGeometry(2.08, 1.26), new THREE.MeshStandardMaterial({ color: col("#0b1220"), emissive: m2.color.clone(), emissiveMap: pantalla(2.08, 1.26, 5), emissiveIntensity: 0.7, roughness: 0.2 }), 0, 0.77, 0.029);
    tapa.position.set(0, -0.81, -0.77);
    tapa.rotation.x = -0.28;
    g.add(tapa);
    pon(g, new THREE.CylinderGeometry(0.03, 0.03, 1.6, 16).rotateZ(PI / 2), negro, 0, -0.82, -0.76);
    return { grupo: g, mover(t) { g.rotation.y = Math.sin(t * 0.5) * 0.8; } };
  },

  pelota(m1, m2, e) {
    const g = new THREE.Group(), cuero = esmalte(m1, e, 0.42), franja = esmalte(m2, e, 0.42), costura = plastico("#2a2724", 0.6);
    pon(g, new THREE.SphereGeometry(1.0, 64, 48), cuero);
    // tres paneles de color y las costuras hundidas entre paneles
    [0, PI / 3, -PI / 3].forEach((r, i) => {
      const banda = pon(g, new THREE.SphereGeometry(1.004, 64, 10, 0, TAU, PI / 2 - 0.22, 0.44), franja);
      banda.rotation.set(PI / 2, r, 0);
      [-0.22, 0.22].forEach((d) => { const s = pon(g, new THREE.TorusGeometry(Math.cos(d) * 1.003, 0.008, 6, 96), costura); s.rotation.set(PI / 2, r, 0); s.position.set(0, 0, 0); s.translateZ(Math.sin(d) * 1.003); });
    });
    return { grupo: g, mover(t) { g.rotation.set(t * 1.2, t * 0.7, 0); g.position.y = -0.15 + Math.abs(Math.sin(t * 2.2)) * 0.5; } };
  },

  trofeo(m1, m2, e) {
    const g = new THREE.Group(), oro = metalM(m1, e, Math.min(0.85, m1.metalness + 0.1), Math.max(0.22, m1.roughness)), base = esmalte(m2, e, 0.3);
    pon(g, torno([[0.0, 1.5], [0.12, 1.5], [0.25, 1.28], [0.68, 1.05], [0.83, 0.72], [0.86, 0.68], [0.78, 0.68], [0.75, 0.15], [0.62, 1.0], [0.2, 1.22], [0.0, 1.22]].map(([r, y]) => [r, 2.2 - y]).reverse(), 72), oro, 0, -0.7, 0);
    pon(g, torno([[0.0, -0.62], [0.2, -0.62], [0.12, -0.5], [0.1, -0.2], [0.16, -0.12], [0.1, -0.04], [0.12, 0.05], [0.25, 0.1], [0.0, 0.12]], 48), oro, 0, 0, 0);
    [-1, 1].forEach((s) => pon(g, tuboV([[s * 0.8, 1.05, 0], [s * 1.08, 1.0, 0], [s * 1.08, 0.65, 0], [s * 0.72, 0.45, 0]], 0.055, 32, 12), oro));
    pon(g, cajaR(1.0, 0.35, 1.0, 0.05, 3), base, 0, -0.8, 0);
    pon(g, cajaR(0.85, 0.06, 0.85, 0.03, 2), oro, 0, -0.6, 0);
    pon(g, cajaR(0.5, 0.16, 0.01, 0.02, 1), oro, 0, -0.8, 0.505);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.6; } };
  },

  guitarra(m1, m2, e) {
    const g = new THREE.Group();
    // cuerpo en ocho con aros y tapa de madera
    const ancho = (y) => { const a = Math.max(0, 0.5625 - (y + 0.6) ** 2), b = Math.max(0, 0.3025 - (y - 0.2) ** 2); return Math.pow(Math.pow(Math.sqrt(a), 6) + Math.pow(Math.sqrt(b), 6), 1 / 6); };
    const pts = [];
    for (let i = 0; i <= 60; i++) { const y = -1.35 + (2.1 * i) / 60; pts.push(V2(ancho(y), y)); }
    for (let i = 60; i >= 0; i--) { const y = -1.35 + (2.1 * i) / 60; pts.push(V2(-ancho(y), y)); }
    const cuerpo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.3, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 4, curveSegments: 8 });
    cuerpo.translate(0, 0, -0.15);
    const tapa = materialTextura("madera", { color: m1.color, repeat: [0.32, 0.5], relieve: 0.5 });
    tapa.roughness = 0.6;
    pon(g, cuerpo, tapa);
    pon(g, new THREE.CircleGeometry(0.2, 48), plastico("#120c08", 0.8), 0, -0.25, 0.201);
    pon(g, new THREE.TorusGeometry(0.235, 0.018, 8, 48), plastico("#efe6d2", 0.4), 0, -0.25, 0.2);
    pon(g, cajaR(0.42, 0.08, 0.04, 0.02, 1), plastico("#2a1a10", 0.5), 0, -0.78, 0.21);
    // mástil, diapasón con trastes, clavijero con clavijas y cuerdas
    const mastil = fisico(m2, { roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    pon(g, cajaR(0.2, 1.75, 0.09, 0.03, 2), mastil, 0, 1.38, 0.0);
    pon(g, cajaR(0.18, 1.72, 0.02, 0.008, 1), plastico("#1f140c", 0.5), 0, 1.38, 0.055);
    const trastes = [];
    for (let i = 0; i < 12; i++) trastes.push(cajaR(0.18, 0.01, 0.012, 0.004, 1).translate(0, 2.2 - 0.065 * i * (1 + 0.04 * (12 - i)), 0));
    pon(g, fusionar(trastes), cromoM(), 0, 0, 0.066);
    pon(g, cajaR(0.34, 0.42, 0.08, 0.06, 2), mastil, 0, 2.38, -0.02, { rx: -0.15 });
    const clav = [];
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) clav.push(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 10).rotateZ(PI / 2).translate(s * 0.22, 2.25 + i * 0.12, -0.03), new THREE.CylinderGeometry(0.04, 0.04, 0.02, 14).rotateZ(PI / 2).translate(s * 0.29, 2.25 + i * 0.12, -0.03));
    pon(g, fusionar(clav), cromoM());
    const cuerdas = [];
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.026; cuerdas.push(new THREE.CylinderGeometry(0.0035, 0.0035, 2.98, 5).translate(x * 1.3, 0.7, 0.24 - 0.17 * 0)); }
    pon(g, fusionar(cuerdas), cromoM(), 0, 0, 0);
    g.scale.setScalar(0.85);
    return { grupo: g, mover(t) { g.rotation.y = Math.sin(t * 0.7) * 0.9; g.rotation.z = 0.25; } };
  },

  robot(m1, m2, e) {
    const g = new THREE.Group(), pint = pintura(m1, e, 0.6, 0.3), part = pintura(m2, e, 0.4, 0.35), cromo = cromoM(), negro = plastico("#16171a", 0.4);
    const ojo = new THREE.MeshStandardMaterial({ color: col("#9fe8ff"), emissive: col("#4fd2ff"), emissiveIntensity: 1.2, roughness: 0.2 });
    pon(g, cajaR(0.9, 0.7, 0.7, 0.14, 3), pint, 0, 0.95, 0);
    pon(g, cajaR(0.7, 0.3, 0.03, 0.08, 2), negro, 0, 1.0, 0.345);
    [-0.2, 0.2].forEach((x) => pon(g, Geo().esf(0.08), ojo, x, 1.0, 0.36, { s: [1, 1, 0.5] }));
    pon(g, new THREE.CylinderGeometry(0.03, 0.03, 0.35, 12), cromo, 0, 1.45, 0);
    pon(g, Geo().esf(0.07), luz("#ff5a3c", 1.2), 0, 1.65, 0);
    [-1, 1].forEach((s) => pon(g, new THREE.CylinderGeometry(0.09, 0.09, 0.06, 20).rotateZ(PI / 2), cromo, s * 0.47, 0.95, 0));
    pon(g, new THREE.CylinderGeometry(0.12, 0.14, 0.14, 20), cromo, 0, 0.56, 0);
    pon(g, cajaR(1.1, 1.0, 0.7, 0.16, 3), pint, 0, 0.0, 0);
    pon(g, cajaR(0.6, 0.3, 0.05, 0.05, 2), part, 0, 0.1, 0.35);
    [-0.18, 0, 0.18].forEach((x, i) => pon(g, Geo().esf(0.03), luz(["#2fd36b", "#ffd166", "#ff5a3c"][i], 1.2), x, 0.1, 0.38));
    [-0.3, 0.3].forEach((x) => { pon(g, cajaR(0.3, 0.6, 0.35, 0.08, 2), part, x, -0.8, 0); pon(g, cajaR(0.34, 0.08, 0.42, 0.03, 1), negro, x, -1.13, 0.03); pon(g, Geo().esf(0.11), cromo, x, -0.48, 0); });
    const brazos = [-1, 1].map((s) => {
      const b = piv(g, s * 0.7, 0.05, 0);
      pon(b, cuerpoE([[-0.4, 0.1, 0.1], [0.4, 0.1, 0.1]], { seg: 24 }), part);
      pon(b, Geo().esf(0.13), cromo, 0, 0.4, 0);
      pon(b, Geo().esf(0.11), negro, 0, -0.48, 0, { s: [1, 0.8, 1] });
      return b;
    });
    return { grupo: g, mover(t) { g.rotation.y = Math.sin(t * 0.6) * 0.7; brazos.forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * (0.2 + Math.sin(t * 3 + i) * 0.4); }); } };
  },

  flor(m1, m2, e) {
    const g = new THREE.Group(), verde = new THREE.MeshPhysicalMaterial({ color: col("#2f7a38"), roughness: 0.45, sheen: 0.4, sheenColor: col("#9fd08a"), clearcoat: 0.3 });
    const centroM = m2.color.getHexString() === col(P.acento).getHexString() ? mat("#e9b318") : m2;
    pon(g, tuboV([[0, -1.2, 0], [0.04, -0.5, 0.02], [-0.02, 0.1, 0], [0, 0.6, 0]], (u) => 0.05 - 0.015 * u, 32, 10), verde);
    // pétalos cóncavos alrededor del centro, que se abren hacia arriba
    const petalo = fisico(m1, { roughness: 0.5, sheen: 1, sheenRoughness: 0.4, sheenColor: m1.color.clone().lerp(new THREE.Color(1, 1, 1), 0.5), side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, q = piv(g, 0, 0.66, 0);
      q.rotation.y = -a;
      q.rotation.z = 0.32 + (i % 2) * 0.12;
      pon(q, placa([[-0.02, 0.0], [-0.17, 0.2], [-0.15, 0.48], [0, 0.58], [0.15, 0.48], [0.17, 0.2], [0.02, 0.0]], 0.02, 1, 0.07), petalo, 0, i % 2 * 0.012, 0);
    }
    pon(g, lanudo(new THREE.SphereGeometry(0.17, 28, 20), 0.03, 40, 3), esmalte(centroM, e, 0.6), 0, 0.69, 0, { s: [1, 0.6, 1] });
    [[0.2, -0.4, 1], [-0.18, -0.75, -1]].forEach(([x, y, s]) => pon(g, placa([[0, 0.0], [0.08, -0.06], [0.1, -0.22], [0, -0.32], [-0.1, -0.22], [-0.08, -0.06]], 0.015, 1, 0.03).rotateZ(s * 0.5).rotateY(s > 0 ? 0 : PI), verde, x, y, 0));
    return { grupo: g, mover(t) { g.rotation.y = t * 0.5; g.rotation.z = Math.sin(t * 1.3) * 0.05; } };
  },

  edificio(m1, m2, e) {
    const g = new THREE.Group();
    const c = document.createElement("canvas");
    c.width = 128; c.height = 512;
    const x = c.getContext("2d"), R = rng(13);
    x.fillStyle = "#" + m1.color.getHexString();
    x.fillRect(0, 0, 128, 512);
    for (let f = 0; f < 16; f++) {
      x.fillStyle = "rgba(0,0,0,0.25)"; x.fillRect(0, 6 + f * 31, 128, 2);
      for (let k = 0; k < 4; k++) { x.fillStyle = (f * 7 + k * 3) % 5 ? "#3f5a78" : "#ffe1a0"; x.fillRect(10 + k * 29, 12 + f * 31, 20, 20); x.fillStyle = `rgba(255,255,255,${0.12 + R() * 0.15})`; x.fillRect(10 + k * 29, 12 + f * 31, 20, 7); }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    pon(g, cajaR(1.1, 3.2, 1.1, 0.03, 2), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, metalness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.1 }), 0, 0.4, 0);
    const losas = [];
    for (let i = 0; i < 4; i++) losas.push(cajaR(1.14, 0.03, 1.14, 0.01, 1).translate(0, -0.6 + i * 0.8, 0));
    pon(g, fusionar(losas), plastico("#d8d6d0", 0.6));
    pon(g, cajaR(1.2, 0.12, 1.2, 0.03, 2), pintura(m2, e, 0.2, 0.4), 0, 2.05, 0);
    pon(g, cajaR(0.4, 0.18, 0.3, 0.04, 1), plastico("#9a9a96", 0.6), -0.2, 2.2, 0.1);
    pon(g, new THREE.CylinderGeometry(0.02, 0.035, 0.6, 10), cromoM(), 0.3, 2.4, 0);
    pon(g, Geo().esf(0.035), luz("#ff3b3b", 1.5), 0.3, 2.72, 0);
    pon(g, cajaR(0.4, 0.35, 0.05, 0.02, 1), vidrioM(), 0, -1.02, 0.55);
    g.scale.setScalar(0.8);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.35; } };
  },

  foco(m1, m2, e) {
    const g = new THREE.Group();
    // ampolla de vidrio que brilla (mover anima su intensidad), filamento y rosca
    const ampolla = [];
    for (let i = 0; i <= 24; i++) { const a = -PI / 2 + 0.55 + (i / 24) * (PI - 0.55); ampolla.push([0.85 * Math.cos(a), 0.4 + 0.85 * Math.sin(a)]); }
    const bulbo = pon(g, torno([[0.36, -0.36], [0.4, -0.25], ...ampolla, [0, 1.25]], 64), new THREE.MeshPhysicalMaterial({ color: m1.color.clone(), emissive: m1.color.clone(), emissiveIntensity: 0.7, transparent: true, opacity: 0.88, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03 }));
    const fil = [];
    for (let i = 0; i <= 40; i++) { const u = i / 40; fil.push([-0.18 + 0.36 * u, 0.36 + 0.03 * Math.sin(u * PI * 12), 0.03 * Math.cos(u * PI * 12)]); }
    pon(g, tuboV(fil, 0.012, 120, 5), new THREE.MeshStandardMaterial({ color: col("#fff1c0"), emissive: col("#ffd27a"), emissiveIntensity: 2.2 }));
    pon(g, fusionar([tuboV([[-0.06, -0.3, 0], [-0.18, 0.36, 0]], 0.008, 4, 4), tuboV([[0.06, -0.3, 0], [0.18, 0.36, 0]], 0.008, 4, 4)]), cromoM());
    const rosca = metalM(m2, e, 0.9, 0.3), hel = [];
    for (let i = 0; i <= 90; i++) { const u = i / 90, a = u * 3 * TAU; hel.push([0.405 * Math.cos(a), -0.4 - 0.36 * u, 0.405 * Math.sin(a)]); }
    pon(g, new THREE.CylinderGeometry(0.4, 0.38, 0.4, 48), rosca, 0, -0.56, 0);
    pon(g, tuboV(hel, 0.03, 180, 8), rosca);
    pon(g, torno([[0.0, -0.94], [0.2, -0.94], [0.32, -0.86], [0.37, -0.78], [0, -0.78]], 32), plastico("#1a1a1c", 0.4));
    pon(g, Geo().esf(0.09), rosca, 0, -0.96, 0, { s: [1, 0.5, 1] });
    return { grupo: g, mover(t) { g.rotation.y = t * 0.5; bulbo.material.emissiveIntensity = 0.55 + 0.25 * (0.5 + 0.5 * Math.sin(t * 3)); } };
  },

  silla(m1, m2, e) {
    const g = new THREE.Group(), madera = materialTextura("madera", { color: m1.color, repeat: [0.8, 0.8], relieve: 0.8 });
    madera.roughness = 0.55;
    pon(g, deformar(cajaR(1.2, 0.1, 1.2, 0.04, 3), (v) => { if (v.y > 0) v.y -= 0.025 * (1 - (v.x / 0.6) ** 2) * (1 - (v.z / 0.6) ** 2); }), madera, 0, -0.2, 0);
    [[0.5, 0.5], [0.5, -0.5]].forEach(([x, z]) => pon(g, new THREE.CylinderGeometry(0.045, 0.035, 0.95, 16), madera, x, -0.72, z));
    [[-0.5, 0.5], [-0.5, -0.5]].forEach(([x, z]) => pon(g, new THREE.CylinderGeometry(0.045, 0.035, 2.25, 16), madera, x - 0.03, -0.07, z, { rz: 0.03 }));
    // respaldo: travesaño curvo y tablillas
    pon(g, deformar(cajaR(0.12, 0.2, 1.06, 0.04, 2), (v) => { v.x -= 0.06 * (v.z / 0.53) ** 2; }), madera, -0.52, 0.95, 0);
    pon(g, fusionar([-0.25, 0, 0.25].map((z) => cajaR(0.06, 0.95, 0.12, 0.02, 1).translate(0, 0, z))), madera, -0.51, 0.35, 0);
    pon(g, fusionar([cajaR(1.0, 0.05, 0.05, 0.02, 1).translate(0, 0, 0.5), cajaR(1.0, 0.05, 0.05, 0.02, 1).translate(0, 0, -0.5), cajaR(0.05, 0.05, 1.0, 0.02, 1).translate(0.5, 0, 0), cajaR(0.05, 0.05, 1.0, 0.02, 1).translate(-0.5, 0, 0)]), madera, 0, -0.9, 0);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.5 + 0.7; } };
  },

  reloj(m1, m2, e) {
    const g = new THREE.Group(), negro = plastico("#1c1c1e", 0.4);
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const x = c.getContext("2d");
    x.fillStyle = "#" + m1.color.getHexString(); x.fillRect(0, 0, 512, 512);
    x.translate(256, 256); x.fillStyle = "#1c1c1e";
    for (let i = 0; i < 60; i++) { x.save(); x.rotate((i / 60) * TAU); i % 5 ? x.fillRect(-2, -228, 4, 16) : x.fillRect(-7, -232, 14, 46); x.restore(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    pon(g, cuerpoE([[-0.11, 1.1, 1.1], [0.1, 1.1, 1.1]], { seg: 72, kTapa0: 0.4, kTapaN: 0.004 }).rotateX(PI / 2), esmalte(m1, e, 0.4));
    pon(g, new THREE.CircleGeometry(1.0, 72), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), 0, 0, 0.112);
    pon(g, new THREE.TorusGeometry(1.08, 0.09, 20, 96), metalM(m2, e, 0.85, 0.22));
    pon(g, new THREE.SphereGeometry(1.4, 48, 12, 0, TAU, 0, 0.75).rotateX(PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.12, clearcoat: 1, depthWrite: false }), 0, 0, -1.12);
    const aguja = (largo, ancho) => { const p = new THREE.Group(); pon(p, placa([[0, -ancho], [largo * 0.85, -ancho * 0.7], [largo, 0], [largo * 0.85, ancho * 0.7], [0, ancho], [-0.12, ancho * 0.8], [-0.12, -ancho * 0.8]], 0.02, 1).rotateX(-PI / 2), negro); p.position.z = 0.13; return p; };
    const hora = aguja(0.55, 0.045), minuto = aguja(0.85, 0.03);
    g.add(hora, minuto);
    pon(g, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 20).rotateX(PI / 2), cromoM(), 0, 0, 0.15);
    g.position.y = 0.2;
    return { grupo: g, mover(t) { minuto.rotation.z = -t * 1.2; hora.rotation.z = -t * 0.1; g.rotation.y = Math.sin(t * 0.5) * 0.6; } };
  },

  corazon(m1, m2, e) {
    const s = new THREE.Shape();
    s.moveTo(0, -1); s.bezierCurveTo(-1.6, 0.1, -0.9, 1.3, 0, 0.55); s.bezierCurveTo(0.9, 1.3, 1.6, 0.1, 0, -1);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.14, bevelSegments: 10, curveSegments: 48 });
    const m = malla(normalesSuaves(geo), esmalte(m1, e, 0.2), 0, 0.1, -0.2);
    const g = new THREE.Group();
    g.add(m);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.8; g.scale.setScalar(1 + 0.06 * Math.max(0, Math.sin(t * 5))); } };
  },

  estrella(m1, m2, e) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.5 : 1.2, a = (i / 10) * Math.PI * 2 + Math.PI / 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.Group();
    g.add(malla(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 6 }), fisico(m1, { clearcoat: 0.8, clearcoatRoughness: 0.12 }), 0, 0.1, -0.15));
    return { grupo: g, mover(t) { g.rotation.y = t * 0.9; g.position.y = Math.sin(t * 1.4) * 0.1; } };
  },

  regalo(m1, m2, e) {
    const g = new THREE.Group(), papel = fisico(m1, { roughness: 0.45, sheen: 0.4, sheenColor: m1.color.clone().lerp(new THREE.Color(1, 1, 1), 0.5), clearcoat: 0.3, clearcoatRoughness: 0.3 });
    const cinta = fisico(m2, { roughness: 0.3, sheen: 1, sheenRoughness: 0.25, sheenColor: m2.color.clone().lerp(new THREE.Color(1, 1, 1), 0.6), clearcoat: 0.4 });
    pon(g, cajaR(1.5, 1.3, 1.5, 0.03, 2), papel, 0, -0.5, 0);
    pon(g, cajaR(1.6, 0.26, 1.6, 0.03, 2), papel, 0, 0.26, 0);
    pon(g, fusionar([cajaR(0.24, 1.63, 1.63, 0.02, 1), cajaR(1.63, 1.63, 0.24, 0.02, 1)]), cinta, 0, -0.37, 0);
    // moño: dos lazos aplanados, nudo y dos colas
    [-1, 1].forEach((s) => {
      const lazo = [];
      for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU; lazo.push([s * (0.28 + 0.27 * Math.cos(a)), 0.46 + 0.17 * Math.sin(a) + 0.08 * (1 + Math.cos(a)), 0]); }
      pon(g, deformar(tuboV(lazo, 0.06, 64, 12, true), (v) => { v.z *= 0.35; }), cinta, 0, 0, 0, { ry: s * 0.25 });
      pon(g, placa([[0, 0], [0.4, -0.08], [0.48, 0.02], [0.4, 0.08], [0, 0.1]].map(([z, x]) => [z, x]), 0.02, 1), cinta, 0, 0.405, 0, { ry: s > 0 ? 0.6 : PI + 0.6 });
    });
    pon(g, cuerpoE([[0.38, 0.1, 0.12], [0.52, 0.1, 0.12]], { seg: 20 }), cinta);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.6; } };
  },

  helado(m1, m2, e) {
    const g = new THREE.Group();
    // cono de barquillo con rejilla en relieve
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#d9a35b"; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = "#a8722f"; x.lineWidth = 9;
    for (let i = -256; i < 512; i += 42) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke(); x.beginPath(); x.moveTo(i, 256); x.lineTo(i + 256, 0); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 2);
    const cono = new THREE.ConeGeometry(0.55, 1.6, 48, 8, true);
    pon(g, cono, new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2, roughness: 0.8, side: THREE.DoubleSide }), 0, -0.45, 0, { rx: PI });
    pon(g, new THREE.TorusGeometry(0.55, 0.05, 10, 48), new THREE.MeshStandardMaterial({ color: col("#c58c45"), roughness: 0.8 }), 0, 0.35, 0, { rx: PI / 2 });
    // bolas cremosas con grumos y una gota que cae; cereza brillante con su palito
    const bola = (m, r, y, s) => pon(g, lanudo(deformar(new THREE.SphereGeometry(r, 40, 30), (v) => { if (v.y < -r * 0.4) v.y = -r * 0.4 - (v.y + r * 0.4) * 0.3 + 0.04 * r * Math.sin(Math.atan2(v.z, v.x) * 9) * (-v.y / r); }), r * 0.06, 6 / r, s), fisico(m, { roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.4, sheen: 0.4 }), 0, y, 0);
    bola(m1, 0.6, 0.55, 3);
    bola(m2, 0.5, 1.1, 4);
    pon(g, new THREE.SphereGeometry(0.12, 24, 18), new THREE.MeshPhysicalMaterial({ color: col("#c41e2a"), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }), 0, 1.66, 0);
    pon(g, tuboV([[0, 1.74, 0], [0.05, 1.86, 0], [0.12, 1.94, 0]], 0.012, 10, 5), plastico("#5a7a2a", 0.5));
    return { grupo: g, mover(t) { g.rotation.y = t * 0.6; } };
  },

  hamburguesa(m1, m2, e) {
    const g = new THREE.Group(), pan = fisico(m1, { roughness: 0.55, sheen: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.5, vertexColors: true });
    const tostado = (geo, y0, y1) => manchar(geo, 0.06, 5, 4, (x, y) => 1.15 - 0.4 * paso01((y - y0) / (y1 - y0)));
    pon(g, tostado(torno([[0, -1.03], [0.9, -1.03], [0.99, -0.98], [1.0, -0.85], [0.97, -0.7], [0, -0.7]], 64), -1.03, -0.7), pan);
    pon(g, lanudo(cuerpoE([[-0.66, 1.02, 1.02], [-0.4, 1.06, 1.06]], { seg: 64, sub: 2, kTapa: 0.25 }), 0.02, 14, 3), new THREE.MeshPhysicalMaterial({ color: col("#5a3220"), roughness: 0.7, clearcoat: 0.2 }));
    pon(g, deformar(cajaR(1.6, 0.04, 1.6, 0.01, 6), (v) => { const r = Math.max(Math.abs(v.x), Math.abs(v.z)); v.y -= 0.18 * paso01((r - 0.85) / 0.25); }), new THREE.MeshPhysicalMaterial({ color: col("#f5c518"), roughness: 0.35, clearcoat: 0.5 }), 0, -0.36, 0, { ry: 0.4 });
    pon(g, deformar(new THREE.CylinderGeometry(1.14, 1.14, 0.05, 96, 1), (v) => { const a = Math.atan2(v.z, v.x), r = Math.hypot(v.x, v.z); if (r > 0.9) { v.y += 0.06 * Math.sin(a * 14) * (r - 0.9) * 4; const k = 1 + 0.04 * Math.sin(a * 9); v.x *= k; v.z *= k; } }), new THREE.MeshPhysicalMaterial({ color: col("#4caf50"), roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide }), 0, -0.25, 0);
    pon(g, cuerpoE([[-0.07, 0.96, 0.96], [0.07, 0.96, 0.96]], { seg: 64, kTapa: 0.3 }), new THREE.MeshPhysicalMaterial({ color: col("#d62828"), roughness: 0.25, clearcoat: 0.8 }), 0, -0.12, 0);
    const copa = tostado(torno(Array.from({ length: 22 }, (_, i) => { const a = (i / 21) * (PI / 2); return [Math.cos(a) * 1.0, Math.sin(a) * 0.62]; }).concat([[0, 0.62]]), 64), 0, 0.62);
    pon(g, copa, pan, 0, 0.0, 0);
    pon(g, new THREE.CylinderGeometry(1.0, 1.0, 0.05, 64), pan, 0, 0.0, 0);
    const R = rng(29), sesamo = [];
    for (let i = 0; i < 44; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.82, h = 0.62 * Math.sqrt(Math.max(0, 1 - r * r)); sesamo.push(new THREE.SphereGeometry(0.03, 8, 6).scale(1.5, 0.6, 0.9).rotateY(R() * PI).translate(Math.cos(a) * r, h + 0.005, Math.sin(a) * r)); }
    pon(g, fusionar(sesamo), plastico("#f6ecd0", 0.5));
    return { grupo: g, mover(t) { g.rotation.y = t * 0.5; } };
  },

  libro(m1, m2, e) {
    const g = new THREE.Group(), tapa = fisico(m1, { roughness: 0.6, sheen: 0.6, sheenColor: m1.color.clone().lerp(new THREE.Color(1, 1, 1), 0.4), clearcoat: 0.15 });
    const c = document.createElement("canvas");
    c.width = 64; c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#f6f1e3"; x.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 64; i += 2) { x.fillStyle = `rgba(150,140,120,${0.15 + 0.1 * Math.sin(i)})`; x.fillRect(i, 0, 1, 256); }
    const hojas = new THREE.CanvasTexture(c);
    hojas.colorSpace = THREE.SRGBColorSpace;
    pon(g, cajaR(1.5, 2.0, 0.07, 0.03, 2), tapa, 0, 0.1, 0.185);
    pon(g, cajaR(1.5, 2.0, 0.07, 0.03, 2), tapa, 0, 0.1, -0.185);
    pon(g, cajaR(1.42, 1.92, 0.3, 0.01, 1), new THREE.MeshStandardMaterial({ map: hojas, roughness: 0.9 }), 0.03, 0.1, 0);
    pon(g, new THREE.CylinderGeometry(0.22, 0.22, 2.0, 32, 1, false, PI, PI), tapa, -0.72, 0.1, 0, { s: [0.45, 1, 1] });
    pon(g, fusionar([cajaR(0.02, 0.06, 0.45, 0.01, 1).translate(0, 0.7, 0), cajaR(0.02, 0.06, 0.45, 0.01, 1).translate(0, -0.5, 0)]), metalM(m2, e, 0.9, 0.2), -0.82, 0.1, 0);
    return { grupo: g, mover(t) { g.rotation.y = Math.sin(t * 0.6) * 1.1 + 0.4; } };
  },

  lata(m1, m2, e) {
    const g = new THREE.Group(), alu = new THREE.MeshStandardMaterial({ color: col("#c9ccd4"), metalness: 1, roughness: 0.22 });
    const cuerpo = pon(g, new THREE.CylinderGeometry(0.62, 0.62, 1.84, 72, 1, true), new THREE.MeshPhysicalMaterial({ map: etiqueta(e.datos.marca || plan.titulo_corto || "", 1024, 256, "#" + m1.color.getHexString(), P.claro), metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }), 0, -0.1, 0);
    pon(g, torno([[0.62, 0.81], [0.6, 0.9], [0.53, 0.98], [0.54, 1.01], [0.52, 1.02], [0.47, 0.98], [0.0, 0.97]], 72), alu);
    pon(g, torno([[0.0, -1.14], [0.3, -1.12], [0.46, -1.17], [0.52, -1.2], [0.56, -1.15], [0.62, -1.01]], 72), alu);
    pon(g, deformar(cajaR(0.3, 0.015, 0.16, 0.06, 2), (v) => { if (Math.abs(v.x) < 0.05 && Math.abs(v.z) < 0.04) v.y -= 0.01; }), alu, 0.12, 0.985, 0);
    pon(g, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 12), alu, 0.02, 0.985, 0);
    return { grupo: g, mover(t) { g.rotation.y = t * 0.8; } };
  },
};

// Esferas rápidas para piezas chicas (luces, ojos, articulaciones).
function Geo() { return { esf: (r) => new THREE.SphereGeometry(r, 20, 14) }; }

// Cada modelo sale con sombras: todas proyectan; reciben las superficies opacas.
export const MODELOS = Object.fromEntries(Object.entries(FABRICAS).map(([id, f]) => [id, (m1, m2, e) => { const r = f(m1, m2, e || {}); sombras(r.grupo); return r; }]));
export const COLOR_MODELO = { avion: "#f2f2f2", auto: P.acento, barco: "#f4f4ef", cohete: "#f2f2f2", dron: "#2b2d31", arbol: "#2e8b57", taza: P.claro, celular: "#1c1c1e",
  laptop: "#b8bcc4", pelota: "#f4f4ef", trofeo: "#d4a017", guitarra: "#b5651d", robot: "#c0c4cc", flor: P.acento, edificio: "#8fa3b8", foco: "#ffe9a8",
  silla: "#a0693a", reloj: "#f4f4ef", corazon: "#e63946", estrella: "#f5c518", regalo: P.acento, helado: "#f7a1c4", hamburguesa: "#d9a35b", libro: P.acento2, lata: P.acento };
export const METAL_MODELO = { trofeo: { metalness: 0.75, roughness: 0.25 }, estrella: { metalness: 0.6, roughness: 0.3 }, reloj: { metalness: 0.1 }, auto: { metalness: 0.45, roughness: 0.3 } };
