"""Piezas del lanzador que tocan el sistema: accesos directos con ícono, agentes de IA, skill y DreamLite.

Todo funciona igual en Windows, Linux y Mac y solo usa la biblioteca estándar.
"""
from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

import plataforma as PL

AQUI = Path(__file__).resolve().parent
ICONO = AQUI / "icono"
SKILL = AQUI / "skill" / "estudio-jmd"
NOMBRE = "Estudio JMD"


# ---------------------------------------------------------------- accesos directos con ícono

def _python_sin_consola() -> str:
    py = Path(sys.executable)
    if PL.WIN:
        w = py.with_name("pythonw.exe")
        return str(w if w.exists() else py)
    return str(py)


def crear_accesos() -> dict:
    """Escritorio + menú (Windows), Aplicaciones + Escritorio (Mac), menú de aplicaciones + Escritorio (Linux)."""
    lanzador = AQUI / "lanzador.py"
    py = _python_sin_consola()
    hechos = []
    escritorio = Path.home() / "Desktop"
    if PL.WIN:
        icono = ICONO / "icono.ico"
        guion = f'''
$w = New-Object -ComObject WScript.Shell
foreach ($c in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))) {{
  if (-not $c) {{ continue }}
  $a = $w.CreateShortcut((Join-Path $c "{NOMBRE}.lnk"))
  $a.TargetPath = "{py}"
  $a.Arguments = '"{lanzador}"'
  $a.WorkingDirectory = "{AQUI}"
  $a.Description = "Estudio JMD: Backlot, OpenMontage, DreamLite y videos de canciones"
  $a.IconLocation = "{icono}"
  $a.Save()
}}'''
        r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", guion],
                           capture_output=True, text=True, **PL.sin_ventana())
        return {"ok": r.returncode == 0, "donde": ["Escritorio", "menú Inicio"], "error": r.stderr[-300:] if r.returncode else ""}
    if sys.platform == "darwin":
        app = Path.home() / "Applications" / f"{NOMBRE}.app"
        (app / "Contents" / "MacOS").mkdir(parents=True, exist_ok=True)
        (app / "Contents" / "Resources").mkdir(parents=True, exist_ok=True)
        ejec = app / "Contents" / "MacOS" / "estudio-jmd"
        ejec.write_text(f'#!/bin/sh\ncd "{AQUI}"\nexec "{py}" "{lanzador}" >> "{AQUI}/lanzador.log" 2>&1\n', encoding="utf-8")
        ejec.chmod(0o755)
        shutil.copyfile(ICONO / "icono.icns", app / "Contents" / "Resources" / "icono.icns")
        (app / "Contents" / "Info.plist").write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>{NOMBRE}</string><key>CFBundleDisplayName</key><string>{NOMBRE}</string>
