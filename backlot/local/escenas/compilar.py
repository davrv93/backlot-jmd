"""Compila las escenas animadas: valida los datos, cuenta combinaciones, arma el índice de frases
y mide el parser.

    .venv/bin/python -m backlot.local.escenas.compilar             # con el modelo denso local (vectores.py, E5) si está
    .venv/bin/python -m backlot.local.escenas.compilar --hashing   # sin modelo denso (vectores por hashing)

Lee de backlot/local/escenas/datos/:
    frases.jsonl          ~10 000 frases etiquetadas {texto, actor, accion, lugar, momento, camara}
    frases_prueba.jsonl   ~600 frases escritas a mano, distintas, para medir el parser
    narraciones.json      narración por acción × lugar, con marcas
Escribe:
    vectores.npy          embedding de cada frase de frases.jsonl (float16, normalizado)
    resumen.json          conteos, modelo, firma y precisión

Falla (código 1) si hay menos de 10 000 combinaciones o si algún archivo presente no pasa la
validación. Si un archivo aún no existe, lo dice y sigue: el parser funciona con reglas y la
narración con su respaldo.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path

import numpy as np

from backlot.local.escenas import gramatica as G
from backlot.local.escenas import narracion, parser
from backlot.local.recetario.validar import PROHIBIDO

DATOS = parser.DATOS
MINIMO = 10_000
CAMPOS = parser.CAMPOS
OPCIONALES = {"lugar", "momento", "camara"}
_MARCA = re.compile(r"\{(\w+)\}")


# ── Validación ──────────────────────────────────────────────────────────────
def validar_frase(x, donde: str) -> tuple[list[str], list[str]]:
    errores, avisos = [], []
    if not isinstance(x, dict):
        return [f"{donde}: no es un objeto JSON"], []
    t = x.get("texto")
    if not isinstance(t, str) or not 3 <= len(t.strip()) <= 220:
        errores.append(f"{donde}: «texto» de 3 a 220 caracteres")
    # actor y acción son obligatorios; lugar, momento y cámara pueden ir en null («la frase no lo dice»).
    for c in CAMPOS + ("camara",):
        if x.get(c) is None and c in OPCIONALES:
            continue
        if x.get(c) not in parser.VALIDOS[c]:
            errores.append(f"{donde}: «{c}» desconocido ({x.get(c)!r})" + (" (puede ir null)" if c in OPCIONALES else ""))
    if isinstance(t, str) and PROHIBIDO.search(t):
        errores.append(f"{donde}: contiene algo prohibido ({PROHIBIDO.search(t).group(0)!r})")
    if not errores:
        if x["accion"] not in G.acciones_de(x["actor"]):
            avisos.append(f"{donde}: la gramática no admite {x['actor']}·{x['accion']}")
        elif x.get("lugar") and not G.valido(x["actor"], x["accion"], x["lugar"]):
            avisos.append(f"{donde}: la gramática no admite {x['actor']}·{x['accion']}·{x['lugar']}")
        elif x.get("lugar") and x.get("momento") and not G.momento_valido(x["momento"], x["lugar"]):
            avisos.append(f"{donde}: la gramática no admite {x['momento']} en {x['lugar']}")
    return errores, avisos


def validar_frases(ruta: Path) -> dict:
    if not ruta.is_file():
        return {"archivo": ruta.name, "falta": True, "n": 0, "errores": [], "avisos": []}
    errores, avisos, textos = [], [], {}
    n = 0
    for i, linea in enumerate(ruta.read_text(encoding="utf-8").splitlines(), 1):
        if not linea.strip():
            continue
        n += 1
        donde = f"{ruta.name}:{i}"
        try:
            x = json.loads(linea)
        except ValueError as exc:
            errores.append(f"{donde}: JSON inválido ({exc})")
            continue
        e, a = validar_frase(x, donde)
        errores += e
        avisos += a
        if isinstance(x, dict) and isinstance(x.get("texto"), str):
            clave = G.normalizar(x["texto"])
            if clave in textos:
                avisos.append(f"{donde}: texto repetido (línea {textos[clave]})")
            textos.setdefault(clave, i)
    return {"archivo": ruta.name, "falta": False, "n": n, "errores": errores, "avisos": avisos, "textos": set(textos)}


def validar_narraciones(ruta: Path) -> dict:
    if not ruta.is_file():
        return {"archivo": ruta.name, "falta": True, "grupos": 0, "errores": [], "avisos": []}
    errores, avisos = [], []
    try:
        d = json.loads(ruta.read_text(encoding="utf-8"))
    except ValueError as exc:
        return {"archivo": ruta.name, "falta": False, "grupos": 0, "errores": [f"{ruta.name}: JSON inválido ({exc})"], "avisos": []}
    if not isinstance(d, dict) or d.get("version") != 1 or not isinstance(d.get("grupos"), list):
        return {"archivo": ruta.name, "falta": False, "grupos": 0, "avisos": [],
                "errores": [f"{ruta.name}: se espera {{\"version\": 1, \"grupos\": [...]}}"]}
    con_respaldo, cubiertos, n_variantes = set(), set(), 0
    for i, g in enumerate(d["grupos"]):
        donde = f"{ruta.name} grupo {i}"
        if not isinstance(g, dict):
            errores.append(f"{donde}: no es un objeto")
            continue
        accion = g.get("accion")
        if accion not in G.ACCIONES:
            errores.append(f"{donde}: «accion» desconocida ({accion!r})")
        lugares = g.get("lugares")
        if not isinstance(lugares, list) or not lugares or any(l != "*" and l not in G.LUGARES for l in lugares):
            errores.append(f"{donde}: «lugares» lista de ids de lugar o [\"*\"] ({lugares!r})")
            lugares = []
        variantes = g.get("variantes")
        if not isinstance(variantes, list) or not variantes:
            errores.append(f"{donde}: «variantes» lista no vacía")
            variantes = []
        for j, v in enumerate(variantes):
            if not (isinstance(v, list) and 1 <= len(v) <= 4 and all(isinstance(x, str) and 0 < len(x.strip()) <= 160 for x in v)):
                errores.append(f"{donde} variante {j}: de 1 a 4 líneas de texto (≤160 caracteres)")
                continue
            n_variantes += 1
            if len(v) < 2:
                avisos.append(f"{donde} variante {j}: una sola línea (mejor 2 o 3)")
            for x in v:
                otras = set(_MARCA.findall(x)) - narracion.MARCAS
                if otras:
                    errores.append(f"{donde} variante {j}: marcas desconocidas {sorted(otras)}")
                if PROHIBIDO.search(x):
                    errores.append(f"{donde} variante {j}: contiene algo prohibido ({PROHIBIDO.search(x).group(0)!r})")
        if accion in G.ACCIONES:
            if "*" in lugares:
                con_respaldo.add(accion)
            for l in lugares:
                if l != "*" and not any(G.valido(a, accion, l) for a in G.ACTORES):
                    avisos.append(f"{donde}: ningún actor puede «{accion}» en «{l}»")
                cubiertos.add((accion, l))
    sin_respaldo = [a for a in G.ACCIONES if a not in con_respaldo]
    if sin_respaldo:
        avisos.append(f"{ruta.name}: acciones sin grupo «*» (usan el respaldo interno): {sin_respaldo}")
    pares = {(c, l) for _, c, l, _ in G.combinaciones()}
    cubiertos_ok = sum(1 for c, l in pares if (c, l) in cubiertos or c in con_respaldo)
    return {"archivo": ruta.name, "falta": False, "grupos": len(d["grupos"]), "variantes": n_variantes, "errores": errores,
            "avisos": avisos, "cobertura": f"{cubiertos_ok}/{len(pares)} acción × lugar"}


# ── Índice y medición ───────────────────────────────────────────────────────
def embeddings(textos: list[str], modelo: str | None) -> tuple[np.ndarray, str]:
    """(matriz normalizada float32, modelo usado). Sin modelo denso, hashing."""
    if modelo:
        from backlot.local import vectores
        if vectores.modelo() == modelo:
            # Frase contra frase (simétrico): E5 pide «query: » en los dos lados.
            m = vectores.lote(textos, "consulta")
            if m is not None:
                return m, modelo
    return (np.stack([parser.vector_hash(t) for t in textos]) if textos else np.zeros((0, 512), np.float32)), parser.HASH


def medir(prueba: list[dict], datos: Path, vectores: np.ndarray | None = None, vecinos_activos: bool = True) -> dict:
    """Precisión del parser por campo y de la tupla entera (actor, acción, lugar, momento; y la cámara si la frase la trae).
    Un campo en null («la frase no lo dice») está bien si el parser tampoco lo sacó del texto (quedó por defecto)."""
    ok = {c: 0 for c in CAMPOS + ("camara",)}
    con_camara, tupla, fallos = 0, 0, []
    for i, f in enumerate(prueba):
        vec = vectores[i] if vectores is not None else None
        r = parser.interpretar(f["texto"], vecinos_activos=vecinos_activos, vector=vec, datos=datos)
        bien = True
        for c in CAMPOS:
            acierto = r["fuentes"][c] == "defecto" if f.get(c) is None else r[c] == f[c]
            if acierto:
                ok[c] += 1
            else:
                bien = False
        if f.get("camara"):
            con_camara += 1
            if r["camara"] == f["camara"]:
                ok["camara"] += 1
            else:
                bien = False
        tupla += bien
        if not bien and len(fallos) < 15:
            fallos.append({"texto": f["texto"], "esperado": [f.get(c) for c in CAMPOS + ("camara",)],
                           "obtenido": [r[c] for c in CAMPOS + ("camara",)]})
    n = len(prueba) or 1
    campos = {c: round(100 * ok[c] / n, 1) for c in CAMPOS}
    if con_camara:
        campos["camara"] = round(100 * ok["camara"] / con_camara, 1)
    return {"n": len(prueba), "campos": campos, "tupla": round(100 * tupla / n, 1), "fallos": fallos}


def compilar(datos: Path = DATOS, modelo: str | None = "auto", medir_precision: bool = True, eco=print) -> dict:
    t0 = time.time()
    total = len(G.combinaciones())
    eco(f"Combinaciones válidas actor × acción × lugar × momento: {total} (mínimo {MINIMO})")
    if total < MINIMO:
        raise SystemExit(f"Solo hay {total} combinaciones: el mínimo es {MINIMO}.")

    v_frases = validar_frases(datos / "frases.jsonl")
    v_prueba = validar_frases(datos / "frases_prueba.jsonl")
    v_narr = validar_narraciones(datos / "narraciones.json")
    for v in (v_frases, v_prueba, v_narr):
        if v["falta"]:
            eco(f"  falta datos/{v['archivo']}: " + ("el parser usa solo reglas." if v["archivo"] == "frases.jsonl" else
                                                   "no se mide la precisión." if "prueba" in v["archivo"] else
                                                   "la narración usa el respaldo interno."))
        else:
            eco(f"  {v['archivo']}: {v.get('n', v.get('grupos'))} {'líneas' if 'n' in v else 'grupos'}, "
                f"{len(v['errores'])} errores, {len(v['avisos'])} avisos" + (f", cobertura {v['cobertura']}" if v.get("cobertura") else ""))
            for x in v["errores"][:20]:
                eco("     ✗", x)
            for x in v["avisos"][:8]:
                eco("     ·", x)
    if not v_frases["falta"] and not v_prueba["falta"]:
        iguales = v_frases["textos"] & v_prueba["textos"]
        if iguales:
            v_prueba["avisos"].append(f"{len(iguales)} frases de prueba también están en frases.jsonl")
            eco(f"  · {len(iguales)} frases de prueba repetidas en frases.jsonl (la medición sale optimista)")
    errores = v_frases["errores"] + v_prueba["errores"] + v_narr["errores"]
    if errores:
        raise SystemExit(f"Los datos no pasan la validación ({len(errores)} errores). El primero: {errores[0]}")

    resumen: dict = {"combinaciones": total, "conteo": {k: v for k, v in G.conteo().items() if k != "por_actor"},
                     "narraciones": {k: v_narr.get(k) for k in ("falta", "grupos", "variantes", "cobertura")}}
    modelo_usado = None
    if not v_frases["falta"]:
        ruta = datos / "frases.jsonl"
        frases = parser.leer_frases(ruta)
        elegido = parser.modelo_denso() if modelo == "auto" else modelo
        eco(f"  Indexando {len(frases)} frases con {elegido or parser.HASH}…")
        V, modelo_usado = embeddings([f["texto"] for f in frases], elegido)
        np.save(datos / "vectores.npy", V.astype(np.float16))
        resumen.update(modelo=modelo_usado, dimension=int(V.shape[1]), frases=len(frases), firma=parser.firma_de(ruta))
        # El resumen va antes de medir: el parser solo usa vectores.npy si la firma coincide.
        (datos / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1), encoding="utf-8")
        parser.recargar()

    if medir_precision and not v_prueba["falta"]:
        prueba = parser.leer_frases(datos / "frases_prueba.jsonl")
        vectores = None
        if modelo_usado and modelo_usado != parser.HASH:
            vectores, usado = embeddings([f["texto"] for f in prueba], modelo_usado)
            vectores = vectores if usado == modelo_usado else None
        solo_reglas = medir(prueba, datos, vecinos_activos=False)
        completo = medir(prueba, datos, vectores) if not v_frases["falta"] else solo_reglas
        resumen["precision"] = {"reglas": {k: solo_reglas[k] for k in ("n", "campos", "tupla")},
                                "reglas_y_vecinos": {k: completo[k] for k in ("n", "campos", "tupla")}}
        eco(f"Precisión del parser en {completo['n']} frases de prueba:")
        for nombre, m in (("solo reglas", solo_reglas), ("reglas + vecinos", completo)):
            eco(f"  {nombre:17} " + "  ".join(f"{c} {p}%" for c, p in m["campos"].items()) + f"  · tupla entera {m['tupla']}%")
        for f in completo["fallos"][:10]:
            eco(f"     ✗ {f['texto']}  esperado {f['esperado']}  obtenido {f['obtenido']}")
    resumen["segundos"] = round(time.time() - t0, 1)
    if not v_frases["falta"]:
        (datos / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1), encoding="utf-8")
    return resumen


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="backlot.local.escenas.compilar", description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hashing", action="store_true", help="índice por hashing, sin modelo denso")
    ap.add_argument("--sin-medir", action="store_true", help="no mide la precisión")
    a = ap.parse_args(argv)
    try:
        compilar(modelo=None if a.hashing else "auto", medir_precision=not a.sin_medir)
    except SystemExit as exc:
        print("✗", exc)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
