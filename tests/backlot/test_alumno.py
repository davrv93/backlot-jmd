"""Student version of Backlot Local (BACKLOT_MODO=alumno, backlot/local/alumno.py).

Covers: LMS session required, disabled routes answer 404, every family but the editorial ad in the four looks
(realistic 3D and the stylized templates, served only to signed-in people), per-person isolation
(videos, previews, logos), the daily quota, one video at a time per person, the 90 s cap, logo limits,
the origin check, the 7-day cleanup, restart recovery and the queue estimate. Nothing here renders a video.
"""

from __future__ import annotations

import base64
import io
import json
import os
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import lib.checkpoint as checkpoint_mod
from backlot.local import alumno, armado, voz

ORIGEN = "http://testserver"
PERSONAS = {
    "ana": {"id": "ana01", "name": "Ana Prueba", "roles": ["student"]},
    "beto": {"id": "beto02", "name": "Beto Prueba", "roles": ["student"]},
    "profe": {"id": "profe03", "name": "Profe", "roles": ["instructor"]},
}


@pytest.fixture
def raiz(tmp_path, monkeypatch):
    root = tmp_path / "usuarios"
    root.mkdir()
    for mod in (alumno, armado, checkpoint_mod):
        monkeypatch.setattr(mod, "PROJECTS_DIR", root)
    monkeypatch.setattr(alumno, "_sesiones", {})
    monkeypatch.setattr(alumno, "COLA", alumno.Cola())
    monkeypatch.setattr(alumno.COLA, "poner", lambda t: alumno.COLA.pendientes.append(t))  # queue without rendering
    monkeypatch.setattr(alumno, "_VISTAS", type(alumno._VISTAS)())

    def lms(valor):
        d = PERSONAS.get(valor)
        if not d:
            return None
        return alumno.Persona(id=d["id"], nombre=d["name"], roles=d["roles"], carpeta=alumno._carpeta_de(d["id"]))
    monkeypatch.setattr(alumno, "_preguntar_lms", lms)
    return root


@pytest.fixture
def app(raiz, monkeypatch):
    from backlot.local import ia_guion
    # create_app switches these modules to student mode: put them back after each test.
    monkeypatch.setattr(voz, "ALUMNO", voz.ALUMNO)
    monkeypatch.setattr(ia_guion, "ALUMNO", ia_guion.ALUMNO)
    return alumno.create_app(fondo=False)


def cliente(app, quien: str | None) -> TestClient:
    c = TestClient(app, base_url=ORIGEN)
    if quien:
        c.cookies.set("lms_session", quien)
    return c


def post(c: TestClient, ruta: str, datos: dict, origen: str = ORIGEN):
    return c.post(ruta, json=datos, headers={"origin": origen})


ESCENA = {"texto": "un auto pasa por la carretera al atardecer", "categorias": ["escena"], "preferida": "esc-animada"}


def plan_de(c: TestClient, pedido: dict = ESCENA) -> dict:
    a = post(c, "/api/local/analizar", pedido)
    assert a.status_code == 200, a.text
    return a.json()


def crear(c: TestClient, a: dict, ajustes: dict | None = None):
    p = a["versiones"][0]
    return post(c, "/api/local/crear", {"texto": a["texto"], "idea": p["idea"], "version": 0,
                                        "escenario": p.get("escenario"), "ajustes": ajustes or {}})


def marcar(raiz: Path, carpeta: str, pid: str, **campos) -> None:
    ruta = raiz / carpeta / pid / "artifacts" / "estado_local.json"
    e = json.loads(ruta.read_text())
    e.update(campos)
    ruta.write_text(json.dumps(e))


# ── Session ─────────────────────────────────────────────────────────────────
def test_sin_sesion_muestra_entrar_y_la_api_responde_401(app):
    c = cliente(app, None)
    r = c.get("/")
    assert r.status_code == 200 and "Entrar al aula" in r.text and "?next=" in r.text
    assert "codigo-fuente.tar.gz" in r.text
    assert c.get("/api/local/catalogo").status_code == 401
    assert c.get("/api/local/proyectos").status_code == 401
    assert post(c, "/api/local/analizar", ESCENA).status_code == 401
    assert cliente(app, "desconocido").get("/api/local/cupo").status_code == 401


def test_con_sesion_la_pagina_es_la_version_alumno(app):
    r = cliente(app, "ana").get("/")
    assert r.status_code == 200
    assert 'data-modo="alumno"' in r.text and "Código fuente" in r.text and "Ana Prueba" in r.text
    js = cliente(app, "ana").get("/ui/local.js")
    assert js.status_code == 200 and "ALUMNO" in js.text


