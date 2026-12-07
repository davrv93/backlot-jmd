# Estudio JMD: lanzador

Una sola página para abrir todo el estudio en tu computadora:

- **Backlot**: escribe una idea y arma un video paso a paso.
- **OpenMontage**: el estudio por etapas con el agente.
- **DreamLite**: imágenes a partir de un texto, sin internet.
- **Video de canción**: mímicas o karaoke con tu canción y su letra.

## Abrir

- Mac y Linux: `bash iniciar.sh`
- Windows: doble clic en `iniciar.bat`

Se abre http://127.0.0.1:4790. Si Backlot o DreamLite están apagados, se encienden solos al pulsar «Abrir».

Esta carpeta va dentro de la de OpenMontage (`OpenMontage/lanzador/`). DreamLite se busca en `~/Downloads/dreamlite-local`; si está en otro lugar, define `DREAMLITE_DIR` antes de abrir.

## Actualizar

- Mac y Linux: `bash iniciar.sh actualizar`
- Windows: `iniciar.bat actualizar`

Baja la última versión desde jmd-learn.online, comprueba su huella SHA-256 y no toca tus videos (`proyectos/`).

## Revisar la instalación

En la página, «Revisar instalación» comprueba Python, el entorno de OpenMontage, Backlot, DreamLite y su modelo, ffmpeg, el motor de video, el navegador, la fuente, las plantillas, el espacio libre y si hay una versión nueva. Para cada cosa que falte dice cómo arreglarla.

## Windows, Linux y Mac

`plataforma.py` es la capa común: busca ffmpeg, Node y HyperFrames primero en la instalación de Backlot JMD (que trae todo propio), luego en las variables de entorno y al final en el sistema. En Windows usa `npx.cmd` y no abre ventanas negras.

## Video de canción, paso a paso

1. Elige el estilo: Mímicas o Karaoke.
2. Usa la canción del ejemplo o sube la tuya.
3. Escribe la letra: una línea por frase con el tiempo en que empieza (`0:12 Agua viva que da vida`).
4. Pulsa «Crear video». Al terminar lo ves y lo descargas.

Todo se dibuja con código en tu equipo: no hace falta internet, ni claves, ni bancos de imágenes.
