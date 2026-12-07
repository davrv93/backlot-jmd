/* Materiales procedurales de Backlot Local: suelos y superficies con mapas
 * pintados en canvas (sin descargas). Cada tipo genera UNA vez por página su
 * mapa de color, su normal (derivada de una altura) y un mapa ORM
 * (R = oclusión, G = rugosidad, B = metal), todos repetibles (RepeatWrapping).
 *
 *   material(tipo, { repeat, color, escala, relieve, macro })  → MeshStandard/MeshPhysicalMaterial
 *   animarAgua(material, t)                              → mueve las olas en función de t
 *   normalAgua(aniso)                                    → mapa de pendientes repetible del agua real (agua-3d.js)
 *   macro: true o { escala, fuerza, a, b } agrega manchas grandes de tono (suelos vistos de lejos).
 *
 * Tipos: asfalto, pasto, arena (playa, con ondas suaves), duna (desierto, lisa), tierra (con piedritas),
 *        nieve, agua, piedra, madera, adoquin, concreto, cancha, vereda.
 * También exporta ruido determinista (ruido3, fbm3, ruido2P) para deformar geometría.
 * Reglas: todo sale de semillas fijas (sin Math.random, Date ni performance.now()).
 */
import { THREE, renderer } from "./nucleo-3d.js";

// ── Ruido determinista ────────────────────────────────────────────────────
function hash3(i, j, k, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
const quintica = (f) => f * f * f * (f * (f * 6 - 15) + 10);
const lerp = (a, b, k) => a + (b - a) * k;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const paso = (a, b, x) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); };

// Ruido de valor 2D periódico (px × py celdas): las texturas empatan en los bordes.
export function ruido2P(x, y, px, py, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = quintica(x - xi), v = quintica(y - yi);
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  return lerp(lerp(hash3(x0, y0, 0, s), hash3(x1, y0, 0, s), u), lerp(hash3(x0, y1, 0, s), hash3(x1, y1, 0, s), u), v);
}
// Suma de octavas periódica (0..1).
export function fbm2P(x, y, per, oct = 4, s = 0, ganancia = 0.5) {
  let suma = 0, amp = 1, tot = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    suma += amp * ruido2P(x * f, y * f, per * f, per * f, s + i * 131);
    tot += amp; amp *= ganancia; f *= 2;
  }
  return suma / tot;
}
// Ruido de valor 3D (para deformar mallas: lana, pelaje, rocas). 0..1.
export function ruido3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = quintica(x - xi), v = quintica(y - yi), w = quintica(z - zi);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d, s);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export function fbm3(x, y, z, oct = 3, s = 0) {
  let suma = 0, amp = 1, tot = 0, f = 1;
  for (let i = 0; i < oct; i++) { suma += amp * ruido3(x * f, y * f, z * f, s + i * 97); tot += amp; amp *= 0.5; f *= 2; }
  return suma / tot;
}
// Celdas de Worley periódicas: { f1, f2, id } con la distancia en celdas.
function worleyP(x, y, per, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % per) + per) % per, wy = ((cy % per) + per) % per;
    const px = cx + hash3(wx, wy, 1, s), py = cy + hash3(wx, wy, 2, s);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = hash3(wx, wy, 3, s); } else if (d < f2) f2 = d;
  }
  return { f1, f2, id };
}
// Generador de números de la textura (mismo algoritmo que rng del núcleo).
function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Lienzo de trabajo: altura, color, rugosidad y oclusión en Float32 ─────
function lienzo(N) {
  return { N, alt: new Float32Array(N * N), r: new Float32Array(N * N), g: new Float32Array(N * N), b: new Float32Array(N * N),
    rug: new Float32Array(N * N).fill(0.9), ao: new Float32Array(N * N).fill(1), metal: new Float32Array(N * N) };
}
// Componentes sRGB 0..1 tal cual (THREE.Color pasaría a lineal y el lienzo quedaría oscuro).
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
function pinta(L, i, c, k = 1) { L.r[i] = lerp(L.r[i], c[0], k); L.g[i] = lerp(L.g[i], c[1], k); L.b[i] = lerp(L.b[i], c[2], k); }
// Recorre todos los píxeles con coordenadas u, v en 0..1.
function cada(L, fn) { const N = L.N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) fn(y * N + x, x / N, y / N, x, y); }
// Trazo con repetición en los bordes (para hojas de pasto, vetas).
function trazo(L, x0, y0, dx, dy, largo, ancho, fn) {
  const N = L.N, pasos = Math.max(2, Math.ceil(largo));
  for (let k = 0; k <= pasos; k++) {
    const u = k / pasos, cx = x0 + dx * largo * u, cy = y0 + dy * largo * u, w = ancho * (1 - 0.7 * u);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const px = Math.round(cx + ox * w * 0.6), py = Math.round(cy + oy * w * 0.6);
      const i = (((py % N) + N) % N) * N + (((px % N) + N) % N);
      fn(i, u);
    }
  }
}
function desenfocar(src, N, r) {
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N), n = 2 * r + 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += src[y * N + (((x + k) % N) + N) % N];
    tmp[y * N + x] = s / n;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += tmp[((((y + k) % N) + N) % N) * N + x];
    out[y * N + x] = s / n;
  }
  return out;
}

