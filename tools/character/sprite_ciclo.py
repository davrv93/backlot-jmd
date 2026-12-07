"""Turn N generated frames of a character (a run cycle, a walk, a wave) into a sprite sheet.

Local and free: no network. For each frame it keys out a flat background color
(sampled from the border, or given), using a flood fill from the edges so the
character's own colors survive, plus enclosed background holes (the gap
between legs). Then it trims, aligns every frame on a common baseline (feet)
and horizontal center (torso by default), pads to one frame size and writes:

- <name>_sheet.png      single-row sprite sheet, transparent
- frames/<name>_NN.png  each frame, transparent, same size
- <name>.json           frame size, count, fps, anchor, files
- <name>_preview.gif / .mp4  the cycle looping over a flat color
- <name>_onion.png      optional onion skin with baseline and center guides

Connected components are labeled run by run (union-find over horizontal runs),
which keeps it fast in pure numpy without scipy or OpenCV.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Any, Optional

import numpy as np

from tools.base_tool import (
    BaseTool,
    Determinism,
    ExecutionMode,
    ResourceProfile,
    RetryPolicy,
    ToolResult,
    ToolRuntime,
    ToolStability,
    ToolTier,
)

EXTENSIONES = (".png", ".jpg", ".jpeg", ".webp")


# -- color helpers -------------------------------------------------------------


def _hex_a_rgb(valor: str) -> np.ndarray:
    v = valor.strip().lstrip("#")
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    if len(v) != 6:
        raise ValueError(f"Not a hex color: {valor!r}")
    return np.array([int(v[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def _rgb_a_hex(rgb: np.ndarray) -> str:
    return "#" + "".join(f"{int(round(c)):02x}" for c in np.clip(rgb, 0, 255))


def color_de_fondo(rgb: np.ndarray, grosor: int = 3) -> np.ndarray:
    """Median color of the border ring: the flat background the prompt asked for."""
    alto, ancho = rgb.shape[:2]
    g = max(1, min(grosor, alto // 4, ancho // 4))
    anillo = np.concatenate([
        rgb[:g].reshape(-1, 3), rgb[-g:].reshape(-1, 3),
        rgb[:, :g].reshape(-1, 3), rgb[:, -g:].reshape(-1, 3),
    ])
    return np.median(anillo, axis=0).astype(np.float32)


# -- connected components ------------------------------------------------------


def etiquetar(mascara: np.ndarray) -> tuple[np.ndarray, dict[int, int], set[int]]:
    """4-connected components of a boolean mask.

    Returns (labels HxW int32 with 0 = background, area per label, labels touching the border).
    """
    alto, ancho = mascara.shape
    relleno = np.zeros((alto, ancho + 2), dtype=np.int8)
    relleno[:, 1:-1] = mascara
    cambios = np.diff(relleno, axis=1)
    filas_ini, cols_ini = np.nonzero(cambios == 1)
    filas_fin, cols_fin = np.nonzero(cambios == -1)
    # np.nonzero is row-major, so starts and ends pair up in order.
    tramos = list(zip(filas_ini.tolist(), cols_ini.tolist(), cols_fin.tolist()))
    padre = list(range(len(tramos)))

    def raiz(i: int) -> int:
        while padre[i] != i:
            padre[i] = padre[padre[i]]
            i = padre[i]
        return i

    # Index of the first run of each row, to walk the previous row alongside.
    inicio_fila = np.searchsorted(filas_ini, np.arange(alto + 1)).tolist()
    for y in range(1, alto):
        a, a_fin = inicio_fila[y - 1], inicio_fila[y]
        b, b_fin = inicio_fila[y], inicio_fila[y + 1]
        while a < a_fin and b < b_fin:
            _, x0a, x1a = tramos[a]
            _, x0b, x1b = tramos[b]
            if x0a < x1b and x0b < x1a:
                ra, rb = raiz(a), raiz(b)
                if ra != rb:
                    padre[max(ra, rb)] = min(ra, rb)
            if x1a < x1b:
                a += 1
            else:
                b += 1

    etiquetas = np.zeros((alto, ancho), dtype=np.int32)
    areas: dict[int, int] = {}
    borde: set[int] = set()
    for i, (y, x0, x1) in enumerate(tramos):
        r = raiz(i) + 1
        etiquetas[y, x0:x1] = r
        areas[r] = areas.get(r, 0) + (x1 - x0)
        if y == 0 or y == alto - 1 or x0 == 0 or x1 == ancho:
            borde.add(r)
    return etiquetas, areas, borde


def _dilatar(mascara: np.ndarray, pasos: int) -> np.ndarray:
    out = mascara.copy()
    for _ in range(pasos):
        d = out.copy()
        d[1:] |= out[:-1]
        d[:-1] |= out[1:]
        d[:, 1:] |= out[:, :-1]
        d[:, :-1] |= out[:, 1:]
        out = d
    return out


# -- keying --------------------------------------------------------------------


def recortar_fondo(
    rgb: np.ndarray,
    clave: Optional[np.ndarray] = None,
    tolerancia: float = 60.0,
    suavidad: float = 24.0,
    quitar_huecos: bool = True,
    min_hueco: int = 64,
    min_mancha: float = 0.002,
) -> tuple[np.ndarray, np.ndarray]:
    """Key out a flat background. Returns (RGBA uint8, key color used)."""
    rgb = rgb.astype(np.float32)
    if clave is None:
        clave = color_de_fondo(rgb)
    distancia = np.sqrt(((rgb - clave) ** 2).sum(axis=2))
    candidato = distancia <= tolerancia

    etiquetas, areas, borde = etiquetar(candidato)
    fondo_ids = set(borde)
    if quitar_huecos:
        fondo_ids |= {k for k, a in areas.items() if a >= min_hueco}
    fondo = np.isin(etiquetas, list(fondo_ids)) if fondo_ids else np.zeros(candidato.shape, bool)

    alfa = np.where(fondo, 0.0, 1.0).astype(np.float32)
    # Soft edge: pixels just outside the keyed area fade with their distance to the key.
    anillo = _dilatar(fondo, 2) & ~fondo
    if suavidad > 0:
        alfa[anillo] = np.clip((distancia[anillo] - tolerancia) / suavidad, 0.0, 1.0)

    # Unmix the key color from semi-transparent edge pixels so no green fringe remains.
    color = rgb.copy()
    parcial = (alfa > 0) & (alfa < 1)
    if parcial.any():
        a = alfa[parcial][:, None]
        color[parcial] = (rgb[parcial] - (1 - a) * clave) / a
    # Despill opaque edge pixels when the key is a saturated chroma color.
    orden = np.argsort(clave)
    dominante, resto = int(orden[2]), [int(orden[0]), int(orden[1])]
    if clave[dominante] - clave[resto[1]] > 80:
        cerca = anillo | (_dilatar(fondo, 3) & ~fondo)
        tope = color[..., resto].max(axis=-1)
        canal = color[..., dominante]
        canal[cerca] = np.minimum(canal[cerca], tope[cerca])
        color[..., dominante] = canal

    # Drop specks: foreground blobs far smaller than the character.
    solido = alfa > 0.5
    if min_mancha > 0 and solido.any():
        etq, ar, _ = etiquetar(solido)
        mayor = max(ar.values())
        chicas = [k for k, a in ar.items() if a < mayor * min_mancha]
        if chicas:
            alfa[np.isin(etq, chicas)] = 0.0

    rgba = np.dstack([np.clip(color, 0, 255), alfa * 255]).round().astype(np.uint8)
    rgba[alfa == 0, :3] = 0
    return rgba, clave


def caja(rgba: np.ndarray, umbral: int = 24) -> Optional[tuple[int, int, int, int]]:
    """(x0, y0, x1, y1) exclusive bounding box of visible pixels, or None if empty."""
    visible = rgba[..., 3] >= umbral
    filas = np.flatnonzero(visible.any(axis=1))
    cols = np.flatnonzero(visible.any(axis=0))
    if not len(filas):
        return None
    return int(cols[0]), int(filas[0]), int(cols[-1]) + 1, int(filas[-1]) + 1


def ancla_x(rgba: np.ndarray, modo: str) -> float:
    """Horizontal anchor inside a trimmed sprite."""
    alfa = rgba[..., 3].astype(np.float64)
    if modo == "caja":
        return rgba.shape[1] / 2
    if modo == "torso":
        # Head and torso stay put in a run; arms and legs swing. Use the top 55%.
        alfa = alfa[: max(1, int(round(rgba.shape[0] * 0.55)))]
    total = alfa.sum()
    if total <= 0:
        return rgba.shape[1] / 2
    return float((alfa.sum(axis=0) * np.arange(alfa.shape[1])).sum() / total) + 0.5


# -- tool ----------------------------------------------------------------------


class SpriteCiclo(BaseTool):
    name = "sprite_ciclo"
    version = "0.1.0"
    tier = ToolTier.CORE
    capability = "character_animation"
    provider = "openmontage"
    stability = ToolStability.BETA
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.DETERMINISTIC
    runtime = ToolRuntime.LOCAL

    dependencies = []  # ffmpeg is optional: only the MP4 preview needs it
    install_instructions = "Pillow and numpy ship with OpenMontage; install ffmpeg for the MP4 preview."
    fallback_tools = []

    capabilities = ["key_flat_background", "align_frames", "sprite_sheet", "cycle_preview"]
    best_for = [
        "run/walk cycles generated frame by frame on a flat chroma background",
        "turning N poses into an aligned, transparent single-row sprite sheet for p5.js / HyperFrames",
    ]
    not_good_for = [
        "photos or busy backgrounds (needs a flat color background)",
        "characters wearing the key color (use magenta instead of green then)",
    ]

    input_schema = {
        "type": "object",
        "properties": {
            "frames": {"type": "array", "items": {"type": "string"}, "minItems": 1,
                       "description": "Frame images in cycle order"},
            "frames_dir": {"type": "string", "description": "Folder of frames, sorted by name (instead of frames)"},
            "output_dir": {"type": "string"},
            "name": {"type": "string", "default": "sprite"},
            "fps": {"type": "number", "minimum": 1, "maximum": 60, "default": 12},
            "key_color": {"type": "string", "description": "Background hex color; sampled from the border if absent"},
            "tolerance": {"type": "number", "minimum": 1, "maximum": 441, "default": 60},
            "softness": {"type": "number", "minimum": 0, "maximum": 200, "default": 24},
            "remove_holes": {"type": "boolean", "default": True,
                             "description": "Also key enclosed background areas (between legs, under an arm)"},
            "min_hole_px": {"type": "integer", "minimum": 1, "default": 64},
            "align_x": {"type": "string", "enum": ["torso", "masa", "caja"], "default": "torso"},
            "align_y": {"type": "string", "enum": ["pies", "ninguno"], "default": "pies",
                        "description": "pies = common baseline at the feet; ninguno = keep the generated height"},
            "scale": {"type": "string", "enum": ["ninguna", "altura"], "default": "ninguna",
                      "description": "altura = rescale every frame to the median height (fixes generator drift)"},
            "max_height": {"type": "integer", "minimum": 16, "description": "Downscale all frames uniformly to this height"},
            "padding": {"type": "integer", "minimum": 0, "default": 8},
            "preview": {"type": "string", "enum": ["gif", "mp4", "both", "none"], "default": "both"},
            "preview_loops": {"type": "integer", "minimum": 1, "maximum": 50, "default": 4},
            "preview_background": {"type": "string", "default": "#f4f1ea"},
            "onion_skin": {"type": "boolean", "default": True},
        },
    }

    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=512, vram_mb=0, disk_mb=50)
    retry_policy = RetryPolicy(max_retries=0)
    idempotency_key_fields = ["frames", "frames_dir", "key_color", "tolerance", "align_x", "align_y", "fps"]
    side_effects = ["writes PNG, JSON, GIF and MP4 files to output_dir"]
    user_visible_verification = [
        "Open the onion skin: feet on one line, torso on one vertical, no green fringe",
        "Watch the preview loop: no jitter, no popping between the last and first frame",
    ]

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        return 0.0

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        inicio = time.time()
        try:
            resultado = self._procesar(inputs)
        except Exception as exc:
            return ToolResult(success=False, error=f"sprite_ciclo failed: {exc}")
        resultado.duration_seconds = round(time.time() - inicio, 2)
        return resultado

    @staticmethod
    def _entradas(inputs: dict[str, Any]) -> list[Path]:
        if inputs.get("frames"):
            rutas = [Path(r) for r in inputs["frames"]]
        elif inputs.get("frames_dir"):
            carpeta = Path(inputs["frames_dir"])
            rutas = sorted(p for p in carpeta.iterdir() if p.suffix.lower() in EXTENSIONES)
        else:
            raise ValueError("Pass frames (list of images) or frames_dir")
        faltan = [str(r) for r in rutas if not r.is_file()]
        if faltan:
            raise FileNotFoundError(f"Frames not found: {', '.join(faltan)}")
        if not rutas:
            raise ValueError("No frame images found")
        return rutas

    def _procesar(self, inputs: dict[str, Any]) -> ToolResult:
        from jsonschema import validate
        from PIL import Image

        validate(inputs, self.input_schema)
        rutas = self._entradas(inputs)
        nombre = inputs.get("name") or "sprite"
        salida = Path(inputs.get("output_dir") or (rutas[0].parent / f"{nombre}_ciclo"))
        fps = float(inputs.get("fps", 12))
        pad = int(inputs.get("padding", 8))
        clave_fija = _hex_a_rgb(inputs["key_color"]) if inputs.get("key_color") else None

        # 1. Key and trim every frame.
        recortes: list[np.ndarray] = []
        claves: list[str] = []
        alturas_lienzo: list[int] = []
        for ruta in rutas:
            with Image.open(ruta) as img:
                img = img.convert("RGBA")
                if img.getextrema()[3][0] < 255:
                    # Already transparent (e.g. background: "transparent"): lay it on the key color first.
                    tono = tuple(int(c) for c in (clave_fija if clave_fija is not None else (255, 0, 255)))
                    base = Image.new("RGBA", img.size, (*tono, 255))
                    base.alpha_composite(img)
                    img = base
                rgb = np.asarray(img.convert("RGB"))
            rgba, clave = recortar_fondo(
                rgb, clave_fija,
                tolerancia=float(inputs.get("tolerance", 60)),
                suavidad=float(inputs.get("softness", 24)),
                quitar_huecos=bool(inputs.get("remove_holes", True)),
                min_hueco=int(inputs.get("min_hole_px", 64)),
            )
            limites = caja(rgba)
            if limites is None:
                raise ValueError(f"{ruta.name}: nothing left after keying; raise tolerance or set key_color")
            x0, y0, x1, y1 = limites
            recortes.append(rgba[y0:y1, x0:x1])
            claves.append(_rgb_a_hex(clave))
            # Distance from the sprite's top to the canvas bottom, for align_y = ninguno.
            alturas_lienzo.append(rgb.shape[0] - y0)

        # 2. Optional scale: median height, then a uniform cap.
        factores = [1.0] * len(recortes)
        if inputs.get("scale") == "altura":
            mediana = float(np.median([r.shape[0] for r in recortes]))
            factores = [mediana / r.shape[0] for r in recortes]
        if inputs.get("max_height"):
            mayor = max(r.shape[0] * f for r, f in zip(recortes, factores))
            tope = min(1.0, int(inputs["max_height"]) / mayor)
            factores = [f * tope for f in factores]
        if any(abs(f - 1.0) > 1e-3 for f in factores):
            escalados = []
            for r, f in zip(recortes, factores):
                tam = (max(1, round(r.shape[1] * f)), max(1, round(r.shape[0] * f)))
                escalados.append(np.asarray(Image.fromarray(r, "RGBA").resize(tam, Image.LANCZOS)))
            recortes = escalados
            alturas_lienzo = [round(a * f) for a, f in zip(alturas_lienzo, factores)]

        # 3. Anchors: x from align_x, y = feet (bottom of the sprite) or the original canvas bottom.
        modo_x = inputs.get("align_x", "torso")
        anclas = []
        for r, lienzo in zip(recortes, alturas_lienzo):
            ax = ancla_x(r, modo_x)
            ay = float(r.shape[0]) if inputs.get("align_y", "pies") == "pies" else float(lienzo)
            anclas.append((ax, ay))
        izquierda = max(ax for ax, _ in anclas)
        derecha = max(r.shape[1] - ax for r, (ax, _) in zip(recortes, anclas))
        arriba = max(ay for _, ay in anclas)
        abajo = max(max(0.0, r.shape[0] - ay) for r, (_, ay) in zip(recortes, anclas))
        ancho = int(np.ceil(izquierda + derecha)) + 2 * pad
        alto = int(np.ceil(arriba + abajo)) + 2 * pad
        ancho += ancho % 2  # even sizes keep yuv420p video encoders happy
        alto += alto % 2
        punto_x = pad + izquierda
        punto_y = pad + arriba

        # 4. Place every frame on the common canvas.
        cuadros: list[Image.Image] = []
        desplazamientos = []
        for r, (ax, ay) in zip(recortes, anclas):
            lienzo = Image.new("RGBA", (ancho, alto), (0, 0, 0, 0))
            x = int(round(punto_x - ax))
            y = int(round(punto_y - ay))
            lienzo.paste(Image.fromarray(r, "RGBA"), (x, y))
            cuadros.append(lienzo)
            desplazamientos.append({"x": x, "y": y, "w": int(r.shape[1]), "h": int(r.shape[0])})

        # 5. Write frames, sheet, JSON.
        carpeta_cuadros = salida / "frames"
        carpeta_cuadros.mkdir(parents=True, exist_ok=True)
        archivos = []
        for i, cuadro in enumerate(cuadros):
            ruta = carpeta_cuadros / f"{nombre}_{i:02d}.png"
            cuadro.save(ruta)
            archivos.append(ruta)
        hoja = Image.new("RGBA", (ancho * len(cuadros), alto), (0, 0, 0, 0))
        for i, cuadro in enumerate(cuadros):
            hoja.paste(cuadro, (i * ancho, 0))
        ruta_hoja = salida / f"{nombre}_sheet.png"
        hoja.save(ruta_hoja)

        artefactos = [str(ruta_hoja)] + [str(a) for a in archivos]
        avisos: list[str] = []
        fondo_preview = tuple(int(c) for c in _hex_a_rgb(inputs.get("preview_background") or "#f4f1ea"))
        planos = [self._aplanar(c, fondo_preview) for c in cuadros]
        modo_preview = inputs.get("preview", "both")
        vueltas = int(inputs.get("preview_loops", 4))
        ruta_gif = ruta_mp4 = ruta_cebolla = None
        if modo_preview in ("gif", "both"):
            ruta_gif = salida / f"{nombre}_preview.gif"
            reducidos = [self._reducir(p, 512) for p in planos]
            reducidos[0].save(ruta_gif, save_all=True, append_images=reducidos[1:],
                              duration=max(20, int(round(1000 / fps))), loop=0, disposal=1)
            artefactos.append(str(ruta_gif))
        if modo_preview in ("mp4", "both"):
            if shutil.which("ffmpeg"):
                ruta_mp4 = salida / f"{nombre}_preview.mp4"
                self._mp4(planos, ruta_mp4, fps, vueltas)
                artefactos.append(str(ruta_mp4))
            else:
                avisos.append("ffmpeg not found: MP4 preview skipped")
        if inputs.get("onion_skin", True):
            ruta_cebolla = salida / f"{nombre}_onion.png"
            self._cebolla(cuadros, fondo_preview, (punto_x, punto_y)).save(ruta_cebolla)
            artefactos.append(str(ruta_cebolla))

        ficha = {
            "name": nombre,
            "frames": len(cuadros),
            "frame_width": ancho,
            "frame_height": alto,
            "columns": len(cuadros),
            "rows": 1,
            "fps": fps,
            "cycle_seconds": round(len(cuadros) / fps, 4),
            "sheet": ruta_hoja.name,
            "frame_files": [str(a.relative_to(salida)) for a in archivos],
            "anchor": {"x": round(punto_x, 2), "y": round(punto_y, 2),
                       "note": "feet/baseline point inside each frame" if inputs.get("align_y", "pies") == "pies"
                       else "original canvas bottom inside each frame"},
            "align_x": modo_x,
            "align_y": inputs.get("align_y", "pies"),
            "key_colors": claves,
            "tolerance": float(inputs.get("tolerance", 60)),
            "placements": desplazamientos,
            "sources": [str(r) for r in rutas],
            "previews": {"gif": ruta_gif.name if ruta_gif else None, "mp4": ruta_mp4.name if ruta_mp4 else None,
                         "onion": ruta_cebolla.name if ruta_cebolla else None},
        }
        ruta_json = salida / f"{nombre}.json"
        ruta_json.write_text(json.dumps(ficha, indent=2, ensure_ascii=False), encoding="utf-8")
        artefactos.insert(1, str(ruta_json))

        return ToolResult(
            success=True,
            data={**ficha, "output_dir": str(salida), "sheet_path": str(ruta_hoja), "json_path": str(ruta_json),
                  "warnings": avisos},
            artifacts=artefactos,
            cost_usd=0.0,
        )

    # -- previews --------------------------------------------------------------

    @staticmethod
    def _aplanar(cuadro, fondo: tuple[int, ...]):
        from PIL import Image

        base = Image.new("RGBA", cuadro.size, (*fondo, 255))
        base.alpha_composite(cuadro)
        return base.convert("RGB")

    @staticmethod
    def _reducir(img, alto_max: int):
        from PIL import Image

        if img.height <= alto_max:
            return img
        f = alto_max / img.height
        return img.resize((max(1, round(img.width * f)), alto_max), Image.LANCZOS)

    @staticmethod
    def _mp4(planos, destino: Path, fps: float, vueltas: int) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            k = 0
            for _ in range(vueltas):
                for p in planos:
                    p.save(Path(tmp) / f"f{k:05d}.png")
                    k += 1
            cmd = [
                "ffmpeg", "-y", "-loglevel", "error", "-framerate", f"{fps:g}",
                "-i", str(Path(tmp) / "f%05d.png"),
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
                "-movflags", "+faststart", str(destino),
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True)
            if proc.returncode != 0:
                raise RuntimeError(proc.stderr.strip()[-400:] or "ffmpeg failed")

    @staticmethod
    def _cebolla(cuadros, fondo: tuple[int, ...], punto: tuple[float, float]):
        from PIL import Image, ImageDraw

        ancho, alto = cuadros[0].size
        base = Image.new("RGBA", (ancho, alto), (*fondo, 255))
        n = len(cuadros)
        for i, cuadro in enumerate(cuadros):
            capa = cuadro.copy()
            alfa = np.asarray(capa.getchannel("A"), dtype=np.float32) * (0.25 + 0.5 * (i + 1) / n)
            capa.putalpha(Image.fromarray(alfa.clip(0, 255).astype(np.uint8), "L"))
            base.alpha_composite(capa)
        dibujo = ImageDraw.Draw(base)
        x, y = punto
        dibujo.line([(0, y), (ancho, y)], fill=(220, 40, 40, 255), width=1)
        dibujo.line([(x, 0), (x, alto)], fill=(40, 90, 220, 255), width=1)
        return base.convert("RGB")
