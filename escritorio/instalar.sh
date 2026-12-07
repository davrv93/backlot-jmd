#!/usr/bin/env bash
# Backlot JMD para macOS y Linux: instala o actualiza el estudio en tu carpeta personal.
#
#   curl -fsSL https://jmd-learn.online/openmontage/app/instalar.sh | bash
#   curl -fsSL https://jmd-learn.online/openmontage/app/instalar.sh | bash -s -- --sin-agente
#
# Qué hace (todo dentro de ~/BacklotJMD; no pide contraseña ni instala nada en el sistema):
#   1. Baja la aplicación (el código fuente, licencia AGPL-3.0) y comprueba su huella SHA-256.
#   2. Baja uv (Astral), que trae un Python 3.12 propio, y crea el entorno con las versiones fijadas.
#   3. Corre empaque/preparar.py: Node.js, el render (HyperFrames + ffmpeg + navegador sin ventana), dos voces en
#      español, el buscador de ideas y DeepSeek Harness (el agente). Cada descarga se comprueba.
#   4. Crea «Backlot JMD» en tu carpeta Aplicaciones (macOS) y el comando ~/BacklotJMD/backlot.
#
# Volver a correrlo actualiza o repara: tus videos (app/projects) y tus claves (app/.env) se conservan.
#
# Opciones:   --sin-agente    no instala DeepSeek Harness (ahorra unos 600 MB)
#             --sin-abrir     no abre el estudio al terminar
# Variables:  BACKLOT_RAIZ=<carpeta>     otra carpeta de instalación (por defecto ~/BacklotJMD)
#             BACKLOT_PAQUETE=<archivo>  instala desde un .tar.gz ya descargado (sin internet para ese paso)
#             BACKLOT_BASE=<url>         de dónde bajar el paquete
set -euo pipefail

BASE=${BACKLOT_BASE:-https://jmd-learn.online/openmontage/app}
RAIZ=${BACKLOT_RAIZ:-$HOME/BacklotJMD}
UV_VERSION=0.13.10
SIN_AGENTE=""; ABRIR=1
for a in "$@"; do
  case "$a" in
    --sin-agente) SIN_AGENTE=--sin-agente ;;
    --sin-abrir) ABRIR=0 ;;
    -h|--help) sed -n '2,22p' "$0" 2>/dev/null || true; exit 0 ;;
    *) echo "Opción desconocida: $a" >&2; exit 2 ;;
  esac
done

decir() { printf '%s\n' "$*"; }
fallar() { printf '\n✗ %s\n' "$*" >&2; exit 1; }
huella() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }

case "$(uname -s)" in
  Darwin) SO=apple-darwin ;;
  Linux) SO=unknown-linux-gnu ;;
  *) fallar "Este instalador es para macOS y Linux. En Windows usa instalar.ps1 (mira la página de descarga)." ;;
esac
case "$(uname -m)" in
  arm64|aarch64) CPU=aarch64 ;;
  x86_64|amd64) CPU=x86_64 ;;
  *) fallar "Procesador no soportado: $(uname -m)." ;;
esac
case "$CPU-$SO" in
  aarch64-apple-darwin) UV_SHA=e419bf07533bdbf48795fc793601c834dd79db57a8c49ce8e25cfe3a8639958d ;;
  x86_64-apple-darwin) UV_SHA=153e03197588204c04fc4c81cc4bafbfa4280222a385e4ee36a87aeec0ae63b4 ;;
  x86_64-unknown-linux-gnu) UV_SHA=bf65ac1a0af10f92c522d91ac096c7c0a39657647b155577e7836c2cbbb4526c ;;
  aarch64-unknown-linux-gnu) UV_SHA=14590f644805a6234ffe071154340669e38137f38e60aa9629690119704107d2 ;;
esac
command -v curl >/dev/null 2>&1 || fallar "Falta curl."
command -v tar >/dev/null 2>&1 || fallar "Falta tar."

decir "Backlot JMD · instalando en $RAIZ"
mkdir -p "$RAIZ/herramientas"
cd "$RAIZ"
LIBRE=$(df -Pk "$RAIZ" | awk 'NR==2 {print int($4/1048576)}')
[ "$LIBRE" -ge 3 ] || fallar "Quedan $LIBRE GB libres y la instalación necesita unos 3 GB. Libera espacio y vuelve a intentarlo."

# Si el estudio está abierto, se detiene antes de cambiarle los archivos.
if [ -x "$RAIZ/backlot" ] && [ -f "$RAIZ/herramientas/config.json" ]; then "$RAIZ/backlot" parar >/dev/null 2>&1 || true; fi

