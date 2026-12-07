/* Objetos del grafo de escena (datos.escena.grafo / datos.cine.grafo) dibujados con la biblioteca de piezas.
 *
 * Lo comparten acciones-3d.js (escenas al aire libre) y cine-3d.js (interiores): aquí está lo que no depende del
 * lugar —qué pieza dibuja cada objeto, cómo se toma con la mano, en la espalda o la cabeza, qué luz da y cuándo se
 * enciende, y cómo se reconoce cuando la cámara por texto la nombra—; cada constructor decide dónde va lo que está
 * en el suelo, sobre la mesa o al fondo.
 *
 *   piezasDelGrafo(g, epoca?)        → [{ o, donde: {tipo: "actor"|"suelo"|"fondo"|"encima", actor, parte, base}, luz }]
 *                                      (en tiempos antiguos o andinos, sólo piezas de época: piezaDeEpoca)
 *   crearObjeto(item, { semilla })   → pieza de crearPieza (o null: la pieza falló o no existe; el video sigue)
 *   huesosDe(actor)                  → { manos: [derecha, izquierda], cab, tronco, alto } o null (sin esqueleto humano)
 *   sujetador(pieza, huesos, parte)  → { poner() }: deja la pieza en la mano (o en la espalda o la cabeza) del
 *                                      esqueleto TAL COMO ESTÁ en este cuadro. Se llama después de animar al actor.
 *   encender(pieza, item, oscuro)    → { mover(t) } o null: la luz de la pieza; el parpadeo es función pura de t.
 *   nombra(palabra, item)            → ¿la palabra de la cámara («antorcha», «red») es este objeto?
 *   tamCamara(pieza)                 → el «tam» que espera camara-3d.js para encuadrar la pieza.
 *
 * Determinismo: nada aquí guarda estado entre cuadros; sujetador.poner() lee la pose actual del esqueleto.
 * Costo: cada pieza son pocas mallas con geometría y material compartidos (caché de piezas/index.js); una luz
 * puntual por objeto que alumbra (sin sombra), como máximo MIOS.piezasLuces por escena.
 */
import * as THREE from "three";
import { CALIDAD, plan } from "./nucleo-3d.js";
import { crearPieza, buscarPieza, infoPieza } from "./piezas/index.js";

export const MIOS = {
  vista: { piezasMax: 5, piezasCopias: 2, piezasLuces: 1, piezasSombra: false },
  final: { piezasMax: 8, piezasCopias: 3, piezasLuces: 2, piezasSombra: true },
  alta: { piezasMax: 12, piezasCopias: 5, piezasLuces: 4, piezasSombra: true },
}[CALIDAD] || { piezasMax: 8, piezasCopias: 3, piezasLuces: 2, piezasSombra: true };
if (window.__ESTUDIO_AJUSTES) Object.assign(MIOS, window.__ESTUDIO_AJUSTES);   // p. ej. { sinPiezas: true } para medir

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sinTildes = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[_-]+/g, " ").trim();

/** De noche, al amanecer o al atardecer, o con niebla, lluvia o tormenta: se encienden los faroles de la calle. */
export function oscuroDe(hora, clima, momento) {
  return ["noche", "amanecer", "atardecer"].includes(hora) || ["niebla", "lluvia", "tormenta", "nevando"].includes(clima)
    || ["noche", "amanecer", "atardecer", "niebla", "lluvia", "nevando"].includes(momento);
}

