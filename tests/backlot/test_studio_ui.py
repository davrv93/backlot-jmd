"""Pruebas aisladas de la UI de Backlot: ninguna llamada a proveedores o proyectos reales."""

import base64
import json
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlparse

import pytest

api = pytest.importorskip("playwright.sync_api")
UI = Path(os.environ.get("BACKLOT_UI_DIR", Path(__file__).resolve().parents[2] / "backlot/ui"))
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6XkAAAAASUVORK5CYII=")
PROJECTS = [
    {"project_id": "aurora", "title": "Aurora", "stage_states": [], "last_activity": 30,
     "awaiting_human": True, "render_count": 1, "scene_count": 2, "live": False, "poster": None},
    {"project_id": "bosque", "title": "Bosque", "stage_states": [], "last_activity": 20,
     "awaiting_human": False, "render_count": 0, "scene_count": 0, "live": False, "poster": None},
    {"project_id": "costa", "title": "Costa", "stage_states": [], "last_activity": 10,
     "awaiting_human": False, "render_count": 1, "scene_count": 2, "live": False, "poster": None},
]
STATE = {
    "project_id": "aurora", "title": "Aurora", "live": False, "has_checkpoints": True,
    "stages": [{"name": name, "status": status, "produces": [], "history_entries": []}
               for name, status in [("research", "completed"), ("script", "completed"),
                                    ("publish", "awaiting_human")]],
    "pipeline": {"pipeline_type": "cinematic", "known": True, "stages": []},
    "artifacts": {"script": {"title": "Aurora", "sections": [
        {"id": "one", "text": "Primera toma", "start_seconds": 0, "end_seconds": 1},
        {"id": "two", "text": "Segunda toma", "start_seconds": 1, "end_seconds": 2},
    ]}},
    "media": {"renders": [{"path": "renders/demo.mp4", "size": 1000}], "snapshots": [], "music": []},
    "events": [], "respuestas": {}, "cost": {"total_spent_usd": 0},
}


@pytest.fixture(scope="module")
def browser():
    with api.sync_playwright() as driver:
        try:
            browser = driver.chromium.launch(channel="chrome")
        except api.Error:
            pytest.skip("Chrome no disponible; instala el extra de pruebas de navegador")
        yield browser
        browser.close()


