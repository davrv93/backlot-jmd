"""Índice del recetario en tiempo de ejecución: busca el escenario precocido más
cercano al pedido (embedding denso local o, sin modelo denso, hashing) y lo convierte
en parámetros que los generadores de guion ya entienden. Los vectores densos salen
de vectores.py (multilingual-e5-small); sin ese modelo, el índice compilado no responde.
"""

from __future__ import annotations

import json
import math
import re
import threading
from functools import lru_cache

import numpy as np

from backlot.local import vectores
from backlot.local.buscador import STOP, normalizar, raiz, rasgos
from backlot.local.catalogo import POR_ID
from backlot.local.recetario.compilar import DATOS

_cerrojo = threading.Lock()
_estado: dict = {"firma": None}

# Palabras que dicen QUÉ video es, no DE QUÉ trata: no cuentan para el acierto léxico.
GENERICAS = set("""tutorial como hacer haz hazme quiero quisiera dame crea crear creame video videos render 3d top mimica mimicas quiz trivia
historia historias cuento cuentos cancion canciones frase frases telenovela novela promo promocion paso pasos preparar sobre para tipo
estilo corto corta bonito bonita lindo linda
nino ninos nina ninas chicos pequenos familia clase alumnos redes whatsapp tiktok reels instagram negocio fiesta""".split())
# Las audiencias («para niños», «para mi negocio») ya son contextos del recetario: no deben pesar como tema.
PESO_LEXICO = 0.25
# Coseno denso → escala de «denso» (la que usan fuerte() y armado.UMBRAL_RECETARIO): denso = (coseno − a) × b.
# E5 comprime los cosenos arriba (0,75–0,9 aun sin relación); esta recta lo lleva al rango en que se calibraron
# los umbrales con paraphrase-multilingual. Medido con el conjunto de prueba del README («Dense embeddings»).
ESCALA = {vectores.E5: (0.73, 4.0)}
# fuerte(): (mínimo sin palabras propias, [(denso, léxico), …]) por modelo. Los de paraphrase-multilingual quedan
# como estaban; los de E5 salen del conjunto de prueba (README, «Dense embeddings»).
FUERTE = {vectores.E5: (0.55, ((0.70, 0.40), (0.50, 0.80), (0.50, 0.95)))}
FUERTE_DEFECTO = (0.55, ((0.70, 0.50), (0.50, 0.80), (0.40, 0.95)))


def _tokens(texto: str) -> set[str]:
    """Palabras con tema, cortadas a 5 letras: «bíblica» = «biblia», «zapatillas» = «zapatilla»."""
    return {raiz(p)[:5] for p in normalizar(texto).split()
            if p not in STOP and p not in GENERICAS and len(p) > 2 and not any(c.isdigit() for c in p)}


def disponible() -> bool:
    return (DATOS / "escenarios.jsonl").is_file() and (DATOS / "vectores.npy").is_file()


def resumen() -> dict:
    ruta = DATOS / "resumen.json"
    return json.loads(ruta.read_text(encoding="utf-8")) if ruta.is_file() else {}


