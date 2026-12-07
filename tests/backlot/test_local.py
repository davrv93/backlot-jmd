"""Backlot Local: buscador, reglas, guion, plantilla, música y cortes de voz.

No llama a ningún proveedor ni renderiza: todo corre en milisegundos.
    .venv/bin/python -m unittest tests.backlot.test_local
"""

from __future__ import annotations

import copy
import json
import re
import tempfile
import unittest
import wave
from pathlib import Path

from backlot.local import armado, buscador, guion, musica, plantilla, reglas, semantica, voz
from backlot.local.armado import _artefactos
from backlot.local.catalogo import IDEAS, POR_ID
from schemas.artifacts import validate_artifact

PEDIDOS = {
    "hazme un tutorial de cómo preparar ceviche en 5 pasos": "tut-receta",
    "una canción de cumpleaños para Ana": "can-cumple",
    "mímica de animales para niños": "mim-animales",
    "render 3d de una botella de pisco": "ren-botella",
    "telenovela sobre una herencia en Arequipa": "nov-telenovela",
    "top 10 lugares para visitar en Cusco": "top-lugares",
    "video de oferta 30% de descuento en zapatillas": "pro-oferta",
    "cuento para dormir sobre una tortuga": "cue-dormir",
    "trivia de cultura general": "quiz-trivia",
    "frase motivacional para el lunes": "fra-motivacional",
    "quiero una cansion de rap sobre el barrio": "can-rap",
    "charadas para jugar en navidad con la familia": "mim-familia",
    "maqueta de un departamento en venta": "ren-casa",
    "como funciona internet": "edu-como-funciona",
    "qué es la inteligencia artificial": "edu-que-es",
    "resultados de ventas del mes de octubre": "dat-resultados",
    "lanzamiento de mi curso de python": "pro-curso",
    "historia de detectives en Lima": "nov-misterio",
    "leyenda del lago titicaca": "cue-leyenda",
    "ejercicios para hacer en casa": "tut-rutina",
    "truco de buscarv en excel": "tut-excel",
    "podio de los ganadores del hackathon": "ren-podio",
    "karaoke de una canción sobre el mar": "can-karaoke",
    "adivina la emoción con mímica": "mim-emociones",
    "invitación a mi boda": "pro-evento",
}


class CatalogoYBuscador(unittest.TestCase):
    def test_cien_ideas_unicas(self):
        self.assertGreaterEqual(len(IDEAS), 100)
        self.assertEqual(len(POR_ID), len(IDEAS))

    def test_aciertos_del_buscador(self):
        fallos = [(q, buscador.elegir(q)["elegida"], esperado) for q, esperado in PEDIDOS.items() if buscador.elegir(q)["elegida"] != esperado]
        self.assertLessEqual(len(fallos), 2, fallos)

    def test_tolera_errores_de_tipeo(self):
        self.assertEqual(POR_ID[buscador.elegir("mimca de anmales")["elegida"]]["categoria"], "mimica")

    def test_pedido_vago_no_es_seguro(self):
        self.assertFalse(buscador.elegir("un video bonito")["seguro"])


class Reglas(unittest.TestCase):
    def test_extrae_lo_basico(self):
        p = reglas.extraer("oferta 30% en zapatillas a S/ 89.90, vertical, escríbenos al 986 149 476 o en tiendasol.pe", POR_ID["pro-oferta"])
        self.assertEqual((p["tema"], p["precio"], p["descuento"], p["telefono"], p["url"], p["formato"]),
                         ("zapatillas", "89.90", 30, "986 149 476", "tiendasol.pe", "vertical"))

    def test_lugar_personajes_e_items(self):
        p = reglas.extraer("telenovela sobre una herencia en Arequipa entre Rosa y Julio", POR_ID["nov-telenovela"])
        self.assertEqual((p["lugar"], p["A"], p["B"]), ("Arequipa", "Rosa", "Julio"))
        self.assertEqual(reglas.items_de("mímica con: gato, avión y bombero"), ["gato", "avión", "bombero"])

    def test_avisa_el_sabado(self):
        self.assertTrue(reglas.aviso_sabado("taller el sábado a las 3 pm"))
        self.assertTrue(reglas.aviso_sabado("lanzamiento el viernes 8 pm"))
        self.assertFalse(reglas.aviso_sabado("clase el domingo 9 pm"))
        self.assertFalse(reglas.aviso_sabado("evento el sábado a las 7 pm"))


class GuionYPlantilla(unittest.TestCase):
    def test_todas_las_ideas_dan_plan_valido_y_html(self):
        with tempfile.TemporaryDirectory() as tmp:
            for idea in IDEAS:
                with self.subTest(idea=idea["id"]):
                    q = idea["ejemplos"][0] + " ceviche"
                    plan = guion.planear(idea["id"], reglas.extraer(q, idea), q)
                    texto = json.dumps(plan["escenas"], ensure_ascii=False)
                    self.assertNotRegex(texto, r"\{(tema|Tema|lugar|A|B|n)\}")
                    self.assertGreater(plan["duracion"], 3)
                    for nombre, artefacto in _artefactos(plan).items():
                        validate_artifact(nombre, artefacto)
                    html = plantilla.construir(plan, Path(tmp) / idea["id"]).read_text(encoding="utf-8")
                    self.assertIn('data-composition-id="main"', html)
                    if idea["familia"] == "editorial":  # una sección por plano, cada una con su composición
                        self.assertEqual(html.count("data-composition-src="), len(plan["escenas"]))
                        continue
                    self.assertEqual(html.count('class="clip escena'), len(plan["escenas"]))
                    self.assertNotIn("cdn.", html)  # nada de librerías por internet

    def test_html_escapa_texto(self):
        self.assertEqual(plantilla.rico("<script>x</script> y <b>ok</b>"), "&lt;script&gt;x&lt;/script&gt; y <b>ok</b>")

    def test_cancion_cae_en_el_compas(self):
        plan = guion.planear("can-letra", reglas.extraer("canción sobre el mar", POR_ID["can-letra"]))
        linea = 8 * 60 / plan["bpm"]
        for e in plan["escenas"]:
            self.assertAlmostEqual(e["inicio"] / linea, round(e["inicio"] / linea), places=2)


class BancoYVersiones(unittest.TestCase):
    def test_dominio_por_tema(self):
        casos = {"ceviche": "cocina", "paracetamol para la fiebre": "salud", "mi perro Firulais": "mascotas", "zapatillas": "moda",
                 "instalar Windows": "tecnologia", "Machu Picchu": "viajes", "examen de matemáticas": "estudio"}
        for texto, esperado in casos.items():
            self.assertEqual(semantica.dominio(texto)[0], esperado, texto)

    def test_tres_versiones_distintas_y_validas(self):
        for pedido in ("tutorial de cómo preparar ceviche", "5 consejos para cuidar a mi perro", "anuncio para mi botica",
                       "canción sobre el amor de mi vida", "telenovela sobre una herencia", "frase motivacional para estudiantes"):
            a = armado.analizar(pedido)
            planes = a["versiones"]
            self.assertEqual(len(planes), 3)
            firmas = {json.dumps([e["textos"] for e in p["escenas"]], ensure_ascii=False) for p in planes}
            self.assertEqual(len(firmas), 3, pedido)
            self.assertEqual(len({p["etiqueta"] for p in planes}), 3, pedido)
            for p in planes:
                for nombre, artefacto in _artefactos(p).items():
                    validate_artifact(nombre, artefacto)

    def test_pasos_del_dominio_en_orden(self):
        plan = armado.analizar("tutorial de cómo preparar ceviche", recetario=False)["versiones"][1]  # la 1 usa los pasos propios de la receta
        titulos = [e["textos"]["titulo"] for e in plan["escenas"] if e["tipo"] == "paso"]
        orden = [x.split("|")[0] for x in __import__("backlot.local.banco", fromlist=["x"]).DOMINIOS["cocina"]["pasos"]]
        self.assertEqual(titulos, sorted(titulos, key=orden.index))

    def test_sugerencias_sin_repetir_lo_actual(self):
        s = armado.sugerir("tutorial de cómo preparar ceviche", "tut-paso-a-paso", "paso", "titulo", "Elige ingredientes frescos")
        self.assertGreaterEqual(len(s), 4)
        self.assertNotIn("Elige ingredientes frescos", s)
        self.assertNotRegex(" ".join(s), r"\{(tema|n)\}|en  pasos")

    def test_tema_verbal_en_listas(self):
        plan = armado.analizar("5 consejos para cuidar a mi perro")["versiones"][0]
        self.assertIn("para <b>cuidar a mi perro</b>", plan["escenas"][0]["textos"]["titulo"])


class Objetos3D(unittest.TestCase):
    def test_modelo_por_lexico_y_por_significado(self):
        from backlot.local import modelos3d
        casos = {"un avion": "avion", "un carro deportivo": "auto", "mi taza de café": "taza", "un iPhone": "celular",
                 "una copa de campeón": "trofeo", "casa roja en el campo": "casa", "un drone": "dron"}
        for texto, esperado in casos.items():
            self.assertEqual(modelos3d.detectar(texto), esperado, texto)
        self.assertIsNone(modelos3d.detectar("un dinosaurio"))

    def test_caracteristicas(self):
        from backlot.local.caracteristicas import extraer
        r = extraer("casa roja en el campo")
        self.assertEqual((r["aspecto"]["color"], r["aspecto"]["entorno"], r["aspecto"]["p5"]), ("#d62828", "campo", "bosque"))
        r = extraer("planeta morado con anillos dorados")
        self.assertEqual((r["aspecto"]["color"], r["aspecto"]["color2"]), ("#7b3fe4", "#d4a017"))
        r = extraer("carro rojo en la ciudad de noche")
        self.assertTrue(r["aspecto"]["noche"])
        self.assertEqual(r["aspecto"]["entorno"], "ciudad")
        self.assertEqual(extraer("taza de café")["etiquetas"], [])

    def test_render_usa_modelo_y_aspecto(self):
        plan = armado.analizar("render 3d de un avion rojo", None, ["render"], "ren-producto")["versiones"][0]
        e = plan["escenas"][0]
        self.assertEqual((e["tres"], e["datos"]["modelo"], e["datos"]["aspecto"]["color"]), ("objeto", "avion", "#d62828"))
        html = plantilla.documento(plan, vista=True)
        self.assertIn('<base href="/local-plantilla/" />', html)
        self.assertIn('"modelo":"avion"', html)


class VectoresE5(unittest.TestCase):
    """El modelo denso embebido (vectores.py, multilingual-e5-small en onnxruntime) y su respaldo léxico."""

    def setUp(self):
        from backlot.local import vectores
        self.v = vectores
        if vectores.proveedor() != "e5" or not vectores.presente():
            self.skipTest("sin los archivos de multilingual-e5-small (python -m backlot.local.vectores --descargar)")

    def test_prefijos_pooling_y_normalizacion(self):
        import numpy as np
        v = self.v
        self.assertEqual(v.modelo(), "multilingual-e5-small")
        a = v.lote(["anciano", "un carro rojo en la playa"], "consulta")
        self.assertEqual((a.shape, str(a.dtype)), ((2, 384), "float32"))
        np.testing.assert_allclose(np.linalg.norm(a, axis=1), 1.0, atol=1e-5)
        # «consulta» = «query: » + texto y «documento» = «passage: » + texto, con promedio de tokens y norma 1.
        m = v._cargar_e5()
        for tipo, prefijo in (("consulta", "query: "), ("documento", "passage: ")):
            ids = np.array([m["tok"].encode(prefijo + "anciano").ids], dtype=np.int64)
            h = m["sesion"].run(None, {"input_ids": ids, "attention_mask": np.ones_like(ids), "token_type_ids": np.zeros_like(ids)})[0][0].mean(0)
            np.testing.assert_allclose(v.lote(["anciano"], tipo)[0], h / np.linalg.norm(h), atol=1e-5)
        self.assertLess(float(v.lote(["anciano"], "consulta")[0] @ v.lote(["anciano"], "documento")[0]), 0.999)
        # Un texto solo o dentro de un lote da el mismo vector (el índice y la consulta no se desalinean).
        np.testing.assert_allclose(v.lote(["un carro rojo en la playa"], "consulta")[0], a[1], atol=1e-6)
        np.testing.assert_allclose(v.vector("anciano", "consulta"), a[0], atol=1e-6)

    def test_pares_con_el_mismo_significado(self):
        v = self.v
        pares = [("un hombre mayor", "anciano"), ("automóvil", "carro"), ("aguacero", "lluvia"),
                 ("una canción de cuna", "nana para dormir al bebé")]
        docs = v.lote([b for _, b in pares], "documento")
        for i, (consulta, _) in enumerate(pares):
            sims = docs @ v.vector(consulta, "consulta")
            self.assertEqual(int(sims.argmax()), i, (consulta, sims.round(3).tolist()))

    def test_sin_archivos_queda_lo_lexico(self):
        from unittest import mock
        from backlot.local import modelos3d
        with tempfile.TemporaryDirectory() as tmp, mock.patch.dict("os.environ", {"BACKLOT_MODELOS": tmp, "BACKLOT_E5_DESCARGA": "0"}), \
                mock.patch.dict(self.v._e5, clear=True):
            self.assertIsNone(self.v.modelo())
            self.assertIsNone(self.v.lote(["anciano"], "consulta"))
            self.assertIsNone(self.v.vector("anciano"))
            self.assertEqual(buscador.elegir("receta de ceviche paso a paso")["denso"], "")
            self.assertEqual(modelos3d.detectar("un avion"), "avion")
            self.assertIsNone(modelos3d.detectar("una avioneta"))  # esto solo lo resuelve el embedding
            self.assertEqual(list(Path(tmp).iterdir()), [])  # no bajó nada
        self.assertEqual(modelos3d.detectar("una avioneta"), "avion")


class Audio(unittest.TestCase):
    def test_musica_dura_lo_pedido(self):
        with tempfile.TemporaryDirectory() as tmp:
            ruta = musica.sintetizar(Path(tmp) / "m.wav", 6.0, "epico", semilla=4, melodia=[(1.0, 2.0)])
            with wave.open(str(ruta)) as w:
                self.assertAlmostEqual(w.getnframes() / w.getframerate(), 6.0, places=2)

    def test_cortes_saltan_lo_que_el_modelo_leyo_de_mas(self):
        palabras = [{"w": w, "ini": i * 0.5, "fin": i * 0.5 + 0.4} for i, w in enumerate(
            "narra con voz calida texto hola amigos hoy aprendemos paso uno corta la cebolla".split())]
        escenas = [["hola", "amigos"], ["paso", "uno"]]
        cortes = voz._cortes(palabras, escenas)
        self.assertAlmostEqual(cortes[0], 5 * 0.5 - 0.12, places=2)
        self.assertGreater(cortes[1], 8 * 0.5)

    def test_une_sin_signos_dobles(self):
        self.assertEqual(guion._une("¡Buen provecho!", "Cuéntanos"), "¡Buen provecho! Cuéntanos")
        self.assertEqual(guion._une("Hola", "mundo"), "Hola. mundo")


