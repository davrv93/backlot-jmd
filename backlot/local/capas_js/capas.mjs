// Capas del anuncio editorial en JavaScript puro, sin OpenCV.
//
// De una foto (el producto dentro de su escena) y su recorte (PNG con alfa, de `hyperframes remove-background`) saca:
//   frasco-<escena>.png  el producto con su alfa, recortado a su caja (el color sale de la foto, no del recorte);
//   fondo-<escena>.jpg   la escena sin el producto: máscara dilatada y relleno Telea (marcha rápida) a media resolución;
//   capas-<escena>.json  tamaño de la foto, caja del producto, base (donde apoya) y tapa (donde va el destello).
//
// Uso: node capas.mjs --foto f.png --recorte r.png --escena cromo --salida dir [--xmax 699] [--linea x0,y0,x1,y1] [--rel]
// Todo es determinista (mismo grano con la misma semilla): la misma foto da los mismos archivos.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';

/* ---------------- lectura y escritura ---------------- */
export function leer(ruta) {
  const buf = fs.readFileSync(ruta);
  if (buf[0] === 0x89 && buf[1] === 0x50) {
    const p = PNG.sync.read(buf);
    return { w: p.width, h: p.height, rgba: p.data };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    const j = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
    return { w: j.width, h: j.height, rgba: j.data };
  }
  throw new Error(`formato no soportado (solo PNG o JPEG): ${ruta}`);
}
function escribirPNG(ruta, w, h, rgba) {
  const p = new PNG({ width: w, height: h });
  p.data = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length);
  fs.writeFileSync(ruta, PNG.sync.write(p, { colorType: 6 }));
}
function escribirJPG(ruta, w, h, rgb, calidad = 93) {
  const rgba = new Uint8Array(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += 3) { rgba[i * 4] = rgb[j]; rgba[i * 4 + 1] = rgb[j + 1]; rgba[i * 4 + 2] = rgb[j + 2]; rgba[i * 4 + 3] = 255; }
  fs.writeFileSync(ruta, jpeg.encode({ data: rgba, width: w, height: h }, calidad).data);
}

/* ---------------- utilidades ---------------- */
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function gauss(rnd) { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// Máximo en una ventana cuadrada de lado 2r+1 (dilatación), separable: filas y luego columnas.
export function dilatar(m, w, h, r) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let ultimo = -1e9; // último índice con 1 visto
    for (let x = -r; x < w; x++) {
      const xe = x + r;
      if (xe < w && m[y * w + xe]) ultimo = xe;
      if (x >= 0) tmp[y * w + x] = ultimo >= x - r ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    let ultimo = -1e9;
    for (let y = -r; y < h; y++) {
      const ye = y + r;
      if (ye < h && tmp[ye * w + x]) ultimo = ye;
      if (y >= 0) out[y * w + x] = ultimo >= y - r ? 1 : 0;
    }
  }
  return out;
}

// Desenfoque gaussiano separable (sigma en píxeles) sobre un Float32Array.
export function desenfocar(src, w, h, sigma) {
  const r = Math.ceil(sigma * 3), k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); s += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -r; i <= r; i++) a += src[y * w + clamp(x + i, 0, w - 1)] * k[i + r];
    tmp[y * w + x] = a;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -r; i <= r; i++) a += tmp[clamp(y + i, 0, h - 1) * w + x] * k[i + r];
    out[y * w + x] = a;
  }
  return out;
}

