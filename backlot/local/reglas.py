"""Reglas locales que sacan del pedido lo que el video necesita, sin IA.

tema, lugar, personajes, lista de ítems, letra de canción, preguntas,
formato, duración, cantidad, voz, música, paleta, precio, contacto, y un aviso
si el texto pone algo en la franja del sábado bíblico (viernes desde la puesta
del sol hasta el sábado a la puesta del sol, hora de Lima).
"""

from __future__ import annotations

import hashlib
import re

from backlot.local.buscador import normalizar

NOMBRES_A = ["Valeria", "Camila", "Lucía", "Doña Rosa", "Sofía", "Inés", "Mariana", "Ximena"]
NOMBRES_B = ["Mateo", "Andrés", "Don Julio", "Diego", "Joaquín", "Bruno", "Rafael", "Tomás"]

_INTENCION = r"^(?:por favor\s+)?(?:hazme|haz|haga|crea|creame|crear|genera|generame|arma|armame|quiero|quisiera|necesito|dame|me haces|puedes hacer|podrias hacer)\b"
_RELLENO_INICIO = r"^(?:un|una|unos|unas|el|la|los|las|mi|mis|tu|tus|nuestro|nuestra)\s+"
_NUMEROS = {"un": 1, "uno": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8,
            "nueve": 9, "diez": 10, "doce": 12, "quince": 15, "veinte": 20}
_SUSTANTIVOS_N = "pasos|consejos|tips|ideas|errores|razones|lugares|preguntas|palabras|cosas|habitos|hábitos|herramientas|capitulos|capítulos|escenas|datos|rondas|curiosidades|platos|opciones|secretos|trucos|apps"

PALETA_POR_PALABRA = [
    (r"oscur|negro|noche|elegante", "noche"), (r"neon|gamer|futurist", "neon"), (r"pastel|suave|tierno", "pastel"),
    (r"dorad|lujo|premium|oro\b", "oro"), (r"verde|natural|ecolog", "selva"), (r"rosad|rosa\b|fucsia", "dulce"),
    (r"azul|marino|playa|mar\b", "mar"), (r"amarill|limon|fresco", "limon"), (r"tecnolog|digital|ciber", "tecno"),
    (r"sobrio|corporativ|minimal|serio", "sobrio"), (r"teatro|rojo|dramatic", "teatro"), (r"crema|papel|calido", "papel"),
]
MUSICA_POR_PALABRA = [
    (r"epic|poderos|intens", "epico"), (r"alegre|feliz|divertid|animad", "alegre"), (r"tranquil|relaj|calma|suave", "calma"),
    (r"romantic|amor", "romantico"), (r"misterio|suspenso|tenebros|oscur", "misterio"), (r"urbano|hip ?hop|trap|rap", "urbano"),
    (r"andin|folklor|peruan", "andino"), (r"infantil|ninos", "infantil"), (r"pop\b|pegajos", "pop"),
]


def semilla(texto: str, extra: str = "") -> int:
    return int(hashlib.sha1((texto + "|" + extra).encode()).hexdigest()[:8], 16)


def _entero(x: str) -> int | None:
    x = normalizar(x)
    if x.isdigit():
        return int(x)
    return _NUMEROS.get(x)


def _limpiar_item(t: str) -> str:
    t = re.sub(r"^\s*(?:[-•*·]|\d+[.)-])\s*", "", t).strip(" .;,")
    return t[:90]


def items_de(texto: str) -> list[str]:
    """Lista explícita: «…: a, b y c», viñetas o líneas numeradas."""
    lineas = [l for l in texto.splitlines() if l.strip()]
    vinetas = [l for l in lineas if re.match(r"^\s*(?:[-•*·]|\d+[.)-])\s+\S", l)]
    if len(vinetas) >= 2:
        return [_limpiar_item(l) for l in vinetas]
    m = re.search(r":\s*(.+)$", texto, re.S)
    if m:
        cuerpo = m.group(1).strip()
        if "?" in cuerpo and cuerpo.count("?") >= 2:
            return []
        partes = re.split(r"\s*(?:[;,\n]|\s+y\s+(?=[^,]*$))\s*", cuerpo)
        partes = [_limpiar_item(p) for p in partes if p.strip()]
        if len(partes) >= 2 and all(len(p) <= 90 for p in partes):
            return partes
    comillas = re.findall(r"[\"«“]([^\"»”]{2,60})[\"»”]", texto)
    if len(comillas) >= 2:
        return comillas
    return []


