"""sprite_ciclo on synthetic run-cycle frames: keying, holes, alignment and outputs."""

from __future__ import annotations

import json
import shutil

import numpy as np
import pytest
from PIL import Image, ImageDraw

from tools.character.sprite_ciclo import SpriteCiclo, etiquetar, recortar_fondo

VERDE = (0, 255, 0)
ROJO = (200, 30, 40)
AZUL = (30, 40, 160)
N = 8


def _cuadro(i: int, fondo=VERDE) -> Image.Image:
    """A blocky runner whose position, height and stride change per frame (like AI output drifting)."""
    img = Image.new("RGB", (220, 260), fondo)
    d = ImageDraw.Draw(img)
    dx = (i * 7) % 23 - 11  # character drifts left/right in the frame
    pie = 230 - (i % 3) * 9  # and up/down
    cx = 110 + dx
    zancada = 10 + 4 * (i % 4)
    # Legs: a closed arch, so the green between them is an enclosed hole.
    d.rectangle([cx - zancada - 8, pie - 70, cx - zancada, pie], fill=AZUL)
    d.rectangle([cx + zancada, pie - 70, cx + zancada + 8, pie], fill=AZUL)
    d.rectangle([cx - zancada - 8, pie - 78, cx + zancada + 8, pie - 70], fill=AZUL)
    d.rectangle([cx - zancada - 8, pie - 6, cx + zancada + 8, pie], fill=AZUL)  # a skateboard closes the arch
    # Torso and head, centered on cx.
    d.rectangle([cx - 20, pie - 150, cx + 20, pie - 78], fill=ROJO)
    d.ellipse([cx - 16, pie - 186, cx + 16, pie - 152], fill=ROJO)
    # An arm swinging forward changes the bbox but not the torso.
    d.rectangle([cx + 20, pie - 140, cx + 20 + 6 * (i % 4), pie - 132], fill=ROJO)
    return img


@pytest.fixture
def cuadros(tmp_path):
    rutas = []
    for i in range(N):
        ruta = tmp_path / "poses" / f"pose_{i:02d}.png"
        ruta.parent.mkdir(exist_ok=True)
        _cuadro(i).save(ruta)
        rutas.append(str(ruta))
    return rutas


def test_etiquetar_finds_border_and_enclosed_components():
    m = np.zeros((7, 7), bool)
    m[0, :] = True  # touches the border
    m[3:5, 3:5] = True  # enclosed
    etq, areas, borde = etiquetar(m)
    assert sorted(areas.values()) == [4, 7]
    assert len(borde) == 1
    assert etq[0, 0] in borde and etq[3, 3] not in borde
    # U shape joins into one component
    u = np.zeros((4, 5), bool)
    u[:, 0] = u[:, 4] = u[3, :] = True
    _, areas_u, _ = etiquetar(u)
    assert len(areas_u) == 1


def test_recortar_fondo_samples_key_and_removes_hole():
    rgb = np.asarray(_cuadro(0))
    rgba, clave = recortar_fondo(rgb)
    assert tuple(int(c) for c in clave) == VERDE
    assert rgba[0, 0, 3] == 0
    # Green inside the leg arch (enclosed) is keyed too.
    pie, cx, zancada = 230, 110 - 11, 10
    assert rgba[pie - 30, cx, 3] == 0
    # Torso stays opaque with its color.
    assert rgba[pie - 110, cx, 3] == 255
    assert tuple(rgba[pie - 110, cx, :3]) == ROJO
    # No visible pixel is still key-green.
    visibles = rgba[rgba[..., 3] > 0]
    verdes = (visibles[:, 1] > 200) & (visibles[:, 0] < 80) & (visibles[:, 2] < 80)
    assert not verdes.any()


def test_holes_can_be_kept():
    rgba, _ = recortar_fondo(np.asarray(_cuadro(0)), quitar_huecos=False)
    assert rgba[200, 99, 3] == 255


