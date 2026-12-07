"""Lanzador del estudio JMD: Backlot Local, OpenMontage con agente, DreamLite y la plantilla de mímicas.

Abre una sola página (http://127.0.0.1:4790) y prende lo que haga falta:
  - Backlot / OpenMontage en el puerto 4799 (con el .venv de OpenMontage),
  - DreamLite en el 8791 (carpeta DREAMLITE_DIR, por defecto ~/Downloads/dreamlite-local).
Funciona igual en Mac, Windows y Linux. Solo usa la biblioteca estándar de Python.

    python3 lanzador/lanzador.py            (desde la carpeta de OpenMontage)
"""
from __future__ import annotations

import json
import os
import platform
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plataforma as PL  # noqa: E402  capa Windows / Linux / Mac
import herramientas as HE  # noqa: E402  accesos, agentes, skill y DreamLite
import ia as IA  # noqa: E402  proveedor de IA y diseño de la escena
import escena as ES  # noqa: E402  fondos de DreamLite
import letra_auto as LA  # noqa: E402  letra y tiempos detectados solos
try:   # video animado de 5 s con H3 UltraLite (solo Mac con H3 instalado)
    sys.path.insert(0, str(Path(__file__).resolve().parent / "animado"))
    import plantilla_animado as AN  # noqa: E402
except Exception:  # noqa: BLE001
    AN = None

AQUI = Path(__file__).resolve().parent
OPENMONTAGE = AQUI.parent
PUERTO = int(os.environ.get("LANZADOR_PUERTO", "4790"))
P_BACKLOT, P_DREAMLITE = PL.puerto_backlot(), 8791
DREAMLITE = Path(os.environ.get("DREAMLITE_DIR", Path.home() / "Downloads" / "dreamlite-local"))
MIMICAS = AQUI / "mimicas"
PLANTILLAS = {"mimicas": (AQUI / "mimicas", "plantilla_mimicas.py"), "karaoke": (AQUI / "karaoke", "plantilla_karaoke.py")}
URL_ACTUALIZAR = os.environ.get("LANZADOR_URL", "https://jmd-learn.online/openmontage/app/lanzador")
VERSION = (AQUI / "VERSION").read_text().strip() if (AQUI / "VERSION").exists() else "local"
PROYECTOS = AQUI / "proyectos"
WIN = platform.system() == "Windows"
TRABAJOS: dict[str, dict] = {}


def abierto(puerto: int) -> bool:
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", puerto)) == 0


def py_venv(carpeta: Path) -> Path | None:
    p = carpeta / ".venv" / ("Scripts/python.exe" if WIN else "bin/python")
    return p if p.exists() else None


def fondo(cmd: list[str], cwd: Path, log: str) -> None:
    extra = {"creationflags": 0x00000008 | 0x00000200} if WIN else {"start_new_session": True}
    with open(AQUI / log, "ab") as fh:
        subprocess.Popen(cmd, cwd=cwd, stdout=fh, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, **extra)


def prender(que: str) -> str:
    if que == "backlot":
        if abierto(P_BACKLOT):
            return "ya estaba"
        py = py_venv(OPENMONTAGE)
        if not py:
            return "falta el .venv de OpenMontage"
        arrancar = OPENMONTAGE / "empaque" / "arrancar.py"
        if PL.config_backlot() and arrancar.exists():   # instalación de Backlot JMD: su propio arranque y entorno
            fondo([str(py), str(arrancar), "arrancar"], OPENMONTAGE, "backlot.log")
        else:
            fondo([str(py), "-c", f"from backlot.__main__ import _spawn_server; _spawn_server({P_BACKLOT})"], OPENMONTAGE, "backlot.log")
        return "prendiendo"
    if que == "dreamlite":
        if abierto(P_DREAMLITE):
            return "ya estaba"
        if not (DREAMLITE / "server.py").exists():
            return f"no encuentro DreamLite en {DREAMLITE}"
        if WIN:
            fondo(["cmd", "/c", "iniciar.bat"], DREAMLITE, "dreamlite.log")
        else:
            fondo(["bash", "iniciar.sh"], DREAMLITE, "dreamlite.log")
        return "prendiendo"
    return "no sé qué es eso"