def letra_de(texto: str) -> list[list[str]] | None:
    """Si la persona pegó su propia letra (4+ líneas), se respeta tal cual."""
    lineas = [l.rstrip() for l in texto.splitlines()]
    utiles = [l for l in lineas if l.strip()]
    if len(utiles) < 4:
        return None
    estrofas, actual = [], []
    for l in lineas[1:] if not re.search(r"[.!?]$", lineas[0]) and len(lineas[0]) > 60 else lineas:
        if l.strip():
            actual.append(l.strip()[:80])
        elif actual:
            estrofas.append(actual)
            actual = []
    if actual:
        estrofas.append(actual)
    estrofas = [e for e in estrofas if len(e) >= 2]
    return estrofas or None


def preguntas_de(texto: str) -> list[tuple[str, list[str], int]]:
    """«¿Pregunta? a) x b) y* c) z» — la opción con * o (correcta) es la buena."""
    salida = []
    for bloque in re.findall(r"(¿?[^¿?\n]{6,140}\?)\s*([^¿]*)", texto):
        pregunta, resto = bloque
        ops = re.findall(r"(?:^|\s)[a-dA-D][).]\s*([^\n]+?)(?=\s+[a-dA-D][).]|\n|$)", resto)
        if len(ops) < 2:
            continue
        correcta = next((i for i, o in enumerate(ops) if "*" in o or "(correcta)" in o.lower()), 0)
        ops = [re.sub(r"\s*(\*|\(correcta\))\s*", "", o, flags=re.I).strip()[:60] for o in ops]
        salida.append((pregunta.strip().lstrip("¿").join(["¿", ""]) if not pregunta.strip().startswith("¿") else pregunta.strip(), ops[:4], correcta))
    return salida


GENERICAS = set("""video videos videito clip tutorial tutoriales receta recetas guia paso pasos cancion canciones letra lyric
novela telenovela historia historias cuento cuentos render renders 3d mimica mimicas charada charadas juego juegos top ranking
lista anuncio promo promocion oferta ofertas descuento invitacion frase frases poema quiz trivia preguntas pregunta como hacer
preparar usar cuidar instalar configurar aprender ensenar ensename explicar explica sobre estas estos siguientes palabras con
nuevo nueva corto corta bonito bonita animado animada mejores mejor sobre acerca tipo estilo formato hazme haz crea creame
genera generame arma armame quiero quisiera necesito dame por favor un una unos unas el la los las mi mis tu de del para en
que y e a al o""".split())
_DIAS = r"(?:lunes|martes|miercoles|miércoles|jueves|viernes|sabado|sábado|domingo)"
_HORA = r"\d{1,2}(?::\d{2})?\s*(?:am|pm|a\.\s?m\.|p\.\s?m\.|hrs?|horas)"


def _fecha(texto: str) -> str:
    m = re.search(r"\b(?:el\s+)?(" + _DIAS + r"(?:\s+\d{1,2}(?:\s+de\s+[a-záéíóú]+)?)?)(?:\s+(?:a\s+las\s+)?(" + _HORA + r"))?", texto, re.I)
    if m:
        return " ".join(x for x in m.groups() if x)
    m = re.search(r"\b(\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|setiembre|septiembre|octubre|noviembre|diciembre))(?:\s+(?:a\s+las\s+)?(" + _HORA + r"))?", texto, re.I)
    return " ".join(x for x in m.groups() if x) if m else ""


