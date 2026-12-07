"""Historias bíblicas para niños (idea «cue-biblia»): la lista que se ve en el selector y el escenario de cada una.

Las semillas viven en recetario/semillas/cuento-biblia*.json. Cada historia termina su moraleja con la referencia
entre paréntesis, «(Génesis 22:1–14)», que aquí se lee para ordenar por libro y agrupar por testamento y sección.
El escenario se arma igual que en compilar.py, así el selector funciona aunque el índice aún no se haya recompilado.
"""

from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

CARPETA = Path(__file__).resolve().parent / "semillas"
IDEA = "cue-biblia"
CONTEXTO = "familia"  # el contexto del recetario con que se abre una historia elegida en el selector

LIBROS = ["Génesis", "Éxodo", "Levítico", "Números", "Deuteronomio", "Josué", "Jueces", "Rut", "1 Samuel", "2 Samuel", "1 Reyes",
          "2 Reyes", "1 Crónicas", "2 Crónicas", "Esdras", "Nehemías", "Ester", "Job", "Salmos", "Proverbios", "Eclesiastés", "Cantares",
          "Isaías", "Jeremías", "Lamentaciones", "Ezequiel", "Daniel", "Oseas", "Joel", "Amós", "Abdías", "Jonás", "Miqueas", "Nahúm",
          "Habacuc", "Sofonías", "Hageo", "Zacarías", "Malaquías", "Mateo", "Marcos", "Lucas", "Juan", "Hechos", "Romanos",
          "1 Corintios", "2 Corintios", "Gálatas", "Efesios", "Filipenses", "Colosenses", "1 Tesalonicenses", "2 Tesalonicenses",
          "1 Timoteo", "2 Timoteo", "Tito", "Filemón", "Hebreos", "Santiago", "1 Pedro", "2 Pedro", "1 Juan", "2 Juan", "3 Juan",
          "Judas", "Apocalipsis"]
ORDEN = {b: i for i, b in enumerate(LIBROS)}

