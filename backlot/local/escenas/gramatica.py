"""Gramática de las escenas animadas: ids FIJOS de ESCENAS.md, léxico en español del
Perú, clases de actor y tablas de compatibilidad (acción × clase, acción × lugar,
actor × lugar, momento × lugar).

    .venv/bin/python -m backlot.local.escenas.gramatica      # cuenta las combinaciones

No importa nada de backlot.local: buscador.py la usa al cargar para enrutar las
narraciones («un carro pasaba por la Panamericana») a la idea «esc-animada».
"""

from __future__ import annotations

import itertools
import re
import unicodedata
from functools import lru_cache

# ── Ids (ESCENAS.md) ────────────────────────────────────────────────────────
CLASE: dict[str, str] = {
    "auto": "vehiculo_tierra", "avion": "vehiculo_aire", "barco": "vehiculo_agua", "cohete": "vehiculo_espacio",
    "dron": "vehiculo_aire", "robot": "persona", "pelota": "objeto",
    "persona": "persona", "nino": "persona", "perro": "animal_tierra", "gato": "animal_tierra", "llama": "animal_tierra",
    "caballo": "animal_tierra", "vaca": "animal_tierra", "pajaro": "animal_aire", "condor": "animal_aire",
    "mariposa": "animal_aire", "pez": "animal_agua", "delfin": "animal_agua", "tortuga": "animal_agua",
    "moto": "vehiculo_tierra", "bicicleta": "vehiculo_tierra", "mototaxi": "vehiculo_tierra", "bus": "vehiculo_tierra",
    "camion": "vehiculo_tierra", "tren": "vehiculo_tierra", "helicoptero": "vehiculo_aire", "globo": "vehiculo_aire",
    "canoa": "vehiculo_agua",
    # Cuentos infantiles e historias bíblicas para niños (animales y el bebé en brazos o en su cesta).
    "oveja": "animal_tierra", "burro": "animal_tierra", "camello": "animal_tierra", "leon": "animal_tierra",
    "paloma": "animal_aire", "gallina": "animal_tierra", "pato": "animal_aire", "conejo": "animal_tierra",
    "oso": "animal_tierra", "zorro": "animal_tierra", "rana": "animal_tierra", "cabra": "animal_tierra",
    "elefante": "animal_tierra", "jirafa": "animal_tierra", "ballena": "animal_agua", "bebe": "persona",
}
ACTORES = tuple(CLASE)
# Actor → fábrica 3D que lo dibuja (FABRICAS de assets/js/actores-3d.js y de assets/js/animales-3d.js).
# «cordero» no es otro actor: es una oveja pequeña (la fábrica de la oveja lo lee del nombre).
MODELO_3D: dict[str, str] = {a: a for a in CLASE}
CLASES = ("persona", "animal_tierra", "animal_aire", "animal_agua", "vehiculo_tierra", "vehiculo_aire",
          "vehiculo_agua", "vehiculo_espacio", "objeto")
ACCIONES = ("caminar", "correr", "saltar", "bailar", "saludar", "esperar", "dormir", "comer", "nadar", "volar", "planear",
            "aterrizar", "despegar", "flotar", "navegar", "remar", "manejar", "cruzar", "llegar", "irse", "estacionar",
            "rebotar", "caer", "girar")
LUGARES = ("carretera", "calle", "parque", "plaza", "campo", "playa", "mar", "rio", "lago", "montana", "desierto",
           "nieve", "selva", "cielo", "espacio", "estadio")
MOMENTOS = ("dia", "amanecer", "atardecer", "noche", "lluvia", "niebla", "nevando", "viento")
CAMARAS = ("lateral", "persecucion", "frente", "cenital", "general", "orbita")

# ── Compatibilidad ──────────────────────────────────────────────────────────
TIERRA = frozenset({"carretera", "calle", "parque", "plaza", "campo", "playa", "montana", "desierto", "nieve", "selva", "estadio"})
AGUA = frozenset({"mar", "rio", "lago"})
TODOS = frozenset(LUGARES)
AEREAS = frozenset({"animal_aire", "vehiculo_aire"})

# Acción → clases que la hacen (tabla del contrato).
ACCION_CLASES: dict[str, frozenset] = {
    "caminar": frozenset({"persona", "animal_tierra"}),
    "correr": frozenset({"persona", "animal_tierra"}),
    "saltar": frozenset({"persona", "animal_tierra", "objeto"}),
    "bailar": frozenset({"persona"}),
    "saludar": frozenset({"persona"}),
    "esperar": frozenset({"persona", "animal_tierra", "vehiculo_tierra"}),
    "dormir": frozenset({"persona", "animal_tierra"}),
    "comer": frozenset({"animal_tierra", "persona"}),
    "nadar": frozenset({"persona", "animal_agua"}),
    "volar": frozenset({"animal_aire", "vehiculo_aire"}),
    "planear": frozenset(),  # solo cóndor, pájaro y globo (ACCION_EXTRA)
    "aterrizar": frozenset({"animal_aire", "vehiculo_aire", "vehiculo_espacio"}),
    "despegar": frozenset({"vehiculo_aire", "vehiculo_espacio", "animal_aire"}),
    "flotar": frozenset({"vehiculo_agua", "objeto"}),
    "navegar": frozenset({"vehiculo_agua"}),
    "remar": frozenset(),  # solo la canoa
    "manejar": frozenset({"vehiculo_tierra"}),
    "cruzar": frozenset(set(CLASES) - {"vehiculo_espacio"}),
    "llegar": frozenset({"vehiculo_tierra", "persona", "animal_tierra", "vehiculo_agua", "vehiculo_aire"}),
    "irse": frozenset({"vehiculo_tierra", "persona", "animal_tierra", "vehiculo_agua", "vehiculo_aire"}),
    "estacionar": frozenset({"vehiculo_tierra"}),
    "rebotar": frozenset({"objeto"}),
    "caer": frozenset({"objeto"}),
    "girar": frozenset(CLASES),
}
# Excepciones por actor: lo que su clase no da (la tortuga camina, el perro nada) y lo que no hace.
ACCION_EXTRA = {"tortuga": {"caminar"}, "perro": {"nadar"}, "condor": {"planear"}, "pajaro": {"planear"},
                "globo": {"planear", "flotar"}, "canoa": {"remar"},
                # el pato camina y nada; la paloma camina un poco; la rana y el oso nadan; la ballena sale a respirar (saltar)
                "pato": {"caminar", "nadar", "comer"}, "paloma": {"planear", "caminar", "comer"}, "rana": {"nadar"},
                "oso": {"nadar"}, "elefante": {"nadar"}, "ballena": {"saltar"},
                # el bebé (en brazos o en su cesta) duerme, espera o flota en su canasta por el río
                "bebe": {"flotar"}}
ACCION_SIN = {"tren": {"estacionar"}, "robot": {"comer", "dormir", "nadar"}, "vaca": {"saltar"},
              "elefante": {"saltar"}, "jirafa": {"saltar", "nadar"}, "camello": {"saltar", "nadar"}, "oso": {"saltar"},
              "burro": {"nadar"}, "oveja": {"nadar"}, "cabra": {"nadar"}, "gallina": {"nadar"}, "conejo": {"nadar"},
              "leon": {"nadar"}, "zorro": {"nadar"},
              "bebe": {"caminar", "correr", "saltar", "bailar", "saludar", "comer", "nadar", "cruzar", "llegar", "irse", "girar"}}

# Acción → lugares donde tiene sentido. Volar, planear y flotar (en el aire) van «sobre» cualquier lugar.
ACCION_LUGARES: dict[str, frozenset] = {
    "caminar": TIERRA | {"espacio"}, "correr": TIERRA | {"espacio"}, "saltar": TIERRA | {"espacio"},
    "bailar": (TIERRA - {"carretera"}) | {"espacio"}, "saludar": TIERRA | {"espacio"}, "esperar": TIERRA | {"espacio"},
    "dormir": TIERRA - {"carretera", "estadio"}, "comer": TIERRA - {"carretera"},
    "nadar": AGUA, "volar": TODOS - {"espacio"}, "planear": TODOS - {"espacio"},
    "aterrizar": TIERRA | {"espacio"}, "despegar": TIERRA | {"espacio"},
    "flotar": AGUA, "navegar": AGUA, "remar": AGUA, "manejar": TIERRA - {"estadio"},
    "cruzar": TODOS, "llegar": TODOS, "irse": TODOS, "estacionar": TIERRA - {"selva"},
    "rebotar": TIERRA - {"carretera"}, "caer": TIERRA | AGUA, "girar": TODOS,
}
# (actor, acción) → lugares, cuando el actor necesita algo más estrecho (el avión aterriza en una pista).
ACCION_LUGARES_ACTOR = {
    # Pistas de aterrizaje: también las hay en la selva y entre montañas (Cusco, Juliaca).
    ("avion", "aterrizar"): frozenset({"carretera", "campo", "desierto", "playa", "nieve", "selva", "montana"}),
    ("avion", "despegar"): frozenset({"carretera", "campo", "desierto", "playa", "nieve", "selva", "montana"}),
    ("globo", "flotar"): TODOS - {"espacio"},
    ("dron", "volar"): TODOS,  # el dron también va por el espacio (ESCENAS.md)
    ("ballena", "saltar"): frozenset({"mar"}),  # sale a respirar y se zambulle
}

# Actor → lugares donde puede estar. «espacio» solo tiene cohete, dron y robot.
ACTOR_LUGARES: dict[str, frozenset] = {
    "persona": TIERRA | AGUA, "nino": TIERRA | AGUA, "robot": TIERRA | {"espacio"}, "perro": TIERRA | AGUA,
    "gato": frozenset({"calle", "parque", "plaza", "campo", "playa", "montana", "nieve", "estadio"}),
    "llama": frozenset({"montana", "campo", "nieve", "desierto", "plaza", "carretera", "parque", "calle"}),  # calles del Cusco
    "caballo": TIERRA, "vaca": frozenset({"campo", "montana", "carretera", "nieve", "selva"}),
    "pajaro": TODOS - {"espacio"}, "condor": TODOS - {"espacio", "calle", "plaza", "estadio", "parque"},
    "mariposa": frozenset({"parque", "plaza", "campo", "selva", "montana", "rio", "lago", "cielo", "playa", "calle"}),
    "pez": AGUA, "delfin": frozenset({"mar", "rio"}),
    "tortuga": frozenset({"mar", "rio", "lago", "playa", "selva", "campo", "parque", "calle", "carretera"}),
    "auto": TIERRA - {"parque"}, "moto": TIERRA - {"parque"}, "bicicleta": TIERRA,
    "mototaxi": frozenset({"calle", "carretera", "plaza", "campo", "playa", "desierto", "selva", "montana"}),
    "bus": TIERRA - {"parque"}, "camion": TIERRA - {"parque", "estadio"},
    "tren": frozenset({"campo", "montana", "desierto", "nieve", "selva", "calle"}),
    "avion": TODOS - {"espacio"}, "dron": TODOS, "helicoptero": TODOS - {"espacio"}, "globo": TODOS - {"espacio"},
    "cohete": frozenset({"espacio", "desierto", "playa", "campo", "nieve", "cielo"}),
    "barco": AGUA, "canoa": AGUA,
    "pelota": frozenset({"calle", "parque", "plaza", "campo", "playa", "estadio", "nieve", "mar", "lago", "rio"}),
    "oveja": frozenset({"campo", "montana", "parque", "nieve", "desierto", "plaza", "carretera"}),
    "burro": frozenset({"campo", "montana", "carretera", "desierto", "calle", "plaza", "playa", "parque"}),
    "camello": frozenset({"desierto", "playa", "carretera", "campo", "montana", "plaza"}),
    "leon": frozenset({"selva", "campo", "desierto", "montana", "parque"}),
    "paloma": TODOS - {"espacio"}, "gallina": frozenset({"campo", "parque", "plaza", "calle", "montana", "playa"}),
    "pato": frozenset({"lago", "rio", "parque", "campo", "plaza", "mar", "playa", "selva"}),
    "conejo": frozenset({"campo", "parque", "montana", "nieve", "selva", "plaza"}),
    "oso": frozenset({"montana", "selva", "campo", "nieve", "rio", "lago", "parque"}),
    "zorro": frozenset({"campo", "montana", "nieve", "selva", "desierto", "parque"}),
    "rana": frozenset({"lago", "rio", "selva", "parque", "campo"}),
    "cabra": frozenset({"montana", "campo", "desierto", "nieve", "plaza", "carretera"}),
    "elefante": frozenset({"selva", "campo", "desierto", "rio", "lago", "playa", "parque"}),
    "jirafa": frozenset({"campo", "desierto", "selva", "parque"}),
    "ballena": frozenset({"mar"}),
    "bebe": frozenset({"parque", "plaza", "campo", "calle", "playa", "montana", "desierto", "selva", "nieve", "rio", "lago"}),
}

# Momento → lugares donde no va (en el espacio no hay clima; en la playa no nieva).
MOMENTO_NO = {"nevando": {"playa", "mar", "desierto", "selva", "espacio"}, "lluvia": {"desierto", "espacio"},
              "niebla": {"espacio"}, "viento": {"espacio"}}

