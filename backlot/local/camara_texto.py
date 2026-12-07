"""Cámara por texto: «la cámara empieza lejos y se acerca lentamente a su cara» → una pista de cámara, sin IA.

La pista (`interpretar`) es una lista de segmentos que el conductor de cámara de la plantilla
(`assets/js/camara-3d.js`, `camaraPorTexto`) convierte en la posición de la cámara para cualquier t.
Mismo texto → misma pista. Lo que no se entiende vuelve en `no_entendido`, nunca se adivina en silencio.

Esquema (version 1):

    {"version": 1, "id": "c1a2…", "texto": "…", "alcance": "escena" | "video", "semilla": int,
     "segmentos": [segmento, …], "no_entendido": ["texto que no se entendió", …], "resumen": "En español llano."}

    segmento = {
      "inicio": {"f": 0, "s": 3},   # instante = f × duración + s (f: fracción de la escena o del video, s: segundos)
      "fin":    {"f": 1, "s": 0},
      "entrada": "corte" | "continua",           # cómo empieza respecto del segmento anterior
      "objetivo": objetivo, "objetivo_fin": objetivo | None,   # a qué mira (al empezar y al terminar)
      "de": encuadre, "a": encuadre,             # el encuadre al empezar y al terminar (el conductor interpola)
      "movimiento": {"tipo": …, "sentido": None|"izq"|"der"|"arriba"|"abajo", "grados": None|float},
      "mano": 0..1,                               # cámara en mano (temblor, ruido con semilla en función de t)
      "curva": "suave" | "lineal" | "brusca", "velocidad": "lenta" | "normal" | "rapida",
      "seguir": bool,                             # el ángulo sigue hacia dónde mira el objetivo en cada instante
      "frase": "el texto de este segmento", "fuente": "reglas" | "vecinos", "interpretado_como": None | "frase del vocabulario"}

    objetivo = {"tipo": "protagonista" | "actor" | "objeto" | "parte" | "lugar" | "horizonte",
                "id": id del actor en escenas/gramatica (o None), "parte": "cara"|"manos"|"pies"|"ruedas"|"alas"|"cuerpo"|None,
                "palabra": la palabra de la persona («cóndor», «profesora», «montañas»)}

    encuadre = {"plano": None | uno de PLANOS (None = el de la cámara de la escena),
                "dist": multiplicador de la distancia (1 = la del plano),
                "azimut": None | grados respecto del frente del objetivo (0 frente, -90 su lado derecho, 90 el izquierdo, 180 atrás),
                "giro": grados sumados al azimut (órbita; + = la cámara va hacia su derecha),
                "elevacion": None | grados sobre la horizontal (86 cenital, 35 picado, -25 contrapicado),
                "alza": grados sumados a la elevación (grúa), "holandes": grados de giro del horizonte (0 = nivelado),
                "fov": None | campo de visión vertical en grados (lente: cambia la distancia para conservar el plano),
                "zoom": multiplicador de tan(fov/2) sin mover la cámara (zoom óptico: <1 acerca),
                "paneo": grados de giro de la mirada (+ izquierda), "inclina": grados de la mirada (+ arriba),
                "lateral": desplazamiento de la cámara y la mirada hacia su derecha, en anchos de cuadro}

Movimientos: encuadre (sólo encuadra), fijo, acercarse, alejarse, zoom, orbita, paneo, inclinacion, grua, travelling,
seguimiento, dolly_zoom. Los nombres de plano: gran_general, general, conjunto, americano, medio, primer_plano,
primerisimo, detalle.

Pedido principal: `separar(texto)` saca las frases que son claramente de cámara («la cámara…», «toma desde arriba»,
«primer plano de…») antes del parser de la escena, y `adjuntar` pone la pista en las escenas 3D del plan.
"""
from __future__ import annotations

import hashlib
import math
import re
import unicodedata
import zlib
from functools import lru_cache

VERSION = 1

PLANOS = {"gran_general": 9.0, "general": 4.2, "conjunto": 1.9, "americano": 1.15, "medio": 0.78,
          "primer_plano": 0.42, "primerisimo": 0.27, "detalle": 0.16}
ORDEN_PLANOS = list(PLANOS)
NOMBRE_PLANO = {"gran_general": "gran plano general", "general": "plano general", "conjunto": "plano de cuerpo entero",
                "americano": "plano americano", "medio": "plano medio", "primer_plano": "primer plano",
                "primerisimo": "primerísimo primer plano", "detalle": "plano detalle"}
PLANO_DE_PARTE = {"cara": "primer_plano", "manos": "detalle", "pies": "detalle", "ruedas": "primerisimo", "alas": "medio"}
SUMABLES = {"orbita", "grua", "acercarse", "alejarse", "paneo", "inclinacion", "zoom", "seguimiento", "travelling"}
EJE_DE = {"orbita": "h", "paneo": "h", "travelling": "h", "inclinacion": "v", "grua": "v", "zoom": "z", "dolly_zoom": "z"}
MOVIMIENTOS = ("encuadre", "fijo", "acercarse", "alejarse", "zoom", "orbita", "paneo", "inclinacion", "grua", "travelling",
               "seguimiento", "dolly_zoom")
# Respaldo por vecinos (paraphrase-multilingual vía vectores.py), calibrado a mano el 21-11-2026 con 20 frases raras:
# el modelo junta opuestos («se acerca» / «se aleja»: 0,79) y confunde «se va para atrás» con «sigue desde atrás» (0,93),
# así que solo se usa con semejanza ≥ 0,90 y 0,08 de ventaja sobre la mejor frase de OTRO tipo de movimiento, y solo
# cuando ninguna regla entendió nada de la frase. El resumen dice «entendido como …».
UMBRAL_VECINOS = 0.90
MARGEN_VECINOS = 0.08


# ── Normalización que conserva las posiciones (los tramos se recortan del texto original) ──
def _norm(texto: str) -> str:
    out = []
    for ch in texto:
        if ch in "°º":
            out.append("g")
            continue
        d = unicodedata.normalize("NFD", ch)[0].lower() if ch.strip() else " "
        out.append(d if d.isalnum() else " ")
    for i in range(1, len(texto) - 1):
        if texto[i] in ".," and texto[i - 1].isdigit() and texto[i + 1].isdigit():
            out[i] = "."
    return "".join(out)


def _p(s: str) -> str:
    """Patrón con espacios flexibles y límites de palabra."""
    return r"\b(?:" + s.replace(" ", r"\s+") + r")\b"


NUM_PAL = {"un": 1, "una": 1, "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8,
           "nueve": 9, "diez": 10, "once": 11, "doce": 12, "quince": 15, "veinte": 20, "treinta": 30, "cuarenta": 40,
           "cuarenta y cinco": 45, "sesenta": 60, "noventa": 90, "ciento ochenta": 180, "trescientos sesenta": 360,
           "medio": 0.5}
NUM = r"(\d+(?:\.\d+)?|" + "|".join(sorted((k.replace(" ", r"\s+") for k in NUM_PAL), key=len, reverse=True)) + r")(\s+y\s+medio)?"
SEG = r"\s*(?:s|seg|segs|segundos?)\b"


def _num(txt: str, medio: str | None = None) -> float:
    t = re.sub(r"\s+", " ", txt.strip())
    v = float(t) if re.fullmatch(r"\d+(?:\.\d+)?", t) else float(NUM_PAL.get(t, 0))
    return v + (0.5 if medio else 0)


# ── Vocabulario ──────────────────────────────────────────────────────────────
# Cada entrada: (patrón sobre el texto normalizado, valor). El orden importa: lo largo antes que lo corto.
VOC_PLANO = [
    ("primerisimo primer plano|primerisimo plano|primerisimo|muy de cerca|muy cerca|bien de cerca|bien cerca|super cerca|pegada a", "primerisimo"),
    ("gran plano general|plano muy abierto|muy lejos|desde muy lejos|muy de lejos|bien lejos|bien de lejos|vista panoramica|plano panoramico", "gran_general"),
    ("plano de detalle|plano detalle|en detalle|detalle|macro", "detalle"),
    ("plano de conjunto|plano conjunto|plano entero|cuerpo entero|de cuerpo completo|cuerpo completo|de pies a cabeza|plano completo", "conjunto"),
    ("plano americano|de las rodillas para arriba|desde las rodillas", "americano"),
    ("plano medio|de la cintura para arriba|desde la cintura|medio cuerpo|plano de cintura", "medio"),
    ("primer plano|primeros planos|plano corto|plano cerrado|de cerca|close up|closeup|cerca", "primer_plano"),
    ("plano general|plano abierto|plano amplio|toma general|toma amplia|toma abierta|vista general|vista amplia|de lejos|desde lejos|lejos"
     "|a la distancia|desde la distancia|a lo lejos|plano largo|plano de establecimiento|panoramica", "general"),
]
VOC_ELEV = [
    ("contrapicado|contra picado|desde abajo|de abajo hacia arriba|desde el suelo hacia arriba|mirando hacia arriba", -25),
    ("a ras de suelo|a ras del suelo|a ras del piso|a ras de piso|a ras del agua|al nivel del suelo|desde el suelo|pegada al suelo"
     "|a nivel del piso|a nivel del suelo|altura del suelo|muy baja|camara baja", -6),
    ("cenital|desde arriba|desde muy arriba|vista superior|desde lo alto|de arriba|desde el techo|vista de arriba|toma de arriba"
     "|plano cenital|toma cenital", 86),
    ("vista aerea|toma aerea|plano aereo|a vista de pajaro|vista de dron|vista de drone|como un dron|como un pajaro|como un ave"
     "|desde las alturas|desde la altura|desde el cielo|sobrevuela|sobrevolando|vuela sobre|volando sobre|vuela por encima|desde el aire|vuela|volando", 55),
    ("picado|en picada|ligeramente desde arriba|un poco desde arriba|desde un poco mas arriba|mirando hacia abajo|de arriba hacia abajo"
     "|desde lo alto un poco", 35),
    ("a la altura de los ojos|a la altura de sus ojos|altura de los ojos|nivel de los ojos|a la altura de la cara|a su altura", 2),
]
VOC_LADO = [  # azimut respecto del frente del objetivo
    ("desde atras|por detras|de espaldas|vista trasera|toma trasera|trasera|desde detras|por atras|a sus espaldas|detras de el"
     "|detras de ella|detras", 180),
    ("de tres cuartos|tres cuartos|en diagonal|diagonal|en angulo", -45),
    ("por la izquierda|desde la izquierda|por su izquierda|desde su izquierda|lado izquierdo|costado izquierdo|perfil izquierdo", 90),
    ("por la derecha|desde la derecha|por su derecha|desde su derecha|lado derecho|costado derecho|perfil derecho", -90),
    ("de lado|de perfil|lateral|lateralmente|de costado|desde un lado|por un lado|por el costado|desde el costado|vista lateral", -90),
    ("de frente|frontal|frontalmente|por delante|desde el frente|desde adelante|de cara|mirando a la camara|mirando a camara|al frente", 0),
]
VOC_HOLANDES = ("plano holandes|angulo holandes|holandes|holandesa|camara inclinada|ladeada|ladeado|torcida|torcido|horizonte inclinado"
                "|camara chueca|chueca|chueco|de costado torcida")
