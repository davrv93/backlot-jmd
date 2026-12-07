"""Anuncio editorial de producto (familia «editorial»): el anuncio del perfume 9PM de AFNAN.

Es el video `anuncio-9pm-realista-qr-ruleta.mp4` hecho en HyperFrames: cinco planos en 1080 × 1350 (cromo,
luna, luz, ondas y cierre con QR). Cada plano es una escena three.js por capas: el fondo sin el frasco, desplazado
en profundidad; el frasco recortado en su propio plano; cintas cromadas 3D, humo, nubes, agua, polvo y destellos.
Lo mueve `assets/motor.js` con el tiempo de la línea de tiempo, sin IA.

La plantilla vive en tools/video/templates/editorial-producto. Las composiciones llevan marcas {{clave}} que se
llenan con los textos del plan; con los textos de fábrica salen idénticas, byte a byte, a las del proyecto original
(lo comprueba tests/backlot/test_editorial.py). El render usa la misma versión y la misma calidad de HyperFrames que
el original, así que el MP4 sale igual cuadro a cuadro.

Lo que se edita en Backlot: las palabras, los rótulos, el precio, el enlace del QR, si va la música y las fotos de
los tres planos con foto (cromo, luna y luz). Una foto nueva se separa en capas sin OpenCV (capas_js/capas.mjs):
el recorte lo hace `hyperframes remove-background` (Node, modelo local) y el relleno del fondo es Telea escrito en
JavaScript. El motor corre sus posiciones (base, tapa, profundidad del piso) lo que se movió el producto respecto
de la foto original, así que la foto nueva tiene que parecerse en composición: el producto de pie, en el mismo
lugar aproximado, con el mismo tipo de escena.
"""

from __future__ import annotations

import base64
import copy
import hashlib
import html
import io
import json
import os
import re
import shlex
import shutil
import subprocess
from pathlib import Path

PLANTILLA = Path(__file__).resolve().parents[2] / "tools" / "video" / "templates" / "editorial-producto"
# Misma versión y misma calidad que el render original (21-11-2026): `npx hyperframes render -q delivery`.
# BACKLOT_HF_EDITORIAL (a whole command line) replaces npx in the desktop package, where HyperFrames is already
# installed next to its own Node: no download at render time, and no npx.cmd for subprocess to trip on (Windows).
HF = shlex.split(os.environ.get("BACKLOT_HF_EDITORIAL", "")) or ["npx", "--yes", "--prefer-offline", "hyperframes@0.9.75"]
RENDER = ["render", "-q", "delivery", "--skill", "hyperframes"]
ANCHO, ALTO, FPS, DURACION, BPM = 1080, 1350, 30, 26.0, 117
QR_ARCHIVO = "assets/qr-ruleta.png"
CAPAS_JS = Path(__file__).resolve().parent / "capas_js"
FOTOS = Path.home() / ".cache" / "backlot-local" / "editorial"
ESCENAS_FOTO = ("cromo", "luna", "luz")  # ondas usa el frasco del plano cromo
_ID_FOTO = re.compile(r"[0-9a-f]{16}")
KIT = PLANTILLA / "kit"
QR_DEMO = "https://jmd-learn.online/cursos/videos-con-ia-para-tu-negocio/"
# Donde apoya y cuánto mide el frasco original en cada foto (capas_js sobre las fotos de fábrica). Un producto del
# kit se apoya en la misma base y se escala a ese alto (o al ancho tope, si es ancho como un televisor).
REF = {"cromo": {"base": (520, 1387), "alto": 821, "ancho": 620, "w": 1024, "h": 1536},
       "luna": {"base": (638, 1261), "alto": 955, "ancho": 700, "w": 1086, "h": 1448},
       "luz": {"base": (371, 1225), "alto": 847, "ancho": 640, "w": 1104, "h": 1424}}
