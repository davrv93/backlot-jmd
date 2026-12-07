#!/usr/bin/env python3
"""Plantilla de karaoke para HyperFrames (sin internet, sin IA, solo biblioteca estándar).

    python3 plantilla_karaoke.py --cancion cancion.wav --letra letra.txt --titulo "Mi canción" \
        --salida proyecto/ [--desde S --hasta S] [--render]

letra.txt: una línea por verso, «m:ss texto» o «m:ss.d texto». Una línea con solo «m:ss»
marca que desde ahí no hay letra (instrumental). Progreso: una línea JSON por fase en stdout.
"""
from __future__ import annotations

import argparse
import html
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import plataforma as PL  # noqa: E402  capa Windows / Linux / Mac
import sys
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
GSAP = AQUI / "assets" / "gsap.min.js"
HF = "hyperframes@0.10.6"
W, H, FPS = 1920, 1080, 30
TITULO_DUR = 2.0
FUENTE = "'Avenir Next', 'Segoe UI', 'Helvetica Neue', 'Liberation Sans', Arial, sans-serif"


def avisar(**kw) -> None:
    print(json.dumps(kw, ensure_ascii=False), flush=True)


def fallar(msg: str, codigo: int = 1) -> None:
    avisar(fase="error", mensaje=msg)
    sys.exit(codigo)


# ------------------------------------------------------------------ letra ---
RE_LINEA = re.compile(r"^\s*(\d+):(\d{1,2}(?:[.,]\d+)?)\s*(.*)$")


def leer_letra(ruta: Path) -> list[tuple[float, str]]:
    filas = []
    for n, crudo in enumerate(ruta.read_text(encoding="utf-8").splitlines(), 1):
        if not crudo.strip() or crudo.lstrip().startswith("#"):
            continue
        m = RE_LINEA.match(crudo)
        if not m:
            fallar(f"letra.txt línea {n}: se esperaba «m:ss texto», vino «{crudo.strip()}»")
        t = int(m.group(1)) * 60 + float(m.group(2).replace(",", "."))
        filas.append((t, m.group(3).strip()))
    filas.sort(key=lambda f: f[0])
    if not any(txt for _, txt in filas):
        fallar("letra.txt no tiene ningún verso con texto")
    return filas


def silabas(palabra: str) -> int:
    p = re.sub(r"[^a-záéíóúüñ]", "", palabra.lower())
    grupos = re.findall(r"[aeiouáéíóúü]+", p)
    return max(1, len(grupos)) if p else 1


def versos(filas, dur: float) -> list[dict]:
    """[(t, texto)] -> versos con inicio, fin y tiempos por palabra."""
    out = []
    for i, (t0, txt) in enumerate(filas):
        t1 = filas[i + 1][0] if i + 1 < len(filas) else dur
        t1 = min(t1, dur)
        if not txt or t1 - t0 < 0.2 or t0 >= dur:
            continue
        palabras = txt.split()
        pesos = [silabas(p) for p in palabras]
        largo = t1 - t0
        # se canta dentro del verso; si el verso es muy largo (silencio al final) no estiramos de más
        canto = min(largo * 0.94, sum(pesos) * 0.5 + 0.8)
        canto = max(canto, min(largo, 0.3 * len(palabras)))
        tiempos, cur = [], t0
        for p, w in zip(palabras, pesos):
            d = canto * w / sum(pesos)
            tiempos.append((round(cur, 3), round(d, 3)))
            cur += d
        out.append({"t0": round(t0, 3), "t1": round(t1, 3), "palabras": palabras, "tiempos": tiempos})
    return out


def recortar(filas, desde: float, hasta: float | None):
    """Desplaza la letra al recorte [desde, hasta]."""
    if not desde and hasta is None:
        return filas
    nuevas = []
    previa = None
    for t, txt in filas:
        if t < desde:
            previa = (0.0, txt)
            continue
        if hasta is not None and t >= hasta:
            break
        if previa is not None:
            if t - desde > 0.05:
                nuevas.append(previa)
            previa = None
        nuevas.append((round(t - desde, 3), txt))
    if previa is not None:
        nuevas.append(previa)
    return nuevas


