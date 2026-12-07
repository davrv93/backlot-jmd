"""Grafo de escena: varios actores y objetos, sus rasgos, quién lleva qué, relaciones y luces.

El parser (parser.py) sigue dando la tupla de siempre (actor × acción × lugar × momento × cámara); este módulo
arma, sobre el mismo análisis del texto, lo que esa tupla no alcanza a decir:

    «Un anciano con barba camina por un bosque oscuro, llevando una antorcha, mientras comienza a llover»
    → actor1 persona «anciano» (edad mayor, barba) camina · objeto1 antorcha en actor1.mano_derecha
      · luz cálida unida a objeto1 · hora noche · clima lluvia

Esquema completo y ejemplo en ESCENAS.md («Grafo de escena»). Todo es determinista: el mismo texto (y el mismo
modelo denso, si se usa) da el mismo grafo.
"""

from __future__ import annotations

import copy
import re

from backlot.local.escenas import gramatica as G
from backlot.local.escenas import objetos as O
from backlot.local.escenas import rasgos as R

VERSION = 1
MAX_CANTIDAD = 5
NUMEROS = {"un": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9,
           "diez": 10, "doce": 12, "veinte": 20, "cien": 100, "un par de": 2, "una pareja de": 2}
_VARIOS = r"varios|varias|muchos|muchas|unos|unas|algunos|algunas|un grupo de|una bandada de|una manada de|un rebano de|un monton de|un cardumen de"
_RE_CANTIDAD = re.compile(r"\b(\d+|un par de|una pareja de|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|veinte|cien|"
                          + _VARIOS + r")\s+(?:(?:pequen[oa]s|grandes|lind[oa]s|hermos[oa]s|alegres|blanc[oa]s|negr[oa]s)\s+)?$")
GRUPOS = {"pareja": 2, "familia": 3, "gente": 3}
# Para no tomar como plural lo que termina en s siendo singular.
SINGULAR_EN_S = {"bus", "omnibus", "autobus", "guardaparques", "gas", "mes", "pies", "lunes", "paraguas", "binoculares", "prismaticos"}

# Relaciones entre actores, por lo que va justo antes de la mención del segundo.
_RE_JUNTO = re.compile(r"\b(?:con|junto a|junto al|junto con|al lado de|al lado del|acompanad[oa]s? de|acompanad[oa]s? por)\s+"
                       r"(?:(?:su|sus|un|una|el|la|los|las|mi|tu|dos|tres)\s+)?$")
_RE_SIGUE = re.compile(r"\b(?:sigue a|sigue al|siguen a|siguen al|siguiendo a|siguiendo al|persigue a|persigue al|persiguen a|"
                       r"persiguiendo a|persiguiendo al|detras de|detras del|tras)\s+(?:(?:su|sus|un|una|el|la|los|las|mi)\s+)?$")
_RE_MIRA = re.compile(r"\b(?:mira a|mira al|miran a|mirando a|mirando al|observa a|observa al|observan a|observando a|"
                      r"observando al|contempla a|contempla al|contemplando a|saluda a|saluda al|saludando a)\s+"
                      r"(?:(?:su|sus|un|una|el|la|los|las|mi)\s+)?$")
_ASIENTOS = {"banca", "silla", "cajon", "mesa"}
_RE_EN = re.compile(r"\ben\s+(?:(?:su|sus|un|una|el|la|los|las|mi)\s+)?$")
_RE_HACIA = re.compile(r"\b(?:a|al|para|hacia)\s+(?:(?:su|sus|la|el|los|las|mi|tu)\s+)?$")
_RE_SOBRE = re.compile(r"\b(?:sentad[oa]s? en|sentad[oa]s? sobre|se sienta en|se sientan en|echad[oa]s? en|echad[oa]s? sobre|"
                       r"sobre|encima de|parad[oa]s? en|parad[oa]s? sobre)\s+(?:(?:su|sus|un|una|el|la|los|las|mi)\s+)?$")
_RE_CERCA = re.compile(r"\b(?:junto a|junto al|al lado de|al lado del|alrededor de|alrededor del|cerca de|cerca del|frente a|"
                       r"frente al|bajo|debajo de|debajo del)\s+(?:(?:su|sus|un|una|el|la|los|las|mi|dos|tres|unos|unas)\s+)?$")
# Dónde se une un objeto, si la frase lo dice justo después.
_UNION_DICHA = [(re.compile(r"^\s*(?:en|con)\s+(?:la|su)\s+(?:mano\s+)?izquierda\b"), "mano_izquierda"),
                (re.compile(r"^\s*(?:en|con)\s+(?:la|su)\s+(?:mano\s+)?derecha\b"), "mano_derecha"),
                (re.compile(r"^\s*(?:en|con)\s+(?:las|sus|ambas)\s+manos\b"), "ambas_manos"),
                (re.compile(r"^\s*(?:a la espalda|en la espalda|en su espalda|al hombro|en el hombro|a cuestas|en hombros|"
                            r"colgad[oa] (?:a|en) la espalda)\b"), "espalda"),
                (re.compile(r"^\s*(?:en la cabeza|sobre la cabeza|en su cabeza)\b"), "cabeza"),
                (re.compile(r"^\s*(?:bajo el brazo|en la mano|en su mano)\b"), "mano"),
                (re.compile(r"^\s*(?:en la boca|en el hocico|en el pico|en su hocico|en su pico|en su boca)\b"), "boca")]
