'use strict';
/* Estudio JMD · lanzador. Vanilla, sin dependencias: lo sirve lanzador.py tal cual. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** fetch que nunca lanza: devuelve {ok, status, datos}. */
async function pedir(url, opciones = {}) {
  try {
    const r = await fetch(url, opciones);
    let datos = {};
    try { datos = await r.json(); } catch { /* sin JSON */ }
    return { ok: r.ok && !datos.error, status: r.status, datos: datos || {} };
  } catch {
    return { ok: false, status: 0, datos: {} };
  }
}
const post = (url, cuerpo, headers = {}) => pedir(url, { method: 'POST', body: cuerpo, headers });
const postJSON = (url, obj) => post(url, JSON.stringify(obj || {}), { 'Content-Type': 'application/json' });
const noExiste = (r) => r.status === 404 || r.status === 501;

const E = {
  ultimo: {},
  cancionSubida: null,
  cancionNombre: '',
  letraEsEjemplo: true,
  tituloAuto: true,
  ejemploPedido: false,
  ia: null,              // respuesta de /api/ia
  iaDisponible: null,    // false si el servidor aún no tiene /api/ia
  diseno: null,          // último diseño recibido
  disenoId: null,
  disenoFase: null,
  disenoFirma: '',
  disenoToken: 0,
  creando: false,
};

const plantilla = () => $('input[name=plantilla]:checked')?.value || 'mimicas';
const fuente = () => $('input[name=fuente]:checked')?.value || 'ejemplo';
const NOMBRE_PLANTILLA = { mimicas: 'Mímicas', karaoke: 'Karaoke' };
const PALETA_INICIAL = {
  mimicas: { cielo: '#8fe3f0', suelo: '#136cad', borde: '#0b3d6b', resalte: '#fff1a1' },
  karaoke: { cielo: '#8fe3f0', suelo: '#136cad', borde: '#0b3d6b', resalte: '#fff1a1' },
};
const esMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/* ================================================================== tema */
const TEMAS = [
  { id: 'sistema', ico: 'i-pantalla', txt: 'igual que el sistema' },
  { id: 'claro', ico: 'i-sol', txt: 'claro' },
  { id: 'oscuro', ico: 'i-luna', txt: 'oscuro' },
];
function ponerTema(id) {
  const t = TEMAS.find((x) => x.id === id) || TEMAS[0];
  if (t.id === 'sistema') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t.id;
  try { localStorage.setItem('estudio-tema', t.id); } catch { /* modo privado */ }
  const b = $('#tema');
  b.setAttribute('aria-label', `Tema: ${t.txt}. Cambiar`);
  b.title = `Tema: ${t.txt}`;
  $('use', b).setAttribute('href', `#${t.ico}`);
}
$('#tema').addEventListener('click', () => {
  const ahora = document.documentElement.dataset.tema || 'sistema';
  const i = TEMAS.findIndex((x) => x.id === ahora);
  ponerTema(TEMAS[(i + 1) % TEMAS.length].id);
});
ponerTema(document.documentElement.dataset.tema || 'sistema');

/* ================================================================== estado de las apps */
async function revisar() {
  const r = await pedir('/api/estado');
  if (!r.status) return {};
  const e = r.datos; E.ultimo = e;
  for (const el of $$('.estado[data-de]')) {
    const on = !!e[el.dataset.de];
    el.textContent = on ? 'Encendido' : (el.dataset.de === 'dreamlite' && !e.dreamlite_instalado ? 'No instalado' : 'Apagado: se enciende al abrir');
    el.classList.toggle('listo', on); el.classList.toggle('apagado', !on);
  }
  for (const radio of $$('input[name=plantilla]')) {
    const hay = e.plantillas?.[radio.value];
    if (e.plantillas) radio.disabled = !hay;
    radio.closest('.estilo').title = hay || !e.plantillas ? '' : 'Esta plantilla aún no está instalada. Actualiza el lanzador.';
  }
  if ('dreamlite_instalado' in e) {
    $('#instalar-dl').hidden = !!e.dreamlite_instalado;
    $('[data-abrir=dreamlite]').hidden = !e.dreamlite_instalado;
    $('#sin-dreamlite').hidden = !!e.dreamlite_instalado;
  }
  if (e.ia && (!E.ia || !!E.ia.conectado !== !!e.ia.conectado || (E.ia.nombre || null) !== (e.ia.nombre || null))) {
    if (E.iaDisponible === false) { E.ia = { ...e.ia, final: '' }; pintarChipsIA(); } else cargarIA();
  }
  return e;
}

async function abrir(boton) {
  const que = boton.dataset.abrir, url = boton.dataset.url;
  const ventana = window.open('about:blank', '_blank');
  const txt = $('.txt', boton) || boton;
  const antes = txt.textContent;
  boton.disabled = true; boton.setAttribute('aria-busy', 'true'); txt.textContent = 'Encendiendo…';
  await post(`/api/prender/${que}`);
  for (let i = 0; i < 90; i++) {
    const e = await revisar();
    if (e[que]) break;
    await espera(1000);
  }
  boton.disabled = false; boton.removeAttribute('aria-busy'); txt.textContent = antes;
  let destino = url;
  try {
    const u = new URL(url);
    const puerto = E.ultimo.puertos?.[que];
    if (puerto) u.port = String(puerto);
    destino = u.toString();
  } catch { /* url rara: se usa tal cual */ }
  if (ventana) ventana.location = destino; else location.href = destino;
}

/* ================================================================== vistas */
function ir(donde, { historial = true } = {}) {
  const enCancion = donde === 'cancion';
  $('#vista-inicio').hidden = enCancion;
  $('#cancion').hidden = !enCancion;
  if (historial) {
    const hash = enCancion ? '#cancion' : '';
    if (location.hash !== hash) history.pushState(null, '', hash || location.pathname);
  }
  if (enCancion && !E.ejemploPedido) { E.ejemploPedido = true; cargarEjemplo(); }
  if (!enCancion) audio.pause();
  window.scrollTo(0, 0);
  (enCancion ? $('#t-cancion') : $('#t-portada')).focus({ preventScroll: true });
}
window.addEventListener('popstate', () => ir(location.hash === '#cancion' ? 'cancion' : 'inicio', { historial: false }));

/* ================================================================== pasos */
const PASOS = ['estilo', 'fondo', 'cancion', 'letra', 'crear'];
const visitados = new Set(['estilo']);

