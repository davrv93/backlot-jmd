"""Valida las semillas del recetario (backlot/local/recetario/semillas/<categoria>.json).

    .venv/bin/python -m backlot.local.recetario.validar            # todas
    .venv/bin/python -m backlot.local.recetario.validar tutorial   # una

Una semilla es una situación concreta con su contenido completo. El compilador
la multiplica por contextos (≥1000 escenarios por categoría) y el índice de
embeddings la encuentra al vuelo. Este validador es estricto a propósito:
lo que pasa aquí, se renderiza sin sorpresas.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from backlot.local.catalogo import IDEAS, POR_ID
from backlot.local.modelos3d import MODELOS as MODELOS_3D

CARPETA = Path(__file__).resolve().parent / "semillas"
# Categorías sin recetario precocido: su guion sale de su propia gramática (escenas animadas, backlot/local/escenas;
# cine, backlot/local/cine).
SIN_RECETARIO = {"escena", "cine"}
CATEGORIAS = sorted({i["categoria"] for i in IDEAS} - SIN_RECETARIO)
POSES = {"saludar", "correr", "nadar", "cocinar", "bailar", "pensar", "manejar", "pescar", "dormir", "comer", "volar", "levantar", "actuar"}
EMOCIONES = {"feliz", "triste", "sorpresa", "enojo", "miedo", "risa"}
VISUALES_P5 = {"particulas", "bokeh", "confeti", "ondas", "barras", "notas", "muneco", "telon", "reloj", "lluvia", "estrellas", "ciudad",
               "bosque", "mar", "grafico", "flujo", "papel", "corazones", "codigo", "mapa", "cuadricula", "rayos", "carita"}
PALETAS = {"papel", "noche", "neon", "selva", "mar", "dulce", "teatro", "tecno", "oro", "pastel", "limon", "sobrio"}
MUSICA = {"alegre", "pop", "epico", "calma", "misterio", "romantico", "urbano", "infantil", "cuna", "suspenso", "coral", "drama", "andino"}
PROHIBIDO = re.compile(r"principiante|ya pe\b|terror|fantasma|embrujad|paranormal|vampir|\bbruj[ao]s?\b|hechiz|"
                       r"wiracocha|viracocha|pachamama|mama quilla|pariacaca|illapa|nunkui|mama cocha|ekeko|hijos? del sol|pago a la tierra|"
                       r"chicharr[oó]n(?:es)?(?! de (?:pescado|pollo))|lech[oó]n\b|jam[oó]n|tocino|salchich|chorizo|carapulcra(?! (?:con|de) pollo)|butifarra|panceta|morcilla|"
                       r"(?:carne|costillas?|adobo|lomo|chuleta)s? de (?:cerdo|chancho)|(?:cerdo|chancho) al |"
                       r"lgbt|\bgay\b|lesbian|trans\b|queer|coca.?cola|pepsi|nike|adidas|apple|samsung|disney|marvel|pok[eé]mon|"
                       r"\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+\d|\b\d{1,2}\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|"
                       r"agosto|setiembre|septiembre|octubre|noviembre|diciembre)", re.I)


def _par(x, donde, errores, max_titulo=30, max_texto=120):
    if not isinstance(x, str) or "|" not in x:
        errores.append(f"{donde}: debe ser «Título|texto»")
        return
    t, d = x.split("|", 1)
    if not t.strip() or len(t) > max_titulo:
        errores.append(f"{donde}: título vacío o de más de {max_titulo} caracteres ({t!r})")
    if not d.strip() or len(d) > max_texto:
        errores.append(f"{donde}: texto vacío o de más de {max_texto} caracteres")


def _lista(x, n_min, n_max, donde, errores):
    if not isinstance(x, list) or not n_min <= len(x) <= n_max:
        errores.append(f"{donde}: lista de {n_min} a {n_max} elementos")
        return False
    return True


def validar_semilla(s: dict, categoria: str) -> list[str]:
    e: list[str] = []
    sid = s.get("id", "?")
    pre = f"{categoria}/{sid}"
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", str(s.get("id", ""))) or len(s.get("id", "")) > 60:
        e.append(f"{pre}: id en minúsculas-con-guiones (≤60)")
    idea = POR_ID.get(s.get("idea"))
    if not idea or idea["categoria"] != categoria:
        e.append(f"{pre}: «idea» debe ser una idea de la categoría {categoria}")
        return e
    fam = idea["familia"]
    for campo, maximo in (("titulo", 60), ("tema", 60), ("descripcion", 160), ("claves", 220)):
        v = s.get(campo)
        if not isinstance(v, str) or not v.strip() or len(v) > maximo:
            e.append(f"{pre}: «{campo}» obligatorio, ≤{maximo} caracteres")
    if s.get("paleta") is not None and s["paleta"] not in PALETAS:
        e.append(f"{pre}: paleta desconocida")
    if s.get("musica") is not None and s["musica"] not in MUSICA:
        e.append(f"{pre}: musica desconocida")
    if s.get("formato") is not None and s["formato"] not in ("vertical", "horizontal"):
        e.append(f"{pre}: formato vertical u horizontal")

    if fam == "tutorial":
        if _lista(s.get("pasos"), 3, 7, f"{pre}.pasos", e):
            for i, p in enumerate(s["pasos"]):
                _par(p, f"{pre}.pasos[{i}]", e, 28, 120)
        if not isinstance(s.get("cierre"), str) or len(s.get("cierre", "")) > 60:
            e.append(f"{pre}: «cierre» (≤60)")
    elif fam == "top":
        if _lista(s.get("items"), 2, 10, f"{pre}.items", e):
            for i, p in enumerate(s["items"]):
                _par(p, f"{pre}.items[{i}]", e, 32, 120)
        if not isinstance(s.get("cierre"), str) or len(s.get("cierre", "")) > 60:
            e.append(f"{pre}: «cierre» (≤60)")
    elif fam == "mimica":
        emociones = idea["id"] == "mim-emociones"
        if _lista(s.get("palabras"), 4, 8, f"{pre}.palabras", e):
            for i, par in enumerate(s["palabras"]):
                validas = EMOCIONES if emociones else POSES
                if not (isinstance(par, list) and len(par) == 2 and isinstance(par[0], str) and 0 < len(par[0]) <= 28 and par[1] in validas):
                    e.append(f"{pre}.palabras[{i}]: [palabra (≤28), {'emoción' if emociones else 'pose'} de {sorted(validas)}]")
    elif fam == "cancion":
        if _lista(s.get("estrofas"), 1, 2, f"{pre}.estrofas", e):
            for i, est in enumerate(s["estrofas"]):
                if not (isinstance(est, list) and len(est) == 4 and all(isinstance(l, str) and 0 < len(l) <= 50 for l in est)):
                    e.append(f"{pre}.estrofas[{i}]: 4 versos de ≤50 caracteres")
        coro = s.get("coro")
        if not (isinstance(coro, list) and len(coro) == 2 and all(isinstance(l, str) and 0 < len(l) <= 50 for l in coro)):
            e.append(f"{pre}.coro: 2 versos de ≤50 caracteres")
    elif fam == "novela":
        for campo, maximo in (("lugar", 40), ("narracion", 150), ("giro", 120)):
            if not isinstance(s.get(campo), str) or not s[campo].strip() or len(s[campo]) > maximo:
                e.append(f"{pre}: «{campo}» obligatorio (≤{maximo})")
        if not (isinstance(s.get("personajes"), list) and len(s["personajes"]) == 2 and all(isinstance(x, str) and 0 < len(x) <= 18 for x in s["personajes"])):
            e.append(f"{pre}: «personajes» [A, B] (≤18 cada uno)")
        if _lista(s.get("dialogos"), 4, 8, f"{pre}.dialogos", e):
            for i, d in enumerate(s["dialogos"]):
                if not (isinstance(d, list) and len(d) == 2 and d[0] in ("A", "B") and isinstance(d[1], str) and 0 < len(d[1]) <= 90):
                    e.append(f"{pre}.dialogos[{i}]: [\"A\"|\"B\", línea ≤90]")
    elif fam == "cuento":
        if _lista(s.get("partes"), 3, 6, f"{pre}.partes", e):
            for i, p in enumerate(s["partes"]):
                if not (isinstance(p, list) and len(p) == 2 and isinstance(p[0], str) and 0 < len(p[0]) <= 150 and p[1] in VISUALES_P5):
                    e.append(f"{pre}.partes[{i}]: [texto ≤150, visual p5 de la lista]")
        if not isinstance(s.get("moraleja"), str) or not s["moraleja"].strip() or len(s["moraleja"]) > 90:
            e.append(f"{pre}: «moraleja» (≤90)")
    elif fam == "render":
        if s.get("objeto") not in MODELOS_3D:
            e.append(f"{pre}: «objeto» debe ser uno de {sorted(MODELOS_3D)}")
        if not isinstance(s.get("aspecto"), str) or len(s["aspecto"]) > 80:
            e.append(f"{pre}: «aspecto» texto libre ≤80 («rojo de madera en el campo», puede ir vacío)")
        if _lista(s.get("rasgos"), 2, 4, f"{pre}.rasgos", e):
            for i, p in enumerate(s["rasgos"]):
                _par(p, f"{pre}.rasgos[{i}]", e, 26, 70)
    elif fam == "promo":
        for campo, maximo in (("gancho", 50), ("cta", 30)):
            if not isinstance(s.get(campo), str) or not s[campo].strip() or len(s[campo]) > maximo:
                e.append(f"{pre}: «{campo}» obligatorio (≤{maximo})")
        if _lista(s.get("beneficios"), 3, 4, f"{pre}.beneficios", e):
            for i, b in enumerate(s["beneficios"]):
                if not isinstance(b, str) or not 0 < len(b) <= 40:
                    e.append(f"{pre}.beneficios[{i}]: ≤40 caracteres")
    elif fam == "datos":
        if _lista(s.get("cifras"), 2, 4, f"{pre}.cifras", e):
            for i, c in enumerate(s["cifras"]):
                if not (isinstance(c, list) and len(c) == 4 and isinstance(c[0], (int, float)) and all(isinstance(x, str) for x in c[1:]) and len(c[3]) <= 30):
                    e.append(f"{pre}.cifras[{i}]: [número, prefijo, sufijo, etiqueta ≤30]")
    elif fam == "quiz":
        if _lista(s.get("preguntas"), 3, 6, f"{pre}.preguntas", e):
            for i, q in enumerate(s["preguntas"]):
                ok = (isinstance(q, list) and len(q) == 3 and isinstance(q[0], str) and 0 < len(q[0]) <= 90 and isinstance(q[1], list)
                      and 2 <= len(q[1]) <= 4 and all(isinstance(o, str) and 0 < len(o) <= 30 for o in q[1]) and isinstance(q[2], int) and 0 <= q[2] < len(q[1]))
                if not ok:
                    e.append(f"{pre}.preguntas[{i}]: [pregunta ≤90, [2-4 opciones ≤30], índice de la correcta]")
    elif fam == "frase":
        if _lista(s.get("lineas"), 1, 4, f"{pre}.lineas", e):
            if not all(isinstance(l, str) and 0 < len(l) <= 80 for l in s["lineas"]):
                e.append(f"{pre}.lineas: cada línea ≤80")
        if not isinstance(s.get("autor"), str) or len(s.get("autor", "")) > 40:
            e.append(f"{pre}: «autor» (puede ir vacío, ≤40)")
    texto = json.dumps(s, ensure_ascii=False)
    if PROHIBIDO.search(texto):
        e.append(f"{pre}: contiene algo prohibido ({PROHIBIDO.search(texto).group(0)!r}): sin marcas, sin «principiantes», sin fechas ni días con hora, sin terror, dioses andinos ni platos de cerdo")
    return e


def archivos(categoria: str) -> list[Path]:
    """<categoria>.json y los extra <categoria>-*.json (p. ej. cuento-biblia.json)."""
    return sorted(p for p in CARPETA.glob(f"{categoria}*.json") if p.stem == categoria or p.stem.startswith(categoria + "-"))


def leer(ruta: Path) -> tuple[list, list[str]]:
    try:
        datos = json.loads(ruta.read_text(encoding="utf-8"))
    except ValueError as exc:
        return [], [f"{ruta.name}: JSON inválido ({exc})"]
    semillas = datos.get("semillas") if isinstance(datos, dict) else None
    if not isinstance(semillas, list):
        return [], [f"{ruta.name}: se espera {{\"categoria\": ..., \"semillas\": [...]}}"]
    return semillas, []


def validar_archivo(nombre: str, minimo: int = 100, estricto: bool = False) -> tuple[int, list[str]]:
    """nombre = una categoría (junta todos sus archivos) o un archivo extra como «cuento-biblia».
    estricto=True (lo usa el compilador) exige semillas para TODAS las ideas de la categoría."""
    categoria = nombre.split("-")[0]
    rutas = [CARPETA / f"{nombre}.json"] if nombre != categoria else archivos(categoria)
    if not rutas or not all(r.is_file() for r in rutas):
        return 0, [f"falta {CARPETA / (nombre + '.json')}"]
    semillas, errores = [], []
    for r in rutas:
        s_, e_ = leer(r)
        semillas += s_
        errores += e_
    ids, titulos = set(), set()
    for s in semillas:
        if not isinstance(s, dict):
            errores.append(f"{categoria}: semilla que no es objeto")
            continue
        errores += validar_semilla(s, categoria)
        if s.get("id") in ids:
            errores.append(f"{categoria}/{s.get('id')}: id repetido")
        if str(s.get("titulo", "")).lower() in titulos:
            errores.append(f"{categoria}/{s.get('id')}: título repetido")
        ids.add(s.get("id"))
        titulos.add(str(s.get("titulo", "")).lower())
    usadas = {s.get("idea") for s in semillas if isinstance(s, dict)}
    if nombre == categoria:
        # Las ideas con archivo propio (datos.archivo) se exigen allí; si ese archivo aún no existe, queda pendiente.
        faltan = [i["id"] for i in IDEAS if i["categoria"] == categoria and i["id"] not in usadas
                  and (estricto or not i["datos"].get("archivo") or (CARPETA / f"{i['datos']['archivo']}.json").is_file())]
        minimo_total = minimo
    else:
        faltan = [i["id"] for i in IDEAS if i["datos"].get("archivo") == nombre and i["id"] not in usadas]
        minimo_total = 60
    if faltan:
        errores.append(f"{nombre}: faltan semillas para las ideas {faltan}")
    if len(semillas) < minimo_total:
        errores.append(f"{nombre}: hay {len(semillas)} semillas; el mínimo es {minimo_total}")
    return len(semillas), errores


def main(argv: list[str]) -> int:
    cats = argv or CATEGORIAS
    total, malos = 0, 0
    for c in cats:
        n, errores = validar_archivo(c)
        total += n
        estado = "OK" if not errores else f"{len(errores)} errores"
        print(f"{c:10} {n:4} semillas  {estado}")
        for x in errores[:40]:
            print("   -", x)
        malos += bool(errores)
    print(f"total {total} semillas")
    return 1 if malos else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
