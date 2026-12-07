"""Guion local: idea del catálogo + parámetros extraídos → plan de escenas.

El plan es un JSON editable (textos, visuales, voz por escena). Nada aquí
llama a un modelo: los textos salen de las plantillas de la idea, llenadas con
lo que la persona escribió. Lo que no se pueda adivinar queda como plantilla
para que la persona lo corrija en «Revisa el guion» antes del render.
"""

from __future__ import annotations

import random
import re

from backlot.local import banco, semantica
from backlot.local.catalogo import PALETAS, POR_ID

BPM = {"alegre": 112, "pop": 104, "epico": 92, "calma": 76, "misterio": 84, "romantico": 78, "urbano": 90,
       "infantil": 116, "cuna": 66, "suspenso": 100, "coral": 72, "drama": 80, "andino": 96}
FORMATOS = {"vertical": (1080, 1920), "horizontal": (1920, 1080), "cuadrado": (1080, 1080)}
TEMA_POR_DEFECTO = {"cancion": "la vida", "novela": "el secreto", "cuento": "la estrella perdida", "render": "tu marca",
                    "promo": "tu negocio", "mimica": "en familia", "quiz": "cultura general", "datos": "este año",
                    "frase": "ti", "top": "tu tema", "tutorial": "tu tema"}
POSES = [(r"cocin|chef|cociner", "cocinar"), (r"nad|pez|pato|delfin|salvavid", "nadar"), (r"pesc", "pescar"),
         (r"manej|chofer|taxi|carro|auto|bus", "manejar"), (r"bail|mono|music", "bailar"), (r"dorm|gato|sueño|cansad", "dormir"),
         (r"\bcom|diente|hambre", "comer"), (r"corr|perro|futbol|fútbol|atlet", "correr"), (r"vol|avion|avión|pajar|pájar|ave\b|superh", "volar"),
         (r"pesa|levant|bomber|fuerte|oso", "levantar"), (r"salud|hola|amor", "saludar"), (r"pens|profe|estudi|detect|cientif", "pensar")]
# Ideas cuyo texto de partida es genérico: el banco del dominio las mejora ya en la versión 1.
GENERICAS = {"tut-paso-a-paso", "edu-que-es", "edu-como-funciona", "edu-linea-tiempo", "edu-glosario", "top-10", "top-consejos",
             "top-errores", "top-razones", "top-habitos", "pro-producto", "pro-oferta", "pro-servicio", "pro-inauguracion",
             "pro-evento", "pro-curso", "fra-motivacional", "ren-producto", "ren-unboxing"}
SLOT_TOP = {"top-errores": "errores", "top-razones": "beneficios", "edu-mitos": "errores"}
GENERO_NOVELA = {"nov-telenovela": "drama", "nov-capitulos": "drama", "nov-romance": "romance", "nov-misterio": "misterio",
                 "nov-scifi": "scifi", "nov-comedia": "comedia", "nov-superacion": "drama",
                 "nov-juvenil": "juvenil", "nov-chat": "juvenil"}
VERSOS_IDEA = {"can-romantica": "amor", "can-cuna": "calma", "can-coro": "fe", "can-cumple": "fiesta", "can-rap": "superacion",
               "can-jingle": "fiesta", "can-infantil": "alegria", "can-educativa": "alegria"}
MIMICA_IDEA = {"mim-animales": "animales", "mim-profesiones": "profesiones", "mim-deportes": "deportes"}
PALETA_ALT = {"papel": ["pastel", "noche"], "noche": ["tecno", "oro"], "neon": ["tecno", "teatro"], "selva": ["limon", "noche"],
              "mar": ["pastel", "sobrio"], "dulce": ["pastel", "teatro"], "teatro": ["oro", "noche"], "tecno": ["neon", "sobrio"],
              "oro": ["noche", "teatro"], "pastel": ["papel", "mar"], "limon": ["papel", "selva"], "sobrio": ["papel", "tecno"]}
MOOD_ALT = {"alegre": "pop", "pop": "alegre", "epico": "drama", "calma": "romantico", "misterio": "suspenso", "romantico": "calma",
            "urbano": "pop", "infantil": "alegre", "cuna": "calma", "suspenso": "misterio", "coral": "calma", "drama": "epico", "andino": "alegre"}
VIS_ALT = {"particulas": "bokeh", "bokeh": "particulas", "confeti": "rayos", "rayos": "confeti", "ondas": "barras", "cuadricula": "particulas",
           "papel": "cuadricula", "estrellas": "bokeh", "corazones": "bokeh", "notas": "barras", "barras": "notas", "grafico": "cuadricula"}
EMOCIONES = [(r"alegr|feliz|content", "feliz"), (r"trist|pena", "triste"), (r"sorpr|asombr", "sorpresa"),
             (r"enoj|ira|rabia|furi", "enojo"), (r"mied|terror|susto", "miedo"), (r"risa|carcaj", "risa")]


def plano(html: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html)).strip()


def _une(*partes: str) -> str:
    """Une frases para la voz sin dobles signos («¡Listo!. Hola»)."""
    salida = ""
    for p in (plano(x) for x in partes):
        if not p:
            continue
        if salida and not re.search(r"[.!?¡¿…:]$", salida):
            salida += "."
        salida = f"{salida} {p}".strip()
    return salida


class Contexto:
    def __init__(self, idea: dict, p: dict, variante: int = 0, texto: str = "") -> None:
        self.idea, self.p, self.variante, self.texto = idea, p, variante, texto
        tema = (p.get("tema") or "").strip() or idea["datos"].get("tema_def") or TEMA_POR_DEFECTO.get(idea["familia"], "tu tema")
        self.tema = tema
        self.vars = {
            "tema": tema, "Tema": tema[:1].upper() + tema[1:], "lugar": p.get("lugar") or idea["datos"].get("lugar") or "la ciudad",
            "A": p.get("A") or "Valeria", "B": p.get("B") or "Mateo", "n": str(p.get("n") or idea["datos"].get("n") or ""),
        }
        self.rng = random.Random(p.get("semilla", 1) + variante * 101)
        self.vis = dict(idea["vis"])
        if variante:
            for rol in ("portada", "cierre"):
                v = self.vis.get(rol)
                self.vis[rol] = VIS_ALT.get(v, v) if variante == 1 else v
            if variante == 2 and self.vis.get("cuerpo") in VIS_ALT and idea["familia"] in ("tutorial", "top", "promo", "frase"):
                self.vis["cuerpo"] = VIS_ALT[self.vis["cuerpo"]]
        self.cuenta = 0
        self.dominio, self.dominio_puntaje, _ = semantica.dominio(f"{tema} {texto}")
        self.estilo = "Clásica"
        self.consulta = f"{tema} {texto}"
        self.meta: float | None = None  # duración que propone la familia si la persona no pidió una (tomas)
        self.puesta: dict | None = None  # cuentos con personajes 3D (recetario/puesta.py)

    def titulo(self, defecto: str) -> str:
        """Versión 0: el título de la idea. Las otras: estilos del banco distintos entre sí y del original."""
        if self.p.get("titulo_fijo") and not self.variante:
            return self.p["titulo_fijo"]
        opciones = [o for o in banco.TITULOS.get(self.idea["familia"]) or [] if o[1] and self.f(o[1]) != self.f(defecto)]
        if not self.variante or not opciones:
            return self.f(defecto)
        estilo, patron = opciones[(self.variante - 1 + self.p.get("semilla", 0)) % len(opciones)]
        self.estilo = estilo
        return self.f(patron)

    def contenido(self, slot: str, defecto: list[str], k: int, ordenar: bool = False) -> list[str]:
        """Frases del banco del dominio, elegidas por embedding + MMR; si no hay dominio, las de la idea."""
        generica = self.idea["id"] in GENERICAS
        if self.dominio and (self.variante or generica) and banco.DOMINIOS[self.dominio].get(slot):
            fuente = banco.DOMINIOS[self.dominio][slot]
            elegidas = semantica.elegir(fuente, self.consulta, k, self.variante - (0 if generica else 1))
            if ordenar:
                elegidas.sort(key=fuente.index)
            if self.variante and self.estilo == "Clásica":
                self.estilo = banco.DOMINIOS[self.dominio]["nombre"]
            return [self.f(x) for x in elegidas]
        if self.variante and len(defecto) > k:
            corrido = defecto[self.variante:] + defecto[: self.variante]
            elegidas = corrido[:k]
            return [self.f(x) for x in (sorted(elegidas, key=defecto.index) if ordenar else elegidas)]
        return [self.f(x) for x in defecto[:k]]

    def cierre(self, defecto: str) -> str:
        if self.p.get("cierre_fijo") and not self.variante:
            return self.p["cierre_fijo"]
        if self.variante and self.dominio:
            cierres = banco.DOMINIOS[self.dominio]["cierres"]
            return cierres[(self.variante - 1) % len(cierres)]
        return defecto

    def f(self, s: str) -> str:
        if re.match(r"^[a-záéíóúñ]+(?:ar|er|ir)\b", self.tema):
            # Tema verbal («cuidar a mi perro»): «de/en {tema}» pasa a «para/al {tema}».
            s = re.sub(r"\bde (<b>)?\{tema\}", r"para \1{tema}", s or "")
            s = re.sub(r"\ben (<b>)?\{tema\}", r"al \1{tema}", s)
        t = re.sub(r"\{(tema|Tema|lugar|A|B|n)\}", lambda m: self.vars[m.group(1)], s or "")
        return re.sub(r"\b([Dd]e|[Aa]) el\b", lambda m: ("del" if m.group(1).lower() == "de" else "al") if m.group(1).islower() else ("Del" if m.group(1) == "De" else "Al"), t)

    def escena(self, tipo: str, textos: dict, *, rol: str = "cuerpo", p5: str | None = "__rol__", tres: str | None = None,
               datos: dict | None = None, voz: str = "", minimo: float = 3.0, fija: bool = False, abajo: bool = False) -> dict:
        self.cuenta += 1
        return {
            "id": f"e{self.cuenta}", "tipo": tipo, "textos": textos,
            "p5": self.vis.get(rol) if p5 == "__rol__" else p5, "tres": tres, "datos": datos or {},
            "voz": plano(voz), "min": round(minimo, 2), "fija": fija, "abajo": abajo,
            "semilla": (self.p.get("semilla", 1) + self.cuenta * 7919) % 2_147_483_647,
        }