<key>CFBundleIdentifier</key><string>online.jmd-learn.estudio</string><key>CFBundleExecutable</key><string>estudio-jmd</string>
<key>CFBundleIconFile</key><string>icono</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string><key>LSUIElement</key><true/>
</dict></plist>
''', encoding="utf-8")
        subprocess.run(["touch", str(app)])   # que el Finder vuelva a leer el ícono
        hechos.append("Aplicaciones")
        if escritorio.is_dir():
            enlace = escritorio / f"{NOMBRE}.app"
            if not enlace.exists():
                try:
                    enlace.symlink_to(app)
                    hechos.append("Escritorio")
                except OSError:
                    pass
            else:
                hechos.append("Escritorio")
        return {"ok": True, "donde": hechos}
    # Linux
    entrada = f"""[Desktop Entry]
Type=Application
Name={NOMBRE}
Comment=Backlot, OpenMontage, DreamLite y videos de canciones
Exec="{py}" "{lanzador}"
Path={AQUI}
Icon={ICONO / 'icono.png'}
Terminal=false
Categories=AudioVideo;Graphics;Education;
"""
    menu = Path.home() / ".local" / "share" / "applications"
    menu.mkdir(parents=True, exist_ok=True)
    for d in [menu] + ([escritorio] if escritorio.is_dir() else []):
        f = d / "estudio-jmd.desktop"
        f.write_text(entrada, encoding="utf-8")
        f.chmod(0o755)
        if d == escritorio:
            subprocess.run(["gio", "set", str(f), "metadata::trusted", "true"], capture_output=True)
        hechos.append("menú de aplicaciones" if d == menu else "Escritorio")
    return {"ok": True, "donde": hechos}


def hay_accesos() -> bool:
    if PL.WIN:
        return (Path.home() / "Desktop" / f"{NOMBRE}.lnk").exists() or (Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs" / f"{NOMBRE}.lnk").exists()
    if sys.platform == "darwin":
        return (Path.home() / "Applications" / f"{NOMBRE}.app" / "Contents" / "Info.plist").exists()
    return (Path.home() / ".local/share/applications/estudio-jmd.desktop").exists()


# ---------------------------------------------------------------- agentes de IA y skill

# agente → (comandos que lo delatan, carpeta de configuración, carpeta de skills, cómo pedirle que use la skill)
AGENTES = {
    "claude":   (["claude"], ".claude", ".claude/skills", 'claude "Usa la skill estudio-jmd: revisa mi instalación y arregla lo que falte"'),
    "deepseek": (["dsh"], ".dsh", ".dsh/skills", 'dsh "Usa la skill estudio-jmd: revisa mi instalación y arregla lo que falte"'),
    "codex":    (["codex"], ".codex", ".codex/skills", 'codex "Usa la skill estudio-jmd: revisa mi instalación y arregla lo que falte"'),
    "opencode": (["opencode"], ".config/opencode", ".config/opencode/skills", 'opencode run "Usa la skill estudio-jmd: revisa mi instalación y arregla lo que falte"'),
    "gemini":   (["gemini"], ".gemini", ".gemini/skills", 'gemini -p "Lee ~/.agents/skills/estudio-jmd/SKILL.md y síguela: revisa mi instalación y arregla lo que falte"'),
    "qwen":     (["qwen"], ".qwen", ".qwen/skills", 'qwen -p "Lee ~/.agents/skills/estudio-jmd/SKILL.md y síguela: revisa mi instalación y arregla lo que falte"'),
}


def _cmd(nombres: list[str]) -> str | None:
    for n in nombres:
        r = shutil.which(n) or (shutil.which(n + ".cmd") if PL.WIN else None)
        if r:
            return r
    return None


def agentes() -> list[dict]:
    h = Path.home()
    salida = []
    for nombre, (cmds, conf, skills, orden) in AGENTES.items():
        ruta = _cmd(cmds)
        if not ruta and not (h / conf).is_dir():
            continue
        dst = h / skills / "estudio-jmd"
        salida.append({"agente": nombre, "comando": ruta, "skill": (dst / "SKILL.md").exists(),
                       "destino": str(dst), "pedido": orden})
    return salida


def instalar_skill() -> dict:
    """Copia la skill a cada agente detectado y a ~/.agents/skills (la leen OpenCode y otros)."""
    h = Path.home()
    destinos = [h / ".agents" / "skills" / "estudio-jmd"] + [Path(a["destino"]) for a in agentes()]
    hechos = {}
    for dst in destinos:
        try:
            if dst.exists():
                shutil.rmtree(dst)   # solo la carpeta de esta skill, que es una copia
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copytree(SKILL, dst)
            (dst / "LANZADOR.txt").write_text(str(AQUI / "lanzador.py") + "\n", encoding="utf-8")
            hechos[str(dst)] = "instalada"
        except OSError as e:
            hechos[str(dst)] = f"error: {e}"
    return hechos


# ---------------------------------------------------------------- DreamLite

DREAMLITE_ZIP = "https://codeload.github.com/davrv93/dreamlite-local/zip/refs/heads/main"
TRABAJO_DL: dict = {"fase": "sin empezar", "log": [], "ok": None}


def instalar_dreamlite(destino: Path, en_fondo: bool = True) -> dict:
    """Baja DreamLite (git si está, si no el zip de GitHub) y corre su instalador (necesita internet y ~9 GB)."""
    def log(t):
        TRABAJO_DL["log"] = (TRABAJO_DL["log"] + [t])[-30:]
        print(t, flush=True)

    def correr():
        try:
            TRABAJO_DL.update(fase="bajando", ok=None, log=[])
            if not (destino / "server.py").exists():
                if shutil.which("git"):
                    log("Clonando davrv93/dreamlite-local…")
                    subprocess.run(["git", "clone", "--depth", "1", "https://github.com/davrv93/dreamlite-local", str(destino)],
                                   check=True, capture_output=True, **PL.sin_ventana())
                else:
                    log("Bajando DreamLite (zip)…")
                    z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(DREAMLITE_ZIP, timeout=300).read()))
                    raiz = z.namelist()[0].split("/")[0] + "/"
                    for n in z.namelist():
                        rel = n[len(raiz):]
                        if not rel or n.endswith("/") or ".." in rel:
                            continue
                        f = destino / rel
                        f.parent.mkdir(parents=True, exist_ok=True)
                        f.write_bytes(z.read(n))
            libre = shutil.disk_usage(destino).free / 1e9
            if libre < 10:
                raise RuntimeError(f"Solo hay {libre:.1f} GB libres: DreamLite necesita unos 10 GB para su modelo.")
            TRABAJO_DL["fase"] = "instalando el modelo (puede tardar 20 min o más)"
            log("Corriendo el instalador de DreamLite…")
            cmd = ["cmd", "/c", "preparar.bat"] if PL.WIN else ["bash", "preparar.sh"]
            p = subprocess.Popen(cmd, cwd=destino, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                 encoding="utf-8", errors="replace", **PL.sin_ventana())
            for linea in p.stdout:
                if linea.strip():
                    log(linea.strip()[:200])
            if p.wait() != 0:
                raise RuntimeError(f"el instalador terminó con código {p.returncode}")
            TRABAJO_DL.update(fase="listo", ok=True)
            log("DreamLite instalado.")
        except Exception as e:  # noqa: BLE001  se muestra al usuario
            TRABAJO_DL.update(fase="error", ok=False)
            log(f"No se pudo instalar DreamLite: {e}")

    if en_fondo:
        threading.Thread(target=correr, daemon=True).start()
    else:
        correr()
    return TRABAJO_DL
