"""Música sintetizada en local con NumPy: pad, bajo, arpegio, batería y,
para karaoke, una melodía guía. Sin modelos, sin internet, sin costo.

Cada «ánimo» define tonalidad, progresión, tempo y qué instrumentos suenan.
La misma semilla da siempre la misma pista.
"""

from __future__ import annotations

import wave
from pathlib import Path

import numpy as np

SR = 44100

# grados en semitonos desde la tónica; "m" = acorde menor
ANIMOS = {
    "alegre":    {"tonica": 60, "prog": [(0, ""), (7, ""), (9, "m"), (5, "")], "bpm": 112, "bateria": "pop", "arpegio": 2},
    "pop":       {"tonica": 62, "prog": [(0, ""), (9, "m"), (5, ""), (7, "")], "bpm": 104, "bateria": "pop", "arpegio": 2},
    "epico":     {"tonica": 57, "prog": [(0, "m"), (8, ""), (3, ""), (10, "")], "bpm": 92, "bateria": "epica", "arpegio": 1},
    "calma":     {"tonica": 60, "prog": [(0, "7"), (5, "7"), (9, "m"), (7, "")], "bpm": 76, "bateria": "suave", "arpegio": 1},
    "misterio":  {"tonica": 57, "prog": [(0, "m"), (5, "m"), (0, "m"), (7, "")], "bpm": 84, "bateria": "suave", "arpegio": 2},
    "romantico": {"tonica": 64, "prog": [(0, ""), (9, "m"), (5, ""), (7, "")], "bpm": 78, "bateria": "suave", "arpegio": 1},
    "urbano":    {"tonica": 58, "prog": [(0, "m"), (8, ""), (10, ""), (7, "m")], "bpm": 90, "bateria": "urbana", "arpegio": 0},
    "infantil":  {"tonica": 65, "prog": [(0, ""), (5, ""), (7, ""), (0, "")], "bpm": 116, "bateria": "pop", "arpegio": 2},
    "cuna":      {"tonica": 65, "prog": [(0, ""), (5, ""), (0, ""), (7, "")], "bpm": 66, "bateria": None, "arpegio": 1},
    "suspenso":  {"tonica": 56, "prog": [(0, "m"), (1, ""), (0, "m"), (6, "")], "bpm": 100, "bateria": "tic", "arpegio": 2},
    "coral":     {"tonica": 60, "prog": [(0, ""), (5, ""), (7, ""), (0, "")], "bpm": 72, "bateria": None, "arpegio": 0},
    "drama":     {"tonica": 55, "prog": [(0, "m"), (8, ""), (5, "m"), (7, "")], "bpm": 80, "bateria": "suave", "arpegio": 1},
    "andino":    {"tonica": 57, "prog": [(0, "m"), (3, ""), (10, ""), (0, "m")], "bpm": 96, "bateria": "pop", "arpegio": 2},
}


def _hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def _acorde(raiz: int, tipo: str) -> list[int]:
    if tipo == "m":
        return [raiz, raiz + 3, raiz + 7]
    if tipo == "7":
        return [raiz, raiz + 4, raiz + 7, raiz + 11]
    return [raiz, raiz + 4, raiz + 7]


def _env(n: int, ataque: float, caida: float) -> np.ndarray:
    t = np.arange(n) / SR
    a = np.clip(t / max(ataque, 1e-4), 0, 1)
    return a * np.exp(-t / max(caida, 1e-4))


def _onda(hz: float, n: int, armonicos: int = 6, fase: float = 0.0) -> np.ndarray:
    t = np.arange(n) / SR
    s = np.zeros(n)
    for k in range(1, armonicos + 1):
        s += np.sin(2 * np.pi * hz * k * t + fase * k) / (k ** 1.6)
    return s


def _filtro(x: np.ndarray, corte: float) -> np.ndarray:
    a = np.exp(-2 * np.pi * corte / SR)
    y = np.empty_like(x)
    acc = 0.0
    b = 1 - a
    for i in range(len(x)):  # un polo; corre una vez por nota larga, es barato
        acc = b * x[i] + a * acc
        y[i] = acc
    return y


def _pone(buf: np.ndarray, x: np.ndarray, desde: int, ganancia: float, pan: float = 0.0) -> None:
    if desde >= buf.shape[0]:
        return
    n = min(len(x), buf.shape[0] - desde)
    buf[desde:desde + n, 0] += x[:n] * ganancia * (1 - max(0, pan))
    buf[desde:desde + n, 1] += x[:n] * ganancia * (1 + min(0, pan))