def _cargar() -> dict | None:
    if not disponible():
        return None
    r = resumen()
    with _cerrojo:
        if _estado.get("firma") == r.get("firma") and _estado.get("escenarios"):
            return _estado
        escenarios = [json.loads(l) for l in (DATOS / "escenarios.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
        vectores = np.load(DATOS / "vectores.npy").astype(np.float32)
        # Léxico por semilla (título, tema, descripción, claves y contenido) e IDF para el acierto de palabras raras.
        lexico: dict[str, set[str]] = {}
        for e in escenarios:
            if e["semilla"] not in lexico:
                idea = POR_ID.get(e["idea"], {})  # cada semilla hereda el vocabulario de su idea («bíblica», «fábula»)
                lexico[e["semilla"]] = _tokens(" ".join([e["titulo"], e["tema"], e["descripcion"], e.get("claves", ""),
                                                         idea.get("nombre", ""), idea.get("claves", ""),
                                                         json.dumps(e["contenido"], ensure_ascii=False)]))
        df: dict[str, int] = {}
        for toks in lexico.values():
            for t in toks:
                df[t] = df.get(t, 0) + 1
        n = len(lexico)
        invertido: dict[str, set[str]] = {}
        for sem, toks in lexico.items():
            for t in toks:
                invertido.setdefault(t, set()).add(sem)
        por_semilla: dict[str, list[int]] = {}
        for i, e in enumerate(escenarios):
            por_semilla.setdefault(e["semilla"], []).append(i)
        _estado.update(invertido=invertido, por_semilla=por_semilla)
        _estado.update(firma=r.get("firma"), escenarios=escenarios, vectores=vectores, modelo=r.get("modelo"),
                       por_id={e["id"]: i for i, e in enumerate(escenarios)},
                       categorias=np.array([e["categoria"] for e in escenarios]),
                       lexico=lexico, idf={t: math.log((n + 1) / (c + 1)) for t, c in df.items()}, idf_max=math.log(n + 1))
        return _estado


@lru_cache(maxsize=512)
def _consulta(texto: str, modelo: str) -> tuple | None:
    if modelo == "hashing-512":
        v = np.zeros(512, dtype=np.float32)
        for k, w in rasgos(texto).items():
            v[k % 512] += w * (1 if (k >> 9) & 1 else -1)
    else:
        if vectores.modelo() != modelo:
            return None  # el índice se compiló con otro modelo: no se mezclan espacios
        v = vectores.vector(texto, "consulta")
        if v is None:
            return None
    n = np.linalg.norm(v)
    return tuple(v / n) if n else None


def _acierto(est: dict, consulta: set[str], semilla: str) -> float | None:
    """Parte del pedido (ponderada por rareza) que aparece en la semilla. None si el pedido no trae palabras propias."""
    if not consulta:
        return None
    pesos = {t: est["idf"].get(t, est["idf_max"]) for t in consulta}
    total = sum(pesos.values())
    return sum(w for t, w in pesos.items() if t in est["lexico"][semilla]) / total if total else None


def buscar_detalle(texto: str, categorias: list[str] | None = None, k: int = 6, por_semilla: bool = True) -> list[dict]:
    """Escenarios más cercanos: embedding denso + acierto léxico de las palabras raras del pedido.
    Cada resultado: {"puntaje", "denso", "lexico", "escenario"}."""
    est = _cargar()
    if not est or not texto.strip():
        return []
    q = _consulta(texto.strip()[:400], est["modelo"])
    if q is None:
        return []
    sims = est["vectores"] @ np.array(q, dtype=np.float32)
    if est["modelo"] in ESCALA:
        a, b = ESCALA[est["modelo"]]
        sims = np.maximum((sims - a) * b, -0.99)  # -1 queda para lo que filtra la categoría
    if categorias:
        sims = np.where(np.isin(est["categorias"], categorias), sims, -1.0)
    consulta = _tokens(texto)
    # Candidatos por embedding y, además, las semillas que contienen las palabras raras del pedido
    # («Zaqueo» solo, el embedding no lo ubica). Después el acierto léxico reordena.
    orden = list(np.argsort(-sims)[: max(k * 40, 200)])
    raras = [t for t in consulta if t in est["invertido"] and len(est["invertido"][t]) <= 60]
    for sem in set().union(*(est["invertido"][t] for t in raras)) if raras else ():
        idx = est["por_semilla"][sem]
        orden.append(max(idx, key=lambda j: sims[j]))
    vistos: dict[str, dict] = {}
    for i in orden:
        if sims[i] <= -1:
            break
        e = est["escenarios"][int(i)]
        clave = e["semilla"] if por_semilla else e["id"]
        if clave in vistos:
            continue
        lx = _acierto(est, consulta, e["semilla"])
        vistos[clave] = {"puntaje": round(float(sims[i]) + PESO_LEXICO * (lx or 0.0), 4), "denso": round(float(sims[i]), 4),
                         "lexico": None if lx is None else round(lx, 3), "escenario": e}
    return sorted(vistos.values(), key=lambda r: -r["puntaje"])[:k]


def buscar(texto: str, categorias: list[str] | None = None, k: int = 6, por_semilla: bool = True) -> list[tuple[float, dict]]:
    return [(r["puntaje"], r["escenario"]) for r in buscar_detalle(texto, categorias, k, por_semilla)]


def fuerte(r: dict) -> bool:
    """¿El escenario corresponde a lo pedido como para proponerlo primero?"""
    sin_tema, pares = FUERTE.get(_estado.get("modelo") or "", FUERTE_DEFECTO)
    if r["lexico"] is None:  # pedido sin tema propio («una canción»): el precocido es mejor punto de partida
        return r["denso"] >= sin_tema
    # Un nombre propio suelto («Zaqueo») apenas mueve el embedding, pero si está entero en la semilla, es ella.
    return any(r["denso"] >= d and r["lexico"] >= lx for d, lx in pares)


def obtener(escenario_id: str) -> dict | None:
    if str(escenario_id).startswith("ia-"):  # guion escrito con DeepSeek, guardado en ~/.cache/backlot-local/ia
        from backlot.local import ia_guion
        return ia_guion.obtener(escenario_id)
    est = _cargar()
    if not est:
        return None
    i = est["por_id"].get(escenario_id)
    return est["escenarios"][i] if i is not None else None


def _negrita(titulo: str, tema: str) -> str:
    """Resalta el tema dentro del título, como hacen las plantillas."""
    m = re.search(re.escape(tema), titulo, re.I) if tema else None
    return titulo[: m.start()] + "<b>" + titulo[m.start(): m.end()] + "</b>" + titulo[m.end():] if m else titulo


def parametros(esc: dict) -> dict:
    """Escenario → parámetros para guion.planear (lo mismo que extraería reglas.py, pero ya resuelto)."""
    fam = POR_ID[esc["idea"]]["familia"]
    c = esc["contenido"]
    p: dict = {
        "tema": esc["tema"], "titulo_fijo": _negrita(esc["titulo"], esc["tema"]), "formato": esc["formato"],
        "paleta": esc["paleta"], "mood": esc["musica"], "escenario": esc["id"],
        "cierre_fijo": c.get("cierre") or c.get("cta") or esc.get("cierre_contexto"),
    }
    if fam == "tutorial":
        p["pasos_fijos"] = c["pasos"]
    elif fam == "top":
        p["items"] = c["items"]
    elif fam == "mimica":
        p["banco"] = [tuple(x) for x in c["palabras"]]
    elif fam == "cancion":
        letra = [c["estrofas"][0], c["coro"]]
        if len(c["estrofas"]) > 1:
            letra += [c["estrofas"][1], c["coro"]]
        p["letra"] = letra
    elif fam == "novela":
        p.update(A=c["personajes"][0], B=c["personajes"][1], lugar=c["lugar"], narracion_fija=c["narracion"],
                 dialogos=[tuple(d) for d in c["dialogos"]], giro_fijo=c["giro"])
    elif fam == "cuento":
        p["partes"] = [tuple(x) for x in c["partes"]]
        p["moraleja_fija"] = c["moraleja"]
    elif fam == "render":
        from backlot.local import caracteristicas
        r = caracteristicas.extraer(c.get("aspecto") or "")
        p.update(modelo3d=c["objeto"], aspecto=r["aspecto"], caracteristicas=r["etiquetas"], items=c["rasgos"])
    elif fam == "promo":
        p["titulo_fijo"] = c["gancho"]
        p["items"] = c["beneficios"]
    elif fam == "datos":
        p["cifras"] = [tuple(x) for x in c["cifras"]]
    elif fam == "quiz":
        p["preguntas"] = [tuple(x) for x in c["preguntas"]]
    elif fam == "frase":
        p["items"] = c["lineas"]
        p["autor"] = c.get("autor", "")
    elif fam == "cine":
        p["cine_fijo"] = c["cine"]  # biblia + escenas de DeepSeek, ya validadas (ia_guion.escribir)
        p.pop("titulo_fijo", None)
    return p
