"""Backlot Local, student version (BACKLOT_MODO=alumno): videos for the LMS students, no paid AI on the server.

Runs as its own service behind the LMS (jmd-learn.online/backlot-local/). It is the same Backlot Local, cut down:

- Access: every request needs an LMS session. The service asks the LMS who the person is (GET /api/v1/me with the
  request's own session cookie) and keeps the answer for a minute. Instructors and admins have no daily quota.
- Content: every idea of the catalogue (tutorials, tops, quiz, songs, mime, stories, novels, data, quotes, ads, scenes,
  characters that talk, 3D renders, «Tu negocio») in the four looks: «Realista 3D» and the stylized templates
  «Al compás», «Pulso» and «Láminas» (tools/video/templates/estilo-*, served at /local-estilos/ to signed-in people).
  Still out: the editorial 9PM ad (its template carries Apple's Didot/Futura and brand photos, which cannot be
  redistributed), the link to the studio, the agent, and anything that reaches the instructor's files. Those routes
  do not exist here (404).
- Voice: Piper (offline, free), or Gemini with the student's own key. DeepSeek writes the script only with the
  student's own key. The server's keys are never used.
- Isolation: each person has a folder under BACKLOT_DATOS (projects, logos, voice cache); «Tus videos» lists only it.
- Queue: one render at a time for the whole server; the page shows the place in line and the estimated wait.
  Quality «normal» (never «alta»), at most 90 s, 3 videos per day (Lima day) counting the ones that finished or are
  in progress, not the failed ones. MP4s are deleted after 7 days.
- AGPL: /codigo-fuente.tar.gz serves the exact source that runs in the image.

The instructor's local version (backlot/server.py + api.py) does not import this module and does not change.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import collections
import hashlib
import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from backlot.local import armado, espacio, estilos, plantilla, voz
from backlot.local.catalogo import CATEGORIAS, IDEAS, POR_ID
from lib.paths import PROJECTS_DIR

# ── Settings (environment) ────────────────────────────────────────────────────
BASE = os.environ.get("BACKLOT_PREFIJO", "").rstrip("/")       # «/backlot-local» behind nginx; empty when tested alone
LMS_ME = os.environ.get("BACKLOT_LMS_ME", "http://127.0.0.1:8080/api/v1/me")
LMS_COOKIE = os.environ.get("BACKLOT_LMS_COOKIE", "lms_session")
LOGIN = os.environ.get("BACKLOT_LOGIN", "/?next=" + (BASE or "/") + "/")
ORIGEN = os.environ.get("BACKLOT_ORIGEN", "")                    # «https://jmd-learn.online»; empty = http://<Host>
FUENTE = Path(os.environ.get("BACKLOT_FUENTE", "/app/codigo-fuente.tar.gz"))
FUENTE_DIR = os.environ.get("BACKLOT_FUENTE_DIR", "")             # «/app»: the tarball is made from it on first request
VERSION = os.environ.get("BACKLOT_VERSION", "dev")
CUPO_DIA = int(os.environ.get("BACKLOT_CUPO_DIA", "3"))
MAX_SEGUNDOS = float(os.environ.get("BACKLOT_MAX_SEGUNDOS", "90"))
DIAS_GUARDADO = float(os.environ.get("BACKLOT_DIAS", "7"))
RITMO_INICIAL = float(os.environ.get("BACKLOT_RITMO", "4"))     # render seconds per video second, until measured
RITMO_ESTILO = float(os.environ.get("BACKLOT_RITMO_ESTILO", "1.5"))  # the same for the stylized looks (no 3D: lighter)
LOGO_MAX = 2 * 1024 * 1024
# The desktop package (macOS and Windows): the page links to it. Empty hides the link.
ESCRITORIO = os.environ.get("BACKLOT_ESCRITORIO", "https://jmd-learn.online/openmontage/app/")

UI_DIR = Path(__file__).resolve().parents[1] / "ui"
LIMA = timezone(timedelta(hours=-5))  # Peru has no daylight saving time
FAMILIAS_FUERA = ("editorial",)  # the 9PM ad: Apple fonts and brand photos in its template, not redistributable
ROLES_SIN_CUPO = ("instructor", "admin")
FASES_ACTIVAS = ("cola", "voz", "musica", "armado", "render")
_PID = re.compile(r"local-\d{8}-\d{6}(-\d{1,3})?")


def _usuarios() -> Path:
    return PROJECTS_DIR


def hoy_lima(t: float | None = None) -> str:
    return datetime.fromtimestamp(time.time() if t is None else t, LIMA).strftime("%Y-%m-%d")


# ── Session: ask the LMS who this is ──────────────────────────────────────────
class Persona(dict):
    @property
    def carpeta(self) -> str:
        return self["carpeta"]

    @property
    def dir(self) -> Path:
        return _usuarios() / self["carpeta"]

    @property
    def sin_cupo(self) -> bool:
        return any(r in ROLES_SIN_CUPO for r in self["roles"])


def _carpeta_de(uid: str) -> str:
    """A safe folder name for the LMS id (ids are usually safe already; anything else is hashed)."""
    if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", uid):
        return "u-" + uid
    return "h-" + hashlib.sha256(uid.encode()).hexdigest()[:24]


_sesiones: dict[str, tuple[float, Persona | None]] = {}
_sesiones_cerrojo = threading.Lock()


def _preguntar_lms(valor: str) -> Persona | None:
    req = urllib.request.Request(LMS_ME, headers={"Cookie": f"{LMS_COOKIE}={valor}", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            d = json.load(r)
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            return None
        raise
    uid = str(d.get("id") or "").strip()
    if not uid:
        return None
    roles = [str(x) for x in d.get("roles") or [] if isinstance(x, str)]
    return Persona(id=uid, nombre=str(d.get("name") or "").strip()[:80], roles=roles, carpeta=_carpeta_de(uid))


def persona_de(request: Request) -> Persona | None:
    """The LMS user behind this request, or None. Answers are kept 60 s (10 s when there is no session)."""
    valor = request.cookies.get(LMS_COOKIE, "")
    if not valor or len(valor) > 512:
        return None
    clave = hashlib.sha256(valor.encode()).hexdigest()
    ahora = time.time()
    with _sesiones_cerrojo:
        visto = _sesiones.get(clave)
        if visto and visto[0] > ahora:
            return visto[1]
    try:
        p = _preguntar_lms(valor)
    except (urllib.error.URLError, OSError, ValueError, TimeoutError):
        raise HTTPException(status_code=503, detail="No se pudo comprobar tu sesión con el aula. Prueba en un momento.")
    with _sesiones_cerrojo:
        if len(_sesiones) > 5000:
            _sesiones.clear()
        _sesiones[clave] = (ahora + (60 if p else 10), p)
    return p


async def exigir_persona(request: Request) -> Persona:
    p = await asyncio.to_thread(persona_de, request)
    if not p:
        raise HTTPException(status_code=401, detail="Tu sesión del aula terminó. Vuelve a entrar.")
    return p


def exigir_mismo_origen(request: Request) -> None:
    """Writes only from this page: JSON body and the site's own Origin (or same-origin fetch metadata)."""
    if not request.headers.get("content-type", "").startswith("application/json"):
        raise HTTPException(status_code=415, detail="se espera JSON")
    origen = request.headers.get("origin")
    propio = ORIGEN or f"http://{request.headers.get('host', '')}"
    if origen is not None:
        if origen != propio:
            raise HTTPException(status_code=403, detail="origen no permitido")
    elif request.headers.get("sec-fetch-site") not in ("same-origin", None):
        raise HTTPException(status_code=403, detail="origen no permitido")