def _tema(texto: str, idea: dict) -> str:
    t = re.sub(r"https?://\S+|\S+@\S+|@\w+", " ", texto.split("\n")[0]).split(":")[0].strip()
    # En listas, «para cuidar a mi perro» es el tema entero: se conserva el verbo.
    if idea["id"] in ("top-consejos", "top-errores", "top-habitos", "top-razones", "top-herramientas"):
        m = re.search(r"\bpara\s+([a-záéíóúñ]+(?:ar|er|ir)\b[^,.;:]*)", t, re.I)
        if m:
            frase = re.split(r"\s+(?:en formato|vertical|horizontal|con voz|sin voz|para (?:tiktok|reels|youtube))\b", m.group(1), flags=re.I)[0]
            return " ".join(frase.split()[:7]).strip()
    m = re.search(r"[\"«“]([^\"»”]{2,60})[\"»”]", t)
    if m:
        return m.group(1).strip()
    m = re.search(r"\b(?:sobre|acerca de|titulad[oa]|llamad[oa]|con el tema)\s+(.+)", t, re.I)
    con_articulo = bool(m) and idea["familia"] in ("novela", "cuento", "cancion")
    if m:
        t = m.group(1)
    # Fuera precios, porcentajes, fechas, horas y cantidades: van a otros campos.
    t = re.sub(r"(?:\ba\s+)?(?:s/\.?|us\$|\$)\s*\d+(?:[.,]\d{1,2})?|\b\d+(?:[.,]\d{1,2})?\s*soles\b|\b\d{1,2}\s*%", " ", t, flags=re.I)
    t = re.sub(r"\b(?:el\s+)?" + _DIAS + r"\b.*$|\b(?:a\s+las\s+)?" + _HORA + r".*$|\b\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|setiembre|septiembre|octubre|noviembre|diciembre)\b.*$", " ", t, flags=re.I)
    t = re.split(r"\s*(?:,|\.|;|\bcon voz\b|\bsin voz\b|\bvoz de\b|\ben (?:formato|vertical|horizontal)\b|\bde \d+\s*(?:s|seg|segundos|min|minutos)\b"
                 r"|\ben \d+ (?:" + _SUSTANTIVOS_N + r")\b|\bpara (?:tiktok|reels|youtube|whatsapp|instagram)\b|\bestilo\b|\bcolor(?:es)?\b|\bcon m[uú]sica\b|\bm[uú]sica\b)", t, flags=re.I)[0]
    t = re.split(r"\s+(?:en|desde)\s+(?=[A-ZÁÉÍÓÚÑ])|\s+entre\s+(?=[A-ZÁÉÍÓÚÑ])", t)[0]
    # En los renders el nombre del objeto ES el tema («casa roja en el campo»): no se quita.
    propias = set() if idea["familia"] == "render" else set(normalizar(idea["nombre"]).split())
    palabras, guardar, empezo = t.split(), [], False
    for w in palabras:
        wn = normalizar(w)
        if not empezo and con_articulo and wn in {"un", "una", "el", "la", "los", "las"}:
            empezo = True
        if not empezo and (not wn or wn.isdigit() or wn in GENERICAS or wn in propias or wn in {"vertical", "horizontal", "tiktok", "reels", "shorts"}):
            continue
        empezo = True
        guardar.append(w)
    guardar = guardar[:8]
    # Que no termine colgando («…por la calle de»).
    colgantes = {"de", "del", "la", "el", "los", "las", "un", "una", "por", "en", "con", "y", "a", "al", "para", "que", "o"}
    while guardar and normalizar(guardar[-1]) in GENERICAS | {"vertical", "horizontal"} | colgantes:
        guardar.pop()
    return " ".join(guardar).strip(" .,;:")


