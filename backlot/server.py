"""Backlot server — FastAPI app: board state API, SSE change feed, media.

The watcher observes ``projects/`` with watchfiles; on any change it bumps a
per-project version and wakes SSE subscribers, who tell the browser to
refetch state. The server never writes to project directories.
"""

from __future__ import annotations

import asyncio
import json
import os
import subprocess
import time
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from backlot import agente, ajustes, claves, consumo, servicios
from backlot.respuestas import DECISIONES, guardar_respuesta, respuesta_vigente
from backlot.state import PROJECTS_DIR, REPO_ROOT, escuchas, list_projects, load_board_state, summarize_project

UI_DIR = Path(__file__).resolve().parent / "ui"
# Classroom mode: Backlot runs inside a student's container behind the school's proxy, which
# authenticates the viewer and only forwards paths under /api/. The student's own agent runs
# beside the board (not through it), and the image is read-only except the work folder.
AULA = os.environ.get("BACKLOT_AULA") == "1"
PREFIJO_AULA = "/api/_"
THUMB_CACHE_DIR = Path(os.environ.get("BACKLOT_CACHE_DIR") or (REPO_ROOT / ".backlot")) / "thumbs"
THUMB_WIDTHS = (320, 640, 960)

# Paths inside a project whose changes are pure noise for the board.
_IGNORE_PARTS = {"node_modules", ".git", "__pycache__", ".cache"}

SSE_HEARTBEAT_SECONDS = 15


def _ui_html(name: str, assets: tuple[str, ...]) -> HTMLResponse:
    html = (UI_DIR / name).read_text(encoding="utf-8")
    for asset in assets:
        path = UI_DIR / asset
        if path.is_file():
            version = str(int(path.stat().st_mtime))
            html = html.replace(f"/ui/{asset}", f"/ui/{asset}?v={version}")
    return HTMLResponse(html)


class ChangeHub:
    """Fan-out of project-change notifications to SSE subscribers.

    Subscriptions are filtered: a board subscribed to one project only ever
    receives that project's ids, so unrelated-project bursts can't flood its
    queue and starve out the one notification it actually needs.
    """

    def __init__(self) -> None:
        self._subscribers: dict[asyncio.Queue, Optional[str]] = {}

    def subscribe(self, project_id: Optional[str] = None) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=64)
        self._subscribers[q] = project_id
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._subscribers.pop(q, None)

    def publish(self, project_id: str) -> None:
        for q, only in list(self._subscribers.items()):
            if only is not None and only != project_id:
                continue
            try:
                q.put_nowait(project_id)
            except asyncio.QueueFull:
                # Queue holds only THIS subscriber's relevant ids, so a full
                # queue already guarantees a pending wake-up → safe to drop.
                pass


hub = ChangeHub()

# Library summaries are expensive to derive (full state parse per project);
# cache per project and invalidate from the watcher.
_summary_cache: dict[str, dict] = {}


def _invalidate_summary(project_id: str) -> None:
    _summary_cache.pop(project_id, None)


def _cached_summaries() -> list[dict]:
    if not PROJECTS_DIR.is_dir():
        return []
    summaries = []
    for entry in sorted(PROJECTS_DIR.iterdir()):
        if not entry.is_dir() or entry.name.startswith(("_", ".")):
            continue
        cached = _summary_cache.get(entry.name)
        if cached is None:
            try:
                cached = summarize_project(entry)
            except Exception:
                cached = {
                    "project_id": entry.name, "title": entry.name,
                    "pipeline_type": "unknown", "has_pipeline_state": False,
                    "poster": None, "live": False, "last_activity": 0,
                    "active_stage": None, "awaiting_human": False,
                    "stage_states": [], "completed_count": 0,
                    "render_count": 0, "scene_count": 0, "error": "unreadable",
                }
            _summary_cache[entry.name] = cached
        summaries.append(cached)
    summaries.sort(key=lambda s: (not s["live"], -(s["last_activity"] or 0)))
    return summaries


# Watch-loop hot path: pure string comparison, no per-path filesystem calls
# (change batches can be thousands of paths during a render).
import os as _os