# ── Hora y clima: dos ranuras que viajan junto a «momento» (que se sigue derivando como siempre) ──
HORAS = ("dia", "amanecer", "atardecer", "noche")
CLIMAS = ("despejado", "lluvia", "tormenta", "niebla", "nevando", "viento")
# La tormenta es lluvia fuerte con relámpagos: para «momento» y para las incompatibilidades cuenta como lluvia.
CLIMA_MOMENTO = {"despejado": None, "lluvia": "lluvia", "tormenta": "lluvia", "niebla": "niebla", "nevando": "nevando", "viento": "viento"}
FRASE_CLIMA = {"despejado": "", "lluvia": "bajo la lluvia", "tormenta": "en plena tormenta", "niebla": "entre la neblina",
               "nevando": "mientras nieva", "viento": "con el viento"}
ETIQUETA_CLIMA = {"despejado": "Despejado", "lluvia": "Con lluvia", "tormenta": "Con tormenta", "niebla": "Con neblina",
                  "nevando": "Nevando", "viento": "Con viento"}


def clima_valido(clima: str, lugar: str) -> bool:
    m = CLIMA_MOMENTO.get(clima, "?")
    return m is None or (m != "?" and lugar not in MOMENTO_NO.get(m, ()))


def resolver_clima(clima: str | None, lugar: str) -> str:
    """El clima pedido, o el más parecido que vaya en el lugar (las mismas reglas que «momento»); si ninguno, despejado."""
    c = clima or "despejado"
    if clima_valido(c, lugar):
        return c
    for alt in MOMENTOS_PARECIDOS.get(CLIMA_MOMENTO[c], ()):
        if alt in CLIMAS and clima_valido(alt, lugar):
            return alt
    return "despejado"


def momento_de(hora: str, clima: str, hora_dicha: bool = True) -> str:
    """«momento» a partir de hora y clima, con la prioridad de siempre: nieve, lluvia y neblina ganan a la hora;
    la noche, el atardecer y el amanecer ganan al viento; sin nada, día."""
    m = CLIMA_MOMENTO.get(clima)
    if m in ("nevando", "lluvia", "niebla"):
        return m
    if hora in ("noche", "atardecer", "amanecer") and hora_dicha:
        return hora
    return m or hora or "dia"


def alinear_tiempo(momento: str, hora: str | None, clima: str | None) -> tuple[str, str]:
    """(hora, clima) coherentes con un «momento» ya decidido (el que cambia el editor o una versión).
    Si ya cuadran, quedan tal cual; si no, se ajusta lo mínimo para que momento_de(hora, clima) == momento."""
    hora = hora if hora in HORAS else "dia"
    clima = clima if clima in CLIMAS else "despejado"
    if momento_de(hora, clima) == momento:
        return hora, clima
    if momento in HORAS:
        return momento, (clima if clima in ("despejado", "viento") and momento != "dia" else "despejado")
    if momento == "viento":
        return ("dia" if hora not in ("dia",) else hora), "viento"
    return hora, ("tormenta" if clima == "tormenta" and momento == "lluvia" else momento)

# ── Valores por defecto ─────────────────────────────────────────────────────
# Lugares naturales en orden de preferencia: se toma el primero que admita la acción.
LUGAR_NATURAL: dict[str, tuple[str, ...]] = {
    "auto": ("carretera", "calle", "campo", "playa", "desierto", "montana"), "avion": ("cielo", "mar", "montana", "campo", "desierto"),
    "barco": ("mar", "lago", "rio"), "cohete": ("desierto", "espacio", "playa"), "dron": ("campo", "parque", "playa", "calle"),
    "robot": ("calle", "plaza", "parque", "espacio"), "pelota": ("estadio", "parque", "playa", "calle", "mar"),
    "persona": ("parque", "calle", "plaza", "playa", "mar", "campo", "montana"), "nino": ("parque", "playa", "campo", "plaza", "mar"),
    "perro": ("parque", "playa", "calle", "campo", "lago", "mar"), "gato": ("calle", "parque", "plaza", "campo"),
    "llama": ("montana", "campo", "nieve", "plaza"), "caballo": ("campo", "playa", "montana", "carretera"),
    "vaca": ("campo", "montana"), "pajaro": ("cielo", "parque", "campo", "playa"), "condor": ("montana", "cielo", "nieve", "desierto"),
    "mariposa": ("parque", "campo", "selva"), "pez": ("mar", "rio", "lago"), "delfin": ("mar", "rio"),
    "tortuga": ("playa", "mar", "rio"), "moto": ("carretera", "calle", "desierto"), "bicicleta": ("parque", "calle", "carretera", "campo"),
    "mototaxi": ("calle", "carretera", "plaza", "selva"), "bus": ("calle", "carretera", "plaza"),
    "camion": ("carretera", "desierto", "montana", "calle"), "tren": ("montana", "campo", "desierto", "nieve", "selva"),
    "helicoptero": ("cielo", "montana", "mar", "calle", "campo"), "globo": ("campo", "cielo", "desierto", "montana"),
    "canoa": ("rio", "lago", "mar"),
    "oveja": ("campo", "montana", "parque"), "burro": ("campo", "carretera", "desierto", "montana"),
    "camello": ("desierto", "playa", "carretera"), "leon": ("selva", "campo", "desierto"),
    "paloma": ("cielo", "plaza", "campo", "parque"), "gallina": ("campo", "plaza", "parque"),
    "pato": ("lago", "rio", "parque", "campo"), "conejo": ("campo", "parque", "montana"),
    "oso": ("montana", "selva", "rio"), "zorro": ("campo", "montana", "nieve"), "rana": ("lago", "rio", "selva", "parque"),
    "cabra": ("montana", "campo", "desierto"), "elefante": ("selva", "campo", "rio"), "jirafa": ("campo", "desierto", "selva"),
    "ballena": ("mar",), "bebe": ("campo", "parque", "plaza", "rio"),
}
ACCION_NATURAL: dict[str, tuple[str, ...]] = {
    "auto": ("manejar",), "moto": ("manejar",), "bicicleta": ("manejar",), "mototaxi": ("manejar",), "bus": ("manejar",),
    "camion": ("manejar",), "tren": ("manejar",), "persona": ("caminar", "nadar"), "nino": ("correr", "nadar"),
    "robot": ("caminar",), "perro": ("correr", "nadar"), "gato": ("caminar",), "llama": ("caminar",), "caballo": ("correr",),
    "vaca": ("comer", "caminar"), "pajaro": ("volar", "aterrizar"), "condor": ("planear", "volar"), "mariposa": ("volar",),
    "pez": ("nadar",), "delfin": ("nadar",), "tortuga": ("caminar", "nadar"), "avion": ("volar",), "dron": ("volar",),
    "helicoptero": ("volar",), "globo": ("flotar", "volar"), "barco": ("navegar",), "canoa": ("navegar", "remar"),
    "cohete": ("despegar", "aterrizar"), "pelota": ("rebotar", "flotar"),
    "oveja": ("caminar", "comer"), "burro": ("caminar",), "camello": ("caminar",), "leon": ("esperar", "caminar"),
    "paloma": ("volar", "aterrizar"), "gallina": ("caminar", "comer"), "pato": ("nadar", "caminar"), "conejo": ("saltar", "comer"),
    "oso": ("caminar",), "zorro": ("caminar", "correr"), "rana": ("saltar", "nadar"), "cabra": ("caminar", "comer"),
    "elefante": ("caminar",), "jirafa": ("caminar", "comer"), "ballena": ("nadar", "saltar"), "bebe": ("dormir", "esperar"),
}
# «pasa», «va», «avanza», «recorre»: moverse, y el actor dice cómo.
MOVIMIENTO = ("caminar", "correr", "manejar", "volar", "navegar", "remar", "nadar", "cruzar", "planear", "despegar", "rebotar")
CAMARA_ACCION = {
    "caminar": "lateral", "correr": "lateral", "saltar": "frente", "bailar": "orbita", "saludar": "frente", "esperar": "general",
    "dormir": "general", "comer": "lateral", "nadar": "lateral", "volar": "persecucion", "planear": "general",
    "aterrizar": "general", "despegar": "general", "flotar": "general", "navegar": "lateral", "remar": "lateral",
    "manejar": "lateral", "cruzar": "general", "llegar": "frente", "irse": "general", "estacionar": "cenital",
    "rebotar": "frente", "caer": "frente", "girar": "frente",
}
# Otra cámara para las versiones 2 y 3.
CAMARA_ALT = {"lateral": ("persecucion", "general"), "persecucion": ("lateral", "cenital"), "frente": ("orbita", "lateral"),
              "cenital": ("general", "lateral"), "general": ("orbita", "frente"), "orbita": ("frente", "general")}
MOMENTO_ALT = {"dia": ("atardecer", "amanecer", "noche"), "amanecer": ("dia", "atardecer"), "atardecer": ("noche", "dia"),
               "noche": ("amanecer", "atardecer"), "lluvia": ("noche", "niebla", "dia"), "niebla": ("amanecer", "dia"),
               "nevando": ("dia", "noche"), "viento": ("atardecer", "dia")}

# Lo más cercano cuando lo pedido no encaja (rango 0 = lo más parecido).
SUSTITUTOS = {
    "caminar": ("manejar", "nadar", "navegar", "volar", "cruzar", "correr"),
    "correr": ("manejar", "caminar", "nadar", "volar", "navegar", "cruzar"),
    "saltar": ("rebotar", "bailar", "correr", "despegar"), "bailar": ("saltar", "girar", "saludar"),
    "saludar": ("esperar", "bailar", "llegar"), "esperar": ("estacionar", "flotar", "dormir", "planear", "girar"),
    "dormir": ("esperar", "flotar", "estacionar"), "comer": ("esperar", "aterrizar", "nadar"),
    "nadar": ("navegar", "flotar", "remar", "caminar", "cruzar"), "volar": ("planear", "despegar", "saltar", "manejar", "navegar", "correr"),
    "planear": ("volar", "flotar", "girar"), "aterrizar": ("llegar", "caer", "estacionar", "esperar"),
    "despegar": ("volar", "irse", "saltar"), "flotar": ("navegar", "nadar", "planear", "esperar"),
    "navegar": ("remar", "nadar", "flotar", "manejar", "volar"), "remar": ("navegar", "nadar"),
    "manejar": ("correr", "caminar", "navegar", "volar", "cruzar", "nadar"),
    "cruzar": ("manejar", "caminar", "volar", "navegar", "nadar"), "llegar": ("aterrizar", "estacionar", "caminar"),
    "irse": ("despegar", "cruzar", "manejar"), "estacionar": ("esperar", "llegar", "aterrizar", "flotar"),
    "rebotar": ("saltar", "caer", "flotar"), "caer": ("rebotar", "aterrizar", "saltar"), "girar": ("planear", "bailar", "flotar"),
}
LUGARES_PARECIDOS = {
    "carretera": ("calle", "desierto", "campo", "montana"), "calle": ("plaza", "carretera", "parque"),
    "parque": ("plaza", "campo", "calle", "estadio"), "plaza": ("calle", "parque", "estadio"),
    "campo": ("parque", "montana", "selva", "carretera"), "playa": ("mar", "desierto", "lago", "rio"),
    "mar": ("lago", "playa", "rio", "cielo"), "rio": ("lago", "mar", "selva", "campo"), "lago": ("rio", "mar", "montana"),
    "montana": ("nieve", "campo", "cielo", "carretera"), "desierto": ("playa", "carretera", "campo"),
    "nieve": ("montana", "lago", "campo"), "selva": ("rio", "campo", "parque"), "cielo": ("montana", "mar", "campo", "espacio"),
    "espacio": ("cielo", "desierto"), "estadio": ("parque", "plaza", "calle"),
}
MOMENTOS_PARECIDOS = {"nevando": ("niebla", "viento", "lluvia", "noche"), "lluvia": ("niebla", "viento", "noche"),
                      "niebla": ("lluvia", "viento", "amanecer"), "viento": ("niebla", "dia"), "amanecer": ("dia",),
                      "atardecer": ("noche",), "noche": ("atardecer",), "dia": ("amanecer",)}
# Si la persona/niño «maneja», «rema» o «navega», el que se ve es el vehículo.
VEHICULO_DE_ACCION = {"manejar": "auto", "remar": "canoa", "navegar": "barco"}
MUSICA_ACCION = {"manejar": "pop", "correr": "pop", "volar": "epico", "planear": "epico", "despegar": "epico",
                 "bailar": "alegre", "saltar": "alegre", "rebotar": "alegre", "dormir": "cuna", "navegar": "calma",
                 "remar": "andino", "caminar": "calma", "nadar": "calma", "flotar": "calma"}

