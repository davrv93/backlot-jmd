"""Narración de una escena: líneas de datos/narraciones.json con sus marcas llenas.

Esquema (lo escribe otro agente):
    {"version": 1, "grupos": [{"accion": "manejar", "lugares": ["carretera", "calle"],
                               "variantes": [["línea 1", "línea 2", "línea 3"], ...]}]}

Marcas: {actor} «el auto», {Actor} «El auto», {un_actor} «un auto», {lugar} «la carretera»,
{por_lugar} «por la carretera» / «en el parque», {momento} «al atardecer» («» de día).
«"lugares": ["*"]» es el respaldo genérico de la acción.

Si el archivo aún no existe, o no trae la acción, se usan tres variantes genéricas de
respaldo escritas aquí (con {verbo}), para que el video salga igual.

Con grafo de escena (parser → grafo.py), solo la primera línea se enriquece: el actor con un rasgo dicho
(«el anciano con barba»), los objetos que lleva y la hora junto al clima («de noche, con una antorcha, bajo
la lluvia»). Las demás líneas quedan igual que antes; sin rasgos, objetos ni hora y clima a la vez, la primera
también.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

from backlot.local.escenas import gramatica as G
from backlot.local.escenas import objetos as O
from backlot.local.escenas import rasgos as R

DATOS = Path(__file__).resolve().parent / "datos"
MARCAS = {"actor", "Actor", "un_actor", "Un_actor", "lugar", "Lugar", "por_lugar", "Por_lugar", "momento", "Momento"}
# Respaldo mínimo (no es el dataset): tres variantes que valen para cualquier acción.
RESPALDO = [
    ["{Actor} {verbo} {por_lugar} {momento}.", "Todo se mueve a su propio ritmo.", "Y así termina esta escena."],
    ["Mira con calma: {un_actor} {verbo} {por_lugar}.", "Cada segundo cuenta una parte de la historia.", "Un momento sencillo, contado en tres líneas."],
    ["{Lugar} {momento}.", "{Actor} {verbo} sin apuro.", "Y la escena llega a su fin."],
]
_cache: dict = {}


def cargar(datos: Path | None = None) -> dict | None:
    """narraciones.json (se relee si cambia). None si falta o no se puede leer."""
    ruta = (datos or DATOS) / "narraciones.json"
    try:
        firma = (str(ruta), ruta.stat().st_mtime_ns)
    except OSError:
        return None
    if _cache.get("firma") != firma:
        try:
            _cache.update(firma=firma, datos=json.loads(ruta.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            _cache.update(firma=firma, datos=None)
    d = _cache.get("datos")
    return d if isinstance(d, dict) and isinstance(d.get("grupos"), list) else None


def variantes(accion: str, lugar: str, datos: Path | None = None) -> tuple[list[list[str]], str]:
    """Variantes para acción × lugar: primero los grupos con ese lugar, luego los «*». (variantes, origen)."""
    d = cargar(datos)
    if d:
        exactas, genericas = [], []
        for g in d["grupos"]:
            if not isinstance(g, dict) or g.get("accion") != accion:
                continue
            lugares = g.get("lugares") or []
            vs = [v for v in g.get("variantes") or [] if isinstance(v, list) and v and all(isinstance(x, str) for x in v)]
            if lugar in lugares:
                exactas += vs
            elif "*" in lugares:
                genericas += vs
        if exactas or genericas:
            return exactas or genericas, "narraciones.json"
    return RESPALDO, "respaldo"


def valores(t: dict) -> dict[str, str]:
    """Lo que va en cada marca, con el nombre que usó la persona si la tupla es la suya («la Panamericana»)."""
    sup = t.get("superficie") or {}
    actor, accion, lugar = t["actor"], t["accion"], t["lugar"]
    sa = sup.get("actor") if (sup.get("actor") or {}).get("id") == actor else None
    sl = sup.get("lugar") if (sup.get("lugar") or {}).get("id") == lugar else None
    sm = sup.get("momento") if (sup.get("momento") or {}).get("id") == t["momento"] else None
    el = G.nombre_actor(actor, sa)
    lugar_nombre, _ = G.nombre_lugar(lugar, sl)
    v = {"actor": el, "un_actor": G.nombre_actor(actor, sa, definido=False), "lugar": lugar_nombre,
         "por_lugar": G.por_lugar(lugar, accion, actor, sl), "momento": G.frase_momento(t["momento"], sm),
         "verbo": G.VERBO[accion]}
    for k in ("actor", "un_actor", "lugar", "por_lugar", "momento"):
        v[k[:1].upper() + k[1:]] = v[k][:1].upper() + v[k][1:]
    return v


NUMERO = {2: "dos", 3: "tres", 4: "cuatro", 5: "cinco"}
_MARCAS_ACTOR = ("{Actor}", "{actor}", "{un_actor}", "{Un_actor}")


def _protagonista(t: dict) -> dict | None:
    actores = (t.get("grafo") or {}).get("actores") or []
    p = actores[0] if actores else None
    return p if p and p.get("tupla", p["tipo"]) == t["actor"] and not p.get("implicito") else None


def _rasgo(p: dict | None) -> tuple[str, str]:
    """(adjetivo, complemento) del protagonista, solo lo que la frase dijo y el nombre no da por sentado:
    «mayor» para «un hombre mayor»; «con barba», «con sombrero», «con lentes», «de pelo canoso»… (uno solo)."""
    if not p or p["tipo"] not in R.CON_CUERPO:
        return "", ""
    r, rol = p.get("rasgos") or {}, R.de_rol(p.get("nombre"))
    adj = "mayor" if r.get("edad") == "mayor" and rol.get("edad") != "mayor" else ""
    for clave, frase in (("barba", "con barba"), ("bigote", "de bigote"), ("tocado", "con {v}"), ("lentes", "con lentes"),
                         ("pelo", "de pelo {v}"), ("mochila", "con mochila")):
        v = r.get(clave)
        if v and rol.get(clave) != v and not (clave == "pelo" and v not in ("canoso", "largo", "corto")):
            return adj, frase.format(v=v)
    return adj, ""


def _plural(nombre: str) -> str:
    cabeza, _, resto = nombre.partition(" ")
    if cabeza.endswith("s"):
        pl = cabeza
    elif cabeza[-1] in "aeiouáéó":
        pl = cabeza + "s"
    else:
        pl = (cabeza[:-1] + "ces") if cabeza.endswith("z") else cabeza + "es"
    pl = pl.replace("ón" + "es", "ones").replace("ónes", "ones")
    return (pl + " " + resto).strip()


def _objetos(t: dict) -> str:
    """«con una antorcha», «con un paraguas y una maleta», «con dos globos»: lo que lleva el protagonista."""
    g = t.get("grafo") or {}
    p = _protagonista(t)
    if not p:
        return ""
    lista = []
    for o in g.get("objetos") or []:
        if not str(o.get("unido_a", "")).startswith(p["id"] + "."):
            continue
        e = O.POR_ID.get(o["tipo"])
        if not e:
            continue
        n = o.get("cantidad", 1)
        lista.append(f"{NUMERO.get(n, 'varios')} {_plural(e['nombre'])}" if n > 1 else G.con_articulo(e["nombre"], e["genero"], definido=False))
    if not lista:
        return ""
    lista = lista[:2]
    return "con " + (" y ".join(lista))


def _tiempo(t: dict) -> tuple[str, str]:
    """(frase de la hora, frase del clima): juntas dan «de noche bajo la lluvia»; con una sola, la frase de siempre."""
    hora, clima = G.alinear_tiempo(t["momento"], t.get("hora"), t.get("clima"))
    sm = (t.get("superficie") or {}).get("momento")
    sm = sm if (sm or {}).get("id") == t["momento"] and sm.get("nombre") else None
    f_hora = G.FRASE_MOMENTO[hora] if hora != "dia" else ""
    f_clima = G.FRASE_CLIMA[clima]
    if sm and t["momento"] == hora:
        f_hora = sm["nombre"]
    elif sm and clima != "tormenta" and t["momento"] == G.CLIMA_MOMENTO.get(clima):
        f_clima = sm["nombre"]
    return f_hora, f_clima


def valores_ricos(t: dict, vals: dict | None = None) -> dict | None:
    """Marcas de la primera línea con rasgos, objetos y hora con clima. None si no hay nada que agregar."""
    vals = vals or valores(t)
    p = _protagonista(t)
    adj, comp = _rasgo(p)
    objetos = _objetos(t)
    f_hora, f_clima = _tiempo(t)
    tiempo = " ".join(x for x in (f_hora, f_clima) if x)
    if not adj and not comp and not objetos and tiempo == vals["momento"]:
        return None
    sup = t.get("superficie") or {}
    sa = sup.get("actor") if (sup.get("actor") or {}).get("id") == t["actor"] else None
    extra = " ".join(x for x in (adj, comp) if x)
    rico = {"actor": G.nombre_actor(t["actor"], sa), "un_actor": G.nombre_actor(t["actor"], sa, definido=False)}
    rico = {k: (v + " " + extra).strip() for k, v in rico.items()}
    con_obj = ", ".join(x for x in (f_hora, objetos, f_clima) if x) if objetos else tiempo
    rico["momento"], rico["momento_obj"] = tiempo, con_obj
    for k in ("actor", "un_actor", "momento", "momento_obj"):
        rico[k[:1].upper() + k[1:]] = rico[k][:1].upper() + rico[k][1:]
    return rico


def _primera(linea: str, vals: dict, rico: dict | None) -> dict:
    """Valores para la primera línea: los objetos van tras el momento solo si el actor se nombró antes."""
    if not rico:
        return vals
    v = dict(vals)
    v.update({k: rico[k] for k in ("actor", "Actor", "un_actor", "Un_actor")})
    pos_actor = min((linea.find(m) for m in _MARCAS_ACTOR if m in linea), default=-1)
    pos_momento = min((linea.find(m) for m in ("{momento}", "{Momento}") if m in linea), default=-1)
    clave = "momento_obj" if 0 <= pos_actor < pos_momento else "momento"
    v["momento"], v["Momento"] = rico[clave], rico[clave[:1].upper() + clave[1:]]
    return v


def limpiar_linea(s: str) -> str:
    """Quita lo que deja una marca vacía («… carretera .», «, el cielo») y pone mayúscula inicial."""
    s = re.sub(r"\{[^{}]*\}", "", s)  # marca desconocida: fuera, nunca a la pantalla
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([.,;:!?…])", r"\1", s)
    s = re.sub(r"([,;:])(?=[.!?…])", "", s)
    s = re.sub(r",\s*,", ",", s)
    s = re.sub(r"^[\s,;:.]+", "", s).strip()
    s = G.contraer(s)
    m = re.match(r"^([¿¡«\"]*)(\w)", s)
    return (m.group(1) + m.group(2).upper() + s[m.end():]) if m else s


def llenar(linea: str, t: dict, vals: dict | None = None) -> str:
    vals = vals or valores(t)
    return limpiar_linea(re.sub(r"\{(\w+)\}", lambda m: vals.get(m.group(1), m.group(0)), linea))


def lineas(t: dict, indice: int = 0, datos: Path | None = None, maximo: int = 3) -> tuple[list[str], str]:
    """Las líneas de la variante número «indice» (en ronda), llenas. (líneas, origen)."""
    vs, origen = variantes(t["accion"], t["lugar"], datos)
    v = vs[indice % len(vs)]
    vals = valores(t)
    rico = valores_ricos(t, vals)
    salida = [x for x in (llenar(l, t, _primera(l, vals, rico) if i == 0 else vals) for i, l in enumerate(v[:maximo])) if x]
    if rico and salida:  # «una abuela con lentes con un libro» → «una abuela con lentes y un libro»
        salida[0] = re.sub(r"\b(con (?:barba|lentes|mochila|sombrero|gorra|casco|gorro)) con\b", r"\1 y", salida[0])
    return salida or [llenar(RESPALDO[0][0], t, vals)], origen
