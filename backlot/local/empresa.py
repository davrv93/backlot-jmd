"""«Tu empresa»: los datos del negocio de cada persona → un anuncio hecho con ellos.

La persona llena un formulario (nombre, rubro, qué vende, oferta, hasta 3 beneficios, público, contacto, logo,
2 colores, tono y llamada a la acción). De aquí sale:

- el guion: cada línea nombra a la empresa, lo que vende, la oferta y los beneficios que la persona escribió.
  Nada más. No se inventan precios, premios, opiniones ni beneficios: lo que falta no aparece (sin huecos ni
  plantillas por llenar);
- la paleta, a partir de los 2 colores (contraste revisado: texto ≥ 4,5:1, titulares y acentos ≥ 3:1);
- el logo en la apertura y en el cierre, sobre una placa que contrasta con él y sin deformarlo;
- el cierre con el contacto, la llamada a la acción y un QR (WhatsApp o web) hecho en esta máquina;
- la caja 3D del producto con los colores y el logo de la marca.

«Otra versión» cambia idea, estructura, música, cámara y acento de la paleta, y cada versión sale igual cada vez a
partir de su semilla (`variacion(emp, semilla, idea)`). Todo es local: sin IA.
"""

from __future__ import annotations

import colorsys
import copy
import hashlib
import io
import json
import os
import re
from pathlib import Path

from backlot.local import reglas
from backlot.local.catalogo import POR_ID

LOGOS = Path(os.environ.get("BACKLOT_LOGOS_DIR") or (Path(__file__).resolve().parents[2] / ".backlot-local" / "logos"))
_ID = re.compile(r"[0-9a-f]{16}")


def _logos() -> Path:
    """Logos folder: the person's own in the student version (espacio.py), the shared one otherwise."""
    from backlot.local import espacio
    c = espacio.carpeta()
    return c / "logos" if c else LOGOS
TONOS = ("cercano", "serio", "premium", "divertido")
LARGOS = {"nombre": 40, "rubro": 40, "producto": 60, "oferta": 70, "publico": 60, "direccion": 80, "cta": 40, "beneficio": 60}
RENDER_LOGO = "assets/marca"  # dentro del workspace de HyperFrames

# Ideas del catálogo que un anuncio de empresa puede usar. Las que afirman algo que la persona no dijo («¡Abrimos!»,
# «llega pronto», un testimonio, un antes y después) solo entran si ella las eligió.
IDEAS_ELEGIDAS = ("pro-oferta", "pro-curso", "pro-evento", "pro-inauguracion", "pro-cuenta-regresiva", "pro-menu",
                  "pro-testimonio", "pro-antes-despues", "pro-editorial")
ESTRUCTURAS = ("clasica", "directa", "historia", "producto3d")
CAMARAS_3D = ("giro", "acerca", "picado", "lateral")
FONDOS_2D = {"cercano": ["bokeh", "particulas", "rayos", "ondas"], "serio": ["cuadricula", "particulas", "bokeh", "ondas"],
             "premium": ["bokeh", "particulas", "ondas", "cuadricula"], "divertido": ["confeti", "rayos", "bokeh", "particulas"]}
MUSICA = {"cercano": ["alegre", "pop", "calma"], "serio": ["calma", "epico", "urbano"], "premium": ["epico", "romantico", "calma"],
          "divertido": ["pop", "alegre", "urbano"]}
MODOS = {"cercano": "claro", "serio": "claro", "premium": "oscuro", "divertido": "marca"}
# Rubros de servicio: la caja 3D no les queda; su versión 3D usa un objeto abstracto (el nudo) en sus colores.
_SERVICIO = re.compile(r"cl[ií]nica|dental|odont|consult|abogad|contad|asesor|servicio|taller|mec[aá]nic|salud|m[eé]dic|"
                       r"spa\b|peluquer|barber|est[eé]tica|veterinari|academ|colegio|escuela|gimnasio|limpieza|seguro|inmobiliari|"
                       r"transporte|delivery|fotograf|dise[nñ]o|marketing|software|reparaci", re.I)
_COMIDA = re.compile(r"panader|pasteler|restaur|cevicher|poller|caf[eé]|comida|cocina|men[uú]\b|helad|dulce|reposter|chifa|"
                     r"juguer|bodega|panes?\b|torta|postre|almuerzo|pizz|hamburgues", re.I)

# Frases de enlace (no afirman nada: solo presentan lo que la persona escribió).
GANCHOS = {
    "pro-producto": {"cercano": ["¿Buscas <b>{producto}</b>?", "<b>{Producto}</b> en {nombre}"],
                     "serio": ["<b>{Producto}</b>", "{nombre}: <b>{producto}</b>"],
                     "premium": ["Descubre <b>{producto}</b>", "<b>{Producto}</b>, por {nombre}"],
                     "divertido": ["¡Mira esto! <b>{Producto}</b>", "¿Ya probaste <b>{producto}</b>?"]},
    "pro-servicio": {"cercano": ["¿Necesitas <b>{producto}</b>?", "<b>{Producto}</b> con {nombre}"],
                     "serio": ["<b>{Producto}</b>", "{nombre}: <b>{producto}</b>"],
                     "premium": ["Descubre <b>{producto}</b>", "<b>{Producto}</b>, con {nombre}"],
                     "divertido": ["¿Necesitas <b>{producto}</b>?", "¡Hola! Somos <b>{nombre}</b>"]},
    "pro-oferta": {"*": ["<b>{oferta}</b>", "Oferta en <b>{nombre}</b>"]},
    "pro-curso": {"*": ["Aprende <b>{producto}</b>", "<b>{Producto}</b> con {nombre}"]},
    "pro-evento": {"*": ["Te invitamos a <b>{producto}</b>", "<b>{Producto}</b>"]},
    "pro-inauguracion": {"*": ["¡Abrimos <b>{nombre}</b>!", "Ya abrimos: <b>{nombre}</b>"]},
    "pro-cuenta-regresiva": {"*": ["<b>{Producto}</b> llega pronto", "Falta poco: <b>{producto}</b>"]},
    "pro-menu": {"*": ["Hoy en <b>{nombre}</b>", "<b>{Producto}</b>"]},
    "pro-testimonio": {"*": ["<b>{Producto}</b> en {nombre}", "¿Buscas <b>{producto}</b>?"]},
    "pro-antes-despues": {"*": ["<b>{Producto}</b>: antes y después", "Así trabaja <b>{nombre}</b>"]},
}
CTA_DEFECTO = {"whatsapp": "Escríbenos por WhatsApp", "web": "Visita nuestra web", "direccion": "Visítanos", "": "Te esperamos"}
# Palabras que nunca salen en un anuncio (se quitan de lo que llega).
_PROHIBIDAS = [(re.compile(r"\bprincipiantes?\b", re.I), "quienes empiezan"), (re.compile(r",?\s*\bya\s+pe\b[.!]*", re.I), "")]