async def cuerpo(request: Request) -> dict:
    exigir_mismo_origen(request)
    try:
        d = await request.json()
    except ValueError:
        raise HTTPException(status_code=400, detail="JSON inválido")
    if not isinstance(d, dict):
        raise HTTPException(status_code=400, detail="JSON inválido")
    return d


async def en_hilo(p: Persona | None, funcion, *args):
    """Runs funcion in a thread with the person's folder as the active space (logos, voice cache)."""
    def correr():
        token = espacio.usar(p.dir) if p else None
        try:
            return funcion(*args)
        finally:
            if token is not None:
                espacio.soltar(token)
    return await asyncio.to_thread(correr)


# ── What a student may make ───────────────────────────────────────────────────
def idea_permitida(idea_id) -> bool:
    i = POR_ID.get(idea_id) if isinstance(idea_id, str) else None
    return bool(i) and i["familia"] not in FAMILIAS_FUERA


def permitido(plan: dict) -> bool:
    """The plan can be made here: any family but the editorial ad, in one of the known looks."""
    return plan.get("familia") not in FAMILIAS_FUERA and plan.get("estilo") in (None, *estilos.ESTILOS)


def ajustes_alumno(a) -> dict:
    """The editor's settings with the student rules on top: a known look, normal quality, Piper or Gemini voice."""
    a = dict(a) if isinstance(a, dict) else {}
    a["estilo"] = estilos.valido(a.get("estilo") if isinstance(a.get("estilo"), str) else None)
    a["calidad"] = "normal"
    vz = a.get("voz") if isinstance(a.get("voz"), dict) else {}
    # Gemini only with the student's own key (voz.gemini_llave reads it from their folder); anything else is Piper.
    a["voz"] = {**vz, "motor": vz.get("motor") if vz.get("motor") in ("piper", "gemini") else "piper"}
    for k in ("producto", "fotos"):  # editorial ad only
        a.pop(k, None)
    if isinstance(a.get("duracion"), (int, float)):
        a["duracion"] = min(float(a["duracion"]), MAX_SEGUNDOS)
    return a


def pedido(d: dict) -> tuple[str, str | None, int, str | None, dict]:
    """texto, idea, version, escenario and settings of a request, checked."""
    texto = str(d.get("texto") or "").strip()
    if not texto or len(texto) > 4000:
        raise HTTPException(status_code=400, detail="escribe tu idea (hasta 4000 caracteres)")
    idea = d.get("idea") or None
    ajustes = ajustes_alumno(d.get("ajustes"))
    if idea is not None and not idea_permitida(idea):
        raise HTTPException(status_code=404, detail="Ese tipo de video no está en esta versión.")
    variante = d.get("version") if isinstance(d.get("version"), int) else 0
    escenario = d.get("escenario") if isinstance(d.get("escenario"), str) else None
    return texto, idea, variante, escenario, ajustes


def sin_deepseek(avisos) -> list:
    """Notices for students: DeepSeek works here only with their own key, so the hint says where to put it."""
    salida = []
    for x in avisos or []:
        if isinstance(x, str) and "DeepSeek" in x:
            x = re.sub(r"Cámbialas en «Editar guion» o escríbelas con DeepSeek\.?",
                       "Puedes escribirlas tú en «Editar guion», o con tu propia clave de DeepSeek en «Más opciones».", x)
        if x:
            salida.append(x)
    return salida


def _plan_alumno(plan: dict) -> dict:
    plan["avisos"] = sin_deepseek(plan.get("avisos"))
    plan["calidad"] = "normal"
    if isinstance(plan.get("voz"), dict) and plan["voz"].get("motor") not in ("piper", "gemini"):
        plan["voz"]["motor"] = "piper"
    return plan


IDEA_ANUNCIO = "pro-producto"  # what a request for the editorial ad becomes here: a regular ad


def analizar_alumno(texto, idea, categorias, preferida, escenario) -> dict:
    """armado.analizar without the editorial ad: if the request lands on it, the same request is read as a regular ad."""
    if not idea_permitida(preferida):
        preferida = None
    a = armado.analizar(texto, idea, categorias, preferida, escenario)
    if a["plan"].get("familia") in FAMILIAS_FUERA:
        a = armado.analizar(texto, IDEA_ANUNCIO, None, None, None)
    return a


def archivo_estilo(ruta: str) -> Path | None:
    """A file of the stylized templates for the live preview, or None. Only estilos-comun/ and estilo-<known id>/,
    only the kinds of file a template has, and never outside the templates folder."""
    partes = Path(ruta).parts
    if len(partes) < 2 or len(ruta) > 200 or any(x in ("..", "") or x.startswith(".") for x in partes):
        return None
    if partes[0] != "estilos-comun" and partes[0] not in {f"estilo-{k}" for k in estilos.ESTILOS}:
        return None
    if Path(ruta).suffix.lower() not in _TIPOS_ESTILO:
        return None
    raiz = estilos.PLANTILLAS.resolve()
    archivo = (raiz / ruta).resolve()
    return archivo if archivo.is_file() and raiz in archivo.parents else None


