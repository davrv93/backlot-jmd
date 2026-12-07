"""«Tu empresa» en Backlot Local: datos del negocio → anuncio. Sin render ni red: corre en segundos.
    .venv/bin/python -m pytest tests/backlot/test_empresa.py
"""

from __future__ import annotations

import io
import json
import re
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

from backlot.local import armado, empresa, guion, plantilla

COMPLETA = {
    "nombre": "Panadería La Espiga", "rubro": "Panadería artesanal", "producto": "pan de masa madre y pasteles",
    "oferta": "2x1 en pan de yema los domingos", "beneficios": ["Horneado cada mañana", "Masa madre natural", "Pedidos para cumpleaños"],
    "publico": "familias del barrio", "whatsapp": "987 654 321", "web": "laespiga.pe", "direccion": "Jr. Las Flores 245, Surco",
    "color1": "#7a4018", "color2": "#e0a526", "tono": "cercano", "cta": "",
}
MINIMA = {"nombre": "Ferretería El Tornillo", "producto": "herramientas"}
# Lo que traen las ideas del catálogo como texto de partida: con datos de empresa no puede aparecer (serían afirmaciones inventadas).
DE_FABRICA = ["Calidad que se nota", "Precio justo", "Entrega rápida", "Experiencia comprobada", "Respuesta en 24 h",
              "Certificado al terminar", "Regalos por apertura", "Precios de estreno", "Stock limitado", "Solo por esta semana",
              "a tu medida", "Cliente feliz"]


def plan(datos: dict, semilla: int = 0, idea: str | None = "pro-producto", **mas) -> dict:
    return armado.plan_con_ajustes("anuncio de mi negocio", idea, 0, {"empresa": datos, "version_empresa": semilla, **mas})


def visibles(p: dict) -> list[str]:
    """Todo el texto que sale en pantalla o en la voz."""
    out = []
    for e in p["escenas"]:
        for v in e["textos"].values():
            if isinstance(v, str):
                out.append(v)
            elif isinstance(v, list):
                out += [x for x in v if isinstance(x, str)]
        out.append(e.get("voz") or "")
    return out


def logo_png(colores=((122, 64, 24), (224, 165, 38)), tam=(900, 300), fondo=None) -> bytes:
    im = Image.new("RGBA" if fondo is None else "RGB", tam, (0, 0, 0, 0) if fondo is None else fondo)
    d = ImageDraw.Draw(im)
    d.ellipse((20, 20, 280, 280), fill=colores[0])
    d.rectangle((330, 90, 860, 200), fill=colores[1])
    buf = io.BytesIO()
    im.save(buf, format="PNG" if fondo is None else "JPEG", quality=95)
    return buf.getvalue()


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self._antes = empresa.LOGOS
        empresa.LOGOS = Path(self._tmp.name) / "logos"

    def tearDown(self):
        empresa.LOGOS = self._antes
        self._tmp.cleanup()


class DatosEnElPlan(Base):
    def test_los_datos_llegan_al_plan_y_al_guion(self):
        p = plan(COMPLETA)
        self.assertEqual(p["empresa"]["nombre"], "Panadería La Espiga")
        texto = " ".join(guion.plano(x) for x in visibles(p))
        for parte in ("Panadería La Espiga", "pan de masa madre y pasteles", "2x1 en pan de yema los domingos", "familias del barrio",
                      *COMPLETA["beneficios"], "+51 987 654 321", "laespiga.pe", "Jr. Las Flores 245, Surco"):
            self.assertIn(parte, texto)
        tipos = [e["tipo"] for e in p["escenas"]]
        self.assertEqual(tipos[0], "marca")
        self.assertEqual(tipos[-1], "contacto")
        self.assertEqual(p["escenas"][-1]["datos"]["qr"]["url"], "https://wa.me/51987654321")  # WhatsApp primero
        self.assertEqual(p["calidad"], "alta")
        self.assertEqual((p["ancho"], p["alto"]), (1080, 1920))

    def test_qr_a_la_web_si_no_hay_whatsapp(self):
        p = plan({**COMPLETA, "whatsapp": ""})
        self.assertEqual(p["escenas"][-1]["datos"]["qr"]["url"], "https://laespiga.pe")
        self.assertEqual(p["escenas"][-1]["textos"]["qr_texto"], "Escanea y visítanos")

    def test_solo_anuncios(self):
        self.assertFalse(armado.con_empresa({"empresa": COMPLETA}, "tut-receta"))
        self.assertTrue(armado.con_empresa({"empresa": COMPLETA}, None))  # texto libre
        self.assertFalse(armado.con_empresa({"empresa": {"nombre": "X"}}, "pro-producto"))  # falta lo que vende
        p = armado.plan_con_ajustes("tutorial de cómo preparar pan", "tut-receta", 0, {"empresa": COMPLETA})
        self.assertNotIn("empresa", p)

    def test_formatos_vertical_horizontal_y_cuadrado(self):
        self.assertEqual(guion.FORMATOS["cuadrado"], (1080, 1080))
        for f, medida in guion.FORMATOS.items():
            p = plan(COMPLETA, formato=f)
            self.assertEqual((p["formato"], p["ancho"], p["alto"]), (f, *medida))
            self.assertIn(f"est--{f}", plantilla.documento(p))

    def test_calidad_se_puede_bajar(self):
        self.assertEqual(plan(COMPLETA, calidad="normal")["calidad"], "normal")


