"""Puesta en escena de los cuentos: cada historia (bíblica o cuento) → una secuencia de tomas 3D con reparto.

    armar(semilla, variacion=0)  →  {"tomas": [...], "reparto": {...}, "pendientes": [...], "faltan_piezas": [...]}
    datos_toma(puesta, i)        →  datos.escena de la toma i (la tupla de ESCENAS.md + el grafo con todo el reparto)

Cada parte del cuento es una toma. Para cada una se decide, sin IA de pago:
- el lugar de la puesta (campo, montana, desierto, mar, playa, rio, lago, ciudad_antigua, interior_casa): reglas sobre el
  texto, luego lo de la toma anterior, luego lo que dicen título, tema y claves, y al final la clase más cercana con
  los vectores E5 de vectores.py (si hay modelo);
- la hora y el clima (lo dicho en el texto; si no, el día, y la variación puede cambiarlo);
- el reparto: personajes con nombre (léxico bíblico con sexo, edad y ropa: Noé adulto mayor, David niño pastor, Ester
  reina…), papeles sin nombre (pastores, discípulos, la gente), animales con su cantidad y objetos (piezas 3D);
- un gesto por personaje (camina, mira, habla, abraza, carga, señala, ora, levanta los brazos, duerme), del verbo más
  cercano a su nombre, y una conducta por animal;
- la cámara y una línea de narración (el texto de la parte), más el diálogo citado si lo hay.

Las 40 historias más conocidas tienen su puesta escrita a mano (puesta_curadas.py); el resto sale de las reglas.

Actores que el 3D todavía no sabe dibujar (los nuevos de gramatica.ACTORES mientras actores-3d.js no los tenga):
el animal quieto va como pieza (assets/js/piezas), el que se mueve o protagoniza va con el actor más parecido
(«tupla» en el grafo), y el bebé se deja fuera; todo queda en «pendientes» y en «faltan_piezas».

Reglas para niños: nada de violencia a la vista (Goliat cae fuera de cuadro, los leones están tranquilos, en el diluvio
se ve el arca bajo la lluvia), ni espíritus, ni terror, ni cerdos, ni joyas o aretes, ni armas.
"""

from __future__ import annotations

import hashlib
import json
import random
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from backlot.local.recetario import puesta_datos as D