def estado() -> dict:
    return {
        "backlot": abierto(P_BACKLOT),
        "dreamlite": abierto(P_DREAMLITE),
        "dreamlite_instalado": (DREAMLITE / "server.py").exists(),
        "plantillas": {k: (d / f).exists() for k, (d, f) in PLANTILLAS.items()},
        "puertos": {"backlot": P_BACKLOT, "dreamlite": P_DREAMLITE},
        "ia": {"conectado": bool(IA.activo()), "nombre": (IA.activo() or {}).get("nombre")},
        "estilos": [{"id": k, "nombre": v[0]} for k, v in IA.ESTILOS.items()],
        "motores": [m for m, ok in (("klein", bool(ES.klein())), ("dreamlite", ES.dreamlite_listo() or (DREAMLITE / "server.py").exists())) if ok],
        "animado": bool(AN and AN.disponible()),
    }


# ---------- diseño de la escena (IA + DreamLite) ----------

DISENOS: dict = {}
UNO_A_LA_VEZ = threading.Semaphore(1)   # un video (render) a la vez: la máquina no da para dos


def asegurar_dreamlite(espera: float = 90) -> bool:
    if ES.dreamlite_listo():
        return True
    if not (DREAMLITE / "server.py").exists():
        return False
    prender("dreamlite")
    t0 = time.time()
    while time.time() - t0 < espera:
        if ES.dreamlite_listo():
            return True
        time.sleep(2)
    return False


def disenar_ahora(t: dict, descripcion: str, letra: str, plantilla: str, estilo: str = "foto", motor: str = "auto") -> dict:
    """Diseña con IA (o temas incluidos) y dibuja los fondos con DreamLite. Actualiza t con el avance."""
    t.update(fase="diseno", pct=5)
    estilo = estilo if estilo in IA.ESTILOS else "foto"
    d = IA.disenar(descripcion, letra, plantilla, estilo)
    t["diseno"] = d
    if plantilla == "mimicas" and d.get("tema") == "mar" and not d.get("con_ia") and estilo == "ilustracion":
        d["fondos"] = []              # el mar dibujado de la plantilla queda mejor que una imagen
        d["resumen"] += " · fondo marino animado de la plantilla"
        return d
    if d["fondos"] and not ES.klein() and not asegurar_dreamlite():
        d["aviso"] = (d.get("aviso", "") + " DreamLite no está listo: el fondo será un degradado con los colores del diseño.").strip()
        return d

    def avisar(**k):
        t.update(fase="fondos", pct=k.get("pct", 0), hechas=k.get("hechas", 0), total=k.get("total", 0))
    ES.fondos(d, avisar, motor if motor in ("klein", "dreamlite") else "auto")
    return d


def preparar_diseno(datos: dict) -> str:
    did = "d" + time.strftime("%H%M%S") + os.urandom(3).hex()
    t = {"id": did, "fase": "disenando", "pct": 0, "hechas": 0, "total": 0, "diseno": None, "error": None}
    DISENOS[did] = t

    def correr():
        try:
            disenar_ahora(t, datos.get("descripcion", ""), datos.get("letra", ""), datos.get("plantilla", "mimicas"),
                          datos.get("estilo", "foto"), datos.get("motor", "auto"))
            t["fase"] = "listo"
        except Exception as e:  # noqa: BLE001
            t.update(fase="error", error=str(e)[:300])
    threading.Thread(target=correr, daemon=True).start()
    return did


def diseno_publico(t: dict) -> dict:
    d = dict(t)
    if d.get("diseno"):
        dd = dict(d["diseno"])
        dd["fondos"] = [{k: v for k, v in f.items() if k != "archivo"} for f in dd.get("fondos", [])]
        d["diseno"] = dd
    if d["fase"] in ("diseno",):
        d["fase"] = "disenando"
    return d


# ---------- mímicas ----------

