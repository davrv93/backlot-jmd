#!/usr/bin/env python3
"""Trabajador de la cola de videos de canciones (jmd-learn.online/estudio/).

Pide trabajos al servidor por HTTPS (modelo «pull»: esta computadora no abre ningún puerto),
los hace con el Estudio JMD local (http://127.0.0.1:4790) y sube el mp4. Uno a la vez.
Los alumnos solo mandan datos (canción, letra, título, descripción): aquí se pasan tal cual
a la API fija del lanzador; nunca se ejecuta nada que venga del servidor.

Configuración: ~/.config/estudio-jmd/cola.env (permisos 600)
    COLA_URL=https://jmd-learn.online/estudio
    COLA_TOKEN=<token del trabajador>
    LANZADOR=http://127.0.0.1:4790        (opcional)

Uso:
    python cola_mac.py            # queda escuchando la cola
    python cola_mac.py --una      # hace un trabajo (si hay) y termina
    python cola_mac.py --estado   # revisa configuración, servidor y lanzador
    python cola_mac.py --parar    # detiene el que corre en segundo plano (~/.config/estudio-jmd/cola_mac.pid)
Solo biblioteca estándar: sirve igual en Windows, Mac y Linux.
"""
import argparse
import json
import re
import os
import shutil
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote

VERSION = "1"
AQUI = Path(__file__).resolve().parent
PROYECTOS = AQUI / "proyectos"
CONF = Path.home() / ".config" / "estudio-jmd" / "cola.env"
PLANTILLAS = {"mimicas", "karaoke", "animado"}
ESTILOS = {"foto", "ilustracion", "acuarela", "caricatura", "paisaje"}
MOTORES = {"klein", "dreamlite"}
MAX_RENDER = 40 * 60      # s: si el lanzador tarda más, se da por perdido
PAUSA_SIN_TRABAJO = 5
LATIDO = 20


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def leer_conf() -> dict:
    c = {}
    if CONF.exists():
        for linea in CONF.read_text(encoding="utf-8").splitlines():
            linea = linea.strip()
            if linea and not linea.startswith("#") and "=" in linea:
                k, v = linea.split("=", 1)
                c[k.strip()] = v.strip().strip('"').strip("'")
    for k in ("COLA_URL", "COLA_TOKEN", "LANZADOR"):
        if os.environ.get(k):
            c[k] = os.environ[k]
    c.setdefault("COLA_URL", "https://jmd-learn.online/estudio")
    c.setdefault("LANZADOR", "http://127.0.0.1:4790")
    c["COLA_URL"] = c["COLA_URL"].rstrip("/")
    c["LANZADOR"] = c["LANZADOR"].rstrip("/")
    return c


class Cliente:
    def __init__(self, conf: dict):
        self.url = conf["COLA_URL"]
        self.token = conf.get("COLA_TOKEN", "")
        self.lanzador = conf["LANZADOR"]

    # --- servidor ---
    def _srv(self, metodo, ruta, cuerpo=None, tipo="application/json", largo=None, timeout=30):
        h = {"Authorization": f"Bearer {self.token}", "User-Agent": f"estudio-cola-mac/{VERSION}"}
        if cuerpo is not None:
            h["Content-Type"] = tipo
            if isinstance(cuerpo, (dict, list)):
                cuerpo = json.dumps(cuerpo).encode()
            if largo is not None:
                h["Content-Length"] = str(largo)
        req = urllib.request.Request(f"{self.url}/{ruta}", data=cuerpo, method=metodo, headers=h)
        return urllib.request.urlopen(req, timeout=timeout)

    def srv_json(self, metodo, ruta, cuerpo=None, timeout=30):
        with self._srv(metodo, ruta, cuerpo if cuerpo is not None else ({} if metodo == "POST" else None), timeout=timeout) as r:
            if r.status == 204:
                return None
            return json.loads(r.read() or b"{}")

    def latido(self, lanzador_ok, ocupado=False):
        return self.srv_json("POST", "trabajador/latido", {"lanzador": lanzador_ok, "ocupado": ocupado, "version": VERSION})

    def progreso(self, tid, fase, pct):
        try:
            r = self.srv_json("POST", f"trabajador/progreso/{tid}", {"fase": fase, "pct": int(pct or 0)}, timeout=15)
            return (r or {}).get("seguir", True)
        except urllib.error.HTTPError as e:
            if e.code == 409:   # el alumno canceló o el trabajo volvió a la cola
                return False
            return True
        except Exception:  # noqa: BLE001  la red falla: seguimos con el render
            return True

    def error(self, tid, msg):
        for intento in range(4):
            try:
                self.srv_json("POST", f"trabajador/error/{tid}", {"error": str(msg)[:300]}, timeout=15)
                return
            except urllib.error.HTTPError:
                return
            except Exception:  # noqa: BLE001
                time.sleep(2 ** intento)

    # --- lanzador local (sin cabecera Origin: el lanzador la acepta) ---
    def _lan(self, metodo, ruta, cuerpo=None, cabeceras=None, timeout=30):
        req = urllib.request.Request(f"{self.lanzador}{ruta}", data=cuerpo, method=metodo, headers=cabeceras or {})
        return urllib.request.urlopen(req, timeout=timeout)

    def lanzador_ok(self) -> bool:
        try:
            with self._lan("GET", "/api/estado", timeout=4) as r:
                return bool(json.loads(r.read()).get("plantillas"))
        except Exception:  # noqa: BLE001
            return False