_TIPOS_ESTILO = {".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".mp4": "video/mp4", ".jpg": "image/jpeg",
                 ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".txt": "text/plain"}


def plan_alumno(texto, idea, variante, ajustes, escenario) -> dict:
    plan = armado.plan_con_ajustes(texto, idea, variante, ajustes, escenario)
    if plan.get("familia") in FAMILIAS_FUERA:
        raise HTTPException(status_code=404, detail="Ese tipo de video no está en esta versión.")
    return _plan_alumno(plan)


# ── One render at a time for the whole server ────────────────────────────────
class Cola:
    def __init__(self) -> None:
        self.cv = threading.Condition()
        self.pendientes: collections.deque[dict] = collections.deque()
        self.actual: dict | None = None
        self.ritmo = RITMO_INICIAL          # realistic 3D
        self.ritmo_estilo = RITMO_ESTILO    # stylized looks, measured apart so one does not skew the other's estimate
        self.hilo: threading.Thread | None = None

    @staticmethod
    def estimado(dur: float, ritmo: float) -> float:
        return 25 + ritmo * dur

    def _de(self, t: dict) -> float:
        """Estimated seconds for one job, with the pace of its look."""
        return self.estimado(t["duracion"], self.ritmo_estilo if t.get("estilizado") else self.ritmo)

    def poner(self, trabajo: dict) -> None:
        with self.cv:
            self.pendientes.append(trabajo)
            if not self.hilo or not self.hilo.is_alive():
                self.hilo = threading.Thread(target=self._bucle, name="backlot-alumno-cola", daemon=True)
                self.hilo.start()
            self.cv.notify()

    def activos_de(self, carpeta: str) -> int:
        with self.cv:
            return sum(1 for t in [self.actual, *self.pendientes] if t and t["carpeta"] == carpeta)

    def lugar(self, pid: str) -> dict | None:
        """{delante, espera}: videos before this one and seconds until it is ready (estimate)."""
        with self.cv:
            ahora = time.time()
            restante = 0.0
            if self.actual:
                total = self._de(self.actual)
                restante = max(10.0, total - (ahora - self.actual["inicio"]))
                if self.actual["pid"] == pid:
                    return {"delante": 0, "espera": round(restante), "renderizando": True}
            antes = 1 if self.actual else 0
            for t in self.pendientes:
                propio = self._de(t)
                if t["pid"] == pid:
                    return {"delante": antes, "espera": round(restante + propio), "renderizando": False}
                restante += propio
                antes += 1
        return None

    def largo(self) -> int:
        with self.cv:
            return len(self.pendientes) + (1 if self.actual else 0)

    def _bucle(self) -> None:
        while True:
            with self.cv:
                while not self.pendientes:
                    self.cv.wait()
                t = self.pendientes.popleft()
                t["inicio"] = time.time()
                self.actual = t
            ok = False
            try:
                ok = renderizar_trabajo(t)
            finally:
                segundos = time.time() - t["inicio"]
                with self.cv:
                    self.actual = None
                    if ok and t["duracion"] > 3:
                        medido = max(0.5, (segundos - 25) / t["duracion"])
                        if t.get("estilizado"):
                            self.ritmo_estilo = round(0.6 * self.ritmo_estilo + 0.4 * medido, 2)
                        else:
                            self.ritmo = round(0.6 * self.ritmo + 0.4 * medido, 2)


COLA = Cola()
_cupo_cerrojo = threading.Lock()


def renderizar_trabajo(t: dict) -> bool:
    """The render itself (armado._render), with the person's folder as the space. The workspace is deleted after."""
    pdir = PROJECTS_DIR / t["pid"]
    token = espacio.usar(PROJECTS_DIR / t["carpeta"])
    try:
        armado._render(t["pid"])
    finally:
        espacio.soltar(token)
        shutil.rmtree(pdir / "hyperframes", ignore_errors=True)  # ~80 MB of copied template per video
    return armado.leer_estado(t["pid"]).get("fase") == "listo"


def _estado_de(pdir: Path) -> dict:
    try:
        return json.loads((pdir / "artifacts" / "estado_local.json").read_text())
    except (OSError, ValueError):
        return {}


def usados_hoy(carpeta: str) -> int:
    """Videos of today (Lima) that count: finished or in progress. Failed ones do not count."""
    hoy = hoy_lima()
    n = 0
    for pdir in (PROJECTS_DIR / carpeta).glob("local-*"):
        e = _estado_de(pdir)
        if e.get("dia") == hoy and e.get("fase") in ("listo", *FASES_ACTIVAS):
            n += 1
    return n


def cupo(p: Persona) -> dict:
    usados = usados_hoy(p.carpeta)
    return {"sin_limite": p.sin_cupo, "por_dia": CUPO_DIA, "usados": usados,
            "quedan": None if p.sin_cupo else max(0, CUPO_DIA - usados), "ritmo": COLA.ritmo, "ritmo_estilo": COLA.ritmo_estilo,
            "en_cola": COLA.largo(),
            "max_segundos": MAX_SEGUNDOS, "dias_guardado": DIAS_GUARDADO}


def encolar(p: Persona, texto, idea, variante, ajustes, escenario) -> str:
    """Builds the plan, checks the rules and the quota, creates the project and puts it in the line."""
    plan = plan_alumno(texto, idea, variante, ajustes, escenario)
    if not permitido(plan):
        raise HTTPException(status_code=400, detail="Ese tipo de video no está en esta versión.")
    if plan["duracion"] > MAX_SEGUNDOS + 0.5:
        raise HTTPException(status_code=400, detail=f"Tu video dura {round(plan['duracion'])} s y aquí el máximo es "
                                                    f"{int(MAX_SEGUNDOS)} s. Quita escenas o pide uno más corto.")
    with _cupo_cerrojo:
        if COLA.activos_de(p.carpeta) >= (3 if p.sin_cupo else 1):
            raise HTTPException(status_code=429, detail="Ya tienes un video creándose. Espera a que termine para pedir otro.")
        if not p.sin_cupo and usados_hoy(p.carpeta) >= CUPO_DIA:
            raise HTTPException(status_code=429, detail=f"Ya creaste tus {CUPO_DIA} videos de hoy. Mañana puedes crear "
                                                        f"{CUPO_DIA} más.")
        (PROJECTS_DIR / p.carpeta).mkdir(parents=True, exist_ok=True)
        pid = armado.crear(texto, idea, ajustes, variante, escenario, carpeta=p.carpeta, plan=plan)
        armado._estado(PROJECTS_DIR / pid, fase="cola", progreso=0.35, mensaje="En cola…", mp4=None, dia=hoy_lima(),
                       pedido=time.time())
        COLA.poner({"pid": pid, "carpeta": p.carpeta, "duracion": float(plan["duracion"]), "estilizado": estilos.estilizado(plan)})
    return pid.split("/", 1)[1]


