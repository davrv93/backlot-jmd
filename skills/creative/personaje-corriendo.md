# Personaje corriendo: de imágenes generadas a un sprite animado

> Herramientas: `openrouter_image` (genera, cuesta dinero) → `sprite_ciclo` (local, gratis) → escena p5.js + GSAP en HyperFrames.
> Relacionado: `image-gen-usage.md` (consistencia con imagen de referencia), pipeline `tutorial-p5-gsap`.

**Cuándo usarla:** piden «un personaje que corra», «un ciclo de carrera», «un sprite», «que el muñeco camine
por la pantalla» y no hay un video de referencia. El personaje se dibuja con IA cuadro por cuadro y se anima
en código: nada de modelo de video, el ciclo se repite sin costo y el movimiento es determinista.

## 0. Antes de gastar: cotizar y esperar el «sí»

Cada imagen se cobra. **Nunca generes sin aprobación.** Calcula y muestra el total:

```python
from tools.graphics.openrouter_image import OpenRouterImage
img = OpenRouterImage()
por_imagen = img.estimate_cost({"prompt": "x", "model": modelo})       # USD por imagen, del catálogo vivo
total = img.estimate_cost({"prompt": "x", "model": modelo, "n": 9})    # 1 referencia + 8 poses
```

Díselo al usuario así, con el modelo y el número de imágenes:

> Voy a generar **9 imágenes** con `google/gemini-2.5-flash-image` (≈ US$ 0,039 c/u): **≈ US$ 0,35** en total
> (1 hoja de referencia + 8 poses). Si alguna sale mal y hay que repetirla, cada repetición cuesta otros
> US$ 0,039. ¿Lo genero?

y **espera un sí explícito**. Si el precio sale marcado como aproximado (`cost_is_estimate`, modelos que
cobran por token), dilo. Al terminar, informa lo que costó de verdad (`result.cost_usd`, que sale de
`usage.cost` de OpenRouter). Repetir una pose también se cotiza y se pregunta.

Elegir modelo: el usuario puede elegirlo en el Backlot (llega como `model`). Si no, uno que acepte
referencias (`con_referencia` en el catálogo) y sea barato: Gemini Flash Image, FLUX.2, Seedream o Qwen Image.
Los Gemini y FLUX devuelven una imagen por llamada; la herramienta hace una llamada por imagen y cobra igual.

## 1. Diseñar al personaje (hoja de referencia)

Una sola imagen que fije la identidad: vista lateral de cuerpo entero (es la que se usa en la carrera),
y si se quiere, de frente y de espaldas en la misma hoja.

```json
{
  "tool": "openrouter_image",
  "prompt": "Character turnaround sheet of <descripción>: side view facing right, front view and back view, full body, neutral standing pose, same scale, flat 2D cartoon style with clean outlines, evenly lit, solid flat pure magenta background (#FF00FF), no shadow, no ground line, no text, no labels.",
  "model": "google/gemini-2.5-flash-image",
  "aspect_ratio": "16:9",
  "project_dir": "projects/<proyecto>",
  "filename_prefix": "corredor_referencia"
}
```

Las imágenes quedan en `projects/<proyecto>/assets/images/`. Muéstrasela al usuario antes de seguir: si el
diseño no gusta, se cambia aquí, no después de pagar ocho poses.

**Color de fondo:** plano y puro, y que el personaje **no lo lleve puesto**. Verde `#00FF00` si el personaje
no tiene verde; magenta `#FF00FF` si lo tiene (o si es verde, como una rana). Repite el mismo color en todas
las poses.

## 2. Las 8 poses del ciclo de carrera

El ciclo clásico son dos pasos, cuatro poses por pierna. Siempre de perfil, mirando a la derecha:

| # | Pose | Qué se ve |
|---|------|-----------|
| 1 | Contacto (der.) | talón derecho toca el suelo adelante, pierna izquierda atrás, brazos opuestos extendidos |
| 2 | Bajada (der.) | rodilla derecha flexionada recibiendo el peso, cuerpo en su punto más bajo |
| 3 | Paso (der.) | pierna derecha vertical bajo el cuerpo, la izquierda pasando doblada por delante |
| 4 | Subida / vuelo (der.) | impulso con la derecha, ambos pies en el aire, cuerpo en su punto más alto |
| 5–8 | Lo mismo con la izquierda | espejo de 1–4: cambia qué pierna y qué brazo van adelante |

Una llamada por pose, siempre con la hoja de referencia (y, si ayuda, la pose 1 ya aprobada como segunda
referencia) para que no cambie la cara, la ropa ni las proporciones:

```json
{
  "tool": "openrouter_image",
  "prompt": "The same character as in the reference image, side view facing right, running cycle pose 3 of 8 'passing': right leg straight under the body bearing weight, left leg bent passing forward, arms mid-swing. Full body, same scale and same camera as the reference, character centered, feet fully visible. Flat 2D cartoon, clean outlines. Solid flat pure magenta background (#FF00FF), no shadow, no ground, no motion lines, no text.",
  "model": "google/gemini-2.5-flash-image",
  "aspect_ratio": "1:1",
  "reference_images": ["projects/<proyecto>/assets/images/corredor_referencia_….png"],
  "project_dir": "projects/<proyecto>",
  "filename_prefix": "corredor_pose03"
}
```

