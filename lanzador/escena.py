"""Escena descrita por la persona: fondos dibujados por DreamLite + capa animada para las plantillas.

- `fondos(diseno, carpeta, avisar)`: pide a DreamLite (127.0.0.1:8791, local) una imagen por cada fondo del diseño.
  Guarda en caché por prompt: si ya se dibujó, no se vuelve a dibujar.
- `capa(escena, dur, tiempos)`: devuelve (html, css, js) para HyperFrames: fondos con movimiento lento
  (Ken Burns) que se funden al cambiar de parte de la letra, partículas que flotan y un velo para leer la letra.
  Todo determinista (semilla fija) y con repeticiones finitas, como pide HyperFrames.

Solo biblioteca estándar.
"""
from __future__ import annotations

import glob
import hashlib
import json
import os
import random
import shutil
import subprocess
import threading
import time
import urllib.request
from pathlib import Path

DREAMLITE = "http://127.0.0.1:8791"
CACHE = Path(__file__).resolve().parent / "proyectos" / "fondos"


def _get(url: str, timeout: float = 5) -> dict:
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read())


# ---------------------------------------------------------------- FLUX.2 klein (mejor calidad, solo Mac con MLX)

_KLEIN_LOCK = threading.Lock()


def klein() -> tuple[str, str] | None:
    """(comando mflux-generate-flux2, carpeta del modelo FLUX.2 klein 4B q4) si están en esta computadora."""
    cli = shutil.which("mflux-generate-flux2") or str(Path.home() / ".local/bin/mflux-generate-flux2")
    if not Path(cli).exists():
        return None
    candidatos = [os.environ.get("ESTUDIO_KLEIN", ""), str(Path.home() / "Downloads/paisajes500/flux2-klein-4b-mflux-q4")]
    candidatos += sorted(glob.glob(str(Path.home() / ".cache/huggingface/hub/models--mflux-community--flux2-klein-4b-mflux-q4/snapshots/*")))
    for c in candidatos:
        if c and (Path(c) / "transformer").is_dir():
            return cli, c
    return None


def motor() -> str:
    return "klein" if klein() else ("dreamlite" if dreamlite_listo() else "")


