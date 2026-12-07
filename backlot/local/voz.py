"""Voz de Backlot Local, de mejor a más básica:

- gemini: Gemini TTS por la API gratis de Google AI Studio (llave en
  ~/.config/jmd/gemini.env). La cuota gratis es corta (~10 pedidos al día por
  modelo), así que TODO el guion va en UN solo pedido; luego whisper-cli
  (local) encuentra dónde empieza cada escena y se corta el audio ahí.
- piper: voces neuronales offline (~/.piper/models). Sin internet, al instante.
- say: la voz del sistema de macOS. Último recurso.

Todo queda en caché por texto + voz (~/.cache/backlot-local/voz): repetir un
render o cambiar solo la música no vuelve a pedir nada.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import unicodedata
import urllib.error
import urllib.request
import wave
from pathlib import Path

CACHE = Path(os.environ.get("BACKLOT_LOCAL_CACHE") or Path.home() / ".cache" / "backlot-local") / "voz"
PIPER_DIR = Path(os.environ.get("PIPER_MODELS") or Path.home() / ".piper" / "models")
GEMINI_ENV = Path.home() / ".config" / "jmd" / "gemini.env"
GEMINI_MODELO = os.environ.get("BACKLOT_TTS_MODELO", "gemini-3.8-flash-tts")
WHISPER = shutil.which("whisper-cli") or "/opt/homebrew/bin/whisper-cli"
WHISPER_MODELO = Path(os.environ.get("BACKLOT_WHISPER_MODELO") or Path.home() / "Downloads" / "mi proyecto" / "models" / "ggml-large-v3-turbo-q5_0.bin")
FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
ALUMNO = os.environ.get("BACKLOT_MODO") == "alumno"

PIPER_VOCES = {"hombre": "es_MX-claude-high", "mujer": "es_AR-daniela-high", "hombre2": "es_MX-ald-medium"}
GEMINI_VOCES = {"hombre": "Charon", "mujer": "Sulafat", "alegre": "Puck", "firme": "Kore"}
ESTILOS = {
    "tutorial": "Lee como un profesor peruano joven, claro, cercano y con energía tranquila; tutea; pausas breves entre ideas.",
    "top": "Lee como presentador de un ranking, con entusiasmo, ritmo ágil y énfasis en cada número.",
    "novela": "Narra como en una radionovela: dramático pero natural, con pausas y cambios de intención en cada diálogo.",
    "cuento": "Narra un cuento con voz cálida, suave y expresiva, despacio, como para niños.",
    "render": "Lee como locutor de comercial elegante: seguro, cálido, sin exagerar.",
    "promo": "Lee como locutor de anuncio peruano: alegre, con energía y sonrisa, sin gritar.",
    "datos": "Lee como presentador de noticias: claro, firme y con énfasis en las cifras.",
    "quiz": "Lee como presentador de concurso: animado y con suspenso.",
    "frase": "Lee con calma, pausado y con convicción.",
    "mimica": "Lee como presentador de un juego familiar, divertido.",
    "escena": "Narra como un documental corto: voz cálida y tranquila, con pausas, sin exagerar.",
    "cine": "Interpreta este diálogo con naturalidad, como actores de una serie corta: claros, cálidos y sin exagerar; "
            "cada personaje con su propia voz y una pausa breve entre líneas.",
}
# Cine: voces distintas por personaje. Gemini da hasta 2 en un mismo pedido (multiSpeakerVoiceConfig).
GEMINI_CINE = {"mujer": ["Sulafat", "Kore", "Aoede"], "hombre": ["Charon", "Puck", "Orus"], "nina": ["Leda"], "nino": ["Puck"]}
PIPER_CINE = {"mujer": ["mujer"], "hombre": ["hombre", "hombre2"], "nina": ["mujer"], "nino": ["hombre2", "hombre"]}
SAY_CINE = {"mujer": ["Paulina"], "hombre": ["Eddy (Español (México))"], "nina": ["Paulina"], "nino": ["Eddy (Español (México))"]}


def _cache() -> Path:
    """Voice cache: the person's folder in the student version (espacio.py), the shared one otherwise."""
    from backlot.local import espacio
    c = espacio.carpeta()
    return c / "voz" if c else CACHE