# ── Nombres para mostrar ────────────────────────────────────────────────────
# actor → (nombre con tildes, género)
NOMBRE_ACTOR = {
    "auto": ("auto", "m"), "avion": ("avión", "m"), "barco": ("barco", "m"), "cohete": ("cohete", "m"), "dron": ("dron", "m"),
    "robot": ("robot", "m"), "pelota": ("pelota", "f"), "persona": ("persona", "f"), "nino": ("niño", "m"),
    "perro": ("perro", "m"), "gato": ("gato", "m"), "llama": ("llama", "f"), "caballo": ("caballo", "m"), "vaca": ("vaca", "f"),
    "pajaro": ("pájaro", "m"), "condor": ("cóndor", "m"), "mariposa": ("mariposa", "f"), "pez": ("pez", "m"),
    "delfin": ("delfín", "m"), "tortuga": ("tortuga", "f"), "moto": ("moto", "f"), "bicicleta": ("bicicleta", "f"),
    "mototaxi": ("mototaxi", "m"), "bus": ("bus", "m"), "camion": ("camión", "m"), "tren": ("tren", "m"),
    "helicoptero": ("helicóptero", "m"), "globo": ("globo aerostático", "m"), "canoa": ("canoa", "f"),
    "oveja": ("oveja", "f"), "burro": ("burro", "m"), "camello": ("camello", "m"), "leon": ("león", "m"),
    "paloma": ("paloma", "f"), "gallina": ("gallina", "f"), "pato": ("pato", "m"), "conejo": ("conejo", "m"),
    "oso": ("oso", "m"), "zorro": ("zorro", "m"), "rana": ("rana", "f"), "cabra": ("cabra", "f"),
    "elefante": ("elefante", "m"), "jirafa": ("jirafa", "f"), "ballena": ("ballena", "f"), "bebe": ("bebé", "m"),
}
# lugar → (nombre con artículo, preposición por defecto)
NOMBRE_LUGAR = {
    "carretera": ("la carretera", "por"), "calle": ("la calle", "por"), "parque": ("el parque", "en"), "plaza": ("la plaza", "en"),
    "campo": ("el campo", "en"), "playa": ("la playa", "en"), "mar": ("el mar", "en"), "rio": ("el río", "en"),
    "lago": ("el lago", "en"), "montana": ("la montaña", "en"), "desierto": ("el desierto", "en"), "nieve": ("la nieve", "en"),
    "selva": ("la selva", "en"), "cielo": ("el cielo", "en"), "espacio": ("el espacio", "en"), "estadio": ("el estadio", "en"),
}
FRASE_MOMENTO = {"dia": "", "amanecer": "al amanecer", "atardecer": "al atardecer", "noche": "de noche",
                 "lluvia": "bajo la lluvia", "niebla": "entre la neblina", "nevando": "mientras nieva", "viento": "con el viento"}
ETIQUETA_MOMENTO = {"dia": "De día", "amanecer": "Al amanecer", "atardecer": "Al atardecer", "noche": "De noche",
                    "lluvia": "Con lluvia", "niebla": "Con neblina", "nevando": "Nevando", "viento": "Con viento"}
ETIQUETA_CAMARA = {"lateral": "Vista de lado", "persecucion": "Cámara que lo sigue", "frente": "De frente",
                   "cenital": "Desde arriba", "general": "Plano general", "orbita": "Cámara que gira"}
VERBO = {"caminar": "camina", "correr": "corre", "saltar": "salta", "bailar": "baila", "saludar": "saluda", "esperar": "espera",
         "dormir": "duerme", "comer": "come", "nadar": "nada", "volar": "vuela", "planear": "planea", "aterrizar": "aterriza",
         "despegar": "despega", "flotar": "flota", "navegar": "navega", "remar": "avanza a remo", "manejar": "avanza",
         "cruzar": "cruza", "llegar": "llega", "irse": "se va", "estacionar": "se estaciona", "rebotar": "rebota",
         "caer": "cae", "girar": "gira"}
# Acciones que recorren el lugar («por la playa») y las que pasan en un punto («en la playa»).
RECORREN = {"caminar", "correr", "manejar", "navegar", "remar", "cruzar", "irse", "nadar"}


def normalizar(texto: str) -> str:
    """Igual que buscador.normalizar (minúsculas, sin tildes, solo letras y números)."""
    t = unicodedata.normalize("NFD", (texto or "").lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9%$/]+", " ", t).strip()


# Cómo se escribe en el chat → cómo lo entiende el léxico.
CHAT = {"x": "por", "q": "que", "k": "que", "ke": "que", "kiero": "quiero", "kieres": "quieres", "xq": "porque", "pq": "porque",
        "xfa": "por favor", "porfa": "por favor", "d": "de", "av": "avenida", "avda": "avenida", "jr": "jiron", "tmb": "tambien",
        "tb": "tambien", "pa": "para", "pal": "para el", "bn": "bien", "aki": "aqui", "aca": "aqui", "kmo": "como", "xa": "para",
        "dnd": "donde", "toy": "estoy", "sta": "esta", "stan": "estan"}


def normalizar_chat(texto: str) -> str:
    """Abreviaturas de chat y errores de tipeo («atardeser», «yuvia», «carretra») → la palabra del léxico."""
    return " ".join(corregir(CHAT.get(w, w)) for w in normalizar(texto).split())


# Palabras comunes que se parecen a una del léxico y no deben «corregirse» («cierra» no es «sierra»).
NO_CORREGIR = set("""bolsa bolsas cocina cierra cierran casa casas cosa cosas caza cazar baca bello bella vello halla haya hayas pasa paso para pero
perro hasta mismo misma medio media mundo mucho mucha poco poca todo toda todos todas otro otra cada nada nadie siempre
nunca ahora antes despues tambien porque quiero quiere hacer haciendo hecho video videos escena clip toma plano camara""".split())


def clave_fonetica(w: str) -> str:
    w = w.replace("ch", "#").replace("ll", "y").replace("qu", "k").replace("v", "b").replace("z", "s").replace("x", "ks")
    w = re.sub(r"c(?=[ei])", "s", w).replace("c", "k")
    w = re.sub(r"g(?=[ei])", "j", w).replace("gu", "g")
    w = re.sub(r"^h", "", w).replace("h", "")
    w = re.sub(r"y$", "i", w)
    return re.sub(r"(.)\1+", r"\1", w).replace("#", "ch")


@lru_cache(maxsize=1)
def _vocabulario() -> tuple[frozenset, dict, dict]:
    """(palabras del léxico, clave fonética → palabra, borrado de una letra → palabras)."""
    palabras: set[str] = set()
    for campo, tabla in (("actor", LEX_ACTOR), ("lugar", LEX_LUGAR), ("momento", LEX_MOMENTO), ("camara", LEX_CAMARA),
                         ("accion", LEX_ACCION)):
        for entradas in tabla.values():
            for formas, _, _ in entradas:
                if formas.startswith("re:"):
                    continue
                for f in formas.split("|"):
                    for w in (_ampliar(f.strip()) if campo in ("actor", "lugar") else {f.strip()}):
                        palabras.update(x for x in w.split() if len(x) >= 4)
    claves: dict[str, str | None] = {}
    for w in palabras:
        k = clave_fonetica(w)
        claves[k] = w if claves.get(k, w) == w else None  # clave ambigua: no se usa
    borrados: dict[str, set[str]] = {}
    for w in palabras:
        if len(w) >= 6:
            for i in range(len(w)):
                borrados.setdefault(w[:i] + w[i + 1:], set()).add(w)
    return frozenset(palabras), {k: v for k, v in claves.items() if v}, borrados


# Rasgos de las personas (escenas/rasgos.py): tampoco se «corrigen» («canas» no es «canoa», «barba» no es «barca»).
PALABRAS_RASGO = frozenset("""barba barbas barbita barbudo barbuda bigote bigotes bigotito bigotudo sombrero sombreros sombrerito
chupalla gorra gorras gorrita jockey cachucha visera casco cascos casquito gorro gorros gorrito chullo chullos boina lentes gafas
anteojos lentecitos chompa casaca poncho buzo buzos terno corbata delantal mandil uniforme uniformado uniformada bata overol
mameluco melena cabellera trenza trenzas chongo colita calvo calva pelado pelada rapado rapada canoso canosa canosos canas
rubio rubia rubios rubias castano castana pelirrojo pelirroja cabello pelo mayor mayores impermeable abrigo abrigado abrigada
chaqueta bufanda chalina polera camisa camiseta blusa vestido vestida falda pantalon chaleco zapatillas short shorts jeans
elegante""".split())


@lru_cache(maxsize=1)
def _protegidas() -> frozenset:
    """Nombres de los objetos del catálogo (escenas/objetos.py) y de los rasgos, con plural y diminutivo: el corrector
    de tipeo no los cambia por una palabra del léxico («paraguas» no es «piraguas», «lonchera» no es «lonchea»)."""
    palabras = set(PALABRAS_RASGO)
    try:
        from backlot.local.escenas.objetos import CATALOGO
    except Exception:  # noqa: BLE001 — sin catálogo, el corrector funciona como antes
        CATALOGO = []
    for o in CATALOGO:
        for s in o["sinonimos"]:
            for w in normalizar(s).split():
                if len(w) >= 4:
                    palabras |= _ampliar(w)
    return frozenset(palabras)


@lru_cache(maxsize=8192)
def corregir(w: str) -> str:
    if len(w) < 4 or w in NO_CORREGIR or not w.isalpha() or w in _protegidas():
        return w
    palabras, claves, borrados = _vocabulario()
    if w in palabras:
        return w
    k = clave_fonetica(w)
    if k in claves:
        return claves[k]
    if len(w) >= 6:
        # Una letra de más o de menos (6+ letras) o cambiada (7+); solo si la corrección es única.
        cand = set(borrados.get(w, ()))
        for i in range(len(w)):
            d = w[:i] + w[i + 1:]
            if d in palabras:
                cand.add(d)
            if len(w) >= 7:
                cand |= borrados.get(d, set())
        cand = {c for c in cand if abs(len(c) - len(w)) <= 1 and c[0] == w[0]}
        if len(cand) == 1:
            return cand.pop()
    return w


# «un globo despega… no, mejor un globo vuela»: lo que viene después de la corrección manda.
_CORRECCION = re.compile(r"(?:\.\.\.|…|[,.;:!?—-])\s*(?:no+|mejor dicho|mejor|digo|perd[oó]n|o sea|quiero decir|corrijo)\b[\s,.:]*",
                         re.I)


# ── Validez ─────────────────────────────────────────────────────────────────
def acciones_de(actor: str) -> frozenset:
    clase = CLASE[actor]
    base = {a for a, clases in ACCION_CLASES.items() if clase in clases}
    return frozenset((base | ACCION_EXTRA.get(actor, set())) - ACCION_SIN.get(actor, set()))


def lugares_de_accion(actor: str, accion: str) -> frozenset:
    if (actor, accion) in ACCION_LUGARES_ACTOR:
        return ACCION_LUGARES_ACTOR[(actor, accion)]
    return ACCION_LUGARES[accion]


def valido(actor: str, accion: str, lugar: str, momento: str | None = None) -> bool:
    if actor not in CLASE or accion not in ACCION_CLASES or lugar not in NOMBRE_LUGAR:
        return False
    if accion not in acciones_de(actor) or lugar not in ACTOR_LUGARES[actor] or lugar not in lugares_de_accion(actor, accion):
        return False
    return momento is None or momento_valido(momento, lugar)


def momento_valido(momento: str, lugar: str) -> bool:
    return momento in FRASE_MOMENTO and lugar not in MOMENTO_NO.get(momento, ())


@lru_cache(maxsize=1)
def combinaciones() -> tuple[tuple[str, str, str, str], ...]:
    """Todas las tuplas válidas actor × acción × lugar × momento (las cámaras no cuentan)."""
    return tuple((a, c, l, m) for a, c, l, m in itertools.product(ACTORES, ACCIONES, LUGARES, MOMENTOS) if valido(a, c, l, m))


def conteo() -> dict:
    todas = combinaciones()
    return {"total": len(todas), "actores": len({t[0] for t in todas}), "acciones": len({t[1] for t in todas}),
            "lugares": len({t[2] for t in todas}), "momentos": len({t[3] for t in todas}),
            "por_actor": {a: sum(1 for t in todas if t[0] == a) for a in ACTORES}}


# ── Resolver lo pedido a la tupla válida más cercana ────────────────────────
def _parecido(pedido: str | None, valor: str, tabla: dict) -> float:
    if pedido is None:
        return 0.0
    if pedido == valor:
        return 1.0
    cerca = tabla.get(pedido, ())
    return max(0.0, 0.85 - 0.1 * cerca.index(valor)) if valor in cerca else 0.0


def resolver(actor: str, accion: str | None = None, lugar: str | None = None, momento: str | None = None) -> tuple[str, str]:
    """(acción, lugar) válidos para el actor, lo más cerca posible de lo pedido.
    accion puede ser «mover» (pasa, va, avanza). El lugar pesa un poco más que la acción:
    «el perro nada en el parque» → el perro camina en el parque."""
    naturales_a = ACCION_NATURAL.get(actor, ())
    naturales_l = LUGAR_NATURAL.get(actor, ())
    mejor, valor = None, -1.0
    for c in sorted(acciones_de(actor)):
        if accion == "mover":
            sa = 1.0 if c == naturales_a[0] else (0.8 if c in MOVIMIENTO else 0.0)
        elif accion:
            sa = _parecido(accion, c, SUSTITUTOS)
        else:
            sa = 0.5 if c == naturales_a[0] else (0.35 if c in naturales_a else 0.0)
        for l in sorted(ACTOR_LUGARES[actor] & lugares_de_accion(actor, c)):
            if lugar:
                sl = 1.1 * _parecido(lugar, l, LUGARES_PARECIDOS)
            else:
                sl = 0.45 - 0.05 * naturales_l.index(l) if l in naturales_l else 0.0
            # Desempate: lo natural del actor gana entre opciones igual de cercanas.
            extra = (0.02 if c in naturales_a else 0.0) + (0.01 * (len(naturales_l) - naturales_l.index(l)) / max(1, len(naturales_l))
                                                       if l in naturales_l else 0.0)
            s = sa + sl + extra - (0.5 if momento and not momento_valido(momento, l) else 0.0)
            if s > valor:
                mejor, valor = (c, l), s
    return mejor  # siempre hay alguna: «girar» vale para cualquier actor en sus lugares


