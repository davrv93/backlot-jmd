"""Estilos de animación (backlot/local/estilos.py): el adaptador plan → plantilla estilo-<id>.

Se prueba sin navegador: que cada idea del catálogo dé un documento válido en cada estilo, que los tiempos caigan en el
pulso, que nada del pedido se cuele como HTML y que el workspace del render quede completo. La prueba con navegador
(errores de JS y textos fuera de cuadro) está en test_local_ui.py."""

import json
import re
import tempfile
import unittest
from pathlib import Path

from backlot.local import armado, estilos
from backlot.local.catalogo import IDEAS

ESTILIZADOS = [k for k in estilos.ESTILOS if k != estilos.POR_DEFECTO]
EMPRESA = {"nombre": "Panadería La Espiga", "producto": "pan de masa madre", "whatsapp": "987654321", "web": "laespiga.pe",
           "tono": "cercano", "color1": "#7a3e12", "color2": "#f0a830", "beneficios": ["Horneado cada mañana"]}


def _datos(html: str) -> dict:
    m = re.search(r"window.__ESTILO = (\{.*?\});</script>", html, re.S)
    assert m, "falta window.__ESTILO"
    return json.loads(m.group(1).replace("<\\/", "</"))


class Registro(unittest.TestCase):
    def test_realista_es_el_primero_y_por_defecto(self):
        lista = estilos.lista()
        self.assertEqual(lista[0]["id"], "realista")
        self.assertEqual(estilos.POR_DEFECTO, "realista")
        self.assertGreaterEqual(len(ESTILIZADOS), 3)
        for e in lista:
            self.assertTrue(e["nombre"] and e["descripcion"] and e["uso"], e)

    def test_cada_estilo_tiene_su_plantilla(self):
        for k in ESTILIZADOS:
            carpeta = estilos.PLANTILLAS / f"estilo-{k}"
            self.assertTrue((carpeta / "estilo.css").is_file(), k)
            self.assertTrue((carpeta / "estilo.js").is_file(), k)
        for f in ("nucleo.js", "nucleo.css", "lib/gsap.min.js", "fonts/anton-400.woff2", "LICENCIAS.txt"):
            self.assertTrue((estilos.COMUN / f).is_file(), f)

    def test_comentarios_css_no_se_cierran_antes_de_tiempo(self):
        # Un «estilo-*/» dentro de un comentario lo cierra y se come la regla siguiente (pasó con la @font-face de Anton).
        for css in [estilos.COMUN / "nucleo.css", *[estilos.PLANTILLAS / f"estilo-{k}" / "estilo.css" for k in ESTILIZADOS]]:
            for comentario in re.findall(r"/\*.*?\*/", css.read_text(), re.S):
                self.assertNotIn("/*", comentario[2:], css)
            self.assertNotRegex(css.read_text(), r"\*/[^\n]*\*/", css)

    def test_valido(self):
        self.assertEqual(estilos.valido("compas"), "compas")
        self.assertEqual(estilos.valido("no-existe"), "realista")
        self.assertEqual(estilos.valido(None), "realista")


