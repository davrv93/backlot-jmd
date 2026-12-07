"""Qué objeto 3D dibujar según el pedido: léxico (español e inglés) y, si no basta,
el modelo de embeddings local (vectores.py: multilingual-e5-small entiende «avioneta» ≈ avión).

Los modelos se arman con primitivas de three.js en la plantilla
(assets/js/visuales-3d.js, visual «objeto»), así que no se descarga nada.
"""

from __future__ import annotations

from functools import lru_cache

from backlot.local import vectores
from backlot.local.buscador import normalizar

# clave → (nombre para mostrar, léxico)
MODELOS: dict[str, tuple[str, str]] = {
    "avion": ("avión", "avion aeroplano aeronave jet vuelo aerolinea airplane plane aircraft"),
    "auto": ("auto", "auto carro coche camioneta taxi vehiculo deportivo car"),
    "barco": ("barco", "barco barquito bote lancha velero buque yate crucero ship boat"),
    "cohete": ("cohete", "cohete nave cohetes lanzamiento rocket"),
    "dron": ("dron", "dron drone cuadricoptero"),
    "arbol": ("árbol", "arbol pino arboles tree"),
    "taza": ("taza", "taza tazon cafe cafeteria mug cup"),
    "celular": ("celular", "celular telefono smartphone iphone movil phone"),
    "laptop": ("laptop", "laptop computadora portatil notebook pc ordenador"),
    "pelota": ("pelota", "pelota balon futbol ball"),
    "trofeo": ("trofeo", "trofeo copa premio campeon trophy"),
    "guitarra": ("guitarra", "guitarra guitar"),
    "robot": ("robot", "robot androide bot"),
    "flor": ("flor", "flor flores rosa tulipan girasol flower"),
    "edificio": ("edificio", "edificio torre rascacielos rascacielo oficina building tower"),
    "foco": ("foco", "foco bombilla lampara idea bulb lamp"),
    "silla": ("silla", "silla asiento sillon chair"),
    "reloj": ("reloj", "reloj clock watch"),
    "corazon": ("corazón", "corazon heart"),
    "estrella": ("estrella", "estrella star"),
    "regalo": ("regalo", "regalo obsequio sorpresa gift present"),
    "helado": ("helado", "helado cono ice cream"),
    "hamburguesa": ("hamburguesa", "hamburguesa burger sandwich"),
    "libro": ("libro", "libro cuaderno book"),
    "lata": ("lata", "lata gaseosa soda can"),
    "caja": ("caja", "caja producto empaque paquete box package"),
    # Ya existían como visuales propios.
    "casa": ("casa", "casa vivienda hogar departamento cabana house home"),
    "botella": ("botella", "botella perfume envase bebida bottle"),
    "planeta": ("planeta", "planeta mundo tierra saturno planet"),
    "joya": ("joya", "joya gema diamante anillo cristal jewel diamond gem"),
    "podio": ("podio", "podio ganadores podium"),
    "ciudad": ("ciudad", "ciudad maqueta urbana city"),
    "logo": ("logo", "logo marca intro logotipo"),
}
# Modelos que ya tienen su visual en la plantilla; el resto usa «objeto».
VISUAL_PROPIO = {"casa": "casa", "botella": "botella", "planeta": "planeta", "joya": "cristales", "podio": "podio",
                 "ciudad": "ciudad3d", "logo": "nudo", "caja": "producto"}


def _singular(p: str) -> str:
    return p[:-2] if p.endswith("es") and len(p) > 5 else (p[:-1] if p.endswith("s") and len(p) > 4 else p)


# Por embedding, cuando el léxico no reconoce el objeto: (mínimo del mejor, ventaja sobre el segundo), por modelo.
# Similitud con el centroide centrado de cada objeto (vectores.centroides); medido en README, «Dense embeddings».
UMBRAL_DENSO = {vectores.E5: (0.20, 0.0)}
UMBRAL_DENSO_DEFECTO = (0.38, 0.02)  # paraphrase-multilingual (Ollama), medido igual


@lru_cache(maxsize=2)
def _prototipos(modelo: str):
    # Cada palabra del léxico es una frase de la clase («roble» no está, pero «arbol», «pino» y «tree» sí).
    return vectores.centroides({k: [n] + lex.split() for k, (n, lex) in MODELOS.items()}, "consulta", "modelos3d")


def detectar(texto: str) -> str | None:
    palabras = [_singular(w) for w in normalizar(texto).split()]
    for clave, (_, lexico) in MODELOS.items():
        if set(palabras) & set(lexico.split()):
            return clave
    modelo = vectores.modelo()
    if not palabras or not modelo:
        return None
    r = vectores.clasificar(texto, _prototipos(modelo))
    if not r:
        return None
    minimo, ventaja = UMBRAL_DENSO.get(modelo, UMBRAL_DENSO_DEFECTO)
    return r[0][0] if r[0][1] >= minimo and r[0][1] - r[1][1] >= ventaja else None


def visual(clave: str | None) -> str | None:
    if not clave:
        return None
    return VISUAL_PROPIO.get(clave, "objeto")


def nombre(clave: str | None) -> str:
    return MODELOS[clave][0] if clave in MODELOS else ""