/* ---------------- relleno Telea (marcha rápida) ---------------- */
// Telea, «An image inpainting technique based on the fast marching method» (2004). El borde de la zona a
// rellenar avanza hacia adentro en orden de distancia T; cada píxel nuevo es un promedio de los ya conocidos
// en un radio, pesado por dirección (a lo largo del gradiente de T), distancia y nivel (|ΔT|).
class Monticulo {
  constructor() { this.t = []; this.i = []; }
  get size() { return this.t.length; }
  push(t, i) {
    const T = this.t, I = this.i; let n = T.length; T.push(t); I.push(i);
    while (n > 0) { const p = (n - 1) >> 1; if (T[p] <= T[n]) break; [T[p], T[n]] = [T[n], T[p]]; [I[p], I[n]] = [I[n], I[p]]; n = p; }
  }
  pop() {
    const T = this.t, I = this.i, top = I[0], ult = T.length - 1;
    T[0] = T[ult]; I[0] = I[ult]; T.pop(); I.pop();
    let n = 0;
    for (;;) {
      const a = 2 * n + 1, b = a + 1; let m = n;
      if (a < T.length && T[a] < T[m]) m = a;
      if (b < T.length && T[b] < T[m]) m = b;
      if (m === n) break;
      [T[m], T[n]] = [T[n], T[m]]; [I[m], I[n]] = [I[n], I[m]]; n = m;
    }
    return top;
  }
}

const CONOCIDO = 0, BANDA = 1, ADENTRO = 2;
export function telea(rgb, w, h, mascara, radio) {
  const out = Float32Array.from(rgb);
  const f = new Uint8Array(w * h), T = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < w * h; i++) if (mascara[i]) f[i] = ADENTRO;
  const heap = new Monticulo();
  // banda inicial: píxeles conocidos que tocan la zona a rellenar
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (f[i] !== CONOCIDO) { continue; }
    T[i] = 0;
    if ((x > 0 && f[i - 1] === ADENTRO) || (x < w - 1 && f[i + 1] === ADENTRO) || (y > 0 && f[i - w] === ADENTRO) || (y < h - 1 && f[i + w] === ADENTRO)) {
      f[i] = BANDA; heap.push(0, i);
    }
  }
  const resolver = (i1, i2) => { // eikonal con dos vecinos ortogonales
    const t1 = f[i1] !== ADENTRO ? T[i1] : 1e6, t2 = f[i2] !== ADENTRO ? T[i2] : 1e6;
    const m = Math.min(t1, t2);
    if (t1 < 1e6 && t2 < 1e6) { const r = 2 - (t1 - t2) * (t1 - t2); if (r > 0) return (t1 + t2 + Math.sqrt(r)) / 2; }
    return m + 1;
  };
  const r2 = radio * radio;
  while (heap.size) {
    const i = heap.pop();
    f[i] = CONOCIDO;
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
      const n = ny * w + nx;
      if (f[n] !== ADENTRO) continue;
      const t = Math.min(resolver(n - w, n - 1), resolver(n + w, n - 1), resolver(n - w, n + 1), resolver(n + w, n + 1));
      T[n] = t;
      // gradiente de T en n (diferencias con vecinos ya conocidos)
      let gx = 0, gy = 0;
      const tc = (k) => f[k] !== ADENTRO;
      if (tc(n + 1) && tc(n - 1)) gx = (T[n + 1] - T[n - 1]) / 2; else if (tc(n + 1)) gx = T[n + 1] - t; else if (tc(n - 1)) gx = t - T[n - 1];
      if (tc(n + w) && tc(n - w)) gy = (T[n + w] - T[n - w]) / 2; else if (tc(n + w)) gy = T[n + w] - t; else if (tc(n - w)) gy = t - T[n - w];
      let s0 = 0, s1 = 0, s2 = 0, sw = 0;
      for (let ky = Math.max(0, ny - radio); ky <= Math.min(h - 1, ny + radio); ky++) {
        for (let kx = Math.max(0, nx - radio); kx <= Math.min(w - 1, nx + radio); kx++) {
          const k = ky * w + kx;
          if (f[k] === ADENTRO || k === n) continue;
          const rx = nx - kx, ry = ny - ky, d2 = rx * rx + ry * ry;
          if (d2 > r2) continue;
          const lev = 1 / (1 + Math.abs(T[k] - t));
          const dir = Math.abs(rx * gx + ry * gy) / Math.sqrt(d2) + 1e-6;
          const wgt = dir * lev / d2;
          s0 += wgt * out[k * 3]; s1 += wgt * out[k * 3 + 1]; s2 += wgt * out[k * 3 + 2]; sw += wgt;
        }
      }
      if (sw > 0) { out[n * 3] = s0 / sw; out[n * 3 + 1] = s1 / sw; out[n * 3 + 2] = s2 / sw; }
      f[n] = BANDA;
      heap.push(t, n);
    }
  }
  return out;
}