// Convierte el lienzo en texturas: color (sRGB), normal (desde la altura) y ORM.
function texturas(L, relieve, cavidad = 0.6) {
  const N = L.N, A = L.alt;
  const lisa = desenfocar(A, N, Math.max(2, Math.round(N / 96)));
  const canvas = (pintar) => {
    const c = document.createElement("canvas");
    c.width = c.height = N;
    const x = c.getContext("2d"), img = x.createImageData(N, N);
    pintar(img.data);
    x.putImageData(img, 0, 0);
    return c;
  };
  let sr = 0, sg = 0, sb = 0;
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const cColor = canvas((d) => {
    for (let i = 0; i < N * N; i++) {
      const o = Math.max(0, lisa[i] - A[i]) * cavidad;
      const k = 1 - Math.min(0.5, o);
      d[i * 4] = lim(L.r[i] * k) * 255; d[i * 4 + 1] = lim(L.g[i] * k) * 255; d[i * 4 + 2] = lim(L.b[i] * k) * 255; d[i * 4 + 3] = 255;
      sr += lin(lim(L.r[i] * k)); sg += lin(lim(L.g[i] * k)); sb += lin(lim(L.b[i] * k));
    }
  });
  const cNormal = canvas((d) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const hx = (A[y * N + ((x + 1) % N)] - A[y * N + ((x - 1 + N) % N)]) * 0.5;
      const hy = (A[((y + 1) % N) * N + x] - A[((y - 1 + N) % N) * N + x]) * 0.5;
      let nx = -hx * relieve * N, ny = hy * relieve * N, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      d[i * 4] = (nx * 0.5 + 0.5) * 255; d[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; d[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255;
    }
  });
  const cOrm = canvas((d) => {
    for (let i = 0; i < N * N; i++) {
      const o = lim(L.ao[i] - Math.max(0, lisa[i] - A[i]) * cavidad * 2.2, 0.25, 1);
      d[i * 4] = o * 255; d[i * 4 + 1] = lim(L.rug[i], 0.02, 1) * 255; d[i * 4 + 2] = lim(L.metal[i]) * 255; d[i * 4 + 3] = 255;
    }
  });
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso;
    return t;
  };
  const n = N * N;
  return { map: tex(cColor, true), normalMap: tex(cNormal, false), ormMap: tex(cOrm, false), media: new THREE.Color(sr / n, sg / n, sb / n) };
}

