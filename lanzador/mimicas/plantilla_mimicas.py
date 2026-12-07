#!/usr/bin/env python3
"""Plantilla «Mímicas bajo el agua» para HyperFrames, 100 % offline.

Recibe una canción y su letra con tiempos y arma un proyecto HyperFrames:
fondo marino animado (peces, corales, algas, burbujas), letra en una banda
pequeña arriba y el centro libre para una persona en pantalla verde.

Uso:
  python3 plantilla_mimicas.py --cancion cancion.wav --letra letra.txt \\
      --titulo "Mi canción" --salida ./mi-video [--desde S --hasta S] [--render]

Formato de letra.txt (una línea por frase):
  0:05.6 Al principio Dios / creó las aguas     <- «/» parte en dos filas
  0:28 Él es mi AGUA VIVA                       <- MAYÚSCULAS = palabra resaltada
  0:36                                          <- solo el tiempo: sin letra desde ahí
  # las líneas con # son comentarios

Solo usa la biblioteca estándar de Python, más ffmpeg/ffprobe y, para
renderizar, npx hyperframes. El dibujo y la animación vienen de
agua-viva-mimicas/gen/construir.py.
"""
import argparse, html, json, math, os, random, re, shutil, subprocess, sys, time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import plataforma as PL  # noqa: E402  capa Windows / Linux / Mac

AQUI = os.path.dirname(os.path.abspath(__file__))
GSAP = os.path.join(AQUI, "assets", "gsap.min.js")
HYPERFRAMES = "hyperframes@0.10.6"
W, H = 1920, 1080
DUR = 30.0          # se reemplaza con la duración real medida por ffprobe
rnd = random.Random(7)


def progreso(fase, **datos):
    print(json.dumps({"fase": fase, **datos}, ensure_ascii=False), flush=True)


def fallar(msg):
    progreso("error", mensaje=msg)
    sys.exit(1)


# ---------------------------------------------------------------- audio ----
def duracion(ruta):
    r = subprocess.run([PL.herramienta("ffprobe") or "ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", ruta], capture_output=True, text=True)
    if r.returncode != 0 or not r.stdout.strip():
        fallar(f"ffprobe no pudo leer {ruta}: {r.stderr.strip()[:200]}")
    return float(r.stdout.strip())


def preparar_audio(origen, destino, desde, hasta):
    cmd = [PL.herramienta("ffmpeg") or "ffmpeg", "-y", "-v", "error"]
    if desde:
        cmd += ["-ss", f"{desde}"]
    cmd += ["-i", origen]
    if hasta is not None:
        cmd += ["-t", f"{hasta - (desde or 0)}"]
    cmd += ["-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", destino]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        fallar(f"ffmpeg no pudo convertir el audio: {r.stderr.strip()[:300]}")


# ---------------------------------------------------------------- letra ----
RE_LINEA = re.compile(r"^(\d+):(\d{1,2}(?:[.,]\d+)?)\s*(.*)$")


def leer_letra(ruta):
    """Devuelve [(t, texto)] ordenado; texto vacío = silencio desde t."""
    marcas = []
    with open(ruta, encoding="utf-8-sig") as f:
        for n, linea in enumerate(f, 1):
            linea = linea.strip()
            if not linea or linea.startswith("#"):
                continue
            m = RE_LINEA.match(linea)
            if not m:
                fallar(f"letra.txt línea {n}: falta el tiempo m:ss al inicio → {linea!r}")
            t = int(m.group(1)) * 60 + float(m.group(2).replace(",", "."))
            marcas.append((t, m.group(3).strip()))
    marcas.sort(key=lambda x: x[0])
    return marcas


def bloques(marcas, desde, fin):
    """[(t0, t1, texto)] ya desplazados por --desde y recortados a [0, fin]."""
    out = []
    for i, (t, txt) in enumerate(marcas):
        if not txt:
            continue
        t1 = marcas[i + 1][0] if i + 1 < len(marcas) else fin + desde
        a, b = t - desde, t1 - desde
        a, b = max(a, 0.0), min(b, fin)
        if b - a >= 0.4:
            out.append((round(a, 2), round(b, 2), txt))
    return out


def filas_de(texto):
    if "/" in texto:
        return [p.strip() for p in texto.split("/") if p.strip()][:3]
    pals = texto.split()
    if len(texto) <= 22 or len(pals) < 2:
        return [texto]
    mejor, corte = 10 ** 9, 1
    for k in range(1, len(pals)):
        d = abs(len(" ".join(pals[:k])) - len(" ".join(pals[k:])))
        if d < mejor:
            mejor, corte = d, k
    return [" ".join(pals[:corte]), " ".join(pals[corte:])]


def es_clave(p):
    letras = re.sub(r"[^\w]", "", p)
    letras = re.sub(r"\d", "", letras)
    return len(letras) >= 2 and letras.upper() == letras and letras.lower() != letras


def palabra_html(p):
    t = html.escape(p)
    return f'<span class="p"><span class="k">{t}</span></span>' if es_clave(p) else f'<span class="p">{t}</span>'


def construir_letra(lista, titulo):
    """lista = [(t0, t1, texto)]. Devuelve (html, datos_js, tiempos_resaltados)."""
    piezas, js, coros = [], [], []
    tarjetas = []
    if titulo and lista and lista[0][0] >= 2.0:
        tarjetas.append((0.6, round(lista[0][0] - 0.3, 2), None, titulo))
    elif titulo and not lista:
        tarjetas.append((0.6, round(max(DUR - 0.6, 1.0), 2), None, titulo))
    tarjetas += [(a, b, txt, None) for a, b, txt in lista]
    for i, (t0, t1, txt, tit) in enumerate(tarjetas, 1):
        lid = f"letra-{i:02d}"
        if tit:
            filas = [f'<div class="fila titulo">{" ".join(f"<span class=p>{html.escape(w)}</span>" for w in tit.split())}</div>']
        else:
            filas = [f'<div class="fila">{" ".join(palabra_html(w) for w in fila.split())}</div>'
                     for fila in filas_de(txt)]
            if any(es_clave(w) for w in txt.split()):
                coros.append(t0)
        piezas.append(
            f'    <div id="{lid}" class="clip linea" data-start="{t0}" data-duration="{round(t1 - t0, 2)}" '
            f'data-track-index="1">\n      ' + "\n      ".join(filas) + "\n    </div>")
        js.append([lid, t0, t1])
    return "\n".join(piezas), json.dumps(js), coros