class Rechazo(Exception):
    """El lanzador rechazó la descripción (tema no apto)."""


def a_disco(respuesta, destino: Path, tope: int):
    n = 0
    with open(destino, "wb") as fh:
        while True:
            b = respuesta.read(1 << 20)
            if not b:
                break
            n += len(b)
            if n > tope:
                raise ValueError("archivo demasiado grande")
            fh.write(b)
    return n


def carpeta_proyecto(video: str, plantilla: str):
    """Carpeta proyectos/<plantilla>-<id> que creó el lanzador para este video (o None)."""
    try:
        p = Path(video).resolve()
        raiz = PROYECTOS.resolve()
        for padre in p.parents:
            if padre.parent == raiz and padre.name.startswith(f"{plantilla}-"):
                return padre
    except Exception:  # noqa: BLE001
        pass
    return None


def borrar_seguro(ruta, es_carpeta=False):
    """Borra solo dentro de lanzador/proyectos."""
    if not ruta:
        return
    try:
        p = Path(ruta).resolve()
        if PROYECTOS.resolve() not in p.parents:
            return
        if es_carpeta:
            shutil.rmtree(p, ignore_errors=True)
        else:
            p.unlink(missing_ok=True)
    except Exception:  # noqa: BLE001
        pass


def con_tiempos(letra: str) -> bool:
    filas = [l for l in letra.splitlines() if l.strip() and not l.lstrip().startswith("#")]
    return bool(filas) and sum(1 for l in filas if re.match(r"^\s*\d+:\d{1,2}", l)) >= len(filas) * 0.6


