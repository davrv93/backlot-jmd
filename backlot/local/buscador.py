"""Buscador local de Backlot: pedido en español → idea del catálogo, sin IA.

Tres capas, todas en esta máquina:

1. Embeddings por hashing. Cada texto se vuelve un vector disperso con
   palabras (raíz simple), bigramas, n-gramas de 3 a 5 letras (aguantan
   errores de tipeo: «mimca», «cansion») y conceptos de un diccionario de
   sinónimos («charada» y «adivinar» suman al concepto §mimica). Pesos TF-IDF
   calculados sobre el catálogo y similitud coseno contra cada ejemplo.
2. Reglas: expresiones que empujan una categoría o una idea concreta
   («receta» → receta de cocina, «top 10» → listas).
3. Embeddings densos locales (vectores.py: multilingual-e5-small dentro de Python,
   sin servidor), mezclados al 30 %. Si el modelo no está, se queda en las capas 1 y 2.
"""

from __future__ import annotations

import hashlib
import math
import re
import unicodedata
from functools import lru_cache

from backlot.local import vectores
from backlot.local.catalogo import IDEAS, POR_ID
from backlot.local.cine import gramatica as _gramatica_cine
from backlot.local.escenas import gramatica as _gramatica

STOP = set("""a al algo ante asi con contra cual de del desde donde el ella ellos en entre era es esa ese eso esta este esto
fue ha hace hacer haz hazme la las le les lo los me mi mis muy no nos o os para pero por porque que quiero quisiera se sea
ser si sin sobre su sus te tu tus un una uno unos unas y ya yo video videos videito necesito puedes podrias crea crear creame
genera generar generame arma armar armame dame quieres algun alguna tipo estilo forma manera mas bien bonito""".split())

# Concepto → palabras que lo activan (normalizadas, sin tildes). Es la capa de
# «sinónimos» que un embedding entrenado aprendería solo; aquí se escribe a mano.
CONCEPTOS = {
    "cancion": "cancion canciones cancioncita letra lyric lyrics cantar cantado cantada coro estrofa karaoke rap freestyle jingle melodia himno nana tema musical pista",
    "novela": "novela novelas telenovela drama dramatico dramatica capitulo capitulos serie trama personajes episodio",
    "mimica": "mimica mimicas charada charadas gestos adivina adivinar actuar imitar imita pantomima",
    "render": "render renders 3d tridimensional maqueta mockup girando giratorio rotando modelo3d",
    "tutorial": "tutorial tutoriales paso pasos ensena ensename aprender aprende guia instructivo explicame",
    "cocina": "receta recetas cocina cocinar plato platos comida preparar ingredientes postre",
    "oferta": "oferta ofertas descuento descuentos promocion rebaja liquidacion barato cyber",
    "cuento": "cuento cuentos fabula leyenda mito habia",
    "quiz": "quiz trivia preguntas pregunta test examen concurso",
    "top": "top ranking mejores lista listas",
    "frase": "frase frases mensaje reflexion cita versiculo poema poesia",
    "datos": "estadisticas cifras numeros datos porcentaje grafico infografia",
    "ninos": "nino ninos nina ninas infantil chicos pequenos jardin inicial",
    "amor": "amor romantico romantica pareja enamorados novia novio",
    "miedo": "misterio suspenso enigma detective pista",
    "espacio": "espacio planeta planetas galaxia universo astronomia",
    "venta": "vender venta anuncio publicidad comercial marketing negocio tienda",
}
_PALABRA_A_CONCEPTO: dict[str, str] = {}
for _c, _ws in CONCEPTOS.items():
    for _w in _ws.split():
        _PALABRA_A_CONCEPTO[_w] = _c

