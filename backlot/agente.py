"""Starts the DeepSeek Harness web agent next to Backlot.

The agent runs from the repo root so it reads AGENTS.md. Its private link carries
an access token, so it stays in a 0600 log and only reaches the same-origin UI.
"""

from __future__ import annotations

import hashlib
import os
import io
import json
import re
import shlex
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
import uuid
import zipfile
from contextlib import suppress
from pathlib import Path
from typing import Optional
from urllib.parse import urlsplit

from backlot.state import PROJECTS_DIR, REPO_ROOT

APP_MAC = "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
CARPETA = PROJECTS_DIR / ".agente"
ENLACE = re.compile(r"^dsh web: (https?://\S+)$", re.M)
# The session log and telemetry upload are on by default.
PARCHE = """- id: session-log-deepseek
  config:
    enabled: false
- id: session-telemetry-otel
  disabled: true
"""


MARCA = "\n\n(Backlot) "
PROTOCOLO = """Reglas de esta producción:
- El proyecto ya existe: project_id "{proyecto}", en projects/{proyecto}. No lo renombres.
- Sigue AGENTS.md y usa {python}.
- En cada etapa que pide aprobación, escribe el checkpoint awaiting_human y termina tu turno. No esperes dentro de un comando.
- Mis respuestas llegan a este chat. Tras cada una, aplica el checkpoint y sigue hasta la próxima aprobación.
- Antes de usar servicios de pago, pon el costo en la propuesta.
- Escríbeme corto: 2 o 3 frases en español sencillo, sin tablas ni términos técnicos."""
ETAPAS = {"research": "Investigación", "proposal": "Propuesta", "idea": "Idea", "script": "Guion",
          "scene_plan": "Escenas", "assets": "Voz y música", "edit": "Edición", "compose": "Video",
          "publish": "Publicar"}
_galletas: dict[str, str] = {}
PROBADA = "0.2.1-rc.3"
# The project's own interpreter, as the agent must type it (the desktop package creates .venv on install).
PYTHON = ".venv\\Scripts\\python.exe" if os.name == "nt" else ".venv/bin/python"
# Permission requests the agent forwarded and still waits on: callId -> ids needed to answer.
_permisos: dict[str, dict] = {}
_escucha: Optional[threading.Thread] = None
_saldo: tuple[float, Optional[float]] = (0.0, None)


def _orden_dsh() -> Optional[list[str]]:
    """The command that runs dsh, or None.

    BACKLOT_DSH (set by the desktop package) is a whole command line, «node …/cli.js»: on Windows the npm shim is a
    .cmd file that subprocess cannot run directly, and this way the same form works on every system.
    """
    if os.environ.get("BACKLOT_AULA") == "1":
        # In the classroom the school runs the student's agent beside the board.
        return None
    propio = shlex.split(os.environ.get("BACKLOT_DSH", ""))
    if propio and all(os.path.exists(x) for x in propio[:2]):
        return propio
    for ruta in (os.environ.get("DSH_BIN"), shutil.which("dsh"), APP_MAC):
        if ruta and os.access(ruta, os.X_OK):
            return [ruta]
    return None


def buscar_dsh() -> Optional[str]:
    orden = _orden_dsh()
    return orden[0] if orden else None


def _proceso_vivo(pid: int) -> bool:
    if os.name == "nt":
        # os.kill(pid, 0) on Windows TERMINATES the process: ask the system instead.
        import ctypes

        nucleo = ctypes.windll.kernel32
        manija = nucleo.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not manija:
            return False
        codigo = ctypes.c_ulong()
        ok = nucleo.GetExitCodeProcess(manija, ctypes.byref(codigo))
        nucleo.CloseHandle(manija)
        return bool(ok) and codigo.value == 259  # STILL_ACTIVE
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def _detener(pid: int) -> None:
    """Stop the agent and the processes it started."""
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, timeout=20)
        else:
            import signal

            os.killpg(os.getpgid(pid), signal.SIGTERM)
    except (OSError, subprocess.SubprocessError):
        pass
    fin = time.time() + 8
    while time.time() < fin and _proceso_vivo(pid):
        time.sleep(0.2)


def _credencial() -> tuple[dict[str, str], str]:
    """The keys the person saved in «Claves y guía» for the agent, and their fingerprint (never the key itself)."""
    from backlot import claves

    extra = claves.entorno_agente()
    firma = hashlib.sha256(json.dumps(extra, sort_keys=True).encode()).hexdigest()[:16] if extra else ""
    return extra, firma


