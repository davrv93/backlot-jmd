"""Checks a fresh Backlot JMD install beyond «probar-render». Run it with the studio's environment:

    backlot entorno <python de la instalación> prueba_ci.py

1. A video with a stylized template («Pulso») and one with the editorial ad (a fictional brand of the kit).
2. The studio: starts, serves the library, the keys page and the price lists, saves a (fake) key and reports only its state.
3. The agent: DeepSeek Harness web boots, accepts this folder as a workspace and opens a session.

It writes keys and agent settings, so it only does that part inside a throwaway home (CI, or PRUEBA_HOME_DESECHABLE=1).
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

APP = Path.cwd()
sys.path.insert(0, str(APP))
DESECHABLE = os.environ.get("CI") == "true" or os.environ.get("PRUEBA_HOME_DESECHABLE") == "1"
fallos: list[str] = []


def paso(nombre: str, ok: bool, detalle: str = "") -> None:
    print(f"{'OK ' if ok else 'MAL'} {nombre}{' · ' + detalle if detalle else ''}", flush=True)
    if not ok:
        fallos.append(nombre)


def video(nombre: str, texto: str, idea: str | None, ajustes: dict) -> None:
    from backlot.local import armado

    t = time.time()
    try:
        pid = armado.crear(texto, idea, ajustes)
        e = armado.renderizar_ya(pid)
        mp4 = APP / "projects" / pid / (e.get("mp4") or "x")
        ok = e.get("fase") == "listo" and mp4.is_file() and mp4.stat().st_size > 50_000
        dur = ""
        if ok:
            r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_name,width,height",
                                "-of", "json", str(mp4)], capture_output=True, text=True)
            d = json.loads(r.stdout or "{}")
            flujos = "+".join(s.get("codec_name", "?") for s in d.get("streams", []))
            v = next((s for s in d.get("streams", []) if s.get("width")), {})
            dur = f"{float(d.get('format', {}).get('duration', 0)):.1f} s, {v.get('width')}x{v.get('height')}, {flujos}, "
        paso(nombre, ok, f"{dur}{mp4.stat().st_size // 1024 if mp4.is_file() else 0} KB en {time.time() - t:.0f} s"
             + ("" if ok else " · " + str(e.get("mensaje"))[:300] + " " + " | ".join(e.get("notas") or [])[:300]))
    except Exception as exc:  # noqa: BLE001
        paso(nombre, False, f"{type(exc).__name__}: {exc}"[:400])


def pedir(url: str, cuerpo: dict | None = None) -> tuple[int, bytes]:
    base = url.split("/", 3)[:3]
    pedido = urllib.request.Request(url, data=json.dumps(cuerpo).encode() if cuerpo is not None else None,
                                    headers={"Content-Type": "application/json", "Origin": "/".join(base)})
    try:
        with urllib.request.urlopen(pedido, timeout=60) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read()


def estudio() -> None:
    arrancar = APP / "empaque" / "arrancar.py"
    r = subprocess.run([sys.executable, str(arrancar), "arrancar"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    linea = (r.stdout or "").strip().splitlines()[-1:] or [""]
    paso("El estudio arranca", r.returncode == 0, linea[0])
    if r.returncode != 0:
        print(r.stdout, r.stderr)
        return
    url = linea[0].split()[-1].rstrip("/")
    for ruta, pista in (("/", "Backlot"), ("/claves", "Claves y guía"), ("/local", "<html"), ("/ui/claves.js", "api/claves")):
        codigo, cuerpo = pedir(url + ruta)
        paso(f"GET {ruta}", codigo == 200 and pista.encode() in cuerpo, str(codigo))
    codigo, cuerpo = pedir(url + "/api/local/catalogo")
    paso("Catálogo de ideas", codigo == 200 and len(json.loads(cuerpo).get("ideas", [])) >= 90, f"{len(json.loads(cuerpo).get('ideas', []))} ideas")
    codigo, cuerpo = pedir(url + "/api/local/estilos")
    paso("Estilos de plantilla", codigo == 200, cuerpo[:120].decode("utf-8", "replace"))
    codigo, cuerpo = pedir(url + "/api/servicios")
    listas = json.loads(cuerpo).get("listas", {}) if codigo == 200 else {}
    paso("Precios de OpenRouter", codigo == 200 and bool(listas.get("video")) and bool(listas.get("musica")),
         ", ".join(f"{k}: {len(v)}" for k, v in listas.items()))
    if DESECHABLE:
        falsa = "sk-" + "prueba0de0instalador0" + "0000"
        codigo, cuerpo = pedir(url + "/api/claves/deepseek", {"clave": falsa})
        e = json.loads(cuerpo)
        paso("Guardar clave de DeepSeek", codigo == 200 and e["deepseek"]["configurada"] and falsa.encode() not in cuerpo, str(e.get("deepseek")))
        codigo, cuerpo = pedir(url + "/api/claves/openrouter", {"clave": "sk-or-v1-" + "prueba0de0instalador0000"})
        e = json.loads(cuerpo)
        paso("Guardar clave de OpenRouter", codigo == 200 and e["openrouter"]["configurada"], str(e.get("openrouter")))
        codigo, cuerpo = pedir(url + "/api/claves/deepseek/probar", {})
        paso("Probar clave falsa da un no claro", codigo == 200 and json.loads(cuerpo).get("ok") is False, json.loads(cuerpo).get("detalle", ""))
        # The agent, through the same route the board uses.
        t = time.time()
        codigo, cuerpo = pedir(url + "/api/agente")
        paso("Agente instalado", codigo == 200 and json.loads(cuerpo).get("disponible") is True, cuerpo.decode()[:160])
        codigo, cuerpo = pedir(url + "/api/agente/iniciar", {})
        ok = codigo == 200 and json.loads(cuerpo).get("url", "").startswith("http://127.0.0.1:")
        paso("DeepSeek Harness web arranca y toma la carpeta", ok, f"{codigo} en {time.time() - t:.0f} s" + ("" if ok else " " + cuerpo.decode("utf-8", "replace")[:300]))
        if ok:
            # Through the server, as the board does: it holds the agent's session cookie (the private link is its own).
            from lib.checkpoint import init_project

            init_project("prueba-agente", title="Prueba del agente", pipeline_type="animated-explainer")
            codigo, cuerpo = pedir(url + "/api/project/prueba-agente/agente/mensaje", {"texto": "Hola, esto es una prueba del instalador."})
            paso("El agente abre una sesión y recibe el mensaje", codigo == 200, f"{codigo} {cuerpo.decode('utf-8', 'replace')[:200]}")
            c, vistos, fin = {}, [], time.time() + 45  # a freshly started agent takes a few seconds to log the turn
            while time.time() < fin and not vistos:
                time.sleep(2)
                codigo, cuerpo = pedir(url + "/api/project/prueba-agente/agente")
                c = json.loads(cuerpo) if codigo == 200 else {}
                vistos = [m for m in c.get("mensajes", []) if m.get("rol") == "tu"]
            paso("El tablero lee la conversación del agente", c.get("conectado") is True and not c.get("error") and bool(vistos),
                 f"conectado={c.get('conectado')} mensajes={len(c.get('mensajes', []))} error={c.get('error')}")
        for nombre in ("deepseek", "openrouter"):
            pedir(url + f"/api/claves/{nombre}/quitar", {})
    r = subprocess.run([sys.executable, str(arrancar), "parar"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    paso("El estudio se detiene", "detenido" in (r.stdout or ""), (r.stdout or "").strip()[-80:])


if __name__ == "__main__":
    que = sys.argv[1:] or ["videos", "estudio"]
    if "videos" in que:
        video("Video con plantilla «Pulso»", "5 consejos para vender más por WhatsApp", None,
              {"estilo": "pulso", "voz": {"activa": True, "motor": "piper"}})
        video("Video con plantilla «Láminas»", "tutorial de cómo preparar una limonada en 3 pasos", None,
              {"estilo": "laminas", "voz": {"activa": True, "motor": "piper"}})
        video("Anuncio editorial (marca del kit)", "anuncio del perfume Noir Atelier", "pro-editorial", {"producto": "noir-atelier"})
    if "estudio" in que:
        estudio()
    print("\nTODO BIEN" if not fallos else "\nFALLARON: " + "; ".join(fallos))
    sys.exit(1 if fallos else 0)
