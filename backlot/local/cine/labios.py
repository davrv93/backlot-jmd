"""Labios aproximados: visemas desde el texto y los tiempos de palabra (CINE.md).

No es fonética: cada palabra se parte en letras y cada letra da una forma de boca.
- vocales → A, E, I, O, U (la «u» muda de «que», «gui» no cuenta; «y» final suena I);
- m, b, p → M (labios cerrados); f, v → F;
- el resto de consonantes toma la forma de la vocal que viene (o la anterior);
- entre palabras con pausa y al terminar cada línea → reposo.

Los tiempos de palabra salen de whisper-cli (los mismos que usa voz.py para cortar
por escena). Sin whisper (Piper, say o antes de grabar) se estiman repartiendo la
duración de la línea según el largo de cada palabra.

Salida por escena: {personaje: [[t, visema], …]} con t en segundos desde el inicio
de la escena. Quien no habla queda en [[0, "reposo"]].
"""

from __future__ import annotations

import re
import unicodedata

VISEMAS = ("A", "E", "I", "O", "U", "M", "F", "reposo")
DESFASE = 0.35          # la voz de cada escena entra 0,35 s después del corte (armado._render)
VELOCIDAD = 2.6         # palabras por segundo (contrato)
PAUSA_LINEAS = 0.25     # silencio entre dos líneas de la misma escena
_VOCAL = {"a": "A", "e": "E", "i": "I", "o": "O", "u": "U"}
_PALABRA = re.compile(r"[0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñ%]+")


