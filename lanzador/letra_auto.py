"""Letra automática: escucha la canción y escribe la letra con sus tiempos («m:ss.d texto»).

1. ffmpeg pasa la canción a WAV mono de 16 kHz.
2. whisper.cpp la transcribe con un tiempo por palabra. Usa `whisper-cli` si está a mano (Mac con
   Homebrew, Linux) y, si no, `hyperframes transcribe`, que baja su propio whisper en Windows.
3. Si el alumno pegó la letra SIN tiempos, se alinea verso por verso con lo que se oyó (difflib):
   la letra queda tal cual la escribió y solo se le ponen los tiempos.
   Si no pegó nada, la IA conectada corrige lo mal oído y parte las frases; los tiempos no los toca.
4. Cada frase aparece ADELANTO segundos antes de cantarse, como en los ejemplos hechos a mano:
   el niño lee la frase y prepara la mímica.

Funciona en Windows, Mac y Linux. No necesita internet salvo la primera vez (modelo de whisper)
y para la IA, que es opcional.
"""
from __future__ import annotations

import difflib
import glob
import json
import os
import re
import shutil
import tempfile
import unicodedata
from pathlib import Path

import plataforma as PL

ADELANTO = 1.2          # s antes de que se cante
HUECO_INSTRUMENTAL = 4.0  # s sin voz: la pantalla se queda sin letra
PALABRAS_POR_FILA = {"mimicas": 4, "karaoke": 7}
MODELOS = ("small", "base", "medium", "large-v3")

# frases que whisper inventa sobre música sin voz
INVENTOS = re.compile(r"(m[uú]sica|subt[ií]tul|suscr[ií]b|gracias por ver|amara\.org|aplausos|risas|\[|\(|♪)", re.I)


# ---------------------------------------------------------------- whisper ---

def _cache_hf() -> Path:
    return Path(os.environ.get("HYPERFRAMES_CACHE_DIR") or Path.home() / ".cache" / "hyperframes")


def _whisper_cli() -> str | None:
    exe = "whisper-cli.exe" if PL.WIN else "whisper-cli"
    r = PL.herramienta("whisper-cli") or shutil.which(exe)
    if r:
        return r
    for base in (_cache_hf(), Path.home() / ".cache" / "hyperframes"):
        for p in glob.glob(str(base / "whisper" / "**" / exe), recursive=True):
            return p
    return None


def _modelo() -> tuple[str, Path] | None:
    for base in (_cache_hf(), Path.home() / ".cache" / "hyperframes"):
        for m in MODELOS:
            p = base / "whisper" / "models" / f"ggml-{m}.bin"
            if p.is_file() and p.stat().st_size > 10_000_000:
                return m, p
    return None


def _wav(cancion: Path, carpeta: Path, hasta: float | None) -> Path:
    ff = PL.herramienta("ffmpeg")
    if not ff:
        raise RuntimeError("Falta ffmpeg para leer la canción.")
    wav = carpeta / "voz16k.wav"
    cmd = [ff, "-v", "error", "-y", "-i", str(cancion), "-ac", "1", "-ar", "16000"]
    if hasta:
        cmd += ["-t", f"{hasta:.2f}"]
    r = PL.ejecutar(cmd + [str(wav)], capture_output=True, text=True, timeout=180)
    if r.returncode or not wav.exists():
        raise RuntimeError("ffmpeg no pudo leer la canción: " + (r.stderr or "")[-200:])
    return wav


