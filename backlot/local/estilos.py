"""Estilos de animación: el mismo plan de Backlot (escenas, textos, tiempos, voz y música) dibujado con otro lenguaje.

«Realista» es el motor de siempre (plantilla.py: GSAP + p5 + three.js). Los demás son plantillas propias en
tools/video/templates/estilo-<id>/ (estilo.css + estilo.js) que comparten tools/video/templates/estilos-comun/
(GSAP, fuentes OFL y nucleo.js). Este módulo es el adaptador: convierte cada escena del plan en una «tarjeta»
neutra (antetítulo, título, texto, lista, cifra, diálogo, contacto) y escribe un index.html de HyperFrames con una
<section class="clip"> por escena, las pistas de audio y los datos que lee la plantilla.

Nada aquí inventa contenido: los textos son los del plan (ya limpios por reglas.py: sin terror ni cerdo, aviso del
sábado), sin marcas ni personas reales, y todo el visual se dibuja en código (sin imágenes generadas).
Si a un estilo le falta algo del plan (logo, QR, lista), ese bloque simplemente no se dibuja.
"""

from __future__ import annotations

import base64
import html
import json
import re
import shutil
from pathlib import Path

from backlot.local import guion, plantilla
from backlot.local.plantilla import VISTA_REPRODUCTOR, _f, attr, rico

PLANTILLAS = Path(__file__).resolve().parents[2] / "tools" / "video" / "templates"
COMUN = PLANTILLAS / "estilos-comun"

# Orden = orden en la página. «encaja»: familias del catálogo para las que el estilo se recomienda (todas funcionan).
ESTILOS: dict[str, dict] = {
    "realista": {
        "nombre": "Realista 3D", "descripcion": "Escenas en 3D con luz, cámara y movimiento natural.",
        "encaja": ["escena", "cine", "cuento", "render", "novela", "tutorial", "promo", "top", "quiz", "frase", "cancion", "mimica", "datos"],
        "uso": "Para todo; es el que mejor muestra personajes, lugares y objetos.",
    },
    "compas": {
        "nombre": "Al compás", "descripcion": "Triángulos blanco, negro y rojo que cortan al ritmo de la música.",
        "encaja": ["promo", "frase", "top", "cancion", "quiz"],
        "uso": "Anuncios, lanzamientos, frases y rankings cortos. Con textos largos se lee menos.",
        "entrada": "compas",
    },
    "pulso": {
        "nombre": "Pulso", "descripcion": "Tarjetas de papel y letras grandes que golpean en cada pulso.",
        "encaja": ["promo", "top", "quiz", "frase", "datos", "mimica"],
        "uso": "Anuncios, resultados, listas y preguntas. Cortes secos, mucha energía.",
        "entrada": "seco",
    },
    "laminas": {
        "nombre": "Láminas", "descripcion": "Papel, notas de colores y flechas que se dibujan solas.",
        "encaja": ["tutorial", "datos", "cuento", "quiz", "novela", "cine", "top"],
        "uso": "Tutoriales, explicaciones y cuentos narrados. Tranquilo y fácil de leer.",
        "entrada": "papel",
    },
}
POR_DEFECTO = "realista"
_ETIQUETAS_BEAT = {"pregunta": "Pregunta", "concepto": "Concepto", "ejemplo": "Ejemplo", "aplicacion": "Aplicación",
                   "recapitulacion": "Resumen", "atencion": "Atención", "problema": "Problema", "presentacion": "Presentación",
                   "beneficio": "Beneficio", "llamado": "Llamado", "contexto": "Contexto", "desarrollo": "Desarrollo",
                   "resolucion": "Resolución", "cierre": "Cierre"}


def valido(estilo: str | None) -> str:
    return estilo if estilo in ESTILOS else POR_DEFECTO


def aplica(plan: dict) -> bool:
    """El anuncio editorial trae su propia plantilla fija (fotos medidas a mano): ahí no se cambia de estilo."""
    return plan.get("familia") != "editorial"


def estilizado(plan: dict) -> bool:
    return aplica(plan) and valido(plan.get("estilo")) != POR_DEFECTO