_PROJECTS_ROOT_STR = _os.path.normcase(str(PROJECTS_DIR.resolve()))


def _project_of_change(path_str: str) -> Optional[str]:
    """Map a changed filesystem path to a project id (None = irrelevant)."""
    norm = _os.path.normcase(_os.path.normpath(path_str))
    if not norm.startswith(_PROJECTS_ROOT_STR):
        return None
    rel = norm[len(_PROJECTS_ROOT_STR):].lstrip("\\/")
    if not rel:
        return None
    parts = rel.replace("\\", "/").split("/")
    if _IGNORE_PARTS.intersection(parts):
        return None
    return parts[0]


async def _watch_projects() -> None:
    """Background task: watch projects/ and publish debounced changes."""
    try:
        from watchfiles import awatch
    except ImportError:
        return  # watcher unavailable → board still works via manual refresh
    if not PROJECTS_DIR.is_dir():
        return
    async for changes in awatch(PROJECTS_DIR, recursive=True, step=400):
        touched: set[str] = set()
        for _change, path_str in changes:
            pid = _project_of_change(path_str)
            if pid:
                touched.add(pid)
        for pid in touched:
            _invalidate_summary(pid)
            hub.publish(pid)


@asynccontextmanager
async def _lifespan(app: FastAPI):
    """Own and cleanly stop the project watcher with FastAPI's lifespan API."""

    task = asyncio.create_task(_watch_projects())
    app.state.watch_task = task
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