function abrirPaso(id, { enfocar = true } = {}) {
  for (const p of $$('.paso')) {
    const on = p.dataset.paso === id;
    p.classList.toggle('abierto', on);
    $('.paso-btn', p).setAttribute('aria-expanded', String(on));
    $('.paso-cuerpo', p).hidden = !on;
  }
  visitados.add(id);
  const n = PASOS.indexOf(id);
  for (const p of $$('.paso')) {
    const k = PASOS.indexOf(p.dataset.paso);
    p.classList.toggle('hecho', k < n || (visitados.has(p.dataset.paso) && p.dataset.paso !== id && k !== PASOS.length - 1));
  }
  resumenes();
  if (id === 'letra') { revisarLetra(); proximaFrase(); }
  if (enfocar) {
    const p = $(`.paso[data-paso="${id}"]`);
    const btn = $('.paso-btn', p);
    btn.focus({ preventScroll: true });
    const caja = p.getBoundingClientRect();
    if (caja.top < 0 || caja.top > innerHeight * 0.6) p.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

function recortar(t, n = 44) { t = (t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

function resumenes() {
  $('#r-estilo').textContent = NOMBRE_PLANTILLA[plantilla()];
  const d = $('#descripcion').value.trim();
  let rf = d ? recortar(d, 40) : 'Tema incluido: bajo el mar';
  if (E.disenoFase === 'listo' && disenoVigente()) rf += ' · fondos listos';
  $('#r-fondo').textContent = rf;
  const rc = $('#r-cancion');
  if (fuente() === 'mia') {
    rc.textContent = E.cancionSubida ? recortar(E.cancionNombre, 36) : 'Falta subirla';
    rc.classList.toggle('atencion', !E.cancionSubida);
  } else { rc.textContent = 'Canción de ejemplo'; rc.classList.remove('atencion'); }
  const { frases, problemas } = leerLetra($('#letra').value);
  const rl = $('#r-letra');
  const conTexto = frases.filter((f) => f.texto).length;
  rl.textContent = problemas.length ? `Revisa ${problemas.length} línea${problemas.length > 1 ? 's' : ''}` : frases.length ? `${conTexto} frase${conTexto === 1 ? '' : 's'}` : 'Sin escribir';
  rl.classList.toggle('atencion', problemas.length > 0 || !frases.length);
  $('#r-crear').textContent = recortar($('#titulo').value, 36);
}

/* ================================================================== canción */
const audio = $('#oir');

function ponerAudio(src) {
  if ((audio.dataset.src || '') === (src || '')) return;
  audio.dataset.src = src || '';
  audio.pause();
  if (src) audio.src = src; else { audio.removeAttribute('src'); audio.load(); }
  pintarTransporte(); pintarPantalla();
}

async function cargarEjemplo() {
  const k = plantilla();
  const r = await pedir(`/api/ejemplo/${k}`);
  const ej = r.datos || {};
  if (fuente() !== 'ejemplo' || plantilla() !== k) return;
  if (E.letraEsEjemplo || !$('#letra').value.trim()) { $('#letra').value = ej.letra || ''; E.letraEsEjemplo = true; }
  ponerAudio(ej.cancion ? `/ejemplo/${k}.wav` : '');
  if (E.tituloAuto) $('#titulo').value = 'Bajo el mar';
  revisarLetra(); resumenes(); pintarPantalla();
}

function avisoSubida(texto, { mal = false, pct = null } = {}) {
  $('#subida-caja').hidden = false;
  $('#subida-caja').classList.toggle('mal', mal);
  $('#subida').textContent = texto;
  $('#subida-barra-caja').hidden = pct === null;
  if (pct !== null) $('#subida-barra').style.width = `${Math.max(2, pct)}%`;
}

function subir(archivo) {
  if (!/^audio\//.test(archivo.type) && !/\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|wma)$/i.test(archivo.name)) {
    avisoSubida(`«${archivo.name}» no parece una canción. Usa un archivo MP3, WAV o M4A.`, { mal: true });
    return;
  }
  $('input[name=fuente][value=mia]').checked = true;
  avisoSubida(`Subiendo ${archivo.name}…`, { pct: 0 });
  const x = new XMLHttpRequest();
  x.open('POST', '/api/mimicas/cancion');
  x.setRequestHeader('X-Nombre', encodeURIComponent(archivo.name));
  x.upload.onprogress = (e) => { if (e.lengthComputable) avisoSubida(`Subiendo ${archivo.name}… ${Math.round((e.loaded / e.total) * 100)} %`, { pct: (e.loaded / e.total) * 100 }); };
  x.onerror = () => { avisoSubida('No se pudo subir la canción. Revisa que el estudio siga abierto y vuelve a intentarlo.', { mal: true }); resumenes(); };
  x.onload = () => {
    let r = {};
    try { r = JSON.parse(x.responseText); } catch { /* sin JSON */ }
    if (x.status >= 400 || r.error || !r.cancion) {
      avisoSubida(r.error ? `No se pudo subir: ${r.error}.` : 'No se pudo subir la canción.', { mal: true });
      resumenes(); return;
    }
    E.cancionSubida = r.cancion; E.cancionNombre = archivo.name;
    ponerAudio(URL.createObjectURL(archivo));
    avisoSubida(`Lista: ${archivo.name}. Ahora escribe su letra con los tiempos.`);
    if (!$('#letra').value.trim() || E.letraEsEjemplo) { $('#letra').value = '0:00 \n'; E.letraEsEjemplo = false; }
    $('#titulo').value = archivo.name.replace(/\.[^.]+$/, ''); E.tituloAuto = false;
    revisarLetra(); resumenes(); pintarPantalla();
  };
  x.send(archivo);
}

const radioMia = $('input[name=fuente][value=mia]');
radioMia.addEventListener('click', () => $('#archivo').click());
$('input[name=fuente][value=ejemplo]').addEventListener('change', () => {
  E.cancionSubida = null; E.cancionNombre = ''; $('#subida-caja').hidden = true;
  if (!E.letraEsEjemplo && /^\s*(\d+:\d{1,2}(\.\d+)?\s*)?$/.test($('#letra').value)) E.letraEsEjemplo = true;
  cargarEjemplo(); resumenes();
});
$('#archivo').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) subir(f); e.target.value = ''; });
$('#archivo').addEventListener('cancel', () => {
  if (!E.cancionSubida) { $('input[name=fuente][value=ejemplo]').checked = true; resumenes(); }
});
const zona = $('#zona');
for (const ev of ['dragenter', 'dragover']) {
  $('#c-cancion').addEventListener(ev, (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); zona.classList.add('encima'); } });
}
for (const ev of ['dragleave', 'drop']) $('#c-cancion').addEventListener(ev, (e) => { if (ev === 'drop' || !$('#c-cancion').contains(e.relatedTarget)) zona.classList.remove('encima'); });
$('#c-cancion').addEventListener('drop', (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files?.[0];
  if (f) subir(f);
});
// soltar un archivo fuera de la zona no debe abrirlo en la pestaña
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

