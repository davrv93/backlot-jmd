#!/usr/bin/env python3
"""Backlot JMD (desktop): second half of the installer. Same code on macOS, Windows and Linux.

instalar.sh / instalar.ps1 do the minimum their system needs: unpack the app, fetch uv, create app/.venv and install
the Python packages. Then they run this file with that Python. Standard library only.

    python empaque/preparar.py --raiz <carpeta de instalación> [--sin-agente]

What it puts under <raiz>/herramientas (nothing outside the installation folder, except the shortcuts):
    node/        Node.js (pinned, SHA-256 checked): HyperFrames and DeepSeek Harness run on it
    npm/         HyperFrames (the renderer), ffmpeg and ffprobe
    bin/         ffmpeg and ffprobe, where the app finds them
    navegador/   chrome-headless-shell, the browser HyperFrames renders with (never shows a window)
    dsh/         DeepSeek Harness, the agent that moves a production from stage to stage (skip with --sin-agente)
and under <raiz>/modelos: two Spanish Piper voices and the multilingual-e5-small embeddings (SHA-256 checked).

Every step is skipped when its result is already there, so running the installer again is how you update or repair.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tarfile
import time
import urllib.request
import zipfile
from pathlib import Path

NODE = "24.22.2"   # DeepSeek Harness needs >= 24.9; HyperFrames needs >= 22
NODE_SHA = {
    "darwin-arm64.tar.gz": "aa9549349e47dffaa42dcf95d6e06ade8c4bdafc980979883b88767670df385a",
    "darwin-x64.tar.gz": "d5e336d588c45be0c37dbd52cc29895593009ca4997a77a1fd02815131ed0e52",
    "linux-arm64.tar.gz": "95c264150aceb7f3437a29fd6984924f5f8d1511ea3cbd6c508b83f6c555dae2",
    "linux-x64.tar.gz": "361718c444e49af2ca5a110c83ba6a8901143f23ab285ebbef0341f391f482a9",
    "win-x64.zip": "ca1bff5d8ead13c9f2ea404a176db46bd430704d5b5113734049fa365e7799e2",
}
PAQUETES = ["hyperframes@0.9.75", "ffmpeg-static@5.3.0", "ffprobe-static@3.1.0"]
DSH = "0.2.1-rc.3"   # the version Backlot's agent bar was written against (backlot/agente.py, PROBADA)
_P = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/es"
_E = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78"
MODELOS = [  # (sha256, path under <raiz>/modelos, url) — same files and hashes as the students' web image
    ("3ef40a71ea63852cd8ab7e6fa7d2ecdcfa67a0b47c9c48e3f10e02ee02083ea0", "piper/es_MX-claude-high.onnx", f"{_P}/es_MX/claude/high/es_MX-claude-high.onnx"),
    ("1afc81f703c0e4cb3b4d7c0dca096b8b54a98806807f0170cf5eb5557723c12d", "piper/es_MX-claude-high.onnx.json", f"{_P}/es_MX/claude/high/es_MX-claude-high.onnx.json"),
    ("7ceb1fc0dab349418c5b54a639ae9ee595212d7c9ea422220d8419163d5cc985", "piper/es_AR-daniela-high.onnx", f"{_P}/es_AR/daniela/high/es_AR-daniela-high.onnx"),
    ("aedbf69647e1d754c62ecf8e0366ca5f16af3e768e3c6b5329af6eb6bde3852b", "piper/es_AR-daniela-high.onnx.json", f"{_P}/es_AR/daniela/high/es_AR-daniela-high.onnx.json"),
    ("f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193", "multilingual-e5-small/model_quantized.onnx", f"{_E}/onnx/model_quantized.onnx"),
    ("0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39", "multilingual-e5-small/tokenizer.json", f"{_E}/tokenizer.json"),
    ("cb99455288675345e1a4f411438d5d0adbba5fbd3a67ea4fb03c015433b996c1", "multilingual-e5-small/config.json", f"{_E}/config.json"),
]
E5_LICENCIA = ("multilingual-e5-small: MIT License, Copyright (c) Microsoft Corporation (intfloat/multilingual-e5-small).\n"
               "ONNX int8 export: Xenova/multilingual-e5-small.\n")
ENV_NUEVO = """# Claves de este estudio. Este archivo no se comparte ni se sube a ningún lado.
# Se llenan desde la página «Claves y guía» de Backlot. Toda la generación de pago sale por OpenRouter.
OPENMONTAGE_SOLO_PROVEEDOR=openrouter
"""
WIN = os.name == "nt"
MAC = sys.platform == "darwin"
RESUMEN: list[tuple[str, str, str]] = []


def decir(texto: str) -> None:
    print(texto, flush=True)


def paso(nombre: str, estado: str, detalle: str = "") -> None:
    RESUMEN.append((nombre, estado, detalle))
    decir(f"  {'✓' if estado != 'falló' else '✗'} {nombre}: {estado}{' · ' + detalle if detalle else ''}")


def arquitectura() -> str:
    m = platform.machine().lower()
    if m in ("arm64", "aarch64"):
        return "arm64"
    if m in ("x86_64", "amd64"):
        return "x64"
    raise SystemExit(f"Procesador no soportado: {platform.machine()}. Backlot JMD necesita 64 bits (Intel/AMD o Apple Silicon).")


def sha256(ruta: Path) -> str:
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for trozo in iter(lambda: f.read(1 << 20), b""):
            h.update(trozo)
    return h.hexdigest()


def descargar(url: str, destino: Path, sha: str | None, intentos: int = 4) -> None:
    """Download to <destino>.parcial, check the hash, then move into place. Resumes nothing; retries whole files."""
    if destino.is_file() and (sha is None or sha256(destino) == sha):
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_name(destino.name + ".parcial")
    ultimo: Exception | None = None
    for n in range(intentos):
        try:
            pedido = urllib.request.Request(url, headers={"User-Agent": "backlot-instalador/1.0"})
            with urllib.request.urlopen(pedido, timeout=60) as r, open(parcial, "wb") as f:
                total = int(r.headers.get("Content-Length") or 0)
                hecho, marca = 0, time.time()
                while True:
                    trozo = r.read(1 << 18)
                    if not trozo:
                        break
                    f.write(trozo)
                    hecho += len(trozo)
                    if total > 20e6 and time.time() - marca > 5:
                        marca = time.time()
                        decir(f"      {destino.name}: {hecho / 1e6:.0f} de {total / 1e6:.0f} MB")
            if sha is not None and sha256(parcial) != sha:
                raise OSError(f"{destino.name} llegó alterado (su huella SHA-256 no coincide)")
            parcial.replace(destino)
            return
        except (OSError, ValueError) as exc:
            ultimo = exc
            parcial.unlink(missing_ok=True)
            time.sleep(3 * (n + 1))
    raise SystemExit(f"No se pudo descargar {url}: {ultimo}. Revisa tu internet y vuelve a correr el instalador.")


def correr(orden: list[str], *, env: dict | None = None, cwd: Path | None = None, espera: int = 1800, callado: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run([str(x) for x in orden], env=env, cwd=cwd, timeout=espera, text=True, encoding="utf-8", errors="replace",
                          stdout=subprocess.PIPE if callado else None, stderr=subprocess.STDOUT if callado else None)


def unir_repetidos(carpeta: Path, minimo: int = 2048) -> int:
    """Replace identical files with hard links to one copy and return the bytes saved. DeepSeek Harness ships the same
    library inside ~50 of its packages (hundreds of MB). A file that cannot be linked is simply left as it is."""
    vistos: dict[tuple[int, str], Path] = {}
    ahorro = 0
    for ruta in carpeta.rglob("*"):
        try:
            if ruta.is_symlink() or not ruta.is_file():
                continue
            peso = ruta.stat().st_size
            if peso < minimo:
                continue
            primero = vistos.setdefault((peso, sha256(ruta)), ruta)
            if primero is ruta or os.path.samefile(primero, ruta):
                continue
            enlace = ruta.with_name(ruta.name + ".enlace")
            try:
                os.link(primero, enlace)
                os.replace(enlace, ruta)
                ahorro += peso
            except OSError:
                enlace.unlink(missing_ok=True)
        except OSError:
            continue
    return ahorro


class Instalacion:
    def __init__(self, raiz: Path) -> None:
        self.raiz = raiz
        self.app = raiz / "app"
        self.h = raiz / "herramientas"
        self.modelos = raiz / "modelos"
        self.node_dir = self.h / "node"
        self.node = self.node_dir / ("node.exe" if WIN else "bin/node")
        self.npm_cli = self.node_dir / ("node_modules" if WIN else "lib/node_modules") / "npm" / "bin" / "npm-cli.js"
        self.npm = self.h / "npm"
        self.bin = self.h / "bin"
        self.navegador = self.h / "navegador"
        self.dsh = self.h / "dsh"
        self.hf_cli = self.npm / "node_modules" / "hyperframes" / "bin" / "hyperframes.mjs"
        self.dsh_cli = self.dsh / "node_modules" / "@deepseek-ai" / "dsh" / "lib" / "bin.js"
        self.exe = ".exe" if WIN else ""

    def env(self) -> dict:
        e = dict(os.environ)
        e["PATH"] = os.pathsep.join([str(self.bin), str(self.node.parent), e.get("PATH", "")])
        e.update(npm_config_cache=str(self.h / "cache-npm"), npm_config_update_notifier="false", npm_config_fund="false",
                 npm_config_audit="false", HYPERFRAMES_CACHE_DIR=str(self.navegador), HYPERFRAMES_NO_TELEMETRY="1",
                 HYPERFRAMES_NO_UPDATE_CHECK="1", DO_NOT_TRACK="1", DSH_TELEMETRY_DISABLED="1", PYTHONUTF8="1")
        return e

    def npm_instalar(self, prefijo: Path, paquetes: list[str], extra: list[str] = ()) -> None:
        ultimo = ""
        for n in range(3):  # hundreds of packages: a dropped connection is common, and the npm cache resumes
            r = correr([self.node, self.npm_cli, "install", "--prefix", prefijo, "--omit=dev", "--no-audit", "--no-fund",
                        "--fetch-retries=5", "--fetch-retry-mintimeout=2000", "--fetch-timeout=120000", "--loglevel=error",
                        *extra, *paquetes], env=self.env(), espera=3600)
            if r.returncode == 0:
                return
            ultimo = (r.stdout or "")[-600:]
            decir(f"      npm falló; reintento {n + 1} de 3")
            time.sleep(5)
        raise SystemExit("npm no pudo instalar " + " ".join(paquetes) + ":\n" + ultimo)

    # ── Steps ────────────────────────────────────────────────────────────────
    def paso_node(self) -> None:
        marca = self.node_dir / ".version"
        if self.node.is_file() and marca.is_file() and marca.read_text().strip() == NODE:
            return paso("Node.js", "ya estaba", NODE)
        sistema = "win" if WIN else "darwin" if MAC else "linux"
        sufijo = f"{sistema}-{arquitectura()}" + (".zip" if WIN else ".tar.gz")
        if sufijo not in NODE_SHA:
            raise SystemExit(f"No hay Node.js fijado para {sufijo}.")
        archivo = self.h / f"node-v{NODE}-{sufijo}"
        descargar(f"https://nodejs.org/dist/v{NODE}/node-v{NODE}-{sufijo}", archivo, NODE_SHA[sufijo])
        tmp = self.h / "node.nuevo"
        shutil.rmtree(tmp, ignore_errors=True)
        if WIN:
            with zipfile.ZipFile(archivo) as z:
                z.extractall(tmp)
        else:
            with tarfile.open(archivo) as t:
                t.extractall(tmp, filter="fully_trusted")  # keeps the symlinks and exec bits of the official tarball
        shutil.rmtree(self.node_dir, ignore_errors=True)
        next(tmp.iterdir()).rename(self.node_dir)
        shutil.rmtree(tmp, ignore_errors=True)
        archivo.unlink(missing_ok=True)
        marca.write_text(NODE)
        v = correr([self.node, "--version"]).stdout.strip()
        if v != f"v{NODE}":
            raise SystemExit(f"Node.js no arranca en esta computadora (respondió «{v}»).")
        paso("Node.js", "instalado", NODE)

    def paso_render(self) -> None:
        marca = self.npm / ".paquetes"
        firma = " ".join(PAQUETES)
        if not (self.hf_cli.is_file() and marca.is_file() and marca.read_text().strip() == firma):
            self.npm.mkdir(parents=True, exist_ok=True)
            self.npm_instalar(self.npm, PAQUETES)
            marca.write_text(firma)
            estado = "instalado"
        else:
            estado = "ya estaba"
        v = correr([self.node, self.hf_cli, "--version"], env=self.env()).stdout.strip().splitlines()[-1:]
        paso("HyperFrames (render)", estado, v[0] if v else "")
        # ffmpeg and ffprobe: one copy where the app looks for them (PATH of the launcher).
        self.bin.mkdir(parents=True, exist_ok=True)
        for nombre, expr in (("ffmpeg", "require('ffmpeg-static')"), ("ffprobe", "require('ffprobe-static').path")):
            destino = self.bin / (nombre + self.exe)
            origen = correr([self.node, "-e", f"process.stdout.write(String({expr}))"], cwd=self.npm, env=self.env()).stdout.strip()
            if not origen or not Path(origen).is_file():
                raise SystemExit(f"El paquete de {nombre} no trae un binario para esta computadora.")
            if not destino.is_file() or destino.stat().st_size != Path(origen).stat().st_size:
                shutil.copy2(origen, destino)
                if not WIN:
                    destino.chmod(0o755)
            r = correr([destino, "-version"])
            if r.returncode != 0:
                raise SystemExit(f"{nombre} no arranca en esta computadora:\n{(r.stdout or '')[-300:]}")
        paso("ffmpeg y ffprobe", "listos", correr([self.bin / ("ffmpeg" + self.exe), "-version"]).stdout.split("\n")[0][:60])

    def ruta_navegador(self) -> str | None:
        """The package's own chrome-headless-shell. Never the Chrome installed on the computer: HyperFrames would pick
        it when present, and a render must not open or depend on the person's browser."""
        nombre = "chrome-headless-shell" + self.exe
        hallados = sorted(p for p in self.navegador.rglob(nombre) if p.is_file())
        return str(hallados[-1]) if hallados else None

    def paso_navegador(self) -> str:
        ruta = self.ruta_navegador()
        if ruta:
            paso("Navegador de render", "ya estaba")
            return ruta
        decir("      bajando el navegador de render (unos 100 MB)…")
        # --force: download the headless shell into our folder even if a Chrome is already installed on the system.
        r = correr([self.node, self.hf_cli, "browser", "ensure", "--force"], env=self.env(), cwd=self.h, espera=1800)
        ruta = self.ruta_navegador()
        if not ruta:
            raise SystemExit("No se pudo instalar el navegador de render:\n" + (r.stdout or "")[-600:])
        paso("Navegador de render", "instalado", "chrome-headless-shell (sin ventana)")
        return ruta

    def paso_modelos(self) -> None:
        faltaban = 0
        for sha, rel, url in MODELOS:
            destino = self.modelos / rel
            if not destino.is_file():
                faltaban += 1
                decir(f"      bajando {rel}…")
            descargar(url, destino, sha)
        (self.modelos / "multilingual-e5-small" / "LICENSE").write_text(E5_LICENCIA, encoding="utf-8")
        paso("Voces (Piper) y buscador de ideas", "instalados" if faltaban else "ya estaban", "2 voces en español, sin internet")

    def paso_fuentes(self) -> None:
        """The editorial ad uses Didot and Futura. They belong to Apple and are not redistributed: on a Mac they are
        copied from the system; elsewhere two open-licence faces (Bodoni Moda, Jost; SIL OFL) take their file names."""
        destino = self.app / "tools" / "video" / "templates" / "editorial-producto" / "assets" / "fonts"
        if not destino.parent.is_dir():
            return
        destino.mkdir(parents=True, exist_ok=True)
        libres = self.app / "empaque" / "fuentes-libres"
        origen = "ya estaban"
        for nombre, libre in (("Didot.ttc", "BodoniModa.ttf"), ("Futura.ttc", "Jost.ttf")):
            if (destino / nombre).is_file():
                continue
            sistema = Path("/System/Library/Fonts/Supplemental") / nombre
            if MAC and sistema.is_file():
                shutil.copyfile(sistema, destino / nombre)  # copy2 would also copy the system file's flags, which is not allowed
                origen = "las de este Mac"
            elif (libres / libre).is_file():
                shutil.copyfile(libres / libre, destino / nombre)
                origen = "tipografías libres (Bodoni Moda y Jost)"
            else:
                origen = "faltan: el anuncio editorial usará las del sistema"
        paso("Tipografías del anuncio editorial", origen)

    def paso_capas(self) -> None:
        capas = self.app / "backlot" / "local" / "capas_js"
        if not (capas / "package.json").is_file():
            return
        if not (capas / "node_modules").is_dir():
            r = correr([self.node, self.npm_cli, "install", "--silent", "--no-audit", "--no-fund"], cwd=capas, env=self.env(), espera=900)
            if r.returncode != 0:
                return paso("Recorte de fotos de producto", "pendiente", "se instalará la primera vez que lo uses")
        paso("Recorte de fotos de producto", "listo")

    def paso_agente(self) -> bool:
        marca = self.dsh / ".version"
        if self.dsh_cli.is_file() and marca.is_file() and marca.read_text().strip() == DSH:
            paso("DeepSeek Harness (agente)", "ya estaba", DSH)
            return True
        decir("      bajando DeepSeek Harness (unos 250 MB; puede tardar varios minutos)…")
        self.dsh.mkdir(parents=True, exist_ok=True)
        # --ignore-scripts: one dependency tries to compile with CMake when its postinstall cannot load its binary;
        # the native binaries already come as optional packages and are picked by platform.
        self.npm_instalar(self.dsh, [f"@deepseek-ai/dsh@{DSH}"], ["--ignore-scripts"])
        nm = self.dsh / "node_modules"
        # Not used by Backlot: the Office preview (LibreOffice in WASM, ~150 MB) and speech recognition.
        for sobra in [*(nm / "@deepseek-ai").glob("libreoffice-kit-*"), *nm.glob("sherpa-onnx*")]:
            shutil.rmtree(sobra, ignore_errors=True)
        r = correr([self.node, self.dsh_cli, "--version"], env=self.env(), espera=120)
        v = (r.stdout or "").strip().splitlines()[-1:] or [""]
        if r.returncode != 0 or v[0] != DSH:
            paso("DeepSeek Harness (agente)", "falló", "no arranca aquí: " + (r.stdout or "")[-200:].replace("\n", " "))
            return False
        ahorro = unir_repetidos(nm)
        r = correr([self.node, self.dsh_cli, "--version"], env=self.env(), espera=120)  # still starts after linking
        if r.returncode != 0:
            paso("DeepSeek Harness (agente)", "falló", "no arranca aquí: " + (r.stdout or "")[-200:].replace("\n", " "))
            return False
        marca.write_text(DSH)
        paso("DeepSeek Harness (agente)", "instalado", f"{DSH} · {ahorro / 1e6:.0f} MB ahorrados en copias repetidas")
        return True

    def paso_env(self) -> None:
        env = self.app / ".env"
        if not env.is_file():
            fd = os.open(env, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(ENV_NUEVO)
        (self.app / "projects").mkdir(exist_ok=True)

    def escribir_config(self, navegador: str, agente: bool) -> None:
        version = (self.app / "empaque" / "VERSION").read_text().strip() if (self.app / "empaque" / "VERSION").is_file() else "dev"
        datos = {"version": version, "node": str(self.node), "hyperframes": str(self.hf_cli), "navegador": navegador,
                 "dsh": str(self.dsh_cli) if agente else None, "puerto": 4750, "instalado": time.strftime("%Y-%m-%d %H:%M")}
        (self.h / "config.json").write_text(json.dumps(datos, indent=1), encoding="utf-8")

    # ── Launchers ────────────────────────────────────────────────────────────
    def paso_estudio(self) -> None:
        """Ícono «Estudio JMD» (lanzador con Backlot, OpenMontage, DreamLite y canciones) y la skill para los agentes."""
        lanzador = self.app / "lanzador" / "lanzador.py"
        if not lanzador.is_file() or os.environ.get("BACKLOT_SIN_ACCESOS") == "1":
            return
        py = self.app / ".venv" / ("Scripts/python.exe" if WIN else "bin/python")
        for orden, nombre in (("accesos", "Ícono Estudio JMD"), ("instalar-skill", "Skill estudio-jmd")):
            r = correr([py, lanzador, orden], espera=120)
            paso(nombre, "listo" if r.returncode == 0 else "pendiente", "Escritorio y menú" if orden == "accesos" else "agentes de IA detectados")

    def paso_accesos(self) -> None:
        py = self.app / ".venv" / ("Scripts/python.exe" if WIN else "bin/python")
        arrancar = self.app / "empaque" / "arrancar.py"
        solo_comando = os.environ.get("BACKLOT_SIN_ACCESOS") == "1"  # tests and automated installs: no shortcuts
        if WIN:
            cmd = self.raiz / "Backlot.cmd"
            # chcp 65001: cmd reads this file as UTF-8, so a user folder with tildes («C:\\Users\\José») still resolves.
            cmd.write_text(f'@echo off\r\nchcp 65001 >nul\r\nsetlocal\r\nset PYTHONUTF8=1\r\n"{py}" "{arrancar}" %*\r\n', encoding="utf-8")
            if solo_comando:
                return paso("Lanzador", "creado", str(cmd))
            icono = self.app / "empaque" / "backlot.ico"
            guion = f'''
$w = New-Object -ComObject WScript.Shell
foreach ($carpeta in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {{
  if (-not $carpeta) {{ continue }}
  $a = $w.CreateShortcut((Join-Path $carpeta "Backlot JMD.lnk"))
  $a.TargetPath = "{cmd}"
  $a.WorkingDirectory = "{self.raiz}"
  $a.WindowStyle = 7
  $a.Description = "Backlot JMD: crea videos en tu computadora"
  if (Test-Path "{icono}") {{ $a.IconLocation = "{icono}" }}
  $a.Save()
}}
'''
            r = correr(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", guion], espera=120)
            paso("Accesos directos", "creados" if r.returncode == 0 else "pendientes",
                 "Escritorio y menú Inicio" if r.returncode == 0 else f"abre {cmd}")
            return
        lanzador = self.raiz / "backlot"
        lanzador.write_text(f'#!/bin/sh\n# Backlot JMD. Uso: backlot [abrir|parar|estado|comprobar|servir]\nexport PYTHONUTF8=1\nexec "{py}" "{arrancar}" "$@"\n', encoding="utf-8")
        lanzador.chmod(0o755)
        if not MAC or solo_comando:
            return paso("Lanzador", "creado", str(lanzador))
        app = Path.home() / "Applications" / "Backlot JMD.app"
        (app / "Contents" / "MacOS").mkdir(parents=True, exist_ok=True)
        (app / "Contents" / "Resources").mkdir(parents=True, exist_ok=True)
        ejecutable = app / "Contents" / "MacOS" / "backlot-jmd"
        ejecutable.write_text(f'#!/bin/sh\nexec "{lanzador}" abrir\n', encoding="utf-8")
        ejecutable.chmod(0o755)
        icono = self.app / "empaque" / "backlot.icns"
        if icono.is_file():
            shutil.copy2(icono, app / "Contents" / "Resources" / "backlot.icns")
        (app / "Contents" / "Info.plist").write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Backlot JMD</string>
<key>CFBundleDisplayName</key><string>Backlot JMD</string>
<key>CFBundleIdentifier</key><string>online.jmd-learn.backlot</string>
<key>CFBundleExecutable</key><string>backlot-jmd</string>
<key>CFBundleIconFile</key><string>backlot</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSUIElement</key><true/>
</dict></plist>
''', encoding="utf-8")
        paso("Aplicación", "creada", "«Backlot JMD» en tu carpeta Aplicaciones (la de tu usuario)")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raiz", required=True, type=Path)
    ap.add_argument("--sin-agente", action="store_true", help="no instala DeepSeek Harness (ahorra ~600 MB)")
    a = ap.parse_args()
    ins = Instalacion(a.raiz.resolve())
    if not (ins.app / "backlot" / "__main__.py").is_file():
        raise SystemExit(f"No encuentro la aplicación en {ins.app}.")
    ins.h.mkdir(parents=True, exist_ok=True)
    # The voice engine (espeak-ng, inside Piper) keeps its data path in a 160-character buffer: a longer one is cut
    # and every voice fails with «Error processing file …/phontab». Stop here instead, with something the person can do.
    voz = ins.app / ".venv" / ("Lib" if WIN else "lib/python3.12") / "site-packages" / "piper" / "espeak-ng-data" / "phontab"
    if len(str(voz)) > 155:
        raise SystemExit(f"La carpeta de instalación es demasiado larga para las voces ({len(str(ins.raiz))} letras):\n  {ins.raiz}\n"
                         "Instala en una carpeta más corta: define BACKLOT_RAIZ (por ejemplo C:\\BacklotJMD o ~/BacklotJMD) y vuelve a correr el instalador.")
    libre = shutil.disk_usage(ins.raiz).free / 1e9
    if libre < 3:
        raise SystemExit(f"Quedan {libre:.1f} GB libres y la instalación necesita unos 3 GB. Libera espacio y vuelve a intentarlo.")
    decir("Preparando Backlot JMD…")
    ins.paso_node()
    ins.paso_render()
    navegador = ins.paso_navegador()
    ins.paso_modelos()
    ins.paso_fuentes()
    ins.paso_capas()
    agente = False if a.sin_agente else ins.paso_agente()
    if a.sin_agente:
        paso("DeepSeek Harness (agente)", "omitido", "pediste instalar sin agente")
    ins.paso_env()
    ins.escribir_config(navegador, agente)
    ins.paso_accesos()
    ins.paso_estudio()
    shutil.rmtree(ins.h / "cache-npm", ignore_errors=True)
    r = correr([sys.executable, ins.app / "empaque" / "arrancar.py", "comprobar"], callado=False, espera=600)
    return r.returncode


if __name__ == "__main__":
    sys.exit(main())