def lista(familia: str | None = None) -> list[dict]:
    """Para la página: nombre, descripción, si se recomienda para esta familia y la muestra en bucle."""
    salida = []
    for k, v in ESTILOS.items():
        carpeta = PLANTILLAS / f"estilo-{k}"
        # PREFIJO: «/backlot-local» in the student version behind nginx; empty on the instructor's machine.
        muestra = {ext: f"{plantilla.PREFIJO}/local-estilos/estilo-{k}/muestra.{ext}" for ext in ("mp4", "jpg") if (carpeta / f"muestra.{ext}").is_file()}
        salida.append({"id": k, "nombre": v["nombre"], "descripcion": v["descripcion"], "uso": v["uso"],
                       "recomendado": bool(familia) and familia in v["encaja"], "muestra": muestra})
    return salida


# ── Del plan a tarjetas ──────────────────────────────────────────────────────

def _plano(x) -> str:
    return guion.plano(str(x or "")).strip()


def _tarjeta(e: dict, plan: dict, vista: bool) -> dict:
    """Lo que dice una escena, sin el «cómo» de la plantilla realista. Los títulos conservan <b> (resaltado)."""
    t, tipo = e.get("textos") or {}, e["tipo"]
    c: dict = {"kicker": "", "titulo": "", "texto": "", "lista": [], "cifra": None, "cuenta": 0, "correcta": None,
               "dialogo": [], "contacto": [], "qr": "", "url": "", "logo": "", "linea": 0.0, "revela": None}
    g = lambda k: t.get(k) or ""  # noqa: E731
    if tipo == "portada":
        c.update(kicker=_plano(g("kicker")), titulo=g("titulo"), texto=_plano(g("sub")), lista=[_plano(x) for x in t.get("chips") or []])
    elif tipo == "paso":
        c.update(kicker=f"Paso {_plano(g('num'))}", titulo=g("titulo"), texto=_plano(g("texto")))
    elif tipo == "puesto":
        c.update(kicker=f"Puesto {_plano(g('puesto')).lstrip('#')}", titulo=g("titulo"), texto=_plano(g("texto")))
    elif tipo == "letra":
        c.update(kicker=_plano(g("etiqueta")), lista=[_plano(x) for x in t.get("lineas") or []], linea=float(t.get("linea") or 4))
    elif tipo == "capitulo":
        c.update(kicker=_plano(g("kicker")), titulo=g("titulo"), texto=_plano(g("lugar")))
    elif tipo == "narracion":
        c.update(kicker=_plano(g("lugar")), texto=_plano(g("texto")))
    elif tipo == "dialogo":
        c.update(dialogo=[{"quien": _plano(g("nombre")), "texto": _plano(g("texto")), "ini": 0.3}])
    elif tipo in ("giro", "frase"):
        c.update(titulo=g("texto"))
    elif tipo == "mimica":
        s = int(t.get("segundos") or 8)
        c.update(kicker=" · ".join(x for x in (_plano(g("ronda")), _plano(g("categoria"))) if x), texto="Actúa sin hablar",
                 titulo=g("palabra"), cuenta=s, revela=s + 0.5)
    elif tipo == "pregunta":
        c.update(kicker=_plano(g("num")), titulo=g("pregunta"), lista=[_plano(x) for x in t.get("opciones") or []],
                 correcta=int(t.get("correcta") or 0), cuenta=int(t.get("segundos") or 6))
    elif tipo == "cifra":
        c.update(kicker=_plano(g("etiqueta")), texto=_plano(g("antes")),
                 cifra={"valor": t.get("valor") or 0, "pre": _plano(g("pre")), "suf": _plano(g("suf")), "dec": int(t.get("dec") or 0)})
    elif tipo == "cuenta":
        c.update(kicker=_plano(g("etiqueta")), cuenta=int(t.get("segundos") or 5))
    elif tipo == "cita":
        c.update(titulo=" ".join(t.get("lineas") or []), texto=_plano(g("autor")))
    elif tipo == "rasgo":
        c.update(titulo=g("titulo"), texto=_plano(g("texto")))
    elif tipo == "cine":
        cine = (e.get("datos") or {}).get("cine") or {}
        dlg = cine.get("dialogo") or []
        filas = []
        for k, sub in enumerate(t.get("subtitulos") or []):
            quien, _, dicho = str(sub).partition(": ")
            ini = float(dlg[k].get("ini", 0.35)) if k < len(dlg) and isinstance(dlg[k], dict) else 0.35 + k * 1.6
            filas.append({"quien": _plano(quien), "texto": _plano(dicho), "ini": round(ini, 3)})
        c.update(kicker=_plano(g("kicker")) or _ETIQUETAS_BEAT.get(cine.get("beat"), ""), titulo=g("titulo"), dialogo=filas,
                 lista=[_plano(x) for x in t.get("vinetas") or []], url=_plano(g("url")))
        if t.get("cifra"):
            c["cifra"] = {"texto": _plano(g("cifra"))}
    elif tipo == "cierre":
        c.update(titulo=g("titulo"), texto=_plano(g("texto")), url=_plano(g("url")))
    elif tipo == "marca":
        c.update(kicker=_plano(g("rubro")), titulo=g("nombre"), texto=_plano(g("titulo")))
        c["logo"] = _logo(plan, vista)
    elif tipo == "beneficio":
        c.update(kicker=_plano(g("num")), titulo=g("texto"))
    elif tipo == "oferta":
        c.update(kicker=_plano(g("etiqueta")), titulo=g("texto"))
    elif tipo == "lista":
        c.update(kicker=_plano(g("titulo")), lista=[_plano(x) for x in t.get("items") or []])
    elif tipo == "contacto":
        c.update(titulo=g("titulo"), logo=_logo(plan, vista))
        c["contacto"] = [{"k": k, "etq": etq, "v": _plano(t[k])} for k, etq in (("whatsapp", "WhatsApp"), ("web", "Web"), ("direccion", "Dirección")) if t.get(k)]
        destino = ((e.get("datos") or {}).get("qr") or {}).get("url")
        if destino:
            c["qr"] = _qr(destino, plan["formato"], vista)
            c["url"] = _plano(g("qr_texto"))
    else:  # tipo nuevo que este adaptador no conoce: se muestra lo que tenga de texto, nunca falla
        c.update(titulo=next((t[k] for k in ("titulo", "texto", "palabra") if isinstance(t.get(k), str) and t.get(k)), ""))
    if not c["titulo"] and not c["texto"] and not c["lista"] and not c["dialogo"] and not c["cifra"] and e.get("voz"):
        c["texto"] = _plano(e["voz"])  # escenas 3D sin rótulos: lo que dice la narración
    if not c["titulo"] and not c["texto"] and not c["lista"] and not c["dialogo"] and not c["cifra"] and not c["cuenta"]:
        c["titulo"] = plan.get("titulo_corto") or plan.get("titulo") or ""
    c["kicker"] = c["kicker"][:60]
    return c