# (expresión sobre texto normalizado, categoría o idea, empuje, motivo legible)
REGLAS: list[tuple[str, str, float, str]] = [
    (r"\bmimica|\bcharada|adivina (el|la|que)|sin hablar", "cat:mimica", 0.30, "habla de mímica"),
    (r"\bcancion|\bletra\b|karaoke|\brap\b|jingle|\bcantad|\bcantar|\bhimno|\bnana\b", "cat:cancion", 0.30, "pide una canción"),
    (r"telenovela|\bnovela|\bcapitulo|\bepisodio", "cat:novela", 0.30, "pide una novela"),
    (r"\brender|\b3d\b|maqueta|tridimensional|mockup|girando", "cat:render", 0.30, "pide un render 3D"),
    (r"\bcuento|\bfabula|\bleyenda|habia una vez", "cat:cuento", 0.28, "pide un cuento"),
    (r"tutorial|paso a paso|\bcomo (hacer|preparar|usar|instalar|configurar|cuidar)\b|ensename", "cat:tutorial", 0.18, "pide enseñar algo"),
    (r"\bque es\b|\bcomo funciona|explica", "cat:educativo", 0.16, "pide una explicación"),
    (r"\btop\s*\d+|\branking|\blos \d+ mejores|\b\d+ (consejos|tips|razones|errores|lugares|habitos|herramientas)", "cat:top", 0.22, "pide una lista numerada"),
    (r"\btrivia|\bquiz\b|verdadero o falso|preguntas", "cat:quiz", 0.26, "pide preguntas"),
    (r"\bperfume|\bfragancia|\b9 ?pm\b|\bafnan|anuncio editorial|estilo (vogue|revista)", "idea:pro-editorial", 0.55, "es el anuncio editorial de perfume"),
    (r"\boferta|descuento|\bpromo|\banuncio|vender|\blanzamiento|inaugura|\binvitacion", "cat:promo", 0.22, "es para vender o anunciar"),
    (r"estadistic|\bcifras|resultados del mes|encuesta|infografia", "cat:datos", 0.24, "pide cifras"),
    (r"\bfrase|\bpoema|\bpoesia|reflexion|versiculo|felicita", "cat:frase", 0.24, "pide una frase o mensaje"),
    (r"\breceta|\bcocin", "idea:tut-receta", 0.30, "es una receta"),
    (r"\bexcel\b|buscarv|tabla dinamica", "idea:tut-excel", 0.32, "menciona Excel"),
    (r"\bpython|javascript|programa(r|cion)|\bcodigo\b", "idea:tut-codigo", 0.26, "es de programación"),
    (r"cumplea", "idea:can-cumple", 0.20, "es un cumpleaños"),
    (r"cumplea", "idea:fra-felicitacion", 0.10, "es un cumpleaños"),
    (r"\bpodio|ganadores|premiacion", "idea:ren-podio", 0.30, "habla de ganadores"),
    (r"\bbotella|\bperfume|\bbebida|\blata\b", "idea:ren-botella", 0.26, "es un envase"),
    (r"\bcasa\b|inmobiliari|departamento|\bterreno", "idea:ren-casa", 0.22, "es inmobiliario"),
    (r"\bplaneta|\bgalaxia|sistema solar", "idea:ren-planeta", 0.24, "es del espacio"),
    (r"\blogo\b|\bintro\b", "idea:ren-logo", 0.24, "es una intro de marca"),
    (r"\bmenu\b|\bcarta del", "idea:pro-menu", 0.28, "es un menú"),
    (r"cuenta regresiva|\bfaltan\b|proximamente", "idea:pro-cuenta-regresiva", 0.28, "es una cuenta regresiva"),
    (r"antes y despues", "idea:pro-antes-despues", 0.34, "es un antes y después"),
    (r"\bcalculo mental|\bmatematica|multiplicar|\bsumas\b", "idea:quiz-mate", 0.32, "es de matemáticas"),
    (r"verdadero o falso", "idea:quiz-vf", 0.34, "es verdadero o falso"),
    (r"para dormir|antes de dormir", "idea:cue-dormir", 0.26, "es para dormir"),
    (r"\bcuna\b|\bbebe\b|\bnana\b", "idea:can-cuna", 0.26, "es para un bebé"),
    (r"\bdetective|misterio|policial", "idea:nov-misterio", 0.26, "es de misterio"),
    (r"terror|paranormal|\bde miedo\b|\bsusto", "idea:nov-misterio", 0.26, "pide suspenso: va como misterio, sin terror"),
    (r"\bromance|romantic|\bamor\b", "idea:nov-romance", 0.12, "es romántico"),
    (r"\bromance|romantic|\bamor\b", "idea:can-romantica", 0.12, "es romántico"),
    (r"\bemocion", "idea:mim-emociones", 0.28, "habla de emociones"),
    (r"\banimal", "idea:mim-animales", 0.12, "habla de animales"),
    (r"\banimal", "idea:top-animales", 0.08, "habla de animales"),
    (r"\bpelicula|\bseries?\b", "idea:mim-peliculas", 0.16, "habla de películas"),
    (r"\bniños|\bninos|infantil", "cat:cuento", 0.04, "es para niños"),
    (r"whatsapp|\bchat\b|mensajes", "idea:nov-chat", 0.18, "es una historia en mensajes"),
    (r"\blugares|\bdestinos|\bvisitar", "idea:top-lugares", 0.24, "habla de lugares"),
    (r"^(?=.*(mimica|charada)).*(familia|navidad|reunion|fiesta)", "idea:mim-familia", 0.16, "es para jugar en grupo"),
    (r"\bque (es|son)\b|\bsignifica", "idea:edu-que-es", 0.30, "pregunta qué es algo"),
    (r"\brazones para|\bmotivos para|\bpor que deberias", "idea:top-razones", 0.40, "pide razones"),
    (r"\bhabitos\b|\brutina de manana", "idea:top-habitos", 0.40, "pide hábitos"),
    (r"\bcuriosidad|\bdatos? curios|\bsabias que\b", "idea:top-curiosidades", 0.40, "pide curiosidades"),
    (r"\bbiblia|\bbiblic|\bjesus\b|arca de noe|\bnoe\b|\bmoises\b|\bjonas\b|david y goliat|escuela sabatica|historia sagrada", "idea:cue-biblia", 0.45, "es una historia bíblica"),
]
# Narraciones («un carro pasaba por la Panamericana», «una llama en la puna al atardecer») → escena animada.
# Las arma el léxico de escenas/gramatica.py; no aplican si el pedido nombra otro género (render, cuento, canción…).
_NARRA_VERBO, _NARRA_LUGAR = _gramatica.regla_narracion()
REGLAS += [(_NARRA_VERBO, "idea:esc-animada", 0.50, "narra algo que pasa"),
           (_NARRA_LUGAR, "idea:esc-animada", 0.30, "describe una escena"),
           # «cuento de una llama que camina…»: el género pedido manda aunque la frase se parezca a una escena.
           (r"\b(?:" + _gramatica.OTROS_GENEROS + r")\b", "idea:esc-animada", -0.25, "pide otro tipo de video")]
