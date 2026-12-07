"""Validador narrativo del cine: las 10 revisiones de CINE.md, cada una con su corrección concreta.

    validar(plan)                  → aplica las correcciones seguras y devuelve el estado final
    validar(plan, corregir=False)  → solo informa (lo usan las pruebas y DeepSeek)

Cada resultado: {"n", "regla", "ok", "detalle", "correccion", "aplicada", "segura"}.
Seguras (se aplican solas): devolver la apariencia, la ropa, el lugar o la luz de la biblia,
volver a cronometrar, acortar un diálogo que no cabe, arreglar miradas y objetivos de cámara,
quitar objetos sin razón, rehacer voz y subtítulos desde el diálogo, mostrar la respuesta al final.
No seguras (se proponen): cambiar quién habla, reescribir contenido prohibido, sumar el tema al diálogo.
"""

from __future__ import annotations

import re

from backlot.local.cine import gramatica as G
from backlot.local.cine import labios

REGLAS = {
    1: "Misma identidad y apariencia de cada personaje",
    2: "Diálogo coherente con la biblia",
    3: "Los objetos aparecen con una razón",
    4: "Cada escena tiene un propósito que suma al objetivo",
    5: "Referencias coherentes entre escenas",
    6: "Cada diálogo cabe en su tiempo (≈2,6 palabras/s)",
    7: "El final responde la pregunta inicial",
    8: "Sin cambios arbitrarios de lugar, ropa o voz",
    9: "Cada línea de audio es de su personaje",
    10: "Los subtítulos coinciden con el diálogo",
}
PROPOSITO_BEAT = {
    "pregunta": "Plantear la pregunta", "concepto": "Explicar el concepto", "ejemplo": "Dar un ejemplo", "aplicacion": "Llevarlo a la vida diaria",
    "recapitulacion": "Resumir y responder", "atencion": "Captar la atención", "problema": "Mostrar el problema",
    "presentacion": "Presentar el producto", "beneficio": "Mostrar los beneficios", "llamado": "Llamar a la acción",
    "contexto": "Situar la historia", "desarrollo": "Desarrollar el tema", "resolucion": "Resolver", "cierre": "Cerrar",
}
_VACIAS = set("""a al algo como con de del el ella en es esa ese esta este la las lo los mas me mi muy no nos o para pero por que se si sin
su sus te tu un una unos unas y ya yo hoy asi eso esto entonces cual donde quien cuando cuanto tus mis son hay ser estar tiene tienen
puede pueden hace sabes saben sabe busco quiero encuentro sirve""".split())
TOLERANCIA = 1  # palabras de gracia en cada escena


def _cine(e: dict) -> dict:
    return (e.get("datos") or {}).get("cine") if isinstance(e.get("datos"), dict) and "cine" in e["datos"] else e


def _escenas(plan: dict) -> list[dict]:
    return [e for e in plan.get("escenas") or [] if _cine(e) and "dialogo" in _cine(e)]


def _r(n: int, ok: bool, detalle: str = "", correccion: str = "", aplicada: bool = False, segura: bool = True, rehacer: bool = False) -> dict:
    return {"n": n, "regla": f"{n}. {REGLAS[n]}", "ok": ok, "detalle": detalle or ("Bien." if ok else ""), "correccion": correccion,
            "aplicada": aplicada, "segura": segura, "rehacer": rehacer}


def _contenido(texto: str) -> set[str]:
    return {w[:6] for w in G.normalizar(texto).split() if len(w) > 3 and w not in _VACIAS}


def _pila(nombre: str) -> str:
    partes = (nombre or "").split()
    return partes[-1] if partes else ""