_fuente_cerrojo = threading.Lock()


def paquete_fuente() -> Path | None:
    """The AGPL source tarball. A prebuilt one (BACKLOT_FUENTE) or, from BACKLOT_FUENTE_DIR, exactly the files the image
    runs, packed once per image version into the data volume (so the image does not carry two copies)."""
    if FUENTE.is_file():
        return FUENTE
    if not FUENTE_DIR or not Path(FUENTE_DIR).is_dir():
        return None
    import tarfile
    comun = PROJECTS_DIR / "_comun"
    destino = comun / f"fuente-{re.sub(r'[^A-Za-z0-9._-]', '', VERSION) or 'x'}.tar.gz"
    with _fuente_cerrojo:
        if destino.is_file():
            return destino
        comun.mkdir(parents=True, exist_ok=True)
        for viejo in comun.glob("fuente-*.tar.gz"):
            viejo.unlink(missing_ok=True)
        parcial = destino.with_suffix(".parcial")
        raiz = Path(FUENTE_DIR)
        with tarfile.open(parcial, "w:gz", compresslevel=6) as tar:
            tar.add(raiz, arcname="backlot-local-alumno",
                    filter=lambda ti: None if "__pycache__" in ti.name or ti.name.endswith(".pyc") else ti)
        parcial.replace(destino)
    return destino


# ── Housekeeping ──────────────────────────────────────────────────────────────
def recuperar_al_arrancar() -> int:
    """A restart empties the in-memory line: what was waiting or rendering is marked as failed (it does not count)."""
    n = 0
    for pdir in PROJECTS_DIR.glob("*/local-*"):
        e = _estado_de(pdir)
        if e.get("fase") in FASES_ACTIVAS:
            armado._estado(pdir, fase="error", progreso=1.0,
                           mensaje="Se interrumpió porque el servicio se reinició. Vuelve a crearlo: no cuenta para tu cupo.")
            shutil.rmtree(pdir / "hyperframes", ignore_errors=True)
            n += 1
    return n


def limpiar(ahora: float | None = None) -> int:
    """Deletes videos (whole project folders) older than DIAS_GUARDADO and old voice cache files."""
    ahora = time.time() if ahora is None else ahora
    limite = ahora - DIAS_GUARDADO * 86400
    borrados = 0
    for pdir in PROJECTS_DIR.glob("*/local-*"):
        e = _estado_de(pdir)
        if e.get("fase") in FASES_ACTIVAS:
            continue
        cuando = e.get("actualizado") or pdir.stat().st_mtime
        if cuando < limite:
            shutil.rmtree(pdir, ignore_errors=True)
            borrados += 1
    for wav in PROJECTS_DIR.glob("*/voz/*.wav"):
        try:
            if wav.stat().st_mtime < limite:
                wav.unlink()
        except OSError:
            pass
    return borrados


def _limpieza_periodica() -> None:
    while True:
        try:
            limpiar()
        except Exception:  # noqa: BLE001 — housekeeping must never stop the service
            pass
        time.sleep(3600)


# ── Pages ─────────────────────────────────────────────────────────────────────
def _version(nombre: str) -> str:
    try:
        return str(int((UI_DIR / nombre).stat().st_mtime))
    except OSError:
        return "0"


def pagina_alumno(p: Persona) -> str:
    html = (UI_DIR / "local.html").read_text(encoding="utf-8")
    html = html.replace('<html lang="es">', f'<html lang="es" data-modo="alumno" data-base="{BASE}">', 1)
    html = html.replace("<title>Backlot · Crear un video</title>", "<title>Backlot Local · JMD Learning</title>", 1)
    for a in ("local.css", "local.js"):
        html = html.replace(f'"/ui/{a}"', f'"{BASE}/ui/{a}?v={_version(a)}"')
    html = html.replace('<a class="nav-marca" href="/local">', f'<a class="nav-marca" href="{BASE}/">', 1)
    html = html.replace('<a href="/">Estudio</a>', '<a href="/">Aula</a>', 1)
    nombre = re.sub(r"[<>&\"']", "", p["nombre"]) or "tu cuenta"
    pie = (f'<footer class="pie-alumno"><p>Backlot Local para alumnos de JMD Learning · sesión de {nombre}. '
           f'Sin IA de pago: el 3D, las plantillas, la voz y la música se hacen en el servidor de la academia. '
           f'Tus videos se guardan {int(DIAS_GUARDADO)} días.</p>'
           + (f'<p>¿Quieres el estudio completo en tu computadora, con el agente por etapas y video realista? '
              f'<a href="{ESCRITORIO}">Instálalo en Mac o Windows</a>.</p>' if ESCRITORIO else "") +
           f'<p>Hecho con OpenMontage, software libre bajo licencia AGPL-3.0 · '
           f'<a href="{BASE}/codigo-fuente.tar.gz">Código fuente</a></p></footer>\n')
    html = html.replace('<script type="module"', pie + '<script type="module"', 1)
    return html


def pagina_sin_sesion() -> str:
    return f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><title>Backlot Local · JMD Learning</title>