ALTO_RELATIVO = {"perfume": 0.92, "celular": 0.95, "tv": 0.8, "laptop": 0.62, "monitor": 0.8, "barra": 0.6}
# Cortes de cada plano, como fracción de la foto (los mismos que llevó la foto original): a la derecha del frasco
# en el cromo hay una cinta; en la luna y en la luz, el reflejo en el agua y en la mesa queda fuera del producto.
CORTES = {"cromo": ["--xmax", f"{699 / 1024:.6f}"],
          "luna": ["--linea", f"{300 / 1086:.6f},{1262 / 1448:.6f},{900 / 1086:.6f},{1262 / 1448:.6f}"],
          "luz": ["--linea", f"{300 / 1104:.6f},{1226 / 1424:.6f},{700 / 1104:.6f},{1158 / 1424:.6f}"]}
NBSP = " "

# Los cinco planos con sus tiempos (cortes en inicio de compás a 117 BPM) y sus textos de fábrica.
PLANOS: list[dict] = [
    {"id": "cromo", "tipo": "plano", "inicio": 0.0, "dur": 4.5,
     "textos": {"kicker": f"AFNAN · 9PM {NBSP} / {NBSP} THE EDIT", "titulo": "ELEGANCIA.", "num": "01 / 04"}},
    {"id": "luna", "tipo": "plano", "inicio": 4.5, "dur": 4.1,
     "textos": {"kicker": "EL AIRE DE LA NOCHE", "titulo": "FRESCURA.", "num": f"02 / 04 {NBSP} · {NBSP} 9PM"}},
    {"id": "luz", "tipo": "plano", "inicio": 8.6, "dur": 4.1,
     "textos": {"titulo": "INIGUALABLE.", "texto": "EL DETALLE HACE LA DIFERENCIA", "num": f"03 / 04 {NBSP} · {NBSP} AFNAN"}},
    {"id": "ondas", "tipo": "plano", "inicio": 12.7, "dur": 4.1,
     "textos": {"kicker": "LA NOCHE TIENE FIRMA", "titulo": "ESTATUS.", "texto": "UNA PRESENCIA QUE PERMANECE",
                "rotulo": "AFNAN · EAU DE PARFUM"}},
    {"id": "cta", "tipo": "cierre", "inicio": 16.8, "dur": 9.2,
     "textos": {"kicker": f"JMD LEARNING {NBSP} / {NBSP} NUEVO TALLER",
                "texto_lineas": ["Aprende a hacer estos videos", "en nuestro nuevo taller de"],
                "titulo_lineas": ["Videos con IA", "para tu negocio."],
                "etiqueta": "INSCRIPCIÓN", "precio": "S/25", "qr": "https://jmd-learn.online/sorteo-videos/",
                "rotulo": "ESCANEA Y GIRA", "accion": "Gira la ruleta para obtener un descuento."}},
]
DESCRIPCION = {
    "cromo": "frasco en entorno cromado, cinta cromada 3D en látigo y destello",
    "luna": "luna con nubes que fluyen, agua con ondas y una gota, niebla",
    "luz": "luz de ventana que avanza, cáusticas y polvo en el aire",
    "ondas": "el frasco sube y flota entre cintas cromadas 3D, con su reflejo",
    "cta": "cierre con el taller, el precio y el QR de la ruleta",
}


def _texto(v: str) -> str:
    """Texto plano → HTML de la plantilla: escapado y con los espacios duros como &nbsp; (como el original)."""
    return html.escape(str(v), quote=False).replace(NBSP, "&nbsp;")


def _letras(palabra: str) -> str:
    """La ráfaga letra por letra: cada carácter en su <span class="ch"> (los espacios, duros para que se vean)."""
    return "".join(f'<span class="ch">{"&nbsp;" if c in " " + NBSP else html.escape(c, quote=False)}</span>' for c in str(palabra))


def _lineas(v) -> str:
    return "<br>".join(_texto(x) for x in (v if isinstance(v, list) else [v]))


def _alt_qr(url: str) -> str:
    return html.escape("QR a " + re.sub(r"^https?://", "", str(url)), quote=True)


