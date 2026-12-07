"""Image generation through OpenRouter's Image API (any model with image output).

The dedicated endpoint is POST /api/v1/images: it takes model, prompt, n,
aspect_ratio, resolution, seed and `input_references` (reference images as
URLs or data URLs) and answers {"data": [{"b64_json", "media_type"}], "usage":
{"cost"}}. Models are validated against the live image catalog shared by the
Backlot (tools/_catalogo_openrouter.py, cached for an hour, offline-safe).

A legacy path through /chat/completions with `modalities: ["image", "text"]`
is kept behind `api: "chat"` for models that only answer there.

Requests go one image at a time: many endpoints (Gemini, FLUX) reject n > 1,
and billing is per image anyway, so a loop costs the same and never fails on n.
"""

from __future__ import annotations

import base64
import difflib
import io
import json
import mimetypes
import time
from pathlib import Path
from typing import Any, Optional

from tools import _catalogo_openrouter as catalogo_or
from tools import _openrouter
from tools.base_tool import (
    BaseTool,
    Determinism,
    ExecutionMode,
    ResourceProfile,
    RetryPolicy,
    ToolResult,
    ToolRuntime,
    ToolStability,
    ToolStatus,
    ToolTier,
)

MODELO_POR_DEFECTO = "google/gemini-2.5-flash-image"
# Reference images larger than this (longest side, px) are downscaled before upload:
# input tokens cost money and no model needs more to keep a character consistent.
LADO_MAXIMO_REFERENCIA = 1536


def _referencia(ruta: str) -> str:
    """A local image (or an http(s) URL, passed through) as something `input_references` accepts."""
    if ruta.startswith(("http://", "https://", "data:")):
        return ruta
    archivo = Path(ruta)
    if not archivo.is_file():
        raise FileNotFoundError(f"Reference image not found: {archivo}")
    datos = archivo.read_bytes()
    tipo = mimetypes.guess_type(archivo.name)[0] or "image/png"
    try:
        from PIL import Image

        with Image.open(io.BytesIO(datos)) as img:
            if max(img.size) > LADO_MAXIMO_REFERENCIA:
                img.thumbnail((LADO_MAXIMO_REFERENCIA, LADO_MAXIMO_REFERENCIA))
                salida = io.BytesIO()
                img.save(salida, format="PNG")
                datos, tipo = salida.getvalue(), "image/png"
    except Exception:
        pass  # not decodable by PIL: send the bytes as they are
    return f"data:{tipo};base64,{base64.b64encode(datos).decode('ascii')}"


def _decodificar(entrada: dict[str, Any]) -> tuple[bytes, str]:
    """(bytes, media type) from an Image API item or a chat `images[]` item."""
    if entrada.get("b64_json"):
        return base64.b64decode(entrada["b64_json"]), entrada.get("media_type") or ""
    url = entrada.get("url") or ((entrada.get("image_url") or {}).get("url")) or ""
    if url.startswith("data:"):
        cabecera, _, cuerpo = url.partition(",")
        tipo = cabecera[5:].split(";")[0]
        return base64.b64decode(cuerpo), tipo
    if url.startswith(("http://", "https://")):
        import urllib.request

        with urllib.request.urlopen(url, timeout=120) as r:
            return r.read(), r.headers.get_content_type() or ""
    raise RuntimeError("OpenRouter returned an image item without data")


def _a_png(datos: bytes, tipo: str) -> tuple[bytes, str]:
    """Normalize to PNG; SVG (vector models) is kept as SVG. Returns (bytes, extension)."""
    if "svg" in tipo or datos.lstrip()[:5] in (b"<?xml", b"<svg "):
        return datos, ".svg"
    if datos[:8] == b"\x89PNG\r\n\x1a\n":
        return datos, ".png"
    from PIL import Image

    with Image.open(io.BytesIO(datos)) as img:
        salida = io.BytesIO()
        img.save(salida, format="PNG")
    return salida.getvalue(), ".png"


def _libre(ruta: Path) -> Path:
    if not ruta.exists():
        return ruta
    for i in range(2, 1000):
        otra = ruta.with_name(f"{ruta.stem}-{i}{ruta.suffix}")
        if not otra.exists():
            return otra
    raise RuntimeError(f"Too many files named like {ruta}")


