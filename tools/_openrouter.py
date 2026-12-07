"""Shared OpenRouter plumbing for the video, speech and music tools.

One key (OPENROUTER_API_KEY) reaches every model below. The key is read from the
environment only and is never logged or returned.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any, Optional

BASE = "https://openrouter.ai/api/v1"
ENV = "OPENROUTER_API_KEY"
INSTALL = (
    "Set OPENROUTER_API_KEY in .env (one key covers video, speech and music).\n"
    "  Get one at https://openrouter.ai/keys"
)


def clave() -> Optional[str]:
    return (os.environ.get(ENV) or "").strip() or None


def pedir(ruta: str, cuerpo: Optional[dict[str, Any]] = None, espera: float = 300):
    """Open a request to OpenRouter. The caller reads and closes the response."""
    key = clave()
    if not key:
        raise RuntimeError("No OpenRouter API key. " + INSTALL)
    req = urllib.request.Request(
        BASE + ruta,
        data=json.dumps(cuerpo).encode("utf-8") if cuerpo is not None else None,
        headers={
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "X-Title": "OpenMontage",
        },
    )
    try:
        return urllib.request.urlopen(req, timeout=espera)
    except urllib.error.HTTPError as exc:
        detalle = exc.read()[:400].decode("utf-8", errors="ignore")
        raise RuntimeError(f"OpenRouter HTTP {exc.code}: {detalle}") from exc
