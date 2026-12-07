"""Plan de escenas → workspace HyperFrames (index.html + assets copiados).

La plantilla `tools/video/templates/estudio-local` trae GSAP, p5 y three.js
dentro de assets/lib: el render no baja nada de internet.
"""

from __future__ import annotations

import html
import json
import os
import re
import shutil
from pathlib import Path

PLANTILLA = Path(__file__).resolve().parents[2] / "tools" / "video" / "templates" / "estudio-local"
# Path prefix when the service sits behind a proxy under a subpath (the student version: /backlot-local).
# Only the live preview uses it; the render reads files from its own workspace.
PREFIJO = os.environ.get("BACKLOT_PREFIJO", "").rstrip("/")
_PERMITIDAS = re.compile(r"</?b>")


def rico(texto: str) -> str:
    """Escapa todo salvo <b>, que es el resaltado que usan las plantillas."""
    partes = _PERMITIDAS.split(str(texto or ""))
    marcas = _PERMITIDAS.findall(str(texto or ""))
    salida = []
    for i, p in enumerate(partes):
        salida.append(html.escape(p, quote=False))
        if i < len(marcas):
            salida.append(marcas[i])
    s = "".join(salida)
    if s.count("<b>") != s.count("</b>"):
        s = s.replace("<b>", "").replace("</b>", "")
    return s


def attr(texto: str) -> str:
    return html.escape(str(texto or ""), quote=True)


def _palabras(texto: str) -> str:
    """Cada palabra en su span para animarlas de a una (respeta <b>)."""
    out, dentro = [], False
    for trozo in re.split(r"(<b>|</b>|\s+)", rico(texto)):
        if trozo == "<b>":
            dentro = True
        elif trozo == "</b>":
            dentro = False
        elif trozo and not trozo.isspace():
            out.append(f'<span class="pal">{"<b>" + trozo + "</b>" if dentro else trozo}</span>')
        elif trozo:
            out.append(" ")
    return "".join(out)


def _f(x: float) -> str:
    return f"{x:.3f}".rstrip("0").rstrip(".")