/* ================================================================== transporte y monitor */
function fmt(s) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
function fmtMarca(s) {
  const d = Math.round(s * 10) / 10;
  const m = Math.floor(d / 60), r = d - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, '0')}`;
}

function pintarTransporte() {
  const hay = !!audio.dataset.src;
  const dur = isFinite(audio.duration) ? audio.duration : 0;
  for (const t of $$('[data-transporte]')) {
    t.classList.toggle('sin-audio', !hay);
    const play = $('.t-play', t);
    play.disabled = !hay;
    const sonando = !audio.paused;
    play.classList.toggle('sonando', sonando);
    play.setAttribute('aria-label', sonando ? 'Pausar' : 'Reproducir');
    $('use', play).setAttribute('href', sonando ? '#i-pause' : '#i-play');
    $('.t-tiempo', t).textContent = fmt(audio.currentTime);
    const tot = $('.t-total', t); if (tot) tot.textContent = fmt(dur);
    const barra = $('.t-barra', t);
    if (barra) { barra.disabled = !hay; barra.max = String(dur || 100); if (!barra.matches(':active')) barra.value = String(audio.currentTime || 0); }
    const atras = $('.t-atras', t); if (atras) atras.disabled = !hay;
  }
  $('#marcar').disabled = !hay;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-transporte] button'); if (!b) return;
  if (b.classList.contains('t-play')) { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); }
  else if (b.classList.contains('t-atras')) audio.currentTime = Math.max(0, audio.currentTime - 3);
});
$('.t-barra').addEventListener('input', (e) => { audio.currentTime = +e.target.value; pintarTransporte(); pintarPantalla(); });

let rafId = 0;
function bucle() { pintarTransporte(); pintarPantalla(); rafId = audio.paused ? 0 : requestAnimationFrame(bucle); }
audio.addEventListener('play', () => { $('#pantalla').classList.add('sonando'); if (!rafId) rafId = requestAnimationFrame(bucle); });
audio.addEventListener('pause', () => { $('#pantalla').classList.remove('sonando'); pintarTransporte(); });
for (const ev of ['loadedmetadata', 'seeked', 'ended', 'emptied']) audio.addEventListener(ev, () => { pintarTransporte(); pintarPantalla(); });

/** Partículas deterministas: siempre en el mismo sitio para una misma forma. */
function pintarParticulas(caja, tipo) {
  if (caja.dataset.tipo === tipo) return;
  caja.dataset.tipo = tipo; caja.className = `pantalla-part ${tipo}`; caja.textContent = '';
  let s = 7;
  const azar = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const confeti = ['#ff6b6b', '#ffd84d', '#4dd2ff', '#7cf29a', '#c58bff'];
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('i');
    p.style.left = `${(azar() * 96 + 2).toFixed(1)}%`;
    p.style.top = `${(azar() * 90 + 4).toFixed(1)}%`;
    p.style.setProperty('--dur', `${(6 + azar() * 6).toFixed(1)}s`);
    p.style.setProperty('--ret', `${(-azar() * 8).toFixed(1)}s`);
    const esc = 0.7 + azar() * 0.8; p.style.scale = esc.toFixed(2);
    if (tipo === 'confeti') p.style.background = confeti[i % confeti.length];
    caja.append(p);
  }
}

function lineaConResaltes(texto, contenedor, pintadas = -1, unaFila = false) {
  const filas = unaFila ? [unaLinea(texto)] : texto.split('/').map((f) => f.trim()).filter(Boolean);
  let k = 0;
  for (const fila of filas) {
    const span = document.createElement('span');
    fila.split(/(\s+)/).forEach((trozo) => {
      if (!trozo.trim()) { span.append(trozo); return; }
      const letras = trozo.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
      const alta = letras.length >= 2 && letras === letras.toUpperCase();
      if (alta || k < pintadas) {
        const b = document.createElement('b'); b.textContent = trozo;
        if (k < pintadas) b.className = 'p';
        span.append(b);
      } else span.append(trozo);
      k++;
    });
    contenedor.append(span);
  }
}

const unaLinea = (t) => t.split('/').map((x) => x.trim()).filter(Boolean).join(' ');

function fondoParaFrase(idx) {
  const fondos = (E.diseno?.fondos || []).map((f, i) => ({ ...f, i })).filter((f) => f.imagen);
  let elegido = null;
  for (const f of fondos) if ((f.desde || 0) <= idx) elegido = f;
  return elegido || fondos[0] || null;
}

function pintarPantalla() {
  const pant = $('#pantalla');
  const k = plantilla();
  pant.dataset.plantilla = k;
  const usar = E.diseno && disenoVigente() ? E.diseno : null;
  const pal = usar?.paleta || PALETA_INICIAL[k];
  for (const [n, v] of Object.entries(pal)) pant.style.setProperty(`--${n}`, v);
  pintarParticulas($('#pantalla-part'), usar?.particulas || 'burbujas');

  // fondos dibujados
  const caja = $('#pantalla-fondos');
  const imgs = (usar?.fondos || []).filter((f) => f.imagen).map((f) => f.imagen);
  for (const img of $$('img', caja)) if (!imgs.includes(img.dataset.src)) img.remove();
  for (const src of imgs) {
    if (!$$('img', caja).some((i) => i.dataset.src === src)) {
      const img = new Image(); img.alt = ''; img.dataset.src = src; img.src = src; caja.append(img);
    }
  }

  // letra al ritmo del reproductor
  const { frases } = leerLetra($('#letra').value);
  const t = audio.currentTime || 0;
  const quieto = audio.paused && t < 0.05;
  let idx = -1;
  if (quieto) idx = frases.findIndex((f) => f.texto.trim());
  else for (let i = 0; i < frases.length; i++) if (frases[i].t <= t) idx = i;
  const pl = $('#pantalla-letra'); pl.textContent = '';
  if (idx >= 0 && frases[idx].texto.trim()) {
    let pintadas = -1;
    if (k === 'karaoke' && !quieto) {
      const ini = frases[idx].t, fin = frases[idx + 1]?.t ?? ini + 4;
      const n = frases[idx].texto.replace('/', ' ').split(/\s+/).filter(Boolean).length;
      pintadas = Math.floor(Math.min(1, Math.max(0, (t - ini) / Math.max(0.5, fin - ini))) * (n + 0.999));
    }
    lineaConResaltes(frases[idx].texto, pl, pintadas, k === 'karaoke');
    const sig = frases.slice(idx + 1).find((f) => f.texto.trim());
    if (k === 'karaoke' && sig) { const s = document.createElement('span'); s.className = 'sig'; s.textContent = unaLinea(sig.texto); pl.append(s); }
  } else if (idx < 0 && $('#titulo').value.trim()) {
    const s = document.createElement('span'); s.className = 'titulo'; s.textContent = $('#titulo').value.trim(); pl.append(s);
  }
  const f = fondoParaFrase(Math.max(0, idx));
  for (const img of $$('img', caja)) img.classList.toggle('activo', !!f && img.dataset.src === f.imagen);
}

/* ================================================================== letra */
function leerLetra(txt) {
  const frases = [], problemas = [];
  (txt || '').split('\n').forEach((l, i) => {
    const s = l.trim();
    if (!s || s.startsWith('#')) return;
    const m = s.match(/^(\d{1,3}):(\d{1,2}(?:\.\d+)?)(?:\s+(.*))?$/);
    if (!m) { problemas.push(`La línea ${i + 1} no empieza con un tiempo como 0:12.`); return; }
    const seg = parseFloat(m[2]);
    if (seg >= 60) { problemas.push(`En la línea ${i + 1} los segundos pasan de 59.`); return; }
    frases.push({ t: +m[1] * 60 + seg, texto: (m[3] || '').trim(), linea: i + 1 });
  });
  for (let i = 1; i < frases.length; i++) {
    if (frases[i].t < frases[i - 1].t) problemas.push(`La línea ${frases[i].linea} tiene un tiempo menor que la anterior.`);
  }
  return { frases, problemas };
}

function revisarLetra() {
  const { frases, problemas } = leerLetra($('#letra').value);
  const p = $('#letra-revision'); p.textContent = '';
  const ico = icono(problemas.length ? 'i-alerta' : 'i-ok');
  const span = document.createElement('span');
  if (problemas.length) {
    span.textContent = problemas.slice(0, 2).join(' ') + (problemas.length > 2 ? ` Y ${problemas.length - 2} más.` : '');
    p.className = 'letra-revision mal';
  } else if (frases.length) {
    const conTexto = frases.filter((f) => f.texto).length;
    span.textContent = `${conTexto} frase${conTexto === 1 ? '' : 's'}, de ${fmtMarca(frases[0].t)} a ${fmtMarca(frases[frases.length - 1].t)}.`;
    p.className = 'letra-revision ok';
  } else {
    span.textContent = 'Escribe al menos una línea con su tiempo.';
    p.className = 'letra-revision';
  }
  p.append(ico, span);
}

function icono(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'); s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(ns, 'use'); u.setAttribute('href', `#${id}`); s.append(u);
  return s;
}

const RE_TIEMPO = /^\s*\d{1,3}:\d{1,2}(?:\.\d+)?\s*/;

function proximaFrase() {
  const ta = $('#letra'), v = ta.value;
  let ini = v.lastIndexOf('\n', ta.selectionStart - 1) + 1;
  for (let guard = 0; guard < 500 && ini <= v.length; guard++) {
    let fin = v.indexOf('\n', ini); if (fin < 0) fin = v.length;
    const linea = v.slice(ini, fin);
    if (linea.trim() && !linea.trim().startsWith('#')) {
      const texto = linea.replace(RE_TIEMPO, '').trim();
      const sig = $('#marcar-sig'); sig.textContent = '';
      if (texto) { sig.append('Siguiente marca: '); const b = document.createElement('b'); b.textContent = texto.replace(/\s*\/\s*/g, ' / '); sig.append(b); }
      else sig.textContent = 'Siguiente marca: una línea sin letra (pantalla limpia).';
      return;
    }
    if (fin >= v.length) break;
    ini = fin + 1;
  }
  $('#marcar-sig').textContent = 'Siguiente marca: una línea nueva al final.';
}

