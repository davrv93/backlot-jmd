"""Embeddings locales aplicados al contenido: qué dominio toca el pedido y qué
frases del banco le quedan mejor, sin repetir (MMR: relevancia menos parecido
con lo ya elegido).

Usa los mismos vectores por hashing de buscador.py más el léxico de cada
dominio. Si ningún léxico reconoce el tema, decide el modelo denso local (vectores.py).
"""

from __future__ import annotations

import math
import os
import random
from functools import lru_cache

from backlot.local import banco
from backlot.local import vectores
from backlot.local.buscador import STOP, normalizar, rasgos


def coseno(a: dict[int, float], b: dict[int, float]) -> float:
    if not a or not b:
        return 0.0
    if len(a) > len(b):
        a, b = b, a
    num = sum(w * b[k] for k, w in a.items() if k in b)
    if not num:
        return 0.0
    return num / (math.sqrt(sum(w * w for w in a.values())) * math.sqrt(sum(w * w for w in b.values())))


@lru_cache(maxsize=4096)
def _vec(texto: str) -> dict[int, float]:
    return rasgos(texto)


@lru_cache(maxsize=1)
def _lexicos() -> dict[str, tuple[set[str], list[str], dict[int, float]]]:
    salida = {}
    for clave, d in banco.DOMINIOS.items():
        lexico = normalizar(d["lexico"])
        palabras = set(lexico.split()) - STOP  # «ají de gallina» no debe contar «de» como acierto
        # frases de dos palabras del léxico («lomo saltado», «medio ambiente»)
        partes = [p.strip() for p in normalizar(d["lexico"].replace("\n", " ")).split("  ") if p.strip()]
        salida[clave] = (palabras, partes, rasgos(d["nombre"] + " " + d["lexico"]))
    return salida


# Dominio por embedding (solo cuando ningún léxico reconoce el tema): (mínimo del mejor, ventaja sobre el segundo).
# Se mide contra el centroide de cada dominio con los vectores centrados (README, «Dense embeddings»).
UMBRAL_DOMINIO = {vectores.E5: (0.20, 0.02)}
UMBRAL_DOMINIO_DEFECTO = (0.34, 0.02)  # paraphrase-multilingual (Ollama), medido igual


@lru_cache(maxsize=2)
def _prototipos(modelo: str):
    """Centroide de cada dominio a partir de frases cortas (nombre, trozos del léxico, títulos de pasos y consejos),
    con los vectores centrados (vectores.centroides). Con E5, el centroide centrado acierta el dominio de 23 de 29
    pedidos de prueba, contra 14 de 29 con «3 vecinos más parecidos». Las frases llevan el prefijo de consulta:
    son textos cortos como el pedido (comparación simétrica). Se guardan en ~/.cache/backlot-local/proto-*.npy."""
    grupos = {}
    for clave, d in banco.DOMINIOS.items():
        pal = d["lexico"].split()
        grupos[clave] = [d["nombre"]] + [" ".join(pal[i:i + 4]) for i in range(0, len(pal), 4)] + [x.split("|")[0] for x in d["pasos"] + d["consejos"]]
    return vectores.centroides(grupos, "consulta", "proto")


def _dominio_denso(texto: str) -> list[tuple[str, float]] | None:
    return vectores.clasificar(texto, _prototipos(vectores.modelo() or ""))


def dominio(texto: str) -> tuple[str | None, float, list[tuple[str, float]]]:
    """Dominio del banco que mejor encaja con el texto (o None si ninguno convence)."""
    norm = normalizar(texto)
    palabras = set(norm.split()) - STOP
    q = _vec(texto)
    puntajes = []
    for clave, (lexico, _, vec) in _lexicos().items():
        aciertos = len(palabras & lexico)
        frases = sum(1 for f in (" ".join(p) for p in zip(norm.split(), norm.split()[1:])) if f in banco.DOMINIOS[clave]["lexico"])
        puntaje = 0.5 * coseno(q, vec) + min(0.6, 0.3 * aciertos + 0.25 * frases)
        puntajes.append((clave, round(puntaje, 4)))
    puntajes.sort(key=lambda x: x[1], reverse=True)
    mejor, valor = puntajes[0]
    if valor >= 0.28:
        return mejor, valor, puntajes[:3]
    # Ningún léxico lo reconoce («dinosaurios», «Minecraft»): si hay modelo denso, decide él.
    modelo = vectores.modelo()
    if modelo:
        minimo, ventaja = UMBRAL_DOMINIO.get(modelo, UMBRAL_DOMINIO_DEFECTO)
        densos = _dominio_denso(texto)
        if densos and densos[0][1] >= minimo and densos[0][1] - densos[1][1] >= ventaja:
            return densos[0][0], densos[0][1], densos[:3]
    return None, valor, puntajes[:3]


def elegir(candidatos: list[str], consulta: str, k: int, version: int = 0, diversidad: float = 0.35, peso_orden: float = 0.25) -> list[str]:
    """k frases relevantes y distintas entre sí. Cada versión arranca en otro punto."""
    if not candidatos:
        return []
    k = min(k, len(candidatos))
    q = _vec(consulta)
    vecs = [_vec(c.split("|")[0] + " " + c) for c in candidatos]
    rng = random.Random(version * 7919 + len(candidatos))
    # Relevancia + un empuje por posición que rota con la versión: la versión 0 respeta
    # el orden curado; las otras empiezan más adelante y salen distintas.
    n = len(candidatos)
    base = []
    for i, v in enumerate(vecs):
        pos = (i - round(version * n / 3)) % n
        base.append(coseno(q, v) + peso_orden * (1 - pos / n) + rng.random() * 0.02)
    elegidos: list[int] = []
    while len(elegidos) < k:
        mejor, valor = None, -1e9
        for i in range(n):
            if i in elegidos:
                continue
            parecido = max((coseno(vecs[i], vecs[j]) for j in elegidos), default=0.0)
            puntaje = (1 - diversidad) * base[i] - diversidad * parecido
            if puntaje > valor:
                mejor, valor = i, puntaje
        elegidos.append(mejor)
    return [candidatos[i] for i in elegidos]


def tema_de_versos(texto: str, defecto: str = "alegria") -> str:
    lexicos = {"amor": "amor amo amada amado pareja novia novio corazon enamorados besos aniversario romantica",
               "superacion": "superacion lucha fuerza barrio sueño sueños meta metas levantarse rap calle esfuerzo",
               "fiesta": "fiesta cumpleaños cumple baile bailar celebrar celebracion juerga carnaval",
               "calma": "dormir noche luna bebe cuna calma descansar sueño paz mar",
               "fe": "dios fe señor iglesia alabanza coro himno gracias oracion",
               "alegria": "alegria feliz sol dia mañana sonrisa vida"}
    palabras = set(normalizar(texto).split())
    mejor = max(lexicos, key=lambda t: len(palabras & set(lexicos[t].split())))
    return mejor if palabras & set(lexicos[mejor].split()) else defecto


def categoria_mimica(texto: str, defecto: str) -> str:
    palabras = set(normalizar(texto).split())
    pistas = {"animales": "animal animales zoologico selva granja", "profesiones": "oficio oficios profesion profesiones trabajo trabajos",
              "deportes": "deporte deportes olimpiadas", "cocina": "cocina cocinar comida chef", "casa": "casa hogar rutina",
              "acciones": "acciones accion verbos"}
    for cat, p in pistas.items():
        if palabras & set(p.split()):
            return cat
    return defecto