def cuerpo_escena(e: dict, plan: dict, vista: bool = False) -> str:
    t, tipo = e["textos"], e["tipo"]
    dur = e["dur"]
    if tipo in ("marca", "beneficio", "oferta", "lista", "contacto"):
        return _cuerpo_empresa(e, plan, vista)
    if tipo == "portada":
        chips = "".join(f'<span class="chip">{rico(c)}</span>' for c in t.get("chips") or [])
        sub = f'<span class="texto" data-a="sube" data-t="0.7">{rico(t["sub"])}</span>' if t.get("sub") else ""
        inner = ((f'<span class="kicker" data-a="sube" data-t="0.1">{rico(t.get("kicker"))}</span>' if t.get("kicker") else "")
                 + f'<h1 class="titulo" data-a="palabras" data-t="0.3">{_palabras(t.get("titulo"))}</h1>{sub}'
                 + (f'<div class="chips" data-a="sube" data-t="0.9">{chips}</div>' if chips else ""))
        return f'<div class="bloque{" panel" if e.get("abajo") else ""}">{inner}</div>'
    if tipo == "paso":
        return (f'<div class="bloque"><span class="num" data-a="escala" data-t="0.05">{rico(t["num"])}</span>'
                f'<h2 class="titulo mediano" data-a="sube" data-t="0.2">{rico(t["titulo"])}</h2>'
                f'<p class="texto" data-a="sube" data-t="0.45">{rico(t["texto"])}</p></div>')
    if tipo == "puesto":
        return (f'<div class="bloque"><span class="puesto" data-a="escala" data-t="0.05">{rico(t["puesto"])}</span>'
                f'<h2 class="titulo mediano" data-a="sube" data-t="0.3">{rico(t["titulo"])}</h2>'
                f'<p class="texto" data-a="sube" data-t="0.55">{rico(t["texto"])}</p></div>')
    if tipo == "letra":
        linea = float(t.get("linea") or 4)
        filas = "".join(
            f'<span class="linea{" coro" if t.get("coro") else ""}" data-a="karaoke" data-t="{_f(i * linea + 0.05)}" data-d="{_f(linea * 0.9)}" data-sale="no">{rico(l)}</span>'
            for i, l in enumerate(t["lineas"]))
        return (f'<div class="bloque"><span class="kicker" data-a="sube" data-t="0">{rico(t.get("etiqueta"))}</span>'
                f'<div class="letra">{filas}</div></div>')
    if tipo == "capitulo":
        return (f'<div class="bloque"><span class="kicker" data-a="sube" data-t="0.2">{rico(t["kicker"])}</span>'
                f'<h1 class="titulo" data-a="revela" data-t="0.5" data-d="0.9">{rico(t["titulo"])}</h1>'
                f'<span class="lugar" data-a="aparece" data-t="1.3">{rico(t.get("lugar"))}</span></div>')
    if tipo == "narracion":
        lugar = f'<span class="lugar" data-a="aparece" data-t="0.1">{rico(t["lugar"])}</span>' if t.get("lugar") else ""
        d = max(1.0, min(dur - 1.0, len(t["texto"]) / 22))
        return (f'<div class="bloque panel">{lugar}<p class="titulo chico" data-a="maquina" data-t="0.3" data-d="{_f(d)}" '
                f'data-texto="{attr(re.sub(r"<[^>]+>", "", t["texto"]))}"></p></div>')
    if tipo == "dialogo":
        lado = "der" if t.get("lado") == "der" else "izq"
        d = max(0.8, min(dur - 0.8, len(t["texto"]) / 24))
        return (f'<div class="bloque dialogo {lado}"><span class="nombre" data-a="{lado}" data-t="0.05">{rico(t["nombre"])}</span>'
                f'<p class="globo" data-a="maquina" data-t="0.3" data-d="{_f(d)}" data-texto="{attr(re.sub(r"<[^>]+>", "", t["texto"]))}"></p></div>')
    if tipo == "giro":
        return f'<div class="bloque"><h2 class="titulo mediano" data-a="revela" data-t="0.3" data-d="1.1">{rico(t["texto"])}</h2></div>'
    if tipo == "mimica":
        s = int(t.get("segundos") or 8)
        return (f'<div class="bloque"><span class="kicker" data-a="sube" data-t="0">{rico(t["ronda"])} · {rico(t.get("categoria"))}</span>'
                f'<span class="texto" data-a="sube" data-t="0.2">¡Actúa sin hablar!</span>'
                f'<span class="cuenta" data-a="cuenta" data-t="0.4" data-d="{s}" data-desde="{s}"></span>'
                f'<span class="palabra" data-a="revela" data-t="{_f(s + 0.5)}" data-d="0.6">{rico(t["palabra"])}</span></div>')
    if tipo == "pregunta":
        s = int(t.get("segundos") or 6)
        ops = []
        for i, o in enumerate(t["opciones"]):
            ok = i == int(t.get("correcta", 0))
            anim = f'data-a="resalta" data-t="{_f(s + 0.6)}" data-d="0.4"' if ok else f'data-a="apaga" data-t="{_f(s + 0.6)}" data-d="0.4"'
            ops.append(f'<div class="opcion-envoltura" data-a="sube" data-t="{_f(0.5 + i * 0.12)}"><div class="opcion" {anim} data-sale="no"><i>{"ABCD"[i]}</i>{rico(o)}</div></div>')
        return (f'<div class="bloque"><span class="kicker" data-a="sube" data-t="0">{rico(t["num"])}</span>'
                f'<h2 class="titulo chico" data-a="sube" data-t="0.15">{rico(t["pregunta"])}</h2>'
                f'<div class="opciones">{"".join(ops)}</div>'
                f'<span class="cuenta" style="font-size:calc(var(--u)*7);margin-top:calc(var(--u)*3)" data-a="cuenta" data-t="0.6" data-d="{s}" data-desde="{s}"></span></div>')
    if tipo == "cifra":
        antes = f'<span class="precio-antes" data-a="aparece" data-t="0.1">{rico(t["antes"])}</span>' if t.get("antes") else ""
        return (f'<div class="bloque{" panel" if e.get("abajo") else ""}">{antes}<span class="cifra" data-a="contador" data-t="0.2" data-d="1.4" '
                f'data-hasta="{t["valor"]}" data-dec="{int(t.get("dec") or 0)}" data-pre="{attr(t.get("pre"))}" data-suf="{attr(t.get("suf"))}"></span>'
                f'<span class="kicker" style="margin-top:calc(var(--u)*2)" data-a="sube" data-t="0.6">{rico(t.get("etiqueta"))}</span></div>')
    if tipo == "cuenta":
        s = int(t.get("segundos") or 5)
        return (f'<div class="bloque"><span class="kicker" data-a="sube" data-t="0">{rico(t.get("etiqueta"))}</span>'
                f'<span class="cuenta" data-a="cuenta" data-t="0.2" data-d="{s}" data-desde="{s}"></span></div>')
    if tipo == "frase":
        return f'<div class="bloque"><h2 class="titulo" data-a="palabras" data-t="0.15" data-s="0.09">{_palabras(t["texto"])}</h2></div>'
    if tipo == "cita":
        comillas = '<span class="comillas" data-a="escala" data-t="0">“</span>' if t.get("comillas") else ""
        filas = "".join(f'<span class="cita" data-a="palabras" data-t="{_f(0.3 + i * 1.1)}" data-s="0.08" style="display:block">{_palabras(l)}</span>'
                        for i, l in enumerate(t["lineas"]))
        autor = f'<span class="autor" data-a="sube" data-t="{_f(0.6 + len(t["lineas"]) * 1.1)}">{rico(t["autor"])}</span>' if t.get("autor") else ""
        return f'<div class="bloque">{comillas}{filas}{autor}</div>'
    if tipo == "rasgo":
        return (f'<div class="bloque panel"><h2 class="titulo mediano" data-a="sube" data-t="0.1">{rico(t["titulo"])}</h2>'
                + (f'<p class="texto" data-a="sube" data-t="0.35">{rico(t["texto"])}</p>' if t.get("texto") else "") + "</div>")
    if tipo == "cine":
        # Personajes que hablan: el 3D lo dibuja visuales-3d.js (tres «cine»); aquí van los rótulos y los subtítulos,
        # cada línea aparece cuando su personaje empieza a hablar (datos.cine.dialogo[i].ini).
        cine = (e.get("datos") or {}).get("cine") or {}
        dialogo = cine.get("dialogo") or []
        arriba = ""
        if t.get("kicker") or t.get("titulo"):
            # Banda suave en el 15 % de arriba; el título de la primera escena se va a los ~2,5 s (no tapa la pizarra).
            primera = bool(plan.get("escenas")) and plan["escenas"][0] is e
            oculta = f' data-oculta="{_f(CINE_TITULO_HASTA)}"' if primera and dur > CINE_TITULO_HASTA + 0.6 else ""
            arriba = (f'<div class="cine-arriba"{oculta}>' + (f'<span class="kicker" data-a="sube" data-t="0.1">{rico(t["kicker"])}</span>' if t.get("kicker") else "")
                      + (f'<h2 class="titulo cine-titulo" data-a="palabras" data-t="0.25">{_palabras(t["titulo"])}</h2>' if t.get("titulo") else "")
                      + "</div>")
        extra, lado = "", ""
        if t.get("cifra"):
            extra += f'<span class="cifra cine-cifra" data-a="escala" data-t="0.2">{rico(t["cifra"])}</span>'
        if t.get("vinetas"):
            # Columna en el tercio contrario a quien habla (datos.cine.overlay.lado, que también corre el encuadre).
            lado = (cine.get("overlay") or {}).get("lado")
            lado = f' cine-lado cine-lado-{lado if lado in ("izq", "der") else "der"}'
            extra += '<ul class="cine-vinetas">' + "".join(
                f'<li data-a="sube" data-t="{_f(0.4 + i * 0.35)}">{rico(v)}</li>' for i, v in enumerate(t["vinetas"])) + "</ul>"
        lineas = []
        for k, sub in enumerate(t.get("subtitulos") or []):
            nombre, _, texto = str(sub).partition(": ")
            ini = float(dialogo[k].get("ini", 0.35)) if k < len(dialogo) else 0.35 + k * 1.5
            lineas.append(f'<p class="cine-sub" data-a="aparece" data-t="{_f(max(0.05, ini - 0.1))}" data-d="0.2">'
                          f'<span class="nombre">{rico(nombre)}</span> {rico(texto)}</p>')
        rotulo = f'<span class="lugar" data-a="aparece" data-t="0.05">{rico(t["rotulo"])}</span>' if t.get("rotulo") else ""
        url = f'<span class="url" data-a="escala" data-t="0.6">{rico(t["url"])}</span>' if t.get("url") else ""
        panel = f'<div class="bloque panel cine-panel">{rotulo}{"".join(lineas)}{url}</div>' if (lineas or rotulo or url) else ""
        return f'{arriba}<div class="bloque cine-medio{lado}">{extra}</div>{panel}' if extra else f"{arriba}{panel}"
    if tipo == "cierre":
        url = f'<span class="url" data-a="escala" data-t="0.8">{rico(t["url"])}</span>' if t.get("url") else ""
        texto = f'<p class="texto" data-a="sube" data-t="0.45">{rico(t["texto"])}</p>' if t.get("texto") else ""
        titulo = f'<h2 class="titulo" data-a="palabras" data-t="0.15">{_palabras(t["titulo"])}</h2>' if t.get("titulo") else ""
        return f'<div class="bloque{" panel" if e.get("abajo") else ""}">{titulo}{texto}{url}</div>'
    raise ValueError(f"tipo de escena desconocido: {tipo}")