# Palabras tras «con», «lleva»… que no son objetos («con calma», «con la mano», «lleva puesto»).
ABSTRACTOS = set("""calma cuidado alegria prisa apuro fuerza ganas gusto tranquilidad paciencia energia ritmo estilo elegancia
emocion felicidad entusiasmo amor carino musica voz sonido luz sol cielo mucho mucha muchos muchas poco poca todo toda todos
puesto puesta velocidad mano manos brazo brazos cabeza pie pies ojos ojo cola alas ala patas pata hocico pico boca cara sonrisa
mirada paso pasos atencion orgullo tiempo hambre sed frio calor sueno miedo destino rumbo direccion camino ayuda permiso respeto
gracia firmeza decision seguridad confianza cansancio esfuerzo animo vida color colores forma movimiento vista dia noche tarde
manana rapidez lentitud suavidad dificultad facilidad mucha nada algo esto eso ello ella el ellos ellas lo la le les los las
que quien cual como cuando donde porque para hacia desde hasta entre sobre bajo sin tras durante mientras segun lejos cerca
encima debajo adelante atras alrededor gente izquierda derecha cuenta lado vez veces""".split())
_LUGAR_PALABRAS = None
# Estilo del lugar, dicho junto a él («una ciudad futurista», «un pueblo colonial», «un bosque frondoso»).
ESTILOS_LUGAR = [("futurista", r"futurist\w*|del futuro|de neon|ciberpunk|cyberpunk"), ("moderno", r"modern[oa]s?|de rascacielos"),
                 ("colonial", r"colonial(?:es)?|historic[oa]s?"), ("antiguo", r"antigu[oa]s?|de piedra"),
                 ("rural", r"rural(?:es)?|de pueblo|campestre"), ("tropical", r"tropical(?:es)?"),
                 ("frondoso", r"frondos[oa]s?|tupid[oa]s?|dens[oa]s?"), ("florido", r"florid[oa]s?|con flores|lleno de flores"),
                 ("nevado", r"nevad[oa]s?|helad[oa]s?"), ("arido", r"arid[oa]s?|sec[oa]s?")]


def _palabras_lugar() -> frozenset:
    global _LUGAR_PALABRAS
    if _LUGAR_PALABRAS is None:
        ps = {"cielo", "noche", "camino", "sendero", "callejon", "ciudad", "pueblo", "barrio", "tunel", "cueva", "cuarto",
              "pasillo", "esta", "todo", "ya", "muy", "bien", "tan", "se", "pone", "puso", "vuelve", "volvio"}
        for entradas in G.LEX_LUGAR.values():
            for formas, _, _ in entradas:
                if not formas.startswith("re:"):
                    for f in formas.split("|"):
                        ps |= set(f.split())
        _LUGAR_PALABRAS = frozenset(ps)
    return _LUGAR_PALABRAS


# ── Hora y clima ─────────────────────────────────────────────────────────────
def tiempo_pedido(r: dict) -> dict:
    """{hora, clima, oscuro, sup_hora, sup_clima}: lo que la frase dice de la hora y del clima, por separado.
    «oscuro» en «un bosque oscuro», «la calle oscura», «ya está oscuro» cuenta como noche (no en «azul oscuro»
    ni en «lentes oscuros»)."""
    hora = clima = None
    sup_hora = sup_clima = None
    for m in sorted(r.get("momentos") or [], key=lambda m: m["ini"]):
        if m["id"] in G.HORAS:
            orden = ("noche", "atardecer", "amanecer", "dia")
            if hora is None or orden.index(m["id"]) < orden.index(hora):
                hora, sup_hora = m["id"], m
        else:
            c = m["id"]
            if c == "lluvia" and re.search(r"tormenta|relampago|truenos", m.get("forma") or ""):
                c = "tormenta"
            orden = ("nevando", "tormenta", "lluvia", "niebla", "viento")
            if clima is None or orden.index(c) < orden.index(clima):
                clima, sup_clima = c, m
    oscuro = False
    if hora is None:
        norm = r["norm"][: r.get("corte") or len(r["norm"])]
        for m in re.finditer(r"\boscur[oa]s?\b", norm):
            previas = [w for w in norm[: m.start()].split()[-3:] if w not in ("muy", "bien", "tan", "algo", "ya")]
            if previas and previas[-1] in _palabras_lugar() and previas[-1] != "dia":
                hora, oscuro = "noche", True
                break
    return {"hora": hora, "clima": clima, "oscuro": oscuro, "sup_hora": sup_hora, "sup_clima": sup_clima}


