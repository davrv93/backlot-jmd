"""Características del objeto pedido, sacadas del texto sin IA de pago.

«casa roja en el campo» → color rojo + entorno campo; «botella azul de vidrio» →
color azul + material vidrio; «planeta morado con anillos dorados» → color
morado + color de las partes dorado. El entorno usa además el modelo de
embeddings local («en una chacra» ≈ campo, «frente al mar» ≈ playa).

El resultado viaja en datos.aspecto de cada escena 3D y la plantilla lo aplica.
"""

from __future__ import annotations

import re
from functools import lru_cache

from backlot.local import vectores
from backlot.local.buscador import normalizar

COLORES = [
    (r"roj[oa]s?|rojiz[oa]s?|carmes", "#d62828", "rojo"), (r"azul(?:es)?|marino", "#1f5fd6", "azul"),
    (r"celestes?", "#56b4f0", "celeste"), (r"verdes?", "#2e9e44", "verde"), (r"amarill[oa]s?", "#f5c518", "amarillo"),
    (r"naranjas?|anaranjad[oa]s?", "#f77f00", "naranja"), (r"morad[oa]s?|violetas?|lilas?", "#7b3fe4", "morado"),
    (r"rosad[oa]s?|rosas?|fucsias?", "#ff4d8d", "rosado"), (r"blanc[oa]s?", "#f4f4ef", "blanco"),
    (r"negr[oa]s?", "#1c1c1e", "negro"), (r"gris(?:es)?", "#8e8e93", "gris"), (r"dorad[oa]s?|de oro", "#d4a017", "dorado"),
    (r"platead[oa]s?|de plata", "#c0c0c8", "plateado"), (r"marron(?:es)?|chocolate", "#7b4a2b", "marrón"),
    (r"turquesas?", "#13c2c2", "turquesa"), (r"cremas?|beiges?", "#efe3c8", "crema"),
]
MATERIALES = {
    "madera": (r"madera|cabana|rustic", {"rugosidad": 0.85, "metal": 0.0}),
    "vidrio": (r"vidrio|cristal(?!es)|transparente", {"rugosidad": 0.05, "metal": 0.0, "opacidad": 0.55}),
    "metal": (r"metal|acero|cromad|aluminio|metalic", {"rugosidad": 0.22, "metal": 0.85}),
    "piedra": (r"piedra|ladrillo|adobe|concreto", {"rugosidad": 0.95, "metal": 0.0}),
    "brillante": (r"brillant|pulid|de lujo|lujos", {"rugosidad": 0.12, "metal": 0.4}),
    "mate": (r"\bmate\b|opac", {"rugosidad": 0.9, "metal": 0.0}),
}
ENTORNOS = {
    "campo": {"nombre": "en el campo", "lexico": "campo pradera granja chacra pasto cesped rural hacienda prado", "p5": "bosque", "suelo": "#6bb04f", "arboles": 12},
    "playa": {"nombre": "en la playa", "lexico": "playa mar arena costa orilla olas balneario", "p5": "mar", "suelo": "#e9d3a1", "arboles": 2},
    "ciudad": {"nombre": "en la ciudad", "lexico": "ciudad urbano urbana calle avenida edificios centro barrio", "p5": "ciudad", "suelo": "#9aa0a6", "arboles": 3},
    "montana": {"nombre": "en la montaña", "lexico": "montana montanas sierra cerro andes valle", "p5": "bosque", "suelo": "#7a8f5a", "arboles": 8},
    "nieve": {"nombre": "con nieve", "lexico": "nieve nevado nevada invierno hielo congelado navidad", "p5": "particulas", "suelo": "#f2f5fa", "arboles": 6, "nieve": True},
    "noche": {"nombre": "de noche", "lexico": "noche nocturno nocturna estrellas estrellada luna", "p5": "estrellas", "noche": True},
    "lluvia": {"nombre": "con lluvia", "lexico": "lluvia lluvioso lluviosa tormenta llovizna", "p5": "lluvia"},
    "bosque": {"nombre": "en el bosque", "lexico": "bosque selva arboles jungla amazonia", "p5": "bosque", "suelo": "#3f7d3a", "arboles": 22},
    "desierto": {"nombre": "en el desierto", "lexico": "desierto dunas arenal", "p5": "particulas", "suelo": "#e2b77a", "arboles": 0},
    "espacio": {"nombre": "en el espacio", "lexico": "espacio galaxia universo cosmos orbita", "p5": "estrellas", "noche": True},
}
# Acciones: el objeto se mueve y el mundo pasa a su lado (auto por la carretera, avión entre nubes…).
ACCIONES = [
    ("despegar", r"\b(despeg\w*|lanzamiento|lo lanzan|rumbo al espacio|sale al espacio)"),
    ("volar", r"\b(volando|vuela|vuelan|volar|sobrevol\w*|planeando|entre (?:las )?nubes|por el cielo|en el cielo|surcando el cielo)"),
    ("navegar", r"\b(navega\w*|zarpa\w*|en altamar|por el mar|por el rio|por el lago|surcando (?:el|las) (?:mar|olas))"),
    ("rodar", r"\b(manej\w*|conduc\w*|avanza\w*|recorr\w*|rodando|acelera\w*|en marcha|pasa(?:ba|ndo)?|corriendo|viajando|viaja|circula\w*|transita\w*)\b"),
]
VIAS = [("carretera", r"\b(carretera|autopista|pista|ruta|panamericana|via expresa|camino|trocha)\b"),
        ("calle", r"\b(calle|avenida|jiron|centro de la ciudad)\b")]