def dibujar_klein(prompt: str, semilla: int, destino: Path, timeout: float = 300) -> Path:
    cli, modelo = klein()
    tmp = destino.with_suffix(".tmp.png")
    with _KLEIN_LOCK:   # una imagen a la vez: ~6 GB de memoria
        r = subprocess.run([cli, "--model", modelo, "--base-model", "flux2-klein-4b", "--steps", "4",
                            "--width", "1280", "--height", "720", "--seed", str(semilla), "--prompt", prompt,
                            "--output", str(tmp)], capture_output=True, text=True, timeout=timeout,
                           env=dict(os.environ, HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1"))
    if r.returncode != 0 or not tmp.exists():
        raise RuntimeError("FLUX.2 klein falló: " + (r.stderr or r.stdout).strip()[-200:])
    tmp.replace(destino)
    return destino


def dreamlite_listo() -> bool:
    try:
        return bool(_get(DREAMLITE + "/api/status", 2).get("ready"))
    except Exception:  # noqa: BLE001
        return False


def clave(prompt: str) -> str:
    return hashlib.sha256(prompt.encode()).hexdigest()[:20]


def dibujar(prompt: str, semilla: int, tam: int = 1024, timeout: float = 300, preferido: str = "auto") -> Path:
    """Una imagen con DreamLite (o la de caché). Espera si DreamLite está ocupado con otra."""
    CACHE.mkdir(parents=True, exist_ok=True)
    m = motor()
    if preferido == "dreamlite" and dreamlite_listo():
        m = "dreamlite"
    destino = CACHE / f"{clave(m + '|' + prompt)}.png"
    if destino.exists() and destino.stat().st_size > 10_000:
        return destino
    if m == "klein":
        try:
            return dibujar_klein(prompt, semilla, destino, timeout)
        except Exception:  # noqa: BLE001  si klein falla, DreamLite
            if not dreamlite_listo():
                raise
            destino = CACHE / f"{clave('dreamlite|' + prompt)}.png"
            if destino.exists():
                return destino
    cuerpo = json.dumps({"prompt": prompt, "seed": semilla, "size": tam}).encode()
    t0 = time.time()
    while True:
        req = urllib.request.Request(DREAMLITE + "/api/generate", cuerpo, {"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                jid = json.loads(r.read())["id"]
            break
        except urllib.error.HTTPError as e:
            if e.code == 409 and time.time() - t0 < timeout:   # otra imagen en curso
                time.sleep(2)
                continue
            raise RuntimeError(f"DreamLite respondió {e.code}") from None
    while time.time() - t0 < timeout:
        time.sleep(1.5)
        j = (_get(DREAMLITE + "/api/status") or {}).get("job") or {}
        if j.get("id") != jid:
            continue
        if j.get("state") == "done":
            with urllib.request.urlopen(DREAMLITE + j["image"], timeout=30) as r:
                destino.write_bytes(r.read())
            return destino
        if j.get("state") == "error":
            raise RuntimeError(j.get("error") or "DreamLite no pudo dibujar")
    raise RuntimeError("DreamLite tardó demasiado")


def fondos(diseno: dict, avisar=lambda **k: None, preferido: str = "auto") -> dict:
    """Rellena diseno['fondos'][i]['archivo'] con la ruta de cada imagen. Sin DreamLite, quedan sin imagen."""
    lista = diseno.get("fondos") or []
    if not lista or not motor():
        diseno["sin_dreamlite"] = bool(lista)
        return diseno
    for i, f in enumerate(lista):
        avisar(fase="fondos", hechas=i, total=len(lista), pct=int(100 * i / len(lista)))
        try:
            f["archivo"] = str(dibujar(f["prompt"], 1000 + i * 37, preferido=preferido))
            f["imagen"] = f"/fondo/{Path(f['archivo']).name}"
        except Exception as e:  # noqa: BLE001  un fondo que falla no tumba el video
            f["error"] = str(e)[:200]
    avisar(fase="fondos", hechas=len(lista), total=len(lista), pct=100)
    diseno["motor"] = "dreamlite" if preferido == "dreamlite" and dreamlite_listo() else motor()
    return diseno


# ---------------------------------------------------------------- capa HyperFrames

FORMAS = {
    "burbujas": "border-radius:50%;border:3px solid rgba(255,255,255,.85);"
                "background:radial-gradient(circle at 32% 30%,rgba(255,255,255,.95) 0 14%,rgba(255,255,255,.15) 24%,rgba(255,255,255,.05) 70%)",
    "hojas": "border-radius:0 80% 0 80%;background:linear-gradient(135deg,{c1},{c2})",
    "estrellas": "clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);"
                 "background:#fff6c2",
    "nieve": "border-radius:50%;background:radial-gradient(circle,#fff 0 45%,rgba(255,255,255,0) 72%)",
    "petalos": "border-radius:70% 0 70% 0;background:linear-gradient(135deg,#ffd1e6,#ff8fc0)",
    "chispas": "border-radius:50%;background:radial-gradient(circle,#fffbe0 0 25%,rgba(255,240,170,.6) 45%,rgba(255,240,170,0) 72%)",
    "confeti": "border-radius:3px;background:{c3}",
}


def capa(escena: dict, dur: float, inicios: list[float], ancho: int = 1920, alto: int = 1080,
         prefijo: str = "es", velo: str = "arriba") -> tuple[str, str, str]:
    """inicios[i] = segundo en que empieza la línea i de la letra (para cambiar de fondo con la letra)."""
    rnd = random.Random(23)
    pal = escena.get("paleta") or {}
    cielo, suelo = pal.get("cielo", "#7cc8f0"), pal.get("suelo", "#2f6fb0")
    imgs = [f for f in escena.get("fondos") or [] if f.get("rel")]
    html, js = [], []
    css = [f"#{prefijo}-base{{position:absolute;inset:0;background:linear-gradient(180deg,{cielo},{suelo})}}",
           f".{prefijo}-img{{position:absolute;left:-4%;top:-4%;width:108%;height:108%;object-fit:cover;opacity:0;"
           f"transform-origin:50% 50%}}",
           f".{prefijo}-p{{position:absolute;left:0;top:0}}"]
    html.append(f'<div id="{prefijo}-base"></div>')

    # tramos de cada fondo según la línea donde empieza; si se pisan, se reparten parejo en el tiempo
    tramos = [0.0] + [inicios[min(f.get("desde", 0), len(inicios) - 1)] if inicios else 0.0 for f in imgs[1:]]
    if any(tramos[i + 1] - tramos[i] < 2.5 for i in range(len(tramos) - 1)):
        tramos = [round(i * dur / max(1, len(imgs)), 2) for i in range(len(imgs))]
    for i, f in enumerate(imgs):
        a = tramos[i]
        b = tramos[i + 1] if i + 1 < len(imgs) else dur
        larga = max(0.5, b - a)
        html.append(f'<img class="{prefijo}-img" id="{prefijo}-f{i}" src="{f["rel"]}" alt="">')
        entra = 0.0 if i == 0 else 1.2
        js.append(f"tl.fromTo('#{prefijo}-f{i}',{{opacity:0}},{{opacity:1,duration:{entra or 0.01},ease:'sine.inOut'}},{max(0, a - entra / 2):.2f});")
        # Ken Burns: se acerca despacio y se desliza un poco, alternando dirección
        dx = 30 if i % 2 == 0 else -30
        js.append(f"tl.fromTo('#{prefijo}-f{i}',{{scale:1.0,x:0}},{{scale:1.10,x:{dx},duration:{larga + 1.2:.2f},ease:'none'}},{max(0, a - 0.6):.2f});")
        if i + 1 < len(imgs):
            js.append(f"tl.to('#{prefijo}-f{i}',{{opacity:0,duration:1.2,ease:'sine.inOut'}},{max(0, b - 0.6):.2f});")

    # partículas
    tipo = escena.get("particulas", "ninguna")
    if tipo in FORMAS:
        forma = FORMAS[tipo].format(c1="#9be15d", c2="#2e9e4f", c3="#ffd166")
        colores_conf = ["#ffd166", "#ef476f", "#06d6a0", "#118ab2", "#ffffff"]
        n = {"nieve": 40, "estrellas": 22, "chispas": 26, "confeti": 34}.get(tipo, 24)
        for k in range(n):
            t = rnd.randint(10, 34) if tipo != "nieve" else rnd.randint(8, 22)
            if tipo == "burbujas":
                t = rnd.randint(18, 60)
            x = rnd.randint(-40, ancho - 20)
            estilo = forma if tipo != "confeti" else FORMAS["confeti"].format(c3=colores_conf[k % 5])
            html.append(f'<div class="{prefijo}-p" id="{prefijo}-p{k}" style="width:{t}px;height:{t if tipo not in ("hojas", "petalos", "confeti") else int(t * 0.6)}px;{estilo};opacity:0"></div>')
            per = rnd.uniform(7, 14) if tipo in ("burbujas", "chispas") else rnd.uniform(8, 16)
            rep = max(0, int(dur / per))
            ini = rnd.uniform(0, per)
            if tipo in ("burbujas", "chispas"):     # suben
                y0, y1 = alto + 60, -80
            elif tipo == "estrellas":               # titilan en su sitio
                y = rnd.randint(20, int(alto * 0.75))
                js.append(f"gsap.set('#{prefijo}-p{k}',{{x:{x},y:{y}}});")
                js.append(f"tl.fromTo('#{prefijo}-p{k}',{{opacity:0.15,scale:0.7}},{{opacity:0.95,scale:1.1,duration:{rnd.uniform(1.2, 2.6):.2f},"
                          f"ease:'sine.inOut',yoyo:true,repeat:{max(1, int(dur / 2))}}},{rnd.uniform(0, 2):.2f});")
                continue
            else:                                    # caen
                y0, y1 = -80, alto + 60
            deriva = rnd.randint(-160, 160)
            giro = rnd.randint(-360, 360) if tipo in ("hojas", "petalos", "confeti") else 0
            op = round(rnd.uniform(0.55, 0.95), 2)
            frac = rnd.uniform(0.05, 0.95)          # ya va a medio camino cuando empieza el video
            ymed = y0 + (y1 - y0) * (1 - frac)
            primera = per * frac
            js.append(f"tl.fromTo('#{prefijo}-p{k}',{{x:{x},y:{ymed:.0f},rotation:0,opacity:{op}}},{{x:{x + deriva * frac:.0f},y:{y1},"
                      f"rotation:{giro * frac:.0f},duration:{primera:.2f},ease:'none'}},0);")
            js.append(f"tl.fromTo('#{prefijo}-p{k}',{{x:{x},y:{y0},rotation:0}},{{x:{x + deriva},y:{y1},rotation:{giro},"
                      f"duration:{per:.2f},ease:'none',repeat:{rep},immediateRender:false}},{primera:.2f});")
    # velo para que la letra se lea
    if velo == "arriba":
        css.append(f"#{prefijo}-velo{{position:absolute;left:0;right:0;top:0;height:340px;"
                   f"background:linear-gradient(180deg,rgba(0,0,0,.38),rgba(0,0,0,0))}}")
    else:
        css.append(f"#{prefijo}-velo{{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 55%,rgba(0,0,0,.42),rgba(0,0,0,.18) 70%)}}")
    html.append(f'<div id="{prefijo}-velo"></div>')
    return "\n".join(html), "\n".join(css), "\n".join(js)


def copiar_fondos(escena: dict, proyecto: Path) -> dict:
    """Copia las imágenes al proyecto (assets/fondos/) y anota su ruta relativa."""
    d = proyecto / "assets" / "fondos"
    d.mkdir(parents=True, exist_ok=True)
    for i, f in enumerate(escena.get("fondos") or []):
        if f.get("archivo") and Path(f["archivo"]).exists():
            nombre = f"fondo{i}.png"
            shutil.copyfile(f["archivo"], d / nombre)
            f["rel"] = f"assets/fondos/{nombre}"
    return escena
