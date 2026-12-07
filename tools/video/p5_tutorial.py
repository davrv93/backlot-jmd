"""p5 + GSAP tutorial videos on HyperFrames (pipeline: tutorial-p5-gsap).

The agent writes two things per video: ``tutorial.json`` (titles, steps,
captions, durations, which sketch each scene draws) and ``assets/js/bocetos.js``
(one p5 drawing function per scene). This tool owns everything around them:

- ``scaffold``  copies the "tutorial JMD" template (vendored GSAP + p5, fonts,
  logo, runtime) into a HyperFrames workspace and builds it.
- ``build``     validates ``tutorial.json`` and writes a static ``index.html``
  whose clips carry fixed ``data-start``/``data-duration`` values.
- ``preflight`` static determinism/offline checks plus ``hyperframes check``,
  reported in plain Spanish. ``render`` refuses to run when it fails.
- ``render``    preflight, then ``hyperframes_compose`` ``render_existing``,
  retried once when the failure is not a deterministic check failure.
- ``verify``    pulls frames from the MP4, proves the p5 canvas draws and
  moves, and snapshots the same instants in two different seek orders to
  prove frames are a pure function of time (identical SHA-256).

Nothing here calls a paid API. User-facing strings are Spanish (Peru).
"""

from __future__ import annotations

import hashlib
import html
import json
import logging
import re
import shutil
import subprocess
import time
import zlib
from pathlib import Path
from typing import Any, Optional

from tools.base_tool import (
    BaseTool,
    Determinism,
    ExecutionMode,
    ResourceProfile,
    ResumeSupport,
    RetryPolicy,
    ToolResult,
    ToolRuntime,
    ToolStability,
    ToolTier,
)

log = logging.getLogger("p5_tutorial")

TEMPLATE_DIR = Path(__file__).resolve().parent / "templates" / "tutorial-jmd"

FORMATOS: dict[str, dict[str, Any]] = {
    "horizontal": {
        "ancho": 1920,
        "alto": 1080,
        "panel": {"x": 900, "y": 180, "w": 910, "h": 660},
        "portada": {"x": 1060, "y": 150, "w": 760, "h": 800},
        "cierre": {"x": 1040, "y": 140, "w": 780, "h": 800},
    },
    "vertical": {
        "ancho": 1080,
        "alto": 1920,
        "panel": {"x": 60, "y": 660, "w": 960, "h": 860},
        "portada": {"x": 90, "y": 960, "w": 900, "h": 780},
        "cierre": {"x": 90, "y": 980, "w": 900, "h": 760},
    },
}

PALETA = {
    "fondo": "#fff7ee",
    "panel": "#ffffff",
    "tinta": "#1f1a16",
    "tinta_suave": "#5b4f45",
    "acento": "#ea5a0c",
    "acento_oscuro": "#c2410c",
    "marino": "#141a46",
    "azul": "#3d6bff",
    "oro": "#d9a441",
    "verde": "#1f9d6b",
    "linea": "#ecd3bb",
}

# Minimum durations (seconds) — shorter scenes read as glitches.
MIN_DUR = {"portada": 2.0, "paso": 2.5, "cierre": 2.0}
MAX_PASOS = 8
MAX_TOTAL = 600.0

# Soft text limits per format (characters, tags stripped).
LIMITES = {
    "portada.titulo": 40,
    "paso.titulo": 26,
    "paso.texto": 150,
    "paso.etiqueta": 14,
    "subtitulo": 90,
    "cierre.titulo": 40,
    "cierre.texto": 120,
}

REQUIRED_FILES = [
    "assets/lib/gsap.min.js",
    "assets/lib/p5.min.js",
    "assets/js/tutorial-runtime.js",
    "assets/js/bocetos.js",
    "assets/css/tutorial.css",
    "assets/fonts/ArchivoBlack-400.woff2",
    "assets/fonts/Inter-400.woff2",
    "assets/fonts/Inter-700.woff2",
    "assets/img/logo-jmd.svg",
]

# (regex, code, Spanish message, Spanish fix) — scanned in authored JS with
# comments stripped. Vendored libraries under assets/lib/ are never scanned.
_JS_BANS: list[tuple[str, str, str, str]] = [
    (r"\bMath\.random\s*\(", "azar_sin_semilla",
     "usa Math.random(): cada render daría otro dibujo.",
     "Usa p.random() (el runtime lo siembra en cada cuadro) o c.u.rng(semilla)."),
    (r"\bDate\.now\s*\(|\bnew\s+Date\s*\(", "reloj_del_sistema",
     "lee la hora del sistema (Date).",
     "Usa el tiempo t que recibe el boceto."),
    (r"\bperformance\.now\s*\(", "reloj_del_sistema",
     "lee performance.now().",
     "Usa el tiempo t que recibe el boceto."),
    (r"\bmillis\s*\(", "reloj_de_p5",
     "usa millis() de p5: depende del reloj real, no del cuadro.",
     "Usa el tiempo t que recibe el boceto."),
    (r"\bframeCount\b|\bdeltaTime\b", "reloj_de_p5",
     "usa frameCount/deltaTime: cambian según el orden de render.",
     "Calcula todo con t (segundos locales de la escena)."),
    (r"\brequestAnimationFrame\s*\(|\bsetTimeout\s*\(|\bsetInterval\s*\(", "bucle_propio",
     "tiene un bucle o temporizador propio (requestAnimationFrame/setTimeout/setInterval).",
     "Borra el bucle: el timeline de GSAP es el único reloj."),
    (r"\.loop\s*\(\s*\)", "bucle_propio",
     "llama a p.loop(): p5 debe quedarse en noLoop().",
     "Borra p.loop(); el runtime redibuja en cada búsqueda del timeline."),
    (r"\bfetch\s*\(|\bXMLHttpRequest\b|\bload(JSON|Strings|Table|XML|Image|Font|Sound)\s*\(", "red_en_render",
     "carga recursos en tiempo de render (fetch/loadImage/loadJSON…).",
     "Dibuja con código o deja el recurso en assets/ y cárgalo antes, fuera del boceto."),
    (r"\.play\s*\(\s*\)", "reproduccion_manual",
     "llama a .play(): el render no reproduce, busca cuadro a cuadro.",
     "Quita .play(); HyperFrames controla el timeline."),
]