def _lee(texto: str) -> float:
    """Segundos para leer un texto en pantalla con calma."""
    return 1.4 + len(plano(texto)) / 15.0


def _par(item: str) -> tuple[str, str]:
    if "|" in item:
        a, b = item.split("|", 1)
        return a.strip(), b.strip()
    return item.strip(), ""


def _cierre(c: Contexto, titulo: str, texto: str, rol: str = "cierre", tres: str | None = None, abajo: bool = False) -> dict:
    p = c.p
    contacto = " · ".join(x for x in (p.get("url"), p.get("telefono"), p.get("usuario")) if x)
    t = {"titulo": c.f(titulo), "texto": c.f(texto), "url": contacto}
    return c.escena("cierre", t, rol=rol, tres=tres, abajo=abajo, voz=_une(t["titulo"], t["texto"]), minimo=max(3.2, _lee(t["titulo"] + t["texto"]) * 0.8))


# ── Familias ────────────────────────────────────────────────────────────────
def tutorial(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    k = c.p.get("n") or len(d.get("pasos", [])) or 4
    fijos = c.p.get("pasos_fijos") or c.p.get("items")
    pasos = [_par(x) for x in fijos or []] or [_par(x) for x in c.contenido("pasos", d.get("pasos", []), k, ordenar=True)]
    if c.p.get("n") and not fijos:
        base = list(pasos)
        while len(pasos) < c.p["n"]:
            pasos.append((f"Paso {len(pasos) + 1}", f"Escribe aquí el paso {len(pasos) + 1} de {c.tema}."))
        pasos = pasos[: c.p["n"]] if c.p["n"] <= len(base) or len(pasos) > c.p["n"] else pasos
    c.vars["n"] = str(len(pasos))
    titulo = c.titulo(d.get("titulo", "{Tema}"))
    escenas = [c.escena("portada", {"kicker": c.f(d.get("kicker", "TUTORIAL")), "titulo": titulo, "chips": [t for t, _ in pasos][:6]},
                        rol="portada", tres=c.idea["tres"], voz=f"{plano(titulo)}. En {len(pasos)} pasos.", minimo=3.6)]
    for i, (t, x) in enumerate(pasos, 1):
        escenas.append(c.escena("paso", {"num": str(i), "titulo": t, "texto": x}, datos={"n": len(pasos), "i": i - 1, "pose": d.get("pose")},
                                voz=f"Paso {i}. {t}. {x}", minimo=_lee(t + " " + x)))
    escenas.append(_cierre(c, c.cierre(d.get("cierre_titulo", "¡Listo!")), d.get("cierre_texto", "")))
    return escenas


def top(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    k = c.p.get("n") or d.get("n") or len(d.get("items", []))
    slot = SLOT_TOP.get(c.idea["id"], "consejos")
    if c.idea["id"] in ("top-10", "top-ranking", "pro-antes-despues", "pro-menu", "fra-presentacion", "top-lugares", "top-animales", "edu-comparacion"):
        slot = None  # su contenido es propio de la idea
    defecto = d.get("items", [])
    items = [_par(x) for x in c.p.get("items") or []] or [_par(x) for x in (c.contenido(slot, defecto, min(k, 6)) if slot else [c.f(x) for x in defecto])]
    if c.p.get("n") and not c.p.get("items"):
        while len(items) < c.p["n"]:
            items.append((f"Opción {len(items) + 1}", f"Escribe aquí la opción {len(items) + 1}."))
    n = min(len(items), k or len(items)) if not c.p.get("items") else len(items)
    items = items[-n:] if c.idea["id"] in ("top-10", "top-ranking") else items[:n]
    c.vars["n"] = str(n)
    titulo = c.titulo(d.get("titulo", "Top {n}: <b>{tema}</b>"))
    escenas = [c.escena("portada", {"kicker": c.f(d.get("kicker", "TOP")), "titulo": titulo, "chips": []},
                        rol="portada", tres=c.idea["tres"], voz=plano(titulo), minimo=3.4)]
    descendente = c.idea["id"] in ("top-10", "top-ranking")
    for i, (t, x) in enumerate(items):
        num = n - i if descendente else i + 1
        escenas.append(c.escena("puesto", {"puesto": f"#{num}" if c.idea["familia"] == "top" and c.idea["categoria"] in ("top",) else str(num), "titulo": t, "texto": x},
                                voz=f"{'Número ' + str(num) + '. ' if descendente else ''}{t}. {x}", minimo=_lee(t + " " + x)))
    escenas.append(_cierre(c, c.cierre(d.get("cierre_titulo", "¿Cuál es tu favorito?")), d.get("cierre_texto", "")))
    return escenas


def _pose(palabra: str, defecto: str = "actuar") -> str:
    w = palabra.lower()
    return next((p for patron, p in POSES if re.search(patron, w)), defecto)


def _emocion(palabra: str) -> str:
    w = palabra.lower()
    return next((e for patron, e in EMOCIONES if re.search(patron, w)), "feliz")


def mimica(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    emociones = c.idea["vis"].get("cuerpo") == "carita"
    if c.p.get("banco"):
        banco = [tuple(x) for x in c.p["banco"]]
    elif c.p.get("items"):
        banco = [(w, _emocion(w) if emociones else _pose(w)) for w in c.p["items"]]
    elif c.variante and not emociones:
        cat = semantica.categoria_mimica(c.consulta, MIMICA_IDEA.get(c.idea["id"], "acciones"))
        if c.variante == 2 and cat == MIMICA_IDEA.get(c.idea["id"], "acciones"):
            cat = "casa" if cat != "casa" else "acciones"
        banco = list(globals()["banco"].MIMICA[cat])
        c.rng.shuffle(banco)
        c.estilo = cat.capitalize()
        banco = banco[: len(d.get("banco", [])) or 5]
    else:
        banco = list(d.get("banco", []))
        c.rng.shuffle(banco)
    banco = banco[: min(8, c.p.get("n") or len(banco))]
    s = int(d.get("segundos", 8))
    titulo = c.titulo(d.get("titulo", "Mímica"))
    escenas = [c.escena("portada", {"kicker": "MÍMICA · " + d.get("categoria", "").upper(), "titulo": titulo,
                                    "chips": ["Sin hablar", f"{s} s por ronda", f"{len(banco)} rondas"]},
                        rol="portada", voz="Mímica. Una persona actúa sin hablar y los demás adivinan.", minimo=4.0)]
    for i, (palabra, gesto) in enumerate(banco, 1):
        datos = {"emocion": gesto} if emociones else {"pose": gesto}
        escenas.append(c.escena("mimica", {"ronda": f"Ronda {i}", "categoria": d.get("categoria", ""), "palabra": palabra, "segundos": s},
                                datos=datos, minimo=s + 2.6, fija=True))
    escenas.append(_cierre(c, c.cierre("¿Cuántas <b>adivinaste</b>?"), "Juega otra ronda con tus propias palabras."))
    return escenas


def cancion(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    bpm = BPM.get(c.p.get("mood") or c.idea["musica"], 96)
    if c.variante and not c.p.get("letra"):
        tema_v = semantica.tema_de_versos(c.consulta, VERSOS_IDEA.get(c.idea["id"], "alegria"))
        coplas = list(banco.VERSOS[tema_v])
        c.rng.shuffle(coplas)
        e1 = [c.f(x) for par in coplas[:2] for x in par]
        e2 = [c.f(x) for par in coplas[2:4] for x in par]
        coros = banco.CORO[tema_v]
        d = dict(d, estrofas=[e1, e2], coro=coros[(c.variante - 1) % len(coros)])
        c.estilo = {"alegria": "Alegre", "amor": "Romántica", "superacion": "De lucha", "fiesta": "De fiesta", "calma": "Suave", "fe": "De fe"}[tema_v]
    linea = 8 * 60 / bpm
    if c.p.get("letra"):
        estrofas = c.p["letra"]
        vistas, secciones = {}, []
        for e in estrofas:
            clave = "|".join(e).lower()
            secciones.append((e, clave in vistas))
            vistas[clave] = True
        if not any(coro for _, coro in secciones) and len(secciones) > 1:
            secciones = [(e, i == len(secciones) - 1) for i, (e, _) in enumerate(secciones)]
    else:
        est = [[c.f(x) for x in e] for e in d.get("estrofas", [])]
        coro = [c.f(x) for x in d.get("coro", [])]
        orden = [(est[0], False), (coro, True)]
        if len(est) > 1:
            orden += [(est[1], False), (coro, True)]
        meta = c.p.get("duracion") or c.idea["duracion"]
        secciones, total = [], linea * 2
        for e, es_coro in orden:
            if secciones and total + len(e) * linea > meta + linea * 2:
                break
            secciones.append((e, es_coro))
            total += len(e) * linea
    titulo = c.titulo(d.get("titulo", "{Tema}"))
    escenas = [c.escena("portada", {"kicker": "♪ CANCIÓN", "titulo": titulo, "chips": ["Letra en pantalla", f"{bpm} BPM"]},
                        rol="portada", minimo=linea * 2, fija=True)]
    n_est = 0
    for lineas, es_coro in secciones:
        if not es_coro:
            n_est += 1
        escenas.append(c.escena("letra", {"etiqueta": "Coro" if es_coro else f"Estrofa {n_est}", "lineas": lineas, "coro": es_coro, "linea": round(linea, 4)},
                                minimo=len(lineas) * linea, fija=True))
    escenas.append(c.escena("cierre", {"titulo": "♪ <b>Fin</b>", "texto": "Letra y pista hechas en local.", "url": ""}, rol="cierre", minimo=linea, fija=True))
    for e in escenas:
        e["datos"]["bpm"] = bpm
    return escenas


def novela(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    if c.p.get("items"):
        dialogos = [("A" if i % 2 == 0 else "B", x) for i, x in enumerate(c.p["items"])]
    elif c.p.get("dialogos"):
        dialogos = [tuple(x) for x in c.p["dialogos"]]
    elif c.variante:
        genero = GENERO_NOVELA.get(c.idea["id"], "drama")
        bloques = list(banco.DIALOGOS[genero])
        inicio = c.variante % len(bloques)
        elegidos = (bloques[inicio:] + bloques[:inicio])[:3]
        dialogos = [(q, c.f(x)) for b in elegidos for q, x in b]
    else:
        dialogos = [(q, c.f(x)) for q, x in d.get("dialogos", [])]
    tres = c.idea["tres"]
    chat = bool(d.get("estilo_chat"))
    escenas = [c.escena("capitulo", {"kicker": "EPISODIO 1" if chat else "CAPÍTULO 1", "titulo": c.titulo("{Tema}"), "lugar": c.vars["lugar"]},
                        rol="portada", tres=tres, voz=f"Capítulo uno. {c.vars['Tema']}.", minimo=3.8)]
    narr = c.p.get("narracion_fija") or c.f(d.get("narracion", ""))
    if narr:
        escenas.append(c.escena("narracion", {"texto": narr, "lugar": c.vars["lugar"].upper() if not chat else ""}, tres=tres,
                                voz=narr, minimo=_lee(narr) + 0.6))
    for i, (quien, texto) in enumerate(dialogos):
        nombre = c.vars[quien]
        escenas.append(c.escena("dialogo", {"nombre": nombre, "texto": texto, "lado": "izq" if quien == "A" else "der", "chat": chat},
                                datos={"hablante": quien}, voz=texto, minimo=_lee(texto) + 0.3))
    giro = c.p.get("giro_fijo") or c.f(d.get("giro", ""))
    if giro:
        escenas.append(c.escena("giro", {"texto": giro}, voz=giro, minimo=_lee(giro) + 0.8))
    escenas.append(_cierre(c, c.cierre(d.get("cierre_titulo", "Continuará…")), "", tres=tres))
    return escenas


# Portada de cada tipo de cuento: rótulo y frase de entrada.
PORTADA_CUENTO = {
    "cue-biblia": ("HISTORIA DE LA BIBLIA", "Hace mucho tiempo…"), "cue-leyenda": ("LEYENDA", "Cuentan los abuelos…"),
    "cue-fabula": ("FÁBULA", "Había una vez…"), "cue-mito": ("MITO DE ORIGEN", "Al principio de todo…"),
    "cue-dormir": ("CUENTO PARA DORMIR", "Había una vez…"),
}
# Fondos tranquilos para la portada: con edificios o gráficos detrás, el título no se lee.
FONDOS_PORTADA = {"estrellas", "bokeh", "particulas", "ondas", "mar", "lluvia", "corazones", "notas", "papel"}


def cuento(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    partes = [tuple(x) for x in c.p.get("partes") or []] or [(x, None) for x in c.p.get("items") or []] or [(c.f(t), v) for t, v in d.get("partes", [])]
    titulo = c.titulo("{Tema}")
    rotulo, entrada = PORTADA_CUENTO.get(c.idea["id"], ("CUENTO", "Había una vez…"))
    # Cuentos con personajes 3D (recetario/puesta.py): la puesta viene del escenario o se arma aquí con las partes.
    pz = c.p.get("puesta")
    if pz is None and partes and not c.p.get("sin_3d"):
        from backlot.local.recetario import puesta
        if c.idea["id"] in puesta.IDEAS:
            pz = puesta.de_partes(c.idea["id"], plano(titulo), c.tema, [t for t, _ in partes],
                                  c.p.get("moraleja_fija") or c.f(d.get("moraleja", "")), int(c.p.get("variacion") or 0))
    if pz:
        return _cuento_3d(c, pz, partes, titulo, rotulo, entrada)
    primero = partes[0][1] if partes and partes[0][1] else "estrellas"
    escenas = [c.escena("portada", {"kicker": rotulo, "titulo": titulo, "sub": entrada, "chips": []},
                        rol="portada", p5=primero if primero in FONDOS_PORTADA else "estrellas", voz=f"{titulo}.", minimo=3.6)]
    for texto, vis in partes:
        escenas.append(c.escena("narracion", {"texto": texto, "lugar": ""}, p5=vis or "bosque", voz=texto, minimo=_lee(texto) + 0.8))
    moraleja = c.p.get("moraleja_fija") or c.f(d.get("moraleja", ""))
    if moraleja:
        escenas.append(c.escena("cita", {"lineas": [moraleja], "autor": "", "comillas": False}, p5="particulas", voz=moraleja, minimo=_lee(moraleja) + 0.6))
    escenas.append(c.escena("cierre", {"titulo": "<b>Fin</b>", "texto": "", "url": ""}, p5="estrellas", minimo=2.6))
    return escenas


def _cuento_3d(c: Contexto, pz: dict, partes: list, titulo: str, rotulo: str, entrada: str) -> list[dict]:
    """Cuento con personajes 3D: portada sobre la primera toma, una escena 3D por parte (la narración es el texto de la
    parte), la tarjeta del versículo (RVR1960 si está en frase.json; si no, la moraleja) y el cierre sobre la última toma."""
    from backlot.local.escenas import gramatica as G
    from backlot.local.recetario import puesta
    c.puesta = pz
    datos = [puesta.datos_toma(pz, i) for i in range(len(pz["tomas"]))]
    reparto = pz["reparto"]
    vistos: list[str] = []
    for t in pz["tomas"]:
        for x in t["personas"]:
            nombre = (reparto.get(x["ref"]) or {}).get("nombre") or ""
            if nombre and x.get("como") != "fuera" and not nombre.startswith(("la gente", "los ", "las ", "un ", "una ")) and nombre not in vistos:
                vistos.append(nombre)
    chips = [re.sub(r"^(?:el|la)\s+", "", n)[:1].upper() + re.sub(r"^(?:el|la)\s+", "", n)[1:] for n in vistos[:3]]

    def pieza(tipo: str, textos: dict, d: dict, voz: str = "", minimo: float = 3.0, extra: dict | None = None) -> dict:
        return c.escena(tipo, textos, p5=None, tres="escena", datos={"escena": dict(d), **(extra or {})}, voz=voz, minimo=minimo, abajo=True)

    escenas = [pieza("portada", {"kicker": rotulo, "titulo": titulo, "sub": entrada, "chips": chips}, datos[0], voz=f"{plano(titulo)}.", minimo=3.6)]
    anterior = None
    for i, (texto, _vis) in enumerate(partes):
        k = min(i, len(datos) - 1)
        t = pz["tomas"][k]
        lugar = puesta.D.LUGAR_NOMBRE.get(t["lugar"], "")
        lugar = re.sub(r"^(?:el|la|los|las)\s+", "", lugar)
        rot = (lugar + (f" · {G.ETIQUETA_MOMENTO[datos[k]['momento']]}" if datos[k]["momento"] != "dia" else "")).upper()
        resumen_toma = {"lugar": t["lugar"], "personas": [{"ref": x["ref"], "gesto": x.get("gesto"), "como": x.get("como")} for x in t["personas"]],
                        "animales": [{"tipo": a["tipo"], "cantidad": a.get("cantidad", 1), "como": a.get("como")} for a in t["animales"]],
                        "dialogo": t.get("dialogo") or []}
        escenas.append(pieza("narracion", {"texto": texto, "lugar": rot if rot != anterior else ""}, datos[k], voz=texto,
                             minimo=_lee(texto) + 0.8, extra={"puesta": resumen_toma}))
        anterior = rot
    moraleja = c.p.get("moraleja_fija") or c.f(c.idea["datos"].get("moraleja", ""))
    verso = puesta.versiculo(pz.get("referencia") or "") if c.idea["id"] == "cue-biblia" else None
    if verso:
        lineas, autor = verso
        texto_v = " ".join(lineas)
        escenas.append(c.escena("cita", {"lineas": lineas, "autor": autor, "comillas": True}, p5="particulas", voz=f"{texto_v} {autor}.",
                                minimo=_lee(texto_v) + 1.0))
    elif moraleja:
        escenas.append(c.escena("cita", {"lineas": [moraleja], "autor": "", "comillas": False}, p5="particulas", voz=moraleja, minimo=_lee(moraleja) + 0.6))
    escenas.append(pieza("cierre", {"titulo": "<b>Fin</b>", "texto": "", "url": ""}, datos[-1], minimo=2.6))
    return escenas


def render(c: Contexto) -> list[dict]:
    from backlot.local import modelos3d
    d = c.idea["datos"]
    modelo = c.p.get("modelo3d")
    tres = modelos3d.visual(modelo) or c.idea["tres"]
    aspecto = dict(c.p.get("aspecto") or {})
    # Solo lo que puede moverse se mueve: el auto rueda, el avión y el dron vuelan, el barco navega, el cohete despega.
    puede = {"auto": ("rodar",), "avion": ("volar",), "dron": ("volar", "despegar"), "barco": ("navegar",), "cohete": ("despegar", "volar")}
    pedida = aspecto.pop("accion", None)
    if tres == "objeto" and modelo in puede and (pedida or aspecto.get("via")):
        aspecto["accion"] = pedida if pedida in puede[modelo] else puede[modelo][0]
    else:
        aspecto.pop("via", None)
    if aspecto.get("p5"):
        c.vis["cuerpo"] = aspecto["p5"]  # el entorno pedido se ve detrás del objeto
    rasgos = [_par(x) for x in c.p.get("items") or []] or [_par(x) for x in c.contenido("beneficios", d.get("rasgos", []), len(d.get("rasgos", [])) or 3)]
    marca = re.split(r"\s+(?:con|en|de|para|frente|junto)\s+", c.vars["Tema"])[0][:18]
    datos = {"marca": marca, "aspecto": aspecto}
    if tres == "objeto":
        datos["modelo"] = modelo
    escenas = [c.escena("portada", {"kicker": "PRESENTAMOS", "titulo": c.titulo("<b>{Tema}</b>"), "chips": []},
                        tres=tres, datos=datos, abajo=True, voz=c.vars["Tema"], minimo=3.6)]
    for t, x in rasgos:
        if not t:
            continue
        escenas.append(c.escena("rasgo", {"titulo": t, "texto": x}, tres=tres, datos=datos, abajo=True, voz=f"{t}. {x}", minimo=max(3.0, _lee(t + x))))
    if c.p.get("precio"):
        escenas.append(_precio(c, tres=tres, abajo=True))
    escenas.append(_cierre(c, c.cierre(c.idea["datos"].get("cta", "Pídelo <b>hoy</b>")), "", rol="cuerpo", tres=tres, abajo=True))
    for e in escenas:
        e["datos"].update(datos)
    return escenas


def _precio(c: Contexto, tres: str | None = None, abajo: bool = False) -> dict:
    p = c.p
    ahora = float(p["precio"])
    antes = round(ahora / (1 - p["descuento"] / 100), 2) if p.get("descuento") else None
    textos = {"etiqueta": "PRECIO ESPECIAL" if antes else "PRECIO", "valor": ahora, "pre": p.get("moneda", "S/ "), "suf": "",
              "dec": 2 if ahora % 1 else 0, "antes": f"{p.get('moneda', 'S/ ')}{antes:.2f}" if antes else ""}
    return c.escena("cifra", textos, rol="cuerpo", tres=tres, abajo=abajo,
                    voz=f"A solo {textos['pre'].strip().replace('S/', '')} {ahora:g} soles." if textos["pre"].startswith("S/") else f"A solo {ahora:g}.", minimo=3.6)


def promo(c: Contexto) -> list[dict]:
    d, p = c.idea["datos"], c.p
    gancho = c.titulo(d.get("gancho", "<b>{Tema}</b>"))
    chips = [x for x in (p.get("fecha"), p.get("lugar")) if x]
    escenas = [c.escena("portada", {"kicker": c.idea["nombre"].upper(), "titulo": gancho, "chips": chips}, rol="portada",
                        voz=plano(gancho), minimo=3.2)]
    beneficios = p.get("items") or c.contenido("beneficios", d.get("beneficios", []), 3)
    for b in beneficios[:4]:
        escenas.append(c.escena("frase", {"texto": b}, voz=b, minimo=max(2.2, _lee(b) * 0.8)))
    if d.get("cuenta"):
        escenas.append(c.escena("cuenta", {"etiqueta": "FALTAN", "segundos": int(d["cuenta"])}, p5="reloj", minimo=int(d["cuenta"]) + 1.2, fija=True))
    if p.get("precio"):
        escenas.append(_precio(c))
    elif p.get("descuento") or d.get("descuento"):
        pct = p.get("descuento") or d.get("descuento")
        escenas.append(c.escena("cifra", {"etiqueta": "DE DESCUENTO", "valor": pct, "pre": "-", "suf": " %", "dec": 0, "antes": ""},
                                voz=f"{pct} por ciento de descuento.", minimo=3.2))
    cierre = _cierre(c, c.cierre(d.get("cta", "¡Te esperamos!")), p.get("fecha") or "")
    escenas.append(cierre)
    return escenas


def _cifra_de(item: str) -> tuple | None:
    m = re.match(r"\s*([^\d-]*)(-?\d[\d.,]*)\s*(%|k|mil)?\s*(.*)", item)
    if not m:
        return None
    pre, num, suf, etiqueta = m.groups()
    valor = float(num.replace(".", "").replace(",", ".")) if num.count(".") > 1 or ("," in num) else float(num)
    if suf in ("k", "mil"):
        valor *= 1000
        suf = ""
    return valor, pre.strip() + (" " if pre.strip() else ""), (" %" if suf == "%" else ""), etiqueta.strip() or "—"


def datos(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    cifras = [tuple(x) for x in c.p.get("cifras") or []] or [x for x in (_cifra_de(i) for i in c.p.get("items") or []) if x] or list(d.get("cifras", []))
    titulo = c.titulo(d.get("titulo", "{Tema} en cifras"))
    escenas = [c.escena("portada", {"kicker": "EN NÚMEROS", "titulo": titulo, "chips": []}, rol="portada", voz=plano(titulo), minimo=3.2)]
    for valor, pre, suf, etiqueta in cifras:
        dec = 1 if valor % 1 else 0
        escenas.append(c.escena("cifra", {"etiqueta": etiqueta.upper(), "valor": valor, "pre": pre, "suf": suf, "dec": dec, "antes": ""},
                                voz=f"{pre}{valor:g}{suf.replace('%', ' por ciento')} {etiqueta}.", minimo=3.4))
    escenas.append(c.escena("frase", {"texto": "La <b>tendencia</b>"}, p5="grafico", datos={"valores": [v for v, *_ in cifras]},
                            voz="Así se ve la tendencia.", minimo=4.0))
    escenas.append(_cierre(c, c.cierre("Gracias por <b>ser parte</b>"), ""))
    return escenas


def _aritmetica(c: Contexto, n: int) -> list[tuple[str, list[str], int]]:
    salida = []
    for _ in range(n):
        a, b = c.rng.randint(3, 12), c.rng.randint(2, 12)
        op = c.rng.choice(["+", "−", "×"])
        r = a + b if op == "+" else (a - b if op == "−" else a * b)
        if op == "−" and r < 0:
            a, b, r = b, a, b - a
        malas = {r + 1, r - 1, r + 2, r + 10, r - 2} - {r}
        ops = [r] + c.rng.sample(sorted(malas), 2)
        c.rng.shuffle(ops)
        salida.append((f"¿Cuánto es {a} {op} {b}?", [str(x) for x in ops], ops.index(r)))
    return salida


def quiz(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    if c.p.get("preguntas"):
        pq = c.p["preguntas"]
    elif d.get("generar") == "aritmetica":
        pq = _aritmetica(c, c.p.get("n") or 5)
    else:
        pq = list(d.get("preguntas", []))
    pq = pq[: c.p.get("n") or len(pq)]
    s = int(d.get("segundos", 6))
    escenas = [c.escena("portada", {"kicker": "QUIZ", "titulo": c.titulo("¿Cuánto sabes de <b>{tema}</b>?"),
                                    "chips": [f"{len(pq)} preguntas", f"{s} s cada una"]}, rol="portada",
                        voz=f"¿Cuánto sabes de {c.tema}? {len(pq)} preguntas.", minimo=3.6)]
    for i, (pregunta, opciones, correcta) in enumerate(pq, 1):
        escenas.append(c.escena("pregunta", {"num": f"Pregunta {i}", "pregunta": pregunta, "opciones": opciones, "correcta": correcta, "segundos": s},
                                voz=pregunta, minimo=s + 2.8, fija=True))
    escenas.append(_cierre(c, c.cierre("¿Cuántas <b>acertaste</b>?"), "Compártelo y reta a alguien."))
    return escenas


def frase(c: Contexto) -> list[dict]:
    d = c.idea["datos"]
    lineas = c.p.get("items") or [c.f(x) for x in d.get("lineas", [])]
    if c.idea["id"] == "fra-motivacional" and not c.p.get("items"):
        lexico = banco.DOMINIOS[c.dominio]["lexico"] if c.dominio else ""
        mejores = semantica.elegir(banco.FRASES, f"{c.consulta} {lexico}", 3, 0, diversidad=0.3, peso_orden=0.0)
        frase_elegida = mejores[c.variante % len(mejores)]
        lineas = [frase_elegida] if c.variante or c.dominio else lineas
        c.estilo = "Clásica" if not c.variante else f"Frase {c.variante + 1}"
    autor = c.p["autor"] if "autor" in c.p else d.get("autor", "")
    texto = " ".join(lineas)
    escenas = [c.escena("cita", {"lineas": lineas, "autor": autor, "comillas": c.idea["id"] == "pro-testimonio"}, rol="cuerpo",
                        voz=texto + (f". {autor}" if autor else ""), minimo=max(5.0, _lee(texto) + 1.5))]
    if any(c.p.get(k) for k in ("url", "telefono", "usuario")):
        escenas.append(_cierre(c, "", ""))
    return escenas


def _titulo_escena(texto: str, sup_actor: dict | None) -> str:
    """La frase de la persona como título («Un carro pasaba por la Panamericana al atardecer»), con el actor en negrita."""
    from backlot.local.reglas import _INTENCION
    t = re.split(r"[.;\n]", (texto or "").strip())[0]
    t = re.sub(_INTENCION, "", t, flags=re.I).strip(" ,:")
    t = re.sub(r"^(?:por favor\s+)?(?:(?:un|una)\s+)?(?:v[ií]deo|escena|animaci[oó]n|clip)(?:\s+animad[oa])?\s+(?:de|con|donde|en (?:el|la) que)\s+",
               "", t, flags=re.I)
    t = re.split(r",|\s+(?:en formato|vertical|horizontal|con voz|sin voz|con m[uú]sica|sin m[uú]sica|para (?:tiktok|reels|whatsapp|youtube))\b",
                 t, flags=re.I)[0]
    palabras = t.split()[:10]
    while palabras and palabras[-1].lower() in {"de", "del", "la", "el", "los", "las", "un", "una", "por", "en", "con", "y", "a", "al", "que"}:
        palabras.pop()
    t = " ".join(palabras).strip()
    if not t:
        return ""
    t = t[:1].upper() + t[1:]
    if sup_actor and sup_actor.get("nombre"):
        m = re.search(r"\b(?:(?:un|una|el|la|los|las|unos|unas|mi|su)\s+)?" + re.escape(sup_actor["nombre"]) + r"s?\b", t, re.I)
        if m:
            t = t[: m.start()] + "<b>" + t[m.start(): m.end()] + "</b>" + t[m.end():]
    return t


CIERRES_ESCENA = ["<b>Fin</b>", "Hasta la <b>próxima</b>", "Y así <b>termina</b>"]

# Tomas: un pedido con varias frases («Un carro cruza el desierto al atardecer. Luego llega a la playa.») se
# vuelve varias escenas 3D seguidas. Lo que una frase no dice (quién, dónde, cuándo) lo hereda de la anterior.
_LUEGO = r"(?:luego|despu[eé]s|m[aá]s tarde|al final|finalmente)\b"
_CORTE_TOMAS = re.compile(r"[.;!?\n]+|,?\s+y\s+(?=" + _LUEGO + r")|,\s*(?=" + _LUEGO + r")", re.I)
_LINEA_DE_CIERRE = re.compile(r"\b(?:termina|fin|final|acaba)\b", re.I)
MAX_TOMAS = 8
SEGUNDOS_POR_LINEA = 5.5  # lo que dura, con voz, una línea narrada (para decidir cuántas lleva cada toma)


def _frase_toma(f: str) -> str:
    """La frase de la persona lista para narrar: sin «quiero un video de» ni el formato, con mayúscula y punto."""
    from backlot.local.reglas import _INTENCION
    t = re.sub(_INTENCION, "", f, flags=re.I).strip(" ,:")
    t = re.sub(r"^(?:por favor\s+)?(?:(?:un|una)\s+)?(?:v[ií]deo|escena|animaci[oó]n|clip)(?:\s+animad[oa])?\s+(?:de|con|donde|en (?:el|la) que)\s+",
               "", t, flags=re.I)
    t = re.split(r"\s+(?:en formato|vertical|horizontal|con voz|sin voz|con m[uú]sica|sin m[uú]sica|para (?:tiktok|reels|whatsapp|youtube)"
                 r"|de \d+\s*(?:s|seg|segundos|min|minutos))\b", t, flags=re.I)[0].strip(" ,")
    if not t:
        return ""
    return t[:1].upper() + t[1:] + ("" if t[-1] in ".!?…" else ".")


def tomas(texto: str) -> list[dict]:
    """[{frase, t}] si el pedido trae dos o más tomas distintas; [] si es una sola escena (el caso de siempre)."""
    from backlot.local.escenas import gramatica as G
    from backlot.local.escenas import narracion, parser
    frases = [f.strip(" ,") for f in _CORTE_TOMAS.split(texto or "") if f and f.strip(" ,")]
    if len(frases) < 2:
        return []
    salida: list[dict] = []
    previa = None
    for f in frases:
        t = parser.interpretar(f)
        if not any((t.get("fuentes") or {}).get(k) in ("texto", "vecinos") for k in ("actor", "accion", "lugar", "momento")):
            continue  # «en formato vertical», «con música»: no describe una toma
        if previa:
            fu, v = t["fuentes"], narracion.valores(previa)
            antes = v["actor"] if fu.get("actor") == "defecto" else ""
            despues = " ".join(x for x in (v["por_lugar"] if fu.get("lugar") == "defecto" else "",
                                           v["momento"] if fu.get("momento") == "defecto" else "") if x)
            if antes or despues:  # «Luego llega a la playa» → «el carro luego llega a la playa al atardecer»
                t = parser.interpretar(f"{antes} {f} {despues}".strip())
            if (t["fuentes"].get("camara") != "texto" and t["actor"] == previa["actor"] and t["camara"] == previa["camara"]
                    and t["camara"] in G.CAMARA_ALT):
                t["camara"] = G.CAMARA_ALT[t["camara"]][0]  # mismo actor: otro plano, para que se note el corte
        salida.append({"frase": f, "t": t})
        previa = t
        if len(salida) >= MAX_TOMAS:
            break
    distintas = {tuple(x["t"][k] for k in ("actor", "accion", "lugar", "momento")) for x in salida}
    return salida if len(salida) >= 2 and len(distintas) >= 2 else []


def _escena_tomas(c: Contexto, lista: list[dict], base: dict) -> list[dict]:
    """Varias tomas: portada sobre la primera, la frase de la persona más líneas de narraciones.json en cada
    una (cuántas, según la duración), y cierre sobre la última. Cada tupla distinta es su propia escena 3D."""
    from backlot.local.escenas import gramatica as G
    from backlot.local.escenas import narracion, parser
    editada = "editada a mano" in (base.get("ajustes") or [])
    if editada:  # el editor cambia la primera toma; las demás siguen el texto
        lista = [{**lista[0], "t": base}] + lista[1:]
    n = len(lista)
    c.meta = float(max(c.idea["duracion"], 9 * n + 6))
    meta = float(c.p.get("duracion") or c.meta)
    por_toma = max(1, min(4, round((meta - 6) / n / SEGUNDOS_POR_LINEA)))
    semilla = int(c.p.get("semilla", 0)) + c.variante
    versiones = [parser.version(x["t"], c.variante) for x in lista]
    if c.variante:
        c.estilo = versiones[0][1]

    def pieza(tipo: str, t: dict, textos: dict, voz: str = "", minimo: float = 3.0) -> dict:
        return c.escena(tipo, textos, p5=None, tres="escena", datos={"escena": parser.datos_escena(t)}, voz=voz, minimo=minimo, abajo=True)

    primera = versiones[0][0]
    sup = primera.get("superficie") or {}
    sup_actor = sup.get("actor") if (sup.get("actor") or {}).get("id") == primera["actor"] else None
    titulo = "" if editada else _titulo_escena(lista[0]["frase"], sup_actor)
    if not titulo:
        v0 = narracion.valores(primera)
        titulo = f"<b>{v0['Un_actor']}</b> {v0['por_lugar']}"
    chips = list(dict.fromkeys(G.NOMBRE_ACTOR[t["actor"]][0].capitalize() for t, _ in versiones))[:2]
    chips += list(dict.fromkeys(re.sub(r"^(?:el|la|los|las)\s+", "", narracion.valores(t)["lugar"]).capitalize() for t, _ in versiones))[:2]
    escenas = [pieza("portada", primera, {"kicker": f"{n} ESCENAS ANIMADAS", "titulo": titulo, "chips": chips[:4]}, minimo=3.2)]
    anterior = None
    for i, (x, (t, _)) in enumerate(zip(lista, versiones)):
        ultima = i == n - 1
        propia = "" if (editada and i == 0) else _frase_toma(x["frase"])
        extra: list[str] = []
        for k in range(6):
            ls, _ = narracion.lineas(t, semilla + i + k)
            # La primera línea de cada variante repite la frase de la persona; si no hay frase propia, va primero.
            for linea in (ls if not propia and not extra else ls[1:]):
                if linea not in extra and (ultima or not _LINEA_DE_CIERRE.search(linea)):
                    extra.append(linea)
        lineas = ([propia] if propia else []) + [l for l in extra if l != propia]
        v = narracion.valores(t)
        lugar = re.sub(r"^(?:el|la|los|las)\s+", "", v["lugar"])
        rotulo = (lugar + (f" · {G.ETIQUETA_MOMENTO[t['momento']]}" if t["momento"] != "dia" else "")).upper()
        for j, linea in enumerate(lineas[:por_toma]):
            nuevo = rotulo != anterior and j == 0
            escenas.append(pieza("narracion", t, {"texto": linea, "lugar": rotulo if nuevo else ""}, voz=linea, minimo=_lee(linea) + 0.8))
        anterior = rotulo
    contacto = " · ".join(x for x in (c.p.get("url"), c.p.get("telefono"), c.p.get("usuario")) if x)
    escenas.append(pieza("cierre", versiones[-1][0], {"titulo": CIERRES_ESCENA[c.variante % len(CIERRES_ESCENA)], "texto": "", "url": contacto},
                         minimo=2.6))
    return escenas


def escena(c: Contexto) -> list[dict]:
    """Escena animada: portada, 2–3 líneas narradas (datos/narraciones.json) y cierre, todas sobre la misma
    escena 3D (misma tupla → la plantilla la arma una vez y el tiempo corre seguido). Con varias frases, tomas."""
    from backlot.local.escenas import gramatica as G
    from backlot.local.escenas import narracion, parser
    base = c.p.get("escena") or parser.interpretar(c.texto or c.tema)
    lista = tomas(c.texto or "")
    if lista:
        return _escena_tomas(c, lista, base)
    t, etiqueta = parser.version(base, c.variante)
    if c.variante:
        c.estilo = etiqueta
    vals = narracion.valores(t)
    lineas, _ = narracion.lineas(t, int(c.p.get("semilla", 0)) + c.variante)
    sup = t.get("superficie") or {}
    sup_actor = sup.get("actor") if (sup.get("actor") or {}).get("id") == t["actor"] else None
    # La frase de la persona va de título solo si la escena es la suya (si se ajustó, el título describe lo que se ve).
    titulo = _titulo_escena(c.texto, sup_actor) if not c.variante and not base.get("ajustes") else ""
    if not titulo and c.variante == 2 and t["momento"] != "dia":
        titulo = f"{vals['Lugar']} <b>{vals['momento']}</b>"
    if not titulo:
        titulo = f"<b>{vals['Un_actor']}</b> {vals['por_lugar']}" + (f" {vals['momento']}" if vals["momento"] else "")
    nombre_actor = (sup_actor or {}).get("nombre") or G.NOMBRE_ACTOR[t["actor"]][0]
    nombre_lugar = re.sub(r"^(?:el|la|los|las)\s+", "", vals["lugar"])
    chips = [nombre_actor[:1].upper() + nombre_actor[1:], nombre_lugar[:1].upper() + nombre_lugar[1:], G.ETIQUETA_MOMENTO[t["momento"]]]
    rotulo = (nombre_lugar + (f" · {G.ETIQUETA_MOMENTO[t['momento']]}" if t["momento"] != "dia" else "")).upper()
    datos_3d = parser.datos_escena(t)

    def pieza(tipo: str, textos: dict, voz: str = "", minimo: float = 3.0) -> dict:
        return c.escena(tipo, textos, p5=None, tres="escena", datos={"escena": dict(datos_3d)}, voz=voz, minimo=minimo, abajo=True)

    escenas = [pieza("portada", {"kicker": "ESCENA ANIMADA", "titulo": titulo, "chips": chips}, minimo=3.2)]
    for i, linea in enumerate(lineas):
        escenas.append(pieza("narracion", {"texto": linea, "lugar": rotulo if i == 0 else ""}, voz=linea, minimo=_lee(linea) + 0.8))
    contacto = " · ".join(x for x in (c.p.get("url"), c.p.get("telefono"), c.p.get("usuario")) if x)
    escenas.append(pieza("cierre", {"titulo": CIERRES_ESCENA[c.variante % len(CIERRES_ESCENA)], "texto": "", "url": contacto}, minimo=2.6))
    return escenas


ORDEN_ROTULOS = ("kicker", "titulo", "rotulo", "vinetas", "cifra", "url")


def cine(c: Contexto) -> list[dict]:
    """Cine (backlot/local/cine, contrato CINE.md): cada toma es una escena con tres «cine» y datos.cine
    (lugar, luz, beat, personajes, cámara, diálogo, visemas). Los textos llevan los subtítulos con el nombre
    de quien habla; la voz, el diálogo seguido. Lo compone narrativa.py sin IA, o sale del JSON de DeepSeek."""
    from backlot.local.cine import narrativa
    p = c.p
    if p.get("cine_fijo"):
        plan_cine, _ = narrativa.desde_json(p["cine_fijo"], c.texto, semilla=p.get("semilla"), duracion=p.get("duracion"))
    else:
        precio = f"{p.get('moneda') or 'S/ '}{p['precio']}" if p.get("precio") else ""
        contacto = " · ".join(x for x in (p.get("telefono"), p.get("url"), p.get("usuario")) if x)
        plan_cine = narrativa.componer(c.texto or c.tema, tipo_defecto=c.idea["datos"].get("tipo"), variante=c.variante,
                                       duracion=p.get("duracion"), semilla=p.get("semilla"), contacto=contacto, precio=precio)
    c.cine = plan_cine
    tema = re.sub(r"<[^>]+>", "", plan_cine["biblia"].get("tema") or "") or c.tema
    c.tema, c.vars["tema"], c.vars["Tema"] = tema, tema, tema[:1].upper() + tema[1:]
    if c.variante:
        c.estilo = plan_cine["etiqueta"]
    escenas = []
    for ec in plan_cine["escenas"]:
        ec = dict(ec)
        rotulos = ec.pop("rotulos", None) or {}
        textos = {k: rotulos[k] for k in ORDEN_ROTULOS if rotulos.get(k)}
        textos["nombre"] = ""
        textos["subtitulos"] = narrativa.subtitulos(ec, plan_cine["biblia"])
        escenas.append(c.escena("cine", textos, p5=c.vis.get("cuerpo"), tres="cine", datos={"cine": ec}, voz=narrativa.voz_de(ec),
                                minimo=narrativa.minimo(ec), abajo=True))
    return escenas


def cine_finalizar(plan: dict) -> dict:
    """Después de armar o editar un plan de cine: voz y subtítulos desde el diálogo, tiempos, visemas estimados
    y las 10 revisiones del validador (las seguras se aplican solas). Deja plan["validacion"]."""
    from backlot.local.cine import labios, narrativa, validar
    for e in plan["escenas"]:
        if (e.get("datos") or {}).get("cine"):
            narrativa.sincronizar(e, plan["biblia"])
    cronometrar(plan)
    for e in plan["escenas"]:
        labios.estimar(e)
    plan["validacion"] = validar.validar(plan)
    plan["validacion_resumen"] = validar.resumen(plan["validacion"])
    return plan


FAMILIAS = {"tutorial": tutorial, "top": top, "mimica": mimica, "cancion": cancion, "novela": novela, "cuento": cuento,
            "render": render, "promo": promo, "datos": datos, "quiz": quiz, "frase": frase, "escena": escena, "cine": cine}


def cronometrar(plan: dict, voces: dict[str, float] | None = None) -> dict:
    """Pone inicio y duración: lo que pide el texto, la voz y la meta de duración."""
    if plan.get("familia") == "editorial":
        return plan  # cortes fijos en inicio de compás (editorial.PLANOS)
    voces = voces or {}
    escenas = plan["escenas"]
    for e in escenas:
        e["dur"] = max(e["min"], voces.get(e["id"], 0) + (0.9 if voces.get(e["id"]) else 0))
    meta = plan.get("meta")
    flexibles = [e for e in escenas if not e["fija"] and not voces.get(e["id"])]
    if meta and flexibles:
        fijo = sum(e["dur"] for e in escenas if e not in flexibles)
        actual = sum(e["dur"] for e in flexibles)
        if actual > 0:
            factor = max(0.8, min(2.2, (meta - fijo) / actual))
            for e in flexibles:
                e["dur"] = round(e["dur"] * factor, 2)
    t = 0.0
    for e in escenas:
        e["inicio"] = round(t, 3)
        e["dur"] = round(e["dur"], 3)
        t += e["dur"]
    plan["duracion"] = round(t, 3)
    return plan


def planear(idea_id: str, p: dict, texto: str = "", variante: int = 0) -> dict:
    idea = POR_ID[idea_id]
    if idea["familia"] == "editorial":
        from backlot.local import editorial
        return editorial.planear(idea, p, texto)
    paleta_nombre = p.get("paleta") or (PALETA_ALT[idea["paleta"]][variante - 1] if variante else idea["paleta"])
    mood = p.get("mood") or (MOOD_ALT.get(idea["musica"], idea["musica"]) if variante == 2 else idea["musica"])
    # Cámara por texto (camara_texto.py): las frases de cámara del pedido no llegan al parser de la escena; su pista va a las escenas 3D.
    pista_camara = None
    if idea["familia"] in ("escena", "cine"):
        from backlot.local import camara_texto
        texto_3d, pista_camara = camara_texto.del_pedido(texto)
    c = Contexto(idea, dict(p, mood=mood), variante, texto_3d if pista_camara else texto)
    escenas = FAMILIAS[idea["familia"]](c)
    if pista_camara:
        camara_texto.adjuntar(escenas, pista_camara)
    formato = p.get("formato") or idea["formato"]
    ancho, alto = FORMATOS[formato]
    voz_activa = p["voz"] if "voz" in p else idea["voz"]
    fija = idea["familia"] in ("cancion", "mimica", "quiz")  # el ritmo lo ponen las rondas o el compás
    plan = {
        "version": 1, "pedido": texto, "idea": idea_id, "idea_nombre": idea["nombre"], "familia": idea["familia"],
        "categoria": idea["categoria"], "titulo": plano(escenas[0]["textos"].get("titulo") or idea["nombre"]) or idea["nombre"],
        "titulo_corto": c.vars["Tema"][:18], "tema": c.tema, "formato": formato, "ancho": ancho, "alto": alto, "fps": 30,
        "paleta_nombre": paleta_nombre, "paleta": PALETAS[paleta_nombre], "mood": mood, "bpm": BPM.get(mood, 96),
        "musica": p.get("musica", True), "guia_melodia": bool(idea["datos"].get("guia")),
        "voz": {"activa": bool(voz_activa) and idea["familia"] not in ("cancion",), "motor": "auto", "genero": p.get("genero_voz") or "",
                "estilo": idea["familia"]},
        "marca": p.get("usuario") or p.get("url") or "", "meta": None if fija else (p.get("duracion") or c.meta or idea["duracion"]),
        "escenas": escenas, "avisos": p.get("avisos", []),
        "variante": variante, "etiqueta": c.estilo if variante else "Clásica", "dominio": c.dominio, "escenario": p.get("escenario"),
        "caracteristicas": (p.get("caracteristicas") or []) if idea["familia"] == "render" else [],
        "sin_modelo": idea["familia"] == "render" and not p.get("modelo3d") and idea["id"] in ("ren-producto", "ren-unboxing"),
        "modelo3d": {"clave": p.get("modelo3d"), "nombre": __import__("backlot.local.modelos3d", fromlist=["x"]).nombre(p.get("modelo3d"))} if p.get("modelo3d") else None,
        "dominio_nombre": banco.DOMINIOS[c.dominio]["nombre"] if c.dominio else "",
    }
    if pista_camara:  # la cámara que pidió el pedido: el editor la muestra y vuelve a ella si se borra la de una escena
        plan["camara"] = {"texto": pista_camara["texto"], "resumen": pista_camara["resumen"],
                          "no_entendido": pista_camara["no_entendido"], "pista": pista_camara}
    if idea["familia"] == "escena":
        plan["escena"] = dict(escenas[0]["datos"]["escena"])  # la tupla de esta versión, para el tablero y crear()
    if c.puesta:
        from backlot.local.recetario import puesta
        plan["puesta"] = puesta.resumen(c.puesta)
        plan["calidad"] = p.get("calidad") if p.get("calidad") in ("normal", "alta") else "alta"  # los cuentos 3D, en alta por defecto
        plan["avisos"] = list(dict.fromkeys(plan["avisos"] + [f["mensaje"] for f in c.puesta.get("faltan_piezas") or []]))
    if idea["familia"] == "cine":
        pc = c.cine
        plan.update(biblia=pc["biblia"], meta=pc["duracion"], limitaciones=pc["limitaciones"],
                    avisos=list(dict.fromkeys(plan["avisos"] + pc["avisos"])),
                    cine={"tipo": pc["tipo"], "tipo_nombre": pc["tipo_nombre"], "estructura": pc["biblia"]["estructura"],
                          "interpretacion": pc["interpretacion"],
                          "labios": "Labios aproximados: se mueven según las letras y los tiempos de la voz, no por fonética."})
        return cine_finalizar(plan)
    return cronometrar(plan)


def versiones(idea_id: str, p: dict, texto: str = "", n: int = 3) -> list[dict]:
    """La misma idea en n versiones: otro título, otras frases del banco, otra paleta y otra música."""
    if POR_ID[idea_id]["familia"] == "editorial":
        n = 1  # el anuncio editorial es uno solo: sus planos y su música vienen de la plantilla
    planes = [planear(idea_id, p, texto, v) for v in range(n)]
    vistas = set()
    for plan in planes:
        if plan["etiqueta"] in vistas:
            plan["etiqueta"] = f"{plan['etiqueta']} {plan['variante'] + 1}"
        vistas.add(plan["etiqueta"])
    return planes


CIERRES_GENERALES = ["Guárdalo para después.", "Compártelo con alguien que lo necesite.", "Síguenos para más.", "Escríbenos por WhatsApp.",
                     "Te esperamos.", "Empieza hoy.", "Cuéntanos qué te pareció."]


def sugerencias(idea_id: str, p: dict, texto: str, tipo: str, campo: str, actual: str = "", k: int = 6) -> list[str]:
    """Alternativas para un campo del guion, ordenadas por cercanía semántica al tema y sin repetirse."""
    idea = POR_ID[idea_id]
    c = Contexto(idea, p, 0, texto)
    dom = banco.DOMINIOS.get(c.dominio) if c.dominio else None
    fam, d = idea["familia"], idea["datos"]
    if not c.vars["n"]:
        c.vars["n"] = str(len(d.get("pasos") or d.get("items") or []) or 4)
    cands: list[str] = []
    if campo == "titulo" and tipo in ("portada", "capitulo"):
        cands = [c.f(pat) for _, pat in banco.TITULOS.get(fam, []) if pat] + ([c.f(g) for g in dom["ganchos"]] if dom else [])
    elif tipo in ("paso", "puesto", "rasgo") and campo in ("titulo", "texto"):
        pares = (dom["pasos"] + dom["consejos"] + dom["errores"]) if dom else (d.get("pasos", []) + d.get("items", []) + d.get("rasgos", []))
        i = 0 if campo == "titulo" else 1
        cands = [c.f(_par(x)[i]) for x in pares if _par(x)[i]]
    elif tipo == "frase" and campo == "texto":
        cands = (dom["beneficios"] if dom else []) + banco.DOMINIOS["negocio"]["beneficios"] + [c.f(x) for x in d.get("beneficios", [])]
    elif tipo == "cierre" and campo == "titulo":
        cands = (dom["cierres"] if dom else []) + [c.f(d.get("cierre_titulo") or d.get("cta") or "")] + CIERRES_GENERALES
    elif tipo == "cierre" and campo == "texto":
        cands = CIERRES_GENERALES + (dom["ganchos"] if dom else [])
    elif tipo == "cita" and campo == "lineas":
        cands = banco.FRASES
    elif tipo == "dialogo" and campo == "texto":
        genero = GENERO_NOVELA.get(idea_id, "drama")
        cands = [c.f(x) for bloque in banco.DIALOGOS[genero] for _, x in bloque]
    elif tipo == "letra" and campo == "lineas":
        coplas = banco.VERSOS[semantica.tema_de_versos(c.consulta, VERSOS_IDEA.get(idea_id, "alegria"))]
        cands = [c.f("\n".join(coplas[i] + coplas[(i + 1) % len(coplas)])) for i in range(len(coplas))]
    elif tipo == "mimica" and campo == "palabra":
        cat = semantica.categoria_mimica(c.consulta, MIMICA_IDEA.get(idea_id, "acciones"))
        cands = [w for w, _ in banco.MIMICA[cat] + banco.MIMICA["acciones"]]
    actual_plano = plano(actual).lower()
    vistos, limpio = set(), []
    for x in cands:
        clave = plano(x).lower()
        if x and clave not in vistos and clave != actual_plano:
            vistos.add(clave)
            limpio.append(x)
    lexico = dom["lexico"] if dom else ""
    return semantica.elegir(limpio, f"{c.consulta} {actual} {lexico}", k, 0, diversidad=0.3, peso_orden=0.08)
