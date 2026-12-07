"""Plantilla «Video animado (5 s)»: una descripción en español → un clip de 5 s con sonido, hecho con H3 UltraLite.

H3 UltraLite (MiniMax H3 en MLX) vive en H3_DIR (por defecto ~/Downloads/h3-ultralite) y solo corre en Mac con
Apple Silicon. Este módulo:
  1. convierte la descripción del alumno en un prompt en inglés para H3 (con la IA activa del lanzador) y rechaza
     lo que no es apto para una escuela cristiana; sin IA usa una plantilla fija y una lista de palabras;
  2. prende el servidor de H3 (127.0.0.1:8790) si no estaba, manda el trabajo y sigue el avance;
  3. copia el mp4 (con el audio propio de H3) a la carpeta del proyecto y apaga H3 si lo prendió él, para
     devolver la RAM.
Nunca borra nada dentro de H3_DIR. Solo biblioteca estándar.
"""
from __future__ import annotations

import json
import os
import random
import re
import shutil
import signal
import socket
import subprocess
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
H3_DIR = Path(os.environ.get("H3_DIR", Path.home() / "Downloads" / "h3-ultralite"))
H3_PUERTO = int(os.environ.get("H3_PUERTO", "8790"))
H3_URL = f"http://127.0.0.1:{H3_PUERTO}"

# 16:9 horizontal, 5,17 s (124 cuadros en la rejilla 17k+5 de H3), 7 pasos turbo, modo stream (poca RAM).
ANCHO, ALTO, SEGUNDOS, PASOS = 512, 288, 5.0, 7
TOPE = 40 * 60          # s: si H3 tarda más, se cancela
ARRANQUE = 240          # s para que el servidor de H3 conteste

RECHAZO = ("Ese tema no se puede animar aquí: este es un espacio escolar cristiano. "
           "Prueba con un paisaje, un animal o un objeto que se mueva.")


class Rechazo(Exception):
    """La descripción no es apta: el mensaje va tal cual al alumno."""


def disponible() -> bool:
    return (H3_DIR / ".venv" / "bin" / "python").exists() and (H3_DIR / "h3ul" / "server.py").exists()


# ---------------------------------------------------------------- filtro de temas

def _normal(t: str) -> str:
    t = unicodedata.normalize("NFKD", (t or "").lower())
    return "".join(c for c in t if not unicodedata.combining(c))


# Lo inequívoco; los matices los decide la IA.
_BLOQUEO = re.compile(r"\b(" + "|".join([
    r"sex\w*", r"desnud\w*", r"porn\w*", r"erotic\w*", r"sensual\w*", r"lenceria", r"bikinis?",
    r"bes(o|os|a|an|ar|ando|andose|ito|itos)", r"romantic\w*", r"enamorad\w*", r"kiss\w*", r"lovers?",
    r"terror\w*", r"horror\w*", r"zombi\w*", r"fantasmas?", r"satan\w*", r"brujas?", r"brujos?", r"monstruos?",
    r"ghosts?", r"demons?", r"witch\w*", r"scary", r"creepy", r"monsters?",
    r"sangre\w*", r"sangrient\w*", r"blood\w*", r"gore", r"cadaver\w*", r"corpses?", r"matar\w*", r"asesin\w*", r"kill\w*",
    r"cerd[oa]s?", r"cerdit\w*", r"chanch\w*", r"puerc[oa]s?", r"puerquit\w*", r"cochin[oa]s?", r"cochinit\w*",
    r"marran\w*", r"lechon\w*", r"tocino", r"piglets?",
    r"pigs?", r"piglets?", r"pork", r"bacon", r"hogs?", r"swine",
    r"gays?", r"lesbian\w*", r"lgbt\w*", r"transgener\w*", r"transgender", r"queer", r"bisexual\w*", r"drag queens?",
    r"aretes?", r"piercings?", r"earrings?",
]) + r")\b")


def bloqueado(texto: str) -> bool:
    return bool(_BLOQUEO.search(_normal(texto)))


# ---------------------------------------------------------------- guion (descripción → prompt de H3)