VOC_LENTE = [
    ("ojo de pez", 100.0), ("gran angular|granangular|super angular", 75.0), ("angular", 60.0),
    ("teleobjetivo|lente larga|lente largo|tele", 16.0), ("lente normal", 27.0),
]
VOC_MANO = ("camara en mano|en mano|al hombro|temblorosa|tembloroso|temblando|tiembla|temblor|movida|inestable|nerviosa|estilo documental"
            "|como en un barco|como en un bote|se tambalea|tambalea|tambaleante|se mece|meciendose|bambolea|como si fuera un celular en la mano|como si fuera un celular"
            "|celular en la mano|como con un celular|como un celular|como celular"
            "|documental|handheld|trepidante|con vibracion|vibrando|vibra|sacudida")
VOC_LENTA = "lentamente|muy lento|muy lenta|lento|lenta|despacio|despacito|pausadamente|pausada|pausado|poco a poco|suavemente|con calma|sin prisa"
VOC_RAPIDA = ("rapidamente|rapido|rapida|muy rapido|de golpe|veloz|velozmente|bruscamente|brusca|brusco|repentinamente|repentina|repentino"
              "|subitamente|en un instante|de pronto|rapidito")
VOC_LINEAL = "a velocidad constante|constante|uniforme|lineal|parejo|pareja|mecanica|mecanico"
VOC_SUAVE = "suave|suavidad|fluida|fluido"

MOV = [  # (patrón, tipo, sentido por defecto)
    ("efecto vertigo|efecto de vertigo|vertigo|dolly zoom|zoom de vertigo|efecto hitchcock|travelling compensado|zoom compensado"
     "|efecto tiburon", "dolly_zoom", None),
    ("zoom out|abre el zoom|aleja el zoom|zoom hacia atras|quita el zoom|abriendo el zoom", "zoom", "afuera"),
    ("zoom in|hace un zoom|hace zoom|haz zoom|hacer zoom|con zoom|zoom hacia|zoom a|zoom al|zoom sobre|zoom en|acerca el zoom"
     "|cierra el zoom|cerrando el zoom|zoom|se agranda|agranda la imagen|amplia la imagen|amplia", "zoom", "adentro"),
    ("tilt up|tilt arriba", "inclinacion", "arriba"), ("tilt down|tilt abajo", "inclinacion", "abajo"),
    ("inclina hacia arriba|se inclina hacia arriba|inclinandose hacia arriba|mira hacia arriba|levanta la mirada|levanta la vista"
     "|sube la mirada|sube la vista|apunta hacia arriba|alza la vista|alza la mirada", "inclinacion", "arriba"),
    ("inclina hacia abajo|se inclina hacia abajo|inclinandose hacia abajo|baja la mirada|baja la vista|apunta hacia abajo"
     "|mira hacia el suelo", "inclinacion", "abajo"),
    ("paneo|panea|paneando|panear|panoramica hacia|panoramica a|barrido|barre|barriendo|gira sobre su eje|gira sobre si misma"
     "|girando sobre su eje|gira la vista|recorre con la mirada|recorre el lugar|recorre el paisaje|recorre la escena", "paneo", None),
    ("travelling lateral|travelling|traveling|travelin|se desliza|deslizandose|se desplaza|desplazandose|se mueve de lado"
     "|se mueve lateralmente|se mueve de izquierda a derecha|se mueve de derecha a izquierda|dolly lateral", "travelling", None),
    ("gira alrededor|girando alrededor|da vueltas alrededor|da una vuelta alrededor|vueltas alrededor|vuelta alrededor"
     "|dale la vuelta|dar la vuelta|da la vuelta|dale una vuelta|alrededor|rodea|rodeando|rodear|orbita|orbitando|orbitar|orbital|en circulo|circular|da una vuelta completa|da una vuelta"
     "|da media vuelta|vuelta completa|media vuelta|en 360|360 grados|gira|girando|girar|giro", "orbita", None),
    ("se acerca|acercandose|acercarse|acercate|acercarte|acercala|acercalo|se arrima|arrimandose|arrima|se pega|se va acercando|va acercandose|acercando|acerca|se aproxima|aproximandose|aproxima|avanza hacia"
     "|avanzando hacia|avanza|avanzando|entra hacia|se mete|dolly in|empuja hacia|va hacia|cada vez mas cerca|se cierra|cerrandose"
     "|cierra el plano|termina cerca|acaba cerca", "acercarse", None),
    ("se aleja|alejandose|alejarse|alejate|alejarte|se va alejando|alejando|aleja|se retira|retrocede|retrocediendo|se abre|abriendose|abre el plano"
     "|dolly out|cada vez mas lejos|termina lejos|acaba lejos|revela|revelando|se echa para atras|se va para atras|se va hacia atras"
     "|va para atras|va hacia atras|hacia atras|marcha atras", "alejarse", None),
    ("se eleva|elevandose|asciende|ascendiendo|toma de grua|movimiento de grua|grua|se levanta|va subiendo|subiendo|sube|subir"
     "|va hacia arriba|cada vez mas alto", "grua", "arriba"),
    ("desciende|descendiendo|va bajando|bajando|baja|bajar|va hacia abajo", "grua", "abajo"),
    ("lo sigue|la sigue|los sigue|las sigue|siguiendolo|siguiendola|siguiendolos|siguiendo|sigue|seguir|persigue|persiguiendolo"
     "|persiguiendola|persiguiendo|acompana|acompanandolo|acompanandola|acompanando|va detras|seguimiento|persecucion", "seguimiento", None),
    ("sin mover la camara|sin moverse|sin movimiento|que no se mueva|no se mueve|no muevas la camara|no mover la camara"
     "|camara fija|toma fija|plano fijo|fija|fijo|quieta|quieto|estatica|estatico|inmovil|tripode|en tripode", "fijo", None),
]
# Negaciones: «sin/no + verbo» anulan ese movimiento.
NEG_RAIZ = {
    "acercarse": "acercar\\w*|acerca\\w*|aproxim\\w*", "alejarse": "alej\\w*", "orbita": "gir\\w*|rode\\w*|orbit\\w*|dar vueltas",
    "zoom": "zoom|hacer zoom|hagas zoom", "grua": "sub\\w*|baj\\w*|elev\\w*", "seguimiento": "segui\\w*|sig\\w*|persegu\\w*",
    "paneo": "pane\\w*", "travelling": "travel\\w*|desliz\\w*", "mano": "tembl\\w*|tiembl\\w*|vibr\\w*|sacud\\w*",
    "corte": "cortes?|cortar|corta", "mover": "mover(?:la|se)?(?: la camara)?|mueva|muevas|mueve|moverse|movimiento",
}
NEG = r"\b(?:sin|no|nunca|que no)\s+(?:se\s+|la\s+|lo\s+|le\s+|hagas?\s+|haga\s+|hacer\s+|debe\s+|tiene que\s+)?"
SENTIDO = [
    ("en sentido horario|sentido horario|horario|de izquierda a derecha|a la derecha|hacia la derecha|hacia su derecha|a su derecha"
     "|derecha", "der"),
    ("en sentido antihorario|antihorario|sentido contrario|de derecha a izquierda|a la izquierda|hacia la izquierda|hacia su izquierda"
     "|a su izquierda|izquierda", "izq"),
    ("hacia arriba|para arriba|arriba", "arriba"), ("hacia abajo|para abajo|abajo", "abajo"),
    ("hacia adentro|hacia dentro", "adentro"), ("hacia afuera|hacia fuera", "afuera"),
]
VUELTAS = [("una vuelta completa|vuelta completa|toda la vuelta|una vuelta entera|360", 360.0), ("tres cuartos de vuelta", 270.0),
           ("media vuelta", 180.0), ("un cuarto de vuelta|cuarto de vuelta", 90.0)]