# ── Limpieza y validación ────────────────────────────────────────────────────
def _texto(v, largo: int) -> tuple[str, list[str]]:
    s = re.sub(r"[<>{}\[\]\\]", "", str(v or ""))
    s = re.sub(r"\s+", " ", s).strip()[:largo].strip(" ,;")
    if not s:
        return "", []
    s, avisos = reglas.limpiar(s)  # sin platos de cerdo ni terror
    sin = re.sub(r"\b(de|con) (pollo|res) (?:de|con) (?:cerdo|chancho)\b", r"\1 \2", s, flags=re.I)
    sin = re.sub(r"\s*\b(?:de\s+|con\s+)?(?:cerdo|chancho|porcin[oa]s?|lech[oó]n|tocino)\b", " ", sin, flags=re.I)
    sin = re.sub(r"\s{2,}", " ", sin).strip(" ,;")
    if sin != s:
        avisos.append("Sin cerdo: se quitó del texto.")
        s = sin
    for patron, cambio in _PROHIBIDAS:
        nuevo = re.sub(r"\s{2,}", " ", patron.sub(cambio, s)).strip(" ,;")
        if nuevo != s:
            avisos.append("Se cambió una expresión que no usamos en los anuncios.")
            s = nuevo
    return s, avisos


def whatsapp(v) -> str:
    """Solo dígitos con código de país. 9 dígitos que empiezan con 9 = celular de Perú (+51)."""
    d = re.sub(r"\D", "", str(v or ""))
    if len(d) == 9 and d.startswith("9"):
        d = "51" + d
    return d if 10 <= len(d) <= 15 else ""


def whatsapp_visible(d: str) -> str:
    if d.startswith("51") and len(d) == 11:
        return f"+51 {d[2:5]} {d[5:8]} {d[8:]}"
    return "+" + d


def web(v) -> str:
    s = str(v or "").strip()
    if not s:
        return ""
    if not re.match(r"^https?://", s, re.I):
        s = "https://" + s
    s = s.replace(" ", "")
    return s if re.fullmatch(r"https?://[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+(:\d+)?(/[^\s<>\"']*)?", s, re.I) and len(s) <= 120 else ""


def web_visible(url: str) -> str:
    return re.sub(r"^https?://(www\.)?", "", url, flags=re.I).rstrip("/")


def color(v) -> str:
    s = str(v or "").strip().lower()
    if re.fullmatch(r"#[0-9a-f]{3}", s):
        s = "#" + "".join(c * 2 for c in s[1:])
    return s if re.fullmatch(r"#[0-9a-f]{6}", s) else ""


def normalizar(d: dict | None) -> tuple[dict | None, list[str], dict[str, str]]:
    """(datos limpios, avisos, errores por campo). Sin nombre o sin lo que vende no hay anuncio (datos = None)."""
    if not isinstance(d, dict):
        return None, [], {"nombre": "Escribe el nombre de tu empresa."}
    avisos: list[str] = []
    emp: dict = {}
    for k in ("nombre", "rubro", "producto", "oferta", "publico", "direccion", "cta"):
        emp[k], av = _texto(d.get(k), LARGOS[k])
        avisos += av
    bens = []
    for b in (d.get("beneficios") or [])[:3] if isinstance(d.get("beneficios"), list) else []:
        t, av = _texto(b, LARGOS["beneficio"])
        avisos += av
        if t and t.lower() not in {x.lower() for x in bens}:
            bens.append(t[:1].upper() + t[1:])
    emp["beneficios"] = bens
    errores: dict[str, str] = {}
    if not emp["nombre"]:
        errores["nombre"] = "Escribe el nombre de tu empresa."
    if not emp["producto"]:
        errores["producto"] = "Cuéntanos qué vendes."
    emp["whatsapp"] = whatsapp(d.get("whatsapp"))
    if str(d.get("whatsapp") or "").strip() and not emp["whatsapp"]:
        errores["whatsapp"] = "Revisa el número: 9 dígitos (celular de Perú) o con el código de país."
    emp["web"] = web(d.get("web"))
    if str(d.get("web") or "").strip() and not emp["web"]:
        errores["web"] = "Revisa la dirección web: por ejemplo, mipanaderia.pe"
    emp["color1"], emp["color2"] = color(d.get("color1")), color(d.get("color2"))
    emp["tono"] = d.get("tono") if d.get("tono") in TONOS else "cercano"
    logo = str(d.get("logo") or "")
    emp["logo"] = logo if _ID.fullmatch(logo) and leer_logo(logo) else ""
    texto_todo = " ".join(str(emp[k]) for k in ("oferta", "cta", "producto"))
    avisos += reglas.aviso_sabado(texto_todo)
    if errores.get("nombre") or errores.get("producto"):
        return None, list(dict.fromkeys(avisos)), errores
    return emp, list(dict.fromkeys(avisos)), errores


# ── Color ────────────────────────────────────────────────────────────────────
def _rgb(h: str) -> tuple[float, float, float]:
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))  # type: ignore[return-value]


def _hex(c) -> str:
    return "#" + "".join(f"{max(0, min(255, round(x * 255))):02x}" for x in c)


def luminancia(h: str) -> float:
    def lin(x: float) -> float:
        return x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(x) for x in _rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a: str, b: str) -> float:
    la, lb = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def mezcla(a: str, b: str, k: float) -> str:
    return _hex(tuple(x + (y - x) * k for x, y in zip(_rgb(a), _rgb(b))))