def resolver_momento(momento: str | None, lugar: str) -> str:
    m = momento or "dia"
    if momento_valido(m, lugar):
        return m
    for alt in MOMENTOS_PARECIDOS.get(m, ()) + ("noche", "dia"):
        if momento_valido(alt, lugar):
            return alt
    return "dia"


# ── Textos ──────────────────────────────────────────────────────────────────
def con_articulo(nombre: str, genero: str, definido: bool = True) -> str:
    if nombre[:1] in "áa" and genero == "f" and re.match(r"^(á|a)(guila|ve|lma|gua|rea)\b", nombre):
        art = "el" if definido else "un"  # «el águila», «un ave»
    else:
        art = ("el" if genero == "m" else "la") if definido else ("un" if genero == "m" else "una")
    return f"{art} {nombre}"


def contraer(texto: str) -> str:
    """«a el» → «al», «de el» → «del» (sin tocar nombres propios como «El Agustino»)."""
    return re.sub(r"\b([Aa]|[Dd]e) el\b", lambda m: {"a": "al", "A": "Al", "de": "del", "De": "Del"}[m.group(1)], texto)


def nombre_actor(actor: str, superficie: dict | None = None, definido: bool = True) -> str:
    nombre, genero = NOMBRE_ACTOR[actor]
    if superficie and superficie.get("nombre"):
        nombre, genero = superficie["nombre"], superficie.get("genero") or genero
    return con_articulo(nombre, genero, definido)


def nombre_lugar(lugar: str, superficie: dict | None = None) -> tuple[str, str]:
    """(nombre con artículo, preposición propia)."""
    if superficie and superficie.get("nombre"):
        return superficie["nombre"], superficie.get("prep") or NOMBRE_LUGAR[lugar][1]
    return NOMBRE_LUGAR[lugar]


def por_lugar(lugar: str, accion: str, actor: str, superficie: dict | None = None) -> str:
    """«por la carretera», «en el parque», «sobre el mar», «a la playa», «desde el desierto»."""
    nombre, prep = nombre_lugar(lugar, superficie)
    aereo = accion in ("volar", "planear") or (accion == "flotar" and CLASE.get(actor) in AEREAS)
    if aereo and lugar not in ("cielo", "espacio"):
        prep = "sobre" if prep != "entre" else prep
    elif accion == "llegar":
        prep = "a"
    elif accion == "despegar":
        prep = "desde"
    elif accion in RECORREN or aereo:
        prep = "por" if prep == "en" and lugar != "espacio" else prep
    else:
        prep = "en" if prep == "por" else prep
    return contraer(f"{prep} {nombre}")


def frase_momento(momento: str, superficie: dict | None = None) -> str:
    if superficie and superficie.get("nombre"):
        return superficie["nombre"]
    return FRASE_MOMENTO.get(momento, "")


# ── Léxico ──────────────────────────────────────────────────────────────────
# Cada entrada: (formas, nombre mostrado, género o preposición). Las formas van normalizadas
# (sin tildes), separadas por «|»; «re:» marca una expresión regular escrita a mano.
# nombre None = se muestra el nombre canónico («chofer» → «el auto»).
_DET = (r"(?:la|una|las|unas|mi|tu|su|sus|mis|esa|esta|aquella|dos|tres|cuatro|cinco|muchas|varias|pequena|linda|blanca|joven|"
        r"vieja|bebe|mama|unica|otra|de|cuantas|nuestra|esas|estas)")