# 1. La aplicación ─────────────────────────────────────────────────────────────
PAQUETE=${BACKLOT_PAQUETE:-}
if [ -z "$PAQUETE" ]; then
  decir "1/3 Bajando la aplicación…"
  curl -fsSL --retry 3 "$BASE/version.txt" -o herramientas/version.nueva || fallar "No se pudo leer $BASE/version.txt. Revisa tu internet."
  read -r VERSION SHA ARCHIVO < herramientas/version.nueva
  [ -n "${ARCHIVO:-}" ] || fallar "La información de versión llegó incompleta."
  PAQUETE="$RAIZ/herramientas/$ARCHIVO"
  if [ ! -f "$PAQUETE" ] || [ "$(huella "$PAQUETE")" != "$SHA" ]; then
    curl -fL --retry 3 --progress-bar "$BASE/$ARCHIVO" -o "$PAQUETE.parcial" || fallar "No se pudo bajar la aplicación."
    [ "$(huella "$PAQUETE.parcial")" = "$SHA" ] || fallar "La aplicación llegó alterada (su huella no coincide). Vuelve a intentarlo."
    mv "$PAQUETE.parcial" "$PAQUETE"
  fi
  BORRAR_PAQUETE=1
else
  decir "1/3 Usando el paquete $PAQUETE"
  [ -f "$PAQUETE" ] || fallar "No existe $PAQUETE."
  BORRAR_PAQUETE=0
fi
rm -rf app.nueva && mkdir app.nueva
tar -xzf "$PAQUETE" -C app.nueva || fallar "El paquete está dañado."
[ -f app.nueva/backlot/__main__.py ] || fallar "El paquete no trae la aplicación."
# Lo tuyo pasa a la versión nueva: videos, claves, logos, miniaturas y el entorno de Python (se pone al día abajo).
if [ -d app ]; then
  for propio in projects .env .backlot-local .backlot .venv; do
    if [ -e "app/$propio" ]; then rm -rf "app.nueva/$propio"; mv "app/$propio" "app.nueva/$propio"; fi
  done
  rm -rf app.vieja && mv app app.vieja
fi
mv app.nueva app
rm -rf app.vieja
[ "$BORRAR_PAQUETE" = 1 ] && rm -f "$PAQUETE" herramientas/version.nueva

# 2. Python propio ─────────────────────────────────────────────────────────────
decir "2/3 Preparando Python…"
UV="$RAIZ/herramientas/uv"
if [ ! -x "$UV" ] || [ "$("$UV" --version 2>/dev/null | cut -d' ' -f2)" != "$UV_VERSION" ]; then
  curl -fsSL --retry 3 "https://github.com/astral-sh/uv/releases/download/$UV_VERSION/uv-$CPU-$SO.tar.gz" -o herramientas/uv.tar.gz \
    || fallar "No se pudo bajar uv."
  [ "$(huella herramientas/uv.tar.gz)" = "$UV_SHA" ] || fallar "uv llegó alterado (su huella no coincide)."
  tar -xzf herramientas/uv.tar.gz -C herramientas
  mv "herramientas/uv-$CPU-$SO/uv" "$UV"
  rm -rf "herramientas/uv-$CPU-$SO" herramientas/uv.tar.gz
fi
export UV_PYTHON_INSTALL_DIR="$RAIZ/herramientas/python" UV_CACHE_DIR="$RAIZ/herramientas/cache-uv" UV_NO_PROGRESS=1 UV_PYTHON_PREFERENCE=only-managed
[ -x app/.venv/bin/python ] || "$UV" venv --quiet --python 3.12 app/.venv || fallar "No se pudo crear el entorno de Python."
"$UV" pip install --quiet --python app/.venv/bin/python -r app/empaque/requisitos.txt || fallar "No se pudieron instalar los paquetes de Python."
rm -rf "$UV_CACHE_DIR"

# 3. Render, voces, agente y accesos ───────────────────────────────────────────
decir "3/3 Preparando el render, las voces y el agente (la primera vez baja cerca de 1 GB)…"
PYTHONUTF8=1 app/.venv/bin/python app/empaque/preparar.py --raiz "$RAIZ" $SIN_AGENTE || fallar "La instalación quedó incompleta. Corre el instalador otra vez: retoma donde se quedó."

decir ""
decir "Backlot JMD quedó instalado."
if [ "$(uname -s)" = Darwin ]; then decir "  Ábrelo desde Aplicaciones → «Backlot JMD», o con:  $RAIZ/backlot"; else decir "  Ábrelo con:  $RAIZ/backlot"; fi
decir "  Lo primero: entra a «Claves y guía» para ver qué necesita cada tipo de video."
if [ "$ABRIR" = 1 ]; then "$RAIZ/backlot" abrir || true; fi