def _palabras_whisper_cli(cli: str, modelo: tuple[str, Path], wav: Path, carpeta: Path) -> list[dict]:
    """Palabras con tiempo usando whisper-cli. DTW da el inicio real de cada sílaba."""
    nombre, ruta = modelo
    base = carpeta / "whisper"
    cmd = [cli, "-m", str(ruta), "-f", str(wav), "-l", "es", "-ojf", "-of", str(base), "-np"]
    r = PL.ejecutar(cmd + ["-dtw", nombre, "-nfa"], capture_output=True, text=True, timeout=900)
    if r.returncode or not base.with_suffix(".json").exists():
        r = PL.ejecutar(cmd, capture_output=True, text=True, timeout=900)   # whisper viejo sin DTW
    if r.returncode or not base.with_suffix(".json").exists():
        raise RuntimeError("whisper no pudo transcribir: " + (r.stderr or "")[-200:])
    datos = json.loads(base.with_suffix(".json").read_text(encoding="utf-8", errors="replace"))
    palabras: list[dict] = []
    for seg in datos.get("transcription", []):
        nueva_frase = True
        for t in seg.get("tokens", []):
            tx = t.get("text", "")
            if tx.startswith("[_") or not tx.strip():
                continue
            ini = t["t_dtw"] / 100 if t.get("t_dtw", -1) >= 0 else t["offsets"]["from"] / 1000
            fin = t["offsets"]["to"] / 1000
            if tx.startswith(" ") or not palabras or nueva_frase:
                palabras.append({"texto": tx.strip(), "ini": ini, "fin": fin, "frase": nueva_frase})
                nueva_frase = False
            else:
                palabras[-1]["texto"] += tx.strip()
                palabras[-1]["fin"] = fin
    return palabras


def _palabras_hyperframes(wav: Path, carpeta: Path) -> list[dict]:
    hf = PL.comando_hyperframes()
    if not hf:
        raise RuntimeError("Falta whisper: instala Node (o Backlot JMD) para usar el de HyperFrames.")
    r = PL.ejecutar(hf + ["transcribe", str(wav), "-l", "es", "-m", "small", "--json"],
                    capture_output=True, text=True, cwd=str(carpeta), timeout=1200)
    salida = carpeta / "transcript.json"
    if not salida.exists():
        raise RuntimeError("No se pudo transcribir la canción: " + (r.stdout or r.stderr or "")[-300:])
    crudo = json.loads(salida.read_text(encoding="utf-8"))
    palabras, previa = [], None
    for w in crudo if isinstance(crudo, list) else crudo.get("words", []):
        p = {"texto": w["text"].strip(), "ini": float(w["start"]), "fin": float(w["end"]), "frase": False}
        # whisper a veces estira la primera palabra hasta el silencio anterior
        if p["fin"] - p["ini"] > 1.5:
            p["ini"] = p["fin"] - 0.6
        p["frase"] = previa is None or p["ini"] - previa["fin"] > 0.6 or previa["texto"][-1:] in ".,;!?"
        palabras.append(p)
        previa = p
    return palabras


def transcribir(cancion: Path, carpeta: Path, hasta: float | None = None) -> tuple[list[dict], str]:
    wav = _wav(cancion, carpeta, hasta)
    cli, modelo = _whisper_cli(), _modelo()
    if cli and modelo:
        return _ordenar(_palabras_whisper_cli(cli, modelo, wav, carpeta)), f"whisper {modelo[0]}"
    return _ordenar(_palabras_hyperframes(wav, carpeta)), "whisper small (HyperFrames)"


def _ordenar(palabras: list[dict]) -> list[dict]:
    """Arregla los tiempos raros de whisper: el fin de una palabra es el inicio de la siguiente
    (con tope), y una primera palabra que quedó muy antes que la segunda se acerca a ella."""
    for i, p in enumerate(palabras):
        sig = palabras[i + 1] if i + 1 < len(palabras) else None
        if p["frase"] and sig and not sig["frase"] and sig["ini"] - p["ini"] > 1.2:
            p["ini"] = sig["ini"] - 0.35
    for i, p in enumerate(palabras):
        sig = palabras[i + 1] if i + 1 < len(palabras) else None
        p["fin"] = min(sig["ini"], p["ini"] + 0.9) if sig and sig["ini"] > p["ini"] else p["ini"] + 0.5
    return palabras


# ---------------------------------------------------------------- frases ---

def _limpias(palabras: list[dict]) -> list[dict]:
    """Quita lo que whisper inventa sobre la música y las palabras sin letras."""
    fuera, dentro = [], False
    for p in palabras:
        if "[" in p["texto"] or "(" in p["texto"]:
            dentro = True
        if not dentro and re.search(r"\w", p["texto"]):
            fuera.append(p)
        if "]" in p["texto"] or ")" in p["texto"]:
            dentro = False
    return fuera


