"""Single entry point for dense text embeddings in Backlot Local.

Every module that needs «which of these texts is closest in meaning» goes through here, so the
model behind it can change in one place. The contract:

- `modelo()` names the active model (it is part of every cache key), or returns None when no dense
  model is available. Callers must then fall back to their lexical path.
- `lote(textos, tipo)` returns an (n, d) float32 array of L2-normalised vectors, or None.
  `tipo` is "consulta" for what the person typed and "documento" for catalogue entries. E5 needs a
  different prefix on each side («query: » / «passage: »); Ollama ignores it.
- `vector(texto, tipo)` is the same for one text, cached in memory.
- `matriz(textos, tipo, nombre)` is `lote` cached on disk (~/.cache/backlot-local/), for catalogues.
- `centroides(grupos, tipo, nombre)` + `clasificar(texto, cent)` pick one of a few classes (domain, 3D
  object, setting) by centred class centroids, which is what makes E5 usable for that (see centroides()).

The model is **multilingual-e5-small** (Xenova's int8-quantised ONNX export, MIT licence) run inside
Python with onnxruntime on the CPU, so nothing has to be running on the machine and it works the same
on macOS and Windows. Its files live outside the repo, in ~/.cache/backlot-local/modelos/; they are
downloaded on first use (in the background, so no request waits for them) or ahead of time with

    .venv/bin/python -m backlot.local.vectores --descargar   # also precomputes the catalogue vectors

Environment:
    BACKLOT_EMBED=e5 | ollama | ninguno   provider (default e5). «ollama» needs `ollama serve` and an
                                          embedding model; it is kept only to compare with the old setup.
    BACKLOT_EMBED_OLLAMA=<modelo>         forces that Ollama model (and the Ollama provider).
    BACKLOT_MODELOS=<carpeta>             where the model folders live (default ~/.cache/backlot-local/modelos).
    BACKLOT_E5_DESCARGA=0                 never download on first use (offline machines, tests).
    BACKLOT_E5_HILOS=<n>                  onnxruntime intra-op threads (default min(4, CPUs)).
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import threading
import time
import urllib.request
from functools import lru_cache
from pathlib import Path

import numpy as np

E5 = "multilingual-e5-small"
REVISION = "761b726dd34fb83930e26aab4e9ac3899aa1fa78"  # Xenova/multilingual-e5-small (ONNX), commit fijo
REVISION_CARD = "614241f622f53c4eeff9890bdc4f31cfecc418b3"  # intfloat/multilingual-e5-small (modelo original)
URL = f"https://huggingface.co/Xenova/{E5}/resolve/{REVISION}/"
URL_CARD = f"https://huggingface.co/intfloat/{E5}/resolve/{REVISION_CARD}/README.md"
# nombre local → (URL, bytes, sha256). Tamaños y SHA-256 observados al descargarlos el 21-11-2026.
ARCHIVOS = {
    "model_quantized.onnx": (URL + "onnx/model_quantized.onnx", 118308185, "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"),
    "tokenizer.json": (URL + "tokenizer.json", 17082730, "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"),
    "config.json": (URL + "config.json", 658, "cb99455288675345e1a4f411438d5d0adbba5fbd3a67ea4fb03c015433b996c1"),
    # Ficha del modelo original: dice «license: mit» y explica los prefijos «query: » / «passage: ».
    "MODEL_CARD.md": (URL_CARD, 497538, "0038de97aee16258cecbad7ffda4b4febd6953e747a00e0ddbc8e6ed241e9c1c"),
}
PREFIJO = {"consulta": "query: ", "documento": "passage: "}
MAX_TOKENS = 512
LICENCIA = """MIT License

multilingual-e5-small: Copyright (c) Microsoft Corporation (intfloat/multilingual-e5-small, «license: mit»).
Licence stated in MODEL_CARD.md (intfloat/multilingual-e5-small, front matter «license: mit»).
ONNX export used here: Xenova/multilingual-e5-small, int8-quantised (onnx/model_quantized.onnx).

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""

CACHE = Path.home() / ".cache" / "backlot-local"


def carpeta() -> Path:
    return Path(os.environ.get("BACKLOT_MODELOS") or CACHE / "modelos") / E5