def _valores(e: dict) -> dict[str, str]:
    t = e["textos"]
    out = {}
    for k, v in t.items():
        if k == "titulo":
            out[k] = _letras(v)
        elif k.endswith("_lineas"):
            out[k] = _lineas(v)
        elif k == "qr":
            out["qr_alt"] = _alt_qr(v)
        else:
            out[k] = _texto(v)
    return out


def composicion(e: dict, css: str = "") -> str:
    """compositions/<id>.html con los textos del plano (y, si hace falta, CSS extra para que se lean)."""
    s = (PLANTILLA / "compositions" / f"{e['id']}.html").read_text(encoding="utf-8")
    if css:
        s = s.replace("</style>", css + "</style>", 1)
    for k, v in _valores(e).items():
        s = s.replace("{{" + k + "}}", v)
    if "{{" in s:
        raise ValueError(f"plantilla editorial: quedó una marca sin llenar en {e['id']}: " + re.findall(r"\{\{[^}]*\}\}", s)[0])
    return s


def qr_png(url: str) -> bytes:
    """El QR del cierre: mismos parámetros que el original (corrección M, módulo de 24 px, borde 4, tinta #121317)."""
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M
    q = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=24, border=4)
    q.add_data(str(url))
    q.make(fit=True)
    im = q.make_image(fill_color=(18, 19, 23), back_color=(255, 255, 255)).convert("RGB")
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def _url_valida(url: str) -> bool:
    return bool(re.fullmatch(r"https?://[^\s<>\"']{3,300}", str(url or "")))


def planear(idea: dict, p: dict, texto: str = "") -> dict:
    """El plan del anuncio. Del pedido solo se toman el enlace del QR y el precio, si los trae."""
    escenas = copy.deepcopy(PLANOS)
    cierre = escenas[-1]["textos"]
    if _url_valida(p.get("url")):
        cierre["qr"] = p["url"]
    if p.get("precio"):
        m = re.search(r"\d+(?:[.,]\d+)?", str(p["precio"]))
        if m:
            cierre["precio"] = "S/" + m.group(0)
    for e in escenas:
        e.update(voz="", p5=None, tres=None, datos={"editorial": DESCRIPCION[e["id"]]}, semilla=0)
    from backlot.local.catalogo import PALETAS
    return {
        "version": 1, "pedido": texto, "idea": idea["id"], "idea_nombre": idea["nombre"], "familia": "editorial",
        "categoria": idea["categoria"], "titulo": "Anuncio editorial 9PM AFNAN", "titulo_corto": "9PM · AFNAN", "tema": "9PM AFNAN",
        "formato": "retrato", "ancho": ANCHO, "alto": ALTO, "fps": FPS, "duracion": DURACION,
        "paleta_nombre": idea["paleta"], "paleta": PALETAS[idea["paleta"]], "mood": idea["musica"], "bpm": BPM,
        "musica": p.get("musica", True) is not False, "guia_melodia": False,
        "voz": {"activa": False, "motor": "auto", "genero": "", "estilo": "editorial"},
        "marca": "", "meta": None, "escenas": escenas,
        "avisos": list(p.get("avisos", [])) + [
            "Anuncio editorial: se editan las palabras, los rótulos, el precio, el enlace del QR y las fotos del producto. "
            "Una foto nueva tiene que parecerse a la original (producto de pie, mismo lugar, mismo tipo de escena)."],
        "variante": 0, "etiqueta": "Clásica", "dominio": None, "escenario": None, "caracteristicas": [], "sin_modelo": False,
        "modelo3d": None, "dominio_nombre": "", "calidad": "delivery",
        "musica_archivo": "assets/musica-jtt.m4a", "musica_nota": "jtt.mp3, normalizada a −14 LUFS, desde el segundo 0",
        "fotos": {}, "producto": None,
        "productos": [{"id": m["id"], "marca": m["marca"], "categoria": m["categoria"], "producto": m["producto"]} for m in marcas()
                      if (KIT / m["id"] / "producto-cromo.png").is_file()],
    }


