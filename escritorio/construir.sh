#!/usr/bin/env bash
# Arma el paquete de escritorio de Backlot JMD (macOS, Windows y Linux) desde ~/Downloads/OpenMontage.
#
#   ./construir.sh            # deja dist/: backlot-jmd-<versión>.tar.gz, version.txt, instalar.sh, instalar.ps1, index.html
#
# El paquete es el código fuente tal cual (OpenMontage + Backlot, AGPL-3.0) más la carpeta empaque/ con el instalador,
# así que quien lo recibe tiene también cómo reconstruirlo. Va TODO lo que git considera del proyecto (seguido o nuevo
# sin ignorar: nada de .env, projects/, .venv ni cachés), menos lo de QUITAR:
#   - Didot.ttc y Futura.ttc del anuncio editorial: son de Apple y no se redistribuyen. El instalador las copia del
#     propio Mac; en Windows y Linux pone Bodoni Moda y Jost (SIL OFL), que viajan en empaque/fuentes-libres/.
#   - videos de demostración pesados que la aplicación no usa.
#   - kit/propios.json y sus carpetas: productos reales de clientes del instructor (foto y marca de un tercero). El
#     kit que viaja es el de las 20 marcas ficticias de marcas.json; el código ya trata propios.json como opcional.
# Antes de empaquetar busca claves (sk-…, AIza…, ghp_…, AKIA…, llaves privadas): si encuentra una, no construye.
set -euo pipefail
cd "$(dirname "$0")"
AQUI=$PWD
OM=${OM:-$HOME/Downloads/OpenMontage}
PY=${PY:-$OM/.venv/bin/python}
VERSION=${VERSION:-$(date -u +%Y%m%d-%H%M)}
QUITAR='^(\.npm-cache|\.tmp|\.github|\.pytest_cache|\.ruff_cache)/|(^|/)\.DS_Store$|^tools/video/templates/editorial-producto/assets/fonts/|^assets/signal-from-tomorrow-demo\.mp4$|^\.agents/skills/hyperframes-animation/examples/assets/.*\.mp4$|^pipeline_defs/video-[0-9]{8}-[0-9]{6}/|^tools/video/templates/editorial-producto/kit/(propios\.json$|garoto-caju/)|^empaque/'

rm -rf dist && mkdir -p dist/etapa
(cd "$OM" && git ls-files -co --exclude-standard | grep -vE "$QUITAR" | sort) > dist/lista.txt
echo "archivos: $(wc -l < dist/lista.txt | tr -d ' ')"

# Claves: ninguna puede viajar. Las de prueba conocidas (falsas, en tests/) se listan en PERMITIDAS.
PERMITIDAS='AIzaDelServidorQueNoSe'
if (cd "$OM" && tr '\n' '\0' < "$AQUI/dist/lista.txt" | xargs -0 grep -lIE 'sk-(or-v1-)?[A-Za-z0-9]{24,}|AIza[0-9A-Za-z_-]{30,}|gh[pous]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY' 2>/dev/null \
      | while read -r f; do grep -IEo 'sk-(or-v1-)?[A-Za-z0-9]{24,}|AIza[0-9A-Za-z_-]{30,}|gh[pous]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY' "$f" | grep -vqE "$PERMITIDAS" && echo "$f"; done | grep .); then
  echo "✗ Hay algo con forma de clave en los archivos de arriba: no se construye." >&2; exit 1
fi

rsync -a --files-from=dist/lista.txt "$OM/" dist/etapa/

# empaque/: el instalador viaja dentro del paquete.
mkdir -p dist/etapa/empaque/fuentes-libres
cp empaque/preparar.py empaque/arrancar.py empaque/requisitos.txt empaque/requisitos.in dist/etapa/empaque/
cp instalar.sh instalar.ps1 construir.sh LEEME.md dist/etapa/empaque/
echo "$VERSION" > dist/etapa/empaque/VERSION
# Tipografías libres para el anuncio editorial fuera de macOS (se bajan una vez y quedan en cache/).
mkdir -p cache
bajar() { [ -s "cache/$2" ] || curl -fsSL --retry 3 "$1" -o "cache/$2"; }
G=https://raw.githubusercontent.com/google/fonts/main/ofl
bajar "$G/bodonimoda/BodoniModa%5Bopsz%2Cwght%5D.ttf" BodoniModa.ttf
bajar "$G/bodonimoda/OFL.txt" BodoniModa-OFL.txt
bajar "$G/jost/Jost%5Bwght%5D.ttf" Jost.ttf
bajar "$G/jost/OFL.txt" Jost-OFL.txt
cp cache/BodoniModa.ttf cache/BodoniModa-OFL.txt cache/Jost.ttf cache/Jost-OFL.txt dist/etapa/empaque/fuentes-libres/
# Icono de la aplicación (se dibuja con Pillow; .icns solo se puede armar en macOS).
"$PY" empaque/icono.py dist/etapa/empaque

COPYFILE_DISABLE=1 tar --no-xattrs -czf "dist/backlot-jmd-$VERSION.tar.gz" -C dist/etapa .
SHA=$(shasum -a 256 "dist/backlot-jmd-$VERSION.tar.gz" | cut -d' ' -f1)
echo "$VERSION $SHA backlot-jmd-$VERSION.tar.gz" > dist/version.txt
cp instalar.sh instalar.ps1 dist/
sed "s/__VERSION__/$VERSION/g" descarga.html > dist/index.html
rm -rf dist/etapa dist/lista.txt
ls -lh dist
cat dist/version.txt