def resolver_tiempo(tp: dict, momento: str, lugar: str) -> tuple[str, str, list[str]]:
    """(hora, clima, ajustes) válidos para el lugar y coherentes con el «momento» ya resuelto."""
    pedido = tp.get("clima")
    clima = G.resolver_clima(pedido, lugar)
    hora, clima = G.alinear_tiempo(momento, tp.get("hora") or "dia", clima)
    ajustes = []
    if pedido and clima != pedido and not (pedido == "tormenta" and clima == "lluvia") and G.CLIMA_MOMENTO[pedido] != momento:
        quedo = "despejado" if clima == "despejado" else f"«{G.ETIQUETA_CLIMA[clima].lower()}»"
        ajustes.append(f"«{G.ETIQUETA_CLIMA[pedido]}» no va en {G.NOMBRE_LUGAR[lugar][0]}: el clima queda {quedo}.")
    return hora, clima, ajustes


# ── Menciones ────────────────────────────────────────────────────────────────
def _cantidad(norm: str, ini: int, forma: str) -> tuple[int, int]:
    """(cantidad para dibujar 1–5, cantidad pedida)."""
    palabras = forma.split()
    if palabras and (palabras[0] in NUMEROS or palabras[0].isdigit()) and len(palabras) > 1:
        n = int(palabras[0]) if palabras[0].isdigit() else NUMEROS[palabras[0]]
        return max(1, min(MAX_CANTIDAD, n)), n
    m = _RE_CANTIDAD.search(norm[:ini])
    if m:
        w = m.group(1)
        n = int(w) if w.isdigit() else NUMEROS.get(w, 3)
        return max(1, min(MAX_CANTIDAD, n)), n
    # El plural lo dice la palabra cabeza («ramo de flores» es uno; «ramos de flores», dos).
    cabeza = next((w for w in palabras if w not in ("el", "la", "los", "las", "un", "una", "su", "sus", "mi", "mis")), "")
    if cabeza in GRUPOS:
        return GRUPOS[cabeza], GRUPOS[cabeza]
    if cabeza.endswith("s") and cabeza not in SINGULAR_EN_S and len(cabeza) > 3:
        n = 3 if re.search(r"\b(?:" + _VARIOS + r")\s+$", norm[:ini]) else 2
        return n, n
    return 1, 1


def llevados(r: dict) -> set[int]:
    """Inicios de las menciones de actor que en realidad son objetos llevados («un niño con un globo»,
    «una niña lleva su pelota»): el globo de fiesta no es el globo aerostático."""
    salida = set()
    actores = sorted(r.get("actores") or [], key=lambda a: a["ini"])
    for i, a in enumerate(actores):
        if a["id"] not in ("globo", "pelota") or "aerostatic" in a["forma"]:
            continue
        if i == 0 or not any(b["id"] not in ("globo", "pelota") for b in actores[:i]):
            continue
        if O.presentado(r["norm"], a["ini"], "llevar"):
            salida.add(a["ini"])
    return salida


def _menciones(r: dict, limite: int) -> list[dict]:
    """Menciones de actor en orden, sin las que son objetos llevados, sin «cola de caballo», con las personas
    contiguas unidas («un hombre anciano», «una mujer joven») y sin repetir al mismo actor («un perro… el perro»)."""
    norm = r["norm"]
    fuera = llevados(r)
    lista = []
    for a in sorted(r.get("actores") or [], key=lambda a: a["ini"]):
        if a["ini"] >= limite or a["ini"] in fuera:
            continue
        if a["id"] == "caballo" and re.search(r"\bcola de\s+$", norm[: a["ini"]]):
            continue
        lista.append(dict(a))
    # Los nombres de conductor («chofer», «ciclista») dicen el vehículo; si el vehículo se nombra aparte, el conductor
    # es una persona que va montada en él («un ciclista con casco maneja su bicicleta»).
    if any(a.get("nombre") and G.CLASE[a["id"]].startswith("vehiculo") for a in lista):
        lista = [a if a.get("nombre") or not G.CLASE[a["id"]].startswith("vehiculo") else
                 {**a, "id": "persona", "nombre": a["forma"], "conductor": True} for a in lista]
    unidas: list[dict] = []
    for a in lista:
        prev = unidas[-1] if unidas else None
        if (prev and G.CLASE[a["id"]] == "persona" and G.CLASE[prev["id"]] == "persona"
                and re.fullmatch(r"\s*(?:muy\s+)?", norm[prev["fin"]: a["ini"]])):
            edad = (R.de_rol(a.get("nombre")) or {}).get("edad")
            if edad:
                prev["edad_extra"] = edad
            prev["fin"] = a["fin"]
            continue
        if (prev is not None and any(u["id"] == a["id"] for u in unidas)
                and re.search(r"\b(?:el|la|los|las|su|sus|este|esta|ese|esa|dicho|dicha)\s+$", norm[: a["ini"]])):
            continue  # «un perro … el perro»: el mismo
        unidas.append(a)
    return unidas


# ── Construcción ─────────────────────────────────────────────────────────────
def _actor_base(id_: str, tipo: str, tupla: str, nombre: str | None, genero: str | None) -> dict:
    return {"id": id_, "tipo": tipo, "nombre": nombre, "genero": genero or G.NOMBRE_ACTOR.get(tupla, ("", "m"))[1],
            "cantidad": 1, "rasgos": {}, "accion": None, "posicion": "centro", "protagonista": False}