# ------------------------------------------------------------------ audio ---
def requiere(binario: str) -> str:
    ruta = PL.herramienta(binario)
    if not ruta:
        fallar(f"falta {binario} en el PATH")
    return ruta


def duracion(ruta: Path) -> float:
    r = subprocess.run([requiere("ffprobe"), "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", str(ruta)], capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        fallar(f"ffprobe no pudo leer la duración de {ruta.name}")
    return 0.0


def convertir(cancion: Path, destino: Path, desde: float, hasta: float | None) -> None:
    cmd = [requiere("ffmpeg"), "-y", "-v", "error"]
    if desde:
        cmd += ["-ss", f"{desde:.3f}"]
    cmd += ["-i", str(cancion)]
    if hasta is not None:
        cmd += ["-t", f"{hasta - desde:.3f}"]
    cmd += ["-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", str(destino)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0 or not destino.exists():
        fallar("ffmpeg no pudo convertir el audio: " + r.stderr.strip()[-300:])


# ----------------------------------------------------------------- fondo ---
def fondo_html(dur: float) -> tuple[str, str]:
    rnd = random.Random(11)
    piezas, js = [], []
    bandas = [("#6d5bd0", -18, 260, 0.30), ("#2b8fb8", 12, 640, 0.26), ("#c0618a", -6, 900, 0.18)]
    for i, (color, rot, y, op) in enumerate(bandas):
        piezas.append(
            f'<div class="banda" id="banda{i}" style="top:{y - 260}px;transform:rotate({rot}deg);opacity:{op};'
            f'background:linear-gradient(90deg,transparent 0%,{color} 35%,{color} 55%,transparent 100%)"></div>')
        js.append(f"tl.fromTo('#banda{i}',{{x:{-160 + i * 90}}},{{x:{160 - i * 70},duration:{dur / 2:.2f},"
                  f"ease:'sine.inOut',yoyo:true,repeat:1,immediateRender:false}},0);")
    paleta = ["255,214,150", "160,200,255", "230,170,220", "190,240,230"]
    for i in range(16):
        r = rnd.randint(40, 170)
        x, y = rnd.randint(-80, W - 40), rnd.randint(-60, H - 60)
        c = paleta[i % len(paleta)]
        a = round(rnd.uniform(0.10, 0.26), 2)
        piezas.append(
            f'<div class="bokeh" id="bk{i}" style="left:{x}px;top:{y}px;width:{2 * r}px;height:{2 * r}px;'
            f'background:radial-gradient(circle,rgba({c},{a}) 0%,rgba({c},{a * 0.55:.3f}) 45%,rgba({c},0) 70%)"></div>')
        dx, dy = rnd.randint(-90, 90), rnd.randint(-70, 30)
        per = rnd.uniform(5.5, 11.0)
        rep = max(1, int(dur / per))
        js.append(f"tl.fromTo('#bk{i}',{{x:0,y:0}},{{x:{dx},y:{dy},duration:{per:.2f},ease:'sine.inOut',"
                  f"yoyo:true,repeat:{rep},immediateRender:false}},{rnd.uniform(0, 1.5):.2f});")
    return "\n      ".join(piezas), "\n      ".join(js)


# ------------------------------------------------------------------ html ---
def tam_fuente(texto: str, base: int, ancho: int = 1680) -> int:
    return int(min(base, ancho / (max(len(texto), 1) * 0.56)))


def palabras_html(v: dict, clase: str) -> str:
    out = []
    for j, p in enumerate(v["palabras"]):
        e = html.escape(p)
        if clase == "actual":
            out.append(f'<span class="w k">{e}</span>')
        else:
            out.append(f'<span class="w">{e}</span>')
    return " ".join(out)


def construir(vs: list[dict], titulo: str, dur: float, audio_rel: str, escena: dict | None = None) -> str:
    clips, js = [], []
    for i, v in enumerate(vs):
        texto = " ".join(v["palabras"])
        # verso actual
        dur_v = round(v["t1"] - v["t0"], 3)
        cid = f"v{i:03d}"
        clips.append(
            f'<div id="{cid}" class="clip linea actual" data-start="{v["t0"]}" data-duration="{dur_v}" '
            f'data-track-index="3" style="font-size:{tam_fuente(texto, 92)}px">{palabras_html(v, "actual")}</div>')
        js.append(f"tl.fromTo('#{cid}',{{opacity:0.35,y:18}},{{opacity:1,y:0,duration:0.22,ease:'power2.out',"
                  f"immediateRender:false}},{v['t0']});")
        for j, (ts, d) in enumerate(v["tiempos"]):
            js.append(f"tl.fromTo('#{cid} .w:nth-child({j + 1})',{{backgroundPosition:'100% 0%'}},"
                      f"{{backgroundPosition:'0% 0%',duration:{max(d, 0.05):.3f},ease:'none',"
                      f"immediateRender:false}},{ts});")
        # el mismo verso como «siguiente», mientras suena el anterior (o el silencio previo)
        if i + 1 < len(vs):
            sig = vs[i + 1]
            s0 = max(v["t0"], 0.0)
            nid = f"n{i:03d}"
            clips.append(
                f'<div id="{nid}" class="clip linea siguiente" data-start="{s0}" '
                f'data-duration="{round(sig["t0"] - s0, 3)}" data-track-index="4" '
                f'style="font-size:{tam_fuente(" ".join(sig["palabras"]), 50)}px">{palabras_html(sig, "sig")}</div>')
    # verso de apertura como «siguiente» antes de que empiece la letra
    if vs and vs[0]["t0"] > 0.3:
        p = vs[0]
        clips.append(
            f'<div id="n_ini" class="clip linea siguiente" data-start="0" data-duration="{p["t0"]}" '
            f'data-track-index="4" style="font-size:{tam_fuente(" ".join(p["palabras"]), 50)}px">'
            f'{palabras_html(p, "sig")}</div>')

    fondo, fondo_js = fondo_html(dur)
    css_escena, resalte = "", "#ffc861"
    if escena and any(f.get("rel") for f in escena.get("fondos") or []):
        import escena as ES
        fondo, css_escena, fondo_js = ES.capa(escena, dur, [v["t0"] for v in vs], W, H, prefijo="es", velo="centro")
        resalte = (escena.get("paleta") or {}).get("resalte", resalte)
        css_escena += "\n      .linea { filter: drop-shadow(0 4px 10px rgba(0,0,0,.65)); }"
    t_tit = min(TITULO_DUR, dur)
    gsap_js = "\n      ".join(js)
    return f"""<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <script src="assets/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: {W}px; height: {H}px; overflow: hidden; background: #0d1030; }}
      #root {{ position: relative; width: {W}px; height: {H}px; overflow: hidden;
        font-family: {FUENTE}; font-weight: 800; }}
      #fondo {{ position: absolute; inset: 0; overflow: hidden;
        background: radial-gradient(ellipse 120% 90% at 50% 110%, #2a1f5c 0%, #141a44 45%, #0a0d26 100%); }}
      .banda {{ position: absolute; left: -400px; width: 2720px; height: 520px; border-radius: 50%; }}
      .bokeh {{ position: absolute; border-radius: 50%; }}
      #velo {{ position: absolute; left: 0; right: 0; bottom: 0; height: 520px;
        background: linear-gradient(180deg, rgba(8,10,30,0) 0%, rgba(8,10,30,0.55) 60%, rgba(8,10,30,0.7) 100%); }}
      #titulo {{ position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
        justify-content: center; gap: 26px; }}
      #titulo .eti {{ font-size: 30px; letter-spacing: 0.42em; text-transform: uppercase; color: #ffc861;
        font-weight: 700; padding-left: 0.42em; }}
      #titulo h1 {{ font-size: 120px; line-height: 1.05; color: #fff; text-align: center; max-width: 1600px;
        letter-spacing: -0.01em; text-shadow: 0 6px 30px rgba(0,0,0,0.45); }}
      #titulo .raya {{ width: 180px; height: 6px; border-radius: 3px; background: #ffc861; }}
      .linea {{ position: absolute; left: 0; width: {W}px; text-align: center; white-space: nowrap;
        line-height: 1.15; }}
      .linea.actual {{ top: 760px; color: #fff; filter: drop-shadow(0 4px 14px rgba(0,0,0,0.55)); }}
      .linea.siguiente {{ top: 912px; color: rgba(235,238,255,0.5); font-weight: 700; }}
      .w {{ position: relative; display: inline-block; }}
      {css_escena}
      .w.k {{ color: transparent; -webkit-background-clip: text; background-clip: text;
        background-image: linear-gradient(90deg, {resalte} 0%, {resalte} 48%, #ffffff 52%, #ffffff 100%);
        background-size: 210% 100%; background-position: 100% 0%; padding: 0 0.04em; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{dur:.3f}" data-fps="{FPS}"
      data-width="{W}" data-height="{H}">
      <div id="fondo" class="clip" data-start="0" data-duration="{dur:.3f}" data-track-index="1">
      {fondo}
        <div id="velo"></div>
      </div>
      <div id="titulo" class="clip" data-start="0" data-duration="{t_tit:.3f}" data-track-index="2">
        <div class="eti">Karaoke</div>
        <h1>{html.escape(titulo)}</h1>
        <div class="raya"></div>
      </div>
      {chr(10).join("      " + c for c in clips).lstrip()}
      <audio id="cancion" class="clip" src="{audio_rel}" data-start="0" data-duration="{dur:.3f}"
        data-track-index="5" data-volume="1"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      const tl = gsap.timeline({{ paused: true }});
      {fondo_js}
      tl.fromTo('#titulo .eti', {{opacity:0, y:14}}, {{opacity:1, y:0, duration:0.45, ease:'power2.out', immediateRender:false}}, 0.05);
      tl.fromTo('#titulo h1', {{opacity:0, y:30}}, {{opacity:1, y:0, duration:0.6, ease:'power3.out', immediateRender:false}}, 0.15);
      tl.fromTo('#titulo .raya', {{scaleX:0}}, {{scaleX:1, duration:0.5, ease:'power2.out', immediateRender:false}}, 0.35);
      tl.fromTo('#titulo', {{opacity:1}}, {{opacity:0, duration:0.35, ease:'power1.in', immediateRender:false}}, {max(t_tit - 0.4, 0.1):.2f});
      {gsap_js}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""


# ---------------------------------------------------------------- render ---
def render(salida: Path) -> Path:
    hf = PL.comando_hyperframes()
    if not hf:
        fallar("falta Node.js (npx) o Backlot JMD para renderizar")
    destino = salida / "renders" / "video.mp4"
    destino.parent.mkdir(parents=True, exist_ok=True)
    if destino.exists():
        destino.unlink()
    cmd = hf + ["render", ".", "-o", "renders/video.mp4", "--quality", "looks"]
    avisar(fase="render", pct=0)
    p = subprocess.Popen(cmd, cwd=salida, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=PL.entorno(), **PL.sin_ventana(),
                         text=True, encoding="utf-8", errors="replace", bufsize=1)
    ultimo, cola = -1, []
    for linea in p.stdout:
        cola = (cola + [linea.rstrip()])[-30:]
        for m in re.findall(r"(\d{1,3}(?:\.\d+)?)\s*%", linea):
            pct = int(float(m))
            if 0 <= pct <= 100 and pct >= ultimo + 5:
                ultimo = pct
                avisar(fase="render", pct=pct)
    p.wait()
    if p.returncode != 0 or not destino.exists():
        fallar("falló el render de HyperFrames: " + " | ".join(l for l in cola[-6:] if l))
    avisar(fase="render", pct=100)
    return destino


def main() -> None:
    ap = argparse.ArgumentParser(description="Video karaoke HyperFrames a partir de una canción y su letra.")
    ap.add_argument("--cancion", required=True)
    ap.add_argument("--letra", required=True)
    ap.add_argument("--titulo", required=True)
    ap.add_argument("--salida", required=True)
    ap.add_argument("--desde", type=float, default=0.0)
    ap.add_argument("--hasta", type=float, default=None)
    ap.add_argument("--render", action="store_true")
    ap.add_argument("--escena", help="escena.json con fondos de DreamLite, partículas y paleta")
    a = ap.parse_args()
    t_ini = time.time()

    cancion, letra = Path(a.cancion).expanduser().resolve(), Path(a.letra).expanduser().resolve()
    salida = Path(a.salida).expanduser().resolve()
    for r, n in ((cancion, "canción"), (letra, "letra")):
        if not r.is_file():
            fallar(f"no existe el archivo de {n}: {r}")

    avisar(fase="audio", pct=0)
    total = duracion(cancion)
    desde = max(0.0, a.desde or 0.0)
    hasta = min(a.hasta, total) if a.hasta is not None else None
    if desde >= total or (hasta is not None and hasta <= desde):
        fallar(f"recorte inválido: desde={desde} hasta={a.hasta} (la canción dura {total:.1f} s)")
    (salida / "assets" / "audio").mkdir(parents=True, exist_ok=True)
    wav = salida / "assets" / "audio" / "cancion.wav"
    convertir(cancion, wav, desde, hasta)
    dur = round(duracion(wav), 3)
    avisar(fase="audio", pct=100, duracion=dur)

    avisar(fase="letra", pct=0)
    filas = recortar(leer_letra(letra), desde, hasta)
    vs = versos(filas, dur)
    if not vs:
        fallar("ningún verso cae dentro del tramo elegido")
    avisar(fase="letra", pct=100, versos=len(vs))

    avisar(fase="html", pct=0)
    if not GSAP.is_file():
        fallar(f"no encuentro GSAP local en {GSAP}")
    shutil.copyfile(GSAP, salida / "assets" / "gsap.min.js")
    escena = None
    if a.escena:
        import escena as ES
        escena = ES.copiar_fondos(json.loads(Path(a.escena).read_text(encoding="utf-8")), salida)
    (salida / "index.html").write_text(construir(vs, a.titulo, dur, "assets/audio/cancion.wav", escena), encoding="utf-8")
    nombre = re.sub(r"[^a-z0-9]+", "-", a.titulo.lower()).strip("-") or "karaoke"
    (salida / "meta.json").write_text(json.dumps({"id": f"karaoke-{nombre}", "name": f"karaoke-{nombre}"}, indent=2))
    (salida / "hyperframes.json").write_text(json.dumps({
        "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
        "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
        "media": {"autoProxy": True}, "authoringSkill": "hyperframes"}, indent=2))
    (salida / "package.json").write_text(json.dumps({
        "name": f"karaoke-{nombre}", "private": True, "type": "module",
        "scripts": {k: f"npx --yes {HF} {v}" for k, v in
                    (("dev", "preview"), ("check", "check"), ("render", "render . -o renders/video.mp4"))}},
        indent=2))
    avisar(fase="html", pct=100, proyecto=str(salida))

    if a.render:
        video = render(salida)
        avisar(fase="listo", video=str(video), segundos=round(time.time() - t_ini, 1))
    else:
        avisar(fase="listo", proyecto=str(salida / "index.html"))


if __name__ == "__main__":
    main()
