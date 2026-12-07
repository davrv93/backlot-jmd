"""Live OpenRouter model catalog for video, image, speech and music, with prices.

The catalog endpoints are public (no key). Each kind is cached for an hour in
projects/.agente/catalogo-<kind>.json; offline, the last cached copy is used.
Prices come back in USD and are marked approximate when OpenRouter bills by
tokens rather than by second or image.
"""

from __future__ import annotations

import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Optional

BASE = "https://openrouter.ai/api/v1"
CARPETA = Path(__file__).resolve().parents[1] / "projects" / ".agente"
VIGENCIA = 3600
TIPOS = ("video", "imagen", "voz", "musica")

# Music models publish no per-call price in the catalog; values measured on the account (2026-11-05).
MUSICA_PRECIO = {"google/lyria-3-clip-preview": 0.04, "google/lyria-3-pro-preview": 0.08}


def _bajar(url: str, espera: float = 20) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": "openmontage-backlot/1.0"})
    with urllib.request.urlopen(req, timeout=espera) as r:
        return json.load(r)


def _nombre(m: dict) -> str:
    nombre = str(m.get("name") or m["id"])
    return nombre.split(": ", 1)[1] if ": " in nombre else nombre


def _video(m: dict) -> dict:
    return {
        "id": m["id"], "nombre": _nombre(m),
        "duraciones": sorted(int(d) for d in (m.get("supported_durations") or []) if str(d).isdigit()),
        "resoluciones": list(m.get("supported_resolutions") or []),
        "formatos": list(m.get("supported_aspect_ratios") or []),
        "skus": {k: str(v) for k, v in (m.get("pricing_skus") or {}).items()},
        "con_audio": any("with_audio" in k for k in (m.get("pricing_skus") or {})),
    }


# Image models billed per output token: a ~1K image is about this many tokens (Gemini 1290, GPT Image ~1000-4000).
TOKENS_POR_IMAGEN = 1300


def _precio_imagen(m: dict) -> tuple[Optional[float], bool]:
    """(USD per ~1K image, approximate?)."""
    try:
        datos = _bajar(f"{BASE}/images/models/{m['id']}/endpoints", espera=10)
    except Exception:
        return None, False
    por_imagen, otras, por_token = [], [], []
    for ep in (datos.get("endpoints") or datos.get("data", {}).get("endpoints") or []):
        for p in ep.get("pricing") or []:
            if p.get("billable") != "output_image" or p.get("cost_usd") is None:
                continue
            if p.get("unit") == "token":
                por_token.append(float(p["cost_usd"]) * TOKENS_POR_IMAGEN)
            elif str(p.get("variant") or "1k").lower() in ("1k", "1024", "1024x1024", "standard", "medium"):
                por_imagen.append(float(p["cost_usd"]))
            else:
                otras.append(float(p["cost_usd"]))
    if por_imagen or otras:
        return round(min(por_imagen or otras), 4), False
    if por_token:
        return round(min(por_token), 4), True
    return None, False


def _imagenes(lista: list[dict]) -> list[dict]:
    with ThreadPoolExecutor(max_workers=8) as pool:
        precios = list(pool.map(_precio_imagen, lista))
    return [{
        "id": m["id"], "nombre": _nombre(m),
        "con_referencia": "image" in ((m.get("architecture") or {}).get("input_modalities") or []),
        "precio_imagen": p, "aproximado": aprox,
    } for m, (p, aprox) in zip(lista, precios)]


def _por_token(m: dict) -> dict:
    precio = m.get("pricing") or {}
    return {"id": m["id"], "nombre": _nombre(m),
            "gratis": m["id"].endswith(":free"),
            "precio_entrada": float(precio.get("prompt") or 0),
            "precio_salida": float(precio.get("completion") or 0),
            "precio_audio": float(precio.get("audio_output") or 0)}


def _bajar_tipo(tipo: str) -> list[dict]:
    if tipo == "video":
        return [_video(m) for m in _bajar(f"{BASE}/videos/models")["data"]]
    if tipo == "imagen":
        return _imagenes(_bajar(f"{BASE}/images/models")["data"])
    if tipo == "voz":
        return [_por_token(m) for m in _bajar(f"{BASE}/models?output_modalities=speech")["data"]]
    if tipo == "musica":
        modelos = [_por_token(m) for m in _bajar(f"{BASE}/models?output_modalities=audio")["data"]]
        for m in modelos:
            m["precio_pista"] = MUSICA_PRECIO.get(m["id"])
        return modelos
    raise ValueError(f"unknown catalog kind: {tipo}")


