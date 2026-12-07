"""DeepSeek is used only to write the script, and it is optional.

Everything else stays offline. One call writes the script's content in the same
format as a recipe-book seed (title, steps, verses, dialogue, parts…).
`validar.py` validates it, and it is saved as JSON in `~/.cache/backlot-local/ia/`.

From then on, the storyboard, visuals, voice, music and render are built locally
by `guion.planear`. You can edit and render again as often as you like without
calling the API again.

The key is stored in `~/.config/backlot-local/deepseek.env` (permissions 600)
or read from the environment as `DEEPSEEK_API_KEY`. It is never printed, never
returned to the page and never logged.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import time
from pathlib import Path

import httpx

from backlot.local.catalogo import POR_ID

CONFIG = Path.home() / ".config" / "backlot-local" / "deepseek.env"
CACHE = Path.home() / ".cache" / "backlot-local" / "ia"
# Student version (BACKLOT_MODO=alumno): each student's own key and scripts, in their folder (espacio.py); no environment key.
ALUMNO = os.environ.get("BACKLOT_MODO") == "alumno"


def _config() -> Path:
    from backlot.local import espacio
    c = espacio.carpeta()
    if ALUMNO:
        if not c:
            raise RuntimeError("sin carpeta de la persona")
        return c / "claves" / "deepseek.env"
    return c / "claves" / "deepseek.env" if c else CONFIG


def _cache_ia() -> Path:
    from backlot.local import espacio
    c = espacio.carpeta()
    return c / "ia" if c else CACHE
URL = "https://api.deepseek.com"
MODELO = "deepseek-chat"
_FORMATO_CLAVE = re.compile(r"^sk-[A-Za-z0-9_-]{16,200}$")
_SEMILLAS_MD = Path(__file__).resolve().parent / "recetario" / "SEMILLAS.md"
# Families the recipe-book validator knows; «escena» has its own grammar and does not go through here.
# «cine» has its own path (_escribir_cine): the bible and the scenes in the CINE.md JSON, checked by cine/validar.py.
FAMILIAS = ("tutorial", "top", "mimica", "cancion", "novela", "cuento", "render", "promo", "datos", "quiz", "frase")


# ── Key ─────────────────────────────────────────────────────────────────────
def _clave() -> tuple[str | None, str | None]:
    """(key, source). The key saved from the page takes precedence over the environment."""
    if _config().is_file():
        for linea in _config().read_text(encoding="utf-8").splitlines():
            if linea.startswith("DEEPSEEK_API_KEY="):
                valor = linea.split("=", 1)[1].strip()
                if valor:
                    return valor, "pagina"
    if ALUMNO:
        return None, None  # never the server's key: only the one the student saved
    valor = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    return (valor, "entorno") if valor else (None, None)


def estado() -> dict:
    clave, fuente = _clave()
    return {"configurada": bool(clave), "fuente": fuente, "final": clave[-4:] if clave else None, "modelo": MODELO}


def guardar(clave: str) -> dict:
    clave = (clave or "").strip()
    if not _FORMATO_CLAVE.match(clave):
        raise ValueError("Esa no parece una clave de DeepSeek: empieza con «sk-».")
    from backlot.local import espacio
    espacio.guardar_clave(_config(), "DEEPSEEK_API_KEY", clave)
    return estado()


def quitar() -> dict:
    if _config().is_file():
        _config().unlink()
    return estado()


def probar() -> dict:
    """Checks the key against /models, which does not spend tokens."""
    clave, _ = _clave()
    if not clave:
        return {**estado(), "ok": False, "detalle": "No hay clave guardada."}
    try:
        r = httpx.get(f"{URL}/models", headers={"Authorization": f"Bearer {clave}"}, timeout=15)
    except httpx.HTTPError:
        return {**estado(), "ok": False, "detalle": "No se pudo conectar con DeepSeek. Revisa tu internet."}
    if r.status_code == 401:
        return {**estado(), "ok": False, "detalle": "DeepSeek no aceptó la clave."}
    if r.status_code != 200:
        return {**estado(), "ok": False, "detalle": f"DeepSeek respondió {r.status_code}."}
    return {**estado(), "ok": True, "detalle": "La clave funciona."}


# ── Script ──────────────────────────────────────────────────────────────────
def _reglas_familia() -> dict[str, str]:
    """The «Fields by family» section of SEMILLAS.md: the same contract the seeds follow."""
    texto = _SEMILLAS_MD.read_text(encoding="utf-8")
    salida = {}
    for m in re.finditer(r"^- \*\*(\w+)\*\*: (.+)$", texto, re.M):
        salida[m.group(1)] = m.group(2)
    return salida


def _prompt(texto: str, idea: dict) -> list[dict]:
    fam = idea["familia"]
    reglas = _reglas_familia().get(fam, "")
    sistema = (
        "Eres guionista de videos cortos para una plataforma educativa peruana. Escribes en español del Perú, con tuteo, "
        "claro, cálido y concreto. Devuelves SOLO un objeto JSON válido, sin texto alrededor.\n"
        "Prohibido: marcas comerciales; nombres de personas reales o famosas; la palabra «principiantes»; «ya pe»; fechas o días con hora; "
        "política; contenido LGBT; violencia; terror, fantasmas, brujas, hechizos, espíritus o dioses paganos (Inti, Wiracocha, Pachamama, apus); "
        "platos de cerdo (chicharrón, lechón, jamón, tocino…), mariscos y alcohol; consejos médicos riesgosos. "
        "Si es una historia bíblica, sé fiel al texto, describe la muerte como un sueño y cierra con la cita."
    )
    usuario = (
        f"Pedido: «{texto}»\n"
        f"Tipo de video: {idea['nombre']} (familia {fam}).\n"
        "Escribe el contenido completo del video con inicio, desarrollo y cierre, con estos campos:\n"
        "- titulo (≤60), tema (≤60), descripcion (≤160), claves (palabras sueltas ≤220)\n"
        "- opcionales: musica (alegre, pop, epico, calma, misterio, romantico, urbano, infantil, cuna, suspenso, coral, drama, andino), "
        "paleta (papel, noche, neon, selva, mar, dulce, teatro, tecno, oro, pastel, limon, sobrio), formato (vertical u horizontal)\n"
        f"- y los de la familia {fam}: {reglas}\n"
        "- biblia (opcional): {\"tono\": \"…\", \"personajes\": [{\"nombre\": \"…\", \"rasgos\": \"…\"}]} para mantener la continuidad.\n"
        "Respeta exactamente los límites de largo y los valores permitidos. Responde solo con el JSON."
    )
    return [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}]


def _llamar(mensajes: list[dict]) -> tuple[dict, dict]:
    clave, _ = _clave()
    if not clave:
        raise RuntimeError("Falta la clave de DeepSeek. Pégala en «Más opciones».")
    try:
        r = httpx.post(f"{URL}/chat/completions", timeout=120, headers={"Authorization": f"Bearer {clave}"},
                       json={"model": MODELO, "messages": mensajes, "temperature": 0.8, "max_tokens": 2500,
                             "response_format": {"type": "json_object"}})
    except httpx.HTTPError as exc:
        raise RuntimeError("No se pudo conectar con DeepSeek. Revisa tu internet.") from exc
    if r.status_code == 401:
        raise RuntimeError("DeepSeek no aceptó la clave. Cámbiala en «Más opciones».")
    if r.status_code == 402:
        raise RuntimeError("La cuenta de DeepSeek no tiene saldo.")
    if r.status_code != 200:
        raise RuntimeError(f"DeepSeek respondió {r.status_code}. Prueba otra vez en un momento.")
    d = r.json()
    contenido = d["choices"][0]["message"]["content"]
    try:
        semilla = json.loads(contenido)
    except ValueError as exc:
        raise RuntimeError("DeepSeek devolvió un guion que no se pudo leer.") from exc
    return semilla, d.get("usage") or {}


def _prompt_cine(texto: str, idea: dict, duracion: float) -> list[dict]:
    """Cine: DeepSeek writes the bible and the scenes in the CINE.md JSON, with the fixed ids only."""
    from backlot.local.cine import gramatica as G
    sistema = _prompt(texto, idea)[0]["content"]
    palabras = int(G.VELOCIDAD_HABLA * (duracion - 1.0 * max(3, round(duracion / 5))))
    usuario = (
        f"Pedido: «{texto}»\nTipo de video: {idea['nombre']} (cine: personajes que hablan entre sí), de unos {duracion:g} segundos.\n"
        "Devuelve SOLO este JSON:\n"
        '{"biblia": {"objetivo", "publico", "tono", "tema", "tipo", "estructura": [beats], '
        '"personajes": [{"id", "nombre", "rol", "actor", "genero", "apariencia": {"piel", "pelo", "ropa", "acento"}}], '
        '"relaciones": [{"a", "b", "tipo"}], "lugar": {"id", "descripcion"}, "pregunta", "desarrollo", "resolucion", "mensaje_final", '
        '"continuidad": [..]}, '
        '"escenas": [{"beat", "proposito", "luz", "personajes": [{"id", "accion", "emocion", "postura", "mira"}], '
        '"camara": {"plano", "movimiento", "objetivo"}, "transicion", "dialogo": [{"personaje", "texto"}]}]}\n'
        f"Valores permitidos (no inventes otros):\n- tipo: {', '.join(G.TIPOS)}\n"
        f"- beats según el tipo: general {' → '.join(G.BEATS['general'])}; comercial {' → '.join(G.BEATS['comercial'])}; "
        f"educativo {' → '.join(G.BEATS['educativo'])}\n- lugar.id: {', '.join(G.LUGARES)} (uno solo para todo el video)\n"
        f"- actor: persona o nino; genero: f o m; colores en hex #rrggbb\n- accion: {', '.join(G.GESTOS)}\n"
        f"- emocion: {', '.join(G.EMOCIONES)}; postura: de_pie o sentado; mira: id de otro personaje o camara\n"
        f"- plano: {', '.join(G.PLANOS)}; movimiento: {', '.join(G.MOVIMIENTOS)}; objetivo: id de quien habla\n"
        f"- luz: {', '.join(G.LUCES)}; transicion: {', '.join(G.TRANSICIONES)}\n"
        f"Reglas: de 2 a 4 personajes con ids en minúsculas; de 3 a 8 escenas; plano de dos personajes al inicio, plano medio o "
        "primer plano a quien habla y sobre_hombro en las respuestas; cada escena con su propósito; el final responde la pregunta de la "
        f"biblia; en total no más de {palabras} palabras de diálogo (se hablan 2,6 palabras por segundo); el tema se nombra en el diálogo."
    )
    return [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}]


def _revisar_cine(d: dict, texto: str, idea_id: str, duracion: float) -> tuple[list[str], dict | None]:
    """Structural ids (narrativa.desde_json) and then the 10 checks of cine/validar.py on the plan it would render."""
    from backlot.local import guion
    from backlot.local.cine import narrativa
    _, errores = narrativa.desde_json(d, texto, duracion=duracion)
    if errores:
        return errores, None
    plan = guion.planear(idea_id, {"cine_fijo": d, "duracion": duracion}, texto, 0)
    malas = [f"{r['regla']}: {r['detalle']} (corrige: {r['correccion']})" for r in plan["validacion"] if not r["ok"]]
    return malas, plan


def _escribir_cine(texto: str, idea: dict) -> dict:
    from backlot.local.cine import narrativa
    duracion = float(narrativa._duracion(narrativa.G.normalizar(texto)) or idea["duracion"])
    mensajes = _prompt_cine(texto, idea, duracion)
    d, uso = _llamar(mensajes)
    errores, plan = _revisar_cine(d, texto, idea["id"], duracion)
    if errores:
        mensajes += [{"role": "assistant", "content": json.dumps(d, ensure_ascii=False)},
                     {"role": "user", "content": "Corrige estos problemas y devuelve el JSON completo:\n- " + "\n- ".join(errores[:12])}]
        d, uso2 = _llamar(mensajes)
        uso = {k: uso.get(k, 0) + uso2.get(k, 0) for k in set(uso) | set(uso2)
               if isinstance(uso.get(k, 0), int) and isinstance(uso2.get(k, 0), int)}
        errores, plan = _revisar_cine(d, texto, idea["id"], duracion)
        if errores:
            raise RuntimeError("El guion de DeepSeek no pasó la revisión: " + errores[0])
    ident = "ia-" + hashlib.sha1(f"{texto}|{idea['id']}|{time.time()}".encode()).hexdigest()[:12]
    b = d["biblia"]
    semilla = {"id": ident, "idea": idea["id"], "titulo": str(b.get("tema") or idea["nombre"])[:60], "tema": str(b.get("tema") or "")[:60],
               "descripcion": str(b.get("objetivo") or "")[:160], "claves": "", "cine": d}
    _cache_ia().mkdir(parents=True, exist_ok=True)
    (_cache_ia() / f"{ident}.json").write_text(json.dumps({"texto": texto, "modelo": MODELO, "uso": uso, "semilla": semilla},
                                                    ensure_ascii=False, indent=1), encoding="utf-8")
    return {"id": ident, "semilla": semilla, "uso": uso, "validacion": plan["validacion"] if plan else []}


def escribir(texto: str, idea_id: str) -> dict:
    """One generation (plus at most one correction if the validator complains).
    Returns {"id", "semilla", "uso"}. The seed is saved, so it can be rendered again without calling the API."""
    from backlot.local import reglas
    from backlot.local.recetario.validar import validar_semilla

    idea = POR_ID.get(idea_id)
    if idea and idea["familia"] == "cine":
        return _escribir_cine(reglas.limpiar(texto)[0], idea)
    if not idea or idea["familia"] not in FAMILIAS:
        raise RuntimeError("Este tipo de video todavía no se puede escribir con DeepSeek.")
    texto = reglas.limpiar(texto)[0]
    mensajes = _prompt(texto, idea)
    semilla, uso = _llamar(mensajes)
    ident = "ia-" + hashlib.sha1(f"{texto}|{idea_id}|{time.time()}".encode()).hexdigest()[:12]
    semilla.update(id=ident, idea=idea_id)
    errores = validar_semilla(semilla, idea["categoria"])
    if errores:
        # One correction: the validator's own errors are sent back. If it still fails, nothing is kept.
        mensajes += [{"role": "assistant", "content": json.dumps(semilla, ensure_ascii=False)},
                     {"role": "user", "content": "Corrige estos problemas y devuelve el JSON completo:\n- " + "\n- ".join(errores[:12])}]
        semilla, uso2 = _llamar(mensajes)
        semilla.update(id=ident, idea=idea_id)
        uso = {k: uso.get(k, 0) + uso2.get(k, 0) for k in set(uso) | set(uso2)
               if isinstance(uso.get(k, 0), int) and isinstance(uso2.get(k, 0), int)}
        errores = validar_semilla(semilla, idea["categoria"])
        if errores:
            raise RuntimeError("El guion de DeepSeek no pasó la revisión: " + errores[0])
    _cache_ia().mkdir(parents=True, exist_ok=True)
    (_cache_ia() / f"{ident}.json").write_text(json.dumps({"texto": texto, "modelo": MODELO, "uso": uso, "semilla": semilla},
                                                    ensure_ascii=False, indent=1), encoding="utf-8")
    return {"id": ident, "semilla": semilla, "uso": uso}


def obtener(ident: str) -> dict | None:
    """A saved script, in the same shape as a recipe-book scenario (indice.parametros understands it)."""
    if not re.fullmatch(r"ia-[0-9a-f]{12}", ident or ""):
        return None
    ruta = _cache_ia() / f"{ident}.json"
    if not ruta.is_file():
        return None
    s = json.loads(ruta.read_text(encoding="utf-8"))["semilla"]
    idea = POR_ID.get(s.get("idea"))
    if not idea:
        return None
    fijos = ("id", "idea", "titulo", "tema", "descripcion", "claves", "paleta", "musica", "formato", "biblia")
    return {
        "id": ident, "categoria": idea["categoria"], "idea": idea["id"], "semilla": ident, "contexto": "ia",
        "contexto_nombre": "Con DeepSeek", "titulo": s["titulo"], "tema": s["tema"], "descripcion": s["descripcion"],
        "claves": s.get("claves", ""), "formato": s.get("formato") or idea["formato"], "musica": s.get("musica") or idea["musica"],
        "paleta": s.get("paleta") or idea["paleta"], "cierre_contexto": None,
        "contenido": {k: v for k, v in s.items() if k not in fijos}, "biblia": s.get("biblia"),
    }