def _logo(plan: dict, vista: bool) -> str:
    from backlot.local import empresa
    ficha = (plan.get("empresa") or {}).get("logo_ficha")
    return empresa.url_logo(ficha, vista) if ficha else ""


def _qr(destino: str, formato: str, vista: bool) -> str:
    if vista:
        return "data:image/png;base64," + base64.b64encode(plantilla.qr_png(destino, formato)).decode()
    return "assets/marca/qr.png"


def _cortes(plan: dict, B: float, al_pulso: bool) -> list[float]:
    """Dónde empieza cada escena. Con «al pulso», el corte cae en el pulso más cercano (a lo más medio pulso de
    diferencia), sin cruzarse con el anterior: así los cortes coinciden con la música sintetizada, que arranca en 0."""
    cortes = []
    for i, e in enumerate(plan["escenas"]):
        c = float(e["inicio"])
        if al_pulso and i:
            c = round(c / B) * B
        if cortes:
            c = max(c, cortes[-1] + 0.8)
        cortes.append(round(c, 3))
    return cortes


def pulso_visual(bpm: float | int | None) -> float:
    """Un pulso de la música; si es muy lento para cortar (balada), medio pulso."""
    B = 60.0 / float(bpm or 100)
    return B / 2 if B > 0.75 else B