def catalogo(tipo: str, refrescar: bool = False) -> list[dict]:
    """Models of one kind, newest catalog first; never raises for network errors."""
    if tipo not in TIPOS:
        raise ValueError(f"unknown catalog kind: {tipo}")
    archivo = CARPETA / f"catalogo-{tipo}.json"
    guardado = None
    try:
        guardado = json.loads(archivo.read_text(encoding="utf-8"))
        if not refrescar and time.time() - guardado["fecha"] < VIGENCIA and guardado["modelos"]:
            return guardado["modelos"]
    except (OSError, ValueError, KeyError, TypeError):
        guardado = None
    try:
        modelos = _bajar_tipo(tipo)
    except Exception:
        return (guardado or {}).get("modelos") or []
    CARPETA.mkdir(parents=True, exist_ok=True)
    temporal = archivo.with_suffix(".tmp")
    temporal.write_text(json.dumps({"fecha": time.time(), "modelos": modelos}), encoding="utf-8")
    temporal.replace(archivo)
    return modelos


def buscar(tipo: str, modelo: str) -> Optional[dict]:
    return next((m for m in catalogo(tipo) if m["id"] == modelo), None)


# --- Video prices -----------------------------------------------------------

_PIXELES = {"360p": (640, 360), "480p": (854, 480), "720p": (1280, 720), "768p": (1366, 768),
            "1080p": (1920, 1080), "2K": (2560, 1440), "4K": (3840, 2160)}


def precio_video(m: dict, resolucion: str = "720p", audio: bool = False, duracion: int = 4,
                 operacion: str = "text_to_video") -> tuple[Optional[float], bool]:
    """(USD for one clip, approximate?) or (None, False) when the price is not published.

    SKU names vary by vendor: duration_seconds_[with|without]_audio_<res>, cents_per_..._second_<res>,
    <op>_duration_seconds_<res>, and token-billed video_tokens (approximate).
    """
    skus = m.get("skus") or {}
    res = resolucion.lower()
    candidatos: list[tuple[int, float]] = []
    for nombre, valor in skus.items():
        try:
            numero = float(valor)
        except ValueError:
            continue
        clave = nombre.lower()
        if "second" not in clave or "image_input" in clave or "minimum" in clave or "reference" in clave:
            continue
        if "megapixel" in clave or clave.startswith("long_"):
            continue
        usd = numero / 100 if clave.startswith("cents") else numero
        sufijo = re.search(r"_(\d+p|\dk)$", clave)
        if sufijo and sufijo.group(1) != res:
            continue
        puntos = 2 if sufijo else 1
        if "with_audio" in clave:
            puntos += 2 if audio else -5
        if "without_audio" in clave:
            puntos += 2 if not audio else -5
        if clave.startswith(("text_to_video", "image_to_video")):
            puntos += 2 if clave.startswith(operacion) else -5
        candidatos.append((puntos, usd))
    if candidatos:
        mejor = max(candidatos, key=lambda c: c[0])
        return round(mejor[1] * duracion, 4), False
    tokens = {k.lower(): v for k, v in skus.items() if k.lower().startswith("video_tokens")}
    if tokens:
        clave = f"video_tokens_{res}" if f"video_tokens_{res}" in tokens else (
            "video_tokens_without_audio" if not audio and "video_tokens_without_audio" in tokens else "video_tokens")
        if clave not in tokens:
            return None, False
        ancho, alto = _PIXELES.get(resolucion, (1280, 720))
        # Seedance bills width x height x fps x seconds / 1024 tokens; 24 fps.
        cantidad = ancho * alto * 24 * duracion / 1024
        return round(float(tokens[clave]) * cantidad, 4), True
    return None, False


def precio_imagen(m: dict, cantidad: int = 1) -> Optional[float]:
    p = m.get("precio_imagen")
    return None if p is None else round(p * cantidad, 4)


def precio_voz(m: dict, caracteres: int = 1000) -> Optional[float]:
    """Approximate USD for `caracteres` characters of speech (about 4 characters per token)."""
    if m.get("gratis"):
        return 0.0
    tokens = caracteres / 4
    precio = m.get("precio_entrada") or 0
    return round(precio * tokens, 5) if precio else None
