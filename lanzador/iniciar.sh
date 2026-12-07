#!/usr/bin/env bash
# Abre el Estudio JMD (Mac y Linux).  Actualizar: bash iniciar.sh actualizar
cd "$(dirname "$0")"
PY=../.venv/bin/python
[ -x "$PY" ] || PY=$(command -v python3 || command -v python)
[ -n "$PY" ] || { echo "Falta Python 3: instálalo o instala Backlot JMD."; exit 1; }
exec "$PY" lanzador.py "$@"