/* ---------------- escalas ---------------- */
function mitad(rgb, w, h) { // promedio 2×2 (como INTER_AREA a la mitad)
  const W = w >> 1, H = h >> 1, o = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
    const a = ((2 * y) * w + 2 * x) * 3 + c, b = a + w * 3;
    o[(y * W + x) * 3 + c] = (rgb[a] + rgb[a + 3] + rgb[b] + rgb[b + 3]) / 4;
  }
  return { rgb: o, w: W, h: H };
}
function doble(rgb, W, H, w, h) { // bilineal a tamaño completo
  const o = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const sy = clamp((y + 0.5) * H / h - 0.5, 0, H - 1), y0 = Math.floor(sy), y1 = Math.min(H - 1, y0 + 1), fy = sy - y0;
    for (let x = 0; x < w; x++) {
      const sx = clamp((x + 0.5) * W / w - 0.5, 0, W - 1), x0 = Math.floor(sx), x1 = Math.min(W - 1, x0 + 1), fx = sx - x0;
      for (let c = 0; c < 3; c++) {
        const a = rgb[(y0 * W + x0) * 3 + c], b = rgb[(y0 * W + x1) * 3 + c], d = rgb[(y1 * W + x0) * 3 + c], e = rgb[(y1 * W + x1) * 3 + c];
        o[(y * w + x) * 3 + c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
      }
    }
  }
  return o;
}

/* ---------------- el producto ---------------- */
// Se queda con las manchas del producto (la mayor y las que tengan al menos 5 % de su área, como el reflejo
// en el piso) y descarta restos sueltos del recorte.
function mayorMancha(a, w, h, umbral = 0.5) {
  const et = new Int32Array(w * h).fill(-1), pila = [], tam = [];
  let mejorN = 0, id = 0;
  for (let s = 0; s < w * h; s++) {
    if (et[s] !== -1 || a[s] < umbral) continue;
    let n = 0; pila.push(s); et[s] = id;
    while (pila.length) {
      const i = pila.pop(); n++;
      const x = i % w, y = (i / w) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && et[j] === -1 && a[j] >= umbral) { et[j] = id; pila.push(j); }
      }
    }
    tam.push(n);
    if (n > mejorN) mejorN = n;
    id++;
  }
  // alfa suave solo cerca de las manchas elegidas (dilatadas 6 px)
  const dentro = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) dentro[i] = et[i] >= 0 && tam[et[i]] >= 0.05 * mejorN ? 1 : 0;
  const cerca = dilatar(dentro, w, h, 6);
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = cerca[i] ? a[i] : 0;
  return out;
}

export function medir(a, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) throw new Error('el recorte salió vacío: no se encontró el producto en la foto');
  const centro = (fila) => { let s = 0, n = 0; for (let x = x0; x <= x1; x++) if (a[fila * w + x] > 0.5) { s += x; n++; } return n ? s / n : (x0 + x1) / 2; };
  const yb = Math.round(y1 - (y1 - y0) * 0.03), yt = Math.round(y0 + (y1 - y0) * 0.07);
  return { caja: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], base: [Math.round(centro(yb)), y1], tapa: [Math.round(centro(yt)), yt] };
}

