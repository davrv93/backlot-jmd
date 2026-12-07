"""Instrumental music through OpenRouter (Google Lyria clips of about 30 seconds)."""

from __future__ import annotations

import base64
import json
import time
from pathlib import Path
from typing import Any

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


class OpenRouterMusic(BaseTool):
    name = "openrouter_music"
    version = "0.1.0"
    tier = ToolTier.GENERATE
    capability = "music_generation"
    provider = "openrouter"
    stability = ToolStability.BETA
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.STOCHASTIC
    runtime = ToolRuntime.API

    dependencies = []
    install_instructions = _openrouter.INSTALL
    fallback_tools = []

    capabilities = ["text_to_music"]
    supports = {"instrumental": True, "vocals": False, "offline": False}
    best_for = ["a 30-second instrumental bed described in words: mood, tempo, instruments"]
    not_good_for = ["tracks longer than about 30 seconds in one pass", "songs with lyrics"]

    input_schema = {
        "type": "object",
        "required": ["prompt"],
        "properties": {
            "prompt": {"type": "string", "description": "Mood, tempo, instruments; say it is instrumental"},
            "model": {"type": "string", "default": "google/lyria-3-clip-preview"},
            "output_path": {"type": "string", "description": "Path of the .mp3 file to write"},
        },
    }

    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=256, vram_mb=0, disk_mb=50, network_required=True)
    retry_policy = RetryPolicy(max_retries=1, retryable_errors=["rate_limit", "timeout"])
    idempotency_key_fields = ["prompt", "model"]
    side_effects = ["writes audio file to output_path", "calls OpenRouter chat API with audio output"]
    user_visible_verification = ["Listen to the track: mood, loudness and a clean ending"]

    def get_status(self) -> ToolStatus:
        return ToolStatus.AVAILABLE if _openrouter.clave() else ToolStatus.UNAVAILABLE

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        return 0.04  # one Lyria clip, measured on 2026-11-05

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        if not _openrouter.clave():
            return ToolResult(success=False, error="No OpenRouter API key. " + self.install_instructions)
        inicio = time.time()
        modelo = inputs.get("model", "google/lyria-3-clip-preview")
        cuerpo = {"model": modelo, "modalities": ["text", "audio"], "audio": {"format": "mp3"}, "stream": True,
                  "messages": [{"role": "user", "content": inputs["prompt"]}]}
        partes: list[str] = []
        try:
            with _openrouter.pedir("/chat/completions", cuerpo, espera=420) as r:
                for linea in r:
                    linea = linea.decode("utf-8", errors="ignore").strip()
                    if not linea.startswith("data: ") or linea == "data: [DONE]":
                        continue
                    evento = json.loads(linea[6:])
                    if evento.get("error"):
                        raise RuntimeError(str(evento["error"])[:300])
                    for c in evento.get("choices") or []:
                        partes.append(((c.get("delta") or {}).get("audio") or {}).get("data") or "")
            audio = base64.b64decode("".join(partes))
        except Exception as exc:
            return ToolResult(success=False, error=f"OpenRouter music failed: {exc}")
        if len(audio) < 2000:
            return ToolResult(success=False, error="OpenRouter music returned no audio")
        salida = Path(inputs.get("output_path") or "openrouter_music.mp3").with_suffix(".mp3")
        salida.parent.mkdir(parents=True, exist_ok=True)
        salida.write_bytes(audio)
        return ToolResult(
            success=True,
            data={"provider": self.provider, "model": modelo, "format": "mp3", "output": str(salida)},
            artifacts=[str(salida)],
            cost_usd=self.estimate_cost(inputs),
            duration_seconds=round(time.time() - inicio, 2),
            model=modelo,
        )