def _hasta(c: str, fondos: list[str], minimo: float) -> str:
    """El color más parecido a c que contrasta al menos `minimo` con todos los fondos: se oscurece o se aclara, lo que
    pida menos cambio. Si ninguno llega, el extremo que más contrasta."""
    if all(contraste(c, f) >= minimo for f in fondos):
        return c
    for i in range(1, 41):
        for meta in ("#000000", "#ffffff"):
            x = mezcla(c, meta, i / 40)
            if all(contraste(x, f) >= minimo for f in fondos):
                return x
    return max(("#000000", "#ffffff"), key=lambda m: min(contraste(m, f) for f in fondos))


def _sat(h: str) -> float:
    return colorsys.rgb_to_hls(*_rgb(h))[2]


def paleta(c1: str, c2: str, modo: str = "claro") -> dict[str, str]:
    """Paleta completa del estudio (fondo, fondo2, tinta, suave, acento, acento2, claro) con los 2 colores de la marca.
    modo: «claro» (fondo con un toque del color), «oscuro» (fondo profundo) o «marca» (el fondo es el color 1)."""
    c1 = color(c1) or "#2f6fd6"
    c2 = color(c2) or (mezcla(c1, "#000000", 0.45) if luminancia(c1) > 0.3 else mezcla(c1, "#ffffff", 0.55))
    if modo == "oscuro":
        fondo, fondo2 = mezcla(c1, "#0b0b0f", 0.88), mezcla(c1, "#0b0b0f", 0.74)
        tinta = _hasta(mezcla(c1, "#ffffff", 0.94), [fondo, fondo2], 7)
        suave = _hasta(mezcla(c1, "#ffffff", 0.72), [fondo, fondo2], 4.5)
        a1, a2 = (c2, c1) if luminancia(c2) > luminancia(c1) else (c1, c2)
        acento, acento2 = _hasta(a1, [fondo, fondo2], 3.2), _hasta(a2, [fondo, fondo2], 3.0)
    elif modo == "marca":
        # El fondo es el color 1. El texto va en blanco o casi negro (el que más contrasta) y, si hace falta, el fondo se
        # oscurece o se aclara un poco hasta que el texto llegue a 4,5:1.
        tinta = "#ffffff" if contraste("#ffffff", c1) >= contraste("#141414", c1) else "#141414"
        lejos = "#000000" if tinta == "#ffffff" else "#ffffff"
        fondo = c1
        for i in range(0, 41):
            fondo = mezcla(c1, lejos, i / 40)
            if contraste(tinta, fondo) >= 4.6:
                break
        fondo2 = mezcla(fondo, lejos, 0.16)
        if contraste(tinta, fondo2) < 4.5:
            fondo2 = fondo
        suave = _hasta(mezcla(tinta, fondo, 0.18), [fondo, fondo2], 4.5)
        acento = c2 if min(contraste(c2, fondo), contraste(c2, fondo2)) >= 3 else tinta
        acento2 = _hasta(mezcla(c2, tinta, 0.35), [fondo, fondo2], 3.0)
    else:  # claro
        fondo, fondo2 = mezcla(c1, "#ffffff", 0.94), mezcla(c1, "#ffffff", 0.84)
        tinta = _hasta(mezcla(c1, "#101014", 0.86), [fondo, fondo2], 7)
        suave = _hasta(mezcla(c1, "#101014", 0.62), [fondo, fondo2], 4.5)
        acento, acento2 = _hasta(c1, [fondo, fondo2], 3.2), _hasta(c2, [fondo, fondo2], 3.0)
    claro = "#ffffff" if contraste("#ffffff", acento) >= contraste("#111111", acento) else "#111111"
    return {"fondo": fondo, "fondo2": fondo2, "tinta": tinta, "suave": suave, "acento": acento, "acento2": acento2, "claro": claro}


# ── Logo ─────────────────────────────────────────────────────────────────────
def _ruta(lid: str, ext: str) -> Path:
    if not _ID.fullmatch(lid or "") or ext not in ("png", "svg", "json"):
        raise ValueError("logo inválido")
    return _logos() / f"{lid}.{ext}"