function marcar() {
  if (!audio.dataset.src) return;
  const ta = $('#letra');
  let v = ta.value;
  let ini = v.lastIndexOf('\n', ta.selectionStart - 1) + 1;
  let fin = v.indexOf('\n', ini); if (fin < 0) fin = v.length;
  // saltar notas (#) y líneas vacías intermedias
  while (fin < v.length && (!v.slice(ini, fin).trim() || v.slice(ini, fin).trim().startsWith('#'))) {
    ini = fin + 1; fin = v.indexOf('\n', ini); if (fin < 0) fin = v.length;
  }
  if (v.slice(ini, fin).trim().startsWith('#')) { ta.value = v = v + (v.endsWith('\n') ? '' : '\n'); ini = fin = v.length; }
  const linea = v.slice(ini, fin);
  const resto = linea.replace(RE_TIEMPO, '').replace(/^\s+/, '');
  const nueva = `${fmtMarca(audio.currentTime || 0)} ${resto}`.trimEnd();
  ta.setRangeText(nueva, ini, fin, 'end');
  v = ta.value;
  let sig = v.indexOf('\n', ini + nueva.length);
  if (sig < 0) { ta.value = v + '\n'; sig = v.length; }
  ta.setSelectionRange(sig + 1, sig + 1);
  E.letraEsEjemplo = false;
  // mantener visible la línea en el área de texto
  const alto = parseFloat(getComputedStyle(ta).lineHeight) || 24;
  const n = ta.value.slice(0, sig + 1).split('\n').length - 1;
  ta.scrollTop = Math.max(0, n * alto - ta.clientHeight / 2);
  const b = $('#marcar'); b.classList.remove('marcado'); void b.offsetWidth; b.classList.add('marcado');
  revisarLetra(); proximaFrase(); resumenes(); pintarPantalla();
}
$('#marcar').addEventListener('click', marcar);
$('#atajo').textContent = esMac ? '⌥ T' : 'Alt T';
document.addEventListener('keydown', (e) => {
  if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyT' && !$('#c-letra').hidden && !$('#cancion').hidden) { e.preventDefault(); marcar(); }
});
/* ---------- letra y tiempos detectados solos ---------- */
const FASES_LETRA = { 'en cola': 'Esperando turno…', escuchando: 'Escuchando la canción…', ordenando: 'Ordenando las frases…', corrigiendo: 'La IA corrige lo mal oído…' };
function estadoLetra(texto, { mal = false, deshacer = false } = {}) {
  $('#letra-auto-estado').hidden = !texto;
  $('#letra-auto-estado').classList.toggle('mal', mal);
  $('#letra-auto-texto').textContent = texto;
  $('#letra-deshacer').hidden = !deshacer;
}
$('#letra-auto').addEventListener('click', async () => {
  const b = $('#letra-auto');
  if (fuente() === 'mia' && !E.cancionSubida) { estadoLetra('Primero sube tu canción en el paso anterior.', { mal: true }); return; }
  const actual = $('#letra').value;
  // la letra pegada sin tiempos se respeta; con tiempos (o el ejemplo) se vuelve a escuchar desde cero
  const lineas = actual.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  const conTiempo = lineas.filter((l) => /^\s*\d+:\d{1,2}/.test(l)).length;
  const pegada = !E.letraEsEjemplo && lineas.length && conTiempo < lineas.length * 0.6 ? actual : '';
  b.disabled = true; estadoLetra(FASES_LETRA['en cola']);
  const r = await postJSON('/api/letra/auto', { cancion: fuente() === 'mia' ? E.cancionSubida : '', plantilla: plantilla(), letra: pegada });
  if (!r.ok) { b.disabled = false; estadoLetra(r.datos.error ? `No se pudo: ${r.datos.error}.` : 'El estudio no respondió. ¿Sigue abierto?', { mal: true }); return; }
  let t = {};
  for (;;) {
    await espera(1000);
    const q = await pedir(`/api/letra/${r.datos.id}`);
    t = q.datos || {};
    if (t.fase === 'listo' || t.fase === 'error' || (!q.ok && q.status)) break;
    estadoLetra(FASES_LETRA[t.fase] || 'Trabajando…');
  }
  b.disabled = false;
  if (t.fase !== 'listo' || !t.letra) {
    const sinVoz = /No se oye voz/.test(t.error || '');
    estadoLetra(sinVoz && fuente() === 'ejemplo' ? 'La canción de ejemplo es solo música, sin voz. Sube tu canción cantada y vuelve a pulsar el botón.'
      : (t.error || 'No se pudo detectar la letra.'), { mal: true });
    return;
  }
  E.letraAntes = actual;
  $('#letra').value = t.letra; E.letraEsEjemplo = false;
  const como = t.modo === 'alineada' ? `Tiempos puestos a tus ${t.versos} frases` : `${t.versos} frases detectadas${t.con_ia ? ' y corregidas con IA' : ''}`;
  estadoLetra(`${como}. Reprodúcela y corrige lo que no calce; los «ooh» y coros sin palabras van a mano.${t.aviso ? ' ' + t.aviso : ''}`, { deshacer: !!actual.trim() });
  revisarLetra(); proximaFrase(); resumenes(); pintarPantalla();
});
$('#letra-deshacer').addEventListener('click', () => {
  if (E.letraAntes === undefined) return;
  $('#letra').value = E.letraAntes; E.letraAntes = undefined; estadoLetra('');
  revisarLetra(); proximaFrase(); resumenes(); pintarPantalla();
});

$('#letra').addEventListener('input', () => { E.letraEsEjemplo = false; revisarLetra(); proximaFrase(); resumenes(); pintarPantalla(); });
for (const ev of ['click', 'keyup']) $('#letra').addEventListener(ev, proximaFrase);
$('#titulo').addEventListener('input', () => { E.tituloAuto = false; resumenes(); pintarPantalla(); });

/* ================================================================== diseño del fondo */
const estiloSel = () => ($('input[name=estilo]:checked') || {}).value || 'foto';
const motorSel = () => ($('input[name=motor]:checked') || {}).value || 'auto';
const firma = () => `${$('#descripcion').value.trim()}|${plantilla()}|${estiloSel()}|${motorSel()}`;
const disenoVigente = () => !!E.disenoId && E.disenoFirma === firma();

for (const chip of $$('.idea')) {
  chip.setAttribute('aria-pressed', 'false');
  chip.addEventListener('click', () => {
    $('#descripcion').value = chip.textContent;
    $('#descripcion').dispatchEvent(new Event('input'));
    $('#descripcion').focus();
  });
}
$('#descripcion').addEventListener('input', () => {
  const v = $('#descripcion').value.trim().toLowerCase();
  for (const c of $$('.idea')) c.setAttribute('aria-pressed', String(c.textContent.toLowerCase() === v));
  marcarDisenoViejo(); resumenes();
});

function marcarDisenoViejo() {
  if (!E.disenoId) return;
  const viejo = !disenoVigente();
  $('#diseno').classList.toggle('viejo', viejo);
  if (viejo && E.disenoFase !== 'error') {
    $('#diseno-fase').textContent = 'Cambiaste la descripción o el estilo. Pulsa «Ver fondos» para verlos de nuevo.';
    $('#diseno-barra-caja').hidden = true;
    $('.txt', $('#ver-fondos')).textContent = 'Ver fondos';
  } else if (!viejo && E.diseno) pintarDiseno({ fase: E.disenoFase, diseno: E.diseno, hechas: E.disenoHechas, total: E.disenoTotal });
  pintarPantalla();
}