def aplicar_ajustes(plan: dict, ajustes: dict) -> dict:
    """Cambios del editor: textos de claves que ya existen y la música. Formato, duración, cortes y planos son fijos."""
    plan = copy.deepcopy(plan)
    if isinstance(ajustes.get("musica"), bool):
        plan["musica"] = ajustes["musica"]
    m = marca(ajustes.get("producto") or "") if isinstance(ajustes.get("producto"), str) else None
    if m:  # producto del kit: sus textos de fábrica; lo que la persona editó se aplica encima
        plan["producto"] = m["id"]
        plan["titulo"] = f"Anuncio editorial {m['marca'].title()}"
        for e in plan["escenas"]:
            e["textos"].update(copy.deepcopy(textos_de_marca(m)[e["id"]]))
    if isinstance(ajustes.get("fotos"), dict):
        plan["fotos"] = {k: v for k, v in ajustes["fotos"].items() if k in ESCENAS_FOTO and isinstance(v, str) and foto_lista(v, k)}
    editadas = {e.get("id"): e for e in ajustes.get("escenas") or [] if isinstance(e, dict)}
    for e in plan["escenas"]:
        nuevo = (editadas.get(e["id"]) or {}).get("textos") or {}
        for k, v in nuevo.items():
            if k not in e["textos"] or type(v) is not type(e["textos"][k]):
                continue
            if k == "qr" and not _url_valida(v):
                continue
            if isinstance(v, list):
                v = [str(x)[:120] for x in v if str(x).strip()][:3] or e["textos"][k]
            e["textos"][k] = v[:200] if isinstance(v, str) else v
    return plan


def _enlazar(origen: str, destino: str) -> None:
    from backlot.local.plantilla import _enlazar as enlazar
    enlazar(origen, destino)


def _indice(plan: dict, capas: str | None = None) -> str:
    s = (PLANTILLA / "index.html").read_text(encoding="utf-8")
    if not plan.get("musica", True):
        s = re.sub(r'<audio id="track"[^>]*></audio>', "", s)
    if capas:  # fotos propias: el motor las lee de window.__CAPAS_9PM antes de armar las escenas
        s = s.replace('<script type="module" src="assets/motor.js">', capas + '<script type="module" src="assets/motor.js">', 1)
    return s


# ── Fotos propias ────────────────────────────────────────────────────────────
def _dir_foto(fid: str, escena: str) -> Path:
    if not _ID_FOTO.fullmatch(fid or "") or escena not in ESCENAS_FOTO:
        raise ValueError("foto inválida")
    return FOTOS / f"{fid}-{escena}"


def foto_lista(fid: str, escena: str) -> bool:
    try:
        return (_dir_foto(fid, escena) / f"capas-{escena}.json").is_file()
    except ValueError:
        return False