# Spanish wording for the HyperFrames findings we expect most often.
# Findings that describe Studio ergonomics or an intended choice, not a render
# risk. They stay in preflight.json as "info" but never block or warn.
_HF_INFO = {
    "nested_structure_needs_subcomposition",  # one monolithic index.html is deliberate
    "audio_none",                             # silent tutorials are allowed
    "film_silent",
    "timeline_track_too_dense",               # scenes share one track by design
}

_HF_ES: dict[str, tuple[str, str]] = {
    "text_below_floor": ("Hay texto de menos de 28 px: en un celular no se lee.",
                         "Sube ese texto a 28 px o más (o acórtalo)."),
    "nested_structure_needs_subcomposition": ("Studio mostrará cada escena como una sola fila (no afecta al render).", ""),
    "film_silent": ("El video no tiene audio.", "Opcional: agrega \"audio\": {\"musica\": \"assets/audio/…\"} en tutorial.json."),
    "timeline_track_too_dense": ("Todas las escenas comparten una pista (es a propósito; no afecta al render).", ""),
    "audio_none": ("El video no tiene audio.", "Opcional: agrega \"audio\": {\"musica\": \"assets/audio/…\"} en tutorial.json."),
    "missing_gsap_script": ("Se usa GSAP pero no se carga ningún gsap.min.js.",
                            "Deja <script src=\"assets/lib/gsap.min.js\"> en el <head>."),
    "gsap_timeline_not_registered": ("El timeline de GSAP no se registra en window.__timelines.",
                                     "Registra window.__timelines[\"main\"] = TUTORIAL.construir(...)."),
    "timeline_id_mismatch": ("La clave de window.__timelines no coincide con data-composition-id.",
                             "Usa \"main\" en los dos lados."),
    "gsap_css_transform_conflict": ("Un elemento tiene transform en CSS y GSAP lo anima a la vez.",
                                    "Quita el transform del CSS y pon el estado inicial en fromTo()."),
    "gsap_animates_clip_element": ("GSAP anima la visibilidad de un .clip.",
                                   "Anima un hijo del clip, no el clip."),
    "font_family_without_font_face": ("Hay una fuente sin @font-face local.",
                                      "Usa \"JMD Inter\" o \"JMD Archivo\" (ya vienen en assets/fonts)."),
    "missing_local_asset": ("Falta un archivo local que la composición pide.",
                            "Copia el archivo dentro del workspace o vuelve a ejecutar scaffold."),
    "non_deterministic_code": ("Hay código no determinista (azar o reloj).",
                               "Usa p.random() sembrado o c.u.rng(); el tiempo sale de t."),
    "requestanimationframe_in_composition": ("Hay requestAnimationFrame en la composición.",
                                             "Bórralo: el timeline es el único reloj."),
    "clip_ends_past_root_duration": ("Un clip termina después del final del video.",
                                     "Vuelve a ejecutar build: recalcula data-duration."),
    "root_composition_missing_duration_source": ("El root no tiene data-duration.",
                                                 "Vuelve a ejecutar build."),
    "overlapping_gsap_tweens": ("Dos animaciones pisan la misma propiedad a la vez.",
                                "Alarga la escena o separa las entradas y salidas."),
    "caption_text_overflow_risk": ("Un subtítulo puede desbordarse.",
                                   "Acorta el subtítulo (máx. 90 caracteres)."),
}

_TRANSIENT_HINTS = (
    "timeout", "timed out", "target closed", "protocol error", "econnreset",
    "browser has disconnected", "session closed", "net::", "sigkill",
    "socket hang up", "navigation", "crash",
)


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*.*?\*/", " ", src, flags=re.S)
    return re.sub(r"(^|[^:\\])//[^\n]*", r"\1", src)


def _plain(text: str) -> str:
    return re.sub(r"<[^>]+>", "", text or "")


def _rich(text: str) -> str:
    """Escape everything except <b>…</b>, which titles use for the accent."""
    escaped = html.escape(text or "", quote=False)
    return escaped.replace("&lt;b&gt;", "<b>").replace("&lt;/b&gt;", "</b>")


def _attr(text: str) -> str:
    return html.escape(text or "", quote=True)


def _num(value: Any) -> Optional[float]:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if number == number and number not in (float("inf"), float("-inf")) else None


def _f(value: float) -> str:
    return f"{float(value):.3f}".rstrip("0").rstrip(".")


def _semilla(texto: str) -> int:
    return zlib.crc32(texto.encode("utf-8")) & 0x7FFFFFFF


def _problema(gravedad: str, codigo: str, mensaje: str, arreglo: str = "", donde: str = "") -> dict[str, str]:
    item = {"gravedad": gravedad, "codigo": codigo, "mensaje": mensaje}
    if arreglo:
        item["como_arreglar"] = arreglo
    if donde:
        item["donde"] = donde
    return item


def _resumen(problemas: list[dict[str, str]], titulo: str) -> str:
    errores = [p for p in problemas if p["gravedad"] == "error"]
    avisos = [p for p in problemas if p["gravedad"] == "aviso"]
    infos = [p for p in problemas if p["gravedad"] == "info"]
    lineas = [f"{titulo}: {'LISTO' if not errores else 'BLOQUEADO'} "
              f"({len(errores)} error(es), {len(avisos)} aviso(s)"
              + (f", {len(infos)} nota(s) informativa(s) en el JSON" if infos else "") + ")."]
    for p in errores + avisos:
        etiqueta = "ERROR" if p["gravedad"] == "error" else "Aviso"
        donde = f" [{p['donde']}]" if p.get("donde") else ""
        lineas.append(f"- {etiqueta}{donde}: {p['mensaje']}")
        if p.get("como_arreglar"):
            lineas.append(f"  Cómo arreglarlo: {p['como_arreglar']}")
    return "\n".join(lineas)


