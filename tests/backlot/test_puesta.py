"""Puesta en escena 3D de los cuentos (backlot/local/recetario/puesta.py): las 1000 historias bíblicas y los cuentos
del recetario salen con escenas 3D y reparto; las 40 curadas cumplen lo esperado; nada prohibido; variaciones
reproducibles; y los actores que el 3D aún no tiene se degradan sin romper el plan."""

from __future__ import annotations

import json
import re
import unittest
from unittest import mock

from backlot.local import armado
from backlot.local.escenas import gramatica as G
from backlot.local.recetario import biblia, puesta, puesta_curadas
from backlot.local.recetario.validar import PROHIBIDO

PROHIBIDAS_PIEZAS = re.compile(r"espada|lanza|honda|flecha|arco_tiro|anillo|arete|collar|joya|pulsera|cerdo|chancho|serpiente")


def _plan(sid: str, variacion: int | None = None) -> dict:
    return armado.plan_elegido(biblia.semilla(sid)["titulo"], biblia.IDEA, 0, f"{sid}--{biblia.CONTEXTO}", None, variacion)


def _cuentos() -> list[dict]:
    return [s for s in json.loads((biblia.CARPETA / "cuento.json").read_text(encoding="utf-8"))["semillas"] if s.get("idea") in puesta.IDEAS]


def _toma(pz: dict, ref: str) -> list[dict]:
    return [t for t in pz["tomas"] if any(x["ref"] == ref for x in t["personas"])]