class LogoYPaleta(Base):
    def test_logo_png_colores_placa_y_sin_deformar(self):
        ficha = empresa.guardar_logo(logo_png())
        self.assertEqual(set(ficha["colores"][:2]), {"#7a4018", "#e0a526"})
        self.assertEqual(ficha["placa"], "#ffffff")  # logo oscuro y transparente → placa blanca
        self.assertAlmostEqual(ficha["proporcion"], ficha["ancho"] / ficha["alto"], places=3)
        p = plan({**COMPLETA, "logo": ficha["id"], "color1": "", "color2": ""})
        # Sin colores elegidos, la paleta sale del logo.
        self.assertEqual(p["paleta"]["acento"], empresa.paleta(*ficha["colores"][:2], "claro")["acento"])
        self.assertEqual(p["paleta"]["acento2"], empresa.paleta(*ficha["colores"][:2], "claro")["acento2"])
        html = plantilla.documento(p)
        imgs = re.findall(r'<img src="assets/marca/logo\.png"[^>]*width="(\d+)" height="(\d+)"', html)
        self.assertEqual(len(imgs), 2)  # apertura y cierre
        for w, h in imgs:
            self.assertAlmostEqual(int(w) / int(h), ficha["proporcion"], delta=0.02)  # nunca estirado
        self.assertIn("--placa:#ffffff", html)
        # La caja 3D lleva el logo (en la vista, desde el servidor).
        con3d = [e for e in p["escenas"] if e.get("tres") == "producto"]
        self.assertTrue(con3d and all(e["datos"]["logo3d"] == "assets/marca/logo.png" for e in con3d))
        self.assertIn(f"/api/local/empresa/logo/{ficha['id']}.png", plantilla.documento(p, vista=True))

    def test_workspace_lleva_logo_y_qr(self):
        ficha = empresa.guardar_logo(logo_png())
        p = plan({**COMPLETA, "logo": ficha["id"]})
        with tempfile.TemporaryDirectory() as d:
            ws = Path(d)
            plantilla.construir(p, ws)
            self.assertTrue((ws / "assets/marca/logo.png").is_file())
            qr = Image.open(ws / "assets/marca/qr.png")
            k, lado = plantilla.qr_medida(p["empresa"]["qr"], p["formato"])
            self.assertEqual(qr.size, (lado, lado))  # módulos enteros: el QR sale nítido
            self.assertIn('src="assets/marca/qr.png"', (ws / "index.html").read_text())

    def test_jpg_con_fondo_blanco_no_toma_el_blanco_como_color(self):
        ficha = empresa.guardar_logo(logo_png(colores=((232, 89, 12), (35, 36, 40)), fondo=(255, 255, 255)))
        self.assertTrue(ficha["fondo_propio"])
        self.assertNotIn("#ffffff", ficha["colores"])
        self.assertEqual(ficha["placa"], "#ffffff")

    def test_svg_limpio_y_con_proporcion(self):
        svg = (b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" onload="alert(1)">'
               b'<script>alert(2)</script><rect width="400" height="100" fill="#12355b"/>'
               b'<a href="https://ejemplo.com"><circle cx="50" cy="50" r="40" fill="#0f8b8d"/></a></svg>')
        ficha = empresa.guardar_logo(svg)
        guardado = (empresa.LOGOS / f"{ficha['id']}.svg").read_text()
        for malo in ("<script", "onload", "https://ejemplo.com"):
            self.assertNotIn(malo, guardado)
        self.assertEqual(ficha["proporcion"], 4.0)
        self.assertEqual(set(ficha["colores"]), {"#12355b", "#0f8b8d"})
        p = plan({**COMPLETA, "logo": ficha["id"]})
        self.assertIn('src="assets/marca/logo.svg"', plantilla.documento(p))
        self.assertNotIn("logo3d", json.dumps(p["escenas"]))  # sin PNG la caja lleva el nombre

    def test_archivo_que_no_es_logo(self):
        with self.assertRaises(ValueError):
            empresa.guardar_logo(b"esto no es una imagen")

    def test_contraste_de_la_paleta(self):
        for c1, c2 in (("#e8590b", "#232428"), ("#7a4018", "#e0a526"), ("#0f8b8d", "#12355b"), ("#ffd400", "#1a1a1a"), ("#7fd1ff", "")):
            for modo in ("claro", "oscuro", "marca"):
                pal = empresa.paleta(c1, c2, modo)
                for f in ("fondo", "fondo2"):
                    self.assertGreaterEqual(empresa.contraste(pal["tinta"], pal[f]), 4.5, (c1, modo, f))
                    self.assertGreaterEqual(empresa.contraste(pal["suave"], pal[f]), 4.5, (c1, modo, f))
                    self.assertGreaterEqual(empresa.contraste(pal["acento"], pal[f]), 3.0, (c1, modo, f))


