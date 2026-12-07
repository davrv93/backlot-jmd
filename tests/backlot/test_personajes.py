"""Personajes de los cuentos y de las historias bíblicas: registro de actores (gramática ↔ fábricas 3D) y rasgo «ropa».

No renderiza: revisa que cada id nuevo tenga su clase, nombres, sinónimos y fábrica 3D, y que la ropa antigua se lea.
    .venv/bin/python -m pytest tests/backlot/test_personajes.py
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path

from backlot.local.escenas import gramatica as G
from backlot.local.escenas import rasgos as R

JS = Path(__file__).resolve().parents[2] / "tools/video/templates/estudio-local/assets/js"
NUEVOS = ("oveja", "burro", "camello", "leon", "paloma", "gallina", "pato", "conejo", "oso", "zorro", "rana", "cabra",
          "elefante", "jirafa", "ballena", "bebe")
# Actores que dibuja modelos-3d.js (no son fábricas de actores-3d.js).
MODELOS_VIEJOS = {"auto", "avion", "barco", "cohete", "dron", "robot", "pelota"}


def _fabricas(texto: str, objeto: str) -> set[str]:
    """Claves «id(m1, m2, e) {» del objeto de fábricas de un módulo JS."""
    i = texto.index(objeto)
    cuerpo = texto[i:]
    return set(re.findall(r"^  ([a-z_]+)\(m1, m2, e\) \{", cuerpo, re.M))


def _clase_js() -> dict[str, str]:
    texto = (JS / "acciones-3d.js").read_text(encoding="utf-8")
    bloque = texto[texto.index("const CLASE = {"):]
    bloque = bloque[: bloque.index("};")]
    return dict(re.findall(r"([a-z_]+): \"([a-z_]+)\"", bloque))


class RegistroDeActores(unittest.TestCase):
    def test_ids_nuevos_en_la_gramatica(self):
        for a in NUEVOS:
            self.assertIn(a, G.ACTORES, a)
            self.assertIn(G.CLASE[a], G.CLASES, a)
            self.assertIn(a, G.NOMBRE_ACTOR, a)
            self.assertIn(a, G.LEX_ACTOR, a)
            self.assertIn(a, G.ACTOR_LUGARES, a)
            self.assertEqual(G.MODELO_3D[a], a)
        self.assertEqual(G.CLASE["paloma"], "animal_aire")
        self.assertEqual(G.CLASE["ballena"], "animal_agua")
        self.assertEqual(G.CLASE["bebe"], "persona")
        self.assertEqual(G.CLASE["gallina"], "animal_tierra")   # camina y picotea, no vuela

    def test_cada_actor_tiene_acciones_y_lugares_validos(self):
        for a in NUEVOS:
            self.assertTrue(any(t[0] == a for t in G.combinaciones()), a)
            natural = G.ACCION_NATURAL[a][0]
            self.assertTrue(any(G.valido(a, natural, l) for l in G.LUGAR_NATURAL[a]), (a, natural))
        self.assertTrue(G.valido("paloma", "volar", "campo"))
        self.assertTrue(G.valido("pato", "nadar", "lago") and G.valido("pato", "caminar", "parque"))
        self.assertTrue(G.valido("ballena", "saltar", "mar") and not G.valido("ballena", "caminar", "playa"))
        self.assertTrue(G.valido("rana", "saltar", "parque") and G.valido("rana", "nadar", "lago"))
        self.assertTrue(G.valido("bebe", "dormir", "campo") and G.valido("bebe", "flotar", "rio"))
        self.assertFalse(G.valido("bebe", "caminar", "campo"))
        self.assertFalse(G.valido("elefante", "saltar", "selva"))

    def test_sinonimos(self):
        casos = {"un cordero come en el campo": ("oveja", "cordero"), "el burrito camina por la carretera": ("burro", "burrito"),
                 "una palomita vuela sobre el campo": ("paloma", "paloma"), "la ballena salta en el mar": ("ballena", "ballena"),
                 "el niño Jesús duerme en el pesebre": ("bebe", "Niño Jesús"), "un sapo salta en el lago": ("rana", "sapo"),
                 "dos borregos comen": ("oveja", "borrego"), "un dromedario cruza el desierto": ("camello", "dromedario"),
                 "una leona descansa en la selva": ("leon", "leona"), "un patito nada en el lago": ("pato", "patito"),
                 "el gallo canta en la granja": ("gallina", "gallo"), "un osito camina": ("oso", "osito"),
                 "una cabrita salta en la montaña": ("cabra", "cabra"), "la jirafa come": ("jirafa", "jirafa"),
                 "un elefante camina": ("elefante", "elefante"), "el zorro corre": ("zorro", "zorro"),
                 "un conejito salta": ("conejo", "conejo"), "una madre carga a su bebé": ("bebe", "bebé")}
        for frase, (actor, nombre) in casos.items():
            hallados = [(x["id"], x.get("nombre")) for x in G.analizar(frase)["actores"]]
            self.assertIn((actor, nombre), hallados, frase)
        # «las patas del perro» no es un pato
        self.assertEqual([x["id"] for x in G.analizar("las patas del perro")["actores"]], ["perro"])

    def test_cada_id_tiene_su_fabrica_3d_y_su_clase_en_js(self):
        actores = (JS / "actores-3d.js").read_text(encoding="utf-8")
        animales = (JS / "animales-3d.js").read_text(encoding="utf-8")
        fabricas = _fabricas(actores, "const FABRICAS = {") | _fabricas(animales, "export const FABRICAS_ANIMALES = {")
        self.assertIn("Object.assign(FABRICAS, FABRICAS_ANIMALES)", actores)
        for a in G.ACTORES:
            if a in MODELOS_VIEJOS:
                continue
            self.assertIn(G.MODELO_3D[a], fabricas, a)
        clase_js = _clase_js()
        for a in G.ACTORES:
            self.assertEqual(clase_js.get(a), G.CLASE[a], a)

    def test_fabricas_puras_de_t(self):
        # 3D.md: cada cuadro sale sólo de t
        for f in ("animales-3d.js", "vestuario-3d.js"):
            texto = (JS / f).read_text(encoding="utf-8")
            codigo = "\n".join(l for l in texto.splitlines() if not l.lstrip().startswith(("//", "*", "/*")))
            for prohibido in ("Math.random", "Date.now", "new Date", "performance.now", "requestAnimationFrame"):
                self.assertNotIn(prohibido, codigo, (f, prohibido))


class RopaAntigua(unittest.TestCase):
    def test_vocabulario(self):
        self.assertEqual(R.ROPA_DEFECTO, "moderna")
        for r in ("moderna", "tunica", "tunica_real"):
            self.assertIn(r, R.ROPAS)
        self.assertEqual(R.ROPAS_ANTIGUAS, ("tunica", "tunica_real"))

    def test_se_lee_del_texto(self):
        casos = {"un hombre con tunica marron y sandalias": "tunica", "una mujer con manto azul": "tunica",
                 "un pastor con ropa antigua": "tunica", "una reina con corona": "tunica_real",
                 "vestido de rey": "tunica_real", "un hombre con polo rojo": "casual"}
        for frase, ropa in casos.items():
            self.assertEqual(R.extraer(frase)[0].get("ropa"), ropa, frase)
        self.assertEqual(R.extraer("un hombre con tunica marron")[0].get("color_ropa"), "#7b4a2b")

    def test_roles(self):
        for rol in ("rey", "reina", "reyes", "principe", "princesa", "faraon"):
            self.assertEqual(R.de_rol(rol).get("ropa"), "tunica_real", rol)
        for rol in ("profeta", "apostol", "discipulos"):
            self.assertEqual(R.de_rol(rol).get("ropa"), "tunica", rol)
        self.assertEqual(R.de_rol("pastor"), {})   # un pastor puede ser de hoy: la época la decide la historia

    def test_la_parte_3d_conoce_los_valores(self):
        texto = (JS / "vestuario-3d.js").read_text(encoding="utf-8")
        self.assertIn('new Set(["tunica", "tunica_real"])', texto)
        for pieza in ("function tocado", "function corona", "export function vestir", "export function llevaBebe"):
            self.assertIn(pieza, texto)
        # nada de joyas: la corona es un aro con puntas, sin piedras
        codigo = "\n".join(l for l in texto.lower().splitlines() if not l.lstrip().startswith(("//", "*", "/*")))
        self.assertNotRegex(codigo, r"arete|collar|joya|gema|diamante|perla")


class RepartoYPuesta(unittest.TestCase):
    """Lo que manda el grafo de la puesta en escena (recetario/puesta.py) llega a los personajes 3D."""

    def test_reparto_por_edad_y_genero(self):
        av = (JS / "avatares-3d.js").read_text(encoding="utf-8")
        self.assertIn('p.edad === "mayor"', av)            # Noé, Samuel, Isaí: avatar mayor
        self.assertIn("grafo || {}).actores", av)          # se precargan los avatares de todo el reparto
        self.assertIn("function peloDe", av)               # canoso = gris, no blanco puro

    def test_gestos_jinetes_y_bebe(self):
        from backlot.local.recetario import puesta_datos as D
        act = (JS / "actores-3d.js").read_text(encoding="utf-8")
        ves = (JS / "vestuario-3d.js").read_text(encoding="utf-8")
        for g in ("ora", "abraza", "senala", "levanta_brazos", "habla"):
            self.assertIn(g, D.GESTOS)
            self.assertIn(f'case "{g}"', act)
        self.assertIn("export function conJinetes", ves)    # relación «monta»: burro, caballo, camello, barca
        self.assertIn("export function barbaDe", ves)
        self.assertIn('"en_brazos"', ves)                    # el bebé en brazos (en cualquier sentido de la relación)

    def test_profetas_y_tunica_sin_ropa_moderna(self):
        self.assertEqual(R.de_rol("profeta"), {"ropa": "tunica", "rol": "profeta"})
        self.assertEqual(R.de_rol("vidente").get("rol"), "profeta")
        ves = (JS / "vestuario-3d.js").read_text(encoding="utf-8")
        av = (JS / "avatares-3d.js").read_text(encoding="utf-8")
        self.assertIn("export function esProfeta", ves)
        for ref in ("samuel", "elias", "eliseo", "isaias", "jeremias", "natan", "moises", "juan_bautista"):
            self.assertIn(ref, ves)
        self.assertIn("function sinRopa", av)              # la ropa moderna se quita del cuerpo
        self.assertIn("function prendaTunica", av)         # la túnica cosida a los huesos es la única ropa
        self.assertIn("function barbaMechones", av)


if __name__ == "__main__":
    unittest.main()