# ── Anuncio de empresa («Tu empresa», empresa.py) ─────────────────────────────
# Cajas donde entra el logo, por formato (ancho × alto en px). El logo se ajusta dentro sin deformarse: la medida
# sale de su proporción, y un PNG nunca se agranda más de 1,25 × su tamaño (para que no se vea borroso).
CAJA_LOGO = {"grande": {"vertical": (660, 400), "horizontal": (640, 340), "cuadrado": (520, 260)},
             "chico": {"vertical": (420, 180), "horizontal": (380, 150), "cuadrado": (300, 110)}}
# Lado del QR en pantalla (px): sale en módulos enteros para que cada cuadrito quede nítido.
LADO_QR = {"vertical": 360, "horizontal": 380, "cuadrado": 260}
ICONOS = {
    "whatsapp": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9.5 9.5c.3 2 2 3.7 4 4l1-1.2 2 .9c-.2 1.3-1.3 2-2.6 1.8-3-.5-5.4-2.9-5.9-5.9C7.8 7.8 8.5 6.7 9.8 6.5l.9 2z"/></svg>',
    "web": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>',
    "direccion": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    "check": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
}


def logo_medida(ficha: dict, formato: str, tam: str) -> tuple[int, int]:
    bw, bh = CAJA_LOGO[tam].get(formato, CAJA_LOGO[tam]["vertical"])
    r = float(ficha.get("proporcion") or 1) or 1.0
    w = min(bw, bh * r)
    h = w / r
    if ficha.get("tipo") != "svg":
        k = min(1.0, float(ficha.get("ancho") or w) * 1.25 / w, float(ficha.get("alto") or h) * 1.25 / h)
        w, h = w * k, h * k
    return round(w), round(h)


def _logo(plan: dict, tam: str, vista: bool, t: float) -> str:
    from backlot.local import empresa
    emp = plan.get("empresa") or {}
    f = emp.get("logo_ficha")
    if not f:
        return ""
    w, h = logo_medida(f, plan["formato"], tam)
    pad = round(max(22, min(w, h) * (0.16 if tam == "grande" else 0.13)))
    return (f'<div class="logo-placa logo-{tam}" style="--placa:{attr(f["placa"])};padding:{pad}px" data-a="escala" data-t="{_f(t)}">'
            f'<img src="{attr(empresa.url_logo(f, vista))}" alt="Logo de {attr(emp.get("nombre"))}" width="{w}" height="{h}" '
            f'style="width:{w}px;height:{h}px" /></div>')