// ── Filtro de época (duro) ──────────────────────────────────────────────────
// En una historia de tiempos antiguos (Biblia) o andina nada del siglo XXI llega a la escena: cada pieza del grafo
// se queda si es de época, se cambia por su par (banca → tronco, cerca → pirca, casa → casa de piedra) o no se dibuja.
// Lo usan acciones-3d.js (exteriores) y cine-3d.js (interiores) a través de piezasDelGrafo(g, epoca).
const AREAS_EPOCA = new Set(["biblia", "animales", "frutas"]);
const DE_EPOCA = new Set(("olivo higuera sauce cipres arbol arbol_seco algarrobo retono palmera_datilera palmera_joven juncos totora papiro helecho hierba pasto_alto " +
  "trigal gavilla_trigo arbusto arbusto_pequeno seto arbusto_flores arbusto_bayas zarza margarita lirio rosa ramo_flores campo_margaritas parra roca penasco piedras " +
  "cantos_rodados roca_plana tronco_caido tocon lena rama_seca hongo hongos huerto pino " +
  "nube nubecita nube_lluvia nube_tormenta sol sol_grande luna_llena luna_creciente estrella destello arcoiris arcoiris_nubes gota_agua copo_nieve rayo charco monticulo_nieve " +
  "establo_abierto palomar colmena abrevadero pesebre_pasto corral arado horquilla_heno rastrillo_heno nido_huevos saco_semillas " +
  "arpa lira pandereta shofar flauta_dulce bombo " +
  "jarra_ceramica jarra_barro cantaro anfora tinaja olla_barro cuenco cuenco_madera plato_barro botijo cuchara_palo copa_metal " +
  "hogaza pan_pita rueda_queso queso_fresco huevo huevo_duro " +
  "canasta_asa canasta_frutas canasta_pan cesto_alto saco_yute saco_granos balanza_colgante toldo_tienda " +
  "haz_lena pila_lena tronco_asiento tripode_olla " +
  "martillo cincel azadon pico lampa rastrillo escoba_paja cuerda yunque escalera_madera " +
  "vela candelero palmatoria menora candelabro candelabro_cinco lampara_aceite lampara_aceite_asa antorcha antorcha_pared fogata hoguera brasero " +
  "carreta carreta_bueyes pirca puente_piedra").split(" "));
const DE_EPOCA_ANDINA = new Set("cactus_san_pedro planta_maiz maizal choclo arpa_andina charango quena zampona zampona_doble casa_andina caballito_totora balsa_troncos chullo cantuta".split(" "));
const PAR_EPOCA = {};
const par = (destino, ids) => ids.split(" ").forEach((i) => { PAR_EPOCA[i] = destino; });
par("casa_piedra_antigua", "casa casa_chimenea casa_dos_pisos casa_porche casa_cuatro_aguas casa_azotea casa_tienda casa_colonial cabana edificio_departamentos edificio_alto edificio_oficinas escuela hospital tienda tienda_dos_pisos bodega panaderia kiosco");
par("tronco_asiento", "banca_parque mecedora silla_cocina silla_comedor silla_barrotes silla_plegable silla_plastico silla_playa silla_camping banquito_plegable taburete sillon sofa");
par("lampara_aceite_asa", "farol_queroseno farol_camping farol_colgante farol_madera linterna linterna_cabeza");
par("mesa_ultima_cena", "mesa_comedor mesa_cocina mesa_redonda mesa_picnic mesa_mantel mesa_jardin mesa_camping mesa_caballete");
par("pesebre", "cuna catre"); par("rollo", "libro cuaderno libreta"); par("lira", "guitarra ukelele violin");
par("bote_remos_antiguo", "bote_remos kayak canoa lancha"); par("barca_vela", "velero barco_pesquero ferry barco_carguero");
par("tienda_beduina", "carpa_domo carpa_canadiense carpa_familiar carpa_playa tienda_patriarca_moderna");
par("pirca", "cerca_rancho cerca_alambre tranquera cerco_estacas valla_peatonal reja_hierro malla_metalica muro_ladrillo muro_pintado");
par("gavillas_pie", "parva_heno fardo_heno rollo_heno fardos_apilados");
par("carreta", "carreta_heno carretilla carretilla_carga carretilla_con_cajas");
par("pozo_piedra", "pileta pileta_simple fuente_agua"); par("cantaro", "balde balde_agua galonera regadera");
par("jarra_barro", "botella_agua botella_vidrio botella_leche jarra"); par("cuenco", "vaso_agua vaso_jugo vaso_leche taza jarro_cafe taza_te tazon_sopa");
par("olla_barro", "olla olla_grande olla_sopa olla_roja cacerola sarten"); par("canasta_asa", "canasta_compras canasta_compras_llena bolsa_compras");
par("saco_yute", "saco_arroz saco_papas costal_arroz costal_papas saco_harina");
export function piezaDeEpoca(id, epoca) {
  if (!id) return null;
  const info = infoPieza(id);
  if (info && AREAS_EPOCA.has(info.area)) return id;
  if (DE_EPOCA.has(id) || (epoca === "andina" && DE_EPOCA_ANDINA.has(id))) return id;
  if (epoca === "andina" && PAR_EPOCA[id] === "casa_piedra_antigua") return "casa_andina";
  return PAR_EPOCA[id] || null;
}
/** Época del grafo: «antigua», «andina» o «moderna». Sin grafo.lugar.epoca, la lee de estilo («antiguo») y del plan. */
export function epocaDelGrafo(g) {
  const L = (g && g.lugar) || {}, pe = plan.puesta && plan.puesta.epoca;
  if (plan.idea === "cue-biblia" || pe === "antigua") return "antigua";
  if (["antigua", "andina", "moderna"].includes(L.epoca)) return L.epoca;
  if ((L.estilo || []).includes("antiguo")) return pe === "andina" ? "andina" : "antigua";
  return "moderna";
}

