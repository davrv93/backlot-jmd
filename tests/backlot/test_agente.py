"""Pruebas del puente con DeepSeek Harness: sin red, sin agente real."""

import io
import json
import unittest
import zipfile
from unittest import mock

from backlot import agente


def _exportado(registros: list[dict]) -> bytes:
    crudo = io.BytesIO()
    with zipfile.ZipFile(crudo, "w") as z:
        z.writestr("session.v4.jsonl", "\n".join(json.dumps(r) for r in registros))
    return crudo.getvalue()


def _usuario(texto: str, origen: str = "user") -> dict:
    return {"type": "user/message", "time": 1, "data": {"content": [{"type": "text", "text": texto}], "source": {"kind": origen}}}


def _agente(texto: str, tokens: int = 10) -> dict:
    return {"type": "assistant/message", "time": 2, "data": {
        "message": {"content": [{"type": "text", "text": texto}]}, "usage": {"totalTokens": tokens}}}


class ConversacionTest(unittest.TestCase):
    def leer(self, registros: list[dict]) -> dict:
        with mock.patch.object(agente, "_sesiones", return_value={"demo": "session-1"}), \
             mock.patch.object(agente, "_vivo", return_value="http://127.0.0.1:1/?token=x"), \
             mock.patch.object(agente, "_asegurar_escucha"), \
             mock.patch.object(agente, "_pedir", return_value=_exportado(registros)), \
             mock.patch.object(agente, "saldo", return_value=2.0), \
             mock.patch.object(agente, "_saldos", return_value={"demo": 2.5}), \
             mock.patch.object(agente, "buscar_dsh", return_value="/bin/dsh"):
            return agente.conversacion("demo")

    def test_oculta_instrucciones_y_notas_del_arnes(self):
        charla = self.leer([
            _usuario("Haz un video" + agente.MARCA + "reglas internas"),
            _usuario("<system-reminder>contexto</system-reminder>", origen="runtime"),
            {"type": "turn/start", "data": {"turn": 1}},
            _agente("Voy a leer la guía."),
            _agente("Listo: propuesta lista.", tokens=30),
            {"type": "turn/end", "data": {"turn": 1}},
        ])
        self.assertEqual([(m["rol"], m["texto"]) for m in charla["mensajes"]],
                         [("tu", "Haz un video"), ("agente", "Listo: propuesta lista.")])
        self.assertFalse(charla["trabajando"])
        self.assertEqual(charla["tokens"], 40)
        self.assertEqual(charla["costo"], 0.5)

    def test_turno_abierto_y_permiso_pendiente(self):
        charla = self.leer([
            _usuario("Renderiza"),
            {"type": "turn/start", "data": {"turn": 1}},
            {"type": "tool/call", "data": {"callId": "c1", "name": "bash", "arguments": json.dumps({"command": "touch /x"})}},
            {"type": "approval/asked", "data": {"id": "a1", "toolName": "bash", "callId": "c1", "reason": "escalate: fuera de la carpeta"}},
        ])
        self.assertTrue(charla["trabajando"])
        self.assertEqual(charla["permiso"]["orden"], "touch /x")
        self.assertEqual(charla["permiso"]["motivo"], "fuera de la carpeta")
        self.assertFalse(charla["permiso"]["respondible"])

    def test_permiso_decidido_ya_no_se_muestra(self):
        charla = self.leer([
            {"type": "turn/start", "data": {"turn": 1}},
            {"type": "approval/asked", "data": {"id": "a1", "toolName": "bash", "callId": "c1"}},
            {"type": "approval/decided", "data": {"id": "a1", "outcome": "rejected"}},
        ])
        self.assertIsNone(charla["permiso"])


class RespuestaTest(unittest.TestCase):
    def test_respuesta_del_tablero_llega_con_texto_humano(self):
        with mock.patch.object(agente, "buscar_dsh", return_value="/bin/dsh"), \
             mock.patch.object(agente, "hablar") as hablar:
            self.assertTrue(agente.avisar_respuesta("demo", "script", "cambios", "más corto"))
        proyecto, dicho, instrucciones = hablar.call_args.args
        self.assertEqual((proyecto, dicho), ("demo", "Pido cambios en Guion: más corto"))
        self.assertIn("awaiting_human", instrucciones)

    def test_sin_agente_instalado_no_envia(self):
        with mock.patch.object(agente, "buscar_dsh", return_value=None):
            self.assertFalse(agente.avisar_respuesta("demo", "script", "aprobar", ""))


if __name__ == "__main__":
    unittest.main()