def _rasgos_iniciales(tipo: str, tupla: str, nombre: str | None) -> dict:
    rol = R.de_rol(nombre)
    rol.pop("tipo", None)
    if tipo in R.CON_CUERPO:
        edad = "nino" if tupla == "nino" else rol.get("edad", "adulto")
        return {**rol, "edad": edad}
    return {}


def superficie(texto: str, frase_norm: str) -> str:
    """La frase como la escribió la persona («violín», no «violin»), buscando sus palabras normalizadas en el original."""
    buscadas = frase_norm.split()
    if not texto or not buscadas:
        return frase_norm
    tokens = [(m.start(), m.end(), G.normalizar(m.group(0))) for m in re.finditer(r"[^\W_]+", texto)]
    for i in range(len(tokens) - len(buscadas) + 1):
        if all(tokens[i + k][2] == w or G.corregir(tokens[i + k][2]) == w for k, w in enumerate(buscadas)):
            return texto[tokens[i][0]: tokens[i + len(buscadas) - 1][1]]
    return frase_norm


def construir(r: dict, t: dict, elegido: dict | None, sobrantes: list[str] | None = None, semantica: bool = True,
              texto: str = "") -> dict:
    """El grafo de la escena. r: G.analizar(texto); t: la tupla ya resuelta (actor, accion, lugar, momento, hora,
    clima, fuentes); elegido: la mención que el parser eligió como actor (o None)."""
    norm = r["norm"]
    limite = r.get("corte") or len(norm)
    # «cola de caballo» es un peinado: su «caballo» no ocupa el texto (ni es actor, ver _menciones).
    # «un remo» con artículo es la cosa, no la acción de remar: tampoco ocupa el texto (la tupla no cambia).
    ocupados = [(h["ini"], h["fin"]) for h in r.get("hits") or []
                if not (h["campo"] == "actor" and h["id"] == "caballo" and re.search(r"\bcola de\s+$", norm[: h["ini"]]))
                and not (h["campo"] == "accion" and norm[h["ini"]:h["fin"]] in ("remo", "remos")
                         and re.search(r"\b(?:un|el|su|sus|los|dos|unos|con)\s+$", norm[: h["ini"]]))]
    menciones = _menciones(r, limite)
    faltan: list[dict] = []

    # Protagonista: el actor de la tupla. Si la tupla cambió de actor («una persona maneja» → el auto), la persona
    # queda como segunda y monta al vehículo.
    prota_m = None
    if elegido is not None:
        prota_m = next((m for m in menciones if m["ini"] <= elegido["ini"] < m["fin"] or m["ini"] == elegido["ini"]), None)
    actores: list[dict] = []
    vinculo: dict[int, str] = {}  # ini de la mención → id del actor

    def nuevo_actor(m: dict | None, tupla: str) -> dict:
        nombre = m.get("nombre") if m else None
        rol = R.de_rol(nombre)
        tipo = rol.get("tipo", tupla)
        a = _actor_base(f"actor{len(actores) + 1}", tipo, tupla, nombre, (m or {}).get("genero"))
        a["rasgos"] = _rasgos_iniciales(tipo, tupla, nombre)
        if m and m.get("edad_extra") and tipo in R.CON_CUERPO:
            a["rasgos"]["edad"] = m["edad_extra"]
        if m:
            a["cantidad"], pedida = _cantidad(norm, m["ini"], m["forma"])
            if pedida != a["cantidad"]:
                a["cantidad_pedida"] = pedida
            vinculo[m["ini"]] = a["id"]
            despues = norm[m["fin"]: m["fin"] + 40]
            edad = R.edad_junto(despues, norm[: m["ini"]]) if tipo in R.CON_CUERPO else None
            if edad:
                a["rasgos"]["edad"] = edad
        if tipo != tupla:
            a["tupla"] = tupla  # lo que dibuja hoy la plantilla vieja (el astronauta es un robot ahí)
        actores.append(a)
        return a

    prota_tupla = t["actor"]
    if prota_m is not None and prota_m["id"] == prota_tupla:
        p = nuevo_actor(prota_m, prota_tupla)
    else:
        p = nuevo_actor(None, prota_tupla)
        if prota_m is None and (t.get("fuentes") or {}).get("actor") in ("defecto", "vecinos"):
            p["implicito"] = True  # nadie lo nombró: la tupla necesita un actor
    p.update(protagonista=True, accion=t["accion"], posicion="centro")
    for m in menciones:
        if m["ini"] in vinculo:
            continue
        nuevo_actor(m, m["id"])

    # Segmentos: cada mención es dueña del texto hasta la siguiente; lo de antes de la primera, de la primera.
    orden = sorted((m for m in menciones if m["ini"] in vinculo), key=lambda m: m["ini"])
    segmentos = []
    for i, m in enumerate(orden):
        fin = orden[i + 1]["ini"] if i + 1 < len(orden) else limite
        segmentos.append((m["fin"], fin, vinculo[m["ini"]]))
    por_id = {a["id"]: a for a in actores}

    def dueno_en(pos: int) -> str:
        previos = [vinculo[m["ini"]] for m in orden if m["ini"] < pos]
        return previos[-1] if previos else (vinculo[orden[0]["ini"]] if orden else "actor1")

    # Objetos por reglas (sin pisar el léxico), más los actores-objeto llevados (globo de fiesta, pelota).
    hallados = O.en_texto(norm[:limite], ocupados)
    for a in r.get("actores") or []:
        if a["ini"] in llevados(r) and a["ini"] < limite:
            hallados.append({"id": a["id"], "ini": a["ini"], "fin": a["fin"], "forma": a["forma"]})
    hallados.sort(key=lambda h: h["ini"])
    playa = t.get("lugar") == "playa" or re.search(r"\b(?:playa|arena|orilla)\b", norm)
    for h in hallados:
        # «una sombrilla en la playa» es la de playa; «camina con una sombrilla» la lleva: es un paraguas.
        if h["id"] == "paraguas" and h["forma"].startswith("sombrill") and playa and not O.presentado(norm, h["ini"], "llevar"):
            h["id"] = "sombrilla_playa"
    ocupados_todo = ocupados + [(h["ini"], h["fin"]) for h in hallados]

    # Rasgos por segmento (con los de los oficios ya puestos).
    for ini, fin, aid in segmentos:
        a = por_id[aid]
        dichos, tramos = R.extraer(norm[ini:fin], ini, ocupados_todo)
        ocupados_todo += tramos
        if not dichos:
            continue
        if a["tipo"] in R.CON_CUERPO:
            a["rasgos"].update(dichos)
        else:
            for k, v in dichos.items():
                if k.startswith("color"):
                    continue
                faltan.append({"texto": k if v is True else str(v).replace("_", " "), "tipo": "rasgo", "actor": aid,
                               "mensaje": f"No tengo {k if v is True else str(v).replace('_', ' ')} para "
                                          f"{G.nombre_actor(a['tipo'] if a['tipo'] in G.CLASE else 'persona', None)}."})
    # Lo dicho antes del primer actor («Con barba y sombrero, un señor…») va al primero.
    if orden and orden[0]["ini"] > 0:
        a = por_id[vinculo[orden[0]["ini"]]]
        dichos, tramos = R.extraer(norm[: orden[0]["ini"]], 0, ocupados_todo)
        ocupados_todo += tramos
        if a["tipo"] in R.CON_CUERPO:
            for k, v in dichos.items():
                a["rasgos"].setdefault(k, v)

    # Objetos: dueño, unión, cantidad, color.
    objetos: list[dict] = []
    relaciones: list[dict] = []
    manos: dict[str, list[str]] = {}

    def hueco(aid: str, unir: str, dicho: str | None) -> str:
        libres = manos.setdefault(aid, ["mano_derecha", "mano_izquierda"])
        if dicho in ("mano_derecha", "mano_izquierda"):
            if dicho in libres:
                libres.remove(dicho)
            return dicho
        if unir == "ambas_manos" or dicho == "ambas_manos":
            libres.clear()
            return "ambas_manos"
        if libres:
            return libres.pop(0)
        return ""  # sin manos libres: queda a su lado

    def es_apoyo(x: dict) -> bool:
        """Una mesa, un escritorio, un mostrador: algo sobre lo que se ponen otras piezas."""
        return bool(O.POR_ID.get(x["tipo"], {}).get("apoyo"))

    def agregar_objeto(tipo: str, ini: int, fin: int, forma: str, fuente: str, extra: dict | None = None) -> dict | None:
        o = O.POR_ID[tipo]
        aid = dueno_en(ini)
        if por_id.get(aid, {}).get("tipo") not in R.CON_CUERPO | {"robot"} and o["unir"] in ("mano", "ambas_manos", "espalda", "cabeza"):
            con_cuerpo = [x["id"] for x in actores if x["tipo"] in R.CON_CUERPO | {"robot"}]
            previos = [vinculo[m["ini"]] for m in orden if m["ini"] < ini and vinculo[m["ini"]] in con_cuerpo]
            aid = previos[-1] if previos else (con_cuerpo[0] if con_cuerpo else aid)
        antes, despues = norm[:ini], norm[fin: fin + 40]
        cerca_o_sobre = bool(_RE_CERCA.search(antes) or _RE_SOBRE.search(antes))
        if cerca_o_sobre and G.CLASE.get(por_id.get(aid, {}).get("tipo"), "").startswith("vehiculo"):
            # «espera el bus bajo un poste»: el que está junto al poste es la persona, no el bus.
            cuerpos = [vinculo[m["ini"]] for m in orden if m["ini"] < ini and por_id[vinculo[m["ini"]]]["tipo"] in R.CON_CUERPO]
            aid = cuerpos[-1] if cuerpos else aid
        dueno = por_id.get(aid)
        dicho = next((v for p, v in _UNION_DICHA if p.match(despues)), None)
        cerca = bool(_RE_CERCA.search(antes))
        sobre = o["unir"] == "suelo" and bool(_RE_SOBRE.search(antes) or (tipo in _ASIENTOS and tipo != "mesa" and _RE_EN.search(antes)))
        if sobre and o.get("apoyo") and re.match(r"^\s*(?:hay|habia|estan?|tiene|se ven?|descansan?|reposan?)\b", norm[fin:]):
            sobre = False  # «sobre la mesa hay una olla»: nadie se sienta en la mesa, la mesa sostiene cosas
        llevado = bool(O._RE_LLEVAR.search(antes)) or dicho is not None
        cantidad, pedida = _cantidad(norm, ini, forma) if fuente != "oficio" else (1, 1)
        if o.get("rasgo") and dueno and dueno["tipo"] in R.CON_CUERPO and not cerca and not sobre:
            dueno["rasgos"][o["rasgo"]] = True  # la mochila es parte del esqueleto
            color = R.color_tras(despues)
            if color:
                dueno["rasgos"]["color_" + o["rasgo"]] = color
            return None
        obj = {"id": f"objeto{len(objetos) + 1}", "tipo": tipo, "nombre": o["nombre"], "dicho": forma, "cantidad": cantidad,
               "unido_a": "escena.suelo", "fuente": fuente}
        if o.get("pieza"):
            obj["pieza"] = o["pieza"]  # el id de la pieza 3D (assets/js/piezas) que la dibuja
        if pedida != cantidad:
            obj["cantidad_pedida"] = pedida
        color = R.color_tras(despues)
        if color:
            obj["color"] = color
        if extra:
            obj.update(extra)
        if o["unir"] == "fondo":
            obj["unido_a"] = "escena.fondo"
        elif cerca or sobre:
            obj["unido_a"] = "escena.suelo"
            if dueno:
                relaciones.append({"de": aid, "tipo": "sobre" if sobre else "junto_a", "a": obj["id"]})
        elif dueno and o["unir"] in ("mano", "ambas_manos", "espalda", "cabeza", "mesa") and (
                dueno["tipo"] in R.CON_CUERPO | {"robot"}) and (o["unir"] != "mesa" or llevado):
            if dicho in ("espalda", "cabeza"):
                parte = dicho
            elif o["unir"] in ("espalda", "cabeza") and dicho is None:
                parte = o["unir"]
            else:
                parte = hueco(aid, "ambas_manos" if o["unir"] == "mesa" else o["unir"], dicho if dicho != "mano" else None)
            if parte:
                obj["unido_a"] = f"{aid}.{parte}"
            else:
                relaciones.append({"de": obj["id"], "tipo": "junto_a", "a": aid})
        elif dueno and G.CLASE.get(dueno["tipo"], "").startswith("animal") and dicho == "boca":
            obj["unido_a"] = f"{aid}.boca"
        elif dueno and G.CLASE.get(dueno["tipo"], "").startswith("vehiculo") and llevado:
            obj["unido_a"] = f"{aid}.carga"
        elif o["unir"] == "mesa":
            mesa = next((x for x in objetos if es_apoyo(x)), None)
            obj["unido_a"] = f"{mesa['id']}.encima" if mesa else "escena.suelo"
        else:
            obj["unido_a"] = "escena.suelo"
            if dueno and llevado:
                relaciones.append({"de": obj["id"], "tipo": "junto_a", "a": aid})
        obj["_fin"], obj["_ini"] = fin, ini
        objetos.append(obj)
        return obj

    for h in hallados:
        agregar_objeto(h["id"], h["ini"], h["fin"], h["forma"], "reglas")
    # «una taza de café en la mesa»: encima de la mesa, aunque la mesa se nombre después. «Sobre el escritorio hay un
    # libro y una laptop»: lo que viene después de «sobre la mesa hay…», también.
    mesa = next((x for x in objetos if es_apoyo(x)), None)
    if mesa:
        nombre_mesa = re.escape(mesa["dicho"])
        tras_mesa = re.match(r"^\s*(?:hay|habia|estan?|tiene|se ven?|descansan?|reposan?)\b", norm[mesa["_fin"]:])
        mesa_antes = bool(tras_mesa) and bool(re.search(r"\b(?:en|sobre|encima de)\s+(?:la|el|una|un|su)\s+$", norm[: mesa["_ini"]]))
        for x in objetos:
            if x is mesa or O.POR_ID[x["tipo"]]["unir"] not in ("mano", "ambas_manos", "mesa"):
                continue
            despues_de_mesa = mesa_antes and x["_ini"] > mesa["_fin"] and not re.search(r"\b(?:y luego|despues|mientras|camina|corre)\b",
                                                                                        norm[mesa["_fin"]: x["_ini"]])
            if despues_de_mesa or re.match(
                    r"^\s*(?:[a-z]+\s+){0,3}?(?:en|sobre|encima de)\s+(?:la|el|una|un|su)\s+" + nombre_mesa + r"\b", norm[x["_fin"]: x["_fin"] + 50]):
                if x["unido_a"].startswith("actor"):
                    duenio, parte = x["unido_a"].split(".", 1)
                    if parte in ("mano_derecha", "mano_izquierda"):
                        manos.setdefault(duenio, []).insert(0, parte)
                x["unido_a"] = f"{mesa['id']}.encima"
                relaciones[:] = [rel for rel in relaciones if rel["de"] != x["id"]]

    # Oficios que traen su objeto («un guitarrista» → guitarra en las manos).
    for m in orden:
        rol_obj = R.ROL_OBJETO.get(re.sub(r"s$", "", G.normalizar(m.get("nombre") or "")))
        if rol_obj and not any(o["tipo"] == rol_obj for o in objetos):
            agregar_objeto(rol_obj, m["fin"], m["fin"], O.POR_ID[rol_obj]["nombre"], "oficio")

    # Frases llevadas que nadie explicó: significado o «no tengo un modelo de…».
    tomado = list(ocupados_todo) + [(h["ini"], h["fin"]) for h in hallados]
    patron = re.compile(r"\b(?:" + O.LLEVAR + r")\s+" + O._DET + O._ADJ + r"([a-z]{3,})(\s+(?:de|para)\s+[a-z]{3,})?")
    for m in patron.finditer(norm[:limite]):
        a, b = m.start(1), m.end(1)
        palabra = m.group(1)
        if palabra in ABSTRACTOS or palabra in G.NO_CORREGIR or any(not (b <= x or a >= y) for x, y in tomado):
            continue
        if re.fullmatch(r"(?:" + "|".join(p for p, _, _ in R.caracteristicas.COLORES) + r")", palabra):
            continue
        if re.search(r"(?:ando|iendo|mente)$", palabra):
            continue  # un gerundio o un adverbio, no una cosa
        frase = palabra + (m.group(2) or "")
        tomado.append((a, m.end(2) if m.group(2) else b))
        encontrado = O.por_significado(frase) if semantica else None
        if encontrado:
            agregar_objeto(encontrado["id"], a, m.end(2) if m.group(2) else b, frase, "semantica",
                           {"sim": encontrado["sim"], "z": encontrado["z"]})
        else:
            dicha = superficie(texto, frase)
            faltan.append({"texto": dicha, "tipo": "objeto", "mensaje": f"No tengo un modelo de «{dicha}»: no se dibuja."})

    # Actor que no está en la gramática: se muestra el más parecido, y se dice.
    fu = (t.get("fuentes") or {}).get("actor")
    if fu in ("vecinos", "defecto") and prota_m is None and sobrantes:
        explicados = {w for x, y in tomado for w in norm[x:y].split()}
        desconocidas = [w for w in sobrantes if w not in explicados and w not in ABSTRACTOS]
        m = re.search(r"\b(?:un|una|el|la|los|las|unos|unas|dos|tres|mi|su)\s+(" + "|".join(map(re.escape, desconocidas)) + r")\b",
                      norm) if desconocidas else None
        if m:
            dicha = superficie(texto, m.group(1))
            faltan.append({"texto": dicha, "tipo": "actor", "sustituto": t["actor"],
                           "mensaje": f"No tengo un modelo de «{dicha}»: se muestra {G.nombre_actor(t['actor'], definido=False)}."})
            p["nombre"] = None

    # Relaciones entre actores.
    for m in orden:
        aid = vinculo[m["ini"]]
        antes = norm[: m["ini"]]
        previo = [vinculo[x["ini"]] for x in orden if x["ini"] < m["ini"]]
        if not previo:
            continue
        sujeto = previo[-1]
        if _RE_SIGUE.search(antes):
            relaciones.append({"de": sujeto, "tipo": "sigue_a", "a": aid})
        elif _RE_MIRA.search(antes):
            relaciones.append({"de": sujeto, "tipo": "mira_a", "a": aid})
        elif _RE_JUNTO.search(antes):
            relaciones.append({"de": aid, "tipo": "junto_a", "a": sujeto})
        elif _RE_HACIA.search(antes) and m.get("nombre") and not G.CLASE[m["id"]].startswith("vehiculo"):
            relaciones.append({"de": sujeto, "tipo": "hacia", "a": aid})  # «lleva un regalo a su abuela»
    # Quien va montado en el vehículo protagonista.
    if G.CLASE.get(p["tipo"], "").startswith("vehiculo"):
        for x in actores[1:]:
            if x["tipo"] in R.CON_CUERPO and not any(rel["de"] == x["id"] for rel in relaciones):
                relaciones.append({"de": x["id"], "tipo": "monta", "a": p["id"]})
                break

    # Acción y posición de los demás actores.
    acciones = [h for h in r.get("hits") or [] if h["campo"] == "accion" and h["id"] != "mover" and h["ini"] < limite]
    for ini, fin, aid in segmentos:
        a = por_id[aid]
        if a["protagonista"]:
            continue
        tupla = a.get("tupla", a["tipo"])
        posibles = G.acciones_de(tupla) if tupla in G.CLASE else frozenset()
        propia = next((h["id"] for h in acciones if ini <= h["ini"] < fin and h["id"] in posibles), None)
        rel = next((x for x in relaciones if x["de"] == aid and x["tipo"] in ("sigue_a", "junto_a", "mira_a", "monta")), None)
        destino = next((x for x in relaciones if x["a"] == aid and x["tipo"] == "hacia"), None)
        if propia:
            a["accion"] = propia
        elif rel and rel["tipo"] == "mira_a" and "esperar" in posibles:
            a["accion"] = "esperar"
        elif (rel and rel["tipo"] == "monta") or (destino and "esperar" in posibles):
            a["accion"] = "esperar"
        elif p["accion"] in posibles:
            a["accion"] = p["accion"]
        else:
            nat = [x for x in G.ACCION_NATURAL.get(tupla, ()) if x in posibles]
            a["accion"] = nat[0] if nat else "girar"
        if rel:
            a["posicion"] = {"sigue_a": "detras", "junto_a": "al_lado", "mira_a": "frente", "monta": "encima"}[rel["tipo"]]
        elif destino:
            a["posicion"] = "frente"
        elif G.CLASE.get(tupla) in G.AEREAS and G.CLASE.get(p.get("tupla", p["tipo"])) not in G.AEREAS:
            a["posicion"] = "arriba"
        else:
            a["posicion"] = ("izquierda", "derecha", "fondo")[(int(aid[5:]) - 2) % 3]
    # El que sigue a otro va detrás aunque sea el protagonista que se nombró segundo.
    for x in relaciones:
        if x["tipo"] == "sigue_a" and x["de"] != p["id"] and por_id.get(x["de"]):
            por_id[x["de"]]["posicion"] = "detras"

    for x in objetos:
        x.pop("_fin", None)
        x.pop("_ini", None)
    # El lugar: el de la tupla, con el nombre que usó la persona y su estilo si lo dijo.
    lugar = {"id": t.get("lugar"), "nombre": ((t.get("superficie") or {}).get("lugar") or {}).get("nombre"), "estilo": []}
    hl = r.get("lugar")
    if hl and hl["ini"] < limite:
        cerca_lugar = norm[max(0, hl["ini"] - 25): hl["fin"] + 30]
        lugar["estilo"] = [e for e, patron in ESTILOS_LUGAR if re.search(r"\b(?:" + patron + r")\b", cerca_lugar)]

    g = {"version": VERSION, "lugar": lugar, "actores": actores, "objetos": objetos, "relaciones": relaciones, "luces": [],
         "hora": t.get("hora", "dia"), "clima": t.get("clima", "despejado"), "faltan_piezas": faltan}
    g["luces"] = luces(objetos, g["hora"], g["clima"])
    return g


