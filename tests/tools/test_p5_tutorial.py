"""Contracts for the tutorial-p5-gsap pipeline and the p5_tutorial tool.

No browser and no network: HyperFrames calls are stubbed. The real end-to-end
render lives in projects/tutorial-p5-demo (see the pipeline skills).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import yaml

from tools.base_tool import ToolResult
from tools.video import p5_tutorial as mod
from tools.video.p5_tutorial import P5Tutorial, TEMPLATE_DIR

REPO = Path(__file__).resolve().parents[2]
PIPELINE = REPO / "pipeline_defs" / "tutorial-p5-gsap.yaml"


# ── pipeline + skills ────────────────────────────────────────────────────
def test_every_stage_and_required_skill_resolves() -> None:
    raw = yaml.safe_load(PIPELINE.read_text(encoding="utf-8"))
    skills = set(raw["required_skills"]) | {s["skill"] for s in raw["stages"]}
    skills.add(raw["orchestration"]["skill"])
    for skill in skills:
        assert (REPO / "skills" / f"{skill}.md").is_file(), skill


def test_stage_names_fit_the_backlot_rail_and_gates() -> None:
    from backlot.state import FALLBACK_STAGES

    raw = yaml.safe_load(PIPELINE.read_text(encoding="utf-8"))
    names = [s["name"] for s in raw["stages"]]
    assert set(names) <= set(FALLBACK_STAGES)
    gated = {s["name"] for s in raw["stages"] if s.get("human_approval_default")}
    assert {"idea", "script", "scene_plan", "publish"} <= gated


def test_render_stage_requires_the_preflight_tool() -> None:
    raw = yaml.safe_load(PIPELINE.read_text(encoding="utf-8"))
    compose = next(s for s in raw["stages"] if s["name"] == "compose")
    assert {"p5_tutorial", "hyperframes_compose"} <= set(compose["required_tools"])
    text = (REPO / "skills/pipelines/tutorial-p5-gsap/render-director.md").read_text(encoding="utf-8")
    assert "Preflight obligatorio" in text


# ── template ─────────────────────────────────────────────────────────────
def test_template_vendors_libraries_instead_of_cdn() -> None:
    for rel in mod.REQUIRED_FILES:
        assert (TEMPLATE_DIR / rel).is_file(), rel
    assert "GSAP 3.15.0" in (TEMPLATE_DIR / "assets/lib/gsap.min.js").read_text(encoding="utf-8")[:200]
    assert "p5.js v1." in (TEMPLATE_DIR / "assets/lib/p5.min.js").read_text(encoding="utf-8")[:200]


def test_template_runtime_and_sketches_pass_the_determinism_scan(tmp_path: Path) -> None:
    ws = tmp_path / "ws"
    assert P5Tutorial().execute({"operation": "scaffold", "workspace_path": str(ws)}).success
    problemas = P5Tutorial()._static_checks(ws)
    assert [p for p in problemas if p["gravedad"] == "error"] == []


# ── build ────────────────────────────────────────────────────────────────
def _scaffold(tmp_path: Path, **extra) -> Path:
    ws = tmp_path / "ws"
    res = P5Tutorial().execute({"operation": "scaffold", "workspace_path": str(ws), **extra})
    assert res.success, res.error
    return ws


def test_build_writes_a_static_seekable_composition(tmp_path: Path) -> None:
    ws = _scaffold(tmp_path)
    html = (ws / "index.html").read_text(encoding="utf-8")
    spec = json.loads((ws / "tutorial.json").read_text(encoding="utf-8"))
    total = spec["portada"]["duracion"] + sum(p["duracion"] for p in spec["pasos"]) + spec["cierre"]["duracion"]
    assert f'data-duration="{total:g}"' in html
    assert 'data-composition-id="main"' in html
    assert 'window.__timelines["main"] = TUTORIAL.construir(' in html
    assert re.search(r'src="https?://', html) is None
    assert html.count('class="clip tut-escena"') == 2 + len(spec["pasos"])
    runtime = (ws / "assets/js/tutorial-runtime.js").read_text(encoding="utf-8")
    assert "p.noLoop()" in runtime and "gsap.timeline({ paused: true })" in runtime
    assert "buildReady" in runtime


def test_vertical_format_changes_canvas_and_root(tmp_path: Path) -> None:
    ws = _scaffold(tmp_path, formato="vertical")
    html = (ws / "index.html").read_text(encoding="utf-8")
    assert 'data-width="1080" data-height="1920"' in html
    assert "tut--vertical" in html


def test_missing_sketch_and_short_scene_block_the_build(tmp_path: Path) -> None:
    ws = _scaffold(tmp_path)
    spec = json.loads((ws / "tutorial.json").read_text(encoding="utf-8"))
    spec["pasos"][0]["boceto"] = "no-existe"
    spec["pasos"][0]["duracion"] = 1
    res = P5Tutorial().execute({"operation": "build", "workspace_path": str(ws), "spec": spec})
    assert not res.success
    codigos = {p["codigo"] for p in res.data["problemas"]}
    assert {"boceto_inexistente", "duracion_corta"} <= codigos
    assert "no está definido" in res.error


def test_titles_escape_html_but_keep_bold() -> None:
    assert mod._rich("<b>hola</b> <script>x</script>") == "<b>hola</b> &lt;script&gt;x&lt;/script&gt;"


# ── preflight ────────────────────────────────────────────────────────────
@pytest.mark.parametrize(
    ("snippet", "codigo"),
    [
        ("var x = Math.random();", "azar_sin_semilla"),
        ("var t0 = p.millis();", "reloj_de_p5"),
        ("if (p.frameCount > 2) {}", "reloj_de_p5"),
        ("requestAnimationFrame(f);", "bucle_propio"),
        ("p.loop();", "bucle_propio"),
        ("fetch('/datos.json');", "red_en_render"),
    ],
)
def test_preflight_blocks_non_deterministic_sketches(tmp_path: Path, snippet: str, codigo: str) -> None:
    ws = _scaffold(tmp_path)
    bocetos = ws / "assets/js/bocetos.js"
    bocetos.write_text(bocetos.read_text(encoding="utf-8") + "\n" + snippet + "\n", encoding="utf-8")
    res = P5Tutorial().execute({"operation": "preflight", "workspace_path": str(ws),
                                "run_hyperframes_check": False})
    assert not res.success
    assert codigo in {p["codigo"] for p in res.data["problemas"]}
    assert "BLOQUEADO" in res.data["resumen"]


def test_preflight_ignores_comments_and_flags_stale_index_and_cdn(tmp_path: Path) -> None:
    ws = _scaffold(tmp_path)
    bocetos = ws / "assets/js/bocetos.js"
    bocetos.write_text("// Math.random() is banned\n" + bocetos.read_text(encoding="utf-8"), encoding="utf-8")
    ok = P5Tutorial().execute({"operation": "preflight", "workspace_path": str(ws), "run_hyperframes_check": False})
    assert ok.success, ok.data["resumen"]

    spec_path = ws / "tutorial.json"
    spec_path.write_text(spec_path.read_text(encoding="utf-8").replace("Primer paso", "Paso editado"), encoding="utf-8")
    index = ws / "index.html"
    index.write_text(index.read_text(encoding="utf-8").replace(
        '<script src="assets/lib/gsap.min.js"></script>',
        '<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>'), encoding="utf-8")
    res = P5Tutorial().execute({"operation": "preflight", "workspace_path": str(ws), "run_hyperframes_check": False})
    codigos = {p["codigo"] for p in res.data["problemas"]}
    assert {"index_desactualizado", "cdn_en_render"} <= codigos
    assert json.loads((ws / "preflight.json").read_text(encoding="utf-8"))["ok"] is False


def test_hyperframes_findings_are_translated_and_benign_ones_demoted(tmp_path: Path, monkeypatch) -> None:
    from tools.video import hyperframes_compose as hfc

    report = {"ok": False, "lint": {"findings": [
        {"code": "gsap_css_transform_conflict", "severity": "error", "message": "x", "selector": "#a"},
        {"code": "nested_structure_needs_subcomposition", "severity": "warning", "message": "y"},
        {"code": "text_below_floor", "severity": "warning", "message": "z"},
    ]}}
    monkeypatch.setattr(hfc.HyperFramesCompose, "execute",
                        lambda self, inputs: ToolResult(success=False, data={"report": report}))
    problemas, _ = P5Tutorial()._hf_check(tmp_path, {})
    por_codigo = {p["codigo"]: p for p in problemas}
    assert por_codigo["hf:gsap_css_transform_conflict"]["gravedad"] == "error"
    assert "transform" in por_codigo["hf:gsap_css_transform_conflict"]["mensaje"]
    assert por_codigo["hf:nested_structure_needs_subcomposition"]["gravedad"] == "info"
    assert por_codigo["hf:text_below_floor"]["gravedad"] == "aviso"


# ── render retry ─────────────────────────────────────────────────────────
def _render_with(tmp_path: Path, monkeypatch, outcomes: list[ToolResult]) -> tuple[ToolResult, list]:
    from tools.video import hyperframes_compose as hfc

    ws = _scaffold(tmp_path)
    calls: list = []

    def fake_execute(self, inputs):
        calls.append(inputs)
        res = outcomes[len(calls) - 1]
        if res.success:
            Path(inputs["output_path"]).write_bytes(b"mp4")
        return res

    monkeypatch.setattr(hfc.HyperFramesCompose, "execute", fake_execute)
    monkeypatch.setattr(P5Tutorial, "_preflight",
                        lambda self, ws, inputs: ToolResult(success=True, data={"resumen": "LISTO"}))
    monkeypatch.setattr(P5Tutorial, "_ffprobe", staticmethod(lambda path: {"duration": 12.0}))
    monkeypatch.setattr(mod.time, "sleep", lambda s: None)
    res = P5Tutorial().execute({"operation": "render", "workspace_path": str(ws)})
    return res, calls


def test_render_retries_once_after_a_transient_failure(tmp_path: Path, monkeypatch) -> None:
    res, calls = _render_with(tmp_path, monkeypatch, [
        ToolResult(success=False, error="hyperframes render exit 124"),
        ToolResult(success=True, data={}),
    ])
    assert res.success, res.error
    assert len(calls) == 2
    assert all(c["operation"] == "render_existing" for c in calls)
    assert [i["ok"] for i in res.data["intentos"]] == [False, True]


def test_render_does_not_retry_a_deterministic_check_failure(tmp_path: Path, monkeypatch) -> None:
    res, calls = _render_with(tmp_path, monkeypatch, [
        ToolResult(success=False, error="Quality check failed for authored workspace: exit 1"),
        ToolResult(success=True, data={}),
    ])
    assert not res.success
    assert len(calls) == 1


def test_render_is_blocked_by_a_failing_preflight(tmp_path: Path, monkeypatch) -> None:
    from tools.video import hyperframes_compose as hfc

    ws = _scaffold(tmp_path)
    (ws / "assets/js/bocetos.js").write_text(
        (ws / "assets/js/bocetos.js").read_text(encoding="utf-8") + "\nMath.random();\n", encoding="utf-8")
    monkeypatch.setattr(hfc.HyperFramesCompose, "execute",
                        lambda self, inputs: pytest.fail("render must not start"))
    res = P5Tutorial().execute({"operation": "render", "workspace_path": str(ws)})
    assert not res.success
    assert "preflight" in res.error.lower()