def _frases(palabras: list[dict], max_palabras: int = 9) -> list[list[dict]]:
    frases: list[list[dict]] = []
    for p in palabras:
        if not frases or p["frase"] or p["ini"] - frases[-1][-1]["ini"] > 1.8 or len(frases[-1]) >= max_palabras * 2:
            frases.append([p])
        else:
            frases[-1].append(p)
    # partir las frases largas en el hueco más grande
    salida: list[list[dict]] = []
    pila = frases[::-1]
    while pila:
        f = pila.pop()
        if len(f) <= max_palabras:
            salida.append(f)
            continue
        cortes = range(2, len(f) - 1)
        k = max(cortes, key=lambda i: (f[i]["ini"] - f[i - 1]["ini"]) - abs(i - len(f) / 2) * 0.05)
        pila += [f[k:], f[:k]]
    return [f for f in salida if not INVENTOS.search(" ".join(p["texto"] for p in f))]


def _inicio(f: list[dict]) -> float:
    """El inicio de una frase. Si la primera palabra quedó muy separada, es un error de whisper."""
    if len(f) > 1 and f[1]["ini"] - f[0]["ini"] > 1.2:
        return f[1]["ini"] - 0.35
    return f[0]["ini"]


def _con_tiempos(versos: list[tuple[float, float, str]], adelanto: float) -> list[tuple[float, str]]:
    """(inicio, fin, texto) a líneas con adelanto, huecos instrumentales y sin choques."""
    filas: list[tuple[float, str]] = []
    for i, (ini, fin, txt) in enumerate(versos):
        t = max(0.0, ini - adelanto)
        if filas and t < filas[-1][0] + 0.6:
            t = filas[-1][0] + 0.6
        filas.append((t, txt))
        sig = versos[i + 1][0] if i + 1 < len(versos) else None
        if sig is not None and sig - fin > HUECO_INSTRUMENTAL:
            filas.append((fin + 0.8, ""))
    return filas


def m_ss(t: float) -> str:
    return f"{int(t // 60)}:{t % 60:04.1f}"


def texto_letra(filas: list[tuple[float, str]], cabecera: str = "") -> str:
    lineas = [f"# {cabecera}"] if cabecera else []
    lineas += [f"{m_ss(t)} {txt}".rstrip() for t, txt in filas]
    return "\n".join(lineas) + "\n"


# ------------------------------------------------- letra pegada sin tiempos ---

def _norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-zñ0-9]", "", s)
    return {"z": "s", "c": "s"}.get(s, s).replace("v", "b").replace("ll", "y").replace("h", "")


RE_TIEMPO = re.compile(r"^\s*\d+:\d{1,2}(?:[.,]\d+)?\b")


def versos_pegados(letra: str) -> list[str]:
    """Versos de la letra pegada, sin comentarios ni tiempos."""
    out = []
    for l in letra.splitlines():
        l = l.strip()
        if not l or l.startswith("#"):
            continue
        l = RE_TIEMPO.sub("", l).strip()
        if l:
            out.append(l)
    return out


def tiene_tiempos(letra: str) -> bool:
    filas = [l for l in letra.splitlines() if l.strip() and not l.lstrip().startswith("#")]
    return bool(filas) and sum(1 for l in filas if RE_TIEMPO.match(l)) >= len(filas) * 0.6


