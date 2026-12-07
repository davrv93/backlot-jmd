"""La página /local (Backlot Local): reglas de la interfaz que no deben volver a romperse.

Estáticas (siempre corren): sin diálogos nativos, sin emoji, sin «principiantes» ni «ya pe», cada id que usa el JS
existe en el HTML, una sola entrada al guion y los tres pasos. La de navegador (local_ui.cjs) levanta el servidor en un
puerto libre y recorre el flujo en 1280 y 390 px, claro y oscuro; se salta si no hay node + Playwright + Chrome."""

import os
import re
import shutil
import socket
import subprocess
import sys
import time
import unittest
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
UI = RAIZ / "backlot" / "ui"
PLANTILLAS = RAIZ / "tools" / "video" / "templates"
HTML, JS, CSS = (UI / f"local.{x}" for x in ("html", "js", "css"))
EMOJI = re.compile("[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F2FF]")


class Estaticas(unittest.TestCase):
    def setUp(self):
        self.html, self.js, self.css = HTML.read_text(), JS.read_text(), CSS.read_text()

    def test_sin_dialogos_nativos(self):
        self.assertIsNone(re.search(r"(?<![\w.])(window\.)?(alert|confirm|prompt)\s*\(", self.js))

    def test_sin_emoji_ni_palabras_vetadas(self):
        archivos = [HTML, JS, CSS] + sorted(PLANTILLAS.glob("estilo-*/estilo.*")) + [PLANTILLAS / "estilos-comun" / "nucleo.js"]
        for f in archivos:
            texto = f.read_text()
            self.assertIsNone(EMOJI.search(texto), f)
            self.assertNotRegex(texto.lower(), r"principiante|ya pe\b", f)

    def test_cada_id_del_js_existe(self):
        ids = set(re.findall(r'id="([^"]+)"', self.html))
        usados = set(re.findall(r'\$\("#([a-z0-9-]+)', self.js)) | set(re.findall(r'getElementById\("([a-z0-9-]+)"\)', self.js))
        self.assertFalse(usados - ids, f"ids que el JS usa y el HTML no tiene: {sorted(usados - ids)}")

    def test_ids_unicos_y_labels_validos(self):
        ids = re.findall(r'id="([^"]+)"', self.html)
        self.assertEqual(len(ids), len(set(ids)), [i for i in ids if ids.count(i) > 1])
        for destino in re.findall(r'for="([^"]+)"', self.html):
            self.assertIn(f'id="{destino}"', self.html, destino)
        for b in re.findall(r"<button\b[^>]*>", self.html):
            self.assertIn('type="', b, b)

    def test_tres_pasos_y_una_sola_entrada_al_guion(self):
        for paso in ('id="paso-tipo"', 'id="como"', 'id="revisar"', 'id="pasos-nav"'):
            self.assertIn(paso, self.html)
        self.assertEqual(len(re.findall(r'addEventListener\("click", abrirHoja\)', self.js)), 1)
        self.assertNotIn('id="editar-guion"', self.html)
        self.assertNotIn('id="nota-alta"', self.html)  # el tiempo estimado vive solo debajo de «Crear video»
        self.assertIn('id="estilos"', self.html)
        self.assertIn('role="radiogroup" aria-labelledby="l-estilo"', self.html)

    def test_tema_oscuro_y_foco_visible(self):
        self.assertIn("prefers-color-scheme: dark", self.css)
        self.assertRegex(self.css, r":focus-visible\s*\{[^}]*outline:\s*2px solid")


def _libre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@unittest.skipUnless(shutil.which("node"), "sin node")
class Navegador(unittest.TestCase):
    def test_flujo_de_tres_pasos(self):
        pw = Path(os.environ.get("BACKLOT_PLAYWRIGHT", Path.home() / "Documents/qa-taller-kit/pruebas/node_modules/playwright"))
        if not pw.exists():
            self.skipTest("sin Playwright de node (BACKLOT_PLAYWRIGHT)")
        puerto = _libre()
        srv = subprocess.Popen([sys.executable, "-m", "backlot", "serve", "--port", str(puerto)], cwd=RAIZ,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            base = f"http://127.0.0.1:{puerto}"
            for _ in range(60):
                try:
                    urllib.request.urlopen(base + "/local", timeout=2)
                    break
                except OSError:
                    time.sleep(0.5)
            r = subprocess.run(["node", str(Path(__file__).with_name("local_ui.cjs")), base, str(pw)],
                               capture_output=True, text=True, timeout=420)
            if r.returncode == 2 and "Executable doesn't exist" in (r.stderr + r.stdout):
                self.skipTest("Chrome no disponible para Playwright")
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        finally:
            srv.terminate()
            srv.wait(timeout=20)


if __name__ == "__main__":
    unittest.main()
