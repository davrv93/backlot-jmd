"""The person's own API keys, entered from the «Claves y guía» page.

Two keys cover the whole studio:

- DeepSeek (or another provider that speaks the same Messages API): pays for the agent that moves a production from
  one stage to the next (DeepSeek Harness web, started by agente.py), and optionally writes scripts in Backlot Local.
  Saved in ~/.config/backlot-local/deepseek.env, the same file Backlot Local reads (ia_guion.py), so it is typed once.
- OpenRouter: pays for generated video (Veo and others), images, voices and music (Lyria). Saved in <repo>/.env, where
  the tools, servicios.py and consumo.py already read it.

A key is never returned to the page (only whether it exists and its last 4 characters), never logged and never put on
a command line. «Probar» calls an endpoint that spends nothing.
"""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

from backlot.state import REPO_ROOT

CONFIG = Path.home() / ".config" / "backlot-local"
DEEPSEEK = CONFIG / "deepseek.env"
PROVEEDOR = CONFIG / "agente-proveedor.env"   # optional: another base URL for the agent
ENV = REPO_ROOT / ".env"
_CLAVE = re.compile(r"^[A-Za-z0-9._-]{16,300}$")
_BASE = re.compile(r"^https://[A-Za-z0-9.-]+(:\d{2,5})?(/[A-Za-z0-9._~/-]*)?$")
ENV_NUEVO = """# Claves de este estudio. Este archivo no se comparte ni se sube a ningún lado.
# Toda la generación de pago (video, imágenes, voz, música) sale por OpenRouter.
OPENMONTAGE_SOLO_PROVEEDOR=openrouter
"""