LETRA_HTML = """<template>
  <style>
    #root {{ position: absolute; inset: 0; pointer-events: none; }}
    #root .linea {{
      position: absolute; left: 0; top: 112px; width: 1920px;
      display: flex; flex-direction: column; align-items: center; gap: 2px;
      font-family: 'Nunito', sans-serif;
      font-weight: 900; text-align: center;
    }}
    #root .fila {{
      font-size: 56px; line-height: 1.12; color: #ffffff; letter-spacing: 0.005em;
      -webkit-text-stroke: 10px #0b3d6b; paint-order: stroke fill;
      text-shadow: 0 5px 0 rgba(6, 42, 84, 0.38);
      white-space: nowrap;
    }}
    #root .k {{
      display: inline-block; font-size: 66px; color: #fff1a1; letter-spacing: 0.05em;
      -webkit-text-stroke: 11px #0b3d6b; paint-order: stroke fill;
    }}
    #root .fila.titulo {{
      font-size: 84px; color: #fff1a1; text-transform: uppercase; letter-spacing: 0.06em;
      -webkit-text-stroke: 12px #0b3d6b;
    }}
    #root .p {{ display: inline-block; }}
  </style>
  <div id="root" data-composition-id="letra" data-width="1920" data-height="1080">
{lineas}
  </div>
  <script>
    (function () {{
      const LINEAS = {datos};
      const tl = gsap.timeline({{ paused: true }});
      LINEAS.forEach(function (l) {{
        const el = document.getElementById(l[0]);
        el.querySelectorAll('.fila').forEach(function (f, j) {{
          const ps = f.querySelectorAll('.p');
          tl.fromTo(ps, {{ y: 26, opacity: 0, scale: 0.86 }},
            {{ y: 0, opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.8)', stagger: 0.05,
              immediateRender: false }}, l[1] + 0.02 + j * 0.12);
        }});
        // palabras en MAYÚSCULAS (y el título): un latido suave mientras se cantan
        const largo = l[2] - l[1];
        const n = Math.max(0, Math.floor((largo - 1.0) / 1.8));
        if (n > 0) {{
          el.querySelectorAll('.k, .fila.titulo').forEach(function (f) {{
            tl.fromTo(f, {{ scale: 1 }}, {{ scale: 1.08, duration: 0.9, ease: 'sine.inOut',
              yoyo: true, repeat: n * 2 - 1, immediateRender: false }}, l[1] + 0.5);
          }});
        }}
        const salida = Math.max(l[1] + 0.6, l[2] - 0.26);
        tl.fromTo(el.querySelectorAll('.p'), {{ opacity: 1, y: 0 }},
          {{ opacity: 0, y: -14, duration: 0.22, ease: 'power2.in', immediateRender: false }}, salida);
      }});
      window.__timelines['letra'] = tl;
    }})();
  </script>
</template>
"""

# ------------------------------------------------------------------ mar ----
def pez_payaso(uid):
    return f'''<svg viewBox="0 0 170 110" width="170" height="110">
  <defs><clipPath id="cp-{uid}"><ellipse cx="96" cy="55" rx="58" ry="33"/></clipPath></defs>
  <g class="cola"><path d="M46 55 L8 26 Q18 55 8 84 Z" fill="#ff8a1f" stroke="#1d1d1d" stroke-width="3.5" stroke-linejoin="round"/></g>
  <path d="M72 26 Q96 2 124 26 Z" fill="#ff8a1f" stroke="#1d1d1d" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M80 84 Q94 102 112 84 Z" fill="#ff8a1f" stroke="#1d1d1d" stroke-width="3.5" stroke-linejoin="round"/>
  <ellipse cx="96" cy="55" rx="58" ry="33" fill="#ff8a1f"/>
  <g clip-path="url(#cp-{uid})" fill="#fff" stroke="#1d1d1d" stroke-width="3">
    <path d="M118 18 Q128 55 118 92 L134 92 Q144 55 134 18 Z"/>
    <path d="M82 18 Q92 55 82 92 L98 92 Q108 55 98 18 Z"/>
    <path d="M46 18 Q54 55 46 92 L58 92 Q66 55 58 18 Z"/>
  </g>
  <ellipse cx="96" cy="55" rx="58" ry="33" fill="none" stroke="#1d1d1d" stroke-width="3.5"/>
  <path d="M100 62 Q112 74 104 80" fill="#ffb066" stroke="#1d1d1d" stroke-width="3"/>
  <circle cx="137" cy="47" r="8.5" fill="#fff" stroke="#1d1d1d" stroke-width="2.5"/>
  <circle cx="139" cy="47" r="4.6" fill="#141414"/><circle cx="140.5" cy="45.3" r="1.6" fill="#fff"/>
  <path d="M146 63 Q150 66 153 62" fill="none" stroke="#1d1d1d" stroke-width="2.5" stroke-linecap="round"/>
</svg>'''

def pez_cirujano_amarillo(uid):
    return '''<svg viewBox="0 0 170 120" width="170" height="120">
  <g class="cola"><path d="M46 60 L10 34 Q20 60 10 86 Z" fill="#ffd23f" stroke="#a87b00" stroke-width="3.5" stroke-linejoin="round"/></g>
  <path d="M62 28 Q100 -6 138 34 Z" fill="#ffc21a" stroke="#a87b00" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M62 92 Q100 126 138 86 Z" fill="#ffc21a" stroke="#a87b00" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M160 60 Q132 14 84 22 Q46 32 46 60 Q46 88 84 98 Q132 106 160 60 Z" fill="#ffd23f" stroke="#a87b00" stroke-width="3.5"/>
  <path d="M60 60 L70 60" stroke="#fff6c4" stroke-width="5" stroke-linecap="round"/>
  <path d="M104 66 Q114 78 106 84" fill="#ffe680" stroke="#a87b00" stroke-width="3"/>
  <circle cx="134" cy="50" r="8" fill="#fff" stroke="#5a4300" stroke-width="2.5"/>
  <circle cx="136" cy="50" r="4.4" fill="#141414"/><circle cx="137.5" cy="48.3" r="1.5" fill="#fff"/>
  <path d="M152 66 Q156 68 159 64" fill="none" stroke="#5a4300" stroke-width="2.5" stroke-linecap="round"/>
</svg>'''

def pez_cirujano_azul(uid):
    return '''<svg viewBox="0 0 180 110" width="180" height="110">
  <g class="cola"><path d="M44 55 L8 28 Q18 55 8 82 Z" fill="#ffd23f" stroke="#0f2f6b" stroke-width="3.5" stroke-linejoin="round"/></g>
  <path d="M60 30 Q104 8 150 36 Z" fill="#2a5fd6" stroke="#0f2f6b" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M168 56 Q140 18 92 22 Q46 28 44 55 Q46 82 92 88 Q140 92 168 56 Z" fill="#2f74ea" stroke="#0f2f6b" stroke-width="3.5"/>
  <path d="M62 44 Q96 30 128 44 Q112 56 128 70 Q96 78 70 62 Q86 54 62 44 Z" fill="#0f2350"/>
  <path d="M104 64 Q116 76 106 82" fill="#5b95ff" stroke="#0f2f6b" stroke-width="3"/>
  <circle cx="146" cy="48" r="8" fill="#fff" stroke="#0f2f6b" stroke-width="2.5"/>
  <circle cx="148" cy="48" r="4.4" fill="#141414"/><circle cx="149.5" cy="46.3" r="1.5" fill="#fff"/>
  <path d="M160 63 Q164 65 167 61" fill="none" stroke="#0f2f6b" stroke-width="2.5" stroke-linecap="round"/>
</svg>'''

