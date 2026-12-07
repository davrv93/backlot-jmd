"""Rasgos de los actores, armados por partes sobre un mismo esqueleto (la parte 3D los dibuja después).

Vocabulario (todo opcional salvo «edad» en las personas):
    edad:     nino | joven | adulto | mayor
    barba, bigote: true
    pelo:     corto | largo | canoso | calvo | recogido
    tocado:   sombrero | gorra | casco | gorro
    lentes:   true | "sol"
    mochila:  true
    rol:      profeta (cabeza cubierta con el manto, barba, bastón; Samuel, Elías, Eliseo, Isaías, Jeremías, Natán,
              Moisés, Juan el Bautista también se reconocen por su nombre o «ref» en la parte 3D)
    ropa:     moderna | formal | casual | deportiva | abrigo | impermeable | traje_espacial | uniforme_generico | delantal |
              tunica | tunica_real
              (moderna = la ropa de siempre del avatar, el valor por defecto. tunica = ropa de tiempos antiguos: túnica larga,
              manto, velo en las mujeres, paño en la cabeza y sandalias en los hombres, en colores de tierra que varían con
              la semilla. tunica_real = reyes y reinas: colores más ricos y una corona sencilla. Nunca joyas ni aretes.)
    color_ropa, color_pelo, color_barba, color_tocado, color: "#rrggbb" (de caracteristicas.COLORES y algunos de pelo)

Los oficios dan rasgos por defecto («astronauta» → traje espacial y casco, «bombero» → uniforme y casco); lo que la
frase dice después manda sobre eso. Los rasgos que no van con el actor («un perro con sombrero») no se inventan:
se informan como piezas que faltan.
"""

from __future__ import annotations

import re
import unicodedata

from backlot.local import caracteristicas

EDADES = ("nino", "joven", "adulto", "mayor")
PELOS = ("corto", "largo", "canoso", "calvo", "recogido")
TOCADOS = ("sombrero", "gorra", "casco", "gorro")
ROPAS = ("moderna", "formal", "casual", "deportiva", "abrigo", "impermeable", "traje_espacial", "uniforme_generico", "delantal",
         "tunica", "tunica_real")
ROPA_DEFECTO = "moderna"
# Ropa de tiempos antiguos (historias bíblicas para niños): la parte 3D la arma sobre el mismo esqueleto del avatar.
ROPAS_ANTIGUAS = ("tunica", "tunica_real")
# Actores que llevan rasgos de persona (el robot solo color).
CON_CUERPO = {"persona", "nino"}

