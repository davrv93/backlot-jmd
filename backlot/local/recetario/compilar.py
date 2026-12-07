"""Compila el recetario: semillas × contextos → escenarios precocidos, más variantes
de presentación, y el índice de embeddings para encontrarlos al vuelo.

    .venv/bin/python -m backlot.local.recetario.compilar

Como en Forja, falla si alguna categoría queda por debajo de 1000 escenarios o
de 1000 variantes. Escribe en backlot/local/recetario/datos/:
    escenarios.jsonl   un escenario por línea, con su contenido listo
    vectores.npy       embedding de cada escenario (float16, normalizado)
    resumen.json       conteos, modelo y firma
"""

from __future__ import annotations

import hashlib
import itertools
import json
import sys
import time
from pathlib import Path

import numpy as np

from backlot.local import banco
from backlot.local import vectores as densos
from backlot.local.catalogo import POR_ID
from backlot.local.recetario.validar import CARPETA, CATEGORIAS, MUSICA, PALETAS, validar_archivo

DATOS = Path(__file__).resolve().parent / "datos"
MINIMO = 1000

# Para quién, dónde o para qué se usa el video. Cambia formato, música, paleta y el cierre;
# el contenido de la semilla se conserva. «texto» alimenta el embedding del contexto.
CONTEXTOS = [
    {"id": "redes", "nombre": "Para redes", "texto": "para redes sociales tiktok reels instagram video corto viral", "formato": "vertical", "musica": "pop", "cierre": "Guárdalo y compártelo"},
    {"id": "whatsapp", "nombre": "Para WhatsApp", "texto": "para estados de whatsapp enviar a mis contactos grupo familiar", "formato": "vertical", "musica": "alegre", "cierre": "Pásalo a tus contactos"},
    {"id": "clase", "nombre": "Para clase", "texto": "para una clase colegio alumnos profesor enseñar curso aula", "formato": "horizontal", "musica": "calma", "cierre": "Repásalo en casa"},
    {"id": "presentacion", "nombre": "Para presentar", "texto": "para una presentación reunión exposición proyector pantalla", "formato": "horizontal", "musica": "calma", "paleta": "sobrio", "cierre": "Gracias por su atención"},
    {"id": "negocio", "nombre": "Para tu negocio", "texto": "para mi negocio clientes tienda ventas emprendimiento", "formato": "vertical", "musica": "pop", "cierre": "Escríbenos hoy"},
    {"id": "familia", "nombre": "En familia", "texto": "en familia con mis hijos casa reunión familiar abuelos", "formato": "horizontal", "musica": "alegre", "cierre": "Compártelo con tu familia"},
    {"id": "ninos", "nombre": "Para niños", "texto": "para niños niñas chicos pequeños infantil jardín colorido", "formato": "horizontal", "musica": "infantil", "paleta": "pastel", "cierre": "¡Muy bien!"},
    {"id": "fiesta", "nombre": "Para una fiesta", "texto": "para una fiesta celebración cumpleaños evento alegre", "formato": "vertical", "musica": "alegre", "paleta": "dulce", "cierre": "¡A celebrar!"},
    {"id": "inspirador", "nombre": "Inspirador", "texto": "inspirador motivador épico emotivo poderoso", "formato": "vertical", "musica": "epico", "paleta": "oro", "cierre": "Tú puedes"},
    {"id": "tranquilo", "nombre": "Tranquilo", "texto": "tranquilo relajado suave calmado sereno noche", "formato": "horizontal", "musica": "calma", "paleta": "noche", "cierre": "Tómalo con calma"},
    {"id": "peruano", "nombre": "Con sabor peruano", "texto": "peruano perú andino criollo con sabor de nuestra tierra", "formato": "vertical", "musica": "andino", "paleta": "selva", "cierre": "Hecho en el Perú"},
    {"id": "minimal", "nombre": "Sobrio", "texto": "sobrio elegante minimalista serio profesional limpio", "formato": "horizontal", "musica": "calma", "paleta": "papel", "cierre": "Más en nuestro canal"},
]


def _texto_semilla(s: dict) -> str:
    return f"{s['titulo']}. {s['descripcion']}. {s['tema']}. {s['claves']}"