def luces(objetos: list[dict], hora: str, clima: str) -> list[dict]:
    """Una luz por objeto que la da y está encendida: el fuego y las linternas siempre; el faro y los postes,
    de noche, al amanecer, al atardecer o con mal tiempo."""
    oscuro = hora in ("noche", "atardecer", "amanecer") or clima in ("niebla", "lluvia", "tormenta", "nevando")
    salida = []
    for o in objetos:
        luz = O.POR_ID.get(o["tipo"], {}).get("luz")
        if not luz or (luz.get("solo_oscuro") and not oscuro):
            continue
        salida.append({"id": f"luz{len(salida) + 1}", "tipo": luz["tipo"], "color": luz["color"], "intensidad": luz["intensidad"],
                       "alcance": luz["alcance"], "parpadeo": luz["parpadeo"], "unido_a": o["id"], "cantidad": o.get("cantidad", 1)})
    return salida


def minimo(t: dict) -> dict:
    """Grafo de un solo actor sacado de la tupla (para escenas elegidas a mano o planes guardados antes del grafo)."""
    tipo = t["actor"]
    a = _actor_base("actor1", tipo, tipo, None, None)
    a.update(protagonista=True, accion=t.get("accion"), rasgos=_rasgos_iniciales(tipo, tipo, None))
    return {"version": VERSION, "lugar": {"id": t.get("lugar"), "nombre": None, "estilo": []}, "actores": [a], "objetos": [], "relaciones": [], "luces": [],
            "hora": t.get("hora", "dia"), "clima": t.get("clima", "despejado"), "faltan_piezas": []}