# ── Las 10 revisiones ───────────────────────────────────────────────────────
def _identidad(plan: dict, corregir: bool) -> dict:
    biblia = {p["id"]: p for p in plan["biblia"].get("personajes") or []}
    problemas, arreglable = [], True
    for i, e in enumerate(_escenas(plan), 1):
        c = _cine(e)
        hablan = {d["personaje"] for d in c.get("dialogo") or []}
        for p in list(c.get("personajes") or []):
            b = biblia.get(p.get("id"))
            if not b:
                problemas.append(f"escena {i}: «{p.get('id')}» no está en la biblia")
                if p.get("id") in hablan:
                    arreglable = False
                elif corregir:
                    c["personajes"].remove(p)
                continue
            dif = [k for k in ("piel", "pelo") if (p.get("apariencia") or {}).get(k) != b["apariencia"][k]]
            if p.get("actor") != b["actor"]:
                dif.append("actor")
            if p.get("genero") and b.get("genero") and p["genero"] != b["genero"]:
                dif.append("género")
            if dif:
                problemas.append(f"escena {i}: {b['nombre']} cambia de {', '.join(dif)}")
                if corregir:
                    p["actor"] = b["actor"]
                    p.setdefault("apariencia", {}).update({k: b["apariencia"][k] for k in ("piel", "pelo")})
                    if b.get("genero"):
                        p["genero"] = b["genero"]
    if len({p["nombre"] for p in biblia.values()}) < len(biblia):
        problemas.append("dos personajes tienen el mismo nombre")
        arreglable = False
    if not problemas:
        return _r(1, True, f"{len(biblia)} personajes, cada uno igual en todas las escenas.")
    aplicada = corregir and arreglable
    return _r(1, aplicada, "; ".join(problemas[:4]), "Devolver a cada personaje el actor, la piel y el pelo de la biblia"
              + ("" if arreglable else "; sumar a la biblia a quien habla sin estar en ella o cambiar quién dice esa línea"),
              aplicada, arreglable)


def _prohibido():
    from backlot.local.recetario.validar import PROHIBIDO
    return PROHIBIDO


def _dialogo(plan: dict, corregir: bool) -> dict:
    from backlot.local import reglas
    biblia = plan["biblia"]
    ids = {p["id"] for p in biblia.get("personajes") or []}
    pilas = {_pila(p["nombre"]) for p in biblia.get("personajes") or []}
    todos_nombres = set(G.NOMBRES["f"] + G.NOMBRES["m"] + G.NOMBRES["nina"] + G.NOMBRES["nino"])
    problemas, sugerencias, seguro, rehacer = [], [], True, False
    textos = []
    for i, e in enumerate(_escenas(plan), 1):
        c = _cine(e)
        presentes = [p["id"] for p in c.get("personajes") or []]
        for d in c.get("dialogo") or []:
            if d.get("personaje") not in ids:
                problemas.append(f"escena {i}: habla «{d.get('personaje')}», que no está en la biblia")
                sugerencias.append("Asignar la línea a un personaje de la biblia")
                seguro = False
            limpio, avisos = reglas.limpiar(d.get("texto", ""))
            if avisos:
                problemas.append(f"escena {i}: «{d['texto'][:40]}…» trae terror o cerdo")
                if corregir:
                    d["texto"] = limpio
                    rehacer = True
            if _prohibido().search(d.get("texto", "")) or re.search(r"\b(?:mat[ae]r|sangre|pelea|golpe)\w*", G.normalizar(d.get("texto", ""))):
                problemas.append(f"escena {i}: «{d['texto'][:40]}…» tiene algo que no va (marcas, violencia, días con hora…)")
                sugerencias.append("Reescribir esa línea sin marcas, violencia ni fechas con hora")
                seguro = False
            for nombre in re.findall(r"\b([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)\b", d.get("texto", "")):
                if nombre in todos_nombres and nombre not in pilas:
                    otros = [_pila(p["nombre"]) for p in biblia["personajes"] if p["id"] != d.get("personaje") and p["id"] in presentes]
                    problemas.append(f"escena {i}: se nombra a «{nombre}», que no es de la biblia")
                    if corregir and len(otros) == 1:
                        d["texto"] = re.sub(r"\b" + nombre + r"\b", otros[0], d["texto"])
                        rehacer = True
                    elif len(otros) != 1:
                        seguro = False
                        sugerencias.append(f"Cambiar «{nombre}» por el nombre de quien escucha")
            textos.append(d.get("texto", ""))
    tema = biblia.get("tema") or ""
    if tema and not (_contenido(tema) & _contenido(" ".join(textos))) and _contenido(tema):
        problemas.append(f"el diálogo nunca nombra el tema («{tema}»)")
        sugerencias.append(f"Nombrar «{tema}» en la primera o la última línea")
        seguro = False
    if not problemas:
        return _r(2, True, "Hablan solo personajes de la biblia, sobre su tema y sin contenido prohibido.")
    aplicada = corregir and seguro
    return _r(2, aplicada, "; ".join(problemas[:4]), "; ".join(dict.fromkeys(sugerencias or ["Cambiar terror por misterio y cerdo por pollo o res"])),
              aplicada, seguro, rehacer)


