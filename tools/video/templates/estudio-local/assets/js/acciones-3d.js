/* Escenas animadas de Backlot Local: actor × acción × lugar × momento × cámara.
 *   export armarEscena(e): el visual «escena» (datos.escena = {actor, accion, lugar, momento, camara, color, color2, velocidad}).
 *   export MOVIMIENTOS: rodar, volar, navegar, despegar (el visual «objeto» con aspecto.accion).
 * Cuatro tablas que se componen: LUGARES (suelo, agua, vía, decorado, cielo), MOMENTOS (luz, cielo,
 * niebla, partículas), ACCIONES (posición del actor y avance del mundo) y CAMARAS (encuadre).
 * Todo sale de t: sin Date, sin performance.now(), sin Math.random, sin descargas.
 * El mundo que pasa envuelve cada pieza en un tramo de LARGO_MUNDO con un módulo, así
 * cualquier cuadro se puede pedir en cualquier orden.
 * Luz y aire (MOMENTOS): cielo físico (Preetham) o degradado, sol con sombras suaves encuadradas
 * alrededor del actor, entorno PMREM del propio cielo (una vez por escena), hemisferio, niebla
 * exponencial del color del horizonte y el postproceso de cada momento (escena.userData.post).
 */
import { THREE, plan, P, canvas, renderer, vertical, camara, col, mat, asp, matPrincipal, matParte, luces, piso, etiqueta, rng, malla, CIELO, LARGO, envolver, textura, cielo, pasar, arbolito, nube,
  CALIDAD, sombraSuave, encuadrarSombra, prepararSombras, cieloEscena, entornoEstudio } from "./nucleo-3d.js";
import { MODELOS, COLOR_MODELO, METAL_MODELO } from "./modelos-3d.js";
import { ACTORES, PERFIL as PERFIL_ACTOR, recorrido as recorridoActor } from "./actores-3d.js";
import * as TEXTURAS_3D from "./texturas-3d.js";
import { arbol, materialesArbol, roca, mata, materialMata, relieve, materialRelieve, espuma, bordeSendero, alturaRelieve, sembrar, arbustoLejano } from "./paisaje-3d.js";
import { crearAgua, crearEstela } from "./agua-3d.js";
import { crearBebe } from "./animales-3d.js";
import { crearCascadas, crearDestello, crearResplandor } from "./sol-3d.js";
import { conductorDe, inicioTramo, BASE_CAMARA } from "./camara-3d.js";
import { MIOS as MIOS_PIEZAS, piezasDelGrafo, crearObjeto, huesosDe, sujetador, encender, nombra, tamCamara, centroDe, oscuroDe } from "./piezas-escena-3d.js";
import { ponerSobre, crearPieza, infoPieza } from "./piezas/index.js";

// Tiempos de las acciones que empiezan o terminan (los mismos que usa animar de actores-3d.js).
const PERFIL = { llegar: 3, estacionar: 3.5, irse: 1.5, salto: 1.1, aterrizar: 2.6, despegar: 1.4, ...(PERFIL_ACTOR || {}) };

// ── Utilidades del motor ──────────────────────────────────────────────────
const LM = 96;                                   // tramo en el que envuelve el mundo que pasa
// Suelo, agua, pistas y veredas miden ANCHO a lo largo de x y llegan hasta ±ZF en z: desde una cámara alta o lejana
// (hasta ~80 m del actor y ~40 m de alto) nunca se ve dónde terminan; a esa distancia ya son niebla.
const ANCHO = 640, ZF = 320;
const envolverL = (x, L = LM) => ((((x + L / 2) % L) + L) % L) - L / 2;
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (u) => { u = lim(u); return u * u * (3 - 2 * u); };
const mezcla = (a, b, u) => a + (b - a) * u;
const fr = (x) => x - Math.floor(x);
const Y0 = -1.2;                                 // pies del actor y suelo de referencia

// Textura de suelo con motas deterministas (pasto, arena, nieve, adoquín…).
function texMotas(base, motas, semilla, rx, ry, n = 900, tam = 5) {
  const azar = rng(semilla);
  return textura(256, 256, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      x.globalAlpha = 0.18 + azar() * 0.35;
      x.fillStyle = motas[i % motas.length];
      const s = 1.5 + azar() * tam;
      x.fillRect(azar() * w, azar() * h, s, s * (0.4 + azar() * 0.6));
    }
    x.globalAlpha = 1;
  }, rx, ry);
}

// Mancha de sombra de contacto (degradado radial negro → transparente) bajo el actor.
let _manchita = null;
function texManchita() {
  if (_manchita) return _manchita;
  _manchita = textura(64, 64, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.5, "rgba(0,0,0,0.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
  _manchita.wrapS = _manchita.wrapT = THREE.ClampToEdgeWrapping;
  return _manchita;
}

// ── Materiales de suelo de texturas-3d.js (los hace otro agente) ──────────
// ÚNICO punto de enganche: material(tipo, { repeat, color }) de texturas-3d.js da suelos, pistas, veredas,
// plaza, cancha, arena y agua con mapas de color, normal y rugosidad/oclusión. Si falla o no conoce el
// tipo, cada llamada usa su material de siempre (respaldo). TEXTURAS = null apaga todo el enganche.
const TEXTURAS = TEXTURAS_3D && typeof TEXTURAS_3D.material === "function" ? TEXTURAS_3D : null;
const MAPAS = ["map", "normalMap", "roughnessMap", "aoMap", "bumpMap", "metalnessMap", "clearcoatNormalMap", "alphaMap"];
// Suelos con manchas grandes de tono (macro): la baldosa de 4 m no se nota como papel tapiz a 20–40 m.
const MACRO_SUELO = new Set(["pasto", "tierra", "arena", "duna", "nieve"]);
function materialSuelo(C, tipo, respaldo, o = {}) {
  if (TEXTURAS && (!TEXTURAS.TIPOS || TEXTURAS.TIPOS.includes(tipo))) {
    try {
      const m = TEXTURAS.material(tipo, { repeat: o.repetir, color: o.color, macro: MACRO_SUELO.has(tipo) ? { escala: o.macro || 7 } : null });
      if (m && m.isMaterial) {
        // Los mapas corren con el avance como las texturas de siempre: x = avance/baldosa (+ corriente del agua).
        const vistas = new Set();
        MAPAS.forEach((k) => {
          const tex = m[k];
          if (!tex || vistas.has(tex)) return;
          vistas.add(tex);
          if (o.baldosa) corre(C, tex, o.baldosa, 1, (o.flujo || 0) * (k === "clearcoatNormalMap" ? -0.6 : 1));
        });
        // Olas: el vaivén en y lo pone t (en x ya corren con el avance y la corriente).
        if (m.userData.agua) C.mecen.push((t) => { if (m.normalMap) m.normalMap.offset.y = t * 0.013; if (m.clearcoatNormalMap) m.clearcoatNormalMap.offset.y = -t * 0.021; });
        // A 3–8 m de la cámara el relieve fuerte de pasto y tierra se lee como ruido: se suaviza.
        if (["pasto", "tierra", "arena", "duna"].includes(tipo)) { if (m.normalScale) m.normalScale.multiplyScalar(0.5); m.aoMapIntensity = 0.45; }
        if (tipo === "adoquin") { if (m.normalScale) m.normalScale.multiplyScalar(0.7); m.aoMapIntensity = 0.4; }
        // Agua: brillos del sol algo más anchos (si no, salen puntos sueltos que el bloom vuelve cuadritos).
        if (m.userData.agua) { m.roughness = Math.max(m.roughness, 0.17); m.clearcoatRoughness = Math.max(m.clearcoatRoughness || 0, 0.12); }
        m.userData.deTexturas = true;
        return m;
      }
    } catch (err) { console.error(`[escena] texturas-3d.js falló con «${tipo}»; uso el material de siempre`, err); }
  }
  const m = respaldo();
  if (m && o.baldosa && m.map) corre(C, m.map, o.baldosa, 1, o.flujo || 0);
  return m;
}
// Rayas pintadas (pista, cancha) sobre un suelo de texturas-3d.js: un plano transparente apenas encima.
function marcas(C, z, ancho, y, pintar, baldosa, ry = 1) {
  const tex = textura(512, 128, pintar, ANCHO / baldosa, ry);
  const m = plano(C, new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), z - ancho / 2, z + ancho / 2, y);
  corre(C, tex, baldosa);
  return m;
}

// Disco suave para copos, brillos y halos.
let _disco = null;
function texDisco() {
  if (_disco) return _disco;
  _disco = textura(64, 64, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(255,255,255,0.8)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
  _disco.wrapS = _disco.wrapT = THREE.ClampToEdgeWrapping;
  return _disco;
}

// Plano horizontal centrado en x = 0 entre z0 y z1; su textura corre con el avance.
function plano(C, material, z0, z1, y, ancho = ANCHO) {
  const m = malla(new THREE.PlaneGeometry(ancho, Math.abs(z1 - z0)), material, 0, y, (z0 + z1) / 2);
  m.rotation.x = -Math.PI / 2;
  m.userData.noProyecta = true;                 // un piso no le hace sombra a nadie: no entra al mapa de sombras
  C.escena.add(m);
  return m;
}
// Registra una textura que corre: cada `baldosa` unidades del mundo es una repetición.
function corre(C, tex, baldosa, capa = 1, flujo = 0) {
  C.texturas.push({ tex, baldosa, capa, flujo, x0: tex.offset.x });
}
const BALDOSA_TEX = { pasto: 4, tierra: 3, arena: 4, duna: 5, nieve: 5, concreto: 4 };   // metros por repetición de cada textura
function suelo(C, base, motas, z0, z1, y, semilla, baldosa = 6, opciones = {}) {
  const ancho = ANCHO, tipo = opciones.tipo || "pasto";
  if (!C.albedo) C.albedo = base;               // color del suelo para el reflejo de abajo del entorno
  const bt = TEXTURAS ? BALDOSA_TEX[tipo] || baldosa : baldosa, rep = [ancho / bt, Math.abs(z1 - z0) / bt];
  const material = materialSuelo(C, tipo,
    () => new THREE.MeshStandardMaterial({ map: texMotas(base, motas, semilla, rep[0], rep[1], opciones.n, opciones.tam), roughness: opciones.rugosidad ?? 1, metalness: 0 }),
    { repetir: rep, baldosa: bt, color: base });
  return plano(C, material, z0, z1, y, ancho);
}
// Franja (pista, sendero, vereda pintada) a lo largo de x, con textura que corre.
// tipo (asfalto, tierra, vereda…) la manda a texturas-3d.js; la pista de asfalto conserva sus rayas pintadas.
// borde = el sendero se deshace en el pasto con un borde irregular (alfa que corre con el suelo).
function franja(C, z, ancho, y, pintar, baldosa, rugosidad = 0.9, tipo = null, color = null, borde = false) {
  const respaldo = () => new THREE.MeshStandardMaterial({ map: textura(256, 256, pintar, ANCHO / baldosa, 1), roughness: rugosidad });
  const material = tipo ? materialSuelo(C, tipo, respaldo, { repetir: [ANCHO / baldosa, 1], baldosa, color, macro: 4 }) : respaldo();
  if (!tipo) corre(C, material.map, baldosa);
  if (borde) {
    // Más ancho que el carril (los bordes se deshacen), un pelo más arriba que el pasto.
    const extra = Math.min(0.9, ancho * 0.3), a = bordeSendero().clone();
    a.repeat.set(ANCHO / (baldosa * 2), 1);
    a.needsUpdate = true;
    material.alphaMap = a;
    material.transparent = true;
    corre(C, a, baldosa * 2);
    // el mapa de color repite una vez a lo ancho: con el carril más ancho, igual
    return plano(C, material, z - ancho / 2 - extra / 2, z + ancho / 2 + extra / 2, y);
  }
  return plano(C, material, z - ancho / 2, z + ancho / 2, y);
}
const sendero = (C, z, ancho, color, tipo = "tierra", baldosa = 3, y = C.Y + 0.006) => franja(C, z, ancho, y, pintaTrocha(color, "#5e4c3a"), baldosa, 0.95, tipo, color, true);

// ¿La pieza tapa al actor? Está cerca de la línea cámara → foco y su punta pasa por encima de ella.
// C.vista la pone mover() en cada cuadro antes de mover el mundo (la cenital no la usa).
function estorba(C, x, top, z, r) {
  const k = C.vista;
  if (!k) return false;
  const ex = x - k.cx, ez = z - k.cz;
  if (ex * ex + ez * ez < (r + 1.4) * (r + 1.4)) return true;
  const dx = k.fx - k.cx, dz = k.fz - k.cz, L2 = dx * dx + dz * dz;
  if (L2 < 1) return false;
  const u = (ex * dx + ez * dz) / L2;
  if (u < 0 || u > k.umax) return false;
  const px = dx * u - ex, pz = dz * u - ez;
  return px * px + pz * pz < r * r && top > k.cy + (k.fy - k.cy) * u - 0.35;
}

// three ordena lo transparente por la profundidad del centro de la esfera envolvente de cada malla, y esa esfera la
// calcula UNA vez, en el primer cuadro que la dibuja. Si la geometría (o las instancias) cambian con t, el orden —y con
// él el redondeo de las mezclas aditivas— dependería de cuál fue ese primer cuadro. Toda malla que cambia de forma
// lleva por eso una esfera fija, puesta al crearla (o movida en cada cuadro con el mismo t).
const esferaFija = (x = 0, y = 0, z = 0, r = 1e4) => new THREE.Sphere(new THREE.Vector3(x, y, z), r);

// Muchas piezas iguales en un InstancedMesh que envuelve con el avance (árboles, postes, nubes…).
// items: [{x, y, z, s | sx sy sz, rx ry rz, color}]; capa 1 = al lado, 0.25 = al fondo; meca = se mece con el viento.
const _o = new THREE.Object3D();
function instancias(C, geo, material, items, capa = 1, meca = 0) {
  const m = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
  m.frustumCulled = false;
  m.boundingSphere = esferaFija();
  if (items.some((i) => i.color)) items.forEach((it, k) => m.setColorAt(k, col(it.color || "#ffffff")));
  const L = capa > 0 && capa < 0.6 ? LM * 1.6 : LM;
  const poner = (avance, t) => {
    const v = C.viento * meca;
    items.forEach((it, k) => {
      const x = capa ? envolverL(it.x - avance * capa, L) : it.x, sx = it.sx ?? it.s ?? 1, sy = it.sy ?? it.s ?? 1, sz = it.sz ?? it.s ?? 1;
      const fuera = capa >= 0.6 && estorba(C, x, it.top ?? it.y + sy * 0.5, it.z, it.r ?? Math.min(2.5, Math.max(sx, sz, 0.3)) + 0.3);
      // En el borde del tramo (donde la pieza sale por un lado y vuelve por el otro) crece desde cero: una cámara
      // que mira a lo largo del camino no ve aparecer cosas de golpe.
      const kb = capa ? suave((L / 2 - Math.abs(x)) / 7) : 1;
      _o.position.set(x, it.y, it.z);
      _o.rotation.set(it.rx || 0, it.ry || 0, (it.rz || 0) + (v ? v * Math.sin(t * 2.1 + it.x * 0.7 + it.z) : 0));
      if (fuera || kb < 1e-3) _o.scale.set(1e-4, 1e-4, 1e-4); else _o.scale.set(sx * kb, sy * kb, sz * kb);
      _o.updateMatrix();
      m.setMatrixAt(k, _o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  };
  if (!items.length) m.count = 0;
  if (capa > 0 && capa < 0.6) m.userData.noProyecta = true;   // capas del fondo: fuera de la caja de sombra
  poner(0, 0);
  C.escena.add(m);
  if (capa || meca) C.pasantes.push(poner);
  return m;
}
// Un objeto suelto que pasa (edificio, casa, fuente).
// oclu = {r, top}: si tapa al actor se esconde (palmeras, fuentes, casas).
function pasa(C, obj, x0, capa = 1, oclu = null) {
  C.escena.add(obj);
  const L = capa < 0.6 ? LM * 1.6 : LM;
  const escala = obj.scale.clone();
  C.pasantes.push((avance) => {
    obj.position.x = envolverL(x0 - avance * capa, L);
    const k = suave((L / 2 - Math.abs(obj.position.x)) / 7);            // crece desde cero en el borde del tramo
    obj.scale.copy(escala).multiplyScalar(Math.max(1e-4, k));
    obj.visible = k > 1e-3 && !(oclu && estorba(C, obj.position.x, oclu.top, obj.position.z, oclu.r));
  });
  obj.position.x = x0;
  if (oclu) C.tapan.push({ items: [{ x: x0, z: obj.position.z, top: oclu.top, r: oclu.r, obj }], capa, L });
  return obj;
}
// Material de lámpara: se enciende de noche (lo ajusta el momento).
function matLampara(C, hex = "#fff3c4", brillo = "#ffe08a") {
  const m = mat(hex, { emissive: col(brillo), emissiveIntensity: 0.25 });
  C.lamparas.push(m);
  return m;
}

// ── Clases de los actores (ESCENAS.md) ────────────────────────────────────
const CLASE = {
  persona: "persona", nino: "persona", robot: "persona",
  perro: "animal_tierra", gato: "animal_tierra", llama: "animal_tierra", caballo: "animal_tierra", vaca: "animal_tierra",
  pajaro: "animal_aire", condor: "animal_aire", mariposa: "animal_aire",
  pez: "animal_agua", delfin: "animal_agua", tortuga: "animal_agua",
  moto: "vehiculo_tierra", bicicleta: "vehiculo_tierra", mototaxi: "vehiculo_tierra", bus: "vehiculo_tierra", camion: "vehiculo_tierra", tren: "vehiculo_tierra", auto: "vehiculo_tierra",
  helicoptero: "vehiculo_aire", globo: "vehiculo_aire", avion: "vehiculo_aire", dron: "vehiculo_aire",
  canoa: "vehiculo_agua", barco: "vehiculo_agua", cohete: "vehiculo_espacio", pelota: "objeto",
  // cuentos infantiles e historias bíblicas (animales-3d.js); el bebé es persona (en brazos o en su cesta)
  oveja: "animal_tierra", burro: "animal_tierra", camello: "animal_tierra", leon: "animal_tierra", gallina: "animal_tierra", conejo: "animal_tierra",
  oso: "animal_tierra", zorro: "animal_tierra", rana: "animal_tierra", cabra: "animal_tierra", elefante: "animal_tierra", jirafa: "animal_tierra",
  paloma: "animal_aire", pato: "animal_aire", ballena: "animal_agua", bebe: "persona",
};
// Tamaño aproximado [alto, largo] para el actor provisional (y para encuadrar si el actor no lo dice).
const TAM = {
  persona: [1.75, 0.6], nino: [1.2, 0.45], robot: [2.85, 1.2], perro: [0.8, 1.1], gato: [0.55, 0.8], llama: [1.8, 1.4], caballo: [2.0, 2.2], vaca: [1.6, 2.2],
  pajaro: [0.4, 0.7], condor: [0.9, 1.8], mariposa: [0.3, 0.45], pez: [0.4, 1.0], delfin: [0.8, 2.2], tortuga: [0.45, 1.0],
  moto: [1.3, 2.0], bicicleta: [1.2, 1.8], mototaxi: [1.7, 2.6], bus: [3.0, 6.5], camion: [3.0, 6.0], tren: [3.0, 9.0], auto: [1.45, 2.7],
  helicoptero: [1.8, 4.0], globo: [4.2, 2.6], avion: [1.3, 3.7], dron: [0.5, 2.1], canoa: [0.6, 3.2], barco: [3.0, 2.9], cohete: [2.95, 1.1], pelota: [0.8, 0.8],
  oveja: [1.05, 1.1], burro: [1.6, 1.75], camello: [2.45, 2.5], leon: [1.5, 2.2], gallina: [0.55, 0.5], conejo: [0.45, 0.5], oso: [1.35, 1.9], zorro: [0.8, 1.1],
  rana: [0.3, 0.3], cabra: [1.0, 1.0], elefante: [3.2, 4.0], jirafa: [4.8, 2.8], paloma: [0.5, 0.7], pato: [0.5, 0.6], ballena: [1.8, 6.2], bebe: [0.45, 0.85],
};
const COLOR_ACTOR = { persona: "#d9472b", nino: "#2b6cd9", perro: "#b07a45", gato: "#8b8f96", llama: "#e9dcc6", caballo: "#7a4a2a", vaca: "#f2f0ea",
  pajaro: "#5b7db1", condor: "#2b2b2e", mariposa: "#f08a24", pez: "#f2a33a", delfin: "#7f98ad", tortuga: "#5f8a4a", moto: "#c0392b", bicicleta: "#2b6cd9",
  mototaxi: "#e0b000", bus: "#f2c14e", camion: "#d35400", tren: "#c0392b", helicoptero: "#e74c3c", globo: "#e84a5f", canoa: "#a0693a" };

// Ajuste de los modelos viejos (MODELOS) para que cumplan el contrato de actor:
// pies en y = -1.2, mirando a +x; y = corrimiento vertical, ry = giro para mirar a +x, s = escala.
const AJUSTE_MODELO = {
  auto: { y: 0.03 }, avion: { y: -0.92 }, barco: { y: 0.0 }, cohete: { y: 0 }, dron: { y: -1.27 },
  robot: { y: -0.1, ry: Math.PI / 2 }, pelota: { y: -0.8, s: 0.4 },
};

// ── Movimientos del visual «objeto» (comprobados; se conservan tal cual) ──
function escenaRodar(e, mod) {
  const a = asp(e), escena = new THREE.Scene(), Y = -1.2, piezas = [], azar = rng(21);
  const via = a.via || (a.entorno === "ciudad" ? "calle" : "carretera");
  cielo(escena, a);
  luces(escena, e);
  const sueloColor = a.suelo && a.entorno !== "ciudad" ? a.suelo : via === "calle" ? "#a3a7ad" : "#6e9b4e";
  const suelo = malla(new THREE.PlaneGeometry(LARGO * 2, 90), mat(sueloColor, { roughness: 1 }), 0, Y - 0.02, -20);
  suelo.rotation.x = -Math.PI / 2;
  const asfalto = textura(256, 256, (x, w, h) => {
    x.fillStyle = "#3b3e44"; x.fillRect(0, 0, w, h);
    x.fillStyle = "#f2efe4"; x.fillRect(0, h * 0.47, w * 0.5, h * 0.06);
    x.fillStyle = "#e7e3d6"; x.fillRect(0, h * 0.03, w, h * 0.03); x.fillRect(0, h * 0.94, w, h * 0.03);
  }, LARGO / 2, 1);
  const pista = malla(new THREE.PlaneGeometry(LARGO * 2, 4.2), new THREE.MeshStandardMaterial({ map: asfalto, roughness: 0.85 }), 0, Y, 0);
  pista.rotation.x = -Math.PI / 2;
  escena.add(suelo, pista);
  if (via === "calle") {
    // Veredas, faroles y una fila de edificios al fondo.
    [-2.9, 2.9].forEach((z) => escena.add(malla(new THREE.BoxGeometry(LARGO * 2, 0.16, 1.6), mat("#c9c6bf", { roughness: 0.9 }), 0, Y + 0.06, z)));
    const tonos = ["#8fa3b8", "#c7b299", "#a7b3a0", "#b98f7a", "#9aa5c4", "#d1c4a5"];
    for (let i = 0; i < 16; i++) {
      const alto = 2.5 + azar() * 6, ancho = 2 + azar() * 1.6;
      const ventanas = textura(64, 128, (x, w, h) => {
        x.fillStyle = tonos[i % tonos.length]; x.fillRect(0, 0, w, h);
        x.fillStyle = a.noche ? "#ffd98a" : "#2c3440";
        for (let fy = 8; fy < h - 8; fy += 18) for (let fx = 8; fx < w - 8; fx += 18) if (!a.noche || azar() > 0.35) x.fillRect(fx, fy, 9, 11);
      }, 1, Math.max(1, Math.round(alto / 3)));
      const ed = malla(new THREE.BoxGeometry(ancho, alto, 2), new THREE.MeshStandardMaterial({ map: ventanas, roughness: 0.8, emissive: a.noche ? col("#3a2c10") : col("#000000"), emissiveMap: a.noche ? ventanas : null }), 0, Y + alto / 2, -5.2 - azar() * 1.5);
      escena.add(ed);
      piezas.push({ obj: ed, x0: i * (LARGO / 16), capa: 1 });
    }
    for (let i = 0; i < 8; i++) {
      const farol = new THREE.Group();
      farol.add(malla(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 8), mat("#3a3d42"), 0, 1.3), malla(new THREE.SphereGeometry(0.16, 12, 8), mat("#fff3c4", { emissive: col("#ffe08a"), emissiveIntensity: a.noche ? 2 : 0.3 }), 0, 2.65));
      farol.position.set(0, Y, i % 2 ? -2.6 : 2.6);
      escena.add(farol);
      piezas.push({ obj: farol, x0: i * (LARGO / 8), capa: 1 });
    }
  } else {
    // Carretera: postes blancos al borde, árboles a los lados y cerros al fondo.
    for (let i = 0; i < 16; i++) {
      const poste = malla(new THREE.BoxGeometry(0.08, 0.5, 0.08), mat("#f4f4ef"), 0, Y + 0.25, i % 2 ? -2.4 : 2.4);
      escena.add(poste);
      piezas.push({ obj: poste, x0: i * (LARGO / 16), capa: 1 });
    }
    const verde = a.nieve ? "#e8eef5" : a.entorno === "desierto" ? "#7c9a52" : "#2f6b34";
    const n = a.entorno === "desierto" ? 6 : 26;
    for (let i = 0; i < n; i++) {
      const arbol = arbolito(1.2 + azar() * 1.6, verde);
      arbol.position.set(0, Y, -3.5 - azar() * 9);
      escena.add(arbol);
      piezas.push({ obj: arbol, x0: azar() * LARGO, capa: 1 });
    }
    for (let i = 0; i < 7; i++) {
      const h = 6 + azar() * 8;
      const cerro = malla(new THREE.ConeGeometry(h * 0.9, h, 7), mat(a.nieve ? "#dfe6ee" : a.entorno === "desierto" ? "#d9b27a" : "#5f7f4a", { flatShading: true }), 0, Y + h / 2 - 0.5, -26 - azar() * 6);
      escena.add(cerro);
      piezas.push({ obj: cerro, x0: i * (LARGO / 7), capa: 0.25 });
    }
  }
  mod.grupo.position.z = 1.05;
  escena.add(mod.raiz);
  if (a.noche) {
    const faro = new THREE.SpotLight(0xfff1c0, 30, 14, 0.45, 0.5);
    faro.position.set(1.4, -0.4, 1.05);
    faro.target.position.set(8, -1.2, 1.05);
    escena.add(faro, faro.target);
  }
  const vel = 9;
  return { escena, mover(t) {
    const avance = vel * t;
    asfalto.offset.x = avance / 4;
    pasar(piezas, avance);
    (mod.ruedas || []).forEach((r) => { r.rotation.z = -avance / 0.33; });
    mod.grupo.position.y = Math.sin(t * 13) * 0.012;
    mod.grupo.rotation.set(0, 0, Math.sin(t * 9) * 0.004);
    const lado = Math.sin(t * 0.22);
    camara.position.set(2.6 + lado * 1.6, 0.6, vertical ? 8.6 : 7.4);
    camara.lookAt(0.3, -0.55, 0.9);
  } };
}

function escenaVolar(e, mod, modelo) {
  const a = asp(e), escena = new THREE.Scene(), piezas = [], azar = rng(33);
  cielo(escena, a, 60);
  luces(escena, e);
  for (let i = 0; i < 22; i++) {
    const n = nube(azar);
    n.position.set(0, -4 + azar() * 9, -14 + azar() * 13);
    n.scale.setScalar(0.8 + azar() * 1.4);
    escena.add(n);
    piezas.push({ obj: n, x0: azar() * LARGO, capa: 0.6 + azar() * 0.6 });
  }
  if (a.suelo) {
    const campos = textura(256, 256, (x, w, h) => {
      const tonos = [a.suelo, "#86b25c", "#c9b26b", "#5d8a43"];
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = tonos[(i * 3 + j * 5) % 4]; x.fillRect(i * 32, j * 32, 32, 32); }
    }, 20, 6);
    const tierra = malla(new THREE.PlaneGeometry(LARGO * 3, 80), new THREE.MeshStandardMaterial({ map: campos, roughness: 1 }), 0, -16, -20);
    tierra.rotation.x = -Math.PI / 2;
    escena.add(tierra);
    piezas.push({ obj: { position: {} }, x0: 0, capa: 0, tierra: campos });
  }
  escena.add(mod.raiz);
  const vel = modelo === "dron" ? 5 : 12;
  return { escena, mover(t) {
    const avance = vel * t;
    pasar(piezas.filter((p) => !p.tierra), avance);
    piezas.filter((p) => p.tierra).forEach((p) => { p.tierra.offset.x = avance / 30; });
    mod.mover(t);
    mod.grupo.rotation.set(Math.sin(t * 0.7) * 0.16, 0, Math.sin(t * 0.9) * 0.05);
    mod.grupo.position.set(0, 0.3 + Math.sin(t * 1.1) * 0.25, 0);
    camara.position.set(3.4 + Math.sin(t * 0.25) * 1.2, 1.0, vertical ? 8.6 : 7.6);
    camara.lookAt(0.2, 0.1, 0);
  } };
}

function escenaNavegar(e, mod) {
  const a = asp(e), escena = new THREE.Scene(), piezas = [], azar = rng(44), Y = -1.05;
  cielo(escena, a);
  luces(escena, e);
  const olas = textura(256, 256, (x, w, h) => {
    x.fillStyle = a.noche ? "#12305a" : "#2f7fb8"; x.fillRect(0, 0, w, h);
    x.strokeStyle = a.noche ? "#3d6ea8" : "#8cc8ec"; x.lineWidth = 4;
    for (let i = 0; i < 12; i++) { const y = (i * 23) % h, x0 = (i * 71) % w; x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + 20, y - 8, x0 + 40, y); x.stroke(); }
  }, LARGO / 3, 12);
  const mar = malla(new THREE.PlaneGeometry(LARGO * 2, 90), new THREE.MeshStandardMaterial({ map: olas, roughness: 0.35, metalness: 0.1 }), 0, Y, -20);
  mar.rotation.x = -Math.PI / 2;
  escena.add(mar);
  for (let i = 0; i < 6; i++) {
    const boya = new THREE.Group();
    boya.add(malla(new THREE.CylinderGeometry(0.18, 0.22, 0.5, 12), mat(i % 2 ? "#e63946" : "#f4f4ef"), 0, 0.1), malla(new THREE.SphereGeometry(0.08, 8, 6), mat("#ffd166", { emissive: col("#ffb703"), emissiveIntensity: a.noche ? 2 : 0.2 }), 0, 0.42));
    boya.position.set(0, Y, i % 2 ? -3 : 3.2);
    escena.add(boya);
    piezas.push({ obj: boya, x0: i * (LARGO / 6), capa: 1 });
  }
  for (let i = 0; i < 5; i++) {
    const h = 2 + azar() * 4;
    const isla = malla(new THREE.ConeGeometry(h * 1.6, h, 8), mat("#4f7f45", { flatShading: true }), 0, Y + h / 2 - 0.6, -24 - azar() * 6);
    escena.add(isla);
    piezas.push({ obj: isla, x0: i * (LARGO / 5), capa: 0.25 });
  }
  const estela = malla(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }), -2.4, Y + 0.02, 0);
  estela.rotation.x = -Math.PI / 2;
  escena.add(estela, mod.raiz);
  return { escena, mover(t) {
    const avance = 5 * t;
    olas.offset.x = avance / 6;
    pasar(piezas, avance);
    mod.grupo.rotation.set(Math.sin(t * 1.4) * 0.07, 0, Math.sin(t * 1.1) * 0.05);
    mod.grupo.position.set(0, Math.sin(t * 1.3) * 0.08, 0);
    estela.material.opacity = 0.4 + 0.15 * Math.sin(t * 6);
    camara.position.set(3 + Math.sin(t * 0.2) * 1.2, 0.9, vertical ? 8.6 : 7.4);
    camara.lookAt(0, -0.4, 0);
  } };
}

function escenaDespegar(e, mod) {
  const a = asp(e), escena = new THREE.Scene(), azar = rng(55), Y = -1.2;
  const dia = col(CIELO.dia), espacio = col(CIELO.noche);
  escena.background = dia.clone();
  luces(escena, e);
  const base = new THREE.Group();
  const suelo = malla(new THREE.CircleGeometry(40, 48), mat(a.suelo || "#8a8f84", { roughness: 1 }), 0, Y - 0.6, 0);
  suelo.rotation.x = -Math.PI / 2;
  base.add(suelo, malla(new THREE.CylinderGeometry(1.4, 1.6, 0.6, 24), mat("#9aa0a6"), 0, Y - 0.3), malla(new THREE.BoxGeometry(0.5, 5, 0.5), mat("#c0392b", { metalness: 0.4 }), -1.6, Y + 1.9));
  escena.add(base);
  const nubes = new THREE.Group();
  for (let i = 0; i < 30; i++) { const n = nube(azar); n.position.set((azar() - 0.5) * 16, 12 + azar() * 60, -4 - azar() * 10); n.scale.setScalar(1 + azar() * 1.5); nubes.add(n); }
  escena.add(nubes);
  const estrellas = [];
  for (let i = 0; i < 500; i++) estrellas.push((azar() - 0.5) * 120, 90 + azar() * 160, -30 - azar() * 20);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(estrellas, 3));
  escena.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false })));
  const humo = [], gris = mat("#eceae4", { roughness: 1, transparent: true });
  for (let i = 0; i < 26; i++) { const b = malla(new THREE.SphereGeometry(0.5, 12, 8), gris.clone()); humo.push({ b, fase: azar() * 2.4, lado: (azar() - 0.5) * 2 }); escena.add(b); }
  escena.add(mod.raiz);
  const despega = 1.4;
  return { escena, mover(t) {
    const vuelo = Math.max(0, t - despega), altura = 0.9 * vuelo * vuelo;
    mod.mover(t);
    mod.grupo.rotation.set(0, t * 0.4, 0);
    mod.grupo.position.set(t < despega ? Math.sin(t * 60) * 0.015 : 0, altura, 0);
    for (const h of humo) {
      const edad = (t + h.fase) % 2.4;
      h.b.position.set(h.lado * (0.4 + edad * 1.6), Math.min(altura, 2) * 0.3 + Y - 0.2 + edad * 0.3, edad * 0.6);
      h.b.scale.setScalar(0.4 + edad * 1.4);
      h.b.material.opacity = Math.max(0, 0.8 - edad * 0.33) * (altura > 30 ? 0 : 1);
    }
    escena.background.copy(dia).lerp(espacio, Math.min(1, altura / 110));
    const sigue = altura * Math.min(1, vuelo / 4);
    camara.position.set(2.6, 0.6 + sigue * 0.9, vertical ? 9 : 7.8);
    camara.lookAt(0, 0.2 + sigue, 0);
  } };
}

export const MOVIMIENTOS = { rodar: escenaRodar, volar: escenaVolar, navegar: escenaNavegar, despegar: escenaDespegar };

