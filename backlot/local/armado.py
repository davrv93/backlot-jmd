"""Backlot Local de punta a punta: pedido → idea → guion → voz/música → MP4.

analizar(texto)            sin archivos: ranking, parámetros y guion propuesto
crear(texto, idea, ajustes) crea projects/<id>/ con checkpoints idea → scene_plan
renderizar(id)             voz, música, workspace HyperFrames y render (en hilo)

El tablero de Backlot lee estos proyectos como cualquier otro: etapas,
storyboard, actividad y el MP4 en renders/. Costo de IA: 0.
"""

from __future__ import annotations

import copy
import json
import os
import re
import shlex
import shutil
import subprocess
import threading
import time
import unicodedata
from pathlib import Path

from backlot.local import buscador, estilos, guion, musica, plantilla, reglas, voz
from backlot.local.catalogo import CATEGORIAS, IDEAS, PALETAS, POR_ID
from lib.checkpoint import init_project, write_checkpoint
from lib.events import emit_event
from lib.paths import PROJECTS_DIR

PIPELINE = "estudio-local"
HF = shlex.split(os.environ.get("BACKLOT_HF", "")) or ["npx", "--yes", "--prefer-offline", "hyperframes@0.9.72"]
# Extra render flags for a constrained server (the student version: few workers, software GL). Empty locally.
HF_EXTRA = shlex.split(os.environ.get("BACKLOT_HF_ARGS", ""))
_hilos: dict[str, threading.Thread] = {}
_cerrojo = threading.Lock()


def _slug(texto: str) -> str:
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:48] or "video"


def catalogo() -> dict:
    return {"categorias": CATEGORIAS, "paletas": PALETAS, "ideas": [
        {k: i[k] for k in ("id", "nombre", "categoria", "familia", "formato", "duracion", "paleta", "musica", "voz", "tres", "ejemplos")}
        for i in IDEAS]}


# Del pedido de la persona se respeta esto aunque el contenido venga de un escenario precocido.
_DEL_USUARIO = ("formato", "voz", "genero_voz", "musica", "duracion", "paleta", "mood", "url", "telefono", "usuario", "precio", "moneda",
                "descuento", "fecha", "avisos", "semilla")
# Render quality the person picks: "alta" turns on the expensive 3D passes (motion blur, supersampling,
# sharper shadows) and takes several times longer. Peak bitrate keeps the MP4 easy to share.
CALIDADES = {"normal": {"tope": "8M", "espera": 1800}, "alta": {"tope": "12M", "espera": 5400}}
UMBRAL_RECETARIO = 0.60  # puntaje combinado (denso + léxico) para ofrecer un escenario precocido


def plan_de_escenario(esc: dict, texto: str, p: dict | None = None, variacion: int = 0) -> dict:
    """Plan a partir de un escenario precocido, con lo que la persona pidió por encima. Los cuentos (bíblicos o no)
    llevan su puesta en escena 3D (recetario/puesta.py); «variacion» da otra cámara, hora, colores y decorado."""
    from backlot.local.recetario import indice, puesta
    p = p if p is not None else reglas.extraer(texto, POR_ID[esc["idea"]])
    pe = indice.parametros(esc)
    if esc["idea"] in puesta.IDEAS:
        pe["puesta"] = puesta.de_escenario(esc, int(variacion or 0))
    for k in _DEL_USUARIO:
        if k in p:
            pe[k] = p[k]
    if p.get("aspecto"):
        pe["aspecto"] = {**(pe.get("aspecto") or {}), **p["aspecto"]}
        pe["caracteristicas"] = list(dict.fromkeys((pe.get("caracteristicas") or []) + (p.get("caracteristicas") or [])))
    if p.get("modelo3d") and POR_ID[esc["idea"]]["familia"] == "render":
        pe["modelo3d"] = p["modelo3d"]
    plan = guion.planear(esc["idea"], pe, texto, 0)
    plan["escenario_titulo"], plan["escenario_contexto"] = esc["titulo"], esc["contexto_nombre"]
    return plan