def _objetos(plan: dict, corregir: bool) -> dict:
    from backlot.local.modelos3d import MODELOS
    problemas = []
    for i, e in enumerate(_escenas(plan), 1):
        c = _cine(e)
        ids_escena = {p["id"] for p in c.get("personajes") or []}
        for o in list(c.get("objetos") or []):
            if not isinstance(o, dict) or o.get("id") not in MODELOS or not str(o.get("razon") or "").strip():
                problemas.append(f"escena {i}: «{(o or {}).get('id') if isinstance(o, dict) else o}» aparece sin razón o no existe")
                if corregir:
                    c["objetos"].remove(o)
                    if (c.get("camara") or {}).get("objetivo") == (o or {}).get("id"):
                        c["camara"]["objetivo"] = next(iter(d["personaje"] for d in c.get("dialogo") or []), next(iter(ids_escena), None))
        if corregir and "objetos" in c and not c["objetos"]:
            del c["objetos"]
    if not problemas:
        n = sum(len(_cine(e).get("objetos") or []) for e in _escenas(plan))
        return _r(3, True, f"{n} apariciones de objetos, todas con su razón." if n else "Sin objetos sueltos: solo el decorado del lugar.")
    return _r(3, corregir, "; ".join(problemas[:4]), "Quitar el objeto o escribir por qué aparece (lo usa alguien, se nombra en el diálogo)",
              corregir, True)


def _proposito(plan: dict, corregir: bool) -> dict:
    biblia = plan["biblia"]
    tipo = biblia.get("tipo") if biblia.get("tipo") in G.TIPOS else "conversacion"
    canon = G.BEATS[G.FAMILIA_TIPO[tipo]]
    escenas = _escenas(plan)
    problemas = []
    for i, e in enumerate(escenas, 1):
        c = _cine(e)
        if c.get("beat") not in canon:
            problemas.append(f"escena {i}: el beat «{c.get('beat')}» no es de {' → '.join(canon)}")
            if corregir:
                c["beat"] = canon[min(len(canon) - 1, round((i - 1) * (len(canon) - 1) / max(1, len(escenas) - 1)))]
        if not str(c.get("proposito") or "").strip():
            problemas.append(f"escena {i}: no tiene propósito")
            if corregir:
                c["proposito"] = PROPOSITO_BEAT.get(c.get("beat"), "Avanzar la historia")
    beats = [_cine(e).get("beat") for e in escenas]
    orden = [canon.index(b) for b in beats if b in canon]
    if orden != sorted(orden):
        problemas.append("los beats no siguen el orden de la estructura")
    estructura = list(dict.fromkeys(b for b in beats if b in canon))
    if biblia.get("estructura") != estructura:
        if biblia.get("estructura"):
            faltan = [b for b in biblia["estructura"] if b not in beats]
            if faltan:
                problemas.append(f"la biblia pide {', '.join(faltan)} y ninguna escena lo cubre")
        if corregir:
            biblia["estructura"] = estructura
    if not problemas:
        return _r(4, True, f"Cada escena cumple un beat: {' → '.join(estructura)}.")
    seguro = orden == sorted(orden)
    aplicada = corregir and seguro
    return _r(4, aplicada, "; ".join(problemas[:4]), "Dar a cada escena un beat de la estructura y una frase de propósito; "
              "ajustar la estructura de la biblia a las escenas" + ("" if seguro else "; reordenar las escenas"), aplicada, seguro)