class DeepSeekOpcional(unittest.TestCase):
    """Writing with DeepSeek: mocked call, the script is saved and renders without calling again."""

    def setUp(self):
        from backlot.local import ia_guion
        self.ia, self.tmp = ia_guion, tempfile.TemporaryDirectory()
        self.antes = (ia_guion.CONFIG, ia_guion.CACHE, ia_guion._llamar)
        ia_guion.CONFIG = Path(self.tmp.name) / "deepseek.env"
        ia_guion.CACHE = Path(self.tmp.name) / "ia"

    def tearDown(self):
        self.ia.CONFIG, self.ia.CACHE, self.ia._llamar = self.antes
        self.tmp.cleanup()

    def test_clave_se_guarda_sin_mostrarse(self):
        import os
        self.assertRaises(ValueError, self.ia.guardar, "no-es-clave")
        d = self.ia.guardar("sk-" + "a1" * 16)
        self.assertTrue(d["configurada"])
        self.assertNotIn("a1a1a1a1", json.dumps(d))
        self.assertEqual(oct(os.stat(self.ia.CONFIG).st_mode & 0o777), "0o600")
        self.assertFalse(self.ia.quitar()["configurada"] and self.ia.estado()["fuente"] == "pagina")

    def test_escribir_guarda_y_arma_plan(self):
        llamadas = []
        def falso(mensajes):
            llamadas.append(mensajes)
            return ({"titulo": "Noé y el arca", "tema": "Noé y el arca", "descripcion": "Dios cuida a Noé", "claves": "noé arca",
                     "partes": [["Noé construyó el arca.", "bosque"], ["Llegaron los animales.", "lluvia"], ["Salió el arcoíris.", "estrellas"]],
                     "moraleja": "Dios cumple sus promesas (Génesis 9)"}, {"total_tokens": 900})
        self.ia._llamar = falso
        r = self.ia.escribir("historia de Noé", "cue-biblia")
        self.assertEqual(len(llamadas), 1)
        esc = self.ia.obtener(r["id"])
        self.assertEqual(esc["idea"], "cue-biblia")
        from backlot.local.recetario import indice
        self.assertEqual(indice.obtener(r["id"])["titulo"], "Noé y el arca")
        plan = armado.plan_de_escenario(esc, "historia de Noé")
        self.assertEqual(plan["escenario"], r["id"])
        self.assertTrue(any("arcoíris" in json.dumps(e["textos"], ensure_ascii=False) for e in plan["escenas"]))
        self.assertEqual(len(llamadas), 1)  # armar el plan no vuelve a llamar


class EditorGuion(unittest.TestCase):
    TEXTO = "un carro pasaba por la Panamericana al atardecer"

    def test_cambiar_escena_a_mano(self):
        p = armado.plan_con_ajustes(self.TEXTO, "esc-animada", 0, {"escena": {"actor": "llama", "accion": "caminar", "lugar": "montana", "momento": "noche", "camara": "general"}})
        self.assertEqual({k: p["escena"][k] for k in ("actor", "accion", "lugar", "momento", "camara")},
                         {"actor": "llama", "accion": "caminar", "lugar": "montana", "momento": "noche", "camara": "general"})
        self.assertNotIn("carro", json.dumps([e["voz"] for e in p["escenas"]], ensure_ascii=False).lower())
        # Lo que no encaja se resuelve a lo más cercano que sí funciona.
        q = armado.plan_con_ajustes(self.TEXTO, "esc-animada", 0, {"escena": {"actor": "pez", "accion": "caminar", "lugar": "carretera", "momento": "noche"}})
        self.assertEqual((q["escena"]["accion"], q["escena"]["lugar"]), ("nadar", "mar"))

    def test_narracion_y_quitar_escena(self):
        base = armado.plan_con_ajustes(self.TEXTO, "esc-animada", 0, {})
        medio = base["escenas"][1]["id"]
        p = armado.plan_con_ajustes(self.TEXTO, "esc-animada", 0, {"escenas": [
            {"id": base["escenas"][2]["id"], "voz": "El carro sigue su camino sin apuro."}, {"id": medio, "quitar": True}]})
        self.assertEqual(len(p["escenas"]), len(base["escenas"]) - 1)
        self.assertIn("sin apuro", json.dumps([e["voz"] for e in p["escenas"]], ensure_ascii=False))
        # Portada y cierre no se quitan.
        r = armado.plan_con_ajustes(self.TEXTO, "esc-animada", 0, {"escenas": [{"id": base["escenas"][0]["id"], "quitar": True}]})
        self.assertEqual(len(r["escenas"]), len(base["escenas"]))


class CalidadDelRender(unittest.TestCase):
    """«Alta» viaja al render (window.__ESTUDIO_PLAN.calidad) y nunca a la vista previa."""

    def test_alta_solo_en_el_render(self):
        plan = armado.analizar("un carro maneja por el desierto al atardecer")["plan"]
        self.assertNotIn("calidad", plan)
        alta = armado._aplicar_ajustes(plan, {"calidad": "alta"})
        self.assertEqual(alta["calidad"], "alta")
        self.assertIn('"calidad":"alta"', plantilla.documento(alta))
        self.assertNotIn('"calidad":"alta"', plantilla.documento(alta, vista=True))
        self.assertNotIn('"calidad"', plantilla.documento(armado._aplicar_ajustes(plan, {"calidad": "normal"})))
        self.assertNotIn("calidad", armado._aplicar_ajustes(plan, {"calidad": "ultra"}))


class Movimiento(unittest.TestCase):
    def test_accion_segun_objeto(self):
        casos = {"un auto manejando por la carretera": ("auto", "rodar", "carretera"), "avión volando entre nubes": ("avion", "volar", None),
                 "barco navegando por el mar": ("barco", "navegar", None), "cohete despegando": ("cohete", "despegar", None),
                 "una taza roja girando": ("taza", None, None)}
        for pedido, (modelo, accion, via) in casos.items():
            e = armado.analizar("render 3d de " + pedido, idea_id="ren-producto")["versiones"][0]["escenas"][0]
            self.assertEqual((e["datos"].get("modelo"), e["datos"]["aspecto"].get("accion"), e["datos"]["aspecto"].get("via")), (modelo, accion, via), pedido)

    def test_titulo_no_queda_colgando(self):
        p = reglas.extraer("un auto rojo pasaba por la calle de noche oscura y fría", POR_ID["ren-producto"])
        self.assertNotRegex(p["tema"], r"\b(de|la|por)$")


class SinTerrorNiCerdo(unittest.TestCase):
    def test_limpiar(self):
        t, avisos = reglas.limpiar("receta de pan con chicharrón y lechón al horno")
        self.assertNotRegex(t.lower(), r"chicharr|lech")
        self.assertTrue(avisos)
        t, avisos = reglas.limpiar("historia de terror en una casa embrujada")
        self.assertNotRegex(t.lower(), r"terror|embruj")
        self.assertEqual(reglas.limpiar("mímica de animales: vaca, cerdo y oveja")[0], "mímica de animales: vaca, cerdo y oveja")

    def test_terror_va_como_misterio(self):
        self.assertNotIn("nov-terror", POR_ID)
        a = armado.analizar("historia de terror en un colegio")
        self.assertEqual(POR_ID[a["elegida"]]["categoria"], "novela")
        self.assertTrue(a["avisos"])


class Recetario(unittest.TestCase):
    """Validador, variantes e índice precocido. Lo que depende de datos compilados se salta si no existen."""

    def _semilla(self, **cambios):
        s = {"id": "biblia-prueba", "idea": "cue-biblia", "titulo": "Noé y el arca", "tema": "Noé y el arca",
             "descripcion": "Dios cuida a Noé y a los animales", "claves": "noé arca animales noah ark",
             "partes": [["Noé confió en Dios.", "lluvia"], ["Entraron los animales.", "bosque"], ["Salió el arcoíris.", "estrellas"]],
             "moraleja": "Dios cumple sus promesas (Génesis 9)"}
        s.update(cambios)
        return s

    def test_validador_acepta_semilla_buena(self):
        from backlot.local.recetario.validar import validar_semilla
        self.assertEqual(validar_semilla(self._semilla(), "cuento"), [])

    def test_validador_rechaza_prohibido_y_visual_desconocido(self):
        from backlot.local.recetario.validar import validar_semilla
        self.assertTrue(validar_semilla(self._semilla(titulo="Cuento para principiantes"), "cuento"))
        self.assertTrue(validar_semilla(self._semilla(partes=[["a", "volcan"], ["b", "mar"], ["c", "mar"]]), "cuento"))
        self.assertTrue(validar_semilla(self._semilla(idea="tut-receta"), "cuento"))

    def test_variantes_pasan_de_mil(self):
        from backlot.local.recetario.compilar import MINIMO, variantes
        from backlot.local.recetario.validar import CATEGORIAS
        for cat in CATEGORIAS:
            self.assertGreaterEqual(len(variantes(cat)), MINIMO, cat)

    def test_escenarios_compilados(self):
        from backlot.local.recetario import indice
        if not indice.disponible():
            self.skipTest("recetario sin compilar")
        r = indice.resumen()
        for cat, n in r["escenarios"].items():
            self.assertGreaterEqual(n, 1000, cat)
        est = indice._cargar()
        # Un escenario de cada idea se convierte en plan sin error.
        vistos = {}
        for e in est["escenarios"]:
            vistos.setdefault(e["idea"], e)
        for idea, e in vistos.items():
            p = indice.parametros(e)
            plan = guion.planear(idea, p, e["titulo"])
            self.assertTrue(plan["escenas"], idea)

    def test_recetario_primero_solo_si_corresponde(self):
        from backlot.local.recetario import indice
        if not indice.disponible() or not indice.buscar("prueba"):
            self.skipTest("recetario sin compilar o sin el modelo del índice")
        casos = {"historia de David y Goliat para niños": "David y Goliat", "Zaqueo": "Zaqueo y el árbol sicómoro",
                 "receta de lomo saltado": "Lomo saltado casero"}
        for pedido, titulo in casos.items():
            a = armado.analizar(pedido)
            self.assertTrue(a["recetario"]["primero"], pedido)
            self.assertEqual(a["versiones"][0].get("escenario_titulo"), titulo, pedido)
            self.assertEqual(len(a["versiones"]), 3, pedido)
        # Se parece pero no es lo pedido: manda lo que escribió la persona.
        a = armado.analizar("5 consejos para cuidar a mi perro")
        self.assertFalse(a["recetario"]["primero"])
        self.assertEqual(a["versiones"][0]["etiqueta"], "Con tus palabras")

    def test_busqueda_en_recetario(self):
        from backlot.local.recetario import indice
        if not indice.disponible() or not indice.buscar("prueba"):
            self.skipTest("recetario sin compilar o sin el modelo del índice")
        for pedido, cat in (("receta de ceviche paso a paso", "tutorial"), ("canción para el cumpleaños de mi mamá", "cancion"),
                            ("render de un avión rojo", "render")):
            res = indice.buscar(pedido, k=3)
            self.assertTrue(res, pedido)
            self.assertEqual(res[0][1]["categoria"], cat, pedido)