/** Los objetos del grafo con su pieza y dónde van. Los que no tienen pieza (cámara de fotos, toalla…) no se dibujan. */
export function piezasDelGrafo(g, epoca = epocaDelGrafo(g)) {
  if (!g || !Array.isArray(g.objetos) || MIOS.sinPiezas) return [];
  const salida = [], deEpoca = epoca === "antigua" || epoca === "andina";
  for (const o of g.objetos) {
    if (!o || !o.id) continue;
    let id = (o.pieza && infoPieza(o.pieza)) ? o.pieza : buscarPieza(o.tipo) || buscarPieza(o.nombre) || null;
    if (!id) continue;
    if (deEpoca) {
      const par = piezaDeEpoca(id, epoca);
      if (!par) { console.warn(`[piezas] «${id}» no es de la época: no se dibuja`); continue; }
      id = par;
    }
    const u = String(o.unido_a || "escena.suelo"), [a, b] = u.split(".");
    let donde;
    if (a === "escena") donde = { tipo: b === "fondo" ? "fondo" : "suelo" };
    else if (b === "encima") donde = { tipo: "encima", base: a };
    else if (/^actor\d+$/.test(a)) donde = { tipo: "actor", actor: a, parte: b || "mano_derecha" };
    else donde = { tipo: "suelo" };
    const luz = (g.luces || []).find((l) => l.unido_a === o.id) || null;
    salida.push({ o, id, info: infoPieza(id), donde, luz, cantidad: Math.max(1, Math.min(5, o.cantidad | 0 || 1)) });
    if (salida.length >= MIOS.piezasMax) break;
  }
  return salida;
}

/** La pieza 3D de un objeto del grafo (con su color si lo dijo la persona). null si falla: el video sigue sin ella. */
export function crearObjeto(item, { semilla = 0, escala = 1 } = {}) {
  try {
    const p = crearPieza(item.id, { color: item.o.color || undefined, semilla, escala });
    if (!p) return null;
    p.grupo.traverse((k) => {
      if (!k.isMesh) return;
      k.userData.conEnv = true;                        // reflejos del cielo (acciones-3d.js los junta por esta marca)
      if (!MIOS.piezasSombra) k.castShadow = false;
    });
    p.grupo.userData.objeto = item.o.id;
    return p;
  } catch (err) {
    console.error(`[piezas] «${item.id}» falló; la escena sigue sin ella`, err);
    return null;
  }
}

/** Esqueleto de una persona de actores-3d.js (bípedo, con o sin avatar). Si el actor publica `huesos`, se usan;
 *  si no, se leen sus pivotes: grupo → raíz → [cadera, cadera, tronco → [… cabeza, hombro, hombro → codo → mano]]. */
