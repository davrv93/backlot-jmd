"""Rutas de Backlot Local. server.py las registra con registrar(app, ...)."""

from __future__ import annotations

import asyncio
import hashlib
from collections import OrderedDict
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

from backlot.local import armado, plantilla, voz
from backlot.local.catalogo import POR_ID

MUESTRA = "Hola. Esta es la voz que va a narrar tu video. Suena así, sin gastar saldo."


_VISTAS: "OrderedDict[str, str]" = OrderedDict()


class _Revalidar(StaticFiles):
    """Sin Cache-Control el navegador guardaba los .js de la plantilla por heurística y la vista
    seguía con el código viejo. no-cache obliga a preguntar cada vez (304 por ETag si no cambió)."""

    async def get_response(self, path, scope):
        respuesta = await super().get_response(path, scope)
        respuesta.headers["Cache-Control"] = "no-cache"
        return respuesta


def registrar(app: FastAPI, *, json_propio, exigir_origen, carpeta_proyecto, ui_html) -> None:
    # Librerías y fuentes de la plantilla (GSAP, p5, three.js) para la vista previa en vivo.
    app.mount("/local-plantilla", _Revalidar(directory=plantilla.PLANTILLA), name="local-plantilla")
    from backlot.local import editorial
    app.mount("/local-editorial", _Revalidar(directory=editorial.PLANTILLA), name="local-editorial")

    # Estilos de animación (backlot/local/estilos.py): sus plantillas y la muestra en bucle de cada uno.
    from backlot.local import estilos

    @app.get("/local-estilos/{ruta:path}")
    async def estilo_archivo(ruta: str) -> FileResponse:
        partes = Path(ruta).parts
        if not partes or not (partes[0] == "estilos-comun" or partes[0].startswith("estilo-")) or ".." in partes:
            raise HTTPException(status_code=404)
        archivo = (estilos.PLANTILLAS / ruta).resolve()
        if not archivo.is_file() or estilos.PLANTILLAS.resolve() not in archivo.parents:
            raise HTTPException(status_code=404)
        return FileResponse(archivo, headers={"Cache-Control": "no-cache"})

    @app.get("/api/local/estilos")
    async def estilos_lista(familia: str = "") -> dict:
        return {"estilos": estilos.lista(familia[:20] or None), "por_defecto": estilos.POR_DEFECTO}

    @app.post("/api/local/editorial/foto")
    async def editorial_foto(request: Request) -> dict:
        """Foto nueva para un plano del anuncio editorial: {escena, datos (base64)}. Recorta y arma las capas en local."""
        import base64, binascii
        d = await json_propio(request)
        try:
            datos = base64.b64decode(str(d.get("datos") or "").split(",")[-1], validate=True)
        except (binascii.Error, ValueError):
            raise HTTPException(status_code=400, detail="La foto no llegó bien.")
        if not datos or len(datos) > 25 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="La foto tiene que pesar menos de 25 MB.")
        try:
            r = await asyncio.to_thread(editorial.preparar_foto, str(d.get("escena") or ""), datos)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        except RuntimeError as e:
            raise HTTPException(status_code=500, detail=str(e))
        base = f"/local-editorial-fotos/{r['id']}-{r['escena']}"
        return {**r, "frasco": f"{base}/frasco-{r['escena']}.png", "fondo": f"{base}/fondo-{r['escena']}.jpg"}

    @app.get("/local-editorial-fotos/{carpeta}/{archivo}")
    async def editorial_foto_archivo(carpeta: str, archivo: str) -> FileResponse:
        import re as _re
        m = _re.fullmatch(r"([0-9a-f]{16})-(cromo|luna|luz)", carpeta)
        if not m or not _re.fullmatch(r"(fondo|frasco)-(cromo|luna|luz)\.(jpg|png)", archivo):
            raise HTTPException(status_code=404)
        ruta = editorial.FOTOS / carpeta / archivo
        if not ruta.is_file():
            raise HTTPException(status_code=404)
        return FileResponse(ruta, headers={"Cache-Control": "no-cache"})

    # «Tu empresa»: logo (PNG, JPG o SVG) guardado en .backlot-local/logos y revisión suave del formulario.
    @app.post("/api/local/empresa/logo")
    async def empresa_logo(request: Request) -> dict:
        """{datos: data URL del archivo, raster?: PNG que dibujó el navegador (para un SVG)} → ficha del logo."""
        import base64, binascii
        from backlot.local import empresa
        d = await json_propio(request)
        try:
            datos = base64.b64decode(str(d.get("datos") or "").split(",")[-1], validate=True)
            raster = base64.b64decode(str(d.get("raster") or "").split(",")[-1], validate=True) if d.get("raster") else None
        except (binascii.Error, ValueError):
            raise HTTPException(status_code=400, detail="El logo no llegó bien. Prueba de nuevo.")
        if not datos:
            raise HTTPException(status_code=400, detail="Elige un archivo de logo.")
        try:
            ficha = await asyncio.to_thread(empresa.guardar_logo, datos, raster)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        ext = "svg" if ficha["tipo"] == "svg" else "png"
        return {**ficha, "url": f"/api/local/empresa/logo/{ficha['id']}.{ext}"}

    @app.get("/api/local/empresa/logo/{archivo}")
    async def empresa_logo_archivo(archivo: str) -> FileResponse:
        import re as _re
        from backlot.local import empresa
        m = _re.fullmatch(r"([0-9a-f]{16})\.(png|svg)", archivo)
        if not m:
            raise HTTPException(status_code=404)
        ruta = empresa.LOGOS / archivo
        if not ruta.is_file():
            raise HTTPException(status_code=404, detail="ese logo ya no está en este equipo")
        tipo = "image/svg+xml" if m.group(2) == "svg" else "image/png"
        # Un SVG abierto solo no puede ejecutar nada (ya viene sin scripts; esto es por si acaso).
        return FileResponse(ruta, media_type=tipo, headers={"Cache-Control": "no-cache",
                                                            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'"})

    @app.post("/api/local/empresa/borrar-logo")
    async def empresa_borrar_logo(request: Request) -> dict:
        from backlot.local import empresa
        d = await json_propio(request)
        try:
            return {"borrado": empresa.borrar_logo(str(d.get("id") or ""))}
        except ValueError:
            return {"borrado": False}

    @app.post("/api/local/empresa/revisar")
    async def empresa_revisar(request: Request) -> dict:
        """Lo que se usará del formulario, los avisos y lo que falta (sin bloquear lo opcional)."""
        from backlot.local import empresa
        d = await json_propio(request)
        datos, avisos, errores = empresa.normalizar(d.get("empresa") if isinstance(d.get("empresa"), dict) else {})
        return {"datos": datos, "avisos": avisos, "errores": errores}

    @app.post("/api/local/plan")
    async def plan_editado(request: Request) -> dict:
        """El plan con los cambios del editor (escena elegida a mano, textos, narración, escenas quitadas)."""
        d = await json_propio(request)
        texto = str(d.get("texto") or "").strip()
        if not texto or len(texto) > 4000:
            raise HTTPException(status_code=400, detail="falta el pedido")
        variante = d.get("version") if isinstance(d.get("version"), int) else 0
        escenario = d.get("escenario") if isinstance(d.get("escenario"), str) else None
        plan = await asyncio.to_thread(armado.plan_con_ajustes, texto, d.get("idea") or None, variante, d.get("ajustes") or {}, escenario)
        plan.setdefault("validacion", [])  # las 10 revisiones del cine (cine/validar.py); otras familias no las tienen
        return plan

    @app.post("/api/local/vista")
    async def vista(request: Request) -> dict:
        d = await json_propio(request)
        texto = str(d.get("texto") or "").strip()
        if not texto or len(texto) > 4000:
            raise HTTPException(status_code=400, detail="falta el pedido")
        variante = d.get("version") if isinstance(d.get("version"), int) else 0
        escenario = d.get("escenario") if isinstance(d.get("escenario"), str) else None
        html = await asyncio.to_thread(armado.vista, texto, d.get("idea") or None, variante, d.get("ajustes") or {}, escenario)
        clave = hashlib.sha1(html.encode()).hexdigest()[:16]
        _VISTAS[clave] = html
        _VISTAS.move_to_end(clave)
        while len(_VISTAS) > 40:
            _VISTAS.popitem(last=False)
        return {"url": f"/local-vista/{clave}"}

    @app.get("/local-vista/{clave}")
    async def vista_html(clave: str) -> HTMLResponse:
        html = _VISTAS.get(clave)
        if html is None:
            raise HTTPException(status_code=404, detail="vista vencida")
        return HTMLResponse(html, headers={"Cache-Control": "no-store"})

    # DeepSeek, optional: only writes the script (one call). The key never comes back to the page.
    @app.get("/api/local/deepseek")
    async def deepseek_estado() -> dict:
        from backlot.local import ia_guion
        return ia_guion.estado()

    @app.post("/api/local/deepseek")
    async def deepseek_guardar(request: Request) -> dict:
        from backlot.local import ia_guion
        d = await json_propio(request)
        try:
            return ia_guion.guardar(str(d.get("clave") or ""))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/local/deepseek/quitar")
    async def deepseek_quitar(request: Request) -> dict:
        from backlot.local import ia_guion
        await json_propio(request)
        return ia_guion.quitar()

    @app.post("/api/local/deepseek/probar")
    async def deepseek_probar(request: Request) -> dict:
        from backlot.local import ia_guion
        await json_propio(request)
        return await asyncio.to_thread(ia_guion.probar)

    @app.post("/api/local/deepseek/escribir")
    async def deepseek_escribir(request: Request) -> dict:
        from backlot.local import ia_guion
        d = await json_propio(request)
        texto, idea = str(d.get("texto") or "").strip(), str(d.get("idea") or "")
        if not texto or len(texto) > 4000 or idea not in POR_ID:
            raise HTTPException(status_code=400, detail="falta el pedido o el tipo de video")
        try:
            r = await asyncio.to_thread(ia_guion.escribir, texto, idea)
        except RuntimeError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        esc = ia_guion.obtener(r["id"])
        plan = await asyncio.to_thread(armado.plan_de_escenario, esc, texto)
        plan["etiqueta"] = "Con DeepSeek"
        return {"plan": plan, "uso": r["uso"], "id": r["id"]}

    @app.get("/local")
    async def pagina_local() -> HTMLResponse:
        return ui_html("local.html", ("local.css", "local.js"))

    @app.get("/api/local/catalogo")
    async def catalogo() -> dict:
        return armado.catalogo()

    # Historias bíblicas para niños: el selector las lista y, al elegir una, se abre con el mismo camino
    # que un escenario precocido (escenario «<id>--familia»; ver recetario/biblia.py).
    @app.get("/api/local/biblia")
    async def biblia_lista() -> dict:
        from backlot.local.recetario import biblia
        return await asyncio.to_thread(biblia.listado)

    @app.get("/api/local/biblia/{sid}/plan")
    async def biblia_plan(sid: str, variacion: int = 0) -> dict:
        """La historia con su puesta en escena 3D; ?variacion=N da otra cámara, hora, colores y decorado (en el editor,
        ajustes.variacion hace lo mismo)."""
        from backlot.local.recetario import biblia
        s = biblia.semilla(sid) if sid.startswith("biblia-") else None
        if not s:
            raise HTTPException(status_code=404, detail="no hay una historia bíblica con ese id")
        escenario = f"{sid}--{biblia.CONTEXTO}"
        plan = await asyncio.to_thread(armado.plan_elegido, s["titulo"], biblia.IDEA, 0, escenario, None, variacion)
        return {"texto": s["titulo"], "idea": biblia.IDEA, "escenario": escenario, "variacion": variacion, "plan": plan}

    @app.get("/api/local/proyectos")
    async def proyectos() -> list:
        return await asyncio.to_thread(armado.proyectos)

    @app.get("/api/local/escenarios")
    async def escenarios(q: str = "", cats: str = "", k: int = 6) -> dict:
        """Autocompletado del paso 2: escenarios precocidos más cercanos a lo que se va escribiendo."""
        from backlot.local.recetario import indice
        categorias = [c for c in cats.split(",") if c][:4] or None
        res = await asyncio.to_thread(indice.buscar_detalle, q[:200], categorias, max(1, min(k, 12))) if q.strip() else []
        # Solo lo que de verdad se acerca: el mejor y los que le siguen de cerca (no rellenar con escenarios ajenos).
        res = [r for r in res if r["puntaje"] >= max(0.55, res[0]["puntaje"] - 0.2)] if res else []
        return {"escenarios": [{"id": r["escenario"]["id"], "titulo": r["escenario"]["titulo"], "contexto": r["escenario"]["contexto_nombre"],
                                "idea": r["escenario"]["idea"], "puntaje": r["puntaje"]} for r in res], "resumen": indice.resumen()}

    @app.get("/api/local/voces")
    async def voces() -> dict:
        return await asyncio.to_thread(voz.motores)

    @app.post("/api/local/analizar")
    async def analizar(request: Request) -> dict:
        d = await json_propio(request)
        texto = str(d.get("texto") or "").strip()
        if not texto or len(texto) > 4000:
            raise HTTPException(status_code=400, detail="escribe tu idea (hasta 4000 caracteres)")
        categorias = [c for c in (d.get("categorias") or []) if isinstance(c, str)][:4] or None
        preferida = d.get("preferida") if isinstance(d.get("preferida"), str) else None
        escenario = d.get("escenario") if isinstance(d.get("escenario"), str) else None
        return await asyncio.to_thread(armado.analizar, texto, d.get("idea") or None, categorias, preferida, escenario)

    @app.post("/api/local/crear")
    async def crear(request: Request) -> dict:
        d = await json_propio(request)
        texto = str(d.get("texto") or "").strip()
        if not texto or len(texto) > 4000:
            raise HTTPException(status_code=400, detail="escribe tu idea (hasta 4000 caracteres)")
        variante = d.get("version") if isinstance(d.get("version"), int) else 0
        escenario = d.get("escenario") if isinstance(d.get("escenario"), str) else None
        pid = await asyncio.to_thread(armado.crear, texto, d.get("idea") or None, d.get("ajustes") or {}, variante, escenario)
        if d.get("renderizar", True):
            armado.renderizar(pid)
        return {"proyecto": pid, "estado": armado.leer_estado(pid)}

    @app.post("/api/local/sugerir")
    async def sugerir(request: Request) -> dict:
        d = await json_propio(request)
        texto, idea = str(d.get("texto") or "").strip(), str(d.get("idea") or "")
        tipo, campo = str(d.get("tipo") or ""), str(d.get("campo") or "")
        if not texto or len(texto) > 4000 or idea not in POR_ID or len(tipo) > 20 or len(campo) > 20:
            raise HTTPException(status_code=400, detail="faltan datos para sugerir")
        lista = await asyncio.to_thread(armado.sugerir, texto, idea, tipo, campo, str(d.get("actual") or "")[:600])
        return {"sugerencias": lista}

    @app.post("/api/local/{pid}/guion")
    async def guion(pid: str, request: Request) -> dict:
        d = await json_propio(request)
        carpeta_proyecto(pid)
        try:
            return {"plan": await asyncio.to_thread(armado.actualizar, pid, d.get("ajustes") or {})}
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail="no es un proyecto local")

    @app.post("/api/local/{pid}/renderizar")
    async def renderizar(pid: str, request: Request) -> dict:
        exigir_origen(request)
        carpeta_proyecto(pid)
        try:
            return armado.renderizar(pid)
        except FileNotFoundError:
            raise HTTPException(status_code=404, detail="no es un proyecto local")

    @app.get("/api/local/{pid}/estado")
    async def estado(pid: str) -> dict:
        carpeta_proyecto(pid)
        e = armado.leer_estado(pid)
        try:
            plan = armado.leer_plan(pid)
            e["plan"] = plan
        except FileNotFoundError:
            pass
        return e

    @app.get("/api/local/muestra-voz")
    async def muestra(motor: str = "piper", genero: str = "hombre", familia: str = "tutorial") -> FileResponse:
        if motor not in ("gemini", "piper", "say") or genero not in ("hombre", "mujer") or familia not in voz.ESTILOS:
            raise HTTPException(status_code=400, detail="parámetros inválidos")
        if not voz.motores()[motor]["listo"]:
            raise HTTPException(status_code=404, detail=f"{motor} no está disponible")
        carpeta = voz.CACHE / "muestras" / hashlib.sha1(f"{motor}{genero}{familia}".encode()).hexdigest()[:12]
        destino = carpeta / "voz-m.wav"
        if not destino.is_file():
            carpeta.mkdir(parents=True, exist_ok=True)
            funcion = {"piper": voz.voz_piper, "say": voz.voz_say}.get(motor)
            textos = {"m": (MUESTRA, genero)}
            try:
                if funcion:
                    await asyncio.to_thread(funcion, textos, carpeta)
                else:
                    sola = await asyncio.to_thread(_gemini_muestra, genero, familia, carpeta)
                    destino = sola
            except voz.CuotaAgotada as exc:
                raise HTTPException(status_code=429, detail=str(exc))
            except Exception as exc:
                raise HTTPException(status_code=502, detail=f"no se pudo generar la muestra: {str(exc)[:200]}")
        return FileResponse(destino, media_type="audio/wav")


def _gemini_muestra(genero: str, familia: str, carpeta: Path) -> Path:
    destino = carpeta / "voz-m.wav"
    nombre = voz.GEMINI_VOCES.get(genero, "Charon")
    voz._gemini_tts(MUESTRA, nombre, voz.ESTILOS.get(familia, ""), destino)
    return destino