def _escribir(ruta: Path, texto: str) -> None:
    """Mode 600 from the first byte (on Windows the mode is ignored; the file stays in the user's profile)."""
    ruta.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(ruta, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(texto)
    try:
        os.chmod(ruta, 0o600)
    except OSError:
        pass


def _leer(ruta: Path, variable: str) -> Optional[str]:
    try:
        lineas = ruta.read_text(encoding="utf-8", errors="ignore").splitlines()
    except OSError:
        return None
    for linea in lineas:
        nombre, _, valor = linea.strip().partition("=")
        if nombre.strip() == variable:
            return valor.split(" #")[0].strip().strip("'\"") or None
    return None


def _poner(ruta: Path, variable: str, valor: Optional[str], nuevo: str = "") -> None:
    """Set or remove one VARIABLE= line and keep every other line of the file as it is."""
    try:
        lineas = ruta.read_text(encoding="utf-8", errors="ignore").splitlines()
    except OSError:
        lineas = nuevo.splitlines()
    resto = [l for l in lineas if l.strip().partition("=")[0].strip() != variable]
    if valor:
        resto.append(f"{variable}={valor}")
    _escribir(ruta, "\n".join(resto) + "\n")


def _limpia(clave: str) -> str:
    clave = "".join((clave or "").split())
    for prefijo in ("DEEPSEEK_API_KEY=", "OPENROUTER_API_KEY="):
        if clave.startswith(prefijo):
            clave = clave[len(prefijo):]
    return clave.strip("'\"")


# ── DeepSeek (the agent, and scripts in Backlot Local) ───────────────────────
def deepseek() -> tuple[Optional[str], Optional[str]]:
    """(key, source): the one saved from the page, or the one in the environment."""
    guardada = _leer(DEEPSEEK, "DEEPSEEK_API_KEY")
    if guardada:
        return guardada, "pagina"
    entorno = (os.environ.get("DEEPSEEK_API_KEY") or "").strip()
    return (entorno, "entorno") if entorno else (None, None)


def proveedor_base() -> Optional[str]:
    return _leer(PROVEEDOR, "DEEPSEEK_BASE_URL")


def entorno_agente() -> dict[str, str]:
    """What the agent process receives. Empty when the person saved nothing here (the agent then uses its own settings)."""
    clave, fuente = deepseek()
    if not clave or fuente != "pagina":
        return {}
    extra = {"DEEPSEEK_API_KEY": clave}
    base = proveedor_base()
    if base:
        extra["DEEPSEEK_BASE_URL"] = base
        extra["DEEPSEEK_SEARCH_BASE_URL"] = base.rstrip("/") + "/v1"
    return extra


def guardar_deepseek(clave: str, base: str = "") -> dict:
    clave, base = _limpia(clave), (base or "").strip().rstrip("/")
    if not _CLAVE.match(clave):
        raise ValueError("Esa clave no parece completa. Cópiala entera desde la página de tu proveedor.")
    if base and not _BASE.match(base):
        raise ValueError("La dirección del proveedor debe empezar con https:// y no llevar espacios.")
    _escribir(DEEPSEEK, f"DEEPSEEK_API_KEY={clave}\n")
    if base:
        _escribir(PROVEEDOR, f"DEEPSEEK_BASE_URL={base}\n")
    elif PROVEEDOR.is_file():
        PROVEEDOR.unlink()
    return estado()


def quitar_deepseek() -> dict:
    for ruta in (DEEPSEEK, PROVEEDOR):
        if ruta.is_file():
            ruta.unlink()
    return estado()


# ── OpenRouter (generated video, images, voices and music) ───────────────────
def openrouter() -> tuple[Optional[str], Optional[str]]:
    guardada = _leer(ENV, "OPENROUTER_API_KEY")
    if guardada:
        return guardada, "pagina"
    entorno = (os.environ.get("OPENROUTER_API_KEY") or "").strip()
    return (entorno, "entorno") if entorno else (None, None)


def guardar_openrouter(clave: str) -> dict:
    clave = _limpia(clave)
    if not _CLAVE.match(clave):
        raise ValueError("Esa clave no parece completa. Las de OpenRouter empiezan con «sk-or-».")
    _poner(ENV, "OPENROUTER_API_KEY", clave, ENV_NUEVO)
    os.environ["OPENROUTER_API_KEY"] = clave  # this server's own readers (prices, balance) see it at once
    return estado()


def quitar_openrouter() -> dict:
    if ENV.is_file():
        _poner(ENV, "OPENROUTER_API_KEY", None)
    os.environ.pop("OPENROUTER_API_KEY", None)
    return estado()


# ── Checks that spend nothing ────────────────────────────────────────────────
def _get(url: str, clave: str) -> tuple[int, dict]:
    pedido = urllib.request.Request(url, headers={"Authorization": "Bearer " + clave, "Accept": "application/json",
                                                  "User-Agent": "backlot/1.0"})
    try:
        with urllib.request.urlopen(pedido, timeout=15) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as exc:
        return exc.code, {}


def probar_deepseek() -> dict:
    clave, _ = deepseek()
    if not clave:
        return {"ok": False, "detalle": "Aún no hay una clave guardada."}
    base = proveedor_base()
    if base:
        return {"ok": True, "detalle": "Guardada. Con otro proveedor la prueba real es el primer mensaje a tu agente."}
    try:
        codigo, _datos = _get("https://api.deepseek.com/models", clave)
        if codigo == 401:
            return {"ok": False, "detalle": "DeepSeek no aceptó la clave. Revisa que esté completa."}
        if codigo != 200:
            return {"ok": False, "detalle": f"DeepSeek respondió {codigo}. Prueba otra vez en un momento."}
        saldo = None
        codigo, datos = _get("https://api.deepseek.com/user/balance", clave)
        if codigo == 200:
            for fila in datos.get("balance_infos") or []:
                if fila.get("currency") == "USD":
                    saldo = float(fila.get("total_balance") or 0)
        return {"ok": True, "saldo": saldo,
                "detalle": "La clave funciona." + (f" Saldo: US$ {saldo:.2f}." if saldo is not None else "")}
    except (OSError, ValueError):
        return {"ok": False, "detalle": "No se pudo conectar con DeepSeek. Revisa tu internet."}


def probar_openrouter() -> dict:
    clave, _ = openrouter()
    if not clave:
        return {"ok": False, "detalle": "Aún no hay una clave guardada."}
    try:
        codigo, datos = _get("https://openrouter.ai/api/v1/key", clave)
    except (OSError, ValueError):
        return {"ok": False, "detalle": "No se pudo conectar con OpenRouter. Revisa tu internet."}
    if codigo == 401:
        return {"ok": False, "detalle": "OpenRouter no aceptó la clave. Revisa que esté completa y vigente."}
    if codigo != 200:
        return {"ok": False, "detalle": f"OpenRouter respondió {codigo}. Prueba otra vez en un momento."}
    resto = (datos.get("data") or {}).get("limit_remaining")
    return {"ok": True, "saldo": float(resto) if resto is not None else None,
            "detalle": "La clave funciona." + (f" Disponible: US$ {float(resto):.2f}." if resto is not None else "")}


def estado() -> dict:
    from backlot import agente

    ds, fuente_ds = deepseek()
    orr, fuente_or = openrouter()
    return {
        "deepseek": {"configurada": bool(ds), "final": ds[-4:] if ds else None, "fuente": fuente_ds,
                     "base": proveedor_base()},
        "openrouter": {"configurada": bool(orr), "final": orr[-4:] if orr else None, "fuente": fuente_or},
        "agente": {"instalado": agente.buscar_dsh() is not None},
    }