class Versiones(Base):
    def test_misma_semilla_mismo_plan(self):
        for s in (0, 1, 5, 42):
            self.assertEqual(json.dumps(plan(COMPLETA, s), sort_keys=True), json.dumps(plan(COMPLETA, s), sort_keys=True))

    def test_otra_version_cambia_y_conserva_los_datos(self):
        planes = [plan(COMPLETA, s) for s in range(4)]
        for a, b in zip(planes, planes[1:]):
            va, vb = a["version_empresa"], b["version_empresa"]
            cambios = [k for k in ("idea", "estructura", "mood", "camara", "modo") if va[k] != vb[k]]
            self.assertGreaterEqual(len(cambios), 3, (va, vb))
            self.assertNotEqual([e["tipo"] for e in a["escenas"]], [e["tipo"] for e in b["escenas"]]) if va["estructura"] != vb["estructura"] else None
        for p in planes:
            self.assertEqual(p["empresa"]["nombre"], COMPLETA["nombre"])
            self.assertEqual(p["escenas"][-1]["datos"]["qr"]["url"], "https://wa.me/51987654321")
        self.assertGreaterEqual(len({p["version_empresa"]["estructura"] for p in planes}), 3)
        self.assertGreaterEqual(len({p["paleta"]["fondo"] for p in planes}), 2)

    def test_ideas_que_afirman_algo_solo_si_se_eligen(self):
        for s in range(12):
            idea = plan(COMPLETA, s)["version_empresa"]["idea"]
            self.assertNotIn(idea, ("pro-inauguracion", "pro-cuenta-regresiva", "pro-testimonio", "pro-antes-despues", "pro-evento"))
        self.assertEqual(plan(COMPLETA, 0, idea="pro-inauguracion")["version_empresa"]["idea"], "pro-inauguracion")
        t = plan(COMPLETA, 0, idea="pro-testimonio")
        self.assertTrue(any("testimonio" in a for a in t["avisos"]))
        self.assertNotIn("cita", [e["tipo"] for e in t["escenas"]])