def proveedor() -> str:
    if os.environ.get("BACKLOT_EMBED_OLLAMA", "").strip():
        return "ollama"
    p = os.environ.get("BACKLOT_EMBED", "e5").strip().lower()
    return p if p in ("e5", "ollama", "ninguno") else "e5"


# ── Descarga y verificación ─────────────────────────────────────────────────
def _sha256(ruta: Path) -> str:
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for trozo in iter(lambda: f.read(1 << 20), b""):
            h.update(trozo)
    return h.hexdigest()


def presente() -> bool:
    """Los archivos que hacen falta están y tienen el tamaño esperado (el SHA-256 se revisa al descargar)."""
    c = carpeta()
    return all((c / n).is_file() and (c / n).stat().st_size == ARCHIVOS[n][1] for n in ("model_quantized.onnx", "tokenizer.json"))


def descargar(eco=None, verificar: bool = True) -> bool:
    """Baja lo que falte (GET simple a Hugging Face, sin credenciales) y comprueba tamaño y SHA-256.
    Escribe en un .parcial y renombra solo si cuadra. Devuelve True si todo quedó en su sitio."""
    eco = eco or (lambda *_: None)
    c = carpeta()
    c.mkdir(parents=True, exist_ok=True)
    for nombre, (url, tamano, sha) in ARCHIVOS.items():
        destino = c / nombre
        if destino.is_file() and destino.stat().st_size == tamano and (not verificar or _sha256(destino) == sha):
            continue
        parcial = destino.with_suffix(destino.suffix + ".parcial")
        eco(f"  bajando {nombre} ({tamano / 1e6:.1f} MB)…")
        req = urllib.request.Request(url, headers={"User-Agent": "backlot-local"})
        with urllib.request.urlopen(req, timeout=60) as r, open(parcial, "wb") as f:
            while True:
                trozo = r.read(1 << 20)
                if not trozo:
                    break
                f.write(trozo)
        real = _sha256(parcial)
        if parcial.stat().st_size != tamano or real != sha:
            parcial.unlink(missing_ok=True)
            raise RuntimeError(f"{nombre}: tamaño o SHA-256 no coinciden ({real[:12]}…), se descartó")
        parcial.replace(destino)
    lic = c / "LICENSE"
    if not lic.is_file():
        lic.write_text(LICENCIA, encoding="utf-8")
    return presente()


_bajando = {"hilo": None, "t": 0.0}


def _descarga_en_segundo_plano() -> None:
    """Primera vez sin archivos: se bajan en otro hilo y, mientras tanto, todo usa el camino léxico."""
    if os.environ.get("BACKLOT_E5_DESCARGA", "1") == "0":
        return
    h = _bajando["hilo"]
    if (h and h.is_alive()) or time.time() - _bajando["t"] < 600:  # sin red: se reintenta cada 10 minutos
        return
    _bajando["t"] = time.time()

    def tarea():
        try:
            descargar()
        except Exception:
            pass

    _bajando["hilo"] = threading.Thread(target=tarea, name="backlot-e5-descarga", daemon=True)
    _bajando["hilo"].start()


# ── E5 con onnxruntime ──────────────────────────────────────────────────────
_cerrojo = threading.Lock()
_e5: dict = {}


def _cargar_e5() -> dict | None:
    if _e5.get("sesion"):
        return _e5
    if not presente():
        _descarga_en_segundo_plano()
        return None
    with _cerrojo:
        if _e5.get("sesion"):
            return _e5
        try:
            import onnxruntime as ort
            from tokenizers import Tokenizer
        except ImportError:
            return None
        t0 = time.time()
        c = carpeta()
        tok = Tokenizer.from_file(str(c / "tokenizer.json"))
        tok.enable_truncation(max_length=MAX_TOKENS)
        tok.no_padding()
        op = ort.SessionOptions()
        op.intra_op_num_threads = int(os.environ.get("BACKLOT_E5_HILOS") or min(4, os.cpu_count() or 2))
        op.inter_op_num_threads = 1
        op.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        op.log_severity_level = 3
        sesion = ort.InferenceSession(str(c / "model_quantized.onnx"), sess_options=op, providers=["CPUExecutionProvider"])
        _e5.update(tok=tok, entradas={i.name for i in sesion.get_inputs()}, carga=round(time.time() - t0, 2), sesion=sesion)
        return _e5