def ejemplo(plantilla: str) -> dict:
    d = PLANTILLAS.get(plantilla, PLANTILLAS["mimicas"])[0]
    letra = d / "ejemplo" / "letra.txt"
    return {"letra": letra.read_text(encoding="utf-8") if letra.exists() else "",
            "cancion": (d / "ejemplo" / "cancion.wav").exists()}


def generar(datos: dict) -> str:
    nombre = datos.get("plantilla") if datos.get("plantilla") in PLANTILLAS else "mimicas"
    d, script = PLANTILLAS[nombre]
    tid = time.strftime("%Y%m%d-%H%M%S") + "-" + os.urandom(2).hex()
    carpeta = PROYECTOS / f"{nombre}-{tid}"
    carpeta.mkdir(parents=True)
    cancion = datos.get("cancion") or str(d / "ejemplo" / "cancion.wav")
    letra = carpeta / "letra.txt"
    letra.write_text(datos.get("letra", ""), encoding="utf-8")
    cmd = [sys.executable, str(d / script), "--cancion", cancion, "--letra", str(letra),
           "--titulo", datos.get("titulo") or "Mi canción", "--salida", str(carpeta / "video"), "--render"]
    for k in ("desde", "hasta"):
        if str(datos.get(k, "")).strip():
            cmd += [f"--{k}", str(datos[k])]
    t = {"id": tid, "fase": "en cola", "pct": 0, "video": None, "error": None, "inicio": time.time(), "log": []}
    TRABAJOS[tid] = t

    def correr():
      with UNO_A_LA_VEZ:
        t["fase"] = "preparando"
        dis = None
        previo = DISENOS.get(datos.get("diseno_id") or "")
        if previo and previo.get("fase") == "listo" and previo.get("diseno"):
            dis = previo["diseno"]
        elif (datos.get("descripcion") or "").strip():
            try:
                dis = disenar_ahora(t, datos["descripcion"], datos.get("letra", ""), nombre,
                                    datos.get("estilo", "foto"), datos.get("motor", "auto"))
            except Exception as e:  # noqa: BLE001  sin diseño, la plantilla usa su fondo propio
                t["log"].append(f"diseño: {e}")
        if dis and any(f.get("archivo") for f in dis.get("fondos", [])):
            (carpeta / "escena.json").write_text(json.dumps(dis, ensure_ascii=False), encoding="utf-8")
            cmd.extend(["--escena", str(carpeta / "escena.json")])
            t["diseno"] = {"resumen": dis.get("resumen"), "con_ia": dis.get("con_ia")}
        t["fase"] = "audio"
        p = subprocess.Popen(cmd, cwd=d, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                             encoding="utf-8", errors="replace", env=PL.entorno(), **PL.sin_ventana())
        for linea in p.stdout:
            linea = linea.strip()
            try:
                j = json.loads(linea)
                t["fase"] = j.get("fase", t["fase"])
                t["pct"] = j.get("pct", t["pct"])
                if j.get("video"):
                    t["video"] = j["video"]
            except ValueError:
                if linea:
                    t["log"] = (t["log"] + [linea])[-8:]
        p.wait()
        if p.returncode != 0 or not t["video"]:
            t["fase"], t["error"] = "error", "\n".join(t["log"][-4:]) or f"terminó con código {p.returncode}"
        else:
            t["fase"], t["pct"] = "listo", 100

    threading.Thread(target=correr, daemon=True).start()
    return tid


