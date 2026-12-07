# Mímicas bajo el agua

Con esta plantilla haces un video HyperFrames a partir de una canción y su letra con tiempos:

- fondo marino animado, con peces, corales, algas y burbujas;
- la letra va en una banda pequeña arriba;
- el centro queda libre para una persona grabada con pantalla verde.

## Requisitos

- Python 3 (solo biblioteca estándar)
- `ffmpeg` y `ffprobe`
- Node con `npx`, solo para renderizar

GSAP viene dentro de `assets/gsap.min.js` y no se descarga de ningún CDN.

## Probar con el ejemplo

```bash
cd lanzador/mimicas
python3 plantilla_mimicas.py --cancion ejemplo/cancion.wav --letra ejemplo/letra.txt \
  --titulo "Agua viva" --salida ejemplo/proyecto --render
```

El ejemplo dura 30 s. El video queda en `ejemplo/proyecto/renders/video.mp4` y en una Mac tarda unos 45 s.

## Con tu canción

```bash
python3 plantilla_mimicas.py --cancion mi-cancion.mp3 --letra mi-letra.txt \
  --titulo "Mi canción" --salida mi-video --render
```

- Para usar solo un tramo, agrega `--desde 30 --hasta 75`, en segundos de la canción. El script corta el audio y mueve los tiempos de la letra.
- Sin `--render`, solo se crea el proyecto. Para verlo en el navegador: `cd mi-video && npx --yes hyperframes@0.10.6 preview`.
- Mientras trabaja, el script imprime una línea JSON por fase (`inicio`, `audio`, `proyecto`, `render` con `pct`, `listo`) y al final la ruta del video.

## Formato de `letra.txt`

```text
# comentario
0:05.6 Al principio Dios / creó las aguas
0:28 Él es mi AGUA VIVA
0:36
```

- Cada línea empieza con su tiempo, `m:ss` o `m:ss.d`. La frase se queda en pantalla hasta el tiempo de la línea siguiente.
- Con `/` partes la frase en dos filas. Si no lo pones, las frases largas se parten solas.
- Las palabras en MAYÚSCULAS salen resaltadas en amarillo y laten mientras se cantan. Esas frases también encienden la luz del mar.
- Una línea que tiene solo el tiempo (`0:36`) deja la pantalla sin letra desde ese momento.
- El título se ve al inicio solo si la primera frase empieza en el segundo 2 o después.

## Nota sin internet

La letra usa la fuente Nunito. La primera vez que renderizas con internet, HyperFrames la guarda en `~/.cache/hyperframes/fonts`. Si no hay internet ni esa copia guardada, el video sale igual, pero con una fuente sans-serif del sistema.