def preparar_foto(escena: str, datos: bytes) -> dict:
    """Foto nueva para un plano: recorte del producto (hyperframes remove-background) y capas en JavaScript
    (capas_js/capas.mjs: relleno Telea del fondo, frasco recortado y medidas). Misma foto, mismo id: no se repite."""
    if escena not in ESCENAS_FOTO:
        raise ValueError(f"el plano {escena!r} no lleva foto")
    if datos[:8] == b"\x89PNG\r\n\x1a\n":
        ext = "png"
    elif datos[:3] == b"\xff\xd8\xff":
        ext = "jpg"
    else:
        raise ValueError("La foto tiene que ser PNG o JPG.")
    fid = hashlib.sha1(datos).hexdigest()[:16]
    d = _dir_foto(fid, escena)
    if not foto_lista(fid, escena):
        d.mkdir(parents=True, exist_ok=True)
        foto = d / f"foto.{ext}"
        foto.write_bytes(datos)
        if not (CAPAS_JS / "node_modules").is_dir():
            # shutil.which: on Windows npm is npm.cmd, which subprocess only runs when given its full name.
            subprocess.run([shutil.which("npm") or "npm", "install", "--silent"], cwd=CAPAS_JS, check=True, capture_output=True, timeout=300)
        r = subprocess.run(HF + ["remove-background", str(foto), "-o", str(d / "recorte.png")], cwd=d, capture_output=True, text=True, timeout=600)
        if r.returncode != 0 or not (d / "recorte.png").is_file():
            raise RuntimeError("No se pudo recortar el producto: " + (r.stderr or r.stdout or "")[-400:])
        r = subprocess.run([shutil.which("node") or "node", str(CAPAS_JS / "capas.mjs"), "--foto", str(foto), "--recorte", str(d / "recorte.png"),
                            "--escena", escena, "--salida", str(d), *CORTES[escena], "--rel"], capture_output=True, text=True, timeout=600)
        if r.returncode != 0:
            raise RuntimeError("No se pudieron armar las capas: " + (r.stderr or r.stdout or "")[-400:])
    medida = json.loads((d / f"capas-{escena}.json").read_text())
    return {"id": fid, "escena": escena, "medida": medida}


# ── Kit de productos 3D (kit/marcas.json + kit/<id>/producto-*.png, prerenderizados con three.js) ──
def marcas() -> list[dict]:
    """Las marcas ficticias del kit (marcas.json) y los productos reales de clientes, con su foto (propios.json)."""
    out = []
    for nombre in ("marcas.json", "propios.json"):
        try:
            out += json.loads((KIT / nombre).read_text(encoding="utf-8"))["marcas"]
        except (OSError, ValueError, KeyError):
            pass
    return out


def marca(mid: str) -> dict | None:
    return next((m for m in marcas() if m["id"] == mid and (KIT / mid / "producto-cromo.png").is_file()), None)


def colocar_kit(mid: str) -> dict:
    """Ubica cada toma en la foto de su plano: la base del producto (según su silueta, sin la sombra) sobre la base del
    frasco original, alto proporcional y ancho tope; la imagen va centrada en el producto para que gire sobre su eje.
    Escribe kit/<id>/frasco-<escena>.png (producto + sombra) y kit/<id>/capas.json."""
    from PIL import Image
    m = marca(mid)
    if not m:
        raise ValueError(f"no hay producto prerenderizado para {mid!r}")
    out = {}
    for escena, r in REF.items():
        im = Image.open(KIT / mid / f"producto-{escena}.png").convert("RGBA")
        ruta_sil = KIT / mid / f"silueta-{escena}.png"
        sil = Image.open(ruta_sil).convert("L") if ruta_sil.is_file() else im.getchannel("A")
        px0, py0, px1, py1 = sil.point(lambda a: 255 if a > 128 else 0).getbbox()  # el producto
        ax0, ay0, ax1, ay1 = im.getchannel("A").point(lambda a: 255 if a > 4 else 0).getbbox()  # producto + sombra
        cx = (px0 + px1) / 2
        media = max(cx - ax0, ax1 - cx)  # caja simétrica alrededor del producto
        ax0, ax1 = int(cx - media), int(cx + media + 1)
        im = im.crop((ax0, ay0, ax1, ay1))
        pw, ph = px1 - px0, py1 - py0
        k = min(r["alto"] * ALTO_RELATIVO.get(m["forma"]["tipo"], 0.9) / ph, r["ancho"] / pw)
        w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
        im.resize((w, h), Image.LANCZOS).save(KIT / mid / f"frasco-{escena}.png", optimize=True)
        bx, by = r["base"]
        if m.get("margen"):  # producto ancho (una barra): que no se salga por el costado del cuadro
            borde, media_ancho = r["w"] * m["margen"], pw * k / 2
            bx = round(min(max(bx, borde + media_ancho), r["w"] - borde - media_ancho))
        pie = (py1 - ay0) * k  # de arriba de la imagen a la base del producto
        x0, y0 = round(bx - w / 2), round(by - pie)
        cx0, cy0 = round(bx - pw * k / 2), round(by - ph * k)
        out[escena] = {"w": r["w"], "h": r["h"], "frasco": [x0, y0, w, h], "caja": [cx0, cy0, round(pw * k), round(ph * k)],
                       "base": [bx, by], "tapa": [bx, cy0 + round(ph * k * 0.07)]}
    (KIT / mid / "capas.json").write_text(json.dumps(out), encoding="utf-8")
    return out