def test_la_sesion_se_pregunta_al_lms_con_su_propia_cookie(raiz, monkeypatch):
    vistos = []

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def abrir(req, timeout=0):
        vistos.append(req.headers.get("Cookie"))
        return Resp(json.dumps({"id": "x9", "name": "X", "roles": ["student"]}).encode())
    monkeypatch.undo()  # the real _preguntar_lms, with urlopen faked
    monkeypatch.setattr(alumno, "PROJECTS_DIR", raiz)
    monkeypatch.setattr(alumno, "_sesiones", {})
    monkeypatch.setattr(alumno.urllib.request, "urlopen", abrir)
    from backlot.local import ia_guion
    monkeypatch.setattr(voz, "ALUMNO", voz.ALUMNO)
    monkeypatch.setattr(ia_guion, "ALUMNO", ia_guion.ALUMNO)
    c = cliente(alumno.create_app(fondo=False), "tok-123")
    c.cookies.set("otra", "no-se-reenvia")
    assert c.get("/api/local/cupo").json()["nombre"] == "X"
    assert c.get("/api/local/cupo").status_code == 200
    assert vistos == ["lms_session=tok-123"]  # one LMS call (cached), only the session cookie


# ── Disabled in this version ────────────────────────────────────────────────
@pytest.mark.parametrize("metodo,ruta", [
    ("POST", "/api/local/editorial/foto"), ("GET", "/local-editorial/index.html"),
    ("GET", "/local-editorial-fotos/0123456789abcdef-cromo/frasco-cromo.png"), ("GET", "/local"),
    ("GET", "/p/algo"), ("GET", "/api/projects"), ("GET", "/agente"), ("POST", "/api/agente/pedido"),
    ("GET", "/ui/board.js"), ("GET", "/ui/agente.js"), ("GET", "/media/otro-proyecto/renders/x.mp4"),
])
def test_rutas_apagadas_dan_404(app, metodo, ruta):
    c = cliente(app, "profe")
    r = c.request(metodo, ruta, json={}, headers={"origin": ORIGEN})
    assert r.status_code in (404, 405), (ruta, r.status_code)
    assert r.status_code != 200


def test_catalogo_todo_menos_el_anuncio_editorial(app):
    d = cliente(app, "ana").get("/api/local/catalogo").json()
    familias = {i["familia"] for i in d["ideas"]}
    assert "editorial" not in familias and {"escena", "cuento", "tutorial", "quiz", "cancion", "promo", "top", "mimica"} <= familias
    assert "pro-editorial" not in {i["id"] for i in d["ideas"]}
    assert set(d["categorias"]) == set(alumno.CATEGORIAS) and "promo" in d["categorias"]


def test_el_anuncio_editorial_da_404(app):
    c = cliente(app, "ana")
    for ruta in ("/api/local/analizar", "/api/local/plan", "/api/local/vista", "/api/local/crear"):
        assert post(c, ruta, {"texto": "algo para probar", "idea": "pro-editorial"}).status_code == 404, ruta
    assert post(c, "/api/local/deepseek/escribir", {"texto": "un anuncio", "idea": "pro-editorial"}).status_code == 400


@pytest.mark.parametrize("idea", ["tut-receta", "quiz-trivia", "can-letra", "top-ranking", "pro-producto", "fra-motivacional"])
def test_las_demas_ideas_se_analizan_y_se_planean(app, idea):
    c = cliente(app, "ana")
    a = post(c, "/api/local/analizar", {"texto": "algo para probar", "idea": idea})
    assert a.status_code == 200, a.text
    assert a.json()["plan"]["idea"] == idea and a.json()["plan"]["calidad"] == "normal"
    assert post(c, "/api/local/plan", {"texto": "algo para probar", "idea": idea}).status_code == 200


def test_texto_libre_elige_cualquier_familia_y_calidad_normal(app):
    a = plan_de(cliente(app, "ana"), {"texto": "tutorial de cómo preparar ceviche en cinco pasos"})
    assert a["plan"]["familia"] == "tutorial"
    assert all(v.get("calidad") == "normal" for v in a["versiones"])
    assert not a["voz_motores"]["gemini"]["listo"]


def test_pedir_el_anuncio_editorial_con_palabras_da_un_anuncio_comun(app):
    a = plan_de(cliente(app, "ana"), {"texto": "anuncio del perfume 9PM de AFNAN", "categorias": ["promo"], "preferida": "pro-editorial"})
    assert a["versiones"] and all(v["familia"] != "editorial" for v in a["versiones"])
    assert "pro-editorial" not in {r["id"] for r in a["ranking"]}