def create_app() -> FastAPI:
    app = FastAPI(title="Backlot", docs_url=None, redoc_url=None, lifespan=_lifespan)

    # ---- API ----------------------------------------------------------

    @app.get("/api/health")
    async def health() -> dict:
        return {"ok": True, "app": "backlot"}

    @app.get("/api/projects")
    async def projects() -> list:
        return await asyncio.to_thread(_cached_summaries)

    @app.get("/api/project/{project_id}/state")
    async def project_state(project_id: str) -> dict:
        project_dir = _safe_project_dir(project_id)
        state = await asyncio.to_thread(load_board_state, project_dir)
        state["respuestas"] = {
            s["name"]: r for s in state["stages"]
            if (r := respuesta_vigente(project_dir, s["name"])) is not None
        }
        state["agente_conectado"] = agente.buscar_dsh() is not None
        state["escuchas"] = escuchas(project_dir, state)
        state["referencias"] = _referencias(project_dir)
        state["modo_aula"] = AULA
        state["version_medios"] = await asyncio.to_thread(_version_medios, project_dir)
        return state

    @app.get("/api/servicios")
    async def servicios_estado() -> dict:
        return await asyncio.to_thread(servicios.estado)

    @app.post("/api/servicios")
    async def servicios_guardar(request: Request) -> dict:
        return await asyncio.to_thread(servicios.guardar, await _json_propio(request))

    @app.get("/api/consumo")
    async def consumo_estado(proyecto: str = "") -> dict:
        return await asyncio.to_thread(consumo.estado, proyecto[:200])

    # The person's own keys (DeepSeek for the agent, OpenRouter for generated media). Never returned, only their state.
    @app.get("/api/claves")
    async def claves_estado() -> dict:
        return await asyncio.to_thread(claves.estado)

    @app.post("/api/claves/{servicio}")
    async def claves_guardar(servicio: str, request: Request) -> dict:
        datos = await _json_propio(request)
        try:
            if servicio == "deepseek":
                return await asyncio.to_thread(claves.guardar_deepseek, str(datos.get("clave") or "")[:400],
                                               str(datos.get("base") or "")[:300])
            if servicio == "openrouter":
                return await asyncio.to_thread(claves.guardar_openrouter, str(datos.get("clave") or "")[:400])
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        raise HTTPException(status_code=404, detail="servicio desconocido")

    @app.post("/api/claves/{servicio}/{accion}")
    async def claves_accion(servicio: str, accion: str, request: Request) -> dict:
        await _json_propio(request)
        tabla = {("deepseek", "probar"): claves.probar_deepseek, ("deepseek", "quitar"): claves.quitar_deepseek,
                 ("openrouter", "probar"): claves.probar_openrouter, ("openrouter", "quitar"): claves.quitar_openrouter}
        funcion = tabla.get((servicio, accion))
        if not funcion:
            raise HTTPException(status_code=404, detail="acción desconocida")
        return await asyncio.to_thread(funcion)

    @app.get("/api/agente")
    async def agente_estado() -> dict:
        return await asyncio.to_thread(agente.estado)

    @app.post("/api/agente/iniciar")
    async def agente_iniciar(request: Request) -> dict:
        _exigir_mismo_origen(request)
        return {"url": await _con_agente(agente.iniciar)}

    @app.post("/api/agente/pedido")
    async def agente_pedido(request: Request) -> dict:
        datos = await _json_propio(request)
        texto, titulo = str(datos.get("texto") or "").strip(), str(datos.get("titulo") or "").strip()
        if not texto or len(texto) > 3000 or not titulo or len(titulo) > 160:
            raise HTTPException(status_code=400, detail="escribe de qué trata tu video")
        return {"proyecto": await _con_agente(agente.enviar_pedido, texto, titulo)}

    @app.get("/api/project/{project_id}/agente")
    async def agente_conversacion(project_id: str) -> dict:
        _safe_project_dir(project_id)
        try:
            charla = await asyncio.to_thread(agente.conversacion, project_id)
        except (OSError, RuntimeError, ValueError, KeyError):
            charla = {"disponible": True, "conectado": agente.conectado(project_id), "trabajando": False,
                      "mensajes": [], "permiso": None, "tokens": 0, "saldo": None, "costo": None, "error": True}
        etapas = (await asyncio.to_thread(load_board_state, _safe_project_dir(project_id)))["stages"]
        charla["espera"] = next((s["name"] for s in etapas if s["status"] == "awaiting_human"), None)
        charla["etapa"] = next((s["name"] for s in etapas if s["status"] == "in_progress"), None)
        return charla

    @app.post("/api/project/{project_id}/agente/mensaje")
    async def agente_mensaje(project_id: str, request: Request) -> dict:
        datos = await _json_propio(request)
        _safe_project_dir(project_id)
        texto = str(datos.get("texto") or "").strip()
        if not texto or len(texto) > 3000:
            raise HTTPException(status_code=400, detail="escribe un mensaje de hasta 3000 caracteres")
        await _con_agente(agente.hablar, project_id, texto)
        return {"ok": True}

    @app.post("/api/project/{project_id}/agente/permiso")
    async def agente_permiso(project_id: str, request: Request) -> dict:
        datos = await _json_propio(request)
        _safe_project_dir(project_id)
        if not isinstance(datos.get("permitir"), bool):
            raise HTTPException(status_code=400, detail="indica si permites o rechazas")
        await _con_agente(agente.responder_permiso, project_id, datos["permitir"])
        return {"ok": True}

    @app.post("/api/project/{project_id}/agente/cancelar")
    async def agente_cancelar(project_id: str, request: Request) -> dict:
        _exigir_mismo_origen(request)
        _safe_project_dir(project_id)
        await _con_agente(agente.cancelar, project_id)
        return {"ok": True}

    @app.post("/api/project/{project_id}/respuesta/{stage}")
    async def responder(project_id: str, stage: str, request: Request) -> dict:
        """Save the viewer's answer to a gate. The agent reads it and applies it."""
        _exigir_mismo_origen(request)
        if not request.headers.get("content-type", "").startswith("application/json"):
            raise HTTPException(status_code=415, detail="se espera JSON")
        project_dir = _safe_project_dir(project_id)
        try:
            body = await request.json()
        except ValueError:
            raise HTTPException(status_code=400, detail="JSON inválido")
        decision = body.get("decision") if isinstance(body, dict) else None
        nota = str(body.get("nota") or "").strip() if isinstance(body, dict) else ""
        if decision not in DECISIONES:
            raise HTTPException(status_code=400, detail="decisión inválida")
        if decision == "cambios" and not nota:
            raise HTTPException(status_code=400, detail="escribe qué quieres cambiar")
        if len(nota) > 2000:
            raise HTTPException(status_code=400, detail="la nota supera 2000 caracteres")
        current = next((s for s in load_board_state(project_dir)["stages"] if s["name"] == stage), None)
        if not current or current["status"] != "awaiting_human":
            raise HTTPException(status_code=409, detail="esta etapa no espera respuesta")
        guardada = guardar_respuesta(project_dir, stage, decision, nota)
        try:
            enviada = await asyncio.to_thread(agente.avisar_respuesta, project_id, stage, decision, nota)
        except (OSError, RuntimeError, TimeoutError, KeyError):
            enviada = False
        return {**guardada, "enviada_al_agente": enviada}

    @app.get("/api/project/{project_id}/events")
    async def project_events(project_id: str, request: Request) -> StreamingResponse:
        _safe_project_dir(project_id)  # 404 early for unknown projects

        async def stream():
            q = hub.subscribe(project_id)
            try:
                yield _sse({"type": "hello", "project_id": project_id})
                while True:
                    if await request.is_disconnected():
                        return
                    try:
                        await asyncio.wait_for(q.get(), timeout=SSE_HEARTBEAT_SECONDS)
                    except asyncio.TimeoutError:
                        yield _sse({"type": "heartbeat", "ts": time.time()})
                        continue
                    # Coalesce bursts: drain anything else queued.
                    while not q.empty():
                        try:
                            q.get_nowait()
                        except asyncio.QueueEmpty:
                            break
                    yield _sse({"type": "change", "project_id": project_id})
            finally:
                hub.unsubscribe(q)

        return StreamingResponse(stream(), media_type="text/event-stream", headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        })

    @app.get("/api/library/events")
    async def library_events(request: Request) -> StreamingResponse:
        async def stream():
            q = hub.subscribe()
            try:
                yield _sse({"type": "hello"})
                while True:
                    if await request.is_disconnected():
                        return
                    try:
                        changed = await asyncio.wait_for(q.get(), timeout=SSE_HEARTBEAT_SECONDS)
                    except asyncio.TimeoutError:
                        yield _sse({"type": "heartbeat", "ts": time.time()})
                        continue
                    while not q.empty():
                        try:
                            q.get_nowait()
                        except asyncio.QueueEmpty:
                            break
                    yield _sse({"type": "change", "project_id": changed})
            finally:
                hub.unsubscribe(q)

        return StreamingResponse(stream(), media_type="text/event-stream", headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        })

    # ---- Thumbnails (downscaled, cached on disk) ------------------------

    @app.get("/thumb/{project_id}/{file_path:path}")
    async def thumb(project_id: str, file_path: str, w: int = 640) -> FileResponse:
        project_dir = _safe_project_dir(project_id)
        target = (project_dir / file_path).resolve()
        try:
            target.relative_to(project_dir.resolve())
        except ValueError:
            raise HTTPException(status_code=403, detail="path escapes project")
        if not target.is_file():
            raise HTTPException(status_code=404, detail="media not found")
        width = min(THUMB_WIDTHS, key=lambda x: abs(x - w))
        cached = await asyncio.to_thread(_thumbnail_for, target, width)
        if cached is None:
            # Never fall back to raw video bytes for an <img> consumer (F-03);
            # non-thumbable images are safe to serve as-is.
            if target.suffix.lower() in {".mp4", ".webm", ".mov"}:
                raise HTTPException(status_code=404, detail="no poster frame available")
            return FileResponse(target)
        return FileResponse(cached, media_type="image/jpeg")

    # ---- Media (range requests handled by FileResponse) ---------------

    @app.get("/media/{project_id}/{file_path:path}")
    async def media(project_id: str, file_path: str) -> FileResponse:
        project_dir = _safe_project_dir(project_id)
        target = (project_dir / file_path).resolve()
        try:
            target.relative_to(project_dir.resolve())
        except ValueError:
            raise HTTPException(status_code=403, detail="path escapes project")
        if not target.is_file():
            raise HTTPException(status_code=404, detail="media not found")
        return FileResponse(target)

    # ---- UI ------------------------------------------------------------

    @app.get("/frame/{project_id}")
    async def frame(project_id: str, t: float, w: int = 480) -> FileResponse:
        """A still from the newest render, for the storyboard panels."""
        project_dir = _safe_project_dir(project_id)
        if not 0 <= t <= 36000 or not 64 <= w <= 1280:
            raise HTTPException(status_code=400, detail="parámetros inválidos")
        renders = (await asyncio.to_thread(load_board_state, project_dir))["media"]["renders"]
        if not renders:
            raise HTTPException(status_code=404, detail="todavía no hay video")
        cached = await asyncio.to_thread(_cuadro_de, project_dir / renders[0]["path"], project_dir, t, w)
        if cached is None:
            raise HTTPException(status_code=404, detail="no se pudo extraer el cuadro")
        return FileResponse(cached, media_type="image/jpeg")

    @app.post("/api/project/{project_id}/ajustar")
    async def ajustar_render(project_id: str, request: Request) -> dict:
        """Create an adjusted copy of the newest render: gain, filter, trim."""
        datos = await _json_propio(request)
        project_dir = _safe_project_dir(project_id)
        try:
            ganancia = float(datos.get("ganancia_db") or 0)
            inicio = float(datos.get("inicio") or 0)
            fin = float(datos["fin"]) if datos.get("fin") not in (None, "") else None
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="los valores deben ser números")
        filtro = datos.get("filtro") or "ninguno"
        if not -12 <= ganancia <= 12 or filtro not in ajustes.FILTROS or inicio < 0 or (fin is not None and fin - inicio < 0.5):
            raise HTTPException(status_code=400, detail="ajuste fuera de rango")
        if not ganancia and filtro == "ninguno" and not inicio and fin is None:
            raise HTTPException(status_code=400, detail="cambia algo antes de crear la versión")
        video = await _render_actual(project_dir)
        try:
            salida = await asyncio.to_thread(ajustes.ajustar, video, ganancia, filtro, inicio, fin)
        except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
            raise HTTPException(status_code=500, detail="No se pudo crear la versión ajustada") from exc
        return {"path": f"renders/{salida.name}"}

    @app.get("/api/project/{project_id}/movimiento")
    async def movimiento(project_id: str, f: str = "") -> dict:
        project_dir = _safe_project_dir(project_id)
        video = _video_del_proyecto(project_dir, f) if f else await _render_actual(project_dir)
        return await asyncio.to_thread(ajustes.movimiento, video)

    @app.get("/cebolla/{project_id}")
    async def cebolla(project_id: str, a: float, b: float, n: int = 6, w: int = 640, f: str = "") -> FileResponse:
        project_dir = _safe_project_dir(project_id)
        if not 0 <= a < b <= 36000 or not 2 <= n <= 12 or not 160 <= w <= 1280:
            raise HTTPException(status_code=400, detail="parámetros inválidos")
        video = _video_del_proyecto(project_dir, f) if f else await _render_actual(project_dir)
        imagen = await asyncio.to_thread(ajustes.cebolla, video, project_dir / ".cache" / "cebolla", a, b, n, w)
        if imagen is None:
            raise HTTPException(status_code=404, detail="no se pudo crear la imagen")
        return FileResponse(imagen, media_type="image/jpeg")

    @app.get("/p/{project_id}")
    async def board_page(project_id: str) -> HTMLResponse:
        if AULA:
            return _aula_html()
        return _ui_html("board.html", ("board.css", "board.js", "vistas-etapa.js", "herramientas.js", "agente.css", "agente-barra.js"))

    @app.get("/p/{project_path:path}")
    async def board_page_path(project_path: str) -> HTMLResponse:
        if AULA:
            return _aula_html()
        return _ui_html("board.html", ("board.css", "board.js", "vistas-etapa.js", "herramientas.js", "agente.css", "agente-barra.js"))

    @app.get("/agente")
    async def agente_page() -> HTMLResponse:
        return _ui_html("agente.html", ("board.css", "agente.css", "agente.js"))

    @app.get("/claves")
    async def claves_page() -> HTMLResponse:
        return _ui_html("claves.html", ("board.css", "claves.css", "claves.js"))

    # Backlot Local: pedido → idea del catálogo → MP4, con reglas y render locales.
    from backlot.local.api import registrar as registrar_local
    registrar_local(app, json_propio=_json_propio, exigir_origen=_exigir_mismo_origen,
                    carpeta_proyecto=_safe_project_dir, ui_html=_ui_html)

    @app.get("/")
    async def library_page() -> HTMLResponse:
        return _ui_html("index.html", ("board.css", "library.js"))

    if UI_DIR.is_dir():
        app.mount("/ui", StaticFiles(directory=UI_DIR), name="ui")

    # The board is a long-lived SPA: a tab keeps running whatever board.js it
    # loaded, and browsers heuristically cache /ui assets. no-cache forces a
    # conditional revalidation (cheap 304 via ETag) on every load so UI fixes
    # show up on a plain refresh. Media, stills and thumbnails get the same rule:
    # the agent rewrites a clip under the same name, and a browser that replays its
    # stored copy shows the old video or mixes old and new byte ranges.
    @app.middleware("http")
    async def ui_no_cache(request, call_next):
        response = await call_next(request)
        path = request.url.path
        if path in ("/", "/local", "/claves") or path.startswith(("/ui", "/p/", "/media/", "/thumb/", "/frame/", "/cebolla/")):
            response.headers["Cache-Control"] = "no-cache"
        return response

    # Loopback binding alone does not prevent browser DNS-rebinding requests.
    app.add_middleware(
        TrustedHostMiddleware, allowed_hosts=["*"] if AULA else ["127.0.0.1", "localhost"], www_redirect=False,
    )
    return app