// ── Actores ───────────────────────────────────────────────────────────────
// Actor provisional (cápsula + esferas) para los ids que actores-3d.js todavía no trae.
function provisional(id, clase, m1, m2) {
  const [alto, largo] = TAM[id] || [1.4, 1.4];
  const g = new THREE.Group(), cuerpo = new THREE.Group(), alas = [], manos = [];
  cuerpo.position.y = Y0;                        // pivote en los pies
  g.add(cuerpo);
  const esfera = (r, m, x, y, z) => malla(new THREE.SphereGeometry(r, 16, 12), m, x, y, z);
  if (clase === "persona") {
    const r = alto * 0.16;
    cuerpo.add(malla(new THREE.CapsuleGeometry(r, alto * 0.42, 6, 12), m1, 0, r + alto * 0.21), esfera(alto * 0.12, m2, 0, alto * 0.86, 0));
    [-1, 1].forEach((s) => { const mano = esfera(alto * 0.06, m2, 0, alto * 0.45, s * (r + 0.08)); manos.push(mano); cuerpo.add(mano); });
  } else if (id === "globo") {
    cuerpo.add(esfera(largo * 0.5, m1, 0, alto - largo * 0.5, 0), malla(new THREE.BoxGeometry(0.6, 0.45, 0.6), mat("#8a5a32"), 0, 0.22, 0));
  } else {
    const r = Math.min(alto * 0.32, largo * 0.3), cap = malla(new THREE.CapsuleGeometry(r, Math.max(0.05, largo - 2 * r), 6, 12), m1, 0, alto * 0.55, 0);
    cap.rotation.z = Math.PI / 2;
    cuerpo.add(cap, esfera(r * 0.75, m2, largo * 0.42, alto * 0.55 + r * 0.6, 0));
    if (clase === "animal_aire" || clase === "vehiculo_aire") {
      [-1, 1].forEach((s) => { const a = esfera(largo * 0.3, m2, 0, alto * 0.6, s * largo * 0.3); a.scale.set(0.6, 0.12, 1); alas.push(a); cuerpo.add(a); });
    } else if (clase !== "animal_agua" && clase !== "vehiculo_agua") {
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => cuerpo.add(esfera(alto * 0.14, mat("#2b2b2e"), sx * largo * 0.32, alto * 0.14, sz * r * 0.8)));
    }
  }
  return { grupo: g, alto, largo, clase, provisional: true, animar(accion, t) {
    const quieto = accion === "dormir";
    cuerpo.rotation.set(quieto && clase === "persona" ? -Math.PI / 2 : 0, 0, quieto ? 0 : Math.sin(t * 3) * 0.06);
    alas.forEach((a, i) => { a.rotation.x = (i ? 1 : -1) * Math.sin(t * 14) * 0.5; });
    manos.forEach((m, i) => { m.position.y = alto * (accion === "saludar" && i ? 0.95 + Math.sin(t * 9) * 0.05 : 0.45 + Math.sin(t * 4 + i * 3) * 0.04); });
  } };
}

// Modelo viejo (MODELOS) envuelto como actor: sólo se mueven sus partes internas.
function envolverModelo(id, m1, m2, eA) {
  const mod = MODELOS[id](m1, m2, eA), aj = AJUSTE_MODELO[id] || {};
  const grupo = new THREE.Group(), ajuste = new THREE.Group();
  ajuste.position.y = aj.y || 0;
  ajuste.rotation.y = aj.ry || 0;
  ajuste.scale.setScalar(aj.s || 1);
  ajuste.add(mod.grupo);
  grupo.add(ajuste);
  const p0 = mod.grupo.position.clone(), r0 = mod.grupo.rotation.clone();
  const [alto, largo] = TAM[id];
  const ancho = { auto: 1.3, avion: 3.4, barco: 1.0, cohete: 1.1, dron: 2.6, robot: 1.1, pelota: 0.8 }[id];
  return { grupo, ajuste, alto, largo, ancho, clase: CLASE[id], modelo: true, animar(accion, t, avance = 0) {
    if (id !== "auto" && id !== "pelota") mod.mover(t);
    mod.grupo.position.copy(p0);
    mod.grupo.rotation.copy(r0);
    if (mod.ruedas) mod.ruedas.forEach((r) => { r.rotation.z = -avance / 0.33; });
    if (id === "pelota") mod.grupo.rotation.set(0, 0, -avance / 0.4);
    if (id === "robot") mod.grupo.rotation.z = accion === "bailar" ? Math.sin(t * 5) * 0.12 : 0;
  } };
}

function crearActor(id, eA) {
  const clase = CLASE[id] || "objeto";
  const m1 = matPrincipal(eA, COLOR_MODELO[id] || COLOR_ACTOR[id] || P.acento, METAL_MODELO[id] || {});
  const m2 = matParte(eA, P.acento2 || P.acento, { roughness: 0.35 });
  if (ACTORES[id]) {
    try {
      const a = ACTORES[id](m1, m2, eA);
      if (a && a.grupo) {
        const [alto, largo] = TAM[id] || [1.4, 1.4];
        return { ...a, deActores: true, alto: a.alto || alto, largo: a.largo || largo, clase: a.clase || clase, animar: typeof a.animar === "function" ? a.animar.bind(a) : () => {} };
      }
    } catch (err) { console.error(`[escena] el actor «${id}» falló; uso uno provisional`, err); }
  }
  if (MODELOS[id] && AJUSTE_MODELO[id]) return envolverModelo(id, m1, m2, eA);
  return provisional(id, clase, m1, m2);
}