def qr_medida(url: str, formato: str) -> tuple[int, int]:
    """(px por módulo, lado en px) para que el QR ocupe cerca de LADO_QR con módulos enteros."""
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M
    q = qrcode.QRCode(error_correction=ERROR_CORRECT_M, border=4)
    q.add_data(url)
    q.make(fit=True)
    n = q.modules_count + 8
    k = max(5, round(LADO_QR.get(formato, 360) / n))
    return k, n * k


def qr_png(url: str, formato: str) -> bytes:
    import io as _io
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M
    k, _ = qr_medida(url, formato)
    q = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=k, border=4)
    q.add_data(url)
    q.make(fit=True)
    buf = _io.BytesIO()
    q.make_image(fill_color=(17, 17, 17), back_color=(255, 255, 255)).convert("RGB").save(buf, format="PNG")
    return buf.getvalue()


def _cuerpo_empresa(e: dict, plan: dict, vista: bool) -> str:
    t, tipo = e["textos"], e["tipo"]
    panel = " panel" if e.get("abajo") else ""
    if tipo == "marca":
        logo = _logo(plan, "grande", vista, 0.1)
        kicker = f'<span class="kicker" data-a="sube" data-t="0.55">{rico(t["rubro"])}</span>' if t.get("rubro") else ""
        nombre = (f'<h1 class="titulo{" chico" if logo else ""} marca-nombre" data-a="palabras" data-t="0.4">{_palabras(t["nombre"])}</h1>'
                  if t.get("nombre") else "")
        extra = f'<h2 class="titulo mediano marca-gancho" data-a="palabras" data-t="1.0">{_palabras(t["titulo"])}</h2>' if t.get("titulo") else ""
        return f'<div class="bloque marca-apertura">{logo}{nombre}{kicker}{extra}</div>'
    if tipo == "beneficio":
        num = f'<span class="kicker ben-num" data-a="sube" data-t="0.55">{rico(t["num"])}</span>' if t.get("num") else ""
        return (f'<div class="bloque{panel}"><span class="check-grande" data-a="escala" data-t="0.05">{ICONOS["check"]}</span>'
                f'<h2 class="titulo" data-a="palabras" data-t="0.2" data-s="0.08">{_palabras(t["texto"])}</h2>{num}</div>')
    if tipo == "oferta":
        return (f'<div class="bloque{panel}"><span class="sello" data-a="escala" data-t="0.05">{rico(t["etiqueta"])}</span>'
                f'<h2 class="titulo oferta-texto" data-a="palabras" data-t="0.3" data-s="0.08">{_palabras(t["texto"])}</h2></div>')
    if tipo == "lista":
        items = "".join(f'<li data-a="sube" data-t="{_f(0.35 + i * 0.4)}"><span class="check">{ICONOS["check"]}</span><span>{rico(x)}</span></li>'
                        for i, x in enumerate(t.get("items") or []))
        titulo = f'<span class="kicker" data-a="sube" data-t="0">{rico(t["titulo"])}</span>' if t.get("titulo") else ""
        return f'<div class="bloque{panel}">{titulo}<ul class="lista-ben">{items}</ul></div>'
    # contacto: logo, llamada a la acción, datos y QR
    filas = []
    for i, (k, etq) in enumerate((("whatsapp", "WhatsApp"), ("web", "Web"), ("direccion", "Dirección"))):
        if t.get(k):
            filas.append(f'<li data-a="sube" data-t="{_f(0.7 + len(filas) * 0.18)}"><span class="ico">{ICONOS[k]}</span>'
                         f'<span class="dato"><small>{etq}</small>{rico(t[k])}</span></li>')
    qr = ""
    destino = ((e.get("datos") or {}).get("qr") or {}).get("url")
    if destino:
        k, lado = qr_medida(destino, plan["formato"])
        src = ("data:image/png;base64," + __import__("base64").b64encode(qr_png(destino, plan["formato"])).decode()) if vista else "assets/marca/qr.png"
        pie = f'<figcaption>{rico(t["qr_texto"])}</figcaption>' if t.get("qr_texto") else ""
        qr = (f'<figure class="qr-tarjeta" data-a="escala" data-t="1.0"><img src="{attr(src)}" alt="Código QR" width="{lado}" height="{lado}" '
              f'style="width:{lado}px;height:{lado}px" />{pie}</figure>')
    texto = (_logo(plan, "chico", vista, 0.05) + f'<h2 class="titulo mediano" data-a="palabras" data-t="0.3">{_palabras(t["titulo"])}</h2>'
             + (f'<ul class="contacto-filas">{"".join(filas)}</ul>' if filas else ""))
    return f'<div class="bloque contacto{" con-qr" if qr else ""}"><div class="contacto-texto">{texto}</div>{qr}</div>'


# Aparece el nombre de la empresa arriba entre la apertura y el cierre (en esas dos ya está el logo).
MARCA_JS = """
      (function (tl, ini, fin) {
        var el = document.getElementById("marca");
        if (!el) return;
        tl.set(el, { opacity: 0 }, 0);
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.4, immediateRender: false }, ini);
        tl.fromTo(el, { opacity: 1 }, { opacity: 0, duration: 0.3, immediateRender: false }, Math.max(ini + 0.5, fin - 0.3));
      })(window.__timelines["main"], %s, %s);"""