async function verFondos() {
  const token = ++E.disenoToken;
  const b = $('#ver-fondos'); b.disabled = true; b.setAttribute('aria-busy', 'true');
  $('#diseno').hidden = false; $('#diseno').classList.remove('viejo');
  $('#diseno-aviso').hidden = true; $('#diseno-info').hidden = true; $('#fondos').textContent = '';
  $('#diseno-fase').textContent = 'Empezando…';
  const desc = $('#descripcion').value.trim();
  const r = await postJSON('/api/diseno', { descripcion: desc, letra: $('#letra').value, plantilla: plantilla(), estilo: estiloSel(), motor: motorSel() });
  if (token !== E.disenoToken) return;
  if (!r.datos.id) {
    b.disabled = false; b.removeAttribute('aria-busy');
    $('#diseno-fase').textContent = noExiste(r)
      ? 'Esta versión del estudio todavía no muestra los fondos antes de crear el video. Al crearlo se dibujan con tu descripción.'
      : `No se pudo preparar el diseño${r.datos.error ? ': ' + r.datos.error : '.'} Vuelve a intentarlo.`;
    return;
  }
  E.disenoId = r.datos.id; E.disenoFirma = `${desc}|${plantilla()}`; E.disenoFase = 'disenando'; E.diseno = null;
  let fallos = 0;
  while (token === E.disenoToken) {
    await espera(1500);
    if (token !== E.disenoToken) return;
    const g = await pedir(`/api/diseno/${encodeURIComponent(E.disenoId)}`);
    if (!g.status) { if (++fallos > 20) { pintarDiseno({ fase: 'error', error: 'se perdió la conexión con el estudio' }); break; } continue; }
    fallos = 0;
    pintarDiseno(g.datos.fase ? g.datos : { fase: 'error', error: g.datos.error || 'respuesta inesperada' });
    if (g.datos.fase === 'listo' || g.datos.fase === 'error' || !g.datos.fase) break;
  }
  if (token === E.disenoToken) { b.disabled = false; b.removeAttribute('aria-busy'); }
}
$('#ver-fondos').addEventListener('click', verFondos);

function pintarDiseno(g) {
  E.disenoFase = g.fase;
  if (g.diseno) E.diseno = g.diseno;
  E.disenoHechas = g.hechas; E.disenoTotal = g.total;
  const d = E.diseno;
  const total = g.total || d?.fondos?.length || 0;
  const hechas = Math.min(g.hechas || 0, total);
  const fase = $('#diseno-fase'), barraCaja = $('#diseno-barra-caja');
  const nombreIA = E.ia?.conectado ? E.ia.nombre : null;
  barraCaja.hidden = true;
  if (g.fase === 'disenando') {
    fase.textContent = nombreIA ? `${nombreIA} está escribiendo el diseño…` : 'Eligiendo el tema según tu descripción…';
  } else if (g.fase === 'fondos') {
    fase.textContent = total ? `Dibujando el fondo ${Math.min(hechas + 1, total)} de ${total}. Cada uno tarda entre 10 y 30 segundos.` : 'Dibujando los fondos…';
    barraCaja.hidden = !total; $('#diseno-barra').style.width = `${Math.max(3, (hechas / Math.max(1, total)) * 100)}%`;
  } else if (g.fase === 'listo') {
    fase.textContent = total ? `Fondos listos. Así empezará tu video.` : 'Diseño listo.';
  } else if (g.fase === 'error') {
    fase.textContent = `No se pudieron preparar los fondos${g.error ? ': ' + g.error : '.'} Puedes volver a intentarlo o crear el video igual.`;
  }
  $('.txt', $('#ver-fondos')).textContent = g.fase === 'listo' || g.fase === 'error' ? 'Ver otros fondos' : 'Ver fondos';

  const ul = $('#fondos'); ul.textContent = '';
  (d?.fondos || []).forEach((f, i) => {
    const li = document.createElement('li'); li.className = 'fondo';
    const marco = document.createElement('div'); marco.className = 'fondo-marco';
    if (f.imagen) {
      const img = new Image(); img.src = f.imagen; img.alt = `Fondo ${i + 1}`; img.title = f.prompt || ''; marco.append(img);
    } else {
      marco.classList.add('espera');
      if (d?.paleta) marco.style.background = `linear-gradient(180deg, ${d.paleta.cielo}55, ${d.paleta.suelo}55)`;
      const etq = document.createElement('span'); etq.className = 'fondo-etq';
      const dibujando = g.fase === 'fondos' && i === hechas;
      etq.textContent = g.fase === 'listo' || g.fase === 'error' ? 'Sin imagen' : dibujando ? 'Dibujando…' : 'En espera';
      if (!dibujando) marco.classList.add('quieto');
      marco.append(etq);
    }
    const pie = document.createElement('span'); pie.className = 'fondo-pie';
    pie.textContent = `Fondo ${i + 1} · desde la frase ${(f.desde || 0) + 1}`;
    li.append(marco, pie); ul.append(li);
  });

  if (d) {
    $('#diseno-info').hidden = false;
    $('#diseno-resumen').textContent = d.resumen || '';
    const pal = $('#paleta'); pal.textContent = '';
    const nombres = { cielo: 'Cielo', suelo: 'Suelo', borde: 'Borde de la letra', resalte: 'Resalte' };
    for (const [k, n] of Object.entries(nombres)) {
      if (!d.paleta?.[k]) continue;
      const li = document.createElement('li'); const i = document.createElement('i'); i.style.background = d.paleta[k];
      li.append(i, n); pal.append(li);
    }
    const part = { burbujas: 'burbujas', hojas: 'hojas', estrellas: 'estrellas', nieve: 'nieve', petalos: 'pétalos', chispas: 'chispas', confeti: 'confeti' };
    $('#diseno-part').textContent = part[d.particulas] ? `Delante flotan ${part[d.particulas]}.` : 'Sin nada flotando delante.';
    const av = $('#diseno-aviso');
    av.hidden = !d.aviso; $('span', av).textContent = d.aviso || '';
  }
  resumenes(); pintarPantalla();
}

/* ================================================================== IA */
const AYUDA_IA = {
  deepseek: ['Crea tu clave en ', 'platform.deepseek.com/api_keys', 'https://platform.deepseek.com/api_keys', '.'],
  openrouter: ['Una sola clave para muchos modelos. Créala en ', 'openrouter.ai/keys', 'https://openrouter.ai/keys', '.'],
  claude: ['Crea tu clave en ', 'console.anthropic.com', 'https://console.anthropic.com/', ', en la sección de claves de API.'],
  openai: ['Crea tu clave en ', 'platform.openai.com/api-keys', 'https://platform.openai.com/api-keys', '.'],
  ollama: ['No necesita clave: corre en tu computadora. Si aún no lo tienes, instálalo desde ', 'ollama.com', 'https://ollama.com/', ' y descarga un modelo.'],
  claude_pc: ['Usa tu suscripción de Claude en esta computadora; no pide clave.'],
  otro: ['Cualquier servicio compatible con la API de OpenAI: escribe su dirección completa y el nombre del modelo.'],
};
const OPCIONES_IA = [
  { id: 'deepseek', nombre: 'DeepSeek', modelo: 'deepseek-chat', pide_clave: true },
  { id: 'openrouter', nombre: 'OpenRouter', modelo: 'deepseek/deepseek-chat', pide_clave: true },
  { id: 'claude', nombre: 'Claude (Anthropic)', modelo: '', pide_clave: true },
  { id: 'openai', nombre: 'OpenAI', modelo: '', pide_clave: true },
  { id: 'ollama', nombre: 'Ollama en esta computadora', modelo: '', pide_clave: false },
  { id: 'claude_pc', nombre: 'Claude Code de esta computadora', modelo: 'haiku', pide_clave: false },
  { id: 'otro', nombre: 'Otro compatible con OpenAI', modelo: '', pide_clave: true },
];
const NOMBRE_CORTO = { claude: 'Claude', ollama: 'Ollama', claude_pc: 'Claude Code', otro: 'Otro' };

async function cargarIA() {
  const r = await pedir('/api/ia');
  if (!r.status) return;
  if (noExiste(r) || !Array.isArray(r.datos.opciones)) {
    E.iaDisponible = false;
    E.ia = E.ultimo.ia ? { ...E.ultimo.ia, final: '' } : null;
  } else { E.iaDisponible = true; E.ia = r.datos; }
  pintarChipsIA();
}