class P5Tutorial(BaseTool):
    """Scaffold, build, preflight, render and verify p5 + GSAP tutorials."""

    name = "p5_tutorial"
    version = "0.1.0"
    tier = ToolTier.CORE
    capability = "video_post"
    provider = "hyperframes"
    stability = ToolStability.BETA
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.DETERMINISTIC
    runtime = ToolRuntime.LOCAL
    dependencies = ["cmd:npx", "cmd:ffmpeg", "cmd:ffprobe"]
    install_instructions = (
        "Necesita Node.js >= 22, npx y FFmpeg. El CLI de HyperFrames se baja solo "
        "con `npx hyperframes`. GSAP y p5 ya vienen copiados en la plantilla."
    )
    agent_skills = ["hyperframes", "hyperframes-core", "hyperframes-animation", "gsap-timeline"]
    capabilities = [
        "tutorial_scaffold",
        "tutorial_build",
        "tutorial_preflight",
        "tutorial_render",
        "tutorial_verify",
    ]
    best_for = [
        "Tutoriales y explicaciones paso a paso dibujados 100 % con p5.js + GSAP",
        "Videos sin clips generados: cero costo de API, render local y determinista",
        "Formato horizontal 1920x1080 y vertical 1080x1920 con la identidad JMD",
    ]
    not_good_for = [
        "Metraje real o clips generados (usa video_compose / hyperframes_compose)",
        "Escenas 3D complejas (usa threejs_world)",
    ]
    fallback_tools = ["hyperframes_compose"]
    input_schema = {
        "type": "object",
        "required": ["operation", "workspace_path"],
        "properties": {
            "operation": {
                "type": "string",
                "enum": ["scaffold", "build", "preflight", "render", "verify"],
            },
            "workspace_path": {"type": "string", "description": "projects/<id>/hyperframes"},
            "spec": {"type": "object", "description": "tutorial.json; si viene, se escribe antes de build"},
            "formato": {"type": "string", "enum": ["horizontal", "vertical"]},
            "overwrite_bocetos": {"type": "boolean", "default": False},
            "output_path": {"type": "string"},
            "quality": {"type": "string", "enum": ["draft", "standard", "high"], "default": "standard"},
            "skip_contrast": {"type": "boolean", "default": False},
            "run_hyperframes_check": {"type": "boolean", "default": True},
            "run_inspect": {"type": "boolean", "default": False},
            "max_render_attempts": {"type": "integer", "minimum": 1, "maximum": 3, "default": 2},
            "timestamps": {"type": "array", "items": {"type": "number"}},
            "check_determinism": {"type": "boolean", "default": True},
        },
    }
    resource_profile = ResourceProfile(cpu_cores=4, ram_mb=3072, vram_mb=0, disk_mb=1500, network_required=False)
    retry_policy = RetryPolicy(max_retries=0)
    resume_support = ResumeSupport.FROM_START
    idempotency_key_fields = ["operation", "workspace_path"]
    side_effects = [
        "copies the tutorial template into workspace_path",
        "writes workspace_path/index.html and preflight.json",
        "writes the MP4 and frame-check PNGs under renders/",
    ]
    user_visible_verification = [
        "Mira los cuadros de renders/verificacion/ y el MP4 final",
        "Lee el resumen en español de preflight antes de renderizar",
    ]

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        return 0.0

    # ------------------------------------------------------------------
    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        op = inputs.get("operation")
        start = time.time()
        try:
            workspace = Path(inputs["workspace_path"]).expanduser().resolve()
            if op == "scaffold":
                result = self._scaffold(workspace, inputs)
            elif op == "build":
                result = self._build(workspace, inputs)
            elif op == "preflight":
                result = self._preflight(workspace, inputs)
            elif op == "render":
                result = self._render(workspace, inputs)
            elif op == "verify":
                result = self._verify(workspace, inputs)
            else:
                return ToolResult(success=False, error=f"Operación desconocida: {op!r}")
        except Exception as exc:  # never crash the agent loop
            log.exception("p5_tutorial failed")
            return ToolResult(success=False, error=f"{type(exc).__name__}: {exc}")
        result.duration_seconds = round(time.time() - start, 2)
        return result

    # ------------------------------------------------------------------
    # scaffold
    # ------------------------------------------------------------------
    def _scaffold(self, workspace: Path, inputs: dict[str, Any]) -> ToolResult:
        workspace.mkdir(parents=True, exist_ok=True)
        copied: list[str] = []
        for src in sorted(TEMPLATE_DIR.rglob("*")):
            if src.is_dir():
                continue
            rel = src.relative_to(TEMPLATE_DIR)
            dest = workspace / rel
            authored = rel.as_posix() in {"assets/js/bocetos.js", "tutorial.json"}
            if authored and dest.exists() and not inputs.get("overwrite_bocetos"):
                continue
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            copied.append(rel.as_posix())
        if inputs.get("formato") in FORMATOS:
            spec_path = workspace / "tutorial.json"
            spec = json.loads(spec_path.read_text(encoding="utf-8"))
            spec["formato"] = inputs["formato"]
            spec_path.write_text(json.dumps(spec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        build = self._build(workspace, inputs)
        data = dict(build.data)
        data["copiados"] = copied
        return ToolResult(success=build.success, data=data, error=build.error, artifacts=build.artifacts)

    # ------------------------------------------------------------------
    # spec -> plan
    # ------------------------------------------------------------------
    @staticmethod
    def validar_spec(spec: dict[str, Any], bocetos_src: Optional[str] = None) -> tuple[dict[str, Any], list[dict[str, str]]]:
        """Validate tutorial.json and compute the timing plan.

        Returns (plan, problemas). The plan is only usable when no problem has
        gravedad == "error".
        """
        problemas: list[dict[str, str]] = []
        formato = spec.get("formato", "horizontal")
        if formato not in FORMATOS:
            problemas.append(_problema("error", "formato", f"Formato desconocido: {formato!r}.",
                                       "Usa \"horizontal\" (1920x1080) o \"vertical\" (1080x1920).", "formato"))
            formato = "horizontal"
        geo = FORMATOS[formato]
        fps = int(spec.get("fps", 30) or 30)
        if fps not in (24, 25, 30, 60):
            problemas.append(_problema("error", "fps", f"fps {fps} no soportado.", "Usa 24, 25, 30 o 60.", "fps"))

        def largo(texto: str, clave: str, donde: str) -> None:
            n = len(_plain(texto))
            if n > LIMITES[clave]:
                problemas.append(_problema(
                    "aviso", "texto_largo",
                    f"El texto tiene {n} caracteres (sugerido: {LIMITES[clave]} como máximo) y puede desbordarse.",
                    "Acórtalo o pásalo a un subtítulo.", donde))

        def duracion(valor: Any, tipo: str, donde: str) -> float:
            d = _num(valor)
            if d is None or d <= 0:
                problemas.append(_problema("error", "duracion", "Falta la duración o no es un número positivo.",
                                           "Pon \"duracion\" en segundos.", donde))
                return MIN_DUR[tipo]
            if d < MIN_DUR[tipo]:
                problemas.append(_problema("error", "duracion_corta",
                                           f"Dura {d:g} s; el mínimo para {tipo} es {MIN_DUR[tipo]:g} s.",
                                           "Alarga la escena o únela con la siguiente.", donde))
            return d

        escenas: list[dict[str, Any]] = []
        t = 0.0
        portada = spec.get("portada")
        if isinstance(portada, dict):
            d = duracion(portada.get("duracion"), "portada", "portada")
            largo(portada.get("titulo", ""), "portada.titulo", "portada.titulo")
            escenas.append({"id": "portada", "tipo": "portada", "inicio": t, "dur": d,
                            "boceto": portada.get("boceto"), "zona": geo["portada"], "recortar": False})
            t += d

        pasos = spec.get("pasos")
        if not isinstance(pasos, list) or not pasos:
            problemas.append(_problema("error", "sin_pasos", "El tutorial no tiene pasos.",
                                       "Agrega al menos un paso en \"pasos\".", "pasos"))
            pasos = []
        if len(pasos) > MAX_PASOS:
            problemas.append(_problema("error", "demasiados_pasos",
                                       f"Hay {len(pasos)} pasos; el máximo es {MAX_PASOS}.",
                                       "Parte el tutorial en dos videos.", "pasos"))
        ids_vistos: set[str] = set()
        for i, paso in enumerate(pasos, start=1):
            donde = f"pasos[{i - 1}]"
            if not isinstance(paso, dict):
                problemas.append(_problema("error", "paso_invalido", "El paso no es un objeto.", "", donde))
                continue
            pid = str(paso.get("id") or f"paso{i}")
            if pid in ids_vistos:
                problemas.append(_problema("error", "id_repetido", f"El id {pid!r} se repite.", "Usa ids únicos.", donde))
            ids_vistos.add(pid)
            d = duracion(paso.get("duracion"), "paso", donde)
            if not paso.get("titulo"):
                problemas.append(_problema("error", "sin_titulo", "El paso no tiene título.", "", donde))
            largo(paso.get("titulo", ""), "paso.titulo", donde + ".titulo")
            largo(paso.get("texto", ""), "paso.texto", donde + ".texto")
            largo(paso.get("etiqueta", paso.get("titulo", "")), "paso.etiqueta", donde + ".etiqueta")
            subs_plan: list[dict[str, Any]] = []
            subs = paso.get("subtitulos") or []
            if subs and all(isinstance(s, str) for s in subs):
                ventana_a, ventana_b = 0.4, max(0.8, d - 0.3)
                tramo = (ventana_b - ventana_a) / len(subs)
                if tramo < 1.2:
                    problemas.append(_problema("aviso", "subtitulo_rapido",
                                               f"Cada subtítulo queda {tramo:.1f} s en pantalla (mínimo cómodo: 1,2 s).",
                                               "Alarga el paso o quita subtítulos.", donde))
                for j, s in enumerate(subs):
                    largo(s, "subtitulo", f"{donde}.subtitulos[{j}]")
                    subs_plan.append({"texto": s, "inicio": t + ventana_a + j * tramo,
                                      "fin": t + ventana_a + (j + 1) * tramo})
            else:
                for j, s in enumerate(subs):
                    if not isinstance(s, dict) or "texto" not in s:
                        problemas.append(_problema("error", "subtitulo_invalido",
                                                   "Cada subtítulo es un texto o {texto, desde, hasta}.", "",
                                                   f"{donde}.subtitulos[{j}]"))
                        continue
                    a, b = _num(s.get("desde")), _num(s.get("hasta"))
                    if a is None or b is None or not (0 <= a < b <= d):
                        problemas.append(_problema("error", "subtitulo_fuera",
                                                   "desde/hasta deben cumplir 0 <= desde < hasta <= duración del paso.",
                                                   "", f"{donde}.subtitulos[{j}]"))
                        continue
                    largo(s["texto"], "subtitulo", f"{donde}.subtitulos[{j}]")
                    subs_plan.append({"texto": s["texto"], "inicio": t + a, "fin": t + b})
            escenas.append({"id": pid, "tipo": "paso", "indice": i, "inicio": t, "dur": d,
                            "boceto": paso.get("boceto"), "zona": geo["panel"], "recortar": True,
                            "subtitulos": subs_plan})
            t += d

        cierre = spec.get("cierre")
        if isinstance(cierre, dict):
            d = duracion(cierre.get("duracion"), "cierre", "cierre")
            largo(cierre.get("titulo", ""), "cierre.titulo", "cierre.titulo")
            largo(cierre.get("texto", ""), "cierre.texto", "cierre.texto")
            escenas.append({"id": "cierre", "tipo": "cierre", "inicio": t, "dur": d,
                            "boceto": cierre.get("boceto"), "zona": geo["cierre"], "recortar": False})
            t += d

        if t > MAX_TOTAL:
            problemas.append(_problema("error", "muy_largo", f"El video dura {t:.1f} s (máximo {MAX_TOTAL:.0f} s).",
                                       "Parte el tutorial.", ""))
        if escenas:
            escenas[-1]["ultima"] = True
        for e in escenas:
            e["semilla"] = _semilla(e["id"])
            e["inicio"] = round(e["inicio"], 3)
            e["dur"] = round(e["dur"], 3)

        # Sketch references must resolve to TUTORIAL.boceto("name", ...).
        if bocetos_src is not None:
            definidos = set(re.findall(r"TUTORIAL\.boceto\(\s*[\"']([\w\-]+)[\"']", _strip_js_comments(bocetos_src)))
            usados = set()
            for e in escenas:
                if not e.get("boceto"):
                    if e["tipo"] == "paso":
                        problemas.append(_problema("error", "sin_boceto",
                                                   "El paso no dice qué boceto p5 dibuja.",
                                                   "Agrega \"boceto\": \"<nombre>\" y defínelo en bocetos.js.", e["id"]))
                    continue
                usados.add(e["boceto"])
                if e["boceto"] not in definidos:
                    problemas.append(_problema("error", "boceto_inexistente",
                                               f"El boceto {e['boceto']!r} no está definido en assets/js/bocetos.js.",
                                               f"Agrega TUTORIAL.boceto(\"{e['boceto']}\", (p, t, c) => {{ … }}).",
                                               e["id"]))
            for sobra in sorted(definidos - usados):
                problemas.append(_problema("aviso", "boceto_sin_uso",
                                           f"El boceto {sobra!r} está definido pero ninguna escena lo usa.",
                                           "Bórralo o asígnalo a una escena.", "bocetos.js"))

        plan = {
            "formato": formato,
            "ancho": geo["ancho"],
            "alto": geo["alto"],
            "fps": fps,
            "duracion": round(t, 3),
            "paleta": PALETA,
            "escenas": escenas,
        }
        return plan, problemas

    # ------------------------------------------------------------------
    # build
    # ------------------------------------------------------------------
    def _build(self, workspace: Path, inputs: dict[str, Any]) -> ToolResult:
        spec_path = workspace / "tutorial.json"
        if isinstance(inputs.get("spec"), dict):
            spec_path.parent.mkdir(parents=True, exist_ok=True)
            spec_path.write_text(json.dumps(inputs["spec"], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        if not spec_path.is_file():
            return ToolResult(success=False, error=f"No existe {spec_path}. Ejecuta scaffold primero.")
        raw = spec_path.read_bytes()
        try:
            spec = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return ToolResult(success=False, error=f"tutorial.json no es JSON válido: {exc}")
        bocetos = workspace / "assets" / "js" / "bocetos.js"
        bocetos_src = bocetos.read_text(encoding="utf-8") if bocetos.is_file() else ""
        plan, problemas = self.validar_spec(spec, bocetos_src)
        errores = [p for p in problemas if p["gravedad"] == "error"]
        resumen = _resumen(problemas, "Build del tutorial")
        if errores:
            return ToolResult(success=False, error=resumen, data={"problemas": problemas, "resumen": resumen})
        css_path = workspace / "assets" / "css" / "tutorial.css"
        css = css_path.read_text(encoding="utf-8") if css_path.is_file() else ""
        sha = hashlib.sha256(raw).hexdigest()
        index = workspace / "index.html"
        index.write_text(self.render_html(spec, plan, css, sha), encoding="utf-8")
        return ToolResult(
            success=True,
            data={
                "operation": "build",
                "workspace": str(workspace),
                "index": str(index),
                "duracion": plan["duracion"],
                "formato": plan["formato"],
                "escenas": [{k: e[k] for k in ("id", "tipo", "inicio", "dur", "boceto")} for e in plan["escenas"]],
                "problemas": problemas,
                "resumen": resumen,
            },
            artifacts=[str(index)],
        )

    @staticmethod
    def render_html(spec: dict[str, Any], plan: dict[str, Any], css: str, spec_sha: str) -> str:
        W, H, D = plan["ancho"], plan["alto"], plan["duracion"]
        marca = spec.get("marca") or {}
        nombre = marca.get("nombre", "JMD Learning")
        curso = marca.get("curso", "")
        titulo_video = spec.get("titulo_video") or _plain((spec.get("portada") or {}).get("titulo", "Tutorial"))
        partes: list[str] = []

        def clip(e: dict[str, Any], cuerpo: str) -> str:
            return (f'<section id="{e["id"] if e["tipo"] != "paso" else "paso-" + str(e["indice"])}" '
                    f'class="clip tut-escena" data-start="{_f(e["inicio"])}" '
                    f'data-duration="{_f(e["dur"])}" data-track-index="1">\n{cuerpo}\n      </section>')

        pasos_spec = [p for p in (spec.get("pasos") or []) if isinstance(p, dict)]
        for e in plan["escenas"]:
            if e["tipo"] == "portada":
                p = spec["portada"]
                chips = "".join(
                  f'<div class="tut-chip"><i>{i}</i>{_rich(ps.get("etiqueta") or ps.get("titulo", ""))}</div>'
                  for i, ps in enumerate(pasos_spec, start=1)
                )
                cuerpo = (
                    '        <div class="tut-portada-bloque">\n'
                    f'          <div id="portada-kicker" class="tut-kicker">{_rich(p.get("kicker", "TUTORIAL"))}</div>\n'
                    f'          <h1 id="portada-titulo" class="tut-titulo">{_rich(p.get("titulo", ""))}</h1>\n'
                    f'          <div id="portada-chips" class="tut-chips">{chips}</div>\n'
                    '        </div>'
                )
                partes.append(clip(e, cuerpo))
            elif e["tipo"] == "paso":
                n = e["indice"]
                ps = pasos_spec[n - 1]
                subs = "".join(
                    f'\n        <div id="paso-{n}-sub-{j}" class="tut-sub">{_rich(s["texto"])}</div>'
                    for j, s in enumerate(e["subtitulos"])
                )
                cuerpo = (
                    '        <div class="tut-texto-bloque">\n'
                    f'          <div id="paso-{n}-num" class="tut-num">{n}</div>\n'
                    f'          <h2 id="paso-{n}-titulo" class="tut-titulo tut-paso-titulo">{_rich(ps.get("titulo", ""))}</h2>\n'
                    f'          <p id="paso-{n}-texto" class="tut-paso-texto">{_rich(ps.get("texto", ""))}</p>\n'
                    f'        </div>{subs}'
                )
                partes.append(clip(e, cuerpo))
            elif e["tipo"] == "cierre":
                c = spec["cierre"]
                url = c.get("url", "")
                cuerpo = (
                    '        <div class="tut-cierre-bloque">\n'
                    f'          <h2 id="cierre-titulo" class="tut-titulo">{_rich(c.get("titulo", ""))}</h2>\n'
                    f'          <p id="cierre-texto" class="tut-cierre-texto">{_rich(c.get("texto", ""))}</p>\n'
                    + (f'          <div id="cierre-url" class="tut-url">{_rich(url)}</div>\n' if url else "")
                    + '        </div>'
                )
                partes.append(clip(e, cuerpo))

        n_pasos = sum(1 for e in plan["escenas"] if e["tipo"] == "paso")
        solo_numero = plan["formato"] == "vertical" and n_pasos > 4

        def _etiqueta_seg(i: int) -> str:
            ps = pasos_spec[i - 1]
            nombre = ps.get("etiqueta") or ps.get("titulo", "")
            return str(i) if solo_numero else f"{i} · {_rich(nombre)}"

        segs = "".join(
            f'<div class="tut-seg"><span class="tut-seg-pista"><span id="seg-{e["indice"]}-relleno" '
            f'class="tut-seg-relleno"></span></span><span id="seg-{e["indice"]}-etiqueta" class="tut-seg-etiqueta">'
            f'{_etiqueta_seg(e["indice"])}'
            f'</span></div>'
            for e in plan["escenas"] if e["tipo"] == "paso"
        )
        plan_json = json.dumps(plan, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
        curso_html = f'<div class="tut-curso">{_rich(curso)}</div>' if curso else "<div></div>"
        escenas_html = "\n      ".join(partes)
        audio = spec.get("audio") or {}
        audio_html = ""
        if isinstance(audio, dict) and audio.get("musica"):
            vol = _num(audio.get("volumen"))
            audio_html = (
                f'\n      <audio id="musica" class="clip" src="{_attr(str(audio["musica"]))}" data-start="0" '
                f'data-duration="{_f(D)}" data-track-index="4" data-volume="{_f(vol if vol is not None else 0.2)}"></audio>'
            )
        css_block = "\n".join("      " + line if line else "" for line in css.splitlines())
        return f"""<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <meta name="generator" content="OpenMontage p5_tutorial (tutorial-p5-gsap)" />
    <meta name="tutorial-spec-sha256" content="{spec_sha}" />
    <title>{html.escape(titulo_video)}</title>
    <script src="assets/lib/gsap.min.js"></script>
    <script src="assets/lib/p5.min.js"></script>
    <style>
{css_block}
    </style>
  </head>
  <body>
    <div id="root" class="tut tut--{plan["formato"]}" data-composition-id="main" data-start="0" data-duration="{_f(D)}" data-fps="{plan["fps"]}" data-width="{W}" data-height="{H}">
      <div id="fondo" class="tut-fondo"></div>
      <div id="panel" class="tut-panel"></div>
      <div id="lienzo" class="tut-lienzo" data-layout-ignore></div>
      <header id="cabecera" class="tut-cabecera">
        <div class="tut-marca"><img src="assets/img/logo-jmd.svg" alt="Logo de {_attr(nombre)}" /><span>{_rich(nombre)}</span></div>
        {curso_html}
      </header>
      {escenas_html}
      <div id="progreso" class="tut-progreso">{segs}</div>{audio_html}
    </div>
    <script src="assets/js/tutorial-runtime.js"></script>
    <script src="assets/js/bocetos.js"></script>
    <script>
      window.__timelines["main"] = TUTORIAL.construir({plan_json});
    </script>
  </body>
</html>
"""

    # ------------------------------------------------------------------
    # preflight
    # ------------------------------------------------------------------
    def _static_checks(self, workspace: Path) -> list[dict[str, str]]:
        problemas: list[dict[str, str]] = []
        for rel in REQUIRED_FILES:
            if not (workspace / rel).is_file():
                problemas.append(_problema("error", "falta_archivo", f"Falta {rel}.",
                                           "Ejecuta p5_tutorial scaffold (no pisa tus bocetos).", rel))
        index = workspace / "index.html"
        spec_path = workspace / "tutorial.json"
        if not index.is_file():
            problemas.append(_problema("error", "sin_index", "No hay index.html.", "Ejecuta p5_tutorial build.", ""))
            return problemas
        html_src = index.read_text(encoding="utf-8", errors="replace")
        if spec_path.is_file():
            sha = hashlib.sha256(spec_path.read_bytes()).hexdigest()
            m = re.search(r'name="tutorial-spec-sha256" content="([0-9a-f]+)"', html_src)
            if not m or m.group(1) != sha:
                problemas.append(_problema("error", "index_desactualizado",
                                           "index.html no corresponde a tutorial.json (lo editaste después del build).",
                                           "Ejecuta p5_tutorial build otra vez.", "index.html"))
            try:
                spec = json.loads(spec_path.read_text(encoding="utf-8"))
                bocetos = workspace / "assets" / "js" / "bocetos.js"
                _, extra = self.validar_spec(spec, bocetos.read_text(encoding="utf-8") if bocetos.is_file() else "")
                problemas.extend(extra)
            except (OSError, json.JSONDecodeError) as exc:
                problemas.append(_problema("error", "spec_invalido", f"tutorial.json no se puede leer: {exc}", "", ""))
        for m in re.finditer(r'<(script|link|img|audio|video|source)\b[^>]*\b(src|href)\s*=\s*"(https?:)?//', html_src, re.I):
            problemas.append(_problema("error", "cdn_en_render",
                                       f"index.html carga algo desde internet (<{m.group(1)}>).",
                                       "Copia el archivo a assets/ y enlázalo con una ruta local.", "index.html"))
        if re.search(r"@import\s+url\(\s*[\"']?https?:", html_src):
            problemas.append(_problema("error", "cdn_en_render", "El CSS importa una hoja desde internet.",
                                       "Usa las fuentes locales de assets/fonts.", "index.html"))
        js_dir = workspace / "assets" / "js"
        for js in sorted(js_dir.glob("*.js")) if js_dir.is_dir() else []:
            src = _strip_js_comments(js.read_text(encoding="utf-8", errors="replace"))
            for pattern, code, msg, fix in _JS_BANS:
                for m in re.finditer(pattern, src):
                    linea = src.count("\n", 0, m.start()) + 1
                    problemas.append(_problema("error", code, f"{js.name} {msg}", fix, f"{js.name}:{linea}"))
        return problemas

    @staticmethod
    def _hf_findings(report: Any) -> list[dict[str, Any]]:
        """Collect finding-like dicts from a `hyperframes check --json` envelope."""
        found: list[dict[str, Any]] = []

        def walk(node: Any) -> None:
            if isinstance(node, dict):
                if isinstance(node.get("code"), str) and ("severity" in node or "message" in node):
                    found.append(node)
                    return
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for value in node:
                    walk(value)

        walk(report)
        return found

    def _hf_check(self, workspace: Path, inputs: dict[str, Any]) -> tuple[list[dict[str, str]], dict[str, Any]]:
        from tools.video.hyperframes_compose import HyperFramesCompose

        hf = HyperFramesCompose()
        problemas: list[dict[str, str]] = []
        res = hf.execute({"operation": "check", "workspace_path": str(workspace),
                          "skip_contrast": bool(inputs.get("skip_contrast", False))})
        crudo: dict[str, Any] = {"check": res.data}
        findings = self._hf_findings(res.data.get("report"))
        for f in findings:
            sev = str(f.get("severity", "")).lower()
            code = f.get("code", "hallazgo")
            if sev in {"error", "fatal", "critical"}:
                gravedad = "error"
            elif sev == "info" or code in _HF_INFO:
                gravedad = "info"
            else:
                gravedad = "aviso"
            es = _HF_ES.get(code)
            msg = es[0] if es else f"HyperFrames informa «{code}»: {f.get('message', '')}".strip()
            fix = es[1] if es else str(f.get("fixHint") or f.get("fix_hint") or "")
            donde = str(f.get("selector") or f.get("file") or f.get("time") or "")
            problemas.append(_problema(gravedad, f"hf:{code}", msg, fix, donde))
        if not res.success and not any(p["gravedad"] == "error" for p in problemas):
            tail = (res.data.get("stderr_tail") or res.data.get("stdout_tail") or res.error or "")[-600:]
            problemas.append(_problema("error", "hf:check", "`hyperframes check` falló sin detallar hallazgos.",
                                       f"Revisa la salida: {tail.strip()}", "hyperframes check"))
        if inputs.get("run_inspect"):
            ins = hf.execute({"operation": "inspect", "workspace_path": str(workspace)})
            crudo["inspect"] = ins.data
            for f in self._hf_findings(ins.data.get("report")):
                sev = str(f.get("severity", "")).lower()
                problemas.append(_problema("error" if sev == "error" else "aviso", f"hf-inspect:{f.get('code')}",
                                           f"Inspect: {f.get('message', '')}", str(f.get("fixHint") or ""),
                                           str(f.get("selector") or f.get("time") or "")))
        return problemas, crudo

    def _preflight(self, workspace: Path, inputs: dict[str, Any]) -> ToolResult:
        problemas = self._static_checks(workspace)
        crudo: dict[str, Any] = {}
        static_errors = any(p["gravedad"] == "error" for p in problemas)
        if inputs.get("run_hyperframes_check", True) and not static_errors:
            hf_problemas, crudo = self._hf_check(workspace, inputs)
            problemas.extend(hf_problemas)
        elif static_errors:
            problemas.append(_problema("aviso", "check_omitido",
                                       "No se ejecutó `hyperframes check` porque antes hay errores locales.",
                                       "Corrige los errores de arriba y repite el preflight.", ""))
        ok = not any(p["gravedad"] == "error" for p in problemas)
        resumen = _resumen(problemas, "Preflight del tutorial")
        informe = {"ok": ok, "problemas": problemas, "resumen": resumen,
                   "fecha": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
        (workspace / "preflight.json").write_text(json.dumps(informe, ensure_ascii=False, indent=2) + "\n",
                                                  encoding="utf-8")
        return ToolResult(success=ok, data={**informe, "hyperframes": crudo},
                          error=None if ok else resumen,
                          artifacts=[str(workspace / "preflight.json")])

    # ------------------------------------------------------------------
    # render (preflight -> render_existing, one retry on transient failure)
    # ------------------------------------------------------------------
    @staticmethod
    def _es_transitorio(result: ToolResult) -> bool:
        error = (result.error or "").lower()
        if "quality check failed" in error or "runtime not available" in error:
            return False
        if "no authored index.html" in error or "changed during render_existing" in error:
            return False
        return True

    def _render(self, workspace: Path, inputs: dict[str, Any]) -> ToolResult:
        from tools.video.hyperframes_compose import HyperFramesCompose

        pre = self._preflight(workspace, inputs)
        if not pre.success:
            return ToolResult(success=False, error="Render bloqueado por el preflight.\n" + (pre.error or ""),
                              data={"preflight": pre.data})
        spec = json.loads((workspace / "tutorial.json").read_text(encoding="utf-8"))
        plan, _ = self.validar_spec(spec)
        output = Path(inputs.get("output_path") or (workspace / "renders" / "tutorial.mp4")).expanduser().resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        intentos_max = int(inputs.get("max_render_attempts", 2) or 2)
        hf = HyperFramesCompose()
        intentos: list[dict[str, Any]] = []
        result: Optional[ToolResult] = None
        for n in range(1, intentos_max + 1):
            result = hf.execute({
                "operation": "render_existing",
                "workspace_path": str(workspace),
                "output_path": str(output),
                "fps": plan["fps"],
                "quality": inputs.get("quality", "standard"),
                "skip_contrast": bool(inputs.get("skip_contrast", False)),
            })
            intentos.append({"intento": n, "ok": result.success, "error": result.error,
                             "segundos": result.duration_seconds})
            if result.success:
                break
            if not self._es_transitorio(result) or n == intentos_max:
                break
            log.warning("render attempt %d failed (%s); retrying once", n, result.error)
            time.sleep(3)
        assert result is not None
        if not result.success:
            return ToolResult(success=False,
                              error=f"El render falló tras {len(intentos)} intento(s): {result.error}",
                              data={"intentos": intentos, "steps": result.data.get("steps"),
                                    "preflight": pre.data})
        probe = self._ffprobe(output)
        return ToolResult(
            success=True,
            data={"operation": "render", "output": str(output), "intentos": intentos,
                  "duracion_plan": plan["duracion"], "probe": probe,
                  "preflight_resumen": pre.data.get("resumen")},
            artifacts=[str(output)],
        )

    # ------------------------------------------------------------------
    # verify
    # ------------------------------------------------------------------
    @staticmethod
    def _ffprobe(path: Path) -> dict[str, Any]:
        proc = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
             "stream=width,height,r_frame_rate,codec_name:format=duration,size", "-of", "json", str(path)],
            capture_output=True, text=True, timeout=60,
        )
        try:
            data = json.loads(proc.stdout or "{}")
        except json.JSONDecodeError:
            return {"error": proc.stderr[-400:]}
        stream = (data.get("streams") or [{}])[0]
        fmt = data.get("format") or {}
        num, _, den = str(stream.get("r_frame_rate", "0/1")).partition("/")
        fps = float(num) / float(den or 1) if num else 0.0
        return {"width": stream.get("width"), "height": stream.get("height"), "codec": stream.get("codec_name"),
                "fps": round(fps, 3), "duration": float(fmt.get("duration") or 0), "size": int(fmt.get("size") or 0)}

    @staticmethod
    def _frame(video: Path, t: float, dest: Path) -> Path:
        dest.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", str(video), "-frames:v", "1", str(dest)],
                       capture_output=True, check=True, timeout=60)
        return dest

    @staticmethod
    def _zona_stats(img_a: Path, img_b: Optional[Path], zona: dict[str, int]) -> dict[str, float]:
        import numpy as np
        from PIL import Image

        def crop(p: Path) -> "np.ndarray":
            im = Image.open(p).convert("RGB")
            box = (zona["x"], zona["y"], zona["x"] + zona["w"], zona["y"] + zona["h"])
            return np.asarray(im.crop(box), dtype=np.int16)

        a = crop(img_a)
        median = np.median(a.reshape(-1, 3), axis=0)
        dibujado = float((np.abs(a - median).max(axis=2) > 40).mean())
        out = {"cobertura_dibujo": round(dibujado, 4)}
        if img_b is not None:
            b = crop(img_b)
            out["cambio_medio"] = round(float(np.abs(a - b).mean()), 3)
            out["pixeles_cambiados"] = round(float((np.abs(a - b).max(axis=2) > 24).mean()), 4)
        return out

    def _snapshot(self, workspace: Path, times: list[float], out_dir: Path) -> dict[float, str]:
        from tools.video.hyperframes_compose import HyperFramesCompose

        if out_dir.exists():
            shutil.rmtree(out_dir)
        hf = HyperFramesCompose()
        at = ",".join(_f(t) for t in times)
        proc = hf._run_hf(["snapshot", "--at", at, "--no-end", "--output", str(out_dir), "--json"],
                          cwd=workspace, timeout=600, check=False)
        if proc.returncode != 0:
            raise RuntimeError(f"hyperframes snapshot exit {proc.returncode}: {(proc.stderr or proc.stdout)[-500:]}")
        hashes: dict[float, str] = {}
        for t in times:
            # hyperframes names stills "frame-NN-at-<t>s.png" (or "at-<t>s.png" with --keep)
            patron = re.compile(rf"(^|-)at-{re.escape(_f(t))}s\.png$")
            png = next((c for c in sorted(out_dir.glob("*.png")) if patron.search(c.name)), None)
            if png is None:
                raise RuntimeError(f"snapshot no produjo el cuadro de {t} s en {out_dir}")
            hashes[t] = hashlib.sha256(png.read_bytes()).hexdigest()
        return hashes

    def _verify(self, workspace: Path, inputs: dict[str, Any]) -> ToolResult:
        spec = json.loads((workspace / "tutorial.json").read_text(encoding="utf-8"))
        plan, _ = self.validar_spec(spec)
        video = Path(inputs.get("output_path") or (workspace / "renders" / "tutorial.mp4")).expanduser().resolve()
        if not video.is_file():
            return ToolResult(success=False, error=f"No existe el video {video}. Renderiza primero.")
        problemas: list[dict[str, str]] = []
        probe = self._ffprobe(video)
        if probe.get("width") != plan["ancho"] or probe.get("height") != plan["alto"]:
            problemas.append(_problema("error", "resolucion",
                                       f"El MP4 mide {probe.get('width')}x{probe.get('height')}, se esperaba "
                                       f"{plan['ancho']}x{plan['alto']}.", "Vuelve a renderizar.", video.name))
        if abs(float(probe.get("duration") or 0) - plan["duracion"]) > 0.2:
            problemas.append(_problema("error", "duracion_mp4",
                                       f"El MP4 dura {probe.get('duration')} s; el plan dice {plan['duracion']} s.",
                                       "Vuelve a ejecutar build y render.", video.name))
        carpeta = video.parent / "verificacion" / video.stem
        escenas_out: list[dict[str, Any]] = []
        for e in plan["escenas"]:
            ta = round(e["inicio"] + e["dur"] * 0.4, 3)
            tb = round(e["inicio"] + e["dur"] * 0.8, 3)
            fa = self._frame(video, ta, carpeta / f"{e['id']}-{_f(ta)}s.png")
            fb = self._frame(video, tb, carpeta / f"{e['id']}-{_f(tb)}s.png")
            stats = self._zona_stats(fa, fb, e["zona"])
            fila = {"escena": e["id"], "tiempos": [ta, tb], "cuadros": [str(fa), str(fb)], **stats}
            if e.get("boceto"):
                if stats["cobertura_dibujo"] < 0.004:
                    problemas.append(_problema("error", "lienzo_vacio",
                                               f"En {ta} s el área del boceto está casi vacía "
                                               f"({stats['cobertura_dibujo'] * 100:.2f} % dibujado).",
                                               "Revisa el boceto: ¿dibuja dentro de 0..c.w, 0..c.h?", e["id"]))
                if stats.get("pixeles_cambiados", 0) < 0.002:
                    problemas.append(_problema("aviso", "lienzo_quieto",
                                               f"El boceto casi no cambia entre {ta} s y {tb} s.",
                                               "Haz que algo dependa de t durante toda la escena.", e["id"]))
            escenas_out.append(fila)
        for t in inputs.get("timestamps") or []:
            self._frame(video, float(t), carpeta / f"extra-{_f(float(t))}s.png")

        determinismo: dict[str, Any] = {}
        if inputs.get("check_determinism", True):
            pasos = [e for e in plan["escenas"] if e["tipo"] == "paso"] or plan["escenas"]
            elegidas = [pasos[0], pasos[-1]] if len(pasos) > 1 else pasos[:1]
            tiempos = [round(e["inicio"] + e["dur"] * 0.55, 3) for e in elegidas]
            a = self._snapshot(workspace, tiempos, carpeta / "seek-orden-a")
            b = self._snapshot(workspace, list(reversed(tiempos)), carpeta / "seek-orden-b")
            iguales = {(_f(t)): a[t] == b[t] for t in tiempos}
            determinismo = {"tiempos": tiempos, "orden_a": a, "orden_b": b, "identicos": iguales}
            for t, ok in iguales.items():
                if not ok:
                    problemas.append(_problema("error", "no_determinista",
                                               f"El cuadro de {t} s sale distinto según el orden de búsqueda.",
                                               "Algo del boceto depende de cuadros anteriores o del reloj; "
                                               "calcula todo a partir de t.", t))
        ok = not any(p["gravedad"] == "error" for p in problemas)
        resumen = _resumen(problemas, "Verificación del render")
        informe = {"ok": ok, "video": str(video), "probe": probe, "escenas": escenas_out,
                   "determinismo": determinismo, "problemas": problemas, "resumen": resumen}
        carpeta.mkdir(parents=True, exist_ok=True)
        (carpeta / "verificacion.json").write_text(json.dumps(informe, ensure_ascii=False, indent=2) + "\n",
                                                   encoding="utf-8")
        return ToolResult(success=ok, data=informe, error=None if ok else resumen,
                          artifacts=[str(carpeta / "verificacion.json")])