// Letras «z» que suben sobre quien duerme.
function zetas(C) {
  const tex = textura(64, 64, (x, w) => { x.clearRect(0, 0, w, w); x.fillStyle = "#ffffff"; x.font = `700 48px "JMD Archivo", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("z", w / 2, w / 2); });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const zs = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: col(P.tinta) })); C.escena.add(s); return s; });
  return (x, y, z, t) => zs.forEach((s, i) => {
    const f = fr(t * 0.35 + i / 3);
    s.position.set(x + 0.2 + f * 0.5, y + f * 1.2, z);
    s.scale.setScalar(0.25 + f * 0.35);
    s.material.opacity = Math.sin(f * Math.PI) * 0.9;
  });
}

// ── Piezas de decorado ────────────────────────────────────────────────────
const pintaRayas = (x, w, h) => {
  x.fillStyle = "#f2efe4"; x.fillRect(0, h * 0.47, w * 0.5, h * 0.06);
  x.fillStyle = "#e7e3d6"; x.fillRect(0, h * 0.03, w, h * 0.03); x.fillRect(0, h * 0.94, w, h * 0.03);
};
const pintaAsfalto = (x, w, h) => { x.fillStyle = "#3b3e44"; x.fillRect(0, 0, w, h); pintaRayas(x, w, h); };
// Pista de asfalto: textura de texturas-3d.js con las rayas encima, o la pintada de siempre.
function pista(C, z, ancho, y) {
  const m = franja(C, z, ancho, y, pintaAsfalto, 4, 0.85, "asfalto", "#4a4d52");
  if (m.material.userData.deTexturas) marcas(C, z, ancho, y + 0.004, (x, w, h) => { x.clearRect(0, 0, w, h); pintaRayas(x, w, h); }, 4);
  return m;
}
const pintaTrocha = (base, huella) => (x, w, h) => {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const azar = rng(91);
  for (let i = 0; i < 260; i++) { x.globalAlpha = 0.2 + azar() * 0.3; x.fillStyle = azar() > 0.5 ? huella : "#ffffff"; x.fillRect(azar() * w, azar() * h, 3 + azar() * 6, 2); }
  x.globalAlpha = 0.35; x.fillStyle = huella; x.fillRect(0, h * 0.25, w, h * 0.1); x.fillRect(0, h * 0.65, w, h * 0.1); x.globalAlpha = 1;
};
const pintaRieles = (x, w, h) => {
  x.clearRect(0, 0, w, h); x.fillStyle = "#7d6f60"; x.fillRect(0, 0, w, h);
  x.fillStyle = "#5a3d26"; for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 14, h * 0.08, 30, h * 0.84);
};

// Relieve (paisaje-3d.js): cordillera, cerros o dunas en una malla periódica que corre con su capa (paralaje).
// Color por altura y pendiente (pasto → roca → nieve) y la niebla del momento hace la perspectiva aérea.
function relieveCapa(C, o) {
  const capa = o.capa ?? 0.25, L = o.L || (capa < 0.6 ? LM * 1.6 : LM);
  const m = malla(relieve({ ...o, L, vueltas: o.vueltas || (capa ? (capa < 0.6 ? 4 : 5) : 3) }), materialRelieve(), 0, o.y ?? C.Y - 0.06, 0);
  m.frustumCulled = false;
  m.userData.noProyecta = true;
  C.escena.add(m);
  const R = { m, campo: m.geometry.userData.campo, capa, L, x0: 0, sembrado: false };
  if (capa) C.pasantes.push((av) => { m.position.x = envolverL(R.x0 - av * capa, L); });
  C.relieves.push(R);
  return m;
}
// Telón: una cordillera (o cerros, o dunas) atravesada al fondo, para las cámaras que no miran hacia -z: al frente y
// atrás del camino (persecución, frente) y del lado de la cámara lateral (una cámara que gira o sube los ve). Sin él,
// esas vistas son suelo hasta la niebla y nada más. Está lejos y no corre (capa 0); fuera de cuadro no se dibuja.
// lado: "+x" (al frente), "-x" (atrás) o "+z". C.telon lo declara cada lugar con los colores de sus propios cerros.
function telon(C, lado, centro) {
  const T = C.telon;
  if (!T) return null;
  const m = relieveCapa(C, { zA: -(T.cerca ?? 56), zB: -(T.lejos ?? 150), capa: 0, L: T.L || 96, dx: T.dx || 3, semilla: (T.semilla || 97) + (lado === "+x" ? 0 : lado === "-x" ? 3 : 6), alto: T.alto, estilo: T.estilo || "montana", picos: T.picos || 4,
    nieve: T.nieve || 0, roca: T.roca ?? 0.5, subida: T.subida ?? 0.35, nievePend: T.nievePend, colores: { ...VERDES_CERRO, ...(T.colores || {}) } });
  if (lado === "+z") { m.rotation.y = Math.PI; m.position.x = centro; }
  else { m.rotation.y = lado === "+x" ? -Math.PI / 2 : Math.PI / 2; m.position.z = centro; }
  m.frustumCulled = true;
  m.updateMatrixWorld();
  return m;
}
// Cerros o picos al fondo. estilo «cerro» (lomas), «montana» (crestas y picos) o «duna»; nieve = desde qué fracción de la altura.
const VERDES_CERRO = { pasto: "#5a6a3c", seco: "#7d7650", bosque: "#2c4026", roca: "#6e675e", rocaOscura: "#4c463f" };
function cerros(C, zA, zB, alto, semilla, o = {}) {
  return relieveCapa(C, { zA, zB, alto, semilla, capa: o.capa ?? 0.25, estilo: o.estilo || "cerro", picos: o.picos || 5, nieve: o.nieve || 0, roca: o.roca ?? 0.6,
    dx: o.dx || 2, subida: o.subida, y: o.y, colores: { ...VERDES_CERRO, ...(o.colores || {}) } });
}
// Bosque: árboles de paisaje-3d.js instanciados por variante (tres formas por especie). especie: frondoso (copa de masas
// con hojas), pino (pisos de ramas), palma, tropical (fuste alto con aletones y copa plana) o arbusto. hA..hB = alto en m.
// forma «bola» = frondoso (compatibilidad). Las instancias se tiñen apenas (tintes) para que no haya dos iguales.
const TINTES = {
  frondoso: ["#ffffff", "#f0f4e2", "#e4ecd8", "#fff4dc", "#dde8d6"], pino: ["#ffffff", "#e6eeea", "#f2f2e6"],
  tropical: ["#ffffff", "#e2eed8", "#f2f6e0", "#d8e8d6"], palma: ["#ffffff", "#f4f0e0", "#e8eed8"], arbusto: ["#ffffff", "#eaf2de", "#f6f0d8", "#dfe8d2"],
  olivo: ["#ffffff", "#eef0e6", "#e4e8dc", "#f4f2e8"], acacia: ["#ffffff", "#f4eedc", "#e8ecd4"],
};
function bosque(C, n, zA, zB, o = {}) {
  const azar = rng(o.semilla || 5), especie = o.especie || (o.forma === "bola" ? "frondoso" : "pino"), NV = 3, grupos = [[], [], []];
  const hA = o.hA || 1.4, hB = o.hB || 3.2, tintes = o.tintes || TINTES[especie] || ["#ffffff"], capa = o.capa ?? 1;
  for (let i = 0; i < n; i++) {
    const h = hA + azar() * (hB - hA), x = (i / n) * LM + (azar() - 0.5) * (LM / n) * 1.6, z = zA + azar() * (zB - zA), k = Math.floor(azar() * NV), w = 0.85 + azar() * 0.3;
    if (o.evitar && Math.abs(z - o.evitar[0]) < o.evitar[1]) continue;
    const g = arbol(especie, k, !!o.nieve);
    grupos[k].push({ x, y: (o.y ?? C.Y) - 0.03, z, sx: h * w, sy: h, sz: h * w, ry: azar() * 6.283, color: tintes[Math.floor(azar() * tintes.length)], top: C.Y + h, r: g.radio * h * w });
  }
  const M = materialesArbol();
  if (hB >= 2) C.tapan.push({ items: grupos.flat(), capa, L: capa > 0 && capa < 0.6 ? LM * 1.6 : LM });
  grupos.forEach((items, k) => {
    if (!items.length) return;
    const g = arbol(especie, k, !!o.nieve);
    instancias(C, g.copa, M.copa, items, capa, o.meca ?? 0.1);
    if (g.tronco) instancias(C, g.tronco, M.tronco, items.map(({ color, ...r }) => r), capa, o.meca ?? 0.1);
  });
}
// Matas del suelo (pasto alto, ichu, helechos, plantas de hoja ancha, totora, flores): instanciadas, deterministas,
// se mecen con el viento y no dan sombra (sólo la reciben). colores = el de cada flor.
function matas(C, tipo, n, zA, zB, o = {}) {
  const azar = rng(o.semilla || 91), grupos = [[], [], []], hA = o.hA ?? 0.3, hB = o.hB ?? 0.6;
  for (let i = 0; i < n; i++) {
    const z = zA + azar() * (zB - zA), x = azar() * LM, h = hA + azar() * (hB - hA), ancho = h * (0.8 + azar() * 0.5);
    if (o.evitar && o.evitar.some(([zc, r]) => Math.abs(z - zc) < r)) continue;
    grupos[i % 3].push({ x, y: (o.y ?? C.Y) - 0.01, z, sx: ancho, sy: h, sz: ancho, ry: azar() * 6.283, top: (o.y ?? C.Y) + h, r: h * 0.45,
      color: o.colores ? o.colores[Math.floor(azar() * o.colores.length)] : o.tintes ? o.tintes[Math.floor(azar() * o.tintes.length)] : null });
  }
  grupos.forEach((items, k) => {
    if (!items.length) return;
    const g = mata(tipo, k);
    instancias(C, g.geo, materialMata(), o.colores ? items.map(({ color, ...r }) => r) : items, o.capa ?? 1, o.meca ?? 0.3).userData.noProyecta = true;
    if (g.cabezas) instancias(C, g.cabezas, materialMata(), items, o.capa ?? 1, o.meca ?? 0.3).userData.noProyecta = true;
  });
}
// ── Siembra natural (MeshSurfaceSampler con semilla fija; ver sembrar en paisaje-3d.js) ──
// Reparte piezas sobre una superficie: más densas cerca del camino del actor, en manchones (no parejo), y nada donde
// hay pista, sendero o agua. Sobre un relieve siguen su altura y se inclinan con la pendiente.
// tipo: una mata (pasto, ichu, seca, flor, helecho, planta, totora), "piedrita" o "arbusto" (mata lejana de pocas caras).
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _eu = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0), _nn = new THREE.Vector3();
const manchon = (x, z, per, semilla) => (TEXTURAS_3D.fbm2P ? TEXTURAS_3D.fbm2P((x / LM) * per, (z / LM) * per, per, 3, semilla) : 0.5);
function instanciasDe(C, tipo, puntos, o, capa) {
  const azar = rng((o.semilla || 91) + 1), grupos = [[], [], []], hA = o.hA ?? 0.3, hB = o.hB ?? 0.6, inclina = o.inclina ?? 0.7;
  puntos.forEach((p, i) => {
    const h = hA + azar() * (hB - hA), ancho = h * (o.ancho ?? (0.8 + azar() * 0.5)), ry = azar() * 6.283;
    // se inclina con la pendiente (sin acostarse del todo) y gira al azar sobre su eje
    _nn.set(p.nx * inclina, 1 - inclina + p.ny * inclina, p.nz * inclina).normalize();
    _qa.setFromUnitVectors(_up, _nn);
    _qb.setFromAxisAngle(_up, ry);
    _eu.setFromQuaternion(_qa.multiply(_qb), "XYZ");
    const tinte = o.colores ? o.colores[Math.floor(azar() * o.colores.length)] : o.tintes ? o.tintes[Math.floor(azar() * o.tintes.length)] : null;
    grupos[i % 3].push({ x: p.x, y: p.y - (o.hunde ?? 0.01) * (tipo === "piedrita" ? h * 12 : 1), z: p.z, sx: ancho, sy: tipo === "piedrita" ? h * (0.5 + azar() * 0.3) : h, sz: tipo === "piedrita" ? ancho * (0.7 + azar() * 0.5) : ancho,
      rx: _eu.x, ry: _eu.y, rz: _eu.z, top: p.y + h, r: h * 0.45, color: tinte });
  });
  grupos.forEach((items, k) => {
    if (!items.length) return;
    if (tipo === "piedrita") {
      let m = null;
      try { if (TEXTURAS) { m = TEXTURAS.material("piedra", { repeat: [1, 1], color: (o.colores || ["#8a8577"])[0] }); m.vertexColors = true; } } catch (err) { m = null; }
      instancias(C, roca(k), m || mat((o.colores || ["#8a8577"])[0], { roughness: 0.9, vertexColors: true }), items.map(({ color, ...r }) => r), capa).userData.noProyecta = true;
    } else if (tipo === "arbusto") {
      instancias(C, arbustoLejano(), materialMata(), items, capa).userData.noProyecta = true;
    } else {
      const g = mata(tipo, k);
      instancias(C, g.geo, materialMata(), o.colores ? items.map(({ color, ...r }) => r) : items, capa, o.meca ?? 0.3).userData.noProyecta = true;
      if (g.cabezas) instancias(C, g.cabezas, materialMata(), items, capa, o.meca ?? 0.3).userData.noProyecta = true;
    }
  });
}
// Sobre el suelo plano entre zA y zB. o = { semilla, hA, hB, cerca (z del camino), alcance (m), evitar [[z, medio ancho]…],
// manchones (0 = parejo … 1 = sólo en manchones), y, colores | tintes, meca }
function siembra(C, tipo, n, zA, zB, o = {}) {
  const z0 = Math.min(zA, zB), z1 = Math.max(zA, zB), y = o.y ?? C.Y;
  const geo = new THREE.PlaneGeometry(LM, z1 - z0, 96, Math.max(2, Math.round((z1 - z0) / 0.75)));
  geo.rotateX(-Math.PI / 2);
  geo.translate(LM / 2, y, (z0 + z1) / 2);
  const cerca = o.cerca ?? 0, alcance = o.alcance ?? 6, k = o.manchones ?? 0.75, sem = (o.semilla || 91) + 5;
  const puntos = sembrar(geo, n, o.semilla || 91, (x, yy, z) => {
    if (o.evitar && o.evitar.some(([zc, r]) => Math.abs(z - zc) < r)) return 0;
    const m = suave((manchon(x, z, 12, sem) - 0.36) / 0.3);
    return (Math.exp(-Math.abs(z - cerca) / alcance) + 0.1) * (1 - k + k * m);
  });
  geo.dispose();
  instanciasDe(C, tipo, puntos, o, 1);
}
// Sobre un relieve (el que devuelve cerros): sigue su altura y su pendiente, y corre con su misma capa.
// o = { …, pendiente (máxima, 0..1: 0 = sólo en lo plano), hasta (fracción de la altura sobre la que ya no crece nada), desde }
function siembraRelieve(C, m, tipo, n, o = {}) {
  const R = C.relieves.find((r) => r.m === m);
  if (!R || !R.campo) return;
  R.sembrado = true;
  const k = R.campo, sem = (o.semilla || 91) + 5, pend = o.pendiente ?? 0.45, hasta = o.hasta ?? 0.7, desde = o.desde ?? 0.02, kM = o.manchones ?? 0.6;
  const puntos = sembrar(m.geometry, n, o.semilla || 91, (x, y, z, nx, ny) => {
    if (x < -k.L / 2 || x >= k.L / 2) return 0;                    // un solo período: las instancias envuelven igual que el relieve
    const hN = y / k.alto;
    if (hN < desde || hN > hasta || 1 - ny > pend) return 0;
    const w = (k.zA - z) / k.prof;
    return (1 - 0.75 * w) * (1 - (1 - ny) / pend) * (1 - kM + kM * suave((manchon(x, z, 12, sem) - 0.36) / 0.3));
  });
  puntos.forEach((p) => { p.y += m.position.y; });
  instanciasDe(C, tipo, puntos, o, R.capa);
}

// Espuma de orilla: encaje blanco que corre con el mundo (y con la corriente) y va y viene con la ola.
// tierra = +1 si la tierra queda hacia +z (la línea densa de la espuma va de ese lado), -1 si queda hacia -z.
function orilla(C, z, y, ancho, o = {}) {
  const tex = espuma().clone(), tierra = o.tierra ?? 1, base = o.baldosa || 7, op = o.opacidad ?? 0.9;
  tex.repeat.set(ANCHO / base, tierra > 0 ? -1 : 1);
  tex.offset.y = tierra > 0 ? 1 : 0;
  tex.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map: tex, color: col("#f3f7f9"), transparent: true, opacity: op, depthWrite: false, roughness: 0.6,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const p = plano(C, m, z - ancho / 2, z + ancho / 2, y);
  p.userData.sinAO = p.userData.sinSombra = true;
  corre(C, tex, base, 1, o.flujo || 0);
  if (o.ola) C.mecen.push((t) => { const k = Math.sin(t * o.ola); p.position.z = z + k * (o.vaiven ?? 0.15) * tierra; m.opacity = op * (0.72 + 0.28 * Math.sin(t * o.ola + 1.3)); });
  return p;
}
// Banda oscura de arena o tierra mojada junto al agua (degradado transparente).
function mojado(C, z0, z1, y, opacidad = 0.22) {
  const tex = textura(4, 64, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.55, "rgba(255,255,255,0.8)"); g.addColorStop(1, "rgba(255,255,255,1)"); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (z1 < z0) { tex.repeat.y = -1; tex.offset.y = 1; }
  const p = plano(C, new THREE.MeshBasicMaterial({ color: col("#1d1408"), alphaMap: tex, transparent: true, opacity: opacidad, depthWrite: false }), Math.min(z0, z1), Math.max(z0, z1), y);
  p.userData.sinAO = p.userData.sinSombra = true;
  return p;
}
// Postes, faroles y rocas.
function postes(C, z, paso, color = "#f4f4ef", h = 0.5, y = C.Y) {
  const items = [];
  for (let x = 0; x < LM; x += paso) items.push({ x, y: y + h / 2, z });
  instancias(C, new THREE.BoxGeometry(0.09, h, 0.09), mat(color), items);
}
function faroles(C, z, paso, y = C.Y, h = 2.7) {
  const palos = [], focos = [];
  for (let x = paso / 2; x < LM; x += paso) { palos.push({ x, y: y + h / 2, z, top: y + h, r: 0.9 }); focos.push({ x, y: y + h + 0.05, z, top: y + h, r: 0.9 }); }
  instancias(C, new THREE.CylinderGeometry(0.05, 0.07, h, 8), mat("#33363b", { metalness: 0.4 }), palos);
  instancias(C, new THREE.SphereGeometry(0.17, 12, 8), matLampara(C), focos);
  if (C.noche) halos(C, focos, 1.8, "#ffd98a");
  C.filasLamp.push({ focos, paso });           // de noche, las lámparas más cercanas al actor alumbran de verdad
}
// Halos de luz (puntos aditivos) que siguen a las lámparas que pasan.
function halos(C, items, tam, color) {
  const pos = new Float32Array(items.length * 3), geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: texDisco(), color: col(color), size: tam, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false;
  geo.boundingSphere = esferaFija();
  C.escena.add(p);
  C.pasantes.push((avance) => { items.forEach((it, k) => { const x = envolverL(it.x - avance); pos[k * 3] = x; pos[k * 3 + 1] = estorba(C, x, it.top, it.z, 1.8) ? -999 : it.y; pos[k * 3 + 2] = it.z; }); geo.attributes.position.needsUpdate = true; });
}
// Rocas: icosaedros con bultos y caras talladas (paisaje-3d.js) con la textura «piedra»; la base, más oscura,
// se entierra un poco. colores[0] es el tono medio; los demás, variaciones por instancia. o = { nieve, musgo }.
function rocas(C, n, zA, zB, colores, sA = 0.2, sB = 0.7, semilla = 17, capa = 1, o = {}) {
  const azar = rng(semilla), grupos = [[], [], []], base = col(colores[0]);
  for (let i = 0; i < n; i++) {
    const s = sA + azar() * (sB - sA), c = col(colores[i % colores.length]), k = 0.9 + azar() * 0.2;
    grupos[i % 3].push({ x: azar() * LM, y: C.Y + s * 0.1, z: zA + azar() * (zB - zA), sx: s * (1 + azar() * 0.5), sy: s * (0.6 + azar() * 0.35), sz: s, ry: azar() * 6.283,
      color: new THREE.Color(k * c.r / base.r, k * c.g / base.g, k * c.b / base.b), top: C.Y + s, r: s * 1.2 });
  }
  let m = null;
  try { if (TEXTURAS) { m = TEXTURAS.material("piedra", { repeat: [2, 1], color: colores[0] }); m.vertexColors = true; } } catch (err) { m = null; }
  if (!m) m = mat(colores[0], { roughness: 0.9, vertexColors: true });
  grupos.forEach((items, k) => { if (items.length) instancias(C, roca(k, o), m, items, capa); });
}
// Agua con olas pintadas que corren con el avance y con su propia corriente.
// Agua real (agua-3d.js): refleja el cielo y lo que está sobre ella, con el brillo del sol o la luna; el momento la
// termina de vestir (vestirAgua). o = { flujo, calma, tono (color del agua honda), bajo (color junto a la orilla),
// orilla: { z, ancho, tierra }, opacidad }. Si agua-3d.js falla, queda el agua de siempre (olas pintadas).
function agua(C, y, z0, z1, o = {}) {
  const fondo = o.color || (C.noche ? "#12305a" : "#2f7fb8"), linea = o.linea || (C.noche ? "#3d6ea8" : "#8cc8ec");
  try {
    const A = crearAgua({ ancho: ANCHO, z0, z1, y, calma: !!o.calma, orilla: o.orilla || null, opacidad: o.opacidad, fuerza: o.fuerza, capas: o.capas });
    A.flujo = o.flujo ?? 0.25;
    A.tono = o.tono || "#082c40";
    A.bajo = o.bajo || "#2f8f8a";
    A.calma = !!o.calma;
    C.escena.add(A.malla);
    C.aguas.push(A);
    if (!C.albedo) C.albedo = fondo;
    C.agua = y;
    return A.malla;
  } catch (err) { console.error("[escena] agua-3d.js falló; uso el agua de siempre", err); }
  const tex = textura(256, 256, (x, w, h) => {
    x.fillStyle = fondo; x.fillRect(0, 0, w, h);
    x.strokeStyle = linea; x.lineWidth = o.calma ? 2 : 3; x.globalAlpha = 0.55;
    for (let i = 0; i < (o.calma ? 7 : 14); i++) { const yy = (i * 23) % h, x0 = (i * 71) % w; x.beginPath(); x.moveTo(x0, yy); x.quadraticCurveTo(x0 + 20, yy - 8, x0 + 40, yy); x.stroke(); }
    x.globalAlpha = 1;
  }, ANCHO / 6, Math.abs(z1 - z0) / 6);
  if (!C.albedo) C.albedo = fondo;
  // Respaldo: agua lisa que refleja el cielo del entorno (Fresnel de MeshStandard) sobre las olas pintadas.
  const material = materialSuelo(C, "agua", () => {
    tex.repeat.set(ANCHO / 6, Math.abs(z1 - z0) / 6);
    // Poco color propio (el agua casi no difunde): lo que se ve es sobre todo el cielo reflejado.
    return new THREE.MeshStandardMaterial({ map: tex, color: col("#8c8c8c"), roughness: o.calma ? 0.1 : 0.18, metalness: 0, envMapIntensity: 0.9, transparent: true, opacity: 0.95 });
  }, { repetir: [ANCHO / 6, Math.abs(z1 - z0) / 6], baldosa: 6, flujo: o.flujo ?? 0.25, color: col(fondo).multiplyScalar(0.45) });
  const m = plano(C, material, z0, z1, y);
  C.agua = y;
  C.conEnv.push(material);
  return m;
}
// Edificios con ventanas pintadas (seis texturas compartidas).
function edificios(C, n, zA, zB, tonos, hA = 2.5, hB = 8.5, semilla = 21) {
  // De noche, un segundo lienzo con sólo las ventanas encendidas hace de emissiveMap: brillan ellas, no el muro.
  const azar = rng(semilla), luz = [], texs = tonos.map((tono, i) => {
    const prendidas = [];
    const t = textura(64, 128, (x, w, h) => {
      x.fillStyle = tono; x.fillRect(0, 0, w, h);
      x.fillStyle = C.noche ? "#ffd98a" : "#2c3440";
      for (let fy = 8; fy < h - 8; fy += 18) for (let fx = 8; fx < w - 8; fx += 18) if (!C.noche || azar() > 0.35) { x.fillRect(fx, fy, 9, 11); prendidas.push([fx, fy]); }
    }, 1, 2);
    luz.push(C.noche ? textura(64, 128, (x, w, h) => { x.fillStyle = "#000000"; x.fillRect(0, 0, w, h); x.fillStyle = "#ffd98a"; for (const [fx, fy] of prendidas) x.fillRect(fx, fy, 9, 11); }, 1, 2) : null);
    return t;
  });
  const mats = texs.map((t, i) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: C.noche ? col("#ffe2a8") : col("#000000"), emissiveMap: luz[i], emissiveIntensity: C.noche ? 1.6 : 1 }));
  for (let i = 0; i < n; i++) {
    const alto = hA + azar() * (hB - hA), ancho = 2.2 + azar() * 1.8;
    pasa(C, malla(new THREE.BoxGeometry(ancho, alto, 2.2), mats[i % mats.length], 0, C.Y + alto / 2, zA - azar() * (zA - zB)), i * (LM / n));
  }
}
function casaCampo(C, x0, z, color = "#e9e1cf", techo = "#a3442f") {
  const g = new THREE.Group();
  g.add(malla(new THREE.BoxGeometry(4, 2.2, 3), mat(color, { roughness: 0.9 }), 0, C.Y + 1.1, 0));
  const t = malla(new THREE.CylinderGeometry(0.01, 2.6, 1.4, 4, 1), mat(techo, { flatShading: true }), 0, C.Y + 2.9, 0);
  t.rotation.y = Math.PI / 4; t.scale.set(1.15, 1, 0.85);
  g.add(t, malla(new THREE.BoxGeometry(0.7, 1.3, 0.05), mat("#6b4a2f"), 0.6, C.Y + 0.65, 1.53), malla(new THREE.BoxGeometry(0.6, 0.5, 0.05), mat("#7fa6c9"), -1, C.Y + 1.3, 1.53));
  g.position.z = z;
  pasa(C, g, x0, 1, { r: 2.6, top: C.Y + 3.5 });
}
// Palmera suelta (paisaje-3d.js): tronco curvo anillado y penacho de hojas pinnadas que se mece con el viento.
function palmera(C, x0, z, h = 4.2, capa = 1, variante = 0) {
  const g = new THREE.Group(), p = arbol("palma", variante % 3), M = materialesArbol();
  const tronco = new THREE.Mesh(p.tronco, M.tronco), piv = new THREE.Group(), copa = new THREE.Mesh(p.copa, M.copa);
  // la copa gira alrededor de la punta del tronco
  const tope = p.tope.clone();
  piv.position.copy(tope); copa.position.copy(tope).negate();
  piv.add(copa); g.add(tronco, piv);
  g.scale.setScalar(h);
  g.rotation.y = variante * 1.7;
  g.position.set(0, C.Y - 0.03, z);
  pasa(C, g, x0, capa, { r: 1.4, top: C.Y + h });
  C.mecen.push((t) => { piv.rotation.z = C.viento * Math.sin(t * 2.3 + x0) * 0.5; piv.rotation.x = C.viento * Math.sin(t * 1.7 + x0 * 0.3) * 0.3; });
}

function bancas(C, z, paso, x0 = 0, ry = 0) {
  const a = [], r = [], p = [];
  for (let x = x0; x < LM + x0; x += paso) {
    a.push({ x, y: C.Y + 0.45, z });
    r.push({ x, y: C.Y + 0.75, z: z - 0.2 * Math.cos(ry), ry });
    [-0.55, 0.55].forEach((d) => p.push({ x: x + d, y: C.Y + 0.22, z }));
  }
  instancias(C, new THREE.BoxGeometry(1.4, 0.08, 0.46), mat("#a0693a", { roughness: 0.8 }), a);
  instancias(C, new THREE.BoxGeometry(1.4, 0.38, 0.06), mat("#a0693a", { roughness: 0.8 }), r);
  instancias(C, new THREE.BoxGeometry(0.08, 0.44, 0.42), mat("#33363b", { metalness: 0.4 }), p);
}
function fuente(C, x0, z) {
  const g = new THREE.Group(), piedra = mat("#cfc8b8", { roughness: 0.85 }), aguaM = mat("#5fa8d8", { roughness: 0.15, metalness: 0.1 });
  const chorro = new THREE.MeshStandardMaterial({ color: col("#cfeaff"), transparent: true, opacity: 0.55, roughness: 0.1 });
  g.add(malla(new THREE.CylinderGeometry(2.2, 2.3, 0.6, 32), piedra, 0, C.Y + 0.3, 0), malla(new THREE.CylinderGeometry(2.0, 2.0, 0.05, 32), aguaM, 0, C.Y + 0.56, 0),
    malla(new THREE.CylinderGeometry(0.22, 0.3, 1.5, 12), piedra, 0, C.Y + 1.2, 0), malla(new THREE.CylinderGeometry(0.9, 0.35, 0.3, 20), piedra, 0, C.Y + 1.95, 0));
  const chorros = [0, 1, 2, 3, 4, 5].map((i) => { const c = malla(new THREE.ConeGeometry(0.08, 1.2, 6), chorro, Math.cos(i * 1.047) * 0.7, C.Y + 1.6, Math.sin(i * 1.047) * 0.7); c.rotation.set(Math.sin(i * 1.047) * 0.6, 0, -Math.cos(i * 1.047) * 0.6); g.add(c); return c; });
  const alto = malla(new THREE.ConeGeometry(0.1, 1.1, 8), chorro, 0, C.Y + 2.65, 0);
  g.add(alto);
  g.position.z = z;
  pasa(C, g, x0, 1, { r: 2.4, top: C.Y + 2.8 });
  C.mecen.push((t) => { alto.scale.y = 1 + 0.15 * Math.sin(t * 7 + x0); chorros.forEach((c, i) => { c.scale.y = 1 + 0.12 * Math.sin(t * 6 + i); }); });
}

// Faro de la costa (sólo en el mar): torre blanca con franjas rojas sobre un peñón, linterna encendida y dos haces que
// giran con t. De día está apagado. Se coloca a un lado del actor según el encuadre, sobre la misma capa lenta de la costa.
const CAPA_COSTA = 0.05;
let _texHaz = null;
function texHaz() {
  if (_texHaz) return _texHaz;
  _texHaz = textura(128, 32, (x, w, h) => {
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = i / (w - 1), v = (j / (h - 1)) * 2 - 1, k = (j * w + i) * 4;
      const a = Math.pow(1 - u, 1.6) * Math.exp(-v * v * 3.2) * (1 - suave((u - 0.85) / 0.15));
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = a * 255;
    }
    x.putImageData(img, 0, 0);
  });
  _texHaz.wrapS = _texHaz.wrapT = THREE.ClampToEdgeWrapping;
  return _texHaz;
}
const _hz = new THREE.Vector3(), _hl = new THREE.Vector3(), _hc = new THREE.Vector3(), _hp = new THREE.Vector3();
function faroCosta(C, info) {
  if (DEPURA.sinFaro) return;
  const M = info.M, enc = DEPURA.faroApagado ? 0 : C.noche ? 1 : (M.lamparas ?? 0) >= 1 ? 0.8 : M.halo ? 0.5 : 0;
  const yA = C.agua ?? -1.05, z = -26.5, L = LM * 1.6, E = 0.55;                    // E: escala (parece un faro grande y lejano)
  // A la derecha del actor y dentro del cuadro: se mide dónde cae el centro del cuadro a la distancia del faro
  // (la cámara mira un poco de lado) y su medio ancho (en vertical el cuadro es angosto).
  const { p0, m0 } = info, haciaFondo = p0[2] - m0[2] > 1;
  const cx = haciaFondo ? p0[0] + ((m0[0] - p0[0]) * (z - p0[2])) / (m0[2] - p0[2]) : 0, medio = haciaFondo ? (p0[2] - z) * tanH : 20;
  const x0 = cx + (vertical ? 0.52 : 0.42) * medio;
  const g = new THREE.Group();
  let piedra = null;
  try { if (TEXTURAS) piedra = TEXTURAS.material("piedra", { repeat: [2, 1], color: "#6f6a60" }); } catch (err) { piedra = null; }
  if (!piedra) piedra = mat("#6f6a60", { roughness: 0.95 });
  [[0, 0.2, 0, 3.6, 1.5, 2.6, 0], [-2.6, -0.1, 0.6, 2.2, 1.0, 1.8, 1], [2.4, -0.15, -0.3, 2.0, 0.9, 1.6, 2], [0.9, -0.2, 1.5, 1.5, 0.7, 1.2, 1]].forEach(([x, y, zz, sx, sy, sz, k]) => {
    const r = malla(roca(k), piedra, x, yA + y, zz);
    r.scale.set(sx, sy, sz);
    g.add(r);
  });
  const torre = new THREE.Group(), base = yA + 1.35;
  const franjas = textura(32, 128, (x, w, h) => { x.fillStyle = "#f1eee6"; x.fillRect(0, 0, w, h); x.fillStyle = "#b23a2e"; x.fillRect(0, h * 0.16, w, h * 0.2); x.fillRect(0, h * 0.58, w, h * 0.2); });
  const blanco = new THREE.MeshStandardMaterial({ map: franjas, roughness: 0.7 }), oscuro = mat("#3a3d42", { roughness: 0.6, metalness: 0.3 });
  const linterna = mat("#fff3c4", { emissive: col("#ffd98a"), emissiveIntensity: enc ? 2.2 : 0.05, roughness: 0.25 });
  torre.add(malla(new THREE.CylinderGeometry(0.7, 1.15, 8, 20), blanco, 0, 4, 0), malla(new THREE.CylinderGeometry(1.15, 1.0, 0.2, 20), oscuro, 0, 8.1, 0),
    malla(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12), linterna, 0, 8.75, 0), malla(new THREE.ConeGeometry(0.78, 0.75, 12), mat("#8a2d24", { roughness: 0.6 }), 0, 9.68, 0),
    malla(new THREE.CylinderGeometry(1.3, 1.45, 0.5, 20), mat("#cfcac0", { roughness: 0.9 }), 0, 0.2, 0));
  torre.scale.setScalar(E);
  torre.position.y = base;
  g.add(torre);
  g.position.set(x0, 0, z);
  C.escena.add(g);
  C.tapan.push({ items: [{ x: x0, z, top: base + 10 * E, r: 0.75 }], capa: CAPA_COSTA, L });   // la torre tapa el sol
  const yLuz = base + 8.75 * E;
  let haces = [], halo = null;
  if (enc) {
    haces = [0, 1].map(() => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(12), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 1, 0, 1, 1]), 2));
      geo.setIndex([0, 2, 1, 1, 2, 3]);
      geo.boundingSphere = esferaFija(x0, base, z, 40);          // su centro se mueve en cada cuadro con la linterna
      const h = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texHaz(), color: col("#fff0c8"), transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      h.frustumCulled = false;
      h.userData.sinAO = h.userData.sinSombra = true;
      C.escena.add(h);
      return h;
    });
    halo = crearResplandor(C.escena, { color: "#fff0c8" });
  }
  C.pasantes.push((av, t) => {
    g.position.x = envolverL(x0 - av * CAPA_COSTA, L);
    if (!enc) return;
    _hp.set(g.position.x, yLuz, z);
    _hc.copy(camara.position).sub(_hp).normalize();
    // Los haces y el halo se dibujan un poco hacia la cámara, delante de la linterna: si pasaran justo por su centro,
    // en el borde de la linterna y del techo su profundidad empataría con la de ellos y cada píxel de ese borde se
    // decidiría por un redondeo (parpadeo, y un cuadro que no sale igual dos veces).
    _hp.addScaledVector(_hc, 0.7);
    let fogonazo = 0;
    haces.forEach((h, i) => {
      const a = t * 0.62 + 0.4 + i * Math.PI;                                      // una vuelta cada ~10 s: un fogonazo cada 5
      _hz.set(Math.cos(a), -0.02, Math.sin(a));
      _hl.crossVectors(_hz, _hc);
      const seno = _hl.length();                                                   // de costado el haz se ve largo; de punta, casi nada
      _hl.multiplyScalar(1 / (seno || 1));
      const largo = 26, w0 = 0.35, w1 = 4.2, p = h.geometry.attributes.position;
      p.setXYZ(0, _hp.x - _hl.x * w0, _hp.y - _hl.y * w0, _hp.z - _hl.z * w0);
      p.setXYZ(1, _hp.x + _hl.x * w0, _hp.y + _hl.y * w0, _hp.z + _hl.z * w0);
      p.setXYZ(2, _hp.x + _hz.x * largo - _hl.x * w1, _hp.y + _hz.y * largo - _hl.y * w1, _hp.z + _hz.z * largo - _hl.z * w1);
      p.setXYZ(3, _hp.x + _hz.x * largo + _hl.x * w1, _hp.y + _hz.y * largo + _hl.y * w1, _hp.z + _hz.z * largo + _hl.z * w1);
      p.needsUpdate = true;
      h.geometry.boundingSphere.center.copy(_hp);
      h.material.opacity = DEPURA.faroSinHaces ? 0 : enc * 0.42 * suave(seno / 0.5);
      fogonazo += Math.pow(Math.max(0, _hz.dot(_hc)), 14);
    });
    halo.poner(_hp.x, _hp.y, _hp.z, DEPURA.faroSinHalo ? 0 : enc * (0.2 + 0.4 * fogonazo), 1.1 + 2.6 * fogonazo);
    linterna.emissiveIntensity = DEPURA.faroLinternaFija ? 2 : 1.3 + 2.6 * fogonazo;
  });
}

// ── 1a. ÉPOCAS: utilería de tiempos antiguos ──────────────────────────────
// Las historias de la Biblia y las leyendas andinas no llevan cercas de tablas, parvas cónicas, postes, muelles, faros,
// boyas ni cactus americanos: cada lugar cambia su utilería según la época de la escena (C.epoca).
//   antigua (Biblia): muros bajos de piedra, olivos, pozo, redil de piedras, gavillas; costa de rocas con barcas de
//     madera y redes; acacias, palmeras de oasis y tiendas oscuras; casas de piedra y adobe de techo plano.
//   andina (leyendas y mitos): pircas, andenes de piedra, ichu, casas de piedra con techo de paja, caballitos de totora.
// La época sale de grafo.lugar.epoca (recetario/puesta.py) y, si falta, de grafo.lugar.estilo («antiguo») y plan.puesta.
const MIOS_EPOCA = {
  vista: { rebano: 8, animales: 3, estrellas: 900, grandes: 60 },
  final: { rebano: 12, animales: 4, estrellas: 1600, grandes: 110 },
  alta: { rebano: 20, animales: 6, estrellas: 2200, grandes: 150 },
}[CALIDAD] || { rebano: 12, animales: 4, estrellas: 1600, grandes: 110 };
if (window.__ESTUDIO_AJUSTES && window.__ESTUDIO_AJUSTES.acciones) Object.assign(MIOS_EPOCA, window.__ESTUDIO_AJUSTES.acciones);   // una prueba fuerza variantes
function epocaDe(d) {
  const L = (d.grafo && d.grafo.lugar) || {}, pe = plan.puesta && plan.puesta.epoca;
  // filtro duro: una historia de la Biblia es de tiempos antiguos en TODAS sus tomas (también las de «la vida de hoy»).
  // La página sólo recibe parte del plan (plantilla.py): la señal de cada toma es grafo.lugar.epoca / estilo.
  if (plan.idea === "cue-biblia" || pe === "antigua") return "antigua";
  if (["antigua", "andina", "moderna"].includes(L.epoca)) return L.epoca;
  if ((L.estilo || []).includes("antiguo")) return pe === "andina" ? "andina" : "antigua";
  return "moderna";
}
// Material de piedra (texturas-3d.js) con color por instancia; si falla, el de siempre.
function matPiedra(color = "#8a8577", repetir = [1, 1]) {
  try { if (TEXTURAS) { const m = TEXTURAS.material("piedra", { repeat: repetir, color }); if (m && m.isMaterial) return m; } } catch (err) { /* sigue el de siempre */ }
  return mat(color, { roughness: 0.92 });
}
// Caja con uv en metros (una baldosa cada `k` m): la textura no se estira en muros largos. Caras: +x −x +y −y +z −z.
function cajaUV(w, h, d, k = 2, frenteEntero = false) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, caras = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let c = 0; c < 6; c++) for (let i = 0; i < 4; i++) {
    if (frenteEntero && c === 4) continue;                // la fachada pintada va entera en la cara +z
    const j = c * 4 + i; uv.setXY(j, uv.getX(j) * caras[c][0] / k, uv.getY(j) * caras[c][1] / k);
  }
  return g;
}
// Piezas de la biblioteca (piezas/) como decorado que pasa con el mundo: cada malla de la pieza es UN InstancedMesh para
// todas sus copias. items: [{ x, z, y?, s?, ry? }]; o = { color, color2, semilla, capa, sombra (false = no proyecta), tapa, meca }.
function decorar(C, id, items, o = {}) {
  if (!items.length) return null;
  let p = null;
  try { p = crearPieza(id, { color: o.color, color2: o.color2, semilla: o.semilla || 0 }); } catch (err) { console.error(`[escena] la pieza «${id}» falló; sigue sin ella`, err); }
  if (!p) return null;
  const [w, h, dd] = p.tamano, capa = o.capa ?? 1;
  const lista = items.map((it) => { const s = it.s ?? 1, y = it.y ?? C.Y; return { ...it, y, s, top: y + h * s, r: Math.max(w, dd) * 0.5 * s }; });
  for (const k of p.grupo.children) {
    if (!k.isMesh) continue;
    const m = instancias(C, k.geometry, k.material, lista, capa, o.meca || 0);
    m.userData.conEnv = true;
    if (o.sombra === false || (capa > 0 && capa < 0.6)) m.userData.noProyecta = true;
  }
  if (o.tapa) C.tapan.push({ items: lista, capa, L: capa > 0 && capa < 0.6 ? LM * 1.6 : LM });
  return p;
}
// Muro bajo de piedra seca a lo largo del camino, por tramos y con portillos (pirca): piedras de tonos de tierra
// pintadas sin mezcla, con juntas oscuras; cada tramo de distinto alto.
let _texPirca = null;
function texPirca() {
  if (_texPirca) return _texPirca;
  _texPirca = textura(256, 128, (x, w, h) => {
    const azar = rng(507), tonos = ["#9a8f7a", "#a89a80", "#8a7f6c", "#b0a48a", "#938671", "#a3957a"];
    x.fillStyle = "#6a6152"; x.fillRect(0, 0, w, h);
    for (let fila = 0, y = 0; y < h + 10; fila++) {
      const alto = 10 + azar() * 16;
      for (let xx = -20 + (fila % 2) * 12; xx < w + 20; ) {
        const ancho = 16 + azar() * 34, c = tonos[Math.floor(azar() * tonos.length)];
        // piedra irregular: polígono de 6 a 8 lados alrededor del centro
        const cxp = xx + ancho / 2, cyp = y + alto / 2 + (azar() - 0.5) * 4, lados = 6 + Math.floor(azar() * 3);
        x.fillStyle = c; x.beginPath();
        for (let v = 0; v < lados; v++) { const a = (v / lados) * Math.PI * 2 + azar() * 0.4, k = 0.75 + azar() * 0.35; x.lineTo(cxp + Math.cos(a) * (ancho / 2 + 1) * k, cyp + Math.sin(a) * (alto / 2 + 1) * k); }
        x.closePath(); x.fill();
        x.fillStyle = "rgba(255,255,255,0.10)"; x.beginPath(); x.ellipse(xx + ancho / 2 - 2, y + alto / 2 - 3, ancho / 3, alto / 4, 0, 0, Math.PI * 2); x.fill();
        xx += ancho;
      }
      y += alto;
    }
  }, 1, 1);
  return _texPirca;
}
function pircas(C, z, o = {}) {
  const azar = rng(o.semilla || 501), items = [], h = o.alto || 0.7;
  for (let x = 0.5; x < LM; x += 3.2) {
    if (azar() < (o.huecos ?? 0.22)) continue;
    const sy = 0.8 + azar() * 0.35;
    items.push({ x: x + azar() * 0.2, y: C.Y + (h * sy) / 2 - 0.03, z: z + (azar() - 0.5) * 0.2, ry: (azar() - 0.5) * 0.08, sy, top: C.Y + h * sy, r: 1.5 });
  }
  const m = new THREE.MeshStandardMaterial({ map: texPirca(), roughness: 0.95 });
  const muro = instancias(C, cajaUV(2.9, h, 0.5, 1.1), m, items, o.capa ?? 1);
  if (o.sombra === false) muro.userData.noProyecta = true;
  return muro;
}
// Redil de pastores: un círculo de piedras apiladas (dos hiladas) con la entrada hacia el camino.
function redil(C, x0, z0, r = 2.6, semilla = 511) {
  const azar = rng(semilla), grupos = [[], [], []];
  for (let hilada = 0; hilada < 2; hilada++) {
    const n = Math.round((2 * Math.PI * r) / 0.46);
    for (let i = 0; i < n; i++) {
      const a = ((i + hilada * 0.5) / n) * Math.PI * 2;
      if (Math.sin(a) > 0.9) continue;                              // la entrada, del lado del camino (+z)
      const s = 0.2 + azar() * 0.07;
      grupos[i % 3].push({ x: x0 + Math.cos(a) * r, y: C.Y + 0.1 + hilada * 0.27, z: z0 + Math.sin(a) * r, sx: s * 1.35, sy: s * 0.75, sz: s, ry: -a + (azar() - 0.5) * 0.5, top: C.Y + 0.7, r: 0.5 });
    }
  }
  const m = matPiedra("#9a907e");
  m.vertexColors = true;
  grupos.forEach((items, k) => { if (items.length) instancias(C, roca(k), m, items, 1); });
}
// Andenes: terrazas de cultivo con muro de piedra y pasto encima que suben hacia el fondo (leyendas andinas).
function andenes(C, x0, z0, o = {}) {
  const n = o.n || 5, largo = o.largo || 20, paso = o.paso || 1.7, alto = o.alto || 0.85, capa = o.capa ?? 0.6;
  const piedra = matPiedra("#8d8474"), pasto = mat("#6f7a44", { roughness: 1 });
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const l = largo - i * 2.2, h = (i + 1) * alto;
    const m = new THREE.Mesh(cajaUV(l, h, paso, 1.6), [piedra, piedra, pasto, piedra, piedra, piedra]);
    m.position.set((Math.sin(i * 1.7) * 0.6), C.Y + h / 2 - 0.02, -i * paso);
    g.add(m);
  }
  g.position.z = z0;
  g.traverse((k) => { if (k.isMesh && capa < 0.6) k.userData.noProyecta = true; });
  pasa(C, g, x0, capa, { r: largo * 0.5, top: C.Y + n * alto });
}
// Revoque de barro o piedra: motas suaves (una baldosa cada 1,6 m con cajaUV).
const _muros = {};
function muroLiso(color) {
  // la textura se comparte entre escenas; el material no (cada escena lo deja con su propia luz y niebla)
  if (!_muros[color]) {
    const c = col(color), osc = "#" + c.clone().multiplyScalar(0.86).getHexString(), cla = "#" + c.clone().lerp(col("#ffffff"), 0.12).getHexString();
    _muros[color] = texMotas(color, [osc, cla], 533, 1, 1, 260, 4);
  }
  return new THREE.MeshStandardMaterial({ map: _muros[color], roughness: 0.95 });
}
// Casas de piedra y adobe de techo plano (antigua) o de piedra con techo de paja (andina), en fila al fondo de la calle.
// Fachada pintada (puerta de madera, ventanas chicas); de noche, puerta y ventanas con luz cálida de lámpara de aceite.
const FACHADAS = [
  { w: 4.2, h: 3.0, base: "#cdb89a", junta: "#b29d80", puerta: 0.3, ventanas: [[0.72, 0.62]] },
  { w: 3.4, h: 2.7, base: "#bfa27c", junta: "#a68862", puerta: 0.62, ventanas: [[0.25, 0.6]], cortina: "#8a5a3a" },
  { w: 5.0, h: 3.5, base: "#d9cbb0", junta: "#c2b296", puerta: 0.5, ventanas: [[0.18, 0.66], [0.82, 0.66]] },
];
function fachada(C, F, andina, noche) {
  const W = 128, H = Math.round(128 * F.h / F.w);
  const dibuja = (luz) => (x, w, h) => {
    if (!luz) {
      x.fillStyle = andina ? "#8f877a" : F.base; x.fillRect(0, 0, w, h);
      // hiladas de piedra o de adobe
      x.strokeStyle = andina ? "#6e675c" : F.junta; x.lineWidth = 1;
      const fila = andina ? 9 : 7;
      for (let y = 0, k = 0; y < h; y += fila, k++) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); for (let xx = (k % 2) * (andina ? 7 : 11); xx < w; xx += andina ? 14 : 22) { x.beginPath(); x.moveTo(xx, y); x.lineTo(xx, y + fila); x.stroke(); } }
    } else { x.fillStyle = "#000000"; x.fillRect(0, 0, w, h); }
    // puerta (madera oscura; de noche, la rendija cálida) y ventanas chicas
    const pw = w * 0.2, ph = h * 0.58, px = w * F.puerta - pw / 2;
    // vano recto (dintel de madera, sin arco): puerta de tablas o una cortina de tela
    x.fillStyle = luz ? "#ffb257" : F.cortina || "#4a3424"; x.fillRect(px, h - ph, pw, ph);
    if (!luz && F.cortina) { x.fillStyle = "rgba(0,0,0,0.18)"; for (let i = 1; i < 5; i++) x.fillRect(px + (pw * i) / 5, h - ph, 1.2, ph); }
    else if (!luz) { x.fillStyle = "#3a2818"; for (let i = 1; i < 3; i++) x.fillRect(px + (pw * i) / 3, h - ph, 1.5, ph); }
    if (!luz) { x.fillStyle = "#5e4630"; x.fillRect(px - 2, h - ph - 4, pw + 4, 4); }
    for (const [vx, vy] of F.ventanas) { x.fillStyle = luz ? "#ffc26e" : "#2a211a"; x.fillRect(w * vx - w * 0.06, h * (1 - vy) - h * 0.07, w * 0.12, h * 0.14); }
  };
  const map = textura(W, H, dibuja(false));
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const frente = new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  if (noche) { frente.emissiveMap = textura(W, H, dibuja(true)); frente.emissive = col("#ffd09a"); frente.emissiveIntensity = 0.85; }
  return frente;
}
function casasAntiguas(C, n, zA, zB, o = {}) {
  const azar = rng(o.semilla || 531), andina = C.epoca === "andina", capa = o.capa ?? 1, cont = !!o.continuas;
  const muro = muroLiso(andina ? "#8f877a" : "#cbb795");
  const techo = mat(andina ? "#b39a5c" : "#b8a283", { roughness: 1, flatShading: andina });
  const viga = mat("#4f3a28", { roughness: 0.9 });
  const porVar = FACHADAS.map(() => []);
  let x = o.x0 || 0;
  for (let i = 0; i < n && x < LM; i++) {
    const v = Math.floor(azar() * FACHADAS.length), F = FACHADAS[v];
    porVar[v].push({ x: x + F.w / 2, y: C.Y + F.h / 2, z: zA - azar() * (zA - zB), ry: (azar() - 0.5) * 0.06, top: C.Y + F.h + 0.4, r: F.w * 0.55 });
    x += F.w + (cont ? 0.05 : 1.2 + azar() * (o.hueco ?? 4));
  }
  porVar.forEach((items, v) => {
    if (!items.length) return;
    const F = FACHADAS[v], D = 3.4, frente = fachada(C, F, andina, C.noche);
    instancias(C, cajaUV(F.w, F.h, D, 1.6, true), [muro, muro, techo, muro, frente, muro], items, capa);
    if (andina) {
      // techo de paja a cuatro aguas
      const t = new THREE.ConeGeometry(1, 1, 4, 1); t.rotateY(Math.PI / 4);
      instancias(C, t, techo, items.map((it) => ({ ...it, y: it.y + F.h / 2 + 0.55, sx: F.w * 0.78, sy: 1.1, sz: D * 0.78 })), capa);
    } else {
      // pretil del techo plano y vigas que asoman sobre la puerta
      instancias(C, cajaUV(F.w + 0.16, 0.28, D + 0.16, 1.6), muro, items.map((it) => ({ ...it, y: it.y + F.h / 2 + 0.12 })), capa);
      const vigas = [];
      items.forEach((it) => { for (let k = 0; k < 4; k++) vigas.push({ x: it.x + (k - 1.5) * F.w * 0.24, y: it.y + F.h / 2 - 0.22, z: it.z + D / 2 + 0.12, rx: Math.PI / 2, top: it.top, r: 0.3 }); });
      instancias(C, new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6), viga, vigas, capa).userData.noProyecta = true;
    }
  });
  C.tapan.push({ items: porVar.flat(), capa, L: LM });
}
// Toldos de mercado: lona sobre cuatro palos, con tinajas, cántaros y cestos debajo.
function mercado(C, x0, z, n = 3, semilla = 541) {
  const azar = rng(semilla), lonas = [], palos = [], tinajas = [], cantaros = [], cestos = [];
  const telas = ["#a8432f", "#2f4f7a", "#c9a24a", "#6b4a2f", "#e3d6bb"];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 3.1;
    lonas.push({ x, y: C.Y + 2.05, z: z + 0.15, rx: 0.16, color: telas[Math.floor(azar() * telas.length)], top: C.Y + 2.2, r: 1.4 });
    [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.75], [1.1, 0.75]].forEach(([dx, dz]) => palos.push({ x: x + dx, y: C.Y + (dz < 0 ? 1.08 : 0.98), z: z + dz, sy: dz < 0 ? 2.16 : 1.96, top: C.Y + 2.1, r: 0.2 }));
    tinajas.push({ x: x - 0.6, z: z - 0.2, ry: azar() * 6 }, { x: x + 0.1, z: z - 0.35, s: 0.85, ry: azar() * 6 });
    cantaros.push({ x: x + 0.7, z: z + 0.1, ry: azar() * 6 }, { x: x + 0.95, z: z - 0.25, s: 0.9, ry: azar() * 6 });
    cestos.push({ x: x - 0.1, z: z + 0.35, ry: azar() * 6 });
  }
  instancias(C, new THREE.BoxGeometry(2.6, 0.04, 1.7), mat("#ffffff", { roughness: 0.95, side: THREE.DoubleSide }), lonas);
  instancias(C, new THREE.CylinderGeometry(0.04, 0.045, 1, 6), mat("#5a4330", { roughness: 0.9 }), palos);
  decorar(C, "tinaja", tinajas, { semilla: 1 });
  decorar(C, "cantaro", cantaros, { semilla: 2 });
  decorar(C, "cesto_alto", cestos, { semilla: 3 });
}
// Oasis: una poza quieta con orilla verde y palmeras alrededor.
function oasis(C, x0, z0) {
  const g = new THREE.Group();
  const poza = malla(new THREE.CircleGeometry(2.4, 40), new THREE.MeshStandardMaterial({ color: col(C.noche ? "#1b3a52" : "#2f6c75"), roughness: 0.07, metalness: 0 }), 0, C.Y + 0.035, 0);
  poza.rotation.x = -Math.PI / 2;
  poza.userData.conEnv = true; poza.userData.noProyecta = true;
  const verde = malla(new THREE.RingGeometry(2.3, 3.7, 40, 1), mat("#5f6e35", { roughness: 1 }), 0, C.Y + 0.02, 0);
  verde.rotation.x = -Math.PI / 2;
  verde.userData.noProyecta = true;
  g.add(verde, poza);
  g.position.z = z0;
  pasa(C, g, x0, 1);
  [[-2.9, -1.2, 5.4, 0], [2.4, -2.6, 6.2, 1], [3.3, 1.1, 4.6, 2], [-1.2, -3.4, 5.8, 1]].forEach(([dx, dz, h, v]) => palmera(C, x0 + dx, z0 + dz, h, 1, v));
  siembra(C, "pasto", 40, z0 + 3.6, z0 - 3.6, { semilla: 551, hA: 0.25, hB: 0.5, cerca: z0, alcance: 2, manchones: 0.4, evitar: [[z0, 0.2]] });
}
// Campo de tiempos antiguos: pircas en vez de cerca de tablas, olivos, pozo, redil de piedras y gavillas de trigo
// (andina: andenes y casas de piedra con paja). Sin parvas cónicas ni casas de teja.
function campoAntiguo(C) {
  const andina = C.epoca === "andina", DEP = MIOS_EPOCA.depura || {};
  if (!DEP.pircas) { pircas(C, -2.3, { semilla: 501 }); pircas(C, -11.5, { semilla: 502, huecos: 0.3, sombra: false }); }
  if (andina) {
    bosque(C, 8, -4.5, -10, { especie: "arbusto", semilla: 503, hA: 1.2, hB: 2.4 });
    andenes(C, 22, -15, { n: 5, largo: 22 });
    andenes(C, 70, -17, { n: 6, largo: 18 });
    decorar(C, "olla_tres_piedras", [{ x: 44, z: -4.2, ry: 0.5 }], { semilla: 1 });
  } else {
    if (!DEP.olivos) bosque(C, 9, -4.6, -10.5, { especie: "olivo", semilla: 503, hA: 2.6, hB: 3.8 });
    if (!DEP.piezas) decorar(C, "pozo_piedra", [{ x: 14, z: -4.4, ry: 0.4 }, { x: 64, z: -5.0, ry: -0.6 }], { semilla: 1 });
    if (!DEP.redil) redil(C, 33, -6.8, 2.5);
    const azar = rng(504), gav = [];
    for (let i = 0; i < 12; i++) gav.push({ x: (i < 6 ? 42 : 78) + (i % 6) * 2.1 + azar() * 0.5, z: -5.6 - (i % 2) * 1.8 - azar() * 0.6, ry: azar() * 6.28, s: 0.9 + azar() * 0.2 });
    if (!DEP.piezas) decorar(C, "gavillas_pie", gav, { semilla: 2 });
  }
  if (!DEP.casas) casasAntiguas(C, 2, -12, -13.5, { x0: 6, hueco: 44, semilla: 505 });
}
// Mar de tiempos antiguos: sin muelle, faro ni boyas. Costa de peñas al fondo, barcas de madera y, para quien va a
// pie, una repisa de peñas con redes en vez del muelle de tablas.
function marAntiguo(C) {
  cerros(C, -30, -64, 7, 45, { capa: CAPA_COSTA, picos: 4, y: -1.4, roca: 1.2, colores: { pasto: "#5f6448", seco: "#7a7258", roca: "#6e675e", rocaOscura: "#4c463f" } });
  decorar(C, "bote_remos_antiguo", [{ x: 20, y: -1.38, z: -11, ry: 0.4 }, { x: 64, y: -1.38, z: -14, ry: -0.3 }], { semilla: 1, meca: 0.25, sombra: false });
  if (C.aPie) {
    franja(C, -3.6, 2.2, -0.6, pintaTrocha("#7d7668", "#5e584e"), 3, 0.95, "piedra", "#7d7668", true);
    const azar = rng(571), grupos = [[], [], []];
    for (let x = 0, i = 0; x < LM; x += 0.9 + azar() * 0.6, i++) for (const z of [-4.75, -2.45]) {
      const s = 0.45 + azar() * 0.4;
      grupos[i % 3].push({ x, y: -0.95, z: z + (azar() - 0.5) * 0.3, sx: s * 1.3, sy: s * 0.8, sz: s, ry: azar() * 6.28, top: -0.6, r: s });
    }
    const m = matPiedra("#7d7668"); m.vertexColors = true;
    grupos.forEach((items, k) => instancias(C, roca(k, { musgo: true }), m, items, 1));
    decorar(C, "red_pesca", [{ x: 3, y: -0.6, z: -3.9, ry: 0.4 }, { x: 52, y: -0.6, z: -3.2, ry: 2.1 }], { semilla: 2 });
  }
  Object.assign(C.carril, { via: -3.6, tierra: -3.6, agua: 0 });
  C.sube = -0.6 - C.Y;
}
// Desierto de tiempos antiguos: acacias en vez de cactus americanos, un oasis con palmeras y tiendas de pelo de cabra.
function desiertoAntiguo(C) {
  bosque(C, 9, -3.4, -10, { especie: "acacia", semilla: 561, hA: 3, hB: 4.6, meca: 0.05 });
  bosque(C, 2, 2.8, 3.6, { especie: "acacia", semilla: 562, hA: 2.6, hB: 3.4, meca: 0.05 });
  if (C.epoca === "andina") return;
  oasis(C, 24, -8.5);
  if (C.puesta !== "ciudad_antigua") decorar(C, "tienda_beduina", [{ x: 52, z: -8.5, ry: 0.15 }, { x: 61, z: -10.8, ry: -0.25 }], { semilla: 1, tapa: true });
}
// ── Filtro de época (duro) ──────────────────────────────────────────────────
// En una historia de tiempos antiguos nada del siglo XXI llega a la escena: los lugares modernos se cambian por su par
// de época (LUGAR_EPOCA) y cada pieza del grafo pasa por PIEZA_EPOCA: se queda si es de época, se cambia por su par o
// no se dibuja. Ni un edificio, una banca de parque, una cerca de tablas, un poste ni un auto.
const LUGAR_EPOCA = { antigua: { calle: "ciudad_antigua", plaza: "ciudad_antigua", estadio: "ciudad_antigua", parque: "campo", carretera: "campo" },
  andina: { calle: "campo", plaza: "campo", estadio: "campo", parque: "campo", carretera: "campo" } };
// Las casas de piedra de la biblioteca (puerta de arco, aire medieval) se cambian por la casa de techo plano de aquí.
const CASA_PROPIA = new Set(["casa_piedra_antigua", "casa_nazaret", "casa_andina"]);
function casaPropia(C, semilla = 0) {
  const andina = C.epoca === "andina", F = FACHADAS[semilla % FACHADAS.length], D = 3.6;
  const muro = muroLiso(andina ? "#8f877a" : "#cbb795"), techo = mat(andina ? "#b39a5c" : "#b8a283", { roughness: 1, flatShading: andina });
  const g = new THREE.Group(), frente = fachada(C, F, andina, C.noche);
  g.add(malla(cajaUV(F.w, F.h, D, 1.6, true), [muro, muro, techo, muro, frente, muro], 0, F.h / 2, 0));
  if (andina) { const t = malla(new THREE.ConeGeometry(1, 1, 4, 1), techo, 0, F.h + 0.55, 0); t.rotation.y = Math.PI / 4; t.scale.set(F.w * 0.78, 1.1, D * 0.78); g.add(t); }
  else g.add(malla(cajaUV(F.w + 0.16, 0.28, D + 0.16, 1.6), muro, 0, F.h + 0.12, 0));
  return { grupo: g, tamano: [F.w, F.h + (andina ? 1.1 : 0.3), D], caja: new THREE.Box3(new THREE.Vector3(-F.w / 2, 0, -D / 2), new THREE.Vector3(F.w / 2, F.h, D / 2)) };
}
// ── Interiores de tiempos antiguos ─────────────────────────────────────────
// Una sala abierta hacia la cámara (como un pórtico): muro del fondo de piedra o de sillares con vanos, vigas de
// madera, techo visto desde abajo (de arriba no se ve: una cámara alta no queda tapada, y sí da sombra) y una luz cálida
// de lámparas de aceite. Lo que la llena depende de la clase (grafo.lugar.interior, recetario/puesta.py):
//   casa: esteras, mesa baja, poyo con lámparas, tinajas, molino de mano y telar · establo (o posada): pesebres, paja,
//   gavillas y leña · taller: banco de madera, yugo, herramientas, cántaros · templo: columnas de piedra, piso de losas,
//   candeleros, rollo en su atril, velo de lino · palacio: columnas, losas, trono, tapices y candeleros.
// Nada de muebles, lámparas, vidrios, sofás, pantallas ni pisos de baldosa modernos.
const ALTO_INTERIOR = { casa: 3.1, establo: 3.0, taller: 3.2, templo: 5.2, palacio: 4.8 };
let _texLosas = null;
function texLosas() {
  if (_texLosas) return _texLosas;
  _texLosas = textura(256, 256, (x, w, h) => {
    const azar = rng(611), tonos = ["#cbbd9f", "#d6c9ab", "#bfb193", "#c9b996", "#d2c4a2"];
    x.fillStyle = "#8f8268"; x.fillRect(0, 0, w, h);
    for (let fila = 0, y = 0; y < h; fila++) {
      const alto = 36 + azar() * 30;
      for (let xx = -(azar() * 30); xx < w; ) {
        const ancho = 40 + azar() * 46, c = tonos[Math.floor(azar() * tonos.length)];
        x.fillStyle = c; x.beginPath();
        const pts = [[xx + 2, y + 2 + azar() * 3], [xx + ancho - 2, y + 2 + azar() * 3], [xx + ancho - 2 - azar() * 3, y + alto - 2], [xx + 2 + azar() * 3, y + alto - 2]];
        pts.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill();
        x.fillStyle = "rgba(0,0,0,0.05)"; x.fillRect(xx + 6, y + alto * 0.55, ancho - 12, alto * 0.3);
        xx += ancho;
      }
      y += alto;
    }
  }, ANCHO / 3, (2 * ZF) / 3);
  return _texLosas;
}
// Muro de sillares (templo, palacio) o de piedra irregular (casa, establo, taller), con o sin vano de puerta.
function texMuroInterior(sillares, vano) {
  return textura(256, 256, (x, w, h) => {
    const azar = rng(sillares ? 621 : 622);
    if (sillares) {
      x.fillStyle = "#b5a78a"; x.fillRect(0, 0, w, h);
      for (let fila = 0, y = 0; y < h; fila++, y += 32) for (let xx = (fila % 2) * -40; xx < w; xx += 80) {
        x.fillStyle = ["#d8cbab", "#cfc1a0", "#e0d4b6", "#c8b996"][Math.floor(azar() * 4)];
        x.fillRect(xx + 2, y + 2, 76, 28);
      }
    } else {
      x.fillStyle = "#6d6352"; x.fillRect(0, 0, w, h);
      for (let y = 0; y < h + 10; ) {
        const alto = 16 + azar() * 18;
        for (let xx = -20; xx < w + 20; ) {
          const ancho = 22 + azar() * 34;
          x.fillStyle = ["#a8987a", "#b3a385", "#9b8c70", "#bcad8e", "#a39377"][Math.floor(azar() * 5)];
          x.beginPath(); x.ellipse(xx + ancho / 2, y + alto / 2, ancho / 2 + 1, alto / 2 + 1, (azar() - 0.5) * 0.3, 0, Math.PI * 2); x.fill();
          xx += ancho;
        }
        y += alto;
      }
      // revoque de barro a trozos
      x.fillStyle = "rgba(196,170,128,0.55)"; for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(azar() * w, azar() * h, 30 + azar() * 40, 20 + azar() * 30, 0, 0, Math.PI * 2); x.fill(); }
    }
    if (vano) {
      // vano recto con dintel de madera; adentro, penumbra (sin vidrio ni puerta moderna)
      x.fillStyle = "#5a4330"; x.fillRect(w * 0.32, h * 0.18, w * 0.36, h * 0.06);
      x.fillStyle = "#1e1812"; x.fillRect(w * 0.35, h * 0.24, w * 0.3, h * 0.76);
    }
  }, 1, 1);
}
function interiorAntiguo(C, clase) {
  const DEP = MIOS_EPOCA.depura || {};
  const andina = C.epoca === "andina", H = ALTO_INTERIOR[clase] || 3.1, Y = C.Y, ZM = -3.4, ZT = 1.5;
  const noble = clase === "templo" || clase === "palacio";
  C.huella = noble ? {} : { via: "tierra", tierra: "tierra" };
  // piso: tierra apisonada (o con paja en el establo); losas irregulares en el templo y el palacio
  if (noble) {
    const t = texLosas();
    plano(C, new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), -ZF, ZF, Y - 0.01);
    corre(C, t, 3);
    C.albedo = "#c9bb9b";
  } else if (!DEP.suelo) suelo(C, clase === "establo" ? "#8a7550" : "#8f7a5c", ["#7d6a4e", "#9c8868"], -ZF, ZF, Y - 0.02, 631, 6, { tipo: "tierra" });
  // muro del fondo: tramos de 4 m; uno de cada tres con vano
  const muros = [[], []];
  for (let i = 0, x = 2; x < LM; i++, x += 4) muros[i % 3 === 1 ? 1 : 0].push({ x, y: Y + H / 2, z: ZM, top: Y + H, r: 0.2 });
  muros.forEach((items, k) => instancias(C, cajaUV(4.02, H, 0.45, 4), new THREE.MeshStandardMaterial({ map: texMuroInterior(noble, k === 1), roughness: 0.95 }), items));
  // techo visto desde abajo (de arriba no se ve) y vigas de madera
  const techo = textura(256, 64, (x, w, h) => { x.fillStyle = andina ? "#8a7445" : "#6b4f34"; x.fillRect(0, 0, w, h); x.strokeStyle = andina ? "#6e5a32" : "#54402a"; x.lineWidth = 2; for (let i = 0; i < w; i += andina ? 5 : 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } }, ANCHO / 2, 1);
  const T = malla(new THREE.PlaneGeometry(ANCHO, ZT - ZM), new THREE.MeshStandardMaterial({ map: techo, roughness: 1 }), 0, Y + H, (ZT + ZM) / 2);
  T.rotation.x = Math.PI / 2;                       // la cara mira hacia abajo
  T.userData.sinAO = true;
  if (!DEP.techo) { C.escena.add(T); corre(C, techo, 2); }
  const vigas = [];
  for (let x = 0.6; x < LM; x += 1.35) vigas.push({ x, y: Y + H - 0.13, z: (ZT + ZM) / 2, top: Y + H, r: 0.15 });
  instancias(C, new THREE.BoxGeometry(0.2, 0.24, ZT - ZM + 0.3), mat("#4f3826", { roughness: 0.9 }), vigas);
  // frente: columnas de piedra (templo, palacio) o pies derechos de madera
  // (en la casa, el establo y el taller el techo descansa en el muro: sin pies derechos que tapen el primer plano)
  if (noble) {
    const cols = [], piedra = mat("#d6cab0", { roughness: 0.8 });
    for (let x = 2.5; x < LM; x += 5) cols.push({ x, y: Y + H / 2, z: ZT, sy: H, top: Y + H, r: 0.6 });
    instancias(C, new THREE.CylinderGeometry(0.27, 0.31, 1, 20), piedra, cols);
    instancias(C, new THREE.BoxGeometry(0.75, 0.22, 0.75), piedra, cols.map((c) => ({ ...c, y: Y + H - 0.11, sy: 1 })));
    instancias(C, new THREE.BoxGeometry(0.75, 0.16, 0.75), mat("#c9bc9c", { roughness: 0.85 }), cols.map((c) => ({ ...c, y: Y + 0.08, sy: 1 })));
  }
  // luz de lámparas de aceite (una luz puntual cálida, quieta junto al actor) y lámparas en el poyo o los candeleros
  const luz = new THREE.PointLight(col("#ffc98a"), C.noche ? 9 : 4.5, 11, 2);
  luz.position.set(0.8, Y + Math.min(H - 0.6, 2.6), -1.4);
  luz.castShadow = false;
  if (!DEP.luz) C.escena.add(luz);
  const cerca = (x0, n, paso) => Array.from({ length: n }, (_, i) => x0 + i * paso);
  const poyoLamparas = () => {
    const poyo = cerca(-7, 6, 5.5).map((x) => ({ x, y: Y + 0.22, z: ZM + 0.5, top: Y + 0.45, r: 0.5 }));
    instancias(C, cajaUV(2.4, 0.45, 0.55, 1), matPiedra("#a89a80"), poyo);
    const lamp = poyo.map((p, i) => ({ x: p.x + (i % 2 ? 0.6 : -0.5), y: Y + 0.45, z: ZM + 0.55, s: 2.2, ry: 1.2 }));
    decorar(C, "lampara_aceite", lamp, { semilla: 1, sombra: false });
    halos(C, lamp.map((l) => ({ x: l.x, y: Y + 0.72, z: l.z + 0.05, top: Y + 0.8 })), C.noche ? 1.4 : 0.8, "#ffb45a");
  };
  const esteras = (pos) => {
    const t = textura(64, 64, (x, w, h) => { x.fillStyle = "#c2a46a"; x.fillRect(0, 0, w, h); x.strokeStyle = "#9a7f4c"; x.lineWidth = 2; for (let i = 0; i < w; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } x.fillStyle = "#8a4a32"; x.fillRect(0, 4, w, 3); x.fillRect(0, h - 7, w, 3); });
    instancias(C, new THREE.BoxGeometry(1.7, 0.02, 1.1), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }), pos.map(([x, z, ry]) => ({ x, y: Y + 0.012, z, ry, top: Y + 0.05, r: 0.9 }))).userData.noProyecta = true;
  };
  const tela = (items, colores) => instancias(C, new THREE.BoxGeometry(1.5, H * 0.72, 0.04), mat("#ffffff", { roughness: 1 }), items.map((x, i) => ({ x, y: Y + H * 0.52, z: ZM + 0.26, color: colores[i % colores.length], top: Y + H, r: 0.3 })));
  if (clase === "casa") {
    poyoLamparas();
    esteras([[-2.6, -1.9, 0.1], [3.2, -2.1, -0.12], [12, -1.8, 0.05]]);
    decorar(C, "mesa_ultima_cena", [{ x: 5.5, z: -2.0, s: 0.6, ry: 0.05 }], { semilla: 1 });
    decorar(C, "tinaja", [{ x: -4.5, z: ZM + 0.6, ry: 0.4 }, { x: 9, z: ZM + 0.6, ry: 1 }], { semilla: 3 });
    decorar(C, "cantaro", [{ x: -3.9, z: ZM + 0.55, ry: 2 }, { x: 1.6, z: ZM + 0.6, ry: 0.4 }], { semilla: 4 });
    decorar(C, andina ? "olla_tres_piedras" : "molino_mano", [{ x: -1.6, z: -2.2, ry: 0.3 }], { semilla: 5 });
    if (!andina) decorar(C, "telar_antiguo", [{ x: 8.2, z: ZM + 0.5, ry: 0 }], { semilla: 6 });
  } else if (clase === "establo" && !DEP.props) {
    decorar(C, "pesebre_pasto", [{ x: 3.2, z: -2.3, ry: 0 }, { x: -5, z: -2.4, ry: 0.05 }], { semilla: 1 });
    decorar(C, "gavillas_pie", [{ x: -2.4, z: ZM + 0.6, ry: 0.3 }, { x: 6.4, z: ZM + 0.7, ry: 1.2 }], { semilla: 2 });
    decorar(C, "haz_lena", [{ x: 7.6, z: -2.6, ry: 0.4 }], { semilla: 3 });
    decorar(C, "lampara_aceite_asa", [{ x: 1.2, y: Y + 1.9, z: ZM + 0.3, s: 2.2 }], { semilla: 4, sombra: false });
    halos(C, [{ x: 1.2, y: Y + 2.0, z: ZM + 0.4, top: Y + 2.1 }], C.noche ? 1.6 : 0.9, "#ffb45a");
    siembra(C, "seca", 120, ZM + 0.4, 1.4, { semilla: 641, hA: 0.08, hB: 0.18, cerca: -1.5, alcance: 4, manchones: 0.5, evitar: [[0, 0.5]] });
  } else if (clase === "taller") {
    poyoLamparas();
    const banco = [{ x: 3.4, y: Y + 0.4, z: -2.2, ry: 0.05, top: Y + 0.8, r: 1 }];
    instancias(C, new THREE.BoxGeometry(2.2, 0.12, 0.8), mat("#8a6a45", { roughness: 0.85 }), banco.map((b) => ({ ...b, y: Y + 0.75 })));
    instancias(C, new THREE.BoxGeometry(0.12, 0.75, 0.7), mat("#6b4f34"), [-0.95, 0.95].map((d) => ({ x: 3.4 + d, y: Y + 0.37, z: -2.2, top: Y + 0.8, r: 0.3 })));
    decorar(C, "yugo", [{ x: 3.1, y: Y + 0.81, z: -2.25, ry: 0.1 }], { semilla: 1 });
    decorar(C, "martillo", [{ x: 4.1, y: Y + 0.81, z: -2.0, ry: 1.2 }], { semilla: 2, sombra: false });
    decorar(C, "haz_lena", [{ x: -3, z: -2.6, ry: 0.4 }, { x: 7.2, z: ZM + 0.6, ry: 1.4 }], { semilla: 3 });
    decorar(C, "cantaro", [{ x: -4.6, z: ZM + 0.55 }, { x: 0.4, z: ZM + 0.6, ry: 2 }], { semilla: 4 });
    if (!andina) decorar(C, "telar_antiguo", [{ x: -6.5, z: ZM + 0.5 }], { semilla: 5 });
  } else if (clase === "templo") {
    tela(cerca(-6, 4, 6), ["#3f508c", "#6e2f5a", "#a8432f", "#e8dcc2"]);   // velos de lino: azul, púrpura, carmesí y blanco
    decorar(C, "lampara_candelero", [{ x: -2.8, z: ZM + 0.8 }, { x: 4.4, z: ZM + 0.8 }], { semilla: 1 });
    halos(C, [-2.8, 4.4].map((x) => ({ x, y: Y + 1.45, z: ZM + 0.85, top: Y + 1.5 })), C.noche ? 1.6 : 1.0, "#ffbf66");
    decorar(C, "rollo_atril", [{ x: 1.0, z: -2.3, ry: -0.2 }], { semilla: 2 });
    decorar(C, "tinaja_piedra", [{ x: -5.2, z: ZM + 0.6 }, { x: 7.6, z: ZM + 0.6, ry: 1 }], { semilla: 3 });
  } else if (clase === "palacio") {
    tela(cerca(-7.5, 4, 5), ["#8a2332", "#2c3e7a", "#8a2332", "#5b2a6e"]);   // tapices
    decorar(C, "trono_rey", [{ x: 2.2, z: ZM + 0.75 }], { semilla: 1 });
    const alfombra = textura(64, 128, (x, w, h) => { x.fillStyle = "#7a2230"; x.fillRect(0, 0, w, h); x.strokeStyle = "#cf9e32"; x.lineWidth = 3; x.strokeRect(5, 5, w - 10, h - 10); });
    instancias(C, new THREE.BoxGeometry(1.6, 0.015, 3.2), new THREE.MeshStandardMaterial({ map: alfombra, roughness: 1 }), [{ x: 2.2, y: Y + 0.01, z: -1.6, top: Y + 0.03, r: 1 }]).userData.noProyecta = true;
    decorar(C, "lampara_candelero", [{ x: 0.4, z: ZM + 0.8 }, { x: 4.0, z: ZM + 0.8 }], { semilla: 2 });
    halos(C, [0.4, 4.0].map((x) => ({ x, y: Y + 1.45, z: ZM + 0.85, top: Y + 1.5 })), C.noche ? 1.6 : 1.0, "#ffbf66");
    decorar(C, "vasija_almacen", [{ x: -4.2, z: ZM + 0.6 }, { x: 7.4, z: ZM + 0.6, ry: 0.6 }], { semilla: 3 });
    decorar(C, "jarra_palangana", [{ x: -2.4, z: -2.4, ry: 0.3 }], { semilla: 4 });
  }
  // afuera, por el lado abierto: el patio y los cerros (los ven las cámaras que miran a lo largo)
  cerros(C, -26, -60, 12, 651, { capa: 0.25, picos: 4, colores: andina ? {} : { pasto: "#8a8a5a", seco: "#a49a6a" } });
  Object.assign(C.carril, { via: 0, tierra: 0 });
  C.techo = Y + H;
}
// El tramo de pirca de la biblioteca (gris con manchas blancas) se dibuja con el muro de piedra seca de aquí.
function pircaPropia() {
  const h = 0.72, g = new THREE.Group();
  g.add(malla(cajaUV(2.9, h, 0.5, 1.1), new THREE.MeshStandardMaterial({ map: texPirca(), roughness: 0.95 }), 0, h / 2, 0));
  return { grupo: g, tamano: [2.9, h, 0.5], caja: new THREE.Box3(new THREE.Vector3(-1.45, 0, -0.25), new THREE.Vector3(1.45, h, 0.25)) };
}
// Ventanas encendidas lejanas (de noche): un rectángulo cálido y su halo; sin luz puntual (cuesta poco).
function ventanasCalidas(C, items, capa = 0.6) {
  if (!C.noche || !items.length) return;
  instancias(C, new THREE.PlaneGeometry(0.5, 0.6), new THREE.MeshBasicMaterial({ color: col("#ffb860").multiplyScalar(1.8), toneMapped: true }), items, capa).userData.noProyecta = true;
  const halosIt = items.map((it) => ({ ...it, z: it.z + 0.05 }));
  const tex = texDisco();
  instancias(C, new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: tex, color: col("#ff9a3c"), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }), halosIt, capa).userData.sinAO = true;
}

// ── 1. LUGARES ────────────────────────────────────────────────────────────
// Cada lugar arma suelo, agua, vía y decorado, y deja dicho dónde va cada clase de actor:
// C.carril = {via, tierra, agua}, C.sube (altura extra del carril de a pie), C.agua (nivel), C.borde (sardinel para estacionar).
const VERDES = ["#2f6b34", "#3f7f3a", "#285c2e", "#4b8a3f"];
const VERDE_LEJOS = ["#3c5529", "#47602f", "#33492a", "#52683a"];   // matas de los cerros lejanos
const LUGARES = {
  carretera(C) {
    C.huella = { tierra: "tierra" };
    suelo(C, "#646f3f", ["#5d8a43"], -ZF, ZF, C.Y - 0.02, 31);
    pista(C, 0, 4.2, C.Y);
    // berma de tierra con piedritas: el asfalto la tapa por dentro (borde recto) y se deshace en el pasto por fuera
    sendero(C, 2.85, 1.3, "#8a7e6c", "tierra", 3, C.Y - 0.006);
    postes(C, -2.4, 4); postes(C, 3.55, 4);
    siembra(C, "pasto", 230, -2.5, -12, { semilla: 301, hA: 0.25, hB: 0.6, cerca: -2.5, alcance: 5 });
    siembra(C, "pasto", 120, 3.7, 9, { semilla: 302, hA: 0.25, hB: 0.55, cerca: 3.7, alcance: 4 });
    siembra(C, "flor", 32, -2.7, -8, { semilla: 306, hA: 0.3, hB: 0.45, cerca: -2.7, alcance: 3, manchones: 1, colores: ["#f2c14e", "#f4f1ea", "#9b6bd6"] });
    siembra(C, "piedrita", 46, 2.3, 3.45, { semilla: 307, hA: 0.03, hB: 0.07, manchones: 0.3, cerca: 2.85, alcance: 2, colores: ["#8a7e6c"] });
    bosque(C, 22, -3.2, -9, { especie: "arbusto", semilla: 304, hA: 0.7, hB: 1.6 });
    // horizonte abierto: pocos árboles y lejos (al atardecer, el sol bajo y el cielo son la mitad del cuadro)
    bosque(C, 12, -10, -26, { especie: "frondoso", semilla: 3, hA: 3, hB: 5.5 });
    bosque(C, 6, -14, -28, { especie: "pino", semilla: 305, hA: 4, hB: 7 });
    siembraRelieve(C, cerros(C, -28, -52, 4, 7, { capa: 0.3, picos: 4 }), "arbusto", 60, { semilla: 308, hA: 0.5, hB: 1.2, ancho: 1.5, tintes: VERDE_LEJOS });
    cerros(C, -50, -98, 12, 8, { capa: 0.2, estilo: "montana", picos: 5, roca: 0.5 });
    Object.assign(C.carril, { via: 1.05, tierra: 2.75 });
    C.borde = 3.35;
    C.cascadas = true;
    C.telon = { alto: 16, semilla: 9, estilo: "montana", picos: 4, roca: 0.5 };
  },
  calle(C) {
    suelo(C, "#a3a7ad", ["#8f949b", "#b5b9bf"], -ZF, ZF, C.Y - 0.02, 32, 6, { tipo: "concreto" });
    pista(C, 0, 4.2, C.Y);
    const vereda = (x, w, h) => { x.fillStyle = "#cbc7bf"; x.fillRect(0, 0, w, h); x.strokeStyle = "#a9a49a"; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); } };
    [-2.9, 2.9].forEach((z) => { C.escena.add(malla(new THREE.BoxGeometry(ANCHO, 0.16, 1.6), mat("#bdb8af", { roughness: 0.9 }), 0, C.Y + 0.08, z)); franja(C, z, 1.6, C.Y + 0.161, vereda, 4, 0.9, "vereda", "#cbc7bf"); });
    edificios(C, 24, -5.4, -7, ["#8fa3b8", "#c7b299", "#a7b3a0", "#b98f7a", "#9aa5c4", "#d1c4a5"]);
    faroles(C, -2.5, 8, C.Y + 0.16); faroles(C, 3.55, 8, C.Y + 0.16);
    Object.assign(C.carril, { via: 1.05, tierra: 2.75 });
    C.sube = 0.16;
    C.borde = 2.1;
  },
  parque(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#56703a", ["#6aa84f"], -ZF, ZF, C.Y - 0.02, 33);
    sendero(C, 0, 2.4, "#a39479");
    bancas(C, -1.75, 12, 0);
    faroles(C, -1.45, 12, C.Y, 2.4);
    siembra(C, "flor", 110, -2.35, -3.7, { semilla: 34, hA: 0.3, hB: 0.5, cerca: -2.4, alcance: 3, manchones: 0.85, colores: ["#d8343f", "#f2c14e", "#f09ab8", "#f4f1ea", "#9b6bd6", "#ef7f3a"] });
    siembra(C, "pasto", 90, 1.6, 6, { semilla: 311, hA: 0.15, hB: 0.3, cerca: 1.6, alcance: 3 });
    siembra(C, "piedrita", 30, -1.35, 1.35, { semilla: 313, hA: 0.02, hB: 0.05, evitar: [[0, 0.8]], manchones: 0.2, colores: ["#a39479"] });
    bosque(C, 26, -3.8, -7, { especie: "arbusto", semilla: 312, hA: 0.8, hB: 1.5 });
    bosque(C, 30, -5, -19, { especie: "frondoso", semilla: 8, hA: 3.4, hB: 6.2 });
    cerros(C, -30, -62, 7, 9, { capa: 0.25, picos: 4 });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.telon = { alto: 10, semilla: 10, estilo: "cerro", picos: 4 };
  },
  plaza(C) {
    const adoquin = texMotas("#c9bfae", ["#b3a894", "#ddd3c2"], 35, ANCHO / 4, (2 * ZF) / 4, 300);
    adoquin.image.getContext("2d").strokeStyle = "#a89c87";
    const cx = adoquin.image.getContext("2d"); cx.lineWidth = 3; for (let i = 0; i <= 8; i++) { cx.beginPath(); cx.moveTo(i * 32, 0); cx.lineTo(i * 32, 256); cx.stroke(); cx.beginPath(); cx.moveTo(0, i * 32); cx.lineTo(256, i * 32); cx.stroke(); }
    C.albedo = "#c9bfae";
    plano(C, materialSuelo(C, "adoquin", () => new THREE.MeshStandardMaterial({ map: adoquin, roughness: 0.9 }), { repetir: [ANCHO / 4, (2 * ZF) / 4], baldosa: 4, color: "#c9bfae" }), -ZF, ZF, C.Y - 0.01);
    fuente(C, 0, -4.6); fuente(C, LM / 2, -4.6);
    edificios(C, 22, -10, -11.5, ["#f2d16b", "#f4f1ea", "#9cc3d5", "#e9a76b", "#f4f1ea", "#c7d9a7"], 4, 7.5, 36);
    bancas(C, -2.1, 10, 5);
    faroles(C, -2.6, 10, C.Y, 3.2);
    bosque(C, 12, -7, -8.5, { especie: "frondoso", semilla: 37, hA: 3.5, hB: 5 });
    Object.assign(C.carril, { via: 1.2, tierra: 0.8 });
  },
  campo(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#646d3f", ["#6a9248"], -3.5, ZF, C.Y - 0.02, 38);
    const chacra = textura(256, 256, (x, w, h) => {
      const tonos = ["#6f7f42", "#a89a58", "#566e36", "#8b9650", "#7d6648"];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        x.fillStyle = tonos[(i * 2 + j * 3) % tonos.length]; x.fillRect(i * 64, j * 64, 64, 64);
        x.strokeStyle = "rgba(40,50,20,0.25)"; x.lineWidth = 2; for (let k = 4; k < 64; k += 8) { x.beginPath(); x.moveTo(i * 64, j * 64 + k); x.lineTo(i * 64 + 64, j * 64 + k); x.stroke(); }
      }
    }, ANCHO / 24, (ZF - 3.5) / 24);
    plano(C, new THREE.MeshStandardMaterial({ map: chacra, roughness: 1 }), -ZF, -3.5, C.Y - 0.02);
    corre(C, chacra, 24);
    sendero(C, 0, 3, "#7c6a52");
    if (C.antiguo) campoAntiguo(C);
    else {
      postes(C, -2.2, 2.5, "#8a6a45", 1.0);
      [0.35, 0.75].forEach((h) => C.escena.add(malla(new THREE.BoxGeometry(ANCHO, 0.07, 0.05), mat("#8a6a45"), 0, C.Y + h, -2.2)));
      casaCampo(C, 9, -9); casaCampo(C, 57, -11, "#f2e6c9", "#8a3b2a");
      const azar = rng(39), parvas = [];
      for (let i = 0; i < 12; i++) parvas.push({ x: azar() * LM, y: C.Y + 0.5, z: -5 - azar() * 6, sx: 0.6, sy: 1, sz: 0.6 });
      instancias(C, new THREE.ConeGeometry(1, 1.1, 10), mat("#c9a24a", { flatShading: true }), parvas);
    }
    siembra(C, "pasto", 200, 1.8, 9, { semilla: 321, hA: 0.3, hB: 0.65, cerca: 1.8, alcance: 4 });
    siembra(C, "pasto", 90, -1.8, -3.4, { semilla: 322, hA: 0.3, hB: 0.6, cerca: -1.8, alcance: 3, manchones: 0.5 });
    siembra(C, C.epoca === "andina" ? "ichu" : "flor", 50, 1.9, 7, { semilla: 323, hA: 0.3, hB: 0.45, cerca: 2, alcance: 3, manchones: 1, colores: C.epoca === "andina" ? undefined : ["#f2c14e", "#f4f1ea", "#d8343f", "#9b6bd6"] });
    siembra(C, "piedrita", 44, -1.7, 1.7, { semilla: 324, hA: 0.025, hB: 0.07, evitar: [[0, 0.9]], manchones: 0.3, colores: ["#7c6a52"] });
    bosque(C, 16, -13, -26, { especie: C.epoca === "antigua" ? "olivo" : C.epoca === "andina" ? "arbusto" : "frondoso", semilla: 40, hA: C.epoca === "andina" ? 1.6 : 3, hB: C.epoca === "andina" ? 3 : 5.5 });
    siembraRelieve(C, cerros(C, -26, -56, 12, 41, { capa: 0.25, picos: 4 }), "arbusto", 90, { semilla: 325, hA: 0.6, hB: 1.6, ancho: 1.5, tintes: VERDE_LEJOS });
    cerros(C, -50, -90, 28, 42, { capa: 0.18, estilo: "montana", picos: 5, roca: 0.5 });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.cascadas = true;
    C.telon = { alto: 26, semilla: 43, estilo: "montana", picos: 4, roca: 0.5 };
  },
  playa(C) {
    C.huella = { via: "arena", tierra: "arena" };
    suelo(C, "#cbb58e", ["#d8bf88"], -2.6, ZF, C.Y, 42, 6, { tipo: "arena" });
    // bajo el agua de la orilla sigue la arena: el agua se aclara y se transparenta en los últimos metros
    plano(C, materialSuelo(C, "arena", () => mat("#a8926c", { roughness: 1 }), { repetir: [ANCHO / 4, 2], baldosa: 4, color: "#a8926c" }), -10.5, -2.4, C.Y - 0.3);
    agua(C, C.Y - 0.03, -ZF, -2.4, { flujo: 0.12, orilla: { z: -2.4, ancho: 5.5, tierra: 1 }, bajo: "#3aa39c" });
    // orilla: arena mojada más oscura, espuma que va y viene y un encaje más suelto mar adentro
    mojado(C, -1.7, -2.62, C.Y + 0.003, 0.3);
    orilla(C, -2.8, C.Y + 0.006, 1.2, { tierra: 1, ola: 0.9, vaiven: 0.25, opacidad: 1 });
    orilla(C, -3.9, C.Y - 0.02, 1.6, { tierra: 1, ola: 0.7, vaiven: 0.5, opacidad: 0.45, baldosa: 11 });
    if (C.epoca !== "andina") { palmera(C, 4, -1.4, 5.2, 1, 0); palmera(C, 38, -1.8, 4.6, 1, 1); palmera(C, 70, -1.2, 5.6, 1, 2); palmera(C, 86, -1.6, 4.4, 1, 1); }
    if (C.antiguo) {
      // barcas de madera varadas en la arena y redes tendidas a secar (andina: caballitos de totora)
      if (C.epoca === "andina") decorar(C, "caballito_totora", [{ x: 16, z: -1.5, ry: 1.4 }, { x: 19, z: -1.9, ry: 1.7 }, { x: 58, z: -1.4, ry: 1.5 }], { semilla: 1 });
      else decorar(C, "bote_remos_antiguo", [{ x: 5, z: -1.8, ry: 0.3 }, { x: 58, z: -1.5, ry: -0.4 }], { semilla: 1 });
      decorar(C, "red_tendida", [{ x: -6, z: -0.7, ry: 0.1 }, { x: 30, z: -0.6, ry: 0.1 }, { x: 74, z: -0.8, ry: -0.15 }], { semilla: 2 });
      decorar(C, "red_pesca", [{ x: 2.6, z: -0.9, ry: 0.6 }, { x: 61, z: -0.6, ry: 2 }], { semilla: 3 });
    } else {
      const azar = rng(43), toldos = [], palos = [];
      for (let i = 0; i < 4; i++) { const x = 14 + i * 21 + azar() * 4, z = -0.9 - azar() * 0.9; toldos.push({ x, y: C.Y + 1.75, z, color: ["#d8343f", "#2b6cd9", "#f2c14e", "#2a9d8f"][i] }); palos.push({ x, y: C.Y + 0.9, z }); }
      instancias(C, new THREE.ConeGeometry(1.1, 0.45, 12), mat("#ffffff", { roughness: 0.7 }), toldos);
      instancias(C, new THREE.CylinderGeometry(0.03, 0.03, 1.8, 6), mat("#f4f4ef"), palos);
    }
    siembra(C, "seca", 50, 3.5, 10, { semilla: 331, hA: 0.25, hB: 0.5, cerca: 3.5, alcance: 4 });
    siembra(C, "piedrita", 46, -1.5, 0.1, { semilla: 332, hA: 0.015, hB: 0.045, cerca: -1.5, alcance: 1.2, manchones: 0.5, colores: ["#d9cdb8"] });   // conchas y piedritas que dejó la ola
    cerros(C, -36, -70, 10, 44, { capa: 0.25, picos: 3, y: C.Y - 0.4, colores: { pasto: "#5f6a40", seco: "#857a55" } });
    Object.assign(C.carril, { via: 0.6, tierra: 0.6, agua: -7 });
  },
  mar(C) {
    agua(C, -1.05, -ZF, ZF);
    if (C.antiguo) return marAntiguo(C);
    const azar = rng(44), boyas = [], luces2 = [], aros = [];
    for (let i = 0; i < 10; i++) { const x = i * (LM / 10) + azar() * 3, z = i % 2 ? -6.5 : -9.5; boyas.push({ x, y: -0.95, z, color: i % 2 ? "#e63946" : "#f4f4ef" }); luces2.push({ x, y: -0.6, z }); }
    instancias(C, new THREE.CylinderGeometry(0.18, 0.24, 0.5, 12), mat("#ffffff"), boyas);
    instancias(C, new THREE.SphereGeometry(0.08, 8, 6), matLampara(C, "#ffd166", "#ffb703"), luces2);
    // la costa queda lejos: casi no se mueve mientras el bote avanza (las boyas y el muelle dan la velocidad)
    cerros(C, -30, -64, 7, 45, { capa: CAPA_COSTA, picos: 4, y: -1.4, colores: { pasto: "#56653c", seco: "#7a7552" } });
    C.alFinal.push((info) => faroCosta(C, info));
    // Muelle de tablas para quien va a pie (o en ruedas) sobre el mar.
    const tablas = (x, w, h) => { x.fillStyle = "#a57a4f"; x.fillRect(0, 0, w, h); x.fillStyle = "#7f5a37"; for (let i = 0; i < 8; i++) x.fillRect(i * 32, 0, 3, h); };
    franja(C, -3.6, 2, -0.6, tablas, 2, 0.9, "madera", "#a57a4f");
    const pilotes = [];
    for (let x = 0; x < LM; x += 3) [-4.5, -2.7].forEach((z) => { pilotes.push({ x, y: -0.95, z }); aros.push({ x, y: -1.035, z, s: 0.5 + azar() * 0.2, ry: azar() * 6.28 }); });
    instancias(C, new THREE.CylinderGeometry(0.09, 0.09, 0.8, 8), mat("#6b4a2f"), pilotes);
    // espuma alrededor de cada pilote
    const anillo = textura(64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, w * 0.12, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(0.45, "rgba(255,255,255,0.5)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
    anillo.wrapS = anillo.wrapT = THREE.ClampToEdgeWrapping;
    instancias(C, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: anillo, transparent: true, depthWrite: false, roughness: 0.6 }), aros).userData.sinAO = true;
    Object.assign(C.carril, { via: -3.6, tierra: -3.6, agua: 0 });
    C.sube = -0.6 - C.Y;
  },
  rio(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#55703a", ["#5d8a43"], 1.5, ZF, C.Y, 46);
    suelo(C, "#55703a", ["#5d8a43"], -ZF, -2.5, C.Y, 47);
    agua(C, -1.42, -3.2, 2.2, { color: C.noche ? "#173a52" : "#3d8fa8", linea: C.noche ? "#3f7a98" : "#9fd6e2", flujo: 0.9, tono: "#0d3338", fuerza: 1.1, opacidad: 0.93 });
    plano(C, materialSuelo(C, "tierra", () => mat("#6b5a3e", { roughness: 1 }), { repetir: [ANCHO / 6, 1], color: "#5a4a36" }), -3.4, 2.4, -1.6);
    orilla(C, 1.22, -1.41, 0.5, { tierra: 1, flujo: 0.9, baldosa: 5, opacidad: 0.5 });
    orilla(C, -2.35, -1.41, 0.5, { tierra: -1, flujo: 0.9, baldosa: 5, opacidad: 0.45 });
    rocas(C, 60, 1.3, 1.95, ["#857f72", "#9c9384", "#6f6a5e"], 0.15, 0.4, 48, 1, { musgo: true });
    rocas(C, 50, -2.3, -2.9, ["#857f72", "#9c9384", "#6f6a5e"], 0.15, 0.45, 49, 1, { musgo: true });
    matas(C, "totora", 70, 1.6, 2.0, { semilla: 50, hA: 0.6, hB: 1.1, meca: 0.6 });
    matas(C, "totora", 70, -2.5, -3.0, { semilla: 51, hA: 0.6, hB: 1.2, meca: 0.6 });
    siembra(C, "pasto", 140, 3.8, 9, { semilla: 341, hA: 0.25, hB: 0.55, cerca: 3.8, alcance: 4 });
    siembra(C, "flor", 30, 3.8, 7, { semilla: 343, hA: 0.3, hB: 0.45, cerca: 3.8, alcance: 3, manchones: 1, colores: ["#f2c14e", "#f4f1ea", "#9b6bd6"] });
    sendero(C, 2.9, 1.5, "#8a7a62");
    bosque(C, 22, -3.5, -7, { especie: "arbusto", semilla: 342, hA: 0.8, hB: 1.6 });
    bosque(C, 36, -5, -18, { especie: "frondoso", semilla: 51, hA: 3, hB: 6 });
    siembraRelieve(C, cerros(C, -28, -60, 12, 52, { capa: 0.25, picos: 4 }), "arbusto", 70, { semilla: 344, hA: 0.6, hB: 1.6, ancho: 1.5, tintes: VERDE_LEJOS });
    Object.assign(C.carril, { via: 2.9, tierra: 2.9, agua: -0.5 });
    C.telon = { alto: 14, semilla: 53, estilo: "cerro", picos: 4 };
  },
  lago(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#5a6b3e", ["#5d8a43"], 1.4, ZF, C.Y, 53);
    agua(C, -1.35, -ZF, 1.6, { calma: true, color: C.noche ? "#14304f" : "#4f93b8", linea: C.noche ? "#2f5c88" : "#a9d4ea", flujo: 0.06, tono: "#0a2d36", orilla: { z: 1.6, ancho: 1.6, tierra: 1 }, bajo: "#245a55" });
    plano(C, materialSuelo(C, "tierra", () => mat("#6b5a3e", { roughness: 1 }), { repetir: [ANCHO / 3, 1], baldosa: 3, color: "#6f6048" }), -1.2, 1.6, -1.62);
    sendero(C, 1.9, 0.9, "#9a8b72", "tierra", 3, C.Y + 0.004);
    mojado(C, 2.2, 1.3, C.Y + 0.008, 0.22);
    orilla(C, 1.22, -1.34, 0.5, { tierra: 1, ola: 0.6, vaiven: 0.06, opacidad: 0.75, baldosa: 9 });
    const azar = rng(54), hojas = [];
    for (let i = 0; i < 26; i++) hojas.push({ x: azar() * LM, y: -1.33, z: -3.6 - azar() * 6, sx: 0.35 + azar() * 0.2, sy: 1, sz: 0.35 + azar() * 0.2 });
    matas(C, "totora", 70, 0.95, 1.4, { semilla: 54, y: -1.36, hA: 0.9, hB: 1.6, meca: 0.6 });
    instancias(C, new THREE.CylinderGeometry(1, 1, 0.02, 12), mat("#3f6a30", { roughness: 0.6 }), hojas);
    siembra(C, "pasto", 140, 2.6, 9, { semilla: 351, hA: 0.25, hB: 0.55, cerca: 2.6, alcance: 4 });
    siembra(C, "piedrita", 40, 1.45, 2.4, { semilla: 352, hA: 0.02, hB: 0.06, manchones: 0.3, colores: ["#9a8b72"] });
    // orilla de enfrente: lomas con bosque al pie y, detrás, la cordillera nevada
    cerros(C, -26, -58, 14, 56, { capa: 0.3, picos: 4, y: -1.42, colores: { bosque: "#22381f" } });
    bosque(C, 40, -26.2, -29, { especie: "pino", semilla: 55, hA: 5, hB: 9, capa: 0.3, y: -1.38 });
    cerros(C, -52, -96, 38, 57, { capa: 0.18, estilo: "montana", picos: 5, nieve: 0.58, roca: 0.35 });
    if (C.antiguo) {
      // barcas de madera amarradas cerca de la orilla y redes en la tierra (andina: caballitos de totora y andenes)
      const y = -1.35;
      if (C.epoca === "andina") {
        decorar(C, "caballito_totora", [{ x: 4, y: y - 0.25, z: -2.6, ry: 1.5 }, { x: 15, y: y - 0.25, z: -3.4, ry: 1.3 }, { x: 54, y: y - 0.25, z: -2.8, ry: 1.7 }], { semilla: 1, meca: 0.15 });
        andenes(C, 30, -12, { n: 4, largo: 18, capa: 0.3 });
      } else decorar(C, "bote_remos_antiguo", [{ x: 4.5, y: y - 0.3, z: -2.9, ry: 0.25 }, { x: 55, y: y - 0.3, z: -3.2, ry: -0.35 }], { semilla: 1, meca: 0.15 });
      decorar(C, "red_pesca", [{ x: -3.2, z: 1.75, ry: 0.5 }, { x: 58, z: 1.7, ry: 2.2 }], { semilla: 2 });
    }
    Object.assign(C.carril, { via: 2.7, tierra: 2.7, agua: -2.2 });
    C.telon = { alto: 40, semilla: 58, estilo: "montana", picos: 4, nieve: 0.55, roca: 0.35, cerca: 70 };
  },
  montana(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#6c6a48", ["#6f7a52"], -ZF, ZF, C.Y - 0.02, 57, 6, { tipo: "pasto" });
    sendero(C, 0, 3, "#8a7c66");
    // puna: ichu en matas, piedras, queñuales sueltos y arbustos; detrás, lomas y la cordillera con nieve
    siembra(C, "ichu", 230, -1.9, -13, { semilla: 361, hA: 0.45, hB: 0.95, cerca: -1.9, alcance: 6, manchones: 0.6 });
    siembra(C, "ichu", 120, 1.9, 9, { semilla: 362, hA: 0.45, hB: 0.9, cerca: 1.9, alcance: 4, manchones: 0.6 });
    siembra(C, "piedrita", 60, -1.9, 1.9, { semilla: 364, hA: 0.025, hB: 0.08, evitar: [[0, 0.9]], manchones: 0.3, colores: ["#8a8577"] });
    rocas(C, 30, -2.2, -9, ["#8a8577", "#9c9384", "#77736a"], 0.2, 0.9, 61);
    rocas(C, 12, 2.2, 7, ["#8a8577", "#9c9384", "#77736a"], 0.15, 0.5, 62);
    bosque(C, 14, -4, -10, { especie: "arbusto", semilla: 363, hA: 0.6, hB: 1.3, tintes: ["#e8e4c8", "#dcdcc0", "#f0ecd0"] });
    bosque(C, 9, -6, -13, { especie: "frondoso", semilla: 60, hA: 2.6, hB: 4.2, tintes: ["#d8dcc0", "#e4e4c8", "#cfd6bc"] });
    if (!C.antiguo) postes(C, 1.75, 6, "#f4f4ef", 0.6);
    else {
      pircas(C, -2.6, { semilla: 521, huecos: 0.35 });
      if (C.epoca === "andina") andenes(C, 40, -12, { n: 5, largo: 20, capa: 0.45 });
      if (C.puesta === "ciudad_antigua" || C.puesta === "interior_casa") casasAntiguas(C, 5, -6, -9, { semilla: 522, hueco: 9 });
    }
    if (C.cuento && C.noche && !C.antiguo) casasAntiguas(C, 1, -13, -14, { x0: 30, semilla: 523, capa: 0.6 });   // de noche, una casa lejana con la puerta encendida
    const puna = { pasto: "#6d6a47", seco: "#8a7d52", roca: "#706960", rocaOscura: "#4e4842" };
    const lomas = cerros(C, -15, -36, 5, 58, { capa: 0.45, estilo: "montana", picos: 4, roca: 0.55, subida: 0.3, dx: 1.4, colores: puna });
    siembraRelieve(C, lomas, "ichu", 110, { semilla: 365, hA: 0.5, hB: 1.0, pendiente: 0.4, hasta: 0.75 });
    siembraRelieve(C, lomas, "piedrita", 26, { semilla: 366, hA: 0.15, hB: 0.5, pendiente: 0.5, hasta: 0.9, manchones: 0.3, colores: ["#8a8577"] });
    cerros(C, -34, -95, 24, 59, { capa: 0.2, estilo: "montana", picos: 5, nieve: 0.55, roca: 0.35, colores: puna });
    Object.assign(C.carril, { via: 0.6, tierra: 0 });
    C.cascadas = true;
    // al frente del camino, la cordillera nevada (para las cámaras que miran a lo largo)
    C.telon = { alto: 40, semilla: 60, estilo: "montana", picos: 3, nieve: 0.3, roca: 0.3, subida: 0.45, cerca: 66, lejos: 176, L: 150, dx: 3.5, nievePend: [0.8, 1.4], colores: { ...puna, bosque: "#5f5c40", nieve: "#ffffff" } };
  },
  desierto(C) {
    C.huella = { via: "arena", tierra: "arena" };
    suelo(C, "#c9a877", ["#d4b07a"], -ZF, ZF, C.Y - 0.02, 62, 6, { tipo: "duna" });
    sendero(C, 0, 3, "#ad8f69", "duna", 5);
    const arena = { pasto: "#cfac78", seco: "#c39e6b", roca: "#a8875e", rocaOscura: "#8a6c4a", bosque: "#c7a472" };
    const dunas = cerros(C, -5, -24, 3.2, 63, { capa: 0.6, estilo: "duna", picos: 5, roca: 2, subida: 0.25, dx: 1, colores: arena });
    siembraRelieve(C, dunas, "seca", 60, { semilla: 373, hA: 0.3, hB: 0.65, pendiente: 0.3, hasta: 0.85, manchones: 0.8 });
    siembraRelieve(C, dunas, "piedrita", 20, { semilla: 374, hA: 0.08, hB: 0.3, pendiente: 0.35, hasta: 0.6, manchones: 0.3, colores: ["#a87f58"] });
    cerros(C, -22, -70, 12, 64, { capa: 0.25, estilo: "duna", picos: 4, roca: 2, colores: arena });
    if (C.antiguo) desiertoAntiguo(C);
    else {
      const azar = rng(63), troncos = [], brazos = [];
      for (let i = 0; i < 16; i++) {
        const x = azar() * LM, z = (i % 4 === 0 ? 2.3 + azar() : -2.6 - azar() * 3), h = 1.4 + azar() * 1.4;
        troncos.push({ x, y: C.Y + h / 2, z, sx: 1, sy: h / 1.4, sz: 1 });
        [-1, 1].forEach((s, k) => { if (azar() > 0.25) brazos.push({ x: x + s * 0.32, y: C.Y + h * (0.45 + k * 0.15) + 0.25, z, sx: 0.7, sy: 0.45 + azar() * 0.3, sz: 0.7 }); });
      }
      instancias(C, new THREE.CapsuleGeometry(0.2, 1.1, 4, 10), mat("#56703e", { roughness: 0.8 }), troncos);
      instancias(C, new THREE.CapsuleGeometry(0.15, 0.6, 4, 8), mat("#5f7a44", { roughness: 0.8 }), brazos);
    }
    rocas(C, 18, -2.5, -6, ["#a87f58", "#b9875a", "#94704e"], 0.2, 0.7, 64);
    siembra(C, "seca", 60, -2, -6, { semilla: 371, hA: 0.3, hB: 0.6, cerca: -2, alcance: 3, manchones: 0.85 });
    siembra(C, "seca", 30, 2, 7, { semilla: 372, hA: 0.3, hB: 0.6, cerca: 2, alcance: 3, manchones: 0.85 });
    siembra(C, "piedrita", 50, -4, 4, { semilla: 375, hA: 0.02, hB: 0.07, evitar: [[0, 1.2]], manchones: 0.5, colores: ["#a87f58"] });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.cascadas = true;
    C.telon = { alto: 15, semilla: 65, estilo: "duna", picos: 3, roca: 2, colores: arena };
  },
  // Ciudad de tiempos bíblicos (Belén, Jericó, Jerusalén): calle de tierra apisonada, casas de piedra y adobe de techo
  // plano, la puerta de la ciudad, un mercado con toldos y tinajas, palmeras y un pozo. Sin cactus.
  ciudad_antigua(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#b39874", ["#a88c66"], -ZF, ZF, C.Y - 0.02, 81, 6, { tipo: "tierra" });
    sendero(C, 0, 4.6, "#a48a68", "tierra", 3);
    casasAntiguas(C, 16, -7.2, -8.4, { semilla: 582, hueco: 3 });
    casasAntiguas(C, 12, -13.5, -16, { semilla: 583, hueco: 4, x0: 2 });
    mercado(C, 16, -3.4, 3, 584);
    mercado(C, 63, -3.5, 2, 585);
    decorar(C, "puerta_ciudad", [{ x: 44, z: -16, ry: 0 }], { semilla: 1, tapa: true });
    decorar(C, "muro_piedra", [-1, 1].flatMap((s) => [7.6, 13.5, 19.4].map((d) => ({ x: 44 + s * d, z: -16.2, ry: 0 }))), { semilla: 2, sombra: false });
    palmera(C, 9, -4.0, 5.6, 1, 0); palmera(C, 37, -4.2, 6.2, 1, 2); palmera(C, 82, -3.9, 5.0, 1, 1);
    decorar(C, "pozo_piedra", [{ x: 72, z: -3.6, ry: 0.3 }], { semilla: 3 });
    siembra(C, "seca", 40, 2.6, 8, { semilla: 586, hA: 0.2, hB: 0.45, cerca: 2.6, alcance: 3, manchones: 0.85 });
    siembra(C, "piedrita", 50, -2.6, 2.6, { semilla: 587, hA: 0.02, hB: 0.06, evitar: [[0, 1.4]], manchones: 0.4, colores: ["#9a8262"] });
    const arena = { pasto: "#bfa077", seco: "#b39469", roca: "#a08060", rocaOscura: "#806446", bosque: "#8a8a52" };
    siembraRelieve(C, cerros(C, -24, -60, 9, 588, { capa: 0.25, picos: 4, colores: arena }), "arbusto", 40, { semilla: 589, hA: 0.5, hB: 1.1, ancho: 1.4, tintes: ["#c8c49a", "#b8b48a"] });
    bosque(C, 10, -18, -24, { especie: "olivo", semilla: 590, hA: 3, hB: 4.5, capa: 0.6 });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.cascadas = true;
    C.telon = { alto: 14, semilla: 591, estilo: "cerro", picos: 3, colores: arena };
  },
  interior_antiguo(C) { interiorAntiguo(C, C.interior || "casa"); },
  // Patio de una casa de tiempos antiguos (la «casa» de las historias): suelo de tierra, la casa al fondo, horno de
  // barro, esteras, lámparas de aceite sobre el poyo, tinajas y cántaros, un olivo. Andina: casa de piedra con paja y
  // olla de tres piedras.
  patio_antiguo(C) {
    const andina = C.epoca === "andina";
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#9c8566", ["#8f785a"], -ZF, ZF, C.Y - 0.02, 92, 6, { tipo: "tierra" });
    casasAntiguas(C, 30, -4.9, -5.1, { semilla: 593, continuas: true });
    // poyo de piedra al pie de la casa, con lámparas de aceite encima
    const poyo = [];
    for (let x = 1; x < LM; x += 5.5) poyo.push({ x, y: C.Y + 0.22, z: -2.9, top: C.Y + 0.45, r: 0.5 });
    instancias(C, cajaUV(2.4, 0.45, 0.55, 1), matPiedra("#a89a80"), poyo);
    decorar(C, "lampara_aceite", poyo.map((p, i) => ({ x: p.x + (i % 2 ? 0.6 : -0.5), y: C.Y + 0.45, z: -2.85, s: 2.2, ry: 1.2 })), { semilla: 1, sombra: false });
    if (C.noche) halos(C, poyo.map((p, i) => ({ x: p.x + (i % 2 ? 0.6 : -0.5), y: C.Y + 0.72, z: -2.8, top: C.Y + 0.8 })), 1.4, "#ffb45a");
    decorar(C, andina ? "olla_tres_piedras" : "horno_tabun", [{ x: 7, z: -2.2, ry: 0.4 }, { x: 52, z: -2.4, ry: -0.3 }], { semilla: 2 });
    // esteras tejidas en el suelo
    const estera = textura(64, 64, (x, w, h) => { x.fillStyle = "#c2a46a"; x.fillRect(0, 0, w, h); x.strokeStyle = "#9a7f4c"; x.lineWidth = 2; for (let i = 0; i < w; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } x.fillStyle = "#8a4a32"; x.fillRect(0, 4, w, 3); x.fillRect(0, h - 7, w, 3); });
    const esteras = [12, 30, 47, 70].map((x, i) => ({ x, y: C.Y + 0.012, z: i % 2 ? -1.7 : 1.9, ry: (i % 2 ? 0.1 : -0.15), top: C.Y + 0.05, r: 0.9 }));
    instancias(C, new THREE.BoxGeometry(1.7, 0.02, 1.1), new THREE.MeshStandardMaterial({ map: estera, roughness: 1 }), esteras).userData.noProyecta = true;
    decorar(C, "tinaja", [{ x: 3.5, z: -3.6, ry: 0.4 }, { x: 25, z: -3.7, ry: 1 }, { x: 60, z: -3.6 }], { semilla: 3 });
    decorar(C, "cantaro", [{ x: 4.3, z: -3.3, ry: 2 }, { x: 33, z: -3.4, ry: 0.4 }, { x: 59, z: -3.2, s: 0.9 }], { semilla: 4 });
    decorar(C, "jarra_barro", [{ x: 18, y: C.Y + 0.45, z: -2.95, s: 1.3 }, { x: 40, y: C.Y + 0.45, z: -2.9, s: 1.3, ry: 2 }], { semilla: 5, sombra: false });
    siembra(C, "piedrita", 40, -2.2, 3, { semilla: 595, hA: 0.02, hB: 0.05, evitar: [[0, 0.8]], manchones: 0.4, colores: ["#8f785a"] });
    cerros(C, -24, -60, 12, 596, { capa: 0.25, picos: 4, colores: andina ? {} : { pasto: "#8a8a5a", seco: "#a49a6a" } });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.cascadas = true;
    C.telon = { alto: 18, semilla: 597, estilo: "cerro", picos: 4 };
  },
  nieve(C) {
    C.huella = { via: "nieve", tierra: "nieve" };
    suelo(C, "#e4eaf0", ["#dfe7ef"], -ZF, ZF, C.Y - 0.02, 65, 6, { rugosidad: 0.8, tipo: "nieve" });
    sendero(C, 0, 3, "#cbd3dc", "nieve", 5);
    bosque(C, 40, -3.5, -16, { especie: "pino", semilla: 66, hA: 3, hB: 8, nieve: true });
    const nevado = { pasto: "#dfe6ee", seco: "#d2dbe5", roca: "#5d6168", rocaOscura: "#3f444b", nieve: "#eef3f8", bosque: "#d6dfe8" };
    cerros(C, -20, -44, 9, 67, { capa: 0.3, estilo: "montana", picos: 4, nieve: 0.05, roca: 0.9, nievePend: [0.18, 0.36], colores: nevado });
    cerros(C, -40, -92, 26, 68, { capa: 0.18, estilo: "montana", picos: 5, nieve: 0.2, roca: 0.9, nievePend: [0.2, 0.38], colores: nevado });
    rocas(C, 16, -2.2, -8, ["#7d848e", "#9aa3ad"], 0.2, 0.6, 68, 1, { nieve: true });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.cascadas = true;
    C.telon = { alto: 34, semilla: 69, estilo: "montana", picos: 4, nieve: 0.2, roca: 0.9, nievePend: [0.2, 0.38], colores: nevado };
  },
  selva(C) {
    C.huella = { via: "tierra", tierra: "tierra" };
    suelo(C, "#4a3e2e", ["#2f4a20"], -ZF, ZF, C.Y - 0.02, 69, 6, { tipo: "tierra" });
    sendero(C, 0, 2.4, "#5e4a35");
    const verde = ["#d6efc4", "#c6e4bc", "#e2f4d0", "#cfe9c9"];
    bosque(C, 14, -12, -30, { especie: "tropical", semilla: 70, hA: 12, hB: 18 });
    bosque(C, 40, -5.5, -22, { especie: "frondoso", semilla: 73, hA: 5, hB: 10, tintes: verde });
    bosque(C, 14, -3.5, -14, { especie: "palma", semilla: 74, hA: 6, hB: 10 });
    bosque(C, 30, -2, -7, { especie: "arbusto", semilla: 71, hA: 1.0, hB: 2.2, tintes: verde });
    siembra(C, "planta", 70, -1.5, -6, { semilla: 75, hA: 0.8, hB: 1.6, cerca: -1.5, alcance: 4, manchones: 0.6 });
    siembra(C, "helecho", 70, -1.4, -7, { semilla: 76, hA: 0.6, hB: 1.1, cerca: -1.4, alcance: 4, manchones: 0.6 });
    siembra(C, "planta", 40, 1.6, 6, { semilla: 77, hA: 0.7, hB: 1.4, cerca: 1.6, alcance: 3, manchones: 0.6 });
    siembra(C, "helecho", 50, 1.5, 7, { semilla: 78, hA: 0.5, hB: 1.0, cerca: 1.5, alcance: 3, manchones: 0.6 });
    const azar = rng(72), lianas = [];
    for (let i = 0; i < 24; i++) lianas.push({ x: azar() * LM, y: C.Y + 4.2, z: -2.8 - azar() * 6, sx: 0.025, sy: 2.5 + azar() * 2, sz: 0.025 });
    instancias(C, new THREE.CylinderGeometry(1, 1, 1, 5), mat("#4a5a2a"), lianas, 1, 0.4);
    cerros(C, -28, -70, 18, 79, { capa: 0.25, picos: 5, colores: { pasto: "#2e4a26", seco: "#3d5a2c", bosque: "#1d3519" } });
    Object.assign(C.carril, { via: 0, tierra: 0 });
    C.telon = { alto: 22, semilla: 80, estilo: "cerro", picos: 4, colores: { pasto: "#2e4a26", seco: "#3d5a2c", bosque: "#1d3519" } };
    C.altVuelo = 9.5;
  },
  cielo(C) {
    C.sinSuelo = true;
    const azar = rng(73), bolas = [], mar = [];
    for (let i = 0; i < 26; i++) {
      const x = i * (LM / 26) + azar() * 3, y = -4 + azar() * 10, z = -5 - azar() * 22, s = 0.9 + azar() * 1.4, n = 3 + Math.floor(azar() * 3);
      for (let k = 0; k < n; k++) bolas.push({ x: x + (k - n / 2) * 0.8 * s, y: y + azar() * 0.3 * s, z: z + azar() * 0.5, s: (0.6 + azar() * 0.6) * s });
    }
    for (let i = 0; i < 70; i++) mar.push({ x: azar() * LM * 1.6, y: -7.5 - azar(), z: 4 - azar() * 50, sx: 3 + azar() * 3, sy: 1 + azar() * 0.6, sz: 2.5 + azar() * 2 });
    const nubeM = mat("#ffffff", { roughness: 1 });
    // Las nubes no se hacen sombra dura entre sí (se verían bolas recortadas): sólo luz, entorno y oclusión.
    instancias(C, new THREE.SphereGeometry(1, 14, 10), nubeM, bolas, 0.8).userData.sinSombra = true;
    C.tapan.push({ items: bolas.map((b) => ({ x: b.x, y: b.y, z: b.z, r: b.s, esfera: true })), capa: 0.8, L: LM });
    instancias(C, new THREE.SphereGeometry(1, 14, 8), nubeM, mar, 0.35).userData.sinSombra = true;
    C.nubes = nubeM;
  },
  espacio(C) {
    C.sinSuelo = true;
    C.espacio = true;
    const azar = rng(74), pos = [];
    for (let i = 0; i < 1800; i++) {
      const u = azar() * 2 - 1, a = azar() * Math.PI * 2, r = 120, s = Math.sqrt(1 - u * u);
      pos.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    C.escena.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));
    const bandas = textura(256, 128, (x, w, h) => { const t = ["#d9a066", "#c27c4a", "#e8c49a", "#b5693d", "#f0d7b0"]; for (let i = 0; i < 16; i++) { x.fillStyle = t[i % t.length]; x.fillRect(0, (i * h) / 16, w, h / 16 + 1); } });
    const planeta = malla(new THREE.SphereGeometry(13, 48, 32), new THREE.MeshStandardMaterial({ map: bandas, roughness: 0.9, fog: false }), 22, 4, -70);
    planeta.rotation.z = 0.35;
    const anillo = malla(new THREE.RingGeometry(16, 23, 64), new THREE.MeshStandardMaterial({ color: col("#e8d2a8"), side: THREE.DoubleSide, transparent: true, opacity: 0.7, fog: false }), 22, 4, -70);
    anillo.rotation.set(-1.25, 0.2, 0.35);
    const luna = malla(new THREE.SphereGeometry(3, 32, 20), mat("#b9bcc4", { roughness: 1, fog: false }), -26, 13, -80);
    C.escena.add(planeta, anillo, luna);
    const rocasE = [];
    for (let i = 0; i < 26; i++) rocasE.push({ x: azar() * LM, y: -6 + azar() * 12, z: -5 - azar() * 18, s: 0.2 + azar() * 0.7, rx: azar() * 3, ry: azar() * 3, color: ["#8d8a85", "#6f6c68", "#a39f98"][i % 3] });
    instancias(C, new THREE.DodecahedronGeometry(1, 0), mat("#ffffff", { flatShading: true }), rocasE, 0.6);
    C.mecen.push((t) => { planeta.rotation.y = t * 0.04; });
  },
  estadio(C) {
    const lineasCancha = (fondo) => (x, w, h) => {
      if (fondo) for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? "#3f8f3a" : "#4a9a42"; x.fillRect((i * w) / 8, 0, w / 8 + 1, h); }
      else x.clearRect(0, 0, w, h);
      x.strokeStyle = "#f4f4ef"; x.lineWidth = 6;
      x.beginPath(); x.moveTo(0, h * 0.06); x.lineTo(w, h * 0.06); x.moveTo(0, h * 0.94); x.lineTo(w, h * 0.94); x.moveTo(w / 2, h * 0.06); x.lineTo(w / 2, h * 0.94); x.stroke();
      x.beginPath(); x.arc(w / 2, h / 2, h * 0.17, 0, Math.PI * 2); x.stroke();
      x.fillStyle = "#f4f4ef"; x.beginPath(); x.arc(w / 2, h / 2, 6, 0, Math.PI * 2); x.fill();
    };
    C.albedo = "#4a9a42";
    // Con texturas-3d.js: césped de franjas cada 6 m y las líneas encima; si no, la cancha pintada de siempre.
    const pasto = materialSuelo(C, "cancha", () => null, { repetir: [ANCHO / 12, 31 / 12], baldosa: 12, color: "#4a9a42" });
    if (pasto) { plano(C, pasto, -26, 5, C.Y); marcas(C, -10.5, 31, C.Y + 0.004, lineasCancha(false), 48); }
    else { const cancha = textura(1024, 512, lineasCancha(true), ANCHO / 48, 1); plano(C, new THREE.MeshStandardMaterial({ map: cancha, roughness: 0.95 }), -26, 5, C.Y); corre(C, cancha, 48); }
    suelo(C, "#9a5a3c", ["#8a4f34", "#a8664a"], 5, ZF, C.Y - 0.01, 75);
    suelo(C, "#3f8f3a", ["#4a9a42"], -ZF, -26, C.Y - 0.01, 76);
    const publi = textura(256, 32, (x, w, h) => { ["#d9472b", "#2b6cd9", "#f2c14e", "#2a9d8f"].forEach((c, i) => { x.fillStyle = c; x.fillRect((i * w) / 4, 0, w / 4, h); x.fillStyle = "rgba(255,255,255,0.85)"; x.fillRect((i * w) / 4 + 12, h * 0.4, w / 8, h * 0.2); }); }, ANCHO / 12, 1);
    C.escena.add(malla(new THREE.BoxGeometry(ANCHO, 0.9, 0.12), new THREE.MeshStandardMaterial({ map: publi, roughness: 0.6, emissive: col("#222222"), emissiveMap: publi }), 0, C.Y + 0.45, -27));
    corre(C, publi, 12);
    const gente = texMotas("#5a6170", ["#d9472b", "#f4f1ea", "#2b6cd9", "#f2c14e", "#1c1c1e", "#e9a76b"], 77, ANCHO / 6, 1, 1600, 4);
    const grada = new THREE.MeshStandardMaterial({ map: gente, roughness: 0.9 });
    for (let i = 0; i < 6; i++) C.escena.add(malla(new THREE.BoxGeometry(ANCHO, 1.3, 2.4), grada, 0, C.Y + 0.65 + i * 1.3, -29.5 - i * 2.4));
    corre(C, gente, 6);
    const torreM = mat("#8f949b", { metalness: 0.5 }), panel = matLampara(C, "#fffbe8", "#ffffff");
    [0, 32, 64].forEach((x0) => {
      const g = new THREE.Group();
      g.add(malla(new THREE.CylinderGeometry(0.25, 0.35, 16, 8), torreM, 0, C.Y + 8, 0), malla(new THREE.BoxGeometry(3, 1.6, 0.4), panel, 0, C.Y + 16.5, 0.2));
      g.position.z = -44;
      pasa(C, g, x0, 1);
    });
    Object.assign(C.carril, { via: 2, tierra: 1.5 });
  },
};

// ── 2. MOMENTOS ───────────────────────────────────────────────────────────
// cielo: físico (Preetham: el = elevación del sol en grados, az = acimut desde -z hacia +x, turbidez, rayleigh,
// mie, mieG, ganancia) o degradado (cenit, horiz, resplandor del astro detrás de las nubes).
// luz: [elevación, acimut] del sol/luna que alumbra (con sombra suave de intensidad `sombra`), solI su fuerza.
// hemi: luz de cielo/suelo; env: fuerza del entorno PMREM; niebla [cerca, lejos] más allá del actor (o densa);
// bloom [fuerza, radio, umbral], expo (exposición), vineta. Partículas deterministas (lluvia, nieve, viento).
const MOMENTOS = {
  dia: { cenit: "#5f9fd8", horiz: "#d6e8f5", cielo: { fisico: true, el: 48, az: 140, turbidez: 1.5, rayleigh: 2, mie: 0.002, mieG: 0.8, ganancia: 0.26, saturacion: 2.4 },
    sol: "#fff3e2", solI: 3.4, luz: [48, 140], hemi: ["#cfe0ff", "#7a7458", 0.95], env: 0.8, envSuelo: 0.45, sombra: 1, niebla: [16, 80], bloom: [0.08, 0.4, 2.6], expo: 1.0, vineta: 0.18 },
  amanecer: { cenit: "#7d8fc9", horiz: "#ffc79a", cielo: { fisico: true, el: 3.2, az: -30, turbidez: 6, rayleigh: 3, mie: 0.008, mieG: 0.88, ganancia: 0.42, saturacion: 1.8, tinte: [1.02, 0.92, 1.04] },
    sol: "#ffc18c", solI: 3.0, luz: [10, -30], hemi: ["#ffd9c0", "#5a4a5e", 0.75], env: 0.8, envSuelo: 0.25, sombra: 0.9, niebla: [12, 70], contra: "#9db1e8", contraI: 0.55,
    nubes: "#ffe3cf", halo: "#ffb070", bloom: [0.22, 0.55, 1.4], expo: 1.0, vineta: 0.22 },
  atardecer: { cenit: "#3e4f8f", horiz: "#ff9e5e", cielo: { fisico: true, el: 3, az: 12, turbidez: 10, rayleigh: 3, mie: 0.012, mieG: 0.9, ganancia: 0.45, saturacion: 1.9, tinte: [1.03, 0.86, 1.08] },
    sol: "#ffa060", solI: 3.2, luz: [9, 12], hemi: ["#ffc4a0", "#4a3848", 0.75], env: 0.75, envSuelo: 0.22, sombra: 0.9, niebla: [12, 66], contra: "#8f9fe0", contraI: 0.55,
    nubes: "#ffd2b0", halo: "#ff9040", bloom: [0.24, 0.55, 1.4], expo: 1.1, vineta: 0.24 },
  noche: { cenit: "#02040d", horiz: "#121c3a", cielo: { cenit: "#02040d", horiz: "#121c3a", astro: [13, -12], astroColor: "#1c2640", ganancia: 1 },
    sol: "#a8bcff", solI: 0.7, luz: [42, 150], hemi: ["#4a5a90", "#0c0f1c", 0.45], env: 0.45, envSuelo: 0.05, sombra: 0.7, luna: true, estrellas: true, niebla: [10, 60],
    lamparas: 4, contra: "#ffb347", contraI: 0.3, nubes: "#3a4560", bloom: [0.55, 0.45, 0.8], expo: 1.0, vineta: 0.3 },
  lluvia: { cenit: "#5d6874", horiz: "#a2acb6", cielo: { cenit: "#5d6874", horiz: "#a2acb6", astro: [50, 140], astroColor: "#2c2c2a", ganancia: 1.05 },
    sol: "#dfe6ee", solI: 1.1, luz: [62, 140], hemi: ["#c5ced8", "#3f4850", 1.25], env: 1.0, envSuelo: 0.3, sombra: 0.35, niebla: [3, 36], part: "lluvia", lamparas: 1.8,
    nubes: "#b9c0c8", bloom: [0.24, 0.5, 0.95], expo: 1.05, vineta: 0.26 },
  niebla: { cenit: "#c3c9cf", horiz: "#d3d7db", cielo: { cenit: "#c3c9cf", horiz: "#d3d7db", astro: [55, 140], astroColor: "#3a362e", ganancia: 1.05 },
    sol: "#ffffff", solI: 0.9, luz: [58, 140], hemi: ["#eef1f3", "#8a9095", 1.35], env: 1.0, envSuelo: 0.4, sombra: 0.3, densa: true, lamparas: 1.2,
    bloom: [0.22, 0.7, 1.0], expo: 1.05, vineta: 0.2 },
  nevando: { cenit: "#a3afbf", horiz: "#dfe5ec", cielo: { cenit: "#a3afbf", horiz: "#dfe5ec", astro: [50, 140], astroColor: "#34343a", ganancia: 1.05 },
    sol: "#f1f5ff", solI: 1.3, luz: [52, 140], hemi: ["#eef3fb", "#8a95a3", 1.3], env: 1.0, envSuelo: 0.5, sombra: 0.45, niebla: [5, 44], part: "nieve", nubes: "#e8edf2",
    bloom: [0.12, 0.45, 1.4], expo: 1.05, vineta: 0.2 },
  viento: { cenit: "#6fa3d6", horiz: "#dbe7ee", cielo: { fisico: true, el: 46, az: 130, turbidez: 1.8, rayleigh: 2, mie: 0.003, mieG: 0.8, ganancia: 0.28, saturacion: 2.0 },
    sol: "#fff7e8", solI: 3.2, luz: [46, 130], hemi: ["#d8e6f5", "#7a7458", 0.95], env: 0.8, envSuelo: 0.45, sombra: 1, niebla: [14, 72], part: "viento", viento: 1,
    bloom: [0.08, 0.4, 2.6], expo: 1.0, vineta: 0.18 },
};
// Noche de cuento (historias y cuentos para dormir): sigue siendo noche, pero se lee. Luna más fuerte y fría, cielo de
// azul profundo con muchas estrellas, relleno frío (no naranja: un animal blanco no se vuelve marrón al girar la
// cámara), algo más de exposición y la gradación de noche a medias. Las luces cálidas las ponen los lugares (ventanas,
// lámparas de aceite).
const NOCHE_CUENTO = { ...MOMENTOS.noche, cenit: "#081230", horiz: "#253663",
  cielo: { cenit: "#081230", horiz: "#253663", astro: [13, -12], astroColor: "#3d5088", ganancia: 1 },
  sol: "#c8d6ff", solI: 1.45, hemi: ["#6b7fbc", "#20263a", 0.9], env: 0.65, envSuelo: 0.12, sombra: 0.6, contra: "#a9bbec", contraI: 0.45,
  estrellas: "cuento", niebla: [14, 80], bloom: [0.5, 0.45, 0.85], expo: 1.12, vineta: 0.24, lutFuerza: 0.75 };
// Tabla de color (postproceso) de cada momento.
const LUT_MOMENTO = { dia: "dia", viento: "dia", amanecer: "amanecer", atardecer: "atardecer", noche: "noche", lluvia: "nublado", niebla: "nublado", nevando: "nublado" };
// Dirección (unitaria) hacia el astro: elevación y acimut en grados; acimut 0 = -z (al fondo de la cámara lateral), 90 = +x.
const haciaAstro = (el, az) => { el = THREE.MathUtils.degToRad(el); az = THREE.MathUtils.degToRad(az); return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az)); };

if (window.__ESTUDIO_AJUSTES && window.__ESTUDIO_AJUSTES.momentos) for (const [k, v] of Object.entries(window.__ESTUDIO_AJUSTES.momentos)) if (MOMENTOS[k]) Object.assign(MOMENTOS[k].cielo, v);   // para probar variantes
function aplicarMomento(C, M) {
  const esc = C.escena, espacio = C.espacio;
  C.viento = M.viento || 0.12;
  // Sol (o luna) con sombra suave; la caja de sombra la encuadra mover() alrededor del actor.
  const solDir = espacio ? new THREE.Vector3(6, 4, 5).normalize() : haciaAstro(M.luz[0], M.luz[1]);
  const sol = sombraSuave(new THREE.DirectionalLight(col(espacio ? "#ffffff" : M.sol), espacio ? 3.2 : M.solI), 10, espacio ? 1 : M.sombra ?? 1);
  sol.position.copy(solDir).multiplyScalar(40);
  const hemi = new THREE.HemisphereLight(col(M.hemi[0]), col(M.hemi[1]), espacio ? 0.35 : M.hemi[2]);
  // Contraluz/relleno desde el lado opuesto al sol: despega al actor del fondo.
  const contra = new THREE.DirectionalLight(col(M.contra || M.hemi[0]), espacio ? 0.6 : M.contraI ?? 0.4);
  contra.position.set(-solDir.x * 5, 3, -solDir.z * 5 || -4);
  esc.add(hemi, sol, sol.target, contra);
  C.sol = sol;
  C.solDir = solDir;
  C.lamparas.forEach((m) => { m.emissiveIntensity = M.lamparas ?? 0.2; });
  if (C.nubes) {
    // Nubes: el color del momento y un poco de luz propia (dispersan luz: su lado en sombra no es gris).
    if (M.nubes) C.nubes.color.set(M.nubes);
    C.nubes.emissive.set(M.nubes || M.hemi[0]);
    C.nubes.emissiveIntensity = espacio ? 0 : 0.22;
  }
  // lut: la tabla de color del momento (la aplica visuales-3d.js); foco lo pone construir según la cámara.
  esc.userData.post = { ao: true, bloom: espacio ? [0.22, 0.4, 1.8] : M.bloom, exposicion: espacio ? 1 : M.expo, vineta: espacio ? 0.3 : M.vineta,
    lut: espacio ? "neutro" : LUT_MOMENTO[C.momento] || "dia", foco: null };
  if (M.lutFuerza != null && !espacio) esc.userData.post.lutFuerza = M.lutFuerza;
  if (espacio) {
    esc.background = col("#02030a");
    esc.environment = entornoEstudio();
    esc.environmentIntensity = 0.25;
    return;
  }
  // Cielo (físico o degradado) que sigue a la cámara, y el entorno PMREM hecho de ese mismo cielo (una sola vez).
  const k = M.cielo, sueloEnv = col(C.albedo || "#7a7a6a").multiplyScalar(M.envSuelo ?? 0.35);
  const cieloC = cieloEscena({ ...k, sol: k.fisico ? haciaAstro(k.el, k.az) : haciaAstro(...(k.astro || M.luz)), solColor: k.astroColor, suelo: sueloEnv, desnivel: C.sinSuelo ? 0.22 : 0 });
  esc.add(cieloC.malla);
  C.entorno = cieloC.entorno();                 // lo usan el actor y el agua (construir → userData.env)
  C.cielo = cieloC;
  if (M.estrellas) {
    // Estrellas con brillos distintos (las más fuertes las agarra el bloom). En la noche de cuento, muchas más, más
    // cerca del horizonte (los cerros tapan lo bajo) y una capa de estrellas grandes que se ven aun en un cuadro chico.
    const cuento = M.estrellas === "cuento";
    const capaEstrellas = (n, semilla, bA, bB, tam, uMin) => {
      const azar = rng(semilla), pos = [], tono = [];
      for (let i = 0; i < n; i++) {
        const u = uMin + Math.pow(azar(), cuento ? 1.6 : 1) * (1 - uMin), a = azar() * Math.PI * 2, r = Math.sqrt(1 - u * u), b = bA + Math.pow(azar(), 3) * bB;
        const tibia = azar() < 0.18;                       // algunas tibias, otras azuladas
        pos.push(Math.cos(a) * r * 150, u * 150, Math.sin(a) * r * 150);
        tono.push(b * (tibia ? 1 : 0.86), b * (tibia ? 0.93 : 0.92), b * (tibia ? 0.8 : 1));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(tono, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: tam, sizeAttenuation: false, fog: false }));
      pts.userData.sinAO = true;
      esc.add(pts);
      return pts;
    };
    // el tamaño en píxeles sigue al alto del cuadro (1080 = 1), así un render 4K no las achica
    const px = Math.max(1, renderer.domElement.height / 1080);
    C.estrellas = capaEstrellas(cuento ? MIOS_EPOCA.estrellas : 900, 7, cuento ? 0.7 : 0.35, cuento ? 2.2 : 2.4, 2 * px, cuento ? 0.025 : 0.06);
    if (cuento) C.estrellasG = capaEstrellas(MIOS_EPOCA.grandes, 8, 1.6, 2.6, 3.2 * px, 0.04);
  }
  const astro = (color, brillo, r, x, y, z, halo, opHalo) => {
    const m = malla(new THREE.SphereGeometry(r, 32, 20), new THREE.MeshBasicMaterial({ color: col(color).multiplyScalar(brillo), fog: false }), x, y, z);
    m.userData.sinAO = true;
    esc.add(m);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texDisco(), color: col(color), transparent: true, opacity: opHalo, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(x, y, z + 1); s.scale.setScalar(r * halo);
    esc.add(s);
  };
  if (M.luna) astro("#f1f3ff", 2.6, 3.2, -24, 26, -110, 6, 0.3);
  // El sol bajo lo dibuja el cielo físico (disco de Preetham); aquí sólo un resplandor suave alrededor.
  if (M.halo && k.fisico) {
    const d = haciaAstro(k.el, k.az).multiplyScalar(150);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texDisco(), color: col(M.halo), transparent: true, opacity: 0.22, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.copy(d); s.scale.setScalar(40);
    esc.add(s);
  }
  if (M.part) C.particulas = particulas(C, M.part);
  for (const A of C.aguas) vestirAgua(C, A, M, cieloC);
}

// El agua real toma del momento el cielo que refleja, el astro que brilla en ella y la luz que la tiñe.
const LUNA = new THREE.Vector3(-24, 26, -110);   // donde se dibuja la luna (aplicarMomento)
function vestirAgua(C, A, M, cieloC) {
  const u = A.material.uniforms, k = M.cielo, cubierto = !k.fisico && !M.luna;
  u.tCielo.value = cieloC.malla.material.uniforms.cubo.value;
  A.ocultar(cieloC.malla);
  if (C.estrellas) A.ocultar(C.estrellas);       // en el espejo chico, cada estrella sería un punto gordo
  if (C.estrellasG) A.ocultar(C.estrellasG);
  // El brillo va hacia donde se VE el astro (el sol del cielo físico o la luna), no hacia la luz que alumbra.
  u.astroDir.value.copy(k.fisico ? haciaAstro(Math.max(k.el, 4), k.az) : M.luna ? LUNA.clone().normalize() : haciaAstro(...M.luz));
  u.astroColor.value.copy(col(M.luna ? "#dfe6ff" : M.sol)).multiplyScalar(cubierto ? 0.25 : M.luna ? 1.1 : k.el < 12 ? 2.6 : 2.2);
  u.brillo.value = cubierto ? 30 : A.calma ? 420 : k.fisico && k.el < 12 ? 140 : 260;
  u.sombraEspec.value = k.fisico ? 1 : 0;
  u.luzCielo.value.copy(col(M.hemi[0])).multiplyScalar(M.hemi[2] / Math.PI);
  u.luzSol.value.copy(col(M.sol)).multiplyScalar((M.solI * Math.max(0.05, C.solDir.y)) / Math.PI);
  u.colorAgua.value.copy(col(A.tono));
  u.colorBajo.value.copy(col(A.bajo));
}

// ¿Se ve el astro desde la cámara? 1 = entero, 0 = tapado. Lo tapan el relieve (se recorre el rayo sobre su campo de
// alturas), el actor (una esfera) y los árboles, palmeras y casas que pasan (un cilindro cada uno). Sale del cuadro actual.
const _lo = new THREE.Vector3(), _ld = new THREE.Vector3(), _inv = new THREE.Matrix4();
function astroVisible(C, dir, raiz, A, av) {
  const O = camara.position;
  let vis = 1;
  for (const R of C.relieves) {
    const k = R.campo, m = R.m;
    if (!k) continue;
    m.updateMatrixWorld();
    _inv.copy(m.matrixWorld).invert();
    _lo.copy(O).applyMatrix4(_inv);
    _ld.copy(dir).transformDirection(_inv);
    if (Math.abs(_ld.z) < 1e-4) continue;
    const s0 = (k.zA - _lo.z) / _ld.z, s1 = (k.zA - k.prof - _lo.z) / _ld.z, a = Math.max(0, Math.min(s0, s1)), b = Math.max(s0, s1);
    if (b <= a) continue;
    let libre = Infinity;
    for (let i = 0; i <= 28; i++) { const s = a + ((b - a) * i) / 28; libre = Math.min(libre, _lo.y + _ld.y * s - alturaRelieve(k, _lo.x + _ld.x * s, _lo.z + _ld.z * s)); }
    vis *= suave((libre + 0.3) / 1.0);
    if (vis <= 0) return 0;
  }
  const cx = raiz.position.x - O.x, cy = raiz.position.y + Y0 + A.alto * 0.5 - O.y, cz = raiz.position.z - O.z, s = cx * dir.x + cy * dir.y + cz * dir.z;
  if (s > 0) { const dd = Math.hypot(cx - dir.x * s, cy - dir.y * s, cz - dir.z * s), r = Math.max(A.alto, Math.min(A.largo, A.alto * 2)) * 0.42; vis *= suave((dd - r * 0.6) / (r * 0.6)); }
  const h2 = dir.x * dir.x + dir.z * dir.z;
  if (h2 > 1e-6) for (const T of C.tapan) for (const it of T.items) {
    if (it.obj && !it.obj.visible) continue;
    const x = T.capa ? envolverL(it.x - av * T.capa, T.L) : it.x, ex = x - O.x, ez = it.z - O.z;
    if (it.esfera) {
      const ey = it.y - O.y, s3 = ex * dir.x + ey * dir.y + ez * dir.z;
      if (s3 > 0) { const d3 = Math.hypot(ex - dir.x * s3, ey - dir.y * s3, ez - dir.z * s3); vis *= suave((d3 - it.r * 0.6) / (it.r * 0.4)); }
      continue;
    }
    const s2 = (ex * dir.x + ez * dir.z) / h2;
    if (s2 <= 0) continue;
    const dd = Math.hypot(ex - dir.x * s2, ez - dir.z * s2), r = it.r || 0.6, y = O.y + dir.y * s2;
    if (dd < r && y < it.top) vis *= 1 - (1 - suave((dd - r * 0.5) / (r * 0.5))) * (1 - suave((y - it.top + 0.6) / 0.6));
  }
  return vis;
}
// Al amanecer y al atardecer el sol queda a 2–3° del horizonte: casi cualquier cerro lo tapa. Las costas y cerros lejanos
// (capa lenta, sin nada sembrado encima) se corren a lo largo de x hasta dejar un abra en el rumbo del sol, visto desde
// donde arranca la cámara. Se hace una vez, al armar la escena.
function abrirAbra(C, dir, O) {
  for (const R of C.relieves) {
    const k = R.campo;
    if (!k || R.sembrado || !(R.capa > 0 && R.capa <= 0.3) || Math.abs(dir.z) < 0.2) continue;
    const y0 = R.m.position.y, s0 = (k.zA - O.z) / dir.z, s1 = (k.zA - k.prof - O.z) / dir.z;
    if (s0 <= 0 || s1 <= 0) continue;
    let mejor = -Infinity, x0 = 0;
    for (let c = 0; c < 64; c++) {
      const xc = (c / 64) * R.L;
      let libre = Infinity;
      for (let i = 0; i <= 20; i++) { const s = s0 + ((s1 - s0) * i) / 20; libre = Math.min(libre, O.y + dir.y * s - y0 - alturaRelieve(k, O.x + dir.x * s - xc, O.z + dir.z * s)); }
      // también a los lados (el disco y su resplandor no caben en una rendija)
      for (const lado of [-3, 3]) for (let i = 0; i <= 20; i += 5) { const s = s0 + ((s1 - s0) * i) / 20; libre = Math.min(libre, O.y + dir.y * s - y0 - alturaRelieve(k, O.x + dir.x * s - xc + lado, O.z + dir.z * s) + 0.3); }
      if (libre > mejor + 1e-6) { mejor = libre; x0 = xc; }
    }
    R.x0 = x0;
  }
}
// Dónde lleva los faros cada vehículo de tierra: [x al frente, alto sobre el suelo, medio ancho (0 = uno solo al centro)].
const FAROS = { auto: [1.3, 0.78, 0.42], moto: [0.63, 0.93, 0], mototaxi: [1.03, 0.95, 0], bus: [2.83, 0.78, 0.47], camion: [2.47, 0.72, 0.48], tren: [4.35, 1.58, 0] };

// Partículas alrededor del foco de la cámara: cada una sale de su semilla y de t.
// Las que pasan pegadas al lente se esconden (si no, una hoja tapa medio cuadro).
const pegada = (x, y, z, r = 1.6) => { const p = camara.position, dx = x - p.x, dy = y - p.y, dz = z - p.z; return dx * dx + dy * dy + dz * dz < r * r; };
function particulas(C, tipo) {
  const esc = C.escena, azar = rng(tipo === "lluvia" ? 81 : tipo === "nieve" ? 82 : 83);
  const arenoso = C.lugar === "desierto" || C.lugar === "playa", nevado = C.lugar === "nieve";
  if (tipo === "nieve") {
    const N = 2200, base = [], pos = new Float32Array(N * 3), geo = new THREE.BufferGeometry();
    for (let i = 0; i < N; i++) base.push([azar() * 22, azar(), -10 + azar() * 16, azar() * 6.28]);
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: texDisco(), color: 0xffffff, size: 0.16, transparent: true, depthWrite: false }));
    p.frustumCulled = false;
    geo.boundingSphere = esferaFija();
    esc.add(p);
    return (t, avance, f) => {
      base.forEach(([x, h, z, ph], i) => {
        pos[i * 3] = f.x + envolverL(x - avance - t * 0.6 + Math.sin(t * 0.8 + ph) * 0.4, 22);
        pos[i * 3 + 1] = f.y - 4 + fr(h - t * 0.1) * 12;
        pos[i * 3 + 2] = f.z + z + Math.cos(t * 0.6 + ph) * 0.3;
        if (pegada(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], 1.2)) pos[i * 3 + 1] = -999;
      });
      geo.attributes.position.needsUpdate = true;
    };
  }
  if (tipo === "lluvia") {
    const N = 750, base = [];
    for (let i = 0; i < N; i++) base.push([azar() * 30, azar(), -14 + azar() * 22]);
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.6, 0.014), new THREE.MeshBasicMaterial({ color: col("#e4ecf5"), transparent: true, opacity: 0.55, depthWrite: false }), N);
    m.frustumCulled = false;
    m.boundingSphere = esferaFija();
    m.userData.sinSombra = m.userData.sinAO = true;
    esc.add(m);
    return (t, avance, f) => {
      base.forEach(([x, h, z], i) => {
        _o.position.set(f.x + envolverL(x - avance - t * 1.2, 30), f.y - 5 + fr(h - t * 0.75) * 16, f.z + z);
        const s = pegada(_o.position.x, _o.position.y, _o.position.z, 1.2) ? 1e-4 : 1;
        _o.rotation.set(0, 0, 0.12); _o.scale.set(s, s, s); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    };
  }
  // viento: hojas (o arena, o nieve) que vuelan y rayas de aire.
  const N = 240, base = [], tonos = arenoso ? ["#d9b986", "#c9a36c", "#e8d3a0"] : nevado ? ["#ffffff", "#eef3f8"] : ["#6aa84f", "#d9a03a", "#b5651d", "#8fbf4f", "#c0392b"];
  for (let i = 0; i < N; i++) base.push([azar() * 30, azar(), -12 + azar() * 18, azar() * 6.28, 0.7 + azar() * 0.6]);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(arenoso || nevado ? 0.06 : 0.16, arenoso || nevado ? 0.06 : 0.1), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.9 }), N);
  base.forEach((b, i) => m.setColorAt(i, col(tonos[i % tonos.length])));
  m.frustumCulled = false;
  m.boundingSphere = esferaFija();
  m.userData.sinSombra = m.userData.sinAO = true;
  const R = 36, rayas = [];
  for (let i = 0; i < R; i++) rayas.push([azar() * 30, azar(), -10 + azar() * 14, 1.5 + azar() * 2.5]);
  const mr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), R);
  mr.frustumCulled = false;
  mr.boundingSphere = esferaFija();
  mr.userData.sinSombra = mr.userData.sinAO = true;
  esc.add(m, mr);
  return (t, avance, f) => {
    base.forEach(([x, h, z, ph, v], i) => {
      _o.position.set(f.x + envolverL(x - avance - t * 7 * v, 30), f.y - 1.5 + h * 6 + Math.sin(t * 2 + ph) * 0.5, f.z + z);
      const s = pegada(_o.position.x, _o.position.y, _o.position.z) ? 1e-4 : 1;
      _o.rotation.set(t * 5 * v + ph, t * 3 + ph, ph); _o.scale.set(s, s, s); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix);
    });
    rayas.forEach(([x, h, z, l], i) => {
      _o.position.set(f.x + envolverL(x - avance - t * 11, 30), f.y - 1 + h * 5, f.z + z);
      const s = pegada(_o.position.x, _o.position.y, _o.position.z, 2.2) ? 1e-4 : 1;
      _o.rotation.set(0, 0, 0); _o.scale.set(l * s, s, s); _o.updateMatrix(); mr.setMatrixAt(i, _o.matrix);
    });
    m.instanceMatrix.needsUpdate = mr.instanceMatrix.needsUpdate = true;
  };
}

// ── 3. ACCIONES ───────────────────────────────────────────────────────────
// Cada acción recibe (C, A) y devuelve estado(t) con t = tiempo de la acción (ya multiplicado por velocidad):
// { x, y, z, ry, rx, rz, sy, avance (lo que corre el mundo), dist (lo que recorrió el actor, para las ruedas),
//   anim (lo que se le pide a animar), sube (cuánto de y sigue la cámara), tumbado }.
// La altura base (suelo, agua, aire) la pone armarEscena según el lugar; aquí sólo se suma.
const VEL_BASE = { manejar: 8, correr: 4.5, caminar: 1.4, volar: 8, navegar: 4, nadar: 1.5, remar: 1.6, planear: 3, rodar: 2.5 };
const VEL_ID = { auto: { manejar: 9 }, avion: { volar: 14 }, dron: { volar: 5 }, cohete: { volar: 18 }, barco: { navegar: 4.5 }, robot: { caminar: 1.2, correr: 3 }, pelota: { rodar: 3 } };
const VERTICALES = new Set(["cohete", "helicoptero", "dron", "globo", "mariposa"]);

function locomocion(A) {
  switch (A.clase) {
    case "vehiculo_tierra": return "manejar";
    case "animal_aire": case "vehiculo_aire": case "vehiculo_espacio": return "volar";
    case "vehiculo_agua": return A.id === "canoa" ? "remar" : "navegar";
    case "animal_agua": return A.medio === "agua" ? "nadar" : "caminar";
    case "objeto": return "rodar";
    default: return "caminar";
  }
}
function velDe(A, acc) {
  const v = A.a.vel || {}, l = locomocion(A), id = VEL_ID[A.id] || {};
  return v[acc] ?? v[l] ?? id[acc] ?? id[l] ?? VEL_BASE[acc] ?? VEL_BASE[l] ?? 2;
}
function recorrido(acc, t) {
  if (typeof recorridoActor === "function") return recorridoActor(acc, t);
  t = Math.max(0, t);
  if (acc === "llegar" || acc === "estacionar") { const T = PERFIL[acc], u = lim(t / T); return { s: T * (u - u ** 3 + u ** 4 / 2), f: 1 - suave(u) }; }
  if (acc === "irse") { const T = PERFIL.irse, u = lim(t / T); return { s: t < T ? T * (u ** 3 - u ** 4 / 2) : T / 2 + (t - T), f: suave(u) }; }
  return { s: t, f: 1 };
}
// Vaivén propio del medio: ruedas que vibran, casco que cabecea, vuelo que ondula.
function vaiven(A, t, f = 1) {
  if (A.medio === "agua") return { y: Math.sin(t * 1.3) * 0.05, rx: Math.sin(t * 1.4) * 0.05, rz: Math.sin(t * 1.1) * 0.03 };
  if (A.medio === "aire" || A.medio === "espacio") return { y: Math.sin(t * 1.1) * 0.18, rx: Math.sin(t * 0.7) * 0.07 * f, rz: Math.sin(t * 0.9) * 0.04 * f };
  if (A.clase === "vehiculo_tierra") return { y: Math.sin(t * 13) * 0.01 * f, rx: 0, rz: Math.sin(t * 9) * 0.004 * f };
  if (!A.deActores && (A.clase === "persona" || A.clase === "animal_tierra")) return { y: Math.abs(Math.sin(t * 6)) * 0.05 * f, rx: 0, rz: 0 };
  return { y: 0, rx: 0, rz: 0 };
}
const base = (o) => ({ x: 0, y: 0, z: 0, ry: 0, rx: 0, rz: 0, sy: 1, avance: 0, dist: 0, sube: 0, ...o });

// El actor queda al centro y el mundo pasa a su lado.
const avanza = (acc) => (C, A) => (t) => {
  const v = velDe(A, acc), d = v * t, w = vaiven(A, t);
  let y = w.y, rz = w.rz;
  if (acc === "nadar" && A.id === "delfin") {
    const f = fr(t / 2.6), sal = f < 0.42 ? Math.sin((Math.PI * f) / 0.42) : 0;
    y = sal * 1.1 - 0.1; rz = f < 0.42 ? Math.cos((Math.PI * f) / 0.42) * 0.7 : 0;
  }
  if (acc === "remar") { const s = d + Math.sin(t * 4.2) * 0.12; return base({ x: Math.sin(t * 0.3) * 0.06 * A.largo, y, rx: w.rx, rz, avance: s, dist: s, anim: acc }); }
  return base({ x: Math.sin(t * 0.3) * 0.06 * A.largo, y, rx: w.rx, rz, avance: d, dist: d, anim: acc });
};
const quieto = (acc) => (C, A) => (t) => {
  const tumbado = acc === "dormir" && A.modelo && A.clase === "persona";
  return base({ anim: acc, tumbado, ry: acc === "bailar" && !A.deActores ? Math.sin(t * 3) * 0.4 : 0, sy: acc === "esperar" && !A.deActores ? 1 + Math.sin(t * 2.2) * 0.012 : 1 });
};

const ACCIONES = {
  manejar: avanza("manejar"), correr: avanza("correr"), caminar: avanza("caminar"), volar: avanza("volar"),
  navegar: avanza("navegar"), nadar: avanza("nadar"), remar: avanza("remar"),
  esperar: quieto("esperar"), saludar: quieto("saludar"), bailar: quieto("bailar"), dormir: quieto("dormir"), comer: quieto("comer"),
  cruzar: (C, A) => (t) => {
    const patas = A.clase === "persona" || A.clase === "animal_tierra" || A.id === "tortuga";
    const v = patas ? velDe(A, "cruzar") : Math.min(velDe(A, "cruzar"), (2 * A.cruce) / 2.6), d = v * t, X = A.cruce, p = -X + fr(d / (2 * X)) * 2 * X, w = vaiven(A, t);
    return base({ x: A.ejeZ ? 0 : p, z: A.ejeZ ? p : 0, ry: A.ejeZ ? -Math.PI / 2 : 0, y: w.y, rx: w.rx, rz: w.rz, dist: d, anim: "cruzar" });
  },
  llegar: (C, A) => (t) => {
    const v = velDe(A, "llegar"), r = recorrido("llegar", t), w = vaiven(A, t, r.f);
    return base({ x: v * (r.s - PERFIL.llegar / 2), y: w.y, rx: w.rx, rz: w.rz, dist: v * r.s, anim: "llegar" });
  },
  irse: (C, A) => (t) => {
    const v = velDe(A, "irse"), r = recorrido("irse", t), w = vaiven(A, t, r.f);
    return base({ x: v * r.s, y: w.y, rx: w.rx, rz: w.rz, dist: v * r.s, anim: "irse" });
  },
  estacionar: (C, A) => {
    const v = velDe(A, "estacionar"), T = PERFIL.estacionar, dz = A.zParque - A.z;
    const pos = (t) => { const r = recorrido("estacionar", t); return [v * (r.s - T / 2), dz * suave((t / T - 0.3) / 0.5), r]; };
    return (t) => {
      const [x, z, r] = pos(t), [x1, z1] = pos(t + 0.03), [x0, z0] = pos(Math.max(0, t - 0.03));
      const ry = Math.hypot(x1 - x0, z1 - z0) > 1e-4 ? lim(Math.atan2(-(z1 - z0), x1 - x0), -0.6, 0.6) : 0;
      const w = vaiven(A, t, r.f);
      return base({ x, z, ry, y: w.y, rz: w.rz, dist: v * r.s, anim: "estacionar" });
    };
  },
  saltar: (C, A) => (t) => {
    if (A.deActores) return base({ anim: "saltar" });
    const f = fr(t / PERFIL.salto), H = 0.35 * A.alto + 0.3;
    if (f < 0.18) return base({ sy: 1 - 0.14 * Math.sin((Math.PI * f) / 0.18), anim: "saltar" });
    const s = (f - 0.18) / 0.82;
    return base({ y: H * 4 * s * (1 - s), sy: 1 + 0.06 * Math.sin(Math.PI * s), anim: "saltar" });
  },
  rebotar: (C, A) => (t) => {
    const P2 = 0.95, s = fr(t / P2), H = Math.max(1.2, A.alto * 1.5), k = Math.min(s, 1 - s);
    return base({ y: H * 4 * s * (1 - s), sy: 1 - 0.22 * Math.max(0, 1 - k / 0.07), dist: t * 1.4, anim: "rebotar" });
  },
  caer: (C, A) => (t) => {
    const T = 2.8, u = lim(t / T), H = A.caida;
    return base({ y: H * (1 - suave(u)), x: Math.sin(u * Math.PI * 2) * 0.35 * (1 - u), rz: (1 - suave(u)) * 4, rx: (1 - u) * 1.5, anim: "caer" });
  },
  flotar: (C, A) => (t) => {
    const aire = A.medio === "aire" || A.medio === "espacio";
    return base({ y: Math.sin(t * (aire ? 0.9 : 1.3)) * (aire ? 0.25 : 0.1), rx: Math.sin(t * 1.1) * 0.06, rz: Math.sin(t * 0.8) * 0.05, anim: "flotar" });
  },
  girar: (C, A) => (t) => { const w = vaiven(A, t, 0.3); return base({ ry: t * 0.6, y: w.y, anim: "girar" }); },
  planear: (C, A) => {
    const R = A.radio, v = velDe(A, "planear"), om = v / R, globo = A.id === "globo";
    return (t) => base({ x: R * Math.sin(om * t), z: R * Math.cos(om * t) - R * 0.35, y: Math.sin(t * 0.5) * 0.3, ry: globo ? t * 0.1 : om * t, rx: globo ? 0 : -0.32, dist: v * t, anim: "planear" });
  },
  despegar: (C, A) => {
    const T0 = A.clase === "animal_aire" ? 0.35 : A.id === "helicoptero" ? 1.1 : A.id === "cohete" ? 1.4 : 0.8;
    if (VERTICALES.has(A.id)) {
      const k = { cohete: [0.9, 99], helicoptero: [0.8, 1.5], dron: [1.0, 1.5], globo: [0.35, 2], mariposa: [0.8, 1.2] }[A.id] || [0.8, 1.5];
      return (t) => {
        const s = Math.max(0, t - T0), h = s < k[1] ? k[0] * s * s : k[0] * k[1] * k[1] + 2 * k[0] * k[1] * (s - k[1]);
        const tiembla = A.id === "cohete" && t < T0 ? Math.sin(t * 60) * 0.015 : 0;
        return base({ x: tiembla, y: h, rz: A.id === "helicoptero" ? -0.08 * suave(h - 0.5) : 0, ry: A.id === "cohete" ? t * 0.3 : 0, sube: 0.85, anim: "despegar" });
      };
    }
    const v = velDe(A, "volar"), avion = A.clase !== "animal_aire", R0 = avion ? 10 : 0, pend = avion ? 0.24 : 0.5;
    return (t) => {
      const s = Math.max(0, t - (avion ? 0 : T0));
      const d = avion ? (s < 3 ? (v / 6) * s * s : 1.5 * v + v * (s - 3)) : (v * s * s) / (s + 0.8);
      const e = d - R0, h = avion ? (pend * (Math.sqrt(e * e + 4) + e - 2)) / 2 : pend * d + 0.25 * suave(s / 0.4);
      const rz = avion ? Math.atan(pend * (e / Math.sqrt(e * e + 4) + 1) / 2) : 0;
      return base({ y: h, rz, avance: d, dist: d, sube: 0.85, anim: "despegar" });
    };
  },
  aterrizar: (C, A) => {
    const T = PERFIL.aterrizar;
    if (VERTICALES.has(A.id)) {
      const h0 = A.id === "cohete" ? 7 : A.id === "globo" ? 3.5 : 4.5;
      return (t) => { const u = lim(t / T); return base({ y: h0 * (1 - u) * (1 - u), sube: 0.85, anim: "aterrizar" }); };
    }
    const v = velDe(A, "volar"), avion = A.clase !== "animal_aire", h0 = avion ? 4 : 3;
    return (t) => {
      const u = lim(t / T);
      let d, h = h0 * Math.pow(1 - u, 1.6), rz = 0;
      if (avion) { const r = Math.max(0, t - T), q = Math.min(r, 3); d = v * Math.min(t, T) + v * (q - (q * q) / 6); rz = 0.1 * suave((u - 0.7) / 0.3) * (1 - suave(r / 0.8)); }
      else d = v * T * (u - (u * u) / 2);
      return base({ y: h, rz, avance: d, dist: d, sube: 0.85, anim: "aterrizar" });
    };
  },
};

// ── 4. CAMARAS ────────────────────────────────────────────────────────────
// Cada cámara recibe el foco f, la distancia D que encuadra al actor y t; devuelve [posición, punto al que mira].
// El texto ocupa el ~25 % de abajo: camara.setViewOffset (visuales-3d.js) ya sube la imagen.
const tanV = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)), tanH = tanV * camara.aspect;
const CAMARAS = {
  lateral: (f, D, t) => [[f.x + D * 0.2 + Math.sin(t * 0.2) * D * 0.05, f.y + D * 0.1, f.z + D], [f.x + D * 0.04, f.y, f.z]],
  persecucion: (f, D, t, A) => [[f.x - D * 0.85, f.y + D * 0.38, f.z - D * 0.18 + Math.sin(t * 0.25) * D * 0.04], [f.x + A.largo * 0.4, f.y, f.z]],
  frente: (f, D, t) => [[f.x + D * 0.92, f.y + D * 0.1, f.z + D * 0.3 + Math.sin(t * 0.2) * D * 0.04], [f.x, f.y, f.z]],
  // Persecución de quien vuela: la cámara va casi a su altura y mira lejos al frente, con el horizonte en el tercio de arriba.
  persecucionAire: (f, D, t) => [[f.x - D * 0.98, f.y + D * 0.2, f.z - D * 0.14 + Math.sin(t * 0.25) * D * 0.04], [f.x + D * 1.6, f.y + D * 0.065, f.z]],
  cenital: (f, D) => [vertical ? [f.x - D * 0.15, f.y + D * 1.02, f.z] : [f.x, f.y + D * 1.02, f.z + D * 0.15], [f.x, f.y, f.z]],
  general: (f, D, t) => [[f.x + D * 0.45 + Math.sin(t * 0.15) * D * 0.06, f.y + D * 0.55, f.z + D * 1.5], [f.x, f.y + D * 0.05, f.z]],
  orbita: (f, D, t) => { const a = 0.5 + t * 0.25; return [[f.x + Math.sin(a) * D * 1.08, f.y + D * 0.3, f.z + Math.cos(a) * D * 1.08], [f.x, f.y, f.z]]; },
};
// Distancia para que el actor llene el cuadro sin cortarse (en 9:16 manda el ancho).
function distanciaCam(tipo, alto, largo, ancho) {
  const fw = vertical ? 0.6 : 0.42, fh = vertical ? 0.4 : 0.5;
  if (tipo === "cenital") return alto * 0.6 + Math.max(3.2, vertical ? largo / 2 / (0.45 * tanV) : largo / 2 / (0.45 * tanH), ancho / 2 / (fw * (vertical ? tanH : tanV)));
  const visto = tipo === "persecucion" || tipo === "frente" ? Math.max(ancho, largo * 0.55) : largo;
  return Math.max(3.2, visto / 2 / (fw * tanH), alto / 2 / (fh * tanV));
}

// ── Huellas ───────────────────────────────────────────────────────────────
// Detrás de un vehículo en arena, tierra o nieve quedan las marcas de las llantas; detrás de quien camina en arena o
// nieve, sus pisadas. Es una cinta pegada al suelo que recorre hacia atrás el camino del actor: cada cuadro se arma de
// nuevo desde estado(τ) para τ ≤ t, así que es función pura de t (en «llegar» crece desde donde entró). La textura va
// atada a la distancia recorrida: las marcas se quedan en su sitio mientras el mundo pasa. Sólo oscurece el suelo
// (mezcla dst × (1 − alfa)), así que vale igual de día y de noche.
// (la nieve y la arena al sol están muy por encima del blanco de la pantalla: hay que oscurecer bastante para que se note)
const HUELLA_FUERZA = { arena: 0.68, nieve: 0.8, tierra: 0.36 };
const _texHuella = {};
function texHuella(forma) {
  if (_texHuella[forma]) return _texHuella[forma];
  const t = textura(128, 64, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.fillStyle = "#ffffff";
    if (forma === "llantas" || forma === "llanta") {
      // una o dos bandas con el dibujo de la cocada (espiga)
      const bandas = forma === "llantas" ? [[0.02, 0.24], [0.74, 0.24]] : [[0.3, 0.4]];
      for (const [v0, dv] of bandas) {
        x.globalAlpha = 0.55; x.fillRect(0, v0 * h, w, dv * h);
        x.globalAlpha = 0.95;
        for (let i = 0; i < 8; i++) { const u = (i / 8) * w; x.beginPath(); x.moveTo(u, v0 * h); x.lineTo(u + w / 16, (v0 + dv / 2) * h); x.lineTo(u, (v0 + dv) * h); x.lineTo(u + w / 26, (v0 + dv) * h); x.lineTo(u + w / 16 + w / 26, (v0 + dv / 2) * h); x.lineTo(u + w / 26, v0 * h); x.closePath(); x.fill(); }
      }
    } else if (forma === "pies") {
      // dos pisadas por zancada: izquierda y derecha, con el talón marcado
      x.filter = "blur(1.2px)";
      [[0.2, 0.3], [0.7, 0.7]].forEach(([u, v]) => {
        x.globalAlpha = 0.9; x.beginPath(); x.ellipse(u * w + w * 0.035, v * h, w * 0.075, h * 0.1, 0, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.ellipse(u * w - w * 0.06, v * h, w * 0.045, h * 0.085, 0, 0, Math.PI * 2); x.fill();
      });
      x.filter = "none";
    } else {
      // patas: cuatro marcas chicas por zancada
      x.filter = "blur(1px)";
      [[0.12, 0.3], [0.3, 0.7], [0.62, 0.32], [0.8, 0.68]].forEach(([u, v]) => { x.globalAlpha = 0.9; x.beginPath(); x.ellipse(u * w, v * h, w * 0.04, h * 0.1, 0, 0, Math.PI * 2); x.fill(); });
      x.filter = "none";
    }
    x.globalAlpha = 1;
  });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return (_texHuella[forma] = t);
}
const MUEVEN = new Set(["manejar", "correr", "caminar", "cruzar", "llegar", "irse", "estacionar"]);
function crearHuella(C, A, acc, estado, tipo, sueloY) {
  const vehiculo = A.clase === "vehiculo_tierra";
  if (!tipo || !MUEVEN.has(acc) || A.id === "tren" || A.medio !== "tierra") return null;
  if (!vehiculo && (tipo === "tierra" || !(A.clase === "persona" || A.clase === "animal_tierra" || A.id === "tortuga"))) return null;
  const unaRueda = ["moto", "bicicleta"].includes(A.id), forma = vehiculo ? (unaRueda ? "llanta" : "llantas") : A.clase === "persona" ? "pies" : "patas";
  const ancho = vehiculo ? (unaRueda ? 0.34 : A.ancho * 1.02) : A.clase === "persona" ? A.alto * 0.24 : Math.max(0.2, A.ancho * 0.7);
  const baldosa = vehiculo ? 0.9 : A.clase === "persona" ? A.alto * (acc === "correr" ? 1.25 : 0.82) : Math.max(0.5, A.largo * 0.75);
  const N = 56, LARGO_H = vehiculo ? 34 : 16;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), colr = new Float32Array((N + 1) * 8), idx = [];
  for (let j = 0; j < N; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(colr, 4));
  geo.setIndex(idx);
  geo.boundingSphere = esferaFija(0, sueloY, A.z, 60);          // su centro se mueve en cada cuadro con el actor
  const m = new THREE.MeshBasicMaterial({ map: texHuella(forma), vertexColors: true, transparent: true, opacity: HUELLA_FUERZA[tipo] || 0.3, depthWrite: false, fog: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const malla2 = new THREE.Mesh(geo, m);
  malla2.frustumCulled = false;
  malla2.userData.sinAO = malla2.userData.sinSombra = malla2.userData.noProyecta = true;
  malla2.renderOrder = 2;                        // después del sendero (también transparente): si no, lo tapa
  C.escena.add(malla2);
  const v = Math.max(0.4, velDe(A, acc)), sinFin = acc === "manejar" || acc === "correr" || acc === "caminar";
  const y = sueloY + 0.014;
  const xs = new Float32Array(N + 1), zs = new Float32Array(N + 1), ds = new Float32Array(N + 1);
  return (tA, S) => {
    // desde cuándo hay camino: siempre (el actor ya venía andando), desde que entró, o desde que empezó este cruce
    let tMin = sinFin ? -Infinity : 0;
    if (acc === "cruzar") { const patas = !vehiculo, vc = patas ? velDe(A, "cruzar") : Math.min(velDe(A, "cruzar"), (2 * A.cruce) / 2.6), T = (2 * A.cruce) / vc; tMin = Math.floor(tA / T + 1e-6) * T; }
    const dT = LARGO_H / v / N;
    for (let j = 0; j <= N; j++) {
      const tau = Math.max(tMin, tA - j * dT), E = j ? estado(tau) : S;
      xs[j] = E.x - (S.avance - E.avance); zs[j] = A.z + E.z; ds[j] = E.dist;
    }
    if (vehiculo) {
      // las llantas de adelante también marcan: la cinta empieza en el eje delantero
      const cx = Math.cos(S.ry || 0), cz = -Math.sin(S.ry || 0), ad = A.largo * 0.3;
      xs[0] += cx * ad; zs[0] += cz * ad; ds[0] += ad;
    }
    for (let j = 0; j <= N; j++) {
      const a = Math.max(0, j - 1), b = Math.min(N, j + 1);
      let dx = xs[a] - xs[b], dz = zs[a] - zs[b];
      const l = Math.hypot(dx, dz);
      if (l < 1e-5) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
      const k = j * 6, w = ancho / 2;
      pos[k] = xs[j] + dz * w; pos[k + 1] = y; pos[k + 2] = zs[j] - dx * w;
      pos[k + 3] = xs[j] - dz * w; pos[k + 4] = y; pos[k + 5] = zs[j] + dx * w;
      uv[j * 4] = ds[j] / baldosa; uv[j * 4 + 1] = 0; uv[j * 4 + 2] = ds[j] / baldosa; uv[j * 4 + 3] = 1;
      // se apaga hacia atrás (el viento la borra) y no existe antes de donde empezó el camino
      const al = Math.pow(1 - j / N, 0.8) * (tA - j * dT < tMin - 1e-6 ? 0 : 1);
      for (let q = 0; q < 2; q++) { const c = j * 8 + q * 4; colr[c] = colr[c + 1] = colr[c + 2] = 1; colr[c + 3] = al; }
    }
    geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = geo.attributes.color.needsUpdate = true;
    geo.boundingSphere.center.set(xs[0], y, zs[0]);
  };
}

// ── armarEscena: compone lugar × momento × actor × acción × cámara ────────
// Sólo para pruebas: window.__ESTUDIO_AJUSTES.depura = { sinFaro, faroApagado, sinEstela } apaga piezas para aislar un fallo.
const DEPURA = (window.__ESTUDIO_AJUSTES && window.__ESTUDIO_AJUSTES.depura) || {};
// Sólo para pruebas: window.__ESTUDIO_AJUSTES.camara = [dx, dy, dz] pone la cámara a esa distancia del actor, mirándolo.
const CAM_PRUEBA = (window.__ESTUDIO_AJUSTES && window.__ESTUDIO_AJUSTES.camara) || null;
const _fw = new THREE.Vector3(), _vh = new THREE.Vector3(), _ps = new THREE.Vector3(), _fa = new THREE.Vector3(), _fp = new THREE.Vector3(), _fc = new THREE.Vector3();
const EN_AGUA = new Set(["navegar", "nadar", "remar"]);
const AEREAS = new Set(["animal_aire", "vehiculo_aire", "vehiculo_espacio"]);
const ALTURA_VUELO = { condor: 9, pajaro: 6, mariposa: 2.6, avion: 12, helicoptero: 9, dron: 6, globo: 9 };
const VUELAN = new Set(["volar", "planear", "cruzar", "llegar", "irse", "flotar", "girar"]);
const FIJAS = new Set(["cruzar", "llegar", "irse", "estacionar", "planear", "caer"]);

function construir(e, seguro) {
  const d = { ...((e.datos && e.datos.escena) || {}) };
  if (!d.actor) d.actor = "persona";
  if (!ACCIONES[d.accion]) d.accion = "girar";
  if (!LUGARES[d.lugar]) { d.lugar = "parque"; d.accion = "girar"; }
  if (!MOMENTOS[d.momento]) d.momento = "dia";
  if (!CAMARAS[d.camara] || d.camara === "persecucionAire") d.camara = "lateral";
  if (seguro) { d.accion = "girar"; d.lugar = "parque"; d.momento = "dia"; }
  const C = { escena: new THREE.Scene(), Y: Y0, agua: null, carril: { via: 0, tierra: 0, agua: 0 }, sube: 0, borde: null, sinSuelo: false, espacio: false,
    texturas: [], pasantes: [], mecen: [], lamparas: [], aguas: [], relieves: [], tapan: [], alFinal: [], telon: null, huella: {}, momento: d.momento, viento: 0.12, noche: d.momento === "noche", lugar: d.lugar, particulas: null, nubes: null,
    filasLamp: [], albedo: null, sol: null, solDir: null, cielo: null, entorno: null, conEnv: [] };
  // Época de la escena (utilería antigua o andina) y el lugar de la historia (ciudad antigua, patio de la casa).
  // cuento: toda toma de una historia trae grafo.lugar.puesta (recetario/puesta.py); plan.puesta no llega a la página
  C.epoca = epocaDe(d); C.antiguo = C.epoca !== "moderna"; C.cuento = !!(plan.puesta || (d.grafo && d.grafo.lugar && d.grafo.lugar.puesta));
  C.puesta = (d.grafo && d.grafo.lugar && d.grafo.lugar.puesta) || null;
  const claseP = CLASE[d.actor] || "objeto";
  C.aPie = !(AEREAS.has(claseP) || claseP.endsWith("agua"));
  let armaLugar = d.lugar;
  if (C.antiguo && LUGAR_EPOCA[C.epoca][d.lugar]) { armaLugar = LUGAR_EPOCA[C.epoca][d.lugar]; C.lugar = armaLugar === "ciudad_antigua" ? "desierto" : armaLugar; }
  if (C.epoca === "antigua" && C.puesta === "ciudad_antigua" && (d.lugar === "desierto" || armaLugar === "ciudad_antigua")) armaLugar = "ciudad_antigua";
  // bajo techo (la casa, el templo, el palacio, el taller, el establo): sala de época abierta hacia la cámara
  if (C.antiguo && C.puesta === "interior_casa" && (armaLugar === "campo" || armaLugar === "desierto" || armaLugar === "montana")) {
    armaLugar = "interior_antiguo";
    C.interior = ALTO_INTERIOR[d.grafo.lugar.interior] ? d.grafo.lugar.interior : "casa";
  }
  LUGARES[armaLugar](C);
  if (d.lugar === "mar") C.subeVia = C.sube;

  // Actor con el color pedido (los de actores-3d.js lo leen de datos.escena; los viejos, de aspecto).
  const a0 = asp(e), eA = { ...e, datos: { ...(e.datos || {}), aspecto: { ...a0, color: d.color || a0.color, color2: d.color2 || a0.color2 } } };
  const a = crearActor(d.actor, eA), id = d.actor, clase = a.clase || CLASE[id] || "objeto";
  let acc = d.accion;
  if (EN_AGUA.has(acc) && C.agua == null && !C.sinSuelo) acc = "girar";
  const A = { a, id, clase, alto: a.alto, largo: a.largo, ancho: a.ancho || lim(a.largo * 0.45, 0.4, 2.5), deActores: !!a.deActores, modelo: !!a.modelo };

  // Medio: agua, aire, espacio o tierra; de él salen la altura base y el carril.
  const quietoEnTierra = ["caminar", "correr", "comer", "dormir", "esperar", "saludar", "bailar", "saltar"].includes(acc);
  let medio = "tierra";
  if (C.espacio) medio = "espacio";
  else if (C.sinSuelo) medio = "aire";
  else if (C.agua != null && (EN_AGUA.has(acc) || clase === "vehiculo_agua" || (clase === "animal_agua" && !(id === "tortuga" && quietoEnTierra)) || (acc === "flotar" && !AEREAS.has(clase)))) medio = "agua";
  else if ((AEREAS.has(clase) && VUELAN.has(acc)) || acc === "flotar") medio = "aire";
  A.medio = medio;
  const porVia = clase === "vehiculo_tierra" || id === "avion" || id === "cohete";
  let y0 = 0, sueloY = C.Y;
  if (medio === "tierra") { A.z = porVia ? C.carril.via : C.carril.tierra; sueloY = C.Y + (porVia ? C.subeVia || 0 : C.sube); y0 = sueloY - Y0; }
  else if (medio === "agua") {
    A.z = C.carril.agua;
    y0 = id === "pez" || id === "delfin" ? C.agua + 1.2 - A.alto * 0.5 : clase === "objeto" ? C.agua - Y0 - 0.25 : C.agua + 1.05;
  } else if (medio === "aire") {
    A.z = C.carril.via;
    y0 = C.sinSuelo ? -A.alto / 2 - Y0 : Math.max(C.altVuelo || 2.4, A.alto * 1.4) + (acc === "planear" ? 1.2 : 0);
    if (!C.sinSuelo && clase === "objeto") y0 = 0.9;
  } else { A.z = 0; y0 = -A.alto / 2 - Y0; }
  // Persecución de un ave o una aeronave: vuela más alto y la cámara se nivela (se ven el horizonte y los cerros).
  const vueloAlto = medio === "aire" && !C.sinSuelo && d.camara === "persecucion" && clase !== "objeto";
  if (vueloAlto) y0 = Math.max(y0, ALTURA_VUELO[id] ?? (clase === "animal_aire" ? 6 : 9));
  // El cohete viaja acostado (punta a +x) salvo cuando despega, aterriza o espera.
  if (id === "cohete" && a.ajuste && (medio === "aire" || medio === "espacio") && !["despegar", "aterrizar", "flotar", "esperar"].includes(acc)) {
    a.ajuste.rotation.z = -Math.PI / 2; a.ajuste.position.y = -0.75;
    [A.alto, A.largo] = [1.0, 3.4];
  }

  // Vías y utilería que dependen del actor o de la acción.
  if (id === "tren" && medio === "tierra") {
    franja(C, A.z, 2.4, sueloY + 0.012, pintaRieles, 2);
    [-0.62, 0.62].forEach((dz) => C.escena.add(malla(new THREE.BoxGeometry(ANCHO, 0.09, 0.08), mat("#9aa0a6", { metalness: 0.7, roughness: 0.3 }), 0, sueloY + 0.06, A.z + dz)));
  }
  if (id === "avion" && (acc === "despegar" || acc === "aterrizar") && !["carretera", "calle"].includes(d.lugar) && medio === "tierra") pista(C, A.z, 4.2, sueloY + 0.01);
  if (acc === "estacionar") {
    const borde = C.borde ?? A.z + A.ancho + 1.4;
    A.zParque = borde - A.ancho / 2 - 0.15;
    A.z = A.zParque - Math.max(1.3, A.ancho + 0.6);
    if (C.borde == null) C.escena.add(malla(new THREE.BoxGeometry(ANCHO, 0.16, 0.3), mat("#cfcac0", { roughness: 0.9 }), 0, sueloY + 0.08, borde + 0.15));
    const raya = mat("#f4f4ef", { roughness: 0.8 });
    [-1, 1].forEach((s) => { const r = malla(new THREE.PlaneGeometry(0.1, A.ancho + 0.5), raya, s * (A.largo / 2 + 0.5), sueloY + 0.015, A.zParque); r.rotation.x = -Math.PI / 2; C.escena.add(r); });
    if (d.lugar === "calle" && clase === "vehiculo_tierra") {
      [-1, 1].forEach((s, i) => {
        const otro = envolverModelo("auto", mat(i ? "#8fa3b8" : "#c7c2b8", { metalness: 0.4, roughness: 0.35 }), mat("#d8d8d8"), {});
        otro.grupo.position.set(s * (A.largo / 2 + 2.1), sueloY - Y0, borde - 0.62 - 0.15);
        otro.animar("esperar", 0, 0);
        otro.grupo.traverse((o) => { o.userData.conEnv = true; });
        C.escena.add(otro.grupo);
      });
    }
  }
  let humo = null;
  if (id === "cohete" && (acc === "despegar" || acc === "aterrizar") && medio === "tierra") {
    C.escena.add(malla(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 24), mat("#9aa0a6"), 0, sueloY - 0.15 + 0.15, A.z), malla(new THREE.BoxGeometry(0.4, 4.6, 0.4), mat("#c0392b", { metalness: 0.4 }), -1.5, sueloY + 2.3, A.z - 0.4));
    y0 += 0.3;
    const azar = rng(55), gris = mat("#eceae4", { roughness: 1, transparent: true, depthWrite: false });
    humo = [];
    for (let i = 0; i < 22; i++) { const b = malla(new THREE.SphereGeometry(0.5, 12, 8), gris.clone()); humo.push({ b, fase: azar() * 2.4, lado: (azar() - 0.5) * 2 }); C.escena.add(b); }
  }

  // Encuadre.
  let marcoAlto = A.alto, marcoLargo = Math.min(A.largo, A.alto * 2.2 + 2);
  if (acc === "saltar") marcoAlto += 0.35 * A.alto + 0.3;
  if (acc === "rebotar") marcoAlto += Math.max(1.2, A.alto * 1.5);
  if (acc === "planear") { A.radio = id === "globo" ? 2.2 : lim(A.largo * 1.5, 2.2, 4.5); if (d.camara !== "general") marcoLargo = A.radio + A.largo; marcoAlto = A.alto + 1.5; }
  if (acc === "caer") marcoAlto = A.alto * 2 + 0.8;
  if (acc === "estacionar") marcoLargo = A.largo * 1.6;
  const D = distanciaCam(d.camara, marcoAlto, marcoLargo, A.ancho);
  A.ejeZ = d.camara === "frente" || d.camara === "persecucion";
  const verAncho = (d.camara === "general" ? 1.65 : 1) * D * (d.camara === "cenital" && vertical ? tanV : tanH);
  A.cruce = verAncho * 1.08 + A.largo * 0.6;
  A.caida = D * tanV * 0.75 + A.alto;
  const estado = (ACCIONES[acc] || ACCIONES.girar)(C, A);

  // Nodos: raiz (posición y giro) → pie (pivote en los pies, para aplastar o acostar) → actor.
  const raiz = new THREE.Group(), pie = new THREE.Group(), cuerpo = new THREE.Group();
  raiz.rotation.order = "YZX";
  pie.position.y = Y0; cuerpo.position.y = -Y0;
  cuerpo.add(a.grupo); pie.add(cuerpo); raiz.add(pie);
  C.escena.add(raiz);
  // Sombra de contacto: mancha suave bajo el actor (la sombra proyectada la pone el sol).
  const sombra = C.sinSuelo || medio === "agua" ? null : malla(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: texManchita(), color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false }));
  if (sombra) { sombra.rotation.x = -Math.PI / 2; sombra.userData.sinSombra = sombra.userData.sinAO = true; C.escena.add(sombra); }
  // Huellas en el suelo y estela en el agua.
  let huella = null, estela = null;
  try { huella = crearHuella(C, A, acc, estado, C.huella[porVia ? "via" : "tierra"], sueloY); } catch (err) { console.error("[escena] sin huellas", err); }
  try {
    if (!DEPURA.sinEstela && medio === "agua" && C.aguas.length && (clase === "vehiculo_agua" || clase === "persona" || id === "perro")) { estela = crearEstela({ largo: A.largo, ancho: A.ancho }); C.escena.add(estela.malla); }
  } catch (err) { console.error("[escena] sin estela", err); estela = null; }
  let faro = null;
  if (C.noche && clase === "vehiculo_tierra") { faro = new THREE.SpotLight(0xfff1c0, 40, 18, 0.45, 0.55); C.escena.add(faro, faro.target); }
  const zz = acc === "dormir" ? zetas(C) : null;
  const M = C.cuento && d.momento === "noche" ? NOCHE_CUENTO : MOMENTOS[d.momento];
  aplicarMomento(C, M);
  // El telón de cerros del lugar al frente, atrás y del lado de la cámara: lo ven las cámaras que miran a lo largo
  // del camino (persecución, frente) y cualquier cámara que gire o suba.
  if (!C.sinSuelo && C.telon) { telon(C, "+x", A.z); telon(C, "-x", A.z); telon(C, "+z", 0); }
  // Sol bajo (amanecer, atardecer): destello de lente cuando entra al cuadro y nada lo tapa.
  let destello = null;
  try { if (M.halo && M.cielo.fisico && !C.espacio) destello = crearDestello(C.escena, { dir: C.sinSuelo ? haciaAstro(M.cielo.el, M.cielo.az).setY(Math.sin(THREE.MathUtils.degToRad(M.cielo.el)) - 0.22).normalize() : haciaAstro(M.cielo.el, M.cielo.az), color: M.sol }); } catch (err) { console.error("[escena] sin destello de lente", err); }
  if (destello) {
    destello.dir = haciaAstro(M.cielo.el, M.cielo.az);
    if (C.sinSuelo) { destello.dir.y -= 0.22; destello.dir.normalize(); }      // el mismo desnivel con que se dibuja ese cielo
    C.aguas.forEach((A2) => A2.ocultar(destello.grupo));
  }
  C.destelloDir = destello ? destello.dir : null;
  // De noche (o con lluvia o niebla), los faros de un vehículo llevan un resplandor suave.
  const resplandores = (M.lamparas ?? 0) >= 1 && clase === "vehiculo_tierra" && FAROS[id] ? (FAROS[id][2] ? [-1, 1] : [0]).map((lado) => ({ lado, r: crearResplandor(C.escena, { color: "#fff0c8" }) })) : null;
  // Enfoque: las cámaras cercanas dicen a qué distancia está el actor; las abiertas y las aéreas, todo nítido.
  const conFoco = ["lateral", "frente", "persecucion", "orbita"].includes(d.camara) && !vueloAlto && !C.espacio;
  // De noche (o con lluvia/niebla y faroles), las dos lámparas de cada fila más cercanas al actor alumbran
  // de verdad: luces puntuales que siguen a esas lámparas y se apagan suave antes de cambiar de lámpara.
  const focos = (M.lamparas ?? 0) >= 1.5 ? C.filasLamp.slice(0, 2).map((fila) => ({ fila, luces: [0, 1].map(() => {
    const l = new THREE.PointLight(col("#ffcf8a"), 0, 9, 2);
    C.escena.add(l);
    return l;
  }) })) : [];
  const fuerzaFoco = 14 * Math.min(1, (M.lamparas ?? 0) / 4);

  const vel = lim(Number(d.velocidad) || 1, 0.25, 4);
  const camaraDe = vueloAlto ? CAMARAS.persecucionAire : CAMARAS[d.camara];
  const foco = { x: 0, y: 0, z: 0 };
  const focoDe = (S) => {
    foco.x = FIJAS.has(acc) ? 0 : S.x * 0.5;
    foco.z = acc === "estacionar" ? (A.z + A.zParque) / 2 : acc === "planear" ? A.z - A.radio * 0.35 : A.z;
    foco.y = y0 + Y0 + A.alto * 0.5 + S.y * S.sube + (marcoAlto - A.alto) * (acc === "caer" ? 0.3 : 0.5);
    return foco;
  };
  // Niebla según la distancia real de la cámara al foco.
  const [p0, m0] = camaraDe(focoDe(estado(0)), D, 0, A);
  const dist = Math.hypot(p0[0] - m0[0], p0[1] - m0[1], p0[2] - m0[2]);
  // Piezas del lugar que dependen del encuadre o del momento (el faro de la costa).
  for (const f of C.alFinal) f({ D, M, A, camara: d.camara, p0, m0 });
  if (C.destelloDir && !C.sinSuelo) abrirAbra(C, C.destelloDir, new THREE.Vector3(p0[0], Math.max(p0[1], (medio === "agua" ? C.agua : sueloY) + 0.35), p0[2]));
  // Niebla exponencial (perspectiva aérea): densa = el actor ya se vela un poco; si no, apenas, y lo lejano se funde
  // con el horizonte. Su color lo pone mover() con el cielo que se ve detrás, en la dirección de la cámara.
  if (!C.espacio) C.escena.fog = new THREE.FogExp2(col(M.horiz), M.densa ? 0.5 / dist : 0.9 / (dist + M.niebla[1]));
  const sueloCam = medio === "agua" ? C.agua : sueloY;
  // Objetos del grafo (piezas): antes de las sombras y de juntar los materiales que reflejan el cielo.
  let objetos = null, extras = [];
  const ocupadoExtras = [];
  try { extras = otrosActores(C, d, e, A, { p0, m0, acc, sueloY, ocupado: ocupadoExtras }); }
  catch (err) { console.error("[escena] los demás actores fallaron; queda el protagonista", err); extras = []; }
  try { objetos = vestirObjetos(C, d, A, a, raiz, cuerpo, estado, { y0, sueloY, medio, p0, m0, vel, acc, ocupado: ocupadoExtras, porId: extras.porId }); }
  catch (err) { console.error("[escena] los objetos del grafo fallaron; la escena sigue sin ellos", err); objetos = null; }
  // Cámara por texto (camara-3d.js): si la escena del video trae datos.pista_camara, manda sobre la cámara con nombre
  // (que queda como base: lo que la pista no dice). Los objetivos salen de estado(), que es puro: el conductor también
  // pregunta por otros instantes (el comienzo de cada segmento). desfase = inicio del tramo − inicio del reloj de la pista.
  const FOV_ESCENA = camara.fov;
  const objetivosPista = (desfase) => (o, tP) => {
    const S2 = estado(Math.max(0, tP - desfase) * vel);
    const px = S2.x, py = y0 + S2.y + Y0, pz = A.z + S2.z;             // pies del actor
    const fr = [Math.cos(S2.ry || 0), -Math.sin(S2.ry || 0)];          // mira a +x girado por ry
    const persona = clase === "persona";
    const tam = persona ? A.alto : Math.max(A.alto, A.largo * 0.6), ancho = A.largo;
    const ade = (k, h) => [px + fr[0] * k, py + h, pz + fr[1] * k];
    if (o.tipo === "lugar") return null;   // el lugar al aire libre es el horizonte detrás del sujeto: camara-3d.js lo mira así
    if (o.tipo === "objeto") return objetos ? objetos.objetivo(o, S2, [px, py, pz]) : null;
    if (o.tipo === "actor" && o.id && o.id !== id) return null;          // esta escena tiene un solo actor
    const ob = a.objetivos;   // animales-3d.js: cabeza y cuerpo medidos en el actor (x hacia adelante, y desde los pies)
    switch (o.parte) {
      case "cara": return { pos: ob ? ade(ob.cara[0], ob.cara[1]) : persona ? ade(A.largo * 0.08, A.alto * 0.9) : ade(A.largo * 0.42, A.alto * 0.75), tam, ancho, frente: fr };
      case "manos": return persona ? { pos: ade(A.largo * 0.3, A.alto * 0.55), tam, ancho, frente: fr } : null;
      case "pies": return { pos: ade(0, Math.min(0.15, A.alto * 0.1)), tam, ancho, frente: fr };
      case "ruedas": return { pos: ade(A.largo * 0.3, A.alto * 0.18), tam, ancho, frente: fr };
      default: return { pos: ob ? ade(ob.cuerpo[0], ob.cuerpo[1]) : ade(0, A.alto * 0.5), tam, ancho, frente: fr };
    }
  };
  const conductorPista = (eV) => {
    const c = eV && conductorDe(plan, eV, (reloj) => ({ camara, base: BASE_CAMARA[d.camara] || BASE_CAMARA.lateral, fovBase: FOV_ESCENA,
      suelo: C.sinSuelo ? null : sueloCam, objetivos: objetivosPista(inicioTramo(plan, eV) - reloj.inicio) }));
    return c ? { mover: c.mover, desfase: inicioTramo(plan, eV) - c.reloj.inicio } : null;
  };
  const radioSombra = lim(dist * 0.95, 7, 28);
  prepararSombras(C.escena);
  // Lugares abiertos (desierto, montaña, campo, carretera, nieve): cajas de sombra de afuera, para que también haya sombras lejos.
  let cascadas = null;
  try { cascadas = C.cascadas && C.sol && !C.espacio ? crearCascadas(C.escena, C.sol) : null; if (cascadas) cascadas.vestir(); }
  catch (err) { console.error("[escena] las sombras en cascada fallaron; queda la sombra de siempre", err); cascadas = null; }
  // Reflejos del cielo (entorno PMREM) en el actor, los autos estacionados y el agua; visuales-3d.js los pone en cada cuadro.
  if (C.entorno) {
    const mats = new Set(C.conEnv);
    C.escena.traverse((o) => { if (o.isMesh && (o.userData.conEnv || esDe(o, raiz))) [].concat(o.material).forEach((m) => { if (m && m.isMeshStandardMaterial) mats.add(m); }); });
    C.escena.userData.env = { textura: C.entorno, intensidad: M.env, materiales: [...mats] };
  }

  // Altura del terreno (suelo, agua o el cerro más alto) bajo un punto del mundo, en el cuadro actual. La usa mover para
  // que la cámara no se meta bajo un cerro; queda en userData para la cámara por texto.
  const _lt = new THREE.Vector3();
  C.escena.userData.alturaTerreno = (x, z) => {
    let h = sueloCam;
    for (const R of C.relieves) {
      if (!R.campo) continue;
      R.m.updateMatrixWorld();
      _lt.set(x, 0, z);
      R.m.worldToLocal(_lt);
      h = Math.max(h, R.m.position.y + alturaRelieve(R.campo, _lt.x, _lt.z));
    }
    return h;
  };

  return { escena: C.escena, mover(t, eV) {
    const tA = t * vel, S = estado(tA);
    raiz.position.set(S.x, y0 + S.y, A.z + S.z);
    raiz.rotation.set(S.rx, S.ry, S.rz);
    const sy = S.sy || 1;
    pie.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    if (S.tumbado) { pie.rotation.z = Math.PI / 2; raiz.position.x += A.alto * 0.5; raiz.position.y += 0.35; } else pie.rotation.z = 0;
    a.animar(S.anim, tA, S.dist);
    for (const x of extras) {
      x.g.position.set(raiz.position.x + x.dx, raiz.position.y + x.alto, raiz.position.z + x.dz);
      x.g.rotation.set(0, S.ry + x.ry, 0);
      x.a.animar(x.acc === S.anim || !x.acc ? S.anim : x.acc, tA + x.fase, S.dist);
    }
    for (const R2 of extras.rebanos || []) R2.mover(raiz, S, tA);
    if (objetos) objetos.mover(t);
    const av = S.avance;
    const f = focoDe(S);
    const [pos, mira] = camaraDe(f, D, t, A);
    if (CAM_PRUEBA) { pos[0] = f.x + CAM_PRUEBA[0]; pos[1] = f.y + CAM_PRUEBA[1]; pos[2] = f.z + CAM_PRUEBA[2]; mira[0] = f.x; mira[1] = f.y; mira[2] = f.z; }
    const pista = conductorPista(eV);
    let infoPista = null;
    if (pista) {
      infoPista = pista.mover(t + pista.desfase);            // t del tramo → t de la pista
    } else {
      if (!C.sinSuelo) pos[1] = Math.max(pos[1], sueloCam + 0.35);
      if (camara.fov !== FOV_ESCENA) { camara.fov = FOV_ESCENA; camara.updateProjectionMatrix(); }   // una pista pudo cambiar el lente
      camara.position.set(pos[0], pos[1], pos[2]);
      camara.lookAt(mira[0], mira[1], mira[2]);
    }
    // ── Desde aquí todo lee camara.position y camara.matrixWorld: quien coloque la cámara de otra forma (cámara por
    //    texto) sólo reemplaza las líneas de arriba. La cámara nunca queda bajo el suelo, el agua ni un cerro.
    const cp = camara.position;
    if (!C.sinSuelo) { const hT = C.escena.userData.alturaTerreno(cp.x, cp.z) + 0.8; if (cp.y < hT) { cp.y = hT; if (!pista) camara.lookAt(mira[0], mira[1], mira[2]); } }
    camara.updateMatrixWorld();
    // La niebla se mide con la distancia real de la cámara al actor: desde lejos no lo vela más que de cerca.
    if (C.escena.fog && C.escena.fog.isFogExp2) { const dn = Math.max(2, Math.hypot(cp.x - f.x, cp.y - f.y, cp.z - f.z)); C.escena.fog.density = M.densa ? 0.5 / dn : 0.9 / (dn + M.niebla[1]); }
    // Hacia dónde mira la cámara en el plano (para el color de la niebla y para correr la caja de sombra al frente).
    camara.getWorldDirection(_fw);
    _fw.y = 0;
    if (_fw.lengthSq() < 0.04) _fw.set(0, 0, -1);
    _fw.normalize();
    if (C.cielo) {
      C.cielo.malla.position.copy(camara.position);
      if (C.escena.fog) { _vh.copy(_fw); _vh.y = 0.035; C.cielo.colorHacia(_vh.normalize(), C.escena.fog.color); }
    }
    if (C.sol) {
      _ps.set(f.x, C.sinSuelo ? f.y : sueloY, f.z).addScaledVector(_fw, C.sinSuelo ? 0 : radioSombra * 0.35);
      encuadrarSombra(C.sol, C.solDir, _ps, radioSombra);
      if (cascadas) cascadas.encuadrar(C.solDir, _ps, _fw);
    }
    // Lo que se interpone entre la cámara y el actor se esconde (postes, árboles, totoras que pasan).
    if (d.camara !== "cenital") {
      const ax = raiz.position.x, az = raiz.position.z, L = Math.hypot(ax - cp.x, az - cp.z) || 1;
      C.vista = { cx: cp.x, cy: cp.y, cz: cp.z, fx: ax, fy: raiz.position.y + Y0 + A.alto * 0.5, fz: az, umax: 1 - (Math.max(A.largo, A.ancho) * 0.5 + 0.5) / L };
    }
    for (const x of C.texturas) x.tex.offset.x = x.x0 + (av * x.capa + tA * x.flujo) / x.baldosa;
    for (const A2 of C.aguas) A2.mover(t, av + tA * A2.flujo);
    for (const f2 of C.pasantes) f2(av, t);
    for (const f2 of C.mecen) f2(t);
    for (const { fila, luces: ls } of focos) {
      // Las dos lámparas de la fila más cercanas al foco; su luz baja a cero a un paso de distancia (sin saltos).
      let a = null, b = null, da = Infinity, db = Infinity;
      for (const it of fila.focos) {
        const x = envolverL(it.x - av), dd = Math.abs(x - f.x);
        if (dd < da) { b = a; db = da; a = [x, it]; da = dd; } else if (dd < db) { b = [x, it]; db = dd; }
      }
      [[a, da], [b, db]].forEach(([c, dd], i) => {
        const l = ls[i];
        if (!c) { l.intensity = 0; return; }
        l.position.set(c[0], c[1].y - 0.3, c[1].z);
        l.intensity = fuerzaFoco * (1 - suave((dd - fila.paso * 0.3) / (fila.paso * 0.7)));
      });
    }
    if (C.particulas) C.particulas(t, av, f);
    if (huella) huella(tA, S);
    if (estela) {
      // rapidez sobre el agua (derivada del camino: avance del mundo más lo que se mueve el actor)
      const S0 = estado(tA - 0.05), rap = Math.hypot(S.x + S.avance - S0.x - S0.avance, S.z - S0.z) / 0.05;
      estela.mover(raiz.position.x, C.agua + 0.012, raiz.position.z, S.ry, rap / (clase === "vehiculo_agua" ? 3.2 : 1.4), av + raiz.position.x, t);
    }
    if (conFoco) {
      const dd = Math.hypot(cp.x - raiz.position.x, cp.y - (raiz.position.y + Y0 + A.alto * 0.5), cp.z - raiz.position.z), post = C.escena.userData.post;
      if (!post.foco) post.foco = { distancia: dd, apertura: 0 };
      post.foco.distancia = dd;
      post.foco.apertura = lim(1.6 / dd, 0.12, 0.4);
      if (infoPista) { post.foco.distancia = infoPista.distancia; if (infoPista.foco) post.foco.apertura = Math.max(post.foco.apertura, Math.min(0.5, infoPista.foco.apertura)); }
    }
    if (destello) destello.mover(() => astroVisible(C, destello.dir, raiz, A, av));
    if (resplandores) {
      raiz.updateMatrixWorld();
      const [fx, fy, fz] = FAROS[id];
      _fa.set(1, 0, 0).transformDirection(raiz.matrixWorld);
      for (const { lado, r } of resplandores) {
        _fp.set(fx + 0.05, Y0 + fy, fz * lado).applyMatrix4(raiz.matrixWorld);
        _fc.copy(camara.position).sub(_fp);
        const lejos = _fc.length() || 1, cara = suave((_fa.dot(_fc) / lejos + 0.1) / 0.8);   // 1 = el faro mira a la cámara
        _fp.addScaledVector(_fc, 0.15 / lejos);      // un poco hacia la cámara: no empata en profundidad con el faro ni el capó
        r.poner(_fp.x, _fp.y, _fp.z, 0.16 * cara * Math.min(1, (M.lamparas ?? 0) / 2), 0.45 + 0.75 * cara);
      }
    }
    if (sombra) {
      const alto = Math.max(0, raiz.position.y - y0 + (vueloAlto ? y0 - 2.4 : 0)), k = lim(1 - alto / 6);
      sombra.position.set(raiz.position.x, sueloY + 0.02, raiz.position.z);
      const alas = clase === "animal_aire" ? 0.35 : 0.6;
      sombra.scale.set(A.largo * 0.62 * (0.6 + 0.4 * k), A.ancho * alas * 1.25 * (0.6 + 0.4 * k), 1);
      sombra.rotation.z = S.ry;
      sombra.material.opacity = 0.34 * k;
    }
    if (faro) { faro.position.set(raiz.position.x + A.largo * 0.5, sueloY + 0.6, raiz.position.z); faro.target.position.set(raiz.position.x + 9, sueloY, raiz.position.z); faro.target.updateMatrixWorld(); }
    if (zz) zz(raiz.position.x + A.largo * 0.3, y0 + Y0 + A.alto * (S.tumbado ? 0.3 : 0.75), raiz.position.z, t);
    if (humo) {
      const alt = Math.max(0, S.y);
      for (const h of humo) {
        const edad = (tA + h.fase) % 2.4, activo = acc === "despegar" ? 1 : lim((PERFIL.aterrizar + 0.5 - tA) / 0.5);
        h.b.position.set(h.lado * (0.4 + edad * 1.6), sueloY + 0.1 + Math.min(alt, 2) * 0.3 + edad * 0.3, A.z + edad * 0.6);
        h.b.scale.setScalar(0.4 + edad * 1.4);
        h.b.material.opacity = Math.max(0, 0.8 - edad * 0.33) * (alt > 30 ? 0 : 1) * activo;
      }
    }
  } };
}

// ── Más actores (datos.escena.grafo.actores) ──────────────────────────────────
// «Tres niños juegan»: el protagonista con cantidad 3 son tres; «un niño y su perro»: el perro a su lado; «David con sus
// tres ovejas»: tres ovejas. Cada entrada del grafo es un grupo con su cantidad: el grupo tiene su sitio (posicion) y sus
// miembros se reparten alrededor en espiral, sin pisarse, sin taparle la cámara al protagonista y del lado que no da
// a la cámara. Las personas son avatares completos (caros: MIOS_ACTORES.extras por calidad). Los animales: los primeros
// animados de verdad (MIOS_EPOCA.animales) y el resto del rebaño, hasta MIOS_EPOCA.rebano, instanciado desde una pose fija
// del mismo animal (una llamada de dibujo por malla para todo el rebaño). Cada actor conserva su color en todas las
// tomas: la ropa sale de rasgos.color_ropa, el pelaje de su color del grafo (o del protagonista, si es su copia).
const MIOS_ACTORES = { vista: { extras: 3 }, final: { extras: 5 }, alta: { extras: 8 } }[CALIDAD] || { extras: 5 };
if (window.__ESTUDIO_AJUSTES && window.__ESTUDIO_AJUSTES.extras != null) MIOS_ACTORES.extras = window.__ESTUDIO_AJUSTES.extras;
const ROPA_EXTRA = ["#c0392b", "#d4a017", "#27ae60", "#8e44ad", "#2e86c1"];
const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _p4 = new THREE.Vector3(), _s4 = new THREE.Vector3(), _ejeY = new THREE.Vector3(0, 1, 0);
// Un tono algo más claro u oscuro para el miembro j de un grupo (los tres hermanos no van idénticos); j = 0, el mismo.
function matiz(hex, j) {
  if (!hex || !j) return hex;
  const c = col(hex), k = [1, 1.14, 0.86, 1.08, 0.92][j % 5];
  c.r = Math.min(1, c.r * k); c.g = Math.min(1, c.g * k); c.b = Math.min(1, c.b * k);
  return "#" + c.getHexString();
}
// Rebaño instanciado: las mallas del animal en una pose fija (dos poses si son varios), una InstancedMesh por malla.
function rebano(C, crear, acc, puestos) {
  const poses = puestos.length >= 3 ? [0.35, 1.9] : [0.35];
  const salida = [];
  poses.forEach((tp, v) => {
    const mios = puestos.filter((_, i) => i % poses.length === v);
    if (!mios.length) return;
    let a3;
    try { a3 = crear(); } catch (err) { console.error("[escena] el rebaño falló", err); return; }
    if (!a3 || !a3.grupo) return;
    a3.animar(acc, tp, 0);
    a3.grupo.updateMatrixWorld(true);
    const inv = a3.grupo.matrixWorld.clone().invert(), mallas = [];
    let piel = true;
    a3.grupo.traverse((o) => { if (o.isSkinnedMesh) piel = false; });
    if (!piel) return;                                    // un esqueleto con piel no se instancia: quedan los animados
    a3.grupo.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, mios.length);
      im.frustumCulled = false;
      im.boundingSphere = esferaFija();                  // las instancias se mueven con t: esfera fija (3D.md)
      im.userData.conEnv = true;
      C.escena.add(im);
      mallas.push({ im, rel: inv.clone().multiply(o.matrixWorld) });
    });
    salida.push({ mallas, mios });
  });
  return {
    mover(raiz, S, t) {
      for (const { mallas, mios } of salida) mios.forEach((m, i) => {
        _q4.setFromAxisAngle(_ejeY, S.ry + m.ry + 0.1 * Math.sin(t * 0.5 + m.fase));
        _p4.set(raiz.position.x + m.dx, raiz.position.y + m.alto, raiz.position.z + m.dz);
        _s4.setScalar(m.s);
        _m4.compose(_p4, _q4, _s4);
        for (const { im, rel } of mallas) { _m4b.multiplyMatrices(_m4, rel); im.setMatrixAt(i, _m4b); im.instanceMatrix.needsUpdate = true; }
      });
    },
  };
}
function otrosActores(C, d, e, A, k) {
  const g = d.grafo, lista = (g && g.actores) || [];
  const salida = [];
  salida.rebanos = []; salida.porId = new Map();
  if (!lista.length || MIOS_ACTORES.extras <= 0) return salida;
  const lejos = Math.sign(A.z - k.p0[2]) || -1, esc = Math.max(1, A.largo * 1.1, A.ancho * 1.2);
  // Los grupos: otros actores distintos primero (dicen más de la escena), luego las copias del protagonista.
  const grupos = [];
  for (const x of lista.slice(1)) {
    if (x.posicion === "encima" || x.posicion === "en_brazos" || x.implicito) continue;
    if (x.tipo === "bebe" && (g.relaciones || []).some((r) => r.a === x.id && ["carga", "lleva_en_brazos", "en_brazos", "sostiene", "abraza", "arrulla", "carga_a"].includes(r.tipo))) continue;
    const id = ACTORES[x.tipo] || MODELOS[x.tipo] ? x.tipo : x.tupla || x.tipo, clase = CLASE[id] || "objeto";
    if (C.antiguo && (clase.startsWith("vehiculo") || clase === "objeto" || id === "robot") && !["canoa", "carreta"].includes(id)) continue;   // nada moderno en tiempos antiguos
        const abrazo = (g.relaciones || []).some((r) => r.de === x.id && r.a === lista[0].id && r.tipo === "junto_a") && (x.gesto === "abraza" || lista[0].gesto === "abraza");
    grupos.push({ id, x, clase, n: Math.max(1, Math.min(clase === "persona" ? 8 : MIOS_EPOCA.rebano, x.cantidad || 1)), posicion: x.posicion, accion: x.accion, copia: false, abrazo });
  }
  const p0 = lista[0];
  if (p0 && (p0.cantidad || 1) > 1) grupos.push({ id: A.id, x: p0, clase: A.clase, n: Math.min(A.clase === "persona" ? 8 : MIOS_EPOCA.rebano + 1, p0.cantidad) - 1, posicion: "grupo", accion: null, copia: true });
  // Cupos: una persona y un animal animado por grupo primero; después, el resto de cada grupo hasta el cupo.
  let personas = MIOS_ACTORES.extras, animales = Math.max(MIOS_EPOCA.animales, 1);
  const esPersona = (q) => q.clase === "persona";
  for (const q of grupos) { q.vivos = 0; if (esPersona(q) ? personas > 0 : animales > 0) { q.vivos = 1; if (esPersona(q)) personas--; else animales--; } }
  for (const q of grupos) while (q.vivos && q.vivos < q.n && (esPersona(q) ? personas > 0 : animales > 0)) { q.vivos++; if (esPersona(q)) personas--; else animales--; }
  // Sitios: lo que ya está ocupado (el protagonista) y la línea de la cámara al protagonista.
  let fx = -k.p0[0], fz = A.z - k.p0[2];                    // de la cámara hacia el protagonista (x ≈ 0)
  const nf = Math.hypot(fx, fz) || 1; fx /= nf; fz /= nf;
  const sx = -fz, sz = fx;
  const HUECOS = [[-1.1, 0.7], [1.1, 0.9], [-2.1, 0.25], [2.1, 0.35], [0, 2.0], [-3.1, 1.3], [3.1, 1.5], [-1.6, 2.6], [1.7, 2.9], [0, 3.6]].map(([l, f]) => [sx * l + fx * f, sz * l + fz * f]);
  const POS = { detras: [-1.9, 0.15], frente: [1.9, 0.15], al_lado: [0.1, 1.15], izquierda: [-1.3, 0.7], derecha: [1.3, 0.7], fondo: [0.6, 3.4], arriba: [0.4, 1.4] };
  const ocupado = [{ x: 0, z: A.z, r: Math.max(A.largo, A.ancho) * 0.5 + 0.15 }];
  const cx = k.p0[0], cz = k.p0[2];
  const tapa = (x, z, r) => {                                // ¿entre la cámara y el protagonista?
    const dx = -cx, dz = A.z - cz, L2 = dx * dx + dz * dz || 1, u = lim(((x - cx) * dx + (z - cz) * dz) / L2);
    return u > 0.05 && u < 0.98 && Math.hypot(cx + dx * u - x, cz + dz * u - z) < r + 0.35;
  };
  const libre = (x, z, r) => !ocupado.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.12) && !tapa(x, z, r);
  let hueco = 0;
  for (const q of grupos) {
    if (q.n <= 0) continue;
    const aereo = AEREAS.has(q.clase);
    if (A.medio === "agua" && !(q.clase.endsWith("agua") || aereo)) continue;     // nadie camina sobre el mar
    if (A.medio === "tierra" && q.clase.endsWith("agua") && q.clase !== "animal_agua") continue;
    const persona = q.clase === "persona", acc2 = q.accion || k.acc;
    const vuelve = q.posicion === "frente" && !MUEVEN.has(acc2);                  // de frente, mirando al protagonista
    const alto = aereo && !AEREAS.has(A.clase) ? 3 : 0;
    // el color de cada miembro: el del grafo; la copia del protagonista, el del protagonista
    const colorGrupo = persona ? ((q.x.rasgos || {}).color_ropa || null) : (q.x.color || (q.copia ? d.color : null));
    const eDe = (j) => {
      const ropa = persona ? matiz(colorGrupo, j) || ROPA_EXTRA[(salida.length) % ROPA_EXTRA.length] : matiz(colorGrupo, j && q.copia ? 0 : j);
      const rasgos = { ...((q.x && q.x.rasgos) || {}) };
      if (persona && rasgos.color_ropa) rasgos.color_ropa = ropa;
      const base = q.x.ref || q.x.id || q.id;
      return { ...e, datos: { ...(e.datos || {}), escena: { ...d, actor: q.id, color: ropa, color2: null,
        apariencia: { id: j ? `${base}-${j}` : base, rasgos, nombre: (q.x && q.x.nombre) || "", gid: q.copia ? null : (q.x && q.x.id) || null } },
        aspecto: { ...asp(e), color: ropa || undefined } } };
    };
    // el primero, para medir el tamaño del grupo
    let a0;
    try { a0 = q.vivos ? crearActor(q.id, eDe(0)) : null; } catch (err) { console.error("[escena] un actor más falló; sigue sin él", err); a0 = null; }
    const largo = a0 ? a0.largo : (TAM[q.id] || [1.4, 1.4])[1], ancho = a0 ? a0.ancho || lim(largo * 0.45, 0.4, 2.5) : 0.8;
    const r = Math.max(persona ? 0.32 : 0.3, Math.max(largo, ancho) * (persona ? 0.5 : 0.42));
    const sep = persona ? 0.85 : Math.max(largo * 0.95, ancho * 1.6, 0.7);
    // el ancla del grupo
    let [ax, az] = q.copia || !POS[q.posicion] ? [0, 0] : POS[q.posicion];
    ax *= esc; az *= lejos * esc;
    const puestos = [];
    if (q.abrazo && persona) {
      // abrazo: frente a frente y pegados (el protagonista mira a +x; quien lo abraza, de vuelta)
      const x = Math.max(A.largo, 0.35) * 0.5 + 0.22;
      ocupado.push({ x, z: A.z, r: 0.25 });
      puestos.push({ dx: x, dz: 0, j: 0, abrazo: true });
    }
    for (let j = 0, intento = 0; puestos.length < q.n && intento < q.n * 6 + 12; intento++) {
      let x, z;
      if (q.copia) { const h = HUECOS[hueco++ % HUECOS.length], vuelta = Math.floor((hueco - 1) / HUECOS.length); x = h[0] * esc * (1 + vuelta * 0.6); z = A.z + h[1] * esc * (1 + vuelta * 0.6); }
      else if (intento === 0) { x = ax; z = A.z + az; }
      else { const rr = sep * 0.82 * Math.sqrt(intento + 0.3), th = intento * 2.39996 + String(q.x.id || q.id).length; x = ax + Math.cos(th) * rr; z = A.z + az + Math.sin(th) * rr * 0.8; }
      if (Math.sign(z - A.z) === -lejos && Math.abs(z - A.z) > 0.4 && !q.copia) z = A.z + (z - A.z) * -0.6;   // nada del lado de la cámara
      if (!libre(x, z, r)) continue;
      ocupado.push({ x, z, r });
      puestos.push({ dx: x, dz: z - A.z, j: puestos.length });
      j++;
    }
    if (!puestos.length) continue;
    const azar = rng(17 + String(q.x.id || q.id).length * 31 + puestos.length);
    // las aves «arriba» vuelan donde la cámara del primer cuadro las ve (no salen del cuadro)
    const enVista = (pu) => {
      if (!alto) return alto;
      const cam0 = camara.clone();
      cam0.position.set(k.p0[0], k.p0[1], k.p0[2]); cam0.lookAt(k.m0[0], k.m0[1], k.m0[2]); cam0.updateMatrixWorld(); cam0.updateProjectionMatrix();
      const sueloY = k.sueloY ?? C.Y;
      for (let h = alto; h > 0.6; h -= 0.25) {
        _vc.set(pu.dx, sueloY + h + 0.3, A.z + pu.dz).project(cam0);
        if (Math.abs(_vc.y) < 0.72 && _vc.z < 1) { if (Math.abs(_vc.x) > 0.85) pu.dx *= 0.6; return h; }
      }
      return 0.8;
    };
    puestos.forEach((pu, i) => {
      pu.ry = vuelve || pu.abrazo ? Math.PI : persona || MUEVEN.has(acc2) ? 0 : (azar() - 0.5) * 0.9;
      pu.fase = 0.37 * (salida.length + 1) + 0.21 * i;
      pu.alto = enVista(pu);
      pu.s = persona || i < q.vivos ? 1 : 0.92 + azar() * 0.14;
    });
    // los animados
    puestos.slice(0, q.vivos).forEach((pu, i) => {
      let a2 = i === 0 ? a0 : null;
      if (!a2) { try { a2 = crearActor(q.id, eDe(pu.j)); } catch (err) { console.error("[escena] un actor más falló; sigue sin él", err); return; } }
      if (!a2 || !a2.grupo) return;
      const g2 = new THREE.Group();
      g2.add(a2.grupo);
      a2.grupo.traverse((o) => { if (o.isMesh) o.userData.conEnv = true; });
      C.escena.add(g2);
      salida.push({ a: a2, g: g2, dx: pu.dx, dz: pu.dz, alto: pu.alto, acc: aereo && pu.alto ? "volar" : acc2, ry: pu.ry, fase: pu.fase });
      if (i === 0 && !q.copia && q.x.id) salida.porId.set(q.x.id, a2);
    });
    // el resto del rebaño, instanciado (sólo animales en tierra; los que vuelan o las personas sin cupo no se dibujan)
    const resto = puestos.slice(q.vivos);
    if (resto.length && !persona && !aereo) {
      const R2 = rebano(C, () => crearActor(q.id, eDe(0)), acc2, resto);
      if (R2) salida.rebanos.push(R2);
    }
  }
  k.ocupado.push(...ocupado.slice(1));
  return salida;
}

// ── Objetos del grafo (datos.escena.grafo.objetos) ──────────────────────────
// La antorcha en la mano, la mochila en la espalda, la mesa con una olla al lado del camino, el faro al fondo: piezas
// de assets/js/piezas (piezas-escena-3d.js). Lo que va en la mano sigue a la mano en cada cuadro; lo que está en el
// suelo pasa con el mundo (pasa(): crece en el borde del tramo y se esconde si tapa al actor). Sin grafo o sin piezas,
// la escena queda como antes. k = { y0, sueloY, medio, p0, m0, vel, acc }.
const _vc = new THREE.Vector3(), _vr = new THREE.Vector3();
function vestirObjetos(C, d, A, a, raiz, cuerpo, estado, k) {
  const g = d.grafo;
  const items = piezasDelGrafo(g, C.epoca);          // filtro de época (piezas-escena-3d.js): sólo piezas de época
  if (!items.length) return null;
  const oscuro = oscuroDe(g.hora || d.hora, g.clima || d.clima, d.momento);
  const huesos = A.clase === "persona" ? huesosDe(a) : null;
  const prota = ((g.actores || [])[0] || {}).id || "actor1";
  const sueloY = k.sueloY, S0 = estado(0), medioTierra = k.medio === "tierra";
  const dibujados = [], manos = [], luzes = [], ocupado = [...(k.ocupado || [])];
  let nLuces = 0;
  const luz = (p, it, sem, enMano = false) => {
    if (nLuces >= MIOS_PIEZAS.piezasLuces) return;
    const l = encender(p, it, oscuro, sem, enMano);
    if (l) { luzes.push(l); nLuces++; }
  };
  // Cámara del primer cuadro (para no poner nada entre ella y el actor, y que lo puesto se vea).
  const cam0 = camara.clone();
  cam0.position.set(k.p0[0], k.p0[1], k.p0[2]); cam0.lookAt(k.m0[0], k.m0[1], k.m0[2]); cam0.updateMatrixWorld(); cam0.updateProjectionMatrix();
  const lejos = Math.sign(A.z - cam0.position.z) || -1;       // el lado del camino que no da a la cámara
  // Dónde se ve el actor cuando aparece la pieza: en las acciones que avanzan, el mundo corre; lo del suelo se pone
  // para que llegue a su lado a los ~2,5 s (y vuelva cada tramo LM).
  const tVer = (k.acc === "esperar" || !MUEVEN.has(k.acc)) ? 0 : 2.5 * k.vel, av0 = estado(tVer).avance || 0;
  // Quien avanza deja atrás lo del suelo: vuelve a pasar cada ~6 s (cada toma lo ve), no cada tramo LM del paisaje.
  const rapidez = (estado(4).avance - estado(0).avance) / 4;
  const periodo = (capa) => capa < 0.6 ? LM * 1.6 : rapidez > 0.2 ? lim(rapidez * k.vel * 6.5, 9, LM) : LM;
  const entreCamara = (x, z, r) => {
    const cx = cam0.position.x, cz = cam0.position.z, fx = S0.x, fz = A.z, dx = fx - cx, dz = fz - cz, L2 = dx * dx + dz * dz || 1;
    const u = lim(((x - cx) * dx + (z - cz) * dz) / L2), px = cx + dx * u - x, pz = cz + dz * u - z;
    return px * px + pz * pz < (r + 0.45) * (r + 0.45);
  };
  const seVe = (x, y, z) => { _vc.set(x, y, z).project(cam0); return Math.abs(_vc.x) < 0.88 && Math.abs(_vc.y) < 0.9 && _vc.z < 1; };
  function sitio(r, alto, alFondo) {
    const dzs = alFondo ? [6, 9, 13, 18].map((v) => lejos * (A.ancho * 0.5 + r + v)) : [0, 0.9, 2].map((v) => lejos * (A.ancho * 0.5 + r + 0.55 + v)).concat([-lejos * (A.ancho * 0.5 + r + 0.7)]);
    const dxs = alFondo ? [-3, 4, -7, 8, 0] : [1.4, -1.4, 2.4, -2.5, 0.6, 3.6, -3.6];
    let mejor = null;
    for (const dz of dzs) for (const dx of dxs) {
      const x = S0.x + dx, z = A.z + dz;
      if (Math.abs(z - A.z) < A.ancho * 0.5 + r + 0.3) continue;                  // el carril del actor
      if (ocupado.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r + 0.3)) continue;
      if (!alFondo && entreCamara(x, z, r)) continue;
      const ve = seVe(x, sueloY + alto * 0.5, z) || (tVer > 0);
      const nota = (ve ? 0 : 10) + Math.abs(dz) * 0.2 + Math.abs(dx) * 0.1;
      if (!mejor || nota < mejor.nota) mejor = { x, z, nota };
    }
    return mejor;
  }
  const radio = (p) => Math.max(p.tamano[0], p.tamano[2]) * 0.5;
  // Un conjunto en el suelo (pieza + copias, o una mesa con lo que lleva encima) que pasa con el mundo.
  function alSuelo(grupo, r, alto, x, z, y, capa = 1) {
    const x0 = x + av0 * capa, L = periodo(capa), oclu = capa >= 0.6;
    grupo.position.set(x0, y, z);
    C.escena.add(grupo);
    C.pasantes.push((avance) => {
      const gx = envolverL(x0 - avance * capa, L);
      grupo.position.x = gx;
      const kb = suave((L / 2 - Math.abs(gx)) / 3);              // crece desde cero en el borde del tramo
      grupo.scale.setScalar(Math.max(1e-4, kb));
      grupo.visible = kb > 1e-3 && !(oclu && estorba(C, gx, y + alto, z, r + 0.2));
    });
    ocupado.push({ x, z, r });
    return L;
  }

  // La estrella de Belén brilla en el cielo, detrás del establo (la pieza trae un poste: parecería un farol).
  let estrella = null;
  if (items.some((it) => it.id === "estrella_belen")) {
    estrella = new THREE.Group();
    // núcleo y rayos pintados en un sprite (mira solo a la cámara al dibujarse: nada que mover por cuadro)
    const rayos = textura(256, 256, (x, w) => {
      x.clearRect(0, 0, w, w);
      const c = w / 2;
      [[0, 1], [Math.PI / 2, 1], [Math.PI / 4, 0.5], [-Math.PI / 4, 0.5]].forEach(([a, k]) => {
        x.save(); x.translate(c, c); x.rotate(a);
        const g = x.createLinearGradient(-c * k, 0, c * k, 0);
        g.addColorStop(0, "rgba(255,244,200,0)"); g.addColorStop(0.5, "rgba(255,250,230,1)"); g.addColorStop(1, "rgba(255,244,200,0)");
        x.fillStyle = g; x.beginPath(); x.moveTo(-c * k, 0); x.lineTo(0, -5); x.lineTo(c * k, 0); x.lineTo(0, 5); x.closePath(); x.fill();
        x.restore();
      });
      const n = x.createRadialGradient(c, c, 0, c, c, 22); n.addColorStop(0, "rgba(255,255,255,1)"); n.addColorStop(1, "rgba(255,240,200,0)");
      x.fillStyle = n; x.fillRect(0, 0, w, w);
    });
    rayos.wrapS = rayos.wrapT = THREE.ClampToEdgeWrapping;
    const nucleo = new THREE.Sprite(new THREE.SpriteMaterial({ map: rayos, color: col("#ffffff").multiplyScalar(2.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    nucleo.scale.setScalar(5.2);
    estrella.add(nucleo);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texDisco(), color: col("#ffe9a8"), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    halo.scale.setScalar(4.5);
    estrella.add(halo);
    estrella.position.set(S0.x + 5, sueloY + 9.5, A.z + lejos * 22);
    estrella.traverse((o) => { o.userData.sinAO = o.userData.sinSombra = true; o.renderOrder = 2; });
    C.escena.add(estrella);
  }
  const encima = new Map();
  for (const it of items) if (it.donde.tipo === "encima") { if (!encima.has(it.donde.base)) encima.set(it.donde.base, []); encima.get(it.donde.base).push(it); }
  const yaPuestos = new Set();
  const conCopias = (it, p) => {
    const n = Math.min(it.cantidad, MIOS_PIEZAS.piezasCopias), r = radio(p);
    for (let i = 1; i < n; i++) {
      const q = crearObjeto(it, { semilla: i });
      if (!q) continue;
      const ang = i * 2.4;
      q.grupo.position.set(Math.cos(ang) * (r * 2 + 0.1), 0, Math.sin(ang) * (r * 2 + 0.1));
      q.grupo.rotation.y = i * 1.3;
      p.grupo.add(q.grupo);
    }
  };

  // Lo que se lleva va a la escala de quien lo lleva (un niño lleva una antorcha más corta).
  const escalaMano = huesos ? lim(huesos.alto / 1.7, 0.65, 1) : 1;
  for (const it of items) {
    if (it.donde.tipo === "encima" || it.id === "estrella_belen") continue;
    // la casa de piedra de la biblioteca trae puerta de arco (aire medieval): en tiempos antiguos, la casa de techo plano
    const propia = it.donde.tipo !== "actor" && ((C.antiguo && CASA_PROPIA.has(it.id)) || it.id === "pirca");
    const p = !propia ? crearObjeto(it, { escala: it.donde.tipo === "actor" ? escalaMano : 1 }) : it.id === "pirca" ? pircaPropia() : casaPropia(C, dibujados.length);
    if (!p) continue;
    if (propia) p.grupo.traverse((m) => { if (m.isMesh) m.userData.conEnv = true; });
    const se = (it.info && it.info.se_une_a) || "suelo";
    const reg = { it, p, tipo: it.donde.tipo };
    if (it.donde.tipo === "actor") {
      const parte = it.donde.parte, deOtro = it.donde.actor !== prota, otro = deOtro && k.porId ? k.porId.get(it.donde.actor) : null;
      const huesosOtro = otro ? huesosDe(otro) : null;
      if (deOtro && huesosOtro && /^(mano_derecha|mano_izquierda|ambas_manos|espalda|cabeza)$/.test(parte)) {
        // lo lleva otro actor de la escena (Samuel con su bastón cuando el protagonista es David): en SU mano
        p.grupo.scale.multiplyScalar(lim((otro.alto || 1.7) / 1.7, 0.65, 1) / escalaMano);
        C.escena.add(p.grupo);
        reg.suj = sujetador(p, huesosOtro, parte, { suelo: sueloY });
        reg.ajeno = true;
        manos.push(reg);
        if (it.luz) luz(p, it, 0, true);
        dibujados.push(reg);
        continue;
      }
      // de alguien que no se dibuja (fuera de cupo): no se le cuelga al protagonista
      if (deOtro && !(g.relaciones || []).some((r) => r.de === it.donde.actor && ["monta", "sobre", "en"].includes(r.tipo))) continue;
      if (huesos && it.donde.actor === prota && /^(mano_derecha|mano_izquierda|ambas_manos|espalda|cabeza)$/.test(parte)) {
        C.escena.add(p.grupo);
        reg.suj = sujetador(p, huesos, parte, { suelo: medioTierra ? sueloY : null });
        if (it.cantidad > 1 && parte !== "espalda" && parte !== "cabeza") conCopias({ ...it, cantidad: Math.min(it.cantidad, 3) }, p);
        manos.push(reg);
      } else {
        // Sin esqueleto (vehículo, animal) o en manos de quien va dentro del vehículo: va en el actor, como carga.
        const caja = new THREE.Box3().setFromObject(a.grupo), t = caja.getSize(new THREE.Vector3());
        const acostar = Math.max(...p.tamano) === p.tamano[1] && p.tamano[1] > 0.5;
        if (acostar) p.grupo.rotation.z = Math.PI / 2;
        if (A.clase.startsWith("vehiculo")) {   // que quepa: a lo ancho del bote o la tolva, y no más alta que un palmo
          const [w, h, dd] = acostar ? [p.tamano[1], p.tamano[0], p.tamano[2]] : p.tamano;
          const largo = w > 3 * dd;                                       // un remo, una caña: a lo largo
          p.grupo.scale.multiplyScalar(Math.min(1, (t.z * (largo ? 0.9 : 0.55)) / dd, (t.x * (largo ? 0.85 : 0.3)) / w, 0.3 / h));
        }
        const i = manos.filter((m) => m.carga).length;
        if (A.clase.startsWith("animal")) p.grupo.position.set(caja.max.x - Math.max(...p.tamano) * 0.4, caja.min.y + t.y * 0.55, 0);
        else if (A.clase.startsWith("vehiculo")) p.grupo.position.set(caja.min.x + t.x * (0.22 + 0.16 * i), caja.min.y + Math.min(t.y * 0.32, 0.45), (i % 2 ? -1 : 1) * t.z * 0.12);
        else p.grupo.position.set(0.15, caja.min.y + t.y * 0.45, 0.3 + 0.2 * i);
        cuerpo.add(p.grupo);
        reg.carga = true;
        manos.push(reg);
      }
      if (it.luz) luz(p, it, 0, !!reg.suj);
      reg.reposo = null;
      dibujados.push(reg);
      continue;
    }
    if (se === "pared") continue;                                        // un cuadro o una ventana: sin pared al aire libre
    const cunaEnTierra = se === "agua" && C.agua == null && /^(canasta_moises|cuna|pesebre)/.test(it.id);   // la canastita en la orilla
    if (se === "agua" && C.agua == null && !cunaEnTierra) continue;    // un bote sin agua cerca: mejor no
    const alFondo = it.donde.tipo === "fondo" || se === "aire";
    const r = radio(p) * (it.cantidad > 1 ? 2.2 : 1);
    const lugar = sitio(r, p.tamano[1], alFondo);
    if (!lugar) continue;
    const grupo = new THREE.Group();
    grupo.add(p.grupo);
    p.grupo.rotation.y = alFondo ? 0.4 : 0.6 + (dibujados.length % 3) * 0.9;
    conCopias(it, p);
    // lo que lleva encima (una mesa con una olla y un florero)
    const sobre = encima.get(it.o.id) || [];
    if (sobre.length) {
      const sup = p.superficie || { y: p.tamano[1], ancho: p.tamano[0], fondo: p.tamano[2] };
      sobre.forEach((s2, j) => {
        const q = crearObjeto(s2, { semilla: j });
        if (!q) return;
        const dx = (j - (sobre.length - 1) / 2) * Math.min(0.45, sup.ancho / (sobre.length + 0.5)), dz = (j % 2 ? -0.12 : 0.08) * sup.fondo;
        ponerSobre(q, p, dx, dz);
        q.grupo.rotation.y = 0.5 + j;
        p.grupo.add(q.grupo);
        q.grupo.position.sub(p.grupo.position);
        if (s2.luz) luz(q, s2, j + 1);
        dibujados.push({ it: s2, p: q, tipo: "encima", base: reg });
        yaPuestos.add(s2.o.id);
      });
    }
    const y = se === "agua" && !cunaEnTierra ? C.agua : se === "aire" ? sueloY + 3.5 + p.tamano[1] : sueloY;
    reg.L = alSuelo(grupo, r, p.tamano[1], lugar.x, lugar.z, y, alFondo ? 0.6 : 1);
    reg.grupo = grupo; reg.capa = alFondo ? 0.6 : 1; reg.x0 = lugar.x + av0 * reg.capa; reg.y = y;
    if (it.luz) luz(p, it, dibujados.length);
    dibujados.push(reg);
  }
  // Lo que iba sobre una mesa que no se dibujó: al suelo, junto al actor.
  for (const [, lista] of encima) for (const it of lista) {
    if (yaPuestos.has(it.o.id)) continue;
    const p = crearObjeto(it);
    if (!p) continue;
    const lugar = sitio(radio(p), p.tamano[1], false);
    if (!lugar) continue;
    const grupo = new THREE.Group();
    grupo.add(p.grupo);
    const L = alSuelo(grupo, radio(p), p.tamano[1], lugar.x, lugar.z, sueloY, 1);
    dibujados.push({ it, p, tipo: "suelo", grupo, capa: 1, x0: lugar.x + av0, y: sueloY, L });
  }
  if (!dibujados.length) return null;
  // El bebé acostado en el pesebre o la canastita (relación «sobre» un objeto): va sobre la pieza y duerme.
  const bebes = [];
  for (const r of g.relaciones || []) {
    if (r.tipo !== "sobre") continue;
    const x = (g.actores || []).find((y) => y.id === r.de && y.tipo === "bebe"), reg = dibujados.find((y) => y.it.o.id === r.a && y.grupo);
    if (!x || !reg) continue;
    try {
      const b = crearBebe({ datos: { escena: { ...d, actor: "bebe", color: null, color2: null, apariencia: { id: x.ref || x.id, gid: x.id, rasgos: x.rasgos || {}, nombre: x.nombre || "" } } } });
      const pz = reg.p, sup = pz.superficie ? pz.superficie.y : pz.tamano[1] * 0.62;
      b.grupo.position.set(0, sup + 0.07, 0);
      b.grupo.traverse((o) => { if (o.isMesh) o.userData.conEnv = true; });
      pz.grupo.add(b.grupo);
      bebes.push(b);
    } catch (err) { console.error("[escena] el bebé no se pudo acostar; sigue sin él", err); }
  }

  // Lo que va en la mano, en reposo (pose del primer cuadro), respecto de la raíz: para que la cámara lo encuentre en
  // cualquier instante sin mover al actor (los objetivos de la cámara deben ser puros).
  const S0b = estado(0);
  raiz.position.set(0, 0, 0); raiz.rotation.set(0, 0, 0);
  a.animar(S0b.anim, 0, S0b.dist || 0);
  for (const m of manos) {
    if (m.ajeno) continue;
    if (m.suj) m.suj.poner();
    m.reposo = centroDe(m.p).sub(raiz.getWorldPosition(new THREE.Vector3()));
  }

  return {
    // Después de animar al actor (su pose de este cuadro).
    mover(t) {
      for (const m of manos) if (m.suj) m.suj.poner();
      for (const l of luzes) l.mover(t);
      for (const b of bebes) b.animar("dormir", t);
    },
    // Objetivo «objeto» de la cámara por texto: { pos, tam, frente } en el instante del estado S2 (puro).
    objetivo(o, S2, pies) {
      if (o.parte) return null;                                 // «la cara de la antorcha»: no hay
      const cand = dibujados.filter((x) => !x.ajeno && (x.tipo !== "encima" || x.base));
      const x = (o.palabra && cand.find((c) => nombra(o.palabra, c.it))) || (!o.palabra && cand.length === 1 ? cand[0] : null);
      if (!x) return null;
      const tam = tamCamara(x.p), fr = [Math.cos(S2.ry || 0), -Math.sin(S2.ry || 0)];
      if (x.reposo) {
        _vr.copy(x.reposo).applyAxisAngle(_up, S2.ry || 0);
        return { pos: [pies[0] + _vr.x, pies[1] - Y0 + _vr.y, pies[2] + _vr.z], tam, ancho: 0, frente: fr };
      }
      const base = x.base || x, L = base.L || LM;
      const gx = envolverL(base.x0 - (S2.avance || 0) * base.capa, L), c = x.p.caja;
      const local = x.base ? x.p.grupo.position : { x: 0, y: 0, z: 0 };
      const px = gx + local.x, py = base.y + local.y + (c.min.y + c.max.y) / 2, pz = base.grupo.position.z + local.z;
      const hx = cam0.position.x - px, hz = cam0.position.z - pz, n = Math.hypot(hx, hz) || 1;
      return { pos: [px, py, pz], tam, ancho: 0, frente: [hx / n, hz / n] };
    },
  };
}

// ¿o cuelga de raiz?
function esDe(o, raiz) { for (let p = o; p; p = p.parent) if (p === raiz) return true; return false; }

// Último recurso: el actor girando con luz de día.
function minima(e) {
  const escena = new THREE.Scene(), d = (e.datos && e.datos.escena) || {};
  luces(escena, e);
  let a;
  try { a = crearActor(d.actor || "pelota", e); } catch (err) { a = provisional("pelota", "objeto", mat(P.acento), mat(P.acento2 || P.acento)); }
  escena.add(a.grupo);
  return { escena, mover(t) { a.grupo.rotation.y = t * 0.5; camara.position.set(0, 0.9, vertical ? 8.4 : 7.2); camara.lookAt(0, -0.2, 0); } };
}

export function armarEscena(e) {
  // Se prueba en dos instantes: si algo revienta al armar o al mover, cae al parque.
  try { const v = construir(e, false); v.mover(0); v.mover(3.7); return v; }
  catch (err) {
    console.error("[escena] la combinación falló; uso «girar» en el parque", err);
    try { return construir(e, true); } catch (err2) { console.error("[escena] tampoco el parque", err2); return minima(e); }
  }
}