def test_ajustes_alumno_dejan_el_estilo_y_fuerzan_normal_y_piper():
    a = alumno.ajustes_alumno({"estilo": "compas", "calidad": "alta", "voz": {"motor": "say", "activa": True},
                               "fotos": {"cromo": "x"}, "producto": "y", "duracion": 200})
    assert a["estilo"] == "compas" and a["calidad"] == "normal" and a["voz"] == {"motor": "piper", "activa": True}
    assert "fotos" not in a and "producto" not in a and a["duracion"] == alumno.MAX_SEGUNDOS
    assert alumno.ajustes_alumno({"estilo": "inventado"})["estilo"] == "realista"
    assert alumno.ajustes_alumno({"estilo": ["compas"]})["estilo"] == "realista"
    assert alumno.ajustes_alumno(None)["estilo"] == "realista"


def test_gemini_apagado_en_modo_alumno(monkeypatch):
    monkeypatch.setattr(voz, "ALUMNO", True)
    monkeypatch.setenv("GEMINI_API_KEY", "x")
    assert voz.gemini_llave() is None
    assert voz.motores()["say"]["listo"] is False


def test_se_permite_todo_plan_menos_el_editorial_o_un_estilo_desconocido():
    assert not alumno.permitido({"familia": "editorial"})
    assert not alumno.permitido({"familia": "escena", "estilo": "inventado"})
    assert alumno.permitido({"familia": "escena", "estilo": "compas"})
    assert alumno.permitido({"familia": "tutorial"})
    assert alumno.permitido({"familia": "promo", "categoria": "promo"})
    assert alumno.permitido({"familia": "cuento", "estilo": "realista"})


# ── The stylized looks (templates) ──────────────────────────────────────────
def test_los_estilos_piden_sesion_y_salen_con_el_prefijo(app, monkeypatch):
    from backlot.local import plantilla
    assert cliente(app, None).get("/api/local/estilos").status_code == 401
    assert cliente(app, None).get("/local-estilos/estilo-compas/estilo.js").status_code == 401
    monkeypatch.setattr(plantilla, "PREFIJO", "/backlot-local")
    d = cliente(app, "ana").get("/api/local/estilos?familia=promo").json()
    assert [e["id"] for e in d["estilos"]] == ["realista", "compas", "pulso", "laminas"] and d["por_defecto"] == "realista"
    compas = next(e for e in d["estilos"] if e["id"] == "compas")
    assert compas["recomendado"] and compas["muestra"]["mp4"] == "/backlot-local/local-estilos/estilo-compas/muestra.mp4"


@pytest.mark.parametrize("ruta,tipo", [
    ("estilo-compas/estilo.js", "text/javascript"), ("estilo-laminas/estilo.css", "text/css"), ("estilos-comun/nucleo.js", "text/javascript"),
    ("estilos-comun/lib/gsap.min.js", "text/javascript"), ("estilos-comun/fonts/Inter-400.woff2", "font/woff2"),
    ("estilo-pulso/muestra.mp4", "video/mp4"),
])
def test_archivos_de_las_plantillas_de_estilo(app, ruta, tipo):
    r = cliente(app, "ana").get(f"/local-estilos/{ruta}")
    assert r.status_code == 200 and r.headers["content-type"].startswith(tipo) and "private" in r.headers["cache-control"]


@pytest.mark.parametrize("ruta", [
    "estilo-compas/../../../../backlot/local/alumno.py", "estilo-compas/%2e%2e/%2e%2e/%2e%2e/%2e%2e/LICENSE",
    "estilo-compas/..%2F..%2F..%2F..%2F..%2Fbacklot%2Flocal%2Falumno.py", "editorial-producto/index.html",
    "estudio-local/hyperframes.json", "estilo-inventado/estilo.js", "estilos-comun", "estilos-comun/", "estilo-compas/no-existe.js",
    "estilos-comun/.oculto.js", "/etc/passwd", "estilos-comun//etc/passwd",
])
def test_las_plantillas_de_estilo_no_dejan_salir_de_su_carpeta(app, ruta):
    assert cliente(app, "ana").get(f"/local-estilos/{ruta}").status_code == 404, ruta
    assert alumno.archivo_estilo(ruta.replace("%2e", ".").replace("%2F", "/")) is None