def leer_logo(lid: str) -> dict | None:
    try:
        return json.loads(_ruta(lid, "json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def borrar_logo(lid: str) -> bool:
    hubo = False
    for ext in ("png", "svg", "json"):
        try:
            _ruta(lid, ext).unlink()
            hubo = True
        except (OSError, ValueError):
            pass
    return hubo


def _limpiar_svg(texto: str) -> str:
    """Sin scripts, sin manejadores de eventos, sin enlaces externos ni foreignObject."""
    s = re.sub(r"<\?xml[^>]*>|<!DOCTYPE[^>]*>", "", texto, flags=re.I)
    s = re.sub(r"<(script|foreignObject)\b.*?</\1\s*>", "", s, flags=re.I | re.S)
    s = re.sub(r"<(script|foreignObject)\b[^>]*/>", "", s, flags=re.I)
    s = re.sub(r"\son[a-z]+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", "", s, flags=re.I)
    s = re.sub(r"\s(?:xlink:)?href\s*=\s*([\"'])(?!#|data:image/)[^\"']*\1", "", s, flags=re.I)
    s = re.sub(r"url\(\s*['\"]?(?!#)[^)]*\)", "none", s, flags=re.I)
    return s.strip()


def _medida_svg(s: str) -> tuple[float, float]:
    m = re.search(r"viewBox\s*=\s*[\"']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)", s)
    if m:
        return float(m.group(1)), float(m.group(2))
    w = re.search(r"<svg[^>]*\swidth\s*=\s*[\"']([\d.]+)", s)
    h = re.search(r"<svg[^>]*\sheight\s*=\s*[\"']([\d.]+)", s)
    if w and h:
        return float(w.group(1)), float(h.group(1))
    raise ValueError("El SVG no dice su tamaño (falta viewBox).")


def _colores_svg(s: str) -> list[str]:
    cuenta: dict[str, int] = {}
    for c in re.findall(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b", s):
        c = color(c)
        if c:
            cuenta[c] = cuenta.get(c, 0) + 1
    return _elegir_colores([(n, c) for c, n in cuenta.items()])


def _elegir_colores(conteo: list[tuple[int, str]]) -> list[str]:
    """Los 2 colores de marca: los más presentes, premiando la saturación; casi blancos y casi negros solo si no hay otros."""
    def peso(n: int, c: str) -> float:
        lum, sat = colorsys.rgb_to_hls(*_rgb(c))[1], _sat(c)
        if lum > 0.9:
            return n * 0.1                      # casi blanco: solo si no hay nada más
        if sat < 0.15:
            return n * (0.5 if lum < 0.35 else 0.2)  # gris oscuro o negro: el texto de muchos logos
        return n * (0.4 + sat)

    def misma_familia(a: str, b: str) -> bool:
        """Un tinte del mismo color (el borde suavizado de un JPG, por ejemplo) no cuenta como segundo color."""
        ha, la, sa = colorsys.rgb_to_hls(*_rgb(a))
        hb, lb, sb = colorsys.rgb_to_hls(*_rgb(b))
        dh = min(abs(ha - hb), 1 - abs(ha - hb))
        return sa > 0.15 and sb > 0.15 and dh < 0.025
    orden = sorted(conteo, key=lambda x: -peso(*x))
    elegidos: list[str] = []
    for _, c in orden:
        if all(_distancia(c, e) > 0.22 and not misma_familia(c, e) for e in elegidos):
            elegidos.append(c)
        if len(elegidos) == 2:
            break
    return elegidos


def _distancia(a: str, b: str) -> float:
    return sum((x - y) ** 2 for x, y in zip(_rgb(a), _rgb(b))) ** 0.5


def _colores_imagen(im, borde: str | None = None) -> list[str]:
    """Colores dominantes de los píxeles del logo (sin los transparentes ni los del fondo liso que traiga)."""
    from PIL import Image
    chica = im.copy()
    chica.thumbnail((160, 160))
    fondo = tuple(round(x * 255) for x in _rgb(borde)) if borde else None
    datos = [(r, g, b) for r, g, b, a in _pixeles(chica)
             if a > 200 and not (fondo and abs(r - fondo[0]) + abs(g - fondo[1]) + abs(b - fondo[2]) < 40)]
    if not datos:
        return []
    plano = Image.new("RGB", (len(datos), 1))
    plano.putdata(datos)
    q = plano.quantize(colors=10, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    conteo = [(n, _hex(tuple(x / 255 for x in pal[i * 3:i * 3 + 3]))) for n, i in q.getcolors()]
    return _elegir_colores(conteo)


def _pixeles(im) -> list:
    """Los píxeles en una lista (get_flattened_data en Pillow nuevo; getdata en el de antes)."""
    f = getattr(im, "get_flattened_data", None)
    return list(f() if f else im.getdata())


def _borde_uniforme(im) -> str | None:
    """Si el logo viene sobre un fondo liso (un JPG con fondo blanco, por ejemplo), ese color; si no, None."""
    w, h = im.size
    pix = im.load()
    puntos = [(x, y) for x in range(0, w, max(1, w // 40)) for y in (0, h - 1)] + [(x, y) for y in range(0, h, max(1, h // 40)) for x in (0, w - 1)]
    vals = [pix[x, y] for x, y in puntos]
    if any(v[3] < 250 for v in vals):
        return None
    media = tuple(sum(v[i] for v in vals) / len(vals) for i in range(3))
    if max(max(abs(v[i] - media[i]) for i in range(3)) for v in vals) > 18:
        return None
    return _hex(tuple(x / 255 for x in media))


def _recortar(im, borde: str | None):
    """Quita el margen vacío (transparente o del color del borde) y deja un respiro del 4 %."""
    from PIL import Image, ImageChops
    if borde:
        fondo = Image.new("RGB", im.size, tuple(round(x * 255) for x in _rgb(borde)))
        dif = ImageChops.difference(im.convert("RGB"), fondo).convert("L").point(lambda v: 255 if v > 24 else 0)
        caja = dif.getbbox()
    else:
        caja = im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if not caja:
        return im
    x0, y0, x1, y1 = caja
    m = round(max(x1 - x0, y1 - y0) * 0.04)
    return im.crop((max(0, x0 - m), max(0, y0 - m), min(im.width, x1 + m), min(im.height, y1 + m)))


def _placa(im, borde: str | None) -> str:
    """El color de la placa detrás del logo: el de su fondo si lo trae; si es transparente, blanco o casi negro,
    el que más contraste le da a sus píxeles."""
    if borde:
        return borde
    chica = im.copy()
    chica.thumbnail((96, 96))
    lums = [luminancia(_hex((r / 255, g / 255, b / 255))) for r, g, b, a in _pixeles(chica) if a > 160]
    if not lums:
        return "#ffffff"
    return _placa_para(lums)


def _placa_para(lums: list[float]) -> str:
    """Blanco o casi negro: el que deja mejor parada a la parte del logo que menos contrasta (percentil 15), para que
    ni el texto oscuro ni el claro se pierdan."""
    def peor(fondo_l: float) -> float:
        cs = sorted((max(l, fondo_l) + 0.05) / (min(l, fondo_l) + 0.05) for l in lums)
        return cs[len(cs) * 15 // 100]
    # Blanco salvo que la placa oscura sea claramente mejor (logos claros): es lo que se espera de una placa de logo.
    return "#121417" if peor(luminancia("#121417")) > peor(1.0) * 1.3 else "#ffffff"


def guardar_logo(datos: bytes, raster: bytes | None = None) -> dict:
    """PNG, JPG o SVG → .backlot-local/logos/<id>.(png|svg|json). Devuelve la ficha: proporción, colores y placa.
    Un SVG se guarda limpio (sin scripts); si el navegador mandó su versión rasterizada, también se guarda en PNG
    (la usa la caja 3D y de ahí salen los colores)."""
    from PIL import Image, ImageOps
    if len(datos) > 8 * 1024 * 1024:
        raise ValueError("El logo tiene que pesar menos de 8 MB.")
    cabeza = datos[:600].lstrip().lower()
    es_svg = cabeza.startswith(b"<svg") or (cabeza.startswith(b"<?xml") and b"<svg" in datos[:4000].lower())
    if not (datos[:8] == b"\x89PNG\r\n\x1a\n" or datos[:3] == b"\xff\xd8\xff" or es_svg):
        raise ValueError("El logo tiene que ser PNG, JPG o SVG.")
    lid = hashlib.sha1(datos).hexdigest()[:16]
    _logos().mkdir(parents=True, exist_ok=True)
    ficha: dict = {"id": lid, "tipo": "svg" if es_svg else ("png" if datos[:4] == b"\x89PNG" else "jpg")}
    avisos: list[str] = []
    im = None
    if es_svg:
        s = _limpiar_svg(datos.decode("utf-8", "replace"))
        if "<svg" not in s.lower():
            raise ValueError("El SVG no se pudo leer.")
        w, h = _medida_svg(s)
        _ruta(lid, "svg").write_text(s, encoding="utf-8")
        ficha.update(ancho=round(w, 2), alto=round(h, 2))
        if raster and raster[:8] == b"\x89PNG\r\n\x1a\n":
            im = Image.open(io.BytesIO(raster)).convert("RGBA")
    else:
        try:
            im = ImageOps.exif_transpose(Image.open(io.BytesIO(datos))).convert("RGBA")
        except Exception as exc:  # noqa: BLE001 — cualquier archivo roto es el mismo aviso
            raise ValueError("No se pudo abrir la imagen del logo.") from exc
    if im is not None:
        borde = _borde_uniforme(im)
        im = _recortar(im, borde)
        if max(im.size) > 1600:
            im.thumbnail((1600, 1600), Image.LANCZOS)
        im.save(_ruta(lid, "png"), optimize=True)
        if not es_svg:
            ficha.update(ancho=im.width, alto=im.height)
            if max(im.size) < 400:
                avisos.append("El logo es pequeño: en pantalla se muestra a su tamaño para que no se vea borroso. "
                              "Si tienes uno más grande o en SVG, se verá mejor.")
        ficha["colores"] = _colores_imagen(im, borde) or (_colores_svg(_ruta(lid, "svg").read_text()) if es_svg else [])
        ficha["placa"] = _placa(im, borde)
        ficha["fondo_propio"] = bool(borde)
        ficha["png"] = True
    else:
        s = _ruta(lid, "svg").read_text(encoding="utf-8")
        ficha["colores"] = _colores_svg(s)
        ficha["placa"] = _placa_para([luminancia(c) for c in ficha["colores"]] or [0.0])
        ficha["fondo_propio"] = False
        ficha["png"] = False
    ficha["proporcion"] = round(ficha["ancho"] / ficha["alto"], 4)
    ficha["avisos"] = avisos
    _ruta(lid, "json").write_text(json.dumps(ficha), encoding="utf-8")
    return ficha


def url_logo(ficha: dict, vista: bool) -> str:
    """El archivo que se muestra en pantalla: el SVG si lo hay (nítido a cualquier tamaño), si no el PNG."""
    ext = "svg" if ficha.get("tipo") == "svg" else "png"
    from backlot.local.plantilla import PREFIJO
    return f"{PREFIJO}/api/local/empresa/logo/{ficha['id']}.{ext}" if vista else f"{RENDER_LOGO}/logo.{ext}"


def destino_qr(emp: dict) -> tuple[str, str]:
    """(url del QR, a qué lleva). WhatsApp primero: es lo que más usa un negocio local."""
    if emp.get("whatsapp"):
        return f"https://wa.me/{emp['whatsapp']}", "whatsapp"
    if emp.get("web"):
        return emp["web"], "web"
    return "", ""


# ── Variaciones ──────────────────────────────────────────────────────────────
def ideas_posibles(emp: dict, idea_base: str | None) -> list[str]:
    ideas = ["pro-servicio" if es_servicio(emp) else "pro-producto"]
    if emp.get("oferta"):
        ideas.append("pro-oferta")
    if _COMIDA.search(f"{emp.get('rubro')} {emp.get('producto')}") and len(emp.get("beneficios") or []) >= 2:
        ideas.append("pro-menu")
    if idea_base in IDEAS_ELEGIDAS and idea_base not in ideas and idea_base != "pro-editorial":
        ideas.append(idea_base)
    return ideas


def es_servicio(emp: dict) -> bool:
    return bool(_SERVICIO.search(f"{emp.get('rubro')} {emp.get('producto')}")) and not _COMIDA.search(emp.get("rubro") or "")


def variacion(emp: dict, semilla: int = 0, idea_base: str | None = None) -> dict:
    """Qué cambia en la versión `semilla`: idea, estructura, música, cámara, fondos y acento de la paleta.
    La 0 es la de partida (la idea elegida, la estructura clásica y lo que pide el tono). Misma semilla y mismos
    datos → misma versión, siempre."""
    tono = emp.get("tono") or "cercano"
    servicio = es_servicio(emp)
    base = idea_base if idea_base in POR_ID and POR_ID[idea_base]["categoria"] == "promo" else "pro-producto"
    if base in ("pro-producto", "pro-servicio"):  # producto o servicio lo dicen los datos, no la ficha genérica
        base = "pro-servicio" if servicio else "pro-producto"
    if base == "pro-testimonio":
        base = "pro-servicio" if servicio else "pro-producto"  # un testimonio no se inventa (ver avisos)
    tres = "nudo" if servicio else "producto"
    if semilla == 0:
        return {"semilla": 0, "idea": base, "estructura": "producto3d" if base not in ("pro-menu", "pro-antes-despues") else "clasica",
                "mood": MUSICA[tono][0], "camara": "giro", "fondos": FONDOS_2D[tono][:3], "modo": MODOS[tono], "invertir": False,
                "gancho": 0, "tres": tres}
    # Cada dimensión gira con su propio paso, así dos versiones seguidas cambian en todo y ninguna depende del azar.
    s = int(semilla)
    ideas = ideas_posibles(emp, base)
    if base not in ideas:
        ideas.insert(0, base)
    idea = ideas[s % len(ideas)]
    estructuras = [e for e in ESTRUCTURAS if idea not in ("pro-menu", "pro-antes-despues") or e != "producto3d"]
    # La 1 ya no repite la estructura de la 0: se empieza por la siguiente.
    inicio = (estructuras.index("producto3d") + 1) if "producto3d" in estructuras else 0
    fondos = FONDOS_2D[tono][s % 4:] + FONDOS_2D[tono][:s % 4]
    modos = ["claro", "oscuro", "marca"]
    return {"semilla": s, "idea": idea, "estructura": estructuras[(inicio + s - 1) % len(estructuras)],
            "mood": MUSICA[tono][s % 3], "camara": CAMARAS_3D[s % 4], "fondos": fondos[:3],
            "modo": modos[(modos.index(MODOS[tono]) + s) % 3], "invertir": bool(emp.get("color2")) and s % 4 == 2,
            "gancho": s % 2, "tres": tres}


# ── Guion ────────────────────────────────────────────────────────────────────
def _llenar(patron: str, emp: dict) -> str:
    vals = {"nombre": emp["nombre"], "producto": emp["producto"], "Producto": emp["producto"][:1].upper() + emp["producto"][1:],
            "oferta": emp.get("oferta") or emp["producto"]}
    return re.sub(r"\{(nombre|producto|Producto|oferta)\}", lambda m: vals[m.group(1)], patron)


def gancho(emp: dict, idea: str, k: int = 0) -> str:
    tabla = GANCHOS.get(idea) or GANCHOS["pro-producto"]
    opciones = tabla.get(emp.get("tono") or "cercano") or tabla.get("*") or GANCHOS["pro-producto"]["cercano"]
    if idea == "pro-oferta" and not emp.get("oferta"):
        opciones = GANCHOS["pro-producto"]["cercano"]
    return _llenar(opciones[k % len(opciones)], emp)


def cta(emp: dict) -> str:
    if emp.get("cta"):
        return emp["cta"]
    canal = "whatsapp" if emp.get("whatsapp") else "web" if emp.get("web") else "direccion" if emp.get("direccion") else ""
    return CTA_DEFECTO[canal]


def _plano(s: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", s)).strip()


def _lee(s: str) -> float:
    return 1.4 + len(_plano(s)) / 15.0


def _oferta_marcada(oferta: str) -> tuple[str, str]:
    """(etiqueta, texto con el precio o el porcentaje resaltado). Solo se resalta lo que ya está escrito."""
    promo = re.search(r"%|\b\d+\s*x\s*\d+\b|descuento|oferta|promo|gratis|rebaja|regalo|dscto", oferta, re.I)
    etiqueta = "OFERTA" if promo or not re.search(r"\d", oferta) else "PRECIO"
    m = re.search(r"(?:S/\.?|US\$|\$|€)\s?\d+(?:[.,]\d{1,2})?|\d+\s?%|\b\d+\s*x\s*\d+\b|\bgratis\b", oferta, re.I)
    if m:
        texto = oferta[:m.start()] + "<b>" + m.group(0) + "</b>" + oferta[m.end():]
    else:
        texto = "<b>" + oferta + "</b>"
    return etiqueta, texto


def escenas(c, emp: dict, v: dict) -> list[dict]:
    """Escenas del anuncio. `c` es un guion.Contexto (para ids, semillas y fondos de cada escena)."""
    ficha = leer_logo(emp["logo"]) if emp.get("logo") else None
    idea, est, tres = v["idea"], v["estructura"], v["tres"]
    titulo = gancho(emp, idea, v.get("gancho", 0))
    usa3d = est == "producto3d"
    datos3d = {"marca": emp["nombre"][:24], "camara3d": v["camara"],
               "aspecto": {"color": "#ffffff" if tres == "producto" else None, "color2": None}}
    if ficha and ficha.get("png"):
        datos3d["logo3d"] = f"{RENDER_LOGO}/logo.png"
    datos3d["aspecto"] = {k: x for k, x in datos3d["aspecto"].items() if x}
    kicker = emp["rubro"].upper()
    lista: list[dict] = []

    def esc(tipo, textos, voz="", minimo=3.0, rol="cuerpo", con3d=False, fija=False, **kw):
        e = c.escena(tipo, textos, rol=rol, voz=voz, minimo=minimo, fija=fija, tres=tres if con3d else None,
                     datos=copy.deepcopy(datos3d) if con3d else {}, abajo=con3d, **kw)
        lista.append(e)
        return e

    voz_marca = emp["nombre"] + (f", {emp['rubro'].lower()}" if emp["rubro"] else "") + "."
    apertura = {k: x for k, x in (("nombre", emp["nombre"]), ("rubro", emp["rubro"])) if x}
    bens = list(emp["beneficios"])
    publico = f"Para <b>{emp['publico']}</b>" if emp.get("publico") else ""

    def beneficios_sueltos(con3d=False):
        for i, b in enumerate(bens):
            if con3d:
                esc("rasgo", {"titulo": b, "texto": ""}, voz=b, minimo=max(2.6, _lee(b) * 0.85), con3d=True)
            else:
                esc("beneficio", {"texto": b, "num": f"{i + 1} / {len(bens)}" if len(bens) > 1 else ""}, voz=b, minimo=max(2.6, _lee(b) * 0.85))

    def oferta(con3d=False):
        if emp.get("oferta"):
            etq, txt = _oferta_marcada(emp["oferta"])
            esc("oferta", {"etiqueta": etq, "texto": txt}, voz=emp["oferta"], minimo=max(3.2, _lee(txt)), con3d=con3d)

    def lista_beneficios():
        if len(bens) >= 2:
            esc("lista", {"titulo": emp["nombre"], "items": bens}, voz=". ".join(bens), minimo=max(3.6, sum(_lee(b) * 0.55 for b in bens)))
        else:
            beneficios_sueltos()

    # Apertura: siempre con el logo (o el nombre, si no hay logo).
    if est == "directa":
        # Si el gancho ya dice el nombre («Hoy en Panadería La Espiga»), debajo del logo no se repite.
        ap = {k: x for k, x in apertura.items() if not (k == "nombre" and ficha and emp["nombre"].lower() in _plano(titulo).lower())}
        esc("marca", {**ap, "titulo": titulo}, voz=f"{voz_marca} {_plano(titulo)}", minimo=3.8, rol="portada")
    else:
        esc("marca", apertura, voz=voz_marca, minimo=2.8, rol="portada")
    producto_titulo = f"<b>{emp['producto'][:1].upper() + emp['producto'][1:]}</b>"
    portada_txt = producto_titulo if idea == "pro-oferta" and emp.get("oferta") else titulo

    def portada():
        esc("portada", {**({"kicker": kicker} if kicker else {}), "titulo": portada_txt, "chips": []}, voz=_plano(portada_txt), minimo=3.2 if usa3d else 3.0,
            con3d=usa3d)
        if idea == "pro-cuenta-regresiva":
            esc("cuenta", {"etiqueta": "FALTAN", "segundos": 5}, p5="reloj", minimo=6.2, fija=True)

    def para_quien():
        if publico:
            esc("frase", {"texto": publico}, voz=_plano(publico), minimo=2.6)

    def contenido():
        if idea == "pro-menu" and bens:
            esc("lista", {"titulo": emp["producto"][:1].upper() + emp["producto"][1:], "items": bens}, voz=". ".join(bens),
                minimo=max(3.6, sum(_lee(b) * 0.55 for b in bens)))
        elif est in ("directa", "historia"):
            lista_beneficios()
        else:
            beneficios_sueltos(con3d=usa3d)

    oferta_primero = idea == "pro-oferta" and emp.get("oferta")
    if oferta_primero:
        oferta(con3d=False)
    if est == "directa":
        if not oferta_primero:
            oferta()
        contenido()
        para_quien()
    elif est == "historia":
        para_quien()
        portada()
        contenido()
        if not oferta_primero:
            oferta()
    else:  # clásica y producto en 3D
        portada()
        contenido()
        if not oferta_primero:
            oferta(con3d=usa3d)
        para_quien()

    # Cierre: logo, llamada a la acción, contacto y QR.
    url_qr, canal = destino_qr(emp)
    llamada = cta(emp)
    filas = []
    if emp.get("whatsapp"):
        filas.append(f"WhatsApp {whatsapp_visible(emp['whatsapp'])}")
    if emp.get("web"):
        filas.append(web_visible(emp["web"]))
    if emp.get("direccion"):
        filas.append(emp["direccion"])
    textos = {"titulo": llamada, "nombre": emp["nombre"],
              "whatsapp": whatsapp_visible(emp["whatsapp"]) if emp.get("whatsapp") else "",
              "web": web_visible(emp["web"]) if emp.get("web") else "", "direccion": emp.get("direccion") or "",
              "qr_texto": {"whatsapp": "Escanea y escríbenos", "web": "Escanea y visítanos"}.get(canal, "")}
    textos = {k: x for k, x in textos.items() if x}
    voz_fin = f"{llamada}." + "".join(f" {x}." for x in filas)
    e = esc("contacto", textos, voz=voz_fin, minimo=6.0 if url_qr else 4.4, rol="cierre", fija=True)
    e["datos"]["qr"] = {"url": url_qr, "canal": canal} if url_qr else None
    if not url_qr:
        e["datos"].pop("qr")
    return lista


def publico_de(emp: dict) -> dict:
    """Lo que el plan guarda de la empresa (y lo que la plantilla necesita para el logo y el QR)."""
    out = {k: emp[k] for k in ("nombre", "rubro", "producto", "oferta", "beneficios", "publico", "whatsapp", "web", "direccion",
                               "color1", "color2", "tono", "cta", "logo")}
    ficha = leer_logo(emp["logo"]) if emp.get("logo") else None
    out["logo_ficha"] = {k: ficha[k] for k in ("id", "tipo", "proporcion", "placa", "png", "fondo_propio", "ancho", "alto")} if ficha else None
    out["qr"] = destino_qr(emp)[0]
    return out


def plan(texto: str, idea_id: str | None, datos: dict, semilla: int = 0, formato: str | None = None) -> dict:
    """El plan del anuncio con los datos de la empresa (versión `semilla`)."""
    from backlot.local import guion
    emp, avisos, errores = normalizar(datos)
    if emp is None:
        raise ValueError(next(iter(errores.values()), "Faltan datos de la empresa."))
    v = variacion(emp, semilla, idea_id)
    if v["idea"] == "pro-editorial" or idea_id == "pro-editorial":
        return plan_editorial(texto, emp, avisos)
    idea = POR_ID[v["idea"]]
    texto = texto or f"anuncio de {emp['producto']} de {emp['nombre']}"
    p = reglas.extraer(texto, idea)
    p["semilla"] = (int(hashlib.sha1(json.dumps(emp, sort_keys=True).encode()).hexdigest()[:8], 16) + int(semilla) * 7919) % 2_147_483_647
    p["mood"] = v["mood"]
    p["formato"] = formato if formato in guion.FORMATOS else "vertical"
    base = guion.planear(v["idea"], p, texto, 0)
    c = guion.Contexto(idea, p, 0, texto)
    fondos = v["fondos"]
    # El cierre lleva un fondo tranquilo: ahí se leen el contacto y el QR.
    calmo = next((f for f in fondos if f in ("bokeh", "particulas", "ondas", "cuadricula")), "particulas")
    c.vis = {"portada": fondos[0], "cuerpo": fondos[1], "cierre": calmo}
    lista = escenas(c, emp, v)
    c1, c2 = (emp["color2"], emp["color1"]) if v["invertir"] and emp["color2"] else (emp["color1"], emp["color2"])
    if not c1:
        ficha = leer_logo(emp["logo"]) if emp.get("logo") else None
        cols = (ficha or {}).get("colores") or []
        c1, c2 = (cols + ["", ""])[:2]
    pal = paleta(c1, c2, v["modo"])
    if idea_id == "pro-testimonio":
        avisos.append("Un testimonio necesita la frase real de un cliente: no la inventamos. Si tienes una, agrégala en «Editar guion».")
    avisos += (leer_logo(emp["logo"]) or {}).get("avisos", []) if emp.get("logo") else []
    nombres = {"clasica": "Clásica", "directa": "Directa", "historia": "Historia", "producto3d": "En 3D"}
    base.update(
        escenas=lista, paleta_nombre="marca", paleta=pal, mood=v["mood"], bpm=guion.BPM.get(v["mood"], 96),
        titulo=f"{emp['nombre']}: {_plano(lista[1]['textos'].get('titulo') or lista[1]['textos'].get('texto') or emp['producto'])}"[:120]
        if len(lista) > 1 else emp["nombre"],
        titulo_corto=emp["nombre"][:18], tema=emp["producto"], marca="", calidad="alta",
        empresa=publico_de(emp), avisos=list(dict.fromkeys(avisos)), dominio=None, dominio_nombre="",
        # Duración: la de la idea, pero sin estirar de más un anuncio de pocas escenas (cada una quedaría quieta 6 s).
        meta=float(max(15, min(32, idea["duracion"], sum(e["min"] for e in lista) * 1.2))),
        variante=0, etiqueta=f"{nombres[v['estructura']]} · versión {v['semilla'] + 1}" if v["semilla"] else nombres[v["estructura"]],
        version_empresa={**v, "idea_nombre": idea["nombre"], "modo_nombre": {"claro": "fondo claro", "oscuro": "fondo oscuro", "marca": "fondo de marca"}[v["modo"]]},
        caracteristicas=[], sin_modelo=False, modelo3d=None,
    )
    if formato not in guion.FORMATOS:
        base["formato"], (base["ancho"], base["alto"]) = "vertical", guion.FORMATOS["vertical"]
    return guion.cronometrar(base)


# ── Anuncio editorial con los datos de la empresa ────────────────────────────
def plan_editorial(texto: str, emp: dict, avisos: list[str]) -> dict:
    """El anuncio editorial (planos 3D por capas) con las palabras, el QR y los colores de la empresa.
    Las cuatro palabras grandes salen de lo que la persona escribió (beneficios y producto), nunca de la plantilla."""
    from backlot.local import editorial
    from backlot.local.catalogo import POR_ID as ideas
    p = editorial.planear(ideas["pro-editorial"], {}, texto)
    nb = editorial.NBSP
    palabras = [b.split()[0].rstrip(",.:;").upper() + "." for b in emp["beneficios"]] or []
    palabras += [w.upper().rstrip(",.") + "." for w in emp["producto"].split()[:2]]
    palabras = (palabras + [emp["nombre"].split()[0].upper() + "."] * 4)[:4]
    frases = list(emp["beneficios"]) + [emp["producto"]] + ([emp["publico"]] if emp.get("publico") else [])
    frases = [_corto(f.upper(), 34) for f in frases] + [emp["nombre"].upper()] * 3
    t = {e["id"]: e["textos"] for e in p["escenas"]}
    nombre = emp["nombre"].upper()
    t["cromo"].update(kicker=f"{nombre} {nb} / {nb} {(emp['rubro'] or 'NUEVO').upper()}", titulo=palabras[0])
    t["luna"].update(kicker=frases[0], titulo=palabras[1], num=f"02 / 04 {nb} · {nb} {_corto(nombre, 22)}")
    t["luz"].update(titulo=palabras[2], texto=frases[1], num=f"03 / 04 {nb} · {nb} {_corto(emp['producto'].upper(), 22)}")
    t["ondas"].update(kicker=frases[2], titulo=palabras[3], texto=_corto(emp["producto"].upper(), 32), rotulo=_corto(nombre, 24))
    url_qr, canal = destino_qr(emp)
    oferta = emp.get("oferta") or ""
    precio = re.search(r"(?:S/\.?|US\$|\$)\s?\d+(?:[.,]\d{1,2})?", oferta)
    t["cta"].update(kicker=f"{nombre} {nb} / {nb} {(emp['rubro'] or '').upper()}".rstrip(" /" + nb),
                    texto_lineas=[emp["producto"][:1].upper() + emp["producto"][1:]][:1] + ([emp["publico"]] if emp.get("publico") else []),
                    titulo_lineas=[emp["nombre"]], etiqueta="PRECIO" if precio else "", precio=precio.group(0).replace(" ", "") if precio else "",
                    rotulo="ESCANEA" if url_qr else "", accion=cta(emp))
    if url_qr:
        t["cta"]["qr"] = url_qr
    else:
        avisos = avisos + ["Sin WhatsApp ni web, el QR del cierre lleva al enlace de demostración: agrega uno de los dos."]
    pal = paleta(emp["color1"], emp["color2"], "oscuro")
    p.update(titulo=f"{emp['nombre']}: anuncio editorial"[:120], titulo_corto=emp["nombre"][:18], paleta_nombre="marca", paleta=pal,
             empresa=publico_de(emp), avisos=list(dict.fromkeys(avisos + p["avisos"])),
             colores_marca={"grado": _grado(emp["color1"] or pal["acento"]), "cinta": emp["color2"] or emp["color1"] or pal["acento"]})
    return p


def _corto(t: str, n: int) -> str:
    """Corta en la última palabra entera que entra (nunca a mitad de palabra)."""
    t = t.strip()
    if len(t) <= n:
        return t
    t = (t[:n + 1].rsplit(" ", 1)[0] if " " in t[:n + 1] else t[:n]).rstrip(" ,;:")
    return re.sub(r"(?:\s+(?:y|e|o|de|del|con|en|para|por|la|el|los|las|a|al|un|una))+$", "", t, flags=re.I)


def _grado(c: str) -> list[float]:
    """El tinte del motor editorial ([r, g, b, fuerza], 0–1) con el color de la marca."""
    r, g, b = _rgb(color(c) or "#888888")
    return [round(r, 3), round(g, 3), round(b, 3), 0.28]


# ── Para la plantilla ────────────────────────────────────────────────────────
def copiar_a(plan_: dict, workspace: Path) -> None:
    """Logo dentro del workspace (assets/marca), para que el render no dependa de nada de afuera (el QR lo escribe
    plantilla.construir, a la medida del formato)."""
    emp = plan_.get("empresa") or {}
    destino = workspace / RENDER_LOGO
    destino.mkdir(parents=True, exist_ok=True)
    ficha = emp.get("logo_ficha")
    if ficha:
        for ext in ("svg", "png"):
            try:
                origen = _ruta(ficha["id"], ext)
            except ValueError:
                continue
            if origen.is_file():
                (destino / f"logo.{ext}").write_bytes(origen.read_bytes())
