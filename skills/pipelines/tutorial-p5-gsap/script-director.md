# Director de guion — `tutorial-p5-gsap`, etapa `script`

## Objetivo

Escribir **todo el texto que se verá en pantalla**, con su tiempo. En este pipeline no hay
voz por defecto: el guion son títulos, frases y subtítulos que se leen.

## Qué escribes por escena

| Escena | Campos | Límite |
|---|---|---|
| Portada | `kicker` (mayúsculas), `titulo` | título ≤ 40 caracteres |
| Cada paso | `etiqueta` (para la barra), `titulo`, `texto`, 1–2 `subtitulos` | título ≤ 26, texto ≤ 150, subtítulo ≤ 90, etiqueta ≤ 14 |
| Cierre | `titulo`, `texto`, `url` | título ≤ 40, texto ≤ 120 |

- Usa `<b>…</b>` para la palabra clave: sale en naranja en los títulos y en negrita en el texto.
  Es la única etiqueta HTML permitida.
- El subtítulo **suma** a lo que muestra el dibujo; no repite el texto del paso.
- Un subtítulo necesita ≥ 1,2 s en pantalla: con 5 s por paso caben 1 o 2.
- Español de Perú, frases cortas, sin jerga innecesaria. Nunca «ya pe».

Los límites no son decorativos: `p5_tutorial build` avisa cuando se pasan y
`hyperframes check` falla si el texto se sale de su caja.

## Herramientas

Ninguna. (Si quieres validar ya los largos, puedes llamar
`P5Tutorial.validar_spec(spec)` en un borrador: devuelve los avisos en español.)

## Artefacto `script`

Una sección por escena, con tiempos acumulados:

```json
{
  "version": "1.0",
  "title": "¿Qué es un agente?",
  "total_duration_seconds": 27,
  "sections": [
    {"id": "portada", "label": "Portada", "text": "¿Qué es un agente?", "start_seconds": 0, "end_seconds": 3.5},
    {"id": "ia", "label": "La IA",
     "text": "Un modelo que lee tu mensaje y predice la respuesta, palabra por palabra. | Sola, la IA responde. Todavía no actúa.",
     "start_seconds": 3.5, "end_seconds": 8.5,
     "enhancement_cues": [{"type": "animation", "description": "red neuronal que predice «agente»"}]}
  ],
  "metadata": {"formato": "horizontal"}
}
```

Pon el subtítulo después de `|` en `text`, para que el usuario vea todo junto.

## Puerta de aprobación (obligatoria)

Muestra el guion como tabla (escena · tiempo · título · texto · subtítulo) y pide
aprobación. Checkpoint `script`: `awaiting_human` → `completed` + `human_approved=True`.