export function huesosDe(a) {
  if (!a || !a.grupo) return null;
  if (a.huesos && a.huesos.manos) return { alto: a.alto || 1.7, ...a.huesos };
  if (a.clase !== "persona") return null;
  try {
    const grupos = (n) => n.children.filter((k) => k.isGroup || (k.type === "Group"));
    const raiz = grupos(a.grupo)[0];
    if (!raiz) return null;
    const tronco = grupos(raiz).filter((k) => grupos(k).length >= 3).pop();
    if (!tronco) return null;
    const hijos = grupos(tronco);
    const hom = hijos.slice(-2), cab = hijos[hijos.length - 3];
    const manos = hom.map((h) => { const c = grupos(h)[0]; return c ? grupos(c)[0] : null; });
    if (!cab || manos.some((m) => !m)) return null;
    // Comprobación: con el actor de pie, las manos van por debajo de los hombros y la cabeza arriba de todo.
    a.grupo.updateWorldMatrix(true, true);
    const y = (n) => n.getWorldPosition(V()).y;
    if (!(y(manos[0]) < y(hom[0]) && y(manos[1]) < y(hom[1]) && y(cab) > y(hom[0]) && y(cab) - Math.min(y(manos[0]), y(manos[1])) > 0.15)) return null;
    // derecha = la que está en +z del actor (mira a +x)
    const z = (n) => a.grupo.worldToLocal(n.getWorldPosition(V())).z;
    if (z(manos[0]) < z(manos[1])) manos.reverse();
    return { manos, cab, tronco, alto: a.alto || 1.7 };
  } catch (err) {
    console.error("[piezas] no encontré las manos del actor", err);
    return null;
  }
}

// Ejes y temporales (nada se arrastra de un cuadro al otro: se reescriben completos en cada llamada).
const Y = V(0, 1, 0), _a = V(), _b = V(), _c = V(), _d = V(), _f = V(), _o = V(), _qh = new THREE.Quaternion(), _q1 = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qr = new THREE.Quaternion();
const yawDe = (nodo) => { nodo.getWorldQuaternion(_qr); _f.set(1, 0, 0).applyQuaternion(_qr); return Math.atan2(-_f.z, _f.x); };

/** Cómo se lleva una pieza: «palo» (antorcha, remo, escoba: el mango apunta hacia arriba), «colgar» (farol, balde,
 *  bolsa: cuelga recta de la mano) o «sostener» (pelota, libro: derecha, en la palma). */
export function modoDeLlevar(p) {
  const ag = p.agarre, [w, h, d] = p.tamano;
  if (!ag) return "sostener";
  if (Math.max(w, d) > 0.6 && ag.pos[1] < 0.35 * h && Math.abs((ag.eje || [0, 1, 0])[1]) > 0.7) return "alzar";   // paraguas
  const eje = ag.eje || [0, 1, 0], largo = Math.abs(eje[0]) > 0.7 ? w : Math.abs(eje[2]) > 0.7 ? d : h;
  if (Math.abs(eje[1]) < 0.7 && largo > 0.8) return "palo";
  if (Math.abs(eje[1]) > 0.7 && h > 0.35) return "palo";
  if (ag.pos[1] > 0.6 * h) return "colgar";
  return "sostener";
}

/** Sujeta la pieza a una parte del esqueleto. poner() la deja donde está esa parte en este cuadro.
 *  o.suelo (altura del piso): un palo largo (bastón, cayado, lanza, remo, escoba) va VERTICAL en la mano y apoyado en
 *  el suelo, nunca atravesado en el aire, aunque la mano del avatar gire. */
