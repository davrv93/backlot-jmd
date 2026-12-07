#!/usr/bin/env python3
"""Draws the Backlot mark (three bars, tilted) as the desktop icon: backlot.ico always, backlot.icns on macOS.

    python icono.py <carpeta de salida>
"""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw


def dibujar(lado: int) -> Image.Image:
    s = 4  # supersampling
    n = lado * s
    lienzo = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(lienzo)
    margen = int(n * 0.085)
    d.rounded_rectangle((margen, margen, n - margen, n - margen), radius=int(n * 0.2), fill=(27, 28, 32, 255))
    barras = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    b = ImageDraw.Draw(barras)
    ancho, hueco, cx, cy = n * 0.095, n * 0.055, n / 2, n / 2
    for i, alto in enumerate((0.36, 0.47, 0.29)):
        x = cx + (i - 1) * (ancho + hueco) - ancho / 2
        h = n * alto
        b.rounded_rectangle((x, cy - h / 2, x + ancho, cy + h / 2), radius=ancho / 2, fill=(245, 245, 247, 255))
    lienzo.alpha_composite(barras.rotate(12, resample=Image.BICUBIC, center=(cx, cy)))
    return lienzo.resize((lado, lado), Image.LANCZOS)


def main() -> int:
    salida = Path(sys.argv[1])
    salida.mkdir(parents=True, exist_ok=True)
    base = dibujar(1024)
    base.save(salida / "backlot.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    if sys.platform == "darwin" and shutil.which("iconutil"):
        with tempfile.TemporaryDirectory() as tmp:
            conjunto = Path(tmp) / "backlot.iconset"
            conjunto.mkdir()
            for lado in (16, 32, 128, 256, 512):
                base.resize((lado, lado), Image.LANCZOS).save(conjunto / f"icon_{lado}x{lado}.png")
                base.resize((lado * 2, lado * 2), Image.LANCZOS).save(conjunto / f"icon_{lado}x{lado}@2x.png")
            subprocess.run(["iconutil", "-c", "icns", str(conjunto), "-o", str(salida / "backlot.icns")], check=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
