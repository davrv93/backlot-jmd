# Director de render — `tutorial-p5-gsap`, etapa `compose`

## Objetivo

Sacar el MP4 **sin que falle a mitad de la secuencia** y demostrar que salió bien.

## Runtime

`render_runtime` es siempre `"hyperframes"` en este pipeline (lo fijó el brief y quedó en el
`decision_log` como `render_runtime_selection`). Compruébalo antes de renderizar: si el
brief dice otra cosa, para y pregunta. **Nunca** cambies a Remotion ni a `video_compose` en
silencio, aunque HyperFrames falle: muestra el error y deja que el usuario decida.

## Pasos (en este orden, sin saltarse ninguno)

1. **Preflight obligatorio.**

   ```python
   pre = P5Tutorial().execute({"operation": "preflight", "workspace_path": ws})
   ```

   - Si `pre.success` es `False`: **no renderices**. Muestra `pre.data["resumen"]` al
     usuario (ya está en español), corrige en la etapa `assets` y repite.
   - El preflight revisa: archivos de la plantilla, `index.html` al día con
     `tutorial.json`, bocetos definidos, nada cargado de internet, prohibiciones de
     determinismo (Math.random, millis, frameCount, Date, bucles propios, fetch) y el
     `hyperframes check` completo (lint, runtime, layout, contraste, tamaño de texto).
     Guarda el informe en `hyperframes/preflight.json`.

2. **Render.**

   ```python
   r = P5Tutorial().execute({"operation": "render", "workspace_path": ws,
                             "output_path": "projects/<id>/renders/<id>.mp4",
                             "quality": "standard"})   # "draft" para iterar, "high" para entregar
   ```

   - Repite el preflight por dentro y llama a `hyperframes_compose` con
     `operation: "render_existing"` (no reescribe el `index.html`, corre `check` y
     `render --strict`).
   - **Reintenta una sola vez** si el fallo parece transitorio (Chrome se cayó, timeout,
     protocolo). Si el fallo es del `check` (determinista), no reintenta: hay que arreglar.
   - `r.data["intentos"]` dice cuántos intentos hubo y por qué falló el primero.
   - Si falla dos veces: no cambies de runtime en silencio (prohibido por gobernanza).
     Muestra el error y los `steps` al usuario.

3. **Verificación.**

   ```python
   v = P5Tutorial().execute({"operation": "verify", "workspace_path": ws,
                             "output_path": "projects/<id>/renders/<id>.mp4"})
   print(v.data["resumen"])
   ```

   Comprueba: resolución y duración del MP4 contra el plan; en cada escena extrae dos
   cuadros (40 % y 80 % de la escena) y mide que el área del boceto **tiene dibujo** y
   **cambia**; y toma `hyperframes snapshot` de dos instantes en un orden y luego en el
   orden inverso: los PNG deben ser **idénticos (SHA-256)**. Todo queda en
   `renders/verificacion/<nombre-del-mp4>/` (PNG + `verificacion.json`).

4. **Míralo tú.** Abre con Read al menos 3 cuadros de `renders/verificacion/` (uno por
   tipo de escena). Busca texto cortado, dibujos fuera del panel, solapes.

## Artefactos

`render_report`:

```json
{"version": "1.0",
 "outputs": [{"path": "projects/<id>/renders/<id>.mp4", "format": "mp4", "codec": "h264",
              "resolution": "1920x1080", "fps": 30, "duration_seconds": 27.0}],
 "render_time_seconds": 25.4, "render_grammar": "explainer-teacher",
 "verification_notes": ["preflight LISTO", "verify LISTO: determinismo OK en 6.25 s y 21.25 s"],
 "metadata": {"runtime": "hyperframes", "intentos": 1, "costo_usd": 0}}
```

`final_review` (`schemas/artifacts/final_review.schema.json`): `status` `pass` si verify
salió LISTO, `recommended_action: "present_to_user"`, y los **cinco** `checks` obligatorios:
`technical_probe` (datos de ffprobe de `verify`), `visual_spotcheck` (`frames_sampled` ≥ 4 y
las rutas de `renders/verificacion/…`), `audio_spotcheck` (video mudo: dilo), 
`promise_preservation` (¿el video cumple el brief?) y `subtitle_check` (subtítulos legibles).

Checkpoint `compose` → `completed`.
