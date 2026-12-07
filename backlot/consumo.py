"""What the studio has spent, always on screen: OpenRouter and DeepSeek.

OpenRouter: balance (credits minus usage), spend today, and spend since this
Backlot started and since the project was opened. DeepSeek: the agent's balance
and spend since the project was opened. The key is read here and never returned.
"""

from __future__ import annotations

import json
import os
import threading
import time
import urllib.request
from typing import Any, Optional

from backlot import agente
from backlot.state import PROJECTS_DIR, REPO_ROOT

BASE = "https://openrouter.ai/api/v1"
ARCHIVO = PROJECTS_DIR / ".agente" / "consumo-base.json"
_cache: dict[str, Any] = {"t": 0.0, "or": None}
_inicio: dict[str, Optional[float]] = {"or": None}
_candado = threading.Lock()


def _clave() -> Optional[str]:
    valor = (os.environ.get("OPENROUTER_API_KEY") or "").strip()
    if valor:
        return valor
    try:
        for linea in (REPO_ROOT / ".env").read_text(encoding="utf-8", errors="ignore").splitlines():
            nombre, _, resto = linea.strip().partition("=")
            if nombre.strip() == "OPENROUTER_API_KEY":
                return resto.split("#")[0].strip().strip("'\"") or None
    except OSError:
        pass
    return None


def _get(ruta: str, clave: str) -> dict:
    req = urllib.request.Request(BASE + ruta, headers={"Authorization": "Bearer " + clave,
                                                      "User-Agent": "openmontage-backlot/1.0"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.load(r).get("data") or {}


def _openrouter() -> Optional[dict]:
    """Balance and usage, refreshed at most every 20 s."""
    with _candado:
        if time.time() - _cache["t"] < 20:
            return _cache["or"]
        clave = _clave()
        datos = None
        if clave:
            try:
                llave = _get("/key", clave)
                datos = {"usado": float(llave.get("usage") or 0), "hoy": float(llave.get("usage_daily") or 0),
                         "limite_restante": llave.get("limit_remaining")}
                try:
                    creditos = _get("/credits", clave)
                    datos["saldo"] = float(creditos.get("total_credits") or 0) - float(creditos.get("total_usage") or 0)
                except Exception:
                    # Keys without credit-read permission still report their own limit.
                    datos["saldo"] = float(datos["limite_restante"]) if datos["limite_restante"] is not None else None
            except Exception:
                datos = {"error": "No se pudo leer OpenRouter"}
        _cache.update(t=time.time(), **{"or": datos})
        if datos and "usado" in datos and _inicio["or"] is None:
            _inicio["or"] = datos["usado"]
        return datos


def _bases() -> dict:
    try:
        return json.loads(ARCHIVO.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _base_proyecto(proyecto: str, usado: Optional[float]) -> Optional[float]:
    """OpenRouter usage when the project was first opened in the board."""
    if not proyecto or usado is None:
        return None
    bases = _bases()
    if proyecto not in bases:
        bases[proyecto] = {"openrouter": usado, "fecha": time.time()}
        ARCHIVO.parent.mkdir(parents=True, exist_ok=True)
        ARCHIVO.write_text(json.dumps(bases), encoding="utf-8")
    return bases[proyecto].get("openrouter")


def _deepseek(proyecto: str) -> dict:
    enlace = agente._vivo()
    saldo = agente.saldo(enlace) if enlace else None
    inicial = agente._saldos().get(proyecto) if proyecto else None
    gastado = round(inicial - saldo, 4) if saldo is not None and inicial is not None else None
    return {"saldo": saldo, "proyecto": max(0.0, gastado) if gastado is not None else None, "conectado": bool(enlace)}


def estado(proyecto: str = "") -> dict:
    o = _openrouter()
    salida: dict[str, Any] = {"actualizado": time.time(), "clave_openrouter": _clave() is not None}
    if o and "usado" in o:
        base = _base_proyecto(proyecto, o["usado"])
        salida["openrouter"] = {
            "saldo": o.get("saldo"), "hoy": o["hoy"],
            "sesion": round(o["usado"] - (_inicio["or"] or o["usado"]), 4),
            "proyecto": round(o["usado"] - base, 4) if base is not None else None,
        }
    elif o:
        salida["openrouter"] = {"error": o.get("error")}
    salida["deepseek"] = _deepseek(proyecto)
    partes = [salida.get("openrouter", {}).get("proyecto"), salida["deepseek"].get("proyecto")]
    salida["total_proyecto"] = round(sum(p for p in partes if p is not None), 4) if any(p is not None for p in partes) else None
    return salida