def textos_de_marca(m: dict) -> dict[str, dict]:
    """Los textos del anuncio para una marca del kit (las cuatro palabras, rótulos y cierre)."""
    p, f, prod = m["palabras"], m["frases"], m["producto"]
    precio, etiqueta = m["precio"], "DESDE"
    if precio.endswith("/mes"):
        precio, etiqueta = precio[:-4], "DESDE, AL MES"
    cat = {"perfume": "EAU DE PARFUM", "televisor": "TELEVISORES", "celular": "SMARTPHONE", "software": "SOFTWARE",
           "erp": "ERP"}.get(m["categoria"], m["categoria"].upper())
    pal = prod.split()
    titulo = [prod] if len(prod) <= 16 else [" ".join(pal[: len(pal) // 2]), " ".join(pal[len(pal) // 2:])]
    return {
        "cromo": {"kicker": f"{m['marca']} {NBSP} / {NBSP} {cat}", "titulo": p[0], "num": "01 / 04"},
        "luna": {"kicker": f[0], "titulo": p[1], "num": f"02 / 04 {NBSP} · {NBSP} {m['marca']}"},
        "luz": {"titulo": p[2], "texto": f[1], "num": f"03 / 04 {NBSP} · {NBSP} {prod.upper()}"},
        "ondas": {"kicker": f[2], "titulo": p[3], "texto": prod.upper(), "rotulo": m["marca"]},
        "cta": {"kicker": f"{m['marca']} {NBSP} / {NBSP} NUEVO", "texto_lineas": ["Conoce lo nuevo de", m["marca"].title() + ":"],
                "titulo_lineas": titulo, "etiqueta": etiqueta, "precio": precio, "qr": QR_DEMO, "rotulo": "ESCANEA",
                "accion": "Anuncio de demostración hecho con Backlot."},
    }


def _capas(plan: dict, raiz: str) -> dict:
    """window.__CAPAS_9PM: tamaño, caja, base y tapa de cada foto propia, con las rutas de su fondo y su frasco."""
    out = {}
    m = marca(plan.get("producto") or "")
    if m:
        if not (KIT / m["id"] / "capas.json").is_file():
            colocar_kit(m["id"])
        for escena, v in json.loads((KIT / m["id"] / "capas.json").read_text()).items():
            out[escena] = {**v, "url_frasco": f"{raiz_kit(raiz)}/{m['id']}/frasco-{escena}.png"}
            if (KIT / m["id"] / f"fondo-{escena}.jpg").is_file():  # fondo abstracto de la marca (fondos.cjs)
                out[escena]["url_fondo"] = f"{raiz_kit(raiz)}/{m['id']}/fondo-{escena}.jpg"
                out[escena]["sin_caja"] = True
        g = list(m["colores"]["grado"])
        out["grado"] = g[:3] + [g[3] * 0.35] if (KIT / m["id"] / "fondo-cromo.jpg").is_file() else g  # el fondo ya viene en su color
        out["realismo"] = True  # cintas con sección curva y HDRI, partículas como bokeh (motor.js)
        out["cinta"] = m["colores"].get("cinta") or m["colores"]["secundario"]
        if m["colores"].get("cinta_luz"):
            out["cinta_luz"] = m["colores"]["cinta_luz"]
    if not m and plan.get("colores_marca"):  # «Tu empresa»: los fondos y las cintas toman los colores de la marca
        out["grado"] = list(plan["colores_marca"]["grado"])
        out["cinta"] = plan["colores_marca"]["cinta"]
    for escena, fid in sorted((plan.get("fotos") or {}).items()):
        if not foto_lista(fid, escena):
            continue
        m = json.loads((_dir_foto(fid, escena) / f"capas-{escena}.json").read_text())
        out[escena] = {k: m[k] for k in ("w", "h", "frasco", "caja", "base", "tapa")}
        out[escena]["url_fondo"] = f"{raiz}/{fid}-{escena}/fondo-{escena}.jpg"
        out[escena]["url_frasco"] = f"{raiz}/{fid}-{escena}/frasco-{escena}.png"
    return out


# Textos claros cuando el fondo de la marca es oscuro donde van (arriba). El original es claro en el plano cromo.
CSS_CLARO = {"cromo": ".c-kicker,.c-word{color:#f4f1eb!important;text-shadow:0 2px 18px rgba(0,0,0,.45)}.c-rule{background:#e9e4da!important}"}
# …y oscuros cuando es claro donde van (abajo): el número del plano luna está pensado para agua de noche.
CSS_OSCURO = {"luna": ".l-caption{color:#15161a!important;text-shadow:0 1px 10px rgba(255,255,255,.55)!important}"}
# El velo oscuro detrás del título del plano luna es para la noche: en un fondo claro se quita y el título va oscuro.
CSS_VELO = ".l-velo{display:none}.l-word{color:#2a1608!important;text-shadow:0 1px 16px rgba(255,255,255,.4)!important}.l-line{background:#2a1608!important}"


def css_de_plano(plan: dict, escena: str) -> str:
    m = marca(plan.get("producto") or "")
    if not m or escena not in {**CSS_CLARO, **CSS_OSCURO} or (plan.get("fotos") or {}).get(escena):
        return ""
    ruta = KIT / m["id"] / f"fondo-{escena}.jpg"
    if not ruta.is_file():
        return ""
    from PIL import Image, ImageStat
    im = Image.open(ruta).convert("L")
    if escena in CSS_CLARO:
        return CSS_CLARO[escena] if ImageStat.Stat(im.crop((0, 0, im.width, im.height // 3))).mean[0] < 120 else ""
    css = CSS_OSCURO[escena] if ImageStat.Stat(im.crop((0, im.height * 3 // 4, im.width, im.height))).mean[0] > 150 else ""
    if m.get("velo_claro") and ImageStat.Stat(im.crop((0, 0, im.width, im.height // 3))).mean[0] > 150:
        css += CSS_VELO
    return css


def raiz_kit(raiz: str) -> str:
    return "/local-editorial/kit" if raiz.startswith("/") else "assets/kit"


def _script_capas(capas: dict) -> str | None:
    if not capas:
        return None
    return "<script>window.__CAPAS_9PM=" + json.dumps(capas, separators=(",", ":")).replace("</", "<\\/") + ";</script>"


def construir(plan: dict, workspace: Path) -> Path:
    """Workspace HyperFrames: la plantilla con los textos del plan y el QR de su enlace."""
    workspace.mkdir(parents=True, exist_ok=True)
    # Imágenes, fuentes, three.js y música: enlaces duros (no ocupan disco de más).
    shutil.copytree(PLANTILLA / "assets", workspace / "assets", dirs_exist_ok=True, copy_function=_enlazar)
    shutil.copy2(PLANTILLA / "hyperframes.json", workspace / "hyperframes.json")
    (workspace / "compositions").mkdir(exist_ok=True)
    for e in plan["escenas"]:
        (workspace / "compositions" / f"{e['id']}.html").write_text(composicion(e, css_de_plano(plan, e["id"])), encoding="utf-8")
    (workspace / QR_ARCHIVO).write_bytes(qr_png(plan["escenas"][-1]["textos"]["qr"]))
    capas = _capas(plan, "assets/fotos")
    if marca(plan.get("producto") or ""):  # el producto del kit viaja dentro del proyecto
        destino = workspace / "assets" / "kit" / plan["producto"]
        destino.mkdir(parents=True, exist_ok=True)
        for escena in ESCENAS_FOTO:
            for nombre in (f"frasco-{escena}.png", f"fondo-{escena}.jpg"):
                if (KIT / plan["producto"] / nombre).is_file():
                    shutil.copy2(KIT / plan["producto"] / nombre, destino / nombre)
    if capas.get("realismo"):  # el HDRI de estudio que reflejan las cintas
        (workspace / "assets" / "hdri").mkdir(parents=True, exist_ok=True)
    for escena in [e for e in capas if e in (plan.get("fotos") or {})]:  # las capas de las fotos propias viajan dentro del proyecto
        fid = plan["fotos"][escena]
        destino = workspace / "assets" / "fotos" / f"{fid}-{escena}"
        destino.mkdir(parents=True, exist_ok=True)
        for nombre in (f"fondo-{escena}.jpg", f"frasco-{escena}.png"):
            shutil.copy2(_dir_foto(fid, escena) / nombre, destino / nombre)
    salida = workspace / "index.html"
    salida.write_text(_indice(plan, _script_capas(capas)), encoding="utf-8")
    return salida


_HOST = re.compile(r'(<section id="([a-z]+)" class="clip"[^>]*data-start="([0-9.]+)"[^>]*>)(</section>)')


def documento_vista(plan: dict) -> str:
    """Vista previa en el navegador, sin HyperFrames: cada composición se mete en su sección, las líneas de tiempo
    se anidan en la principal y un reproductor la recorre en bucle. El motor dibuja igual que en el render."""
    s = _indice(dict(plan, musica=False), _script_capas(_capas(plan, "/local-editorial-fotos")))
    planos = {e["id"]: e for e in plan["escenas"]}
    qr = "data:image/png;base64," + base64.b64encode(qr_png(plan["escenas"][-1]["textos"]["qr"])).decode()

    def meter(m: re.Match) -> str:
        e = planos[m.group(2)]
        cuerpo = re.search(r"<template>(.*)</template>", composicion(e, css_de_plano(plan, e["id"])), re.S).group(1)
        if e["id"] == "cta":
            cuerpo = cuerpo.replace(f'src="{QR_ARCHIVO}"', f'src="{qr}"')
        return m.group(1) + cuerpo + m.group(4)

    s = _HOST.sub(meter, s)
    # Las líneas de tiempo de cada plano nacen pausadas: dentro de la principal tienen que correr con ella.
    anidar = "".join(f"tl.add(window.__timelines[{e['id']!r}].paused(false),{e['inicio']});" for e in plan["escenas"])
    s = s.replace("window.__timelines.main=tl;</script>", "window.__timelines.main=tl;" + anidar + "</script>" + _REPRODUCTOR, 1)
    cabeza = ('<head><base href="/local-editorial/"><link rel="icon" href="data:,">'
              "<script>window.__timelines={};window.__hf={buildReady:{}};</script>")
    return s.replace("<head>", cabeza, 1)


_REPRODUCTOR = """<script>(function(){
var tl=window.__timelines.main,hosts=[].slice.call(document.querySelectorAll('section.clip[data-start]')),pausado=false;
window.addEventListener('message',function(e){if(e.data==='pausa')pausado=true;if(e.data==='sigue')pausado=false;});
function mostrar(t){hosts.forEach(function(n){var s=+n.dataset.start,d=+n.dataset.duration;n.style.visibility=t>=s&&t<s+d?'visible':'hidden';});}
mostrar(0);
window.addEventListener('load',function(){
var listos=Object.keys(window.__hf.buildReady).map(function(k){return window.__hf.buildReady[k];});
Promise.all(listos).then(function(){var inicio=performance.now(),visto=0,D=26;
(function paso(ahora){if(!pausado){var t=((ahora-inicio)/1000)%D;tl.seek(t,false);mostrar(t);visto=t;}else{inicio=ahora-visto*1000;}
requestAnimationFrame(paso);})(performance.now());});});})();</script>"""
