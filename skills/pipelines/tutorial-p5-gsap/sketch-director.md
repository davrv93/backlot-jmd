# Director de escenas p5 + GSAP — `tutorial-p5-gsap`, etapa `assets`

## Objetivo

Convertir el guion y el storyboard aprobados en un **workspace de HyperFrames listo para
renderizar**: `tutorial.json` + `assets/js/bocetos.js`, construido y con preflight limpio.

Lee antes: `skills/pipelines/tutorial-p5-gsap/p5-hyperframes.md`.

## Pasos

1. **Scaffold** (copia la plantilla «tutorial JMD»: GSAP y p5 copiados, fuentes, logo,
   runtime, CSS). No pisa `tutorial.json` ni `bocetos.js` si ya existen.

   ```python
   P5Tutorial().execute({"operation": "scaffold",
                         "workspace_path": "projects/<id>/hyperframes",
                         "formato": "horizontal"})   # o "vertical"
   ```

   Plantilla: `tools/video/templates/tutorial-jmd/`.

2. **Escribe `tutorial.json`** con el texto del guion aprobado, tal cual:

   ```json
   {
     "titulo_video": "…", "formato": "horizontal", "fps": 30,
     "marca": {"nombre": "JMD Learning", "curso": "…"},
     "portada": {"kicker": "…", "titulo": "… <b>…</b>", "duracion": 3.5, "boceto": "portada"},
     "pasos": [
       {"id": "ia", "etiqueta": "IA", "titulo": "La IA", "texto": "…",
        "subtitulos": ["…"], "duracion": 5, "boceto": "ia"}
     ],
     "cierre": {"titulo": "…", "texto": "…", "url": "jmd-learn.online", "duracion": 3.5, "boceto": "cierre"},
     "audio": {"musica": "assets/audio/musica.mp3", "volumen": 0.2}
   }
   ```

   - `subtitulos`: textos (se reparten parejo en el paso) u objetos
     `{"texto", "desde", "hasta"}` en segundos locales.
   - `audio` es opcional y solo con un archivo **local** que ya exista. No generes audio
     de pago sin permiso.
   - Mínimos: portada y cierre ≥ 2 s, paso ≥ 2,5 s; máximo 8 pasos.

3. **Escribe `assets/js/bocetos.js`**: un `TUTORIAL.boceto("<nombre>", (p, t, c) => …)`
   por cada `boceto` que nombra `tutorial.json`, siguiendo el storyboard. Conserva
   `portada` y `cierre` de la plantilla salvo pedido contrario. Borra el boceto `ejemplo`.

4. **Build** — genera `index.html` (clips con `data-start`/`data-duration` fijos, CSS
   embebido, plan de tiempos inline):

   ```python
   P5Tutorial().execute({"operation": "build", "workspace_path": ws})
   ```

   Si falla, el `error` trae la lista en español: arréglala y repite.

5. **Preflight** (obligatorio antes de cerrar la etapa):

   ```python
   r = P5Tutorial().execute({"operation": "preflight", "workspace_path": ws})
   print(r.data["resumen"])
   ```

   Debe decir `LISTO (0 error(es) …)`. Los avisos se leen y se corrigen si afectan lo que
   se ve (texto chico, desborde). Las «notas informativas» (una sola pista, video mudo)
   no requieren acción.

6. **Mira 3–4 cuadros** antes de pasar a render, sobre todo si es el primer boceto:

   ```bash
   cd projects/<id>/hyperframes && npx hyperframes snapshot --at 2,6,11,16 --no-end
   ```

   Abre la hoja de contacto con la herramienta Read y corrige lo que se vea mal
   (texto que choca, dibujo fuera del panel, escena quieta).

## Artefacto `asset_manifest`

```json
{
  "version": "1.0",
  "assets": [
    {"id": "workspace", "type": "animation", "path": "projects/<id>/hyperframes/index.html",
     "source_tool": "p5_tutorial", "scene_id": "all", "cost_usd": 0, "format": "html"},
    {"id": "guion", "type": "animation", "path": "projects/<id>/hyperframes/tutorial.json",
     "source_tool": "p5_tutorial", "scene_id": "all", "cost_usd": 0, "format": "json"},
    {"id": "bocetos", "type": "animation", "path": "projects/<id>/hyperframes/assets/js/bocetos.js",
     "source_tool": "p5_tutorial", "scene_id": "all", "cost_usd": 0, "format": "js"}
  ],
  "total_cost_usd": 0,
  "metadata": {"preflight": "LISTO", "duracion": 27.0, "formato": "horizontal"}
}
```

Checkpoint `assets` → `completed` (no requiere aprobación; el usuario ya aprobó el storyboard).