def letra_auto(c: Cliente, tid: str, cancion_local: str, plantilla: str, pegada: str) -> str:
    """Pide al lanzador la letra con tiempos (whisper + IA). Si el alumno pegó la letra, solo le pone tiempos."""
    c.progreso(tid, "letra", 3)
    cuerpo = json.dumps({"cancion": cancion_local, "plantilla": plantilla, "letra": pegada}).encode()
    with c._lan("POST", "/api/letra/auto", cuerpo, {"Content-Type": "application/json"}, timeout=30) as r:
        j = json.loads(r.read())
    if not j.get("id"):
        raise RuntimeError(j.get("error") or "el estudio no pudo detectar la letra")
    t0 = time.time()
    while time.time() - t0 < 900:
        time.sleep(2)
        with c._lan("GET", f"/api/letra/{quote(j['id'])}", timeout=10) as r:
            e = json.loads(r.read())
        if e.get("fase") == "listo" and e.get("letra"):
            log(f"trabajo {tid}: letra detectada sola ({e.get('versos')} frases, {e.get('modo')})")
            return e["letra"]
        if e.get("fase") == "error":
            raise RuntimeError(e.get("error") or "no se pudo detectar la letra")
        c.progreso(tid, "letra", min(9, 3 + int(e.get("pct") or 0) // 15))
    raise RuntimeError("detectar la letra tardó demasiado")


def pedir_cancion(c: Cliente, t: dict, tid: str, tmp: Path, plantilla: str):
    """Mímicas y karaoke: baja la canción, la pasa al lanzador y empieza el video. Devuelve (id, canción local)."""
    # 1) la canción del alumno
    ext = Path(str(t.get("audio_nombre") or "cancion.mp3")).suffix.lower()
    if ext not in (".mp3", ".wav", ".m4a"):
        ext = ".mp3"
    audio = tmp / f"cancion{ext}"
    with c._srv("GET", f"trabajador/audio/{tid}", timeout=60) as r:
        n = a_disco(r, audio, 30 * 1024 * 1024)
    c.progreso(tid, "preparando", 2)
    # 2) al lanzador
    with open(audio, "rb") as fh:
        with c._lan("POST", "/api/mimicas/cancion", fh, {"X-Nombre": quote(audio.name), "Content-Length": str(n),
                                                          "Content-Type": "application/octet-stream"}, timeout=120) as r:
            j = json.loads(r.read())
    if not j.get("cancion"):
        raise RuntimeError(j.get("error") or "el estudio no aceptó la canción")
    cancion_local = t["_cancion_local"] = j["cancion"]
    letra = str(t.get("letra") or "")[:6000]
    if not con_tiempos(letra):   # sin tiempos (o vacía): el lanzador escucha la canción y los pone
        letra = letra_auto(c, tid, cancion_local, plantilla, letra)
    datos = {"plantilla": plantilla, "cancion": cancion_local, "letra": letra,
             "titulo": str(t.get("titulo") or "Mi canción")[:80], "descripcion": str(t.get("descripcion") or "")[:600],
             "estilo": t.get("estilo") if t.get("estilo") in ESTILOS else "foto",
             "motor": t.get("motor") if t.get("motor") in MOTORES else "klein"}
    for k in ("desde", "hasta"):
        if isinstance(t.get(k), (int, float)):
            datos[k] = float(t[k])
    with c._lan("POST", "/api/mimicas/generar", json.dumps(datos).encode(), {"Content-Type": "application/json"}, timeout=60) as r:
        j = json.loads(r.read())
    if not j.get("id"):
        raise RuntimeError(j.get("error") or "el estudio no empezó el video")
    lid = j["id"]
    return lid, cancion_local


def hacer(c: Cliente, t: dict, conservar=False):
    tid = t["id"]
    plantilla = t.get("plantilla") if t.get("plantilla") in PLANTILLAS else "mimicas"
    if plantilla == "animado":
        log(f"trabajo {tid}: animado (H3) «{str(t.get('titulo'))[:40]}»")
    else:
        log(f"trabajo {tid}: {plantilla} · {t.get('estilo') or 'foto'} · {t.get('motor') or 'klein'} «{str(t.get('titulo'))[:40]}»")
    tmp = Path(tempfile.mkdtemp(prefix="cola-estudio-"))
    cancion_local = video_local = None
    fin = threading.Event()

    def latir():   # que el servidor nos vea en línea aunque la subida o el render tarden
        while not fin.wait(LATIDO):
            try:
                c.latido(True, ocupado=True)
            except Exception:  # noqa: BLE001
                pass

    threading.Thread(target=latir, daemon=True).start()
    try:
        if plantilla == "animado":   # sin canción: solo la descripción va al lanzador
            c.progreso(tid, "guion", 1)
            datos = {"descripcion": str(t.get("descripcion") or "")[:600], "titulo": str(t.get("titulo") or "")[:80]}
            with c._lan("POST", "/api/animado/generar", json.dumps(datos).encode(), {"Content-Type": "application/json"}, timeout=60) as r:
                j = json.loads(r.read())
            if not j.get("id"):
                raise RuntimeError(j.get("error") or "el estudio no empezó el video")
            lid = j["id"]
        else:
            lid, cancion_local = pedir_cancion(c, t, tid, tmp, plantilla)
        # 3) esperar al lanzador y contar el avance
        inicio, ultimo, enviado, fallos = time.time(), 0.0, None, 0
        while True:
            time.sleep(2)
            try:
                with c._lan("GET", f"/api/mimicas/trabajo/{lid}", timeout=10) as r:
                    e = json.loads(r.read())
                fallos = 0
            except Exception:  # noqa: BLE001
                fallos += 1
                if fallos > 30:
                    raise RuntimeError("el estudio dejó de responder")
                continue
            fase, pct = e.get("fase") or "preparando", int(e.get("pct") or 0)
            if fase == "error":
                if e.get("rechazo"):
                    raise Rechazo(e.get("error") or "Ese tema no se puede animar aquí.")
                raise RuntimeError(e.get("error") or "el estudio no pudo hacer el video")
            if fase == "listo" and e.get("video"):
                video_local = e["video"]
                break
            if (fase, pct) != enviado or time.time() - ultimo > 15:
                if not c.progreso(tid, fase, min(pct, 97)):
                    log(f"trabajo {tid}: cancelado en el servidor; no se sube")
                    if plantilla == "animado":
                        try:
                            c._lan("POST", f"/api/animado/cancelar/{quote(lid)}", b"", timeout=10).close()
                        except Exception:  # noqa: BLE001
                            pass
                    return
                enviado, ultimo = (fase, pct), time.time()
            if time.time() - inicio > MAX_RENDER:
                raise RuntimeError("el video tardó demasiado")
        # 4) subir el mp4
        c.progreso(tid, "subiendo", 98)
        mp4 = tmp / "video.mp4"
        with c._lan("GET", f"/video/{quote(lid)}.mp4", timeout=60) as r:
            tam = a_disco(r, mp4, 200 * 1024 * 1024)
        for intento in range(4):
            try:
                with open(mp4, "rb") as fh:
                    with c._srv("POST", f"trabajador/video/{tid}", fh, "video/mp4", largo=tam, timeout=600) as r:
                        r.read()
                break
            except urllib.error.HTTPError as e:
                if e.code in (409, 413, 422):
                    raise RuntimeError(f"el servidor rechazó el video ({e.code})")
                if intento == 3:
                    raise
            except (urllib.error.URLError, OSError):
                if intento == 3:
                    raise
            time.sleep(5 * (intento + 1))
        log(f"trabajo {tid}: listo ({tam / 1048576:.1f} MB en {time.time() - inicio:.0f} s)")
    except Rechazo as e:   # tema no apto: el mensaje amable va tal cual al alumno
        log(f"trabajo {tid}: rechazado por el filtro de temas")
        c.error(tid, str(e))
    except Exception as e:  # noqa: BLE001
        log(f"trabajo {tid}: error: {e}")
        c.error(tid, f"No se pudo hacer el video: {e}")
    finally:
        fin.set()
        shutil.rmtree(tmp, ignore_errors=True)
        if not conservar:
            borrar_seguro(cancion_local or t.get("_cancion_local"))
            if video_local:
                borrar_seguro(carpeta_proyecto(video_local, plantilla), es_carpeta=True)
            podar_fondos()


def podar_fondos(tope_mb=400, deja_mb=300):
    """El caché de fondos del estudio (proyectos/fondos) crece con cada video: borra los más viejos."""
    d = PROYECTOS / "fondos"
    try:
        archivos = sorted((f for f in d.iterdir() if f.is_file()), key=lambda f: f.stat().st_mtime)
        total = sum(f.stat().st_size for f in archivos)
        if total < tope_mb * 1048576:
            return
        for f in archivos:
            if total <= deja_mb * 1048576:
                break
            total -= f.stat().st_size
            f.unlink(missing_ok=True)
    except Exception:  # noqa: BLE001
        pass


PID = CONF.parent / "cola_mac.pid"


def parar() -> int:
    try:
        pid = int(PID.read_text().strip())
    except Exception:  # noqa: BLE001
        print("no está corriendo (no hay cola_mac.pid)")
        return 1
    try:
        import signal
        os.kill(pid, signal.SIGTERM)
        print(f"detenido (pid {pid})")
    except ProcessLookupError:
        print("no estaba corriendo")
    PID.unlink(missing_ok=True)
    return 0


def un_paso(c: Cliente, conservar=False) -> bool:
    """Un latido + pedir trabajo. True si hizo uno."""
    ok = c.lanzador_ok()
    if not ok:
        c.latido(False)
        return False
    t = c.srv_json("POST", "trabajador/tomar", {"lanzador": True, "version": VERSION})
    if not t:
        return False
    hacer(c, t, conservar)
    return True


def bucle(c: Cliente, conservar=False):
    log(f"cola: {c.url} · lanzador {c.lanzador} · Ctrl+C para salir")
    espera, aviso_lanzador = 0, 0.0
    while True:
        try:
            hizo = un_paso(c, conservar)
            espera = 0
            if not hizo:
                if not c.lanzador_ok() and time.time() - aviso_lanzador > 600:
                    log("el Estudio JMD (lanzador) no responde; espero a que lo abras")
                    aviso_lanzador = time.time()
                time.sleep(PAUSA_SIN_TRABAJO if c.lanzador_ok() else LATIDO)
        except KeyboardInterrupt:
            raise
        except urllib.error.HTTPError as e:
            espera = min(300, max(5, espera * 2))
            log(f"servidor respondió {e.code}; reintento en {espera} s" + (" (¿token?)" if e.code == 401 else ""))
            time.sleep(espera)
        except Exception as e:  # noqa: BLE001
            espera = min(300, max(5, espera * 2))
            log(f"sin conexión ({type(e).__name__}); reintento en {espera} s")
            time.sleep(espera)


def estado(c: Cliente, conf: dict) -> int:
    print(f"configuración: {CONF} ({'existe' if CONF.exists() else 'NO existe'})")
    if CONF.exists() and os.name != "nt":
        modo = CONF.stat().st_mode & 0o777
        print(f"  permisos: {oct(modo)}" + ("" if modo == 0o600 else "  ← deberían ser 600 (chmod 600)"))
    print(f"token presente: {'sí' if conf.get('COLA_TOKEN') else 'no'}")
    print(f"servidor: {c.url}")
    try:
        e = c.srv_json("GET", "trabajador/estado", timeout=15)
        print(f"  responde: sí · trabajos por estado: {e.get('estados')} · libre en el servidor: {e.get('libre_gb')} GB")
    except urllib.error.HTTPError as e:
        print(f"  responde: {e.code}" + (" (token inválido)" if e.code == 401 else ""))
    except Exception as e:  # noqa: BLE001
        print(f"  responde: no ({type(e).__name__})")
    print(f"lanzador: {c.lanzador} → {'encendido' if c.lanzador_ok() else 'apagado'}")
    return 0


def main():
    ap = argparse.ArgumentParser(description="Trabajador de la cola de videos de canciones (jmd-learn.online/estudio/)")
    ap.add_argument("--una", action="store_true", help="hace un trabajo (si hay) y termina")
    ap.add_argument("--estado", action="store_true", help="revisa configuración, servidor y lanzador")
    ap.add_argument("--conservar", action="store_true", help="no borra los proyectos del lanzador al terminar")
    ap.add_argument("--parar", action="store_true", help="detiene el trabajador que corre en segundo plano")
    a = ap.parse_args()
    if a.parar:
        return parar()
    conf = leer_conf()
    c = Cliente(conf)
    if a.estado:
        return estado(c, conf)
    if not conf.get("COLA_TOKEN"):
        print(f"Falta COLA_TOKEN en {CONF}", file=sys.stderr)
        return 2
    if a.una:
        if not c.lanzador_ok():
            print("El Estudio JMD (lanzador) no está abierto.", file=sys.stderr)
            return 3
        hizo = un_paso(c, a.conservar)
        print("hecho" if hizo else "no hay trabajos en la cola")
        return 0 if hizo else 4
    import signal
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))
    PID.write_text(str(os.getpid()))
    try:
        bucle(c, a.conservar)
    except KeyboardInterrupt:
        log("fin")
    finally:
        if PID.exists() and PID.read_text().strip() == str(os.getpid()):
            PID.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