@pytest.fixture(scope="module")
def video(tmp_path_factory):
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return None
    path = tmp_path_factory.mktemp("studio-media") / "demo.mp4"
    subprocess.run([ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=160x90:d=2",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    "-y", str(path)], check=True, timeout=20)
    return path


@pytest.fixture
def studio(browser, video):
    context = browser.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
    page = context.new_page()
    errors, mutations = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def route(request):
        path = unquote(urlparse(request.request.url).path)
        if request.request.method != "GET":
            mutations.append(path)
            return request.fulfill(status=403, body="No se permiten escrituras en estas pruebas")
        if path == "/api/projects":
            return request.fulfill(json=PROJECTS)
        if path.endswith("/state"):
            return request.fulfill(json=STATE)
        if path.startswith("/frame/"):
            return request.fulfill(body=PNG, content_type="image/png")
        if path.startswith("/media/"):
            if not video:
                return request.fulfill(status=404)
            content = video.read_bytes()
            range_header = request.request.headers.get("range", "")
            if range_header.startswith("bytes="):
                start, _, end = range_header[6:].partition("-")
                first, last = int(start or 0), int(end) if end else len(content) - 1
                return request.fulfill(status=206, body=content[first:last + 1], content_type="video/mp4",
                                       headers={"accept-ranges": "bytes", "content-range": f"bytes {first}-{last}/{len(content)}"})
            return request.fulfill(body=content, content_type="video/mp4", headers={"accept-ranges": "bytes"})
        file = UI / ("index.html" if path == "/" else "board.html" if path.startswith("/p/") else path.removeprefix("/ui/"))
        if file.is_file() and file.resolve().is_relative_to(UI.resolve()):
            return request.fulfill(path=str(file))
        return request.fulfill(status=404)

    page.route("http://backlot.test/**", route)
    yield page
    assert errors == []
    assert mutations == []
    context.close()


def open_library(page):
    page.goto("http://backlot.test/?static=1")
    page.wait_for_selector(".lib-card")


def test_filters_search_reset_and_sort(studio):
    open_library(studio)
    assert studio.locator(".lib-card").count() == 3
    studio.locator('.studio-segments [data-view="review"]').click()
    assert studio.locator(".lib-card").count() == 1
    studio.locator('.studio-nav [data-view="rendered"]').click()
    assert studio.locator(".lib-card").count() == 2
    studio.locator("#project-search").fill("No existe")
    assert studio.locator("#library-empty").is_visible()
    studio.locator("#clear-filters").click()
    assert studio.locator(".lib-card").count() == 3
    studio.locator("#project-sort").select_option("title")
    assert studio.locator(".lib-card h3").all_text_contents() == ["Aurora", "Bosque", "Costa"]


def test_new_video_guide_and_theme_survive_navigation(studio):
    open_library(studio)
    assert studio.locator(".guia").count() == 0
    studio.locator("#nuevo").click()
    assert studio.locator("#pedido-tema").evaluate("n => n === document.activeElement")
    studio.locator("#pedido-tema").fill("Un cortometraje")
    assert "Un cortometraje" in studio.locator("#pedido-texto").inner_text()
    studio.get_by_role("button", name="Ocultar guía").click()
    studio.locator(".theme-toggle").click()
    assert studio.locator("html").get_attribute("data-theme") == "light"
    studio.reload()
    assert studio.locator("html").get_attribute("data-theme") == "light"


@pytest.mark.parametrize("width", [360, 393, 768, 1024, 1440])
@pytest.mark.parametrize("theme", ["light", "dark"])
@pytest.mark.parametrize("path", ["/", "/p/aurora"])
def test_layout_and_reduced_motion(studio, width, theme, path):
    studio.set_viewport_size({"width": width, "height": 900})
    studio.add_init_script(f'localStorage.setItem("backlot.theme", {json.dumps(theme)})')
    studio.goto(f"http://backlot.test{path}?static=1")
    studio.wait_for_selector(".lib-card" if path == "/" else ".studio-workspace")
    assert studio.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert studio.evaluate("document.getAnimations().length") == 0
    if path != "/":
        assert studio.locator(".studio-production-nav").is_visible()
        assert studio.locator(".studio-review-desk").is_visible()
        assert studio.get_by_role("button", name="Pedir cambios").is_visible()


def test_review_note_and_stage_details_remain_usable(studio):
    studio.goto("http://backlot.test/p/aurora?static=1")
    studio.get_by_role("button", name="Pedir cambios").click()
    studio.locator("#gate-nota").fill("Mejorar el cierre")
    studio.locator(".theme-toggle").click()
    assert studio.locator("#gate-nota").input_value() == "Mejorar el cierre"
    studio.locator(".project-stage").first.click()
    assert studio.locator("#stage-title").inner_text() == "Investigación"
    assert studio.locator("#stage-panel").is_visible()
    assert studio.evaluate("window.scrollY") == 0


def test_shot_selection_seeks_without_starting_playback(studio, video):
    if not video:
        pytest.skip("FFmpeg no disponible para crear el video de prueba")
    studio.goto("http://backlot.test/p/aurora?static=1")
    studio.get_by_role("button", name="Visor y storyboard", exact=True).click()
    studio.locator(".hoja-video").evaluate("node => node.load()")
    studio.wait_for_function("document.querySelector('.hoja-video').readyState >= 1")
    studio.locator(".shot-select").nth(1).click()
    studio.wait_for_function("document.querySelector('.hoja-video').currentTime >= .99")
    assert studio.locator(".hoja-video").evaluate("node => node.currentTime") == 1
    assert studio.locator(".hoja-video").evaluate("node => node.paused")
    assert "Plano 2" in studio.locator("#shot-caption").inner_text()


def test_library_error_is_actionable(browser):
    page = browser.new_page(reduced_motion="reduce")
    def route(request):
        path = urlparse(request.request.url).path
        if path == "/api/projects":
            return request.fulfill(status=503, body="Unavailable")
        file = UI / ("index.html" if path == "/" else path.removeprefix("/ui/"))
        return request.fulfill(path=str(file)) if file.is_file() else request.fulfill(status=404)
    page.route("http://backlot.test/**", route)
    page.goto("http://backlot.test/?static=1")
    page.wait_for_selector("#library-error", state="visible")
    assert page.get_by_role("button", name="Volver a intentar").is_enabled()
    page.close()


def test_gsap_is_local_and_reduced_motion_finishes_entrances(studio):
    studio.emulate_media(reduced_motion="no-preference")
    open_library(studio)
    assert studio.evaluate("window.gsap.version") == "3.15.1"
    studio.emulate_media(reduced_motion="reduce")
    studio.wait_for_function("[...document.querySelectorAll('.lib-card')].every(node => getComputedStyle(node).opacity === '1')")
    assert studio.locator(".lib-card").first.is_visible()



def test_stage_form_opens_directly_and_preserves_original_json(studio):
    studio.goto("http://backlot.test/p/aurora?static=1&stage=script")
    assert studio.locator("#stage-title").inner_text() == "Guion"
    assert studio.locator('.artifact-section-tabs [aria-pressed="true"]').inner_text() == "Secciones · 2"
    assert studio.locator('input[data-field-path$=".text"]').input_value() == "Primera toma"
    assert studio.locator('.artifact-field input:not([readonly]), .artifact-field textarea:not([readonly])').count() == 0
    studio.get_by_role("button", name="Elemento siguiente", exact=True).click()
    assert studio.locator('input[data-field-path$=".text"]').input_value() == "Segunda toma"
    studio.get_by_role("button", name="JSON original", exact=True).click()
    assert json.loads(studio.locator(".artifact-json").input_value()) == STATE["artifacts"]["script"]
    studio.get_by_role("button", name="Ficha", exact=True).click()
    assert studio.locator('input[data-field-path$=".text"]').input_value() == "Segunda toma"
    assert studio.evaluate("window.scrollY") == 0
    assert studio.locator("#stage-panel").bounding_box()["y"] < 200
    assert studio.locator("#stage-panel").bounding_box()["y"] + studio.locator("#stage-panel").bounding_box()["height"] <= 1000


def test_arbitrary_declared_documents_keep_false_zero_null_and_safe_text(studio):
    import copy
    state = copy.deepcopy(STATE)
    state["stages"][0]["produces"] = ["custom_document", "second_document"]
    state["artifacts"]["custom_document"] = {"zero":0,"enabled":False,"missing":None,
                                             "description":"<img src=x onerror=alert(1)>",
                                             "items":[{"name":"Uno","nested":{"value":42}}]}
    state["artifacts"]["second_document"] = {"summary":"Otro documento"}
    studio.route("**/api/project/aurora/state", lambda route: route.fulfill(json=state))
    studio.goto("http://backlot.test/p/aurora?static=1&stage=research")
    assert studio.locator('input[data-field-path$=".zero"]').input_value() == "0"
    assert studio.locator('input[data-field-path$=".enabled"]').input_value() == "No"
    assert studio.locator('input[data-field-path$=".missing"]').input_value() == "No definido"
    assert studio.locator('input[data-field-path$=".description"]').input_value() == "<img src=x onerror=alert(1)>"
    assert studio.locator(".artifact-form img").count() == 0
    studio.locator('.artifact-section-tabs button[data-section="items"]').click()
    assert studio.locator('input[data-field-path$=".nested.value"]').input_value() == "42"
    studio.get_by_role("button", name="Second document", exact=True).click()
    assert studio.locator('input[data-field-path$=".summary"]').input_value() == "Otro documento"


def test_unstarted_stage_has_clear_empty_state_and_next_navigation(studio):
    studio.goto("http://backlot.test/p/aurora?static=1&stage=research")
    assert studio.locator(".stage-no-artifact").is_visible()
    studio.get_by_role("button", name="Siguiente etapa →", exact=True).click()
    assert studio.locator("#stage-title").inner_text() == "Guion"
    assert studio.locator(".artifact-form").is_visible()
    assert "stage=script" in studio.url
    assert "Publicar" in studio.locator(".desk-stage-context").inner_text()


@pytest.mark.parametrize("stage,name,document", [
    ("research", "research_brief", {"topic":"Tema de prueba","sources":[{"url":"https://example.test"}]}),
    ("proposal", "proposal_packet", {"concept_options":[{"title":"Idea A","hook":"Inicio"}]}),
    ("script", "script", {"sections":[{"text":"Narración de prueba","start_seconds":0}]}),
    ("scene_plan", "scene_plan", {"scenes":[{"id":"uno","description":"Plano abierto"}]}),
    ("assets", "asset_manifest", {"assets":[{"path":"assets/demo.png","cost_usd":0}]}),
    ("edit", "edit_decisions", {"cuts":[{"start_seconds":0,"end_seconds":2}]}),
    ("compose", "render_report", {"outputs":[{"resolution":"1080x1920","path":"final.mp4"}]}),
    ("publish", "publish_log", {"entries":[{"status":"pending","published":False}]}),
])
def test_every_production_stage_renders_its_canonical_document(studio, stage, name, document):
    import copy
    state = copy.deepcopy(STATE)
    state["stages"] = [{"name":stage,"status":"awaiting_human","produces":[name]}]
    state["artifacts"] = {name:document}
    studio.route("**/api/project/aurora/state", lambda route: route.fulfill(json=state))
    studio.goto("http://backlot.test/p/aurora?static=1")
    assert studio.locator(".artifact-form").is_visible()
    assert studio.locator(".artifact-field").count() > 0
    studio.get_by_role("button", name="JSON original", exact=True).click()
    assert json.loads(studio.locator(".artifact-json").input_value()) == document
    assert studio.evaluate("document.documentElement.scrollHeight <= innerHeight")


def test_document_scroll_is_preserved_when_changing_theme(studio):
    import copy
    state = copy.deepcopy(STATE)
    state["artifacts"]["script"]["sections"] = [{"id":str(i),"text":"Contenido " * 30} for i in range(80)]
    studio.route("**/api/project/aurora/state", lambda route: route.fulfill(json=state))
    studio.goto("http://backlot.test/p/aurora?static=1&stage=script")
    studio.get_by_role("button", name="JSON original", exact=True).click()
    studio.locator(".artifact-json").evaluate("node => node.scrollTop = 250")
    studio.locator(".theme-toggle").click()
    assert studio.locator(".artifact-json").evaluate("node => node.scrollTop") == 250
    assert studio.evaluate("window.scrollY") == 0


def test_replay_can_leave_and_return_to_the_fixed_workspace(studio):
    import copy
    state = copy.deepcopy(STATE)
    state["stages"][0]["history_entries"] = [
        {"timestamp":"2026-11-05T10:00:00Z","status":"in_progress"},
        {"timestamp":"2026-11-05T10:01:00Z","status":"completed"},
    ]
    studio.route("**/api/project/aurora/state", lambda route: route.fulfill(json=state))
    studio.goto("http://backlot.test/p/aurora?static=1")
    studio.get_by_role("button", name="Visor y storyboard", exact=True).click()
    studio.locator(".tecnico").evaluate("node => node.open = true")
    studio.get_by_text("Repasar", exact=True).click()
    assert not studio.locator("body").evaluate("node => node.classList.contains('studio-project')")
    studio.locator(".rp-btn").last.click()
    assert studio.locator(".studio-workspace").is_visible()