def _hash(*partes: str) -> str:
    return hashlib.sha1("\x1f".join(partes).encode()).hexdigest()[:20]


def _dur(wav: Path) -> float:
    with wave.open(str(wav), "rb") as w:
        return w.getnframes() / w.getframerate()


def _a_wav(origen: Path, destino: Path) -> None:
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", str(origen), "-ac", "1", "-ar", "24000", str(destino)], check=True)


# ── Disponibilidad ──────────────────────────────────────────────────────────
def gemini_llave() -> str | None:
    if ALUMNO:
        # Student version: only the student's own key, from their folder. Never the server's or the instructor's.
        from backlot.local import espacio
        return espacio.leer_clave(espacio.ruta_clave("gemini"), "GEMINI_API_KEY")
    llave = os.environ.get("GEMINI_API_KEY", "").strip()
    if llave:
        return llave
    if GEMINI_ENV.is_file():
        for linea in GEMINI_ENV.read_text().splitlines():
            if linea.startswith("GEMINI_API_KEY="):
                return linea.split("=", 1)[1].strip().strip("\"'") or None
    return None


_FORMATO_GEMINI = re.compile(r"^(AIza[0-9A-Za-z_-]{30,60}|AQ\.[0-9A-Za-z_.-]{20,300})$")


def gemini_estado() -> dict:
    llave = gemini_llave()
    return {"configurada": bool(llave), "final": llave[-4:] if llave else None}


def gemini_guardar(llave: str) -> dict:
    """Student version: saves the student's own Gemini key in their folder (mode 600). Never returned to the page."""
    from backlot.local import espacio
    llave = (llave or "").strip()
    if not _FORMATO_GEMINI.match(llave):
        raise ValueError("Esa no parece una clave de Gemini: empieza con «AIza» (la das en aistudio.google.com/apikey).")
    ruta = espacio.ruta_clave("gemini")
    if not ruta:
        raise ValueError("sin carpeta de la persona")
    espacio.guardar_clave(ruta, "GEMINI_API_KEY", llave)
    return gemini_estado()


def gemini_quitar() -> dict:
    from backlot.local import espacio
    ruta = espacio.ruta_clave("gemini")
    if ruta and ruta.is_file():
        ruta.unlink()
    return gemini_estado()


def gemini_probar() -> dict:
    """Lists the models with the key: it checks the key without spending quota."""
    llave = gemini_llave()
    if not llave:
        return {**gemini_estado(), "ok": False, "detalle": "No hay clave guardada."}
    req = urllib.request.Request("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", headers={"x-goog-api-key": llave})
    try:
        with urllib.request.urlopen(req, timeout=15):
            pass
    except urllib.error.HTTPError as e:
        if e.code in (400, 401, 403):
            return {**gemini_estado(), "ok": False, "detalle": "Google no aceptó la clave."}
        return {**gemini_estado(), "ok": False, "detalle": f"Google respondió {e.code}."}
    except (urllib.error.URLError, OSError, TimeoutError):
        return {**gemini_estado(), "ok": False, "detalle": "No se pudo conectar con Google."}
    return {**gemini_estado(), "ok": True, "detalle": "La clave funciona."}


def piper_voces() -> list[str]:
    return sorted(p.stem for p in PIPER_DIR.glob("*.onnx") if (p.parent / (p.name + ".json")).is_file())


def motores() -> dict:
    return {
        "gemini": {"listo": bool(gemini_llave()) and (ALUMNO or (Path(WHISPER).exists() and WHISPER_MODELO.is_file())),
                   "nota": "Gemini TTS gratis (AI Studio): 1 pedido por video, voces Charon / Sulafat / Puck / Kore."},
        "piper": {"listo": bool(piper_voces()), "voces": piper_voces(), "nota": "Piper offline: sin internet ni cuota."},
        "say": {"listo": not ALUMNO and shutil.which("say") is not None, "nota": "Voz del sistema de macOS (básica)."},
    }


# ── Piper ───────────────────────────────────────────────────────────────────
_piper_cargadas: dict[str, object] = {}