CSS_EMPRESA = """
.est--cuadrado .escena { padding: calc(var(--u) * 9) calc(var(--u) * 8); }
.est--cuadrado .titulo { font-size: calc(var(--u) * 7.2); }
.est--cuadrado .titulo.mediano { font-size: calc(var(--u) * 5.6); }
.logo-placa { display: inline-flex; justify-content: center; align-items: center; background: var(--placa, #fff);
  border-radius: calc(var(--u) * 3.2); box-shadow: 0 0 0 calc(var(--u) * 0.25) color-mix(in srgb, var(--tinta) 10%, transparent),
  0 calc(var(--u) * 2.4) calc(var(--u) * 7) rgba(0, 0, 0, 0.22); }
.logo-placa img { display: block; object-fit: contain; max-width: none; }
.logo-grande { margin: 0 auto calc(var(--u) * 5); }
.logo-chico { margin: 0 auto calc(var(--u) * 3.4); }
.marca-nombre { margin-top: calc(var(--u) * 0.5); }
.marca-apertura .kicker { margin: calc(var(--u) * 2) 0 0; color: var(--suave); }
.marca-gancho { margin-top: calc(var(--u) * 4); }
.check-grande { display: inline-flex; justify-content: center; align-items: center; width: calc(var(--u) * 12); height: calc(var(--u) * 12);
  margin: 0 auto calc(var(--u) * 4); border-radius: 50%; background: var(--acento); color: var(--claro); }
.check-grande svg, .lista-ben .check svg { width: 62%; height: 62%; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.ben-num { margin: calc(var(--u) * 3.4) 0 0; color: var(--suave); }
.sello { display: inline-block; margin-bottom: calc(var(--u) * 3.4); padding: calc(var(--u) * 1.2) calc(var(--u) * 3.4);
  border-radius: calc(var(--u) * 6); background: var(--acento); color: var(--claro); font-weight: 700; font-size: calc(var(--u) * 3);
  letter-spacing: 0.16em; }
.oferta-texto { font-size: calc(var(--u) * 7.8); }
.lista-ben { list-style: none; display: flex; flex-direction: column; gap: calc(var(--u) * 2.6); width: 100%; margin-top: calc(var(--u) * 1.6); }
.lista-ben li { display: flex; align-items: center; gap: calc(var(--u) * 3); padding: calc(var(--u) * 2.8) calc(var(--u) * 3.6);
  border-radius: calc(var(--u) * 2.6); background: color-mix(in srgb, var(--fondo) 88%, transparent); color: var(--tinta);
  box-shadow: 0 calc(var(--u) * 1) calc(var(--u) * 4) rgba(0, 0, 0, 0.12);
  font-family: "JMD Archivo", sans-serif; font-size: calc(var(--u) * 4.6); line-height: 1.12; text-align: left; }
.lista-ben .check { flex: none; display: inline-flex; justify-content: center; align-items: center; width: calc(var(--u) * 7.4);
  height: calc(var(--u) * 7.4); border-radius: 50%; background: var(--acento); color: var(--claro); }
.contacto { display: flex; flex-direction: column; align-items: center; }
.contacto-texto { width: 100%; }
.contacto-filas { list-style: none; display: inline-flex; flex-direction: column; align-items: flex-start; gap: calc(var(--u) * 2.2);
  margin-top: calc(var(--u) * 3.6); }
.contacto-filas li { display: flex; align-items: center; gap: calc(var(--u) * 2); text-align: left; color: var(--tinta); }
.contacto-filas .ico { flex: none; display: inline-flex; width: calc(var(--u) * 7.4); height: calc(var(--u) * 7.4); padding: calc(var(--u) * 1.5);
  border-radius: 50%; background: color-mix(in srgb, var(--acento) 18%, transparent); color: var(--acento); }
.contacto-filas .ico svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.contacto-filas .dato { display: flex; flex-direction: column; font-weight: 700; font-size: calc(var(--u) * 4.4); line-height: 1.12; }
.contacto-filas small { font-size: calc(var(--u) * 2.3); letter-spacing: 0.12em; text-transform: uppercase; color: var(--suave); font-weight: 700; }
.qr-tarjeta { margin: calc(var(--u) * 4) auto 0; padding: calc(var(--u) * 1.6); border-radius: calc(var(--u) * 2.4); background: #fff;
  box-shadow: 0 calc(var(--u) * 1.6) calc(var(--u) * 5) rgba(0, 0, 0, 0.22); display: flex; flex-direction: column; align-items: center; }
.qr-tarjeta img { display: block; image-rendering: pixelated; }
.qr-tarjeta figcaption { margin-top: calc(var(--u) * 0.6); padding-bottom: calc(var(--u) * 0.6); font-weight: 700; font-size: calc(var(--u) * 2.9); color: #111; }
.est--horizontal .contacto.con-qr, .est--cuadrado .contacto.con-qr { flex-direction: row; justify-content: center; gap: calc(var(--u) * 8); }
.est--horizontal .contacto.con-qr .contacto-texto, .est--cuadrado .contacto.con-qr .contacto-texto { width: auto; max-width: 58%; text-align: left; }
.est--horizontal .contacto.con-qr .logo-placa, .est--cuadrado .contacto.con-qr .logo-placa { margin-left: 0; }
.est--horizontal .contacto.con-qr .contacto-filas, .est--cuadrado .contacto.con-qr .contacto-filas { align-items: flex-start; }
.est--horizontal .contacto.con-qr .qr-tarjeta, .est--cuadrado .contacto.con-qr .qr-tarjeta { margin: 0; }
.est--cuadrado .contacto-filas .dato { font-size: calc(var(--u) * 3.4); }
.est--cuadrado .contacto-filas .ico { width: calc(var(--u) * 6); height: calc(var(--u) * 6); }
.est--cuadrado .logo-grande { margin-bottom: calc(var(--u) * 3.4); }
.est-marca.solo-nombre { justify-content: center; }
"""