def analizar(texto: str, idea_id: str | None = None, categorias: list[str] | None = None, preferida: str | None = None,
             escenario: str | None = None, recetario: bool = True) -> dict:
    texto, avisos_limpieza = reglas.limpiar(texto)  # sin terror ni platos de cerdo
    busqueda = buscador.elegir(texto)
    if categorias and idea_id not in POR_ID:
        # La persona ya eligió el tipo de video (las fichas del paso 1): se busca solo dentro de él.
        dentro = [r for r in buscador.puntuar(texto) if r["categoria"] in categorias]
        if dentro:
            elegida = dentro[0]["id"]
            # La idea preferida de la ficha gana, salvo que una regla propia de otra idea la supere
            # («canción de cumpleaños» → canción de cumpleaños; «canción sobre mi mamá» → video con letra).
            pref = next((r for r in dentro if r["id"] == preferida), None)
            if pref and dentro[0]["reglas"] <= pref["reglas"] and dentro[0]["puntaje"] - pref["puntaje"] < 0.1:
                elegida = preferida
            busqueda = {**busqueda, "ranking": dentro[:6], "elegida": elegida, "seguro": True}
    elegida = idea_id if idea_id in POR_ID else busqueda["elegida"]
    idea = POR_ID[elegida]
    if idea["familia"] in ("escena", "cine"):
        recetario = False  # escenas animadas y cine salen de su propia gramática, no del recetario

    # Recetario precocido. Si un escenario corresponde de verdad a lo pedido (embedding + palabras propias),
    # va primero; si solo se parece, entra como alternativa y manda lo que escribió la persona.
    candidatos, extra, fuertes, puntaje_escenario = [], [], False, None
    from backlot.local.recetario import biblia, indice
    # biblia.obtener = indice.obtener, y si una historia bíblica aún no está en el índice compilado, desde su semilla.
    if recetario and escenario and biblia.obtener(escenario):
        base = biblia.obtener(escenario)
        candidatos = [base] + [e for _, e in indice.buscar(f"{base['titulo']}. {base['descripcion']}", [base["categoria"]], k=3)
                               if e["semilla"] != base["semilla"]][:1]
        fuertes = True
    elif recetario and not idea_id and indice.disponible():
        res = indice.buscar_detalle(texto, categorias or [idea["categoria"]], k=3)
        if not categorias:
            # Texto libre: si en otra categoría hay un escenario claramente mejor («Zaqueo», «sembrar tomates»), se cambia.
            glob = indice.buscar_detalle(texto, None, k=1)
            # Solo si en la categoría elegida no hay un escenario que corresponda («historia bíblica» se queda en cuentos).
            if glob and indice.fuerte(glob[0]) and glob[0]["escenario"]["categoria"] != idea["categoria"] and not (
                    res and indice.fuerte(res[0])) and (not busqueda["seguro"] or not res or glob[0]["puntaje"] - res[0]["puntaje"] >= 0.15):
                cat = glob[0]["escenario"]["categoria"]
                res = indice.buscar_detalle(texto, [cat], k=3)
                dentro = [r for r in buscador.puntuar(texto) if r["categoria"] == cat]
                elegida = dentro[0]["id"] if dentro else glob[0]["escenario"]["idea"]
                idea = POR_ID[elegida]
                busqueda = {**busqueda, "elegida": elegida}
        if res and res[0]["puntaje"] >= UMBRAL_RECETARIO:
            puntaje_escenario = res[0]["puntaje"]
            fuertes = indice.fuerte(res[0])
            if fuertes:  # la alternativa también debe corresponder; si no, va la versión con tus palabras
                candidatos = [r["escenario"] for r in res[:2] if indice.fuerte(r)]
                extra = [r["escenario"] for r in res[len(candidatos):] if r["puntaje"] >= UMBRAL_RECETARIO
                         and (r["lexico"] is None or r["lexico"] >= 0.34)][:1]
            else:  # solo se parece: entran como ideas listas si comparten algo del tema
                candidatos = [r["escenario"] for r in res if r["puntaje"] >= UMBRAL_RECETARIO
                              and (r["lexico"] is None or r["lexico"] >= 0.34)][:2]

    p = reglas.extraer(texto, idea)
    if idea["familia"] == "escena":
        _con_escena(p, texto)
    planes = guion.versiones(elegida, p, texto)
    if candidatos and (p.get("items") or p.get("letra") or p.get("preguntas")) and not escenario:
        candidatos = []  # la persona trajo su propio contenido (lista, letra o preguntas): manda el suyo
    if candidatos and fuertes and candidatos[0]["idea"] != elegida and not escenario and not (
            busqueda["ranking"] and busqueda["ranking"][0].get("reglas", 0) > 0):
        # El escenario precocido leyó mejor el pedido: «Con tus palabras» se arma con su mismo tipo de video.
        elegida, idea = candidatos[0]["idea"], POR_ID[candidatos[0]["idea"]]
        p = reglas.extraer(texto, idea)
        planes = guion.versiones(elegida, p, texto)
    if candidatos:
        propios = [plan_de_escenario(e, texto) for e in candidatos]
        reglas_plan = planes[0]
        reglas_plan["etiqueta"] = "Con tus palabras"
        if fuertes:
            for plan_e, nombre in zip(propios, ("Sugerida", "Alternativa")):
                plan_e["etiqueta"] = nombre
            otra = [plan_de_escenario(e, texto) for e in extra if len(propios) < 2]
            for plan_e in otra:
                plan_e["etiqueta"] = "Otra idea lista"
            planes = (propios + [reglas_plan] + otra + planes[1:])[:3]
            elegida, idea = candidatos[0]["idea"], POR_ID[candidatos[0]["idea"]]
        else:
            for plan_e, nombre in zip(propios, ("Idea lista", "Otra idea lista")):
                plan_e["etiqueta"] = nombre
            planes = ([reglas_plan] + propios + planes[1:])[:3]
    if idea["familia"] == "cine":
        _con_objetos_cine(planes, texto)
    plan = planes[0]
    ocultar = {"semilla", "avisos"} | ({"A", "B"} if idea["familia"] != "novela" else set())
    if idea["familia"] in ("escena", "cine"):
        ocultar |= {"aspecto", "caracteristicas", "lugar"}  # el lugar y el aspecto que valen son los de la tupla (o los del cine)
    visibles = {k: v for k, v in p.items() if k not in ocultar and v not in ("", [], None)}
    if idea["familia"] == "escena":
        visibles["escena"] = {k: p["escena"].get(k) for k in ("actor", "accion", "lugar", "momento", "hora", "clima", "camara",
                                                              "velocidad", "color", "color2", "confianza", "faltan")}
    if idea["familia"] == "cine" and plan.get("cine"):
        it = plan["cine"]["interpretacion"]
        visibles["cine"] = {"tipo": plan["cine"]["tipo"], "tipo_nombre": plan["cine"]["tipo_nombre"], "lugar": it["lugar"],
                            "duracion": it["duracion"], "tema": it["tema"], "pregunta": it["pregunta"],
                            "personajes": [f"{x['nombre']} ({x['rol']})" for x in it["personajes"]]}
    return {
        "texto": texto, "ranking": busqueda["ranking"], "elegida": elegida, "sugerida": busqueda["elegida"],
        "confianza": busqueda["confianza"], "seguro": busqueda["seguro"], "parametros": visibles,
        "avisos": list(dict.fromkeys(avisos_limpieza + p.get("avisos", []) + (p.get("escena") or {}).get("ajustes", [])
                                     + _avisos_piezas(p.get("escena")) + plan.get("avisos", []))),
        "limitaciones": plan.get("limitaciones", []), "plan": plan, "versiones": planes, "dominio": plan.get("dominio_nombre", ""),
        "recetario": {"usado": bool(candidatos), "primero": bool(candidatos) and fuertes, "puntaje": puntaje_escenario},
        "voz_motores": voz.motores(), "ia_usada": 0,
    }