def _embeddings(textos: list[str], modelo: str | None) -> np.ndarray:
    if modelo:
        m = densos.lote(textos, "documento")  # escenarios = catálogo: prefijo «passage: » en E5
        if m is not None:
            return m
    # Sin modelo denso: proyección de los rasgos por hashing a 512 dimensiones (determinista).
    from backlot.local.buscador import rasgos
    m = np.zeros((len(textos), 512), dtype=np.float32)
    for i, t in enumerate(textos):
        for k, w in rasgos(t).items():
            m[i, k % 512] += w * (1 if (k >> 9) & 1 else -1)
    return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)


def variantes(categoria: str) -> list[dict]:
    """Combinaciones de presentación: estilo de título × paleta × música × fondo."""
    familias = {POR_ID[i]["familia"] for i in POR_ID if POR_ID[i]["categoria"] == categoria}
    estilos = sorted({e for f in familias for e, p in banco.TITULOS.get(f, []) if p} or {"Clásica"})
    fondos = ["particulas", "bokeh", "ondas", "cuadricula", "papel", "estrellas", "rayos", "mar", "bosque", "ciudad"]
    salida = []
    for est, pal, mus, fon in itertools.product(estilos, sorted(PALETAS), sorted(MUSICA), fondos):
        salida.append({"estilo": est, "paleta": pal, "musica": mus, "fondo": fon})
    return salida


def compilar() -> dict:
    t0 = time.time()
    modelo = densos.modelo()
    semillas: dict[str, list[dict]] = {}
    for cat in CATEGORIAS:
        n, errores = validar_archivo(cat, estricto=True)
        if errores:
            raise SystemExit(f"{cat}: las semillas no pasan el validador ({errores[0]}…). Corre validar.py.")
        from backlot.local.recetario.validar import archivos
        semillas[cat] = [x for r in archivos(cat) for x in json.loads(r.read_text(encoding="utf-8"))["semillas"]]

    todas = [(cat, s) for cat in CATEGORIAS for s in semillas[cat]]
    v_sem = _embeddings([_texto_semilla(s) for _, s in todas], modelo)
    v_ctx = _embeddings([f"{c['nombre']}: {c['texto']}" for c in CONTEXTOS], modelo)

    DATOS.mkdir(parents=True, exist_ok=True)
    vectores, conteo, var_conteo = [], {}, {}
    with open(DATOS / "escenarios.jsonl", "w", encoding="utf-8") as f:
        for i, (cat, s) in enumerate(todas):
            for j, ctx in enumerate(CONTEXTOS):
                v = v_sem[i] + 0.35 * v_ctx[j]
                vectores.append(v / np.linalg.norm(v))
                esc = {
                    "id": f"{s['id']}--{ctx['id']}", "categoria": cat, "idea": s["idea"], "semilla": s["id"], "contexto": ctx["id"],
                    "contexto_nombre": ctx["nombre"], "titulo": s["titulo"], "tema": s["tema"], "descripcion": s["descripcion"], "claves": s["claves"],
                    "formato": s.get("formato") or ctx["formato"], "musica": s.get("musica") or ctx["musica"],
                    "paleta": ctx.get("paleta") or s.get("paleta") or POR_ID[s["idea"]]["paleta"], "cierre_contexto": ctx["cierre"],
                    "contenido": {k: v for k, v in s.items() if k not in ("id", "idea", "titulo", "tema", "descripcion", "claves", "paleta", "musica", "formato")},
                }
                f.write(json.dumps(esc, ensure_ascii=False) + "\n")
                conteo[cat] = conteo.get(cat, 0) + 1
    for cat in CATEGORIAS:
        var_conteo[cat] = len(variantes(cat))
    np.save(DATOS / "vectores.npy", np.array(vectores, dtype=np.float16))
    bajos = [c for c in CATEGORIAS if conteo.get(c, 0) < MINIMO or var_conteo[c] < MINIMO]
    resumen = {
        "modelo": modelo or "hashing-512", "dimension": int(v_sem.shape[1]), "semillas": {c: len(semillas[c]) for c in CATEGORIAS},
        "contextos": len(CONTEXTOS), "escenarios": conteo, "variantes": var_conteo, "total_escenarios": sum(conteo.values()),
        "total_variantes": sum(var_conteo.values()), "segundos": round(time.time() - t0, 1),
        "firma": hashlib.sha1((DATOS / "escenarios.jsonl").read_bytes()).hexdigest()[:16],
    }
    (DATOS / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1), encoding="utf-8")
    if bajos:
        raise SystemExit(f"Menos de {MINIMO} escenarios o variantes en: {bajos}")
    return resumen


if __name__ == "__main__":
    r = compilar()
    print(json.dumps(r, ensure_ascii=False, indent=1))
    sys.exit(0)