def pez_angel(uid):
    return f'''<svg viewBox="0 0 170 150" width="170" height="150">
  <defs><clipPath id="cp-{uid}"><path d="M156 75 Q122 40 74 48 Q50 75 74 102 Q122 110 156 75 Z"/></clipPath></defs>
  <g class="cola"><path d="M54 75 L16 52 Q24 75 16 98 Z" fill="#ffe14d" stroke="#2b2b2b" stroke-width="3.5" stroke-linejoin="round"/></g>
  <path d="M78 50 Q96 -2 132 52 Z" fill="#ffe14d" stroke="#2b2b2b" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M78 100 Q96 152 132 98 Z" fill="#ffe14d" stroke="#2b2b2b" stroke-width="3.5" stroke-linejoin="round"/>
  <path d="M156 75 Q122 40 74 48 Q50 75 74 102 Q122 110 156 75 Z" fill="#fff7d6"/>
  <g clip-path="url(#cp-{uid})">
    <rect x="76" y="30" width="12" height="90" fill="#2b2b2b"/>
    <rect x="102" y="30" width="12" height="90" fill="#ffcf1f"/>
    <rect x="126" y="30" width="10" height="90" fill="#2b2b2b"/>
  </g>
  <path d="M156 75 Q122 40 74 48 Q50 75 74 102 Q122 110 156 75 Z" fill="none" stroke="#2b2b2b" stroke-width="3.5"/>
  <circle cx="140" cy="67" r="7.5" fill="#fff" stroke="#2b2b2b" stroke-width="2.5"/>
  <circle cx="142" cy="67" r="4.2" fill="#141414"/><circle cx="143.4" cy="65.4" r="1.4" fill="#fff"/>
</svg>'''

def pez_celeste(uid):
    return '''<svg viewBox="0 0 120 60" width="120" height="60">
  <g class="cola"><path d="M30 30 L4 14 Q11 30 4 46 Z" fill="#45d4f0" stroke="#0c5a7a" stroke-width="3" stroke-linejoin="round"/></g>
  <ellipse cx="68" cy="30" rx="42" ry="16" fill="#6ef0ff" stroke="#0c5a7a" stroke-width="3"/>
  <path d="M40 30 L96 30" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".8"/>
  <circle cx="96" cy="26" r="5" fill="#fff" stroke="#0c5a7a" stroke-width="2"/>
  <circle cx="97.4" cy="26" r="2.8" fill="#141414"/>
</svg>'''