def _piper(texto: str, voz: str, destino: Path, velocidad: float = 1.0) -> None:
    from piper import PiperVoice, SynthesisConfig

    if voz not in _piper_cargadas:
        _piper_cargadas[voz] = PiperVoice.load(PIPER_DIR / f"{voz}.onnx")
    # Written beside the final name and moved only when it holds audio: a synthesis that fails halfway used to leave an
    # empty file in the cache, and every later render of the same sentence broke on it (EOFError).
    parcial = destino.with_name(destino.name + ".parcial")
    try:
        with wave.open(str(parcial), "wb") as w:
            _piper_cargadas[voz].synthesize_wav(texto, w, syn_config=SynthesisConfig(length_scale=1.0 / velocidad, noise_scale=0.6, noise_w_scale=0.75))
        if parcial.stat().st_size <= 44:
            raise RuntimeError(f"Piper no produjo audio con la voz {voz}")
        parcial.replace(destino)
    finally:
        parcial.unlink(missing_ok=True)


def _en_cache(ruta: Path) -> bool:
    """A cached voice file that really holds audio (44 bytes is an empty WAV header)."""
    try:
        return ruta.stat().st_size > 44
    except OSError:
        return False


def voz_piper(textos: dict[str, tuple[str, str]], carpeta: Path) -> dict[str, dict]:
    """textos: id → (texto, género). Un archivo por escena."""
    disponibles = set(piper_voces())
    salida = {}
    for eid, (texto, genero) in textos.items():
        voz = PIPER_VOCES.get(genero or "hombre", PIPER_VOCES["hombre"])
        if voz not in disponibles:
            voz = next(iter(sorted(disponibles)))
        clave = _hash("piper", voz, texto)
        cache = _cache() / f"{clave}.wav"
        if not _en_cache(cache):
            _cache().mkdir(parents=True, exist_ok=True)
            _piper(texto, voz, cache)
        destino = carpeta / f"voz-{eid}.wav"
        shutil.copy2(cache, destino)
        salida[eid] = {"archivo": destino, "dur": _dur(destino), "motor": f"piper:{voz}"}
    return salida


# ── say (macOS) ─────────────────────────────────────────────────────────────
def voz_say(textos: dict[str, tuple[str, str]], carpeta: Path) -> dict[str, dict]:
    salida = {}
    for eid, (texto, genero) in textos.items():
        voz = "Paulina" if genero != "hombre" else "Eddy (Español (México))"
        clave = _hash("say", voz, texto)
        cache = _cache() / f"{clave}.wav"
        if not _en_cache(cache):
            _cache().mkdir(parents=True, exist_ok=True)
            aiff = cache.with_suffix(".aiff")
            subprocess.run(["say", "-v", voz, "-o", str(aiff), texto], check=True)
            _a_wav(aiff, cache)
            aiff.unlink(missing_ok=True)
        destino = carpeta / f"voz-{eid}.wav"
        shutil.copy2(cache, destino)
        salida[eid] = {"archivo": destino, "dur": _dur(destino), "motor": f"say:{voz}"}
    return salida


# ── Gemini (un pedido) + whisper local para cortar ─────────────────────────
class CuotaAgotada(RuntimeError):
    pass


def _gemini_tts(texto: str, voz: str | None, estilo: str, destino: Path, hablantes: dict[str, str] | None = None) -> None:
    """Un pedido. Con «hablantes» ({etiqueta: voz}, hasta 2) es un diálogo multi-voz: el texto va como «Etiqueta: línea»."""
    if hablantes:
        texto_pedido = f"{estilo} Conversación entre {' y '.join(hablantes)}:\n{texto}"
        voz_cfg = {"multiSpeakerVoiceConfig": {"speakerVoiceConfigs": [
            {"speaker": n, "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": v}}} for n, v in hablantes.items()]}}
    else:
        texto_pedido = estilo + " Haz una pausa breve entre párrafos. Texto: " + texto
        voz_cfg = {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voz}}}
    cuerpo = {"contents": [{"parts": [{"text": texto_pedido}]}],
              "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": voz_cfg}}
    req = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODELO}:generateContent",
                                 data=json.dumps(cuerpo).encode(), headers={"x-goog-api-key": gemini_llave() or "", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=400) as r:
            d = json.load(r)
    except urllib.error.HTTPError as e:
        detalle = re.sub(r"(AIza|AQ\.)[0-9A-Za-z_.-]+", "***", e.read().decode(errors="ignore")[:300])
        if e.code == 429:
            raise CuotaAgotada("Gemini: cuota gratis agotada por hoy") from e
        raise RuntimeError(f"Gemini HTTP {e.code}: {detalle}") from e
    parte = d["candidates"][0]["content"]["parts"][0]["inlineData"]
    pcm = base64.b64decode(parte["data"])
    m = re.search(r"rate=(\d+)", parte.get("mimeType", ""))
    with wave.open(str(destino), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(m.group(1)) if m else 24000)
        w.writeframes(pcm)


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    return re.sub(r"[^a-z0-9ñ]", "", "".join(c for c in s if unicodedata.category(c) != "Mn"))