def _referencias(plan: dict, corregir: bool) -> dict:
    biblia = plan["biblia"]
    ids = {p["id"]: p for p in biblia.get("personajes") or []}
    problemas = []
    for i, e in enumerate(_escenas(plan), 1):
        c = _cine(e)
        presentes = {p["id"] for p in c.get("personajes") or []}
        hablan = [d["personaje"] for d in c.get("dialogo") or []]
        for pid in dict.fromkeys(hablan):
            if pid in ids and pid not in presentes:
                problemas.append(f"escena {i}: habla {ids[pid]['nombre']} pero no está en cuadro")
                if corregir:
                    b = ids[pid]
                    c.setdefault("personajes", []).append({"id": pid, "actor": b["actor"], "genero": b.get("genero"), "apariencia": dict(b["apariencia"]),
                                                           "posicion": [0.0, 0.0], "mira": "camara", "accion": "hablar",
                                                           "emocion": "neutral", "postura": "de_pie", "habla": True})
                    presentes.add(pid)
        objetos = {o["id"] for o in c.get("objetos") or [] if isinstance(o, dict)}
        for p in c.get("personajes") or []:
            if p.get("mira") not in (presentes | {"camara"}) - {p["id"]}:
                problemas.append(f"escena {i}: {p['id']} mira a «{p.get('mira')}», que no está")
                if corregir:
                    p["mira"] = next((h for h in hablan if h != p["id"]), None) or next((x for x in presentes if x != p["id"]), "camara")
        cam = c.get("camara") or {}
        if cam.get("objetivo") not in presentes | objetos:
            problemas.append(f"escena {i}: la cámara apunta a «{cam.get('objetivo')}», que no está")
            if corregir:
                c.setdefault("camara", {})["objetivo"] = hablan[0] if hablan else next(iter(presentes), None)
        for campo, validos in (("plano", G.PLANOS), ("movimiento", G.MOVIMIENTOS)):
            if cam.get(campo) not in validos:
                problemas.append(f"escena {i}: camara.{campo} «{cam.get(campo)}» no es un id válido")
                if corregir:
                    c.setdefault("camara", {})[campo] = "medio" if campo == "plano" else "fijo"
    malas = [r for r in biblia.get("relaciones") or [] if r.get("a") not in ids or r.get("b") not in ids]
    if malas:
        problemas.append(f"{len(malas)} relación(es) con personajes que no existen")
        if corregir:
            biblia["relaciones"] = [r for r in biblia.get("relaciones") or [] if r not in malas]
    if not problemas:
        return _r(5, True, "Miradas, cámara y relaciones apuntan a personajes u objetos presentes.")
    return _r(5, corregir, "; ".join(problemas[:4]), "Mirar a quien habla, apuntar la cámara a quien habla y poner en cuadro a quien tiene la línea",
              corregir, True)


def _cabe(e: dict) -> tuple[int, int]:
    """(palabras de la escena, palabras que caben en su duración)."""
    c = _cine(e)
    palabras = sum(len(labios.palabras_de(d.get("texto", ""))) for d in c.get("dialogo") or [])
    lineas = len(c.get("dialogo") or [])
    dur = float(e.get("dur") or 0) or (palabras / G.VELOCIDAD_HABLA + 1)
    util = dur - labios.DESFASE - 0.25 - labios.PAUSA_LINEAS * max(0, lineas - 1)
    return palabras, int(G.VELOCIDAD_HABLA * util) + TOLERANCIA


def _acortar(texto: str, maximo: int) -> str:
    """Hasta «maximo» palabras, cortando por frases enteras; si no hay frase que quepa, por la coma."""
    frases = re.findall(r"[^.!?…]+[.!?…]+|[^.!?…]+$", texto.strip())
    salida = ""
    for f in frases:
        prueba = (salida + " " + f.strip()).strip()
        if len(labios.palabras_de(prueba)) <= maximo:
            salida = prueba
        else:
            break
    if salida:
        return salida
    trozos = re.split(r"(?<=,)\s+", frases[0].strip()) if frases else [texto]
    for k in range(len(trozos), 0, -1):
        prueba = " ".join(trozos[:k]).rstrip(",;: ")
        if len(labios.palabras_de(prueba)) <= maximo:
            apertura = "¿" if prueba.startswith("¿") else ("¡" if prueba.startswith("¡") else "")
            cierre = "?" if apertura == "¿" else ("!" if apertura == "¡" else ".")
            return prueba.rstrip("?!.") + cierre
    palabras = texto.split()[:max(1, maximo)]
    return " ".join(palabras).rstrip(",;:") + "…"