# Personajes que hablan entre sí («una profesora explica… y un estudiante pregunta») → cine (backlot/local/cine).
# Hace falta un rol y un verbo de habla, o pedirlo explícito; no aplica si el pedido nombra otro género (novela, canción…).
_CINE_DIALOGO, _CINE_EXPLICITO = _gramatica_cine.regla_cine()
_CINE = r"^(?:" + _CINE_DIALOGO + "|" + _CINE_EXPLICITO + ")"
REGLAS += [(_CINE, "cat:cine", 0.50, "tiene personajes que hablan"),
           (_CINE, "idea:esc-animada", -0.45, "tiene personajes que hablan"),
           (_CINE, "idea:edu-que-es", -0.30, "lo explica un personaje"),
           (_CINE, "cat:promo", -0.15, "lo cuentan personajes"),
           (_CINE + r"(?=.*\b(?:profesor\w*|maestr[oa]s?|docentes?|profe|miss|estudiantes?|alumn[oa]s?|aula|clase|explica\w*)\b)",
            "idea:cin-educativo", 0.12, "es una clase"),
           (_CINE + r"(?=.*\b(?:vendedor\w*|clientas?|clientes?|tienda|bodega|demostracion|anuncio|producto)\b)",
            "idea:cin-comercial", 0.14, "es una venta"),
           (_CINE + r"(?=.*\b(?:presentador\w*|auditorio|institucional|aniversario|escenario|bienvenida)\b)",
            "idea:cin-institucional", 0.14, "es una presentación"),
           (_CINE + r"(?=.*\b(?:convers\w*|charl\w*|dialog\w*|platic\w*|amig[oa]s?|mama|hij[oa]s?|doctor\w*|pacientes?|entrevist\w*)\b)",
            "idea:cin-conversacion", 0.12, "es una conversación")]


def normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9%$/]+", " ", t).strip()


def raiz(p: str) -> str:
    """Raíz muy simple: quita plurales y terminaciones frecuentes."""
    for suf in ("aciones", "iciones", "amente", "mente", "ciones", "cion", "ando", "iendo", "ados", "idas", "ador", "ores", "es", "s"):
        if len(p) > len(suf) + 3 and p.endswith(suf):
            return p[: -len(suf)]
    return p


def _h(rasgo: str) -> int:
    return int.from_bytes(hashlib.blake2b(rasgo.encode(), digest_size=5).digest(), "big")


def rasgos(texto: str) -> dict[int, float]:
    """Vector disperso (hash → peso) de un texto: el «embedding» local."""
    norm = normalizar(texto)
    palabras = [p for p in norm.split() if p not in STOP and len(p) > 1]
    v: dict[int, float] = {}

    def suma(r: str, w: float) -> None:
        k = _h(r)
        v[k] = v.get(k, 0.0) + w

    for p in palabras:
        suma("w:" + raiz(p), 1.0)
        c = _PALABRA_A_CONCEPTO.get(p)
        if c:
            suma("s:" + c, 1.6)
        rel = "#" + p + "#"
        grams = [rel[i:i + n] for n in (3, 4, 5) for i in range(len(rel) - n + 1)]
        for g in grams:
            suma("c:" + g, 0.6 / max(1, len(grams)) * 4)
    for a, b in zip(palabras, palabras[1:]):
        suma("b:" + raiz(a) + "_" + raiz(b), 0.8)
    for frase in ("paso a paso", "habia una vez", "tema musical", "verdadero o falso", "antes y despues", "cuenta regresiva"):
        if frase in norm:
            suma("f:" + frase, 1.5)
            c = _PALABRA_A_CONCEPTO.get(frase.split()[0])
            if c:
                suma("s:" + c, 1.0)
    # Peso sublineal: una palabra repetida no domina.
    return {k: 1 + math.log(x) if x > 1 else x for k, x in v.items()}


def _coseno(a: dict[int, float], b: dict[int, float], idf: dict[int, float]) -> float:
    if len(a) > len(b):
        a, b = b, a
    num = sum(w * b[k] * idf.get(k, 1.0) ** 2 for k, w in a.items() if k in b)
    if not num:
        return 0.0
    na = math.sqrt(sum((w * idf.get(k, 1.0)) ** 2 for k, w in a.items()))
    nb = math.sqrt(sum((w * idf.get(k, 1.0)) ** 2 for k, w in b.items()))
    return num / (na * nb)


@lru_cache(maxsize=1)
def indice() -> dict:
    """Vectores de cada idea: uno por ejemplo y uno con nombre + claves."""
    docs: list[tuple[str, dict[int, float]]] = []
    for idea in IDEAS:
        base = f"{idea['nombre']} {idea['claves']} {idea['categoria']}"
        docs.append((idea["id"], rasgos(base)))
        for e in idea["ejemplos"]:
            docs.append((idea["id"], rasgos(e + " " + idea["nombre"])))
    df: dict[int, int] = {}
    for _, v in docs:
        for k in v:
            df[k] = df.get(k, 0) + 1
    n = len(docs)
    idf = {k: math.log((n + 1) / (d + 0.5)) for k, d in df.items()}
    return {"docs": docs, "idf": idf}