# Nombre (normalizado, singular o plural) → rasgos por defecto. «tipo» cambia el tipo de actor del grafo.
ROLES: dict[str, dict] = {
    "astronauta": {"tipo": "persona", "ropa": "traje_espacial", "tocado": "casco"},
    "bombero": {"ropa": "uniforme_generico", "tocado": "casco"}, "bombera": {"ropa": "uniforme_generico", "tocado": "casco"},
    "policia": {"ropa": "uniforme_generico", "tocado": "gorra"},
    "doctor": {"ropa": "uniforme_generico"}, "doctora": {"ropa": "uniforme_generico"}, "medico": {"ropa": "uniforme_generico"},
    "medica": {"ropa": "uniforme_generico"}, "enfermero": {"ropa": "uniforme_generico"}, "enfermera": {"ropa": "uniforme_generico"},
    "cientifico": {"ropa": "uniforme_generico"}, "cientifica": {"ropa": "uniforme_generico"},
    "cocinero": {"ropa": "delantal", "tocado": "gorro"}, "cocinera": {"ropa": "delantal", "tocado": "gorro"},
    "chef": {"ropa": "delantal", "tocado": "gorro"}, "panadero": {"ropa": "delantal", "tocado": "gorro"},
    "panadera": {"ropa": "delantal", "tocado": "gorro"}, "mesero": {"ropa": "delantal"}, "mesera": {"ropa": "delantal"},
    "mozo": {"ropa": "delantal"}, "carpintero": {"ropa": "delantal"}, "pintor": {"ropa": "delantal"}, "pintora": {"ropa": "delantal"},
    "jardinero": {"ropa": "delantal", "tocado": "sombrero"}, "jardinera": {"ropa": "delantal", "tocado": "sombrero"},
    "obrero": {"ropa": "uniforme_generico", "tocado": "casco"}, "obrera": {"ropa": "uniforme_generico", "tocado": "casco"},
    "albanil": {"ropa": "uniforme_generico", "tocado": "casco"}, "mecanico": {"ropa": "uniforme_generico"},
    "mecanica": {"ropa": "uniforme_generico"}, "cartero": {"ropa": "uniforme_generico", "tocado": "gorra"},
    "barrendero": {"ropa": "uniforme_generico", "tocado": "gorra"}, "barrendera": {"ropa": "uniforme_generico", "tocado": "gorra"},
    "guardaparques": {"ropa": "uniforme_generico", "tocado": "sombrero"},
    "explorador": {"tocado": "sombrero", "mochila": True}, "exploradora": {"tocado": "sombrero", "mochila": True},
    "mochilero": {"mochila": True}, "mochilera": {"mochila": True},
    "estudiante": {"edad": "joven", "mochila": True}, "escolar": {"mochila": True, "ropa": "uniforme_generico"},
    "ejecutivo": {"ropa": "formal"}, "ejecutiva": {"ropa": "formal"}, "novio": {"ropa": "formal"}, "novia": {"ropa": "formal"},
    "vigilante": {"ropa": "uniforme_generico", "tocado": "gorra"}, "sereno": {"ropa": "uniforme_generico", "tocado": "gorra"},
    "ciclista": {"tocado": "casco", "ropa": "deportiva"}, "motociclista": {"tocado": "casco"}, "motorizado": {"tocado": "casco"},
    "piloto": {"ropa": "uniforme_generico", "tocado": "gorra"}, "chofer": {}, "taxista": {}, "marinero": {"ropa": "uniforme_generico"},
    "capitan": {"ropa": "uniforme_generico", "tocado": "gorra"},
    "caballero": {"ropa": "formal"}, "dama": {"ropa": "formal"},
    "atleta": {"ropa": "deportiva"}, "deportista": {"ropa": "deportiva"}, "futbolista": {"ropa": "deportiva"},
    "corredor": {"ropa": "deportiva"}, "corredora": {"ropa": "deportiva"},
    "campesino": {"tocado": "sombrero"}, "campesina": {"tocado": "sombrero"},
    "anciano": {"edad": "mayor"}, "anciana": {"edad": "mayor"}, "ancianito": {"edad": "mayor"}, "ancianita": {"edad": "mayor"},
    "abuelo": {"edad": "mayor"}, "abuela": {"edad": "mayor"}, "abuelito": {"edad": "mayor"}, "abuelita": {"edad": "mayor"},
    "viejito": {"edad": "mayor"}, "viejita": {"edad": "mayor"},
    "joven": {"edad": "joven"}, "chico": {"edad": "joven"}, "chica": {"edad": "joven"}, "muchacho": {"edad": "joven"},
    "muchacha": {"edad": "joven"}, "adolescente": {"edad": "joven"}, "senorita": {"edad": "joven"},
    # Reyes y personajes de las historias antiguas.
    "rey": {"ropa": "tunica_real"}, "reina": {"ropa": "tunica_real"}, "principe": {"ropa": "tunica_real"},
    "princesa": {"ropa": "tunica_real"}, "faraon": {"ropa": "tunica_real"}, "reyes magos": {"ropa": "tunica_real"},
    # profetas: la parte 3D los cubre con el manto sobre la cabeza, con barba y bastón (vestuario-3d.js → esProfeta)
    "profeta": {"ropa": "tunica", "rol": "profeta"}, "profetisa": {"ropa": "tunica", "rol": "profeta"},
    "vidente": {"ropa": "tunica", "rol": "profeta"}, "apostol": {"ropa": "tunica"}, "discipulo": {"ropa": "tunica"},
}
# Oficios que traen su objeto en la mano («un guitarrista» toca una guitarra).
ROL_OBJETO = {"guitarrista": "guitarra", "fotografo": "camara_fotos", "fotografa": "camara_fotos", "cantante": "microfono",
              "barrendero": "escoba", "barrendera": "escoba"}

# Colores de pelo que no están en caracteristicas.COLORES.
COLOR_PELO = {"rubio": "#e3c16f", "castano": "#6b4423", "pelirrojo": "#b5472a", "canoso": "#d9d9d6", "cano": "#d9d9d6"}
_C = "|".join(p for p, _, _ in caracteristicas.COLORES)
_COLOR = r"(?:de\s+color\s+|color\s+)?(" + _C + r"|rubi[oa]s?|castan[oa]s?|canos[oa]s?|oscur[oa]s?|clar[oa]s?)"

PRENDAS = (r"tunica|tunicas|manto|mantos|polo|polos|camisa|camiseta|vestido|casaca|chompa|abrigo|poncho|terno|traje|buzo|polera|blusa|chaqueta|"
           r"uniforme|impermeable|falda|pantalon|ropa|chaleco|bata|delantal|mandil|overol|saco|bufanda|chalina")