def test_archivo_estilo_solo_tipos_de_plantilla(tmp_path, monkeypatch):
    raiz = tmp_path / "templates"
    (raiz / "estilo-compas").mkdir(parents=True)
    (raiz / "estilo-compas" / "estilo.js").write_text("1")
    (raiz / "estilo-compas" / "NOTAS.md").write_text("x")
    (raiz / "estilo-compas" / "datos.json").write_text("{}")
    (tmp_path / "secreto.js").write_text("clave")
    (raiz / "estilo-compas" / "enlace.js").symlink_to(tmp_path / "secreto.js")
    monkeypatch.setattr(alumno.estilos, "PLANTILLAS", raiz)
    assert alumno.archivo_estilo("estilo-compas/estilo.js") == (raiz / "estilo-compas" / "estilo.js").resolve()
    for fuera in ("estilo-compas/NOTAS.md", "estilo-compas/datos.json", "estilo-compas/enlace.js"):
        assert alumno.archivo_estilo(fuera) is None, fuera


def test_vista_y_video_con_un_estilo_de_plantilla(app, raiz, monkeypatch):
    from backlot.local import plantilla
    monkeypatch.setattr(plantilla, "PREFIJO", "/backlot-local")
    ana, beto = cliente(app, "ana"), cliente(app, "beto")
    a = plan_de(ana, {"texto": "top 5 de lugares de Cusco", "categorias": ["top"], "preferida": "top-ranking"})
    idea = a["plan"]["idea"]
    r = post(ana, "/api/local/vista", {"texto": a["texto"], "idea": idea, "ajustes": {"estilo": "pulso"}})
    assert r.status_code == 200, r.text
    html = ana.get(r.json()["url"]).text
    assert '<base href="/backlot-local/local-estilos/"' in html and "estilo-pulso/estilo.js" in html and "local-plantilla" not in html
    assert beto.get(r.json()["url"]).status_code == 404
    pl = post(ana, "/api/local/plan", {"texto": a["texto"], "idea": idea, "ajustes": {"estilo": "laminas", "calidad": "alta"}}).json()
    assert pl["estilo"] == "laminas" and pl["calidad"] == "normal"
    c = post(ana, "/api/local/crear", {"texto": a["texto"], "idea": idea, "ajustes": {"estilo": "compas"}})
    assert c.status_code == 200, c.text
    e = ana.get(f"/api/local/{c.json()['proyecto']}/estado").json()
    assert e["fase"] == "cola" and e["plan"]["estilo"] == "compas"
    assert alumno.COLA.pendientes[-1]["estilizado"] is True


def test_la_cola_mide_aparte_el_ritmo_de_las_plantillas():
    cola = alumno.Cola()
    cola.ritmo, cola.ritmo_estilo = 4.0, 1.0
    cola.pendientes.extend([{"pid": "a", "carpeta": "x", "duracion": 30.0, "estilizado": True}, {"pid": "b", "carpeta": "y", "duracion": 30.0}])
    assert cola.lugar("a")["espera"] == round(cola.estimado(30, 1.0))
    assert cola.lugar("b")["espera"] == round(cola.estimado(30, 1.0) + cola.estimado(30, 4.0))


# ── Isolation ───────────────────────────────────────────────────────────────
def test_cada_persona_ve_solo_sus_videos(app, raiz):
    ana, beto = cliente(app, "ana"), cliente(app, "beto")
    r = crear(ana, plan_de(ana))
    assert r.status_code == 200, r.text
    pid = r.json()["proyecto"]
    carpeta = alumno._carpeta_de("ana01")
    assert (raiz / carpeta / pid / "artifacts" / "plan_local.json").is_file()
    e = ana.get(f"/api/local/{pid}/estado").json()
    assert e["fase"] == "cola" and e["dia"] == alumno.hoy_lima()
    # Finished, with an MP4: Ana sees it, Beto does not (and cannot open it by id).
    (raiz / carpeta / pid / "renders").mkdir(exist_ok=True)
    (raiz / carpeta / pid / "renders" / "video.mp4").write_bytes(b"\x00\x00\x00\x18ftypmp42")
    marcar(raiz, carpeta, pid, fase="listo", mp4="renders/video.mp4")
    assert [v["id"] for v in ana.get("/api/local/proyectos").json()] == [pid]
    assert beto.get("/api/local/proyectos").json() == []
    assert ana.get(f"/media/{pid}/renders/video.mp4").status_code == 200
    assert beto.get(f"/media/{pid}/renders/video.mp4").status_code == 404
    assert beto.get(f"/api/local/{pid}/estado").status_code == 404
    assert beto.get(f"/frame/{pid}").status_code == 404
    assert ana.get(f"/media/{pid}/renders/..%2F..%2Fartifacts%2Fplan_local.json").status_code == 404


def test_la_vista_previa_es_de_quien_la_pidio(app):
    ana, beto = cliente(app, "ana"), cliente(app, "beto")
    a = plan_de(ana)
    r = post(ana, "/api/local/vista", {"texto": a["texto"], "idea": a["versiones"][0]["idea"], "ajustes": {}})
    assert r.status_code == 200, r.text
    url = r.json()["url"]
    assert ana.get(url).status_code == 200
    assert "/local-plantilla/" in ana.get(url).text
    assert beto.get(url).status_code == 404