class Adaptador(unittest.TestCase):
    def test_todas_las_ideas_en_todos_los_estilos(self):
        for idea in IDEAS:
            if idea["familia"] == "editorial":
                continue
            plan = armado.plan_con_ajustes(idea["ejemplos"][0], idea["id"], 0, {})
            for k in ESTILIZADOS:
                with self.subTest(idea=idea["id"], estilo=k):
                    html = estilos.documento(plan, k, vista=True)
                    self.assertEqual(len(_datos(html)["tarjetas"]), len(plan["escenas"]))
                    self.assertNotIn('"titulo"', html.split("window.__ESTILO")[1])  # los textos van solo en el HTML
                    d = estilos.datos(plan, k, vista=True)
                    self.assertEqual(html.count('class="clip beat'), len(plan["escenas"]))
                    for c in d["tarjetas"]:
                        visible = c["titulo"] or c["texto"] or c["lista"] or c["dialogo"] or c["cifra"] or c["cuenta"] or c["contacto"]
                        self.assertTrue(visible, (idea["id"], c["tipo"]))
                        self.assertLessEqual(c["start"], c["ini"])
                        self.assertGreater(c["fin"], c["ini"])
                    self.assertAlmostEqual(d["tarjetas"][-1]["fin"], plan["duracion"], places=2)

    def test_cortes_en_el_pulso_y_en_orden(self):
        plan = armado.plan_con_ajustes("anuncio de Lanzamiento de un curso de cocina saludable", "pro-curso", 0, {})
        for k in ("compas", "pulso"):
            d = estilos.datos(plan, k)
            B = d["B"]
            inis = [c["ini"] for c in d["tarjetas"]]
            self.assertEqual(inis, sorted(inis))
            for c, e in zip(d["tarjetas"][1:], plan["escenas"][1:]):
                self.assertAlmostEqual(c["ini"] / B, round(c["ini"] / B), places=2, msg=k)
                self.assertLessEqual(abs(c["ini"] - e["inicio"]), B / 2 + 1e-3)
        # «Al compás» entra con un triángulo de un pulso; «Pulso» corta seco.
        self.assertGreater(estilos.datos(plan, "compas")["tarjetas"][1]["entrada"], 0)
        self.assertEqual(estilos.datos(plan, "pulso")["tarjetas"][1]["entrada"], 0)

    def test_pulso_visual_no_es_demasiado_lento(self):
        self.assertLessEqual(estilos.pulso_visual(60), 0.75)
        self.assertAlmostEqual(estilos.pulso_visual(120), 0.5)

    def test_el_texto_del_pedido_no_se_vuelve_html(self):
        plan = armado.plan_con_ajustes("tutorial de cómo preparar ceviche", "tut-receta", 0, {})
        plan["escenas"][0]["textos"]["titulo"] = '<img src=x onerror=alert(1)> y <b>esto</b>'
        if "kicker" in plan["escenas"][0]["textos"]:
            plan["escenas"][0]["textos"]["kicker"] = "<script>alert(1)</script>"
        for k in ESTILIZADOS:
            html = estilos.documento(plan, k)
            self.assertNotIn("<img src=x", html)
            self.assertNotIn("<script>alert", html)
            self.assertIn('<span class="w acento">esto</span>', html)

    def test_escena_3d_sin_rotulos_muestra_la_narracion(self):
        plan = armado.plan_con_ajustes("un auto pasa por la carretera al atardecer", "esc-animada", 0, {})
        d = estilos.datos(plan, "laminas")
        self.assertTrue(all(c["titulo"] or c["texto"] for c in d["tarjetas"]))

    def test_cine_pasa_el_dialogo_con_sus_tiempos(self):
        plan = armado.plan_con_ajustes("una profesora explica qué es la IA y un estudiante pregunta", "cin-educativo", 0, {})
        d = estilos.datos(plan, "pulso")
        filas = [f for c in d["tarjetas"] for f in c["dialogo"]]
        self.assertTrue(filas)
        self.assertTrue(all(f["quien"] and f["texto"] for f in filas))

    def test_tipo_desconocido_no_rompe(self):
        plan = armado.plan_con_ajustes("tutorial de cómo preparar ceviche", "tut-receta", 0, {})
        plan["escenas"][1]["tipo"] = "algo-nuevo"
        plan["escenas"][1]["textos"] = {"texto": "Sigue adelante"}
        for k in ESTILIZADOS:
            self.assertIn("Sigue", estilos.documento(plan, k))


class EnElArmado(unittest.TestCase):
    def test_ajuste_de_estilo_y_vista(self):
        texto, idea = "anuncio de Lanzamiento de un curso de cocina saludable", "pro-curso"
        self.assertEqual(armado.plan_con_ajustes(texto, idea, 0, {"estilo": "laminas"})["estilo"], "laminas")
        self.assertNotIn("estilo", armado.plan_con_ajustes(texto, idea, 0, {"estilo": "inventado"}))
        self.assertIn("estilo laminas", armado.vista(texto, idea, 0, {"estilo": "laminas"}))
        self.assertIn('<base href="/local-estilos/" />', armado.vista(texto, idea, 0, {"estilo": "compas"}))
        self.assertNotIn("estilo compas", armado.vista(texto, idea, 0, {"estilo": "realista"}))

    def test_editorial_no_cambia_de_estilo(self):
        plan = armado.plan_con_ajustes("el perfume 9PM de AFNAN", "pro-editorial", 0, {"estilo": "pulso"})
        self.assertFalse(estilos.estilizado(plan))

    def test_workspace_con_empresa_logo_y_qr(self):
        plan = armado.plan_con_ajustes("anuncio de pan de masa madre de Panadería La Espiga", "pro-producto", 0,
                                       {"estilo": "pulso", "empresa": EMPRESA})
        self.assertTrue(plan.get("empresa"))
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp)
            estilos.construir(plan, ws, {"musica": "assets/audio/musica.wav", "voces": [{"src": "assets/audio/voz-e1.wav", "inicio": 0.35, "dur": 2.0}]})
            html = (ws / "index.html").read_text()
            self.assertTrue((ws / "estilos-comun" / "nucleo.js").is_file())
            self.assertTrue((ws / "estilo-pulso" / "estilo.js").is_file())
            self.assertFalse(list(ws.glob("estilo-pulso/muestra.*")))  # la muestra de la página no va al render
            self.assertTrue((ws / "assets" / "marca" / "qr.png").is_file())
            self.assertIn('src="assets/marca/qr.png"', html)
            self.assertIn('data-track-index="4"', html)  # música
            self.assertIn('id="voz-0"', html)
            self.assertNotIn("/local-estilos/", html)  # el render no depende del servidor
            self.assertIn('data-composition-id="main"', html)


if __name__ == "__main__":
    unittest.main()