class EscenasAnimadas(unittest.TestCase):
    """Gramática, parser, narración, compilador e integración de «esc-animada». No dependen de los
    datos que escriben otros agentes: el parser se prueba con reglas y el compilador con un fixture."""

    # frase → (actor, acción, lugar, momento[, cámara])
    FRASES = {
        "un carro pasaba por la Panamericana al atardecer": ("auto", "manejar", "carretera", "atardecer", "lateral"),
        "una llama camina por la montaña": ("llama", "caminar", "montana", "dia"),
        "un niño corre en el parque": ("nino", "correr", "parque", "dia"),
        "una combi va pasando por la avenida bajo la garúa": ("bus", "manejar", "calle", "lluvia"),
        "el cóndor planea sobre el cañón del Colca": ("condor", "planear", "montana", "dia"),
        "un barco navega por el mar de noche": ("barco", "navegar", "mar", "noche"),
        "una mototaxi espera en la plaza": ("mototaxi", "esperar", "plaza", "dia"),
        "un perro duerme en la playa": ("perro", "dormir", "playa", "dia"),
        "un avión vuela entre las nubes": ("avion", "volar", "cielo", "dia", "persecucion"),
        "una pelota rebota en la cancha": ("pelota", "rebotar", "estadio", "dia"),
        "un caballito de totora en el lago Titicaca al amanecer": ("canoa", "navegar", "lago", "amanecer"),
        "un señor rema en su canoa por la cocha": ("canoa", "remar", "lago", "dia"),
        "un niño monta bici en el parque": ("bicicleta", "manejar", "parque", "dia"),
        "el chofer cuadra la combi en la pista": ("bus", "estacionar", "calle", "dia"),
        "una persona esperando el bus en el paradero": ("persona", "esperar", "calle", "dia"),
        "las palomas alzan vuelo cuando pasa el bus": ("paloma", "despegar"),
        "un globo despega en el valle... no, mejor un globo vuela": ("globo", "volar", "campo"),
        "kiero un carro q pasa x la av de noche": ("auto", "manejar", "calle", "noche"),
        "el tren macho sube por la sierra con neblina": ("tren", "manejar", "montana", "niebla"),
        "una niña baila en la plaza de armas": ("nino", "bailar", "plaza", "dia"),
        "un cohete despega desde el desierto": ("cohete", "despegar", "desierto", "dia"),
        "una alpaca come pasto en la puna": ("llama", "comer", "montana", "dia"),
        "la mariposa vuela en el jardín": ("mariposa", "volar", "parque", "dia"),
        "un camión cruza el desierto de noche": ("camion", "cruzar", "desierto", "noche"),
        "un helicóptero aterriza en la playa": ("helicoptero", "aterrizar", "playa", "dia"),
        "un robot camina en la luna": ("robot", "caminar", "espacio", "dia"),
        "un globo aerostático flota sobre el valle con viento": ("globo", "flotar", "campo", "viento"),
        "la cámara gira alrededor de una niña que baila": ("nino", "bailar", "parque", "dia", "orbita"),
        # Lo que no encaja se lleva a lo más cercano.
        "un pez camina por la playa": ("pez", "nadar", "mar", "dia"),
        "una persona maneja por la carretera": ("auto", "manejar", "carretera", "dia"),
        "nieva en la playa y una tortuga camina": ("tortuga", "caminar", "playa", "niebla"),
        # Sin decir nada más: lo natural del actor.
        "un auto": ("auto", "manejar", "carretera", "dia", "lateral"),
        "un avión": ("avion", "volar", "cielo", "dia", "persecucion"),
    }

    def test_combinaciones_pasan_de_diez_mil(self):
        from backlot.local.escenas import gramatica as G
        todas = G.combinaciones()
        print(f"\n  escenas: {len(todas)} combinaciones actor × acción × lugar × momento")
        self.assertGreaterEqual(len(todas), 10_000)
        self.assertEqual({t[0] for t in todas}, set(G.ACTORES))
        self.assertEqual({t[1] for t in todas}, set(G.ACCIONES))
        self.assertEqual({t[2] for t in todas}, set(G.LUGARES))
        self.assertEqual({t[3] for t in todas}, set(G.MOMENTOS))
        # Reglas del contrato.
        self.assertFalse(any(t[1] == "navegar" and t[2] not in ("mar", "rio", "lago") for t in todas))
        self.assertFalse(any(t[2] == "espacio" and t[0] not in ("cohete", "dron", "robot") for t in todas))
        self.assertFalse(any(t[1] == "remar" and t[0] != "canoa" for t in todas))
        self.assertFalse(any(t[1] == "estacionar" and t[0] == "tren" for t in todas))
        self.assertTrue(G.valido("perro", "nadar", "lago") and G.valido("tortuga", "caminar", "playa"))
        self.assertTrue(all(G.valido("pajaro", "volar", l) for l in G.LUGARES if l != "espacio"))  # vuela sobre cualquier lugar

    def test_parser_frases_representativas(self):
        from backlot.local.escenas import gramatica as G
        from backlot.local.escenas.parser import interpretar
        fallos = []
        for frase, esperado in self.FRASES.items():
            r = interpretar(frase, vecinos_activos=False)
            obtenido = tuple(r[c] for c in ("actor", "accion", "lugar", "momento", "camara"))[: len(esperado)]
            if obtenido != esperado:
                fallos.append((frase, obtenido, esperado))
            self.assertTrue(G.valido(r["actor"], r["accion"], r["lugar"], r["momento"]), frase)
            self.assertIn(r["camara"], G.CAMARAS)
            self.assertTrue(0 <= r["confianza"] <= 1)
        self.assertEqual(fallos, [])

    def test_parser_defaults_confianza_y_colores(self):
        from backlot.local.escenas.parser import interpretar
        vago, claro = interpretar("un auto", vecinos_activos=False), interpretar("un carro pasaba por la Panamericana al atardecer", vecinos_activos=False)
        self.assertEqual(vago["faltan"], ["accion", "lugar", "momento"])
        self.assertEqual(claro["faltan"], [])
        self.assertGreater(claro["confianza"], vago["confianza"])
        self.assertEqual(interpretar("", vecinos_activos=False)["faltan"], ["actor", "accion", "lugar", "momento"])
        r = interpretar("un carro rojo con franjas blancas pasa rápido por la calle bajo el cielo azul", vecinos_activos=False)
        self.assertEqual((r["color"], r["color2"], r["velocidad"]), ("#d62828", "#f4f4ef", 1.6))
        self.assertIsNone(interpretar("una llama camina bajo el cielo azul", vecinos_activos=False)["color"])  # el azul es del cielo
        self.assertTrue(interpretar("un pez camina por la playa", vecinos_activos=False)["ajustes"])

    def test_narracion_llena_marcas(self):
        from backlot.local.escenas import narracion
        from backlot.local.escenas.parser import interpretar
        with tempfile.TemporaryDirectory() as tmp:
            datos = Path(tmp)
            t = interpretar("un carro pasaba por la Panamericana", vecinos_activos=False)
            lineas, origen = narracion.lineas(t, 0, datos)  # sin narraciones.json: respaldo
            self.assertEqual(origen, "respaldo")
            (datos / "narraciones.json").write_text(json.dumps({"version": 1, "grupos": [
                {"accion": "manejar", "lugares": ["carretera"], "variantes": [["{Actor} avanza {por_lugar} {momento}.", "Va {un_actor} sin apuro.", "{lugar} queda atrás."]]},
                {"accion": "manejar", "lugares": ["*"], "variantes": [["Genérica de {actor}."]]}]}), encoding="utf-8")
            lineas, origen = narracion.lineas(t, 0, datos)
            self.assertEqual(origen, "narraciones.json")
            self.assertEqual(lineas, ["El carro avanza por la Panamericana.", "Va un carro sin apuro.", "La Panamericana queda atrás."])
            t2 = interpretar("una combi en la avenida de noche", vecinos_activos=False)
            self.assertEqual(narracion.lineas(t2, 0, datos)[0], ["Genérica de la combi."])  # el «*» de la acción
        for accion in ("nadar", "volar", "llegar", "despegar", "esperar"):
            t = interpretar({"nadar": "un pez en el río", "volar": "un cóndor sobre la montaña", "llegar": "el bus llega a la plaza",
                             "despegar": "el avión despega", "esperar": "el perro espera en la calle"}[accion], vecinos_activos=False)
            for linea in narracion.lineas(t, 0, Path("/nonexistent"))[0]:
                self.assertNotRegex(linea, r"\{|\}|\s[.,]|\ba el\b|\bde el\b|^\W*[a-záéíóú]")

    def test_compilar_con_fixture(self):
        from backlot.local.escenas import compilar, parser
        frases = [
            {"texto": "un chasqui recorre el qhapaq ñan", "actor": "persona", "accion": "correr", "lugar": "montana", "momento": "dia", "camara": None},
            {"texto": "el chasqui corre por el qhapaq ñan", "actor": "persona", "accion": "correr", "lugar": "montana", "momento": "dia", "camara": None},
            {"texto": "un chasqui lleva mensajes por el qhapaq ñan", "actor": "persona", "accion": "correr", "lugar": "montana", "momento": "dia", "camara": None},
            {"texto": "un carro pasaba por la Panamericana al atardecer", "actor": "auto", "accion": "manejar", "lugar": "carretera", "momento": "atardecer", "camara": None},
            {"texto": "una llama camina por la puna", "actor": "llama", "accion": "caminar", "lugar": "montana", "momento": "dia", "camara": "lateral"},
            {"texto": "un pez nada en la cocha", "actor": "pez", "accion": "nadar", "lugar": "lago", "momento": "dia", "camara": None},
        ]
        prueba = [{"texto": "una alpaca camina por la puna", "actor": "llama", "accion": "caminar", "lugar": "montana", "momento": "dia", "camara": None},
                  {"texto": "la combi pasa por la Panamericana de noche", "actor": "bus", "accion": "manejar", "lugar": "carretera", "momento": "noche", "camara": None}]
        with tempfile.TemporaryDirectory() as tmp:
            datos = Path(tmp)
            (datos / "frases.jsonl").write_text("\n".join(json.dumps(f, ensure_ascii=False) for f in frases), encoding="utf-8")
            (datos / "frases_prueba.jsonl").write_text("\n".join(json.dumps(f, ensure_ascii=False) for f in prueba), encoding="utf-8")
            r = compilar.compilar(datos=datos, modelo=None, eco=lambda *a: None)
            self.assertGreaterEqual(r["combinaciones"], compilar.MINIMO)
            self.assertEqual((r["frases"], r["modelo"]), (len(frases), parser.HASH))
            V = __import__("numpy").load(datos / "vectores.npy")
            self.assertEqual((V.shape, str(V.dtype)), ((len(frases), 512), "float16"))
            self.assertEqual(r["precision"]["reglas_y_vecinos"]["tupla"], 100.0)
            # Los vecinos llenan lo que el léxico no conoce («chasqui», «qhapaq ñan»); el momento lo dicen las reglas.
            t = parser.interpretar("un chasqui por el qhapaq ñan al amanecer", datos=datos)
            self.assertEqual((t["actor"], t["accion"], t["lugar"], t["momento"]), ("persona", "correr", "montana", "amanecer"))
            self.assertEqual((t["fuentes"]["actor"], t["fuentes"]["momento"]), ("vecinos", "texto"))
            # Sin palabras desconocidas no se consulta a los vecinos.
            self.assertEqual(parser.interpretar("un carro pasa", datos=datos)["vecinos"], [])
            # Un dato malo hace fallar la compilación.
            with open(datos / "frases.jsonl", "a", encoding="utf-8") as f:
                f.write("\n" + json.dumps({"texto": "un dragón vuela", "actor": "dragon", "accion": "volar", "lugar": "cielo", "momento": "dia"}))
            with self.assertRaises(SystemExit):
                compilar.compilar(datos=datos, modelo=None, eco=lambda *a: None)
        parser.recargar()

    def test_plan_de_escena_animada(self):
        from backlot.local.escenas import gramatica as G
        a = armado.analizar("una llama camina por la montaña")
        self.assertEqual(a["elegida"], "esc-animada")
        self.assertEqual({k: a["parametros"]["escena"][k] for k in ("actor", "accion", "lugar")}, {"actor": "llama", "accion": "caminar", "lugar": "montana"})
        planes = a["versiones"]
        self.assertEqual(len(planes), 3)
        self.assertEqual(len({p["etiqueta"] for p in planes}), 3)
        tuplas = set()
        with tempfile.TemporaryDirectory() as tmp:
            for i, plan in enumerate(planes):
                escenas = plan["escenas"]
                self.assertEqual((escenas[0]["tipo"], escenas[-1]["tipo"]), ("portada", "cierre"))
                self.assertTrue(2 <= sum(e["tipo"] == "narracion" for e in escenas) <= 3)
                claves = set()
                for e in escenas:
                    self.assertEqual(e["tres"], "escena")
                    d = e["datos"]["escena"]
                    self.assertEqual(set(d), {"actor", "accion", "lugar", "momento", "camara", "color", "color2", "velocidad",
                                              "hora", "clima", "grafo"})
                    self.assertEqual(G.momento_de(d["hora"], d["clima"]), d["momento"])  # momento sigue saliendo de hora y clima
                    self.assertEqual(d["grafo"]["actores"][0]["accion"], d["accion"])
                    self.assertTrue(G.valido(d["actor"], d["accion"], d["lugar"], d["momento"]))
                    self.assertIn(d["camara"], G.CAMARAS)
                    claves.add(json.dumps(d, sort_keys=True))
                self.assertEqual(len(claves), 1)  # todas comparten la escena 3D
                tuplas |= claves
                texto = json.dumps(escenas, ensure_ascii=False)
                self.assertNotRegex(texto, r"\{(actor|Actor|un_actor|lugar|por_lugar|momento|verbo|tema)\}")
                self.assertTrue(all(e["voz"] for e in escenas if e["tipo"] == "narracion"))
                for nombre, artefacto in _artefactos(plan).items():
                    validate_artifact(nombre, artefacto)
                html = plantilla.construir(plan, Path(tmp) / str(i)).read_text(encoding="utf-8")
                self.assertEqual(html.count('class="clip escena'), len(escenas))
                self.assertIn('"tres":"escena"', html)
                self.assertEqual(armado.plan_elegido("una llama camina por la montaña", None, i)["escena"], plan["escena"])
        self.assertEqual(len(tuplas), 3)  # las versiones cambian de cámara o de momento
        # Desde la ficha «Escena» (categoría escena, plantilla «{x}»).
        a = armado.analizar("un carro pasaba por la Panamericana al atardecer", None, ["escena"], "esc-animada")
        self.assertEqual(a["elegida"], "esc-animada")
        self.assertIn("<b>Un carro</b>", a["plan"]["escenas"][0]["textos"]["titulo"])
        self.assertIn("Panamericana", json.dumps(a["plan"]["escenas"], ensure_ascii=False))

    def test_enrutado_sin_romper_lo_demas(self):
        for pedido in ("un carro pasaba por la Panamericana al atardecer", "una llama camina por la montaña", "un niño corre en el parque",
                       "una combi pasa por la avenida", "el cóndor vuela sobre el Colca", "una llama en la puna al atardecer"):
            self.assertEqual(buscador.elegir(pedido)["elegida"], "esc-animada", pedido)
        self.assertEqual(POR_ID[buscador.elegir("render 3d de un avión rojo")["elegida"]]["categoria"], "render")
        self.assertEqual(POR_ID[buscador.elegir("render 3d de un auto manejando por la carretera")["elegida"]]["categoria"], "render")
        self.assertEqual(POR_ID[buscador.elegir("cuento de una llama que camina por la montaña")["elegida"]]["categoria"], "cuento")
        self.assertEqual(POR_ID[buscador.elegir("5 consejos para cuidar a mi perro")["elegida"]]["categoria"], "top")

    def test_recetario_no_pide_semillas_de_escena(self):
        from backlot.local.recetario.validar import CATEGORIAS
        self.assertNotIn("escena", CATEGORIAS)
        self.assertIn("escena", {i["categoria"] for i in IDEAS})