function pintarChipsIA() {
  const on = !!E.ia?.conectado;
  for (const chip of $$('[data-chip-ia]')) {
    chip.classList.toggle('conectada', on);
    $('.chip-texto', chip).textContent = on ? `IA: ${E.ia.nombre} conectada${E.ia.final ? ' ·…' + E.ia.final : ''}` : 'Sin IA: se usan temas incluidos';
    $('.chip-accion', chip).textContent = on ? 'Cambiar' : 'Conectar IA';
    chip.setAttribute('aria-label', `${$('.chip-texto', chip).textContent}. ${on ? 'Cambiar la conexión' : 'Conectar una IA'}`);
  }
}

const dlg = $('#dlg-ia');
let abridor = null;

function abrirIA(desde) {
  abridor = desde || document.activeElement;
  prepararDialogo();
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  const primero = E.iaDisponible === false ? $('[data-cerrar]', dlg) : ($('input[name=proveedor]:checked', dlg) || $('[data-cerrar]', dlg));
  primero.focus();
}
function cerrarIA() {
  $('#ia-clave').value = '';
  if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else dlg.removeAttribute('open');
}
dlg.addEventListener('close', () => { $('#ia-clave').value = ''; if (abridor?.isConnected) abridor.focus(); });
dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-cerrar]')) cerrarIA(); });
dlg.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); cerrarIA(); return; }
  if (e.key !== 'Tab') return;
  const f = $$('button, [href], input, select, textarea', dlg).filter((x) => !x.disabled && x.offsetParent !== null && !(x.type === 'radio' && !x.checked));
  if (!f.length) return;
  const primero = f[0], ultimo = f[f.length - 1];
  if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
  else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
});
document.addEventListener('click', (e) => { const c = e.target.closest('[data-chip-ia]'); if (c) abrirIA(c); });

function msgIA(texto, tipo = '') {
  const m = $('#ia-msg'); m.hidden = !texto; m.textContent = texto || ''; m.className = `ia-msg ${tipo}`;
}

function prepararDialogo() {
  msgIA('');
  const sin = E.iaDisponible === false;
  $('#ia-no-disponible').hidden = !sin;
  $('#ia-campos').hidden = sin;
  $('#ia-conectar').hidden = sin; $('#ia-probar').hidden = sin || !E.ia?.conectado; $('#ia-desconectar').hidden = sin || !E.ia?.conectado;
  const act = $('#ia-actual');
  act.hidden = !E.ia?.conectado;
  if (E.ia?.conectado) act.textContent = `Conectada: ${E.ia.nombre}${E.ia.modelo ? ' · ' + E.ia.modelo : ''}${E.ia.final ? ' · clave …' + E.ia.final : ''}`;
  if (sin) return;
  const ops = E.ia?.opciones?.length ? E.ia.opciones : OPCIONES_IA;
  const lista = $('#ia-proveedores'); lista.textContent = '';
  const elegido = E.ia?.proveedor || ops.find((o) => o.tiene_clave)?.id || 'deepseek';
  for (const o of ops) {
    const lab = document.createElement('label'); lab.className = 'proveedor';
    const inp = document.createElement('input'); inp.type = 'radio'; inp.name = 'proveedor'; inp.value = o.id; inp.checked = o.id === elegido;
    const st = document.createElement('strong'); st.textContent = NOMBRE_CORTO[o.id] || o.nombre;
    const sp = document.createElement('span');
    if (o.id === 'ollama') { sp.textContent = o.tiene_clave ? 'Encendido aquí' : 'Sin clave, local'; sp.className = o.tiene_clave ? 'tiene' : ''; }
    else if (o.id === 'claude_pc') { sp.textContent = o.tiene_clave ? 'Instalado aquí' : 'No está instalado'; sp.className = o.tiene_clave ? 'tiene' : ''; }
    else { sp.textContent = o.tiene_clave ? 'Clave guardada' : o.id === 'otro' ? 'Tu propio servicio' : 'Necesita clave'; sp.className = o.tiene_clave ? 'tiene' : ''; }
    lab.append(inp, st, sp); lista.append(lab);
    inp.addEventListener('change', () => elegirProveedor(o.id));
  }
  elegirProveedor(elegido);
}

function elegirProveedor(id) {
  msgIA('');
  const ops = E.ia?.opciones?.length ? E.ia.opciones : OPCIONES_IA;
  const o = ops.find((x) => x.id === id) || OPCIONES_IA.find((x) => x.id === id);
  const ayuda = $('#ia-ayuda'); ayuda.textContent = '';
  const a = AYUDA_IA[id] || [''];
  ayuda.append(a[0]);
  if (a[1]) { const l = document.createElement('a'); l.href = a[2]; l.target = '_blank'; l.rel = 'noopener noreferrer'; l.textContent = a[1]; ayuda.append(l, a[3] || ''); }

  const pide = o ? o.pide_clave !== false : true;
  $('#campo-clave').hidden = !pide;
  const clave = $('#ia-clave'); clave.value = '';
  const esActual = E.ia?.proveedor === id;
  if (o?.tiene_clave && pide) {
    clave.placeholder = 'Déjalo vacío para usar la clave guardada';
    $('#ia-clave-nota').textContent = `Ya hay una clave guardada${esActual && E.ia.final ? ' ·…' + E.ia.final : ''}. Escribe otra solo si quieres cambiarla.`;
  } else {
    clave.placeholder = 'Pega aquí tu clave';
    $('#ia-clave-nota').textContent = 'Se guarda solo en esta computadora.';
  }

  const inp = $('#ia-modelo'), sel = $('#ia-modelo-sel'), notaM = $('#ia-modelo-nota');
  notaM.hidden = true;
  if (id === 'ollama') {
    const ms = E.ia?.ollama_modelos || [];
    inp.hidden = true; sel.hidden = !ms.length; sel.textContent = '';
    for (const m of ms) { const op = document.createElement('option'); op.value = m; op.textContent = m; sel.append(op); }
    if (esActual && E.ia.modelo && ms.includes(E.ia.modelo)) sel.value = E.ia.modelo;
    $('#ia-modelo-etq').htmlFor = 'ia-modelo-sel';
    if (!ms.length) { notaM.hidden = false; notaM.textContent = 'No encontré modelos de Ollama. Abre Ollama, descarga un modelo y vuelve a abrir esta ventana.'; }
  } else {
    inp.hidden = false; sel.hidden = true; $('#ia-modelo-etq').htmlFor = 'ia-modelo';
    inp.value = (esActual && E.ia.modelo) || o?.modelo || '';
    inp.placeholder = id === 'otro' ? 'Nombre del modelo' : 'Modelo por omisión';
  }
  $('#campo-base').hidden = id !== 'otro';
}

function ocupado(b, si, texto) {
  b.disabled = si; if (si) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  if (texto) b.textContent = texto;
}

