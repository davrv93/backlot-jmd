"""Anuncio editorial (backlot/local/editorial.py): la plantilla reproduce el proyecto original byte a byte."""

from __future__ import annotations

import filecmp
import shutil
import tempfile
import unittest
from pathlib import Path

from backlot.local import armado, editorial, guion

ORIGINAL = Path.home() / "Downloads" / "PjgFactSalud_completo" / "output" / "afnan-9pm-video-ia" / "video-realista"
def json_textos(plan):
    import json
    return json.dumps([e["textos"] for e in plan["escenas"]], ensure_ascii=False)


PEDIDO = "Anuncio del perfume 9PM de AFNAN para el taller Videos con IA para tu negocio"


class Editorial(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_el_pedido_elige_el_anuncio_editorial(self):
        a = armado.analizar(PEDIDO)
        self.assertEqual(a["plan"]["idea"], "pro-editorial")
        self.assertEqual(len(a["versiones"]), 1)
        p = a["plan"]
        self.assertEqual((p["ancho"], p["alto"], p["fps"], p["duracion"]), (1080, 1350, 30, 26.0))
        self.assertEqual([e["id"] for e in p["escenas"]], ["cromo", "luna", "luz", "ondas", "cta"])

    @unittest.skipUnless(ORIGINAL.is_dir(), "falta el proyecto original del anuncio")
    def test_con_los_textos_de_fabrica_sale_igual_al_original(self):
        ws = self.tmp / "ws"
        editorial.construir(guion.planear("pro-editorial", {}, PEDIDO), ws)
        # motor.js no: ahora acepta fotos propias (sin ellas da los mismos números que el original)
        for rel in ["index.html", "hyperframes.json", "assets/musica-jtt.m4a",
                    *[f"compositions/{n}.html" for n in ("cromo", "luna", "luz", "ondas", "cta")]]:
            self.assertTrue(filecmp.cmp(ORIGINAL / rel, ws / rel, shallow=False), rel)
        from PIL import Image, ImageChops
        a = Image.open(ORIGINAL / editorial.QR_ARCHIVO).convert("RGB")
        b = Image.open(ws / editorial.QR_ARCHIVO).convert("RGB")
        self.assertIsNone(ImageChops.difference(a, b).getbbox(), "el QR no coincide píxel a píxel")

    def test_los_textos_editados_llegan_a_las_composiciones(self):
        plan = guion.planear("pro-editorial", {}, PEDIDO)
        plan = armado._aplicar_ajustes(plan, {"formato": "horizontal", "escenas": [
            {"id": "luna", "textos": {"titulo": "NOCHE <B>."}},
            {"id": "cta", "textos": {"precio": "S/30", "qr": "javascript:alert(1)", "titulo_lineas": ["Uno", "Dos"]}}]})
        self.assertEqual(plan["formato"], "retrato")  # el formato no se cambia
        luna = editorial.composicion(plan["escenas"][1])
        self.assertIn('<span class="ch">&nbsp;</span><span class="ch">&lt;</span>', luna)
        cta = editorial.composicion(plan["escenas"][-1])
        self.assertIn(">S/30<", cta)
        self.assertIn("Uno<br>Dos", cta)
        self.assertEqual(plan["escenas"][-1]["textos"]["qr"], "https://jmd-learn.online/sorteo-videos/")  # enlace inválido: se ignora

    def test_sin_musica_no_hay_pista(self):
        plan = armado._aplicar_ajustes(guion.planear("pro-editorial", {}, PEDIDO), {"musica": False})
        editorial.construir(plan, self.tmp / "ws")
        self.assertNotIn("<audio", (self.tmp / "ws" / "index.html").read_text(encoding="utf-8"))

    def test_fotos_propias_viajan_al_proyecto(self):
        fid = "0123456789abcdef"
        d = self.tmp / "fotos" / f"{fid}-luna"
        d.mkdir(parents=True)
        (d / "capas-luna.json").write_text('{"w":1086,"h":1448,"frasco":[1,2,3,4],"caja":[1,2,3,4],"base":[640,1270],"tapa":[550,380]}')
        (d / "fondo-luna.jpg").write_bytes(b"jpg")
        (d / "frasco-luna.png").write_bytes(b"png")
        viejo, editorial.FOTOS = editorial.FOTOS, self.tmp / "fotos"
        try:
            plan = armado._aplicar_ajustes(guion.planear("pro-editorial", {}, PEDIDO), {"fotos": {"luna": fid, "cromo": "no-existe", "ondas": fid}})
            self.assertEqual(plan["fotos"], {"luna": fid})
            editorial.construir(plan, self.tmp / "ws")
            idx = (self.tmp / "ws" / "index.html").read_text(encoding="utf-8")
            self.assertIn('window.__CAPAS_9PM={"luna":', idx)
            self.assertIn(f"assets/fotos/{fid}-luna/fondo-luna.jpg", idx)
            self.assertTrue((self.tmp / "ws" / "assets" / "fotos" / f"{fid}-luna" / "frasco-luna.png").is_file())
            self.assertIn(f"/local-editorial-fotos/{fid}-luna/frasco-luna.png", editorial.documento_vista(plan))
        finally:
            editorial.FOTOS = viejo

    @unittest.skipUnless((editorial.KIT / "noir-atelier" / "producto-cromo.png").is_file(), "falta el prerender del kit")
    def test_producto_del_kit_trae_textos_fondo_y_color(self):
        plan = armado._aplicar_ajustes(guion.planear("pro-editorial", {}, PEDIDO), {"producto": "noir-atelier"})
        self.assertEqual(plan["producto"], "noir-atelier")
        self.assertEqual(plan["escenas"][0]["textos"]["titulo"], "MISTERIO.")
        ids = {p["id"] for p in plan["productos"]}
        self.assertGreaterEqual(len(ids), 20)  # las 20 ficticias de marcas.json, más los productos propios (propios.json)
        if (editorial.KIT / "garoto-caju" / "producto-cromo.png").is_file():
            self.assertIn("garoto-caju", ids)
            self.assertEqual(editorial.textos_de_marca(editorial.marca("garoto-caju"))["cromo"]["kicker"].split()[-1], "CHOCOLATE")
        editorial.construir(plan, self.tmp / "ws")
        idx = (self.tmp / "ws" / "index.html").read_text(encoding="utf-8")
        for k in ('"grado":', "assets/kit/noir-atelier/frasco-luz.png", "assets/kit/noir-atelier/fondo-cromo.jpg", '"sin_caja":true'):
            self.assertIn(k, idx)
        self.assertTrue((self.tmp / "ws" / "assets" / "kit" / "noir-atelier" / "fondo-luna.jpg").is_file())
        # ninguna marca del kit deja a la vista la caja de 9PM: el plano luz usa su propio fondo
        self.assertNotIn("AFNAN", json_textos(plan))

    def test_vista_previa_lleva_los_cinco_planos(self):
        html = armado.vista(PEDIDO, "pro-editorial")
        self.assertNotIn("{{", html)
        self.assertEqual(html.count('class="stage"'), 5)
        self.assertIn('<base href="/local-editorial/">', html)
        self.assertIn("data:image/png;base64,", html)
        self.assertNotIn("<audio", html)


if __name__ == "__main__":
    unittest.main()