SISTEMA = """Escribes prompts para H3, un modelo que genera un video de 5 segundos con sonido a partir de un texto.
Te dan lo que un alumno de una escuela cristiana quiere ver. Devuelves SOLO un objeto JSON, sin texto alrededor:
{"apto": true, "motivo": "", "prompt": "...", "resumen": "..."}

Primero decide si es apto. NO es apto (apto=false y "motivo" = una frase corta y amable en español, sin repetir
detalles) si pide o insinúa: algo sexual, sensual o romántico (besos, parejas de enamorados), terror o miedo
(fantasmas, monstruos, demonios, brujas, zombis, sustos), violencia, armas, sangre, heridas o muerte, cerdos o carne
de cerdo, temas LGBT, personas reales o famosas (actores, cantantes, futbolistas, políticos, influencers), o
personas con aretes o piercings. En ese caso "prompt" y "resumen" van vacíos.

Si es apto, "prompt" va en INGLÉS, de 45 a 75 palabras, y sigue estas reglas de H3:
- Empieza SIEMPRE por el lugar: «Outdoors, on a ...» o «Indoors, inside a ...». Si no se nombra el lugar, H3 inventa uno.
- UN solo protagonista que se mueve, con un movimiento claro y sencillo que quepa en 5 segundos. Si hay otro animal
  o persona, que esté quieto y más atrás: los que se tocan se funden.
- Nada de negaciones («no», «without», «never»): H3 no las entiende. Describe solo lo que SÍ se ve.
- Si aparece una persona: ropa sencilla y modesta, «bare ears», pelo corto o recogido, gesto tranquilo.
- Cámara estable o un acercamiento lento. Luz natural. Estilo «cinematic, realistic» salvo que el alumno pida
  dibujo animado: entonces «3D animated film style, soft lighting».
- Termina con una frase de sonido ambiente acorde: «Sound: gentle wind, birdsong.» (sin voces ni música).
"resumen": una frase en español que diga lo que se verá.
"""


def _json_de(texto: str) -> dict:
    m = re.search(r"\{.*\}", texto or "", re.S)
    if not m:
        raise ValueError("la IA no devolvió JSON")
    return json.loads(m.group(0))


def sin_ia(descripcion: str) -> dict:
    """Sin proveedor de IA: el codificador de texto de H3 (Qwen3) entiende español; se envuelve en un marco fijo."""
    d = re.sub(r"\s+", " ", descripcion).strip()[:500]
    prompt = (f"A five second cinematic shot, realistic, natural light, steady camera, one moving subject. "
              f"Scene (in Spanish): {d}. Sound: natural ambient sounds of the place.")
    return {"prompt": prompt, "resumen": d[:160], "con_ia": False}


def guion(descripcion: str, preguntar=None, activo=None) -> dict:
    """{'prompt', 'resumen', 'con_ia'} o lanza Rechazo."""
    descripcion = (descripcion or "").strip()
    if len(descripcion) < 8:
        raise Rechazo("Describe un poco más lo que quieres ver: el lugar y qué se mueve.")
    if bloqueado(descripcion):
        raise Rechazo(RECHAZO)
    if preguntar and activo and activo():
        try:
            j = _json_de(preguntar(SISTEMA, "Lo que quiere ver el alumno:\n" + descripcion[:600], max_tokens=600, timeout=120))
        except (RuntimeError, ValueError) as e:
            d = sin_ia(descripcion)
            d["aviso"] = f"La IA no respondió bien ({str(e)[:80]}); usé el texto tal cual."
            return d
        if j.get("apto") is False:
            motivo = str(j.get("motivo") or "").strip()[:160]
            if motivo:
                raise Rechazo(motivo.rstrip(".") + ". Prueba con un paisaje, un animal o un objeto que se mueva.")
            raise Rechazo(RECHAZO)
        prompt = re.sub(r"\s+", " ", str(j.get("prompt") or "")).strip()[:900]
        if len(prompt) < 30:
            return sin_ia(descripcion)
        if bloqueado(prompt):
            raise Rechazo(RECHAZO)
        if not re.search(r"cinematic|animated|cartoon", prompt, re.I):   # el estilo lo fija el programa si la IA lo olvidó
            partes = re.split(r"(?=\bSound:)", prompt, maxsplit=1)
            prompt = partes[0].rstrip(" .") + ". Cinematic, realistic, steady camera. " + (partes[1] if len(partes) > 1 else "")
            prompt = prompt.strip()
        return {"prompt": prompt, "resumen": str(j.get("resumen") or "").strip()[:200], "con_ia": True}
    return sin_ia(descripcion)