CORTE = "corte a|corte al|corta a|corta al|cortamos a|corte|corta|salta a|salta al|cambia a|cambia al|cambia de plano|pasa directamente a|de golpe a"
CONTINUO = "sin cortes|sin cortar|sin corte|en una sola toma|plano secuencia|toma continua|de corrido|sin detenerse"
MOSTRAR = r"\b(?:para mostrar|para ver|para revelar|para descubrir|y muestra|y mostrar|mostrando|hasta mostrar|hasta ver|revelando|descubriendo|y deja ver|dejando ver|y ver)\b"
EMPIEZA = r"\b(?:empieza|empezando|comienza|comenzando|arranca|arrancando|parte|inicia|iniciando|abre|abriendo|desde)\b"
TERMINA = r"\b(?:hasta|termina|terminando|acaba|acabando|llega a|llegando a|queda en|quedando en|a un|en un)\b"

PARTES = [
    ("cara|rostro|carita|cabeza|ojos|su mirada|expresion|sonrisa|gesto|boca|cara de", "cara"),
    ("manos|mano|dedos|lo que tiene en las manos", "manos"), ("pies|patas|pezunas|zapatos|pasos", "pies"),
    ("ruedas|llantas|rueda|llanta", "ruedas"), ("alas|plumas", "alas"), ("cuerpo", "cuerpo"),
]
LUGAR = ("paisaje|lugar|entorno|alrededores|montanas|montana|cerros|cerro|valle|ciudad|mar|playa|bosque|selva|desierto|campo|calle"
         "|carretera|parque|plaza|rio|lago|estadio|aula|oficina|sala|escenario|cuarto|habitacion|panorama|edificios|pueblo|nevado"
         "|nevados|andes|olas|arena|todo el lugar|la escena completa|todo")
HORIZONTE = "horizonte|cielo|puesta de sol|atardecer|el sol|sol|nubes|estrellas|luna|amanecer"
OBJETOS = ("botella|producto|pizarra|mesa|laptop|computadora|taza|libro|pantalla|celular|telefono|caja|regalo|planta|escritorio"
           "|puerta|ventana|cuadro|pelota|maleta|mochila|paquete|vaso|plato")
ROLES = ("profesora|profesor|estudiante|alumna|alumno|presentadora|presentador|vendedora|vendedor|cliente|doctora|doctor|amiga|amigo"
         "|mama|papa|abuela|abuelo|chica|chico|hombre|mujer|senora|senor|joven|nina|nino|protagonista|personaje")

STOP = set("""
a al el la los las lo le les un una unos unas uno de del en con por para y e o u que se su sus mi tu muy mas menos es esta este
estos estas eso ese esa ahi alli aqui camara camaras toma tomas plano video escena momento empieza empezando comienza comenzando
arranca arrancando parte inicia iniciando termina terminando acaba acabando luego despues primero entonces finalmente final
ultimo por ultimo hace hacer haz pasa va vaya queda quede quedando muestra mostrar mostrando ver revelar descubrir mientras tanto
como bien un poco algo todo toda poco mucho bastante ligeramente leve ligera sutil hacia desde hasta sobre tras ante bajo entre
segundo segundos s seg vez veces tiempo durante resto sigue siguiente ella ellos ellas el donde cuando quien cual nos me te
asi tambien ya aun casi solo sola da dar dando hasta alli imagen vista lente encuadre vea ver grabar graba filma filmar rodar rueda video mismo misma nuevo nueva otra otro despacio inicio principio comienzo al mitad tercio cuarto
lado frente encima debajo grados g porque pero sin no nunca llega llegando acercamiento movimiento mueve moviendo hacia
""".split())


def _pat(s: str) -> re.Pattern:
    return re.compile(_p(s))


@lru_cache(maxsize=1)
def _actores() -> list[tuple[re.Pattern, str]]:
    """Sustantivos del léxico de escenas (carro → auto, cóndor → condor). Solo se lee: el léxico es de escenas/."""
    try:
        from backlot.local.escenas.gramatica import LEX_ACTOR
    except Exception:  # sin el léxico de escenas, solo los roles
        return []
    salida = []
    for aid, entradas in LEX_ACTOR.items():
        formas = []
        for f, nombre, _ in entradas:
            if f.startswith("re:") or nombre is None:
                continue
            formas += [x.strip() for x in f.split("|") if x.strip()]
        formas = sorted(set(formas), key=len, reverse=True)
        formas += EXTRA_ACTORES.get(aid, [])
        if formas:
            salida.append((_pat("|".join(sorted(set(formas), key=len, reverse=True))), aid))
    return salida


EXTRA_ACTORES = {"llama": ["llama", "llamas"]}  # en el léxico de escenas «llama» exige contexto (verbo «se llama»)


class _Clausula:
    """Una frase de cámara con su máscara de palabras ya usadas."""

    def __init__(self, original: str):
        self.o = original
        self.n = _norm(original)
        self.usado = bytearray(len(self.n))

    def libre(self, a: int, b: int) -> bool:
        return not any(self.usado[a:b])

    def buscar(self, patron: str | re.Pattern, consumir: bool = True):
        rx = patron if isinstance(patron, re.Pattern) else re.compile(patron)
        for m in rx.finditer(self.n):
            if m.end() > m.start() and self.libre(m.start(), m.end()):
                if consumir:
                    self.usado[m.start():m.end()] = b"\x01" * (m.end() - m.start())
                return m
        return None

    def todas(self, patron: str | re.Pattern, consumir: bool = True):
        res = []
        while True:
            m = self.buscar(patron, consumir)
            if not m:
                return res
            res.append(m)
            if not consumir:
                return res

    def sobrantes(self) -> list[tuple[int, int, str]]:
        out = []
        for m in re.finditer(r"[a-z0-9.]+", self.n):
            if not any(self.usado[m.start():m.end()]):
                out.append((m.start(), m.end(), m.group()))
        return out


def _palabra(c: "_Clausula", m: re.Match) -> str:
    """La palabra tal como la escribió la persona (con tildes), sin artículo ni posesivo."""
    t = " ".join(c.o[m.start():m.end()].lower().split())
    return re.sub(r"^(?:el|la|los|las|al|del|su|sus|de)\s+", "", t)


def _encuadre() -> dict:
    return {"plano": None, "dist": 1.0, "azimut": None, "giro": 0.0, "elevacion": None, "alza": 0.0, "holandes": 0.0,
            "fov": None, "zoom": 1.0, "paneo": 0.0, "inclina": 0.0, "lateral": 0.0}


def _t(f: float = 0.0, s: float = 0.0) -> dict:
    return {"f": round(f, 4), "s": round(s, 3)}