def _avisos_piezas(escena: dict | None) -> list[str]:
    """«No tengo un modelo de violín»: lo que el grafo de escena no puede dibujar. El actor sustituido por los
    vecinos ya tiene su aviso en «ajustes» («No conozco…»), así que no se repite."""
    e = escena or {}
    por_vecinos = (e.get("fuentes") or {}).get("actor") == "vecinos"
    return [x["mensaje"] for x in e.get("faltan_piezas") or [] if not (x.get("tipo") == "actor" and por_vecinos)]


def _con_escena(p: dict, texto: str) -> None:
    """Escena animada: la tupla sale de escenas.parser (texto ya limpio). Si la persona no pidió música,
    la acción la sugiere (manejar → pop, volar → épica, dormir → cuna)."""
    from backlot.local.escenas import gramatica, parser
    from backlot.local.camara_texto import separar
    p["escena"] = parser.interpretar(separar(texto)[0])  # sin las frases de cámara («la cámara lo sigue desde atrás»)
    if not p.get("mood") and p["escena"]["accion"] in gramatica.MUSICA_ACCION:
        p["mood"] = gramatica.MUSICA_ACCION[p["escena"]["accion"]]


def _con_objetos_cine(planes: list[dict], texto: str) -> None:
    """Cine: los objetos que la persona escribió («sobre el escritorio hay un libro y una laptop») van a cada escena
    como datos.cine.grafo (los mismos objetos y luces del grafo de escenas/; actor1 = el primer personaje). El 3D
    (cine-3d.js) los dibuja con las piezas de assets/js/piezas."""
    from backlot.local.camara_texto import separar
    from backlot.local.escenas import parser
    try:
        g = parser.interpretar(separar(texto)[0]).get("grafo") or {}
    except Exception:  # noqa: BLE001 — sin grafo, el cine queda como antes
        return
    if not g.get("objetos"):
        return
    datos = {"version": g.get("version"), "objetos": g["objetos"], "luces": g.get("luces") or [], "hora": g.get("hora"),
             "clima": g.get("clima"), "faltan_piezas": g.get("faltan_piezas") or []}
    for plan in planes:
        for e in plan.get("escenas") or []:
            c = (e.get("datos") or {}).get("cine")
            if isinstance(c, dict):
                c["grafo"] = copy.deepcopy(datos)