def _palabras_whisper(wav: Path) -> list[dict]:
    base = wav.with_suffix("")
    js = base.with_suffix(".json")
    if not js.is_file():
        subprocess.run([WHISPER, "-m", str(WHISPER_MODELO), "-l", "es", "-ml", "1", "-sow", "-oj", "-of", str(base), "-np", "-f", str(wav)],
                       check=True, capture_output=True, timeout=600)
    d = json.loads(js.read_text(encoding="utf-8"))
    return [{"w": _norm(x["text"]), "ini": x["offsets"]["from"] / 1000, "fin": x["offsets"]["to"] / 1000}
            for x in d["transcription"] if _norm(x["text"])]


def _parecido(a: str, b: str) -> bool:
    a, b = a.replace("v", "b"), b.replace("v", "b")
    return bool(a) and bool(b) and (a == b or a.startswith(b[:4]) or b.startswith(a[:4]))


def _cortes(palabras: list[dict], escenas: list[list[str]]) -> list[float]:
    """Segundo donde empieza cada escena dentro del audio continuo.

    La primera escena también se busca: si el modelo leyó en voz alta alguna
    instrucción antes del texto, ese tramo queda fuera.
    """
    cortes: list[float] = []
    j = -1
    for k, objetivo in enumerate(escenas):
        objetivo = objetivo[:2]
        mejor = None
        for i in range(j + 1, len(palabras)):
            if _parecido(palabras[i]["w"], objetivo[0]) and (len(objetivo) < 2 or i + 1 >= len(palabras) or _parecido(palabras[i + 1]["w"], objetivo[1])):
                mejor = i
                break
        if mejor is None:
            raise RuntimeError(f"no se encontró el inicio de la escena {k + 1} en la locución")
        if k == 0:
            corte = max(0.0, palabras[mejor]["ini"] - 0.12) if mejor > 0 else 0.0
        else:
            corte = max(cortes[-1] + 0.2, (palabras[mejor - 1]["fin"] + palabras[mejor]["ini"]) / 2)
        cortes.append(corte)
        j = mejor
    return cortes


def _hay_whisper() -> bool:
    return Path(WHISPER).exists() and WHISPER_MODELO.is_file()


def _cortes_silencio(wav: Path, textos: list[str]) -> tuple[list[float], float | None]:
    """Without whisper (student server): where each scene starts in the continuous voice, from the pauses Gemini leaves
    between paragraphs. Expected cuts come from each scene's share of the text; each one moves to the nearest real pause
    (>= 0.25 s) within reach, or stays at the estimate. Returns (cuts, end of the voice)."""
    import numpy as np
    with wave.open(str(wav), "rb") as w:
        sr = w.getframerate()
        datos = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    paso = max(1, int(0.02 * sr))
    n = len(datos) // paso
    if n < 5 or not textos:
        return [0.0] * len(textos), None
    rms = np.sqrt((datos[: n * paso].reshape(n, paso) ** 2).mean(axis=1))
    umbral = max(float(np.percentile(rms, 95)) * 0.06, 1.0)
    voz = np.flatnonzero(rms >= umbral)
    if not len(voz):
        return [0.0] * len(textos), None
    ini, fin = voz[0] * 0.02, (voz[-1] + 1) * 0.02
    pausas, k = [], voz[0]
    silencio = rms < umbral
    while k <= voz[-1]:
        if silencio[k]:
            j = k
            while j <= voz[-1] and silencio[j]:
                j += 1
            if (j - k) * 0.02 >= 0.25:
                pausas.append(((k + j) / 2) * 0.02)
            k = j
        else:
            k += 1
    pesos = np.array([max(1, len(t)) for t in textos], dtype=float)
    esperados = ini + np.cumsum(pesos)[:-1] / pesos.sum() * (fin - ini)
    alcance = 0.35 * (fin - ini) / len(textos)
    cortes, usadas = [max(0.0, ini - 0.12)], set()
    for e in esperados:
        cerca = [(abs(p - e), p) for p in pausas if p not in usadas and abs(p - e) <= alcance and p > cortes[-1] + 0.3]
        c = min(cerca)[1] if cerca else float(e)
        usadas.add(c)
        cortes.append(max(c, cortes[-1] + 0.3))
    return cortes, fin + 0.35