def _tiempo(plan: dict, corregir: bool) -> dict:
    escenas = _escenas(plan)
    excedidas = [(i, e) for i, e in enumerate(escenas, 1) if _cabe(e)[0] > _cabe(e)[1]]
    if not excedidas:
        total = sum(_cabe(e)[0] for e in escenas)
        return _r(6, True, f"{total} palabras en {plan.get('duracion', 0):.1f} s: todo cabe.")
    detalle = "; ".join(f"escena {i}: {_cabe(e)[0]} palabras para {float(e.get('dur') or 0):.1f} s" for i, e in excedidas[:4])
    if not corregir:
        return _r(6, False, detalle, "Alargar esas escenas (si el total lo permite) o acortar sus líneas por frases enteras", False, True)
    from backlot.local.guion import cronometrar
    from backlot.local.cine import narrativa
    meta = float(plan.get("meta") or plan.get("duracion") or 0)
    limite = meta * 1.2 if meta else float("inf")

    def necesario() -> float:
        return sum(narrativa.minimo(_cine(e)) for e in escenas)

    acortadas = []
    for _ in range(60):  # Si ni alargando un 20 % cabe, se acorta la línea más larga de la escena más cargada.
        if necesario() <= limite:
            break
        e = max(escenas, key=lambda x: sum(len(labios.palabras_de(d["texto"])) for d in _cine(x)["dialogo"]))
        larga = max(_cine(e)["dialogo"], key=lambda d: len(labios.palabras_de(d["texto"])))
        n = len(labios.palabras_de(larga["texto"]))
        nuevo = _acortar(larga["texto"], max(3, int(n * 0.8)))
        if nuevo == larga["texto"]:
            break
        larga["texto"] = nuevo
        acortadas.append(escenas.index(e) + 1)
    for e in escenas:
        e["min"] = narrativa.minimo(_cine(e))
    plan["meta"] = max(meta, round(necesario(), 2))
    cronometrar(plan)
    acciones = (["se acortó el diálogo de la escena " + ", ".join(str(i) for i in sorted(set(acortadas)))] if acortadas else [])
    acciones.append("se volvió a cronometrar" + (f" (dura {plan['duracion']:.1f} s en vez de {meta:g})" if plan["meta"] > meta + 0.05 else ""))
    return _r(6, True, detalle, "; ".join(acciones), True, True, rehacer=True)


def _final(plan: dict, corregir: bool) -> dict:
    biblia = plan["biblia"]
    escenas = _escenas(plan)
    if not escenas:
        return _r(7, False, "No hay escenas.", "Componer de nuevo", False, False)
    claves = _contenido(biblia.get("tema") or "") | _contenido(biblia.get("resolucion") or "")
    if not claves:
        claves = _contenido(biblia.get("pregunta") or "")

    def texto_final(es: list[dict]) -> str:
        partes = []
        for e in es:
            partes += [d.get("texto", "") for d in _cine(e).get("dialogo") or []]
            t = e.get("textos") or {}
            r = _cine(e).get("rotulos") or {}
            for fuente in (t, r):
                partes += [str(fuente.get(k) or "") for k in ("titulo", "cifra")] + list(fuente.get("vinetas") or [])
        return " ".join(partes)

    if not biblia.get("pregunta"):
        return _r(7, False, "La biblia no tiene pregunta inicial.", "Escribir en la biblia la pregunta que el video responde", False, False)
    if claves & _contenido(texto_final(escenas[-2:])):
        return _r(7, True, f"El cierre retoma «{biblia.get('tema') or biblia['pregunta']}».")
    detalle = f"El final no retoma la pregunta «{biblia['pregunta']}»."
    if not corregir:
        return _r(7, False, detalle, "Mostrar la respuesta en pantalla en la última escena (viñeta) o decirla en la última línea", False, True)
    respuesta = re.sub(r"<[^>]+>", "", biblia.get("resolucion") or biblia.get("tema") or "").strip()
    e = escenas[-1]
    destino = e["textos"] if "textos" in e else _cine(e).setdefault("rotulos", {})
    destino["vinetas"] = list(destino.get("vinetas") or []) + [respuesta[:80]]
    from backlot.local.cine import narrativa
    _cine(e)["overlay"] = {"lado": narrativa.lado_libre(_cine(e))}  # la columna, lejos de quien habla
    return _r(7, True, detalle, "Se mostró la respuesta como viñeta en la última escena", True, True)