class SinHuecosNiInventos(Base):
    def test_opcionales_vacios_no_dejan_huecos(self):
        for s in range(6):
            p = plan(MINIMA, s)
            tipos = [e["tipo"] for e in p["escenas"]]
            for t in ("oferta", "lista", "beneficio", "rasgo", "frase", "cuenta"):
                self.assertNotIn(t, tipos, (s, tipos))
            for e in p["escenas"]:
                for k, v in e["textos"].items():
                    if isinstance(v, str):
                        self.assertTrue(v.strip(), (s, e["tipo"], k))
                    if isinstance(v, list) and k != "chips":
                        self.assertTrue(v, (s, e["tipo"], k))
            fin = p["escenas"][-1]
            self.assertNotIn("qr", fin["datos"])
            self.assertEqual(set(fin["textos"]), {"titulo", "nombre"})
            for x in visibles(p):
                for marca in ("{", "}", "Escribe aquí", "None", "undefined", "tu negocio", "tu tema"):
                    self.assertNotIn(marca, x, (s, x))
            html = plantilla.documento(p)
            self.assertNotRegex(html, r'<(span|p|h1|h2)[^>]*class="[^"]*(kicker|texto|titulo)[^"]*"[^>]*>\s*</\1>')
            self.assertNotIn('<ul class="contacto-filas"', html)
            self.assertNotIn('<figure class="qr-tarjeta"', html)

    def test_no_inventa_beneficios_precios_ni_premios(self):
        for datos in (COMPLETA, MINIMA, {**COMPLETA, "oferta": ""}):
            for s in range(6):
                for idea in ("pro-producto", "pro-oferta", "pro-servicio", "pro-curso"):
                    p = plan(datos, s, idea=idea)
                    texto = " ".join(guion.plano(x) for x in visibles(p))
                    for frase in DE_FABRICA:
                        self.assertNotIn(frase.lower(), texto.lower(), (idea, s))
                    # Cada número en pantalla lo escribió la persona (oferta, teléfono, dirección).
                    propios = re.findall(r"\d+", json.dumps(datos, ensure_ascii=False) + " 51")
                    for n in re.findall(r"\d+", texto):
                        self.assertIn(n, propios + ["1", "2", "3", "5"], (idea, s, n, texto))
                    self.assertNotRegex(texto.lower(), r"premio|galardon|n\.? ?1\b|el mejor|la mejor|garantizad")

    def test_reglas_de_contenido(self):
        datos = {**COMPLETA, "producto": "chicharrón de chancho para principiantes", "beneficios": ["Rico, ya pe", "Sin terror"],
                 "oferta": "Clases para principiantes"}
        p = plan(datos)
        texto = " ".join(visibles(p)).lower()
        for prohibido in ("chancho", "cerdo", "principiante", "ya pe", "terror"):
            self.assertNotIn(prohibido, texto)
        _, avisos, _ = empresa.normalizar(datos)
        self.assertTrue(avisos)

    def test_validacion_suave(self):
        d, _, err = empresa.normalizar({"nombre": " Mi Tienda ", "producto": "zapatillas", "whatsapp": "987654321", "web": "mitienda.pe"})
        self.assertEqual((d["nombre"], d["whatsapp"], d["web"]), ("Mi Tienda", "51987654321", "https://mitienda.pe"))
        self.assertEqual(err, {})
        d, _, err = empresa.normalizar({"nombre": "X", "producto": "Y", "whatsapp": "123", "web": "no es web"})
        self.assertEqual((d["whatsapp"], d["web"]), ("", ""))  # se avisa y no se usa: nunca un QR roto
        self.assertEqual(set(err), {"whatsapp", "web"})
        self.assertIsNone(empresa.normalizar({"producto": "Y"})[0])
        self.assertEqual(empresa.whatsapp_visible("51987654321"), "+51 987 654 321")
        self.assertTrue(empresa.normalizar({**MINIMA, "oferta": "gran apertura el sábado a las 3 pm"})[1])  # aviso del sábado


class Editorial(Base):
    def test_editorial_con_los_datos_y_colores_de_la_empresa(self):
        from backlot.local import editorial
        p = plan(COMPLETA, idea="pro-editorial")
        self.assertEqual(p["familia"], "editorial")
        texto = json.dumps([e["textos"] for e in p["escenas"]], ensure_ascii=False)
        self.assertNotIn("AFNAN", texto)
        self.assertNotIn("9PM", texto)
        self.assertIn("PANADERÍA LA ESPIGA", texto)
        self.assertEqual(p["escenas"][-1]["textos"]["qr"], "https://wa.me/51987654321")
        capas = editorial._capas(p, "assets/fotos")
        self.assertEqual(capas["cinta"], "#e0a526")
        self.assertEqual(len(capas["grado"]), 4)


if __name__ == "__main__":
    unittest.main()