def _leer(texto: str) -> dict:
    """Lee una frase: qué movimiento, qué encuadre, a qué mira, cuándo. Devuelve lo encontrado y lo que sobra."""
    c = _Clausula(texto)
    r: dict = {"frase": texto.strip(" ,"), "mov": None, "sentido": None, "grados": None, "planos": [], "elev": None, "lado": None,
               "holandes": None, "fov": None, "mano": None, "velocidad": None, "curva": None, "objetivos": [], "mostrar": None,
               "corte": False, "continuo": False, "negados": set(), "inicio": None, "fin": None, "dur": None, "orden": None,
               "cantidad": None, "algo": False}

    # Orden de la secuencia
    m = c.buscar(_p("al final|finalmente|por ultimo|para terminar|para cerrar|al terminar|al acabar"))
    if m:
        r["orden"] = "final"
    m = c.buscar(_p("primero|al principio|al inicio|al comienzo|para empezar|de entrada"))
    if m:
        r["orden"] = r["orden"] or "primero"

    # Tiempos
    if (m := c.buscar(r"\ben los ultimos " + NUM + SEG)):
        r["inicio"] = _t(1, -_num(m.group(1), m.group(2)))
    if (m := c.buscar(r"\b(?:a los|al cabo de|despues de|luego de|pasados|tras|a partir de los) " + NUM + SEG)):
        r["inicio"] = _t(0, _num(m.group(1), m.group(2)))
    if (m := c.buscar(r"\b(?:en el|desde el|a partir del|al) segundo " + NUM + r"\b")):
        r["inicio"] = _t(0, _num(m.group(1), m.group(2)))
    if (m := c.buscar(r"\b(?:de|del segundo|desde el segundo|entre el segundo|entre los) " + NUM + r"(?:" + SEG + r")? (?:a|al|y el|y los|hasta el|hasta los) "
                      + NUM + SEG)):
        r["inicio"], r["fin"] = _t(0, _num(m.group(1), m.group(2))), _t(0, _num(m.group(3), m.group(4)))
    if (m := c.buscar(r"\bhasta (?:el segundo |los )" + NUM + r"(?:" + SEG + r")?")):
        r["fin"] = _t(0, _num(m.group(1), m.group(2)))
    if (m := c.buscar(r"\b(?:durante|en|por|a lo largo de|en unos|en solo|en apenas|en menos de|unos) " + NUM + SEG)):
        r["dur"] = _t(0, _num(m.group(1), m.group(2)))
    if c.buscar(_p("durante toda la escena|durante todo el video|todo el tiempo|toda la toma|durante toda la toma|todo el video|toda la escena")):
        r["inicio"], r["fin"] = _t(0), _t(1)
    if c.buscar(_p("la primera mitad|en la primera mitad|durante la primera mitad")):
        r["inicio"], r["fin"] = _t(0), _t(0.5)
    if c.buscar(_p("la segunda mitad|en la segunda mitad|durante la segunda mitad")):
        r["inicio"], r["fin"] = _t(0.5), _t(1)
    if c.buscar(_p("durante la mitad|la mitad del tiempo|media escena|la mitad de la escena|durante media escena|la mitad del video")):
        r["dur"] = _t(0.5)
    if c.buscar(_p("a la mitad|a mitad|desde la mitad|a medio camino|a media escena|a mitad de la escena|en la mitad")):
        r["inicio"] = _t(0.5)
    if c.buscar(_p("el ultimo tercio|en el ultimo tercio|durante el ultimo tercio")):
        r["inicio"], r["fin"] = _t(2 / 3), _t(1)
    if c.buscar(_p("el primer tercio|en el primer tercio|durante el primer tercio")):
        r["inicio"], r["fin"] = _t(0), _t(1 / 3)
    if c.buscar(_p("el ultimo cuarto|en el ultimo cuarto")):
        r["inicio"], r["fin"] = _t(0.75), _t(1)
    c.todas(_p("luego|despues|a continuacion|enseguida|seguidamente|entonces|y luego|y despues|mas tarde"))

    # Negaciones y continuidad
    if c.buscar(_p(CONTINUO)):
        r["continuo"] = True
    for tipo, raiz in NEG_RAIZ.items():
        if tipo == "corte" and r["continuo"]:
            continue
        if (m := c.buscar(NEG + r"(?:" + raiz + r")\b")):
            r["negados"].add(tipo)
            if tipo == "corte":
                r["continuo"] = True
    if c.buscar(_p("estable|estabilizada|estabilizado|firme|sin sacudidas|sin vibracion")):
        r["negados"].add("mano")

    # Corte
    if c.buscar(_p(CORTE)):
        r["corte"] = True

    # Grados y vueltas
    for pat, g in VUELTAS:
        if c.buscar(_p(pat)):
            r["grados"] = g
            break
    if r["grados"] is None and (m := c.buscar(r"\b" + NUM + r"\s*(?:g\b|grados?\b)")):
        r["grados"] = _num(m.group(1), m.group(2))

    # Lente (antes que «angular»/«tele» se confundan con otras cosas)
    if (m := c.buscar(r"\b(?:lente de |objetivo de |con un |con una |a )?(\d+(?:\.\d+)?)\s*(?:mm|milimetros)\b")):
        f = max(8.0, min(600.0, float(m.group(1))))
        r["fov"] = round(math.degrees(2 * math.atan(24.0 / (2 * f))), 2)
    elif (m := c.buscar(r"\b(?:campo de vision|campo visual|fov) (?:de )?(\d+(?:\.\d+)?)")):
        r["fov"] = max(8.0, min(110.0, float(m.group(1))))
    else:
        for pat, fov in VOC_LENTE:
            if c.buscar(_p(pat)):
                r["fov"] = fov
                break

    # Cámara en mano
    if (m := c.buscar(_p(VOC_MANO))):
        cerca = c.n[max(0, m.start() - 22): m.end() + 22]
        r["mano"] = 0.9 if re.search(_p("muy|mucho|bastante|fuerte|fuertemente|demasiado"), cerca) else (
            0.3 if re.search(_p("un poco|ligera|ligeramente|leve|levemente|poco|sutil|apenas"), cerca) else 0.6)
        c.todas(_p(VOC_MANO))
    if "mano" in r["negados"]:
        r["mano"] = 0.0

    # «…a un cóndor que vuela sobre las montañas»: lo que hace el actor no es de la cámara
    for m in re.finditer(r"\bque\s+(?!se\b|no\b|la camara\b)[a-z]+[^,.;]*", c.n):
        antes = c.n[max(0, m.start() - 40):m.start()]
        if any(rx.search(antes) for rx, _ in _actores()) or re.search(_p(ROLES), antes):
            c.usado[m.start():m.end()] = b"\x01" * (m.end() - m.start())
            break

    # Holandés
    if c.buscar(_p(VOC_HOLANDES)):
        r["holandes"] = 14.0

    # Movimiento: el primero que aparece manda; otro distinto y compatible («gira alrededor mientras sube») se suma.
    if c.buscar(_p("hasta el suelo|hasta el piso|hasta abajo|hasta lo mas alto|bien alto|muy alto|hasta arriba")):
        r["cantidad"] = "mucho"
    hallados = []
    for k, (pat, tipo, sentido) in enumerate(MOV):
        m = c.buscar(_p(pat), consumir=False)
        if m:
            hallados.append((m.start(), -(m.end() - m.start()), k, tipo, sentido, pat))
    hallados.sort()
    principal, otros = None, []
    for pos, _, _, tipo, sentido, pat in hallados:
        if not c.buscar(_p(pat)):
            continue  # lo tapó un patrón más largo
        c.todas(_p(pat))
        if tipo in r["negados"] or (tipo == "fijo" and principal):
            continue
        if principal is None:
            principal = (pos, tipo, sentido)
        elif tipo == principal[1] or any(tipo == o[1] for o in otros):
            continue
        elif principal[1] == "seguimiento" and tipo in SUMABLES:
            otros.append(principal)  # «lo sigue mientras sube»: se ve la grúa y la cámara sigue
            principal = (pos, tipo, sentido)
        elif principal[1] in ("acercarse", "alejarse") and tipo == "dolly_zoom":
            principal = (pos, tipo, "afuera" if principal[1] == "alejarse" else "adentro")
        elif principal[1] == "dolly_zoom" and tipo in ("acercarse", "alejarse"):
            principal = (principal[0], "dolly_zoom", "afuera" if tipo == "alejarse" else "adentro")
        elif principal[1] in SUMABLES and tipo in SUMABLES and not ({principal[1], tipo} <= {"acercarse", "alejarse", "zoom"}):
            otros.append((pos, tipo, sentido))
    if principal:
        r["mov"], r["sentido"], r["pos_mov"] = principal[1], principal[2], principal[0]
        r["seguir_tambien"] = any(o[1] == "seguimiento" for o in otros)
        r["otros"] = [(t, sd) for _, t, sd in otros if t != "seguimiento"]
    else:
        r["otros"] = []
    if "mover" in r["negados"]:
        r["mov"], r["otros"] = "fijo", []
        if r["mano"] is None:
            r["mano"] = 0.0
    elif not r["mov"] and r["negados"] - {"mano", "corte"}:
        r["mov"] = "encuadre"

    # Sentido explícito por eje (a la derecha / hacia arriba / hacia adentro), solo si algún movimiento lo usa
    tipos = {r["mov"]} | {t for t, _ in r["otros"]}
    usa = {"h": bool(tipos & {"orbita", "paneo", "travelling"}), "v": bool(tipos & {"inclinacion", "grua"}),
           "z": bool(tipos & {"zoom", "dolly_zoom"})}
    eje = {"der": "h", "izq": "h", "arriba": "v", "abajo": "v", "adentro": "z", "afuera": "z"}
    r["sentidos"] = {}
    for pat, sd in SENTIDO:
        if usa[eje[sd]] and eje[sd] not in r["sentidos"] and c.buscar(_p(pat)):
            r["sentidos"][eje[sd]] = sd

    # Cantidad
    if r["cantidad"]:
        pass
    elif (m := c.buscar(_p("muchisimo|mucho|bastante|totalmente|del todo|al maximo"))):
        r["cantidad"] = "mucho"
    elif (m := c.buscar(_p("un poquito|un poco|ligeramente|levemente|apenas|algo"))):
        r["cantidad"] = "poco"

    # Velocidad y curva
    if c.buscar(_p(VOC_RAPIDA)):
        r["velocidad"], r["curva"] = "rapida", "brusca"
    if c.buscar(_p(VOC_LENTA)):
        r["velocidad"], r["curva"] = "lenta", "suave"
    if c.buscar(_p(VOC_LINEAL)):
        r["curva"] = "lineal"
    if c.buscar(_p(VOC_SUAVE)):
        r["curva"] = r["curva"] or "suave"

    # Ángulos
    for pat, g in VOC_ELEV:
        if (m := c.buscar(_p(pat))):
            r["elev"] = g
            if pat.startswith("vista aerea") and not r["planos"]:
                r["planos"].append((m.start(), "general"))
            break
    for pat, g in VOC_LADO:
        if (m := c.buscar(_p(pat))):
            r["lado"] = g
            break

    # Planos (con su posición: antes o después del verbo de movimiento)
    for pat, plano in VOC_PLANO:
        for m in c.todas(_p(pat)):
            r["planos"].append((m.start(), plano))
    r["planos"].sort()

    # A qué mira: lo que viene tras «para mostrar…» es el objetivo final
    mm = c.buscar(MOSTRAR)
    corte_mostrar = mm.start() if mm else None
    objetivos = []
    for pat, parte in PARTES:
        for m in c.todas(_p(r"(?:su |sus |la |las |el |los )?(?:" + pat + ")")):
            objetivos.append((m.start(), {"tipo": "parte", "id": None, "parte": parte, "palabra": _palabra(c, m)}))
    for m in c.todas(_p(r"(?:el |la |los |las |al |del )?(?:" + HORIZONTE + ")")):
        objetivos.append((m.start(), {"tipo": "horizonte", "id": None, "parte": None, "palabra": _palabra(c, m)}))
    for rx, aid in _actores():
        for m in c.todas(rx):
            objetivos.append((m.start(), {"tipo": "actor", "id": aid, "parte": None, "palabra": _palabra(c, m)}))
    for m in c.todas(_p(ROLES)):
        objetivos.append((m.start(), {"tipo": "actor", "id": None, "parte": None, "palabra": _palabra(c, m)}))
    for m in c.todas(_p(OBJETOS)):
        objetivos.append((m.start(), {"tipo": "objeto", "id": None, "parte": None, "palabra": _palabra(c, m)}))
    for m in c.todas(_p(r"(?:el |la |los |las |al |del )?(?:" + LUGAR + ")")):
        objetivos.append((m.start(), {"tipo": "lugar", "id": None, "parte": None, "palabra": _palabra(c, m)}))
    objetivos.sort(key=lambda x: x[0])
    # «la cara del niño»: la parte va con el actor que la sigue
    fusion = []
    for pos, o in objetivos:
        if fusion and fusion[-1][1]["tipo"] == "parte" and o["tipo"] == "actor" and pos - fusion[-1][0] < 22 and not fusion[-1][1]["id"]:
            fusion[-1][1].update(id=o["id"], actor=o["palabra"])
            continue
        fusion.append((pos, o))
    if corte_mostrar is not None:
        antes = [o for p, o in fusion if p < corte_mostrar]
        despues = [o for p, o in fusion if p >= corte_mostrar]
        r["objetivos"] = antes[:1]
        r["mostrar"] = despues[0] if despues else {"tipo": "lugar", "id": None, "parte": None, "palabra": "lugar"}
    else:
        r["objetivos"] = [o for _, o in fusion]
    r["empieza"] = [m.start() for m in re.finditer(EMPIEZA, c.n)]
    r["termina"] = [m.start() for m in re.finditer(TERMINA, c.n)]
    c.todas(EMPIEZA)
    c.todas(TERMINA)

    r["algo"] = bool(r["mov"] or r["planos"] or r["elev"] is not None or r["lado"] is not None or r["holandes"] or r["fov"]
                     or r["mano"] is not None or r["objetivos"] or r["mostrar"] or r["corte"] or r["inicio"] or r["dur"]
                     or r["velocidad"] or r["curva"] or r["negados"] or r["continuo"])
    # Lo que sobra: palabras con contenido que no son del vocabulario
    raros = [(a, b, w) for a, b, w in c.sobrantes() if w not in STOP and not w.replace(".", "").isdigit() and len(w) > 1]
    r["sobra"] = texto[raros[0][0]:raros[-1][1]].strip(" ,.;") if raros else ""
    return r


