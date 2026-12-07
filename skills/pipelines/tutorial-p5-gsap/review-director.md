# Director de revisión — `tutorial-p5-gsap`, etapa `publish`

## Objetivo

Que el usuario vea el video, apruebe o pida cambios, y dejar la entrega registrada.

## Qué haces

1. Entrega al usuario, en un mensaje corto:
   - la ruta del MP4 (`projects/<id>/renders/<id>.mp4`), duración y formato;
   - 3 cuadros de `renders/verificacion/` como vista previa;
   - el resumen de `verify` (dibujo presente, movimiento, determinismo).
2. Pregunta: «¿Lo apruebas o cambiamos algo?».
3. Si pide cambios, **devuélvelo a la etapa correcta** (no parches en el render):

   | Pide… | Vuelve a |
   |---|---|
   | otro texto, otro subtítulo, otra duración | `script` → luego `assets` (editar `tutorial.json`) |
   | otro dibujo o movimiento | `scene_plan` → `assets` (editar `bocetos.js`) |
   | vertical en vez de horizontal | `assets`: cambia `"formato"` en `tutorial.json`, `build`, `render` |
   | otro color o tipografía | `assets`: `assets/css/tutorial.css` del workspace y `build` |

   Luego repite `compose` (preflight → render → verify).
4. Con la aprobación, escribe el `publish_log`. Si es para WhatsApp, recuérdale que la
   versión vertical se lee mejor en estados.

## Artefacto `publish_log`

```json
{"version": "1.0",
 "entries": [{"platform": "local", "status": "exported",
              "export_path": "projects/<id>/renders/<id>.mp4",
              "timestamp": "2026-11-09T21:00:00-05:00",
              "metadata_used": {"title": "¿Qué es un agente?"}}]}
```

Checkpoint `publish`: `awaiting_human` mientras espera; `completed` + `human_approved=True`
con el «sí» del usuario.

Si el video o su publicación anuncia una fecha u hora, revisa la regla del sábado
(nada entre la puesta del sol del viernes y la del sábado, hora de Lima) antes de entregar.