class Cine(unittest.TestCase):
    """Cine (backlot/local/cine, CINE.md): narrativa, storyboard, validador, labios y una voz por personaje.
    Sin cuota de Gemini ni DeepSeek: las llamadas van con mocks y Piper con un sintetizador falso."""

    EDUCATIVO = ("Un video educativo de 30 segundos donde una profesora explica qué es la inteligencia artificial. Un estudiante "
                 "levanta la mano y pregunta cómo aprende una máquina. La profesora responde con un ejemplo sencillo.")
    PRODUCTO = "anuncio de 15 segundos: una vendedora le muestra a un cliente una botella de agua reutilizable"
    INSTITUCIONAL = "video institucional de 45 segundos: un presentador en un auditorio presenta nuestra academia de idiomas y sus 10 años"
    CLAVES_CINE = {"lugar", "luz", "beat", "proposito", "personajes", "camara", "transicion", "dialogo", "visemas"}
    CLAVES_PERSONAJE = {"id", "actor", "apariencia", "posicion", "mira", "accion", "emocion", "postura", "habla"}

    # pedido → (tipo, lugar, roles en orden, duración)
    FRASES = {
        "una profesora explica qué es la IA y un estudiante pregunta": ("explicacion_educativa", "aula", ["profesora", "estudiante"], 30),
        EDUCATIVO: ("explicacion_educativa", "aula", ["profesora", "estudiante"], 30),
        PRODUCTO: ("demostracion_comercial", "sala", ["vendedora", "cliente"], 15),
        INSTITUCIONAL: ("presentacion_institucional", "auditorio", ["presentador"], 45),
        "dos amigos conversan sobre cómo ahorrar en el parque": ("conversacion", "parque", ["amigo", "amigo"], 30),
        "una mamá le pregunta a su hijo cómo le fue en el colegio, en la sala de la casa": ("conversacion", "sala", ["mamá", "hijo"], 30),
        "una doctora le explica a su paciente cómo lavarse las manos en el consultorio": ("explicacion_educativa", "oficina", ["doctora", "paciente"], 30),
        "un profesor le explica a una alumna cómo funciona internet, de 20 segundos": ("explicacion_educativa", "aula", ["profesor", "estudiante"], 20),
        "la jefa conversa con un practicante en la oficina sobre la ciberseguridad": ("conversacion", "oficina", ["gerente", "estudiante"], 30),
        "una presentadora en un estudio de televisión explica el reciclaje": ("animacion_informativa", "estudio", ["presentadora"], 30),
        "un entrenador motiva a una estudiante que quiere dejar las matemáticas": ("motivacional", "auditorio", ["entrenador", "estudiante"], 30),
        "la gerente presenta los resultados del mes: las ventas subieron 20 % y los clientes nuevos crecieron 35 %":
            ("estadisticas", "oficina", ["gerente"], 30),
        "una vendedora atiende a una clienta en la bodega y le recomienda un pan con pollo": ("demostracion_comercial", "sala", ["vendedora", "clienta"], 30),
        "el profe explica la fotosíntesis a sus alumnos en el salón": ("explicacion_educativa", "aula", ["profesor", "estudiante", "estudiante"], 30),
        "una miss enseña el ciclo del agua a dos niños en el aula": ("explicacion_educativa", "aula", ["profesora", "niño", "niño"], 30),
        "un abuelo le cuenta a su nieta una historia sobre el ahorro en la sala": ("historia_breve", "sala", ["abuelo", "nieta"], 30),
        "un periodista entrevista a una ingeniera sobre la energía solar en un estudio": ("conversacion", "estudio", ["entrevistador", "invitada"], 30),
        "tutorial de 30 segundos: una profesora enseña a un estudiante cómo usar Excel": ("tutorial", "aula", ["profesora", "estudiante"], 30),
        "mi pata y su causa charlan en la playa sobre cómo emprender": ("conversacion", "playa", ["amigo", "amigo"], 30),
        "un presentador habla del cambio climático, vertical, de un minuto": ("animacion_informativa", "estudio", ["presentador"], 60),
        "una nutricionista le explica a una mamá qué poner en la lonchera saludable de su hijo": ("explicacion_educativa", "oficina", ["doctora", "mamá", "hijo"], 30),
        "una profesora llamada Rosa explica qué es Excel a un estudiante llamado Mateo, de 45 segundos": ("explicacion_educativa", "aula", ["profesora", "estudiante"], 45),
    }

    def _plan(self, texto: str, version: int = 0, idea: str | None = None) -> dict:
        return armado.analizar(texto, idea)["versiones"][version]

    def _revisar_contrato(self, plan: dict) -> None:
        from backlot.local.cine import gramatica as G
        from backlot.local.cine import narrativa
        biblia = plan["biblia"]
        ids = {p["id"]: p for p in biblia["personajes"]}
        self.assertTrue({"objetivo", "publico", "tono", "tema", "tipo", "estructura", "personajes", "relaciones", "lugar", "pregunta",
                         "desarrollo", "resolucion", "mensaje_final", "continuidad"} <= set(biblia))
        for p in biblia["personajes"]:
            self.assertIn(p["actor"], G.ACTORES)
            self.assertEqual(set(p["apariencia"]), {"piel", "pelo", "ropa", "acento"})
            self.assertTrue(all(re.fullmatch(r"#[0-9a-f]{6}", v) for v in p["apariencia"].values()))
            self.assertIn(p["voz"]["genero"], ("mujer", "hombre"))
        for e in plan["escenas"]:
            self.assertEqual((e["tipo"], e["tres"]), ("cine", "cine"))
            c = e["datos"]["cine"]
            self.assertTrue(self.CLAVES_CINE <= set(c), set(c))
            self.assertIn(c["lugar"], G.LUGARES)
            self.assertEqual(c["lugar"], biblia["lugar"]["id"])
            self.assertIn(c["luz"], G.LUCES)
            self.assertIn(c["beat"], biblia["estructura"])
            self.assertIn(c["camara"]["plano"], G.PLANOS)
            self.assertIn(c["camara"]["movimiento"], G.MOVIMIENTOS)
            self.assertIn(c["transicion"], G.TRANSICIONES)
            for p in c["personajes"]:
                self.assertEqual(set(p) & self.CLAVES_PERSONAJE, self.CLAVES_PERSONAJE)
                self.assertEqual(p["apariencia"], ids[p["id"]]["apariencia"])  # misma apariencia en todo el video
                self.assertIn(p["accion"], G.GESTOS)
                self.assertIn(p["emocion"], G.EMOCIONES)
                self.assertIn(p["postura"], G.POSTURAS)
                self.assertEqual(len(p["posicion"]), 2)
                self.assertIn(p["mira"], set(ids) | {"camara"})
                self.assertEqual(p["habla"], any(d["personaje"] == p["id"] for d in c["dialogo"]))
            self.assertTrue(c["dialogo"])
            self.assertEqual(e["voz"], narrativa.voz_de(c))
            self.assertEqual(e["textos"]["subtitulos"], [f"{ids[d['personaje']]['nombre']}: {d['texto']}" for d in c["dialogo"]])
            self.assertEqual(set(c["visemas"]), {p["id"] for p in c["personajes"]})
            for d in c["dialogo"]:
                self.assertLessEqual(d["ini"], d["fin"])
                self.assertLessEqual(d["fin"], e["dur"] + 0.01)
        self.assertTrue(all(r["ok"] for r in plan["validacion"]), plan["validacion"])
        self.assertEqual(len(plan["validacion"]), 10)

    def test_tres_demos(self):
        casos = {self.PRODUCTO: ("cin-comercial", 15), self.EDUCATIVO: ("cin-educativo", 30), self.INSTITUCIONAL: ("cin-institucional", 45)}
        with tempfile.TemporaryDirectory() as tmp:
            for texto, (idea, dur) in casos.items():
                with self.subTest(idea=idea):
                    a = armado.analizar(texto)
                    self.assertEqual(a["elegida"], idea)
                    self.assertEqual(len(a["versiones"]), 3)
                    self.assertEqual(len({p["etiqueta"] for p in a["versiones"]}), 3)
                    plan = a["plan"]
                    self.assertEqual(plan["familia"], "cine")
                    self.assertEqual(plan["meta"], dur)
                    self.assertLessEqual(abs(plan["duracion"] - dur), dur * 0.15)
                    self.assertEqual(a["parametros"]["cine"]["duracion"], dur)
                    self._revisar_contrato(plan)
                    primera = plan["escenas"][0]["datos"]["cine"]["camara"]["plano"]
                    self.assertIn(primera, ("dos_personajes", "general"))
                    for nombre, artefacto in _artefactos(plan).items():
                        validate_artifact(nombre, artefacto)
                    html = plantilla.construir(plan, Path(tmp) / idea).read_text(encoding="utf-8")
                    self.assertEqual(html.count('class="clip escena'), len(plan["escenas"]))
                    self.assertIn('"tres":"cine"', html)
                    self.assertGreaterEqual(html.count('class="cine-sub"'), len(plan["escenas"]))
        # Educativo: el estudiante levanta la mano y pregunta; la profesora responde sobre su hombro con el ejemplo.
        escenas = armado.analizar(self.EDUCATIVO)["plan"]["escenas"]
        pregunta = next(e for e in escenas if "¿cómo aprende una máquina?" in e["voz"].lower())
        estudiante = next(p for p in pregunta["datos"]["cine"]["personajes"] if p["id"] == "estudiante")
        self.assertEqual((estudiante["accion"], estudiante["habla"]), ("levantar_mano", True))
        respuesta = escenas[escenas.index(pregunta) + 1]["datos"]["cine"]
        self.assertEqual((respuesta["dialogo"][0]["personaje"], respuesta["camara"]["plano"]), ("profesora", "sobre_hombro"))
        self.assertIn("ejemplo", respuesta["beat"])
        self.assertIn("gatos", respuesta["dialogo"][0]["texto"])
        # Producto: la botella aparece con su razón, en primer plano y con luz de producto.
        escenas = armado.analizar(self.PRODUCTO)["plan"]["escenas"]
        pres = next(e["datos"]["cine"] for e in escenas if e["datos"]["cine"]["beat"] == "presentacion")
        self.assertEqual((pres["objetos"][0]["id"], pres["camara"]["objetivo"], pres["luz"]), ("botella", "botella", "producto"))
        self.assertTrue(pres["objetos"][0]["razon"])
        # Institucional: un solo personaje que habla a cámara en el auditorio.
        plan = armado.analizar(self.INSTITUCIONAL)["plan"]
        self.assertEqual(plan["biblia"]["lugar"]["id"], "auditorio")
        self.assertTrue(all(p["mira"] == "camara" for e in plan["escenas"] for p in e["datos"]["cine"]["personajes"]))
        self.assertIn("academia de idiomas", json.dumps([e["voz"] for e in plan["escenas"]], ensure_ascii=False))

    def test_frases_interpretadas(self):
        from backlot.local.cine import narrativa
        self.assertGreaterEqual(len(self.FRASES), 20)
        fallos = []
        for texto, (tipo, lugar, roles, dur) in self.FRASES.items():
            p = narrativa.componer(texto)
            it = p["interpretacion"]
            obtenido = (it["tipo"], it["lugar"], [x["rol"] for x in it["personajes"]], int(p["duracion"]))
            if obtenido != (tipo, lugar, roles, dur):
                fallos.append((texto, obtenido))
        self.assertEqual(fallos, [])
        # Nombres que da la persona y pregunta convertida en diálogo.
        p = narrativa.componer("una profesora llamada Rosa explica qué es Excel a un estudiante llamado Mateo, de 45 segundos")
        self.assertEqual([x["nombre"] for x in p["biblia"]["personajes"]], ["Profesora Rosa", "Mateo"])
        p = narrativa.componer("una mamá le pregunta a su hijo cómo le fue en el colegio, en la sala de la casa")
        self.assertIn("¿Cómo te fue en el colegio?", [d["texto"] for e in p["escenas"] for d in e["dialogo"]])
        # Citas: cada una va a quien la dice.
        p = narrativa.componer("una vendedora dice «este termo te dura todo el día» y el cliente responde «me lo llevo»")
        dichos = {(d["personaje"], d["texto"]) for e in p["escenas"] for d in e["dialogo"]}
        self.assertTrue({("vendedora", "Este termo te dura todo el día."), ("cliente", "Me lo llevo.")} <= dichos)
        # Misma semilla del texto → misma apariencia; otra versión → otro reparto.
        a, b = narrativa.componer(self.EDUCATIVO), narrativa.componer(self.EDUCATIVO)
        self.assertEqual(a["biblia"]["personajes"], b["biblia"]["personajes"])
        otro = narrativa.componer(self.EDUCATIVO, variante=1)
        self.assertNotEqual([p["apariencia"] for p in a["biblia"]["personajes"]], [p["apariencia"] for p in otro["biblia"]["personajes"]])

    def test_honesto_con_lo_que_no_hay(self):
        from backlot.local.cine import narrativa
        p = narrativa.componer("una batalla épica entre dos profesores en el aula")
        self.assertTrue(p["limitaciones"])
        self.assertTrue(set(p["limitaciones"]) <= set(p["avisos"]))
        self.assertEqual(p["tipo"], "conversacion")
        self.assertNotRegex(json.dumps(p["escenas"], ensure_ascii=False).lower(), r"batalla|pelea|golpe")
        p = narrativa.componer("una profesora, un profesor, tres estudiantes y una mamá conversan en el auditorio")
        self.assertEqual(len(p["biblia"]["personajes"]), 4)
        self.assertTrue(any("hasta 4" in x for x in p["limitaciones"]))
        p = narrativa.componer("dos astronautas conversan en el espacio")
        self.assertTrue(any("espacio" in x for x in p["avisos"]))
        p = narrativa.componer("anuncio de unas zapatillas Nike con una vendedora y una clienta")
        self.assertTrue(any("marcas" in x for x in p["avisos"]))
        self.assertNotIn("nike", json.dumps(p["escenas"], ensure_ascii=False).lower())

    def test_validador_atrapa_fallas_sembradas(self):
        from backlot.local.cine import validar
        plan = copy.deepcopy(self._plan(self.EDUCATIVO))
        e = plan["escenas"]
        e[1]["datos"]["cine"]["personajes"][0]["apariencia"]["piel"] = "#000000"          # 1 identidad
        e[1]["datos"]["cine"]["dialogo"][0]["texto"] += " Y luego comemos chicharrón."    # 2 cerdo
        e[2]["datos"]["cine"]["objetos"] = [{"id": "trofeo", "razon": ""}]               # 3 objeto sin razón
        e[2]["datos"]["cine"]["proposito"] = ""                                           # 4 sin propósito
        e[0]["datos"]["cine"]["personajes"][1]["mira"] = "nadie"                          # 5 referencia rota
        e[2]["datos"]["cine"]["dialogo"][0]["texto"] = " ".join(["palabra"] * 80) + "."   # 6 no cabe
        for x in e[-2:]:                                                                  # 7 final sin respuesta
            x["datos"]["cine"]["dialogo"] = [{"personaje": "estudiante", "texto": "Gracias, profesora."}]
            x["textos"]["vinetas"] = []
        e[2]["datos"]["cine"]["lugar"] = "playa"                                          # 8 cambio de lugar
        e[0]["datos"]["cine"]["personajes"][0]["apariencia"]["ropa"] = "#ffffff"          # 8 cambio de ropa
        e[0]["voz"] = "Algo que nadie dice."                                              # 9 audio ajeno
        e[1]["textos"]["subtitulos"] = ["Otra cosa"]                                      # 10 subtítulos
        antes = {r["n"]: r for r in validar.validar(plan, corregir=False)}
        self.assertEqual({n for n, r in antes.items() if not r["ok"]}, set(range(1, 11)), antes)
        self.assertTrue(all(r["correccion"] for r in antes.values() if not r["ok"]))
        despues = validar.validar(plan)
        self.assertEqual([r["n"] for r in despues if not r["ok"]], [], despues)
        self.assertTrue(all(r["aplicada"] for r in despues if r["n"] in (1, 3, 4, 5, 6, 7, 8)))
        self.assertNotRegex(json.dumps([x["voz"] for x in e], ensure_ascii=False), r"chicharr[oó]n(?! de pollo)")  # sin cerdo
        self.assertTrue(all(r["ok"] for r in validar.validar(plan, corregir=False)))
        # Lo que no es seguro se propone y no se toca: una marca en el diálogo.
        plan = copy.deepcopy(self._plan(self.EDUCATIVO))
        plan["escenas"][1]["datos"]["cine"]["dialogo"][0]["texto"] = "Hoy usamos una laptop Apple."
        r = validar.validar(plan)[1]
        self.assertEqual((r["ok"], r["segura"], r["aplicada"]), (False, False, False))
        self.assertIn("marcas", r["detalle"])

    def test_visemas(self):
        from backlot.local.cine import labios
        self.assertEqual(labios.visemas_palabra("mamá"), ["M", "A", "M", "A"])
        self.assertEqual(labios.visemas_palabra("fotos"), ["F", "O"])
        self.assertEqual(labios.visemas_palabra("que"), ["E"])
        self.assertEqual(labios.visemas_palabra("hoy"), ["O", "I"])
        pares = labios.de_palabras([{"w": "hola", "ini": 0.0, "fin": 0.4}, {"w": "mamá", "ini": 0.8, "fin": 1.2}], desfase=0.35)
        self.assertEqual(pares[0], [0.35, "O"])
        self.assertIn([0.75, "reposo"], pares)  # pausa entre palabras
        self.assertEqual(pares[-1][1], "reposo")
        self.assertEqual([t for t, _ in pares], sorted(t for t, _ in pares))
        plan = self._plan(self.EDUCATIVO)
        for e in plan["escenas"]:
            c = e["datos"]["cine"]
            for pid, pista in c["visemas"].items():
                self.assertTrue(all(v in labios.VISEMAS for _, v in pista))
                self.assertEqual([t for t, _ in pista], sorted(t for t, _ in pista))
                if not any(d["personaje"] == pid for d in c["dialogo"]):
                    self.assertEqual(pista, [[0.0, "reposo"]])
        # Con los tiempos reales de la voz (como los da whisper) los visemas se rehacen.
        e = plan["escenas"][0]
        texto = e["datos"]["cine"]["dialogo"][0]["texto"]
        palabras = labios.estimar_palabras(texto, 0.1, 2.0)
        labios.aplicar(plan, {e["id"]: {"dur": 2.2, "lineas": [{"ini": 0.1, "fin": 2.0, "palabras": palabras}]}})
        c = e["datos"]["cine"]
        self.assertEqual(c["labios"]["fuente"], "whisper")
        self.assertAlmostEqual(c["dialogo"][0]["ini"], 0.45, places=2)
        hablante = c["dialogo"][0]["personaje"]
        self.assertEqual(c["visemas"][hablante][1][0], 0.45)

    def test_editor_dialogo_y_validacion(self):
        base = armado.plan_con_ajustes(self.EDUCATIVO, None, 0, {})
        self.assertEqual(len(base["validacion"]), 10)
        e = base["escenas"][1]
        p = armado.plan_con_ajustes(self.EDUCATIVO, None, 0, {"escenas": [{"id": e["id"], "dialogo": [{"texto": "La IA aprende de ejemplos."}]}]})
        nueva = next(x for x in p["escenas"] if x["id"] == e["id"])
        self.assertEqual(nueva["datos"]["cine"]["dialogo"][0]["texto"], "La IA aprende de ejemplos.")
        self.assertEqual(nueva["voz"], "La IA aprende de ejemplos.")
        self.assertTrue(nueva["textos"]["subtitulos"][0].endswith(": La IA aprende de ejemplos."))
        self.assertTrue(all(r["ok"] for r in p["validacion"]))
        # Una línea demasiado larga: el validador la acomoda (retiempo o recorte) y lo dice.
        larga = "La inteligencia artificial " + " ".join(["aprende de muchísimos ejemplos distintos"] * 12) + "."
        p = armado.plan_con_ajustes(self.EDUCATIVO, None, 0, {"escenas": [{"id": e["id"], "dialogo": [larga]}]})
        r6 = p["validacion"][5]
        self.assertTrue(r6["ok"] and r6["aplicada"], r6)
        # Sin cerdo ni terror, también en lo que se escribe a mano.
        p = armado.plan_con_ajustes(self.EDUCATIVO, None, 0, {"escenas": [{"id": e["id"], "dialogo": ["Hoy comemos lechón."]}]})
        self.assertNotIn("lechón", json.dumps([x["voz"] for x in p["escenas"]], ensure_ascii=False))

    def _falso_piper(self, texto, voz, destino, velocidad=1.0):
        with wave.open(str(destino), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(22050)
            w.writeframes(b"\x00\x00" * int(22050 * 0.3 * max(1, len(texto.split())) / velocidad))

    def test_voces_por_personaje_piper(self):
        plan = copy.deepcopy(self._plan("el profe explica la fotosíntesis a sus alumnos en el salón"))
        plan["voz"]["motor"] = "piper"
        antes = (voz._piper, voz.motores, voz.piper_voces, voz.CACHE)
        with tempfile.TemporaryDirectory() as tmp:
            try:
                voz._piper, voz.CACHE = self._falso_piper, Path(tmp) / "cache"
                voz.piper_voces = lambda: sorted(voz.PIPER_VOCES.values())
                voz.motores = lambda: {"gemini": {"listo": False}, "piper": {"listo": True}, "say": {"listo": False}}
                voces, notas = voz.generar(plan, Path(tmp) / "audio")
            finally:
                voz._piper, voz.motores, voz.piper_voces, voz.CACHE = antes
            reparto = plan["voz_reparto"]
            self.assertEqual(set(reparto), {"profesor", "estudiante", "estudiante2"})
            self.assertEqual(len({(v["voz"], v["velocidad"]) for v in reparto.values()}), 3)  # tres voces distinguibles
            for e in plan["escenas"]:
                v = voces[e["id"]]
                self.assertEqual(len(v["lineas"]), len(e["datos"]["cine"]["dialogo"]))
                ultimo = v["lineas"][-1]
                self.assertAlmostEqual(ultimo["fin"], v["dur"], places=2)
                with wave.open(str(v["archivo"])) as w:
                    self.assertEqual(w.getframerate(), 24000)
            from backlot.local.cine import labios
            labios.aplicar(plan, voces)
            self.assertTrue(all(e["datos"]["cine"]["labios"]["fuente"] == "duracion" for e in plan["escenas"]))
            self.assertTrue(any("español latinoamericano" in n for n in notas))

    def test_gemini_un_pedido_con_dos_voces(self):
        import base64
        import io
        plan = copy.deepcopy(self._plan(self.EDUCATIVO))
        plan["voz"]["motor"] = "gemini"
        tres = copy.deepcopy(self._plan("el profe explica la fotosíntesis a sus alumnos en el salón"))
        tres["voz"]["motor"] = "gemini"
        pedidos = []

        class Respuesta(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

        def urlopen(req, timeout=0):
            if "generativelanguage" not in getattr(req, "full_url", str(req)):
                raise OSError("solo Gemini en esta prueba")  # Ollama u otros: como si no estuvieran
            pedidos.append(json.loads(req.data))
            pcm = base64.b64encode(b"\x00\x00" * 24000 * 30).decode()
            return Respuesta(json.dumps({"candidates": [{"content": {"parts": [{"inlineData": {"mimeType": "audio/L16;rate=24000",
                                                                                                 "data": pcm}}]}}]}).encode())

        escenas = [e for e in plan["escenas"]]
        palabras, t = [], 0.5
        for e in escenas:
            for w in e["voz"].split():
                if voz._norm(w):
                    palabras.append({"w": voz._norm(w), "ini": t, "fin": t + 0.3})
                    t += 0.35
            t += 0.4
        antes = (voz.urllib.request.urlopen, voz._palabras_whisper, voz.motores, voz.gemini_llave, voz.CACHE)
        with tempfile.TemporaryDirectory() as tmp:
            try:
                voz.urllib.request.urlopen = urlopen
                voz._palabras_whisper = lambda wav: palabras
                voz.motores = lambda: {"gemini": {"listo": True}, "piper": {"listo": False}, "say": {"listo": False}}
                voz.gemini_llave = lambda: "clave-de-prueba"
                voz.CACHE = Path(tmp) / "cache"
                voces, notas = voz.generar(plan, Path(tmp) / "audio")
                self.assertEqual(len(pedidos), 1)  # todo el video en UN pedido
                cfg = pedidos[0]["generationConfig"]["speechConfig"]["multiSpeakerVoiceConfig"]["speakerVoiceConfigs"]
                self.assertEqual(len(cfg), 2)
                self.assertEqual(len({c["voiceConfig"]["prebuiltVoiceConfig"]["voiceName"] for c in cfg}), 2)
                texto = pedidos[0]["contents"][0]["parts"][0]["text"]
                for c in cfg:
                    self.assertIn(f"\n{c['speaker']}: ", "\n" + texto.split("\n", 1)[1])
                self.assertNotIn("clave-de-prueba", json.dumps(pedidos))
                self.assertEqual(set(voces), {e["id"] for e in escenas})
                for e in escenas:
                    self.assertEqual(len(voces[e["id"]]["lineas"]), len(e["datos"]["cine"]["dialogo"]))
                    self.assertTrue(voces[e["id"]]["lineas"][0].get("palabras"))
                # Repetir no vuelve a pedir: la voz queda en caché.
                voz.generar(plan, Path(tmp) / "audio2")
                self.assertEqual(len(pedidos), 1)
                # Con 3 personajes Gemini no sirve (2 voces por pedido): pasa a la siguiente voz y lo dice.
                _, notas = voz.generar(tres, Path(tmp) / "audio3")
                self.assertEqual(len(pedidos), 1)
                self.assertTrue(any("hasta 2 voces" in n for n in notas))
            finally:
                voz.urllib.request.urlopen, voz._palabras_whisper, voz.motores, voz.gemini_llave, voz.CACHE = antes

    def test_deepseek_cine_valida_antes_de_aceptar(self):
        from backlot.local import ia_guion
        bueno = {"biblia": {"objetivo": "Explicar qué es el reciclaje", "publico": "escolares", "tono": "cercano", "tema": "el reciclaje",
                            "tipo": "explicacion_educativa", "estructura": ["pregunta", "concepto", "ejemplo", "recapitulacion"],
                            "personajes": [{"id": "profe", "nombre": "Profesora Inés", "rol": "profesora", "actor": "persona", "genero": "f"},
                                           {"id": "alumno", "nombre": "Bruno", "rol": "estudiante", "actor": "nino", "genero": "m"}],
                            "relaciones": [{"a": "profe", "b": "alumno", "tipo": "enseña a"}], "lugar": {"id": "aula", "descripcion": "Un aula"},
                            "pregunta": "¿Qué es el reciclaje?", "desarrollo": "", "resolucion": "El reciclaje convierte lo que botamos en algo nuevo.",
                            "mensaje_final": "Recicla", "continuidad": []},
                 "escenas": [{"beat": "pregunta", "proposito": "Plantear la pregunta", "camara": {"plano": "dos_personajes", "movimiento": "acercarse_lento", "objetivo": "profe"},
                              "dialogo": [{"personaje": "profe", "texto": "¿Saben qué es el reciclaje?"}]},
                             {"beat": "concepto", "proposito": "Explicar", "dialogo": [{"personaje": "profe", "texto": "Es separar lo que botamos para que vuelva a servir."}]},
                             {"beat": "ejemplo", "proposito": "Ejemplo", "dialogo": [{"personaje": "alumno", "texto": "¿Como una botella?"},
                                                                                       {"personaje": "profe", "texto": "Sí, puede volver a ser botella."}]},
                             {"beat": "recapitulacion", "proposito": "Resumir", "dialogo": [{"personaje": "profe", "texto": "El reciclaje da una nueva vida a lo que botamos."}]}]}
        malo = copy.deepcopy(bueno)
        malo["biblia"]["lugar"]["id"] = "castillo"
        malo["escenas"][1]["personajes"] = [{"id": "profe", "accion": "volar"}]
        llamadas = []

        def falso(mensajes):
            llamadas.append(mensajes)
            return (copy.deepcopy(malo if len(llamadas) == 1 else bueno), {"total_tokens": 700})

        antes = (ia_guion._llamar, ia_guion.CACHE)
        with tempfile.TemporaryDirectory() as tmp:
            try:
                ia_guion._llamar, ia_guion.CACHE = falso, Path(tmp)
                r = ia_guion.escribir("una profesora explica qué es el reciclaje a un niño", "cin-educativo")
                self.assertEqual(len(llamadas), 2)  # una corrección con los errores del validador
                self.assertIn("castillo", llamadas[1][-1]["content"])
                self.assertTrue(all(x["ok"] for x in r["validacion"]))
                esc = ia_guion.obtener(r["id"])
                plan = armado.plan_de_escenario(esc, "una profesora explica qué es el reciclaje a un niño")
                self.assertEqual(len(llamadas), 2)  # armar el plan no vuelve a llamar
                self.assertEqual(plan["familia"], "cine")
                self.assertEqual([p["id"] for p in plan["biblia"]["personajes"]], ["profe", "alumno"])
                self.assertIn("vuelva a servir", " ".join(e["voz"] for e in plan["escenas"]))
                self._revisar_contrato(plan)
                ia_guion._llamar = lambda m: (copy.deepcopy(malo), {})
                with self.assertRaises(RuntimeError):
                    ia_guion.escribir("otra clase", "cin-educativo")
            finally:
                ia_guion._llamar, ia_guion.CACHE = antes

    def test_enrutado_y_recetario(self):
        for pedido, idea in (("una profesora explica qué es la IA y un estudiante pregunta", "cin-educativo"),
                             ("una vendedora le muestra a un cliente unas zapatillas", "cin-comercial"),
                             ("un presentador da la bienvenida en el auditorio de la empresa", "cin-institucional"),
                             ("dos amigos conversan sobre el reciclaje", "cin-conversacion"),
                             ("video con dos personajes que hablan de reciclaje", "cin-conversacion")):
            self.assertEqual(buscador.elegir(pedido)["elegida"], idea, pedido)
        for pedido, cat in (("qué es la inteligencia artificial", "educativo"), ("una llama camina por la montaña", "escena"),
                            ("telenovela donde la mamá le pregunta a su hijo", "novela"), ("una señora saluda en la plaza", "escena")):
            self.assertEqual(POR_ID[buscador.elegir(pedido)["elegida"]]["categoria"], cat, pedido)
        a = armado.analizar("una profesora explica qué es la IA y un estudiante pregunta", None, ["cine"], "cin-educativo")
        self.assertEqual(a["elegida"], "cin-educativo")
        self.assertFalse(a["recetario"]["usado"])
        from backlot.local.recetario.validar import CATEGORIAS
        self.assertNotIn("cine", CATEGORIAS)

    # El pedido del demo institucional que se renderiza con Piper.
    DEMO_INSTITUCIONAL = "presentación institucional de 45 segundos: un presentador presenta la empresa en un auditorio ante el público"

    def test_genero_en_los_datos_de_cada_escena(self):
        """El 3D ya no adivina el género por el id («estudiante» termina en -e): cada personaje de datos.cine lo trae de la biblia."""
        from backlot.local.cine import narrativa, validar
        motivacional = "un entrenador motiva a una estudiante que quiere dejar las matemáticas"
        for texto in (self.EDUCATIVO, self.INSTITUCIONAL, motivacional):
            with self.subTest(texto=texto[:40]):
                for plan in (narrativa.componer(texto), self._plan(texto, idea="cin-conversacion" if texto == motivacional else None)):
                    generos = {p["id"]: p["genero"] for p in plan["biblia"]["personajes"]}
                    self.assertTrue(set(generos.values()) <= {"f", "m"})
                    for e in plan["escenas"]:
                        c = e["datos"]["cine"] if "datos" in e else e
                        self.assertEqual({p["id"]: p.get("genero") for p in c["personajes"]}, generos)
        plan = self._plan(motivacional, idea="cin-conversacion")
        estudiante = next(p for p in plan["escenas"][0]["datos"]["cine"]["personajes"] if p["id"] == "estudiante")
        self.assertEqual(estudiante["genero"], "f")  # el id solo diría «m»
        self.assertIn('"id":"estudiante","actor":"persona","genero":"f"', plantilla.documento(plan))
        # DeepSeek: el género sale de la biblia (o de su voz) también en las escenas.
        d = {"biblia": {"tipo": "conversacion", "lugar": {"id": "sala"}, "tema": "el ahorro",
                        "personajes": [{"id": "estudiante", "nombre": "Ana", "voz": {"genero": "mujer"}}, {"id": "papa", "nombre": "Papá", "genero": "m"}]},
             "escenas": [{"beat": "contexto", "dialogo": [{"personaje": "estudiante", "texto": "Papá, ¿cómo ahorro?"}]},
                         {"beat": "cierre", "dialogo": [{"personaje": "papa", "texto": "Un poco cada semana."}]}]}
        p, _ = narrativa.desde_json(d)
        self.assertEqual([[x["genero"] for x in e["personajes"]] for e in p["escenas"]], [["f", "m"], ["f", "m"]])
        # Un cambio de género entre escenas es un cambio de identidad (revisión 1) y se devuelve el de la biblia.
        plan = copy.deepcopy(self._plan(self.EDUCATIVO))
        plan["escenas"][1]["datos"]["cine"]["personajes"][0]["genero"] = "m"
        r = validar.validar(plan)[0]
        self.assertIn("género", r["detalle"])
        self.assertEqual(plan["escenas"][1]["datos"]["cine"]["personajes"][0]["genero"], "f")

    def test_rotulos_no_tapan_la_accion(self):
        from backlot.local.cine import narrativa
        motivacional = "un entrenador motiva a una estudiante que quiere dejar las matemáticas"
        for texto in (self.EDUCATIVO, self.PRODUCTO, self.INSTITUCIONAL, self.DEMO_INSTITUCIONAL, motivacional):
            with self.subTest(texto=texto[:40]):
                plan = self._plan(texto, idea="cin-conversacion" if texto == motivacional else None)
                for e in plan["escenas"]:
                    c = e["datos"]["cine"]
                    self.assertIn("overlay", c)
                    if e["textos"].get("vinetas"):
                        # Solo en planos abiertos, y en el lado contrario a quien habla.
                        self.assertIn(c["camara"]["plano"], ("general", "dos_personajes", "cenital"))
                        xs = {p["id"]: p["posicion"][0] for p in c["personajes"]}
                        habla = xs[c["dialogo"][0]["personaje"]]
                        centro = sum(xs.values()) / len(xs)
                        self.assertEqual(c["overlay"]["lado"], "izq" if habla > centro + 0.15 else "der")
                    else:
                        self.assertIsNone(c["overlay"]["lado"])
        # Institucional: los logros iban en un primer plano del presentador; pasan a la siguiente escena abierta (el cierre).
        plan = self._plan(self.DEMO_INSTITUCIONAL)
        con = [e for e in plan["escenas"] if e["textos"].get("vinetas")]
        self.assertEqual([e["id"] for e in con], [plan["escenas"][-1]["id"]])
        self.assertIn("Un equipo comprometido", con[0]["textos"]["vinetas"])
        # Educativo: la profesora habla a la izquierda del cuadro → la columna va a la derecha.
        self.assertEqual(self._plan(self.EDUCATIVO)["escenas"][-1]["datos"]["cine"]["overlay"]["lado"], "der")
        # Si no queda una escena abierta después, las viñetas se quitan.
        escenas = [{"camara": {"plano": "general"}, "rotulos": {}, "personajes": [], "dialogo": []},
                   {"camara": {"plano": "primer_plano"}, "rotulos": {"vinetas": ["a"]}, "personajes": [], "dialogo": []}]
        narrativa._rotulos_en_planos_abiertos(escenas)
        self.assertEqual([e["rotulos"] for e in escenas], [{}, {}])
        # HTML: título chico en una banda arriba (15 %) que se va a los ~2,5 s solo en la escena 1; viñetas en el tercio libre.
        html = plantilla.documento(plan)
        primera = html.split('id="esc-' + plan["escenas"][0]["id"] + '"')[1].split("</section>")[0]
        self.assertRegex(primera, r'class="cine-arriba" data-oculta="2\.2"')
        self.assertIn('class="titulo cine-titulo"', primera)
        self.assertNotIn("titulo mediano", primera)
        self.assertEqual(html.count("data-oculta="), 1)
        self.assertIn('document.querySelectorAll("[data-oculta]")', html)
        self.assertRegex(plantilla.CSS_EXTRA, r"\.cine-arriba \{[^}]*max-height: 15%")
        self.assertIn('class="bloque cine-medio cine-lado cine-lado-der"', html)
        self.assertIn('"overlay":{"lado":"der"}', html)
        # Sin título de cine no va el script que lo oculta.
        self.assertNotIn("data-oculta", plantilla.documento(armado.analizar("dame 3 tips para dormir mejor")["plan"]))

    def test_lugar_nombrado_gana(self):
        from backlot.local.cine import narrativa
        casos = {
            self.DEMO_INSTITUCIONAL: "auditorio",
            "presenta la empresa en un auditorio ante el público y un colaborador cuenta su experiencia": "auditorio",
            "un profesor de la academia explica qué es Excel en la oficina": "oficina",              # no el aula de «academia»
            "la gerente presenta los resultados del mes en el auditorio: las ventas subieron 20 %": "auditorio",  # no su oficina
            "una doctora conversa con su paciente en la sala sobre el lavado de manos": "sala",
            "presentación institucional de la empresa en la oficina": "oficina",
            # En una institucional, la organización que se presenta no es el escenario: va al auditorio.
            "presentación institucional de la Botica San Pedro": "auditorio",
            "video institucional del colegio San José": "auditorio",
            # Fuera de una institucional, «la empresa» sigue armando la oficina.
            "dos trabajadores de la empresa conversan sobre la seguridad": "oficina",
        }
        for texto, lugar in casos.items():
            with self.subTest(texto=texto):
                p = narrativa.componer(texto)
                self.assertEqual((p["interpretacion"]["lugar"], p["biblia"]["lugar"]["id"]), (lugar, lugar))
                self.assertTrue(all(e["lugar"] == lugar for e in p["escenas"]))
        p = narrativa.componer("presentación institucional de la Botica San Pedro")
        self.assertFalse(any("consultorio" in a for a in p["avisos"]))

    def test_tema_institucional(self):
        from backlot.local.cine import narrativa
        casos = {
            self.DEMO_INSTITUCIONAL: "nuestra empresa",
            self.INSTITUCIONAL: "nuestra academia de idiomas",
            "presentación institucional de la Botica San Pedro": "Botica San Pedro",
            "video institucional del colegio San José": "Colegio San José",
            "video institucional del colegio": "nuestro colegio",
            "presentación institucional de la Municipalidad de Miraflores": "Municipalidad de Miraflores",
            "presentación institucional de la municipalidad": "nuestra municipalidad",
            "presentación institucional de la ONG Manos Unidas": "ONG Manos Unidas",
            "video institucional de una ONG": "nuestra ONG",
            "video institucional de Frigo Foods": "Frigo Foods",
            "un presentador presenta la empresa Frigo Foods en el auditorio": "Frigo Foods",
            "presentación institucional de la empresa de Lima": "nuestra empresa de Lima",
            "video institucional": "nuestra empresa",
            "video institucional con un presentador": "nuestra empresa",
            # Sin marcas (recetario/SEMILLAS.md), tampoco como nombre de la organización.
            "presentación institucional de la empresa Coca Cola": "nuestra empresa",
            "un presentador presenta la empresa Nike": "nuestra empresa",
            "video institucional de Nike": "nuestra empresa",
        }
        for texto, tema in casos.items():
            with self.subTest(texto=texto):
                p = narrativa.componer(texto)
                self.assertEqual(p["tipo"], "presentacion_institucional")
                self.assertEqual((p["interpretacion"]["tema"], p["biblia"]["tema"]), (tema, tema))
                # El kicker «INSTITUCIONAL» rotula el tipo de video; el título y lo que se dice no lo usan como tema.
                dicho = json.dumps([[d["texto"] for d in e["dialogo"]] for e in p["escenas"]] + [p["escenas"][0]["rotulos"]["titulo"]], ensure_ascii=False)
                self.assertNotRegex(dicho.lower(), r"institucional|segundos")
                self.assertIn(f"Bienvenidos a {tema}.", dicho)
                self.assertEqual(re.sub(r"</?b>", "", p["escenas"][0]["rotulos"]["titulo"]), tema[:1].upper() + tema[1:])
        # Sin organización, «nuestra empresa» y un aviso honesto; si dijo «la empresa», sin aviso.
        self.assertTrue(any("nuestra empresa" in a for a in narrativa.componer("video institucional")["avisos"]))
        self.assertFalse(any("organización" in a for a in narrativa.componer(self.DEMO_INSTITUCIONAL)["avisos"]))
        # El demo completo (armado + validador) también queda limpio.
        plan = self._plan(self.DEMO_INSTITUCIONAL)
        self.assertEqual(plan["biblia"]["tema"], "nuestra empresa")
        self.assertNotIn("institucional", json.dumps([e["voz"] for e in plan["escenas"]], ensure_ascii=False).lower())
        self._revisar_contrato(plan)


if __name__ == "__main__":
    unittest.main()


class TomasMezcladas(unittest.TestCase):
    TEXTO = ("Un carro maneja por el desierto al atardecer. Luego llega a la playa. "
             "De noche un barco navega por el mar y luego un cóndor vuela sobre los Andes. De 1 minuto.")

    def test_varias_frases_son_varias_escenas(self):
        L = guion.tomas(self.TEXTO)
        self.assertEqual([(x["t"]["actor"], x["t"]["lugar"]) for x in L],
                         [("auto", "desierto"), ("auto", "playa"), ("barco", "mar"), ("condor", "montana")])
        # «Luego llega a la playa» hereda el carro y el atardecer de la frase anterior.
        self.assertEqual((L[1]["t"]["accion"], L[1]["t"]["momento"]), ("llegar", "atardecer"))

    def test_plan_con_tomas(self):
        p = armado.plan_con_ajustes(self.TEXTO, "esc-animada", 0, {})
        self.assertEqual(p["meta"], 60)
        lugares = [e["datos"]["escena"]["lugar"] for e in p["escenas"]]
        self.assertEqual(list(dict.fromkeys(lugares)), ["desierto", "playa", "mar", "montana"])
        self.assertEqual((p["escenas"][0]["tipo"], p["escenas"][-1]["tipo"]), ("portada", "cierre"))
        self.assertIn("Luego llega a la playa.", [e["voz"] for e in p["escenas"]])

    def test_una_frase_sigue_siendo_una_escena(self):
        self.assertEqual(guion.tomas("un carro pasaba por la Panamericana al atardecer"), [])
        self.assertEqual(guion.tomas("un perro corre en el parque. En formato vertical, con música."), [])
        self.assertEqual(guion.tomas("un perro corre en el parque. Luego el perro corre en el parque."), [])


class GrafoDeEscena(unittest.TestCase):
    """Grafo de escena (escenas/grafo.py): varios actores y objetos, rasgos, quién lleva qué, luces, hora y clima.
    Todo con reglas (vecinos_activos=False): no depende de que haya un modelo denso."""

    ANCIANO = "Un anciano con barba camina por un bosque oscuro, llevando una antorcha, mientras comienza a llover"

    def t(self, texto):
        from backlot.local.escenas.parser import interpretar
        return interpretar(texto, vecinos_activos=False)

    def test_tres_frases_de_referencia(self):
        t = self.t(self.ANCIANO)
        self.assertEqual((t["actor"], t["accion"], t["lugar"], t["momento"]), ("persona", "caminar", "selva", "lluvia"))
        self.assertEqual((t["hora"], t["clima"]), ("noche", "lluvia"))
        g = t["grafo"]
        a = g["actores"][0]
        self.assertEqual((a["id"], a["tipo"], a["nombre"], a["accion"], a["protagonista"]), ("actor1", "persona", "anciano", "caminar", True))
        self.assertEqual((a["rasgos"]["edad"], a["rasgos"].get("barba")), ("mayor", True))
        self.assertEqual([(o["tipo"], o["unido_a"]) for o in g["objetos"]], [("antorcha", "actor1.mano_derecha")])
        luz = g["luces"][0]
        self.assertEqual((luz["unido_a"], luz["tipo"], luz["parpadeo"]), ("objeto1", "puntual", True))
        self.assertEqual(g["faltan_piezas"], [])

        t = self.t("Un robot corre por una ciudad futurista bajo la lluvia")
        self.assertEqual((t["actor"], t["accion"], t["lugar"], t["momento"], t["clima"]), ("robot", "correr", "calle", "lluvia", "lluvia"))
        self.assertEqual(t["grafo"]["lugar"]["estilo"], ["futurista"])

        t = self.t("Un astronauta salta sobre la superficie de la luna")
        a = t["grafo"]["actores"][0]
        self.assertEqual((a["tipo"], a["rasgos"]["ropa"], a["rasgos"]["tocado"]), ("persona", "traje_espacial", "casco"))
        self.assertEqual(a["tupla"], "robot")  # la plantilla de hoy dibuja su sustituto; el grafo dice la verdad
        self.assertEqual((t["actor"], t["lugar"]), ("robot", "espacio"))

    def test_hora_y_clima_por_separado(self):
        from backlot.local.escenas import gramatica as G
        casos = {
            "una llama camina por la montaña de noche con viento": ("noche", "viento", "noche"),
            "un perro camina por el bosque oscuro": ("noche", "despejado", "noche"),
            "un auto azul oscuro pasa por la avenida": ("dia", "despejado", "dia"),
            "un carro pasa por la carretera de noche bajo una tormenta": ("noche", "tormenta", "lluvia"),
            "una combi va pasando por la avenida bajo la garúa": ("dia", "lluvia", "lluvia"),
            "un gato camina por la calle a medianoche": ("noche", "despejado", "noche"),
        }
        for frase, (hora, clima, momento) in casos.items():
            t = self.t(frase)
            self.assertEqual((t["hora"], t["clima"], t["momento"]), (hora, clima, momento), frase)
            self.assertEqual(G.momento_de(t["hora"], t["clima"]), t["momento"], frase)
        # Las mismas incompatibilidades de siempre, con su nota.
        t = self.t("un robot camina en la luna al atardecer con viento")
        self.assertEqual((t["momento"], t["hora"], t["clima"]), ("atardecer", "atardecer", "despejado"))
        self.assertTrue(any("viento" in a.lower() and "despejado" in a for a in t["ajustes"]), t["ajustes"])
        t = self.t("nieva en la playa y una tortuga camina")
        self.assertEqual((t["momento"], t["clima"]), ("niebla", "niebla"))

    def test_cantidades(self):
        casos = {"Dos niños juegan con una pelota en la playa": ("nino", 2, None), "Tres pájaros vuelan sobre el lago": ("pajaro", 3, None),
                 "Ocho perros corren por el campo": ("perro", 5, 8), "una pareja de esposos camina por la playa": ("persona", 2, None),
                 "unos gatos duermen en la plaza": ("gato", 3, None)}
        for frase, (tipo, n, pedida) in casos.items():
            a = self.t(frase)["grafo"]["actores"][0]
            self.assertEqual((a["tipo"], a["cantidad"], a.get("cantidad_pedida")), (tipo, n, pedida), frase)
        o = self.t("un niño con tres globos en el parque")["grafo"]["objetos"][0]
        self.assertEqual((o["tipo"], o["cantidad"]), ("globo", 3))

    def test_uniones_y_relaciones(self):
        g = self.t("Una niña sostiene un quinqué en la mano izquierda y un libro en la derecha")["grafo"]
        self.assertEqual([(o["tipo"], o["unido_a"]) for o in g["objetos"]], [("farol", "actor1.mano_izquierda"), ("libro", "actor1.mano_derecha")])
        g = self.t("Una abuela de pelo canoso y lentes lee un libro sentada en una banca de la plaza")["grafo"]
        self.assertIn({"de": "actor1", "tipo": "sobre", "a": "objeto2"}, g["relaciones"])
        self.assertEqual(g["objetos"][1]["unido_a"], "escena.suelo")
        g = self.t("Un perro sigue a un niño que lleva una cometa en la playa")["grafo"]
        self.assertEqual([a["tipo"] for a in g["actores"]], ["perro", "nino"])
        self.assertIn({"de": "actor1", "tipo": "sigue_a", "a": "actor2"}, g["relaciones"])
        self.assertEqual(g["objetos"][0]["unido_a"], "actor2.mano_derecha")
        g = self.t("Un explorador con binoculares mira a un cóndor en la montaña")["grafo"]
        self.assertIn({"de": "actor1", "tipo": "mira_a", "a": "actor2"}, g["relaciones"])
        self.assertEqual(g["actores"][1]["posicion"], "arriba")
        g = self.t("Una niña con un globo y su perro corren en el parque")["grafo"]
        self.assertEqual(([a["tipo"] for a in g["actores"]], g["objetos"][0]["tipo"]), (["nino", "perro"], "globo"))
        # El globo de fiesta que alguien lleva ya no se vuelve el globo aerostático de la tupla.
        self.assertEqual(self.t("Un niño con un globo")["actor"], "nino")
        self.assertEqual(self.t("Un globo aerostático flota sobre el valle")["actor"], "globo")
        # Montado: quien rema va en la canoa.
        g = self.t("Un señor rema en su canoa por el lago al amanecer")["grafo"]
        self.assertIn({"de": "actor2", "tipo": "monta", "a": "actor1"}, g["relaciones"])

    def test_luces_segun_la_hora(self):
        noche = self.t("Un barco navega de noche cerca del faro")["grafo"]
        self.assertEqual((noche["objetos"][0]["unido_a"], noche["luces"][0]["tipo"]), ("escena.fondo", "foco_giratorio"))
        self.assertEqual(self.t("Un barco navega de día cerca del faro")["grafo"]["luces"], [])  # el faro apagado de día
        poste = self.t("Un hombre espera el bus en la calle de noche bajo un poste de luz")["grafo"]
        self.assertEqual([l["unido_a"] for l in poste["luces"]], ["objeto1"])
        self.assertIn({"de": "actor1", "tipo": "junto_a", "a": "objeto1"}, poste["relaciones"])
        fogata = self.t("Una familia acampa junto a una fogata en el campo")["grafo"]
        self.assertEqual(fogata["luces"][0]["unido_a"], "objeto1")  # el fuego alumbra siempre

    def test_rasgos(self):
        casos = {"Un hombre mayor camina por el parque": {"edad": "mayor"},
                 "Una abuela camina por la plaza": {"edad": "mayor"},
                 "una mujer joven corre en la playa": {"edad": "joven"},
                 "Un chef con delantal blanco camina por la plaza": {"ropa": "delantal", "color_ropa": "#f4f4ef", "tocado": "gorro"},
                 "Un niño con mochila azul y gorra roja camina en el parque": {"edad": "nino", "mochila": True, "tocado": "gorra",
                                                                              "color_tocado": "#d62828", "color_mochila": "#1f5fd6"},
                 "Un hombre calvo con bigote espera en la calle": {"pelo": "calvo", "bigote": True},
                 "una niña de cola de caballo salta en el parque": {"pelo": "recogido"},
                 "una señora con lentes de sol y casaca roja camina por la calle": {"lentes": "sol", "ropa": "abrigo", "color_ropa": "#d62828"},
                 "un bombero corre por la calle": {"ropa": "uniforme_generico", "tocado": "casco"}}
        for frase, esperado in casos.items():
            g = self.t(frase)["grafo"]
            r = g["actores"][0]["rasgos"]
            self.assertEqual({k: r.get(k) for k in esperado}, esperado, frase)
            self.assertEqual(len(g["actores"]), 1, frase)  # «cola de caballo» no es un caballo; «mujer joven» es una sola
        # «hombre mayor» es el mismo actor de persona que «anciano»; «un morral» es la mochila.
        self.assertTrue(self.t("Una joven con un morral camina por la montaña")["grafo"]["actores"][0]["rasgos"]["mochila"])
        self.assertEqual(self.t("Un hombre mayor camina con una lámpara de aceite")["grafo"]["objetos"][0]["tipo"], "farol")

    def test_lo_que_falta_se_dice(self):
        # (el violín ya tiene pieza 3D: lo que falta ahora es, por ejemplo, un trineo)
        g = self.t("Un señor con un trineo camina por la calle")["grafo"]
        self.assertEqual(g["objetos"], [])
        self.assertEqual([(x["tipo"], x["texto"]) for x in g["faltan_piezas"]], [("objeto", "trineo")])
        self.assertIn("No tengo un modelo de «trineo»", g["faltan_piezas"][0]["mensaje"])
        g = self.t("Un perro con sombrero camina por la calle")["grafo"]
        self.assertEqual([(x["tipo"], x["texto"], x["actor"]) for x in g["faltan_piezas"]], [("rasgo", "sombrero", "actor1")])
        g = self.t("Un dinosaurio camina por la selva")["grafo"]
        self.assertEqual([(x["tipo"], x["texto"], x["sustituto"]) for x in g["faltan_piezas"]], [("actor", "dinosaurio", "persona")])
        # Lo que no es una cosa no cuenta como pieza que falta.
        for frase in ("un perro corre con calma por el parque", "una niña saluda con la mano en la plaza",
                      "un niño camina con cuidado por la calle"):
            self.assertEqual(self.t(frase)["grafo"]["faltan_piezas"], [], frase)
        a = armado.analizar("un señor con un trineo camina por la calle")
        self.assertIn("No tengo un modelo de «trineo»: no se dibuja.", a["avisos"])

    def test_tuplas_viejas_iguales_y_determinismo(self):
        from backlot.local.escenas import gramatica as G
        from backlot.local.escenas import parser
        for frase, esperado in EscenasAnimadas.FRASES.items():
            t = self.t(frase)
            self.assertEqual(tuple(t[c] for c in ("actor", "accion", "lugar", "momento", "camara"))[: len(esperado)], esperado, frase)
            self.assertEqual(t["grafo"]["actores"][0].get("tupla", t["grafo"]["actores"][0]["tipo"]), t["actor"], frase)
            self.assertEqual(G.momento_de(t["hora"], t["clima"]), t["momento"], frase)
            self.assertEqual(json.dumps(t, sort_keys=True), json.dumps(self.t(frase), sort_keys=True), frase)
        # Las versiones cambian el momento: hora y clima lo siguen, y datos.escena llega coherente.
        t = self.t("una llama camina por la montaña")
        for i in range(3):
            v, _ = parser.version(t, i)
            d = parser.datos_escena(v)
            self.assertEqual(G.momento_de(d["hora"], d["clima"]), d["momento"])
            self.assertEqual((d["grafo"]["hora"], d["grafo"]["clima"]), (d["hora"], d["clima"]))
        # Si el editor cambia el actor, el protagonista del grafo es el nuevo (sin la antorcha en la mano).
        t = self.t(self.ANCIANO)
        d = parser.datos_escena({**t, "actor": "perro", "accion": "correr"})
        self.assertEqual((d["grafo"]["actores"][0]["tipo"], d["grafo"]["actores"][0]["accion"]), ("perro", "correr"))
        self.assertEqual(d["grafo"]["objetos"][0]["unido_a"], "escena.suelo")
        # Sin grafo (plan guardado antes): uno mínimo de un solo actor.
        d = parser.datos_escena({"actor": "auto", "accion": "manejar", "lugar": "carretera", "momento": "noche", "camara": "lateral"})
        self.assertEqual((d["hora"], d["clima"], len(d["grafo"]["actores"])), ("noche", "despejado", 1))

    def test_narracion_con_objetos_y_rasgos(self):
        from backlot.local.escenas import narracion
        t = self.t(self.ANCIANO)
        primera = narracion.lineas(t, 0, Path("/nonexistent"))[0][0]
        self.assertEqual(primera, "El anciano con barba camina por el bosque de noche, con una antorcha, bajo la lluvia.")
        # Sin nada nuevo, la narración es la de siempre.
        t = self.t("un carro pasaba por la Panamericana al atardecer")
        self.assertEqual(narracion.lineas(t, 0, Path("/nonexistent"))[0][0], "El carro avanza por la Panamericana al atardecer.")
        self.assertIsNone(narracion.valores_ricos(t))
        t = self.t("Una abuela con lentes espera en la plaza con un libro")
        for i in range(3):
            self.assertNotIn("con lentes con", narracion.lineas(t, i)[0][0])

    def test_plan_lleva_el_grafo(self):
        a = armado.analizar(self.ANCIANO)
        self.assertEqual(a["elegida"], "esc-animada")
        self.assertEqual((a["parametros"]["escena"]["hora"], a["parametros"]["escena"]["clima"]), ("noche", "lluvia"))
        d = a["plan"]["escenas"][0]["datos"]["escena"]
        self.assertEqual((d["hora"], d["clima"]), ("noche", "lluvia"))
        self.assertEqual([o["tipo"] for o in d["grafo"]["objetos"]], ["antorcha"])
        self.assertEqual(a["plan"]["escena"]["grafo"], d["grafo"])

    def test_catalogo(self):
        from backlot.local.escenas import objetos as O
        from backlot.local.recetario.validar import PROHIBIDO
        self.assertTrue(40 <= len(O.MANUAL) <= 70)
        self.assertGreater(len(O.CATALOGO), 900)   # con las piezas 3D generadas (datos/objetos_piezas.json)
        self.assertEqual(len(O.POR_ID), len(O.CATALOGO))
        for o in O.CATALOGO:
            if o.get("generado"):
                self.assertIn(o["unir"], ("mano", "ambas_manos", "espalda", "cabeza", "suelo", "mesa", "fondo"), o["id"])
                self.assertEqual(o["pieza"], o["id"])
                self.assertIsNone(PROHIBIDO.search(json.dumps(o, ensure_ascii=False)), o["id"])
                self.assertEqual((O.buscar("un " + o["sinonimos"][0], semantica=False) or {}).get("id"), o["id"], o["sinonimos"][0])
                continue
            self.assertTrue({"id", "nombre", "genero", "sinonimos", "descripcion", "categoria", "unir", "tamano"} <= set(o), o["id"])
            self.assertIn(o["unir"], ("mano", "ambas_manos", "espalda", "cabeza", "suelo", "mesa", "fondo"), o["id"])
            self.assertEqual(len(o["tamano"]), 3)
            self.assertIsNone(PROHIBIDO.search(json.dumps(o, ensure_ascii=False)), o["id"])
            if o.get("luz"):
                self.assertTrue({"tipo", "color", "intensidad", "alcance", "parpadeo", "solo_oscuro"} <= set(o["luz"]), o["id"])
            # Cada nombre se encuentra por reglas (salvo los que el léxico ya toma como actor).
            if not o.get("actor"):
                self.assertEqual((O.buscar(o["nombre"], semantica=False) or {}).get("id"), o["id"], o["nombre"])
        for frase, id_ in {"una lámpara de aceite": "farol", "un morral": "mochila", "unas velitas": "vela", "la caña de pescar": "cana_pescar",
                           "un tomatodo": "botella", "un morralito": "mochila"}.items():
            self.assertEqual(O.buscar(frase, semantica=False)["id"], id_, frase)
        self.assertIsNone(O.buscar("una espada", semantica=False))
        # El corrector de tipeo ya no cambia «paraguas» por «piraguas» (que es una canoa).
        from backlot.local.escenas import gramatica as G
        self.assertEqual(G.normalizar_chat("paraguas lonchera carpita"), "paraguas lonchera carpita")

    def test_catalogo_con_piezas(self):
        """Las ~1 200 piezas de assets/js/piezas/catalogo.json entran al catálogo del parser: las entradas a mano ganan
        (y dicen qué pieza las dibuja), sin armas, marcas, cielo ni rasgos, y lo generado está al día."""
        from backlot.local.escenas import objetos as O
        datos = json.loads(O.CATALOGO_PIEZAS.read_text(encoding="utf-8"))["piezas"]
        ids_piezas = {e["id"] for e in datos}
        self.assertEqual(json.loads(O.GENERADO.read_text(encoding="utf-8"))["firma"], O.firma_piezas(),
                         "rehacer con: python -m backlot.local.escenas.objetos --generar")
        for o in O.MANUAL:   # la pieza de cada entrada a mano existe (o no hay, y se dice con None)
            self.assertTrue(o["pieza"] is None or o["pieza"] in ids_piezas, o["id"])
        self.assertEqual(O.POR_ID["farol"]["pieza"], "farol_queroseno")
        # Gana lo hecho a mano: «lámpara de aceite» es el farol (aunque haya una pieza que se llame así).
        for frase, id_ in {"una lámpara de aceite": "farol", "una antorcha": "antorcha", "un florero": "florero", "un violín": "violin",
                           "una sartén": "sarten", "un pan": "pan_frances", "un remo": "remo", "unas naranjas": "naranja"}.items():
            self.assertEqual((O.buscar(frase, semantica=False) or {}).get("id"), id_, frase)
        # Nada de armas, cielo ni rasgos (esos van en el cuerpo); una palabra suelta necesita su artículo.
        for frase in ("un cuchillo", "una espada", "el sol", "la luna", "una gorra", "un sombrero", "sobre", "el pez naranja"):
            self.assertFalse(any(h["id"] not in O.MANUAL_POR_ID for h in O.en_texto(O._norm(frase))), frase)
        self.assertNotIn("cuchillo_mesa", O.POR_ID)
        self.assertNotIn("luna_llena", O.POR_ID)
        # Las anclas del significado no tapan una entrada que sí existe.
        self.assertNotIn("violín", O.anclas())
        self.assertIn("espada", O.anclas())
        # Las reglas siguen rápidas con ~20 000 patrones.
        import time
        t0 = time.perf_counter()
        for _ in range(50):
            O.en_texto(O._norm("una señora cocina; sobre la mesa hay una olla, un florero y una canasta con panes"))
        self.assertLess((time.perf_counter() - t0) / 50, 0.01)

    def test_grafo_a_3d(self):
        """Lo que el 3D necesita del grafo: la pieza de cada objeto, dónde va y qué luz da."""
        g = self.t("Un niño camina por el bosque de noche con una antorcha")["grafo"]
        o = g["objetos"][0]
        self.assertEqual((o["tipo"], o["pieza"], o["unido_a"]), ("antorcha", "antorcha", "actor1.mano_derecha"))
        self.assertEqual(g["luces"][0]["unido_a"], o["id"])
        g = self.t("Una señora cocina; sobre la mesa hay una olla y un florero")["grafo"]
        self.assertEqual([(x["tipo"], x["unido_a"]) for x in g["objetos"]],
                         [("mesa", "escena.suelo"), ("olla", "objeto1.encima"), ("florero", "objeto1.encima")])
        self.assertEqual(g["relaciones"], [])   # nadie se sienta en la mesa
        g = self.t("Una profesora explica en el aula; sobre el escritorio hay un libro y una laptop")["grafo"]
        self.assertEqual([x["unido_a"] for x in g["objetos"][1:]], ["objeto1.encima", "objeto1.encima"])
        self.assertTrue(g["objetos"][0]["pieza"].startswith("escritorio"))
        g = self.t("Un pescador con una red y un remo en la playa al atardecer")["grafo"]
        self.assertEqual([(x["tipo"], x["pieza"]) for x in g["objetos"]], [("red_pesca", "red_pesca"), ("remo", "remo_madera")])
        # Una pieza generada con luz que solo se enciende de noche.
        dia = self.t("Un hombre espera en la plaza junto a un farol colonial")["grafo"]
        noche = self.t("Un hombre espera en la plaza de noche junto a un farol colonial")["grafo"]
        self.assertEqual((len(dia["luces"]), len(noche["luces"])), (0, 1))
        # Lo que no tiene pieza no lleva «pieza» (el 3D no lo dibuja) pero sigue en el grafo.
        g = self.t("Un niño con una cámara de fotos en el parque")["grafo"]
        self.assertEqual([(x["tipo"], x.get("pieza")) for x in g["objetos"]], [("camara_fotos", None)])

    def test_busqueda_por_significado(self):
        """La compuerta del significado con vectores falsos: gana a las anclas, se separa del resto, no es un
        parecido de letras. Prueba la lógica sin depender de un modelo instalado."""
        from unittest import mock
        import numpy as np
        from backlot.local import vectores
        from backlot.local.escenas import objetos as O
        textos = [o["descripcion"] for o in O.CATALOGO] + list(O.anclas())
        dim = len(textos)

        def uno(i, ruido=0.0):
            v = np.full(dim, ruido, dtype=np.float32)
            v[i] = 1.0
            return v / np.linalg.norm(v)

        i_mochila = next(i for i, o in enumerate(O.CATALOGO) if o["id"] == "mochila")
        i_bandera = next(i for i, o in enumerate(O.CATALOGO) if o["id"] == "bandera")
        i_espada = len(O.CATALOGO) + list(O.anclas()).index("espada")
        consultas = {"bolso de espalda": uno(i_mochila, 0.02), "espada": uno(i_espada, 0.02), "bandeja": uno(i_bandera, 0.02)}
        with mock.patch.object(vectores, "modelo", return_value="falso"), \
                mock.patch.object(vectores, "lote", side_effect=lambda ts, tipo="documento": np.stack([uno(textos.index(x)) for x in ts])), \
                mock.patch.object(vectores, "matriz", side_effect=lambda ts, tipo, nombre: np.stack([uno(textos.index(x)) for x in ts])), \
                mock.patch.object(vectores, "vector", side_effect=lambda x, tipo="consulta": consultas.get(x)):
            O._indice.clear()
            self.assertEqual(O.por_significado("bolso de espalda")["id"], "mochila")
            self.assertIsNone(O.por_significado("espada"))   # más cerca de un ancla que del catálogo
            self.assertIsNone(O.por_significado("bandeja"))  # parecido de letras con «bandera»
        O._indice.clear()


class CamaraPorTexto(unittest.TestCase):
    """camara_texto.py: frases de cámara en español → pista de segmentos, sin IA y sin adivinar en silencio."""

    # (frase, [segmentos esperados]); cada segmento: claves a comprobar. «obj» = tipo:parte|id|palabra, «t» = (inicio, fin) como (f, s).
    CASOS = [
        ("la cámara empieza lejos y se acerca lentamente a su cara",
         [{"mov": "acercarse", "obj": "parte:cara", "de.plano": "general", "a.plano": "primer_plano", "velocidad": "lenta", "curva": "suave",
           "de.azimut": -35.0}]),  # a la cara sin ángulo dicho: de tres cuartos por delante
        ("gira alrededor del carro", [{"mov": "orbita", "obj": "actor:auto", "sentido": "der", "a.giro": 120.0}]),
        ("toma desde arriba", [{"mov": "encuadre", "de.elevacion": 86.0, "a.elevacion": 86.0}]),
        ("sigue al cóndor desde atrás y luego sube para mostrar las montañas",
         [{"mov": "seguimiento", "obj": "actor:condor", "de.azimut": 180.0, "seguir": True, "t": ((0, 0), (0.5, 0))},
          {"mov": "grua", "sentido": "arriba", "a.alza": 20.0, "a.dist": 2.2, "fin": "lugar:montañas", "entrada": "continua", "seguir": True, "t": ((0.5, 0), (1, 0))}]),
        ("plano detalle de las manos", [{"mov": "encuadre", "obj": "parte:manos", "de.plano": "detalle"}]),
        ("cámara en mano, temblorosa", [{"mov": "encuadre", "mano": 0.6}]),
        ("efecto vértigo", [{"mov": "dolly_zoom", "de.fov": 24.0, "a.fov": 62.0, "de.plano": "medio", "a.plano": "medio"}]),
        ("corte a primer plano a los 3 segundos",
         [{"mov": "encuadre", "de.plano": None, "t": ((0, 0), (0, 3))},
          {"mov": "encuadre", "entrada": "corte", "de.plano": "primer_plano", "t": ((0, 3), (1, 0))}]),
        ("Se acerca despacio a la cara en 4 s; luego gira 90° a la derecha",
         [{"mov": "acercarse", "obj": "parte:cara", "a.plano": "primer_plano", "t": ((0, 0), (0, 4))},
          {"mov": "orbita", "sentido": "der", "a.giro": 90.0, "de.plano": "primer_plano", "entrada": "continua", "t": ((0, 4), (1, 0))}]),
        ("sin mover la cámara", [{"mov": "fijo", "mano": 0.0}]),
        ("la cámara se aleja rápidamente hasta un plano general", [{"mov": "alejarse", "a.plano": "general", "velocidad": "rapida", "curva": "brusca"}]),
        ("zoom a su cara", [{"mov": "zoom", "sentido": "adentro", "obj": "parte:cara", "a.plano": "primer_plano"}]),
        ("abre el zoom lentamente", [{"mov": "zoom", "sentido": "afuera", "a.zoom": 1.8, "velocidad": "lenta"}]),
        ("contrapicado, de frente", [{"de.elevacion": -25.0, "de.azimut": 0.0}]),
        ("picado de tres cuartos", [{"de.elevacion": 35.0, "de.azimut": -45.0}]),
        ("a ras del suelo, de lado, con gran angular", [{"de.elevacion": -6.0, "de.azimut": -90.0, "de.fov": 75.0}]),
        ("plano holandés", [{"de.holandes": 14.0}]),
        ("la cámara da una vuelta completa alrededor del perro", [{"mov": "orbita", "obj": "actor:perro", "a.giro": 360.0}]),
        ("gira media vuelta a la izquierda", [{"mov": "orbita", "sentido": "izq", "a.giro": -180.0}]),
        ("la cámara panea 60 grados a la derecha", [{"mov": "paneo", "sentido": "der", "a.paneo": -60.0}]),
        ("paneo a la izquierda", [{"mov": "paneo", "sentido": "izq", "a.paneo": 40.0}]),
        ("inclina hacia arriba para mostrar el cielo", [{"mov": "inclinacion", "sentido": "arriba", "a.inclina": 25.0, "fin": "horizonte:cielo"}]),
        ("travelling lateral de izquierda a derecha", [{"mov": "travelling", "sentido": "der", "de.lateral": -0.25, "a.lateral": 0.25, "curva": "lineal"}]),
        ("la cámara baja hasta el suelo", [{"mov": "grua", "sentido": "abajo", "a.alza": -60.0}]),
        ("efecto vértigo alejándose", [{"mov": "dolly_zoom", "sentido": "afuera", "de.fov": 62.0, "a.fov": 24.0}]),
        ("primer plano con teleobjetivo", [{"de.plano": "primer_plano", "de.fov": 16.0}]),
        ("lente de 85 mm", [{"de.fov": 16.07}]),
        ("a los 2 segundos la cámara se acerca a la profesora",
         [{"mov": "encuadre", "t": ((0, 0), (0, 2))}, {"mov": "acercarse", "fin": "actor:persona", "a.dist": 0.55, "t": ((0, 2), (1, 0))}]),
        ("durante la mitad, plano general; después primer plano de la cara",
         [{"de.plano": "general", "t": ((0, 0), (0.5, 0))}, {"entrada": "corte", "obj": "parte:cara", "de.plano": "primer_plano", "t": ((0.5, 0), (1, 0))}]),
        ("la segunda mitad gira alrededor", [{"mov": "encuadre", "t": ((0, 0), (0.5, 0))}, {"mov": "orbita", "t": ((0.5, 0), (1, 0))}]),
        ("al final se aleja", [{"mov": "alejarse", "a.dist": 1.9, "t": ((0.6667, 0), (1, 0))}]),
        ("en los últimos 2 segundos se aleja mucho", [{"t": ((0, 0), (1, -2))}, {"mov": "alejarse", "a.dist": 3.0, "t": ((1, -2), (1, 0))}]),
        ("cámara fija desde arriba", [{"mov": "fijo", "de.elevacion": 86.0}]),
        ("sin cortes: primero plano general, luego primer plano",
         [{"de.plano": "general"}, {"mov": "acercarse", "entrada": "continua", "de.plano": "general", "a.plano": "primer_plano"}]),
        ("primero plano general, luego se acerca a su cara y al final gira alrededor",
         [{"de.plano": "general", "t": ((0, 0), (0.3333, 0))}, {"mov": "acercarse", "fin": "parte:cara", "t": ((0.3333, 0), (0.6667, 0))},
          {"mov": "orbita", "t": ((0.6667, 0), (1, 0))}]),
        ("al final gira alrededor. Primero se acerca a su cara",
         [{"mov": "acercarse", "obj": "parte:cara"}, {"mov": "orbita"}]),
        ("no gires, solo acércate un poco", [{"mov": "acercarse", "a.dist": 0.8}]),
        ("cámara en mano, temblorosa. Se acerca al niño.", [{"mov": "acercarse", "obj": "actor:nino", "mano": 0.6}]),
        ("cámara un poco temblorosa", [{"mano": 0.3}]),
        ("muy temblorosa, cámara en mano", [{"mano": 0.9}]),
        ("toma estable, sin temblor", [{"mano": 0.0}]),
        ("primerísimo primer plano de los ojos", [{"obj": "parte:cara", "de.plano": "primerisimo"}]),
        ("plano medio de la vendedora", [{"obj": "actor:persona", "de.plano": "medio"}]),
        ("la cámara sigue a la llama de lado", [{"mov": "seguimiento", "obj": "actor:llama", "de.azimut": -90.0, "seguir": True}]),
        ("vista aérea del valle", [{"obj": "lugar:valle", "de.elevacion": 55.0, "de.plano": "general"}]),
        ("la cámara se acerca a la botella hasta un plano detalle", [{"mov": "acercarse", "obj": "objeto:botella", "a.plano": "detalle"}]),
        ("de 0 a 3 segundos plano general y luego corte a primer plano",
         [{"de.plano": "general", "t": ((0, 0), (0, 3))}, {"entrada": "corte", "de.plano": "primer_plano", "t": ((0, 3), (1, 0))}]),
        ("la cámara orbita 45 grados en sentido antihorario", [{"mov": "orbita", "sentido": "izq", "a.giro": -45.0}]),
        ("gira alrededor del carro mientras sube", [{"mov": "orbita", "a.giro": 120.0, "a.alza": 35.0, "tambien": ["grua"]}]),
        ("sigue al perro y gira alrededor de él", [{"mov": "orbita", "obj": "actor:perro", "seguir": True}]),
        ("la cámara se va para atrás", [{"mov": "alejarse"}]),
        ("la cámara sigue a un cóndor que vuela sobre las montañas", [{"mov": "seguimiento", "obj": "actor:condor", "de.elevacion": 16.0}]),
    ]

    @staticmethod
    def _obj(o):
        if not o:
            return None
        return f"{o['tipo']}:{o.get('parte') or o.get('id') or o['palabra']}"

    def _valor(self, s, clave):
        if clave == "mov":
            return s["movimiento"]["tipo"]
        if clave == "sentido":
            return s["movimiento"]["sentido"]
        if clave == "tambien":
            return [x["tipo"] for x in s["movimiento"]["tambien"]]
        if clave == "obj":
            return self._obj(s["objetivo"])
        if clave == "fin":
            return self._obj(s["objetivo_fin"])
        if clave == "t":
            return ((s["inicio"]["f"], s["inicio"]["s"]), (s["fin"]["f"], s["fin"]["s"]))
        if "." in clave:
            a, b = clave.split(".")
            return s[a][b]
        return s[clave]

    def setUp(self):
        from unittest import mock
        from backlot.local import camara_texto
        self.C = camara_texto
        self._sin_vecinos = mock.patch.object(camara_texto, "_vecino", return_value=None)  # pruebas sin modelo denso
        self._sin_vecinos.start()

    def tearDown(self):
        self._sin_vecinos.stop()

    def test_frases_y_pistas(self):
        self.assertGreaterEqual(len(self.CASOS), 40)
        for frase, esperados in self.CASOS:
            with self.subTest(frase=frase):
                p = self.C.interpretar(frase)
                self.assertEqual(p["no_entendido"], [], p["resumen"])
                self.assertEqual(len(p["segmentos"]), len(esperados), p["resumen"])
                for s, esp in zip(p["segmentos"], esperados):
                    for clave, valor in esp.items():
                        v = self._valor(s, clave)
                        if isinstance(valor, float) and isinstance(v, (int, float)):
                            self.assertAlmostEqual(v, valor, places=2, msg=f"{clave} en «{frase}»")
                        else:
                            self.assertEqual(v, valor, f"{clave} en «{frase}»")
                self.assertTrue(p["resumen"])

    def test_no_entendido(self):
        p = self.C.interpretar("la cámara hace una pirueta mágica")
        self.assertEqual(p["segmentos"], [])
        self.assertEqual(p["no_entendido"], ["la cámara hace una pirueta mágica"])
        p = self.C.interpretar("se acerca a la cara y baila salsa")
        self.assertEqual(p["segmentos"][0]["movimiento"]["tipo"], "acercarse")
        self.assertEqual(p["no_entendido"], ["baila salsa"])
        p = self.C.interpretar("haz algo bonito. Luego gira alrededor")
        self.assertEqual(p["no_entendido"], ["haz algo bonito"])
        self.assertEqual([s["movimiento"]["tipo"] for s in p["segmentos"]], ["orbita"])

    def test_determinista_y_esquema(self):
        t = "sigue al cóndor desde atrás y luego sube para mostrar las montañas. Cámara en mano."
        a, b = self.C.interpretar(t), self.C.interpretar(t)
        self.assertEqual(json.dumps(a, sort_keys=True), json.dumps(b, sort_keys=True))
        self.assertEqual(a["version"], 1)
        self.assertNotEqual(a["id"], self.C.interpretar(t, "video")["id"])
        for s in a["segmentos"]:
            self.assertEqual(set(s["de"]), set(self.C._encuadre()))
            self.assertIn(s["movimiento"]["tipo"], self.C.MOVIMIENTOS)
            self.assertIn(s["curva"], ("suave", "lineal", "brusca"))
            self.assertEqual(s["mano"], 0.6)  # el estilo vale para toda la pista
        json.dumps(a)  # todo es JSON

    def test_resumen_en_espanol(self):
        r = self.C.interpretar("Se acerca despacio a la cara en 4 s; luego gira 90° a la derecha")["resumen"]
        self.assertTrue(r.startswith("Se acerca despacio a la cara"), r)
        self.assertIn("en 4 s; luego gira 90° a la derecha", r)

    def test_vecinos_dicen_lo_que_entendieron(self):
        from unittest import mock
        with mock.patch.object(self.C, "_vecino", return_value="la cámara sube"):
            p = self.C.interpretar("la toma asciende hasta las nubes de algodón")  # «asciende» sí es regla: no pasa por vecinos
            self.assertEqual(p["segmentos"][0]["fuente"], "reglas")
            p = self.C.interpretar("xyz qwerty")
            self.assertEqual(p["segmentos"][0]["fuente"], "vecinos")
            self.assertEqual(p["segmentos"][0]["movimiento"]["tipo"], "grua")
            self.assertIn("entendido como «la cámara sube»", p["resumen"])

    def test_pedido_principal(self):
        resto, cam = self.C.separar("Un cóndor vuela sobre los Andes. La cámara lo sigue desde atrás y luego sube para mostrar las montañas.")
        self.assertEqual(resto, "Un cóndor vuela sobre los Andes.")
        self.assertTrue(cam.startswith("La cámara lo sigue"))
        resto, cam = self.C.separar("un perro corre en el parque y la cámara se acerca a su cara")
        self.assertEqual((resto, cam), ("un perro corre en el parque.", "la cámara se acerca a su cara."))
        self.assertEqual(self.C.separar("un perro se acerca a la cámara en el parque")[1], "")  # la cámara no es el sujeto
        self.assertEqual(self.C.separar("un auto pasa por la carretera al atardecer")[1], "")
        resto, cam = self.C.separar("la cámara sigue a un cóndor que vuela sobre las montañas")
        self.assertEqual(resto, "la cámara sigue a un cóndor que vuela sobre las montañas")  # sin la cámara no queda escena

    def test_plan_lleva_la_pista(self):
        a = armado.analizar("Un cóndor vuela sobre los Andes. La cámara lo sigue desde atrás y luego sube para mostrar las montañas.")
        plan = a["plan"]
        self.assertEqual(plan["escena"]["actor"], "condor")
        self.assertEqual(plan["camara"]["pista"]["alcance"], "video")
        tres = [e for e in plan["escenas"] if e.get("tres")]
        self.assertTrue(tres and all(e["datos"]["pista_camara"]["id"] == plan["camara"]["pista"]["id"] for e in tres))
        sin = armado.analizar("un auto pasa por la carretera al atardecer")["plan"]
        self.assertFalse(sin.get("camara"))
        self.assertFalse(any("pista_camara" in (e.get("datos") or {}) for e in sin["escenas"]))

    def test_editor_de_escena(self):
        texto = "una llama camina por la montaña"
        plan = armado.plan_con_ajustes(texto, None, 0, {})
        e1 = plan["escenas"][1]["id"]
        plan = armado.plan_con_ajustes(texto, None, 0, {"escenas": [{"id": e1, "camara": "gira 90 grados alrededor de la llama"}]})
        d = plan["escenas"][1]["datos"]
        self.assertEqual(d["camara_texto"], "gira 90 grados alrededor de la llama")
        self.assertEqual(d["pista_camara"]["alcance"], "escena")
        self.assertEqual(d["pista_camara"]["segmentos"][0]["movimiento"]["grados"], 90.0)
        self.assertNotIn("pista_camara", plan["escenas"][2]["datos"])
        plan = armado.plan_con_ajustes(texto, None, 0, {"escenas": [{"id": e1, "camara": ""}]})
        self.assertNotIn("pista_camara", plan["escenas"][1]["datos"])


class HistoriasBiblicas(unittest.TestCase):
    """Las 1000 historias bíblicas (recetario/semillas/cuento-biblia*.json), su cita y el selector de la interfaz."""

    def test_mil_historias_unicas_y_validas(self):
        from backlot.local.recetario import biblia
        from backlot.local.recetario.validar import validar_archivo
        lista = biblia.historias()
        self.assertEqual(len(lista), 1000)
        self.assertEqual(len({h["id"] for h in lista}), 1000)
        self.assertEqual(len({h["titulo"].lower() for h in lista}), 1000)
        for ruta in biblia.archivos():
            n, errores = validar_archivo(ruta.stem, estricto=True)
            self.assertEqual(errores, [], ruta.name)
        # Títulos e ids únicos también frente a los demás cuentos de la categoría.
        n, errores = validar_archivo("cuento", estricto=True)
        self.assertEqual(errores, [])

    def test_cada_historia_cierra_con_una_cita_que_existe(self):
        from backlot.local.recetario import biblia
        for h in biblia.historias():
            with self.subTest(h["id"]):
                cs = biblia.citas(h["referencia"])  # ValueError si el libro, el capítulo o el versículo no existen
                self.assertTrue(all(c["v1"] is not None for c in cs), "capítulo y versículos")
                self.assertIn(h["testamento"], ("antiguo", "nuevo"))
                self.assertIn(h["seccion"], biblia.NOMBRE_SECCION)
                self.assertEqual(h["libro"], cs[0]["libro"])

    def test_citas_rechaza_referencias_falsas(self):
        from backlot.local.recetario import biblia
        self.assertEqual(biblia.citas("Génesis 6:9–8:22; Hebreos 11:7")[0]["cap2"], 8)
        self.assertEqual(biblia.referencia("Dios cumple (Génesis 9:8–17)"), "Génesis 9:8–17")
        for mala in ("Génesis 51:1", "Génesis 1:32", "Juan 3:16–2", "Gen 1:1", "Hechos 29:1", "Abdías 2:1", "Salmos 151:1"):
            with self.assertRaises(ValueError, msg=mala):
                biblia.citas(mala)

    def test_teologia_y_reglas_para_ninos(self):
        from backlot.local.recetario import biblia
        malas = re.compile(r"\bdomingo|\bsangr|infiern|purgatori|fantasm|\bdemoni|\bdiabl|satan[aá]s|\besp[ií]ritus\b|\bbaal\b|"
                           r"\bbruj|hechicer|adivin|borrach|\bcerveza|la virgen\b", re.I)
        for ruta in biblia.archivos():
            for s in json.loads(ruta.read_text(encoding="utf-8"))["semillas"]:
                texto = " ".join(p[0] for p in s["partes"]) + " " + s["moraleja"]
                self.assertIsNone(malas.search(texto), f"{s['id']}: {malas.search(texto)}")
                self.assertIn(s.get("musica"), {"coral", "calma", "infantil", "alegre", "epico", "cuna"}, s["id"])
                # «Vino» (la bebida) solo en Caná, y donde alguien se niega a tomarlo (Daniel, los recabitas).
                if s["id"] not in ("biblia-jesus-en-la-boda-de-cana", "biblia-daniel-y-la-comida-sana", "biblia-los-recabitas-obedecen"):
                    self.assertNotRegex(texto, r"\bvino\b(?! (a|al|de|del|desde|con|por|para|hasta|la|el|un|una|otra|el día)\b)", s["id"])

    def test_rutas_del_selector(self):
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        from backlot.local import api

        async def json_propio(request):
            return await request.json()

        app = FastAPI()
        api.registrar(app, json_propio=json_propio, exigir_origen=lambda r: None, carpeta_proyecto=lambda pid: None,
                      ui_html=lambda *a: None)
        c = TestClient(app)
        d = c.get("/api/local/biblia").json()
        self.assertEqual(d["total"], 1000)
        self.assertEqual([t["id"] for t in d["testamentos"]], ["antiguo", "nuevo"])
        self.assertEqual(d["historias"][0]["id"], "biblia-la-creacion-en-seis-dias")  # Génesis 1 primero, el pasaje más amplio antes
        self.assertTrue({"id", "titulo", "referencia", "seccion", "testamento"} <= set(d["historias"][0]))
        # Una historia nueva funciona aunque el índice del recetario aún no se haya recompilado.
        r = c.get("/api/local/biblia/biblia-la-oracion-de-jabes/plan").json()
        self.assertEqual(r["escenario"], "biblia-la-oracion-de-jabes--familia")
        self.assertEqual(r["plan"]["idea"], "cue-biblia")
        self.assertEqual(r["plan"]["escenario"], "biblia-la-oracion-de-jabes--familia")
        self.assertIn("(1 Crónicas 4:9–10)", json.dumps(r["plan"], ensure_ascii=False))
        self.assertEqual(c.get("/api/local/biblia/no-existe/plan").status_code, 404)
        # El estudio usa el camino de siempre (analizar con escenario): la historia elegida va primero.
        a = armado.analizar("La oración de Jabes", "cue-biblia", escenario="biblia-la-oracion-de-jabes--familia")
        self.assertEqual(a["versiones"][0]["escenario"], "biblia-la-oracion-de-jabes--familia")
        self.assertEqual(a["versiones"][0]["etiqueta"], "Sugerida")