def _recortar(wav: Path, ini: float, fin: float | None, destino: Path) -> None:
    with wave.open(str(wav), "rb") as w:
        sr, n = w.getframerate(), w.getnframes()
        a = int(ini * sr)
        b = n if fin is None else min(n, int(fin * sr))
        w.setpos(a)
        datos = w.readframes(b - a)
        params = w.getparams()
    with wave.open(str(destino), "wb") as o:
        o.setparams(params)
        o.writeframes(datos)


def voz_gemini(textos: dict[str, tuple[str, str]], carpeta: Path, familia: str) -> dict[str, dict]:
    ids = list(textos)
    genero = next((g for _, g in textos.values() if g), "") or ("mujer" if familia in ("cuento", "tutorial") else "hombre")
    voz = GEMINI_VOCES["alegre" if familia in ("promo", "quiz", "mimica") else genero] if genero in GEMINI_VOCES else "Charon"
    estilo = ESTILOS.get(familia, ESTILOS["tutorial"])
    completo = "\n\n".join(textos[i][0] for i in ids)
    clave = _hash("gemini", GEMINI_MODELO, voz, estilo, completo)
    largo = _cache() / f"{clave}.wav"
    _cache().mkdir(parents=True, exist_ok=True)
    if not largo.is_file():
        _gemini_tts(completo, voz, estilo, largo)
    if _hay_whisper():
        palabras = _palabras_whisper(largo)
        cortes = _cortes(palabras, [[_norm(w) for w in textos[i][0].split() if _norm(w)] for i in ids])
        fin_voz = palabras[-1]["fin"] + 0.35 if palabras else None
    else:  # no whisper here (student server): cut at the pauses between paragraphs
        cortes, fin_voz = _cortes_silencio(largo, [textos[i][0] for i in ids])
    salida = {}
    for k, eid in enumerate(ids):
        destino = carpeta / f"voz-{eid}.wav"
        fin = cortes[k + 1] if k + 1 < len(cortes) else fin_voz
        _recortar(largo, cortes[k], fin, destino)
        salida[eid] = {"archivo": destino, "dur": _dur(destino), "motor": f"gemini:{voz}"}
    return salida


# ── Cine: una voz por personaje ─────────────────────────────────────────────
def _clase_voz(p: dict) -> str:
    genero = (p.get("voz") or {}).get("genero") or ("mujer" if p.get("genero") == "f" else "hombre")
    if p.get("actor") == "nino":
        return "nina" if genero == "mujer" else "nino"
    return genero if genero in ("mujer", "hombre") else "hombre"


def reparto_voces(hablantes: list[str], personajes: dict[str, dict], motor: str) -> tuple[dict[str, dict], list[str]]:
    """id → {genero, voz, velocidad}: voces distintas mientras alcancen; si se repite una, cambia el ritmo y se avisa."""
    tabla = {"gemini": GEMINI_CINE, "piper": PIPER_CINE, "say": SAY_CINE}[motor]
    disponibles = set(piper_voces()) if motor == "piper" else None
    usadas: dict[str, list[str]] = {}
    salida, notas = {}, []
    for pid in hablantes:
        p = personajes.get(pid) or {}
        clase = _clase_voz(p)
        opciones = tabla[clase]
        if motor == "piper":
            opciones = [PIPER_VOCES[o] for o in opciones if PIPER_VOCES[o] in disponibles] or sorted(disponibles)[:1]
        libre = next((o for o in opciones if o not in usadas), None)
        voz = libre or opciones[0]
        velocidad = 1.0 if libre else 1.0 + 0.08 * len(usadas.get(voz, []))
        if p.get("actor") == "nino" and motor != "gemini":
            velocidad += 0.06  # sin voz de niño: un poco más ágil
        if not libre:
            notas.append(f"{p.get('nombre', pid)} comparte la voz de {usadas[voz][0]} con otro ritmo: {motor} no trae más voces de ese tipo.")
        usadas.setdefault(voz, []).append(p.get("nombre", pid))
        salida[pid] = {"genero": (p.get("voz") or {}).get("genero") or ("mujer" if clase in ("mujer", "nina") else "hombre"),
                       "voz": voz, "velocidad": round(velocidad, 2), "motor": motor}
    return salida, notas