def _aplicar_ajustes(plan: dict, ajustes: dict) -> dict:
    if plan.get("familia") == "editorial":
        from backlot.local import editorial
        return editorial.aplicar_ajustes(plan, ajustes)
    plan = copy.deepcopy(plan)
    if ajustes.get("formato") in guion.FORMATOS:
        plan["formato"] = ajustes["formato"]
        plan["ancho"], plan["alto"] = guion.FORMATOS[plan["formato"]]
    if ajustes.get("calidad") in CALIDADES:
        plan["calidad"] = ajustes["calidad"]
    if ajustes.get("estilo") in estilos.ESTILOS:  # «Estilo de animación»: realista (3D) o uno de los estilizados
        plan["estilo"] = ajustes["estilo"]
    if ajustes.get("paleta") in PALETAS:
        plan["paleta_nombre"] = ajustes["paleta"]
        plan["paleta"] = PALETAS[ajustes["paleta"]]
    if ajustes.get("mood") in musica.ANIMOS:
        plan["mood"] = ajustes["mood"]
        if plan["familia"] != "cancion":
            plan["bpm"] = guion.BPM.get(ajustes["mood"], plan["bpm"])
    if isinstance(ajustes.get("musica"), bool):
        plan["musica"] = ajustes["musica"]
    vz = ajustes.get("voz") or {}
    if isinstance(vz.get("activa"), bool):
        plan["voz"]["activa"] = vz["activa"] and plan["familia"] != "cancion"
    if vz.get("motor") in ("auto", "gemini", "piper", "say"):
        plan["voz"]["motor"] = vz["motor"]
    if vz.get("genero") in ("", "hombre", "mujer"):
        plan["voz"]["genero"] = vz["genero"]
    if isinstance(ajustes.get("marca"), str):
        plan["marca"] = ajustes["marca"][:40]
    if isinstance(ajustes.get("duracion"), (int, float)) and 8 <= ajustes["duracion"] <= 240 and plan.get("meta"):
        plan["meta"] = float(ajustes["duracion"])
    # Textos editados en «Revisa el guion»: solo se aceptan claves que ya existen.
    editadas = {e.get("id"): e for e in ajustes.get("escenas") or [] if isinstance(e, dict)}
    # Removed scenes: never the cover or the closing, and at least one in between remains.
    medio = plan["escenas"][1:-1]
    quedan = [e for e in medio if not (editadas.get(e["id"]) or {}).get("quitar")]
    if medio and quedan and len(quedan) < len(medio):
        plan["escenas"] = [plan["escenas"][0]] + quedan + [plan["escenas"][-1]]
    for e in plan["escenas"]:
        nuevo = editadas.get(e["id"])
        if not nuevo:
            continue
        for k, v in (nuevo.get("textos") or {}).items():
            if k in e["textos"] and type(v) is type(e["textos"][k]):
                e["textos"][k] = v[:400] if isinstance(v, str) else v
        if isinstance(nuevo.get("voz"), str):
            e["voz"] = guion.plano(nuevo["voz"])[:600]
        if isinstance(nuevo.get("dialogo"), list) and (e.get("datos") or {}).get("cine"):
            _editar_dialogo(e["datos"]["cine"], nuevo["dialogo"])
        if isinstance(nuevo.get("camara"), str):  # «Cámara» de la escena (camara_texto.py); vacío = la del pedido
            from backlot.local import camara_texto
            camara_texto.aplicar(e, nuevo["camara"], (plan.get("camara") or {}).get("pista"))
    plan["titulo"] = guion.plano(plan["escenas"][0]["textos"].get("titulo") or plan["titulo"]) or plan["titulo"]
    if plan.get("familia") == "cine" and plan.get("biblia"):
        return guion.cine_finalizar(guion.cronometrar(plan))  # voz y subtítulos desde el diálogo, y el validador otra vez
    return guion.cronometrar(plan)


def _editar_dialogo(cine: dict, cambios: list) -> None:
    """«Editar guion» del cine: la línea de cada personaje, en orden. Acepta textos sueltos o {personaje, texto};
    el hablante solo cambia a alguien que está en la escena. Una línea vacía no borra: se ignora."""
    presentes = {p["id"] for p in cine.get("personajes") or []}
    for d, nuevo in zip(cine.get("dialogo") or [], cambios):
        texto = nuevo if isinstance(nuevo, str) else (nuevo.get("texto") if isinstance(nuevo, dict) else None)
        if isinstance(texto, str) and guion.plano(texto).strip():
            d["texto"] = reglas.limpiar(guion.plano(texto).strip()[:240])[0]
        if isinstance(nuevo, dict) and nuevo.get("personaje") in presentes:
            d["personaje"] = nuevo["personaje"]


def _artefactos(plan: dict) -> dict:
    escenas = plan["escenas"]
    brief = {
        "version": "1.0", "title": plan["titulo"][:120], "hook": guion.plano(escenas[0]["textos"].get("titulo", "")) or plan["titulo"],
        "key_points": [guion.plano(e["textos"].get("titulo") or e["textos"].get("texto") or e["textos"].get("palabra")
                                   or " ".join(e["textos"].get("subtitulos") or []) or e["tipo"]) or e["tipo"]
                       for e in escenas[1:-1]] or [plan["titulo"]],
        "tone": plan["mood"], "style": f"Backlot Local · {plan['idea_nombre']}"
        + (f" · estilo {estilos.ESTILOS[plan['estilo']]['nombre']}" if estilos.estilizado(plan) else ""),
        "target_platform": "tiktok" if plan["formato"] == "vertical" else "youtube",
        "target_duration_seconds": plan["duracion"],
        "metadata": {"idea": plan["idea"], "pedido": plan.get("pedido", ""), "ia_usada": 0},
    }
    script = {"version": "1.0", "title": plan["titulo"][:120], "total_duration_seconds": plan["duracion"], "sections": [
        {"id": e["id"], "label": e["tipo"], "text": e["voz"] or guion.plano(" · ".join(str(v) for v in e["textos"].values() if isinstance(v, str))) or e["tipo"],
         "start_seconds": e["inicio"], "end_seconds": round(e["inicio"] + e["dur"], 3)} for e in escenas]}
    tipo = {"portada": "text_card", "cierre": "text_card", "paso": "diagram", "puesto": "text_card", "cifra": "diagram", "rasgo": "animation"}
    scene_plan = {"version": "1.0", "scenes": [
        {"id": e["id"], "type": "animation" if e.get("tres") else tipo.get(e["tipo"], "animation"),
         "description": f"{e['tipo']} · visual {e.get('tres') or e.get('p5') or 'sin visual'} · " + guion.plano(json.dumps(e["textos"], ensure_ascii=False))[:180],
         "start_seconds": e["inicio"], "end_seconds": round(e["inicio"] + e["dur"], 3), "script_section_id": e["id"]} for e in escenas]}
    return {"brief": brief, "script": script, "scene_plan": scene_plan}