def alinear(versos: list[str], palabras: list[dict]) -> list[tuple[float, float, str]]:
    """Pone a cada verso pegado el tiempo de la palabra oída que más se le parece (en orden)."""
    pegadas, de_verso = [], []
    for i, v in enumerate(versos):
        for w in v.replace("/", " ").split():
            n = _norm(w)
            if n:
                pegadas.append(n)
                de_verso.append(i)
    oidas = [_norm(p["texto"]) for p in palabras]
    sm = difflib.SequenceMatcher(a=pegadas, b=oidas, autojunk=False)
    hallada: dict[int, int] = {}            # índice de palabra pegada -> índice de palabra oída
    for a, b, n in sm.get_matching_blocks():
        for k in range(n):
            hallada[a + k] = b + k
    # huecos del mismo tamaño en las dos listas: se emparejan en orden (pecesitos / pececitos)
    claves = sorted(hallada)
    for x, y in zip([-1] + claves, claves + [len(pegadas)]):
        bx = hallada.get(x, -1)
        by = hallada.get(y, len(oidas))
        if y - x == by - bx and y - x > 1:
            for k in range(1, y - x):
                if difflib.SequenceMatcher(a=pegadas[x + k], b=oidas[bx + k]).ratio() > 0.5:
                    hallada[x + k] = bx + k
    inicios: list[float | None] = [None] * len(versos)
    finales: list[float | None] = [None] * len(versos)
    for a, b in sorted(hallada.items()):
        v = de_verso[a]
        if inicios[v] is None:
            # si la primera palabra del verso no se oyó, se resta lo que tardan las que faltan
            faltan = a - de_verso.index(v)
            inicios[v] = palabras[b]["ini"] - faltan * 0.35
        finales[v] = palabras[b]["fin"]
    # versos que no se oyeron: entre el anterior y el siguiente
    conocidos = [i for i, t in enumerate(inicios) if t is not None]
    if not conocidos:
        raise RuntimeError("No se reconoció la letra pegada en la canción. ¿Es la misma canción y está en español?")
    for i in range(len(versos)):
        if inicios[i] is None:
            antes = max((k for k in conocidos if k < i), default=None)
            despues = min((k for k in conocidos if k > i), default=None)
            if antes is not None and despues is not None:
                inicios[i] = inicios[antes] + (inicios[despues] - inicios[antes]) * (i - antes) / (despues - antes)
            elif antes is not None:
                inicios[i] = (finales[antes] or inicios[antes]) + 1.0 + (i - antes - 1) * 3.0
            else:
                inicios[i] = max(0.0, inicios[despues] - (despues - i) * 3.0)
        if finales[i] is None:
            finales[i] = inicios[i] + 2.0
    return [(inicios[i], finales[i], versos[i]) for i in range(len(versos))]


# ------------------------------------------------------------ IA (opcional) ---

SISTEMA = """Corriges letras de canciones infantiles y cristianas en español que un programa transcribió de oído.
Recibes versos numerados «n | texto». Devuelve EXACTAMENTE los mismos números, uno por línea, «n | texto», en el mismo orden.
- Corrige palabras mal oídas por el sentido de la canción y la ortografía (tildes, «pececitos», mayúscula al inicio).
- No inventes versos, no los juntes, no los quites, no cambies el sentido.
- {filas}
- Si un verso suena raro, corrígelo por lo que más probablemente se canta ahí según el resto de la canción; si no sabes, déjalo como vino.
- Solo deja «n |» vacío si es texto de créditos o de YouTube («suscríbete», «subtítulos por…»).
Solo las líneas, sin explicaciones."""

FILAS = {
    "mimicas": "Si el verso tiene más de 3 palabras, pártelo en dos filas con « / » en el punto natural. "
               "En los versos del coro escribe en MAYÚSCULAS la palabra o las dos palabras clave (como AGUA VIVA); "
               "máximo una por verso y nunca en todos.",
    "karaoke": "No partas los versos ni uses mayúsculas de más.",
}