def sincronizar(g: dict | None, t: dict) -> dict:
    """El grafo alineado con la tupla que va a la plantilla: si el editor cambió el actor, el protagonista pasa a
    ser ese actor (sin los rasgos ni objetos de mano del anterior); acción, hora, clima y luces, los de la tupla."""
    if not isinstance(g, dict) or not g.get("actores"):
        return minimo(t)
    g = copy.deepcopy(g)
    p = g["actores"][0]
    if p.get("tupla", p["tipo"]) != t["actor"]:
        nuevo = _actor_base("actor1", t["actor"], t["actor"], None, None)
        nuevo.update(protagonista=True, rasgos=_rasgos_iniciales(t["actor"], t["actor"], None))
        g["actores"][0] = p = nuevo
        if t["actor"] not in R.CON_CUERPO | {"robot"}:
            for o in g["objetos"]:
                if o["unido_a"].startswith("actor1."):
                    o["unido_a"] = "escena.suelo"
    p["accion"] = t.get("accion", p.get("accion"))
    if (g.get("lugar") or {}).get("id") != t.get("lugar"):
        g["lugar"] = {"id": t.get("lugar"), "nombre": None, "estilo": []}
    g["hora"], g["clima"] = t.get("hora", g.get("hora", "dia")), t.get("clima", g.get("clima", "despejado"))
    g["luces"] = luces(g["objetos"], g["hora"], g["clima"])
    return g