# ── Frases del vocabulario para el respaldo por vecinos (solo si ninguna regla entendió la frase) ──
VOCABULARIO = [
    "la cámara se acerca", "la cámara se aleja", "la cámara se va hacia atrás", "la imagen se agranda", "la cámara gira alrededor", "la cámara sube", "la cámara baja",
    "vista desde arriba", "toma desde abajo", "primer plano", "plano general", "plano detalle", "cámara en mano",
    "cámara fija", "la cámara sigue desde atrás", "paneo a la derecha", "paneo a la izquierda", "travelling lateral",
    "efecto vértigo", "zoom", "de frente", "de perfil", "plano holandés", "inclina hacia arriba", "inclina hacia abajo",
]


def _vecino(frase: str) -> str | None:
    """La frase del vocabulario más parecida, si el modelo denso está y la semejanza es clara. Si no, None."""
    try:
        from backlot.local import vectores
        q = vectores.vector(frase, "consulta")
        if q is None:
            return None
        docs = vectores.lote(VOCABULARIO, "documento")
        if docs is None:
            return None
    except Exception:
        return None
    sims = docs @ q
    orden = sorted(range(len(VOCABULARIO)), key=lambda i: -float(sims[i]))
    mejor = orden[0]
    tipo = (_leer(VOCABULARIO[mejor])["mov"] or "encuadre")
    rival = next((i for i in orden[1:] if (_leer(VOCABULARIO[i])["mov"] or "encuadre") != tipo), None)
    margen = float(sims[mejor]) - (float(sims[rival]) if rival is not None else 0.0)
    if float(sims[mejor]) >= UMBRAL_VECINOS and margen >= MARGEN_VECINOS:
        return VOCABULARIO[mejor]
    return None


# ── Partir en frases ─────────────────────────────────────────────────────────
_SEP_SECUENCIA = re.compile(r"(?:,\s*|\s+)(?:y\s+)?(?=(?:luego|despues|después|a continuaci[oó]n|enseguida|seguidamente|finalmente|"
                            r"al final|por [uú]ltimo|para terminar|para cerrar|m[aá]s tarde|y entonces|corte a|corta a|"
                            r"y a los \d|a los \d+\s*(?:s|seg|segundos)\s+(?:corte|corta|salta|cambia))\b)", re.I)


_SOLO_ORDEN = re.compile(r"^(?:y\s+)?(?:luego|despues|después|a continuaci[oó]n|enseguida|seguidamente|finalmente|al final|por [uú]ltimo"
                        r"|para terminar|para cerrar|m[aá]s tarde|entonces|y entonces)$", re.I)


def _frases(texto: str) -> list[str]:
    partes, arrastre = [], ""
    for oracion in re.split(r"[.;!?\n:]+(?!\d)", texto or ""):
        oracion = oracion.strip(" ,")
        if not oracion:
            continue
        for p in _SEP_SECUENCIA.split(oracion):
            p = p.strip(" ,")
            if not p:
                continue
            if _SOLO_ORDEN.match(p):  # «luego» suelto: va con lo que sigue
                arrastre = (arrastre + " " + p).strip()
                continue
            partes.append((arrastre + " " + p).strip() if arrastre else p)
            arrastre = ""
    return partes


# ── Armar la pista ───────────────────────────────────────────────────────────
def _paso_plano(plano: str | None, pasos: int) -> str | None:
    if plano is None:
        return None
    i = max(0, min(len(ORDEN_PLANOS) - 1, ORDEN_PLANOS.index(plano) + pasos))
    return ORDEN_PLANOS[i]


def _aplicar(tipo: str, sentido: str | None, g: float | None, r: dict, de: dict, a: dict, meta_parte: str | None,
             despues: list, objetivo_fin: dict | None) -> tuple[str | None, float | None]:
    """Suma al encuadre final (a) lo que hace un movimiento. Devuelve (sentido, grados) que quedaron."""
    mucho, poco = r["cantidad"] == "mucho", r["cantidad"] == "poco"
    if tipo == "acercarse":
        if despues:
            a["plano"] = despues[-1]
        elif meta_parte and meta_parte != de["plano"]:
            a["plano"] = meta_parte
        elif de["plano"]:
            a["plano"] = _paso_plano(de["plano"], 3 if mucho else 1 if poco else 2)
        else:
            a["dist"] = de["dist"] * (0.35 if mucho else 0.8 if poco else 0.55)
        if a["plano"] and de["plano"] and ORDEN_PLANOS.index(a["plano"]) <= ORDEN_PLANOS.index(de["plano"]):
            a["plano"] = _paso_plano(de["plano"], 2)
        if a["plano"] != de["plano"]:
            a["dist"] = 1.0
        return None, None
    if tipo == "alejarse":
        if despues:
            a["plano"] = despues[-1]
        elif de["plano"]:
            a["plano"] = _paso_plano(de["plano"], -(3 if mucho else 1 if poco else 2))
        else:
            a["dist"] = de["dist"] * (3.0 if mucho else 1.35 if poco else 1.9)
        if a["plano"] and de["plano"] and ORDEN_PLANOS.index(a["plano"]) >= ORDEN_PLANOS.index(de["plano"]):
            a["plano"] = _paso_plano(de["plano"], -2)
        if a["plano"] != de["plano"]:
            a["dist"] = 1.0
        return None, None
    if tipo == "zoom":
        if sentido == "afuera":
            a["zoom"] = de["zoom"] * (2.6 if mucho else 1.35 if poco else 1.8)
            return "afuera", None
        if despues or (meta_parte and meta_parte != de["plano"]):
            a["plano"] = despues[-1] if despues else meta_parte  # el conductor convierte el cambio de plano en zoom
        else:
            a["zoom"] = de["zoom"] * (0.3 if mucho else 0.75 if poco else 0.5)
        return "adentro", None
    if tipo == "orbita":
        sentido = sentido if sentido in ("izq", "der") else "der"
        if g is None:
            g = 360.0 if mucho else 45.0 if poco else (90.0 if r["velocidad"] == "lenta" else 180.0 if r["velocidad"] == "rapida" else 120.0)
        a["giro"] = de["giro"] + (g if sentido == "der" else -g)
        return sentido, g
    if tipo == "paneo":
        sentido = sentido if sentido in ("izq", "der") else "der"
        g = g if g is not None else (70.0 if mucho else 15.0 if poco else 40.0)
        a["paneo"] = de["paneo"] + (g if sentido == "izq" else -g)
        return sentido, g
    if tipo == "inclinacion":
        sentido = sentido if sentido in ("arriba", "abajo") else "arriba"
        g = g if g is not None else (45.0 if mucho else 10.0 if poco else 25.0)
        a["inclina"] = de["inclina"] + (g if sentido == "arriba" else -g)
        return sentido, g
    if tipo == "grua":
        sentido = sentido if sentido in ("arriba", "abajo") else "arriba"
        revela = bool(objetivo_fin and objetivo_fin.get("tipo") in ("lugar", "horizonte") and sentido == "arriba" and not despues)
        # Grúa de revelación («sube para mostrar las montañas»): sube menos y se abre más, para que la mirada quede
        # cerca del horizonte con el sujeto abajo del cuadro; muy empinada, sólo se vería el suelo bajo el sujeto.
        g = g if g is not None else (60.0 if mucho else 15.0 if poco else 20.0 if revela else 35.0)
        a["alza"] = de["alza"] + (g if sentido == "arriba" else -g)
        if revela:
            a["dist"] = de["dist"] * 2.2
        return sentido, g
    if tipo == "travelling":
        sentido = sentido if sentido in ("izq", "der") else "der"
        k = 0.45 if mucho else 0.12 if poco else 0.25
        de["lateral"] = -k if sentido == "der" else k
        a["lateral"] = -de["lateral"]
        return sentido, None
    if tipo == "dolly_zoom":
        f0, f1 = (24.0, 62.0)
        if sentido == "afuera":
            f0, f1 = f1, f0
        de["fov"], a["fov"] = f0, f1
        if de["plano"] is None:
            de["plano"] = meta_parte or "medio"
        a["plano"], a["dist"] = de["plano"], de["dist"]
        return sentido or "adentro", None
    return None, None


