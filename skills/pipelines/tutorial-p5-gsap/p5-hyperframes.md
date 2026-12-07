# p5.js dentro de HyperFrames — el patrón determinista

Lee esto antes de escribir o tocar un boceto. Resume el contrato de render de
HyperFrames (`~/.claude/skills/hyperframes-core/references/determinism-rules.md`,
`hyperframes-animation/adapters/gsap.md` y `three.md`) aplicado a p5.

## Por qué hace falta un patrón

HyperFrames no «reproduce» el video: abre la página en Chrome y **busca** (seek) cada
cuadro por separado, a menudo **en desorden y en varios procesos a la vez** (workers).
Un cuadro tiene que salir idéntico venga de donde venga. Por eso un sketch normal de p5
(`draw()` en bucle a 60 fps, `frameCount`, `millis()`, `random()` sin semilla) se rompe:
cada worker vería otra cosa y el video saltaría.

## El patrón (ya implementado en `assets/js/tutorial-runtime.js`)

1. **p5 en modo instancia** (`new p5(p => { … })`): nada de funciones globales de p5.
2. **`p.noLoop()`** en `setup`: p5 nunca dibuja por su cuenta.
3. **Un solo reloj: el timeline de GSAP** pausado y registrado en
   `window.__timelines["main"]`. HyperFrames solo mueve ese timeline.
4. **El redibujado lo dispara el timeline.** Un tween ancla anima una propiedad con
   *setter* desde 0 hasta la duración total, con `ease: "none"`:

   ```js
   const reloj = { _t: 0 };
   Object.defineProperty(reloj, "t", {
     get() { return this._t; },
     set(v) { this._t = v; estado.t = v; dibujar(); }   // redibuja en cada búsqueda
   });
   tl.fromTo(reloj, { t: 0 }, { t: D, duration: D, ease: "none" }, 0);
   ```

   Se usa un *setter* y no `onUpdate` porque HyperFrames busca con
   `suppressEvents: true`, y eso **silencia `onUpdate`**; el render de un tween, en cambio,
   siempre escribe la propiedad.
5. **`dibujar()` es una función pura del tiempo**: limpia el lienzo (`p.clear()`), busca la
   escena activa, calcula `t` local y llama a su boceto. No guarda estado entre cuadros.
6. **Azar con semilla.** Antes de cada boceto el runtime hace `p.randomSeed(semilla)` y
   `p.noiseSeed(semilla)` (semilla fija por escena). Así `p.random()` y `p.noise()` dan lo
   mismo en cada cuadro. Para listas estables usa `c.u.rng(n)` (mulberry32).
7. **Espera de arranque.** p5 crea el lienzo en el evento `load`; el runtime registra
   `window.__hf.buildReady["tutorial-p5"]` y lo resuelve cuando el lienzo existe y las
   fuentes cargaron, para que HyperFrames no capture cuadros en blanco.
8. **Bibliotecas copiadas, sin CDN.** `assets/lib/gsap.min.js` (3.15.0, la misma copia que
   HyperFrames 0.9.27 sirve internamente) y `assets/lib/p5.min.js` (1.11.3). El preflight
   falla si el `index.html` carga algo por `http(s)://`.

## Cómo escribir un boceto

```js
TUTORIAL.boceto("mcp", function (p, t, c) {
  var u = c.u, P = c.paleta;            // ayudas puras y colores de la marca
  // t: segundos locales de la escena (0 .. c.dur). c.k = t / c.dur
  // origen (0,0) = esquina sup. izq. del panel; dibuja dentro de c.w x c.h
  var k = u.sal(u.tramo(t, 0.5, 1.0));  // 0→1 entre 0,5 s y 1,0 s, con salida suave
  p.stroke(P.marino); p.strokeWeight(10);
  u.trazo(p, [[60, 330], [380, 330]], k); // cable que se dibuja
  var s = (t * 0.7) % 1;                  // ciclo: también es función de t
  p.noStroke(); p.fill(P.acento); p.circle(u.mezcla(60, 380, s), 330, 14);
});
```

Ayudas en `c.u`: `tramo(t,a,b)`, `sal(k)`, `entra(k)`, `rebote(k)`, `mezcla(a,b,k)`,
`cl(x)`, `rng(semilla)`, `trazo(p, puntos, k)`, `texto(p, cadena, x, y, {tam, negrita, titular, color, alinear})`.
Paleta en `c.paleta`: `fondo, panel, tinta, tinta_suave, acento, acento_oscuro, marino, azul, oro, verde, linea`.

Truco de diseño: escribe el boceto en un espacio fijo de 910×660 y escálalo con una
función `encuadre(p, c)` (ver el demo): así sirve igual en horizontal y en vertical.

## Prohibido (el preflight lo detecta y bloquea el render)

| No uses | Usa |
|---|---|
| `Math.random()` | `p.random()` (sembrado) o `c.u.rng(semilla)` |
| `millis()`, `frameCount`, `deltaTime`, `Date`, `performance.now()` | `t` |
| `requestAnimationFrame`, `setTimeout`, `setInterval`, `p.loop()` | nada: el timeline redibuja |
| `fetch`, `loadImage`, `loadJSON`… dentro del boceto | dibuja con código; si necesitas una imagen, pídela al productor |
| estado que se acumula entre cuadros (partículas que «avanzan» con `+=`) | posición = función cerrada de `t` (p. ej. `x0 + v * t`) |
| `.play()` | nada |

## Cómo comprobar que un boceto es seek-safe

- `p5_tutorial preflight` (estático + `hyperframes check`).
- `npx hyperframes snapshot --at 6.25,21.25` y luego `--at 21.25,6.25` en otra carpeta:
  los PNG del mismo instante deben tener el mismo SHA-256. `p5_tutorial verify` lo hace solo.
