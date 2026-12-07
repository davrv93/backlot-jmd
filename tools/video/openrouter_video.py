"""Video generation through OpenRouter: Veo 3.1 or any model in OpenRouter's video catalog.

OpenRouter's video API is asynchronous: submit, poll, download. Prices are per
second of output and depend on model, resolution and whether audio is generated.
"""

from __future__ import annotations

import base64
import json
import mimetypes
import time
from pathlib import Path
from typing import Any

from tools import _catalogo_openrouter, _openrouter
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

# USD per second of video, from OpenRouter's model list (checked 2026-11-05):
# (model, resolution, with_audio) -> price. Veo 3.1 and Fast are published with audio.
PRECIOS = {
    ("google/veo-3.1-lite", "720p", False): 0.03,
    ("google/veo-3.1-lite", "720p", True): 0.05,
    ("google/veo-3.1-lite", "1080p", False): 0.05,
    ("google/veo-3.1-lite", "1080p", True): 0.08,
    ("google/veo-3.1-fast", "720p", True): 0.10,
    ("google/veo-3.1-fast", "1080p", True): 0.12,
    ("google/veo-3.1", "720p", True): 0.40,
    ("google/veo-3.1", "1080p", True): 0.40,
}
MODELOS = ["google/veo-3.1-lite", "google/veo-3.1-fast", "google/veo-3.1"]
FINALES = ("completed", "failed", "cancelled", "expired")


def _imagen(ruta: str) -> str:
    archivo = Path(ruta)
    if not archivo.is_file():
        raise FileNotFoundError(f"Input image not found: {archivo}")
    tipo = mimetypes.guess_type(archivo.name)[0] or "image/png"
    return f"data:{tipo};base64,{base64.b64encode(archivo.read_bytes()).decode('ascii')}"