<style>
:root {{ --fondo:#fbfbfd; --texto:#1d1d1f; --sec:#6e6e73; --accion:#0071e3; }}
@media (prefers-color-scheme: dark) {{ :root {{ --fondo:#000; --texto:#f5f5f7; --sec:#a1a1a6; --accion:#2997ff; }} }}
body {{ margin:0; min-height:100vh; display:grid; place-items:center; background:var(--fondo); color:var(--texto);
  font:17px/1.5 -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif; padding:0 16px; }}
main {{ max-width:460px; }} h1 {{ font-size:28px; letter-spacing:-.02em; margin:0 0 8px; }}
p {{ color:var(--sec); margin:0 0 22px; }}
a.boton {{ display:inline-block; background:#0071e3; color:#fff; text-decoration:none; padding:11px 22px; border-radius:980px; }}
small {{ display:block; margin-top:28px; color:var(--sec); font-size:12px; }} small a {{ color:var(--accion); }}
</style></head>
<body><main><h1>Backlot Local</h1>
<p>Crea videos en 3D realista o con plantillas animadas, sin IA de pago. Es para alumnos de JMD Learning: entra con tu cuenta del aula para usarlo.</p>
<a class="boton" href="{LOGIN}">Entrar al aula</a>
<p style="margin:26px 0 10px">¿Quieres un video de mímicas o karaoke con tu propia canción? Súbela, describe el fondo y la computadora del profe lo hace por ti.</p>
<a class="boton" style="background:transparent;color:var(--accion);border:1px solid var(--accion)" href="/estudio/">Video de canción</a>
<a class="boton" style="background:transparent;color:var(--accion);border:1px solid var(--accion);margin-left:6px" href="/openmontage/app/">Instalar en mi computadora</a>
<small>Hecho con OpenMontage (AGPL-3.0) · <a href="{BASE}/codigo-fuente.tar.gz">Código fuente</a></small>
</main></body></html>"""


# ── The app ───────────────────────────────────────────────────────────────────
_VISTAS: "collections.OrderedDict[tuple[str, str], str]" = collections.OrderedDict()


def _proyecto(p: Persona, pid: str) -> str:
    """«<carpeta>/<pid>» for a project of this person, or 404 (other people's ids look exactly like missing ones)."""
    if not _PID.fullmatch(pid or "") or not (PROJECTS_DIR / p.carpeta / pid / "artifacts").is_dir():
        raise HTTPException(status_code=404, detail="no hay un video tuyo con ese id")
    return f"{p.carpeta}/{pid}"


class _Cachear(StaticFiles):
    """Template files for the live preview, cached one hour by the browser: over the internet every revalidation is a
    round trip, and a preview asks for ~100 files (modules carry ?v=<version>, so a new image still loads new code)."""

    async def get_response(self, path, scope):
        r = await super().get_response(path, scope)
        r.headers["Cache-Control"] = "public, max-age=3600"
        if path.endswith(".hdr"):
            r.headers["Content-Type"] = "image/vnd.radiance"
        return r


def create_app(fondo: bool = True) -> FastAPI:
    """fondo=False (tests): no restart recovery and no hourly cleanup thread."""
    from backlot.local.api import MUESTRA

    # Never the server's keys, even if BACKLOT_MODO was not set when these modules were imported: voices and scripts
    # use only the key each student saved in their own folder.
    from backlot.local import ia_guion
    voz.ALUMNO = True
    ia_guion.ALUMNO = True
    app = FastAPI(title="Backlot Local (alumnos)", docs_url=None, redoc_url=None, openapi_url=None)
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
    if fondo:
        recuperar_al_arrancar()
        threading.Thread(target=_limpieza_periodica, name="backlot-alumno-limpieza", daemon=True).start()

    @app.exception_handler(HTTPException)
    async def _errores(request: Request, exc: HTTPException):
        if exc.status_code == 401 and request.method == "GET" and not request.url.path.startswith(("/api/", "/media/", "/frame/")):
            return HTMLResponse(pagina_sin_sesion(), status_code=401, headers={"Cache-Control": "no-store"})
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers)

    @app.middleware("http")
    async def _cabeceras(request: Request, call_next):
        # nginx may forward with or without the prefix; both reach the same routes.
        ruta = request.scope["path"]
        if BASE and (ruta == BASE or ruta.startswith(BASE + "/")):
            request.scope["path"] = ruta[len(BASE):] or "/"
        r = await call_next(request)
        r.headers.setdefault("X-Content-Type-Options", "nosniff")
        r.headers.setdefault("Referrer-Policy", "same-origin")
        if request.url.path.startswith("/api/"):
            r.headers.setdefault("Cache-Control", "no-store")
        return r

    @app.get("/api/health")
    async def salud() -> dict:
        return {"ok": True, "app": "backlot-local-alumno", "en_cola": COLA.largo()}

    @app.get("/")
    async def inicio(request: Request) -> HTMLResponse:
        p = await asyncio.to_thread(persona_de, request)
        if not p:
            return HTMLResponse(pagina_sin_sesion(), headers={"Cache-Control": "no-store"})
        return HTMLResponse(pagina_alumno(p), headers={"Cache-Control": "no-store"})

    @app.get("/codigo-fuente.tar.gz")
    async def codigo_fuente() -> FileResponse:
        ruta = await asyncio.to_thread(paquete_fuente)
        if not ruta:
            raise HTTPException(status_code=404, detail="el paquete de código fuente no está en esta instalación")
        return FileResponse(ruta, media_type="application/gzip", filename="backlot-local-alumno-fuente.tar.gz")

    # Only the two files of this page (the board, the agent and the rest of /ui are not served here).
    @app.get("/ui/{nombre}")
    async def ui(nombre: str) -> Response:
        if nombre == "local.js":
            return FileResponse(UI_DIR / nombre, media_type="text/javascript", headers={"Cache-Control": "no-cache"})
        if nombre == "local.css":
            css = (UI_DIR / nombre).read_text(encoding="utf-8").replace('url("/ui/', f'url("{BASE}/ui/')
            return Response(css, media_type="text/css", headers={"Cache-Control": "no-cache"})
        raise HTTPException(status_code=404)

    @app.get("/ui/local-fuentes/{nombre}")
    async def fuente(nombre: str) -> FileResponse:
        ruta = UI_DIR / "local-fuentes" / nombre
        if not re.fullmatch(r"[A-Za-z0-9-]+\.woff2", nombre) or not ruta.is_file():
            raise HTTPException(status_code=404)
        return FileResponse(ruta, headers={"Cache-Control": "max-age=86400"})

    # The template (three.js, GSAP, p5, models) for the live preview in the browser. Same files as the source tarball.
    app.mount("/local-plantilla", _Cachear(directory=plantilla.PLANTILLA), name="local-plantilla")

    # The stylized looks (backlot/local/estilos.py): their list and the template files the live preview loads.
    @app.get("/api/local/estilos")
    async def estilos_lista(request: Request, familia: str = "") -> dict:
        await exigir_persona(request)
        return {"estilos": estilos.lista(familia[:20] or None), "por_defecto": estilos.POR_DEFECTO}

    @app.get("/local-estilos/{ruta:path}")
    async def estilo_archivo(request: Request, ruta: str) -> FileResponse:
        await exigir_persona(request)
        archivo = archivo_estilo(ruta)
        if not archivo:
            raise HTTPException(status_code=404)
        # CSS and JS carry ?v=<stamp> in the preview; an hour in the person's browser saves the round trips.
        return FileResponse(archivo, media_type=_TIPOS_ESTILO[archivo.suffix.lower()], headers={"Cache-Control": "private, max-age=3600"})

    @app.get("/api/local/catalogo")
    async def catalogo(request: Request) -> dict:
        await exigir_persona(request)
        c = armado.catalogo()
        c["ideas"] = [i for i in c["ideas"] if idea_permitida(i["id"])]
        c["categorias"] = dict(CATEGORIAS)
        return c

    @app.get("/api/local/cupo")
    async def ver_cupo(request: Request) -> dict:
        p = await exigir_persona(request)
        return {**await asyncio.to_thread(cupo, p), "nombre": p["nombre"]}

    @app.get("/api/local/voces")
    async def voces(request: Request) -> dict:
        p = await exigir_persona(request)
        m = await en_hilo(p, voz.motores)  # Gemini «listo» only when this student saved their own key
        m["say"]["listo"] = False
        return m

    # The student's own keys: saved in their folder (mode 600), never logged, never sent back (only the last 4 characters).
    @app.get("/api/local/deepseek")
    async def deepseek_estado(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import ia_guion
        return await en_hilo(p, ia_guion.estado)

    @app.post("/api/local/deepseek")
    async def deepseek_guardar(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import ia_guion
        d = await cuerpo(request)
        try:
            return await en_hilo(p, ia_guion.guardar, str(d.get("clave") or "")[:300])
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/local/deepseek/quitar")
    async def deepseek_quitar(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import ia_guion
        await cuerpo(request)
        return await en_hilo(p, ia_guion.quitar)

    @app.post("/api/local/deepseek/probar")
    async def deepseek_probar(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import ia_guion
        await cuerpo(request)
        return await en_hilo(p, ia_guion.probar)

    @app.post("/api/local/deepseek/escribir")
    async def deepseek_escribir(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import ia_guion
        d = await cuerpo(request)
        texto, idea = str(d.get("texto") or "").strip(), str(d.get("idea") or "")
        if not texto or len(texto) > 4000 or not idea_permitida(idea):
            raise HTTPException(status_code=400, detail="falta el pedido o ese tipo de video no está en esta versión")

        def escribir():
            r = ia_guion.escribir(texto, idea)
            esc = ia_guion.obtener(r["id"])
            return r, _plan_alumno(armado.plan_de_escenario(esc, texto))
        try:
            r, pl = await en_hilo(p, escribir)
        except RuntimeError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        pl["etiqueta"] = "Con DeepSeek"
        return {"plan": pl, "uso": r["uso"], "id": r["id"]}

    @app.get("/api/local/gemini")
    async def gemini_estado(request: Request) -> dict:
        p = await exigir_persona(request)
        return await en_hilo(p, voz.gemini_estado)

    @app.post("/api/local/gemini")
    async def gemini_guardar(request: Request) -> dict:
        p = await exigir_persona(request)
        d = await cuerpo(request)
        try:
            return await en_hilo(p, voz.gemini_guardar, str(d.get("clave") or "")[:400])
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/local/gemini/quitar")
    async def gemini_quitar(request: Request) -> dict:
        p = await exigir_persona(request)
        await cuerpo(request)
        return await en_hilo(p, voz.gemini_quitar)

    @app.post("/api/local/gemini/probar")
    async def gemini_probar(request: Request) -> dict:
        p = await exigir_persona(request)
        await cuerpo(request)
        return await en_hilo(p, voz.gemini_probar)

    @app.get("/api/local/muestra-voz")
    async def muestra(request: Request, genero: str = "hombre", motor: str = "piper", familia: str = "") -> FileResponse:
        p = await exigir_persona(request)
        if motor == "gemini" and genero in ("hombre", "mujer"):
            # With the student's own key, in their folder: one short request of their quota (cached after that).
            from backlot.local.api import _gemini_muestra
            carpeta = p.dir / "muestras" / hashlib.sha1(f"gemini{genero}{familia}".encode()).hexdigest()[:12]
            destino = carpeta / "voz-m.wav"
            if not destino.is_file():
                if not await en_hilo(p, voz.gemini_llave):
                    raise HTTPException(status_code=404, detail="guarda tu clave de Gemini en «Más opciones»")
                carpeta.mkdir(parents=True, exist_ok=True)
                try:
                    await en_hilo(p, _gemini_muestra, genero, familia if familia in voz.ESTILOS else "escena", carpeta)
                except voz.CuotaAgotada as exc:
                    raise HTTPException(status_code=429, detail=str(exc))
                except Exception:  # noqa: BLE001 — the message may carry details of the key request
                    raise HTTPException(status_code=502, detail="Gemini no respondió con esa clave.")
            return FileResponse(destino, media_type="audio/wav", headers={"Cache-Control": "private, max-age=3600"})
        if genero not in ("hombre", "mujer") or not voz.piper_voces():
            raise HTTPException(status_code=404, detail="voz no disponible")
        comun = PROJECTS_DIR / "_comun"
        carpeta = comun / "muestras" / hashlib.sha1(f"piper{genero}".encode()).hexdigest()[:12]
        destino = carpeta / "voz-m.wav"
        if not destino.is_file():
            carpeta.mkdir(parents=True, exist_ok=True)

            def hacer():
                t = espacio.usar(comun)
                try:
                    voz.voz_piper({"m": (MUESTRA, genero)}, carpeta)
                finally:
                    espacio.soltar(t)
            try:
                await asyncio.to_thread(hacer)
            except Exception as exc:  # noqa: BLE001
                raise HTTPException(status_code=502, detail=f"no se pudo generar la muestra: {str(exc)[:120]}")
        return FileResponse(destino, media_type="audio/wav", headers={"Cache-Control": "max-age=3600"})

    @app.get("/api/local/biblia")
    async def biblia_lista(request: Request) -> dict:
        await exigir_persona(request)
        from backlot.local.recetario import biblia
        return await asyncio.to_thread(biblia.listado)

    @app.get("/api/local/escenarios")
    async def escenarios(request: Request, q: str = "", cats: str = "", k: int = 6) -> dict:
        await exigir_persona(request)
        from backlot.local.recetario import indice
        categorias = [c for c in cats.split(",") if c in CATEGORIAS][:4] or None
        res = await asyncio.to_thread(indice.buscar_detalle, q[:200], categorias, max(1, min(k, 12))) if q.strip() else []
        res = [r for r in res if r["puntaje"] >= max(0.55, res[0]["puntaje"] - 0.2)] if res else []
        resumen = indice.resumen()
        return {"escenarios": [{"id": r["escenario"]["id"], "titulo": r["escenario"]["titulo"], "contexto": r["escenario"]["contexto_nombre"],
                                "idea": r["escenario"]["idea"], "puntaje": r["puntaje"]} for r in res
                               if idea_permitida(r["escenario"]["idea"])], "resumen": resumen}

    @app.post("/api/local/analizar")
    async def analizar(request: Request) -> dict:
        p = await exigir_persona(request)
        d = await cuerpo(request)
        texto = str(d.get("texto") or "").strip()
        if not texto or len(texto) > 4000:
            raise HTTPException(status_code=400, detail="escribe tu idea (hasta 4000 caracteres)")
        idea = d.get("idea") or None
        categorias = [c for c in (d.get("categorias") or []) if isinstance(c, str) and c in CATEGORIAS][:4] or None
        if idea is not None and not idea_permitida(idea):
            raise HTTPException(status_code=404, detail="Ese tipo de video no está en esta versión.")
        preferida = d.get("preferida") if isinstance(d.get("preferida"), str) else None
        escenario = d.get("escenario") if isinstance(d.get("escenario"), str) else None
        a = await en_hilo(p, analizar_alumno, texto, idea, categorias, preferida, escenario)
        a["versiones"] = [_plan_alumno(v) for v in a["versiones"] if v.get("familia") not in FAMILIAS_FUERA]
        if not a["versiones"]:
            raise HTTPException(status_code=404, detail="Ese tipo de video no está en esta versión.")
        a["plan"] = a["versiones"][0]
        a["avisos"] = sin_deepseek(a["avisos"])
        a["ranking"] = [r for r in a["ranking"] if idea_permitida(r["id"])]
        a["voz_motores"] = {k: {**v, "listo": k in ("piper", "gemini") and v["listo"]} for k, v in a["voz_motores"].items()}
        if a["plan"]["duracion"] > MAX_SEGUNDOS + 0.5:
            a["avisos"] = list(a["avisos"]) + [f"Este video dura {round(a['plan']['duracion'])} s: aquí el máximo es "
                                               f"{int(MAX_SEGUNDOS)} s. Quita escenas o pide uno más corto."]
        return a

    @app.post("/api/local/plan")
    async def plan(request: Request) -> dict:
        p = await exigir_persona(request)
        texto, idea, variante, escenario, ajustes = pedido(await cuerpo(request))
        r = await en_hilo(p, plan_alumno, texto, idea, variante, ajustes, escenario)
        r.setdefault("validacion", [])
        return r

    @app.post("/api/local/vista")
    async def vista(request: Request) -> dict:
        p = await exigir_persona(request)
        texto, idea, variante, escenario, ajustes = pedido(await cuerpo(request))

        def armar():
            pl = plan_alumno(texto, idea, variante, ajustes, escenario)
            if estilos.estilizado(pl):
                return estilos.documento(pl, pl["estilo"], vista=True)
            return plantilla.documento(pl, vista=True)
        html = await en_hilo(p, armar)
        clave = hashlib.sha1(html.encode()).hexdigest()[:20]
        _VISTAS[(p.carpeta, clave)] = html
        _VISTAS.move_to_end((p.carpeta, clave))
        while len(_VISTAS) > 300:
            _VISTAS.popitem(last=False)
        return {"url": f"/local-vista/{clave}"}

    @app.get("/local-vista/{clave}")
    async def vista_html(request: Request, clave: str) -> HTMLResponse:
        p = await exigir_persona(request)
        html = _VISTAS.get((p.carpeta, clave))
        if html is None:
            raise HTTPException(status_code=404, detail="vista vencida")
        return HTMLResponse(html, headers={"Cache-Control": "no-store"})

    @app.post("/api/local/sugerir")
    async def sugerir(request: Request) -> dict:
        p = await exigir_persona(request)
        d = await cuerpo(request)
        texto, idea = str(d.get("texto") or "").strip(), str(d.get("idea") or "")
        tipo, campo = str(d.get("tipo") or ""), str(d.get("campo") or "")
        if not texto or len(texto) > 4000 or idea not in POR_ID or len(tipo) > 20 or len(campo) > 20:
            raise HTTPException(status_code=400, detail="faltan datos para sugerir")
        return {"sugerencias": await en_hilo(p, armado.sugerir, texto, idea, tipo, campo, str(d.get("actual") or "")[:600])}

    # «Tu negocio»: logo in the person's folder; PNG or JPG up to 2 MB (no SVG here).
    @app.post("/api/local/empresa/logo")
    async def empresa_logo(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import empresa
        largo = int(request.headers.get("content-length") or 0)
        if largo > LOGO_MAX * 4 // 3 + 4096:
            raise HTTPException(status_code=413, detail="El logo tiene que pesar menos de 2 MB.")
        d = await cuerpo(request)
        try:
            datos = base64.b64decode(str(d.get("datos") or "").split(",")[-1], validate=True)
        except (binascii.Error, ValueError):
            raise HTTPException(status_code=400, detail="El logo no llegó bien. Prueba de nuevo.")
        if not datos:
            raise HTTPException(status_code=400, detail="Elige un archivo de logo.")
        if len(datos) > LOGO_MAX:
            raise HTTPException(status_code=413, detail="El logo tiene que pesar menos de 2 MB.")
        if not (datos[:8] == b"\x89PNG\r\n\x1a\n" or datos[:3] == b"\xff\xd8\xff"):
            raise HTTPException(status_code=400, detail="El logo tiene que ser una imagen PNG o JPG.")
        try:
            ficha = await en_hilo(p, empresa.guardar_logo, datos, None)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        return {**ficha, "url": f"{BASE}/api/local/empresa/logo/{ficha['id']}.png"}

    @app.get("/api/local/empresa/logo/{archivo}")
    async def empresa_logo_archivo(request: Request, archivo: str) -> FileResponse:
        p = await exigir_persona(request)
        if not re.fullmatch(r"[0-9a-f]{16}\.png", archivo):
            raise HTTPException(status_code=404)
        ruta = p.dir / "logos" / archivo
        if not ruta.is_file():
            raise HTTPException(status_code=404, detail="ese logo ya no está")
        return FileResponse(ruta, media_type="image/png", headers={"Cache-Control": "no-cache",
                                                                   "Content-Security-Policy": "default-src 'none'"})

    @app.post("/api/local/empresa/borrar-logo")
    async def empresa_borrar_logo(request: Request) -> dict:
        p = await exigir_persona(request)
        from backlot.local import empresa
        d = await cuerpo(request)
        try:
            return {"borrado": await en_hilo(p, empresa.borrar_logo, str(d.get("id") or ""))}
        except ValueError:
            return {"borrado": False}

    @app.post("/api/local/empresa/revisar")
    async def empresa_revisar(request: Request) -> dict:
        await exigir_persona(request)
        from backlot.local import empresa
        d = await cuerpo(request)
        datos, avisos, errores = empresa.normalizar(d.get("empresa") if isinstance(d.get("empresa"), dict) else {})
        return {"datos": datos, "avisos": avisos, "errores": errores}

    @app.get("/api/local/biblia/{sid}/plan")
    async def biblia_plan(request: Request, sid: str, variacion: int = 0) -> dict:
        await exigir_persona(request)
        from backlot.local.recetario import biblia
        s = biblia.semilla(sid) if sid.startswith("biblia-") else None
        if not s:
            raise HTTPException(status_code=404, detail="no hay una historia bíblica con ese id")
        escenario = f"{sid}--{biblia.CONTEXTO}"
        pl = await asyncio.to_thread(armado.plan_elegido, s["titulo"], biblia.IDEA, 0, escenario, None, variacion)
        return {"texto": s["titulo"], "idea": biblia.IDEA, "escenario": escenario, "variacion": variacion, "plan": _plan_alumno(pl)}

    @app.post("/api/local/crear")
    async def crear(request: Request) -> dict:
        p = await exigir_persona(request)
        texto, idea, variante, escenario, ajustes = pedido(await cuerpo(request))
        pid = await en_hilo(p, encolar, p, texto, idea, variante, ajustes, escenario)
        return {"proyecto": pid, "estado": estado_de(p, pid)}

    def estado_de(p: Persona, pid: str) -> dict:
        completo = f"{p.carpeta}/{pid}"
        e = armado.leer_estado(completo)
        e.pop("trabajando", None)
        if e.get("fase") in FASES_ACTIVAS:
            lugar = COLA.lugar(completo)
            if lugar:
                e["cola"] = lugar
                minutos = max(1, round(lugar["espera"] / 60))
                espera = f"Estará listo en unos {minutos} min." if lugar["espera"] >= 90 else f"Estará listo en unos {max(10, round(lugar['espera'] / 10) * 10)} s."
                if e["fase"] == "cola" and lugar["delante"]:
                    n = lugar["delante"]
                    e["mensaje"] = (f"En cola: {'hay 1 video' if n == 1 else f'hay {n} videos'} antes que el tuyo. "
                                    "El servidor crea uno a la vez. " + espera)
                else:
                    e["espera_texto"] = espera
        return e

    @app.get("/api/local/{pid}/estado")
    async def estado(request: Request, pid: str) -> dict:
        p = await exigir_persona(request)
        completo = _proyecto(p, pid)
        e = await asyncio.to_thread(estado_de, p, pid)
        try:
            e["plan"] = armado.leer_plan(completo)
        except FileNotFoundError:
            pass
        return e

    @app.get("/api/local/proyectos")
    async def proyectos(request: Request) -> list:
        p = await exigir_persona(request)
        return await asyncio.to_thread(armado.proyectos, 48, p.carpeta)

    @app.get("/media/{pid}/renders/{nombre}")
    async def media(request: Request, pid: str, nombre: str) -> FileResponse:
        p = await exigir_persona(request)
        completo = _proyecto(p, pid)
        if not re.fullmatch(r"[a-z0-9-]{1,60}\.mp4", nombre):
            raise HTTPException(status_code=404)
        ruta = PROJECTS_DIR / completo / "renders" / nombre
        if not ruta.is_file():
            raise HTTPException(status_code=404, detail="todavía no hay video")
        return FileResponse(ruta, media_type="video/mp4", headers={"Cache-Control": "private, no-cache"})

    @app.get("/frame/{pid}")
    async def cuadro(request: Request, pid: str, t: float = 2.5, w: int = 480) -> FileResponse:
        p = await exigir_persona(request)
        completo = _proyecto(p, pid)
        e = armado.leer_estado(completo)
        if e.get("fase") != "listo" or not e.get("mp4"):
            raise HTTPException(status_code=404)
        video = PROJECTS_DIR / completo / e["mp4"]
        salida = PROJECTS_DIR / completo / "renders" / "portada.jpg"
        if not salida.is_file() and video.is_file():
            await asyncio.to_thread(subprocess.run, [voz.FFMPEG, "-v", "error", "-y", "-ss", "2.5", "-i", str(video), "-frames:v", "1",
                                                     "-vf", "scale=480:-2", "-q:v", "4", str(salida)], capture_output=True, timeout=30)
        if not salida.is_file():
            raise HTTPException(status_code=404)
        return FileResponse(salida, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"})

    return app


app = create_app() if os.environ.get("BACKLOT_MODO") == "alumno" else None