def _guardar_plan(pdir: Path, plan: dict) -> None:
    (pdir / "artifacts").mkdir(parents=True, exist_ok=True)
    (pdir / "artifacts" / "plan_local.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")


def _estado(pdir: Path, **campos) -> dict:
    ruta = pdir / "artifacts" / "estado_local.json"
    actual = json.loads(ruta.read_text()) if ruta.is_file() else {}
    actual.update(campos, actualizado=time.time())
    ruta.write_text(json.dumps(actual, ensure_ascii=False), encoding="utf-8")
    return actual


def leer_estado(pid: str) -> dict:
    pdir = PROJECTS_DIR / pid
    ruta = pdir / "artifacts" / "estado_local.json"
    estado = json.loads(ruta.read_text()) if ruta.is_file() else {"fase": "desconocida"}
    estado["trabajando"] = pid in _hilos and _hilos[pid].is_alive()
    return estado


def escena_pedida(d: dict | None) -> dict | None:
    """The scene the person chose by hand in the editor (who, does what, where, when, camera).
    It is resolved against the grammar: if something does not fit, the nearest valid option is used."""
    from backlot.local.escenas import gramatica as G
    if not isinstance(d, dict) or d.get("actor") not in G.ACTORES:
        return None
    actor = d["actor"]
    momento = d.get("momento") if d.get("momento") in G.MOMENTOS else "dia"
    accion, lugar = G.resolver(actor, d.get("accion") if d.get("accion") in G.ACCIONES else None,
                               d.get("lugar") if d.get("lugar") in G.LUGARES else None, momento)
    return {"actor": actor, "accion": accion, "lugar": lugar, "momento": G.resolver_momento(momento, lugar),
            "camara": d.get("camara") if d.get("camara") in G.CAMARAS else "lateral"}


def _plan_escena_editada(texto: str, elegida: dict) -> dict:
    from backlot.local.escenas import parser
    from backlot.local.camara_texto import separar
    base = parser.interpretar(separar(texto)[0])
    cambio_nombres = elegida["actor"] != base.get("actor") or elegida["lugar"] != base.get("lugar")
    base.update(elegida)
    base["fuentes"] = {**(base.get("fuentes") or {}), "camara": "texto", "momento": "texto"}
    if cambio_nombres:
        base["superficie"] = {}  # the request's words («carro», «Panamericana») no longer describe what is shown
    base["ajustes"] = list(base.get("ajustes") or []) + ["editada a mano"]
    idea = POR_ID["esc-animada"]
    p = reglas.extraer(texto, idea)
    p["escena"] = base
    return guion.planear("esc-animada", p, texto, 0)


def _variacion(v) -> int:
    try:
        return max(0, min(999, int(v or 0)))
    except (TypeError, ValueError):
        return 0


def plan_elegido(texto: str, idea_id: str | None, variante: int = 0, escenario: str | None = None, escena: dict | None = None,
                 variacion: int | None = None) -> dict:
    """El plan exacto que la persona eligió: de un escenario precocido o de las reglas (versión 0..2).
    variacion: otra puesta en escena del mismo cuento (cámara, hora si el texto no la fija, colores, decorado)."""
    elegida = escena_pedida(escena)
    if elegida and (idea_id in (None, "esc-animada")):
        return _plan_escena_editada(texto, elegida)
    if escenario:
        from backlot.local.recetario import biblia
        esc = biblia.obtener(escenario)  # el índice compilado o, para historias bíblicas sin recompilar, la semilla
        if esc:
            return plan_de_escenario(esc, texto, variacion=_variacion(variacion))
    planes = analizar(texto, idea_id, recetario=False)["versiones"]
    return planes[max(0, min(variante, len(planes) - 1))]


def con_empresa(ajustes: dict | None, idea_id: str | None) -> bool:
    """¿Este pedido va con los datos de «Tu empresa»? Solo para anuncios (o texto libre sin idea elegida)."""
    d = (ajustes or {}).get("empresa")
    if not isinstance(d, dict) or not str(d.get("nombre") or "").strip() or not str(d.get("producto") or "").strip():
        return False
    return idea_id is None or idea_id not in POR_ID or POR_ID[idea_id]["categoria"] == "promo"


def plan_base(texto: str, idea_id: str | None, variante: int = 0, ajustes: dict | None = None, escenario: str | None = None) -> dict:
    """El plan antes de los cambios del editor: con los datos de la empresa si vienen, o el que eligió la persona."""
    ajustes = ajustes or {}
    if con_empresa(ajustes, idea_id):
        from backlot.local import empresa
        semilla = ajustes.get("version_empresa") if isinstance(ajustes.get("version_empresa"), int) else 0
        idea = idea_id if idea_id in POR_ID else None
        return empresa.plan(texto, idea, ajustes["empresa"], max(0, semilla), ajustes.get("formato"))
    return plan_elegido(texto, idea_id, variante, escenario, ajustes.get("escena"), ajustes.get("variacion"))