def _video_del_proyecto(project_dir: Path, rel: str) -> Path:
    """A video file inside the project, named by its project-relative path."""
    destino = (project_dir / rel).resolve()
    try:
        destino.relative_to(project_dir.resolve())
    except ValueError:
        raise HTTPException(status_code=403, detail="la ruta sale del proyecto")
    if destino.suffix.lower() not in (".mp4", ".mov", ".webm") or not destino.is_file():
        raise HTTPException(status_code=404, detail="no hay video en esa ruta")
    return destino


_MEDIOS = {".mp4", ".mov", ".webm", ".mp3", ".wav", ".m4a", ".png", ".jpg", ".jpeg", ".webp"}


def _version_medios(project_dir: Path) -> int:
    """Newest change among a project's media files.

    The agent re-renders a clip under the same name; the UI appends this number to
    media addresses so the browser asks for the new file instead of replaying its copy.
    """
    ultimo, vistos = 0.0, 0
    # Renders sometimes land at the project root; "work" and caches are scratch and stay out.
    for f in project_dir.iterdir():
        if f.is_file() and f.suffix.lower() in _MEDIOS:
            ultimo = max(ultimo, f.stat().st_mtime)
    for carpeta in ("renders", "assets", "exports"):
        base = project_dir / carpeta
        if not base.is_dir():
            continue
        for f in base.rglob("*"):
            if f.suffix.lower() not in _MEDIOS:
                continue
            try:
                ultimo = max(ultimo, f.stat().st_mtime)
            except OSError:
                continue
            vistos += 1
            if vistos >= 3000:
                return int(ultimo)
    return int(ultimo)