def datos(plan: dict, estilo: str, vista: bool = False) -> dict:
    """Lo que lee estilo.js: medidas, pulso, paleta y una tarjeta por escena con sus tiempos."""
    cfg = ESTILOS[estilo]
    W, H, D = plan["ancho"], plan["alto"], float(plan["duracion"])
    B = pulso_visual(plan.get("bpm"))
    al_pulso = cfg.get("entrada") in ("compas", "seco")
    cortes = _cortes(plan, B, al_pulso)
    entrada = {"compas": B, "seco": 0.0, "papel": 0.6}.get(cfg.get("entrada"), 0.0)
    n = len(plan["escenas"])
    tarjetas = []
    for i, e in enumerate(plan["escenas"]):
        ini = cortes[i]
        fin = cortes[i + 1] if i + 1 < n else D
        ent = min(entrada, ini) if i else 0.0
        c = _tarjeta(e, plan, vista)
        c.update(id=e["id"], tipo=e["tipo"], n=i, ini=ini, fin=round(fin, 3), start=round(ini - ent, 3), entrada=round(ent, 3),
                 rol="apertura" if i == 0 else "cierre" if i == n - 1 and n > 1 else "medio", semilla=int(e.get("semilla") or i + 1))
        tarjetas.append(c)
    return {"estilo": estilo, "W": W, "H": H, "D": D, "B": round(B, 5), "bpm": plan.get("bpm"), "formato": plan["formato"],
            "paleta": plan.get("paleta") or {}, "titulo": _plano(plan.get("titulo")), "tarjetas": tarjetas}


# ── HTML ─────────────────────────────────────────────────────────────────────

def _seccion(c: dict) -> str:
    partes = []
    if c["logo"]:
        partes.append(f'<div class="b-logo"><img src="{attr(c["logo"])}" alt="Logo" /></div>')
    if c["kicker"]:
        partes.append(f'<p class="b-kicker">{html.escape(c["kicker"])}</p>')
    if c["titulo"]:
        partes.append(f'<h2 class="b-titulo">{_palabras_marcadas(c["titulo"])}</h2>')
    if c["texto"]:
        partes.append(f'<p class="b-texto">{_palabras_marcadas(c["texto"])}</p>')
    if c["lista"]:
        items = "".join(f'<li class="b-item{" correcta" if c["correcta"] == i else ""}"><span>{html.escape(x)}</span></li>' for i, x in enumerate(c["lista"]))
        partes.append(f'<ol class="b-lista{" opciones" if c["correcta"] is not None else ""}">{items}</ol>')
    if c["cifra"]:
        cf = c["cifra"]
        if "texto" in cf:
            partes.append(f'<p class="b-cifra">{html.escape(cf["texto"])}</p>')
        else:
            partes.append(f'<p class="b-cifra" data-valor="{attr(cf["valor"])}" data-dec="{cf["dec"]}" data-pre="{attr(cf["pre"])}" '
                          f'data-suf="{attr(cf["suf"])}">{html.escape(cf["pre"])}{html.escape(str(cf["valor"]))}{html.escape(cf["suf"])}</p>')
    if c["cuenta"]:
        partes.append(f'<p class="b-cuenta" data-desde="{c["cuenta"]}">{c["cuenta"]}</p>')
    if c["dialogo"]:
        filas = "".join(f'<p class="b-linea" data-ini="{_f(d["ini"])}"><span class="b-quien">{html.escape(d["quien"])}</span> '
                        f'<span class="b-dicho">{html.escape(d["texto"])}</span></p>' for d in c["dialogo"])
        partes.append(f'<div class="b-dialogo">{filas}</div>')
    if c["contacto"] or c["qr"] or c["url"]:
        filas = "".join(f'<li data-k="{d["k"]}"><small>{d["etq"]}</small>{html.escape(d["v"])}</li>' for d in c["contacto"])
        qr = f'<figure class="b-qr"><img src="{attr(c["qr"])}" alt="Código QR" /></figure>' if c["qr"] else ""
        url = f'<p class="b-url">{html.escape(c["url"])}</p>' if c["url"] else ""
        partes.append(f'<div class="b-contacto">{f"<ul>{filas}</ul>" if filas else ""}{qr}{url}</div>')
    return "".join(partes)