LEX_ACTOR: dict[str, list[tuple[str, str | None, str | None]]] = {
    "auto": [("auto|autos|autito|autitos|automovil|automoviles", "auto", "m"), ("carro|carros|carrito|carritos", "carro", "m"),
             ("coche|coches", "coche", "m"), ("taxi|taxis", "taxi", "m"), ("camioneta|camionetas", "camioneta", "f"),
             ("colectivo|colectivos", "colectivo", "m"), ("vehiculo|vehiculos", "vehículo", "m"), ("patrullero", "patrullero", "m"),
             ("ambulancia", "ambulancia", "f"), ("chofer|choferes|taxista|taxistas|conductor|conductores|conductora", None, None)],
    "avion": [("avion|aviones|avioncito", "avión", "m"), ("avioneta|avionetas", "avioneta", "f"), ("aeroplano", "aeroplano", "m"),
              ("jet|jets", "jet", "m"), ("aeronave", "aeronave", "f"), ("piloto|pilotos", None, None)],
    "barco": [("barco|barcos|barquito", "barco", "m"), ("embarcacion|embarcaciones", "embarcación", "f"),
              ("pesquero|pesqueros", "pesquero", "m"), ("buque|buques", "buque", "m"), ("velero|veleros", "velero", "m"),
              ("yate|yates", "yate", "m"), ("lancha|lanchas", "lancha", "f"), ("crucero", "crucero", "m"),
              ("bolichera|bolicheras", "bolichera", "f"), ("ferri|ferry", "ferri", "m"), ("marinero|marineros|capitan", None, None)],
    "cohete": [("cohete|cohetes", "cohete", "m"), ("nave espacial|naves espaciales", "nave espacial", "f"),
               ("transbordador", "transbordador", "m")],
    "dron": [("dron|drones|drone", "dron", "m"), ("cuadricoptero|cuadricopteros", "cuadricóptero", "m")],
    "robot": [("robot|robots|robotito", "robot", "m"), ("androide", "androide", "m"), ("astronauta|astronautas", "astronauta", None),
              ("automata|automatas", "autómata", "m")],
    "pelota": [("pelota de futbol", "pelota de fútbol", "f"), ("pelota de playa|pelotas de playa", "pelota de playa", "f"), ("pelota|pelotas|pelotita", "pelota", "f"), ("balon|balones", "balón", "m")],
    "persona": [("persona|personas", "persona", "f"), ("senor|senores", "señor", "m"), ("senora|senoras", "señora", "f"),
                ("senorita", "señorita", "f"), ("joven|jovenes", "joven", None), ("hombre|hombres", "hombre", "m"),
                ("mujer|mujeres", "mujer", "f"), ("chico|chicos", "chico", "m"), ("chica|chicas", "chica", "f"),
                ("muchacho|muchachos", "muchacho", "m"), ("muchacha|muchachas", "muchacha", "f"), 
                ("abuelo|abuelito|abuelos", "abuelo", "m"), ("abuela|abuelita|abuelas", "abuela", "f"),
                ("campesino|campesinos", "campesino", "m"), ("campesina|campesinas", "campesina", "f"),
                ("pastor", "pastor", "m"), ("pastora", "pastora", "f"), ("vendedor", "vendedor", "m"), ("vendedora", "vendedora", "f"),
                ("turista|turistas", "turista", None), ("viajero", "viajero", "m"), ("viajera", "viajera", "f"),
                ("caminante", "caminante", None), ("atleta|atletas", "atleta", None), ("corredor", "corredor", "m"),
                ("corredora", "corredora", "f"), ("bailarin", "bailarín", "m"), ("bailarina", "bailarina", "f"),
                ("profesor", "profesor", "m"), ("profesora", "profesora", "f"), ("amigo|amigos", "amigo", "m"),
                ("amiga|amigas", "amiga", "f"), ("mama|mamita", "mamá", "f"), ("re:\\b(?:mi|tu|su) papa\\b", "papá", "m"), ("hermano|hermanos", "hermano", "m"),
                ("hermana|hermanas", "hermana", "f"), ("esposo", "esposo", "m"), ("esposa", "esposa", "f"),
                ("pareja de esposos|pareja", "pareja", "f"), ("caballero", "caballero", "m"), ("dama", "dama", "f"),
                ("vecino", "vecino", "m"), ("vecina|vecinas", "vecina", "f"), ("anciano", "anciano", "m"), ("anciana", "anciana", "f"),
                ("tio", "tío", "m"), ("tia", "tía", "f"), ("re:\\b(?:un|el|ese|este|mi|su)\\s+pata\\b", None, None),
                ("re:\\b(?:una|la|esa|esta|mi|su)\\s+flaca\\b", None, None),
                ("pescador|pescadores", "pescador", "m"), ("deportista", "deportista", None),
                ("madre|madres", "madre", "f"), ("re:\\b(?:mi|tu|su|el|un|del|al)\\s+padre\\b", "padre", "m"),
                ("rey|reyes", "rey", "m"), ("reina|reinas", "reina", "f"), ("principe|principes", "príncipe", "m"),
                ("princesa|princesas", "princesa", "f"), ("faraon", "faraón", "m"), ("profeta|profetas", "profeta", "m"),
                ("profetisa", "profetisa", "f"), ("vidente|videntes", "vidente", "m"), ("pastorcito|pastorcitos", "pastorcito", "m"), ("pastorcita", "pastorcita", "f"),
                ("pastores", "pastor", "m"), ("discipulo|discipulos", "discípulo", "m"), ("apostol|apostoles", "apóstol", "m"),
                ("sabio|sabios", "sabio", "m"), ("reyes magos", "reyes magos", "m"), ("futbolista", "futbolista", None),
                # Oficios y edades: la persona se dibuja con sus rasgos (escenas/rasgos.py → ROLES).
                ("bombero|bomberos", "bombero", "m"), ("bombera|bomberas", "bombera", "f"), ("policia|policias", "policía", None),
                ("doctor|doctores", "doctor", "m"), ("doctora|doctoras", "doctora", "f"), ("medico|medicos", "médico", "m"),
                ("medica|medicas", "médica", "f"), ("enfermero|enfermeros", "enfermero", "m"), ("enfermera|enfermeras", "enfermera", "f"),
                ("cocinero|cocineros", "cocinero", "m"), ("cocinera|cocineras", "cocinera", "f"), ("chef|chefs", "chef", None),
                ("obrero|obreros", "obrero", "m"), ("obrera|obreras", "obrera", "f"), ("albanil|albaniles", "albañil", "m"),
                ("jardinero|jardineros", "jardinero", "m"), ("jardinera|jardineras", "jardinera", "f"),
                ("explorador|exploradores", "explorador", "m"), ("exploradora|exploradoras", "exploradora", "f"),
                ("estudiante|estudiantes", "estudiante", None), ("mesero|meseros", "mesero", "m"), ("mesera|meseras", "mesera", "f"),
                ("mozo|mozos", "mozo", "m"), ("panadero|panaderos", "panadero", "m"), ("panadera|panaderas", "panadera", "f"),
                ("mecanico|mecanicos", "mecánico", "m"), ("mecanica", "mecánica", "f"), ("ejecutivo|ejecutivos", "ejecutivo", "m"),
                ("ejecutiva|ejecutivas", "ejecutiva", "f"), ("novio", "novio", "m"), ("novia", "novia", "f"),
                ("musico|musicos", "músico", "m"), ("cantante|cantantes", "cantante", None), ("guitarrista|guitarristas", "guitarrista", None),
                ("fotografo|fotografos", "fotógrafo", "m"), ("fotografa|fotografas", "fotógrafa", "f"),
                ("cientifico|cientificos", "científico", "m"), ("cientifica|cientificas", "científica", "f"),
                ("granjero|granjeros", "granjero", "m"), ("granjera|granjeras", "granjera", "f"), ("carpintero|carpinteros", "carpintero", "m"),
                ("pintor|pintores", "pintor", "m"), ("pintora|pintoras", "pintora", "f"), ("cartero|carteros", "cartero", "m"),
                ("barrendero|barrenderos", "barrendero", "m"), ("barrendera|barrenderas", "barrendera", "f"),
                ("guardaparques|guardaparque", "guardaparques", None), ("mochilero|mochileros", "mochilero", "m"),
                ("mochilera|mochileras", "mochilera", "f"), ("re:\\b(?:un|el|ese|este|mi|su|los|unos|sus|dos|tres)\\s+viejitos?\\b", "viejito", "m"),
                ("re:\\b(?:una|la|esa|esta|mi|su|las|unas|sus|dos|tres)\\s+viejitas?\\b", "viejita", "f"),
                ("adolescente|adolescentes", "adolescente", None), ("familia|familias", "familia", "f"),
                ("pescadora|pescadoras", "pescadora", "f"), ("companero|companeros", "compañero", "m"),
                ("companera|companeras", "compañera", "f"), ("vigilante|vigilantes", "vigilante", None),
                ("gente|alguien", None, None)],
    "nino": [("nino|ninos|ninito", "niño", "m"), ("nina|ninas|ninita", "niña", "f"), ("nene", "nene", "m"), ("nena", "nena", "f"),
             ("chibolo|chibolos", "chibolo", "m"), ("chibola|chibolas", "chibola", "f"), ("escolar|escolares", "escolar", None),
             ("hijo", "hijo", "m"), ("hija", "hija", "f"), ("nieto", "nieto", "m"), ("nieta", "nieta", "f"),
             ("chiquillo", "chiquillo", "m"), ("chiquilla", "chiquilla", "f"), ("hermanito|hermanitos", "hermanito", "m"), ("hermanita|hermanitas", "hermanita", "f"), ("chiquito|chiquitos", "chiquito", "m"), ("chiquita|chiquitas", "chiquita", "f"), ("sobrinito|sobrinitos", "sobrinito", "m"),
             ("sobrinita|sobrinitas", "sobrinita", "f"), ("sobrino|sobrinos", "sobrino", "m"), ("sobrina|sobrinas", "sobrina", "f"), ("hijito|hijitos", "hijito", "m"), ("hijita|hijitas", "hijita", "f"),
             ("pequenin", "pequeñín", "m"), ("pequenina", "pequeñina", "f"),
             ("re:\\b(?:una|la|esa|esta|mi|su)\\s+pequenas?(?=\\s+(?:se|que|va|iba|esta|estaba|sigue|empieza|corre|camina|juega|baila|"
              "salta|saluda|come|duerme|nada|y)\\b|\\s+[a-z]+(?:ando|iendo|endo)\\b|\\s*$)", "pequeña", "f"),
             ("re:\\b(?:un|el|ese|este|mi|su)\\s+pequenos?(?=\\s+(?:se|que|va|iba|esta|estaba|sigue|empieza|corre|camina|juega|baila|"
              "salta|saluda|come|duerme|nada|y)\\b|\\s+[a-z]+(?:ando|iendo|endo)\\b|\\s*$)", "pequeño", "m")],
    "perro": [("perro|perros", "perro", "m"), ("perrito|perritos", "perrito", "m"), ("perrita|perritas", "perrita", "f"),
              ("cachorro|cachorros|cachorrito", "cachorro", "m"), ("chusco|chuscos", "chusco", "m"), ("perra|perras", "perrita", "f"),
              ("labrador", "labrador", "m"), ("pastor aleman", "pastor alemán", "m"), ("viringo|perro sin pelo", "viringo", "m"),
              ("chihuahua", "chihuahua", "m"), ("firulais", None, None), ("re:\\b(?:un|el|ese|este|mi|su)\\s+can\\b", "can", "m")],
    "gato": [("gato|gatos", "gato", "m"), ("gata|gatas", "gata", "f"), ("gatito|gatitos", "gatito", "m"), ("gatita", "gatita", "f"),
             ("michi|michis", "michi", "m"), ("minino", "minino", "m")],
    "llama": [("re:\\b" + _DET + "\\s+llamas?\\b", "llama", "f"),
              ("re:(?<!se )(?<!me )(?<!te )(?<!le )\\bllamas?\\b(?=\\s+[a-z]{2,}(?:ando|iendo|a|an|aba|aban|ia|ian|o|aron|ieron|e|en)\\b)", "llama", "f"), ("llamita|llamitas", "llamita", "f"), ("alpaca|alpacas", "alpaca", "f"),
              ("vicuna|vicunas", "vicuña", "f"), ("guanaco|guanacos", "guanaco", "m")],
    "caballo": [("caballo de paso", "caballo de paso", "m"), ("caballo|caballos", "caballo", "m"), ("caballito", "caballito", "m"),
                ("yegua|yeguas", "yegua", "f"), ("potro|potrillo", "potro", "m")],
    "vaca": [("vaca|vacas|vaquita", "vaca", "f"), ("toro|toros", "toro", "m"), ("ternero|terneros", "ternero", "m"),
             ("ternera", "ternera", "f"), ("buey|bueyes", "buey", "m"), ("ganado", None, None)],
    "pajaro": [("pajaro|pajaros", "pájaro", "m"), ("pajarito|pajaritos|pajarillo|pajarillos", "pajarito", "m"), ("ave|aves", "ave", "f"),
               ("gaviota|gaviotas", "gaviota", "f"), ("colibri|colibries", "colibrí", "m"),
               ("picaflor|picaflores", "picaflor", "m"), ("loro|loros", "loro", "m"), ("guacamayo|guacamayos", "guacamayo", "m"),
               ("pelicano|pelicanos", "pelícano", "m"), ("garza|garzas", "garza", "f"), ("golondrina|golondrinas", "golondrina", "f"),
               ("gorrion|gorriones", "gorrión", "m"), ("canario", "canario", "m"), ("tucan", "tucán", "m"),
               ("gallito de las rocas", "gallito de las rocas", "m"), ("gallinazo|gallinazos", "gallinazo", "m")],
    "condor": [("condor|condores", "cóndor", "m"), ("aguila|aguilas", "águila", "f"), ("halcon|halcones", "halcón", "m"),
               ],
    "mariposa": [("mariposa|mariposas|mariposita", "mariposa", "f"), ("libelula|libelulas", "libélula", "f")],
    "pez": [("pez|peces", "pez", "m"), ("pececito|pececitos", "pececito", "m"), ("trucha|truchas", "trucha", "f"),
            ("paiche|paiches", "paiche", "m"), ("anchoveta|anchovetas", "anchoveta", "f"), ("tiburon|tiburones", "tiburón", "m"),
            ("pirana|piranas", "piraña", "f"), ("pescadito|pescaditos", "pescadito", "m"), ("bagre|bagres", "bagre", "m"),
            ("boquichico", "boquichico", "m")],
    "delfin": [("delfin|delfines", "delfín", "m"), ("bufeo|bufeos", "bufeo", "m"),
               ("orca|orcas", "orca", "f"), ("lobo marino|lobos marinos", "lobo marino", "m")],
    "tortuga": [("tortuga|tortugas|tortuguita", "tortuga", "f"), ("motelo", "motelo", "m"), ("taricaya|taricayas", "taricaya", "f"),
                ("charapa|charapas", "charapa", "f")],
    # Cuentos infantiles e historias bíblicas para niños.
    "oveja": [("oveja|ovejas|ovejita|ovejitas", "oveja", "f"), ("cordero|corderos|corderito|corderitos", "cordero", "m"),
              ("borrego|borregos|borreguito", "borrego", "m"), ("rebano|rebanos", "rebaño", "m"), ("carnero|carneros", "carnero", "m")],
    "burro": [("burrito|burritos", "burrito", "m"), ("burro|burros", "burro", "m"), ("burra|burras|burrita", "burra", "f"), ("asno|asnos", "asno", "m"),
              ("borrico|borricos", "borrico", "m"), ("pollino", "pollino", "m"), ("mula|mulas", "mula", "f"), ("jumento", "jumento", "m")],
    "camello": [("camello|camellos|camellito", "camello", "m"), ("dromedario|dromedarios", "dromedario", "m")],
    "leon": [("leon|leones|leoncito|leoncitos", "león", "m"), ("leona|leonas", "leona", "f")],
    "paloma": [("paloma|palomas|palomita|palomitas", "paloma", "f"), ("tortola|tortolas|tortolita", "tórtola", "f")],
    "gallina": [("gallina|gallinas|gallinita", "gallina", "f"), ("gallo|gallos", "gallo", "m"),
                ("pollito|pollitos", "pollito", "m")],
    "pato": [("patito|patitos", "patito", "m"), ("pato|patos", "pato", "m"), ("ganso|gansos", "ganso", "m"),
             ("cisne|cisnes", "cisne", "m")],
    "conejo": [("conejo|conejos|conejito|conejitos", "conejo", "m"), ("coneja|conejas", "coneja", "f"), ("liebre|liebres", "liebre", "f")],
    "oso": [("oso de anteojos", "oso de anteojos", "m"), ("osito|ositos", "osito", "m"), ("oso|osos", "oso", "m"), ("osa|osas|osita", "osa", "f"),
            ("ucumari", "ucumari", "m")],
    "zorro": [("zorro|zorros|zorrito", "zorro", "m"), ("zorrita", "zorrita", "f"), ("raposa", "raposa", "f")],
    "rana": [("rana|ranas|ranita|ranitas", "rana", "f"), ("sapo|sapos|sapito", "sapo", "m")],
    "cabra": [("cabra|cabras|cabrita|cabritas", "cabra", "f"), ("cabrito|cabritos", "cabrito", "m"), ("chivo|chivos", "chivo", "m"),
              ("macho cabrio", "macho cabrío", "m")],
    "elefante": [("elefantito|elefantitos", "elefantito", "m"), ("elefante|elefantes", "elefante", "m"), ("elefanta", "elefanta", "f")],
    "jirafa": [("jirafa|jirafas|jirafita", "jirafa", "f")],
    "ballena": [("ballena azul", "ballena azul", "f"), ("ballena jorobada", "ballena jorobada", "f"),
                ("ballena|ballenas|ballenita", "ballena", "f"), ("gran pez", "gran pez", "m")],
    "bebe": [("nino jesus|nino dios", "Niño Jesús", "m"), ("recien nacido|recien nacida", "recién nacido", None),
             ("bebe|bebes|bebito|bebita", "bebé", None), ("wawa|guagua", "wawa", "f")],
    "moto": [("moto|motos|motito", "moto", "f"), ("motocicleta|motocicletas", "motocicleta", "f"), ("scooter", "scooter", "m"),
             ("motoneta", "motoneta", "f"), ("cuatrimoto", "cuatrimoto", "f"),
             ("motociclista|motociclistas|motorizado|motorizados", None, None)],
    "bicicleta": [("bicicleta|bicicletas", "bicicleta", "f"), ("bici|bicis", "bici", "f"), ("triciclo|triciclos", "triciclo", "m"),
                  ("ciclista|ciclistas", None, None)],
    "mototaxi": [("mototaxi|mototaxis", "mototaxi", "m"), ("motokar|motokares", "motokar", "m"), ("trimovil", "trimóvil", "m"),
                 ("torito|toritos", "torito", "m"),
                 ("mototaxista", None, None)],
    "bus": [("bus|buses", "bus", "m"), ("omnibus", "ómnibus", "m"), ("combi|combis", "combi", "f"), ("micro|micros", "micro", "f"),
            ("autobus", "autobús", "m"), ("busito|buscito", "busito", "m")],
    "camion": [("camion|camiones|camioncito", "camión", "m"), ("trailer|trailers", "tráiler", "m"), ("volquete", "volquete", "m"),
               ("cisterna", "cisterna", "f"), ("furgon", "furgón", "m"), ("camionero", None, None)],
    "tren": [("tren macho", "tren macho", "m"), ("tren|trenes|trencito", "tren", "m"), ("ferrocarril", "ferrocarril", "m"),
             ("locomotora", "locomotora", "f"), ("tranvia", "tranvía", "m")],
    "helicoptero": [("helicoptero|helicopteros", "helicóptero", "m")],
    "globo": [("globo aerostatico|globos aerostaticos", "globo aerostático", "m"), ("globo|globos", "globo", "m")],
    "canoa": [("caballito de totora|caballitos de totora", "caballito de totora", "m"), ("canoa|canoas", "canoa", "f"),
              ("bote|botes|botecito", "bote", "m"), ("kayak", "kayak", "m"), ("balsa|balsas", "balsa", "f"),
              ("piragua", "piragua", "f"), ("peque peque|pequepeque", "peque peque", "m"), ("chalana", "chalana", "f"),
              ("remero|remeros", None, None)],
}