def generar_animado(datos: dict) -> str:
    """Video animado de 5 s con H3: descripción → prompt (IA) → H3 → mp4. Uno a la vez con los demás renders."""
    tid = time.strftime("%Y%m%d-%H%M%S") + "-" + os.urandom(2).hex()
    carpeta = PROYECTOS / f"animado-{tid}"
    carpeta.mkdir(parents=True)
    t = {"id": tid, "plantilla": "animado", "fase": "guion", "pct": 1, "video": None, "error": None,
         "inicio": time.time(), "log": []}
    TRABAJOS[tid] = t

    def correr():
        try:
            g = AN.guion(datos.get("descripcion", ""), IA.preguntar, IA.activo)   # antes del turno: el rechazo es inmediato
            t["guion"] = {"resumen": g.get("resumen"), "con_ia": g.get("con_ia"), "aviso": g.get("aviso")}
            (carpeta / "guion.json").write_text(json.dumps(g, ensure_ascii=False), encoding="utf-8")
            t.update(fase="en cola", pct=2)
            with UNO_A_LA_VEZ:
                if t.get("cancelar"):
                    raise RuntimeError("Se canceló el video.")
                AN.hacer(t, g, carpeta)
            t["fase"], t["pct"] = "listo", 100
        except AN.Rechazo as e:
            t.update(fase="error", error=str(e), rechazo=True)
        except Exception as e:  # noqa: BLE001
            t.update(fase="error", error=str(e)[:300])
    threading.Thread(target=correr, daemon=True).start()
    return tid


# ---------- letra automática (whisper + IA) ----------

LETRAS: dict = {}
UNA_LETRA = threading.Lock()


def preparar_letra(datos: dict) -> str:
    lid = "l" + time.strftime("%H%M%S") + os.urandom(3).hex()
    t = {"id": lid, "fase": "en cola", "pct": 0, "letra": None, "error": None}
    LETRAS[lid] = t

    def correr():
        try:
            with UNA_LETRA:
                r = LA.detectar(datos["cancion"], datos.get("plantilla", "mimicas"), datos.get("letra", ""),
                                avisar=lambda **k: t.update(k))
            t.update(r, fase="listo", pct=100)
        except Exception as e:  # noqa: BLE001
            t.update(fase="error", error=str(e)[:300])
    threading.Thread(target=correr, daemon=True).start()
    return lid