def _referencias(project_dir: Path) -> list[dict]:
    """Reference clips the research stage reads: videos under assets/video."""
    carpeta = project_dir / "assets" / "video"
    if not carpeta.is_dir():
        return []
    return [{"path": f"assets/video/{f.name}", "nombre": f.stem.replace("-", " ").replace("_", " ")}
            for f in sorted(carpeta.iterdir()) if f.suffix.lower() in (".mp4", ".mov", ".webm")]


async def _render_actual(project_dir: Path) -> Path:
    """The newest render of a project; 404 when there is none yet."""
    renders = (await asyncio.to_thread(load_board_state, project_dir))["media"]["renders"]
    if not renders:
        raise HTTPException(status_code=404, detail="todavía no hay video")
    return project_dir / renders[0]["path"]


async def _json_propio(request: Request) -> dict:
    """The JSON body of a request made by this UI."""
    _exigir_mismo_origen(request)
    try:
        datos = await request.json()
    except ValueError:
        raise HTTPException(status_code=400, detail="JSON inválido")
    if not isinstance(datos, dict):
        raise HTTPException(status_code=400, detail="JSON inválido")
    return datos


async def _con_agente(funcion, *args):
    try:
        return await asyncio.to_thread(funcion, *args)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (OSError, RuntimeError, TimeoutError, KeyError) as exc:
        raise HTTPException(status_code=503, detail="No se pudo hablar con el agente") from exc