export function sujetador(p, huesos, parte, o = {}) {
  const alto = huesos.alto, Lh = 0.105 * alto;
  const palma = V(0.012 * alto, -0.5 * Lh, 0);
  const modo = modoDeLlevar(p);
  const ag = p.agarre ? V(...p.agarre.pos) : V(0, p.tamano[1] * 0.5, 0);
  // la pieza acostada con el mango en +y del objeto (el remo viene a lo largo de x)
  const eje = p.agarre && p.agarre.eje ? V(...p.agarre.eje).normalize() : Y.clone();
  if (eje.dot(Y) < 0) eje.negate();
  const base = new THREE.Quaternion().setFromUnitVectors(modo === "palo" ? eje : Y, Y);
  const agB = ag.clone().applyQuaternion(base);
  if (parte === "espalda" || parte === "cabeza") {
    // en el tronco o la cabeza: rígida con ese hueso (hija suya), mirando hacia atrás o hacia adelante
    const padre = parte === "espalda" ? huesos.tronco : huesos.cab;
    const [w, h, d] = p.tamano;
    const g = p.grupo;
    if (g.parent) g.parent.remove(g);
    padre.add(g);
    if (parte === "espalda") {
      g.quaternion.setFromAxisAngle(Y, -Math.PI / 2);                  // +z de la pieza → −x del actor (su espalda)
      g.position.set(-(0.1 * alto + Math.min(w, d) * 0.5), 0.13 * alto - h * 0.5, 0);
    } else {
      g.quaternion.setFromAxisAngle(Y, Math.PI / 2);
      g.position.set(0, 0.11 * alto - h * 0.35, 0);
    }
    return { modo: parte, poner() {} };
  }
  const lado = parte === "mano_izquierda" ? 1 : 0;
  const manos = parte === "ambas_manos" ? huesos.manos : [huesos.manos[lado]];
  if (o.suelo != null && modo === "palo" && Math.max(...p.tamano) > 1.0 && parte !== "ambas_manos") {
    // pose de referencia: el eje largo hacia arriba; de ahí, cuánto baja la base y dónde queda el agarre (sin giro)
    const g = p.grupo, q0 = g.quaternion.clone(), x0 = g.position.clone();
    g.quaternion.copy(base); g.position.set(0, 0, 0); g.updateMatrixWorld(true);
    const padre = g.parent; if (padre) padre.remove(g);
    g.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(g), agW = ag.clone().applyMatrix4(g.matrixWorld);
    if (padre) padre.add(g);
    g.quaternion.copy(q0); g.position.copy(x0);
    const piso = o.suelo, baja = caja.min.y;
    return {
      modo: "baston",
      poner() {
        const m0 = manos[0];
        m0.updateWorldMatrix(true, false);
        _a.copy(palma).applyMatrix4(m0.matrixWorld);
        const yaw = yawDe(huesos.tronco);
        _q2.setFromAxisAngle(Y, yaw);
        _b.set(Math.cos(yaw), 0, -Math.sin(yaw));                         // adelante del actor
        _q1.setFromAxisAngle(_b, (lado ? -1 : 1) * 0.06);                // apenas abierto hacia afuera
        g.quaternion.copy(_q1).multiply(_q2).multiply(base);
        _c.set(agW.x, 0, agW.z).applyQuaternion(_q2);                     // el agarre, girado con el actor
        g.position.set(_a.x - _c.x, piso - baja, _a.z - _c.z);
      },
    };
  }
  const s0 = p.grupo.scale.x, agY = ag.y;
  return {
    modo,
    poner() {
      const m0 = manos[0];
      m0.updateWorldMatrix(true, false);
      _a.copy(palma).applyMatrix4(m0.matrixWorld);
      if (manos.length > 1) { manos[1].updateWorldMatrix(true, false); _b.copy(palma).applyMatrix4(manos[1].matrixWorld); _a.lerp(_b, 0.5); }
      const yaw = yawDe(huesos.tronco);
      // hacia dónde «sube» la pieza: arriba, un poco con el antebrazo y, si es un palo, un poco hacia afuera
      m0.getWorldQuaternion(_qh);
      _c.set(0, 1, 0).applyQuaternion(_qh);
      _o.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(manos.length > 1 ? 0 : lado ? -1 : 1);   // derecha del actor: +z local
      _b.set(Math.cos(yaw), 0, -Math.sin(yaw));                                                      // adelante del actor
      _d.set(0, 1, 0);
      // un palo (antorcha, remo) se lleva inclinado hacia adelante y afuera: la punta no queda junto a la cara
      if (modo === "palo") _d.addScaledVector(_c, 0.25).addScaledVector(_o, 0.32).addScaledVector(_b, 0.5);
      else if (modo === "alzar") _d.addScaledVector(_o, 0.12);
      else if (modo === "sostener") _d.addScaledVector(_c, 0.2);
      _d.normalize();
      _q1.setFromUnitVectors(Y, _d);
      _q2.setFromAxisAngle(Y, yaw + (manos.length > 1 ? Math.PI / 2 : lado ? Math.PI : 0));
      _q3.copy(_q1).multiply(_q2).multiply(base);
      p.grupo.quaternion.copy(_q3);
      if (modo === "alzar") {
        // el brazo cuelga: el mango se alarga hasta que la tela queda sobre la cabeza (sin tocarla)
        huesos.cab.updateWorldMatrix(true, false);
        // (agarre y tamano ya vienen a escala: la punta queda en mano + (alto − agarre) · ky)
        const tope = huesos.cab.getWorldPosition(_f).y + 0.13 * alto + 0.32 * p.tamano[1];
        const ky = lim((tope - _a.y) / Math.max(0.05, p.tamano[1] - agY), 1, 2.4);
        p.grupo.scale.set(s0, s0 * ky, s0);
        agB.set(ag.x, agY * ky, ag.z).applyQuaternion(base);
      }
      _c.copy(agB).applyQuaternion(_q1.multiply(_q2));
      p.grupo.position.copy(_a).sub(_c);
    },
  };
}