class Pagina(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _archivo(self, ruta: Path, tipo: str):
        if not ruta.is_file():
            return self._json({"error": "no existe"}, 404)
        tam = ruta.stat().st_size
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(tam))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        with open(ruta, "rb") as fh:
            shutil.copyfileobj(fh, self.wfile)

    def _local(self) -> bool:   # solo peticiones de esta misma página
        o = self.headers.get("Origin", "")
        return o in ("", f"http://127.0.0.1:{PUERTO}", f"http://localhost:{PUERTO}")

    def do_GET(self):
        u = urlparse(self.path)
        if u.path in ("/", "/index.html"):
            return self._archivo(AQUI / "index.html", "text/html; charset=utf-8")
        if u.path == "/lanzador.css":
            return self._archivo(AQUI / "lanzador.css", "text/css; charset=utf-8")
        if u.path == "/lanzador.js":
            return self._archivo(AQUI / "lanzador.js", "text/javascript; charset=utf-8")
        if u.path == "/api/estado":
            return self._json(estado())
        if u.path == "/api/revisar":
            return self._json({"version": VERSION, "puntos": revisar()})
        if u.path == "/api/version":
            return self._json({"version": VERSION, "remota": version_remota()})
        if u.path == "/api/agentes":
            return self._json({"agentes": HE.agentes()})
        if u.path == "/api/dreamlite/instalacion":
            return self._json(HE.TRABAJO_DL)
        if u.path.startswith("/icono/") and u.path.endswith(".png"):
            return self._archivo(HE.ICONO / "icono.png", "image/png")
        if u.path.startswith("/api/ejemplo/"):
            return self._json(ejemplo(u.path.rsplit("/", 1)[-1]))
        if u.path == "/api/ia":
            return self._json(IA.estado())
        if u.path.startswith("/api/diseno/"):
            t = DISENOS.get(u.path.rsplit("/", 1)[-1])
            return self._json(diseno_publico(t) if t else {"error": "no existe"}, 200 if t else 404)
        if u.path.startswith("/api/letra/"):
            t = LETRAS.get(u.path.rsplit("/", 1)[-1])
            return self._json(t if t else {"error": "no existe"}, 200 if t else 404)
        if u.path.startswith("/fondo/"):
            nombre_f = u.path.rsplit("/", 1)[-1]
            if len(nombre_f) == 24 and nombre_f.endswith(".png") and nombre_f[:20].isalnum():
                return self._archivo(ES.CACHE / nombre_f, "image/png")
            return self._json({"error": "no existe"}, 404)
        if u.path.startswith("/api/mimicas/trabajo/"):
            t = TRABAJOS.get(u.path.rsplit("/", 1)[-1])
            return self._json(t or {"error": "no existe"}, 200 if t else 404)
        if u.path.startswith("/video/"):
            t = TRABAJOS.get(unquote(u.path.rsplit("/", 1)[-1]).removesuffix(".mp4"))
            if t and t.get("video"):
                return self._archivo(Path(t["video"]), "video/mp4")
            return self._json({"error": "no existe"}, 404)
        if u.path.startswith("/ejemplo/") and u.path.endswith(".wav"):
            k = u.path.split("/")[2].removesuffix(".wav")
            if k in PLANTILLAS:
                return self._archivo(PLANTILLAS[k][0] / "ejemplo" / "cancion.wav", "audio/wav")
        self._json({"error": "no existe"}, 404)

    def do_POST(self):
        if not self._local():
            return self._json({"error": "origen no permitido"}, 403)
        u = urlparse(self.path)
        n = int(self.headers.get("Content-Length") or 0)
        if u.path == "/api/actualizar":
            global VERSION
            try:
                c = actualizar()
            except Exception as e:  # noqa: BLE001
                return self._json({"ok": False, "error": f"No se pudo bajar la actualización: {e}"}, 502)
            if c == 0:
                VERSION = (AQUI / "VERSION").read_text().strip() if (AQUI / "VERSION").exists() else VERSION
                reiniciar_luego()
            return self._json({"ok": c == 0, "version": VERSION})
        if u.path == "/api/accesos":
            return self._json(HE.crear_accesos())
        if u.path == "/api/skill":
            return self._json({"destinos": HE.instalar_skill(), "agentes": HE.agentes()})
        if u.path == "/api/instalar/dreamlite":
            if HE.TRABAJO_DL.get("fase") not in ("sin empezar", "listo", "error"):
                return self._json(HE.TRABAJO_DL)
            return self._json(HE.instalar_dreamlite(DREAMLITE))
        if u.path.startswith("/api/prender/"):
            return self._json({"estado": prender(u.path.rsplit("/", 1)[-1])})
        if u.path == "/api/mimicas/cancion":   # cuerpo = el archivo de audio tal cual
            if n > 200_000_000:
                return self._json({"error": "la canción pesa más de 200 MB"}, 413)
            nombre = Path(unquote(self.headers.get("X-Nombre", "cancion.mp3"))).name or "cancion.mp3"
            d = PROYECTOS / "canciones"
            d.mkdir(parents=True, exist_ok=True)
            destino = d / f"{time.strftime('%Y%m%d-%H%M%S')}-{nombre}"
            with open(destino, "wb") as fh:
                restante = n
                while restante > 0:
                    b = self.rfile.read(min(1 << 20, restante))
                    if not b:
                        break
                    fh.write(b)
                    restante -= len(b)
            return self._json({"cancion": str(destino)})
        if u.path in ("/api/ia/conectar", "/api/ia/desconectar", "/api/ia/probar", "/api/diseno"):
            try:
                datos = json.loads(self.rfile.read(n) or b"{}") if n else {}
            except ValueError:
                return self._json({"error": "datos inválidos"}, 400)
            if u.path == "/api/ia/conectar":
                return self._json(IA.conectar(datos))
            if u.path == "/api/ia/desconectar":
                return self._json(IA.desconectar())
            if u.path == "/api/ia/probar":
                return self._json(IA.probar())
            return self._json({"id": preparar_diseno(datos)})
        if u.path == "/api/letra/auto":
            try:
                datos = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self._json({"error": "datos inválidos"}, 400)
            pl = datos.get("plantilla") if datos.get("plantilla") in PLANTILLAS else "mimicas"
            datos["plantilla"] = pl
            c = Path(str(datos.get("cancion") or PLANTILLAS[pl][0] / "ejemplo" / "cancion.wav")).expanduser()
            if not c.is_file() or c.suffix.lower() not in (".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac", ".mp4", ".webm"):
                return self._json({"error": "primero sube la canción"}, 400)
            datos["cancion"] = str(c)
            datos["letra"] = str(datos.get("letra") or "")[:20000]
            return self._json({"id": preparar_letra(datos)})
        if u.path == "/api/mimicas/generar":
            datos = json.loads(self.rfile.read(n) or b"{}")
            k = datos.get("plantilla", "mimicas")
            if k not in PLANTILLAS or not (PLANTILLAS[k][0] / PLANTILLAS[k][1]).exists():
                return self._json({"error": f"falta la plantilla {k}"}, 500)
            return self._json({"id": generar(datos)})
        if u.path == "/api/animado/generar":
            try:
                datos = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self._json({"error": "datos inválidos"}, 400)
            if not (AN and AN.disponible()):
                return self._json({"error": "H3 UltraLite no está instalado en esta computadora"}, 500)
            if not str(datos.get("descripcion") or "").strip():
                return self._json({"error": "falta la descripción"}, 400)
            datos["descripcion"] = str(datos["descripcion"])[:600]
            return self._json({"id": generar_animado(datos)})
        if u.path.startswith("/api/animado/cancelar/"):
            t = TRABAJOS.get(u.path.rsplit("/", 1)[-1])
            if t and t.get("plantilla") == "animado":
                t["cancelar"] = True
            return self._json({"ok": bool(t)})
        self._json({"error": "no existe"}, 404)