$('#form-ia').addEventListener('submit', async (e) => {
  e.preventDefault();
  const prov = $('input[name=proveedor]:checked', dlg)?.value;
  if (!prov) { msgIA('Elige un proveedor.', 'mal'); return; }
  const op = (E.ia?.opciones || OPCIONES_IA).find((x) => x.id === prov);
  const clave = $('#ia-clave').value.trim();
  if (op?.pide_clave !== false && !op?.tiene_clave && !clave) { msgIA('Pega tu clave de API para conectar.', 'mal'); $('#ia-clave').focus(); return; }
  if (prov === 'otro' && !$('#ia-base').value.trim()) { msgIA('Escribe la dirección del servicio.', 'mal'); $('#ia-base').focus(); return; }
  const modelo = prov === 'ollama' ? $('#ia-modelo-sel').value : $('#ia-modelo').value.trim();
  const b = $('#ia-conectar');
  ocupado(b, true, 'Conectando y probando…'); msgIA('Probando la conexión. Puede tardar unos segundos.');
  const r = await postJSON('/api/ia/conectar', { proveedor: prov, clave, modelo, base: $('#ia-base').value.trim() });
  ocupado(b, false, 'Conectar y probar');
  if (noExiste(r)) { msgIA('Esta versión del estudio todavía no puede conectar una IA.', 'mal'); return; }
  if (r.datos.estado) { E.ia = r.datos.estado; E.iaDisponible = true; pintarChipsIA(); }
  $('#ia-clave').value = '';
  if (r.datos.ok) {
    msgIA(r.datos.mensaje || 'Conectada y respondiendo.', 'ok');
    const sigue = $('input[name=proveedor]:checked', dlg)?.value;
    prepararDialogo(); msgIA(r.datos.mensaje || 'Conectada y respondiendo.', 'ok');
    if (sigue) { const x = $(`input[name=proveedor][value="${sigue}"]`, dlg); if (x) x.checked = true; }
  } else msgIA(r.datos.error || 'No se pudo conectar. Revisa la clave y vuelve a intentarlo.', 'mal');
});
$('#ia-probar').addEventListener('click', async () => {
  const b = $('#ia-probar'); ocupado(b, true, 'Probando…');
  const r = await postJSON('/api/ia/probar', {});
  ocupado(b, false, 'Probar');
  if (r.datos.ok) msgIA(r.datos.mensaje || 'La IA responde.', 'ok'); else msgIA(r.datos.error || 'La IA no respondió.', 'mal');
});
$('#ia-desconectar').addEventListener('click', async () => {
  const b = $('#ia-desconectar'); ocupado(b, true, 'Desconectando…');
  const r = await postJSON('/api/ia/desconectar', {});
  ocupado(b, false, 'Desconectar');
  if (r.datos.estado) E.ia = r.datos.estado; else if (r.datos.ok && E.ia) E.ia = { ...E.ia, conectado: false };
  pintarChipsIA(); prepararDialogo();
  msgIA(r.datos.ok ? (E.ia?.conectado ? `Se quitó tu elección; queda ${E.ia.nombre} porque tiene una clave guardada.` : 'Desconectada. Se usarán los temas incluidos.') : 'No se pudo desconectar.', r.datos.ok ? 'ok' : 'mal');
});

/* ================================================================== crear el video */
const FASES = {
  'en cola': 'Esperando turno: hay otro video en curso', preparando: 'Preparando', diseno: 'Diseñando el fondo', fondos: 'Dibujando los fondos', audio: 'Preparando el audio',
  letra: 'Acomodando la letra', proyecto: 'Armando las escenas', render: 'Dibujando el video', listo: 'Listo', error: 'No se pudo crear el video',
};
const ORDEN = ['en cola', 'preparando', 'diseno', 'fondos', 'audio', 'letra', 'proyecto', 'render', 'listo'];

const fasesVistas = new Set();
function pintarFases(actual, fallo = false) {
  const ol = $('#fases'); ol.textContent = '';
  fasesVistas.add(actual);
  const k = ORDEN.indexOf(actual);
  for (const [i, f] of ORDEN.entries()) {
    if (f === 'listo' || (f === 'en cola' && !fasesVistas.has(f))) continue;
    const li = document.createElement('li'); li.textContent = FASES[f];
    if (k >= 0 && i < k) li.className = 'hecha';
    else if (i === k) li.className = fallo ? 'fallo' : 'ahora';
    ol.append(li);
  }
}

function avisoCrear(texto) {
  const a = $('#crear-aviso'); a.hidden = !texto; $('span', a).textContent = texto || '';
}

async function crear() {
  if (E.creando) return;
  avisoCrear('');
  if (fuente() === 'mia' && !E.cancionSubida) {
    abrirPaso('cancion');
    avisoSubida('Primero sube tu canción.', { mal: true });
    return;
  }
  const { frases, problemas } = leerLetra($('#letra').value);
  if (!frases.length) { abrirPaso('letra'); $('#letra').focus(); return; }
  if (problemas.length) avisoCrear(`La letra tiene ${problemas.length} línea${problemas.length > 1 ? 's' : ''} sin tiempo válido; esas no saldrán en el video.`);
  E.creando = true;
  const b = $('#crear'); ocupado(b, true, 'Creando…');
  $('#progreso').hidden = false; $('#error-detalle').hidden = true;
  $('#barra').style.width = '2%'; $('#fase').textContent = 'Empezando…'; $('#fase').classList.remove('mal');
  fasesVistas.clear(); pintarFases('preparando');
  const cuerpo = {
    plantilla: plantilla(), cancion: fuente() === 'mia' ? E.cancionSubida : null, letra: $('#letra').value,
    titulo: $('#titulo').value, desde: $('#desde').value, hasta: $('#hasta').value,
    descripcion: $('#descripcion').value.trim(), estilo: estiloSel(), motor: motorSel(),
  };
  if (disenoVigente() && E.disenoFase !== 'error') cuerpo.diseno_id = E.disenoId;
  const r = await postJSON('/api/mimicas/generar', cuerpo);
  if (!r.datos.id) {
    $('#fase').textContent = r.datos.error ? `No se pudo empezar: ${r.datos.error}` : 'No se pudo empezar. Revisa que el estudio siga abierto.';
    $('#fase').classList.add('mal'); pintarFases('preparando', true);
    E.creando = false; ocupado(b, false, 'Crear video'); return;
  }
  E.ultimaFase = 'en cola';
  const id = r.datos.id, t0 = Date.now();
  let fallos = 0;
  for (;;) {
    await espera(1500);
    const g = await pedir(`/api/mimicas/trabajo/${encodeURIComponent(id)}`);
    const seg = Math.round((Date.now() - t0) / 1000);
    if (!g.status) {
      if (++fallos > 40) { $('#fase').textContent = 'Se perdió la conexión con el estudio. Ábrelo de nuevo y vuelve a intentarlo.'; $('#fase').classList.add('mal'); break; }
      continue;
    }
    fallos = 0;
    const t = g.datos;
    $('#barra').style.width = `${Math.max(2, Math.min(100, t.pct || 0))}%`;
    let txt = FASES[t.fase] || t.fase || 'Trabajando';
    if (t.fase === 'fondos' && t.total) txt += `: ${Math.min((t.hechas || 0) + 1, t.total)} de ${t.total}`;
    $('#fase').textContent = `${txt} · ${seg} s`;
    if (t.fase === 'listo') { pintarFases('listo'); mostrarResultado(id, seg); break; }
    if (t.fase === 'error' || (g.status === 404 && !t.fase)) {
      pintarFases(E.ultimaFase || 'preparando', true);
      const primera = String(t.error || 'el trabajo se detuvo').split('\n').filter(Boolean).pop();
      $('#fase').textContent = `${FASES.error}: ${primera}`; $('#fase').classList.add('mal');
      if (t.error) { $('#error-detalle').hidden = false; $('pre', $('#error-detalle')).textContent = t.error; }
      break;
    }
    if (ORDEN.includes(t.fase)) { E.ultimaFase = t.fase; pintarFases(t.fase); }
  }
  E.creando = false; ocupado(b, false, 'Crear video');
}

function mostrarResultado(id, seg) {
  audio.pause();
  const titulo = $('#titulo').value.trim() || 'video';
  $('#video').src = `/video/${encodeURIComponent(id)}.mp4?v=${Date.now()}`;
  $('#bajar').href = `/video/${encodeURIComponent(id)}.mp4`;
  $('#bajar').download = `${titulo.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'video'}.mp4`;
  $('#res-titulo').textContent = `«${titulo}» está listo`;
  $('#res-meta').textContent = `${NOMBRE_PLANTILLA[plantilla()]} · se creó en ${seg} s.`;
  $('#asis-cuerpo').hidden = true;
  const res = $('#resultado'); res.hidden = false; res.classList.remove('entra'); void res.offsetWidth; res.classList.add('entra');
  window.scrollTo(0, 0);
  $('#res-titulo').focus({ preventScroll: true });
}
$('#editar').addEventListener('click', () => {
  $('#video').pause();
  $('#resultado').hidden = true; $('#asis-cuerpo').hidden = false;
  abrirPaso('crear');
});

