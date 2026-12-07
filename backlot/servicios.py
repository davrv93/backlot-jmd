"""Which paid services this studio generates with, and the viewer's choices.

Generation goes through OpenRouter: one key covers video, images, speech and
music. The board lists every model OpenRouter offers for each kind, with its
price, and lets the viewer pick one per kind; the choice travels to the agent
as a rule on every message.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Optional

from backlot.state import PROJECTS_DIR, REPO_ROOT
from tools import _catalogo_openrouter as cat

ARCHIVO = PROJECTS_DIR / ".agente" / "servicios.json"
DEFECTO = {
    "video_modelo": "google/veo-3.1-lite", "duracion": 4, "resolucion": "720p", "audio": False,
    "imagen_modelo": "google/gemini-nano-banana-2.1",
    "voz_modelo": "google/gemini-3.8-flash-lite-tts",
    "musica_modelo": "google/lyria-3-clip-preview",
}
# Shown first in each list: the ones that work well for the class and cost little.
RECOMENDADOS = {
    "video": ["google/veo-3.1-lite", "google/veo-3.1-fast", "google/veo-3.1", "kwaivgi/kling-v3.0-std",
              "alibaba/wan-3.0", "bytedance/seedance-2.0-fast", "x-ai/grok-imagine-video-1.5-lite"],
    "imagen": ["google/gemini-nano-banana-2.1", "black-forest-labs/flux-3-image-klein", "qwen/qwen-image-2.1-turbo",
               "openai/gpt-image-2.6-flare"],
    "voz": ["google/gemini-3.8-flash-lite-tts"],
    "musica": ["google/lyria-3-clip-preview", "google/lyria-3-pro-preview"],
}
# Video catalog entries that edit or upscale an existing clip; they cannot make a clip from a prompt.
SOLO_EDICION = ("flux-video-edit", "flux-video-upscale", "aleph", "avatar")


def _env() -> str:
    try:
        return (REPO_ROOT / ".env").read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""


def _clave_puesta() -> bool:
    """Whether the key exists, never its value."""
    if (os.environ.get("OPENROUTER_API_KEY") or "").strip():
        return True
    for linea in _env().splitlines():
        nombre, _, valor = linea.strip().partition("=")
        if nombre.strip() == "OPENROUTER_API_KEY" and valor.split("#")[0].strip().strip("'\""):
            return True
    return False


def _candado() -> bool:
    if (os.environ.get("OPENMONTAGE_SOLO_PROVEEDOR") or "").strip().lower() == "openrouter":
        return True
    return any(l.replace(" ", "").lower().startswith("openmontage_solo_proveedor=openrouter") for l in _env().splitlines())


def _ordenar(tipo: str, modelos: list[dict]) -> list[dict]:
    primero = RECOMENDADOS.get(tipo, [])
    return sorted(modelos, key=lambda m: (m["id"] not in primero, primero.index(m["id"]) if m["id"] in primero else 0, m["nombre"]))


def _videos() -> list[dict]:
    out = []
    for m in cat.catalogo("video"):
        if any(x in m["id"] for x in SOLO_EDICION) or not m["duraciones"]:
            continue
        out.append(m)
    return _ordenar("video", out)


def preferencias() -> dict:
    try:
        guardado = json.loads(ARCHIVO.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        guardado = {}
    p = {**DEFECTO, **{k: guardado[k] for k in DEFECTO if k in guardado}}
    p["audio"] = bool(p["audio"])
    return p


def _ajustar_video(p: dict, m: Optional[dict]) -> dict:
    """Keep duration and resolution inside what the chosen model supports."""
    if not m:
        return p
    if m["duraciones"] and p["duracion"] not in m["duraciones"]:
        p["duracion"] = min(m["duraciones"], key=lambda d: abs(d - 5))
    if m["resoluciones"] and p["resolucion"] not in m["resoluciones"]:
        p["resolucion"] = "720p" if "720p" in m["resoluciones"] else m["resoluciones"][0]
    if not any("audio" in k for k in m["skus"]) and not _audio_obligado(p):
        p["audio"] = False  # the model is not sold with sound
    return p


def _audio_obligado(p: dict) -> bool:
    return p["video_modelo"] in ("google/veo-3.1-fast", "google/veo-3.1")


def costo_clip(p: dict, m: Optional[dict] = None) -> tuple[Optional[float], bool]:
    m = m or cat.buscar("video", p["video_modelo"])
    if not m:
        return None, False
    return cat.precio_video(m, p["resolucion"], p["audio"] or _audio_obligado(p), p["duracion"])


def _usd(v: float, decimales: int = 2) -> str:
    return f"US$ {v:.{decimales}f}".replace(".", ",")


def _fila(tipo: str, m: dict) -> dict:
    """One model as the board lists it: id, name and a price sentence."""
    if tipo == "video":
        precio, aprox = cat.precio_video(m, "720p", False, 1)
        texto = f"{_usd(precio, 3)}/s a 720p" if precio is not None else "precio no publicado"
        return {"id": m["id"], "nombre": m["nombre"], "precio": precio, "aprox": aprox, "texto": ("≈ " if aprox else "") + texto,
                "duraciones": m["duraciones"], "resoluciones": m["resoluciones"], "con_audio": m["con_audio"]}
    if tipo == "imagen":
        p = m.get("precio_imagen")
        texto = f"{_usd(p, 3)} por imagen" if p is not None else "precio no publicado"
        return {"id": m["id"], "nombre": m["nombre"], "precio": p, "aprox": m.get("aproximado", False),
                "texto": ("≈ " if m.get("aproximado") else "") + texto, "con_referencia": m.get("con_referencia", False)}
    if tipo == "voz":
        p = cat.precio_voz(m, 1000)
        texto = "gratis" if m.get("gratis") else (f"≈ {_usd(p, 4)} por 1.000 letras" if p else "precio no publicado")
        return {"id": m["id"], "nombre": m["nombre"], "precio": p, "aprox": True, "texto": texto}
    p = m.get("precio_pista")
    texto = f"{_usd(p)} por pista" if p is not None else "por tokens de audio"
    return {"id": m["id"], "nombre": m["nombre"], "precio": p, "aprox": p is None, "texto": texto}


def estado() -> dict:
    p = preferencias()
    videos = _videos()
    m = next((x for x in videos if x["id"] == p["video_modelo"]), None)
    p = _ajustar_video(p, m)
    clip, aprox = costo_clip(p, m)
    listas = {
        "video": [_fila("video", x) for x in videos],
        "imagen": [_fila("imagen", x) for x in _ordenar("imagen", cat.catalogo("imagen"))],
        "voz": [_fila("voz", x) for x in _ordenar("voz", cat.catalogo("voz"))],
        "musica": [_fila("musica", x) for x in _ordenar("musica", cat.catalogo("musica"))],
    }
    # A default that is not in the catalog (offline, renamed) still shows, so the choice is never blank.
    for tipo, clave in (("imagen", "imagen_modelo"), ("voz", "voz_modelo"), ("musica", "musica_modelo"), ("video", "video_modelo")):
        if not any(x["id"] == p[clave] for x in listas[tipo]):
            listas[tipo].insert(0, {"id": p[clave], "nombre": p[clave], "precio": None, "aprox": False, "texto": "precio no publicado"})
    nombre = lambda tipo, clave: next((x["nombre"] for x in listas[tipo] if x["id"] == p[clave]), p[clave])
    return {
        "proveedor": "OpenRouter", "clave": _clave_puesta(), "solo_openrouter": _candado(),
        "listas": listas, "preferencias": p, "audio_obligado": _audio_obligado(p),
        "modelo_nombre": nombre("video", "video_modelo"),
        "nombres": {t: nombre(t, f"{t}_modelo") for t in ("video", "imagen", "voz", "musica")},
        "costo_clip": clip, "costo_aprox": aprox,
        "duraciones": (m or {}).get("duraciones") or [4, 6, 8],
        "resoluciones": (m or {}).get("resoluciones") or ["720p"],
    }


def guardar(datos: dict) -> dict:
    p = preferencias()
    for clave in ("video_modelo", "imagen_modelo", "voz_modelo", "musica_modelo", "resolucion"):
        valor = datos.get(clave)
        if isinstance(valor, str) and 0 < len(valor) < 120:
            p[clave] = valor
    if isinstance(datos.get("duracion"), int) and 1 <= datos["duracion"] <= 30:
        p["duracion"] = datos["duracion"]
    if "audio" in datos:
        p["audio"] = bool(datos["audio"])
    p = _ajustar_video(p, cat.buscar("video", p["video_modelo"]))
    ARCHIVO.parent.mkdir(parents=True, exist_ok=True)
    ARCHIVO.write_text(json.dumps(p), encoding="utf-8")
    return estado()


def reglas() -> str:
    """The rule the agent receives with every message."""
    p = preferencias()
    p = _ajustar_video(p, cat.buscar("video", p["video_modelo"]))
    clip, aprox = costo_clip(p)
    audio = "con sonido" if p["audio"] or _audio_obligado(p) else "sin sonido"
    precio = f"{'≈ ' if aprox else ''}US$ {clip:.2f} por clip" if clip is not None else "precio no publicado: pídeme confirmar"
    img = cat.buscar("imagen", p["imagen_modelo"])
    precio_img = f"US$ {img['precio_imagen']:.3f} por imagen" if img and img.get("precio_imagen") is not None else "precio no publicado"
    return (
        "Servicios: toda generación va por OpenRouter y por ningún otro proveedor. Usa SOLO estos modelos, "
        "que eligió el usuario en el tablero: "
        f"Video: herramienta openrouter_video, model {p['video_modelo']}, duration {p['duracion']}, "
        f"resolution {p['resolucion']}, {audio} ({precio}). "
        f"Imágenes: herramienta openrouter_image, model {p['imagen_modelo']} ({precio_img}). "
        f"Voz: openrouter_tts, model {p['voz_modelo']}. Música: openrouter_music, model {p['musica_modelo']}. "
        "Lo que se pueda dibujar con código (p5.js, GSAP, HyperFrames) se hace con código y no se genera. "
        "Antes de generar dime cuántos archivos, con qué modelo y el costo total, y espera mi sí. "
        "Si falta la clave OPENROUTER_API_KEY, dímelo y no generes."
    )