# Versículos por capítulo (Reina-Valera 1909, numeración de capítulos y versículos de las ediciones en castellano).
_VERSOS = {
    'Génesis': "31 25 24 26 32 22 24 22 29 32 32 20 18 24 21 16 27 33 38 18 34 24 20 67 34 35 46 22 35 43 55 32 20 31 29 43 36 30 23 23 57 38 34 34 28 34 31 22 33 26",
    'Éxodo': "22 25 22 31 23 30 25 32 35 29 10 51 22 31 27 36 16 27 25 26 36 31 33 18 40 37 21 43 46 38 18 35 23 35 35 38 29 31 43 38",
    'Levítico': "17 16 17 35 19 30 38 36 24 20 47 8 59 57 33 34 16 30 37 27 24 33 44 23 55 46 34",
    'Números': "54 34 51 49 31 27 89 26 23 36 35 16 33 45 41 50 13 32 22 29 35 41 30 25 18 65 23 31 40 16 54 42 56 29 34 13",
    'Deuteronomio': "46 37 29 49 33 25 26 20 29 22 32 32 18 29 23 22 20 22 21 20 23 30 25 22 19 19 26 68 29 20 30 52 29 12",
    'Josué': "18 24 17 24 15 27 26 35 27 43 23 24 33 15 63 10 18 28 51 9 45 34 16 33",
    'Jueces': "36 23 31 24 31 40 25 35 57 18 40 15 25 20 20 31 13 31 30 48 25",
    'Rut': "22 23 18 22",
    '1 Samuel': "28 36 21 22 12 21 17 22 27 27 15 25 23 52 35 23 58 30 24 42 15 23 29 22 44 25 12 25 11 31 13",
    '2 Samuel': "27 32 39 12 25 23 29 18 13 19 27 31 39 33 37 23 29 33 43 26 22 51 39 25",
    '1 Reyes': "53 46 28 34 18 38 51 66 28 29 43 33 34 31 34 34 24 46 21 43 29 53",
    '2 Reyes': "18 25 27 44 27 33 20 29 37 36 21 21 25 29 38 20 41 37 37 21 26 20 37 20 30",
    '1 Crónicas': "54 55 24 43 26 81 40 40 44 14 47 40 14 17 29 43 27 17 19 8 30 19 32 31 31 32 34 21 30",
    '2 Crónicas': "17 18 17 22 14 42 22 18 31 19 23 16 22 15 19 14 19 34 11 37 20 12 21 27 28 23 9 27 36 27 21 33 25 33 27 23",
    'Esdras': "11 70 13 24 17 22 28 36 15 44",
    'Nehemías': "11 20 32 23 19 19 73 18 38 39 36 47 31",
    'Ester': "22 23 15 17 14 14 10 17 32 3",
    'Job': "22 13 26 21 27 30 21 22 35 22 20 25 28 22 35 22 16 21 29 29 34 30 17 25 6 14 23 28 25 31 40 22 33 37 16 33 24 41 30 24 34 17",
    'Salmos': "6 12 8 8 12 10 17 9 20 18 7 8 6 7 5 11 15 50 14 9 13 31 6 10 22 12 14 9 11 12 24 11 22 22 28 12 40 22 13 17 13 11 5 26 17 11 9 14 20 23 19 9 6 7 23 13 11 11 17 12 8 12 11 10 13 20 7 35 36 5 24 20 28 23 10 12 20 72 13 19 16 8 18 12 13 17 7 18 52 17 16 15 5 23 11 13 12 9 9 5 8 28 22 35 45 48 43 13 31 7 10 10 9 8 18 19 2 29 176 7 8 9 4 8 5 6 5 6 8 8 3 18 3 3 21 26 9 8 24 13 10 7 12 15 21 10 20 14 9 6",
    'Proverbios': "33 22 35 27 23 35 27 36 18 32 31 28 25 35 33 33 28 24 29 30 31 29 35 34 28 28 27 28 27 33 31",
    'Eclesiastés': "18 26 22 16 20 12 29 17 18 20 10 14",
    'Cantares': "17 17 11 16 16 13 13 14",
    'Isaías': "31 22 26 6 30 13 25 22 21 34 16 6 22 32 9 14 14 7 25 6 17 25 18 23 12 21 13 29 24 33 9 20 24 17 10 22 38 22 8 31 29 25 28 28 25 13 15 22 26 11 23 15 12 17 13 12 21 14 21 22 11 12 19 12 25 24",
    'Jeremías': "19 37 25 31 31 30 34 22 26 25 23 17 27 22 21 21 27 23 15 18 14 30 40 10 38 24 22 17 32 24 40 44 26 22 19 32 21 28 18 16 18 22 13 30 5 28 7 47 39 46 64 34",
    'Lamentaciones': "22 22 66 22 22",
    'Ezequiel': "28 10 27 17 17 14 27 18 11 22 25 28 23 23 8 63 24 32 14 49 32 31 49 27 17 21 36 26 21 26 18 32 33 31 15 38 28 23 29 49 26 20 27 31 25 24 23 35",
    'Daniel': "21 49 30 37 31 28 28 27 27 21 45 13",
    'Oseas': "11 23 5 19 15 11 16 14 17 15 12 14 16 9",
    'Joel': "20 32 21",
    'Amós': "15 16 15 13 27 14 17 14 15",
    'Abdías': "21",
    'Jonás': "17 10 10 11",
    'Miqueas': "16 13 12 13 15 16 20",
    'Nahúm': "15 13 19",
    'Habacuc': "17 20 19",
    'Sofonías': "18 15 20",
    'Hageo': "15 23",
    'Zacarías': "21 13 10 14 11 15 14 23 17 12 17 14 9 21",
    'Malaquías': "14 17 18 6",
    'Mateo': "25 23 17 25 48 34 29 34 38 42 30 50 58 36 39 28 27 35 30 34 46 46 39 51 46 75 66 20",
    'Marcos': "45 28 35 41 43 56 37 38 50 52 33 44 37 72 47 20",
    'Lucas': "80 52 38 44 39 49 50 56 62 42 54 59 35 35 32 31 37 43 48 47 38 71 56 53",
    'Juan': "51 25 36 54 47 71 53 59 41 42 57 50 38 31 27 33 26 40 42 31 25",
    'Hechos': "26 47 26 37 42 15 60 40 43 48 30 25 52 28 41 40 34 28 41 38 40 30 35 27 27 32 44 31",
    'Romanos': "32 29 31 25 21 23 25 39 33 21 36 21 14 23 33 27",
    '1 Corintios': "31 16 23 21 13 20 40 13 27 33 34 31 13 40 58 24",
    '2 Corintios': "24 17 18 18 21 18 16 24 15 18 33 21 14",
    'Gálatas': "24 21 29 31 26 18",
    'Efesios': "23 22 21 32 33 24",
    'Filipenses': "30 30 21 23",
    'Colosenses': "29 23 25 18",
    '1 Tesalonicenses': "10 20 13 18 28",
    '2 Tesalonicenses': "12 17 18",
    '1 Timoteo': "20 15 16 16 25 21",
    '2 Timoteo': "18 26 17 22",
    'Tito': "16 15 15",
    'Filemón': "25",
    'Hebreos': "14 18 19 16 14 20 28 13 28 39 40 29 25",
    'Santiago': "27 26 18 17 20",
    '1 Pedro': "25 25 22 19 14",
    '2 Pedro': "21 22 18",
    '1 Juan': "10 29 24 21 21",
    '2 Juan': "13",
    '3 Juan': "14",
    'Judas': "25",
    'Apocalipsis': "20 29 22 11 14 17 17 13 21 11 19 17 18 20 8 21 18 24 21 15 27 21",
}
VERSOS = {libro: [int(x) for x in v.split()] for libro, v in _VERSOS.items()}