def _ultima_palabra(texto: str) -> str:
    """Último sustantivo útil del pedido, para no quedar sin tema («render 3d de una casa» → «casa»)."""
    for w in reversed(re.findall(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}", texto.split(":")[0])):
        n = normalizar(w)
        if n not in GENERICAS and n not in {"vertical", "horizontal", "tiktok", "reels", "voz", "musica", "render", "video", "pasos"}:
            return w
    return ""


def _lugar(texto: str) -> str | None:
    m = re.search(r"\b(?:en|desde)\s+((?:el|la|los|las)\s+)?((?:[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)(?:\s+(?:de\s+)?[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)*)", texto)
    if m and m.group(2).lower() not in {"youtube", "tiktok", "instagram", "whatsapp", "excel", "python"}:
        return (m.group(1) or "") + m.group(2)
    m = re.search(r"\ben\s+(?:el|la)\s+(playa|selva|sierra|ciudad|campo|colegio|oficina|hacienda|pueblo|mercado|bosque|desierto|montaña)\b", texto, re.I)
    return ("la " if m and m.group(1).lower() in {"playa", "selva", "sierra", "ciudad", "oficina", "hacienda", "montaña"} else "el ") + m.group(1) if m else None


def _personajes(texto: str, sem: int) -> tuple[str, str]:
    m = re.search(r"\b(?:entre|de|con)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)\s+y\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)", texto)
    if m:
        return m.group(1), m.group(2)
    m = re.search(r"\b(?:llamad[oa]|protagonista|personaje)\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)", texto)
    a = m.group(1) if m else NOMBRES_A[sem % len(NOMBRES_A)]
    return a, NOMBRES_B[(sem // 7) % len(NOMBRES_B)]


# Lo que Backlot no arma (decisión del usuario, 20-11-2026): nada de terror ni platos de cerdo.
# Se cambia por algo equivalente y se avisa, en vez de rechazar el pedido.
_SIN_CERDO = [
    (r"\bpan(es)? con chicharr[oó]n(es)?\b", "pan con pollo"),
    (r"\bchicharr[oó]nes\b(?! de (?:pescado|pollo))", "chicharrones de pollo"),
    (r"\bchicharr[oó]n\b(?! de (?:pescado|pollo))", "chicharrón de pollo"),
    (r"\blech[oó]n(?: al horno)?\b", "pollo al horno"),
    (r"\bcarapulcra\b(?! (?:con|de) pollo)", "carapulcra con pollo"),
    (r"\badobo de (?:cerdo|chancho)\b", "adobo de pollo"),
    (r"\b(carne|costillas?|chuletas?|lomo) de (?:cerdo|chancho)\b", r"\1 de res"),
    (r"\b(?:cerdo|chancho) al (horno|cilindro|palo)\b", r"pollo al \1"),
    (r"\bbutifarras?\b", "pan con asado"),
    (r"\bjam[oó]n\b", "pollo"), (r"\b(?:tocino|panceta)\b", "queso"), (r"\bmorcillas?\b", "papa rellena"),
    (r"\bsalchichas?\b(?! de pollo)", "salchicha de pollo"), (r"\bchorizos?\b(?! de pollo)", "chorizo de pollo"),
]
_COMIDA = re.compile(r"receta|prepar|cocin|plato|comer|comida|guiso|asado|parrilla|frit|horno|men[uú]|carta|vend|oferta|sangucher|restaurante|pollada", re.I)
_SIN_TERROR = [(r"\bterror(?:[ií]fic[oa]s?)?\b", "misterio"), (r"\bparanormal(es)?\b", "misteriosa"), (r"\bfantasmas?\b", "misterio"),
               (r"\bde miedo\b", "de misterio"), (r"\bembrujad[oa]s?\b", "misteriosa")]


def limpiar(texto: str) -> tuple[str, list[str]]:
    """Cambia platos de cerdo por pollo o res, y el terror por misterio. Devuelve (texto, avisos)."""
    avisos, nuevo = [], texto
    for patron, cambio in _SIN_CERDO:
        nuevo = re.sub(patron, cambio, nuevo, flags=re.I)
    if _COMIDA.search(nuevo):
        nuevo = re.sub(r"\b(?:cerdo|chancho)\b", "pollo", nuevo, flags=re.I)
    if nuevo != texto:
        avisos.append("Sin cerdo: el plato se armó con pollo o res.")
    sin_terror = nuevo
    for patron, cambio in _SIN_TERROR:
        sin_terror = re.sub(patron, cambio, sin_terror, flags=re.I)
    if sin_terror != nuevo:
        avisos.append("Sin terror: se arma como misterio, sin sustos.")
    return sin_terror, avisos


def aviso_sabado(texto: str) -> list[str]:
    n = normalizar(texto)
    avisos = []
    hora = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(?:pm|p m|de la noche|de la tarde)\b", n)
    h = int(hora.group(1)) + 12 if hora and int(hora.group(1)) < 12 else (int(hora.group(1)) if hora else None)
    if re.search(r"\bsabado\b", n):
        if h is None or h < 19:
            avisos.append("El texto menciona el sábado: entre la puesta del sol del viernes y la del sábado no se programan clases, eventos ni lanzamientos. Pásalo al sábado después de las 6:30 p. m. o al domingo.")
    if re.search(r"\bviernes\b", n) and h is not None and h >= 18:
        avisos.append("El texto pone algo el viernes desde las 6 p. m.: cae en el sábado bíblico. Muévelo de lunes a jueves en la noche o al domingo.")
    return avisos


def extraer(texto: str, idea: dict) -> dict:
    texto, avisos_limpieza = limpiar(texto)
    n = normalizar(texto)
    sem = semilla(texto)
    p: dict = {"semilla": sem}

    if re.search(r"vertical|tiktok|\breels?\b|\bshorts?\b|historia de instagram|\bestados?\b|whatsapp|celular|9 16", n):
        p["formato"] = "vertical"
    elif re.search(r"horizontal|youtube|16 9|\bpantalla\b|proyector|presentacion|\bclase\b", n):
        p["formato"] = "horizontal"

    m = re.search(r"\b(\d{1,3})\s*(?:s|seg|segs|segundos)\b", n)
    if m:
        p["duracion"] = max(8, min(240, int(m.group(1))))
    m = re.search(r"\b(\d+(?:[.,]\d+)?|un|uno|dos|tres|medio)\s*(?:min|mins|minutos?)\b", n)
    if m and "duracion" not in p:
        v = m.group(1).replace(",", ".")
        p["duracion"] = int(min(240, max(10, (30 if v == "medio" else 60 * (float(v) if v[0].isdigit() else (_entero(v) or 1))))))

    m = re.search(r"\btop\s*(\d+)\b", n) or re.search(r"\b(\d+|" + "|".join(_NUMEROS) + r")\s+(?:" + normalizar(_SUSTANTIVOS_N).replace(" ", "|") + r")\b", n)
    if m:
        v = _entero(m.group(1))
        if v:
            p["n"] = max(1, min(10, v))

    if re.search(r"sin voz|sin narra|sin locu", n):
        p["voz"] = False
    elif re.search(r"con voz|narrad|narracion|locucion|voz en off|que hable|que lo cuente|\bnarra\b|\bvoz\b", n):
        p["voz"] = True
    if re.search(r"voz (de )?mujer|femenin|narradora|locutora", n):
        p["genero_voz"] = "mujer"
    elif re.search(r"voz (de )?hombre|masculin|narrador\b|locutor\b|voz grave", n):
        p["genero_voz"] = "hombre"
    if re.search(r"sin musica", n):
        p["musica"] = False

    sin_nombres = normalizar(re.sub(r"(?<=\w\s)[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+", " ", texto))
    for patron, paleta in PALETA_POR_PALABRA:
        if re.search(patron, sin_nombres):
            p["paleta"] = paleta
            break
    for patron, mood in MUSICA_POR_PALABRA:
        if re.search(r"(musica|ritmo|beat|melodia)\s+(\w+\s+)?(?:" + patron + ")", n):
            p["mood"] = mood
            break

    m = re.search(r"(?:s/\.?|\$|us\$)\s*(\d+(?:[.,]\d{1,2})?)", texto, re.I) or re.search(r"\b(\d+(?:[.,]\d{1,2})?)\s*soles\b", n)
    if m:
        p["precio"] = m.group(1).replace(",", ".")
        p["moneda"] = "$ " if "$" in texto else "S/ "
    m = re.search(r"\b(\d{1,2})\s*%", texto)
    if m:
        p["descuento"] = int(m.group(1))
    m = re.search(r"\b((?:https?://)?(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|pe|online|net|org|io|app|store|shop)(?:\.pe)?(?:/\S*)?)", texto)
    if m:
        p["url"] = re.sub(r"^https?://", "", m.group(1))
    m = re.search(r"\b(9\d{2})[\s-]?(\d{3})[\s-]?(\d{3})\b", texto)
    if m:
        p["telefono"] = " ".join(m.groups())
    m = re.search(r"(?<![\w.])@(\w{2,30})\b", texto)
    if m:
        p["usuario"] = "@" + m.group(1)

    p["lugar"] = _lugar(texto) or ""
    p["tema"] = _tema(texto, idea) or (p["lugar"].split(" ")[-1] if p["lugar"] else "") or _ultima_palabra(texto)
    p["A"], p["B"] = _personajes(texto, sem)
    p["items"] = items_de(texto)
    if idea["familia"] == "cancion":
        letra = letra_de(texto)
        if letra:
            p["letra"] = letra
    if idea["familia"] == "quiz":
        pq = preguntas_de(texto)
        if pq:
            p["preguntas"] = pq
    p["fecha"] = _fecha(texto)
    from backlot.local import caracteristicas, modelos3d
    rasgos = caracteristicas.extraer(texto)
    p["aspecto"], p["caracteristicas"] = rasgos["aspecto"], rasgos["etiquetas"]
    if idea["familia"] == "render":
        p["modelo3d"] = modelos3d.detectar(p.get("tema") or texto) or modelos3d.detectar(texto)
    p["avisos"] = avisos_limpieza + aviso_sabado(texto)
    return p