def sintetizar(salida: Path, duracion: float, animo: str = "alegre", bpm: float | None = None, semilla: int = 1,
               melodia: list[tuple[float, float]] | None = None) -> Path:
    """Escribe un WAV estéreo de `duracion` segundos.

    melodia: lista de (inicio_s, dur_s) de las líneas de letra; si viene, suma
    una melodía guía en la escala que sigue los acordes (para cantar encima).
    """
    cfg = ANIMOS.get(animo, ANIMOS["alegre"])
    bpm = bpm or cfg["bpm"]
    rng = np.random.default_rng(semilla)
    pulso = 60.0 / bpm
    compas = pulso * 4
    total = int((duracion + 1.0) * SR)
    buf = np.zeros((total, 2))
    n_comp = int(np.ceil(duracion / compas)) + 1
    tonica = cfg["tonica"]
    ruido = rng.standard_normal(int(SR * 0.4))

    for c in range(n_comp):
        raiz, tipo = cfg["prog"][c % len(cfg["prog"])]
        notas = _acorde(tonica + raiz, tipo)
        ini = int(c * compas * SR)
        largo = int(compas * SR * 1.05)
        # pad
        pad = sum(_onda(_hz(m), largo, 5, fase=0.3 * j) for j, m in enumerate(notas))
        pad = _filtro(pad, 1400) * np.minimum(1, np.arange(largo) / (0.25 * SR)) * np.minimum(1, (largo - np.arange(largo)) / (0.2 * SR))
        _pone(buf, pad, ini, 0.06, pan=-0.15)
        # bajo en 1 y 3
        for b in (0, 2):
            nb = int(pulso * 1.6 * SR)
            bajo = _onda(_hz(tonica + raiz - 24), nb, 3) * _env(nb, 0.005, 0.35)
            _pone(buf, bajo, ini + int(b * pulso * SR), 0.22)
        # arpegio
        if cfg["arpegio"]:
            pasos = 8 if cfg["arpegio"] == 2 else 4
            for k in range(pasos):
                m = notas[(k + (c % 2)) % len(notas)] + (12 if k % 4 == 3 else 0)
                na = int(pulso * 0.9 * SR)
                nota = _onda(_hz(m + 12), na, 3) * _env(na, 0.003, 0.18)
                _pone(buf, nota, ini + int(k * compas / pasos * SR), 0.07, pan=0.3 if k % 2 else -0.3)
        # batería
        estilo = cfg["bateria"]
        if estilo:
            for k in range(8):
                t0 = ini + int(k * pulso / 2 * SR)
                if estilo in ("pop", "epica", "urbana") and k in ((0, 4) if estilo != "urbana" else (0, 3, 5)):
                    nk = int(0.35 * SR)
                    tt = np.arange(nk) / SR
                    bombo = np.sin(2 * np.pi * (45 + 90 * np.exp(-tt * 30)) * tt) * np.exp(-tt * 9)
                    _pone(buf, bombo, t0, 0.5 if estilo == "epica" else 0.42)
                if estilo in ("pop", "epica", "urbana") and k in (2, 6):
                    ns = int(0.2 * SR)
                    caja = ruido[:ns] * np.exp(-np.arange(ns) / SR * 22)
                    _pone(buf, caja, t0, 0.16)
                if estilo in ("pop", "urbana", "tic", "suave"):
                    nh = int(0.05 * SR)
                    plato = np.diff(ruido[: nh + 1]) * np.exp(-np.arange(nh) / SR * 80)
                    _pone(buf, plato, t0, 0.05 if estilo != "suave" else 0.025, pan=0.4)
                if estilo == "epica" and k % 2 == 1:
                    nt = int(0.3 * SR)
                    tt = np.arange(nt) / SR
                    tom = np.sin(2 * np.pi * 110 * tt) * np.exp(-tt * 12)
                    _pone(buf, tom, t0, 0.18)

    if melodia:
        escala = [0, 2, 4, 5, 7, 9, 11]
        for ini_s, dur_s in melodia:
            notas_linea = 8
            for k in range(notas_linea):
                t0 = ini_s + k * dur_s / notas_linea
                c = int(t0 / compas)
                raiz, tipo = cfg["prog"][c % len(cfg["prog"])]
                acorde = _acorde(tonica + raiz, tipo)
                m = int(rng.choice(acorde)) + 12 if k % 2 == 0 else tonica + 12 + escala[int(rng.integers(0, 7))]
                nm = int(dur_s / notas_linea * SR * 0.95)
                nota = (_onda(_hz(m), nm, 2) * _env(nm, 0.02, 0.6))
                _pone(buf, nota, int(t0 * SR), 0.09)

    # eco corto para dar aire
    eco = int(pulso * 0.75 * SR)
    buf[eco:] += buf[:-eco] * 0.22
    buf = buf[: int(duracion * SR)]
    fade = int(min(2.0, duracion / 4) * SR)
    buf[-fade:] *= np.linspace(1, 0, fade)[:, None]
    buf[: int(0.05 * SR)] *= np.linspace(0, 1, int(0.05 * SR))[:, None]
    pico = np.max(np.abs(buf)) or 1
    pcm = (buf / pico * 0.85 * 32767).astype("<i2")
    salida.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(salida), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    return salida