// ── Recetas: cada una llena el lienzo (color sRGB, altura, rugosidad, oclusión) ──
const RECETAS = {
  asfalto(L) {
    const s = 11, gris = hex("#4e5156"), oscuro = hex("#38393d"), claro = hex("#8f9194"), polvo = hex("#6a665e");
    const R = azar(s);
    cada(L, (i, u, v) => {
      const grano = ruido2P(u * 180, v * 180, 180, 180, s) * 0.6 + ruido2P(u * 90, v * 90, 90, 90, s + 3) * 0.4;
      const parche = fbm2P(u * 4, v * 4, 4, 4, s + 7);
      const uso = paso(0.45, 0.75, fbm2P(u * 3, v * 3, 3, 3, s + 9));
      pinta(L, i, gris, 1);
      pinta(L, i, oscuro, 0.55 * uso);
      pinta(L, i, polvo, 0.25 * paso(0.55, 0.8, parche));
      // piedritas del agregado: claras y oscuras
      if (grano > 0.78) pinta(L, i, claro, paso(0.78, 0.9, grano) * 0.75);
      if (grano < 0.22) pinta(L, i, oscuro, 0.6);
      L.alt[i] = grano * 0.004 + parche * 0.002;
      L.rug[i] = 0.9 - 0.22 * uso + 0.05 * (grano - 0.5);
      // grietas: líneas del ruido «ridged», sólo donde una máscara lo permite
      const rid = 1 - Math.abs(2 * fbm2P(u * 5, v * 5, 5, 4, s + 21) - 1);
      const mascara = paso(0.62, 0.75, fbm2P(u * 2, v * 2, 2, 3, s + 33));
      const grieta = paso(0.955, 0.985, rid) * mascara;
      if (grieta > 0) { pinta(L, i, hex("#17181a"), grieta * 0.9); L.alt[i] -= 0.012 * grieta; L.ao[i] = 1 - 0.5 * grieta; L.rug[i] = Math.max(L.rug[i], 0.95); }
    });
    for (let k = 0; k < 40; k++) { // manchas de aceite o parches más oscuros
      const cx = R() * L.N, cy = R() * L.N, r = 6 + R() * 18;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y) / r;
        if (d > 1) continue;
        const i = ((((cy + y) | 0) % L.N + L.N) % L.N) * L.N + ((((cx + x) | 0) % L.N + L.N) % L.N);
        pinta(L, i, oscuro, 0.25 * (1 - d)); L.rug[i] -= 0.15 * (1 - d);
      }
    }
    return { relieve: 1.4, rug: 1 };
  },
  // Pasto visto de 3 a 40 m: matas y manchas de tono con hojas finas de verdes cercanos. Las hojas sueltas
  // de alto contraste se leían como estática a media distancia; aquí el contraste vive en las matas (10–40 cm).
  pasto(L) {
    const s = 23, base = hex("#4e6a36"), oscuro = hex("#33492a"), seco = hex("#7f7d50"), claro = hex("#647f42"), suelo = hex("#5b4f3a");
    cada(L, (i, u, v) => {
      const m = fbm2P(u * 3, v * 3, 3, 3, s + 5), c = fbm2P(u * 11, v * 11, 11, 3, s), f = ruido2P(u * 140, v * 140, 140, 140, s + 9);
      pinta(L, i, base, 1);
      pinta(L, i, seco, 0.38 * paso(0.5, 0.78, m));
      pinta(L, i, oscuro, 0.42 * paso(0.52, 0.28, c));
      pinta(L, i, claro, 0.28 * paso(0.58, 0.82, c));
      pinta(L, i, suelo, 0.4 * paso(0.8, 0.9, 1 - c) * paso(0.45, 0.25, m));   // claros de tierra entre matas
      pinta(L, i, f > 0.5 ? claro : oscuro, 0.07);
      L.alt[i] = c * 0.022 + f * 0.002; L.rug[i] = 0.9; L.ao[i] = 0.72 + 0.28 * c;
    });
    // hojas: trazos cortos y finos, más densos y más claros donde hay mata
    const R = azar(s + 1), N = L.N, tonos = [hex("#587a3a"), hex("#4a6631"), hex("#678441"), hex("#77794a"), hex("#3f592c"), hex("#6d8a48")];
    for (let k = 0; k < N * N * 0.032; k++) {
      const x0 = R() * N, y0 = R() * N, a = -Math.PI / 2 + (R() - 0.5) * 1.5, largo = N * (0.008 + R() * 0.017), c = tonos[(R() * tonos.length) | 0];
      trazo(L, x0, y0, Math.cos(a), Math.sin(a), largo, 1.0, (i, uu) => {
        pinta(L, i, c, 0.4 + 0.3 * uu);
        const z = 0.018 + 0.012 * uu;
        if (z > L.alt[i]) L.alt[i] = z;
      });
    }
    return { relieve: 0.32, cavidad: 0.6 };
  },
  // Arena de playa: ondas suaves que aparecen y se borran; se leen por la luz (relieve), casi nada por el color.
  arena(L) {
    const s = 37, base = hex("#d3c09a"), claro = hex("#e3d6b8"), oscuro = hex("#b5a07a");
    cada(L, (i, u, v) => {
      const w = fbm2P(u * 4, v * 4, 4, 3, s) * 1.6, masc = paso(0.35, 0.7, fbm2P(u * 3, v * 3, 3, 3, s + 6));
      const onda = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 16 + u * 2 + w));
      const g = ruido2P(u * 256, v * 256, 256, 256, s + 2), n = fbm2P(u * 8, v * 8, 8, 4, s + 4);
      pinta(L, i, base, 1); pinta(L, i, claro, 0.3 * paso(0.5, 0.8, n)); pinta(L, i, oscuro, 0.22 * paso(0.5, 0.2, n));
      pinta(L, i, oscuro, 0.07 * (1 - onda) * masc);
      if (g > 0.9) pinta(L, i, oscuro, 0.35); if (g < 0.06) pinta(L, i, hex("#f4ecd8"), 0.45);
      L.alt[i] = onda * 0.007 * masc + n * 0.01 + g * 0.0015; L.rug[i] = 0.95 - 0.05 * g;
    });
    return { relieve: 0.55, cavidad: 0.3 };
  },
  // Arena de desierto: lisa (sin ondas), grano fino y manchas de tono que da el viento.
  duna(L) {
    const s = 39, base = hex("#cfae7c"), claro = hex("#dcc196"), oscuro = hex("#b8935f");
    cada(L, (i, u, v) => {
      const n = fbm2P(u * 5, v * 5, 5, 4, s), m = fbm2P(u * 2, v * 2, 2, 3, s + 3), g = ruido2P(u * 256, v * 256, 256, 256, s + 2);
      pinta(L, i, base, 1); pinta(L, i, claro, 0.35 * paso(0.5, 0.8, n)); pinta(L, i, oscuro, 0.25 * paso(0.55, 0.25, m));
      if (g > 0.92) pinta(L, i, oscuro, 0.3); if (g < 0.05) pinta(L, i, hex("#efe2c4"), 0.4);
      L.alt[i] = n * 0.008 + g * 0.0012; L.rug[i] = 0.96 - 0.04 * g;
    });
    return { relieve: 0.45, cavidad: 0.2 };
  },
  // Tierra de sendero: suelo con piedritas de dos tamaños (cada una con su tono y su sombra de contacto),
  // terrones suaves y manchas de humedad. Sin grietas ni vetas: nada que se lea como madera.
  tierra(L) {
    const s = 41, base = hex("#7a6248"), oscuro = hex("#574533"), claro = hex("#98805f"), humus = hex("#4c3d2c");
    const piedras = [hex("#9a948a"), hex("#877d70"), hex("#b0a898"), hex("#6f665c"), hex("#a08c74")];
    cada(L, (i, u, v) => {
      const n = fbm2P(u * 6, v * 6, 6, 5, s), m = fbm2P(u * 2, v * 2, 2, 3, s + 3), g = ruido2P(u * 200, v * 200, 200, 200, s + 2);
      pinta(L, i, base, 1); pinta(L, i, oscuro, 0.42 * paso(0.55, 0.3, n)); pinta(L, i, claro, 0.32 * paso(0.55, 0.8, n));
      pinta(L, i, humus, 0.28 * paso(0.55, 0.75, m));
      pinta(L, i, g > 0.5 ? claro : oscuro, 0.22 * Math.abs(g - 0.5));
      L.alt[i] = n * 0.012 + g * 0.002; L.rug[i] = 0.95;
      const du = (fbm2P(u * 9, v * 9, 9, 2, s + 13) - 0.5) * 0.02;
      // gravilla: motas finas claras y oscuras
      if (g > 0.82) pinta(L, i, piedras[(g * 50 | 0) % piedras.length], 0.45 * paso(0.82, 0.9, g));
      for (const [esc, r0, sem, alto, umbral] of [[14, 0.2, 7, 0.016, 0.8], [34, 0.24, 11, 0.01, 0.62]]) {
        const w = worleyP((u + du) * esc, (v - du) * esc, esc, s + sem);
        if (w.id < umbral) continue;
        const r = r0 * (0.5 + (w.id - umbral) / (1 - umbral));
        if (w.f1 < r) {
          const k = 1 - w.f1 / r, enterrada = paso(0.3, 0.9, hash3(sem, (w.id * 1e4) | 0, 5, s));
          pinta(L, i, piedras[((w.id * 97) | 0) % piedras.length], paso(0, 0.35, k) * (0.55 + 0.35 * enterrada));
          L.alt[i] = Math.max(L.alt[i], 0.01 + alto * Math.sqrt(k) * (0.4 + 0.6 * enterrada)); L.rug[i] = 0.75;
        } else if (w.f1 < r * 1.2) { const k = 1 - (w.f1 - r) / (0.2 * r); pinta(L, i, humus, 0.15 * k); }
      }
    });
    return { relieve: 0.9, cavidad: 0.5 };
  },
  nieve(L) {
    const s = 53, base = hex("#f2f6fa"), sombra = hex("#c9d6e6");
    cada(L, (i, u, v) => {
      const n = fbm2P(u * 4, v * 4, 4, 5, s), g = ruido2P(u * 300, v * 300, 300, 300, s + 3);
      pinta(L, i, base, 1); pinta(L, i, sombra, 0.6 * paso(0.55, 0.25, n));
      L.alt[i] = n * 0.03 + g * 0.0015;
      L.rug[i] = g > 0.93 ? 0.25 : 0.75; // destellos de cristales
    });
    return { relieve: 0.6, cavidad: 0.3 };
  },
  agua(L) {
    const s = 61;
    cada(L, (i, u, v) => {
      let h = 0;
      // olas periódicas de varias direcciones + ruido: siempre repetibles
      [[3, 1, 0.5], [1, 4, 0.35], [5, -2, 0.2], [-2, 7, 0.12]].forEach(([a, b, amp], k) => { h += amp * Math.sin(2 * Math.PI * (a * u + b * v) + k * 1.7 + 3 * fbm2P(u * 2, v * 2, 2, 2, s + k)); });
      h += 0.25 * fbm2P(u * 8, v * 8, 8, 3, s + 9);
      L.alt[i] = h * 0.006;
      pinta(L, i, hex("#ffffff"), 1);
      L.rug[i] = 0.06;
    });
    return { relieve: 1.6, cavidad: 0 };
  },
  piedra(L) {
    const s = 71, base = hex("#9d9a93"), oscuro = hex("#6b6862"), claro = hex("#c4bfb5"), musgo = hex("#66744a");
    cada(L, (i, u, v) => {
      const w = worleyP(u * 6 + fbm2P(u * 4, v * 4, 4, 3, s) * 0.8, v * 6, 6, s + 1);
      const n = fbm2P(u * 10, v * 10, 10, 5, s + 2), vena = 1 - Math.abs(2 * fbm2P(u * 3, v * 3, 3, 4, s + 5) - 1);
      pinta(L, i, base, 1); pinta(L, i, oscuro, 0.5 * paso(0.55, 0.25, n)); pinta(L, i, claro, 0.4 * paso(0.6, 0.85, n) * w.id);
      pinta(L, i, claro, 0.5 * paso(0.93, 0.99, vena));
      const borde = paso(0.08, 0.0, w.f2 - w.f1);
      pinta(L, i, hex("#45423d"), 0.45 * borde);
      pinta(L, i, musgo, 0.35 * paso(0.62, 0.8, fbm2P(u * 3, v * 3, 3, 3, s + 8)) * (1 - borde));
      L.alt[i] = 0.05 * (1 - borde) + n * 0.03 + 0.02 * Math.min(1, w.f1);
      L.rug[i] = 0.75 + 0.15 * n;
    });
    return { relieve: 1.3, cavidad: 0.9 };
  },
  madera(L) {
    const s = 83, N = L.N, tablas = 4;
    const tonos = [hex("#a8764a"), hex("#956640"), hex("#b5845a"), hex("#8a5d38")];
    cada(L, (i, u, v) => {
      const k = Math.floor(v * tablas), vt = v * tablas - k, desf = hash3(k, 0, 0, s);
      const ut = (u + desf) % 1;
      const veta = fbm2P(ut * 3, vt * 1.2 + k * 3.1, 3, 4, s + k) * 6 + vt * 2.5;
      const anillo = 0.5 + 0.5 * Math.sin(2 * Math.PI * veta * 3);
      const fibra = ruido2P(ut * 260, vt * 12 + k * 40, 260, 40 * tablas, s + 9);
      const c = tonos[k % tonos.length];
      pinta(L, i, c, 1);
      pinta(L, i, hex("#6e4a2c"), 0.28 * Math.pow(anillo, 3) + 0.1 * fibra);
      pinta(L, i, hex("#c49565"), 0.15 * (1 - anillo));
      const junta = paso(0.025, 0.0, Math.min(vt, 1 - vt));
      // junta a lo largo: cada tabla tiene un corte en una x distinta
      const corte = paso(0.243, 0.249, Math.abs(((u - desf * 0.7) % 0.5 + 0.5) % 0.5 - 0.25));
      const j = Math.max(junta, corte);
      pinta(L, i, hex("#2c1d10"), 0.85 * j);
      L.alt[i] = 0.02 * (1 - j) + 0.002 * anillo + 0.001 * fibra;
      L.rug[i] = 0.62 + 0.15 * fibra + 0.2 * j;
    });
    return { relieve: 1.2, cavidad: 0.4 };
  },
  adoquin(L) {
    const s = 97, filas = 6, cols = 4;
    const tonos = [hex("#8f8579"), hex("#9d9488"), hex("#7d746a"), hex("#a39a8c"), hex("#8a8274")];
    cada(L, (i, u, v) => {
      const f = Math.floor(v * filas), vy = v * filas - f;
      const desf = f % 2 ? 0.5 / cols : 0;
      const uu = ((u + desf) % 1) * cols, c = Math.floor(uu), ux = uu - c;
      const id = hash3(c, f, 0, s);
      // distancia redondeada al borde de cada adoquín
      const dx = Math.min(ux, 1 - ux) * (1 / cols) * filas, dy = Math.min(vy, 1 - vy);
      const d = Math.min(dx, dy);
      const tapa = paso(0.03, 0.16, d);
      const n = fbm2P(u * 16, v * 16, 16, 4, s + 3);
      pinta(L, i, tonos[(id * tonos.length) | 0], 1);
      pinta(L, i, hex("#5d564e"), 0.3 * paso(0.6, 0.3, n));
      pinta(L, i, hex("#4a453f"), 1 - tapa);
      L.alt[i] = 0.05 * tapa * (0.9 + 0.1 * id) + 0.006 * n;
      L.rug[i] = 0.7 + 0.2 * n + 0.1 * (1 - tapa);
      L.ao[i] = 0.55 + 0.45 * tapa;
    });
    return { relieve: 1.5, cavidad: 0.5 };
  },
  concreto(L) {
    const s = 101, base = hex("#b7b4ac"), oscuro = hex("#8f8c85"), claro = hex("#cfccc4");
    cada(L, (i, u, v) => {
      const n = fbm2P(u * 6, v * 6, 6, 5, s), g = ruido2P(u * 220, v * 220, 220, 220, s + 1), poro = ruido2P(u * 128, v * 128, 128, 128, s + 2);
      pinta(L, i, base, 1); pinta(L, i, oscuro, 0.4 * paso(0.55, 0.3, n)); pinta(L, i, claro, 0.3 * paso(0.6, 0.8, n));
      pinta(L, i, g > 0.5 ? claro : oscuro, 0.12);
      L.alt[i] = n * 0.006 + g * 0.002; L.rug[i] = 0.88 + 0.08 * g;
      if (poro > 0.9) { pinta(L, i, hex("#6d6a64"), 0.7 * paso(0.9, 0.97, poro)); L.alt[i] -= 0.004; }
    });
    return { relieve: 1.0 };
  },
  cancha(L) {
    const s = 113, claro = hex("#4f9a3f"), oscuro = hex("#3b7e30");
    cada(L, (i, u, v) => {
      const franja = Math.floor(u * 2) % 2 === 0 ? 1 : 0; // franjas del corte de césped
      const n = fbm2P(u * 8, v * 8, 8, 4, s);
      pinta(L, i, franja ? claro : oscuro, 1);
      pinta(L, i, hex("#2f6326"), 0.25 * paso(0.55, 0.3, n));
      L.alt[i] = n * 0.004; L.rug[i] = franja ? 0.8 : 0.9; L.ao[i] = 0.8 + 0.2 * n;
    });
    const R = azar(s + 1), N = L.N;
    for (let k = 0; k < N * N * 0.05; k++) {
      const x0 = R() * N, y0 = R() * N, a = -Math.PI / 2 + (R() - 0.5) * 0.9, largo = N * (0.006 + R() * 0.012);
      const franja = Math.floor((x0 / N) * 2) % 2 === 0;
      const c = franja ? (R() > 0.5 ? hex("#5aa846") : hex("#4a923b")) : (R() > 0.5 ? hex("#43862f") : hex("#356f28"));
      trazo(L, x0, y0, Math.cos(a), Math.sin(a), largo, 1.2, (i, u) => { pinta(L, i, c, 0.7); L.alt[i] = Math.max(L.alt[i], 0.006 + 0.006 * u); });
    }
    return { relieve: 0.8, cavidad: 0.8 };
  },
  vereda(L) {
    const s = 127, losas = 2, tonos = [hex("#c8c4bb"), hex("#bdb9b0"), hex("#cfcbc2"), hex("#b8b4aa")];
    cada(L, (i, u, v) => {
      const cx = Math.floor(u * losas), cy = Math.floor(v * losas), lx = u * losas - cx, ly = v * losas - cy;
      const id = hash3(cx, cy, 0, s), d = Math.min(lx, 1 - lx, ly, 1 - ly);
      const junta = paso(0.012, 0.0, d);
      const n = fbm2P(u * 8, v * 8, 8, 5, s + 1), g = ruido2P(u * 240, v * 240, 240, 240, s + 2);
      pinta(L, i, tonos[(id * tonos.length) | 0], 1);
      pinta(L, i, hex("#9d9990"), 0.35 * paso(0.55, 0.3, n)); pinta(L, i, g > 0.5 ? hex("#d9d5cc") : hex("#a9a59c"), 0.1);
      pinta(L, i, hex("#6f6b64"), 0.8 * junta);
      // bruñado del borde de cada paño
      const bruna = paso(0.05, 0.03, d) * (1 - junta);
      pinta(L, i, hex("#d6d2c9"), 0.3 * bruna);
      L.alt[i] = 0.01 * (1 - junta) + 0.004 * n + 0.001 * g;
      L.rug[i] = 0.85 + 0.08 * g - 0.15 * bruna;
      L.ao[i] = 1 - 0.4 * junta;
    });
    return { relieve: 1.1 };
  },
};
export const TIPOS = Object.keys(RECETAS);