def _png(lado: int = 64) -> bytes:
    b = io.BytesIO()
    Image.new("RGBA", (lado, lado), (200, 30, 30, 255)).save(b, "PNG")
    return b.getvalue()


def test_logo_png_en_la_carpeta_de_la_persona_y_limites(app, raiz):
    ana, beto = cliente(app, "ana"), cliente(app, "beto")
    datos = "data:image/png;base64," + base64.b64encode(_png()).decode()
    r = post(ana, "/api/local/empresa/logo", {"datos": datos})
    assert r.status_code == 200, r.text
    lid = r.json()["id"]
    assert (raiz / alumno._carpeta_de("ana01") / "logos" / f"{lid}.png").is_file()
    assert ana.get(f"/api/local/empresa/logo/{lid}.png").status_code == 200
    assert beto.get(f"/api/local/empresa/logo/{lid}.png").status_code == 404
    svg = base64.b64encode(b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>').decode()
    assert post(ana, "/api/local/empresa/logo", {"datos": svg}).status_code == 400
    grande = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"0" * (2 * 1024 * 1024 + 10)).decode()
    assert post(ana, "/api/local/empresa/logo", {"datos": grande}).status_code == 413


def test_escrituras_de_otro_origen_se_rechazan(app):
    ana = cliente(app, "ana")
    assert post(ana, "/api/local/analizar", ESCENA, origen="https://otro.example").status_code == 403
    r = ana.post("/api/local/analizar", content=json.dumps(ESCENA), headers={"content-type": "text/plain", "origin": ORIGEN})
    assert r.status_code == 415


# ── Quota, one at a time, length ────────────────────────────────────────────
def test_cupo_de_tres_por_dia_sin_contar_los_fallidos(app, raiz):
    ana = cliente(app, "ana")
    carpeta = alumno._carpeta_de("ana01")
    a = plan_de(ana)
    hechos = []
    for i in range(3):
        r = crear(ana, a)
        assert r.status_code == 200, (i, r.text)
        alumno.COLA.pendientes.clear()  # the «render» finished
        hechos.append(r.json()["proyecto"])
        marcar(raiz, carpeta, hechos[-1], fase="error" if i == 0 else "listo")
    assert ana.get("/api/local/cupo").json()["quedan"] == 1  # the failed one does not count
    assert crear(ana, a).status_code == 200
    alumno.COLA.pendientes.clear()
    r = crear(ana, a)
    assert r.status_code == 429 and "3 videos de hoy" in r.json()["detail"]
    # Yesterday's videos do not count.
    for pid in hechos[1:]:
        marcar(raiz, carpeta, pid, dia="2000-01-01")
    assert crear(ana, a).status_code == 200


def test_un_video_a_la_vez_por_persona_y_sin_cupo_para_instructores(app, raiz):
    ana, profe = cliente(app, "ana"), cliente(app, "profe")
    a = plan_de(ana)
    assert crear(ana, a).status_code == 200
    r = crear(ana, a)
    assert r.status_code == 429 and "creándose" in r.json()["detail"]
    for _ in range(3):
        assert crear(profe, a).status_code == 200  # instructors may have up to 3 waiting
    carpeta = alumno._carpeta_de("profe03")
    for pdir in (raiz / carpeta).glob("local-*"):
        marcar(raiz, carpeta, pdir.name, fase="listo")
    alumno.COLA.pendientes.clear()
    assert crear(profe, a).status_code == 200  # 4th today: instructors have no quota
    assert profe.get("/api/local/cupo").json()["sin_limite"] is True


def test_mas_de_90_segundos_no_se_crea(app, monkeypatch):
    ana = cliente(app, "ana")
    a = plan_de(ana)
    monkeypatch.setattr(alumno, "MAX_SEGUNDOS", 10.0)
    r = crear(ana, a)
    assert r.status_code == 400 and "máximo" in r.json()["detail"]


# ── Queue, recovery, cleanup ────────────────────────────────────────────────
def test_lugar_en_la_cola_y_espera():
    cola = alumno.Cola()
    cola.ritmo = 2.0
    cola.actual = {"pid": "a", "carpeta": "x", "duracion": 30.0, "inicio": time.time() - 10}
    cola.pendientes.extend([{"pid": "b", "carpeta": "y", "duracion": 20.0}, {"pid": "c", "carpeta": "z", "duracion": 30.0}])
    assert cola.lugar("a")["delante"] == 0 and cola.lugar("a")["renderizando"]
    b, c = cola.lugar("b"), cola.lugar("c")
    assert b["delante"] == 1 and c["delante"] == 2
    assert c["espera"] - b["espera"] == round(cola.estimado(30, 2.0))
    assert cola.lugar("nadie") is None and cola.largo() == 3