def _wav_mono(ruta: Path, sr: int = 24000):
    """Muestras int16 mono a sr Hz (remuestreo lineal: basta para voz)."""
    import numpy as np
    with wave.open(str(ruta), "rb") as w:
        origen, canales, n = w.getframerate(), w.getnchannels(), w.getnframes()
        datos = np.frombuffer(w.readframes(n), dtype=np.int16)
    if canales > 1:
        datos = datos.reshape(-1, canales).mean(axis=1).astype(np.int16)
    if origen != sr and len(datos):
        t = np.arange(int(len(datos) * sr / origen)) * (origen / sr)
        datos = np.interp(t, np.arange(len(datos)), datos.astype(np.float32)).astype(np.int16)
    return datos


def _unir(partes: list[Path], destino: Path, pausa: float = 0.25, sr: int = 24000) -> list[dict]:
    """Une las líneas de una escena con una pausa entre ellas. Devuelve dónde empieza y termina cada una."""
    import numpy as np
    trozos, lineas, t = [], [], 0.0
    silencio = np.zeros(int(pausa * sr), dtype=np.int16)
    for k, parte in enumerate(partes):
        datos = _wav_mono(parte, sr)
        if k:
            trozos.append(silencio)
            t += pausa
        lineas.append({"ini": round(t, 3), "fin": round(t + len(datos) / sr, 3)})
        trozos.append(datos)
        t += len(datos) / sr
    with wave.open(str(destino), "wb") as o:
        o.setnchannels(1)
        o.setsampwidth(2)
        o.setframerate(sr)
        o.writeframes(np.concatenate(trozos).tobytes() if trozos else b"")
    return lineas


def _linea_wav(motor: str, texto: str, voz: dict) -> Path:
    clave = _hash(motor, voz["voz"], str(voz["velocidad"]), texto)
    cache = _cache() / f"{clave}.wav"
    if not _en_cache(cache):
        _cache().mkdir(parents=True, exist_ok=True)
        if motor == "piper":
            _piper(texto, voz["voz"], cache, voz["velocidad"])
        else:
            aiff = cache.with_suffix(".aiff")
            subprocess.run(["say", "-v", voz["voz"], "-r", str(int(175 * voz["velocidad"])), "-o", str(aiff), texto], check=True)
            _a_wav(aiff, cache)
            aiff.unlink(missing_ok=True)
    return cache


def voz_cine_lineas(motor: str, escenas: list[dict], reparto: dict[str, dict], carpeta: Path) -> dict[str, dict]:
    """Piper o say: cada línea con la voz de su personaje, unidas por escena (los tiempos de cada línea son exactos)."""
    salida = {}
    for e in escenas:
        dialogo = e["datos"]["cine"]["dialogo"]
        partes = [_linea_wav(motor, d["texto"], reparto[d["personaje"]]) for d in dialogo]
        destino = carpeta / f"voz-{e['id']}.wav"
        lineas = _unir(partes, destino)
        voces = sorted({reparto[d["personaje"]]["voz"] for d in dialogo})
        salida[e["id"]] = {"archivo": destino, "dur": _dur(destino), "motor": f"{motor}:{'+'.join(voces)}", "lineas": lineas}
    return salida


def _etiqueta(nombre: str, usadas: set) -> str:
    """Nombre de hablante para Gemini: una palabra sin tildes («Profesora Rosa» → «Rosa»)."""
    base = re.sub(r"[^A-Za-z]", "", unicodedata.normalize("NFD", (nombre or "").split()[-1] if nombre else "")) or "Voz"
    etiqueta, k = base, 2
    while etiqueta in usadas:
        etiqueta, k = f"{base}{k}", k + 1
    usadas.add(etiqueta)
    return etiqueta


