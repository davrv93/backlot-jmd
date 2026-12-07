"""Contract tests for openrouter_image with the HTTP layer and the catalog mocked.

No test reaches OpenRouter: `_openrouter.pedir` and the shared catalog module are
replaced, and the session network guard would block anything that slipped through.
"""

from __future__ import annotations

import base64
import io
import json
from contextlib import contextmanager

import pytest
from PIL import Image

from tools import _catalogo_openrouter as catalogo_or
from tools import _openrouter
from tools.base_tool import ToolStatus
from tools.graphics import openrouter_image
from tools.graphics.openrouter_image import OpenRouterImage, _a_png, _decodificar, _referencia
from tools.provider_pricing import PriceQuoteRequired
from tools.tool_registry import ToolRegistry

CATALOGO = [
    {"id": "google/gemini-2.5-flash-image", "nombre": "Gemini 2.5 Flash Image", "con_referencia": True,
     "precio_imagen": 0.039, "aproximado": True},
    {"id": "black-forest-labs/flux.2-pro", "nombre": "FLUX.2 Pro", "con_referencia": True,
     "precio_imagen": 0.03, "aproximado": False},
    {"id": "recraft/recraft-v4.1-flash", "nombre": "Recraft V4.1 Flash", "con_referencia": False,
     "precio_imagen": 0.02, "aproximado": False},
    {"id": "acme/sin-precio", "nombre": "Sin precio", "con_referencia": True,
     "precio_imagen": None, "aproximado": False},
]


def _png(color=(10, 200, 30), size=(8, 6), formato="PNG") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=formato)
    return buf.getvalue()


class FakeHTTP:
    """Stands in for `_openrouter.pedir`: records bodies, replays canned JSON answers."""

    def __init__(self, respuestas):
        self.respuestas = list(respuestas)
        self.llamadas: list[tuple[str, dict]] = []

    @contextmanager
    def __call__(self, ruta, cuerpo=None, espera=300):
        self.llamadas.append((ruta, cuerpo))
        siguiente = self.respuestas.pop(0)
        if isinstance(siguiente, Exception):
            raise siguiente
        yield io.BytesIO(json.dumps(siguiente).encode("utf-8"))


