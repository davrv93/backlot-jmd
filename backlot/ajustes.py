"""Quick edits on a finished render: gain, colour filter and trim.

Every edit writes a new file next to the render, so the original is never lost.
Also derives two readings of an animation: an onion-skin image and a motion curve.
"""

from __future__ import annotations

import re
import subprocess
import time
from pathlib import Path
from typing import Optional

FILTROS = {
    "ninguno": None,
    "calido": "colorbalance=rs=.08:gs=.02:bs=-.08",
    "frio": "colorbalance=rs=-.08:bs=.08",
    "byn": "hue=s=0",
    "contraste": "eq=contrast=1.15:saturation=1.1",
}
_movimientos: dict[tuple[str, float], list[float]] = {}


def _ffmpeg(args: list[str], espera: int = 120) -> subprocess.CompletedProcess:
    return subprocess.run(["ffmpeg", "-v", "error", "-y", *args], capture_output=True, text=True, timeout=espera)


def ajustar(video: Path, ganancia_db: float, filtro: str, inicio: float, fin: Optional[float]) -> Path:
    """Write an adjusted copy of the render and return it."""
    base = re.sub(r"-ajuste-\d{6}$", "", video.stem)
    salida = video.with_name(f"{base}-ajuste-{time.strftime('%H%M%S')}.mp4")
    args = ["-ss", f"{inicio:.2f}"] + (["-to", f"{fin:.2f}"] if fin else []) + ["-i", str(video)]
    if FILTROS[filtro]:
        args += ["-vf", FILTROS[filtro]]
    if ganancia_db:
        args += ["-af", f"volume={ganancia_db:.1f}dB,alimiter=limit=0.95"]
    proc = _ffmpeg(args + ["-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                           "-movflags", "+faststart", str(salida)], espera=300)
    if proc.returncode != 0 or not salida.exists():
        salida.unlink(missing_ok=True)
        raise RuntimeError("No se pudo crear la versión ajustada")
    return salida


def cebolla(video: Path, cache: Path, inicio: float, fin: float, capas: int, ancho: int) -> Optional[Path]:
    """Onion skin: `capas` frames of the range averaged into one image."""
    cache.mkdir(parents=True, exist_ok=True)
    # The file name is part of the key: clips copied in the same second share an mtime.
    salida = cache / f"{video.stem}-{int(video.stat().st_mtime)}-{inicio:.2f}-{fin:.2f}-{capas}-{ancho}.jpg"
    if salida.exists():
        return salida
    tramo = max(0.2, fin - inicio)
    proc = _ffmpeg(["-ss", f"{inicio:.2f}", "-t", f"{tramo:.2f}", "-i", str(video),
                    "-vf", f"fps={capas / tramo:.4f},scale={ancho}:-2,tmix=frames={capas}", "-update", "1", "-q:v", "3", str(salida)])
    return salida if proc.returncode == 0 and salida.exists() else None


def movimiento(video: Path, puntos: int = 240) -> dict:
    """How much the picture changes over time: mean difference between consecutive frames, 0 to 1."""
    clave = (str(video), video.stat().st_mtime)
    if clave not in _movimientos:
        proc = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(video), "-an", "-vf",
             "scale=160:-2,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
             "-f", "null", "-"], capture_output=True, text=True, timeout=120)
        _movimientos.clear()
        _movimientos[clave] = [float(v) for v in re.findall(r"YAVG=([0-9.]+)", proc.stdout)]
    valores = _movimientos[clave]
    if not valores:
        return {"valores": [], "duracion": 0}
    duracion = float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
        capture_output=True, text=True, timeout=30).stdout or 0)
    # Average over a fifth of a second: animations held on twos would otherwise read as a comb.
    paso = max(1, len(valores) // puntos, round(len(valores) / duracion / 5) if duracion else 1)
    serie = [sum(valores[i:i + paso]) / len(valores[i:i + paso]) for i in range(0, len(valores), paso)]
    tope = max(serie) or 1
    return {"valores": [round(v / tope, 3) for v in serie], "duracion": duracion}