def _base(letra: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", letra.lower()) if unicodedata.category(c) != "Mn")


def letras(palabra: str) -> list[str | None]:
    """Una forma de boca (o None si es una consonante que no la define) por letra que suena."""
    w = palabra.lower()
    salida: list[str | None] = []
    i = 0
    while i < len(w):
        c, b = w[i], _base(w[i])
        sig = _base(w[i + 1]) if i + 1 < len(w) else ""
        if b == "h":  # muda
            i += 1
            continue
        if b in ("q", "g") and sig == "u" and i + 2 < len(w) and _base(w[i + 2]) in "ei" and w[i + 1] != "ü":
            salida.append(None)  # «que», «gui»: la u no suena
            i += 2
            continue
        if b == "y":
            salida.append("I" if i == len(w) - 1 or sig not in "aeiou" else None)
        elif b in _VOCAL:
            salida.append(_VOCAL[b])
        elif b in "mbp":
            salida.append("M")
        elif b in "fv":
            salida.append("F")
        elif b.isdigit() or c == "%":
            salida.append("A")  # los números se leen con la boca abierta (aproximado)
        else:
            salida.append(None)
        i += 1
    return salida


def visemas_palabra(palabra: str) -> list[str]:
    """Las formas de boca de una palabra, sin repetir seguidas («casa» → A, A → [A])."""
    return _compactar(_rellenar(letras(palabra)))


def _rellenar(formas: list[str | None]) -> list[str]:
    """Cada consonante muda toma la vocal que viene; si no hay, la anterior; si no, reposo."""
    salida: list[str] = []
    for k, f in enumerate(formas):
        if f is None:
            f = next((x for x in formas[k + 1:] if x), None) or (salida[-1] if salida else "reposo")
        salida.append(f)
    return salida


def _compactar(formas: list[str]) -> list[str]:
    salida: list[str] = []
    for f in formas:
        if not salida or salida[-1] != f:
            salida.append(f)
    return salida


def palabras_de(texto: str) -> list[str]:
    return _PALABRA.findall(texto or "")


def estimar_palabras(texto: str, ini: float, fin: float) -> list[dict]:
    """Tiempos de palabra sin audio: [ini, fin] repartido según el largo, con pausas tras coma y punto."""
    tokens = list(re.finditer(r"[0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñ%]+([,;:.!?…]*)", texto or ""))
    if not tokens or fin <= ini:
        return []
    pesos = []
    for k, m in enumerate(tokens):
        largo = len(m.group(0)) - len(m.group(1)) + 1.0
        pausa = 0.0
        if k < len(tokens) - 1 and m.group(1):
            pausa = 2.5 if re.search(r"[.!?…]", m.group(1)) else 1.4
        pesos.append((largo, pausa))
    total = sum(a + b for a, b in pesos)
    u = (fin - ini) / total
    t, salida = ini, []
    for m, (largo, pausa) in zip(tokens, pesos):
        palabra = m.group(0)[: len(m.group(0)) - len(m.group(1))]
        salida.append({"w": palabra, "ini": round(t, 3), "fin": round(t + (largo - 0.4) * u, 3)})
        t += (largo + pausa) * u
    return salida


def de_palabras(palabras: list[dict], desfase: float = 0.0) -> list[list]:
    """[{w, ini, fin}] → [[t, visema], …]: cada letra un tramo igual dentro de su palabra; reposo en las pausas."""
    salida: list[list] = []
    for k, p in enumerate(palabras):
        formas = _rellenar(letras(p["w"]))
        if not formas:
            continue
        ini, fin = float(p["ini"]), max(float(p["fin"]), float(p["ini"]) + 0.04)
        paso = (fin - ini) / len(formas)
        for j, f in enumerate(formas):
            t = round(desfase + ini + j * paso, 2)
            if not salida or salida[-1][1] != f:
                if salida and salida[-1][0] >= t:
                    salida[-1][1] = f  # tramos muy cortos: gana la última forma
                else:
                    salida.append([t, f])
        siguiente = palabras[k + 1]["ini"] if k + 1 < len(palabras) else None
        if siguiente is None or siguiente - fin > 0.08:
            salida.append([round(desfase + fin, 2), "reposo"])
    return _sin_repetir(salida)


def _sin_repetir(pares: list[list]) -> list[list]:
    salida: list[list] = []
    for t, v in pares:
        if salida and salida[-1][1] == v:
            continue
        if salida and t <= salida[-1][0]:
            salida[-1] = [salida[-1][0], v]
            continue
        salida.append([t, v])
    return salida


def tiempos_lineas(dialogo: list[dict], dur: float | None = None, desfase: float = DESFASE) -> list[tuple[float, float]]:
    """Sin audio: cada línea dura palabras / 2,6 s, una tras otra; si no caben en la escena, se aprietan."""
    largos = [max(0.6, len(palabras_de(d.get("texto", ""))) / VELOCIDAD) for d in dialogo]
    total = sum(largos) + PAUSA_LINEAS * max(0, len(largos) - 1)
    disponible = (dur - desfase - 0.3) if dur else total
    factor = min(1.0, disponible / total) if total > 0 and disponible > 0 else 1.0
    t, salida = desfase, []
    for largo in largos:
        salida.append((round(t, 3), round(t + largo * factor, 3)))
        t += (largo + PAUSA_LINEAS) * factor
    return salida


def visemas_escena(cine: dict) -> dict[str, list[list]]:
    """{personaje: [[t, visema]…]} de una escena: usa dialogo[i].palabras (whisper) o las estima con ini/fin."""
    salida = {p["id"]: [] for p in cine.get("personajes") or []}
    for d in cine.get("dialogo") or []:
        palabras = d.get("palabras") or estimar_palabras(d.get("texto", ""), d.get("ini", 0.0), d.get("fin", 0.0))
        pista = salida.setdefault(d["personaje"], [])
        nuevos = de_palabras(palabras)
        if pista and nuevos and nuevos[0][0] <= pista[-1][0]:
            nuevos = [x for x in nuevos if x[0] > pista[-1][0]]
        pista.extend(nuevos)
    return {k: (_sin_repetir([[0.0, "reposo"]] + v) if v and v[0][0] > 0 else (v or [[0.0, "reposo"]])) for k, v in salida.items()}


def estimar(e: dict) -> None:
    """Escena del plan (tipo cine): pone ini/fin a cada línea y los visemas estimados desde el texto."""
    cine = (e.get("datos") or {}).get("cine")
    if not cine:
        return
    tiempos = tiempos_lineas(cine.get("dialogo") or [], e.get("dur"))
    for d, (ini, fin) in zip(cine.get("dialogo") or [], tiempos):
        d["ini"], d["fin"] = ini, fin
        d.pop("palabras", None)
    cine["visemas"] = visemas_escena(cine)
    cine["labios"] = {"fuente": "estimado", "aproximado": True}


def aplicar(plan: dict, voces: dict[str, dict]) -> None:
    """Después de grabar: los tiempos reales de cada línea (y de cada palabra si hubo whisper) → visemas.
    voces[id] = {dur, lineas: [{ini, fin, palabras?}]} con tiempos dentro del audio de la escena."""
    for e in plan.get("escenas") or []:
        cine = (e.get("datos") or {}).get("cine")
        if not cine:
            continue
        v = voces.get(e["id"]) or {}
        lineas = v.get("lineas") or []
        dialogo = cine.get("dialogo") or []
        if not v or len(lineas) != len(dialogo):
            estimar(e)
            continue
        whisper = False
        for d, l in zip(dialogo, lineas):
            d["ini"], d["fin"] = round(DESFASE + l["ini"], 3), round(DESFASE + l["fin"], 3)
            if l.get("palabras"):
                d["palabras"] = [{"w": p["w"], "ini": round(DESFASE + p["ini"], 3), "fin": round(DESFASE + p["fin"], 3)} for p in l["palabras"]]
                whisper = True
            else:
                d.pop("palabras", None)
        cine["visemas"] = visemas_escena(cine)
        for d in dialogo:
            d.pop("palabras", None)  # ya están en los visemas; el plan queda liviano
        cine["labios"] = {"fuente": "whisper" if whisper else "duracion", "aproximado": True}