@pytest.fixture(autouse=True)
def entorno(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key-not-real")
    monkeypatch.setattr(catalogo_or, "catalogo", lambda tipo, refrescar=False: list(CATALOGO))
    monkeypatch.setattr(catalogo_or, "buscar",
                        lambda tipo, modelo: next((m for m in CATALOGO if m["id"] == modelo), None))


def _fake(monkeypatch, respuestas) -> FakeHTTP:
    fake = FakeHTTP(respuestas)
    monkeypatch.setattr(_openrouter, "pedir", fake)
    return fake


def test_registry_registers_openrouter_image():
    registry = ToolRegistry()
    assert registry.register_module(openrouter_image) == ["openrouter_image"]
    tool = registry.get("openrouter_image")
    assert tool.provider == "openrouter"
    assert tool.capability == "image_generation"


def test_status_follows_the_key(monkeypatch):
    assert OpenRouterImage().get_status() == ToolStatus.AVAILABLE
    monkeypatch.delenv("OPENROUTER_API_KEY")
    assert OpenRouterImage().get_status() == ToolStatus.UNAVAILABLE
    result = OpenRouterImage().execute({"prompt": "x"})
    assert not result.success and result.cost_usd == 0.0


def test_unknown_model_is_rejected_before_any_call(monkeypatch, tmp_path):
    fake = _fake(monkeypatch, [])
    result = OpenRouterImage().execute({"prompt": "x", "model": "google/gemini-2.5-flash-imag",
                                        "output_dir": str(tmp_path)})
    assert not result.success
    assert "google/gemini-2.5-flash-image" in result.error  # suggestion
    assert fake.llamadas == []


def test_offline_without_cache_is_reported(monkeypatch):
    monkeypatch.setattr(catalogo_or, "catalogo", lambda tipo, refrescar=False: [])
    monkeypatch.setattr(catalogo_or, "buscar", lambda tipo, modelo: None)
    with pytest.raises(RuntimeError, match="catalog"):
        OpenRouterImage().estimate_cost({"prompt": "x"})


def test_estimate_cost_uses_catalog_price_times_n():
    tool = OpenRouterImage()
    assert tool.estimate_cost({"prompt": "x", "model": "black-forest-labs/flux.2-pro", "n": 4}) == pytest.approx(0.12)
    assert tool.estimate_cost({"prompt": "x"}) == pytest.approx(0.039)  # default model
    with pytest.raises(PriceQuoteRequired):
        tool.estimate_cost({"prompt": "x", "model": "acme/sin-precio"})


def test_images_api_with_references_decodes_and_reports_usage_cost(monkeypatch, tmp_path):
    referencia = tmp_path / "ref.png"
    referencia.write_bytes(_png((255, 0, 0)))
    fake = _fake(monkeypatch, [
        {"data": [{"b64_json": base64.b64encode(_png((1, 2, 3))).decode(), "media_type": "image/png"}],
         "usage": {"cost": 0.041}},
        {"data": [{"b64_json": base64.b64encode(_png((4, 5, 6), formato="JPEG")).decode(), "media_type": "image/jpeg"}],
         "usage": {"cost": 0.040}},
    ])
    proyecto = tmp_path / "proyecto"
    result = OpenRouterImage().execute({
        "prompt": "runner, contact pose, flat #00FF00 background",
        "model": "google/gemini-2.5-flash-image",
        "n": 2,
        "aspect_ratio": "1:1",
        "seed": 7,
        "reference_images": [str(referencia)],
        "project_dir": str(proyecto),
        "filename_prefix": "corredor",
    })
    assert result.success, result.error
    assert result.cost_usd == pytest.approx(0.081)
    assert result.data["cost_is_estimate"] is False
    assert len(result.artifacts) == 2

    for ruta in result.artifacts:
        assert ruta.startswith(str(proyecto / "assets" / "images"))
        assert ruta.endswith(".png")
        with open(ruta, "rb") as f:
            assert f.read(8) == b"\x89PNG\r\n\x1a\n"  # JPEG answer was converted

    assert [r for r, _ in fake.llamadas] == ["/images", "/images"]
    cuerpo = fake.llamadas[0][1]
    assert cuerpo["model"] == "google/gemini-2.5-flash-image"
    assert cuerpo["n"] == 1 and cuerpo["aspect_ratio"] == "1:1"
    assert [c[1]["seed"] for c in fake.llamadas] == [7, 8]
    ref = cuerpo["input_references"][0]
    assert ref["type"] == "image_url"
    url = ref["image_url"]["url"]
    assert url.startswith("data:image/png;base64,")
    assert base64.b64decode(url.split(",", 1)[1]) == referencia.read_bytes()


def test_chat_api_reads_message_images_and_estimates_missing_cost(monkeypatch, tmp_path):
    data_url = "data:image/png;base64," + base64.b64encode(_png()).decode()
    fake = _fake(monkeypatch, [
        {"choices": [{"message": {"role": "assistant", "content": "",
                                  "images": [{"type": "image_url", "image_url": {"url": data_url}}]}}]},
    ])
    destino = tmp_path / "frame.png"
    result = OpenRouterImage().execute({"prompt": "x", "api": "chat", "aspect_ratio": "9:16",
                                        "output_path": str(destino)})
    assert result.success, result.error
    assert result.artifacts == [str(destino)]
    assert destino.read_bytes() == _png()
    assert result.cost_usd == pytest.approx(0.039)
    assert result.data["cost_is_estimate"] is True
    ruta, cuerpo = fake.llamadas[0]
    assert ruta == "/chat/completions"
    assert cuerpo["modalities"] == ["image", "text"]
    assert cuerpo["image_config"] == {"aspect_ratio": "9:16"}


def test_model_without_image_input_refuses_references(monkeypatch, tmp_path):
    referencia = tmp_path / "ref.png"
    referencia.write_bytes(_png())
    fake = _fake(monkeypatch, [])
    result = OpenRouterImage().execute({"prompt": "x", "model": "recraft/recraft-v4.1-flash",
                                        "reference_images": [str(referencia)], "output_dir": str(tmp_path)})
    assert not result.success and "reference" in result.error
    assert fake.llamadas == []


def test_failure_midway_keeps_billed_images_and_cost(monkeypatch, tmp_path):
    _fake(monkeypatch, [
        {"data": [{"b64_json": base64.b64encode(_png()).decode()}], "usage": {"cost": 0.03}},
        RuntimeError("OpenRouter HTTP 502: upstream"),
    ])
    result = OpenRouterImage().execute({"prompt": "x", "model": "black-forest-labs/flux.2-pro", "n": 3,
                                        "output_dir": str(tmp_path)})
    assert not result.success
    assert result.cost_usd == pytest.approx(0.03)
    assert len(result.artifacts) == 1
    assert result.data["failed_at"] == 2


def test_helpers_decode_data_urls_and_downscale_big_references(tmp_path):
    datos, tipo = _decodificar({"image_url": {"url": "data:image/webp;base64," + base64.b64encode(b"abc").decode()}})
    assert (datos, tipo) == (b"abc", "image/webp")
    assert _a_png(b"<svg xmlns='x'/>", "image/svg+xml")[1] == ".svg"

    grande = tmp_path / "grande.jpg"
    grande.write_bytes(_png(size=(3000, 1000), formato="JPEG"))
    url = _referencia(str(grande))
    assert url.startswith("data:image/png;base64,")
    with Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))) as img:
        assert max(img.size) == openrouter_image.LADO_MAXIMO_REFERENCIA
    assert _referencia("https://example.com/a.png") == "https://example.com/a.png"


def test_solo_openrouter_keeps_openrouter_image(monkeypatch):
    monkeypatch.setenv("OPENMONTAGE_SOLO_PROVEEDOR", "openrouter")
    registry = ToolRegistry()
    registry.discover()
    imagen = {t.name for t in registry.get_by_capability("image_generation")}
    assert "openrouter_image" in imagen
    assert all(registry.get(n).provider in ("openrouter", "selector") for n in imagen)
    assert registry.get("sprite_ciclo") is not None  # local tools are never locked