export function preparar({ foto, recorte, escena, salida, xmax = null, linea = null, relativo = false, semilla = 7 }) {
  const F = leer(foto), R = leer(recorte);
  // --rel: los cortes vienen como fracción del ancho y del alto (los de la foto original, para fotos de otro tamaño)
  if (relativo) {
    if (xmax !== null) xmax *= F.w;
    if (linea) linea = [linea[0] * F.w, linea[1] * F.h, linea[2] * F.w, linea[3] * F.h];
  }
  if (F.w !== R.w || F.h !== R.h) throw new Error(`la foto (${F.w}×${F.h}) y el recorte (${R.w}×${R.h}) no miden lo mismo`);
  const { w, h } = F, N = w * h;
  let a = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = R.rgba[i * 4 + 3] / 255;
  // cortes opcionales (por ejemplo, el reflejo en el agua o en la mesa)
  if (xmax !== null) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] *= clamp((xmax - x) / 3 + 0.5, 0, 1);
  if (linea) {
    const [lx0, ly0, lx1, ly1] = linea;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const yl = ly0 + ((x - lx0) * (ly1 - ly0)) / (lx1 - lx0); a[y * w + x] *= clamp((yl - y) / 4 + 0.5, 0, 1); }
  }
  a = mayorMancha(a, w, h);
  const rgb = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { rgb[i * 3] = F.rgba[i * 4]; rgb[i * 3 + 1] = F.rgba[i * 4 + 1]; rgb[i * 3 + 2] = F.rgba[i * 4 + 2]; }

  // producto: color de la foto, alfa del recorte, caja con 8 px de aire
  let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 0.02) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  const cx0 = Math.max(bx0 - 8, 0), cy0 = Math.max(by0 - 8, 0), cx1 = Math.min(bx1 + 9, w), cy1 = Math.min(by1 + 9, h);
  const cw = cx1 - cx0, ch = cy1 - cy0, prod = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const s = (cy0 + y) * w + cx0 + x, d = (y * cw + x) * 4;
    prod[d] = F.rgba[s * 4]; prod[d + 1] = F.rgba[s * 4 + 1]; prod[d + 2] = F.rgba[s * 4 + 2]; prod[d + 3] = Math.round(a[s] * 255);
  }
  fs.mkdirSync(salida, { recursive: true });
  escribirPNG(path.join(salida, `frasco-${escena}.png`), cw, ch, prod);

  // fondo: máscara dilatada 31 px, relleno Telea a media resolución, grano suave, borde fundido
  const m = new Uint8Array(N);
  for (let i = 0; i < N; i++) m[i] = a[i] > 0.03 ? 1 : 0;
  const md = dilatar(m, w, h, 15);
  const chico = mitad(rgb, w, h);
  const mc = new Uint8Array(chico.w * chico.h);
  for (let y = 0; y < chico.h; y++) for (let x = 0; x < chico.w; x++) mc[y * chico.w + x] = md[(2 * y) * w + 2 * x];
  const relleno = doble(telea(chico.rgb, chico.w, chico.h, mc, 12), chico.w, chico.h, w, h);
  const rnd = mulberry32(semilla);
  const mf = new Float32Array(N);
  for (let i = 0; i < N; i++) mf[i] = md[i];
  const mb = desenfocar(mf, w, h, 4);
  const placa = new Uint8Array(N * 3);
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) {
    const r = clamp(relleno[i * 3 + c] + gauss(rnd) * 2.2, 0, 255);
    placa[i * 3 + c] = Math.round(clamp(rgb[i * 3 + c] * (1 - mb[i]) + r * mb[i], 0, 255));
  }
  escribirJPG(path.join(salida, `fondo-${escena}.jpg`), w, h, placa, 93);

  const medida = { w, h, frasco: [cx0, cy0, cw, ch], ...medir(a, w, h) };
  fs.writeFileSync(path.join(salida, `capas-${escena}.json`), JSON.stringify(medida));
  return medida;
}

/* ---------------- línea de comandos ---------------- */
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };
  const t0 = Date.now();
  const r = preparar({
    foto: arg('foto'), recorte: arg('recorte'), escena: arg('escena'), salida: arg('salida'),
    xmax: arg('xmax') ? Number(arg('xmax')) : null, linea: arg('linea') ? arg('linea').split(',').map(Number) : null,
    relativo: process.argv.includes('--rel'),
  });
  console.log(JSON.stringify({ ...r, segundos: (Date.now() - t0) / 1000 }));
}