def _palabras_marcadas(texto: str) -> str:
    """Cada palabra en <span class="w">; las resaltadas (<b>) llevan además la clase «acento»."""
    out, dentro = [], False
    for trozo in re.split(r"(<b>|</b>|\s+)", rico(texto)):
        if trozo == "<b>":
            dentro = True
        elif trozo == "</b>":
            dentro = False
        elif trozo and not trozo.isspace():
            out.append(f'<span class="w{" acento" if dentro else ""}">{trozo}</span>')
        elif trozo:
            out.append(" ")
    return "".join(out)


_SOLO_HTML = {"kicker", "titulo", "texto", "lista", "dialogo", "contacto", "qr", "url", "logo"}


def documento(plan: dict, estilo: str, audio: dict | None = None, vista: bool = False) -> str:
    """index.html de HyperFrames para un estilo. Con vista=True, para la vista previa en vivo (base /local-estilos/)."""
    estilo = valido(estilo)
    if estilo == POR_DEFECTO:
        raise ValueError("el estilo realista lo arma plantilla.documento")
    d = datos(plan, estilo, vista)
    W, H, D = d["W"], d["H"], d["D"]
    secciones = []
    for c in d["tarjetas"]:
        secciones.append(
            f'<section id="b-{attr(c["id"])}" class="clip beat rol-{c["rol"]} tipo-{attr(c["tipo"])}" data-start="{_f(c["start"])}" '
            f'data-duration="{_f(round(c["fin"] - c["start"], 3))}" data-track-index="{1 + c["n"] % 2}" style="z-index:{c["n"] + 1}">'
            f'<div class="b-capa"><div class="b-fondo"></div><div class="b-deco" data-layout-ignore></div>'
            f'<div class="b-cuerpo">{_seccion(c)}</div></div></section>')
    audio = audio or {}
    pistas = []
    if audio.get("musica"):
        vol = 0.16 if audio.get("voces") else 0.42
        pistas.append(f'<audio id="musica" class="clip" src="{attr(audio["musica"])}" data-start="0" data-duration="{_f(D)}" '
                      f'data-track-index="4" data-volume="{vol}"></audio>')
    for j, v in enumerate(audio.get("voces") or []):
        pistas.append(f'<audio id="voz-{j}" class="clip" src="{attr(v["src"])}" data-start="{_f(v["inicio"])}" '
                      f'data-duration="{_f(v["dur"])}" data-track-index="5" data-volume="1"></audio>')
    # A la plantilla solo le hacen falta tiempos y banderas: los textos ya van (escapados) en el HTML.
    solo_js = {**{k: v for k, v in d.items() if k != "titulo"}, "tarjetas": [{k: v for k, v in c.items() if k not in _SOLO_HTML} for c in d["tarjetas"]]}
    js_datos = json.dumps(solo_js, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    base = cabeza_vista = reproductor = ""
    if vista:
        base = f'\n    <base href="{plantilla.PREFIJO}/local-estilos/" />'
        cabeza_vista = (f'\n    <link rel="icon" href="data:," />\n    <style>html, body {{ width: {W}px; height: {H}px; background: transparent; }}</style>'
                        '\n    <script>window.__timelines = {}; window.__hf = { buildReady: {} };</script>')
        reproductor = VISTA_REPRODUCTOR
    sello = _sellos(estilo) if vista else {}
    url = lambda r: sello.get(r, r)  # noqa: E731
    return f"""<!doctype html>
<html lang="es">
  <head>{base}
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <meta name="generator" content="Backlot Local (estilo {estilo})" />
    <title>{html.escape(d["titulo"])}</title>{cabeza_vista}
    <link rel="stylesheet" href="{url("estilos-comun/nucleo.css")}" />
    <link rel="stylesheet" href="{url(f"estilo-{estilo}/estilo.css")}" />
    <script src="estilos-comun/lib/gsap.min.js"></script>
  </head>
  <body>
    <div id="root" class="estilo estilo-{estilo} fmt-{d["formato"]}" data-composition-id="main" data-start="0" data-duration="{_f(D)}" data-fps="{plan.get("fps", 30)}" data-width="{W}" data-height="{H}">
      {chr(10).join("      " + s for s in secciones).strip()}
      {chr(10).join("      " + s for s in pistas).strip()}
    </div>
    <script>window.__ESTILO = {js_datos};</script>
    <script src="{url("estilos-comun/nucleo.js")}"></script>
    <script src="{url(f"estilo-{estilo}/estilo.js")}"></script>{reproductor}
  </body>
</html>
"""


def _sellos(estilo: str) -> dict[str, str]:
    """?v=<fecha+tamaño> para que la vista previa no use CSS/JS viejos del caché."""
    sellos = {}
    for rel in ("estilos-comun/nucleo.css", "estilos-comun/nucleo.js", f"estilo-{estilo}/estilo.css", f"estilo-{estilo}/estilo.js"):
        f = PLANTILLAS / rel
        if f.is_file():
            st = f.stat()
            sellos[rel] = f"{rel}?v={st.st_mtime_ns:x}{st.st_size:x}"
    return sellos


def construir(plan: dict, workspace: Path, audio: dict | None = None) -> Path:
    """Workspace de HyperFrames para un estilo: estilos-comun/ y estilo-<id>/ copiados, logo y QR adentro, index.html."""
    estilo = valido(plan.get("estilo"))
    workspace.mkdir(parents=True, exist_ok=True)
    for sub in ("estilos-comun", f"estilo-{estilo}"):
        destino = workspace / sub
        if destino.exists():
            shutil.rmtree(destino)
        shutil.copytree(PLANTILLAS / sub, destino, ignore=shutil.ignore_patterns("muestra.*", "*.md"))
    hf = PLANTILLAS / "estudio-local" / "hyperframes.json"
    if hf.is_file():
        shutil.copy2(hf, workspace / "hyperframes.json")
    if plan.get("empresa"):
        from backlot.local import empresa, plantilla
        empresa.copiar_a(plan, workspace)
        for e in plan["escenas"]:
            destino = ((e.get("datos") or {}).get("qr") or {}).get("url")
            if destino:
                (workspace / "assets" / "marca").mkdir(parents=True, exist_ok=True)
                (workspace / "assets" / "marca" / "qr.png").write_bytes(plantilla.qr_png(destino, plan["formato"]))
    salida = workspace / "index.html"
    salida.write_text(documento(plan, estilo, audio), encoding="utf-8")
    return salida


def grabar_muestra(origen: Path, estilo: str, desde: float = 2.0, dur: float = 3.0) -> list[Path]:
    """La muestra en bucle de la página (estilo-<id>/muestra.mp4 y .jpg) desde un render real: 3 s, sin audio, 240 px.
    Uso: .venv/bin/python -c "from backlot.local import estilos; estilos.grabar_muestra(Path('projects/…/renders/x.mp4'), 'pulso', 4)"."""
    import subprocess
    carpeta = PLANTILLAS / f"estilo-{valido(estilo)}"
    carpeta.mkdir(parents=True, exist_ok=True)
    mp4, jpg = carpeta / "muestra.mp4", carpeta / "muestra.jpg"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{desde}", "-t", f"{dur}", "-i", str(origen), "-an", "-vf",
                    "scale=240:372:force_original_aspect_ratio=increase,crop=240:372,fps=24", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28",
                    "-movflags", "+faststart", str(mp4)], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{dur * 0.6:.2f}", "-i", str(mp4), "-frames:v", "1", "-q:v", "4", str(jpg)], check=True)
    return [mp4, jpg]