// ── Caché: cada tipo se pinta una sola vez por página ─────────────────────
const CACHE = {};
const RES = { agua: 512, pasto: 512, cancha: 512 };
function generar(tipo) {
  if (CACHE[tipo]) return CACHE[tipo];
  const L = lienzo(RES[tipo] || 512);
  const o = RECETAS[tipo](L) || {};
  const t = texturas(L, (o.relieve || 1) * 6, o.cavidad ?? 0.6);
  CACHE[tipo] = t;
  return t;
}
function copia(t, rx, ry) {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

/**
 * material(tipo, opciones)
 *   repeat: número o [x, y] de repeticiones de la textura (por defecto 1)
 *   escala: multiplica el tamaño del dibujo (2 = el doble de grande, la mitad de repeticiones)
 *   color:  tinte (hex o THREE.Color); el promedio del mapa queda en ese color
 *   relieve: fuerza del mapa normal (1 por defecto)
 * Devuelve un MeshStandardMaterial (MeshPhysicalMaterial para el agua).
 * Las mallas no necesitan uv1: el aoMap usa el canal uv.
 */
export function material(tipo, opciones = {}) {
  const clave = RECETAS[tipo] ? tipo : "concreto";
  const t = generar(clave);
  const rep = Array.isArray(opciones.repeat) ? opciones.repeat : [opciones.repeat ?? 1, opciones.repeat ?? 1];
  const e = opciones.escala || 1, rx = rep[0] / e, ry = rep[1] / e;
  const relieve = opciones.relieve ?? 1;
  const tinte = new THREE.Color(1, 1, 1);
  if (opciones.color != null) {
    const c = opciones.color.isColor ? opciones.color : new THREE.Color(opciones.color);
    tinte.setRGB(lim(c.r / Math.max(0.02, t.media.r), 0, 4), lim(c.g / Math.max(0.02, t.media.g), 0, 4), lim(c.b / Math.max(0.02, t.media.b), 0, 4));
  }
  if (clave === "agua") {
    const c = opciones.color != null ? (opciones.color.isColor ? opciones.color : new THREE.Color(opciones.color)) : new THREE.Color("#1d5878");
    const m = new THREE.MeshPhysicalMaterial({
      color: c, roughness: 0.07, metalness: 0, ior: 1.333, reflectivity: 0.5, transparent: true, opacity: 0.9,
      clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1,
      normalMap: copia(t.normalMap, rx, ry), normalScale: new THREE.Vector2(0.55 * relieve, 0.55 * relieve),
      clearcoatNormalMap: copia(t.normalMap, rx * 1.7, ry * 1.7), clearcoatNormalScale: new THREE.Vector2(0.35 * relieve, 0.35 * relieve),
    });
    m.userData.agua = true;
    return m;
  }
  const m = new THREE.MeshStandardMaterial({
    color: tinte, map: copia(t.map, rx, ry), normalMap: copia(t.normalMap, rx, ry), normalScale: new THREE.Vector2(relieve, relieve),
    roughnessMap: copia(t.ormMap, rx, ry), roughness: 1, aoMap: null, metalness: 0,
  });
  // El ORM sirve de aoMap (canal R) con la misma copia que la rugosidad (canal G).
  m.aoMap = m.roughnessMap;
  m.aoMapIntensity = 0.8;
  m.userData.tipo = clave;
  if (opciones.macro) conMacro(m, clave, opciones.macro === true ? {} : opciones.macro);
  return m;
}

// ── Variación grande (macro) para suelos que se ven hasta 40 m ────────────
// Una textura de ruido de 256² (dos escalas) que el shader lee a 1/7 y a 1/19 de la frecuencia del mapa de color:
// manchas de pasto más seco o más verde, tierra más húmeda… Se mueve con el mapa (usa sus mismas uv, con el
// desplazamiento con que el suelo corre), así que el mundo que pasa la lleva consigo. Sin ella, la baldosa de
// 3–4 m se repite y a media distancia el suelo es un papel tapiz.
let _macro = null;
function texMacro() {
  if (_macro) return _macro;
  const N = 256, c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d"), img = x.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, k = (j * N + i) * 4;
    img.data[k] = fbm2P(u * 4, v * 4, 4, 4, 211) * 255;
    img.data[k + 1] = fbm2P(u * 13, v * 13, 13, 3, 223) * 255;
    img.data[k + 2] = 0; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  _macro = new THREE.CanvasTexture(c);
  _macro.wrapS = _macro.wrapT = THREE.RepeatWrapping;
  _macro.colorSpace = THREE.NoColorSpace;
  return _macro;
}
// Multiplicadores (lineales) de cada tipo: a = mancha clara/seca, b = mancha oscura/húmeda.
const MACRO = {
  pasto: { a: [1.16, 1.08, 0.8], b: [0.78, 0.9, 0.78], fuerza: 0.85 },
  tierra: { a: [1.1, 1.05, 0.98], b: [0.82, 0.8, 0.8], fuerza: 0.6 },
  arena: { a: [1.05, 1.04, 1.0], b: [0.92, 0.9, 0.88], fuerza: 0.6 },
  duna: { a: [1.06, 1.03, 0.97], b: [0.9, 0.86, 0.84], fuerza: 0.7 },
  nieve: { a: [1.02, 1.02, 1.02], b: [0.9, 0.93, 0.98], fuerza: 0.6 },
};
function conMacro(m, tipo, o) {
  const d = MACRO[tipo] || MACRO.tierra;
  const U = { tMacro: { value: texMacro() }, macroEsc: { value: 1 / (o.escala || 7) }, macroA: { value: new THREE.Vector3(...(o.a || d.a)) },
    macroB: { value: new THREE.Vector3(...(o.b || d.b)) }, macroF: { value: o.fuerza ?? d.fuerza } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D tMacro; uniform float macroEsc; uniform vec3 macroA; uniform vec3 macroB; uniform float macroF;")
      .replace("#include <map_fragment>", `#include <map_fragment>
#ifdef USE_MAP
	{
		vec2 mA = texture2D( tMacro, vMapUv * macroEsc ).rg, mB = texture2D( tMacro, vMapUv * macroEsc * 0.37 + vec2( 0.31, 0.57 ) ).rg;
		float k = smoothstep( 0.32, 0.68, mA.r * 0.6 + mB.r * 0.4 );
		diffuseColor.rgb *= mix( vec3( 1.0 ), mix( macroB, macroA, k ) * ( 0.9 + 0.2 * mA.g ), macroF );
	}
#endif`);
  };
  m.customProgramCacheKey = () => "suelo-macro";
}

// Mapa de normales del agua real (agua-3d.js): olas de varias direcciones, repetible, con mipmaps.
// Guarda la pendiente en R y G (0,5 = plano). Se pinta una vez por página.
let _normalAgua = null;
export function normalAgua(aniso = 1) {
  if (_normalAgua) return _normalAgua;
  const N = 256, alt = new Float32Array(N * N), s = 71;
  // altura periódica: trenes de olas torcidos por ruido + rizos
  const ONDAS = [[2, 1, 0.5], [1, 3, 0.32], [4, -2, 0.2], [-3, 5, 0.13], [7, 3, 0.07], [-5, -8, 0.05]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    let h = 0;
    ONDAS.forEach(([a, b, amp], k) => { h += amp * Math.sin(2 * Math.PI * (a * u + b * v) + k * 1.7 + 2.6 * fbm2P(u * 2, v * 2, 2, 2, s + k)); });
    h += 0.35 * fbm2P(u * 6, v * 6, 6, 3, s + 9) + 0.12 * fbm2P(u * 16, v * 16, 16, 2, s + 11);
    alt[y * N + x] = h;
  }
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const cx = c.getContext("2d"), img = cx.createImageData(N, N), d = img.data, K = N / 44;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    const hx = (alt[y * N + ((x + 1) % N)] - alt[y * N + ((x - 1 + N) % N)]) * 0.5 * K;
    const hy = (alt[((y + 1) % N) * N + x] - alt[((y - 1 + N) % N) * N + x]) * 0.5 * K;
    d[i] = lim(0.5 - hx * 0.5) * 255; d[i + 1] = lim(0.5 - hy * 0.5) * 255; d[i + 2] = 255; d[i + 3] = 255;
  }
  cx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
  return (_normalAgua = t);
}

// Las olas se mueven solas con t: dos capas en direcciones distintas (normal y barniz).
export function animarAgua(m, t) {
  if (!m) return;
  if (m.normalMap) m.normalMap.offset.set(t * 0.021, t * 0.013);
  if (m.clearcoatNormalMap) m.clearcoatNormalMap.offset.set(-t * 0.017, t * 0.024);
}