# Secciones del selector, en el orden en que se muestran. Las de libro salen del libro de la referencia;
# las temáticas, del archivo (cuento-biblia-<clave>.json), y pueden tener historias de los dos testamentos.
SECCIONES = [
    ("genesis", "Génesis"),
    ("exodo", "De Egipto a la tierra prometida"),
    ("jueces", "Jueces, Rut y Samuel"),
    ("reyes", "Reyes, Esdras, Nehemías y Ester"),
    ("sabiduria", "Job, Salmos y Proverbios"),
    ("profetas", "Profetas"),
    ("jesus", "Vida y milagros de Jesús"),
    ("parabolas", "Parábolas y enseñanzas de Jesús"),
    ("hechos", "Hechos de los apóstoles"),
    ("cartas", "Cartas y Apocalipsis"),
    ("mandamientos", "Mandamientos y virtudes"),
    ("temas", "Animales, lugares, oficios y oraciones"),
]
NOMBRE_SECCION = dict(SECCIONES)
POR_ARCHIVO = {"cuento-biblia-parabolas": "parabolas", "cuento-biblia-mandamientos": "mandamientos", "cuento-biblia-temas": "temas"}
_TRAMOS = [("Génesis", "genesis"), ("Éxodo", "exodo"), ("Jueces", "jueces"), ("2 Samuel", "reyes"), ("Job", "sabiduria"),
           ("Isaías", "profetas"), ("Mateo", "jesus"), ("Hechos", "hechos"), ("Romanos", "cartas")]

_LIBRO = "|".join(sorted((re.escape(b) for b in LIBROS), key=len, reverse=True))
_CITA = re.compile(rf"^({_LIBRO}) (\d+)(?::(\d+))?(?:[–-](\d+)(?::(\d+))?)?$")
_FINAL = re.compile(r"\(([^()]+)\)\s*$")


def citas(referencia: str) -> list[dict]:
    """«Génesis 6:9–8:22; Hebreos 11:7» → [{libro, cap, v1, cap2, v2}, ...]. ValueError si algo no existe."""
    salida = []
    for parte in referencia.split(";"):
        m = _CITA.match(parte.strip())
        if not m:
            raise ValueError(f"referencia ilegible: {parte.strip()!r}")
        libro, cap, v1, fin, v_fin = m.group(1), int(m.group(2)), m.group(3), m.group(4), m.group(5)
        v1 = int(v1) if v1 else None
        if v_fin is not None:  # Libro C:V–C2:V2
            cap2, v2 = int(fin), int(v_fin)
        elif fin is not None and v1 is not None:  # Libro C:V–V2
            cap2, v2 = cap, int(fin)
        elif fin is not None:  # Libro C–C2
            cap2, v2 = int(fin), None
        else:
            cap2, v2 = cap, v1
        caps = VERSOS[libro]
        if not (1 <= cap <= cap2 <= len(caps)):
            raise ValueError(f"{libro} tiene {len(caps)} capítulos: {parte.strip()!r}")
        if v1 is not None and not (1 <= v1 <= caps[cap - 1]):
            raise ValueError(f"{libro} {cap} tiene {caps[cap - 1]} versículos: {parte.strip()!r}")
        if v2 is not None and not (1 <= v2 <= caps[cap2 - 1]):
            raise ValueError(f"{libro} {cap2} tiene {caps[cap2 - 1]} versículos: {parte.strip()!r}")
        if cap == cap2 and v1 is not None and v2 is not None and v2 < v1:
            raise ValueError(f"versículos al revés: {parte.strip()!r}")
        salida.append({"libro": libro, "cap": cap, "v1": v1, "cap2": cap2, "v2": v2})
    return salida


def referencia(moraleja: str) -> str | None:
    """La referencia entre paréntesis al final de la moraleja, o None."""
    m = _FINAL.search(moraleja or "")
    return m.group(1).strip() if m else None


def _seccion(archivo: str, libro: str) -> str:
    if archivo in POR_ARCHIVO:
        return POR_ARCHIVO[archivo]
    seccion = "genesis"
    for desde, clave in _TRAMOS:
        if ORDEN[libro] >= ORDEN[desde]:
            seccion = clave
    return seccion


def archivos() -> list[Path]:
    return sorted(p for p in CARPETA.glob("cuento-biblia*.json") if p.stem == "cuento-biblia" or p.stem.startswith("cuento-biblia-"))


