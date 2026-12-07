"""Text-to-speech through OpenRouter (Gemini TTS voices)."""

from __future__ import annotations

import time
import wave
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

VOCES = ["Charon", "Kore", "Puck", "Aoede", "Fenrir", "Leda", "Orus", "Zephyr"]


class OpenRouterTTS(BaseTool):
    name = "openrouter_tts"
    version = "0.1.0"
    tier = ToolTier.GENERATE
    capability = "tts"
    provider = "openrouter"
    stability = ToolStability.BETA
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.STOCHASTIC
    runtime = ToolRuntime.API

    dependencies = []
    install_instructions = _openrouter.INSTALL
    fallback_tools = []

    capabilities = ["text_to_speech", "voice_selection"]
    supports = {"voice_cloning": False, "multilingual": True, "offline": False, "native_audio": True}
    best_for = [
        "narration in Spanish and other languages with one API key",
        "steering tone and pace with plain-language instructions",
    ]
    not_good_for = ["voice cloning", "offline generation"]

    input_schema = {
        "type": "object",
        "required": ["text"],
        "properties": {
            "text": {"type": "string"},
            "voice": {"type": "string", "default": "Charon", "description": "Gemini voice name, e.g. " + ", ".join(VOCES)},
            "model": {"type": "string", "default": "google/gemini-3.8-flash-lite-tts"},
            "instructions": {"type": "string", "description": "How to say it: accent, tone, pace"},
            "output_path": {"type": "string", "description": "Path of the .wav file to write"},
        },
    }

    resource_profile = ResourceProfile(cpu_cores=1, ram_mb=256, vram_mb=0, disk_mb=50, network_required=True)
    retry_policy = RetryPolicy(max_retries=2, retryable_errors=["rate_limit", "timeout"])
    idempotency_key_fields = ["text", "voice", "model", "instructions"]
    side_effects = ["writes audio file to output_path", "calls OpenRouter speech API"]
    user_visible_verification = ["Listen to the narration for intelligibility, accent and tone"]

    def get_status(self) -> ToolStatus:
        return ToolStatus.AVAILABLE if _openrouter.clave() else ToolStatus.UNAVAILABLE

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        # Token-priced and small: about a cent per minute of speech. A rough upper bound.
        return round(len(inputs.get("text", "")) * 0.00002, 4)

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        if not _openrouter.clave():
            return ToolResult(success=False, error="No OpenRouter API key. " + self.install_instructions)
        inicio = time.time()
        modelo = inputs.get("model", "google/gemini-3.8-flash-lite-tts")
        voz = inputs.get("voice", "Charon")
        cuerpo = {"model": modelo, "input": inputs["text"], "voice": voz, "response_format": "pcm"}
        if inputs.get("instructions"):
            cuerpo["instructions"] = inputs["instructions"]
        try:
            with _openrouter.pedir("/audio/speech", cuerpo) as r:
                pcm, tipo = r.read(), r.headers.get("Content-Type", "")
        except Exception as exc:
            return ToolResult(success=False, error=f"OpenRouter TTS failed: {exc}")
        if len(pcm) < 2000:
            return ToolResult(success=False, error="OpenRouter TTS returned no audio")
        frecuencia = int(tipo.split("rate=")[1].split(";")[0]) if "rate=" in tipo else 24000
        salida = Path(inputs.get("output_path") or "openrouter_tts.wav").with_suffix(".wav")
        salida.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(salida), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(frecuencia)
            w.writeframes(pcm)
        return ToolResult(
            success=True,
            data={"provider": self.provider, "model": modelo, "voice": voz, "format": "wav",
                  "text_length": len(inputs["text"]),
                  "audio_duration_seconds": round(len(pcm) / 2 / frecuencia, 2), "output": str(salida)},
            artifacts=[str(salida)],
            cost_usd=self.estimate_cost(inputs),
            duration_seconds=round(time.time() - inicio, 2),
            model=modelo,
        )