def version_remota() -> str | None:
    import urllib.request
    try:
        return urllib.request.urlopen(f"{URL_ACTUALIZAR}/version.txt", timeout=8).read().decode().split()[0]
    except Exception:
        return None


def revisar() -> list[dict]:
    """Revisa que esté todo lo necesario. Cada punto: nombre, ok, detalle y cómo arreglarlo."""
    r = []
    def punto(nombre, ok, detalle, arreglo=""):
        r.append({"nombre": nombre, "ok": bool(ok), "detalle": detalle, "arreglo": "" if ok else arreglo})
    v = sys.version_info
    punto("Python", v >= (3, 10), f"{v.major}.{v.minor}.{v.micro}", "Instala Python 3.10 o más nuevo.")
    venv = py_venv(OPENMONTAGE)
    punto("Entorno de OpenMontage", venv, str(venv) if venv else "no hay .venv", "Vuelve a correr el instalador de Backlot JMD.")
    punto("Backlot y OpenMontage", abierto(P_BACKLOT), f"puerto {P_BACKLOT}: " + ("encendido" if abierto(P_BACKLOT) else "apagado"),
          "Pulsa «Abrir Backlot»: se enciende solo." if venv else "Primero instala el entorno de OpenMontage.")
    hay_dl = (DREAMLITE / "server.py").exists()
    punto("DreamLite instalado", hay_dl, str(DREAMLITE) if hay_dl else f"no está en {DREAMLITE}",
          "Pulsa «Instalar DreamLite» en su tarjeta (necesita internet y unos 10 GB).")
    if hay_dl:
        modelo = False
        if abierto(P_DREAMLITE):
            import urllib.request
            try:
                modelo = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{P_DREAMLITE}/api/status", timeout=5).read()).get("ready", False)
            except Exception:
                pass
        if not modelo and (DREAMLITE / "models").exists():
            modelo = sum(f.stat().st_size for f in (DREAMLITE / "models").rglob("*.safetensors")) > 1_000_000_000
        punto("Modelo de DreamLite", modelo, "descargado" if modelo else "falta el modelo", "Pulsa «Instalar DreamLite» en su tarjeta (necesita internet y unos 10 GB).")
    for prog in ("ffmpeg", "ffprobe"):
        ruta = PL.herramienta(prog)
        punto(prog, ruta, ruta or "no encontrado",
              "Instala ffmpeg (Mac: brew install ffmpeg · Windows: winget install Gyan.FFmpeg · Linux: sudo apt install ffmpeg) o instala Backlot JMD, que lo trae.")
    hf = PL.comando_hyperframes()
    punto("Motor de video (HyperFrames)", hf, " ".join(Path(x).name for x in hf[:2]) if hf else "no hay Node.js ni Backlot JMD",
          "Instala Node.js 22 o más nuevo (nodejs.org) o instala Backlot JMD, que lo trae.")
    cache = Path.home() / ".cache" / "hyperframes"
    nav = PL.config_backlot().get("navegador")
    hay_nav = (nav and Path(nav).exists()) or any(cache.glob("**/chrome-headless-shell*")) or any(cache.glob("**/chrome*"))
    punto("Navegador para dibujar el video", hay_nav, nav or str(cache), "Corre una vez: npx --yes hyperframes@0.10.6 browser ensure")
    fuentes = list((cache / "fonts").glob("*unito*")) if (cache / "fonts").exists() else []
    punto("Fuente de la letra (Nunito)", fuentes, "en caché" if fuentes else "se baja en el primer video (necesita internet una vez)",
          "Haz un video de prueba con internet: después funciona sin red.")
    for k, (d, f) in PLANTILLAS.items():
        punto(f"Plantilla {k}", (d / f).exists() and (d / "ejemplo" / "cancion.wav").exists(), str(d), "Pulsa «Actualizar» arriba en esta página.")
    libre = shutil.disk_usage(Path.home()).free / 1e9
    a_ia = IA.activo()
    punto("IA para diseñar el fondo (opcional)", True,
          f"{a_ia['nombre']} · {a_ia['modelo']}" if a_ia else "sin IA: se usan temas incluidos (mar, selva, espacio, nieve…)",
          "" if a_ia else "")
    punto("Motor de imágenes para los fondos", bool(ES.klein()) or hay_dl,
          "FLUX.2 klein 4B (mejor calidad)" if ES.klein() else ("DreamLite" if hay_dl else "ninguno: los fondos serán degradados"),
          "Instala DreamLite con su botón (FLUX.2 klein solo está para Mac con Apple Silicon).")
    punto("Espacio libre", libre >= 3, f"{libre:.1f} GB", "Libera al menos 3 GB: cada video ocupa entre 10 y 40 MB, más archivos temporales.")
    rem = version_remota()
    punto("Versión del lanzador", rem is None or rem <= VERSION, f"tienes {VERSION}" + (f", la última es {rem}" if rem else " (sin internet para comparar)"),
          "Pulsa «Actualizar» arriba en esta página.")
    punto("Ícono «Estudio JMD»", HE.hay_accesos(), "en el Escritorio y en el menú de aplicaciones" if HE.hay_accesos() else "no está",
          "Pulsa «Crear ícono» abajo.")
    ags = HE.agentes()
    punto("Agente de IA con la skill estudio-jmd", (not ags) or all(a["skill"] for a in ags),
          ", ".join(a["agente"] + (" (con skill)" if a["skill"] else " (sin skill)") for a in ags) or "no hay Claude, DeepSeek, Codex, OpenCode, Gemini ni Qwen (opcional)",
          "Pulsa «Instalar la skill» abajo.")
    return r