def _lineas_whisper(palabras: list[dict], dialogo: list[dict], dur: float) -> list[dict]:
    """Dentro de una escena: dónde empieza cada línea (primera palabra) y sus palabras, con los tiempos de whisper."""
    salida, j = [], 0
    for k, d in enumerate(dialogo):
        objetivo = [_norm(w) for w in d["texto"].split() if _norm(w)]
        i = next((i for i in range(j, min(len(palabras), j + 6)) if objetivo and _parecido(palabras[i]["w"], objetivo[0])), j)
        n = max(1, len(objetivo))
        propias = palabras[i: i + n]
        if not propias:
            ini = salida[-1]["fin"] + 0.2 if salida else 0.0
            salida.append({"ini": round(ini, 3), "fin": round(min(dur, ini + n / 2.6), 3)})
            continue
        salida.append({"ini": round(propias[0]["ini"], 3), "fin": round(propias[-1]["fin"], 3),
                       "palabras": [{"w": p.get("t") or p["w"], "ini": round(p["ini"], 3), "fin": round(p["fin"], 3)} for p in propias]})
        j = i + n
    return salida


def voz_cine_gemini(escenas: list[dict], reparto: dict[str, dict], personajes: dict[str, dict], carpeta: Path) -> dict[str, dict]:
    """Todo el diálogo en UN pedido (multi-voz si son 2), whisper encuentra cada escena y cada línea."""
    usadas: set = set()
    etiquetas = {pid: _etiqueta((personajes.get(pid) or {}).get("nombre", pid), usadas) for pid in reparto}
    guion = "\n".join(f"{etiquetas[d['personaje']]}: {d['texto']}" for e in escenas for d in e["datos"]["cine"]["dialogo"])
    estilo = ESTILOS["cine"]
    hablantes = {etiquetas[pid]: v["voz"] for pid, v in reparto.items()} if len(reparto) == 2 else None
    voz_sola = next(iter(reparto.values()))["voz"] if len(reparto) == 1 else None
    if hablantes is None and voz_sola is None:
        raise RuntimeError("Gemini da hasta 2 voces por pedido")
    clave = _hash("gemini-cine", GEMINI_MODELO, json.dumps(hablantes or voz_sola, sort_keys=True), estilo, guion)
    largo = _cache() / f"{clave}.wav"
    _cache().mkdir(parents=True, exist_ok=True)
    if not largo.is_file():
        if hablantes:
            _gemini_tts(guion, None, estilo, largo, hablantes=hablantes)
        else:
            _gemini_tts(re.sub(r"^[^:\n]+:\s*", "", guion, flags=re.M), voz_sola, estilo, largo)
    palabras = _palabras_whisper(largo)
    cortes = _cortes(palabras, [[_norm(w) for w in e["voz"].split() if _norm(w)] for e in escenas])
    fin_voz = palabras[-1]["fin"] + 0.35 if palabras else None
    salida = {}
    for k, e in enumerate(escenas):
        destino = carpeta / f"voz-{e['id']}.wav"
        fin = cortes[k + 1] if k + 1 < len(cortes) else fin_voz
        _recortar(largo, cortes[k], fin, destino)
        dur = _dur(destino)
        propias = [{**p, "ini": p["ini"] - cortes[k], "fin": p["fin"] - cortes[k]} for p in palabras
                   if p["ini"] >= cortes[k] - 0.05 and (fin is None or p["ini"] < fin)]
        salida[e["id"]] = {"archivo": destino, "dur": dur, "motor": "gemini:" + "+".join(sorted({v["voz"] for v in reparto.values()})),
                           "lineas": _lineas_whisper(propias, e["datos"]["cine"]["dialogo"], dur)}
    return salida