def _enlace() -> Optional[str]:
    try:
        hallados = ENLACE.findall((CARPETA / "web.log").read_text(encoding="utf-8", errors="ignore"))
    except OSError:
        return None
    return hallados[-1] if hallados else None


def _responde(enlace: str) -> bool:
    partes = urlsplit(enlace)
    try:
        with socket.create_connection((partes.hostname, partes.port), timeout=0.5):
            return True
    except OSError:
        return False


def _vivo() -> Optional[str]:
    try:
        pid = int((CARPETA / "pid").read_text())
    except (OSError, ValueError):
        return None
    if not _proceso_vivo(pid):
        return None
    enlace = _enlace()
    return enlace if enlace and _responde(enlace) else None


def _puerto_libre() -> int:
    """A stable port keeps the agent's browser state; 0 lets the OS choose if all are taken."""
    for puerto in range(4802, 4830):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", puerto)) != 0:
                return puerto
    return 0


class _SinRedireccion(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _galleta(enlace: str) -> str:
    """The session cookie the private link grants; one per running agent."""
    if enlace not in _galletas:
        try:
            cabeceras = urllib.request.build_opener(_SinRedireccion).open(enlace, timeout=5).headers
        except urllib.error.HTTPError as exc:
            cabeceras = exc.headers
        _galletas.clear()
        _galletas[enlace] = cabeceras.get("Set-Cookie", "").split(";")[0]
    return _galletas[enlace]


def _pedir(enlace: str, ruta: str, cuerpo: Optional[dict] = None) -> bytes:
    base = enlace.split("/?")[0]
    pedido = urllib.request.Request(
        base + ruta, data=json.dumps(cuerpo).encode() if cuerpo else None,
        headers={"Content-Type": "application/json", "Origin": base, "Cookie": _galleta(enlace)},
    )
    with urllib.request.urlopen(pedido, timeout=20) as respuesta:
        return respuesta.read()


def _rpc(enlace: str, metodo: str, args: dict) -> dict:
    """Call the agent's local API."""
    cuerpo = {"type": "client-request", "rpcId": str(uuid.uuid4()), "method": metodo, "payload": {"args": args}}
    resultado = json.loads(_pedir(enlace, f"/api/{metodo}", cuerpo)).get("result", {})
    if not resultado.get("ok"):
        raise RuntimeError(f"El agente rechazó {metodo}")
    return resultado.get("value", {})


def registrar_espacio(enlace: str) -> str:
    """Add this repo to the agent's workspaces and return its id; the call is idempotent.

    Without it the agent works in its default folder: no AGENTS.md and no write access here.
    """
    valor = _rpc(enlace, "workspace/create", {"request": {"path": str(REPO_ROOT)}})
    return valor["workspace"]["workspaceId"]


def _escuchar(enlace: str) -> None:
    """Hold the agent's permission requests until the viewer answers on the board."""
    from websockets.sync.client import connect

    base = enlace.split("/?")[0]
    with connect(base.replace("http", "ws", 1) + "/api/remote.mux", origin=base,
                 additional_headers={"Cookie": _galleta(enlace)}) as ws:
        ws.send(json.dumps({"type": "open", "streamId": str(uuid.uuid4()), "endpoint": "$events",
                            "payload": {"args": {}}}))
        cliente = None
        for crudo in ws:
            valor = json.loads(crudo).get("value") or {}
            if valor.get("type") == "ready":
                cliente = valor.get("clientId")
            elif valor.get("type") == "waterfall":
                pedido = valor.get("request") or {}
                if valor.get("event") == "approval/request" and pedido.get("callId"):
                    _permisos[pedido["callId"]] = {"cliente": cliente, "evento": valor["eventId"], "enlace": enlace}
                else:
                    # Not ours to answer: pass it on so other clients are not left waiting.
                    _rpc(enlace, "$events/result", {"clientId": cliente, "eventId": valor.get("eventId"),
                                                    "outcome": {"kind": "next"}})


def _asegurar_escucha(enlace: str) -> None:
    global _escucha
    if _escucha and _escucha.is_alive():
        return

    def correr() -> None:
        try:
            _escuchar(enlace)
        except Exception:  # noqa: BLE001 - a dropped link or missing websockets only disables bar answers
            pass

    _escucha = threading.Thread(target=correr, name="backlot-agente-permisos", daemon=True)
    _escucha.start()


def responder_permiso(proyecto: str, permitir: bool) -> None:
    """Answer the permission the project's agent is waiting on."""
    pendiente = conversacion(proyecto).get("permiso") or {}
    datos = _permisos.pop(pendiente.get("llamada"), None)
    if not datos:
        raise RuntimeError("Ese permiso ya no espera respuesta aquí")
    _rpc(datos["enlace"], "$events/result", {
        "clientId": datos["cliente"], "eventId": datos["evento"],
        "outcome": {"kind": "result", "value": "allowed-once" if permitir else "rejected"},
    })


def saldo(enlace: str) -> Optional[float]:
    """DeepSeek balance in USD, refreshed at most once a minute."""
    global _saldo
    if time.time() - _saldo[0] < 60:
        return _saldo[1]
    try:
        valor = _rpc(enlace, "account/getBalance", {"client": {"version": PROBADA, "locale": "es", "timezoneOffsetSeconds": -18000}})
        # With a key the provider rejects, or a provider without a balance API, the agent answers with no value at all.
        total = sum(float(c["balance"]) for c in (valor or {}).get("value") or [] if c.get("currency") == "USD") if valor else None
    except (OSError, RuntimeError, ValueError, KeyError, TypeError, AttributeError):
        total = None
    _saldo = (time.time(), total)
    return total


def version() -> Optional[str]:
    dsh = buscar_dsh()
    if not dsh:
        return None
    try:
        return subprocess.run([*(_orden_dsh() or [dsh]), "--version"], capture_output=True, text=True, timeout=30).stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


def _sesiones() -> dict:
    try:
        return json.loads((CARPETA / "sesiones.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _decir(enlace: str, sesion: str, texto: str) -> None:
    _rpc(enlace, "session/prompt", {"request": {
        "requestId": str(uuid.uuid4()), "sessionId": sesion, "mode": "queue",
        "content": [{"type": "text", "text": texto}], "clientTimeZone": "America/Lima",
    }})


def _sesion_de(enlace: str, proyecto: str) -> tuple[str, bool]:
    """The project's agent session, created on first use. True when it is new."""
    sesiones = _sesiones()
    if proyecto in sesiones:
        return sesiones[proyecto], False
    sesion = "session-" + str(uuid.uuid4())
    _rpc(enlace, "session/create", {"request": {"workspaceId": registrar_espacio(enlace), "sessionId": sesion}})
    (CARPETA / "sesiones.json").write_text(json.dumps({**sesiones, proyecto: sesion}), encoding="utf-8")
    inicial = saldo(enlace)
    if inicial is not None:
        (CARPETA / "saldos.json").write_text(json.dumps({**_saldos(), proyecto: inicial}), encoding="utf-8")
    return sesion, True


def _saldos() -> dict:
    try:
        return json.loads((CARPETA / "saldos.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def hablar(proyecto: str, texto: str, instrucciones: str = "") -> None:
    """Send the viewer's words to the project's agent. Text after MARCA is hidden in the board."""
    from backlot import servicios

    enlace = iniciar()
    sesion, nueva = _sesion_de(enlace, proyecto)
    extra = instrucciones
    if nueva:
        extra = (f"Retoma esta producción: lee projects/{proyecto}/project.json y sus checkpoints para saber "
                 f"en qué etapa está. {instrucciones}\n{PROTOCOLO.format(proyecto=proyecto, python=PYTHON)}")
    # The viewer may change provider settings at any time, so the rule rides on every message.
    extra = f"{extra}\n{servicios.reglas()}".strip()
    _decir(enlace, sesion, texto + MARCA + extra)


def enviar_pedido(pedido: str, titulo: str) -> str:
    """Create the project so its board exists at once, then hand the request to the agent."""
    from lib.checkpoint import init_project

    enlace = iniciar()
    proyecto = "video-" + time.strftime("%Y%m%d-%H%M%S")
    init_project(proyecto, title=titulo, pipeline_type="animated-explainer")
    sesion, _ = _sesion_de(enlace, proyecto)
    from backlot import servicios

    _decir(enlace, sesion, pedido + MARCA + PROTOCOLO.format(proyecto=proyecto, python=PYTHON) + "\n" + servicios.reglas())
    return proyecto


def conectado(proyecto: str) -> bool:
    return proyecto in _sesiones()


def avisar_respuesta(proyecto: str, etapa: str, decision: str, nota: str) -> bool:
    """Pass an answer given on the board to the agent. False if there is no agent to tell."""
    if not buscar_dsh():
        return False
    nombre = ETAPAS.get(etapa, etapa)
    if decision == "aprobar":
        dicho, hacer = f"Apruebo {nombre}.", "Aplica la aprobación con write_checkpoint y sigue hasta la próxima aprobación."
    elif decision == "cambios":
        dicho, hacer = f"Pido cambios en {nombre}: {nota}", "Aplica los cambios, deja la etapa otra vez en awaiting_human y termina tu turno."
    else:
        dicho, hacer = "Detén esta producción.", "No avances ninguna etapa más."
    hablar(proyecto, dicho, f"Etapa: {etapa}. {hacer}")
    return True


def cancelar(proyecto: str) -> None:
    sesion, enlace = _sesiones().get(proyecto), _vivo()
    if sesion and enlace:
        _rpc(enlace, "session/cancel", {"request": {"sessionId": sesion}})


def _texto(contenido: list) -> str:
    return "\n".join(b.get("text", "") for b in contenido if b.get("type") == "text").strip()


def _accion(nombre: str, argumentos: str) -> str:
    """One tool call in words a viewer can follow."""
    try:
        a = json.loads(argumentos or "{}")
    except ValueError:
        a = {}
    if not isinstance(a, dict):
        a = {}
    archivo = Path(str(a.get("file_path") or a.get("path") or "")).name
    if nombre == "bash":
        orden = " ".join(str(a.get("command") or "").split())
        # The leading "cd <carpeta> &&" says nothing about what the step does.
        if orden.startswith("cd ") and " && " in orden:
            orden = orden.split(" && ", 1)[1]
        # A heredoc is a file being written; its body is noise in a status line.
        if "<<" in orden:
            cabeza = orden.split("<<", 1)[0].strip()
            destino = re.search(r">\s*(\S+)\s*$", cabeza)
            if destino:
                return f"Escribe {Path(destino.group(1)).name}"
            orden = cabeza
        return f"Ejecuta: {orden[:110]}" if orden else "Ejecuta una orden"
    if nombre == "read_image":
        return f"Mira la imagen {archivo}".strip()
    if nombre == "read":
        return f"Lee {archivo}".strip()
    if nombre in ("write", "edit", "multi_edit", "apply_patch"):
        return f"Escribe {archivo}".strip()
    if nombre in ("grep", "glob", "search"):
        return f"Busca {str(a.get('pattern') or a.get('query') or '')[:60]}".strip()
    return f"Usa {nombre}" if nombre else "Trabaja"


def conversacion(proyecto: str) -> dict:
    """What the board shows of the agent: recent messages, whether it is working, pending permission."""
    base = {"disponible": buscar_dsh() is not None, "conectado": False, "trabajando": False,
            "mensajes": [], "permiso": None, "tokens": 0, "saldo": None, "costo": None}
    sesion, enlace = _sesiones().get(proyecto), _vivo()
    if not sesion or not enlace:
        return base
    _asegurar_escucha(enlace)
    with zipfile.ZipFile(io.BytesIO(_pedir(enlace, f"/api/session.export?sessionId={sesion}"))) as z:
        lineas = z.read(z.namelist()[0]).decode("utf-8", errors="ignore").splitlines()
    mensajes, pedidos, decididos, llamadas = [], {}, set(), {}
    abiertos = pendiente = None
    tokens = 0
    desde = ultimo = None
    pasos, acciones = 0, []
    for linea in lineas:
        try:
            r = json.loads(linea)
        except ValueError:
            continue
        tipo, datos = r.get("type"), r.get("data") or {}
        ultimo = r.get("time") or ultimo
        if tipo == "user/message":
            texto = _texto(datos.get("content") or []).split(MARCA)[0].strip()
            # The harness also logs its own context notes as user messages.
            if texto and (datos.get("source") or {}).get("kind") == "user":
                mensajes.append({"rol": "tu", "texto": texto[:4000], "t": r.get("time")})
                # A message sent mid-turn joins the open turn: the clock restarts with it.
                desde, pasos, acciones = r.get("time"), 0, []
        elif tipo == "assistant/message":
            uso = datos.get("usage") or {}
            tokens += uso.get("totalTokens") or 0
            texto = _texto((datos.get("message") or {}).get("content") or [])
            if texto:
                # Within a turn only the latest words matter; earlier ones are working notes.
                pendiente = {"rol": "agente", "texto": texto[:4000], "t": r.get("time")}
        elif tipo == "turn/start":
            abiertos, pendiente = datos.get("turn"), None
            desde, pasos, acciones = desde or r.get("time"), 0, []
        elif tipo == "step/start":
            pasos += 1
        elif tipo == "tool/result":
            hecha = ((datos.get("message") or {}).get("source") or {}).get("callId")
            for a in acciones:
                if a["id"] == hecha:
                    a["lista"] = True
        elif tipo == "turn/end":
            abiertos = None
            if pendiente:
                mensajes.append(pendiente)
            pendiente = None
        elif tipo == "tool/call":
            llamadas[datos.get("callId")] = datos.get("arguments") or ""
            acciones.append({"id": datos.get("callId"), "texto": _accion(datos.get("name") or "", datos.get("arguments") or ""),
                             "t": r.get("time"), "lista": False})
        elif tipo == "approval/asked":
            pedidos[datos.get("id")] = {"herramienta": datos.get("toolName"), "llamada": datos.get("callId"),
                                        "motivo": (datos.get("reason") or "").split(": ", 1)[-1][:400]}
        elif tipo == "approval/decided":
            decididos.add(datos.get("id"))
    sin_decidir = [v for k, v in pedidos.items() if k not in decididos]
    permiso = sin_decidir[-1] if sin_decidir and abiertos is not None else None
    if permiso:
        try:
            orden = json.loads(llamadas.get(permiso["llamada"]) or "{}").get("command") or ""
        except ValueError:
            orden = ""
        permiso = {**permiso, "orden": orden[:600], "respondible": permiso["llamada"] in _permisos}
    actual, inicial = saldo(enlace), _saldos().get(proyecto)
    actividad = None
    if abiertos is not None:
        actividad = {"desde": desde, "ultimo": ultimo, "ahora": int(time.time() * 1000), "pasos": pasos,
                     "acciones": [{"texto": a["texto"], "lista": a["lista"]} for a in acciones[-5:]]}
    return {**base, "conectado": True, "trabajando": abiertos is not None, "mensajes": mensajes[-14:],
            "actividad": actividad,
            "permiso": permiso, "tokens": tokens, "saldo": actual,
            "costo": round(inicial - actual, 4) if actual is not None and inicial is not None else None}


def estado() -> dict:
    v = version()
    return {"disponible": v is not None, "activo": _vivo() is not None, "version": v, "probada": v == PROBADA}


def iniciar(espera: float = 150) -> str:
    """Return the agent's private link, starting it if needed. A cold start took 40 s on a busy laptop (27-11-2026),
    so the wait leaves room for slower computers."""
    extra, firma = _credencial()
    enlace = _vivo()
    if enlace:
        try:
            anterior = (CARPETA / "firma").read_text(encoding="utf-8")
        except OSError:
            anterior = firma  # started before fingerprints existed: leave it running
        if anterior == firma:
            registrar_espacio(enlace)
            _asegurar_escucha(enlace)
            return enlace
        # The person changed the key: the agent only reads it when it starts.
        with suppress(OSError, ValueError):
            _detener(int((CARPETA / "pid").read_text()))
        _galletas.clear()
    dsh = buscar_dsh()
    if not dsh:
        raise FileNotFoundError("DeepSeek Harness no está instalado")
    CARPETA.mkdir(parents=True, exist_ok=True)
    os.chmod(CARPETA, 0o700)
    parche = CARPETA / "parche.yml"
    parche.write_text(PARCHE, encoding="utf-8")
    log = CARPETA / "web.log"
    fd = os.open(log, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    aparte: dict = {"start_new_session": True}
    if os.name == "nt":
        aparte = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW}
    proc = subprocess.Popen(
        [*(_orden_dsh() or [dsh]), "--profile", "web", "--patch", str(parche), "--no-open", "--port", str(_puerto_libre()),
         "--host", "127.0.0.1"],
        cwd=REPO_ROOT, stdin=subprocess.DEVNULL, stdout=fd, stderr=fd,
        env={**os.environ, "DSH_TELEMETRY_DISABLED": "1", "DSH_TELEMETRY_MODE": "DISABLED", **extra}, **aparte,
    )
    os.close(fd)
    (CARPETA / "pid").write_text(str(proc.pid), encoding="utf-8")
    (CARPETA / "firma").write_text(firma, encoding="utf-8")
    fin = time.time() + espera
    while time.time() < fin:
        if proc.poll() is not None:
            raise RuntimeError("El agente se cerró al arrancar")
        enlace = _enlace()
        if enlace and _responde(enlace):
            registrar_espacio(enlace)
            _asegurar_escucha(enlace)
            return enlace
        time.sleep(0.3)
    proc.terminate()
    raise TimeoutError("El agente tardó demasiado en arrancar")