def actualizar() -> int:
    """Baja la última versión desde jmd-learn.online y reemplaza el código. No toca proyectos/ ni los registros."""
    import hashlib, io, urllib.request, zipfile
    print("Bajando la última versión…", flush=True)
    linea = urllib.request.urlopen(f"{URL_ACTUALIZAR}/version.txt", timeout=30).read().decode().split()
    ver, sha = linea[0], linea[1]
    if ver <= VERSION and VERSION != "local":
        print(f"Ya tienes la última versión ({ver}).", flush=True)
        return 0
    datos = urllib.request.urlopen(f"{URL_ACTUALIZAR}/lanzador.zip", timeout=300).read()
    if hashlib.sha256(datos).hexdigest() != sha:
        print("La descarga llegó dañada (no coincide la huella). No se cambió nada; vuelve a intentar.", flush=True)
        return 1
    z = zipfile.ZipFile(io.BytesIO(datos))
    n = 0
    for rel in z.namelist():
        if rel.endswith("/") or rel.startswith(("proyectos/", ".git")) or ".." in rel:
            continue
        destino = AQUI / rel
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_bytes(z.read(rel))
        n += 1
    print(f"Listo: versión {ver}, {n} archivos actualizados.", flush=True)
    try:
        HE.instalar_skill()   # la skill nueva llega también a los agentes
    except Exception:  # noqa: BLE001
        pass
    return 0