VERSION = 1
IDEAS = ("cue-biblia", "cue-infantil", "cue-dormir", "cue-leyenda", "cue-fabula", "cue-mito")
LUGARES = ("campo", "montana", "desierto", "mar", "playa", "rio", "lago", "ciudad_antigua", "interior_casa")
MAX_PERSONAS = 3   # entradas de personas por toma (una entrada puede ser un grupo: «los discípulos» × 3)
MAX_ANIMALES = 2
MAX_REBANO = 20
MAX_GRUPO = 8      # personas de un grupo («siete hijos de Isaí»): el 3D dibuja hasta 8 extras en alta
NUM_PERSONAS = {"dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10, "once": 11, "doce": 12}
GRUPO_TEXTO = re.compile(r"\b(\d+|" + "|".join(NUM_PERSONAS) + r")\s+(?:\w+\s+)?(?:hijos|hijas|hermanos|hermanas|discipulos|apostoles|hombres|mujeres|"
                         r"pastores|sabios|magos|reyes|soldados|espias|amigos|amigas|ninos|ninas|jovenes|ancianos|sacerdotes|leprosos|personas)\b")
BASTONES = ("cayado", "baston", "vara")    # animales de un grupo («cien ovejas»): el 3D anima los primeros e instancia el resto
MAX_OBJETOS = 4
AMBIGUOS = {"jose", "jose_nt", "maria", "miriam", "ana", "ana_profetisa", "juan_bautista", "juan"}
# Sin nadie en toda la historia (los días de la creación, un salmo del cielo): animales del lugar, para que haya reparto.
FAUNA = {"campo": ("oveja", 3, "come"), "montana": ("cabra", 2, "come"), "desierto": ("camello", 2, "camina"), "mar": ("delfin", 2, "nada"),
         "playa": ("pajaro", 3, "vuela"), "rio": ("pato", 2, "nada"), "lago": ("pato", 2, "nada")}
JS = Path(__file__).resolve().parents[3] / "tools" / "video" / "templates" / "estudio-local" / "assets" / "js"
PIEZAS = JS / "piezas" / "catalogo.json"


# ── Utilidades ──────────────────────────────────────────────────────────────
def _n(texto: str) -> str:
    """minúsculas sin tildes (la ñ queda n), espacios simples."""
    t = unicodedata.normalize("NFD", str(texto or "").lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


def _semilla(*partes) -> int:
    return int(hashlib.sha1("|".join(str(p) for p in partes).encode()).hexdigest()[:8], 16)


@lru_cache(maxsize=1)
def piezas() -> frozenset:
    """Ids de las piezas 3D que existen (catalogo.json)."""
    try:
        return frozenset(p["id"] for p in json.loads(PIEZAS.read_text(encoding="utf-8"))["piezas"])
    except (OSError, ValueError, KeyError):
        return frozenset()


@lru_cache(maxsize=1)
def _objeto_de_pieza() -> dict:
    from backlot.local.escenas import objetos as O
    return {v["pieza"]: k for k, v in O.POR_ID.items() if v.get("pieza")}


def _mtimes() -> tuple:
    try:
        # Not the «._nombre.js» files macOS leaves when a folder is copied with tar: they are binary, and one of them
        # in the students' image made every story request fail with a 500 (27-11-2026).
        return tuple(sorted((p.name, p.stat().st_mtime_ns) for p in JS.glob("*.js") if not p.name.startswith(".")))
    except OSError:
        return ()


@lru_cache(maxsize=4)
def _actores_js(firma: tuple) -> frozenset:
    """Actores que el 3D sabe dibujar hoy: los métodos «id(m1, m2, e)» de los módulos de actores."""
    ids = set()
    for nombre, _ in firma:
        try:
            texto = (JS / nombre).read_text(encoding="utf-8")
        except (OSError, ValueError):  # ValueError: a file that is not text
            continue
        ids |= set(re.findall(r"^\s*([a-z_]+)\s*(?::\s*(?:function\s*)?)?\(\s*m1\s*,\s*m2\b", texto, re.M))
    return frozenset(ids)


def listo(actor: str) -> bool:
    """¿Ese actor existe en la gramática y el 3D ya lo dibuja? (si no se pueden leer los .js, basta la gramática)."""
    from backlot.local.escenas import gramatica as G
    if actor not in G.ACTORES:
        return False
    js = _actores_js(_mtimes())
    return not js or actor in js


# ── Léxicos compilados ──────────────────────────────────────────────────────
@lru_cache(maxsize=1)
def _lex() -> dict:
    pz = piezas()
    ok = lambda p: not pz or p in pz  # noqa: E731
    return {
        "personajes": [(ref, nom, s, e, r, re.compile(pat), t) for ref, nom, s, e, r, pat, t in D.PERSONAJES],
        "papeles": [(ref, nom, s, e, r, re.compile(pat), n) for ref, nom, s, e, r, pat, n in D.PAPELES],
        "animales": [(re.compile(pat), a, nom, pieza if pieza and ok(pieza) else None, sust, color)
                     for pat, a, nom, pieza, sust, color in D.ANIMALES],
        "objetos": [(re.compile(pat), p, d) for pat, p, d in D.OBJETOS if ok(p)],
        "lugares": [(re.compile(pat), l) for pat, l in D.LUGARES],
        "gestos": [(re.compile(pat), g) for pat, g in D.VERBOS_GESTO],
        "conductas": [(re.compile(pat), c) for pat, c in D.VERBOS_CONDUCTA],
        "horas": [(re.compile(pat), h) for pat, h in D.HORAS],
        "climas": [(re.compile(pat), c) for pat, c in D.CLIMAS],
        "hoy": re.compile(D.HOY), "no_dibujar": re.compile(D.NO_DIBUJAR), "prohibido": re.compile(D.OBJETO_PROHIBIDO),
        "llama": re.compile(D.LLAMA_ANIMAL), "mencion": re.compile(D.MENCION),
    }


# ── Lugar con E5 (solo si las reglas no dicen nada) ─────────────────────────
@lru_cache(maxsize=1)
def _centros_lugar():
    try:
        from backlot.local import vectores
        return vectores.centroides(D.PROTO_LUGAR, "documento", "puesta-lugares")
    except Exception:  # noqa: BLE001 — sin modelo, solo reglas
        return None


_PRE: dict = {}  # texto → vector E5 «consulta» ya calculado en lote (precalcular)


def precalcular(textos: list[str]) -> int:
    """Vectores E5 de muchos textos de una vez (y guardados en ~/.cache), para armar cientos de puestas sin pedirlos
    uno por uno. Devuelve cuántos quedaron listos (0 sin modelo)."""
    try:
        from backlot.local import vectores
        lista = sorted({str(t).strip()[:400] for t in textos if str(t).strip()} - set(_PRE))
        if not lista:
            return 0
        m = vectores.matriz(lista, "consulta", "puesta-textos")
    except Exception:  # noqa: BLE001
        return 0
    if m is None:
        return 0
    _PRE.update(zip(lista, m))
    return len(lista)


def precalcular_todo() -> int:
    """Los textos de todas las historias bíblicas y de los cuentos (título + descripción y cada parte)."""
    from backlot.local.recetario import biblia
    textos = []
    semillas = [biblia.semilla(h["id"]) for h in biblia.historias()]
    try:
        semillas += [s for s in json.loads((biblia.CARPETA / "cuento.json").read_text(encoding="utf-8"))["semillas"] if s.get("idea") in IDEAS]
    except (OSError, ValueError, KeyError):
        pass
    for s in semillas:
        textos.append(f"{s.get('titulo', '')}. {s.get('descripcion', '')}")
        textos += [p[0] if isinstance(p, (list, tuple)) else str(p) for p in s.get("partes") or []]
    return precalcular(textos)


@lru_cache(maxsize=4096)
def lugar_e5(texto: str) -> str | None:
    """La clase de lugar más cercana con E5, solo si se separa de la segunda (margen 0,03)."""
    cent = _centros_lugar()
    if cent is None or not (texto or "").strip():
        return None
    try:
        from backlot.local import vectores
        clave = texto.strip()[:400]
        if clave in _PRE:
            import numpy as np
            centros, media, claves = cent
            q = _PRE[clave] - media
            sims = centros @ (q / max(float(np.linalg.norm(q)), 1e-9))
            r = sorted(((k, float(v)) for k, v in zip(claves, sims)), key=lambda x: x[1], reverse=True)
        else:
            r = vectores.clasificar(texto, cent)
    except Exception:  # noqa: BLE001
        return None
    if not r or len(r) < 2 or r[0][1] - r[1][1] < 0.03 or r[0][1] < 0.15:
        return None
    return r[0][0]


# ── Lectura del texto ───────────────────────────────────────────────────────
def _lugar_reglas(t: str) -> str | None:
    """El lugar que el texto nombra primero («En las alturas de Puno… soñaba con el mar» → el monte)."""
    mejor = None
    for orden, (patron, lugar) in enumerate(_lex()["lugares"]):
        m = patron.search(t)
        if m and (mejor is None or (m.start(), orden) < mejor[0]):
            mejor = ((m.start(), orden), lugar)
    return mejor[1] if mejor else None


def _hora(t: str) -> str | None:
    for patron, h in _lex()["horas"]:
        if patron.search(t):
            return h
    return None


def _clima(t: str) -> str | None:
    for patron, c in _lex()["climas"]:
        if patron.search(t):
            return c
    return None


def _gesto_en(t: str, desde: int = 0, hasta: int | None = None) -> str | None:
    """El gesto del primer verbo que aparece en t[desde:hasta] (el más cercano al nombre)."""
    tramo = t[desde: hasta]
    mejor = None
    for patron, g in _lex()["gestos"]:
        m = patron.search(tramo)
        if m and (mejor is None or m.start() < mejor[0]):
            mejor = (m.start(), g)
    return mejor[1] if mejor else None


def _conducta_en(t: str, desde: int = 0, hasta: int | None = None) -> str | None:
    tramo = t[desde: hasta]
    mejor = None
    for patron, c in _lex()["conductas"]:
        m = patron.search(tramo)
        if m and (mejor is None or m.start() < mejor[0]):
            mejor = (m.start(), c)
    return mejor[1] if mejor else None


def _cantidad_antes(t: str, ini: int, defecto: int) -> int:
    previo = t[max(0, ini - 30): ini]
    # sólo cuenta animales: el 3D dibuja rebaños de hasta MAX_REBANO (los primeros animados, el resto instanciado)
    numeros = {"dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10, "doce": 12,
               "cien": MAX_REBANO, "mil": MAX_REBANO, "miles": MAX_REBANO, "muchos": 8, "muchas": 8, "varios": 3, "varias": 3, "unos": 2, "unas": 2}
    m = re.search(r"\b(\d+|" + "|".join(numeros) + r")\s+(?:\w+\s+)?$", previo)
    if m:
        w = m.group(1)
        return max(1, min(MAX_REBANO, int(w) if w.isdigit() else numeros[w]))
    if re.search(r"\bde dos en dos\b", t):
        return 2
    return defecto


def dialogo(texto: str) -> list[str]:
    """Lo que se dice entre comillas («…») o tras «dijo:», sin las comillas."""
    salida = [x.strip() for x in re.findall(r"«([^»]{3,200})»", texto or "")]
    if not salida:
        m = re.search(r"(?:dijo|respondió|preguntó|exclamó|gritó|contestó)(?: [^:.]{0,30})?:\s*(.{3,200}?)(?:$|(?<=[.!?])\s)", texto or "")
        if m:
            salida = [m.group(1).strip()]
    return salida[:2]


# ── Reparto de toda la historia ─────────────────────────────────────────────
def _personaje(ref: str, nombre: str, sexo: str, edad: str, ropa: str, cantidad: int = 1) -> dict:
    return {"ref": ref, "nombre": nombre, "sexo": sexo, "edad": edad, "ropa": ropa, "cantidad": cantidad}


def _edad_en_historia(ref: str, p: dict, todo: str) -> dict:
    """Ajustes de edad y ropa que dependen de la historia (David pastorcito o rey, Jesús bebé, niño o adulto…)."""
    p = dict(p)
    if ref == "david":
        if re.search(r"\brey david\b|\bdavid,? (?:el )?rey\b|\brey de todo israel\b|\bsalomon\b|\btemplo\b|\btrono\b|\bel rey\b", todo) \
                and not re.search(r"\bpastorcito\b|\bgoliat\b|\bgigante\b", todo):
            p.update(edad="adulto", ropa="tunica_real")
        elif re.search(r"\bpastor\w*|\bovejas\b|\bgoliat\b|\bgigante\b|\barpa\b|\bel menor\b|\bnino\b|\bjoven pastor\b", todo):
            p.update(edad="nino")
    elif ref == "jesus":
        if re.search(r"\bpesebre\b|\bnacio\b|\bnacimiento\b|\bpanales\b|\bbebe\b|\brecien nacido\b|\bhuida\b|\bal nino\b|\bel nino\b(?! con cinco)|\bniño jesus\b|\bnino jesus\b", todo) \
                and not re.search(r"\bdoce anos\b", todo):
            p.update(edad="bebe")
        elif re.search(r"\bdoce anos\b|\bjesus nino\b", todo):
            p.update(edad="nino")
    elif ref == "moises":
        if re.search(r"\bcanast\w*|\bbebe\b|\bbebito\b|\bjuncos\b|\bhija del faraon\b", todo):
            p.update(edad="bebe")
        elif re.search(r"\bochenta anos\b|\bnebo\b|\banciano\b", todo):
            p.update(edad="mayor")
    elif ref == "samuel" and re.search(r"\bnino samuel\b|\bpequeno samuel\b|\bel nino\b|\bdios llama a samuel\b|\bsamuel servia\b|\befod\b", todo):
        p.update(edad="nino")
    elif ref == "isaac" and re.search(r"\bmuchacho\b|\bnino\b|\bhijo de la risa\b|\bmoriah\b|\blena\b|\bnacio\b", todo):
        p.update(edad="nino")
    elif ref == "jose":
        if re.search(r"\bgobernador\b|\bperdona\b|\bperdono\b|\babrazan\b|\bconsuela\b|\bvive todavia\b|\bbenjamin\b", todo):
            p.update(edad="adulto", ropa="tunica_real")
    elif ref == "juan_bautista" and re.search(r"\bnacio\b|\bbebe\b|\bnacimiento\b", todo) and not re.search(r"\bbautiz", todo):
        p.update(edad="bebe")
    elif ref == "daniel" and re.search(r"\bleones\b|\bdario\b|\bpor su pueblo\b", todo):
        p.update(edad="adulto")
    return p


def _buscar_personas(t: str, testamento: str) -> list[tuple[int, int, dict]]:
    """[(inicio, fin, personaje)] en el orden del texto; los nombres propios tapan a los papeles que pisan."""
    hallados: list[tuple[int, int, dict]] = []
    tomados: list[tuple[int, int]] = []
    vistos: set[str] = set()

    def libre(a: int, b: int) -> bool:
        return all(b <= x or a >= y for x, y in tomados)

    mencion = _lex()["mencion"]
    for ref, nom, s, e, r, patron, tes in _lex()["personajes"] if testamento != "cuento" else ():
        if ref in AMBIGUOS and tes and testamento and tes != testamento:
            continue  # José, María y Ana son otros en cada testamento; los demás nombres valen en los dos
        for m in patron.finditer(t):
            if libre(m.start(), m.end()):
                tomados.append((m.start(), m.end()))
                if mencion.search(t[max(0, m.start() - 30): m.start()]):
                    continue  # «creyó en Jesús»: lo nombran, no está
                if ref not in vistos:
                    hallados.append((m.start(), m.end(), _personaje(ref, nom, s, e, r)))
                    vistos.add(ref)
    for ref, nom, s, e, r, patron, n in _lex()["papeles"]:
        for m in patron.finditer(t):
            if libre(m.start(), m.end()):
                tomados.append((m.start(), m.end()))
                if ref not in vistos:
                    hallados.append((m.start(), m.end(), _personaje(ref, nom, s, e, r, n)))
                    vistos.add(ref)
    return sorted(hallados, key=lambda x: x[0])


def _buscar_animales(t: str, biblia: bool) -> list[tuple[int, int, dict]]:
    salida, vistos, tomados = [], set(), []
    no = _lex()["no_dibujar"]
    for patron, a, nom, pieza, sust, color in _lex()["animales"]:
        for m in patron.finditer(t):
            if any(not (m.end() <= x or m.start() >= y) for x, y in tomados) or no.search(t[m.start(): m.end()]):
                continue
            if re.search(r"(?:quedaba|restos|cadaver|cuerpo)\s+(?:de\s+)?(?:del?|la|el)?\s*$", t[max(0, m.start() - 25): m.start()]):
                tomados.append((m.start(), m.end()))
                continue  # «en lo que quedaba del león»: no se dibuja
            tomados.append((m.start(), m.end()))
            clave = (a, pieza)
            if clave in vistos:
                continue
            vistos.add(clave)
            cria = bool(re.search(r"corder|pollit|patit|cachorr|cabrit|leoncit|osit|conejit|gatit|perrit|pajarit|ovejit", m.group(0)))
            salida.append((m.start(), m.end(), {"tipo": a, "nombre": nom, "pieza": pieza, "sustituto": sust, "color": color, "cria": cria}))
    if not biblia:
        for m in _lex()["llama"].finditer(t):
            if ("llama", None) not in vistos:
                vistos.add(("llama", None))
                salida.append((m.start(), m.end(), {"tipo": "llama", "nombre": "la llama", "pieza": None, "sustituto": None, "color": None, "cria": False}))
    return sorted(salida, key=lambda x: x[0])


def fila_animal(clave: str) -> dict | None:
    """La fila del léxico de animales para un id o un nombre escrito a mano (cordero, carnero, cuervo, ballena…)."""
    texto = {"cordero": "corderito", "oveja": "ovejas"}.get(clave, clave)
    filas = _lex()["animales"]
    for patron, a, nom, pieza, sust, color in filas:
        if patron.search(texto):
            return {"tipo": a, "nombre": nom, "pieza": pieza, "sustituto": sust, "color": color, "cria": clave == "cordero"}
    for patron, a, nom, pieza, sust, color in filas:
        if a == clave:
            return {"tipo": a, "nombre": nom, "pieza": pieza, "sustituto": sust, "color": color, "cria": False}
    return None


def _buscar_objetos(t: str) -> list[tuple[str, str | None]]:
    if _lex()["prohibido"].search(t):
        t = _lex()["prohibido"].sub(" ", t)
    salida, vistos = [], set()
    for patron, pieza, donde in _lex()["objetos"]:
        if pieza not in vistos and patron.search(t):
            vistos.add(pieza)
            salida.append((pieza, donde))
    # una sola versión del arca: si flota, no está en tierra
    if "arca_flotando" in vistos:
        salida = [x for x in salida if x[0] != "arca_noe"]
    return salida


# ── Armado ──────────────────────────────────────────────────────────────────
def _meta(semilla: dict) -> dict:
    """Lo que la puesta necesita de una semilla del recetario (o de un cuento armado con otras partes)."""
    from backlot.local.recetario import biblia
    idea = semilla.get("idea") or "cue-infantil"
    ref = biblia.referencia(semilla.get("moraleja", "")) if idea == "cue-biblia" else None
    testamento = ""
    if ref:
        try:
            c = biblia.citas(ref)[0]
            testamento = "antiguo" if biblia.ORDEN[c["libro"]] < biblia.ORDEN["Mateo"] else "nuevo"
        except (ValueError, KeyError):
            testamento = ""
    epoca = "antigua" if idea == "cue-biblia" else ("andina" if idea in ("cue-leyenda", "cue-mito") else "moderna")
    return {"id": semilla.get("id") or _n(semilla.get("titulo", ""))[:40], "idea": idea, "titulo": semilla.get("titulo", ""),
            "tema": semilla.get("tema", ""), "descripcion": semilla.get("descripcion", ""), "claves": semilla.get("claves", ""),
            "partes": [p[0] if isinstance(p, (list, tuple)) else str(p) for p in semilla.get("partes") or []],
            "referencia": ref or "", "testamento": testamento if idea == "cue-biblia" else "cuento", "epoca": epoca, "biblia": idea == "cue-biblia"}


def _tono(ref: str, ropa: str, variacion: int, sem: int) -> str:
    if ref in D.COLOR_FIJO and not variacion:
        return D.COLOR_FIJO[ref]
    tonos = D.TONOS_REAL if ropa == "tunica_real" else (D.TONOS_MODERNA if ropa == "moderna" else D.TONOS_TUNICA)
    return tonos[(_semilla(ref, sem) + variacion * 3) % len(tonos)]


def _ropa_epoca(ropa: str, epoca: str) -> str:
    return "moderna" if epoca == "moderna" else ropa


def armar(semilla: dict, variacion: int = 0) -> dict:
    """La puesta en escena de una semilla de cuento (bíblico o no). Determinista: misma semilla y variación, misma puesta."""
    from backlot.local.recetario import puesta_curadas
    meta = _meta(semilla)
    curada = puesta_curadas.CURADAS.get(meta["id"])
    sem = _semilla(meta["id"])
    rng = random.Random(sem + 7919 * int(variacion or 0))
    todo = _n(" ".join([meta["titulo"], meta["tema"], meta["descripcion"], meta["claves"]] + meta["partes"]))
    titulo_n = _n(f"{meta['titulo']} {meta['tema']}")

    # Reparto de toda la historia: quién aparece y cuántas veces (el título cuenta doble).
    cuenta: dict[str, float] = {}
    reparto: dict[str, dict] = {}
    for texto, peso in [(titulo_n, 2.0)] + [(_n(x), 1.0) for x in meta["partes"]]:
        for _, _, p in _buscar_personas(texto, meta["testamento"]):
            reparto.setdefault(p["ref"], p)
            cuenta[p["ref"]] = cuenta.get(p["ref"], 0) + peso
    for ref in list(reparto):
        p = _edad_en_historia(ref, reparto[ref], todo)
        p["ropa"] = _ropa_epoca(p["ropa"], meta["epoca"])
        if meta["idea"] in ("cue-leyenda", "cue-mito") and p["ropa"] == "tunica":
            p["ropa"] = "tunica"  # ropa andina antigua (unku): la misma túnica larga
        p["color_ropa"] = _tono(ref, p["ropa"], variacion, sem)
        reparto[ref] = p
    nombrados = [r for r in cuenta if not any(r == x[0] for x in D.PAPELES)]
    protagonista = max(nombrados or list(cuenta), key=lambda r: (cuenta[r], -list(cuenta).index(r))) if cuenta else None

    # Cuentos de animales («La llamita que quería ver el mar», «El cóndor orgulloso…»): el animal del título protagoniza,
    # y «su mamá», «sus amigos» son de su especie, no personas.
    animal_prota = None
    if not meta["biblia"] and not re.search(r"\bnin[oa]s?\b|\bprincesa\b|\bpastor\w*|\bpescador\w*|\babuel\w*|\bhombre\b|\bmujer\b|\bjoven\b", titulo_n):
        hall = _buscar_animales(titulo_n, False)
        if hall:
            animal_prota = hall[0][2]
            protagonista = None
    if curada:
        tomas = puesta_curadas.tomas(curada, meta, reparto, rng, variacion)
    else:
        tomas = _tomas_por_reglas(meta, reparto, protagonista, rng, variacion, animal_prota)
    if not curada and not any(t["personas"] or t["animales"] for t in tomas):
        for t in tomas:
            if t["lugar"] in ("ciudad_antigua", "interior_casa"):
                reparto.setdefault("gente", {**_personaje("gente", "la gente", "m", "adulto", _ropa_epoca("tunica", meta["epoca"]), 3),
                                             "color_ropa": _tono("gente", _ropa_epoca("tunica", meta["epoca"]), variacion, sem)})
                t["personas"] = [{"ref": "gente", "gesto": "mira", "cantidad": 3}]
            else:
                tipo, n, conducta = FAUNA[t["lugar"]]
                fila = fila_animal(tipo)
                if fila:
                    t["animales"] = [{**fila, "cantidad": n, "conducta": conducta, "relleno": True}]
    for k, toma in enumerate(tomas):
        toma["parte"] = k
        toma["texto"] = meta["partes"][k] if k < len(meta["partes"]) else toma.get("texto", "")
        toma.setdefault("dialogo", dialogo(toma["texto"]))
    puesta = {"version": VERSION, "id": meta["id"], "idea": meta["idea"], "epoca": meta["epoca"], "curada": bool(curada),
              "variacion": int(variacion or 0), "protagonista": protagonista, "reparto": reparto, "tomas": tomas,
              "referencia": meta["referencia"]}
    _resolver_como(puesta)
    return puesta


FAMILIARES = {"mama", "papa", "abuela", "abuelo", "hermanos", "hermana", "hermano", "amigos", "nino", "nina", "ninos", "familia", "esposa",
              "hombre", "mujer", "gente"}


def _tomas_por_reglas(meta: dict, reparto: dict, protagonista: str | None, rng: random.Random, variacion: int,
                      animal_prota: dict | None = None) -> list[dict]:
    lugar_historia = _lugar_reglas(_n(f"{meta['titulo']} {meta['tema']} {meta['descripcion']}")) or lugar_e5(
        f"{meta['titulo']}. {meta['descripcion']}")
    tomas: list[dict] = []
    previa: dict | None = None
    for i, texto in enumerate(meta["partes"]):
        t = _n(texto)
        hoy = bool(_lex()["hoy"].search(t)) and meta["biblia"]
        # Lugar: la parte, la toma anterior, la historia, E5, el campo.
        lugar = _lugar_reglas(t)
        fuente_lugar = "texto" if lugar else ""
        if not lugar and previa and not hoy:
            lugar, fuente_lugar = previa["lugar"], "anterior"
        if not lugar:
            lugar = lugar_historia or lugar_e5(texto)
            fuente_lugar = "historia" if lugar else ""
        if not lugar:
            lugar, fuente_lugar = "campo", "defecto"
        # Hora y clima: lo dicho; si no, el día (o la hora de la toma anterior si es la misma escena).
        hora = _hora(t)
        fuente_hora = "texto" if hora else "defecto"
        if not hora and previa and previa["lugar"] == lugar and previa["fuentes"]["hora"] in ("texto", "anterior", "historia") \
                and previa["hora"] == "noche" and not re.search(r"\bdia\b|\bmanana\b|\bsol\b", t):
            hora, fuente_hora = previa["hora"], "anterior"
        if not hora and meta["idea"] == "cue-dormir":
            hora, fuente_hora = "noche", "historia"  # cuento para dormir: de noche, salvo que el texto diga otra cosa
        hora = hora or "dia"
        clima = _clima(t) or "despejado"

        # Personas: las nombradas en la parte; si nadie, el protagonista de la historia.
        personas = []
        for ini, fin, p in _buscar_personas(t, meta["testamento"]):
            ref = p["ref"]
            base = reparto.get(ref) or p
            gesto = _gesto_en(t, fin, min(len(t), fin + 70)) or _gesto_en(t, max(0, ini - 40), ini)
            personas.append({"ref": ref, "gesto": gesto, "cantidad": base.get("cantidad", 1), "_ini": ini})
        if hoy:  # la vida de hoy: un niño o una niña; en una historia de la Biblia, con túnica (nada del siglo XXI en escena)
            ref = "nina_hoy" if rng.random() < 0.5 else "nino_hoy"
            ropa_hoy = "tunica" if meta["biblia"] else "moderna"
            reparto.setdefault(ref, {"ref": ref, "nombre": "una niña" if ref == "nina_hoy" else "un niño", "sexo": "f" if ref == "nina_hoy" else "m",
                                     "edad": "nino", "ropa": ropa_hoy, "cantidad": 1, "color_ropa": _tono(ref, ropa_hoy, variacion, i)})
            personas = [{"ref": ref, "gesto": _gesto_en(t) or "mira", "cantidad": 1, "_ini": 0}]
            lugar, fuente_lugar = ("interior_casa" if re.search(r"\bcasa\b|\bcuarto\b|\bpantalla\b|\bjuguetes?\b|\bcelular\b", t) else "campo"), "texto"
        if not personas and protagonista and protagonista in reparto:
            personas = [{"ref": protagonista, "gesto": None, "cantidad": reparto[protagonista].get("cantidad", 1), "_ini": 0}]
        if protagonista and personas and personas[0]["ref"] != protagonista and any(x["ref"] == protagonista for x in personas):
            personas.sort(key=lambda x: (x["ref"] != protagonista, x["_ini"]))
        gesto_parte = _gesto_en(t)
        hay_cita = bool(dialogo(texto))
        for k, x in enumerate(personas):
            if not x["gesto"]:
                x["gesto"] = (gesto_parte if k == 0 else None) or ("habla" if hay_cita and k == 0 else "mira")
            x.pop("_ini", None)
        personas = personas[:MAX_PERSONAS]

        # Animales: los nombrados; si no, los que acompañan al pastor; y el rebaño sigue si la escena sigue.
        animales = []
        for ini, fin, a in _buscar_animales(t, meta["biblia"]):
            conducta = _conducta_en(t, fin, min(len(t), fin + 60)) or _conducta_en(t, max(0, ini - 30), ini)
            animales.append({**a, "cantidad": _cantidad_antes(t, ini, 3 if re.search(r"(?:s|es)$", t[ini:fin]) and a["tipo"] not in ("bebe",) else 1),
                             "conducta": conducta})
        if not animales and lugar in ("campo", "montana", "desierto"):
            for x in personas:
                if x["ref"] in D.ACOMPANAN:
                    tipo, n = D.ACOMPANAN[x["ref"]]
                    fila = fila_animal(tipo)
                    if fila:
                        animales.append({**fila, "cantidad": n, "conducta": "come"})
                    break
        if not animales and previa and previa["lugar"] == lugar and previa["animales"] and not hoy:
            animales = [dict(a, conducta=a.get("conducta")) for a in previa["animales"]]
        if animal_prota:
            # Cuento de animales: los familiares son de la especie del protagonista, y él va primero en cada toma.
            parientes = [x for x in personas if x["ref"] in FAMILIARES]
            personas = [x for x in personas if x["ref"] not in FAMILIARES]
            propio = next((a for a in animales if a["tipo"] == animal_prota["tipo"]), None)
            if propio is None:
                propio = {**animal_prota, "cantidad": 1, "conducta": _conducta_en(t) or "camina"}
                animales.insert(0, propio)
            else:
                animales.remove(propio)
                animales.insert(0, propio)
                propio["cantidad"] = 1
                propio["conducta"] = propio.get("conducta") or _conducta_en(t) or "camina"
            if parientes:
                propio["cantidad"] = min(3, 1 + sum(min(2, x.get("cantidad", 1)) for x in parientes))
        for a in animales:
            a["conducta"] = a.get("conducta") or ("come" if a["tipo"] in ("oveja", "vaca", "cabra", "camello", "burro", "caballo", "llama") else "mira")
        animales = animales[:MAX_ANIMALES]

        # Objetos: los nombrados, los de fondo de la toma anterior si sigue el lugar, y el decorado del lugar.
        objetos = [{"pieza": p, "donde": d} for p, d in _buscar_objetos(t)]
        if previa and previa["lugar"] == lugar:
            for o in previa["objetos"]:
                if o["donde"] == "fondo" and o.get("de_texto") and not any(x["pieza"] == o["pieza"] for x in objetos):
                    objetos.append(dict(o))
        for o in objetos:
            o.setdefault("de_texto", True)
        objetos = (objetos + _decorado(lugar, meta["epoca"], rng, variacion, objetos))[:MAX_OBJETOS]

        toma = {"lugar": lugar, "hora": hora, "clima": clima, "personas": personas, "animales": animales, "objetos": objetos,
                "camara": None, "hoy": hoy, "fuentes": {"lugar": fuente_lugar, "hora": fuente_hora}}
        tomas.append(toma)
        previa = toma
    return tomas


# Decorado por lugar y época: una o dos piezas de fondo que dicen «dónde y cuándo» (la variación elige otras).
DECORADO = {
    ("ciudad_antigua", "antigua"): ["casa_piedra_antigua", "puerta_ciudad", "palmera_datilera", "muro_piedra", "cantaro"],
    ("interior_casa", "antigua"): ["casa_nazaret", "olivo", "cantaro", "jarra_barro"],
    ("campo", "antigua"): ["olivo", "higuera", "muro_piedra", "palmera_datilera", "pozo_piedra"],
    ("desierto", "antigua"): ["palmera_datilera", "tienda_beduina", "roca"],
    ("montana", "antigua"): ["olivo", "roca", "zarza"],
    ("rio", "antigua"): ["palmera_datilera", "olivo"],
    ("lago", "antigua"): ["barca_galilea", "olivo"],
    ("playa", "antigua"): ["barca_galilea", "red_tendida", "palmera_datilera"],
    ("mar", "antigua"): [],
    ("campo", "moderna"): ["arbol", "arbusto_flores"],
    ("montana", "moderna"): ["roca", "pirca"],
    ("interior_casa", "moderna"): ["casa", "arbol"],
    ("ciudad_antigua", "moderna"): ["casa", "arbol"],
    ("rio", "moderna"): ["arbol"], ("lago", "moderna"): ["bote_remos", "arbol"], ("playa", "moderna"): ["palmera_coco"],
    ("desierto", "moderna"): ["roca"],
    # leyendas y mitos andinos: pircas, piedra, totora; nada de palmeras de Belén
    ("montana", "andina"): ["pirca", "roca"], ("campo", "andina"): ["pirca", "olla_tres_piedras"], ("lago", "andina"): ["bote_remos"],
    ("ciudad_antigua", "andina"): ["muro_piedra", "pirca"], ("interior_casa", "andina"): ["casa_piedra_antigua", "olla_tres_piedras"],
    ("desierto", "andina"): ["roca"], ("rio", "andina"): ["pirca"], ("playa", "andina"): ["bote_remos"],
}
# Piezas que cambian según la época (una mesa de comedor moderna no va en la casa de Nazaret).
POR_EPOCA = {"andina": {"casa_nazaret": "casa_piedra_antigua", "barca_galilea": "bote_remos", "tienda_patriarca": "carpa_familiar",
                       "palmera_datilera": "pirca", "rollo": "rollo", "mesa_comedor": "mesa_comedor"},
             "antigua": {"mesa_comedor": "mesa_ultima_cena", "cuna": "pesebre", "bote_remos": "barca_galilea", "casa": "casa_nazaret"},
             "moderna": {"casa_nazaret": "casa", "lampara_aceite": "farol_queroseno", "barca_galilea": "bote_remos", "tienda_patriarca": "carpa_familiar",
                         "rollo": "libro", "arca_noe": "arca_noe", "mesa_ultima_cena": "mesa_comedor"}}


def _decorado(lugar: str, epoca: str, rng: random.Random, variacion: int, ya: list[dict]) -> list[dict]:
    opciones = [p for p in DECORADO.get((lugar, epoca), []) if (not piezas() or p in piezas()) and not any(o["pieza"] == p for o in ya)]
    if not opciones:
        return []
    if variacion:
        rng.shuffle(opciones)
    n = 2 if lugar in ("ciudad_antigua", "interior_casa") else 1
    return [{"pieza": p, "donde": "fondo" if lugar != "interior_casa" or p.startswith("casa") else "suelo", "decorado": True} for p in opciones[:n]]


# ── Del reparto al 3D: actor listo, pieza quieta o actor parecido ───────────
# Sustitutos que se parecen de verdad (el burro y el caballo, la paloma y el pájaro): un animal secundario que se mueve
# va con ellos; los demás (la oveja no es una llama) van como pieza quieta mientras el 3D no tenga su actor.
SUSTITUTO_PARECIDO = {"burro", "paloma", "pato", "ballena", "zorro", "gallina"}
def _resolver_como(puesta: dict) -> None:
    """Para cada animal (y el bebé) de cada toma: «actor» si el 3D lo dibuja, «pieza» quieta, «sustituto» (el actor más
    parecido, en la tupla) o «fuera». Lo que espera al otro módulo va a pendientes; lo que no se dibuja, a faltan_piezas."""
    pendientes, faltan = set(), []
    for toma in puesta["tomas"]:
        sin_personas = not toma["personas"]
        for k, a in enumerate(toma["animales"]):
            tipo = a["tipo"]
            mueve = a.get("conducta") in ("camina", "corre", "vuela", "nada")
            protagonista = sin_personas and k == 0
            if listo(tipo):
                a["como"] = "actor"
            elif protagonista and a.get("sustituto"):
                a["como"] = "sustituto"
            elif a.get("sustituto") and ((mueve and (tipo in SUSTITUTO_PARECIDO or not a.get("pieza"))) or not a.get("pieza")):
                a["como"] = "sustituto"
            elif a.get("pieza"):
                a["como"] = "pieza"
            else:
                a["como"] = "fuera"
            if a["como"] != "actor":
                pendientes.add(tipo)
            if a["como"] == "fuera":
                faltan.append({"texto": a["nombre"], "tipo": "actor", "toma": toma["parte"],
                               "mensaje": f"Todavía no hay modelo de «{a['nombre'].split(' ', 1)[-1]}»: no se dibuja en esta toma."})
        for x in toma["personas"]:
            p = puesta["reparto"].get(x["ref"], {})
            if p.get("edad") == "bebe" and not listo("bebe"):
                x["como"] = "fuera"
                pendientes.add("bebe")
                faltan.append({"texto": p.get("nombre", "el bebé"), "tipo": "actor", "toma": toma["parte"],
                               "mensaje": f"Todavía no hay modelo de bebé: {p.get('nombre', 'el bebé')} no se dibuja en esta toma."})
            else:
                x["como"] = "actor"
    puesta["pendientes"] = sorted(pendientes)
    puesta["faltan_piezas"] = faltan


# ── Interiores de época: casa, templo, palacio, taller, establo (o posada) ──────
# El texto de la toma dice qué interior es; una toma en la ciudad que pasa en el templo o en el palacio va adentro.
INTERIORES = (("templo", r"\btemplo\b|\btabernaculo\b|\bsantuario\b|\bsinagoga\b"),
              ("palacio", r"\bpalacio\b|\btrono\b|\bsala del rey\b|\bcorte del rey\b"),
              ("establo", r"\bestablo\b|\bpesebre\b|\bposada\b|\bmeson\b"),
              ("taller", r"\btaller\b|\bcarpinter\w*|\balfarer\w*|\btelar\b"))


def interior_de(toma: dict) -> str | None:
    """«casa», «templo», «palacio», «establo» o «taller» si la toma pasa bajo techo (en la casa o la ciudad); si no, None."""
    if toma.get("lugar") not in ("interior_casa", "ciudad_antigua"):
        return None
    t = _n(toma.get("texto", ""))
    for clase, patron in INTERIORES:
        if re.search(patron, t):
            return clase
    return "casa" if toma.get("lugar") == "interior_casa" else None


# ── datos.escena de una toma ────────────────────────────────────────────────
LUGAR_3D = {"campo": "campo", "montana": "montana", "desierto": "desierto", "mar": "mar", "playa": "playa", "rio": "rio", "lago": "lago",
            "ciudad_antigua": "desierto", "interior_casa": "campo"}
LUGAR_3D_MODERNO = {"ciudad_antigua": "plaza", "interior_casa": "parque"}
LUGAR_3D_ANDINO = {"ciudad_antigua": "montana", "interior_casa": "campo"}
POSICIONES = ("al_lado", "izquierda", "derecha", "frente", "fondo")
CUNAS = ("pesebre", "canasta_moises", "cuna")
# «lo acostó en un pesebre», «la puso en el río» (en la canastita): el bebé va acostado, no en brazos
ACOSTADO = re.compile(r"\b(?:acost\w*|puso|pone|dej\w*|coloc\w*)\b.{0,50}\b(?:pesebre|canast\w*|cuna|rio)\b"
                      r"|\b(?:pesebre|canast\w*|cuna)\b.{0,25}\b(?:acostad\w*|dormid\w*)\b")
COLOR_ANIMAL = {"llama": ["#f2efe6", "#a8784e", "#e9dcc6"], "oveja": ["#f1ede2", "#e8e1d0"], "burro": ["#8d8174", "#6f655b"],
                "caballo": ["#7a4a2a", "#a0693a", "#efe9de"], "perro": ["#b07a45", "#d9c6a5", "#4a3a2e"], "gato": ["#8b8f96", "#d08a3c", "#2e2c2a"],
                "camello": ["#c9a46b"], "vaca": ["#f2f0ea", "#8a5a3a"], "cabra": ["#e8e2d6", "#6e5a46"]}


def _actor_persona(p: dict) -> str:
    return "bebe" if p.get("edad") == "bebe" else ("nino" if p.get("edad") == "nino" else "persona")


def _rasgos(p: dict) -> dict:
    edad = {"bebe": "nino", "nino": "nino"}.get(p.get("edad"), p.get("edad") or "adulto")
    r = {"edad": edad, "ropa": p.get("ropa") or "moderna", "color_ropa": p.get("color_ropa")}
    if p.get("ref") in ("noe", "abraham", "moises", "aaron", "elias", "eli", "samuel", "isai", "jetro", "simeon", "zacarias", "profeta",
                        "mardoqueo", "abuelo", "jacob", "job", "isaias", "jeremias", "pedro", "padre_prodigo") and edad in ("adulto", "mayor"):
        r["barba"] = True
    if edad == "mayor":
        r["pelo"] = "canoso"
    return {k: v for k, v in r.items() if v is not None}


def datos_toma(puesta: dict, i: int, camara: str | None = None) -> dict:
    """datos.escena (ESCENAS.md) de la toma i: la tupla válida para la gramática y el grafo con todo el reparto.
    El grafo lleva además, por actor, «gesto» (el pedido: ora, abraza…) y «ref» (el personaje de la historia)."""
    from backlot.local.escenas import grafo as GR
    from backlot.local.escenas import gramatica as G
    toma = dict(puesta["tomas"][i])
    reparto = puesta["reparto"]
    interior = interior_de(toma) if puesta["epoca"] != "moderna" else None
    if interior:
        toma["lugar"] = "interior_casa"          # el templo o el palacio de la ciudad: la toma va adentro
    # En una historia de la Biblia todo es de época, también la toma de «la vida de hoy» (filtro duro: nada del siglo XXI
    # —edificios, plaza de baldosas, banca de parque, cerca de tablas— en la escena; acciones-3d.js lo repite).
    biblia = puesta.get("idea") == "cue-biblia" or puesta["epoca"] == "antigua"
    moderna = not biblia and (puesta["epoca"] == "moderna" or toma.get("hoy"))
    andina = puesta["epoca"] == "andina" and not toma.get("hoy")
    lugar_3d = (LUGAR_3D_MODERNO.get(toma["lugar"]) if moderna else LUGAR_3D_ANDINO.get(toma["lugar"]) if andina else None) or LUGAR_3D[toma["lugar"]]
    personas = [x for x in toma["personas"] if x.get("como") != "fuera"]
    animales = [a for a in toma["animales"] if a.get("como") != "fuera"]
    en_agua = lugar_3d in G.AGUA
    if en_agua and personas:
        # Gente en el agua: van en la barca (canoa que rema) o, si nadie lo dice, en la orilla.
        if any(o["pieza"] in ("barca_galilea", "bote_remos", "barca_vela") and not o.get("decorado") for o in toma["objetos"]) or re.search(
                r"\bbarca\b|\bbarco\b|\bbote\b", _n(toma.get("texto", ""))):
            pass
        else:
            lugar_3d, en_agua = ("playa" if lugar_3d == "mar" else "campo"), False

    actores: list[dict] = []
    objetos: list[dict] = []
    relaciones: list[dict] = []
    avisos: list[str] = []
    bebe_en: dict[str, str] = {}  # actor bebé → pieza donde está acostado (pesebre, canastita)

    def nuevo_id() -> str:
        return f"actor{len(actores) + 1}"

    # Protagonista de la tupla.
    if en_agua and personas:
        tupla_actor, accion_pedida = "canoa", "remar"
        prota = {"id": "actor1", "tipo": "canoa", "nombre": "la barca", "genero": "f", "cantidad": 1, "rasgos": {}, "accion": "remar",
                 "posicion": "centro", "protagonista": True}
        actores.append(prota)
    elif personas:
        if reparto.get(personas[0]["ref"], {}).get("edad") == "bebe" and len(personas) > 1:
            personas = personas[1:] + personas[:1]
        x = personas[0]
        p = reparto[x["ref"]]
        tipo = _actor_persona(p)
        tupla_actor = tipo if listo(tipo) else "nino" if tipo == "bebe" else tipo
        accion_pedida = D.GESTO_ACCION.get(x["gesto"] or "mira", "esperar")
        prota = {"id": "actor1", "tipo": tipo, "nombre": p["nombre"], "genero": p["sexo"], "cantidad": min(MAX_GRUPO, x.get("cantidad", 1)),
                 "rasgos": _rasgos(p), "accion": accion_pedida, "posicion": "centro", "protagonista": True, "gesto": x["gesto"], "ref": x["ref"]}
        if tupla_actor != tipo:
            prota["tupla"] = tupla_actor
        actores.append(prota)
    elif animales:
        a = animales[0]
        tipo = a["tipo"]
        tupla_actor = tipo if a["como"] == "actor" else (a.get("sustituto") or "pajaro")
        accion_pedida = D.CONDUCTA_ACCION.get(a.get("conducta") or "", None)
        prota = {"id": "actor1", "tipo": tipo, "nombre": a["nombre"], "genero": "m", "cantidad": min(MAX_REBANO, a.get("cantidad", 1)), "rasgos": {},
                 "accion": accion_pedida, "posicion": "centro", "protagonista": True, "conducta": a.get("conducta")}
        if tupla_actor != tipo:
            prota["tupla"] = tupla_actor
        actores.append(prota)
        animales = animales[1:]
    else:
        # Nadie en la toma (la creación, un salmo del cielo): un ave que planea sobre el lugar, implícita.
        tupla_actor, accion_pedida = ("pez", "nadar") if en_agua else ("pajaro", "planear")
        actores.append({"id": "actor1", "tipo": tupla_actor, "nombre": None, "genero": "m", "cantidad": 2, "rasgos": {}, "accion": accion_pedida,
                        "posicion": "centro", "protagonista": True, "implicito": True})

    hora = toma["hora"]
    clima = toma["clima"] if G.clima_valido(toma["clima"], lugar_3d) else "despejado"
    momento = G.momento_de(hora, clima)
    accion, lugar_ok = G.resolver(tupla_actor, accion_pedida, lugar_3d, momento)
    if lugar_ok != lugar_3d:
        avisos.append(f"{lugar_3d} no va con {tupla_actor}: queda {lugar_ok}")
    momento = G.resolver_momento(momento, lugar_ok)
    hora, clima = G.alinear_tiempo(momento, hora, clima)
    actores[0]["accion"] = accion

    # Los demás: personas (una entrada puede ser un grupo) y animales.
    # «Pasaron siete hijos de Isaí»: el número del texto manda en el grupo de la toma (hasta MAX_GRUPO)
    m_grupo = GRUPO_TEXTO.search(_n(toma.get("texto", "")))
    if m_grupo:
        n_texto = int(m_grupo.group(1)) if m_grupo.group(1).isdigit() else NUM_PERSONAS[m_grupo.group(1)]
        grupo = next((x for x in personas if x.get("cantidad", 1) > 1 or reparto.get(x["ref"], {}).get("cantidad", 1) > 1), None)
        if grupo and n_texto > 1:
            personas = [dict(x, cantidad=min(MAX_GRUPO, n_texto)) if x is grupo else x for x in personas]
    cuna_toma = next((o["pieza"] for o in toma["objetos"] if o["pieza"] in CUNAS), None)
    acostado = bool(cuna_toma and ACOSTADO.search(_n(toma.get("texto", ""))))
    if acostado and listo("bebe") and not any(reparto.get(x["ref"], {}).get("edad") == "bebe" for x in personas):
        # el texto acuesta al bebé en el pesebre o la canastita pero la toma no lo trae: entra el bebé de la historia
        bebe_ref = next((r for r, p in reparto.items() if p.get("edad") == "bebe"), None)
        if bebe_ref and personas:
            personas = personas + [{"ref": bebe_ref, "gesto": "duerme", "cantidad": 1, "como": "actor"}]
    for k, x in enumerate(personas[1:] if (personas and not (en_agua and personas)) else personas):
        p = reparto[x["ref"]]
        tipo = _actor_persona(p)
        a = {"id": nuevo_id(), "tipo": tipo, "nombre": p["nombre"], "genero": p["sexo"], "cantidad": min(MAX_GRUPO, x.get("cantidad", 1)),
             "rasgos": _rasgos(p), "accion": D.GESTO_ACCION.get(x["gesto"] or "mira", "esperar"), "posicion": POSICIONES[k % len(POSICIONES)],
             "protagonista": False, "gesto": x["gesto"], "ref": x["ref"]}
        if tipo == "bebe" and not listo("bebe"):
            continue
        if en_agua:
            a["posicion"] = "encima"
            relaciones.append({"de": a["id"], "tipo": "monta", "a": "actor1"})
        elif x["gesto"] == "abraza":
            a["posicion"] = "al_lado"
            relaciones.append({"de": a["id"], "tipo": "junto_a", "a": "actor1"})
        elif x["gesto"] in ("mira", "habla") and len(actores) == 1:
            a["posicion"] = "frente"
            relaciones.append({"de": a["id"], "tipo": "mira_a", "a": "actor1"})
        if tipo == "bebe":
            # En brazos de quien lo carga (o de la mamá), o acostado en el pesebre o la canastita: «encima» para que el
            # 3D no lo pare en el suelo; la relación dice dónde va (vestuario-3d.js lo pone en brazos).
            a["posicion"] = "encima"
            cuna = next((o["pieza"] for o in toma["objetos"] if o["pieza"] in CUNAS), None)
            carga = next((y for y in actores if y.get("gesto") == "carga" and y["tipo"] in ("persona", "nino")), None)
            madre = carga or next((y for y in actores if y.get("genero") == "f" and y["tipo"] == "persona"), None)
            if cuna and acostado:
                bebe_en[a["id"]] = cuna                  # el texto lo acuesta: en el pesebre o la canastita
            elif madre and (carga or not cuna):
                relaciones.append({"de": a["id"], "tipo": "en_brazos", "a": madre["id"]})
            elif cuna:
                bebe_en[a["id"]] = cuna
        if a["accion"] not in G.acciones_de(a.get("tupla", tipo) if a.get("tupla", tipo) in G.CLASE else "persona"):
            a["accion"] = "esperar"
        actores.append(a)
    for a0 in animales:
        tipo = a0["tipo"]
        if a0["como"] == "pieza":
            objetos.append({"tipo": _objeto_de_pieza().get(a0["pieza"], a0["pieza"]), "pieza": a0["pieza"], "nombre": a0["nombre"],
                            "dicho": a0["nombre"], "cantidad": max(1, min(5, a0.get("cantidad", 1))), "unido_a": "escena.suelo", "fuente": "puesta",
                            "en_lugar_de": tipo})
            continue
        tupla = tipo if a0["como"] == "actor" else a0.get("sustituto")
        if not tupla:
            continue
        acc = D.CONDUCTA_ACCION.get(a0.get("conducta") or "", None)
        posibles = G.acciones_de(tupla)
        if acc not in posibles:
            nat = [y for y in G.ACCION_NATURAL.get(tupla, ()) if y in posibles]
            acc = "esperar" if "esperar" in posibles else (nat[0] if nat else "girar")
        if tipo == "leon":
            acc = "dormir" if "dormir" in posibles else "esperar"  # los leones, tranquilos
        a = {"id": nuevo_id(), "tipo": tipo, "nombre": a0["nombre"], "genero": "m", "cantidad": max(1, min(MAX_REBANO, a0.get("cantidad", 1))),
             "rasgos": {}, "accion": acc, "posicion": "arriba" if G.CLASE.get(tupla) in G.AEREAS else POSICIONES[(len(actores) + 1) % len(POSICIONES)],
             "protagonista": False, "conducta": a0.get("conducta")}
        if a0.get("cria"):
            a["cria"] = True
        if a0.get("color"):
            a["color"] = a0["color"]
        if tupla != tipo:
            a["tupla"] = tupla
        actores.append(a)

    # Objetos de la toma (con la pieza que corresponde a la época).
    epoca = "moderna" if moderna else puesta["epoca"]
    personas_ids = [y for y in actores if y["tipo"] in ("persona", "nino")]
    manos: dict[str, int] = {}
    objetos_toma = list(toma["objetos"])
    if not moderna and not any(o["pieza"] in BASTONES for o in objetos_toma):
        # los ancianos de barba van con su cayado (en la mano libre, vertical y apoyado en el suelo: acciones-3d.js);
        # así el 3D no pone el bastón propio del avatar
        for y in [y for y in personas_ids if (y.get("rasgos") or {}).get("barba") and (y.get("rasgos") or {}).get("edad") == "mayor"][:2]:
            objetos_toma.append({"pieza": "cayado", "donde": "mano", "de": y.get("ref"), "cantidad": 1})
    for o in objetos_toma:
        pieza = POR_EPOCA[epoca].get(o["pieza"], o["pieza"])
        if piezas() and pieza not in piezas():
            continue
        tipo = _objeto_de_pieza().get(pieza, pieza)
        from backlot.local.escenas import objetos as O
        info = O.POR_ID.get(tipo) or {}
        donde = o.get("donde") or info.get("unir") or "suelo"
        unido = "escena.fondo" if donde == "fondo" else "escena.suelo"
        if donde in ("mano", "ambas_manos", "espalda") and personas_ids:
            duenio = next((y for y in personas_ids if y.get("ref") == o.get("de")), None) or personas_ids[0]
            if donde == "espalda":
                unido = f"{duenio['id']}.espalda"
            elif donde == "ambas_manos":
                unido = f"{duenio['id']}.ambas_manos" if not manos.get(duenio["id"]) else "escena.suelo"
                manos[duenio["id"]] = 2
            else:
                usadas = manos.get(duenio["id"], 0)
                unido = f"{duenio['id']}.{'mano_derecha' if usadas == 0 else 'mano_izquierda'}" if usadas < 2 else "escena.suelo"
                manos[duenio["id"]] = usadas + 1
        elif donde in ("mano", "ambas_manos", "espalda"):
            unido = "escena.suelo"
        elif donde == "agua":
            unido = "escena.suelo"
        objetos.append({"id": "", "tipo": tipo, "pieza": pieza, "nombre": info.get("nombre") or pieza.replace("_", " "),
                        "dicho": info.get("nombre") or pieza.replace("_", " "), "cantidad": max(1, min(5, o.get("cantidad", 1))),
                        "unido_a": unido, "fuente": "decorado" if o.get("decorado") else "puesta"})
    for k, o in enumerate(objetos, 1):
        o["id"] = f"objeto{k}"
    for aid, cuna in bebe_en.items():
        o = next((x for x in objetos if x.get("pieza") == cuna), None)
        if o:
            relaciones.append({"de": aid, "tipo": "sobre", "a": o["id"]})
    # epoca: la utilería del 3D (acciones-3d.js): antigua (Biblia), andina (leyendas) o moderna (cuentos de hoy)
    g = {"version": GR.VERSION, "lugar": {"id": lugar_ok, "nombre": D.LUGAR_NOMBRE.get(toma["lugar"]), "estilo": ["antiguo"] if not moderna else [],
                                          "puesta": toma["lugar"], "epoca": "moderna" if moderna else puesta["epoca"],
                                          **({"interior": interior} if interior and not moderna else {})},
         "actores": actores, "objetos": objetos, "relaciones": relaciones, "luces": [], "hora": hora, "clima": clima,
         "faltan_piezas": [f for f in puesta.get("faltan_piezas", []) if f.get("toma") == i]}
    g["luces"] = GR.luces(objetos, hora, clima)
    cam = camara or toma.get("camara") or _camara(toma, accion, len(actores), puesta)
    if cam not in G.CAMARAS:
        cam = G.CAMARA_ACCION.get(accion, "general")
    for a in actores:
        if a["tipo"] in COLOR_ANIMAL and not a.get("color"):
            # el mismo animal, del mismo color en todas las tomas de la historia (la variación puede cambiarlo)
            tonos = COLOR_ANIMAL[a["tipo"]]
            a["color"] = tonos[(_semilla(puesta["id"], a["tipo"]) + (puesta.get("variacion") or 0)) % len(tonos)]
    p0 = actores[0]
    color = ((p0.get("rasgos") or {}).get("color_ropa")) if p0["tipo"] in ("persona", "nino", "bebe") else p0.get("color")
    d = {"actor": tupla_actor if tupla_actor in G.ACTORES else "persona", "accion": accion, "lugar": lugar_ok, "momento": momento, "camara": cam,
         "color": color, "color2": None, "velocidad": 1, "hora": hora, "clima": clima, "grafo": g}
    if p0["tipo"] in ("persona", "nino"):
        # La edad va en grafo.actores[].rasgos.edad; «rol» no se manda aún porque avatares-3d.js solo precarga el avatar
        # que sale de (actor, género): un «anciano» pediría uno que no cargó y saldría el cuerpo por código.
        d["genero"] = p0["genero"]
        d["apariencia"] = {"id": p0.get("ref") or "", "genero": p0["genero"]}
    if avisos:
        d["avisos_puesta"] = avisos
    return d


def _camara(toma: dict, accion: str, n_actores: int, puesta: dict) -> str:
    from backlot.local.escenas import gramatica as G
    gestos = {x.get("gesto") for x in toma["personas"]}
    if accion in ("caminar", "correr", "remar", "navegar", "nadar"):
        base = "lateral"
    elif n_actores >= 3:
        base = "general"
    elif gestos & {"habla", "ora", "abraza", "senala"}:
        base = "frente"
    else:
        base = G.CAMARA_ACCION.get(accion, "general")
    v = puesta.get("variacion") or 0
    if v:
        alt = G.CAMARA_ALT.get(base, ())
        base = ([base] + list(alt))[(v + toma.get("parte", 0)) % (len(alt) + 1)]
    return base


# ── Variación: cambia hora (si el texto no la fijó) además de cámara, colores y decorado ─────
def variar(puesta: dict) -> dict:
    v = puesta.get("variacion") or 0
    if not v:
        return puesta
    rng = random.Random(_semilla(puesta["id"], "hora", v))
    franja = rng.choice(("atardecer", "amanecer", "dia"))
    for t in puesta["tomas"]:
        if (t.get("fuentes") or {}).get("hora") == "defecto" and t["hora"] == "dia" and t["clima"] == "despejado":
            t["hora"] = franja
    return puesta


# ── Resumen para el plan y para el tablero ──────────────────────────────────
def resumen(puesta: dict) -> dict:
    return {
        "version": puesta["version"], "curada": puesta["curada"], "variacion": puesta["variacion"], "epoca": puesta["epoca"],
        "protagonista": puesta["protagonista"], "pendientes": puesta["pendientes"], "faltan_piezas": puesta["faltan_piezas"],
        "reparto": [{k: p.get(k) for k in ("ref", "nombre", "sexo", "edad", "ropa", "color_ropa")} for p in puesta["reparto"].values()
                    if any(x["ref"] == p["ref"] for t in puesta["tomas"] for x in t["personas"])],
        "tomas": [{"lugar": t["lugar"], "hora": t["hora"], "clima": t["clima"], "camara": t.get("camara"),
                   "personas": [{"ref": x["ref"], "gesto": x.get("gesto"), "cantidad": x.get("cantidad", 1), "como": x.get("como")} for x in t["personas"]],
                   "animales": [{"tipo": a["tipo"], "cantidad": a.get("cantidad", 1), "conducta": a.get("conducta"), "como": a.get("como")} for a in t["animales"]],
                   "objetos": [o["pieza"] for o in t["objetos"]], "dialogo": t.get("dialogo") or []} for t in puesta["tomas"]],
    }


def completo(puesta: dict) -> bool:
    """¿Todo el reparto se dibuja con su propio actor? (sin piezas quietas, sustitutos ni faltantes)."""
    return all(x.get("como") == "actor" for t in puesta["tomas"] for x in t["personas"]) and all(
        a.get("como") == "actor" for t in puesta["tomas"] for a in t["animales"])


def de_escenario(esc: dict, variacion: int = 0) -> dict | None:
    """La puesta del escenario del recetario (bíblico o cuento), o None si no es un cuento con 3D."""
    if esc.get("idea") not in IDEAS:
        return None
    c = esc.get("contenido") or {}
    sid = esc.get("semilla") or str(esc.get("id", "")).split("--")[0]
    semilla = {"id": sid, "idea": esc["idea"], "titulo": esc.get("titulo", ""), "tema": esc.get("tema", ""),
               "descripcion": esc.get("descripcion", ""), "claves": esc.get("claves", ""), "partes": c.get("partes") or [],
               "moraleja": c.get("moraleja", "")}
    if not semilla["partes"]:
        return None
    return variar(armar(semilla, variacion))


def de_partes(idea: str, titulo: str, tema: str, partes: list, moraleja: str = "", variacion: int = 0) -> dict | None:
    """Puesta de un cuento escrito con las reglas (sin escenario precocido)."""
    if idea not in IDEAS or not partes:
        return None
    return variar(armar({"id": _n(titulo)[:40] or idea, "idea": idea, "titulo": titulo, "tema": tema, "partes": partes, "moraleja": moraleja}, variacion))


# ── Versículo para la tarjeta final (RVR1960 de frase.json) ─────────────────
@lru_cache(maxsize=1)
def _versiculos() -> list[tuple[dict, list[str], str]]:
    from backlot.local.recetario import biblia
    salida = []
    try:
        semillas = json.loads((biblia.CARPETA / "frase.json").read_text(encoding="utf-8"))["semillas"]
    except (OSError, ValueError, KeyError):
        return []
    for s in semillas:
        autor = (s.get("autor") or "").replace("-", "–")
        try:
            c = biblia.citas(autor)[0]
        except (ValueError, KeyError, IndexError):
            continue
        salida.append((c, list(s.get("lineas") or []), s.get("autor") or ""))
    return salida


def versiculo(referencia: str) -> tuple[list[str], str] | None:
    """(líneas, referencia) de un versículo RVR1960 de frase.json que cae dentro de la referencia de la historia."""
    from backlot.local.recetario import biblia
    if not referencia:
        return None
    try:
        rangos = biblia.citas(referencia)
    except (ValueError, KeyError):
        return None

    def pos(cap: int, v: int | None, fin: bool) -> int:
        return cap * 1000 + (v if v is not None else (999 if fin else 0))

    for r in rangos:
        a, b = pos(r["cap"], r["v1"], False), pos(r["cap2"], r["v2"], True)
        for c, lineas, autor in _versiculos():
            if c["libro"] == r["libro"] and lineas and a <= pos(c["cap"], c["v1"], False) and pos(c["cap2"], c["v2"], True) <= b:
                return lineas, autor
    return None