def _exigir_mismo_origen(request: Request) -> None:
    if AULA:
        # The proxy already let only the owner of this container write.
        return
    if request.headers.get("origin") != f"http://{request.headers.get('host', '')}":
        raise HTTPException(status_code=403, detail="origen no permitido")


def _safe_project_dir(project_id: str) -> Path:
    # ':' rejects Windows drive-relative ids like "C:" (PROJECTS_DIR / "C:"
    # collapses back to PROJECTS_DIR itself).
    if any(c in project_id for c in "/\\:") or project_id in (".", ".."):
        raise HTTPException(status_code=400, detail="invalid project id")
    project_dir = PROJECTS_DIR / project_id
    if not project_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"unknown project: {project_id}")
    return project_dir


def _cuadro_de(video: Path, project_dir: Path, t: float, w: int) -> Optional[Path]:
    carpeta = project_dir / ".cache" / "cuadros"
    carpeta.mkdir(parents=True, exist_ok=True)
    salida = carpeta / f"{int(video.stat().st_mtime)}-{t:.2f}-{w}.jpg"
    if salida.exists():
        return salida
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
         "-vf", f"scale={w}:-2", "-q:v", "3", str(salida)],
        capture_output=True, timeout=30,
    )
    return salida if proc.returncode == 0 and salida.exists() else None


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def _thumbnail_for(source: Path, width: int) -> Optional[Path]:
    """Downscale an image (or extract a video poster frame) to a cached JPEG."""
    suffix = source.suffix.lower()
    is_image = suffix in {".png", ".jpg", ".jpeg", ".webp", ".gif"}
    is_video = suffix in {".mp4", ".webm", ".mov"}
    if not (is_image or is_video):
        return None
    try:
        import hashlib
        stat = source.stat()
        key = hashlib.sha1(
            f"{source}|{stat.st_mtime_ns}|{stat.st_size}|{width}".encode()
        ).hexdigest()[:20]
        cached = THUMB_CACHE_DIR / f"{key}.jpg"
        if cached.is_file():
            return cached
        THUMB_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        # Unique temp per request — concurrent misses for the same source
        # must not write (and replace from) the same temp file.
        import uuid
        tmp = THUMB_CACHE_DIR / f"{key}.{uuid.uuid4().hex[:8]}.tmp.jpg"
        if is_video:
            import subprocess
            result = subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-ss", "1.5",
                 "-i", str(source), "-frames:v", "1",
                 "-vf", f"scale={width}:-2", str(tmp)],
                capture_output=True, timeout=30,
            )
            if result.returncode != 0 or not tmp.is_file():
                return None
        else:
            from PIL import Image
            with Image.open(source) as img:
                img = img.convert("RGB")
                img.thumbnail((width, width * 3))
                img.save(tmp, "JPEG", quality=82)
        tmp.replace(cached)
        return cached
    except Exception:
        return None


def _aula_html() -> HTMLResponse:
    """The board as one page whose addresses are all relative to the proxy's path."""
    html = (UI_DIR / "aula.html").read_text(encoding="utf-8")
    for nombre in ("board.css", "studio.css", "agente.css", "aula/tablero.js"):
        archivo = UI_DIR / nombre
        if archivo.is_file():
            html = html.replace(f'ui/{nombre}"', f'ui/{nombre}?v={int(archivo.stat().st_mtime)}"')
    return HTMLResponse(html)


class _SinPrefijo:
    """Serve the same app under PREFIJO_AULA too: the proxy only forwards /api/ paths."""

    def __init__(self, interior):
        self.interior = interior

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith(PREFIJO_AULA + "/"):
            ruta = scope["path"][len(PREFIJO_AULA):]
            scope = {**scope, "path": ruta, "raw_path": ruta.encode("utf-8")}
        await self.interior(scope, receive, send)


app = _SinPrefijo(create_app()) if AULA else create_app()
