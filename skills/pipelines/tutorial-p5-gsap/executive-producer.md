# Productor ejecutivo — Pipeline `tutorial-p5-gsap`

## Qué hace este pipeline

Produce un **tutorial en video dibujado 100 % con p5.js + GSAP** sobre HyperFrames:
portada, pasos numerados con un lienzo p5 que ilustra cada concepto, subtítulos tipo
*lower third*, barra de progreso de pasos y cierre con el logo de JMD Learning
(arpa + constelación). **No usa clips generados ni APIs de pago**: el costo es 0 y el
render es local (≈ 1 s de render por segundo de video en esta Mac).

Formatos: `horizontal` (1920×1080) y `vertical` (1080×1920). Mismo `tutorial.json`,
mismos bocetos; solo cambia el campo `formato`.

## Etapas (nombres compatibles con el carril de Backlot)

| Etapa (`stage`) | Qué es para el usuario | Skill | Artefacto | ¿Aprueba el usuario? |
|---|---|---|---|---|
| `idea` | Brief | `idea-director` | `brief` | **Sí** |
| `script` | Guion | `script-director` | `script` | **Sí** |
| `scene_plan` | Storyboard | `storyboard-director` | `scene_plan` | **Sí** |
| `assets` | Escenas p5 + GSAP | `sketch-director` (+ `p5-hyperframes`) | `asset_manifest` | No |
| `compose` | Render + verificación | `render-director` | `render_report`, `final_review` | No |
| `publish` | Revisión y entrega | `review-director` | `publish_log` | **Sí** |

El orden es estricto: `lib/checkpoint.py` rechaza una etapa si la anterior no está
`completed` (y aprobada cuando es de aprobación).

## Herramienta principal: `p5_tutorial`

```python
from tools.video.p5_tutorial import P5Tutorial
t = P5Tutorial()
ws = "projects/<id>/hyperframes"
t.execute({"operation": "scaffold",  "workspace_path": ws, "formato": "horizontal"})
t.execute({"operation": "build",     "workspace_path": ws})          # tutorial.json -> index.html
t.execute({"operation": "preflight", "workspace_path": ws})          # chequeo en español
t.execute({"operation": "render",    "workspace_path": ws,
           "output_path": "projects/<id>/renders/<id>.mp4"})        # preflight + render (1 reintento)
t.execute({"operation": "verify",    "workspace_path": ws,
           "output_path": "projects/<id>/renders/<id>.mp4"})        # cuadros + determinismo
```

`render` llama por dentro a `hyperframes_compose` con `operation: "render_existing"`
(conserva el `index.html` construido, corre `hyperframes check` y renderiza con `--strict`).

## Reglas que no se negocian

1. **El preflight manda.** Nunca renderices si `p5_tutorial preflight` devuelve errores. Lee
   el resumen en español al usuario tal cual, arregla y repite.
2. **El timeline de GSAP es el único reloj.** Ver `p5-hyperframes.md`. Nada de
   `Math.random`, `millis()`, `frameCount`, `Date`, `requestAnimationFrame`, `p.loop()`.
3. **Sin internet en el render.** GSAP y p5 van copiados en `assets/lib/`; las fuentes en
   `assets/fonts/`. No agregues `<script src="https://…">`.
4. **Cero costo.** Este pipeline no llama a ningún proveedor de pago. Si el usuario pide voz
   o música generada, avísale del costo y pide permiso antes; por defecto el video es mudo
   o usa un archivo de música local que el usuario ya tenga (`"audio": {"musica": …}`).
5. **Horarios:** si el tutorial anuncia una fecha u hora, respeta la regla del sábado
   (nada entre la puesta del sol del viernes y la del sábado, hora de Lima). Si el pedido
   cae en esa franja, avisa en vez de repetirlo.
6. Textos visibles en español (Perú). Nunca escribas «ya pe».

## Cómo empezar un proyecto

```python
from lib.checkpoint import init_project
init_project("<id>", title="<título>", pipeline_type="tutorial-p5-gsap")
```

Luego sigue las etapas en orden y escribe cada checkpoint con
`lib.checkpoint.write_checkpoint(..., pipeline_type="tutorial-p5-gsap")`
(ver `skills/meta/checkpoint-protocol.md`). Las etapas de aprobación se escriben primero
como `awaiting_human` y, cuando el usuario aprueba, como `completed` con `human_approved=True`.

## Ejemplo completo

`projects/tutorial-p5-demo/` — «¿Qué es un agente?» (27 s, 4 pasos: IA, agente, MCP, skill).
Úsalo como referencia de `tutorial.json` y de bocetos.