# El título de la primera escena de cine se va a los ~2,5 s: en el aula caía encima del texto de la pizarra.
CINE_TITULO_HASTA = 2.2

CSS_EXTRA = """
.opcion-envoltura { display: block; }
/* Cine: rótulo arriba, subtítulos abajo (el centro queda libre para los personajes). El rótulo va en una banda suave
   dentro del 15 % de arriba del cuadro: kicker y un título mediano, no el titular grande. */
.cine-arriba { position: absolute; top: 0; left: 0; right: 0; max-height: 15%; overflow: hidden; text-align: center;
  padding: calc(var(--u) * 2.4) calc(var(--u) * 7) calc(var(--u) * 3.6);
  background: linear-gradient(to bottom, color-mix(in srgb, var(--fondo) 80%, transparent) 0%, color-mix(in srgb, var(--fondo) 55%, transparent) 55%, transparent 100%); }
.cine-arriba .kicker { font-size: calc(var(--u) * 2); margin-bottom: calc(var(--u) * 0.8); }
.cine-arriba .cine-titulo { font-size: calc(var(--u) * 4.2); line-height: 1.06; }
.cine-medio { margin-bottom: auto; margin-top: calc(var(--u) * 26); }
/* Viñetas en una columna del tercio contrario a quien habla (datos.cine.overlay.lado), a la altura del cuerpo, no de la cara. */
.cine-medio.cine-lado { position: absolute; top: 40%; margin: 0; width: calc(100% / 3 - var(--u) * 5); max-width: none; }
.cine-lado-der { right: calc(var(--u) * 5); }
.cine-lado-izq { left: calc(var(--u) * 5); }
.cine-lado .cine-vinetas { width: 100%; align-items: stretch; }
.cine-lado .cine-vinetas li { text-align: left; font-size: calc(var(--u) * 2.7); }
.cine-panel { padding: calc(var(--u) * 2.6) calc(var(--u) * 4); text-align: left; }
.cine-sub { display: block; margin: calc(var(--u) * 0.8) 0 0; font-size: calc(var(--u) * 3.2); line-height: 1.3; color: var(--tinta); }
.cine-sub .nombre { font-size: calc(var(--u) * 2.1); padding: calc(var(--u) * 0.5) calc(var(--u) * 1.6); margin-right: calc(var(--u) * 1); vertical-align: 0.15em; }
.cine-vinetas { list-style: none; margin: 0 auto; padding: 0; display: flex; flex-direction: column; gap: calc(var(--u) * 1.4); width: max-content; max-width: 100%; }
.cine-vinetas li { padding: calc(var(--u) * 1.2) calc(var(--u) * 3); border-radius: calc(var(--u) * 1.6); background: color-mix(in srgb, var(--fondo) 85%, transparent); color: var(--tinta); font-size: calc(var(--u) * 3); font-weight: 700; }
.cine-cifra { display: block; font-family: "JMD Archivo", sans-serif; font-size: calc(var(--u) * 14); color: var(--acento); text-align: center; }
"""


def _enlazar(origen: str, destino: str) -> None:
    """Hard link when both are on the same volume; plain copy otherwise. Skips files already there."""
    if os.path.exists(destino):
        if os.path.samefile(origen, destino) or os.path.getsize(origen) == os.path.getsize(destino):
            return
        os.remove(destino)
    try:
        os.link(origen, destino)
    except OSError:
        shutil.copy2(origen, destino)


def construir(plan: dict, workspace: Path, audio: dict | None = None) -> Path:
    """Copia la plantilla (si falta) y escribe index.html desde el plan."""
    if plan.get("familia") == "editorial":  # el anuncio editorial trae su propia plantilla (backlot/local/editorial.py)
        from backlot.local import editorial
        return editorial.construir(plan, workspace)
    workspace.mkdir(parents=True, exist_ok=True)
    for sub in ("assets/lib", "assets/fonts", "assets/js", "assets/css"):
        # Recursive copy: three's addons (assets/lib/addons/**) live in subfolders and the 3D modules import them.
        shutil.copytree(PLANTILLA / sub, workspace / sub, dirs_exist_ok=True)
    # Heavy binary resources (HDRI, 3D models, textures, LUTs): hard links, so a project costs no extra disk.
    for sub in ("assets/hdri", "assets/modelos", "assets/tex", "assets/lut"):
        if (PLANTILLA / sub).is_dir():
            shutil.copytree(PLANTILLA / sub, workspace / sub, dirs_exist_ok=True, copy_function=_enlazar)
    shutil.copy2(PLANTILLA / "hyperframes.json", workspace / "hyperframes.json")
    if plan.get("empresa"):  # logo y QR de la empresa dentro del proyecto
        from backlot.local import empresa
        empresa.copiar_a(plan, workspace)
        for e in plan["escenas"]:
            destino = ((e.get("datos") or {}).get("qr") or {}).get("url")
            if destino:
                (workspace / "assets" / "marca" / "qr.png").write_bytes(qr_png(destino, plan["formato"]))
    salida = workspace / "index.html"
    salida.write_text(documento(plan, audio), encoding="utf-8")
    return salida