Reglas del prompt: «same scale, same camera» en todas; nada de sombra, suelo, líneas de velocidad ni texto
(ensucian el recorte); todas con el mismo `aspect_ratio`. Revisa cada pose al llegar: si una pierna o la ropa
cambian, se repite **esa** pose (cotizando antes), no las ocho.

## 3. Recortar, alinear y armar la hoja: `sprite_ciclo`

```json
{
  "tool": "sprite_ciclo",
  "frames": ["…pose01.png", "…pose02.png", "…", "…pose08.png"],
  "output_dir": "projects/<proyecto>/assets/sprites/corredor",
  "name": "corredor",
  "fps": 12,
  "key_color": "#ff00ff"
}
```

Qué hace: toma el color del borde (o `key_color`), lo quita con relleno desde los bordes (así no se come los
colores del personaje) y también los huecos de fondo encerrados (entre las piernas, bajo el brazo); suaviza y
limpia el borde de color; recorta; alinea todos los cuadros con **los pies en una misma línea** y el **torso en
una misma vertical**; y los deja todos del mismo tamaño.

Salidas en `output_dir`:

- `corredor_sheet.png`: hoja de una sola fila, transparente
- `frames/corredor_00.png` … `07.png`: cada cuadro transparente
- `corredor.json`: `frame_width`, `frame_height`, `frames`, `fps`, `anchor` (punto de los pies dentro del cuadro)
- `corredor_preview.gif` y `.mp4`: el ciclo en bucle, para mostrárselo al usuario
- `corredor_onion.png`: todos los cuadros superpuestos con la línea de base (roja) y el eje del torso (azul)

Revisa el *onion skin* antes de seguir: pies sobre la línea roja y torso sobre la azul. Ajustes si algo falla:

| Problema | Ajuste |
|---|---|
| Queda un halo del color de fondo | sube `tolerance` (60 → 80) o `softness` |
| Se come partes del personaje | baja `tolerance`, o vuelve a generar con el otro color de fondo |
| Un hueco entre las piernas no se quita | baja `min_hole_px` |
| El generador cambió el tamaño entre poses | `scale: "altura"` (iguala la altura a la mediana) |
| El personaje «tiembla» de lado | `align_x: "masa"` o `"caja"` en vez de `"torso"` |
| La hoja es enorme | `max_height: 512` |

`align_y: "pies"` (por defecto) pega los pies al suelo: se pierde el sube y baja natural de la carrera. Se
devuelve en la escena (abajo) con un pequeño desplazamiento por cuadro, que es más controlable que lo que
dibuje el generador.

## 4. Usar la hoja en HyperFrames con p5.js + GSAP

El cuadro **no** sale de un reloj propio ni de `frameCount`: sale del tiempo de la línea de tiempo de
GSAP, que es lo que HyperFrames mueve al renderizar. Así el render es determinista y cualquier búsqueda
(`seek`) muestra el cuadro correcto.

```html
<div id="escena"></div>
<script>
  const meta = /* contenido de corredor.json */ {frames: 8, fps: 12, frame_width: 286, frame_height: 412, anchor: {x: 143, y: 404}};
  const DURACION = 6;            // segundos de la escena
  const BOTE = [0, -6, -2, 8, 0, -6, -2, 8];   // sube y baja por pose (contacto, bajada, paso, vuelo…)

  const tl = gsap.timeline({ paused: true });
  window.__timelines["corredor"] = tl;
  const estado = { x: -200 };
  tl.to(estado, { x: 2120, duration: DURACION, ease: "none" }, 0);   // cruza la pantalla

  new p5((p) => {
    let hoja;
    p.preload = () => { hoja = p.loadImage("assets/sprites/corredor/corredor_sheet.png"); };
    p.setup = () => { p.createCanvas(1920, 1080).parent("escena"); p.noLoop(); };
    p.draw = () => {
      const t = tl.time();
      const i = Math.floor(t * meta.fps + 1e-6) % meta.frames;   // índice determinista
      p.clear();
      const x = estado.x - meta.anchor.x;
      const y = 900 - meta.anchor.y + BOTE[i];                   // 900 = línea del suelo
      p.image(hoja, x, y, meta.frame_width, meta.frame_height,
              i * meta.frame_width, 0, meta.frame_width, meta.frame_height);
    };
    tl.eventCallback("onUpdate", () => p.redraw());
    window.addEventListener("hf-seek", () => p.redraw());
  });
</script>
```

Claves:

- `i = floor(t · fps) % n`: el ciclo se repite solo; `fps` del JSON (12 se ve a dibujo animado, 24 más fluido).
- La velocidad de avance debe casar con la zancada: si el pie «patina», ajusta la distancia recorrida por
  segundo hasta que el pie de apoyo quede quieto respecto al suelo.
- Nada de `Math.random()`, `millis()` ni `frameCount` en el dibujo: todo sale de `tl.time()`.
- Para correr hacia la izquierda, espeja con `p.scale(-1, 1)` en vez de generar otras ocho poses.

## Resumen del costo

| Paso | Herramienta | Costo |
|---|---|---|
| Hoja de referencia | `openrouter_image` | 1 × precio por imagen |
| 8 poses | `openrouter_image` | 8 × precio por imagen (+ repeticiones) |
| Recorte, alineado, hoja, vistas previas | `sprite_ciclo` | gratis (local) |
| Animación en la escena | p5.js + GSAP | gratis |

Siempre: cotizar → mostrar → esperar el «sí» → generar → informar el costo real.