def _segmento(r: dict, previo: dict | None, sin_cortes: bool = False) -> dict:
    """Un segmento a partir de lo leído y del segmento anterior (para continuar el movimiento sin saltos)."""
    corte = (r["corte"] and not sin_cortes) or previo is None
    mov = r["mov"] or "encuadre"
    de = _encuadre() if previo is None else dict(previo["a"])
    if previo is not None:
        de["lateral"] = previo["a"]["lateral"]

    # Planos: antes del verbo = inicio; después del verbo = final si es un movimiento de distancia o si va tras «hasta»
    pos_mov = r.get("pos_mov", 10 ** 6)
    antes = [p for pos, p in r["planos"] if pos < pos_mov]
    despues = [p for pos, p in r["planos"] if pos >= pos_mov]
    if mov not in ("acercarse", "alejarse", "zoom"):
        hasta = [p for pos, p in r["planos"] if pos >= pos_mov and any(0 <= pos - t <= 14 for t in r["termina"])]
        if not antes and despues and not hasta:
            antes = despues[:1]
        despues = hasta
    pedido = {}
    if antes:
        pedido.update(plano=antes[0], dist=1.0)
    if r["elev"] is not None:
        pedido.update(elevacion=float(r["elev"]), alza=0.0)
    if r["lado"] is not None:
        pedido.update(azimut=float(r["lado"]), giro=0.0)
    if r["holandes"] is not None:
        pedido["holandes"] = r["holandes"]
    if r["fov"] is not None and mov != "dolly_zoom":
        pedido["fov"] = r["fov"]
    if mov == "seguimiento" and de["azimut"] is None and "azimut" not in pedido:
        pedido.update(azimut=165.0, giro=0.0)
        if de["elevacion"] is None and "elevacion" not in pedido:
            pedido["elevacion"] = 16.0
    # Un encuadre distinto del anterior sin movimiento que lo lleve es un corte («después, primer plano de la cara»);
    # con «sin cortes», la cámara va hasta él en este segmento.
    cambia = previo is not None and any(previo["a"].get(k) != v for k, v in pedido.items())
    hacia = {}
    if cambia and not corte:
        if sin_cortes or r["continuo"]:
            hacia = pedido
            pedido = {}
            if mov == "encuadre":
                pa, pn = previo["a"].get("plano"), hacia.get("plano")
                if pa and pn and pa != pn:
                    mov = "acercarse" if ORDEN_PLANOS.index(pn) > ORDEN_PLANOS.index(pa) else "alejarse"
                    despues, antes = [pn], []
        else:
            corte = True
    if corte:
        de = _encuadre()
        if previo is not None:  # un corte conserva el estilo (lente, holandés) salvo que se pida otro
            de["fov"], de["holandes"] = previo["a"]["fov"], previo["a"]["holandes"]
    de.update(pedido)
    if r.get("seguir_tambien"):
        seguir = True
    else:
        seguir = mov == "seguimiento" or (bool(previo and previo["seguir"]) and not corte and mov != "fijo")

    # Objetivo
    fin_prev = (previo["objetivo_fin"] or previo["objetivo"]) if previo else None
    obj = r["objetivos"][0] if r["objetivos"] else None
    objetivo = obj or (fin_prev if fin_prev else {"tipo": "protagonista", "id": None, "parte": None, "palabra": ""})
    objetivo_fin = r["mostrar"]
    if obj and not corte and fin_prev and fin_prev != obj and objetivo_fin is None:
        objetivo, objetivo_fin = fin_prev, obj  # sin corte, la mirada va del objetivo anterior al nuevo
    if len(r["objetivos"]) > 1 and objetivo_fin is None and mov in ("paneo", "orbita", "grua", "travelling", "acercarse", "alejarse"):
        objetivo_fin = r["objetivos"][1]
    # El plano por defecto de una parte del cuerpo (la cara → primer plano)
    meta_parte = None
    for o in (objetivo_fin, obj):
        if o and o.get("tipo") == "parte" and o.get("parte") in PLANO_DE_PARTE:
            meta_parte = PLANO_DE_PARTE[o["parte"]]
            break

    # «a su cara», «las manos» sin ángulo dicho: de tres cuartos por delante (no por la espalda que daba la cámara de la escena).
    # Tras un corte se empieza ahí; sin corte, la cámara va rodeando hasta ahí durante el movimiento.
    hacia_frente = None
    parte_meta = next((o["parte"] for o in (objetivo_fin, obj) if o and o.get("tipo") == "parte"), None)
    if parte_meta in ("cara", "manos") and r["lado"] is None and "azimut" not in hacia and mov != "seguimiento":
        if corte or previo is None:
            if de["azimut"] is None:
                de["azimut"], de["giro"] = -35.0, 0.0
        elif de["azimut"] is None and not de["giro"]:
            hacia_frente = -35.0
    a = dict(de)
    a.update(hacia)
    if hacia_frente is not None:
        a["azimut"] = hacia_frente
    if mov in ("encuadre", "fijo", "seguimiento", "orbita", "paneo", "inclinacion", "grua", "travelling"):
        if despues:
            a["plano"], a["dist"] = despues[-1], 1.0
        if de["plano"] is None and not antes and meta_parte and obj and obj.get("tipo") == "parte" and not hacia:
            if corte or mov != "encuadre" or previo is None:
                de["plano"] = a["plano"] = meta_parte
            else:
                a["plano"] = meta_parte
    # Los grados dichos van al primer movimiento que gira; el sentido, al eje de cada uno.
    sentidos = dict(r.get("sentidos") or {})
    def sentido_de(tipo: str, defecto: str | None) -> str | None:
        return sentidos.get(EJE_DE.get(tipo, ""), defecto)
    g = r["grados"]
    sentido, grados = _aplicar(mov, sentido_de(mov, r["sentido"]), g if mov in ("orbita", "paneo", "inclinacion", "grua") else None,
                               r, de, a, meta_parte, despues, objetivo_fin)
    usados = grados is not None
    tambien = []
    for tipo, sd in r.get("otros") or []:
        gi = g if (not usados and tipo in ("orbita", "paneo", "inclinacion", "grua")) else None
        usados = usados or gi is not None
        s2, g2 = _aplicar(tipo, sentido_de(tipo, sd), gi, r, de, a, meta_parte, [], objetivo_fin)
        tambien.append({"tipo": tipo, "sentido": s2, "grados": g2})

    curva = r["curva"] or ("suave" if mov != "travelling" else "lineal")
    velocidad = r["velocidad"] or "normal"
    return {"inicio": None, "fin": None, "entrada": "corte" if corte else "continua", "objetivo": objetivo,
            "objetivo_fin": objetivo_fin if objetivo_fin != objetivo else None, "de": de, "a": a,
            "movimiento": {"tipo": mov, "sentido": sentido, "grados": grados, "tambien": tambien},
            "mano": r["mano"] if r["mano"] is not None else (previo["mano"] if previo else 0.0),
            "curva": curva, "velocidad": velocidad, "seguir": seguir, "frase": r["frase"], "fuente": "reglas",
            "interpretado_como": None, "_r": r}


def _solo_estilo(r: dict) -> bool:
    """Una frase que solo da estilo («cámara en mano», «con gran angular», «sin cortes», «sin mover la cámara»)
    vale para toda la pista: no abre un segmento propio."""
    return r["algo"] and r["mov"] in (None, "fijo", "encuadre") and not r["planos"] and r["elev"] is None and r["lado"] is None \
        and not r["objetivos"] and not r["mostrar"] and not r["corte"] and r["inicio"] is None and r["dur"] is None \
        and r["fin"] is None and r["orden"] is None