def _precarga(sellos: dict[str, str]) -> list[str]:
    """three.js, the addons the template imports directly and every template module (versioned), for modulepreload."""
    import re as _re
    raiz = PLANTILLA / "assets" / "js"
    addons = set()
    for f in raiz.rglob("*.js"):
        addons.update(_re.findall(r"three/addons/([A-Za-z0-9_/.-]+\.js)", f.read_text(encoding="utf-8", errors="ignore")))
    return (["assets/lib/three.module.min.js"] + [f"assets/lib/addons/{a}" for a in sorted(addons)
            if (PLANTILLA / "assets" / "lib" / "addons" / a).is_file()] + list(sellos.values()))


def _sellos_js() -> dict[str, str]:
    """assets/js/<archivo> con ?v=<fecha y tamaño> para la vista en vivo. La plantilla cambia con
    el servidor andando y el navegador guardaba los .js viejos: con la URL nueva los vuelve a pedir."""
    sellos = {}
    raiz = PLANTILLA / "assets" / "js"
    for f in sorted(raiz.rglob("*.js")):           # también las subcarpetas (piezas/): si no, la vista usaba piezas viejas
        st = f.stat()
        rel = f.relative_to(raiz).as_posix()
        sellos[rel] = f"assets/js/{rel}?v={st.st_mtime_ns:x}{st.st_size:x}"
    return sellos