def test_el_estado_en_cola_dice_cuantos_hay_antes(app, raiz):
    ana, beto = cliente(app, "ana"), cliente(app, "beto")
    alumno.COLA.actual = {"pid": "otro/local-1", "carpeta": "otro", "duracion": 30.0, "inicio": time.time()}
    pid = crear(ana, plan_de(ana)).json()["proyecto"]
    e = ana.get(f"/api/local/{pid}/estado").json()
    assert e["cola"]["delante"] == 1 and "1 video antes" in e["mensaje"]
    alumno.COLA.actual = None


def test_al_arrancar_lo_que_quedo_a_medias_pasa_a_error(app, raiz):
    ana = cliente(app, "ana")
    pid = crear(ana, plan_de(ana)).json()["proyecto"]
    carpeta = alumno._carpeta_de("ana01")
    assert alumno.recuperar_al_arrancar() == 1
    e = json.loads((raiz / carpeta / pid / "artifacts" / "estado_local.json").read_text())
    assert e["fase"] == "error" and "no cuenta" in e["mensaje"]
    assert alumno.usados_hoy(carpeta) == 0


def test_limpieza_borra_lo_de_mas_de_siete_dias(app, raiz):
    ana = cliente(app, "ana")
    a = plan_de(ana)
    carpeta = alumno._carpeta_de("ana01")
    viejo = crear(ana, a).json()["proyecto"]
    alumno.COLA.pendientes.clear()
    nuevo = crear(ana, a).json()["proyecto"]
    alumno.COLA.pendientes.clear()
    marcar(raiz, carpeta, viejo, fase="listo")
    marcar(raiz, carpeta, nuevo, fase="listo")
    e = json.loads((raiz / carpeta / viejo / "artifacts" / "estado_local.json").read_text())
    e["actualizado"] = time.time() - 8 * 86400
    (raiz / carpeta / viejo / "artifacts" / "estado_local.json").write_text(json.dumps(e))
    assert alumno.limpiar() == 1
    assert not (raiz / carpeta / viejo).exists() and (raiz / carpeta / nuevo).exists()


def test_codigo_fuente(app, tmp_path, monkeypatch):
    tar = tmp_path / "fuente.tar.gz"
    tar.write_bytes(b"\x1f\x8b fake")
    monkeypatch.setattr(alumno, "FUENTE", tar)
    r = cliente(app, None).get("/codigo-fuente.tar.gz")
    assert r.status_code == 200 and r.content == tar.read_bytes()


def test_la_version_local_no_cambia_sin_el_modo():
    """Without BACKLOT_MODO=alumno the module builds no app and the instructor's server keeps all its routes."""
    if os.environ.get("BACKLOT_MODO") != "alumno":
        assert alumno.app is None
    from backlot import server
    rutas = {getattr(r, "path", "") for r in server.create_app().routes}
    assert "/api/local/deepseek" in rutas and "/local" in rutas


def test_codigo_fuente_desde_la_carpeta_de_la_imagen(app, raiz, tmp_path, monkeypatch):
    import tarfile
    imagen = tmp_path / "app"
    (imagen / "backlot" / "__pycache__").mkdir(parents=True)
    (imagen / "backlot" / "x.py").write_text("print(1)")
    (imagen / "backlot" / "__pycache__" / "x.pyc").write_bytes(b"0")
    monkeypatch.setattr(alumno, "FUENTE", tmp_path / "no-existe.tar.gz")
    monkeypatch.setattr(alumno, "FUENTE_DIR", str(imagen))
    r = cliente(app, None).get("/codigo-fuente.tar.gz")
    assert r.status_code == 200
    nombres = tarfile.open(fileobj=io.BytesIO(r.content)).getnames()
    assert "backlot-local-alumno/backlot/x.py" in nombres and not any("pycache" in n for n in nombres)