LEX_LUGAR: dict[str, list[tuple[str, str | None, str | None]]] = {
    "carretera": [("carretera|carreteras", "la carretera", "por"), ("autopista", "la autopista", "por"),
                  ("panamericana", "la Panamericana", "por"), ("carretera central", "la Carretera Central", "por"),
                  ("costa verde", "la Costa Verde", "por"), ("via expresa", "la Vía Expresa", "por"),
                  ("interoceanica", "la Interoceánica", "por"), ("trocha", "la trocha", "por"), ("via|vias", "la vía", "por"),
                  ("ruta", "la ruta", "por"), ("re:\\b(?:el|un|del|al|ese|este|aquel|su|mi|largo|viejo)\\s+camino\\b(?!\\s+inca)", "el camino", "por"),
                  ],
    "calle": [("calle|calles", "la calle", "por"), ("avenida|avenidas", "la avenida", "por"), ("jiron", "el jirón", "por"),
              ("ciudad", "la ciudad", "por"), ("barrio", "el barrio", "por"), ("centro de lima", "el Centro de Lima", "por"),
              ("esquina", "la esquina", "en"), ("vereda", "la vereda", "por"),
              ("cuadra", "la cuadra", "por"), ("paradero", "el paradero", "en"),
              ("pista", "la pista", "por"), ("semaforo", "el semáforo", "en"), ("ciclovia", "la ciclovía", "por"),
              ("re:\\b(?:el|un|del|al)\\s+cruce\\b", "el cruce", "en"),
              ("urbanizacion", "la urbanización", "por"), ("centro historico", "el centro histórico", "por"),
              ("pasaje", "el pasaje", "por"), ("callejon", "el callejón", "por")],
    "parque": [("parque|parques|parquecito", "el parque", "en"), ("jardin", "el jardín", "en"),
               ("area verde|areas verdes", "el área verde", "en"), ("zoologico", "el zoológico", "en"),
               ("parque zonal", "el parque zonal", "en"), ("cesped", "el césped", "sobre"),
               ("pasto del parque|cesped del parque", "el parque", "en")],
    "plaza": [("plaza de armas", "la Plaza de Armas", "en"), ("pileta", "la pileta", "en"), ("plaza|plazas", "la plaza", "en"), ("plazuela", "la plazuela", "en"),
              ("plazoleta", "la plazoleta", "en"), ("explanada", "la explanada", "en")],
    "campo": [("campo|campos", "el campo", "en"), ("chacra|chacras", "la chacra", "en"), ("granja", "la granja", "en"),
              ("pradera", "la pradera", "en"), ("prado", "el prado", "en"), ("valle", "el valle", "en"),
              ("hacienda", "la hacienda", "en"), ("huerto", "el huerto", "en"), ("pastizal", "el pastizal", "en"),
              ("sembrio|sembrios", "el sembrío", "en"), ("campina", "la campiña", "en"),
              ("establo", "el establo", "en"), ("potrero", "el potrero", "en"), ("huerta", "la huerta", "en"),
              ("parcela", "la parcela", "en"), ("rancho", "el rancho", "en"), ("pampa|pampas", "la pampa", "en"),
              ("maizal|maizales", "el maizal", "en"), ("trigal|trigales", "el trigal", "en"), ("arrozal|arrozales", "el arrozal", "en"),
              ("cultivo|cultivos", "el cultivo", "en")],
    "playa": [("playa|playas", "la playa", "en"), ("orilla del mar", "la orilla del mar", "por"), ("orilla", "la orilla", "por"),
              ("costa", "la costa", "por"), ("arena", "la arena", "sobre"), ("balneario", "el balneario", "en"),
              ("mancora", "Máncora", "en"), ("paracas", "Paracas", "en"), ("frente al mar", None, None),
              ("malecon", "el malecón", "por")],
    "mar": [("mar", "el mar", "en"), ("aguas del mar|agua del mar", "el mar", "en"), ("mar abierto", "mar abierto", "en"), ("oceano", "el océano", "en"), ("alta mar|altamar", "alta mar", "en"),
            ("bahia", "la bahía", "en"), ("olas", "las olas", "entre"), ("pacifico|oceano pacifico", "el Pacífico", "en"),
            ("mar peruano", "el mar peruano", "en")],
    "rio": [("rio|rios", "el río", "en"), ("amazonas|rio amazonas", "el Amazonas", "en"), ("rimac|rio rimac", "el Rímac", "en"),
            ("ucayali", "el Ucayali", "en"), ("maranon", "el Marañón", "en"), ("riachuelo", "el riachuelo", "en"),
            ("arroyo", "el arroyo", "en"), ("urubamba", "el Urubamba", "en"), ("huallaga", "el Huallaga", "en"),
            ("apurimac", "el Apurímac", "en"), ("mantaro", "el Mantaro", "en"), ("madre de dios", "el Madre de Dios", "en"),
            ("napo", "el Napo", "en"), ("vilcanota", "el Vilcanota", "en"), ("putumayo", "el Putumayo", "en"),
            ("chillon", "el Chillón", "en"), ("aguas del rio|agua del rio", "el río", "en"), ("rio abajo|rio arriba", "el río", "en")],
    "lago": [("lago titicaca", "el lago Titicaca", "en"), ("titicaca", "el Titicaca", "en"), ("lago|lagos", "el lago", "en"),
             ("laguna|lagunas", "la laguna", "en"), ("cocha|cochas", "la cocha", "en"), ("estanque", "el estanque", "en"),
             ("represa", "la represa", "en"), ("humedal|humedales", "el humedal", "en"), ("piscina", "la piscina", "en"),
             ("aguas del lago|agua del lago|aguas de la laguna", "el lago", "en")],
    "montana": [("montana|montanas", "la montaña", "en"), ("cerro|cerros", "el cerro", "en"), ("sierra", "la sierra", "en"),
                ("cordillera", "la cordillera", "en"), ("los andes|andes", "los Andes", "en"), ("puna", "la puna", "en"),
                ("altiplano", "el altiplano", "en"), ("colina|colinas", "la colina", "en"), ("loma|lomas", "las lomas", "en"),
                ("machu picchu", "Machu Picchu", "en"), ("canon del colca|colca", "el Colca", "en"), ("cumbre", "la cumbre", "en"),
                ("volcan", "el volcán", "en"), ("quebrada", "la quebrada", "en"), ("ladera|laderas", "la ladera", "en"),
                ("cima", "la cima", "en"), ("abra", "el abra", "en"), ("canon|canones", "el cañón", "en"),
                ("camino inca|qhapaq nan", "el Camino Inca", "por")],
    "desierto": [("desierto", "el desierto", "en"), ("dunas", "las dunas", "en"), ("duna", "la duna", "en"),
                 ("arenal", "el arenal", "en"), ("huacachina", "Huacachina", "en"), ("sechura", "Sechura", "en"),
                 ("arena del desierto|arenas del desierto", "la arena del desierto", "sobre"),
                 ("nasca|nazca", "Nasca", "en"), ("oasis", "el oasis", "en"), ("medano|medanos", "los médanos", "en")],
    "nieve": [("nieve", "la nieve", "en"), ("nevado|nevados", "el nevado", "en"), ("glaciar", "el glaciar", "en"),
              ("hielo", "el hielo", "sobre"), ("huascaran", "el Huascarán", "en"), ("pastoruri", "el Pastoruri", "en"),
              ("cerro nevado|cerros nevados", "el cerro nevado", "en"), ("cumbre nevada|cumbres nevadas", "la cumbre nevada", "en"),
              ("campo nevado", "el campo nevado", "en"), ("montana nevada|montanas nevadas", "la montaña nevada", "en"),
              ("pico nevado|picos nevados", "los picos nevados", "en")],
    "selva": [("selva", "la selva", "en"), ("bosque|bosques", "el bosque", "en"), ("jungla", "la jungla", "en"),
              ("amazonia", "la Amazonía", "en"), ("manu", "el Manu", "en"), ("tambopata", "Tambopata", "en"),
              ("ceja de selva", "la ceja de selva", "en"), ("monte", "el monte", "en"), ("selva central", "la selva central", "en")],
    "cielo": [("cielo", "el cielo", "en"), ("nubes", "las nubes", "entre"), ("re:\\b(?:en el|por el|por los) aires?\\b", "el aire", "en"),
              ("alturas", "las alturas", "en"), ("firmamento", "el firmamento", "en")],
    "espacio": [("espacio exterior", "el espacio exterior", "en"), ("espacio", "el espacio", "en"), ("galaxia", "la galaxia", "en"),
                ("universo", "el universo", "en"), ("cosmos", "el cosmos", "en"), ("re:\\b(?:en|sobre|a|hacia|de|por) la luna\\b", "la Luna", "en"),
                ("estacion espacial", "la estación espacial", "en"), ("fuera de la tierra|fuera de la atmosfera", "el espacio", "en"),
                ("marte", "Marte", "en"), ("orbita", "la órbita", "en"), ("planeta|planetas", "un planeta", "en"),
                ("planeta lejano", "un planeta lejano", "en"), ("entre los planetas", "los planetas", "entre"),
                ("entre las estrellas", "las estrellas", "entre"), ("asteroide|asteroides", "los asteroides", "entre"),
                ("via lactea", "la Vía Láctea", "en")],
    "estadio": [("estadio", "el estadio", "en"), ("cancha|canchas", "la cancha", "en"), ("coliseo", "el coliseo", "en"),
                ("campo de futbol", "el campo de fútbol", "en"), ("pista atletica", "la pista atlética", "en"),
                ("losa deportiva|loza deportiva|losa|loza", "la losa deportiva", "en"), ("campo de juego|campo deportivo", "el campo de juego", "en"),
                ("cancha de futbol", "la cancha de fútbol", "en"), ("polideportivo", "el polideportivo", "en")],
}

LEX_MOMENTO: dict[str, list[tuple[str, str | None, str | None]]] = {
    "dia": [("de dia|en el dia|durante el dia|al mediodia|mediodia|soleado|soleada|con sol|bajo el sol|dia soleado|a pleno sol|"
             "pleno dia|por la manana|en la manana|de manana|dia de sol|en la tarde|por la tarde|de tarde|a plena luz del dia|"
             "plena luz del dia|sol calienta|el sol calienta|sol radiante|a medio dia", None, None)],
    "amanecer": [("amanecer|al amanecer|alba|al alba|madrugada|de madrugada|en la madrugada|muy temprano|temprano|"
                  "salida del sol|sale el sol|aurora|primeras luces|amanece|amaneciendo|sol saliendo|con el sol saliendo|"
                  "despuntar el dia|al despuntar el dia|despunta el dia|cuando amanece|rayando el alba|al rayar el alba|"
                  "apenas amanece|de madrugadita|saliendo el sol|va saliendo el sol|clarear el dia|al clarear el dia|clarea|"
                  "al clarear|aclarando|sol esta saliendo|el sol sale|recien sale el sol", None, None)],
    "atardecer": [("atardecer|al atardecer|atardece|atardeciendo|ocaso|crepusculo|puesta de sol|puesta del sol|se pone el sol|"
                   "caida del sol|cae la tarde|al caer la tarde|caer la tarde|sol poniendose|con el sol poniendose|"
                   "se esconde el sol|cuando se oculta el sol|se oculta el sol|ultima luz|ultimas luces|sunset|hora del sunset|"
                   "sol cayendo|con el sol cayendo|cae el sol|cuando cae el sol|atardecer naranja|poniendo el sol|"
                   "se esta poniendo el sol|poniendose el sol|sol se esconde|el sol se esconde|sol se oculta", None, None)],
    "noche": [("noche|de noche|en la noche|por la noche|nocturno|nocturna|medianoche|a medianoche|bajo la luna|luna llena|"
               "estrellada|estrellado|bajo las estrellas|oscuridad|a oscuras|anochecer|al anochecer|anochece|anochecio|"
               "ya anochecio|oscurece|cuando oscurece|ya oscurecio|la luna alumbra|alumbra la luna|nochecita|de nochecita|"
               "brillan las estrellas|mientras brillan las estrellas|con las estrellas|brilla la luna|mientras brilla la luna",
               None, None)],
    "lluvia": [("garua|bajo la garua|garuando|garuaba", "bajo la garúa", None),
               ("lluvia|bajo la lluvia|llueve|lloviendo|llovia|lluvioso|lluviosa|llovizna|lloviznando|aguacero|tormenta|"
                "relampago|relampagos|truenos|tormenta electrica|chaparron|mojado|mojada|charcos|llover|empezo a llover|empieza a llover|va a llover|lloviznita", None, None)],
    "niebla": [("neblina|con neblina|entre la neblina|neblinoso", "entre la neblina", None), ("bruma|brumoso", "entre la bruma", None),
               ("niebla|camanchaca|nublado|nublada|cielo gris|dia gris", None, None)],
    "nevando": [("nevando|nieva|nevaba|nevada|cae nieve|caia nieve|bajo la nieve|copos de nieve|copos|granizo|granizando|"
                 "graniza|tormenta de nieve|nieve cayendo|con nieve cayendo|nieve que cae|cae la nieve|bajo la nieve que cae|"
                 "en plena nevada|mientras nieva|cuando nieva", None, None)],
    "viento": [("viento|con viento|ventoso|ventosa|ventarron|brisa|sopla el viento|hace viento|vendaval|ventisca|rafaga|rafagas|"
                "viento fuerte|vientazo|vientito|ventarron", None, None)],
}

LEX_CAMARA: dict[str, list[tuple[str, str | None, str | None]]] = {
    "lateral": [("de lado|de costado|desde el costado|vista lateral|camara lateral|plano lateral|de perfil|desde un lado|"
                 "toma lateral|camara al costado|camara de lado|vista de perfil|toma de costado|en vista lateral|desde un costado",
                 None, None)],
    "persecucion": [("persecucion|siguiendolo|siguiendola|camara lo sigue|camara la sigue|camara que lo sigue|camara que la sigue|"
                     "desde atras|por detras|camara de seguimiento|en persecucion|camara detras|toma de seguimiento|"
                     "persiguiendolo|persiguiendola|persiguiendolos|persiguiendolas|seguido por la camara|seguida por la camara|"
                     "seguidos por la camara|seguidas por la camara|con la camara detras|camara siguiendolo|camara siguiendola|"
                     "siguiendolos|siguiendolas|camara siguiendolos|camara siguiendolas|sigue con la camara|siguiendo con la camara|"
                     "persiguiendo con la camara|persigue con la camara|siguiendo a|siguiendo al|sigue a|sigue al|"
                     "camara lo persigue|camara la persigue",
                     None, None)],
    "frente": [("de frente|frontal|vista frontal|hacia la camara|hacia nosotros|plano frontal|mirando a camara|"
                "mirando a la camara|toma frontal|camara al frente|con la camara al frente|mirando hacia la camara|"
                "de cara a la camara|en plano frontal", None, None)],
    "cenital": [("desde arriba|vista cenital|cenital|vista aerea|toma aerea|a vista de pajaro|vista de dron|vista de drone|"
                 "plano cenital|toma cenital|desde muy arriba|camara arriba|con la camara arriba|"
                 "mirando hacia abajo|vista desde arriba|toma desde arriba|desde el techo|vista de arriba|visto de arriba|"
                 "visto desde arriba", None, None)],
    "general": [("plano general|panoramica|panoramico|vista general|plano abierto|a lo lejos|de lejos|desde lejos|"
                 "vista amplia|plano amplio|toma general|toma amplia|plano bien abierto|toma abierta|bien de lejos|muy de lejos|"
                 "en toma amplia|vista panoramica|toma panoramica|plano largo|vista a la distancia|visto a la distancia|"
                 "vista a lo lejos|a la distancia|desde la distancia", None, None)],
    "orbita": [("camara gira|camara girando|camara que gira|gira la camara|camara da vueltas|camara alrededor|camara orbital|"
                "orbitando|en 360|360 grados|girando alrededor|girando a su alrededor|dando vueltas a su alrededor|"
                "camara dando vueltas|a su alrededor|rodeandolo|rodeandola|rodeandolos|rodeandolas|camara rodeandolo|"
                "camara rodeandola|con la camara rodeandolo|con la camara rodeandola|camara en circulo|camara alrededor suyo|"
                "dando la vuelta alrededor|da la vuelta alrededor|la vuelta alrededor|vuelta alrededor|plano orbital|orbital|"
                "toma de 360|360|camara la rodea|camara lo rodea|la rodea|lo rodea|la camara rodea",
                None, None)],
}