@lru_cache(maxsize=4)
def _leer(firma: tuple) -> tuple[list[dict], dict]:
    lista, por_id = [], {}
    for ruta, _ in firma:
        ruta = Path(ruta)
        for s in json.loads(ruta.read_text(encoding="utf-8")).get("semillas", []):
            if not isinstance(s, dict) or s.get("idea") != IDEA or s.get("id") in por_id:
                continue
            ref = referencia(s.get("moraleja", ""))
            try:
                c = citas(ref)[0] if ref else None
            except ValueError:
                c = None
            libro = c["libro"] if c else "Génesis"
            seccion = _seccion(ruta.stem, libro)
            # Parábolas sueltas en cuento-biblia.json: van con las demás parábolas.
            if ruta.stem == "cuento-biblia" and seccion == "jesus" and "parábola" in s.get("claves", ""):
                seccion = "parabolas"
            por_id[s["id"]] = s
            lista.append({"id": s["id"], "titulo": s["titulo"], "referencia": ref or "", "libro": libro,
                          "testamento": "antiguo" if ORDEN[libro] < ORDEN["Mateo"] else "nuevo", "seccion": seccion,
                          "tema": s.get("tema", ""), "claves": s.get("claves", ""),
                          "_orden": (ORDEN[libro], c["cap"] if c else 0, (c["v1"] or 0) if c else 0,
                                     -((c["cap2"] * 1000 + (c["v2"] or 999)) if c else 0))})
    orden_sec = {k: i for i, (k, _) in enumerate(SECCIONES)}
    lista.sort(key=lambda h: (h["testamento"] != "antiguo", orden_sec[h["seccion"]], h["_orden"], h["titulo"]))
    for h in lista:
        del h["_orden"]
    return lista, por_id


def _firma() -> tuple:
    return tuple((str(p), p.stat().st_mtime_ns) for p in archivos())


def historias() -> list[dict]:
    """Todas las historias bíblicas, ordenadas por testamento, sección y lugar en la Biblia.
    Cada una: id, titulo, referencia, libro, testamento (antiguo|nuevo), seccion, tema y claves (para buscar)."""
    return _leer(_firma())[0]


def listado() -> dict:
    """Lo que pide el selector: las historias y los nombres de testamentos y secciones, en orden."""
    lista = historias()
    presentes = {h["seccion"] for h in lista}
    return {"total": len(lista), "historias": lista, "contexto": CONTEXTO,
            "testamentos": [{"id": "antiguo", "nombre": "Antiguo Testamento"}, {"id": "nuevo", "nombre": "Nuevo Testamento"}],
            "secciones": [{"id": k, "nombre": n} for k, n in SECCIONES if k in presentes]}


def semilla(sid: str) -> dict | None:
    return _leer(_firma())[1].get(sid)


def escenario(eid: str) -> dict | None:
    """«<id>--<contexto>» (o solo «<id>») → escenario con la misma forma que escribe compilar.py."""
    sid, _, ctx_id = str(eid).partition("--")
    if not sid.startswith("biblia-"):
        return None
    s = semilla(sid)
    if not s:
        return None
    from backlot.local.catalogo import POR_ID
    try:
        from backlot.local.recetario.compilar import CONTEXTOS
    except Exception:  # noqa: BLE001 — sin compilador a mano se usa el contexto familiar mínimo
        CONTEXTOS = [{"id": CONTEXTO, "nombre": "En familia", "formato": "horizontal", "musica": "alegre", "cierre": "Compártelo con tu familia"}]
    ctx = next((c for c in CONTEXTOS if c["id"] == (ctx_id or CONTEXTO)), None)
    if ctx is None:
        return None
    return {
        "id": f"{sid}--{ctx['id']}", "categoria": "cuento", "idea": s["idea"], "semilla": sid, "contexto": ctx["id"],
        "contexto_nombre": ctx["nombre"], "titulo": s["titulo"], "tema": s["tema"], "descripcion": s["descripcion"], "claves": s["claves"],
        "formato": s.get("formato") or ctx["formato"], "musica": s.get("musica") or ctx["musica"],
        "paleta": ctx.get("paleta") or s.get("paleta") or POR_ID[s["idea"]]["paleta"], "cierre_contexto": ctx["cierre"],
        "contenido": {k: v for k, v in s.items() if k not in ("id", "idea", "titulo", "tema", "descripcion", "claves", "paleta", "musica", "formato")},
    }


def obtener(eid: str) -> dict | None:
    """El escenario del índice compilado y, si aún no está (semillas nuevas sin recompilar), el armado desde la semilla."""
    from backlot.local.recetario import indice
    return indice.obtener(eid) or escenario(eid)