def generar_cine(plan: dict, carpeta: Path) -> tuple[dict[str, dict], list[str]]:
    """Voces de un plan de cine: Gemini (1 pedido, hasta 2 voces), luego Piper (2–3 voces, offline), luego say."""
    escenas = [e for e in plan["escenas"] if e.get("voz") and ((e.get("datos") or {}).get("cine") or {}).get("dialogo")]
    if not escenas:
        return {}, []
    carpeta.mkdir(parents=True, exist_ok=True)
    personajes = {p["id"]: p for p in (plan.get("biblia") or {}).get("personajes") or []}
    hablantes = list(dict.fromkeys(d["personaje"] for e in escenas for d in e["datos"]["cine"]["dialogo"]))
    pedido = (plan.get("voz") or {}).get("motor") or "auto"
    disp = motores()
    orden = ([pedido] if pedido != "auto" else []) + [m for m in ("gemini", "piper", "say") if m != pedido]
    notas: list[str] = []
    for motor in orden:
        if not disp[motor]["listo"]:
            if motor == pedido:
                notas.append(f"{motor} no está disponible en esta máquina.")
            continue
        if motor == "gemini" and not _hay_whisper():
            if pedido == "gemini":
                notas.append("En Cine, la voz de Gemini necesita ubicar cada palabra para mover los labios y eso no está en "
                             "este servidor: se usó Piper.")
            continue
        if motor == "gemini" and len(hablantes) > 2:
            notas.append("Gemini da hasta 2 voces por pedido: con 3 o más personajes se usa la siguiente voz disponible.")
            continue
        reparto, avisos = reparto_voces(hablantes, personajes, motor)
        try:
            if motor == "gemini":
                salida = voz_cine_gemini(escenas, reparto, personajes, carpeta)
            else:
                salida = voz_cine_lineas(motor, escenas, reparto, carpeta)
        except CuotaAgotada as exc:
            notas.append(str(exc) + ": se usó la siguiente voz disponible.")
            continue
        except (RuntimeError, OSError, subprocess.SubprocessError, KeyError, ValueError) as exc:
            notas.append(f"{motor} falló ({str(exc)[:160]}): se usó la siguiente voz disponible.")
            continue
        plan["voz_reparto"] = reparto
        return salida, notas + avisos + ["Voces en español latinoamericano; los labios se mueven de forma aproximada."]
    notas.append("No hubo voz disponible: el video sale con música y subtítulos.")
    return {}, notas


def generar(plan: dict, carpeta: Path) -> tuple[dict[str, dict], list[str]]:
    """Voces del plan. Devuelve (id → {archivo, dur, motor}, notas)."""
    cfg = plan.get("voz") or {}
    if not cfg.get("activa"):
        return {}, []
    if plan.get("familia") == "cine":
        return generar_cine(plan, carpeta)
    carpeta.mkdir(parents=True, exist_ok=True)
    textos: dict[str, tuple[str, str]] = {}
    for e in plan["escenas"]:
        if e.get("voz"):
            genero = cfg.get("genero") or ""
            if e["tipo"] == "dialogo":
                genero = "mujer" if e["datos"].get("hablante") == "A" else "hombre"
            textos[e["id"]] = (e["voz"], genero)
    if not textos:
        return {}, []
    pedido = cfg.get("motor") or "auto"
    disp = motores()
    orden = [pedido] if pedido != "auto" else []
    orden += [m for m in ("gemini", "piper", "say") if m not in orden]
    notas = []
    hay_dialogo = any(e["tipo"] == "dialogo" for e in plan["escenas"])
    for motor in orden:
        if not disp[motor]["listo"]:
            if motor == pedido:
                notas.append("No hay una clave de Gemini guardada: se usó Piper." if ALUMNO and motor == "gemini"
                             else f"{motor} no está disponible en esta máquina.")
            continue
        try:
            if motor == "gemini":
                if hay_dialogo and pedido == "auto":
                    continue  # en diálogos Piper da dos voces (ella / él); Gemini aquí sería una sola
                return voz_gemini(textos, carpeta, plan.get("familia", "")), notas
            if motor == "piper":
                return voz_piper(textos, carpeta), notas
            return voz_say(textos, carpeta), notas
        except CuotaAgotada as exc:
            notas.append(str(exc) + ": se usó la siguiente voz disponible.")
        except (RuntimeError, OSError, subprocess.SubprocessError, KeyError, ValueError) as exc:
            if ALUMNO and motor == "gemini":
                notas.append("La voz de Gemini no funcionó con tu clave (revísala en «Más opciones» o espera a que se renueve "
                             "tu cuota): se usó Piper.")
            else:
                notas.append(f"{motor} falló ({str(exc)[:160]}): se usó la siguiente voz disponible.")
    notas.append("No hubo voz disponible: el video sale con música y texto.")
    return {}, notas