def vista(texto: str, idea_id: str | None, variante: int = 0, ajustes: dict | None = None, escenario: str | None = None) -> str:
    """HTML de la vista previa en vivo: el mismo plan que se renderizaría, reproducido en el navegador."""
    plan = _aplicar_ajustes(plan_base(texto, idea_id, variante, ajustes, escenario), ajustes or {})
    if plan.get("familia") == "editorial":
        from backlot.local import editorial
        return editorial.documento_vista(plan)
    if estilos.estilizado(plan):
        return estilos.documento(plan, plan["estilo"], vista=True)
    return plantilla.documento(plan, vista=True)


def plan_con_ajustes(texto: str, idea_id: str | None, variante: int = 0, ajustes: dict | None = None, escenario: str | None = None) -> dict:
    """The plan as it will be rendered, with the editor's changes applied (so the page shows the new texts)."""
    return _aplicar_ajustes(plan_base(texto, idea_id, variante, ajustes, escenario), ajustes or {})


def proyectos(limite: int = 24, carpeta: str = "") -> list[dict]:
    """Videos locales ya renderizados, del más nuevo al más viejo. carpeta: subcarpeta de una persona (versión alumno)."""
    salida = []
    for pdir in sorted((PROJECTS_DIR / carpeta).glob("local-*"), reverse=True):
        ruta = pdir / "artifacts" / "estado_local.json"
        if not ruta.is_file():
            continue
        try:
            e = json.loads(ruta.read_text())
            plan = json.loads((pdir / "artifacts" / "plan_local.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if e.get("fase") != "listo" or not e.get("mp4") or not (pdir / e["mp4"]).is_file():
            continue
        salida.append({"id": pdir.name, "titulo": plan.get("titulo") or plan.get("idea_nombre"), "idea": plan.get("idea_nombre"),
                       "mp4": e["mp4"], "duracion": e.get("duracion") or plan.get("duracion"), "formato": plan.get("formato"),
                       "estilo": estilos.ESTILOS[plan["estilo"]]["nombre"] if estilos.estilizado(plan) else None,
                       "creado": e.get("actualizado")})
        if len(salida) >= limite:
            break
    return salida


def leer_plan(pid: str) -> dict:
    return json.loads((PROJECTS_DIR / pid / "artifacts" / "plan_local.json").read_text(encoding="utf-8"))


def sugerir(texto: str, idea_id: str, tipo: str, campo: str, actual: str = "") -> list[str]:
    idea = POR_ID[idea_id]
    return guion.sugerencias(idea_id, reglas.extraer(texto, idea), texto, tipo, campo, actual)


def crear(texto: str, idea_id: str | None = None, ajustes: dict | None = None, variante: int = 0, escenario: str | None = None,
          carpeta: str = "", plan: dict | None = None) -> str:
    """carpeta: subcarpeta de la persona (versión alumno): el id queda «<carpeta>/local-…». plan: el ya armado (y revisado)."""
    plan = plan or _aplicar_ajustes(plan_base(texto, idea_id, variante, ajustes, escenario), ajustes or {})
    pid = (carpeta + "/" if carpeta else "") + "local-" + time.strftime("%Y%m%d-%H%M%S")
    with _cerrojo:  # dos pedidos en el mismo segundo no comparten carpeta
        base, n = pid, 2
        while (PROJECTS_DIR / pid).exists():
            pid, n = f"{base}-{n}", n + 1
        (PROJECTS_DIR / pid).mkdir(parents=True)
    pdir = init_project(pid, title=plan["titulo"][:120] or "Video local", pipeline_type=PIPELINE)
    _guardar_plan(pdir, plan)
    art = _artefactos(plan)
    meta = {"motor": "backlot-local", "ia_usada": 0, "idea": plan["idea"], "escenario": plan.get("escenario"), "escena": plan.get("escena"),
            "ranking": [{k: r[k] for k in ("id", "puntaje", "motivos")} for r in buscador.elegir(texto)["ranking"][:3]]}
    write_checkpoint(PROJECTS_DIR, pid, "idea", "completed", {"brief": art["brief"]}, pipeline_type=PIPELINE, metadata=meta,
                     cost_snapshot={"total_usd": 0.0})
    write_checkpoint(PROJECTS_DIR, pid, "script", "completed", {"script": art["script"]}, pipeline_type=PIPELINE)
    write_checkpoint(PROJECTS_DIR, pid, "scene_plan", "completed", {"scene_plan": art["scene_plan"]}, pipeline_type=PIPELINE)
    emit_event(pdir, {"tool": "backlot_local", "event": "finish", "success": True, "cost_usd": 0.0,
                      "nota": f"Idea «{plan['idea_nombre']}» elegida sin IA" + (f" (escenario precocido {plan['escenario']})" if plan.get("escenario") else "")
                      + (" · escena " + " · ".join(str(plan["escena"][k]) for k in ("actor", "accion", "lugar", "momento", "camara"))
                         if plan.get("escena") else "")})
    _estado(pdir, fase="guion", progreso=0.3, mensaje="Guion listo. Falta renderizar.", avisos=plan.get("avisos", []))
    return pid


def actualizar(pid: str, ajustes: dict) -> dict:
    """Aplica cambios del guion a un proyecto existente (antes de renderizar)."""
    pdir = PROJECTS_DIR / pid
    plan = _aplicar_ajustes(leer_plan(pid), ajustes)
    _guardar_plan(pdir, plan)
    art = _artefactos(plan)
    write_checkpoint(PROJECTS_DIR, pid, "script", "completed", {"script": art["script"]}, pipeline_type=PIPELINE)
    write_checkpoint(PROJECTS_DIR, pid, "scene_plan", "completed", {"scene_plan": art["scene_plan"]}, pipeline_type=PIPELINE)
    return plan


def _render(pid: str) -> None:
    pdir = PROJECTS_DIR / pid
    inicio = time.time()
    try:
        plan = leer_plan(pid)
        if plan.get("familia") == "editorial":
            return _render_editorial(pid, pdir, plan, inicio)
        ws = pdir / "hyperframes"
        audio_dir = ws / "assets" / "audio"
        if audio_dir.exists():
            shutil.rmtree(audio_dir)
        audio_dir.mkdir(parents=True)
        notas: list[str] = []

        _estado(pdir, fase="voz", progreso=0.4, mensaje="Generando la voz…" if plan["voz"]["activa"] else "Sin voz: sigue la música.")
        voces, notas_voz = voz.generar(plan, audio_dir)
        notas += notas_voz
        plan = guion.cronometrar(plan, {k: v["dur"] for k, v in voces.items()})
        if plan.get("familia") == "cine":
            from backlot.local.cine import labios
            labios.aplicar(plan, voces)  # tiempos reales de cada línea (y de cada palabra con whisper) → visemas

        pistas = {"voces": []}
        if plan.get("musica", True):
            _estado(pdir, fase="musica", progreso=0.5, mensaje="Componiendo la música en local…")
            melodia = None
            if plan.get("guia_melodia"):
                melodia = [(e["inicio"] + i * e["textos"]["linea"], e["textos"]["linea"]) for e in plan["escenas"] if e["tipo"] == "letra"
                           for i in range(len(e["textos"]["lineas"]))]
            musica.sintetizar(audio_dir / "musica.wav", plan["duracion"], plan["mood"], plan["bpm"], plan["escenas"][0]["semilla"], melodia)
            pistas["musica"] = "assets/audio/musica.wav"
        for e in plan["escenas"]:
            if e["id"] in voces:
                pistas["voces"].append({"src": f"assets/audio/{voces[e['id']]['archivo'].name}", "inicio": e["inicio"] + 0.35, "dur": voces[e["id"]]["dur"]})

        if estilos.estilizado(plan):
            _estado(pdir, fase="armado", progreso=0.6, mensaje=f"Armando las escenas en estilo {estilos.ESTILOS[plan['estilo']]['nombre']}…")
            for viejo in ("index.html", "assets/lib", "assets/js", "assets/css"):  # restos de un render realista anterior
                ruta = ws / viejo
                if ruta.is_dir():
                    shutil.rmtree(ruta)
            estilos.construir(plan, ws, pistas)
        else:
            _estado(pdir, fase="armado", progreso=0.6, mensaje="Armando la composición (GSAP + p5 + three.js)…")
            plantilla.construir(plan, ws, pistas)
        _guardar_plan(pdir, plan)
        activos = [{"id": "index", "type": "animation", "path": "hyperframes/index.html", "source_tool": "backlot_local", "scene_id": "todas", "cost_usd": 0.0}]
        if pistas.get("musica"):
            activos.append({"id": "musica", "type": "music", "path": "hyperframes/assets/audio/musica.wav", "source_tool": "backlot_local.musica",
                            "scene_id": "todas", "cost_usd": 0.0, "duration_seconds": plan["duracion"]})
        for k, v in voces.items():
            activos.append({"id": f"voz-{k}", "type": "narration", "path": f"hyperframes/assets/audio/{v['archivo'].name}", "source_tool": "backlot_local.voz",
                            "scene_id": k, "cost_usd": 0.0, "duration_seconds": round(v["dur"], 2), "provider": v["motor"]})
        write_checkpoint(PROJECTS_DIR, pid, "assets", "completed", {"asset_manifest": {"version": "1.0", "assets": activos, "total_cost_usd": 0.0}},
                         pipeline_type=PIPELINE, cost_snapshot={"total_usd": 0.0})

        _estado(pdir, fase="render", progreso=0.7, mensaje="Renderizando el MP4 en esta máquina…", notas=notas)
        nombre = _slug(plan["titulo"]) + ".mp4"
        salida = pdir / "renders" / nombre
        salida.parent.mkdir(parents=True, exist_ok=True)
        emit_event(pdir, {"tool": "hyperframes_compose", "event": "start", "output_path": str(salida)})
        cal = CALIDADES[plan.get("calidad") if plan.get("calidad") in CALIDADES else "normal"]
        proc = subprocess.run(HF + ["render", "--output", str(salida), "--fps", str(plan["fps"]), "--quality", "standard", "--max-bitrate", cal["tope"]] + HF_EXTRA,
                              cwd=ws, capture_output=True, text=True, timeout=cal["espera"])
        if proc.returncode != 0 or not salida.is_file():
            cola = (proc.stderr or proc.stdout or "")[-1200:]
            emit_event(pdir, {"tool": "hyperframes_compose", "event": "error", "error": cola[-300:]})
            raise RuntimeError("hyperframes render falló:\n" + cola)
        emit_event(pdir, {"tool": "hyperframes_compose", "event": "finish", "output_path": str(salida), "success": True, "cost_usd": 0.0,
                          "duration_s": round(time.time() - inicio, 1)})
        reporte = {"version": "1.0", "outputs": [{"path": f"renders/{nombre}", "format": "mp4", "resolution": f"{plan['ancho']}x{plan['alto']}",
                                                  "fps": plan["fps"], "duration_seconds": plan["duracion"], "file_size_bytes": salida.stat().st_size}],
                   "render_time_seconds": round(time.time() - inicio, 1), "warnings": notas}
        write_checkpoint(PROJECTS_DIR, pid, "compose", "completed", {"render_report": reporte}, pipeline_type=PIPELINE, cost_snapshot={"total_usd": 0.0})
        motor_voz = sorted({v["motor"] for v in voces.values()})
        _estado(pdir, fase="listo", progreso=1.0, mensaje="¡Video listo!", mp4=f"renders/{nombre}", notas=notas,
                segundos=round(time.time() - inicio, 1), voz=motor_voz, duracion=plan["duracion"])
    except Exception as exc:  # el hilo nunca debe morir en silencio
        _estado(pdir, fase="error", progreso=1.0, mensaje=str(exc)[:1500])


def _render_editorial(pid: str, pdir: Path, plan: dict, inicio: float) -> None:
    """Anuncio editorial: la plantilla con los textos del plan, render con la misma versión y calidad que el original."""
    from backlot.local import editorial
    ws = pdir / "hyperframes"
    if ws.exists():
        shutil.rmtree(ws)
    _estado(pdir, fase="armado", progreso=0.55, mensaje="Armando los planos (three.js por capas)…")
    editorial.construir(plan, ws)
    activos = [{"id": "index", "type": "animation", "path": "hyperframes/index.html", "source_tool": "backlot_local.editorial", "scene_id": "todas", "cost_usd": 0.0},
               {"id": "qr", "type": "image", "path": f"hyperframes/{editorial.QR_ARCHIVO}", "source_tool": "backlot_local.editorial", "scene_id": "cta", "cost_usd": 0.0}]
    if plan.get("musica", True):
        activos.append({"id": "musica", "type": "music", "path": f"hyperframes/{plan['musica_archivo']}", "source_tool": "plantilla editorial",
                        "scene_id": "todas", "cost_usd": 0.0, "duration_seconds": plan["duracion"]})
    write_checkpoint(PROJECTS_DIR, pid, "assets", "completed", {"asset_manifest": {"version": "1.0", "assets": activos, "total_cost_usd": 0.0}},
                     pipeline_type=PIPELINE, cost_snapshot={"total_usd": 0.0})
    _estado(pdir, fase="render", progreso=0.7, mensaje="Renderizando el MP4 en esta máquina (calidad de entrega)…", notas=[])
    nombre = _slug(plan["titulo"]) + ".mp4"
    salida = pdir / "renders" / nombre
    salida.parent.mkdir(parents=True, exist_ok=True)
    emit_event(pdir, {"tool": "hyperframes_compose", "event": "start", "output_path": str(salida)})
    proc = subprocess.run(editorial.HF + editorial.RENDER + ["-o", str(salida)], cwd=ws, capture_output=True, text=True,
                          timeout=CALIDADES["alta"]["espera"])
    (pdir / "renders" / "render.log").write_text((proc.stdout or "") + (proc.stderr or ""), encoding="utf-8")
    if proc.returncode != 0 or not salida.is_file():
        cola = (proc.stderr or proc.stdout or "")[-1200:]
        emit_event(pdir, {"tool": "hyperframes_compose", "event": "error", "error": cola[-300:]})
        raise RuntimeError("hyperframes render falló:\n" + cola)
    emit_event(pdir, {"tool": "hyperframes_compose", "event": "finish", "output_path": str(salida), "success": True, "cost_usd": 0.0,
                      "duration_s": round(time.time() - inicio, 1)})
    reporte = {"version": "1.0", "outputs": [{"path": f"renders/{nombre}", "format": "mp4", "resolution": f"{plan['ancho']}x{plan['alto']}",
                                              "fps": plan["fps"], "duration_seconds": plan["duracion"], "file_size_bytes": salida.stat().st_size}],
               "render_time_seconds": round(time.time() - inicio, 1), "warnings": []}
    write_checkpoint(PROJECTS_DIR, pid, "compose", "completed", {"render_report": reporte}, pipeline_type=PIPELINE, cost_snapshot={"total_usd": 0.0})
    _estado(pdir, fase="listo", progreso=1.0, mensaje="¡Video listo!", mp4=f"renders/{nombre}", notas=[],
            segundos=round(time.time() - inicio, 1), voz=[], duracion=plan["duracion"])


def renderizar(pid: str) -> dict:
    with _cerrojo:
        hilo = _hilos.get(pid)
        if hilo and hilo.is_alive():
            return leer_estado(pid)
        if not (PROJECTS_DIR / pid / "artifacts" / "plan_local.json").is_file():
            raise FileNotFoundError(pid)
        _estado(PROJECTS_DIR / pid, fase="cola", progreso=0.35, mensaje="Preparando…", mp4=None)
        hilo = threading.Thread(target=_render, args=(pid,), daemon=True, name=f"render-{pid}")
        _hilos[pid] = hilo
        hilo.start()
    return leer_estado(pid)


def renderizar_ya(pid: str) -> dict:
    """Versión bloqueante (CLI y pruebas)."""
    _render(pid)
    return leer_estado(pid)