# ---------------------------------------------------------------- servidor de H3

def _abierto() -> bool:
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", H3_PUERTO)) == 0


def _h3(metodo: str, ruta: str, cuerpo: dict | None = None, timeout: float = 30):
    datos = json.dumps(cuerpo).encode() if cuerpo is not None else None
    req = urllib.request.Request(H3_URL + ruta, data=datos, method=metodo,
                                 headers={"Content-Type": "application/json"} if datos else {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b"{}")
        except ValueError:
            return e.code, {}


PID = AQUI / "h3_servidor.pid"


class _Adoptado:
    """Un H3 que prendió este módulo en una corrida anterior del lanzador (p. ej. si el lanzador se reinició
    a mitad de un video): se adopta para apagarlo al terminar y no dejarlo ocupando RAM."""
    def __init__(self, pid: int):
        self.pid = pid

    def poll(self):
        try:
            os.kill(self.pid, 0)
            return None
        except OSError:
            return 0


def _pid_nuestro() -> int | None:
    try:
        pid = int(PID.read_text().strip())
        os.kill(pid, 0)
        cmd = subprocess.run(["ps", "-o", "command=", "-p", str(pid)], capture_output=True, text=True).stdout
        return pid if "h3ul.server" in cmd and str(H3_DIR) in cmd else None
    except (OSError, ValueError):
        return None


def prender():
    """Prende H3 si no estaba. Devuelve el proceso si lo prendió este módulo (para apagarlo luego)."""
    if _abierto():
        pid = _pid_nuestro()
        return _Adoptado(pid) if pid else None
    entorno = dict(os.environ)
    entorno["PATH"] = os.pathsep.join(["/opt/homebrew/bin", "/usr/local/bin", entorno.get("PATH", "")])  # ffmpeg para el mux
    with open(AQUI / "h3_servidor.log", "ab") as fh:
        p = subprocess.Popen([str(H3_DIR / ".venv" / "bin" / "python"), "-m", "h3ul.server", "--port", str(H3_PUERTO)],
                             cwd=H3_DIR, env=entorno, stdout=fh, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                             start_new_session=True)
    PID.write_text(str(p.pid))
    t0 = time.time()
    while time.time() - t0 < ARRANQUE:
        if p.poll() is not None:
            raise RuntimeError("H3 no arrancó (revisa animado/h3_servidor.log)")
        if _abierto():
            try:
                cod, st = _h3("GET", "/api/status", timeout=20)
                if cod == 200:
                    if not st.get("ready"):
                        apagar(p)
                        raise RuntimeError("a H3 le faltan archivos del modelo")
                    return p
            except (urllib.error.URLError, OSError):
                pass
        time.sleep(2)
    apagar(p)
    raise RuntimeError("H3 tardó demasiado en arrancar")


def apagar(p) -> None:
    if not p or p.poll() is not None:
        return
    try:
        os.killpg(p.pid, signal.SIGTERM)   # solo el grupo que abrió este módulo (start_new_session)
    except OSError:
        os.kill(p.pid, signal.SIGTERM)
    for _ in range(40):
        if p.poll() is not None:
            break
        time.sleep(0.5)
    else:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass
    try:
        if int(PID.read_text().strip()) == p.pid:
            PID.unlink()
    except (OSError, ValueError):
        pass


def _pct(pr: dict) -> int:
    fase = pr.get("phase")
    if fase == "text":
        return 8
    if fase == "load_dit":
        return 11
    if fase == "denoise":
        pasos = max(1, int(pr.get("steps") or PASOS))
        paso = int(pr.get("step") or 0)
        bloque = (int(pr.get("block") or 0) / max(1, int(pr.get("blocks") or 1))) if paso < pasos else 0
        return int(12 + 74 * min(1.0, (paso + bloque) / pasos))
    return {"decode_video": 88, "decode_audio": 94, "mux": 96, "done": 97}.get(fase, 10)


_FASE = {"text": "animando", "load_dit": "animando", "denoise": "animando", "decode_video": "decodificando",
         "decode_audio": "decodificando", "mux": "decodificando", "done": "decodificando"}

_ERRORES = (("guard: swap", "La computadora del profe se quedó sin memoria libre. Vuelve a pedirlo más tarde."),
            ("guard: only", "La computadora del profe se quedó sin espacio en disco. Vuelve a pedirlo más tarde."),
            ("cancelled", "Se canceló el video."))


def _amable(err: str) -> str:
    for clave, msg in _ERRORES:
        if clave in (err or ""):
            return msg
    return "H3 no pudo terminar el video (" + (err or "error desconocido")[:120] + ")."


def hacer(t: dict, guion_listo: dict, carpeta: Path) -> None:
    """Hace el video y deja t['video']. Actualiza t (fase, pct) para el lanzador. Lanza RuntimeError si falla."""
    if not disponible():
        raise RuntimeError(f"H3 UltraLite no está instalado en esta computadora ({H3_DIR.name}).")
    t.update(fase="cargando", pct=4)
    propio = prender()
    t["h3_propio"] = bool(propio)
    try:
        # si otro (fuera del lanzador) está usando H3, esperar a que termine
        t0 = time.time()
        while True:
            cod, r = _h3("POST", "/api/generate", {"prompt": guion_listo["prompt"], "width": ANCHO, "height": ALTO,
                                                    "seconds": SEGUNDOS, "steps": PASOS, "seed": random.randint(1, 99999),
                                                    "dit_mode": "stream"}, timeout=30)
            if cod == 202:
                jid = r["id"]
                break
            if cod == 409 and time.time() - t0 < 30 * 60 and not t.get("cancelar"):
                t.update(fase="cargando", pct=4)
                time.sleep(10)
                continue
            raise RuntimeError("H3 no aceptó el trabajo: " + str(r.get("error") or cod))
        t["h3_id"] = jid
        inicio, fallos = time.time(), 0
        while True:
            time.sleep(4)
            if t.get("cancelar"):
                _h3("POST", "/api/cancel", {}, timeout=10)
            try:
                cod, j = _h3("GET", f"/api/jobs/{jid}", timeout=20)
                _, st = _h3("GET", "/api/status", timeout=30)
                fallos = 0
            except (urllib.error.URLError, OSError):
                fallos += 1
                if fallos > 15:
                    raise RuntimeError("H3 dejó de responder")
                continue
            estado = j.get("status")
            if estado == "done":
                break
            if estado == "error":
                raise RuntimeError(_amable((j.get("report") or {}).get("error") or ""))
            if st.get("job") == jid:
                pr = st.get("progress") or {}
                t.update(fase=_FASE.get(pr.get("phase"), "animando"), pct=max(t.get("pct") or 0, _pct(pr)),
                         paso=pr.get("step"), pasos=pr.get("steps"))
            if time.time() - inicio > TOPE:
                _h3("POST", "/api/cancel", {}, timeout=10)
                raise RuntimeError("El video tardó demasiado.")
        rep = j.get("report") or {}
        salida = Path(rep.get("output") or "")
        if not salida.is_file():
            raise RuntimeError("H3 terminó pero no dejó el video")
        destino = carpeta / "video.mp4"
        shutil.copy2(salida, destino)   # el original se queda en h3-ultralite/outputs (no se borra nada allí)
        t["tiempos"] = {k: round(v, 1) for k, v in (rep.get("phases") or {}).items() if isinstance(v, (int, float))}
        t["video"] = str(destino)
    finally:
        apagar(propio)