# ── Capa densa: embeddings locales (vectores.py, multilingual-e5-small en onnxruntime) ──
# Similitud coseno → 0..1 para mezclarla con el hashing: «piso» es lo que saca una idea sin relación con el
# pedido y «techo» un acierto claro. Cada modelo comprime el coseno en otro rango (E5 da 0,75–0,9 incluso a
# textos sin relación), así que se mide por modelo (README, «Dense embeddings»). Otros modelos: los de siempre.
ESCALA_DENSA = {vectores.E5: (0.80, 0.92)}
ESCALA_DEFECTO = (0.30, 1.00)


def modelo_denso() -> str | None:
    """Nombre del modelo denso activo, o None (se queda solo el hashing). Alias de vectores.modelo()."""
    return vectores.modelo()


def escala_densa(sim: float, modelo: str | None) -> float:
    piso, techo = ESCALA_DENSA.get(modelo or "", ESCALA_DEFECTO)
    return min(1.0, max(0.0, (sim - piso) / (techo - piso)))


def _texto_idea(idea: dict) -> str:
    return f"{idea['nombre']}. {'; '.join(idea['ejemplos'])}. {idea['claves']}"


@lru_cache(maxsize=2)
def _indice_denso(modelo: str):
    """Matriz (ideas × d) de las ideas del catálogo, guardada en ~/.cache/backlot-local/ideas-*.npy."""
    return vectores.matriz([_texto_idea(i) for i in IDEAS], "documento", "ideas")


def puntuar(texto: str) -> list[dict]:
    """Todas las ideas con su puntaje (0..1 aprox.), de mayor a menor."""
    idx = indice()
    q = rasgos(texto)
    sem: dict[str, list[float]] = {}
    for idea_id, v in idx["docs"]:
        sem.setdefault(idea_id, []).append(_coseno(q, v, idx["idf"]))
    norm = normalizar(texto)
    empujes: dict[str, list[tuple[float, str]]] = {}
    for patron, destino, peso, motivo in REGLAS:
        if re.search(patron, norm):
            tipo, valor = destino.split(":", 1)
            for idea in IDEAS:
                if (tipo == "cat" and idea["categoria"] == valor) or (tipo == "idea" and idea["id"] == valor):
                    empujes.setdefault(idea["id"], []).append((peso, motivo))
    modelo = modelo_denso()
    denso = _indice_denso(modelo) if modelo else None
    qd = vectores.vector(texto.strip()[:400], "consulta") if denso is not None and texto.strip() else None
    sims_densas = dict(zip((i["id"] for i in IDEAS), (denso @ qd).tolist())) if qd is not None else {}

    salida = []
    for idea in IDEAS:
        s = sorted(sem[idea["id"]], reverse=True)
        semantico = 0.65 * s[0] + 0.35 * (sum(s[:3]) / min(3, len(s)))
        if sims_densas:
            semantico = 0.7 * semantico + 0.3 * escala_densa(sims_densas[idea["id"]], modelo)
        reglas = min(0.6, sum(p for p, _ in empujes.get(idea["id"], [])))
        motivos = list(dict.fromkeys(m for _, m in empujes.get(idea["id"], [])))
        salida.append({
            "id": idea["id"], "nombre": idea["nombre"], "categoria": idea["categoria"],
            "puntaje": round(semantico + reglas, 4), "semantico": round(semantico, 4),
            "reglas": round(reglas, 4), "motivos": motivos,
        })
    salida.sort(key=lambda x: x["puntaje"], reverse=True)
    return salida


def elegir(texto: str, top: int = 6) -> dict:
    ranking = puntuar(texto)
    mejor, segundo = ranking[0], ranking[1]
    confianza = max(0.0, min(1.0, mejor["puntaje"] / 0.55))
    margen = mejor["puntaje"] - segundo["puntaje"]
    seguro = mejor["puntaje"] >= 0.22 and (margen >= 0.015 or mejor["categoria"] == segundo["categoria"])
    return {
        "ranking": ranking[:top], "elegida": mejor["id"], "confianza": round(confianza, 3),
        "seguro": seguro, "margen": round(margen, 4), "idea": POR_ID[mejor["id"]],
        "denso": modelo_denso() or "",
    }