def test_anuncio_con_y_sin_los_datos_del_negocio(app):
    ana = cliente(app, "ana")
    a = plan_de(ana, {"texto": "anuncio de curso de cocina saludable de Cocina Viva", "categorias": ["promo"], "preferida": "pro-producto"})
    emp = {"nombre": "Cocina Viva", "producto": "curso de cocina saludable", "oferta": "S/ 49"}
    idea = a["elegida"]
    sin = post(ana, "/api/local/vista", {"texto": a["texto"], "idea": idea, "ajustes": {}})
    assert sin.status_code == 200, sin.text  # a regular ad (it used to be 404 when only 3D was allowed)
    con = post(ana, "/api/local/vista", {"texto": a["texto"], "idea": idea, "ajustes": {"empresa": emp}})
    assert con.status_code == 200, con.text
    r = post(ana, "/api/local/crear", {"texto": a["texto"], "idea": idea, "ajustes": {"empresa": emp, "calidad": "alta"}})
    assert r.status_code == 200, r.text
    e = ana.get(f"/api/local/{r.json()['proyecto']}/estado").json()
    assert e["plan"]["calidad"] == "normal" and e["plan"]["voz"]["motor"] == "piper"


def test_avisos_sin_deepseek_y_vista_con_precarga(app, monkeypatch):
    assert alumno.sin_deepseek(["No tengo una explicación lista de «x»: el diálogo usa frases generales. "
                                "Cámbialas en «Editar guion» o escríbelas con DeepSeek."]) == [
        "No tengo una explicación lista de «x»: el diálogo usa frases generales. Puedes escribirlas tú en «Editar guion», "
        "o con tu propia clave de DeepSeek en «Más opciones»."]
    from backlot.local import plantilla
    monkeypatch.setattr(plantilla, "PREFIJO", "/backlot-local")
    ana = cliente(app, "ana")
    pedido_cine = {"texto": "un profesor explica qué es la ley de newton y un estudiante pregunta", "categorias": ["cine"],
                   "preferida": "cin-educativo"}
    a = plan_de(ana, pedido_cine)
    assert any("Más opciones" in x for x in a["avisos"]) and not any("escríbelas con DeepSeek" in x for x in a["avisos"])
    r = post(ana, "/api/local/vista", {"texto": a["texto"], "idea": a["versiones"][0]["idea"], "ajustes": {"formato": "horizontal"}})
    html = ana.get(r.json()["url"]).text
    assert html.count('rel="modulepreload"') > 40 and '<base href="/backlot-local/local-plantilla/"' in html
    js = ana.get("/local-plantilla/assets/js/cine-3d.js")
    assert js.status_code == 200 and "max-age=3600" in js.headers["cache-control"]



# ── The student's own keys (DeepSeek and Gemini) ────────────────────────────
@pytest.fixture
def claves(monkeypatch):
    from backlot.local import ia_guion
    monkeypatch.setattr(voz, "ALUMNO", True)
    monkeypatch.setattr(ia_guion, "ALUMNO", True)
    monkeypatch.setenv("DEEPSEEK_API_KEY", "sk-delservidor-no-se-usa-nunca-123")
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaDelServidorQueNoSeUsaNunca00000000000")
    return ia_guion


DS = "sk-" + "a1b2c3d4e5f6a7b8c9d0e1f2abcd"
GM = "AIza" + "SyAbcdefghijklmnopqrstuvwxyz0123456789"


def test_claves_aisladas_por_persona_y_nunca_devueltas(app, raiz, claves):
    import stat
    ana, beto = cliente(app, "ana"), cliente(app, "beto")
    assert ana.get("/api/local/deepseek").json()["configurada"] is False  # the server's environment key is never used
    assert ana.get("/api/local/gemini").json()["configurada"] is False
    respuestas = [post(ana, "/api/local/deepseek", {"clave": DS}), post(ana, "/api/local/gemini", {"clave": GM}),
                  ana.get("/api/local/deepseek"), ana.get("/api/local/gemini"), ana.get("/api/local/voces"),
                  post(ana, "/api/local/analizar", ESCENA)]
    assert all(r.status_code == 200 for r in respuestas)
    for r in respuestas:
        assert DS not in r.text and GM not in r.text and DS[3:-4] not in r.text and GM[4:-4] not in r.text
    assert respuestas[2].json()["final"] == DS[-4:] and respuestas[3].json()["final"] == GM[-4:]
    assert ana.get("/api/local/voces").json()["gemini"]["listo"] is True
    carpeta = raiz / alumno._carpeta_de("ana01") / "claves"
    for nombre in ("deepseek.env", "gemini.env"):
        assert stat.S_IMODE((carpeta / nombre).stat().st_mode) == 0o600
    assert stat.S_IMODE(carpeta.stat().st_mode) == 0o700
    # Beto sees nothing of Ana's keys and has no Gemini voice.
    assert beto.get("/api/local/deepseek").json()["configurada"] is False
    assert beto.get("/api/local/gemini").json()["configurada"] is False
    assert beto.get("/api/local/voces").json()["gemini"]["listo"] is False
    # Quitar removes only Ana's.
    assert post(ana, "/api/local/gemini/quitar", {}).json()["configurada"] is False
    assert not (carpeta / "gemini.env").exists() and (carpeta / "deepseek.env").exists()