class OpenRouterVideo(BaseTool):
    name = "openrouter_video"
    version = "0.1.0"
    tier = ToolTier.GENERATE
    capability = "video_generation"
    provider = "openrouter"
    stability = ToolStability.BETA
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.STOCHASTIC
    runtime = ToolRuntime.API

    dependencies = []
    install_instructions = _openrouter.INSTALL
    agent_skills = ["ai-video-gen"]

    capabilities = ["text_to_video", "image_to_video"]
    supports = {
        "text_to_video": True,
        "image_to_video": True,
        "reference_image": True,
        "native_audio": True,
        "cinematic_quality": True,
    }
    best_for = [
        "Veo 3.1 clips of 4, 6 or 8 seconds with one API key",
        "cheap drafts with Veo 3.1 Lite ($0.03/s at 720p without audio)",
        "starting a shot from a still (first frame) for continuity",
    ]
    not_good_for = ["clips longer than 8 seconds in one pass", "offline generation"]
    fallback_tools = []
    quality_score = 0.9

    input_schema = {
        "type": "object",
        "required": ["prompt"],
        "properties": {
            "prompt": {"type": "string"},
            "operation": {"type": "string", "enum": ["text_to_video", "image_to_video"], "default": "text_to_video"},
            "model": {"type": "string", "default": "google/veo-3.1-lite",
                      "description": "Any id from GET /api/v1/videos/models (Veo, Kling, Wan, Seedance, Hailuo, Runway, Grok...)"},
            "duration": {"type": "integer", "minimum": 1, "maximum": 30, "default": 4},
            "aspect_ratio": {"type": "string", "default": "16:9"},
            "resolution": {"type": "string", "default": "720p"},
            "generate_audio": {"type": "boolean", "default": False},
            "image_path": {"type": "string", "description": "Local still used as the first frame"},
            "last_image_path": {"type": "string", "description": "Local still used as the last frame"},
            "seed": {"type": "integer"},
            "output_path": {"type": "string"},
            "poll_interval_seconds": {"type": "integer", "minimum": 2, "default": 5},
            "timeout_seconds": {"type": "integer", "minimum": 30, "default": 600},
        },
    }

    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=256, vram_mb=0, disk_mb=200, network_required=True)
    retry_policy = RetryPolicy(max_retries=1, retryable_errors=["rate_limit", "timeout"])
    idempotency_key_fields = [
        "prompt", "model", "duration", "aspect_ratio", "resolution", "generate_audio",
        "image_path", "last_image_path", "seed",
    ]
    side_effects = ["writes video file to output_path", "calls OpenRouter video API (billed per second)"]
    user_visible_verification = ["Watch the generated clip for motion quality and prompt fidelity"]

    def get_status(self) -> ToolStatus:
        return ToolStatus.AVAILABLE if _openrouter.clave() else ToolStatus.UNAVAILABLE

    @staticmethod
    def _audio(inputs: dict[str, Any]) -> bool:
        modelo = inputs.get("model", MODELOS[0])
        if modelo in MODELOS:
            # Veo 3.1 and Fast are only sold with audio; Lite can skip it and costs less.
            return bool(inputs.get("generate_audio")) or modelo != MODELOS[0]
        return bool(inputs.get("generate_audio"))

    @staticmethod
    def _validar_modelo(inputs: dict[str, Any]) -> None:
        """Reject a model, duration or resolution the catalog says the model does not support."""
        modelo = inputs.get("model", MODELOS[0])
        m = _catalogo_openrouter.buscar("video", modelo)
        if m is None:
            if modelo in MODELOS:
                return
            raise ValueError(f"{modelo} is not in OpenRouter's video catalog")
        duracion = int(inputs.get("duration", 4))
        if m["duraciones"] and duracion not in m["duraciones"]:
            raise ValueError(f"{modelo} supports durations {m['duraciones']}, not {duracion}")
        res = inputs.get("resolution", "720p")
        if m["resoluciones"] and res not in m["resoluciones"]:
            raise ValueError(f"{modelo} supports resolutions {m['resoluciones']}, not {res}")

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        modelo = inputs.get("model", MODELOS[0])
        duracion = int(inputs.get("duration", 4))
        m = _catalogo_openrouter.buscar("video", modelo)
        if m is not None:
            precio, _aprox = _catalogo_openrouter.precio_video(
                m, inputs.get("resolution", "720p"), self._audio(inputs), duracion,
                "image_to_video" if inputs.get("image_path") else "text_to_video")
            if precio is not None:
                return precio
        precio = PRECIOS.get((modelo, inputs.get("resolution", "720p"), self._audio(inputs)))
        if precio is None:
            from tools.provider_pricing import PriceQuoteRequired

            raise PriceQuoteRequired(f"No published price for {modelo} at {inputs.get('resolution')}")
        return round(precio * duracion, 4)

    def estimate_runtime(self, inputs: dict[str, Any]) -> float:
        return 60.0 + int(inputs.get("duration", 4)) * 10.0

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        if not _openrouter.clave():
            return ToolResult(success=False, error="No OpenRouter API key. " + self.install_instructions)
        inicio = time.time()
        try:
            resultado = self._generar(inputs)
        except Exception as exc:
            return ToolResult(success=False, error=f"OpenRouter video failed: {exc}")
        resultado.duration_seconds = round(time.time() - inicio, 2)
        return resultado

    def _generar(self, inputs: dict[str, Any]) -> ToolResult:
        from jsonschema import validate

        validate(inputs, self.input_schema)
        self._validar_modelo(inputs)
        modelo = inputs.get("model", MODELOS[0])
        duracion = int(inputs.get("duration", 4))
        cuerpo: dict[str, Any] = {
            "model": modelo,
            "prompt": inputs["prompt"],
            "duration": duracion,
            "resolution": inputs.get("resolution", "720p"),
            "aspect_ratio": inputs.get("aspect_ratio", "16:9"),
        }
        catalogado = _catalogo_openrouter.buscar("video", modelo)
        if modelo in MODELOS or (catalogado and catalogado["con_audio"]):
            cuerpo["generate_audio"] = self._audio(inputs)
        if inputs.get("seed") is not None:
            cuerpo["seed"] = int(inputs["seed"])
        cuadros = []
        if inputs.get("image_path"):
            cuadros.append({"type": "image_url", "image_url": {"url": _imagen(inputs["image_path"])}, "frame_type": "first_frame"})
        if inputs.get("last_image_path"):
            cuadros.append({"type": "image_url", "image_url": {"url": _imagen(inputs["last_image_path"])}, "frame_type": "last_frame"})
        if cuadros:
            cuerpo["frame_images"] = cuadros
        costo = self.estimate_cost(inputs)

        with _openrouter.pedir("/videos", cuerpo) as r:
            trabajo = json.load(r)
        if not trabajo.get("id"):
            raise RuntimeError("OpenRouter did not return a job id")
        limite = time.time() + int(inputs.get("timeout_seconds", 600))
        pausa = int(inputs.get("poll_interval_seconds", 5))
        while trabajo.get("status") not in FINALES:
            if time.time() > limite:
                # The job may still finish and be billed: report the id so it can be fetched.
                return ToolResult(success=False, cost_usd=costo, model=modelo,
                                  data={"job_id": trabajo["id"], "status": trabajo.get("status")},
                                  error=f"Timed out waiting for OpenRouter job {trabajo['id']}; it may still complete and be billed")
            time.sleep(pausa)
            with _openrouter.pedir(f"/videos/{trabajo['id']}") as r:
                trabajo = json.load(r)
        if trabajo["status"] != "completed":
            return ToolResult(success=False, model=modelo, data={"job_id": trabajo["id"], "status": trabajo["status"]},
                              error=f"OpenRouter job {trabajo['status']}: {str(trabajo.get('error'))[:300]}")

        salida = Path(inputs.get("output_path") or f"openrouter_video_{trabajo['id']}.mp4")
        salida.parent.mkdir(parents=True, exist_ok=True)
        with _openrouter.pedir(f"/videos/{trabajo['id']}/content") as r:
            video = r.read()
        if len(video) < 12 or video[4:8] != b"ftyp":
            raise RuntimeError("OpenRouter did not return an MP4")
        salida.write_bytes(video)
        cobrado = (trabajo.get("usage") or {}).get("cost")
        return ToolResult(
            success=True,
            data={
                "provider": self.provider, "model": modelo, "job_id": trabajo["id"], "duration": duracion,
                "resolution": cuerpo["resolution"], "aspect_ratio": cuerpo["aspect_ratio"],
                "generate_audio": cuerpo["generate_audio"], "output": str(salida),
            },
            artifacts=[str(salida)],
            cost_usd=float(cobrado) if cobrado is not None else costo,
            seed=cuerpo.get("seed"),
            model=modelo,
        )