class OpenRouterImage(BaseTool):
    name = "openrouter_image"
    version = "0.1.0"
    tier = ToolTier.GENERATE
    capability = "image_generation"
    provider = "openrouter"
    stability = ToolStability.BETA
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.STOCHASTIC
    runtime = ToolRuntime.API

    dependencies = []
    install_instructions = _openrouter.INSTALL
    fallback_tools = []

    capabilities = ["generate_image", "text_to_image", "image_to_image", "character_consistency"]
    supports = {
        "reference_image": True,
        "multiple_reference_images": True,
        "aspect_ratio": True,
        "seed": True,
        "transparent_background": True,
        "offline": False,
    }
    best_for = [
        "any OpenRouter image model (Gemini, GPT Image, FLUX, Seedream, Qwen, Recraft) with one key",
        "keeping one character consistent across frames by passing reference images",
        "run-cycle poses and turnarounds on a flat chroma background for sprite sheets",
    ]
    not_good_for = ["offline generation", "pixel-exact edits"]

    input_schema = {
        "type": "object",
        "required": ["prompt"],
        "properties": {
            "prompt": {"type": "string"},
            "model": {
                "type": "string",
                "default": MODELO_POR_DEFECTO,
                "description": "Any id from GET /api/v1/images/models, e.g. google/gemini-2.5-flash-image",
            },
            "n": {"type": "integer", "minimum": 1, "maximum": 10, "default": 1},
            "aspect_ratio": {"type": "string", "description": "1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, auto…"},
            "resolution": {"type": "string", "description": "512, 768, 1K, 1.5K, 2K or 4K (model dependent)"},
            "quality": {"type": "string", "description": "auto, low, medium, high (some models add xhigh, max)"},
            "background": {"type": "string", "enum": ["auto", "transparent", "opaque"]},
            "seed": {"type": "integer"},
            "reference_images": {
                "type": "array",
                "items": {"type": "string"},
                "description": "Local paths or http(s) URLs; sent as input_references to keep a character consistent",
            },
            "api": {"type": "string", "enum": ["images", "chat"], "default": "images"},
            "project_dir": {"type": "string", "description": "Project folder; images go to <project_dir>/assets/images/"},
            "output_dir": {"type": "string", "description": "Folder for the images (overrides project_dir)"},
            "output_path": {"type": "string", "description": "Exact file for one image; with n > 1 a suffix -1, -2… is added"},
            "filename_prefix": {"type": "string", "default": "openrouter"},
        },
    }

    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=256, vram_mb=0, disk_mb=100, network_required=True)
    retry_policy = RetryPolicy(max_retries=1, retryable_errors=["rate_limit", "timeout"])
    idempotency_key_fields = [
        "prompt", "model", "n", "aspect_ratio", "resolution", "quality", "background", "seed", "reference_images",
    ]
    side_effects = ["writes PNG files to the project's assets/images/", "calls OpenRouter Image API (billed per image)"]
    user_visible_verification = ["Look at every image: character identity, pose, flat background, no stray text"]

    def get_status(self) -> ToolStatus:
        return ToolStatus.AVAILABLE if _openrouter.clave() else ToolStatus.UNAVAILABLE

    # -- catalog -------------------------------------------------------------

    @staticmethod
    def _modelo(inputs: dict[str, Any]) -> dict[str, Any]:
        modelo = inputs.get("model") or MODELO_POR_DEFECTO
        ficha = catalogo_or.buscar("imagen", modelo)
        if ficha is not None:
            return ficha
        ids = [m["id"] for m in catalogo_or.catalogo("imagen")]
        if not ids:
            raise RuntimeError("Could not read the OpenRouter image catalog (offline and no cached copy)")
        cerca = difflib.get_close_matches(modelo, ids, n=4, cutoff=0.4)
        pista = f" Did you mean: {', '.join(cerca)}?" if cerca else ""
        raise ValueError(f"{modelo!r} is not an OpenRouter image model.{pista}")

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        ficha = self._modelo(inputs)
        precio = catalogo_or.precio_imagen(ficha, int(inputs.get("n", 1)))
        if precio is None:
            from tools.provider_pricing import PriceQuoteRequired

            raise PriceQuoteRequired(f"OpenRouter publishes no per-image price for {ficha['id']}")
        return precio

    def estimate_runtime(self, inputs: dict[str, Any]) -> float:
        return 25.0 * int(inputs.get("n", 1))

    # -- execution -----------------------------------------------------------

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        if not _openrouter.clave():
            return ToolResult(success=False, error="No OpenRouter API key. " + self.install_instructions)
        inicio = time.time()
        try:
            resultado = self._generar(inputs)
        except Exception as exc:
            return ToolResult(success=False, error=f"OpenRouter image failed: {exc}")
        resultado.duration_seconds = round(time.time() - inicio, 2)
        return resultado

    @staticmethod
    def _carpeta(inputs: dict[str, Any]) -> Path:
        if inputs.get("output_dir"):
            return Path(inputs["output_dir"])
        if inputs.get("project_dir"):
            return Path(inputs["project_dir"]) / "assets" / "images"
        if inputs.get("output_path"):
            return Path(inputs["output_path"]).parent
        return Path("assets") / "images"

    def _destino(self, inputs: dict[str, Any], indice: int, total: int, extension: str, sello: str) -> Path:
        if inputs.get("output_path") and not inputs.get("output_dir"):
            base = Path(inputs["output_path"])
            nombre = base.stem if total == 1 else f"{base.stem}-{indice + 1}"
            return self._carpeta(inputs) / f"{nombre}{extension}"
        prefijo = inputs.get("filename_prefix") or "openrouter"
        return self._carpeta(inputs) / f"{prefijo}_{sello}_{indice + 1:02d}{extension}"

    def _cuerpo_images(self, inputs: dict[str, Any], modelo: str, referencias: list[str], semilla: Optional[int]) -> dict:
        cuerpo: dict[str, Any] = {"model": modelo, "prompt": inputs["prompt"], "n": 1}
        for clave in ("aspect_ratio", "resolution", "quality", "background"):
            if inputs.get(clave):
                cuerpo[clave] = inputs[clave]
        if semilla is not None:
            cuerpo["seed"] = semilla
        if referencias:
            cuerpo["input_references"] = [{"type": "image_url", "image_url": {"url": u}} for u in referencias]
        if inputs.get("background") == "transparent":
            cuerpo["output_format"] = "png"
        return cuerpo

    def _cuerpo_chat(self, inputs: dict[str, Any], modelo: str, referencias: list[str], semilla: Optional[int]) -> dict:
        contenido: list[dict[str, Any]] = [{"type": "text", "text": inputs["prompt"]}]
        contenido += [{"type": "image_url", "image_url": {"url": u}} for u in referencias]
        cuerpo: dict[str, Any] = {
            "model": modelo,
            "modalities": ["image", "text"],
            "messages": [{"role": "user", "content": contenido}],
        }
        config = {}
        if inputs.get("aspect_ratio"):
            config["aspect_ratio"] = inputs["aspect_ratio"]
        if inputs.get("resolution"):
            config["image_size"] = inputs["resolution"]
        if config:
            cuerpo["image_config"] = config
        if semilla is not None:
            cuerpo["seed"] = semilla
        return cuerpo

    @staticmethod
    def _imagenes_de(respuesta: dict[str, Any], api: str) -> list[dict[str, Any]]:
        if respuesta.get("error"):
            raise RuntimeError(str(respuesta["error"])[:300])
        if api == "chat":
            items: list[dict[str, Any]] = []
            for opcion in respuesta.get("choices") or []:
                items += (opcion.get("message") or {}).get("images") or []
            return items
        return list(respuesta.get("data") or [])

    def _generar(self, inputs: dict[str, Any]) -> ToolResult:
        from jsonschema import validate

        validate(inputs, self.input_schema)
        ficha = self._modelo(inputs)
        modelo = ficha["id"]
        referencias_in = list(inputs.get("reference_images") or [])
        if referencias_in and not ficha.get("con_referencia", True):
            raise ValueError(f"{modelo} does not accept reference images; pick one with image input")
        referencias = [_referencia(r) for r in referencias_in]
        total = int(inputs.get("n", 1))
        por_imagen = catalogo_or.precio_imagen(ficha, 1)
        api = inputs.get("api", "images")
        ruta = "/chat/completions" if api == "chat" else "/images"
        sello = time.strftime("%Y%m%d-%H%M%S")

        guardadas: list[str] = []
        costo = 0.0
        aproximado = False  # True once any image's cost had to be estimated
        semilla_base = inputs.get("seed")
        for i in range(total):
            semilla = None if semilla_base is None else int(semilla_base) + i
            hacer = self._cuerpo_chat if api == "chat" else self._cuerpo_images
            cuerpo = hacer(inputs, modelo, referencias, semilla)
            try:
                with _openrouter.pedir(ruta, cuerpo, espera=300) as r:
                    respuesta = json.load(r)
                items = self._imagenes_de(respuesta, api)
                if not items:
                    raise RuntimeError("OpenRouter returned no image")
            except Exception as exc:
                # Image billing is all-or-nothing per generation: earlier images are billed, this one is not.
                return ToolResult(
                    success=False, artifacts=guardadas, cost_usd=round(costo, 6), model=modelo,
                    data={"provider": self.provider, "model": modelo, "images": guardadas, "failed_at": i + 1},
                    error=f"image {i + 1} of {total}: {exc}",
                )
            cobrado = (respuesta.get("usage") or {}).get("cost")
            if cobrado is not None:
                costo += float(cobrado)
            elif por_imagen is not None:
                costo += por_imagen * len(items)
                aproximado = True
            for item in items:
                datos, tipo = _decodificar(item)
                datos, extension = _a_png(datos, tipo)
                destino = _libre(self._destino(inputs, len(guardadas), total, extension, sello))
                destino.parent.mkdir(parents=True, exist_ok=True)
                destino.write_bytes(datos)
                guardadas.append(str(destino))

        return ToolResult(
            success=True,
            data={
                "provider": self.provider, "model": modelo, "api": api, "images": guardadas,
                "reference_images": referencias_in, "aspect_ratio": inputs.get("aspect_ratio"),
                "resolution": inputs.get("resolution"), "cost_is_estimate": aproximado,
                "output": guardadas[0] if guardadas else None,
            },
            artifacts=guardadas,
            cost_usd=round(costo, 6),
            seed=semilla_base,
            model=modelo,
        )