def reiniciar_luego(seg: float = 1.0) -> None:
    """Vuelve a abrir este mismo lanzador (ya actualizado) sin que el usuario haga nada."""
    def _r():
        time.sleep(seg)
        os.environ["LANZADOR_SIN_NAVEGADOR"] = "1"
        os.environ["LANZADOR_REINICIO"] = "1"
        os.execv(sys.executable, [sys.executable, str(AQUI / "lanzador.py")])
    threading.Thread(target=_r, daemon=True).start()


def probar() -> int:
    """Video de karaoke de 10 s con el ejemplo: prueba de punta a punta."""
    d, script = PLANTILLAS["karaoke"]
    salida = PROYECTOS / "prueba"
    r = subprocess.run([sys.executable, str(d / script), "--cancion", str(d / "ejemplo" / "cancion.wav"), "--letra", str(d / "ejemplo" / "letra.txt"),
                        "--titulo", "Prueba", "--salida", str(salida), "--hasta", "10", "--render"], cwd=d, env=PL.entorno(), **PL.sin_ventana())
    print(json.dumps({"ok": r.returncode == 0, "video": str(salida / "renders" / "video.mp4")}, ensure_ascii=False))
    return r.returncode


def main():
    orden = sys.argv[1] if len(sys.argv) > 1 else ""
    if orden == "actualizar":
        sys.exit(actualizar())
    if orden == "revisar":
        puntos = revisar()
        if "--json" in sys.argv:
            print(json.dumps({"version": VERSION, "puntos": puntos}, ensure_ascii=False, indent=1))
        else:
            for p in puntos:
                print(("OK   " if p["ok"] else "FALTA") + f" {p['nombre']}: {p['detalle']}" + (f"\n      Cómo arreglarlo: {p['arreglo']}" if p["arreglo"] else ""))
        sys.exit(0 if all(p["ok"] for p in puntos) else 1)
    if orden == "accesos":
        print(json.dumps(HE.crear_accesos(), ensure_ascii=False)); sys.exit(0)
    if orden in ("agentes", "instalar-skill"):
        print(json.dumps(HE.instalar_skill() if orden == "instalar-skill" else HE.agentes(), ensure_ascii=False, indent=1)); sys.exit(0)
    if orden == "instalar-dreamlite":
        t = HE.instalar_dreamlite(DREAMLITE, en_fondo=False); sys.exit(0 if t.get("ok") else 1)
    if orden == "probar":
        sys.exit(probar())
    url = f"http://127.0.0.1:{PUERTO}"
    if os.environ.pop("LANZADOR_REINICIO", None):   # tras actualizar: esperar a que se libere el puerto
        for _ in range(50):
            if not abierto(PUERTO):
                break
            time.sleep(0.1)
    if abierto(PUERTO):   # ya estaba abierto: solo mostrarlo
        webbrowser.open(url); return
    if not HE.hay_accesos():
        try:
            print(f"ícono: {HE.crear_accesos()}", flush=True)
        except Exception as e:  # noqa: BLE001
            print(f"ícono: no se pudo crear ({e})", flush=True)
    try:
        if any(not a["skill"] for a in HE.agentes()):
            print(f"skill: {HE.instalar_skill()}", flush=True)
    except Exception as e:  # noqa: BLE001
        print(f"skill: {e}", flush=True)
    for que in ("backlot", "dreamlite"):
        print(f"{que}: {prender(que)}", flush=True)
    srv = ThreadingHTTPServer(("127.0.0.1", PUERTO), Pagina)
    print(f"Lanzador JMD: {url}", flush=True)
    if not os.environ.get("LANZADOR_SIN_NAVEGADOR"):
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    srv.serve_forever()


if __name__ == "__main__":
    main()