/* ================================================================== clics generales */
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-abrir], [data-ir], [data-ir-paso], .paso-btn, #crear');
  if (!el) return;
  if (el.dataset.abrir) abrir(el);
  else if (el.dataset.ir) { ev.preventDefault(); ir(el.dataset.ir); }
  else if (el.dataset.irPaso) abrirPaso(el.dataset.irPaso);
  else if (el.classList.contains('paso-btn')) {
    const p = el.closest('.paso');
    if (!p.classList.contains('abierto')) abrirPaso(p.dataset.paso, { enfocar: false });
  } else if (el.id === 'crear') crear();
});
$$('input[name=plantilla]').forEach((r) => r.addEventListener('change', () => {
  if (fuente() === 'ejemplo') cargarEjemplo();
  marcarDisenoViejo(); resumenes(); pintarPantalla();
}));
setInterval(() => revisar(), 5000);

/* ================================================================== revisar instalación */
async function revisarInstalacion() {
  const b = $('#revisar'); b.disabled = true; b.setAttribute('aria-busy', 'true'); $('.txt', b).textContent = 'Revisando…';
  const r = await pedir('/api/revisar');
  const ul = $('#puntos'); ul.textContent = '';
  if (!r.ok || !Array.isArray(r.datos.puntos)) {
    const li = document.createElement('li'); li.className = 'resumen mal';
    li.append(icono('i-alerta'), 'No se pudo revisar. Comprueba que el estudio siga abierto.'); ul.append(li);
  } else {
    $('#version').textContent = r.datos.version;
    const malos = r.datos.puntos.filter((p) => !p.ok).length;
    const res = document.createElement('li'); res.className = 'resumen' + (malos ? ' mal' : '');
    res.append(icono(malos ? 'i-alerta' : 'i-ok'),
      malos ? `Falta${malos > 1 ? 'n' : ''} ${malos} cosa${malos > 1 ? 's' : ''}. Abajo dice cómo arreglarlo.` : 'Todo listo: puedes crear videos e imágenes.');
    ul.append(res);
    for (const p of r.datos.puntos) {
      const li = document.createElement('li'); if (!p.ok) li.className = 'mal';
      const n = document.createElement('strong'); n.textContent = p.nombre;
      const d = document.createElement('span'); d.className = 'det'; d.textContent = p.detalle;
      li.append(icono(p.ok ? 'i-ok' : 'i-alerta'), n, d);
      if (p.arreglo) { const a = document.createElement('span'); a.className = 'arr'; a.textContent = 'Cómo arreglarlo: ' + p.arreglo; li.append(a); }
      ul.append(li);
    }
  }
  b.disabled = false; b.removeAttribute('aria-busy'); $('.txt', b).textContent = 'Revisar de nuevo';
}
$('#revisar').addEventListener('click', revisarInstalacion);

/* ================================================================== actualizar con un botón */
async function revisarVersion() {
  const r = await pedir('/api/version');
  if (!r.ok) return;
  const v = r.datos;
  $('#version').textContent = v.version;
  if (v.remota && v.remota > v.version) {
    $('#aviso-texto').textContent = `Hay una versión nueva del estudio (${v.remota}).`;
    $('#aviso-version').hidden = false;
  }
}
$('#actualizar').addEventListener('click', async () => {
  const b = $('#actualizar'); ocupado(b, true, 'Actualizando…');
  const r = await post('/api/actualizar');
  if (!r.datos.ok) {
    $('#aviso-texto').textContent = r.datos.error || 'No se pudo actualizar. Revisa tu internet.';
    ocupado(b, false, 'Reintentar'); return;
  }
  $('#aviso-texto').textContent = 'Listo. Abriendo la versión nueva…';
  for (let i = 0; i < 30; i++) {
    await espera(1000);
    try { await fetch('/api/estado'); location.reload(); return; } catch { /* aún reiniciando */ }
  }
});

/* ================================================================== DreamLite: instalar si falta */
async function vigilarDL() {
  const r = await pedir('/api/dreamlite/instalacion');
  const t = r.datos;
  if (!r.status || !t || !t.fase || t.fase === 'sin empezar') return;
  const p = $('#dl-progreso');
  p.hidden = false; p.textContent = `${t.fase}${t.log?.length ? ': ' + t.log[t.log.length - 1] : ''}`;
  if (t.fase !== 'listo' && t.fase !== 'error') setTimeout(vigilarDL, 3000);
  else { ocupado($('#instalar-dl'), false, 'Instalar DreamLite'); revisar(); }
}
$('#instalar-dl').addEventListener('click', async () => {
  ocupado($('#instalar-dl'), true, 'Instalando…');
  await post('/api/instalar/dreamlite');
  vigilarDL();
});

/* ================================================================== ícono y skill */
$('#crear-icono').addEventListener('click', async () => {
  const b = $('#crear-icono'); b.disabled = true;
  const r = await post('/api/accesos');
  $('.txt', b).textContent = r.datos.ok ? `Ícono creado: ${(r.datos.donde || []).join(' y ')}` : 'No se pudo crear el ícono';
  b.disabled = false;
});
function pintarAgentes(lista) {
  const ul = $('#lista-agentes'); ul.textContent = '';
  $('#agentes').hidden = !lista.length;
  for (const a of lista) {
    const li = document.createElement('li');
    const n = document.createElement('strong'); n.textContent = a.agente;
    const c = document.createElement('code'); c.textContent = a.pedido;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'boton chico';
    b.append(icono('i-copiar')); const s = document.createElement('span'); s.textContent = 'Copiar'; b.append(s);
    b.setAttribute('aria-label', `Copiar la orden para ${a.agente}`);
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(a.pedido); s.textContent = 'Copiado'; }
      catch { const rango = document.createRange(); rango.selectNodeContents(c); getSelection().removeAllRanges(); getSelection().addRange(rango); s.textContent = 'Selecciónala y cópiala'; }
      setTimeout(() => { s.textContent = 'Copiar'; }, 1800);
    };
    li.append(n, c, b); ul.append(li);
  }
}
$('#instalar-skill').addEventListener('click', async () => {
  const b = $('#instalar-skill'); b.disabled = true;
  const r = await post('/api/skill');
  const n = Object.values(r.datos.destinos || {}).filter((v) => v === 'instalada').length;
  $('.txt', b).textContent = n ? `Skill instalada en ${n} lugar${n > 1 ? 'es' : ''}` : 'No se pudo instalar la skill';
  b.disabled = false; pintarAgentes(r.datos.agentes || []);
});

/* ================================================================== arranque */
pedir('/api/revisar').then((r) => { if (r.datos.version) $('#version').textContent = r.datos.version; });
pedir('/api/agentes').then((r) => pintarAgentes(r.datos.agentes || []));
revisarVersion(); vigilarDL(); cargarIA(); revisar();
abrirPaso('estilo', { enfocar: false });
pintarTransporte(); pintarPantalla();
if (location.hash === '#cancion') ir('cancion', { historial: false });

// estilo y motor: cambiar uno deja viejo el diseño; ocultar motores que no hay en esta computadora
document.querySelectorAll('input[name=estilo], input[name=motor]').forEach((r) =>
  r.addEventListener('change', () => $('#descripcion').dispatchEvent(new Event('input'))));
fetch('/api/estado').then((x) => x.json()).then((e) => {
  const hay = e.motores || [];
  document.querySelectorAll('#sel-motor label[data-motor]').forEach((l) => { l.hidden = hay.length > 0 && !hay.includes(l.dataset.motor); });
  const marcado = $('input[name=motor]:checked');
  if (marcado && marcado.closest('label').hidden) { const otro = document.querySelector('#sel-motor label:not([hidden]) input'); if (otro) otro.checked = true; }
  if (hay.length < 2) $('#sel-motor').hidden = true;
}).catch(() => {});