# (expresión, rasgo, valor). Orden: lo más específico primero.
PATRONES: list[tuple[str, str, object]] = [
    (r"\b(?:corona|coronas|coronad[oa]s?|tunica real|manto real|vestid[oa]s? de (?:rey|reina)|ropa de (?:rey|reina)|"
     r"ropa real|traje real)\b", "ropa", "tunica_real"),
    (r"\b(?:tunica|tunicas|manto|mantos|toga|togas|ropa antigua|ropas antiguas|vestimenta antigua|ropa de (?:pastor|pastora|"
     r"la biblia|esa epoca)|sandalias)\b", "ropa", "tunica"),
    (r"\btraje (?:espacial|de astronauta)\b", "ropa", "traje_espacial"),
    (r"\b(?:impermeable|capa de lluvia|poncho de lluvia|poncho impermeable)\b", "ropa", "impermeable"),
    (r"\b(?:ropa deportiva|ropa de deporte|buzo|buzos|short|shorts|zapatillas|camiseta de futbol|uniforme deportivo|de deporte)\b",
     "ropa", "deportiva"),
    (r"\b(?:delantal|mandil)\b", "ropa", "delantal"),
    (r"\b(?:uniforme|uniformado|uniformada|bata|bata blanca|overol|mameluco)\b", "ropa", "uniforme_generico"),
    (r"\b(?:terno|traje formal|de traje|en traje|corbata|de gala|vestido de gala|elegante|elegantes|saco y corbata|smoking)\b",
     "ropa", "formal"),
    (r"\b(?:abrigo|abrigad[oa]s?|casaca|chompa|chaqueta|poncho|bufanda|chalina|polera)\b", "ropa", "abrigo"),
    (r"\b(?:polo|jean|jeans|camiseta|ropa casual|casual|blusa|camisa|(?<!vestid[oa] )vestido(?!\s+de\b))\b", "ropa", "casual"),
    (r"\b(?:barba|barbas|barbita|barbud[oa]|barbuda)\b", "barba", True),
    (r"\bbigot(?:e|es|ito|ud[oa])\b", "bigote", True),
    (r"\b(?:calv[oa]|pelad[oa]|cabeza rapada|rapad[oa]|sin pelo)\b", "pelo", "calvo"),
    (r"\b(?:canos[oa]s?|canas|(?:pelo|cabello) (?:blanco|gris|cano))\b", "pelo", "canoso"),
    (r"\b(?:cola de caballo|colita|trenza|trenzas|chongo|(?:pelo|cabello) recogido|(?:con|su|un|de) mono)\b", "pelo", "recogido"),
    (r"\b(?:(?:pelo|cabello) (?:muy )?largo|melena|cabellera|pelo suelto)\b", "pelo", "largo"),
    (r"\b(?:pelo|cabello) (?:muy )?corto\b", "pelo", "corto"),
    (r"\b(?:sombrero|sombreros|sombrerito|chupalla|sombrero de paja)\b", "tocado", "sombrero"),
    (r"\b(?:gorra|gorras|gorrita|jockey|cachucha|visera)\b", "tocado", "gorra"),
    (r"\b(?:casco|cascos|casquito)\b", "tocado", "casco"),
    (r"\b(?:gorro|gorros|gorrito|chullo|chullos|gorro de lana|boina)\b", "tocado", "gorro"),
    (r"\b(?:lentes de sol|gafas de sol|lentes oscuros|gafas oscuras)\b", "lentes", "sol"),
    (r"\b(?:lentes|anteojos|gafas|lentecitos)\b", "lentes", True),
]
_PATRONES = [(re.compile(p), k, v) for p, k, v in PATRONES]
# Edad dicha junto al nombre: «un hombre mayor», «una mujer de edad», «un señor muy anciano».
_EDAD_DESPUES = re.compile(r"^\s*(?:muy\s+)?(mayor|mayores|de edad|de la tercera edad|ancian[oa]s?|viejit[oa]s?|jovencit[oa]s?|"
                           r"joven|jovenes|adolescentes?)\b")
_EDAD_ANTES = re.compile(r"\b(adulto mayor|adulta mayor|adultos mayores)\s*$")
EDAD_PALABRA = {"mayor": "mayor", "mayores": "mayor", "de edad": "mayor", "de la tercera edad": "mayor", "joven": "joven",
                "jovenes": "joven", "adolescente": "joven", "adolescentes": "joven"}