def documento(plan: dict, audio: dict | None = None, vista: bool = False) -> str:
    """index.html de la composición. Con vista=True sirve para verla en vivo en el navegador:
    toma las librerías de /local-plantilla/ y trae un reproductor en bucle (sin HyperFrames)."""
    W, H, D = plan["ancho"], plan["alto"], plan["duracion"]
    usa3d = any(e.get("tres") for e in plan["escenas"])
    p = plan["paleta"]
    variables = ";".join(f"--{k}:{v}" for k, v in p.items())
    escenas_html = []
    for i, e in enumerate(plan["escenas"]):
        clase = "escena" + (" abajo" if e.get("abajo") else "")
        if e["tipo"] == "mimica":
            clase += " arriba" if plan["formato"] == "vertical" else " lado"
        escenas_html.append(
            f'<section id="esc-{e["id"]}" class="clip {clase}" data-start="{_f(e["inicio"])}" data-duration="{_f(e["dur"])}" '
            f'data-track-index="1">{cuerpo_escena(e, plan, vista)}</section>')
    audio = audio or {}
    pistas = []
    if audio.get("musica"):
        vol = 0.16 if audio.get("voces") else 0.42
        pistas.append(f'<audio id="musica" class="clip" src="{attr(audio["musica"])}" data-start="0" data-duration="{_f(D)}" '
                      f'data-track-index="4" data-volume="{vol}"></audio>')
    for j, v in enumerate(audio.get("voces") or []):
        pistas.append(f'<audio id="voz-{j}" class="clip" src="{attr(v["src"])}" data-start="{_f(v["inicio"])}" '
                      f'data-duration="{_f(v["dur"])}" data-track-index="5" data-volume="1"></audio>')
    plan_js = {k: plan[k] for k in ("titulo", "titulo_corto", "formato", "ancho", "alto", "fps", "duracion", "paleta", "bpm")}
    plan_js["usa3d"] = usa3d
    # The 3D scenery reads the story's epoch (period Bible stories never get modern props). Plans built
    # before 22-11-2026 only carry it here, not in each shot's graph.
    # Only story plans carry «puesta»; the JS reads its mere presence as «this is a story».
    plan_js["idea"] = plan.get("idea")
    if plan.get("puesta"):
        plan_js["puesta"] = {"epoca": plan["puesta"].get("epoca")}
    # High quality only in the real render: the live preview always stays in its cheap level.
    if plan.get("calidad") == "alta" and not vista:
        plan_js["calidad"] = "alta"
    plan_js["escenas"] = [{k: e[k] for k in ("id", "tipo", "inicio", "dur", "p5", "tres", "datos", "semilla")} for e in plan["escenas"]]
    ficha = (plan.get("empresa") or {}).get("logo_ficha")
    if vista and ficha:  # en la vista el logo de la caja 3D sale del servidor, no del workspace
        for x in plan_js["escenas"]:
            if (x.get("datos") or {}).get("logo3d"):
                x["datos"] = {**x["datos"], "logo3d": f"{PREFIJO}/api/local/empresa/logo/{ficha['id']}.png"}
    plan_json = json.dumps(plan_js, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    css = (PLANTILLA / "assets" / "css" / "estudio.css").read_text(encoding="utf-8") + CSS_EXTRA + CSS_EMPRESA
    emp = plan.get("empresa")
    if emp:
        marca = f'<header id="marca" class="est-marca solo-nombre"><span>{rico(emp.get("nombre"))}</span></header>'
    else:
        marca = (f'<header id="marca" class="est-marca"><span>{rico(plan.get("idea_nombre", ""))}</span><b>{rico(plan["marca"])}</b></header>'
                 if plan.get("marca") else '<header id="marca" class="est-marca"></header>')
    # El render de HyperFrames usa las rutas tal cual; la vista en vivo, versionadas.
    sellos = _sellos_js() if vista else {}
    js = lambda nombre: sellos.get(nombre, f"assets/js/{nombre}")  # noqa: E731
    tres = ""
    if usa3d:
        imports = {"three": "./assets/lib/three.module.min.js", "three/addons/": "./assets/lib/addons/"}
        # Los módulos se importan entre sí con rutas relativas (./nucleo-3d.js): el importmap
        # les pone el mismo ?v= a todos, así cada uno sigue siendo una sola instancia.
        imports.update({f"./assets/js/{n}": f"./{u}" for n, u in sellos.items()})
        tres = (f'\n    <script type="importmap">{json.dumps({"imports": imports}, separators=(",", ":"))}</script>'
                f'\n    <script type="module" src="{js("visuales-3d.js")}"></script>')
        if vista and PREFIJO:
            # Served over the internet (student version): announce every module up front. Without this the browser
            # discovers ~45 imports one after another, a round trip each, before the 3D can start (~30 s seen live).
            # After the import map (a module fetched before it makes the browser ignore the map: «three» stops resolving).
            mapa, _, modulo = tres.rpartition("\n    <script type=\"module\"")
            tres = mapa + "".join(f'\n    <link rel="modulepreload" href="{h}" />' for h in _precarga(sellos)) + "\n    <script type=\"module\"" + modulo
    base = cabeza_vista = reproductor = ""
    if vista:
        base = f'\n    <base href="{PREFIJO}/local-plantilla/" />'
        cabeza_vista = f"""
    <link rel="icon" href="data:," />
    <style>html, body {{ width: {W}px; height: {H}px; background: transparent; }}</style>
    <script>window.__timelines = {{}}; window.__hf = {{ buildReady: {{}} }};</script>"""
        reproductor = VISTA_REPRODUCTOR
    oculta = OCULTA_JS if any("data-oculta=" in s for s in escenas_html) else ""
    if emp and len(plan["escenas"]) > 2:
        oculta += MARCA_JS % (_f(plan["escenas"][1]["inicio"]), _f(plan["escenas"][-1]["inicio"]))
    doc = f"""<!doctype html>
<html lang="es">
  <head>{base}
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <meta name="generator" content="Backlot Local (estudio-local)" />
    <title>{html.escape(plan["titulo"])}</title>{cabeza_vista}
    <script src="assets/lib/gsap.min.js"></script>
    <script src="assets/lib/p5.min.js"></script>
    <style>
{css}
    </style>
  </head>
  <body>
    <div id="root" class="est est--{plan["formato"]}" style="{variables}" data-composition-id="main" data-start="0" data-duration="{_f(D)}" data-fps="{plan["fps"]}" data-width="{W}" data-height="{H}">
      <div class="est-fondo"></div>
      <div id="lienzo" class="est-lienzo" data-layout-ignore></div>
      {'<canvas id="tres" class="est-tres" data-layout-ignore></canvas>' if usa3d else ''}
      {marca}
      {chr(10).join("      " + s for s in escenas_html).strip()}
      <div class="est-barra"><span id="barra-relleno" class="est-barra-relleno"></span></div>
      {chr(10).join("      " + s for s in pistas).strip()}
    </div>
    <script src="{js("estudio-runtime.js")}"></script>
    <script src="{js("visuales-p5.js")}"></script>
    <script>
      window.__ESTUDIO_PLAN = {plan_json};
      window.__timelines["main"] = ESTUDIO.construir(window.__ESTUDIO_PLAN);{oculta}
    </script>{tres}{reproductor}
  </body>
</html>
"""
    return doc


# Rótulos que se van antes que su escena (data-oculta = segundos desde que empieza): un fundido más en la misma línea de
# tiempo, así que se ve igual al buscar cualquier cuadro. Va sobre el contenedor, no sobre lo que anima el runtime.
OCULTA_JS = """
      (function (tl) {
        document.querySelectorAll("[data-oculta]").forEach(function (el) {
          var esc = el.closest(".clip"), ini = parseFloat(esc.getAttribute("data-start"));
          tl.fromTo(el, { opacity: 1 }, { opacity: 0, duration: 0.35, ease: "power2.in", immediateRender: false },
            ini + parseFloat(el.getAttribute("data-oculta")));
        });
      })(window.__timelines["main"]);"""


# Reproductor de la vista previa: hace lo mínimo que hace HyperFrames al reproducir
# (mostrar cada escena en su tramo y mover la línea de tiempo) y repite en bucle.
VISTA_REPRODUCTOR = """
    <script>
      (function () {
        var tl = window.__timelines.main;
        if (!tl) return;
        var clips = Array.prototype.slice.call(document.querySelectorAll(".clip[data-start]"));
        var D = parseFloat(document.getElementById("root").getAttribute("data-duration")) || tl.duration();
        var pausado = false;
        window.addEventListener("message", function (e) {
          if (e.data === "pausa") pausado = true;
          if (e.data === "sigue") pausado = false;
        });
        function mostrar(t) {
          clips.forEach(function (n) {
            var s = parseFloat(n.getAttribute("data-start")), d = parseFloat(n.getAttribute("data-duration"));
            n.style.visibility = t >= s && t < s + d ? "visible" : "hidden";
          });
        }
        var listos = Object.keys(window.__hf.buildReady).map(function (k) { return window.__hf.buildReady[k]; });
        Promise.all(listos).then(function () {
          var inicio = performance.now(), visto = 0;
          (function paso(ahora) {
            if (!pausado) {
              var t = ((ahora - inicio) / 1000) % D;
              tl.seek(t, false);
              mostrar(t);
              visto = t;
            } else {
              inicio = ahora - visto * 1000;
            }
            requestAnimationFrame(paso);
          })(performance.now());
        });
      })();
    </script>"""
