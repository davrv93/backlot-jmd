# Plantilla de karaoke (HyperFrames, sin internet)

Convierte una canción y su letra con tiempos en un video karaoke 1920×1080:
el verso actual grande abajo al centro, que se pinta palabra por palabra
mientras se canta; el verso siguiente más chico y tenue debajo; fondo de
bandas de luz y círculos desenfocados hechos con CSS; y el título los
primeros 2 segundos. No usa imágenes, IA ni internet.

## Requisitos

- Python 3 (solo la biblioteca estándar), `ffmpeg` y `ffprobe`.
- Node.js con `npx` (para renderizar con `hyperframes@0.10.6`).
- GSAP local en `~/.claude/skills/teoria-animada/assets/gsap.min.js` (se copia al proyecto).

## Uso

```bash
python3 plantilla_karaoke.py --cancion ejemplo/cancion.wav --letra ejemplo/letra.txt \
  --titulo "Agua viva" --salida ejemplo/proyecto --render
```

- `--desde S --hasta S`: recorta la canción (en segundos) y corre la letra al recorte.
- Sin `--render` solo arma el proyecto (`index.html`); se puede ver con
  `npx hyperframes preview` dentro de la carpeta de salida.
- El video queda en `<salida>/renders/video.mp4`.
- Avance: una línea JSON por fase (`audio`, `letra`, `html`, `render`) y al final
  `{"fase":"listo","video":"<ruta>"}`. Si algo falla imprime `{"fase":"error",...}`
  y sale con código distinto de 0.

## Formato de `letra.txt`

Un verso por línea, con el minuto y segundo en que empieza:

```
0:02.0 Cada gotita habla de su amor
0:05.4 Ooh… Ooh…
0:15.1
0:16.4 Mi Jesús es el agua de vida
```

- `m:ss` o `m:ss.d` (décimas). Una línea con solo el tiempo marca que desde
  ahí no hay letra (parte instrumental).
- Cada verso dura hasta que empieza el siguiente. Sus palabras se reparten ese
  tiempo según sus sílabas; si el verso es largo, el pintado no se estira de más.
- Las líneas que empiezan con `#` se ignoran.

## Ejemplo

`ejemplo/cancion.wav` es el tramo 59,8–89,8 s de «Agua viva» y
`ejemplo/letra.txt` su letra. El render de 30 s tarda unos 20 s en esta Mac.
