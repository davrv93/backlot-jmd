# Director de storyboard — `tutorial-p5-gsap`, etapa `scene_plan`

## Objetivo

Decidir **qué dibuja p5 en cada escena y qué se mueve**, antes de escribir código.
El usuario aprueba el storyboard; los bocetos solo lo ejecutan.

## Cómo pensar cada dibujo

El dibujo explica el concepto con una metáfora visual. Pregúntate: «si quito el texto,
¿se entiende la idea?». Ejemplos del demo:

| Concepto | Dibujo | Qué se mueve |
|---|---|---|
| La IA | red neuronal entre las palabras de entrada y las candidatas | señales que cruzan la red; barras de probabilidad que crecen; gana «agente» |
| El agente | bucle Piensa → Actúa → Observa con un robot al centro | un punto da 3 vueltas; cada estación se enciende al pasar; check verde al final |
| MCP | robot → conector MCP → 4 apps | los cables se dibujan, las apps se enchufan, paquetes viajan en ambos sentidos |
| Skill | tarjeta SKILL.md con una lista | los ítems se marcan, la tarjeta vuela al robot, aparece la insignia «+1 habilidad» |

Reglas:
- Ninguna escena se queda quieta: algo cambia con el tiempo de principio a fin
  (el `verify` del render lo comprueba).
- Dos pasos seguidos no usan la misma idea visual.
- Portada y cierre usan los bocetos `portada` (constelación) y `cierre` (logo JMD arpa +
  constelación) de la plantilla, salvo que el usuario pida otra cosa.
- El dibujo vive en el panel blanco (pasos) o a la derecha / abajo (portada y cierre).
  Medidas del lienzo de diseño: 910×660 (el boceto se escala solo al formato).

## Herramientas

Ninguna. Si el usuario quiere ver un boceto antes de aprobar, puedes hacer un `scaffold`
en un workspace temporal y `npx hyperframes snapshot --at <t>`; no es obligatorio.

## Artefacto `scene_plan`

```json
{
  "version": "1.0",
  "scenes": [
    {"id": "ia", "type": "animation", "script_section_id": "ia",
     "start_seconds": 3.5, "end_seconds": 8.5,
     "description": "Red neuronal: «¿Qué es un…» entra por la izquierda; señales naranjas cruzan; barras agente 72 %, robot 18 %, sistema 10 %; gana «agente».",
     "movement": "señales cíclicas + barras que crecen",
     "narrative_role": "introduce_subject",
     "required_assets": [{"type": "p5_sketch", "description": "boceto «ia»", "source": "generate"}]}
  ],
  "metadata": {"formato": "horizontal", "bocetos": {"portada": "portada", "ia": "ia", "cierre": "cierre"}}
}
```

`type` es `animation` para los pasos y `text_card` para portada y cierre. `metadata.bocetos`
mapea cada escena al nombre del boceto que escribirá el `sketch-director`.

## Puerta de aprobación (obligatoria)

Presenta una tabla escena · tiempo · dibujo · movimiento y pide aprobación.
Checkpoint `scene_plan`: `awaiting_human` → `completed` + `human_approved=True`.
