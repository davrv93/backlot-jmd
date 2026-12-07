"""Answers to approval gates, written by the board and read by the agent.

The board never advances a stage: it only records the viewer's decision in
``projects/<id>/respuestas/<stage>.json``. The agent reads it with
``python -m backlot esperar <id> <stage>`` and writes the checkpoint itself,
so the checkpoint rules stay in one place.
"""

from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

DECISIONES = ("aprobar", "cambios", "detener")


def _carpeta(project_dir: Path) -> Path:
    return Path(project_dir) / "respuestas"


def guardar_respuesta(project_dir: Path, stage: str, decision: str, nota: str = "") -> dict[str, Any]:
    carpeta = _carpeta(project_dir)
    carpeta.mkdir(exist_ok=True)
    data = {"stage": stage, "decision": decision, "nota": nota,
            "fecha": datetime.now(timezone.utc).isoformat()}
    fd, tmp = tempfile.mkstemp(dir=carpeta, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, carpeta / f"{Path(stage).name}.json")
    return data


def leer_respuestas(project_dir: Path) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    carpeta = _carpeta(project_dir)
    if not carpeta.is_dir():
        return out
    for f in carpeta.glob("*.json"):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if isinstance(data, dict):
            out[f.stem] = data
    return out


def respuesta_vigente(project_dir: Path, stage: str) -> Optional[dict[str, Any]]:
    """The answer for this gate, ignoring one given to an older version of it."""
    data = leer_respuestas(project_dir).get(stage)
    if not data:
        return None
    try:
        with open(Path(project_dir) / f"checkpoint_{stage}.json", encoding="utf-8") as f:
            marca = json.load(f).get("timestamp")
    except (OSError, ValueError):
        marca = None
    if marca and _fecha(data.get("fecha")) < _fecha(marca):
        return None
    return data


def _fecha(valor: Any) -> datetime:
    try:
        d = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    except ValueError:
        return datetime.min.replace(tzinfo=timezone.utc)
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