def _tiempos(segs: list[dict], lecturas: list[dict]) -> None:
    """Pone inicio y fin a cada segmento: lo dicho («a los 3 segundos», «en 4 s», «la segunda mitad») y,
    lo que no, repartido en partes iguales entre lo conocido. Los instantes son pares (f, s) y se interpolan lineal."""
    n = len(segs)
    b: list[dict | None] = [None] * (n + 1)
    b[0] = _t(0)
    for k, r in enumerate(lecturas):
        if r["inicio"] is not None:
            b[k] = r["inicio"]
        if r["fin"] is not None:
            b[k + 1] = r["fin"]
    for k, r in enumerate(lecturas):
        if r["dur"] is not None:
            if b[k] is not None and b[k + 1] is None:
                b[k + 1] = _t(b[k]["f"] + r["dur"]["f"], b[k]["s"] + r["dur"]["s"])
            elif b[k] is None and b[k + 1] is not None:
                b[k] = _t(b[k + 1]["f"] - r["dur"]["f"], b[k + 1]["s"] - r["dur"]["s"])
    # «al final se aleja» sin tiempo: empieza en el último tercio si es la única frase con orden
    if n == 1 and lecturas[0]["orden"] == "final" and lecturas[0]["inicio"] is None:
        b[0] = _t(2 / 3)
    if b[n] is None:
        b[n] = _t(1)
    if b[0] is None:
        b[0] = _t(0)
    k = 0
    while k <= n:
        if b[k] is None:
            j = k
            while b[j] is None:
                j += 1
            a0, a1 = b[k - 1], b[j]
            for i in range(k, j):
                u = (i - (k - 1)) / (j - (k - 1))
                b[i] = _t(a0["f"] + (a1["f"] - a0["f"]) * u, a0["s"] + (a1["s"] - a0["s"]) * u)
            k = j
        k += 1
    for k, s in enumerate(segs):
        s["inicio"], s["fin"] = b[k], b[k + 1]


def interpretar(texto: str, alcance: str = "escena") -> dict:
    """Texto de cámara en español → pista. Mismo texto, misma pista."""
    texto = (texto or "").strip()
    lecturas, no_entendido, globales = [], [], []
    for frase in _frases(texto):
        r = _leer(frase)
        if not r["algo"]:
            parecida = _vecino(frase)
            if parecida:
                r = _leer(parecida)
                r["frase"], r["interpretado_como"] = frase.strip(" ,"), parecida
                r["sobra"] = ""
            else:
                no_entendido.append(frase.strip(" ,"))
                continue
        if r["sobra"]:
            no_entendido.append(r["sobra"])
        if _solo_estilo(r):
            globales.append(r)
            continue
        lecturas.append(r)
    # Si solo hubo estilo («cámara en mano»), es un segmento sin movimiento propio.
    if not lecturas and globales:
        lecturas, globales = globales[:1], globales[1:]
    # «al final…» va al final aunque se haya escrito antes; «primero…» al principio
    lecturas.sort(key=lambda r: {"primero": 0, "final": 2}.get(r["orden"], 1))
    # Un primer movimiento que empieza tarde («corte a primer plano a los 3 segundos»): antes va la cámara de la escena.
    if lecturas and lecturas[0]["inicio"] is not None and (lecturas[0]["inicio"]["f"] > 0 or lecturas[0]["inicio"]["s"] > 0):
        base = _leer("")
        base["frase"] = ""
        lecturas.insert(0, base)
    sin_cortes = any(r["continuo"] for r in lecturas + globales)
    segs: list[dict] = []
    for r in lecturas:
        segs.append(_segmento(r, segs[-1] if segs else None, sin_cortes))
    if segs and not segs[0]["frase"]:
        segs[0]["entrada"] = "corte"
    for g in globales:
        for s in segs:
            if g["mano"] is not None:
                s["mano"] = g["mano"]
            if g["fov"] is not None and s["movimiento"]["tipo"] != "dolly_zoom":
                s["de"]["fov"] = s["a"]["fov"] = g["fov"]
            if g["holandes"]:
                s["de"]["holandes"] = s["a"]["holandes"] = g["holandes"]
            if g["curva"] and not s["_r"]["curva"]:
                s["curva"] = g["curva"]
            if g["velocidad"] and not s["_r"]["velocidad"]:
                s["velocidad"] = g["velocidad"]
            if g["continuo"] and s is not segs[0]:
                s["entrada"] = "continua"
            if g["mov"] == "fijo" and s["movimiento"]["tipo"] == "encuadre":
                s["movimiento"]["tipo"] = "fijo"
                s["seguir"] = False
    if segs:
        _tiempos(segs, lecturas)
    for s in segs:
        s["interpretado_como"] = s["_r"].get("interpretado_como")
        if s["interpretado_como"]:
            s["fuente"] = "vecinos"
        del s["_r"]
    clave = re.sub(r"\s+", " ", _norm(texto)).strip()
    pista = {"version": VERSION, "id": hashlib.sha1(f"{alcance}|{clave}".encode()).hexdigest()[:12], "texto": texto,
             "alcance": alcance if alcance in ("escena", "video") else "escena", "semilla": zlib.crc32(clave.encode()) % 100000,
             "segmentos": segs, "no_entendido": list(dict.fromkeys(no_entendido))}
    pista["resumen"] = resumen(pista)
    return pista


# ── En español llano ─────────────────────────────────────────────────────────
def _num_es(x: float) -> str:
    return (f"{x:.1f}".rstrip("0").rstrip(".")).replace(".", ",")


def _cuando(t: dict) -> str:
    f, s = t["f"], t["s"]
    if f == 0:
        return f"{_num_es(s)} s"
    if s == 0:
        return {0.5: "la mitad", 1.0: "el final", 0.3333: "un tercio", 0.6667: "dos tercios", 0.25: "un cuarto",
                0.75: "tres cuartos"}.get(f, f"el {round(f * 100)} %")
    if f == 1 and s < 0:
        return f"{_num_es(-s)} s antes del final"
    return f"{round(f * 100)} % + {_num_es(s)} s"


FEMENINOS = {"ciudad", "calle", "nieve", "luz", "mano", "noche", "tarde", "puesta de sol", "laptop", "computadora"}
MASCULINOS_A = {"dia", "mapa", "planeta", "sofa", "cometa"}


def _con_articulo(p: str) -> str:
    if p.endswith("s") and p not in ("andes",):
        return ("las " if p.endswith("as") else "los ") + p
    if p == "andes":
        return "los Andes"
    return ("la " if (p.endswith("a") and p not in MASCULINOS_A) or p in FEMENINOS else "el ") + p


def _nombre_objetivo(o: dict | None) -> str:
    if not o or o["tipo"] == "protagonista":
        return "el protagonista"
    if o["tipo"] == "parte":
        base = {"cara": "la cara", "manos": "las manos", "pies": "los pies", "ruedas": "las ruedas", "alas": "las alas", "cuerpo": "el cuerpo"}[o["parte"]]
        return base + (" de " + _con_articulo(o["actor"]) if o.get("actor") else "")
    p = o["palabra"] or ""
    if o["tipo"] == "horizonte" and p in ("horizonte", ""):
        return "el horizonte"
    if o["tipo"] == "lugar" and p in ("lugar", "todo", "vista", ""):
        return "el lugar"
    return _con_articulo(p)


def _a(nombre: str) -> str:
    return "al " + nombre[3:] if nombre.startswith("el ") else "a " + nombre


def _de(nombre: str) -> str:
    return "del " + nombre[3:] if nombre.startswith("el ") else "de " + nombre