def _e5_lote(textos: list[str], tipo: str) -> np.ndarray | None:
    """Un texto por llamada a propósito: el ONNX int8 cuantiza las activaciones con una escala por tensor,
    así que en un lote con relleno cada vector depende de sus vecinos (coseno 0,994–0,998 contra el mismo
    texto solo). De a uno, el índice y la consulta dan exactamente el mismo vector, y cuesta ~3 ms por texto."""
    m = _cargar_e5()
    if not m:
        return None
    pref = PREFIJO.get(tipo, PREFIJO["consulta"])
    salida = np.zeros((len(textos), 384), dtype=np.float32)
    for i, t in enumerate(textos):
        enc = m["tok"].encode(pref + " ".join(str(t).split()))  # trunca a 512 tokens
        ids = np.array([enc.ids], dtype=np.int64)
        entradas = {"input_ids": ids, "attention_mask": np.ones_like(ids)}
        if "token_type_ids" in m["entradas"]:
            entradas["token_type_ids"] = np.zeros_like(ids)
        h = m["sesion"].run(None, entradas)[0]  # (1, t, 384): last_hidden_state
        salida[i] = h[0].mean(0)  # mean pooling (sin relleno, la máscara es toda 1)
    salida /= np.maximum(np.linalg.norm(salida, axis=1, keepdims=True), 1e-9)
    return salida


# ── Ollama (opcional, solo para comparar) ───────────────────────────────────
OLLAMA = "http://127.0.0.1:11434"
MODELOS_OLLAMA = ("paraphrase-multilingual", "bge-m3", "granite-embedding", "nomic-embed-text")
_ollama_visto = {"t": 0.0, "modelo": None}


def _ollama_modelo() -> str | None:
    elegido = os.environ.get("BACKLOT_EMBED_OLLAMA", "").strip()
    if elegido:
        return elegido
    if time.time() - _ollama_visto["t"] < 60:
        return _ollama_visto["modelo"]
    _ollama_visto.update(t=time.time(), modelo=None)
    try:
        with urllib.request.urlopen(OLLAMA + "/api/tags", timeout=1.5) as r:
            nombres = [m["name"] for m in json.load(r).get("models", [])]
        _ollama_visto["modelo"] = next((n for base in MODELOS_OLLAMA for n in nombres if n.split(":")[0] == base), None)
    except Exception:
        pass
    return _ollama_visto["modelo"]


def _ollama_lote(textos: list[str], modelo: str) -> np.ndarray | None:
    salida: list[list[float]] = []
    try:
        for i in range(0, len(textos), 16):  # lotes más grandes responden 400
            req = urllib.request.Request(OLLAMA + "/api/embed", data=json.dumps({"model": modelo, "input": textos[i:i + 16]}).encode(),
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                salida += json.load(r)["embeddings"]
    except Exception:
        return None
    a = np.asarray(salida, dtype=np.float32)
    return a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)


# ── API ─────────────────────────────────────────────────────────────────────
def modelo() -> str | None:
    """Nombre del modelo activo (va en todas las claves de caché) o None si no hay modelo denso."""
    p = proveedor()
    if p == "e5":
        return E5 if _cargar_e5() else None
    if p == "ollama":
        return _ollama_modelo()
    return None


def lote(textos: list[str], tipo: str = "documento") -> np.ndarray | None:
    """(n, d) float32 normalizados, o None sin modelo. tipo: "consulta" (lo que escribió la persona) o "documento"."""
    m = modelo()
    if not m or not textos:
        return None
    try:
        return _e5_lote(list(textos), tipo) if m == E5 else _ollama_lote(list(textos), m)
    except Exception:
        return None


@lru_cache(maxsize=4096)
def _uno(texto: str, tipo: str, m: str) -> tuple | None:
    a = lote([texto], tipo)
    return None if a is None else tuple(a[0].tolist())