class TestPuesta(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        puesta.precalcular_todo()  # E5 en lote (si hay modelo): 1000 historias sin pedir vectores uno por uno

    def test_todas_las_historias_biblicas_tienen_plan_3d_con_reparto(self):
        historias = biblia.historias()
        self.assertEqual(len(historias), 1000)
        for h in historias:
            with self.subTest(historia=h["id"]):
                plan = _plan(h["id"])
                escenas = plan["escenas"]
                narradas = [e for e in escenas if e["tipo"] == "narracion"]
                self.assertGreaterEqual(sum(1 for e in narradas if e.get("tres") in ("escena", "cine")), 3)
                self.assertEqual((escenas[0]["tipo"], escenas[-1]["tipo"]), ("portada", "cierre"))
                self.assertTrue(any(e["tipo"] == "cita" for e in escenas))
                self.assertEqual(plan["calidad"], "alta")
                pz = plan["puesta"]
                self.assertTrue(pz["reparto"] or any(t["animales"] for t in pz["tomas"]), "sin reparto")
                for e in escenas:
                    if e.get("tres") == "escena":
                        d = e["datos"]["escena"]
                        self.assertTrue(G.valido(d["actor"], d["accion"], d["lugar"], d["momento"]), d)
                        self.assertEqual(G.momento_de(d["hora"], d["clima"]), d["momento"])
                        self.assertEqual(d["grafo"]["actores"][0]["protagonista"], True)
                # la narración es el texto de la historia, parte por parte
                self.assertEqual([e["voz"] for e in narradas], [p[0] for p in biblia.semilla(h["id"])["partes"]])

    def test_cuentos_del_recetario(self):
        cuentos = _cuentos()
        self.assertGreaterEqual(len(cuentos), 90)
        for s in cuentos:
            with self.subTest(cuento=s["id"]):
                esc = {"id": f"{s['id']}--x", "semilla": s["id"], "idea": s["idea"], "titulo": s["titulo"], "tema": s["tema"],
                       "descripcion": s["descripcion"], "claves": s["claves"], "contenido": {"partes": s["partes"], "moraleja": s["moraleja"]}}
                pz = puesta.de_escenario(esc)
                self.assertGreaterEqual(len(pz["tomas"]), 3)
                self.assertTrue(any(t["personas"] or t["animales"] for t in pz["tomas"]))
                ropas = {p["ropa"] for p in pz["reparto"].values()}
                if s["idea"] in ("cue-infantil", "cue-dormir", "cue-fabula"):
                    self.assertLessEqual(ropas, {"moderna"})
                else:
                    self.assertTrue(ropas <= {"tunica", "tunica_real"}, ropas)
                for i in range(len(pz["tomas"])):
                    d = puesta.datos_toma(pz, i)
                    self.assertTrue(G.valido(d["actor"], d["accion"], d["lugar"], d["momento"]), d)

    def test_un_cuento_de_animales_lo_protagoniza_el_animal(self):
        s = next(x for x in _cuentos() if x["id"] == "la-llamita-que-queria-ver-el-mar")
        pz = puesta.armar(s)
        for t in pz["tomas"]:
            self.assertEqual(t["animales"][0]["tipo"], "llama")
            self.assertFalse(t["personas"])  # «su mamá» es otra llama

    def test_curadas_existen_y_cumplen(self):
        biblicas = [k for k in puesta_curadas.CURADAS if k.startswith("biblia-")]
        self.assertGreaterEqual(len(biblicas), 40)
        for sid in biblicas:
            with self.subTest(historia=sid):
                s = biblia.semilla(sid)
                self.assertIsNotNone(s, sid)
                pz = puesta.armar(s)
                self.assertTrue(pz["curada"])
                self.assertEqual(len(pz["tomas"]), len(s["partes"]))
        # David es un niño pastor con ovejas
        for sid in ("biblia-david-el-pastorcito-elegido", "biblia-david-y-goliat"):
            pz = puesta.armar(biblia.semilla(sid))
            self.assertEqual(pz["reparto"]["david"]["edad"], "nino")
            self.assertTrue(any(a["tipo"] == "oveja" for t in pz["tomas"] for a in t["animales"]))
            plan = _plan(sid)
            david = [a for e in plan["escenas"] if e.get("tres") == "escena" for a in e["datos"]["escena"]["grafo"]["actores"] if a.get("ref") == "david"]
            self.assertTrue(david and all(a["tipo"] == "nino" and a["rasgos"]["ropa"] == "tunica" for a in david))
        # Daniel está con los leones, y los leones están tranquilos
        pz = puesta.armar(biblia.semilla("biblia-daniel-en-el-foso-de-los-leones"))
        con_leones = [t for t in _toma(pz, "daniel") if any(a["tipo"] == "leon" for a in t["animales"])]
        self.assertTrue(con_leones)
        for e in _plan("biblia-daniel-en-el-foso-de-los-leones")["escenas"]:
            for a in (e["datos"].get("escena") or {}).get("grafo", {}).get("actores", []):
                if a["tipo"] == "leon":
                    self.assertIn(a["accion"], ("dormir", "esperar"))
        # Noé con el arca y los animales
        pz = puesta.armar(biblia.semilla("biblia-noe-y-el-arca"))
        self.assertEqual(pz["reparto"]["noe"]["edad"], "mayor")
        self.assertTrue(any(any(o["pieza"] == "arca_noe" for o in t["objetos"]) and t["animales"] for t in _toma(pz, "noe")))
        # Ester es reina; María va con el niño Jesús en el pesebre
        self.assertEqual(puesta.armar(biblia.semilla("biblia-ester-la-reina-valiente"))["reparto"]["ester"]["ropa"], "tunica_real")
        pz = puesta.armar(biblia.semilla("biblia-el-nacimiento-de-jesus"))
        self.assertEqual(pz["reparto"]["jesus"]["edad"], "bebe")
        self.assertTrue(any(o["pieza"] == "pesebre" for t in _toma(pz, "maria") for o in t["objetos"]))

    def test_sin_violencia_ni_contenido_prohibido(self):
        for h in biblia.historias():
            plan = _plan(h["id"])
            with self.subTest(historia=h["id"]):
                for e in plan["escenas"]:
                    g = (e["datos"].get("escena") or {}).get("grafo") or {}
                    for o in g.get("objetos", []):
                        self.assertFalse(PROHIBIDAS_PIEZAS.search(o.get("pieza") or o["tipo"]), o)
                    for a in g.get("actores", []):
                        self.assertFalse(PROHIBIDAS_PIEZAS.search(a["tipo"]))
                        if a["tipo"] == "leon":
                            self.assertNotIn(a["accion"], ("correr", "saltar"))
                # lo que escribe la puesta (no el texto de la historia): sin «principiantes», «ya pe», marcas ni terror
                propio = json.dumps({"puesta": plan["puesta"], "chips": plan["escenas"][0]["textos"].get("chips"), "avisos": plan.get("avisos"),
                                     "rotulos": [e["textos"].get("lugar") for e in plan["escenas"]]}, ensure_ascii=False)
                self.assertIsNone(PROHIBIDO.search(propio))
        # Goliat cae fuera de cuadro: en la toma de la caída no está
        pz = puesta.armar(biblia.semilla("biblia-david-y-goliat"))
        self.assertFalse(any(x["ref"] == "goliat" for x in pz["tomas"][-1]["personas"]))
        # en el diluvio se ve el arca bajo la lluvia y nadie en el agua
        pz = puesta.armar(biblia.semilla("biblia-noe-y-el-arca"))
        for t in pz["tomas"]:
            if t["clima"] == "lluvia":
                self.assertFalse(t["personas"])
                self.assertTrue(any(o["pieza"] == "arca_flotando" for o in t["objetos"]))
        # Caná sigue diciendo «vino»
        plan = _plan("biblia-jesus-en-la-boda-de-cana")
        self.assertTrue(any("vino" in e["voz"] for e in plan["escenas"]))

    def test_variaciones_reproducibles(self):
        sid = "biblia-noe-y-el-arca"
        a, b, c = _plan(sid, 1), _plan(sid, 1), _plan(sid, 0)
        self.assertEqual(json.dumps(a, sort_keys=True), json.dumps(b, sort_keys=True))
        self.assertEqual(json.dumps(c, sort_keys=True), json.dumps(_plan(sid), sort_keys=True))
        firma = lambda p: [(e["datos"]["escena"]["camara"], e["datos"]["escena"]["hora"], e["datos"]["escena"]["color"])  # noqa: E731
                           for e in p["escenas"] if e.get("tres") == "escena"]
        self.assertNotEqual(firma(a), firma(c))
        self.assertEqual(a["puesta"]["variacion"], 1)
        # la hora que dice el texto no cambia con la variación (la noche de Belén sigue siendo de noche)
        n0, n2 = _plan("biblia-el-nacimiento-de-jesus", 0), _plan("biblia-el-nacimiento-de-jesus", 2)
        self.assertEqual([e["datos"]["escena"]["hora"] for e in n0["escenas"] if e.get("tres") == "escena"][3:5],
                         [e["datos"]["escena"]["hora"] for e in n2["escenas"] if e.get("tres") == "escena"][3:5])
        # por el editor: ajustes.variacion
        plan = armado.plan_con_ajustes("Noé y el arca", biblia.IDEA, 0, {"variacion": 1}, f"{sid}--{biblia.CONTEXTO}")
        self.assertEqual(plan["puesta"]["variacion"], 1)

    def test_sin_los_actores_nuevos_se_degrada(self):
        nuevos = {"oveja", "burro", "camello", "leon", "paloma", "gallina", "pato", "conejo", "oso", "zorro", "rana", "cabra", "elefante",
                  "jirafa", "ballena", "bebe"}
        real = puesta.listo
        with mock.patch.object(puesta, "listo", lambda a: a not in nuevos and real(a)):
            pz = puesta.armar(biblia.semilla("biblia-david-el-pastorcito-elegido"))
            ovejas = [a for t in pz["tomas"] for a in t["animales"] if a["tipo"] == "oveja"]
            self.assertTrue(ovejas and all(a["como"] == "pieza" for a in ovejas))  # quietas, no llamas
            self.assertIn("oveja", pz["pendientes"])
            d = puesta.datos_toma(pz, 2)
            self.assertTrue(any(o.get("en_lugar_de") == "oveja" and o["pieza"] == "oveja" for o in d["grafo"]["objetos"]))
            pz = puesta.armar(biblia.semilla("biblia-el-nacimiento-de-jesus"))
            self.assertIn("bebe", pz["pendientes"])
            self.assertTrue(any("bebé" in f["mensaje"] for f in pz["faltan_piezas"]))
            burro = puesta.datos_toma(pz, 0)["grafo"]["actores"]
            self.assertTrue(any(a["tipo"] == "burro" and a.get("tupla") == "caballo" for a in burro))  # se mueve: el más parecido
            plan = _plan("biblia-jonas-y-el-gran-pez")
            pez = [e["datos"]["escena"] for e in plan["escenas"] if e.get("tres") == "escena" and e["datos"]["escena"]["grafo"]["actores"][0]["tipo"] == "ballena"]
            self.assertTrue(pez and all(d["actor"] == "delfin" for d in pez))  # protagonista: la tupla usa el sustituto

    def test_versiculo_rvr_en_la_tarjeta(self):
        lineas, autor = puesta.versiculo("Salmos 23:1–6")
        self.assertEqual(autor, "Salmos 23:1")
        self.assertIn("Jehová es mi pastor;", lineas)
        self.assertIsNone(puesta.versiculo("Génesis 6:9–8:20"))


if __name__ == "__main__":
    unittest.main()