def _ar(raiz: str, extra: str = "") -> str:
    """Formas de un verbo regular en -ar (ya sin tildes: «caminó» = «camino»), con subjuntivo y enclíticos."""
    return "|".join(raiz + s for s in ("a", "an", "aba", "aban", "o", "aron", "ando", "ar", "ara", "aran", "ado", "ada", "e", "en",
                                      "andose", "arse", "andolo", "andola")) + extra


def _er(raiz: str, inf: str = "er", extra: str = "") -> str:
    return "|".join(raiz + s for s in ("e", "en", "ia", "ian", "io", "ieron", "iendo", inf, "era", "eran", "ido", "ida", "a", "an",
                                      "iendose", inf + "se")) + extra


LEX_ACCION: dict[str, list[tuple[str, str | None, str | None]]] = {
    "caminar": [(_ar("camin", "|caminata") + "|" + _ar("pase") + "|anda|andan|andaba|andaban|andando|andar|anduvo|"
                 + _ar("march") + "|sube|suben|subia|subiendo|subir|a pie|da un paseo|de paseo|paseito|sigue caminando|"
                 "da pasos|dando pasos|camine|caminen", None, None)],
    "correr": [(_er("corr") + "|" + _ar("trot") + "|" + _ar("galop") + "|" + _ar("correte") + "|persigue|persiguen|persiguiendo|"
                "patea|patean|pateando|a toda carrera|echando una carrera|echa una carrera|corra|corran", None, None)],
    "saltar": [(_ar("salt") + "|" + _ar("brinc") + "|brinque|brinquen|juega|juegan|jugaba|jugaban|jugando|jugar|juegue|jueguen|"
                "da saltos|da brincos|de saltos|de brincos|dando saltos|dando brincos|daba saltos|dio saltos|dio un salto|"
                "da un salto|pega un salto|pega un brinco|pego un brinco|pego un salto|dando brinquitos|da brinquitos|saltito|"
                "salta de alegria|"
                "saltitos|da saltitos|dar saltos|dar brincos|dando saltitos", None, None)],
    "bailar": [(_ar("bail") + "|baile|" + _ar("danz") + "|" + _ar("zapate") + "|moviendo el esqueleto|mueve el esqueleto|"
                "movia el esqueleto|mover el esqueleto|bailecito", None, None)],
    "saludar": [(_ar("salud") + "|saludo|agita la mano|agitar la mano|agitando la mano|agitaba la mano|mueve la mano|movia la mano|"
                 "moviendo la mano|mover la mano|levanta la mano|levantando la mano|alza la mano|dice hola|diciendo hola|decir hola|"
                 "se despide con la mano|despidiendose con la mano|se despidio con la mano|"
                 "dice adios|diciendo adios|hace adios|hacer adios|haciendo adios|dice chau|diciendo chau|con la mano", None, None)],
    "esperar": [(_ar("esper") + "|aguarda|aguardan|aguardando|quieto|quieta|parado|parada|detenido|detenida|se detiene|"
                 "se detuvo|se para|mira|miran|mirando|observa|observan|observando|contempla|contemplando|sentado|sentada|"
                 "se sienta|sin moverse|sin moverte|se queda quieto|se queda quieta|se quedo quieto|se quedo quieta|"
                 "quedarse quieto|en su sitio|aguarde|esperando|espere|esperen|quietos|quietas|quietecito|quietecita|"
                 "detenidos|detenidas|se quedan quietos|se quedan quietas|parados|paradas|"
                 # Tocar un instrumento o sostener algo: de pie, en su sitio.
                 "toca|tocan|tocaba|tocando|sostiene|sostienen|sosteniendo|lee|leen|leia|leyendo|conversa|conversan|"
                 "conversando|charla|charlan|charlando|platica|platican|platicando", None, None),
                # «vuelan una cometa»: quien la hace volar está de pie; la cometa (objeto) es la que vuela.
                ("re:\\b(?:vuela|vuelan|volaba|volaban|volando|hace volar|hacen volar|haciendo volar)\\s+(?:una|su|sus|unas|la|las)"
                 "(?=\\s+(?:cometa|cometas|papalote|papalotes|volantin|volantines)\\b)", None, None)],
    "dormir": [("duerme|duermen|dormia|dormian|durmio|durmiendo|dormir|dormido|dormida|dormidos|siesta|duerma|duerman|"
                "dormidito|dormidita|toma una siesta|tomo una siesta|echa una siesta|jato|esta jato|se queda jato|se quedo jato|"
                "se queda dormido|se queda dormida|se quedo dormido|se quedo dormida|"
                + _ar("descans") + "|echado|echada|se echa|acostado|acostada|se acuesta|tumbado|tumbada", None, None)],
    "comer": [(_er("com") + "|paste|pasten|pastando|pastea|pastean|pasteando|pastar|pasta|almuerza|"
               "almuerzan|almorzando|almorzaba|almorzo|almuerce|almuercen|desayuna|desayunan|desayunando|desayunaba|desayune|"
               "cena|cenan|cenando|cenaba|ceno|cene|cenen|bebe agua|bebiendo|toma agua|tomando agua|mastica|masticando|"
               "picotea|picoteando|merienda|merendando|lonchea|loncheando|rumia|rumian|rumiando", None, None)],
    "nadar": [("re:(?<!no )(?<!de )(?<!para )(?<!sin )\\bnadan?\\b", None, None),
              ("nadaba|nadaban|nado|nadaron|nadando|nadar|nade|naden|nadandose|" + _ar("buce") + "|chapotea|chapoteando|se zambulle",
               None, None)],
    "volar": [("vuela|vuelan|volaba|volaban|volo|volaron|volando|volar|vuele|sobrevuela|sobrevuelan|sobrevolando|sobrevolar|"
               "revolotea|revoloteando|aletea|aleteando|en vuelo|vuelen|pasa volando|va volando|iba volando", None, None)],
    "planear": [(_ar("plane") + "|en circulos|haciendo circulos|surca el cielo|surcando el cielo|da vueltas en el aire|"
                 "vuela en circulos|volaba en circulos|volando en circulos|volar en circulos|sobrevuela en circulos|"
                 "da vueltas en el cielo|dando vueltas en el cielo|vueltas en lo alto|da vueltas en lo alto|dio vueltas en lo alto|"
                 "traza circulos|trazando circulos|trazaba circulos|se deja llevar por las corrientes|se deja llevar por el viento|"
                 "dejandose llevar por el viento|se deja llevar por el aire", None, None)],
    "aterrizar": [(_ar("aterriz") + "|aterrice|aterricen|aterrizaje|se posa|se posan|"
                   "se poso|se posaba|posandose|posarse|" + _er("descend") + "|desciende|descienden|descienda|desciendan|"
                   "toca tierra|toco tierra|tocando tierra|tocar tierra|toque tierra|baja a tierra|bajo a tierra|bajando a tierra|"
                   "bajar a tierra|baje a tierra|bajaba a tierra|baja a la|baja al|bajo a la|bajo al|bajando a la|bajando al", None, None)],
    "despegar": [(_ar("despeg") + "|despegue|despeguen|levanta vuelo|levanto vuelo|levantaba vuelo|"
                  "levantando vuelo|levantar vuelo|levante vuelo|levanta el vuelo|alza vuelo|alzan vuelo|alzo vuelo|alzando vuelo|"
                  "alce vuelo|alzar vuelo|emprende vuelo|emprende el vuelo|emprendio vuelo|emprendio el vuelo|lo lanzan|lanzamiento|"
                  "sube al cielo|sale al espacio|rumbo al espacio|se eleva|se elevan|se elevo|se elevaba|se eleve|elevandose|"
                  "elevarse|se levanto del suelo|se levanta del suelo|se levanta del piso", None, None),
                 ("re:\\b(?:emprend|levant|alz|alc)[a-z]*\\s+(?:el\\s+)?vuelo\\b", None, None),
                 ("sale volando|salio volando|salen volando|salieron volando|salia volando|sale a volar|salio a volar", None, None)],
    "flotar": [(_ar("flot") + "|a la deriva|se mece|meciendose|se balancea|balanceandose|suspendido en el aire|"
                "suspendida en el aire|suspendido|suspendida", None, None)],
    "navegar": [("navega|navegan|navegaba|navego|navegando|navegar|navegue|surca|surcan|surcando|zarpa|zarpan|zarpando|zarpo",
                 None, None)],
    "remar": [(_ar("rem") + "|a remo|boga|bogando|mueve los remos|moviendo los remos|movia los remos|mover los remos|"
               "con los remos|con sus remos|a punta de remo", None, None),
              ("re:\\b(?:mov|muev)[a-z]*\\s+(?:los\\s+|sus\\s+)?remos\\b", None, None)],
    "manejar": [(_ar("manej") + "|conduce|conducen|conducia|condujo|conduciendo|conducir|" + _ar("aceler")
                 + "|rueda|ruedan|rodando|rodaba|rodar|en marcha|" + _ar("pedale") + "|a todo pedal", None, None)],
    "cruzar": [("cruza|cruzan|cruzaba|cruzaban|cruzo|cruzaron|cruzando|cruzar|cruce|crucen|atraviesa|atraviesan|atravesando|"
                "atravesar|atraveso|atraviese|atraviesen|atravesaba|de un lado a otro|de lado a lado|pasa de un lado a otro|"
                "pasan de un lado a otro|de izquierda a derecha|de derecha a izquierda", None, None)],
    "llegar": [(_ar("lleg") + "|llegue|viene|vienen|venia|vino|viniendo|se acerca|se acercan|acercandose|se acercaba|"
                "entra|entran|entrando|entro|aparece|aparecen|apareciendo|aparecio|regresa|regresan|regresando|"
                "vuelve|vuelven|volviendo|vuelva|vuelvan|volvio|volvia|llega y se detiene|entra en cuadro|entra al cuadro|"
                + _ar("regres") + "|arriba a|arriban a|arribo a|arribando a",
                None, None)],
    "irse": [("se va|se van|se iba|se iban|se fue|se fueron|se vaya|se vayan|yendose|irse|se marcha|se marchan|se marcho|"
              "marchandose|se aleja|se alejan|se alejo|se alejaron|se alejaba|se aleje|alejandose|alejarse|saliendo|"
              "partiendo|desaparece|desaparecen|desapareciendo|desaparecio|se despide|despidiendose|"
              "sale de cuadro|sale del cuadro|salia de cuadro|sale de escena|desaparezca|desaparezcan|desaparecer|se va volando|"
              "se fue volando|se van volando|"
              "por el fondo|se retira|se retiran|se retiro|retirandose|se retiraba|retirarse|parten", None, None),
             ("re:\\bse\\s+(?:va|van|fue|fueron|iba|iban|vaya|vayan|retir[a-z]*|alej[a-z]*|march[a-z]*|despid[a-z]*)\\b", None, None),
             ("re:\\bparte\\s*$", None, None), ("re:\\bparte\\s+(?:con|en|sin)\\b", None, None),
             ("se pierde|se pierden|se perdio|perdiendose|se pierde en el horizonte|se perdio en el horizonte", None, None),
             ("re:\\b(?:sale|salen|salia|salio|salga|salgan|salieron)\\b(?!\\s+(?:a|al|de\\s+paseo)\\b)", None, None),
             ("re:\\bparte\\s+(?:hacia|rumbo|de|del)\\b", None, None)],
    "estacionar": [(_ar("estacion") + "|se estaciona|" + _ar("parque") + "|se cuadra|se cuadraba|se cuadro|se cuadran|"
                    "cuadrandose|cuadrarse|cuadrando|cuadrar|cuadra su|cuadro su|cuadraba su|cuadre|busco sitio|busca sitio|"
                    "buscando sitio|" + _ar("aparc") + "|"
                    + _ar("fren"), None, None),
                   ("re:\\bcuadr(?:a|an|aba|aban|o|aron|e|en|ando)\\s+(?:el|la|los|las|un|una|su|sus|mi|mis)\\b", None, None)],
    "rebotar": [(_ar("rebot") + "|rebote|da botes|dando botes|daba botes|dio botes|de botes|da bote|botando", None, None)],
    "caer": [("cae|caen|caia|caian|cayo|cayeron|cayendo|caer|caida|se cae|se cayo|se caiga|caiga|caigan|se caen|"
              "baja hasta el suelo|bajo hasta el suelo|bajando hasta el suelo|baja despacio hasta el suelo|"
              "bajo despacio hasta el suelo|cae al suelo|cayo al suelo|cayendose|caerse", None, None),
             ("re:\\bbaj[a-z]*\\s+(?:despacio\\s+|lentamente\\s+|suavemente\\s+|poco a poco\\s+)?hasta\\s+el\\s+(?:suelo|piso)\\b", None, None)],
    "girar": [(_ar("gir") + "|da vueltas|dando vueltas|daba vueltas|dio vueltas|dan vueltas|da una vuelta|dio una vuelta|"
               "daba una vuelta|dando una vuelta|de una vuelta|de vueltas|da una vuelta completa|dio una vuelta completa|"
               "rota|rotan|rotando|rotaba|roto|rote|gira sobre si|gira en su sitio|gira en el mismo lugar|"
               "persiguiendo su propia cola|persigue su propia cola|persiguiendo su cola|persigue su cola", None, None)],
    # «mover»: pasar, ir, avanzar… la acción concreta la pone el actor.
    "mover": [("pasa|pasan|pasaba|pasaban|paso|pasaron|pasando|pasar|va pasando|va|van|iba|iban|yendo|avanza|avanzan|avanzaba|"
               "avanzando|avanzar|avanzo|recorre|recorren|recorria|recorriendo|recorrer|recorrio|viaja|viajan|viajaba|viajando|"
               "viajar|viajo|se mueve|se mueven|moviendose|se desplaza|desplazandose|circula|circulan|circulando|transita|"
               "transitando|sigue su camino|sigue su ruta", None, None)],
}