def _continuidad(plan: dict, corregir: bool) -> dict:
    biblia = plan["biblia"]
    ids = {p["id"]: p for p in biblia.get("personajes") or []}
    lugar = (biblia.get("lugar") or {}).get("id")
    escenas = _escenas(plan)
    luces = [_cine(e).get("luz") for e in escenas]
    base_luz = next((l for l in luces if l != "producto"), luces[0] if luces else None)
    problemas = []
    for i, e in enumerate(escenas, 1):
        c = _cine(e)
        if c.get("lugar") != lugar:
            problemas.append(f"escena {i}: el lugar cambia a «{c.get('lugar')}»")
            if corregir:
                c["lugar"] = lugar
        permitida = c.get("luz") == "producto" and c.get("objetos")
        if c.get("luz") != base_luz and not permitida or c.get("luz") not in G.LUCES:
            problemas.append(f"escena {i}: la luz cambia a «{c.get('luz')}» sin motivo")
            if corregir:
                c["luz"] = base_luz if base_luz in G.LUCES else G.LUZ_LUGAR.get(lugar, "estudio_suave")
        for p in c.get("personajes") or []:
            b = ids.get(p["id"])
            if not b:
                continue
            dif = [k for k in ("ropa", "acento") if (p.get("apariencia") or {}).get(k) != b["apariencia"][k]]
            if dif:
                problemas.append(f"escena {i}: {b['nombre']} cambia de {' y '.join(dif)}")
                if corregir:
                    p.setdefault("apariencia", {}).update({k: b["apariencia"][k] for k in ("ropa", "acento")})
    for b in ids.values():
        genero = (b.get("voz") or {}).get("genero")
        esperado = "mujer" if b.get("genero") == "f" else "hombre" if b.get("genero") == "m" else genero
        if genero not in ("mujer", "hombre") or genero != esperado:
            problemas.append(f"la voz de {b['nombre']} no corresponde a su personaje")
            if corregir:
                b.setdefault("voz", {})["genero"] = esperado if esperado in ("mujer", "hombre") else "hombre"
    if not problemas:
        return _r(8, True, f"Todo pasa en {G.NOMBRE_LUGAR.get(lugar, lugar)}, con la misma ropa y la misma voz por personaje.")
    return _r(8, corregir, "; ".join(problemas[:4]), "Devolver el lugar, la luz, la ropa y la voz que fija la biblia", corregir, True)


def _voces(plan: dict, corregir: bool) -> dict:
    from backlot.local.cine import narrativa
    biblia = plan["biblia"]
    ids = {p["id"]: p for p in biblia.get("personajes") or []}
    problemas = []
    for i, e in enumerate(_escenas(plan), 1):
        c = _cine(e)
        hablan = {d["personaje"] for d in c.get("dialogo") or []}
        for p in c.get("personajes") or []:
            if bool(p.get("habla")) != (p["id"] in hablan):
                problemas.append(f"escena {i}: {p['id']} {'mueve la boca sin línea' if p.get('habla') else 'tiene línea pero no habla'}")
                if corregir:
                    p["habla"] = p["id"] in hablan
        for pid in hablan:
            if pid in ids and (ids[pid].get("voz") or {}).get("genero") not in ("mujer", "hombre"):
                problemas.append(f"{ids[pid]['nombre']} no tiene voz asignada")
        if "voz" in e and e["voz"] != narrativa.voz_de(c):
            problemas.append(f"escena {i}: la voz no dice lo mismo que el diálogo")
            if corregir:
                e["voz"] = narrativa.voz_de(c)
    reparto = plan.get("voz_reparto") or {}
    for pid, v in reparto.items():
        if pid in ids and v.get("genero") and v["genero"] != (ids[pid].get("voz") or {}).get("genero"):
            problemas.append(f"{ids[pid]['nombre']} suena con una voz de otro género")
    if not problemas:
        return _r(9, True, "Cada línea suena con la voz de su personaje.")
    return _r(9, corregir, "; ".join(problemas[:4]), "Marcar quién habla según el diálogo y rehacer la voz de la escena con sus líneas",
              corregir, True)


