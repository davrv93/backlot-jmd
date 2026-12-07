"""Capa común Windows / Linux / Mac del Estudio JMD.

Resuelve dónde están ffmpeg, ffprobe, Node y HyperFrames, en este orden:
  1. la instalación de Backlot JMD (herramientas/ junto a app/), que trae todo propio y no toca el sistema;
  2. variables de entorno (HYPERFRAMES_FFMPEG_PATH, HYPERFRAMES_FFPROBE_PATH, LANZADOR_HF="node hyperframes.mjs");
  3. el PATH del sistema (en Windows con .exe / .cmd).
Así las plantillas no llaman a «npx» ni «ffmpeg» a ciegas: en Windows «npx» sin .cmd no se puede ejecutar.
"""
from __future__ import annotations

import json
import os
import shlex
import shutil
import subprocess
from pathlib import Path

WIN = os.name == "nt"
EXE = ".exe" if WIN else ""
AQUI = Path(__file__).resolve().parent
APP = AQUI.parent                      # OpenMontage (o app/ dentro de Backlot JMD)
HERR = APP.parent / "herramientas"     # solo existe en la instalación de Backlot JMD
HF_VERSION = "hyperframes@0.10.6"


def config_backlot() -> dict:
    try:
        return json.loads((HERR / "config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def herramienta(nombre: str) -> str | None:
    """Ruta a ffmpeg o ffprobe."""
    env = os.environ.get(f"HYPERFRAMES_{nombre.upper()}_PATH")
    if env and Path(env).exists():
        return env
    propio = HERR / "bin" / (nombre + EXE)
    if propio.exists():
        return str(propio)
    return shutil.which(nombre)


def comando_hyperframes() -> list[str] | None:
    """Cómo llamar a HyperFrames: el de Backlot JMD si existe, si no npx (npx.cmd en Windows)."""
    if os.environ.get("LANZADOR_HF"):
        return shlex.split(os.environ["LANZADOR_HF"], posix=not WIN)
    c = config_backlot()
    if c.get("node") and c.get("hyperframes") and Path(c["node"]).exists() and Path(c["hyperframes"]).exists():
        return [c["node"], c["hyperframes"]]
    npx = shutil.which("npx.cmd" if WIN else "npx") or shutil.which("npx")
    return [npx, "--yes", HF_VERSION] if npx else None


def entorno() -> dict:
    """Entorno para el render: navegador, ffmpeg y Node propios si hay instalación de Backlot JMD."""
    e = dict(os.environ, PYTHONUTF8="1", HYPERFRAMES_NO_TELEMETRY="1", HYPERFRAMES_NO_UPDATE_CHECK="1", DO_NOT_TRACK="1")
    c = config_backlot()
    if c:
        rutas = [str(HERR / "bin")]
        if c.get("node"):
            rutas.append(str(Path(c["node"]).parent))
        e["PATH"] = os.pathsep.join(rutas + [e.get("PATH", "")])
        if c.get("navegador"):
            e.update(HYPERFRAMES_BROWSER_PATH=c["navegador"], PRODUCER_HEADLESS_SHELL_PATH=c["navegador"],
                     HYPERFRAMES_CACHE_DIR=str(HERR / "navegador"))
    for n in ("ffmpeg", "ffprobe"):
        r = herramienta(n)
        if r:
            e[f"HYPERFRAMES_{n.upper()}_PATH"] = r
    return e


def sin_ventana() -> dict:
    """En Windows, que ffmpeg y node no abran ventanas negras."""
    return {"creationflags": 0x08000000} if WIN else {}


def puerto_backlot() -> int:
    return int(config_backlot().get("puerto") or 4799)


def ejecutar(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, env=entorno(), **sin_ventana(), **kw)