def pulir_con_ia(versos: list[tuple[float, float, str]], plantilla: str) -> tuple[list[tuple[float, float, str]], str]:
    import ia as IA   # importado aquí: letra_auto se puede usar sin el resto del lanzador
    if not IA.activo():
        return versos, ""
    usuario = "\n".join(f"{i + 1} | {v[2]}" for i, v in enumerate(versos))
    try:
        r = IA.preguntar(SISTEMA.format(filas=FILAS.get(plantilla, FILAS["karaoke"])), usuario,
                         max_tokens=2000, timeout=120)
    except Exception as e:  # noqa: BLE001
        return versos, f"La IA no respondió ({str(e)[:80]}): va la letra tal como se oyó."
    nuevos = {}
    for l in r.splitlines():
        m = re.match(r"^\s*(\d+)\s*\|\s?(.*)$", l)
        if m:
            nuevos[int(m.group(1))] = m.group(2).strip()
    if len(nuevos) < len(versos) * 0.8:
        return versos, "La IA devolvió otra cosa: va la letra tal como se oyó."
    salida = []
    for i, (ini, fin, txt) in enumerate(versos):
        n = nuevos.get(i + 1, txt)
        if n == "" and i + 1 in nuevos:
            continue
        salida.append((ini, fin, n or txt))
    return salida, ""


def _partir(txt: str, max_fila: int) -> str:
    """Sin IA: parte en dos filas con « / » los versos largos de mímicas."""
    w = txt.split()
    if "/" in txt or len(w) <= max_fila:
        return txt
    k = (len(w) + 1) // 2
    return " ".join(w[:k]) + " / " + " ".join(w[k:])


# ----------------------------------------------------------------- todo ---

def detectar(cancion: str | Path, plantilla: str = "mimicas", letra_pegada: str = "",
             adelanto: float = ADELANTO, hasta: float | None = None, avisar=lambda **k: None) -> dict:
    """Devuelve {"letra": texto m:ss, "versos": n, "modo": ..., "motor": ..., "aviso": ...}."""
    cancion = Path(cancion).expanduser()
    if not cancion.is_file():
        raise RuntimeError("No encuentro la canción.")
    with tempfile.TemporaryDirectory(prefix="letra-") as tmp:
        avisar(fase="escuchando", pct=10)
        palabras, motor = transcribir(cancion, Path(tmp), hasta)
    palabras = _limpias(palabras)
    if not palabras:
        raise RuntimeError("No se oye voz en la canción (¿es instrumental?). Escribe la letra a mano.")
    avisar(fase="ordenando", pct=70)
    pegados = versos_pegados(letra_pegada) if letra_pegada.strip() else []
    aviso, con_ia = "", False
    if pegados:
        versos = alinear(pegados, palabras)
        modo = "alineada"
    else:
        versos = [(_inicio(f), f[-1]["fin"], " ".join(p["texto"] for p in f).strip(" ,;"))
                  for f in _frases(palabras, max_palabras=9 if plantilla == "karaoke" else 7)]
        avisar(fase="corrigiendo", pct=80)
        versos, aviso = pulir_con_ia(versos, plantilla)
        con_ia = not aviso and _ia_lista()
        modo = "transcrita"
        if plantilla == "mimicas" and not con_ia:
            versos = [(a, b, _partir(t, PALABRAS_POR_FILA["mimicas"])) for a, b, t in versos]
    filas = _con_tiempos(versos, adelanto)
    cab = ("Tiempos puestos solos sobre tu letra" if modo == "alineada" else
           "Letra y tiempos detectados solos" + (" y corregidos con IA" if con_ia else "")) + \
          f" ({motor}). Cada frase sale {adelanto:g} s antes de cantarse. Revisa y corrige lo que haga falta."
    avisar(fase="listo", pct=100)
    return {"letra": texto_letra(filas, cab), "versos": sum(1 for _, t in filas if t), "modo": modo,
            "motor": motor, "con_ia": con_ia, "aviso": aviso}


def _ia_lista() -> bool:
    try:
        import ia as IA
        return bool(IA.activo())
    except Exception:  # noqa: BLE001
        return False


if __name__ == "__main__":   # prueba: python letra_auto.py cancion.wav [mimicas|karaoke] [letra.txt]
    import sys
    pl = sys.argv[2] if len(sys.argv) > 2 else "mimicas"
    pegada = Path(sys.argv[3]).read_text(encoding="utf-8") if len(sys.argv) > 3 else ""
    r = detectar(sys.argv[1], pl, pegada, avisar=lambda **k: print("·", k, file=sys.stderr))
    print(r["letra"])
    print({k: v for k, v in r.items() if k != "letra"}, file=sys.stderr)