def _subtitulos(plan: dict, corregir: bool) -> dict:
    from backlot.local.cine import narrativa
    biblia = plan["biblia"]
    problemas = []
    for i, e in enumerate(_escenas(plan), 1):
        if "textos" not in e:
            continue
        esperado = narrativa.subtitulos(_cine(e), biblia)
        if e["textos"].get("subtitulos") != esperado:
            problemas.append(f"escena {i}: el subtítulo no coincide con lo que se dice")
            if corregir:
                e["textos"]["subtitulos"] = esperado
    if not problemas:
        return _r(10, True, "Los subtítulos repiten el diálogo con el nombre de quien habla.")
    return _r(10, corregir, "; ".join(problemas[:4]), "Escribir los subtítulos desde el diálogo («Nombre: línea»)", corregir, True)


REVISIONES = (_identidad, _dialogo, _objetos, _proposito, _referencias, _tiempo, _final, _continuidad, _voces, _subtitulos)


def _rehacer(plan: dict) -> None:
    """Después de cambiar diálogo o tiempos: voz, subtítulos, mínimos, tiempos y visemas estimados."""
    from backlot.local.guion import cronometrar
    from backlot.local.cine import narrativa
    for e in plan.get("escenas") or []:
        if (e.get("datos") or {}).get("cine"):
            narrativa.sincronizar(e, plan["biblia"])
    if all("min" in e for e in plan.get("escenas") or []):
        cronometrar(plan)
    for e in plan.get("escenas") or []:
        labios.estimar(e)


def validar(plan: dict, corregir: bool = True) -> list[dict]:
    """Las 10 revisiones, en orden. Con corregir=True: revisa, aplica las correcciones seguras (y rehace voz, subtítulos
    y tiempos) y vuelve a revisar. «aplicada» = estaba mal y quedó bien; lo que sigue mal trae su corrección propuesta."""
    if not isinstance(plan.get("biblia"), dict):
        return [_r(n, False, "Falta la biblia.", "Componer el plan de cine", False, False) for n in REGLAS]

    def revisar() -> list[dict]:
        salida = []
        for revision in REVISIONES:
            r = revision(plan, False)
            r.pop("rehacer", None)
            salida.append(r)
        return salida

    antes = revisar()
    if not corregir or all(r["ok"] for r in antes):
        return antes
    hechas = {}
    for revision in REVISIONES:
        r = revision(plan, True)
        if r["aplicada"]:
            hechas[r["n"]] = r["correccion"]
            if r.get("rehacer") and "escenas" in plan:
                _rehacer(plan)
    despues = revisar()
    for a, r in zip(antes, despues):
        if not a["ok"] and r["ok"]:
            r.update(detalle=a["detalle"], correccion=hechas.get(r["n"]) or a["correccion"], aplicada=True)
        elif not a["ok"]:
            r.update(segura=a["segura"] and r["segura"])
    return despues


def resumen(resultados: list[dict]) -> str:
    malas = [r for r in resultados if not r["ok"]]
    corregidas = [r for r in resultados if r["aplicada"]]
    if not malas:
        return "10 de 10 revisiones bien" + (f" ({len(corregidas)} corregidas solas)" if corregidas else "") + "."
    return f"{10 - len(malas)} de 10 bien. Falta: " + "; ".join(f"{r['regla']} → {r['correccion']}" for r in malas)