def test_claves_con_formato_invalido(app, claves):
    ana = cliente(app, "ana")
    assert post(ana, "/api/local/deepseek", {"clave": "hola"}).status_code == 400
    r = post(ana, "/api/local/gemini", {"clave": "clave-falsa"})
    assert r.status_code == 400 and "aistudio" in r.json()["detail"]


def test_guiones_de_deepseek_son_de_cada_persona(app, raiz, claves):
    from backlot.local import espacio
    ana_dir = raiz / alumno._carpeta_de("ana01")
    (ana_dir / "ia").mkdir(parents=True)
    (ana_dir / "ia" / "ia-0123456789ab.json").write_text(json.dumps({"texto": "x", "semilla": {
        "idea": "cue-infantil", "titulo": "El faro", "tema": "un faro", "descripcion": "Un faro en la costa."}}))
    for quien, espera in (("ana01", True), ("beto02", False)):
        token = espacio.usar(raiz / alumno._carpeta_de(quien))
        try:
            assert (claves.obtener("ia-0123456789ab") is not None) is espera
        finally:
            espacio.soltar(token)
    # Writing needs an idea of this version and the student's own key (here: none saved, so DeepSeek answers it is missing).
    beto = cliente(app, "beto")
    assert post(beto, "/api/local/deepseek/escribir", {"texto": "un cuento", "idea": "pro-editorial"}).status_code == 400
    r = post(beto, "/api/local/deepseek/escribir", {"texto": "un cuento de un faro", "idea": "cue-infantil"})
    assert r.status_code == 502 and DS not in r.text


def test_gemini_que_falla_pasa_a_piper_con_aviso(app, raiz, claves, monkeypatch, tmp_path):
    from backlot.local import espacio
    token = espacio.usar(raiz / alumno._carpeta_de("ana01"))
    try:
        voz.gemini_guardar(GM)
        llamadas = []

        def gemini_roto(*a, **k):
            llamadas.append(1)
            raise RuntimeError("Gemini HTTP 400: API key not valid")
        monkeypatch.setattr(voz, "_gemini_tts", gemini_roto)
        monkeypatch.setattr(voz, "voz_piper", lambda textos, carpeta: {k: {"archivo": carpeta / f"voz-{k}.wav", "dur": 1.0,
                                                                         "motor": "piper:prueba"} for k in textos})
        plan = {"familia": "cuento", "voz": {"activa": True, "motor": "gemini", "genero": "mujer"},
                "escenas": [{"id": "a", "tipo": "narracion", "voz": "Había una vez un faro."}]}
        salida, notas = voz.generar(plan, tmp_path / "audio")
        assert llamadas and salida["a"]["motor"] == "piper:prueba"
        assert any("Gemini no funcionó" in n and "Piper" in n for n in notas) and not any(GM in n for n in notas)
        monkeypatch.setattr(voz, "_gemini_tts", lambda *a, **k: (_ for _ in ()).throw(voz.CuotaAgotada("Gemini: cuota gratis agotada por hoy")))
        salida, notas = voz.generar(plan, tmp_path / "audio2")
        assert salida["a"]["motor"] == "piper:prueba" and any("cuota" in n for n in notas)
        voz.gemini_quitar()
        salida, notas = voz.generar(plan, tmp_path / "audio3")
        assert salida["a"]["motor"] == "piper:prueba" and any("No hay una clave de Gemini" in n for n in notas)
    finally:
        espacio.soltar(token)


def test_corte_por_silencios_sin_whisper(tmp_path):
    import wave
    import numpy as np
    sr = 24000
    partes, esperado, t = [], [], 0.0
    for dur in (2.0, 3.0, 1.5):
        if partes:
            partes.append(np.zeros(int(0.6 * sr)))
            t += 0.6
            esperado.append(t)
        n = int(dur * sr)
        partes.append(8000 * np.sin(np.arange(n) * 2 * np.pi * 220 / sr))
        t += dur
    ruta = tmp_path / "voz.wav"
    with wave.open(str(ruta), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(np.concatenate(partes).astype(np.int16).tobytes())
    cortes, fin = voz._cortes_silencio(ruta, ["a" * 20, "b" * 30, "c" * 15])
    assert len(cortes) == 3 and cortes[0] == 0.0
    assert abs(cortes[1] - (2.0 + 0.3)) < 0.15 and abs(cortes[2] - (2.0 + 0.6 + 3.0 + 0.3)) < 0.15
    assert fin and abs(fin - (t + 0.35)) < 0.1
