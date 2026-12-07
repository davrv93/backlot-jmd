// node --test backlot/local/capas_js/capas.test.mjs — el relleno Telea y la dilatación en JavaScript.
import test from 'node:test';
import assert from 'node:assert/strict';
import { telea, dilatar, medir } from './capas.mjs';

test('dilatar agranda un punto a un cuadrado de 2r+1', () => {
  const w = 9, h = 9, m = new Uint8Array(w * h); m[4 * w + 4] = 1;
  const d = dilatar(m, w, h, 2);
  assert.equal(d.reduce((a, b) => a + b, 0), 25);
  assert.equal(d[2 * w + 2], 1); assert.equal(d[1 * w + 1], 0);
});

test('telea rellena un hueco con el color de alrededor', () => {
  const w = 40, h = 40, rgb = new Float32Array(w * h * 3), m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; rgb.set(x < 20 ? [200, 40, 40] : [40, 40, 200], i * 3);
    if (x > 12 && x < 28 && y > 12 && y < 28) { m[i] = 1; rgb.set([0, 255, 0], i * 3); }
  }
  const o = telea(rgb, w, h, m, 6);
  const px = (x, y) => Array.from(o.slice((y * w + x) * 3, (y * w + x) * 3 + 3));
  assert.ok(px(14, 20)[0] > 150 && px(14, 20)[1] < 80, 'izquierda roja');
  assert.ok(px(26, 20)[2] > 150 && px(26, 20)[1] < 80, 'derecha azul');
});

test('medir da caja, base y tapa del producto', () => {
  const w = 20, h = 30, a = new Float32Array(w * h);
  for (let y = 5; y < 25; y++) for (let x = 8; x < 12; x++) a[y * w + x] = 1;
  const r = medir(a, w, h);
  assert.deepEqual(r.caja, [8, 5, 4, 20]);
  assert.equal(r.base[1], 24);
});