def vector(texto: str, tipo: str = "consulta") -> np.ndarray | None:
    m = modelo()
    if not m:
        return None
    t = _uno(texto, tipo, m)
    return None if t is None else np.asarray(t, dtype=np.float32)


def matriz(textos: list[str], tipo: str, nombre: str) -> np.ndarray | None:
    """`lote` guardado en ~/.cache/backlot-local/<nombre>-<firma>.npy (firma = textos + tipo + modelo)."""
    m = modelo()
    if not m or not textos:
        return None
    firma = hashlib.sha1(("\n".join(textos) + "\0" + tipo + "\0" + m).encode()).hexdigest()[:16]
    ruta = CACHE / f"{nombre}-{firma}.npy"
    if ruta.is_file():
        try:
            a = np.load(ruta)
            if a.shape[0] == len(textos):
                return a
        except (OSError, ValueError):
            pass
    a = lote(textos, tipo)
    if a is None:
        return None
    ruta.parent.mkdir(parents=True, exist_ok=True)
    tmp = ruta.with_suffix(".tmp.npy")
    np.save(tmp, a)
    tmp.replace(ruta)
    return a


def centroides(grupos: dict[str, list[str]], tipo: str, nombre: str):
    """Para clasificar un texto corto entre pocas clases (dominio, objeto 3D, entorno): (centros, media, claves).
    Cada clase es el promedio de sus frases con los vectores centrados (menos la media de todas). E5 deja casi
    cualquier par de textos en coseno 0,8; esa parte común es la misma para todas las clases, y al restarla
    queda la diferencia que sí distingue una clase de otra. None si no hay modelo."""
    claves = list(grupos)
    textos = [t for k in claves for t in grupos[k]]
    dueno = np.array([i for i, k in enumerate(claves) for _ in grupos[k]])
    m = matriz(textos, tipo, nombre)
    if m is None:
        return None
    media = m.mean(0)
    c = m - media
    c /= np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-9)
    centros = np.stack([c[dueno == i].mean(0) for i in range(len(claves))])
    centros /= np.maximum(np.linalg.norm(centros, axis=1, keepdims=True), 1e-9)
    return centros, media, claves


def clasificar(texto: str, cent) -> list[tuple[str, float]] | None:
    """[(clase, similitud con su centroide)] de mayor a menor, con la consulta centrada igual que las clases."""
    if cent is None:
        return None
    q = vector(texto.strip()[:400], "consulta")
    if q is None:
        return None
    centros, media, claves = cent
    q = q - media
    s = centros @ (q / max(float(np.linalg.norm(q)), 1e-9))
    return sorted(((k, round(float(v), 4)) for k, v in zip(claves, s)), key=lambda x: x[1], reverse=True)


def estado() -> dict:
    return {"proveedor": proveedor(), "modelo": modelo(), "carpeta": str(carpeta()), "presente": presente(),
            "carga_s": _e5.get("carga")}


def precalcular(eco=None) -> dict:
    """Calcula y guarda en disco los vectores de los catálogos (ideas, dominios, objetos 3D, entornos), para que
    la primera petición después de arrancar no tenga que hacerlo. Los índices del recetario y de las escenas
    se compilan aparte (recetario/compilar.py, escenas/compilar.py)."""
    eco = eco or (lambda *_: None)
    from backlot.local import buscador, caracteristicas, modelos3d, semantica
    m = modelo()
    tiempos = {}
    for nombre, f in (("ideas", lambda: buscador._indice_denso(m)), ("dominios", lambda: semantica._prototipos(m)),
                      ("objetos 3D", lambda: modelos3d._prototipos(m)), ("entornos", lambda: caracteristicas._prototipos(m))):
        t = time.time()
        f()
        tiempos[nombre] = round(time.time() - t, 2)
        eco(f"  {nombre}: {tiempos[nombre]} s")
    return tiempos


if __name__ == "__main__":
    if "--descargar" in sys.argv:
        print(f"Modelo {E5} en {carpeta()}")
        ok = descargar(eco=print)
        print("listo" if ok else "faltan archivos")
        if ok and modelo():
            print("Vectores de los catálogos:")
            precalcular(eco=print)
        sys.exit(0 if ok else 1)
    print(json.dumps(estado(), ensure_ascii=False))
