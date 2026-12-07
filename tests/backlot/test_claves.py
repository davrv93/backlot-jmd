"""Keys page backend: saving, reading back only the state, and what the agent process receives."""

import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from backlot import claves


class Claves(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        raiz = Path(self.tmp.name)
        self.parches = [
            mock.patch.object(claves, "DEEPSEEK", raiz / "cfg" / "deepseek.env"),
            mock.patch.object(claves, "PROVEEDOR", raiz / "cfg" / "agente-proveedor.env"),
            mock.patch.object(claves, "ENV", raiz / ".env"),
            mock.patch.dict(os.environ, {}, clear=False),
        ]
        for p in self.parches:
            p.start()
        os.environ.pop("DEEPSEEK_API_KEY", None)
        os.environ.pop("OPENROUTER_API_KEY", None)

    def tearDown(self):
        for p in reversed(self.parches):
            p.stop()
        self.tmp.cleanup()

    def test_sin_claves(self):
        e = claves.estado()
        self.assertFalse(e["deepseek"]["configurada"])
        self.assertFalse(e["openrouter"]["configurada"])
        self.assertEqual(claves.entorno_agente(), {})

    def test_deepseek_guarda_y_no_devuelve_la_clave(self):
        e = claves.guardar_deepseek("  DEEPSEEK_API_KEY=sk-abcdefghijklmnop1234 \n")
        self.assertEqual(e["deepseek"], {"configurada": True, "final": "1234", "fuente": "pagina", "base": None})
        self.assertNotIn("sk-abcdefghijklmnop1234", str(e))
        self.assertEqual(claves.entorno_agente(), {"DEEPSEEK_API_KEY": "sk-abcdefghijklmnop1234"})
        if os.name != "nt":
            self.assertEqual(claves.DEEPSEEK.stat().st_mode & 0o777, 0o600)

    def test_otro_proveedor(self):
        claves.guardar_deepseek("clave-de-otro-proveedor-0001", "https://api.ejemplo.com/anthropic/")
        self.assertEqual(claves.entorno_agente(), {
            "DEEPSEEK_API_KEY": "clave-de-otro-proveedor-0001",
            "DEEPSEEK_BASE_URL": "https://api.ejemplo.com/anthropic",
            "DEEPSEEK_SEARCH_BASE_URL": "https://api.ejemplo.com/anthropic/v1"})
        claves.guardar_deepseek("sk-abcdefghijklmnop1234")
        self.assertIsNone(claves.proveedor_base())

    def test_rechaza_basura(self):
        for mala in ("", "corta", "sk-¿esto?-0000000000000000", "sk-ñandú-0000000000000000"):
            with self.assertRaises(ValueError):
                claves.guardar_deepseek(mala)
        with self.assertRaises(ValueError):
            claves.guardar_deepseek("sk-abcdefghijklmnop1234", "http://sin-https.example")

    def test_clave_del_entorno_no_viaja_al_agente(self):
        os.environ["DEEPSEEK_API_KEY"] = "sk-delentorno000000000000"
        self.assertEqual(claves.estado()["deepseek"]["fuente"], "entorno")
        self.assertEqual(claves.entorno_agente(), {})  # the agent already inherits the environment

    def test_openrouter_conserva_el_resto_del_env(self):
        claves.ENV.write_text("FAL_KEY=abc\nOPENROUTER_API_KEY=\nOPENMONTAGE_SOLO_PROVEEDOR=openrouter\n", encoding="utf-8")
        e = claves.guardar_openrouter("sk-or-v1-0123456789abcdef9876")
        self.assertEqual(e["openrouter"], {"configurada": True, "final": "9876", "fuente": "pagina"})
        texto = claves.ENV.read_text(encoding="utf-8")
        self.assertIn("FAL_KEY=abc", texto)
        self.assertIn("OPENMONTAGE_SOLO_PROVEEDOR=openrouter", texto)
        self.assertEqual(texto.count("OPENROUTER_API_KEY="), 1)
        claves.quitar_openrouter()
        self.assertNotIn("OPENROUTER_API_KEY", claves.ENV.read_text(encoding="utf-8"))
        self.assertIn("FAL_KEY=abc", claves.ENV.read_text(encoding="utf-8"))

    def test_env_nuevo_fija_openrouter_como_unico_proveedor(self):
        claves.guardar_openrouter("sk-or-v1-0123456789abcdef9876")
        self.assertIn("OPENMONTAGE_SOLO_PROVEEDOR=openrouter", claves.ENV.read_text(encoding="utf-8"))

    def test_quitar_deepseek(self):
        claves.guardar_deepseek("sk-abcdefghijklmnop1234", "https://api.ejemplo.com")
        self.assertFalse(claves.quitar_deepseek()["deepseek"]["configurada"])
        self.assertFalse(claves.DEEPSEEK.exists() or claves.PROVEEDOR.exists())


if __name__ == "__main__":
    unittest.main()