def cardumen():
    peces = []
    for k in range(13):
        x = (k % 5) * 58 + rnd.uniform(-10, 10) + (k // 5) * 26
        y = (k // 5) * 34 + rnd.uniform(-8, 8)
        s = rnd.uniform(0.7, 1.0)
        peces.append(
            f'<g transform="translate({x:.0f} {y:.0f}) scale({s:.2f})">'
            '<path d="M0 12 L-12 2 L-12 22 Z M0 12 Q22 -2 40 12 Q22 26 0 12 Z" fill="#1f6fa6"/></g>'
        )
    return ('<svg viewBox="-20 -20 360 130" width="360" height="130">' + "".join(peces) + "</svg>")

BALLENA = '''<svg viewBox="0 0 640 260" width="640" height="260">
  <path d="M630 120 Q600 40 470 40 Q330 40 230 90 Q150 128 70 112 L20 70 Q30 110 34 128 Q24 150 6 190 L70 150 Q160 150 240 178 Q360 224 480 214 Q610 200 630 120 Z" fill="#1b6aa2"/>
  <path d="M420 190 Q440 236 400 250 Q410 214 390 196 Z" fill="#1b6aa2"/>
  <path d="M560 150 Q520 168 470 166" fill="none" stroke="#2a83bf" stroke-width="6" stroke-linecap="round"/>
  <circle cx="560" cy="108" r="6" fill="#0e4a78"/>
</svg>'''

TORTUGA = '''<svg viewBox="0 0 280 170" width="280" height="170">
  <g class="aleta-a"><path d="M150 96 Q190 150 240 156 Q210 120 172 92 Z" fill="#7cc56f" stroke="#2f6b34" stroke-width="3.5" stroke-linejoin="round"/></g>
  <g class="aleta-t"><path d="M70 104 Q50 140 22 146 Q40 118 60 98 Z" fill="#7cc56f" stroke="#2f6b34" stroke-width="3.5" stroke-linejoin="round"/></g>
  <path d="M206 78 Q238 60 262 72 Q274 86 258 98 Q232 104 206 94 Z" fill="#8fd27f" stroke="#2f6b34" stroke-width="3.5"/>
  <circle cx="250" cy="80" r="5" fill="#16331a"/><circle cx="251.4" cy="78.6" r="1.6" fill="#fff"/>
  <path d="M256 92 Q262 94 266 90" fill="none" stroke="#2f6b34" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M40 92 Q60 30 130 26 Q200 30 214 92 Q170 112 128 112 Q80 112 40 92 Z" fill="#4f9a5e" stroke="#2f6b34" stroke-width="4"/>
  <path d="M128 30 L128 110 M84 40 Q96 70 84 104 M172 40 Q160 70 172 104 M50 78 Q128 64 206 78" fill="none" stroke="#a6dc8e" stroke-width="4" stroke-linecap="round" opacity=".85"/>
  <g class="aleta-d"><path d="M150 50 Q196 6 236 2 Q212 34 170 60 Z" fill="#7cc56f" stroke="#2f6b34" stroke-width="3.5" stroke-linejoin="round"/></g>
</svg>'''

GOTITA = '''<svg viewBox="0 0 100 130" width="92" height="120">
  <path d="M50 4 C50 4 92 58 92 84 A42 42 0 0 1 8 84 C8 58 50 4 50 4 Z" fill="#c9f6ff" stroke="#ffffff" stroke-width="5"/>
  <path d="M30 70 Q28 88 40 100" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round" opacity=".9"/>
  <circle cx="40" cy="84" r="5" fill="#0b3d6b"/><circle cx="62" cy="84" r="5" fill="#0b3d6b"/>
  <path d="M42 98 Q51 106 60 98" fill="none" stroke="#0b3d6b" stroke-width="4" stroke-linecap="round"/>
  <circle cx="33" cy="94" r="4" fill="#ff9fb4" opacity=".8"/><circle cx="69" cy="94" r="4" fill="#ff9fb4" opacity=".8"/>
</svg>'''

def alga(x, alto, color, oscuro, sid):
    """Alga de dos tramos: el bajo gira poco y el alto más, cada uno desde su base."""
    medio = alto * 0.5
    def tramo(y0, y1, cls):
        hojas = []
        n = int((y0 - y1) / 70)
        for k in range(n):
            yy = y0 - 40 - k * 70
            lado = 1 if k % 2 == 0 else -1
            hojas.append(
                f'<path d="M0 {yy} Q{lado*46} {yy-30} {lado*58} {yy-70} Q{lado*20} {yy-46} 0 {yy-20} Z" fill="{color}" stroke="{oscuro}" stroke-width="3"/>'
            )
        return (f'<path d="M0 {y0} Q-10 {(y0+y1)/2} 0 {y1}" fill="none" stroke="{oscuro}" stroke-width="16" stroke-linecap="round"/>'
                f'<path d="M0 {y0} Q-10 {(y0+y1)/2} 0 {y1}" fill="none" stroke="{color}" stroke-width="10" stroke-linecap="round"/>'
                + "".join(hojas))
    return (f'<g id="{sid}" class="alga" transform="translate({x} 1080)" data-alto="{alto}">'
            f'<g class="alga-baja">{tramo(0, -medio, "b")}'
            f'<g class="alga-alta">{tramo(-medio, -alto, "a")}</g></g></g>')

def coral_rama(x, y, color, oscuro, escala, sid):
    ramas = ("M0 0 L0 -90 M0 -50 L-38 -96 M-38 -96 L-50 -130 M-38 -96 L-20 -132 "
             "M0 -90 L24 -140 M0 -70 L44 -104 M44 -104 L70 -120 M44 -104 L50 -146")
    return (f'<g id="{sid}" transform="translate({x} {y}) scale({escala})">'
            f'<path d="{ramas}" fill="none" stroke="{oscuro}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{ramas}" fill="none" stroke="{color}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/></g>')

def coral_abanico(x, y, escala, sid):
    lineas = "".join(
        f'<path d="M0 0 Q{math.sin(a)*60:.0f} {-math.cos(a)*90:.0f} {math.sin(a)*120:.0f} {-math.cos(a)*170:.0f}" '
        'fill="none" stroke="#c48bff" stroke-width="7" stroke-linecap="round"/>'
        for a in [(-0.9 + k * 0.2) for k in range(10)])
    return (f'<g id="{sid}" class="abanico" transform="translate({x} {y}) scale({escala})">'
            '<path d="M0 0 L-128 -110 Q0 -230 128 -110 Z" fill="#9b5de5" opacity=".55"/>'
            f'{lineas}<path d="M0 6 L0 -30" stroke="#6a35b8" stroke-width="14" stroke-linecap="round"/></g>')

def coral_cerebro(x, y, r, sid):
    curvas = "".join(
        f'<path d="M{-r*0.75:.0f} {-r*0.25 - k*r*0.22:.0f} Q{-r*0.3:.0f} {-r*0.5 - k*r*0.22:.0f} 0 {-r*0.3 - k*r*0.22:.0f} T{r*0.75:.0f} {-r*0.3 - k*r*0.22:.0f}" '
        'fill="none" stroke="#e46b45" stroke-width="5" stroke-linecap="round"/>' for k in range(3))
    return (f'<g id="{sid}" transform="translate({x} {y})">'
            f'<path d="M{-r} 0 A{r} {r*0.8} 0 0 1 {r} 0 Z" fill="#ff9f70" stroke="#c4532f" stroke-width="5"/>{curvas}</g>')

def concha(x, y, sid):
    return (f'<g id="{sid}" transform="translate({x} {y})">'
            '<path d="M0 0 Q-26 -6 -22 -30 Q0 -44 22 -30 Q26 -6 0 0 Z" fill="#ffd6e0" stroke="#d67c96" stroke-width="3"/>'
            '<path d="M0 0 L-12 -34 M0 0 L0 -38 M0 0 L12 -34" stroke="#d67c96" stroke-width="2.5"/></g>')

def estrella(x, y, rot, sid):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        rr = 30 if k % 2 == 0 else 13
        pts.append(f"{math.cos(a)*rr:.1f},{math.sin(a)*rr:.1f}")
    return (f'<g id="{sid}" transform="translate({x} {y}) rotate({rot})">'
            f'<polygon points="{" ".join(pts)}" fill="#ff7a59" stroke="#c4462a" stroke-width="3" stroke-linejoin="round"/>'
            '<circle cx="0" cy="-12" r="2.5" fill="#ffd1a8"/><circle cx="9" cy="2" r="2.5" fill="#ffd1a8"/><circle cx="-8" cy="3" r="2.5" fill="#ffd1a8"/></g>')

def pasadas(inicio, periodo, largo, fin=None):
    """Pasadas (inicio, duración) que se repiten cada `periodo` hasta el final."""
    fin = DUR if fin is None else fin
    out, t = [], inicio
    while t < fin - 1.0:
        out.append((round(t, 2), largo))
        t += periodo
    return out


def construir_mar(coros, momentos_gota):
    # --- capas fijas
    arrecife_lejano = ('<svg class="capa" id="mar-arrecife" viewBox="0 0 2100 1080" width="2100" height="1080">'
        '<path d="M0 820 Q120 700 260 760 Q330 650 470 720 Q560 790 640 770 Q760 740 880 800 Q1000 830 1120 790 '
        'Q1240 740 1360 780 Q1460 690 1580 740 Q1700 650 1820 720 Q1960 780 2100 730 L2100 1080 L0 1080 Z" fill="#3aa3d4" opacity=".55"/>'
        '<path d="M0 900 Q160 820 320 870 Q480 820 640 880 Q900 930 1180 880 Q1420 830 1640 880 Q1860 830 2100 870 L2100 1080 L0 1080 Z" fill="#2b8cc2" opacity=".6"/>'
        '</svg>')
    arena = ('<svg class="capa" id="mar-arena" viewBox="0 0 1920 1080" width="1920" height="1080">'
        '<defs><linearGradient id="g-arena" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7dca4"/><stop offset="1" stop-color="#e3b874"/></linearGradient></defs>'
        '<path d="M0 968 Q240 930 480 958 Q760 990 1000 962 Q1260 932 1500 960 Q1720 984 1920 950 L1920 1080 L0 1080 Z" fill="url(#g-arena)"/>'
        '<path d="M0 968 Q240 930 480 958 Q760 990 1000 962 Q1260 932 1500 960 Q1720 984 1920 950" fill="none" stroke="#fff0c9" stroke-width="5" opacity=".7"/>'
        + "".join(f'<ellipse cx="{rnd.randint(20,1900)}" cy="{rnd.randint(990,1070)}" rx="{rnd.randint(4,9)}" ry="{rnd.randint(3,5)}" fill="#cf9f5c" opacity=".6"/>' for _ in range(40))
        + '</svg>')

    # algas y corales solo en los bordes: el centro queda libre para la persona
    algas_izq = [(60, 560, "#3fbf6f", "#1f7a43"), (150, 700, "#55cf7a", "#23804a"), (250, 470, "#2fa862", "#18693a"),
                 (330, 610, "#49c470", "#1f7a43"), (420, 380, "#3fbf6f", "#1f7a43")]
    algas_der = [(1500, 400, "#3fbf6f", "#1f7a43"), (1590, 620, "#49c470", "#1f7a43"), (1680, 500, "#2fa862", "#18693a"),
                 (1770, 720, "#55cf7a", "#23804a"), (1865, 540, "#3fbf6f", "#1f7a43")]
    algas = "".join(alga(x, h, c, o, f"alga-{i}") for i, (x, h, c, o) in enumerate(algas_izq + algas_der))
    corales = (coral_abanico(110, 1000, 1.05, "coral-1") + coral_rama(300, 1010, "#ff7a59", "#c4462a", 1.0, "coral-2")
               + coral_cerebro(470, 1012, 70, "coral-3") + coral_rama(40, 1040, "#ff9fb4", "#d4607e", 0.8, "coral-4")
               + coral_abanico(1810, 1000, 1.1, "coral-5") + coral_rama(1620, 1015, "#ff9fb4", "#d4607e", 1.1, "coral-6")
               + coral_cerebro(1460, 1014, 64, "coral-7") + coral_rama(1880, 1045, "#ff7a59", "#c4462a", 0.75, "coral-8")
               + concha(600, 1046, "concha-1") + concha(1330, 1052, "concha-2")
               + estrella(720, 1040, 12, "estrella-1") + estrella(1220, 1046, -18, "estrella-2"))
    fondo_frente = (f'<svg class="capa" id="mar-frente" viewBox="0 0 1920 1080" width="1920" height="1080">{algas}{corales}</svg>')

    rayos = []
    for i, (x, ancho, rot) in enumerate([(180, 170, 16), (470, 120, 10), (760, 230, 4), (1080, 150, -3), (1330, 210, -9), (1650, 140, -15)]):
        rayos.append(f'<div class="rayo" id="rayo-{i}" style="left:{x}px;width:{ancho}px" data-rot="{rot}"></div>')

    destellos = "".join(
        f'<div class="destello" id="destello-{i}" style="left:{x}px;top:{y}px"></div>'
        for i, (x, y) in enumerate([(rnd.randint(140, 520) if k % 2 else rnd.randint(1400, 1780), rnd.randint(60, 300)) for k in range(14)]))

    # --- peces: (id, dibujo, carril, sentido, escala, inicio, período, duración de la pasada)
    PECES = [
        ("payaso-1", pez_payaso, 520, 1, 1.0, 2.0, 32, 16),
        ("payaso-2", pez_payaso, 600, 1, 0.72, 3.3, 32, 16),
        ("amarillo-1", pez_cirujano_amarillo, 400, -1, 0.95, 13.4, 33, 17),
        ("azul-1", pez_cirujano_azul, 700, -1, 1.0, 20.9, 34, 15),
        ("angel-1", pez_angel, 330, 1, 0.9, 8, 33, 22),
        ("celeste-1", pez_celeste, 790, 1, 1.0, 14.0, 35, 11),
        ("celeste-2", pez_celeste, 840, 1, 0.85, 14.6, 35, 11),
        ("celeste-3", pez_celeste, 760, 1, 0.75, 15.3, 35, 11),
    ]
    peces_html, peces_js = [], []
    for pid, fn, carril, sentido, esc, t0, per, largo in PECES:
        voltear = "scaleX(-1)" if sentido < 0 else "none"
        peces_html.append(
            f'<div class="pez" id="pez-{pid}" style="top:{carril}px">'
            f'<div class="nada" id="nada-{pid}"><div style="transform:{voltear} scale({esc*1.3:.2f});transform-origin:50% 50%">'
            f'{fn(pid)}</div></div></div>')
        peces_js.append([f"pez-{pid}", sentido, pasadas(t0, per, largo)])

    # ballena y tortuga: apariciones especiales repartidas según la duración
    t_ballena = round(min(64.6, max(5.0, DUR * 0.35)), 2)
    t_tortuga = round(min(79.2, max(9.0, DUR * 0.55)), 2)
    extras_html = (
        f'<div class="pez lejano" id="pez-cardumen" style="top:250px"><div class="nada" id="nada-cardumen"><div style="transform:scaleX(-1)">{cardumen()}</div></div></div>'
        f'<div class="pez lejano" id="pez-ballena" style="top:300px"><div class="nada" id="nada-ballena"><div style="transform:scaleX(-1)">{BALLENA}</div></div></div>'
        f'<div class="pez" id="pez-tortuga" style="top:420px"><div class="nada" id="nada-tortuga"><div style="transform:scaleX(-1)">{TORTUGA}</div></div></div>')
    peces_js += [["pez-cardumen", -1, pasadas(min(24, DUR * 0.25), 40, 26)],
                 ["pez-ballena", -1, pasadas(t_ballena, 70, 15)],
                 ["pez-tortuga", -1, pasadas(t_tortuga, 90, 14)]]

    # --- burbujas: columnas que suben desde los corales de los bordes
    burbujas_html, burbujas_js = [], []
    fuentes = [110, 300, 470, 1460, 1620, 1810, 40, 1880, 230, 1700]
    for i in range(34):
        x = fuentes[i % len(fuentes)] + rnd.randint(-40, 40)
        r = rnd.choice([10, 12, 14, 16, 20, 24, 30])
        burbujas_html.append(f'<div class="burbuja" id="burbuja-{i}" style="left:{x}px;width:{r}px;height:{r}px"></div>')
        subida = rnd.uniform(6.5, 11)
        t = rnd.uniform(0, 9)
        pas = []
        while t < DUR:
            pas.append(round(t, 2))
            t += subida + rnd.uniform(0.8, 5)
        burbujas_js.append([f"burbuja-{i}", round(subida, 2), pas, rnd.uniform(14, 34)])
    rafaga_html = "".join(
        f'<div class="burbuja rafaga" id="rafaga-{i}" style="left:{rnd.randint(380,1540)}px;width:{(r:=rnd.choice([14,18,24,30,38]))}px;height:{r}px"></div>'
        for i in range(26))

    gotas_html = "".join(f'<div class="gota" id="gota-{i}"><div class="gota-cuerpo">{GOTITA}</div></div>'
                         f'<div class="onda" id="onda-{i}"></div>' for i in range(4))
    # dos gotitas por momento, a los lados (nunca en el centro)
    gotas_js = []
    lados = [(300, 1560), (430, 1680), (220, 1470), (380, 1610)]
    for k, t in enumerate(momentos_gota):
        a, b = lados[k % 4]
        par = (k % 2) * 2
        gotas_js.append([par, round(t + 0.15, 2), a])
        gotas_js.append([par + 1, round(t + 0.75, 2), b])

    datos = json.dumps({"peces": peces_js, "burbujas": burbujas_js, "gotas": gotas_js, "coros": coros})
    return MAR_HTML.format(
        arrecife=arrecife_lejano, arena=arena, frente=fondo_frente, rayos="".join(rayos),
        destellos=destellos, peces="".join(peces_html) + extras_html, burbujas="".join(burbujas_html),
        rafaga=rafaga_html, gotas=gotas_html, datos=datos, dur=DUR,
        rafaga_fin=round(max(DUR - 5.9, 1.0), 2), velo_fin=round(max(DUR - 2.9, 0.5), 2),
        tortuga_t=round(t_tortuga - 1.2, 2))

MAR_HTML = """<template>
  <style>
    #root {{ position: absolute; inset: 0; overflow: hidden; }}
    #root .capa {{ position: absolute; left: 0; top: 0; }}
    #mar-agua {{ position: absolute; inset: 0;
      background: linear-gradient(180deg, #8fe3f0 0%, #48c2df 16%, #2a9fd0 46%, #1a7fbd 74%, #136cad 100%); }}
    #mar-superficie {{ position: absolute; left: -200px; top: -10px; width: 2400px; height: 70px; }}
    #mar-luz {{ position: absolute; inset: 0; }}
    #root .rayo {{ position: absolute; top: -40px; height: 1100px; transform-origin: 50% 0%;
      background: linear-gradient(180deg, rgba(255,255,255,.55), rgba(255,255,255,0) 85%);
      clip-path: polygon(30% 0, 70% 0, 100% 100%, 0 100%); }}
    #root .destello {{ position: absolute; width: 10px; height: 10px; border-radius: 50%;
      background: radial-gradient(circle, #ffffff 0 35%, rgba(255,255,255,0) 70%); opacity: 0; }}
    #root .pez {{ position: absolute; left: 0; }}
    #root .pez.lejano {{ opacity: .55; }}
    #root .burbuja {{ position: absolute; top: 1100px; border-radius: 50%;
      border: 2.5px solid rgba(255,255,255,.85);
      background: radial-gradient(circle at 32% 30%, rgba(255,255,255,.95) 0 14%, rgba(255,255,255,.18) 22%, rgba(190,240,255,.12) 70%); }}
    #root .gota {{ position: absolute; left: 0; top: 0; }}
    #root .onda {{ position: absolute; left: 0; top: 34px; width: 150px; height: 34px; margin-left: -75px;
      border-radius: 50%; border: 4px solid rgba(255,255,255,.9); opacity: 0; }}
    #mar-velo {{ position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 0%, #ffffff, #c8f4ff 60%, #8fe3f0); }}
  </style>
  <div id="root" data-composition-id="mar" data-width="1920" data-height="1080">
    <div id="mar-agua"></div>
    <div id="mar-luz">{rayos}</div>
    {arrecife}
    <div id="mar-lejanos"></div>
    {peces}
    {arena}
    {frente}
    <svg id="mar-superficie" viewBox="0 0 2400 70" width="2400" height="70">
      <path d="M0 30 Q50 14 100 30 T200 30 T300 30 T400 30 T500 30 T600 30 T700 30 T800 30 T900 30 T1000 30 T1100 30 T1200 30 T1300 30 T1400 30 T1500 30 T1600 30 T1700 30 T1800 30 T1900 30 T2000 30 T2100 30 T2200 30 T2300 30 T2400 30 L2400 0 L0 0 Z" fill="#c8f4ff" opacity=".85"/>
      <path d="M0 30 Q50 14 100 30 T200 30 T300 30 T400 30 T500 30 T600 30 T700 30 T800 30 T900 30 T1000 30 T1100 30 T1200 30 T1300 30 T1400 30 T1500 30 T1600 30 T1700 30 T1800 30 T1900 30 T2000 30 T2100 30 T2200 30 T2300 30 T2400 30" fill="none" stroke="#ffffff" stroke-width="5"/>
    </svg>
    {destellos}
    {burbujas}
    {rafaga}
    {gotas}
    <div id="mar-velo"></div>
  </div>
  <script>
    (function () {{
      const D = {datos};
      const DUR = {dur};
      const tl = gsap.timeline({{ paused: true }});
      const W = 1920;

      // agua viva: la superficie ondula y la luz se mece
      tl.fromTo('#mar-superficie', {{ x: 0 }}, {{ x: -200, duration: 4, ease: 'none', repeat: Math.ceil(DUR / 4), immediateRender: false }}, 0);
      document.querySelectorAll('#root .rayo').forEach(function (r, i) {{
        const rot = parseFloat(r.dataset.rot);
        const p = 3.2 + i * 0.55;
        tl.set(r, {{ rotation: rot, opacity: 0.55 }}, 0);
        tl.fromTo(r, {{ rotation: rot - 2.5, opacity: 0.4 }}, {{ rotation: rot + 2.5, opacity: 0.75, duration: p,
          ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / p), immediateRender: false }}, i * 0.4);
      }});
      tl.set('#mar-luz', {{ opacity: 0.7 }}, 0);
      D.coros.forEach(function (t) {{
        tl.fromTo('#mar-luz', {{ opacity: 0.7 }}, {{ opacity: 1, duration: 0.5, ease: 'power2.out', immediateRender: false }}, t);
        tl.fromTo('#mar-luz', {{ opacity: 1 }}, {{ opacity: 0.7, duration: 2.6, ease: 'sine.inOut', immediateRender: false }}, t + 0.6);
        document.querySelectorAll('#root .destello').forEach(function (d, i) {{
          tl.fromTo(d, {{ opacity: 0, scale: 0.3 }}, {{ opacity: 1, scale: 1.6, duration: 0.35, ease: 'power2.out', immediateRender: false }}, t + i * 0.09);
          tl.fromTo(d, {{ opacity: 1 }}, {{ opacity: 0, duration: 0.7, ease: 'power1.in', immediateRender: false }}, t + i * 0.09 + 0.5);
        }});
      }});

      // arrecife lejano: deriva lenta (paralaje)
      tl.fromTo('#mar-arrecife', {{ x: 0 }}, {{ x: -180, duration: DUR, ease: 'none', immediateRender: false }}, 0);

      // algas: el tramo bajo gira poco y el alto más
      document.querySelectorAll('#root .alga').forEach(function (a, i) {{
        const p = 2.6 + (i % 4) * 0.45;
        const baja = a.querySelector('.alga-baja');
        const alta = a.querySelector('.alga-alta');
        const medio = -parseFloat(a.dataset.alto) * 0.5;
        tl.set(baja, {{ svgOrigin: '0 0', rotation: -3 }}, 0);
        tl.set(alta, {{ svgOrigin: '0 ' + medio, rotation: -6 }}, 0);
        tl.fromTo(baja, {{ rotation: -3 }}, {{ rotation: 3, duration: p, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / p), immediateRender: false }}, i * 0.3);
        tl.fromTo(alta, {{ rotation: -6 }}, {{ rotation: 7, duration: p, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / p), immediateRender: false }}, i * 0.3 + 0.35);
      }});
      document.querySelectorAll('#root .abanico').forEach(function (a, i) {{
        tl.fromTo(a, {{ rotation: -3, svgOrigin: '0 0' }}, {{ rotation: 3, svgOrigin: '0 0', duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / 3.4), immediateRender: false }}, i);
      }});

      // peces: pasadas de lado a lado, con vaivén y cola que aletea
      D.peces.forEach(function (p) {{
        const el = document.getElementById(p[0]);
        const nada = el.querySelector('.nada');
        const ancho = el.querySelector('svg').getAttribute('width') * 1;
        const ida = p[1] > 0 ? [-ancho - 80, W + 80] : [W + 80, -ancho - 80];
        tl.set(el, {{ x: ida[0] }}, 0);
        p[2].forEach(function (q) {{
          tl.fromTo(el, {{ x: ida[0] }}, {{ x: ida[1], duration: q[1], ease: 'none', immediateRender: false }}, q[0]);
        }});
        tl.fromTo(nada, {{ y: -12, rotation: -2 }}, {{ y: 12, rotation: 2, duration: 1.7, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / 1.7), immediateRender: false }}, 0);
        el.querySelectorAll('.cola').forEach(function (c) {{
          tl.fromTo(c, {{ rotation: -16, transformOrigin: '100% 50%' }}, {{ rotation: 16, transformOrigin: '100% 50%', duration: 0.24, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / 0.24), immediateRender: false }}, 0);
        }});
      }});
      ['.aleta-d', '.aleta-a', '.aleta-t'].forEach(function (s, i) {{
        tl.fromTo('#pez-tortuga ' + s, {{ rotation: -14, transformOrigin: '0% 100%' }}, {{ rotation: 14, transformOrigin: '0% 100%', duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: 15, immediateRender: false }}, {tortuga_t} + i * 0.3);
      }});

      // burbujas
      D.burbujas.forEach(function (b) {{
        const el = document.getElementById(b[0]);
        tl.set(el, {{ y: 0 }}, 0);
        b[2].forEach(function (t) {{
          tl.fromTo(el, {{ y: 0 }}, {{ y: -1200, duration: b[1], ease: 'power1.in', immediateRender: false }}, t);
        }});
        tl.fromTo(el, {{ x: -b[3] / 2 }}, {{ x: b[3] / 2, duration: 1.3, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(DUR / 1.3), immediateRender: false }}, 0);
      }});
      // ráfaga: al zambullirse (inicio) y al salir (final)
      document.querySelectorAll('#root .rafaga').forEach(function (el, i) {{
        tl.set(el, {{ y: 0 }}, 0);
        tl.fromTo(el, {{ y: 0 }}, {{ y: -1250, duration: 1.6 + (i % 5) * 0.25, ease: 'power2.in', immediateRender: false }}, 0.05 + (i % 7) * 0.08);
        tl.fromTo(el, {{ y: 0 }}, {{ y: -1250, duration: 2.0 + (i % 5) * 0.3, ease: 'power2.in', immediateRender: false }}, {rafaga_fin} + (i % 9) * 0.22);
      }});

      // gotitas que caen al agua en «Cada gotita habla…»
      document.querySelectorAll('#root .gota').forEach(function (g) {{ tl.set(g, {{ y: -140, opacity: 0 }}, 0); }});
      D.gotas.forEach(function (g) {{
        const el = document.getElementById('gota-' + g[0]);
        const onda = document.getElementById('onda-' + g[0]);
        const t = g[1];
        tl.set(el, {{ x: g[2] - 46 }}, t - 0.01);
        tl.set(onda, {{ x: g[2] }}, t - 0.01);
        tl.fromTo(el, {{ y: -140, opacity: 1 }}, {{ y: 40, duration: 0.35, ease: 'power2.in', immediateRender: false }}, t);
        tl.fromTo(onda, {{ scale: 0.2, opacity: 1 }}, {{ scale: 1.8, opacity: 0, duration: 1.1, ease: 'power2.out', immediateRender: false }}, t + 0.3);
        tl.fromTo(el, {{ y: 40 }}, {{ y: 330, duration: 2.1, ease: 'sine.out', immediateRender: false }}, t + 0.35);
        tl.fromTo(el.querySelector('.gota-cuerpo'), {{ rotation: -10 }}, {{ rotation: 10, duration: 0.45, ease: 'sine.inOut', yoyo: true, repeat: 4, immediateRender: false }}, t + 0.35);
        tl.fromTo(el, {{ opacity: 1, scale: 1 }}, {{ opacity: 0, scale: 0.6, duration: 0.5, ease: 'power1.in', immediateRender: false }}, t + 2.0);
      }});

      // entrada: zambullida desde la luz · salida: de vuelta a la luz
      tl.fromTo('#mar-velo', {{ opacity: 1 }}, {{ opacity: 0, duration: 1.3, ease: 'power2.out', immediateRender: true }}, 0);
      tl.fromTo('#mar-velo', {{ opacity: 0 }}, {{ opacity: 1, duration: 2.2, ease: 'power2.in', immediateRender: false }}, {velo_fin});

      window.__timelines['mar'] = tl;
    }})();
  </script>
</template>
"""

INDEX = """<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>{titulo}</title>
    <script src="assets/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #136cad; }}
      #root {{ position: relative; width: 1920px; height: 1080px; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{dur}" data-width="1920" data-height="1080">
      <div id="mar" data-composition-id="mar" data-composition-src="compositions/mar.html"
        data-start="0" data-duration="{dur}" data-track-index="1" data-track-kind="graphics"
        data-width="1920" data-height="1080" style="z-index:1"></div>
      <div id="letra" data-composition-id="letra" data-composition-src="compositions/letra.html"
        data-start="0" data-duration="{dur}" data-track-index="2" data-track-kind="captions"
        data-width="1920" data-height="1080" style="z-index:2"></div>
      <audio id="cancion" class="clip" src="assets/audio/{audio}" data-start="0"
        data-duration="{dur}" data-track-index="3" data-volume="1"></audio>
    </div>
    <script>
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
"""


def nombre_seguro(texto):
    s = re.sub(r"[^a-z0-9]+", "-", texto.lower()).strip("-")
    return s or "mimicas"


def escribir(ruta, contenido):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(contenido)


def generar_proyecto(salida, titulo, lista, audio_nombre, escena=None):
    lineas, datos, coros = construir_letra(lista, titulo)
    # gotitas: una de cada tres frases (sin chocar con los resaltados)
    momentos_gota = [a for k, (a, b, _) in enumerate(lista) if k % 3 == 2 and a not in coros and b - a > 2.4]
    letra_html = LETRA_HTML.format(lineas=lineas, datos=datos)
    con_fondos = escena and any(f.get("rel") for f in escena.get("fondos") or [])
    if con_fondos:
        import escena as ES
        pal = escena.get("paleta") or {}
        letra_html = letra_html.replace("#0b3d6b", pal.get("borde", "#0b3d6b")).replace("#fff1a1", pal.get("resalte", "#fff1a1"))
        cuerpo, css, js = ES.capa(escena, DUR, [a for a, _, _ in lista], W, H, prefijo="es", velo="arriba")
        mar = (f'<template>\n  <style>\n    #root {{ position: absolute; inset: 0; overflow: hidden; }}\n    {css}\n  </style>\n'
               f'  <div id="root" data-composition-id="mar" data-width="1920" data-height="1080">\n{cuerpo}\n  </div>\n'
               f'  <script>\n    window.__timelines = window.__timelines || {{}};\n    const tl = gsap.timeline({{ paused: true }});\n'
               f'    {js}\n    tl.set({{}}, {{}}, {DUR});\n    window.__timelines[\'mar\'] = tl;\n  </script>\n</template>\n')
    else:
        mar = construir_mar(coros, momentos_gota)
    escribir(os.path.join(salida, "compositions", "letra.html"), letra_html)
    escribir(os.path.join(salida, "compositions", "mar.html"), mar)
    escribir(os.path.join(salida, "index.html"),
             INDEX.format(dur=DUR, audio=audio_nombre, titulo=html.escape(titulo or "Mímicas")))
    nombre = nombre_seguro(titulo or os.path.basename(os.path.abspath(salida)))
    escribir(os.path.join(salida, "hyperframes.json"), json.dumps({
        "$schema": "https://hyperframes.heygen.com/schema/hyperframes.json",
        "registry": "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
        "paths": {"blocks": "compositions", "components": "compositions/components", "assets": "assets"},
        "media": {"autoProxy": True},
        "authoringSkill": "hyperframes"}, indent=2) + "\n")
    escribir(os.path.join(salida, "package.json"), json.dumps({
        "name": nombre, "private": True, "type": "module",
        "scripts": {
            "dev": f"npx --yes {HYPERFRAMES} preview",
            "check": f"npx --yes {HYPERFRAMES} check",
            "render": f"npx --yes {HYPERFRAMES} render . -o renders/video.mp4"}}, indent=2) + "\n")
    escribir(os.path.join(salida, "meta.json"), json.dumps({"id": nombre, "name": nombre}, indent=2) + "\n")
    shutil.copyfile(GSAP, os.path.join(salida, "assets", "gsap.min.js"))
    return len(lista), len(coros)


RE_PCT = re.compile(r"(\d{1,3}(?:\.\d+)?)\s*%")


def renderizar(salida):
    video = os.path.join(salida, "renders", "video.mp4")
    os.makedirs(os.path.dirname(video), exist_ok=True)
    if os.path.exists(video):
        os.remove(video)
    log = os.path.join(salida, "renders", "render.log")
    cmd = (PL.comando_hyperframes() or ["npx", "--yes", HYPERFRAMES]) + ["render", ".", "-o", "renders/video.mp4"]
    progreso("render", pct=0)
    ultimo, t0 = 0, time.time()
    with open(log, "w", encoding="utf-8") as lg:
        p = subprocess.Popen(cmd, cwd=salida, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=PL.entorno(), **PL.sin_ventana())
        buf = b""
        while True:
            trozo = p.stdout.read1(4096) if hasattr(p.stdout, "read1") else p.stdout.read(4096)
            if not trozo:
                break
            lg.write(trozo.decode("utf-8", "replace"))
            buf += trozo
            partes = re.split(rb"[\r\n]", buf)
            buf = partes.pop()
            for linea in partes:
                m = RE_PCT.findall(linea.decode("utf-8", "replace"))
                if m:
                    pct = int(min(99, float(m[-1])))
                    if pct >= ultimo + 5:
                        ultimo = pct
                        progreso("render", pct=pct)
        p.wait()
    if p.returncode != 0 or not os.path.exists(video):
        fallar(f"hyperframes render terminó con código {p.returncode}; revisa {log}")
    progreso("render", pct=100, segundos=round(time.time() - t0, 1))
    return video


def main():
    global DUR
    ap = argparse.ArgumentParser(description="Video de mímicas bajo el agua (HyperFrames, offline).")
    ap.add_argument("--cancion", required=True, help="archivo de audio (wav, mp3, m4a…)")
    ap.add_argument("--letra", required=True, help="letra.txt con tiempos m:ss")
    ap.add_argument("--titulo", default="", help="título que aparece al inicio (si hay 2 s libres)")
    ap.add_argument("--salida", required=True, help="carpeta del proyecto a crear")
    ap.add_argument("--desde", type=float, default=None, help="segundo de la canción donde empieza el video")
    ap.add_argument("--hasta", type=float, default=None, help="segundo de la canción donde termina el video")
    ap.add_argument("--render", action="store_true", help="renderizar a <salida>/renders/video.mp4")
    ap.add_argument("--escena", help="escena.json con fondos de DreamLite, partículas y paleta (sin él: fondo marino dibujado)")
    a = ap.parse_args()

    for herramienta in ("ffmpeg", "ffprobe") + (("hyperframes",) if a.render else ()):
        if not (PL.comando_hyperframes() if herramienta == "hyperframes" else PL.herramienta(herramienta)):
            fallar(f"falta {herramienta} en el PATH")
    if not os.path.isfile(a.cancion):
        fallar(f"no existe la canción: {a.cancion}")
    if not os.path.isfile(a.letra):
        fallar(f"no existe la letra: {a.letra}")
    if not os.path.isfile(GSAP):
        fallar(f"falta {GSAP} (GSAP local de la plantilla)")

    salida = os.path.abspath(a.salida)
    desde = a.desde or 0.0
    total = duracion(a.cancion)
    hasta = min(a.hasta, total) if a.hasta is not None else None
    if hasta is not None and hasta <= desde:
        fallar("--hasta debe ser mayor que --desde")
    progreso("inicio", cancion=os.path.abspath(a.cancion), duracion_original=round(total, 2))

    audio_nombre = "cancion.wav"
    destino = os.path.join(salida, "assets", "audio", audio_nombre)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    progreso("audio", pct=0)
    preparar_audio(a.cancion, destino, desde, hasta)
    DUR = round(duracion(destino), 2)
    progreso("audio", pct=100, duracion=DUR)

    lista = bloques(leer_letra(a.letra), desde, DUR)
    if not lista:
        progreso("aviso", mensaje="no quedó ninguna línea de letra dentro del tramo elegido")
    escena = None
    if a.escena:
        import escena as ES
        from pathlib import Path
        escena = ES.copiar_fondos(json.loads(Path(a.escena).read_text(encoding="utf-8")), Path(salida))
    n, resaltadas = generar_proyecto(salida, a.titulo, lista, audio_nombre, escena)
    progreso("proyecto", pct=100, carpeta=salida, lineas=n, resaltadas=resaltadas)

    if a.render:
        video = renderizar(salida)
        progreso("listo", video=video, duracion=round(duracion(video), 2))
    else:
        progreso("listo", proyecto=salida,
                 siguiente=f"cd {salida} && npx --yes {HYPERFRAMES} preview")


if __name__ == "__main__":
    main()
