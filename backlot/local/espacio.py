"""Per-person folder for the student version (BACKLOT_MODO=alumno).

The student service sets this folder for each request and for each render, so logos and the voice cache land in
that person's folder instead of the shared ones. Without it (the instructor's local version) nothing changes:
every module keeps its usual folder.

contextvars travel with asyncio.to_thread, so a request handler sets it once and the worker thread sees it.
"""

from __future__ import annotations

import contextvars
from pathlib import Path

_carpeta: contextvars.ContextVar[Path | None] = contextvars.ContextVar("backlot_carpeta_persona", default=None)


def usar(carpeta: Path) -> contextvars.Token:
    return _carpeta.set(carpeta)


def soltar(token: contextvars.Token) -> None:
    _carpeta.reset(token)


def carpeta() -> Path | None:
    return _carpeta.get()


# ── The person's own API keys (student version): <carpeta>/claves/<nombre>.env, mode 600 from the start ──
def ruta_clave(nombre: str) -> Path | None:
    c = carpeta()
    return c / "claves" / f"{nombre}.env" if c else None


def guardar_clave(ruta: Path, variable: str, valor: str) -> None:
    import os
    ruta.parent.mkdir(parents=True, exist_ok=True)
    os.chmod(ruta.parent, 0o700)
    fd = os.open(ruta, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(f"{variable}={valor}\n")
    os.chmod(ruta, 0o600)


def leer_clave(ruta: Path | None, variable: str) -> str | None:
    if not ruta or not ruta.is_file():
        return None
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        if linea.startswith(variable + "="):
            return linea.split("=", 1)[1].strip().strip("\"'") or None
    return None
