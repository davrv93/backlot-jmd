#!/usr/bin/env python3
"""Backlot JMD (desktop): start, stop and check the studio. Same code on macOS, Windows and Linux.

    backlot                 start the studio if needed and open it in the browser
    backlot parar           stop the studio and its agent
    backlot estado          say whether it is running and where
    backlot comprobar       check every piece the studio needs (no video is made)
    backlot probar-render   make a short test video with the local templates (about a minute)
    backlot servir          run in this window, with the log on screen (to look for a problem)

It builds the environment the app expects from <raiz>/herramientas/config.json (written by preparar.py), so nothing
has to be installed system-wide and nothing is added to the system PATH.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
RAIZ = APP.parent
H = RAIZ / "herramientas"
WIN = os.name == "nt"
PID = H / "servidor.pid"
REGISTRO = RAIZ / "registro.log"


def config() -> dict:
    try:
        return json.loads((H / "config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise SystemExit("La instalación está incompleta (falta herramientas/config.json). Vuelve a correr el instalador.")


def _orden(*partes: str) -> str:
    """A command line the app splits with shlex: forward slashes and quotes survive on every system."""
    return " ".join('"' + str(p).replace("\\", "/") + '"' for p in partes)


def entorno(c: dict) -> dict:
    e = dict(os.environ)
    node = Path(c["node"])
    e["PATH"] = os.pathsep.join([str(H / "bin"), str(node.parent), e.get("PATH", "")])
    exe = ".exe" if WIN else ""
    e.update(
        PYTHONUTF8="1", PYTHONDONTWRITEBYTECODE="1", BACKLOT_PORT=str(c.get("puerto") or 4750),
        PIPER_MODELS=str(RAIZ / "modelos" / "piper"), BACKLOT_MODELOS=str(RAIZ / "modelos"),
        BACKLOT_HF=_orden(node, c["hyperframes"]), BACKLOT_HF_EDITORIAL=_orden(node, c["hyperframes"]),
        HYPERFRAMES_CACHE_DIR=str(H / "navegador"), HYPERFRAMES_BROWSER_PATH=c["navegador"],
        PRODUCER_HEADLESS_SHELL_PATH=c["navegador"],
        HYPERFRAMES_FFMPEG_PATH=str(H / "bin" / ("ffmpeg" + exe)), HYPERFRAMES_FFPROBE_PATH=str(H / "bin" / ("ffprobe" + exe)),
        HYPERFRAMES_NO_TELEMETRY="1", HYPERFRAMES_NO_UPDATE_CHECK="1", DO_NOT_TRACK="1",
        DSH_TELEMETRY_DISABLED="1", DSH_TELEMETRY_MODE="DISABLED",
    )
    if c.get("dsh"):
        e["BACKLOT_DSH"] = _orden(node, c["dsh"])
        # Its own settings folder: a DeepSeek Harness app already on this computer (maybe another version) is not touched.
        e["DSH_HOME"] = str(RAIZ / "agente")
    return e


def vivo(puerto: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{puerto}/api/health", timeout=1.5) as r:
            return json.load(r).get("app") == "backlot"
    except Exception:  # noqa: BLE001 - anything else on that port is «not ours»
        return False


def _matar(pid: int) -> None:
    try:
        if WIN:
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, timeout=20)
        else:
            import signal

            os.kill(pid, signal.SIGTERM)
    except (OSError, subprocess.SubprocessError):
        pass


def _ocupado(puerto: int) -> bool:
    import socket

    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", puerto)) == 0


def _puerto(c: dict) -> int:
    """The saved port, or the next free one when another program took it (the choice is saved)."""
    puerto = int(c.get("puerto") or 4750)
    if vivo(puerto) or not _ocupado(puerto):
        return puerto
    for otro in range(4750, 4790):
        if vivo(otro) or not _ocupado(otro):
            c["puerto"] = otro
            (H / "config.json").write_text(json.dumps(c, indent=1), encoding="utf-8")
            return otro
    return puerto


def abrir(c: dict, navegador: bool = True) -> int:
    puerto = _puerto(c)
    url = f"http://127.0.0.1:{puerto}/"
    if not vivo(puerto):
        registro = open(REGISTRO, "ab")
        aparte: dict = {"start_new_session": True}
        if WIN:
            # CREATE_NO_WINDOW gives the server a hidden console that ffmpeg and node inherit: no black windows pop up.
            aparte = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW}
        proc = subprocess.Popen([sys.executable, "-m", "backlot", "serve", "--port", str(puerto)], cwd=APP, env=entorno(c),
                                stdin=subprocess.DEVNULL, stdout=registro, stderr=registro, **aparte)
        PID.write_text(str(proc.pid), encoding="utf-8")
        fin = time.time() + 40
        while time.time() < fin and not vivo(puerto):
            if proc.poll() is not None:
                print(f"Backlot no pudo arrancar. Mira el registro: {REGISTRO}")
                return 1
            time.sleep(0.4)
        if not vivo(puerto):
            print(f"Backlot tardó demasiado en arrancar. Mira el registro: {REGISTRO}")
            return 1
    print(f"Backlot está en {url}")
    if navegador:
        try:
            webbrowser.open(url)
        except Exception:  # noqa: BLE001
            pass
    return 0


def parar(c: dict) -> int:
    for archivo in (PID, APP / "projects" / ".agente" / "pid"):
        try:
            _matar(int(archivo.read_text().strip()))
            archivo.unlink(missing_ok=True)
        except (OSError, ValueError):
            pass
    time.sleep(1)
    print("Backlot está detenido." if not vivo(int(c.get("puerto") or 4750)) else "Backlot sigue respondiendo: ciérralo desde el administrador de tareas.")
    return 0


def comprobar(c: dict) -> int:
    e = entorno(c)
    exe = ".exe" if WIN else ""
    filas: list[tuple[str, bool, str]] = []

    def version(nombre: str, orden: list[str]) -> None:
        try:
            r = subprocess.run(orden, env=e, cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
            lineas = [l for l in (r.stdout or r.stderr or "").strip().splitlines() if l.strip()]
            filas.append((nombre, r.returncode == 0, (lineas[-1] if nombre != "ffmpeg" else lineas[0])[:70] if lineas else ""))
        except (OSError, subprocess.SubprocessError) as exc:
            filas.append((nombre, False, str(exc)[:70]))

    version("Node.js", [c["node"], "--version"])
    version("HyperFrames", [c["node"], c["hyperframes"], "--version"])
    version("ffmpeg", [str(H / "bin" / ("ffmpeg" + exe)), "-version"])
    filas.append(("Navegador de render", Path(c["navegador"]).is_file(), "chrome-headless-shell"))
    codigo = ("import fastapi, uvicorn, numpy, PIL, qrcode, onnxruntime, tokenizers, piper, httpx, yaml, jsonschema;"
              "from backlot.local import voz, vectores; from backlot import server;"
              "print(len(voz.piper_voces()), 'voces ·', 'buscador listo' if vectores.modelo() else 'buscador sin modelo')")
    version("Aplicación (Python)", [sys.executable, "-c", codigo])
    if c.get("dsh"):
        version("DeepSeek Harness", [c["node"], c["dsh"], "--version"])
    else:
        filas.append(("DeepSeek Harness", True, "no instalado (el agente del tablero no estará)"))
    ancho = max(len(f[0]) for f in filas)
    print(f"\nBacklot JMD {c.get('version', '')} en {RAIZ}")
    for nombre, ok, detalle in filas:
        print(f"  {'✓' if ok else '✗'} {nombre.ljust(ancho)}  {detalle}")
    mal = [f[0] for f in filas if not f[1]]
    print("\nTodo listo." if not mal else "\nFalta arreglar: " + ", ".join(mal) + ". Vuelve a correr el instalador.")
    return 1 if mal else 0


def probar_render(c: dict, resto: list[str]) -> int:
    pedido = resto or ["tutorial de cómo preparar una limonada en 3 pasos, vertical con voz"]
    r = subprocess.run([sys.executable, "-m", "backlot.local", *pedido, *([] if any(x.startswith("--voz") for x in pedido) else ["--voz", "piper"])],
                       cwd=APP, env=entorno(c))
    return r.returncode


def main() -> int:
    orden = sys.argv[1] if len(sys.argv) > 1 else "abrir"
    c = config()
    if orden == "abrir":
        return abrir(c)
    if orden == "arrancar":
        return abrir(c, navegador=False)
    if orden == "parar":
        return parar(c)
    if orden == "estado":
        puerto = int(c.get("puerto") or 4750)
        print(f"Backlot está en http://127.0.0.1:{puerto}/" if vivo(puerto) else "Backlot está detenido.")
        return 0
    if orden == "comprobar":
        return comprobar(c)
    if orden == "probar-render":
        return probar_render(c, sys.argv[2:])
    if orden == "servir":
        return subprocess.run([sys.executable, "-m", "backlot", "serve", "--port", str(c.get("puerto") or 4750)], cwd=APP, env=entorno(c)).returncode
    if orden == "entorno":  # for scripts and tests: run any command inside the studio's environment
        return subprocess.run(sys.argv[2:], cwd=APP, env=entorno(c)).returncode
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