/** La luz del objeto (la de la pieza; si la pieza no trae, la del grafo). Encendida solo si el grafo la prendió
 *  (los faroles de la calle solo de noche o con mal tiempo: grafo.luces ya lo decide) y si la escena está oscura o
 *  la luz es de fuego/lámpara. El parpadeo es una función pura de t. null = sin luz. */
export function encender(p, item, oscuro, semilla = 0, enMano = false) {
  if (!item.luz || !p) return null;
  const pl = p.luz;
  const color = (pl && pl.color) || item.luz.color || "#ffd59a";
  // Intensidad de three (candelas, decaimiento 2): la de la pieza; la del grafo (0–3) si la pieza no trae.
  const base = pl ? pl.intensidad : 1.5 * (item.luz.intensidad || 1);
  const alcance = pl ? pl.distancia : item.luz.alcance || 6;
  // de día también alumbra, menos (se ve la llama); en la mano, a palmos de la ropa, más suave para no quemar el cuadro
  const fuerza = (oscuro ? 1 : 0.55) * (enMano ? 0.45 : 1);
  const L = new THREE.PointLight(color, base * fuerza, alcance, 2);
  L.castShadow = false;
  L.position.set(...(pl && pl.pos ? pl.pos : [0, p.tamano[1] * 0.8, 0]));
  if (enMano) L.position.y += 0.25 / (p.grupo.scale.x || 1);           // un poco sobre la llama: la ropa no se quema de luz
  p.grupo.add(L);
  const llama = (pl && pl.llama) || item.luz.parpadeo;
  const fase = semilla * 1.7 + (String(item.o.id).length % 7);
  return {
    luz: L,
    mover(t) {
      L.intensity = base * fuerza * (llama ? 1 + 0.09 * Math.sin(t * 13.1 + fase) + 0.05 * Math.sin(t * 29.7 + fase * 2) + 0.03 * Math.sin(t * 7.3) : 1);
    },
  };
}

/** ¿La palabra que dijo la persona para la cámara («la antorcha», «red», «la laptop») es este objeto? */
export function nombra(palabra, item) {
  const w = sinTildes(palabra).replace(/^(el|la|los|las|al|del|su|sus|un|una)\s+/, "");
  if (!w) return false;
  const cands = [item.o.dicho, item.o.nombre, item.o.tipo, item.id, item.info && item.info.nombre, ...((item.info && item.info.sinonimos) || [])].map(sinTildes);
  const raiz = (s) => s.replace(/(es|s)$/, "");
  return cands.some((c) => c && (c === w || raiz(c) === raiz(w) || c.split(" ")[0] === w || raiz(c.split(" ")[0]) === raiz(w)));
}

/** «tam» de camara-3d.js para una pieza: un primer plano (0,42 × tam) muestra 1,3 veces la pieza. */
export function tamCamara(p) {
  const [w, h, d] = p.tamano;
  return 3.2 * Math.max(h, 0.6 * Math.max(w, d), 0.12);
}

/** Centro de la caja de la pieza en el mundo, tal como está ahora. */
export function centroDe(p, out = V()) {
  p.grupo.updateWorldMatrix(true, false);
  return out.copy(p.caja.min).add(p.caja.max).multiplyScalar(0.5).divideScalar(p.grupo.scale.x || 1).applyMatrix4(p.grupo.matrixWorld);
}