def test_sprite_sheet_alignment_and_outputs(cuadros, tmp_path):
    salida = tmp_path / "sprite"
    result = SpriteCiclo().execute({"frames": cuadros, "output_dir": str(salida), "name": "corredor", "fps": 12,
                                    "preview": "both", "preview_loops": 2})
    assert result.success, result.error
    ficha = json.loads((salida / "corredor.json").read_text())
    assert ficha["frames"] == N and ficha["rows"] == 1 and ficha["fps"] == 12
    ancho, alto = ficha["frame_width"], ficha["frame_height"]
    assert ancho % 2 == 0 and alto % 2 == 0

    hoja = Image.open(salida / "corredor_sheet.png")
    assert hoja.mode == "RGBA" and hoja.size == (ancho * N, alto)

    pies, centros = [], []
    for i in range(N):
        cuadro = np.asarray(Image.open(salida / "frames" / f"corredor_{i:02d}.png"))
        assert cuadro.shape == (alto, ancho, 4)
        assert cuadro[0, 0, 3] == 0 and cuadro[-1, -1, 3] == 0  # transparent corners
        alfa = cuadro[..., 3] > 128
        filas = np.flatnonzero(alfa.any(axis=1))
        pies.append(filas[-1])
        # Torso column center: red pixels well above the legs.
        rojo = alfa & (cuadro[..., 0] > 150) & (cuadro[..., 2] < 80)
        fila_torso = filas[-1] - 110
        cols = np.flatnonzero(rojo[fila_torso])
        centros.append((cols[0] + cols[-1]) / 2)
        # the sheet holds the same frame
        assert np.array_equal(np.asarray(hoja)[:, i * ancho:(i + 1) * ancho], cuadro)
    assert max(pies) - min(pies) <= 1, pies
    assert max(centros) - min(centros) <= 1.5, centros
    assert abs(ficha["anchor"]["y"] - (pies[0] + 1)) <= 1

    assert (salida / "corredor_preview.gif").is_file()
    gif = Image.open(salida / "corredor_preview.gif")
    assert gif.n_frames == N
    assert (salida / "corredor_onion.png").is_file()
    if shutil.which("ffmpeg"):
        mp4 = salida / "corredor_preview.mp4"
        assert mp4.is_file() and mp4.read_bytes()[4:8] == b"ftyp"
    assert result.cost_usd == 0.0
    assert str(salida / "corredor_sheet.png") in result.artifacts


def test_explicit_magenta_key_and_frames_dir(tmp_path):
    carpeta = tmp_path / "magenta"
    carpeta.mkdir()
    for i in range(3):
        _cuadro(i, fondo=(255, 0, 255)).save(carpeta / f"f{i}.png")
    result = SpriteCiclo().execute({"frames_dir": str(carpeta), "output_dir": str(tmp_path / "out"),
                                    "key_color": "#ff00ff", "preview": "none", "onion_skin": False,
                                    "max_height": 100})
    assert result.success, result.error
    assert result.data["frames"] == 3
    assert result.data["key_colors"] == ["#ff00ff"] * 3
    assert result.data["frame_height"] <= 100 + 2 * 8 + 1
    cuadro = np.asarray(Image.open(tmp_path / "out" / "frames" / "sprite_00.png"))
    visibles = cuadro[cuadro[..., 3] > 0]
    assert not ((visibles[:, 0] > 200) & (visibles[:, 2] > 200) & (visibles[:, 1] < 60)).any()


def test_frames_with_alpha_are_accepted(tmp_path):
    rutas = []
    for i in range(2):
        rgba = np.asarray(_cuadro(i).convert("RGBA")).copy()
        verde = (rgba[..., 0] == 0) & (rgba[..., 1] == 255) & (rgba[..., 2] == 0)
        rgba[verde, 3] = 0
        ruta = tmp_path / f"t{i}.png"
        Image.fromarray(rgba, "RGBA").save(ruta)
        rutas.append(str(ruta))
    result = SpriteCiclo().execute({"frames": rutas, "output_dir": str(tmp_path / "o"), "preview": "none"})
    assert result.success, result.error
    cuadro = np.asarray(Image.open(tmp_path / "o" / "frames" / "sprite_00.png"))
    assert cuadro[0, 0, 3] == 0 and (cuadro[..., 3] == 255).sum() > 1000


def test_empty_frame_is_reported(tmp_path):
    vacio = tmp_path / "vacio.png"
    Image.new("RGB", (50, 50), VERDE).save(vacio)
    result = SpriteCiclo().execute({"frames": [str(vacio)], "output_dir": str(tmp_path / "o")})
    assert not result.success and "nothing left" in result.error