def _frase_segmento(s: dict, previo: dict | None = None) -> str:
    m, de, a = s["movimiento"], s["de"], s["a"]
    tipo = m["tipo"]
    obj, fin = s["objetivo"], s["objetivo_fin"]
    vel = {"lenta": " despacio", "rapida": " rápido"}.get(s["velocidad"], "")
    lado = {"der": "a la derecha", "izq": "a la izquierda", "arriba": "hacia arriba", "abajo": "hacia abajo"}.get(m["sentido"] or "", "")
    meta = fin or obj
    if tipo == "acercarse":
        txt = f"se acerca{vel} {_a(_nombre_objetivo(meta))}"
        if de["plano"] and a["plano"]:
            txt += f" (de {NOMBRE_PLANO[de['plano']]} a {NOMBRE_PLANO[a['plano']]})"
        elif a["plano"]:
            txt += f" hasta un {NOMBRE_PLANO[a['plano']]}"
    elif tipo == "alejarse":
        txt = f"se aleja{vel} {_de(_nombre_objetivo(obj))}" + (f" hasta un {NOMBRE_PLANO[a['plano']]}" if a["plano"] and a["plano"] != de["plano"] else "")
    elif tipo == "zoom":
        txt = ("abre el zoom" if m["sentido"] == "afuera" else "hace zoom") + vel + f" sobre {_nombre_objetivo(meta)}, sin mover la cámara"
    elif tipo == "orbita":
        centro = obj if obj and obj["tipo"] != "parte" else None
        txt = f"gira{vel} {_num_es(m['grados'])}° {lado} alrededor {_de(_nombre_objetivo(centro))}"
    elif tipo == "paneo":
        txt = f"panea{vel} {_num_es(m['grados'])}° {lado}"
    elif tipo == "inclinacion":
        txt = f"inclina la mirada{vel} {_num_es(m['grados'])}° {lado}"
    elif tipo == "grua":
        txt = f"{'sube' if m['sentido'] == 'arriba' else 'baja'}{vel} como una grúa"
    elif tipo == "travelling":
        txt = f"se desliza{vel} de lado {lado} (travelling)"
    elif tipo == "seguimiento":
        txt = f"sigue {_a(_nombre_objetivo(obj))}"
    elif tipo == "dolly_zoom":
        txt = "efecto vértigo: " + ("se acerca mientras abre el lente" if m["sentido"] != "afuera" else "se aleja mientras cierra el lente") + \
              f", {_nombre_objetivo(obj)} queda del mismo tamaño y el fondo cambia"
    elif tipo == "fijo":
        txt = "cámara fija, sin moverse"
        if obj and obj["tipo"] != "protagonista":
            txt += f", mirando a {_nombre_objetivo(obj)}"
    else:
        nombre = _nombre_objetivo(obj)
        txt = "encuadra " + (_a(nombre) if not obj or obj["tipo"] in ("actor", "protagonista") else nombre)
    detalles = []
    sigue = previo is not None and s["entrada"] == "continua"
    pa = previo["a"] if sigue else {}
    if de["plano"] and tipo not in ("acercarse", "alejarse") and pa.get("plano") != de["plano"]:
        detalles.append(NOMBRE_PLANO[de["plano"]])
    if de["elevacion"] is not None and pa.get("elevacion") != de["elevacion"]:
        detalles.append({86: "desde arriba", 55: "vista aérea", 35: "en picado", -25: "en contrapicado", -6: "a ras del suelo",
                         2: "a la altura de los ojos", 16: ""}.get(int(de["elevacion"]), ""))
    if de["azimut"] is not None and tipo != "seguimiento" and pa.get("azimut") != de["azimut"]:
        detalles.append({0: "de frente", -45: "de tres cuartos", -90: "de lado", 90: "por la izquierda", 180: "desde atrás"}.get(int(de["azimut"]), ""))
    elif tipo == "seguimiento":
        detalles.append("desde atrás" if de["azimut"] == 180 else {0: "de frente", -90: "de lado", 90: "por la izquierda"}.get(int(de["azimut"] or 165), "desde atrás"))
    if de["holandes"] and pa.get("holandes") != de["holandes"]:
        detalles.append("con el horizonte inclinado")
    if de["fov"] and tipo != "dolly_zoom" and pa.get("fov") != de["fov"]:
        detalles.append("con gran angular" if de["fov"] >= 60 else "con teleobjetivo" if de["fov"] <= 20 else f"con lente de {round(24 / (2 * math.tan(math.radians(de['fov']) / 2)))} mm")
    if s["mano"] and not (sigue and previo["mano"] == s["mano"]):
        detalles.append("cámara en mano" + (" muy temblorosa" if s["mano"] >= 0.8 else " con un leve temblor" if s["mano"] <= 0.35 else ""))
    if fin and tipo not in ("acercarse", "zoom") and fin != obj:
        detalles.append(f"hasta mostrar {_nombre_objetivo(fin)}")
    for t in m.get("tambien") or []:
        detalles.append({"grua": "mientras " + ("sube" if t["sentido"] == "arriba" else "baja"),
                         "orbita": f"mientras gira {_num_es(t['grados'] or 0)}° " + ("a la derecha" if t["sentido"] == "der" else "a la izquierda"),
                         "acercarse": "mientras se acerca", "alejarse": "mientras se aleja", "zoom": "mientras hace zoom",
                         "paneo": "mientras panea", "inclinacion": "mientras inclina la mirada", "travelling": "mientras se desliza de lado"}.get(t["tipo"], ""))
    if s["seguir"] and tipo != "seguimiento" and not (previo and previo["seguir"] and sigue):
        detalles.append("siguiéndolo")
    detalles = [d for d in detalles if d]
    if detalles:
        txt += ", " + ", ".join(detalles)
    if s["fuente"] == "vecinos":
        txt += f" (entendido como «{s['interpretado_como']}»)"
    return txt


def resumen(pista: dict) -> str:
    """«Se acerca despacio a la cara en 4 s; luego gira 90° a la derecha alrededor del protagonista.»"""
    segs = pista["segmentos"]
    partes = []
    dicho = None  # el último instante ya nombrado (para no repetir «a los 4 s» tras «en 4 s»)
    for k, s in enumerate(segs):
        i, f = s["inicio"], s["fin"]
        if not s["frase"] and k == 0:
            partes.append(f"hasta {'los ' if f['f'] == 0 else ''}{_cuando(f)}, la cámara de la escena")
            dicho = f
            continue
        txt = _frase_segmento(s, segs[k - 1] if k else None)
        cero, final = (i["f"], i["s"]) == (0, 0), (f["f"], f["s"]) == (1, 0)
        if cero and f["f"] == 0:
            txt += f" en {_cuando(f)}"
        elif cero and (f["f"], f["s"]) == (0.5, 0):
            txt += " durante la primera mitad"
        elif (cero and final) or (i == dicho and final):
            pass
        elif i["f"] == 0 and final:
            txt = f"a los {_cuando(i)}, " + txt
        elif i["f"] == 0 and f["f"] == 0:
            txt = f"de los {_num_es(i['s'])} a los {_num_es(f['s'])} s, " + txt
        elif (i["f"], i["s"]) == (0.5, 0) and final and len(segs) <= 2 and k == 0:
            txt = "desde la mitad, " + txt
        elif len(segs) == 1 and not cero:
            txt = f"desde {_cuando(i)}, " + txt
        dicho = f
        if k:
            txt = ("corte: " if s["entrada"] == "corte" else "luego ") + txt
        partes.append(txt)
    if not partes:
        return "No se entendió ninguna indicación de cámara." if pista["no_entendido"] else ""
    texto = "; ".join(partes)
    return texto[:1].upper() + texto[1:] + "."


# ── Pedido principal: separar las frases de cámara ───────────────────────────
_MARCA = re.compile(_p("camara|la camara|toma|la toma|el plano|plano|encuadre|el encuadre|zoom|paneo|travelling|traveling"
                       "|picado|contrapicado|cenital|vista aerea|toma aerea|a vista de pajaro|efecto vertigo|vertigo|dolly"
                       "|primer plano|plano detalle|plano general|plano medio|gran angular|teleobjetivo|cámara en mano"))
_INICIO_CAMARA = re.compile(r"^(?:\s*(?:y|e|con|luego|despues|entonces|mientras|al final|finalmente|primero|en|de|desde|la|el|una|un|que)\s+)*"
                            r"(?:camara|toma|plano|encuadre|zoom|paneo|travelling|traveling|primer plano|plano detalle|efecto vertigo"
                            r"|vertigo|dolly|vista aerea|toma aerea|contrapicado|picado|cenital|gran angular|teleobjetivo|corte a)\b")
_JUNTA = re.compile(r"(?:,\s*|\s+y\s+|\s+mientras\s+)(?=(?:la |el |una |un |con |en )?(?:c[aá]mara|toma|plano|encuadre|zoom)\b)", re.I)


def _es_de_camara(frase: str) -> bool:
    n = re.sub(r"\s+", " ", _norm(frase)).strip()
    return bool(_INICIO_CAMARA.match(n))


def separar(texto: str) -> tuple[str, str]:
    """(texto para la escena, texto de cámara). Solo se separan las frases que empiezan claramente por la cámara
    («la cámara…», «toma desde arriba», «primer plano de…», «efecto vértigo») y las que las continúan («luego sube…»).
    Si lo que queda no describe nada, la escena se lee del texto completo."""
    texto = texto or ""
    escena, camara = [], []
    oraciones = [o for o in re.split(r"(?<=[.;!?\n])\s*", texto) if o.strip()]
    previa_camara = False
    for o in oraciones:
        trozos = _JUNTA.split(o)
        quedan, saca = [], []
        for k, t in enumerate(trozos):
            limpio = t.strip(" ,.;")
            if not limpio:
                continue
            if _es_de_camara(limpio) or (saca and k > 0):
                saca.append(limpio)
            elif previa_camara and k == 0 and re.match(r"^\s*(?:luego|despues|después|y luego|al final|finalmente|entonces)\b", limpio, re.I) \
                    and _leer(limpio)["algo"] and not _leer(limpio)["sobra"] and not any(x["tipo"] == "actor" for x in _leer(limpio)["objetivos"]):
                saca.append(limpio)
            else:
                quedan.append(limpio)
        if saca:
            camara.append(", ".join(saca))
        if quedan:
            escena.append(", ".join(quedan))
        previa_camara = bool(saca) and not quedan
    if not camara:
        return texto, ""
    resto = ". ".join(escena).strip()
    if resto and resto[-1] not in ".!?":
        resto += "."
    if len(re.findall(r"[a-záéíóúñ]+", resto, re.I)) < 2:
        resto = texto  # «la cámara sigue a un cóndor sobre las montañas»: la escena sale del texto completo
    return resto, ". ".join(camara) + "."


def del_pedido(texto: str) -> tuple[str, dict | None]:
    """El texto de la escena (sin la cámara) y la pista del pedido con alcance «video», o None si no habla de cámara."""
    resto, cam = separar(texto)
    if not cam:
        return texto, None
    return resto, interpretar(cam, "video")


TRES_CON_CAMARA = ("escena", "cine")


def adjuntar(escenas: list[dict], pista: dict | None) -> None:
    """Pone datos.camara_texto y datos.pista_camara en cada escena 3D (escena animada o cine)."""
    if not pista or not pista["segmentos"]:
        return
    for e in escenas:
        if e.get("tres") in TRES_CON_CAMARA and isinstance(e.get("datos"), dict):
            e["datos"]["camara_texto"] = pista["texto"]
            e["datos"]["pista_camara"] = pista


def aplicar(e: dict, texto: str, del_video: dict | None = None) -> None:
    """Cámara escrita en una escena del editor. Vacío = vuelve a la del pedido (o a la cámara de la escena)."""
    if e.get("tres") not in TRES_CON_CAMARA or not isinstance(e.get("datos"), dict):
        return
    texto = (texto or "").strip()[:400]
    d = e["datos"]
    if not texto:
        d.pop("camara_texto", None)
        d.pop("pista_camara", None)
        if del_video and del_video.get("segmentos"):
            d["camara_texto"], d["pista_camara"] = del_video["texto"], del_video
        return
    d["camara_texto"] = texto
    d["pista_camara"] = interpretar(texto, "escena")