NOMBRE_ACCION = {"rodar": "en marcha", "volar": "volando", "navegar": "navegando", "despegar": "despegando"}

PARTES = r"techo|tejado|tapa|etiqueta|faja|franjas?|rayas?|alas?|ruedas?|anillos?|base|ventanas?|puerta|detalles?|bordes?"


def _color(fragmento: str) -> tuple[str, str] | None:
    """El color que aparece primero en el texto («auto azul con franjas rojas» → azul)."""
    mejor = None
    for patron, hexa, nombre in COLORES:
        m = re.search(r"\b(?:" + patron + r")\b", fragmento)
        if m and (mejor is None or m.start() < mejor[0]):
            mejor = (m.start(), hexa, nombre)
    return mejor[1:] if mejor else None


# Entorno por embedding cuando el léxico no lo reconoce: similitud mínima con el centroide centrado del entorno.
UMBRAL_ENTORNO = {vectores.E5: 0.20}
UMBRAL_ENTORNO_DEFECTO = 0.46  # paraphrase-multilingual (Ollama), medido igual


@lru_cache(maxsize=2)
def _prototipos(modelo: str):
    # «en <palabra>» por cada palabra del léxico: tiene la misma forma que el trozo del pedido («en una finca»).
    return vectores.centroides({k: [e["nombre"]] + [f"en {w}" for w in e["lexico"].split()] for k, e in ENTORNOS.items()},
                               "documento", "entornos")


def _entorno_denso(texto: str) -> str | None:
    """«en una chacra», «frente al mar»: si el léxico no lo ve, el embedding decide."""
    modelo = vectores.modelo()
    m = re.search(r"\b(?:en|frente a|junto a|cerca de|sobre|bajo)\s+(?:el|la|los|las|un|una)?\s*([a-zñ ]{3,40})", texto)
    if not modelo or not m:
        return None
    r = vectores.clasificar(m.group(0), _prototipos(modelo))
    return r[0][0] if r and r[0][1] >= UMBRAL_ENTORNO.get(modelo, UMBRAL_ENTORNO_DEFECTO) else None


def extraer(texto: str) -> dict:
    n = normalizar(texto)
    aspecto: dict = {}
    etiquetas: list[str] = []

    # Color de una parte: «techo azul», «anillos dorados», «tapa de color negro».
    for m in re.finditer(r"\b(" + PARTES + r")\s+(?:de\s+color\s+|color\s+|de\s+)?([a-z]+(?:\s+de\s+(?:oro|plata))?)", n):
        c = _color(m.group(2))
        if c:
            aspecto["color2"] = c[0]
            etiquetas.append(f"{m.group(1)} {m.group(2)}")
            n_sin_parte = n.replace(m.group(0), " ")
            break
    else:
        n_sin_parte = n
    c = _color(n_sin_parte)
    if c:
        aspecto["color"] = c[0]
        etiquetas.insert(0, f"color {c[1]}")

    for nombre, (patron, params) in MATERIALES.items():
        if re.search(patron, n):
            aspecto["material"] = params
            etiquetas.append(nombre if nombre in ("brillante", "mate") else f"de {nombre}")
            break

    palabras = set(n.split())
    # «de noche» se suma a cualquier lugar («en la ciudad de noche»); el resto, el primero que aparezca.
    pos = {p: i for i, p in reversed(list(enumerate(n.split())))}
    lugares = sorted((min(pos[w] for w in palabras & set(e["lexico"].split())), k) for k, e in ENTORNOS.items()
                     if k != "noche" and palabras & set(e["lexico"].split()))
    lugares = [k for _, k in lugares]
    entorno = lugares[0] if lugares else (None if palabras & set(ENTORNOS["noche"]["lexico"].split()) else _entorno_denso(n))
    if entorno:
        e = ENTORNOS[entorno]
        aspecto["entorno"] = entorno
        for clave in ("p5", "suelo", "arboles", "nieve", "noche"):
            if clave in e:
                aspecto[clave] = e[clave]
        etiquetas.append(e["nombre"])
    if palabras & set(ENTORNOS["noche"]["lexico"].split()):
        aspecto["noche"] = True
        if not entorno:
            aspecto["entorno"], aspecto["p5"] = "noche", "estrellas"
        etiquetas.append("de noche")

    accion = next((k for k, patron in ACCIONES if re.search(patron, n)), None)
    via = next((k for k, patron in VIAS if re.search(patron, n)), None)
    if accion:
        aspecto["accion"] = accion
    if via:
        aspecto["via"] = via
    if accion or via:
        etiquetas.append(NOMBRE_ACCION.get(accion, "en marcha") + ({"carretera": " por la carretera", "calle": " por la calle"}.get(via, "")))

    if re.search(r"\b(gigante|enorme|grande)", n):
        aspecto["escala"] = 1.2
        etiquetas.append("grande")
    elif re.search(r"\b(pequen|mini\b|chiquit|chica\b|chico\b)", n):
        aspecto["escala"] = 0.8
        etiquetas.append("pequeño")
    if re.search(r"\blent[oa]", n):
        aspecto["velocidad"] = 0.5
        etiquetas.append("giro lento")
    elif re.search(r"\brapid[oa]", n):
        aspecto["velocidad"] = 1.8
        etiquetas.append("giro rápido")
    if re.search(r"\b(modern[oa]|minimalista|contemporane)", n):
        aspecto["techo"] = "plano"
        etiquetas.append("moderna")
    elif re.search(r"\b(colonial|antigu[oa]|tradicional|clasic[oa])", n):
        aspecto["techo"] = "dos-aguas"
        etiquetas.append("clásica")
    return {"aspecto": aspecto, "etiquetas": etiquetas}