# Palabras que el corrector de tipeo no debe tocar (gramatica.corregir): «canas» no es «canoa».
PALABRAS = frozenset(w for p, _, _ in PATRONES for w in re.findall(r"[a-z]{4,}", p)) | frozenset(
    "barba bigote sombrero gorra casco lentes gafas anteojos chompa casaca poncho buzo terno corbata delantal mandil uniforme "
    "bata melena trenza trenzas calvo calva canoso canosa canas rubio rubia castano castana pelirrojo pelirroja chullo boina "
    "pelo cabello mayor".split())


def _hex(palabra: str) -> str | None:
    p = re.sub(r"s$", "", palabra)
    for base, hexa in COLOR_PELO.items():
        if p.startswith(base[:-1]):
            return hexa
    for patron, hexa, _ in caracteristicas.COLORES:
        if re.fullmatch(r"(?:" + patron + r")", palabra):
            return hexa
    return None


def color_tras(texto: str) -> str | None:
    """Color dicho justo después («rojo», «de color azul»)."""
    m = re.match(r"^\s*" + _COLOR + r"\b", texto)
    if not m or m.group(1).startswith(("oscur", "clar")):
        return None
    return _hex(m.group(1))


def de_rol(nombre: str | None) -> dict:
    """Rasgos por defecto del nombre que usó la persona («astronauta», «abuela», «cocineros»)."""
    if not nombre:
        return {}
    n = "".join(c for c in unicodedata.normalize("NFD", nombre.lower()) if unicodedata.category(c) != "Mn")
    for clave in (n, re.sub(r"es$", "", n), re.sub(r"s$", "", n)):
        if clave in ROLES:
            return dict(ROLES[clave])
    return {}


def edad_junto(despues: str, antes: str = "") -> str | None:
    m = _EDAD_DESPUES.match(despues)
    if m:
        w = m.group(1)
        return EDAD_PALABRA.get(w) or ("mayor" if w.startswith(("ancian", "viejit")) else "joven")
    if _EDAD_ANTES.search(antes):
        return "mayor"
    return None


def extraer(segmento: str, base: int = 0, ocupados: list[tuple[int, int]] = ()) -> tuple[dict, list[tuple[int, int]]]:
    """Rasgos dichos en un tramo de texto normalizado. (rasgos, tramos usados en coordenadas del texto completo)."""
    rasgos: dict = {}
    tramos: list[tuple[int, int]] = []
    for patron, clave, valor in _PATRONES:
        for m in patron.finditer(segmento):
            a, b = base + m.start(), base + m.end()
            if any(not (b <= x or a >= y) for x, y in list(ocupados) + tramos):
                continue
            if clave in rasgos:
                tramos.append((a, b))
                continue
            rasgos[clave] = valor
            tramos.append((a, b))
            resto = segmento[m.end():]
            color = color_tras(resto)
            if clave == "ropa" and color:
                rasgos["color_ropa"] = color
            elif clave == "tocado" and color:
                rasgos["color_tocado"] = color
            elif clave == "barba" and color:
                rasgos["color_barba"] = color
            if clave == "pelo" and valor == "canoso":
                rasgos.setdefault("color_pelo", COLOR_PELO["canoso"])
            break
    # Pelo: «de pelo negro», «cabello rubio», «pelirroja», «rubia».
    m = re.search(r"\b(?:pelo|cabello|melena|cabellera)\s+(?:muy\s+)?(?:largo\s+|corto\s+|suelto\s+)?(?:y\s+)?" + _COLOR, segmento)
    if m:
        c = _hex(m.group(1)) if not m.group(1).startswith(("oscur", "clar")) else ("#2b2118" if m.group(1).startswith("oscur") else "#c9a66b")
        if c:
            rasgos["color_pelo"] = c
    else:
        m = re.search(r"\b(pelirroj[oa]s?|rubi[oa]s?|castan[oa]s?)\b", segmento)
        if m:
            rasgos["color_pelo"] = _hex(m.group(1))
    # Ropa por color: «vestida de rojo», «una señora de azul», «de chompa verde».
    if "color_ropa" not in rasgos:
        m = (re.search(r"\b(?:" + PRENDAS + r")\s+" + _COLOR, segmento)
             or re.search(r"\bvestid[oa]s?\s+(?:de|con)\s+" + _COLOR, segmento)
             or re.match(r"^\s*(?:\w+\s+)?de\s+" + _COLOR + r"\b", segmento))
        if m and not m.group(1).startswith(("oscur", "clar", "rubi", "castan", "canos")):
            rasgos["color_ropa"] = _hex(m.group(1))
    return {k: v for k, v in rasgos.items() if v is not None}, tramos