VELOCIDAD = [(r"\b(rapido|rapida|rapidito|rapidamente|veloz|velozmente|a toda velocidad|a toda maquina|a mil|a todo dar|"
              r"apurado|apurada|a prisa|deprisa|de prisa|como un rayo)\b", 1.6),
             (r"\b(lento|lenta|lentamente|despacio|despacito|sin prisa|sin apuro|tranquilo|tranquila|con calma|pausado|"
              r"suavemente|tranquilamente)\b", 0.6)]
# Palabras de género que obligan a otro tipo de video: con ellas la narración no se enruta a «esc-animada».
OTROS_GENEROS = (r"render|3d|maqueta|mockup|tridimensional|cuento|cuentos|fabula|leyenda|habia una vez|cancion|canciones|letra|"
                 r"karaoke|rap|mimica|charada|charadas|novela|telenovela|capitulo|historia|tutorial|receta|paso a paso|como hacer|"
                 r"quiz|trivia|preguntas|top|ranking|consejos|tips|razones|frase|frases|poema|anuncio|oferta|promo|descuento|"
                 r"vender|invitacion|estadisticas|curiosidades|reflexion|versiculo|ensename|explica|que es")


SIN_DIMINUTIVO = {"chica", "chico", "toro", "hijo", "hija", "sobrino", "sobrina", "hermano", "hermana", "agua"}


def _ampliar(f: str) -> set[str]:
    """Plural y diminutivo de una palabra suelta: «cancha» → canchas, canchita(s); «plaza» → placita;
    «vaca» → vaquita; «calle» → callecita; «michi» → michito; «dron» → droncito."""
    if " " in f or len(f) < 3 or f.endswith("s"):
        return {f}
    if f in SIN_DIMINUTIVO:
        return {f, f + "s"}
    salida = {f, f + "s" if f[-1] in "aeiou" else (f[:-1] + "ces" if f[-1] == "z" else f + "es")}
    b, u = f[:-1], f[-1]
    if u in "ao":
        b = b[:-1] + "qu" if b.endswith("c") else b[:-1] + "gu" if b.endswith("g") else b[:-1] + "c" if b.endswith("z") else b
        dims = [b + "it" + u]
    elif u == "e" or u in "nrl":
        dims = [f + "cito", f + "cita"]
    elif u == "i":
        dims = [f + "to", f + "ta"]
    else:
        dims = []
    return salida | set(dims) | {d + "s" for d in dims}


def _formas(entrada: str, ampliar: bool = False) -> str:
    """«a|b c» → una expresión con límites de palabra (las más largas primero). «re:…» va tal cual."""
    if entrada.startswith("re:"):
        return entrada[3:]
    formas = {f.strip() for f in entrada.split("|") if f.strip()}
    if ampliar:
        formas = set().union(*(_ampliar(f) for f in formas))
    simples = {r"\s+".join(re.escape(p) for p in f.split()) for f in formas}
    return r"\b(?:" + "|".join(sorted(simples, key=len, reverse=True)) + r")\b"


@lru_cache(maxsize=1)
def lexico() -> list[tuple[str, str, re.Pattern, str | None, str | None]]:
    """(campo, id, expresión, nombre, género o preposición) de todo el léxico."""
    salida = []
    for campo, tabla in (("actor", LEX_ACTOR), ("lugar", LEX_LUGAR), ("momento", LEX_MOMENTO), ("camara", LEX_CAMARA),
                         ("accion", LEX_ACCION)):
        for id_, entradas in tabla.items():
            for formas, nombre, extra in entradas:
                salida.append((campo, id_, re.compile(_formas(formas, ampliar=campo in ("actor", "lugar"))), nombre, extra))
    return salida


def _genero_por_articulo(norm: str, ini: int) -> str | None:
    previa = norm[:ini].split()[-1:] or [""]
    if previa[0] in ("un", "el", "los", "unos", "este", "ese", "aquel", "del", "al"):
        return "m"
    if previa[0] in ("una", "la", "las", "unas", "esta", "esa", "aquella"):
        return "f"
    return None


def analizar(texto: str) -> dict:
    """Reglas sobre el texto: qué actor, acción, lugar, momento y cámara nombra, y dónde.
    Devuelve {"norm", "actores": [...], "accion", "lugar", "momento", "camara", "velocidad", "tramos"}.
    Si la persona se corrige («… no, mejor …»), lo dicho después va primero y gana en cada campo que nombre."""
    partes = _CORRECCION.split(texto or "")
    if len(partes) > 1 and partes[-1].strip():
        despues, antes = normalizar_chat(partes[-1]), normalizar_chat(" ".join(partes[:-1]))
        return _analizar(despues + " " + antes, corte=len(despues))
    return _analizar(normalizar_chat(texto))


def _analizar(norm: str, corte: int | None = None) -> dict:
    candidatos = []
    for campo, id_, patron, nombre, extra in lexico():
        for m in patron.finditer(norm):
            if m.end() > m.start():
                candidatos.append((m.start(), m.end(), campo, id_, nombre, extra, m.group(0)))
    # Sin solaparse: gana el tramo más largo («caballito de totora» antes que «caballito»).
    candidatos.sort(key=lambda c: (-(c[1] - c[0]), c[0]))
    tomados: list[tuple] = []
    for c in candidatos:
        if all(c[1] <= t[0] or c[0] >= t[1] for t in tomados):
            tomados.append(c)
    tomados.sort()

    def hallazgo(c: tuple) -> dict:
        return {"id": c[3], "ini": c[0], "fin": c[1], "forma": c[6], "nombre": c[4], "extra": c[5]}

    salida: dict = {"norm": norm, "tramos": [(c[0], c[1]) for c in tomados], "actores": [], "accion": None, "lugar": None,
                    "momento": None, "camara": None, "velocidad": None}
    for c in tomados:
        if c[2] == "actor":
            h = hallazgo(c)
            # Con nombre propio de la entrada manda el artículo que escribió la persona («una joven», «la mototaxi»),
            # luego el género de la entrada; con nombre canónico («chofer» → «el auto»), el canónico.
            h["genero"] = (_genero_por_articulo(norm, c[0]) or c[5] or "m") if c[4] else NOMBRE_ACTOR[c[3]][1]
            salida["actores"].append(h)
    def primero(lista: list) -> list:
        return [c for c in lista if corte is None or c[0] < corte] or lista

    acciones = primero([c for c in tomados if c[2] == "accion"])
    concretas = [c for c in acciones if c[3] != "mover"]
    if concretas and concretas[0][3] == "volar" and any(c[3] == "planear" for c in concretas):
        concretas = [c for c in concretas if c[3] == "planear"]
    if concretas or acciones:
        salida["accion"] = hallazgo((concretas or acciones)[0])
    lugares = primero([c for c in tomados if c[2] == "lugar"])
    if lugares:
        salida["lugar"] = hallazgo(_elegir_lugar(norm, lugares, salida["accion"]))
    # «sin viento», «no quiero lluvia»: lo negado no cuenta.
    momentos = primero([c for c in tomados if c[2] == "momento" and not re.search(r"\b(?:sin|no|ni)\s+(?:\w+\s+)?$", norm[:c[0]])])
    if momentos:
        orden = ("nevando", "lluvia", "niebla", "noche", "atardecer", "amanecer", "viento", "dia")
        salida["momento"] = hallazgo(min(momentos, key=lambda c: (orden.index(c[3]), c[0])))
    camaras = primero([c for c in tomados if c[2] == "camara"])
    if camaras:
        salida["camara"] = hallazgo(camaras[0])
    # «da vueltas en el cielo», «se deja llevar por el viento»: el lugar o el momento iban dentro de la frase de la acción.
    if salida["accion"]:
        a = salida["accion"]
        for campo in ("lugar", "momento"):
            if salida[campo] is None:
                for c, id_, patron, nombre, extra in lexico():
                    m = patron.search(norm, a["ini"], a["fin"]) if c == campo else None
                    if m:
                        salida[campo] = {"id": id_, "ini": m.start(), "fin": m.end(), "forma": m.group(0), "nombre": nombre, "extra": extra}
                        break
    for patron, v in VELOCIDAD:
        if re.search(patron, norm):
            salida["velocidad"] = v
            break
    salida["acciones"] = [hallazgo(c) for c in concretas]
    # Para el grafo de escena (escenas/grafo.py): todo lo que el léxico reconoció, con su campo, y todos los momentos
    # dichos (hora y clima por separado). «corte»: con una autocorrección, lo de antes de ese punto es lo que vale.
    salida["hits"] = [{**hallazgo(c), "campo": c[2]} for c in tomados]
    salida["momentos"] = [hallazgo(c) for c in momentos]
    if salida["momento"] and not any(m["ini"] == salida["momento"]["ini"] for m in salida["momentos"]):
        salida["momentos"].append(salida["momento"])
    salida["corte"] = corte
    return salida


_INTRO = re.compile(r"\b(por|en|sobre|hacia|a|al|del|de|desde|entre|bajo|cerca|junto|frente|rumbo|cruza\w*|cruce|atravies\w*|"
                    r"atraves\w*|recorr\w*|sube|subiendo|surc\w*)\s+(?:\w+\s+){0,2}$")
_DEBILES = {"desde", "hacia", "a", "al", "de", "del", "rumbo"}
# Partes de un lugar: ceden ante su complemento («la orilla del río» → río, «la cima del nevado» → nieve).
PARTES_DE_LUGAR = {"orilla", "arena", "cesped", "cima", "cumbre", "ladera", "laderas", "valle", "falda", "borde", "superficie",
                   "pista", "loza", "losa"}  # origen o destino: pesan menos que «por», «en», «sobre»


def _elegir_lugar(norm: str, lugares: list, accion: dict | None):
    """Entre varios lugares: el complemento gana a la cabeza («la cima del nevado» → nevado, salvo que sea solo
    «del barrio»); después, el que va tras «por/en/sobre/entre» o tras el verbo («cruza la pista»); después,
    el que viene tras la acción; si no, el primero."""
    quitar = set()
    for a in lugares:
        if not set(a[6].split()) & PARTES_DE_LUGAR:
            continue  # «la laguna de Huacachina», «la nieve de la cordillera»: la cabeza ya es el lugar
        for b in lugares:
            if b[0] > a[1] and b[3] != "calle" and re.fullmatch(r"\s+(?:[a-z]+\s+)?(?:de|del)\s+(?:(?:la|el|los|las)\s+)?", norm[a[1]:b[0]]):
                quitar.add(a)
    candidatos = [c for c in lugares if c not in quitar] or lugares
    fin_accion = accion["fin"] if accion else 0

    # «despega desde el cerro», «se va del parque», «llega a la plaza»: ahí el origen o el destino es la escena.
    fuertes = {"despegar": {"desde", "de", "del"}, "irse": {"desde", "de", "del"}, "llegar": {"a", "al", "hacia"}}.get(
        (accion or {}).get("id"), set())

    def rango(c):
        m = _INTRO.search(norm[: c[0]])
        intro = m.group(1) if m else None
        return (0 if intro and (intro not in _DEBILES or intro in fuertes) else 1 if intro else 2, 0 if c[0] >= fin_accion else 1, c[0])
    return min(candidatos, key=rango)


@lru_cache(maxsize=1)
def regla_narracion() -> tuple[str, str]:
    """Expresiones para el buscador: (actor + verbo de acción) y (actor + lugar o momento), sin otro género de video."""
    def union(campos: tuple[str, ...], ids: set | None = None) -> str:
        return "|".join(f"(?:{p.pattern})" for campo, id_, p, _, _ in lexico() if campo in campos and (ids is None or id_ in ids))
    sin_otro = r"^(?!.*\b(?:" + OTROS_GENEROS + r")\b)"
    actor = union(("actor",))
    verbo = union(("accion",))
    lugar = union(("lugar", "momento"))
    return (sin_otro + f"(?=.*(?:{actor}))(?=.*(?:{verbo}))", sin_otro + f"(?=.*(?:{actor}))(?=.*(?:{lugar}))")


if __name__ == "__main__":
    c = conteo()
    print(f"combinaciones válidas actor × acción × lugar × momento: {c['total']}")
    print(f"  actores {c['actores']}/{len(ACTORES)} · acciones {c['acciones']}/{len(ACCIONES)} · lugares {c['lugares']}/{len(LUGARES)}"
          f" · momentos {c['momentos']}/{len(MOMENTOS)}")
    print("  por actor:", ", ".join(f"{a} {n}" for a, n in sorted(c["por_actor"].items(), key=lambda x: -x[1])))
