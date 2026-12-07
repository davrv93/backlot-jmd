# Cine: characters that talk to each other, inside Backlot Local

CineForge integrated into Backlot. The person writes, for example:

> «Un video educativo de 45 segundos donde una profesora explica qué es la inteligencia artificial. Un estudiante levanta la mano y pregunta cómo aprende una máquina. La profesora responde con un ejemplo sencillo.»

Backlot builds from that:
- a **narrative bible**;
- a **storyboard** of scenes with characters, actions, emotions, dialogue, camera and lighting;
- **one voice per character**;
- **approximate lip-sync**;
- a **real MP4**, rendered with HyperFrames exactly as today.

No AI is needed. DeepSeek, when the person adds a key, only writes the storyboard JSON, and that JSON is validated.

## Fixed IDs (do not invent others)

Spanish names are the ids the code uses; they are listed here exactly as written.

- **Indoor places (new):** aula, oficina, estudio, auditorio, sala. The outdoor places from `escenas/ESCENAS.md` can also be used.
- **Character actors:** persona and nino from `actores-3d.js`.
  - `apariencia` holds `{piel, pelo, ropa, acento}` in hex.
  - Phase 3 will add realistic Rocketbox avatars under the same ids.
- **Gestures:** hablar, explicar, senalar, levantar_mano, saludar, asentir, pensar, presentar, celebrar, escuchar, entrar_caminando.
- **Posture:** de_pie, sentado.
- **Emotions:** neutral, amable, curioso, entusiasmado, serio, pensativo, feliz.
- **Shots:** general, medio, primer_plano, sobre_hombro, dos_personajes, cenital.
- **Camera moves:** fijo, acercarse_lento, alejarse, paneo_izq, paneo_der, orbita, grua.
- **Lighting:** estudio_suave, aula_dia, oficina, calida, dramatica, producto.
- **Transitions:** corte, fundido, fundido_negro, barrido, zoom.
- **Overlay labels:** titulo, rotulo (lower third), vinetas, cifra.
- **Narrative types:**
  - publicidad_producto, explicacion_educativa, conversacion, tutorial, presentacion_institucional;
  - historia_breve, demostracion_comercial, motivacional, animacion_informativa, estadisticas.
- **Beats:**
  - general: contexto → desarrollo → resolucion → cierre;
  - commercial: atencion → problema → presentacion → beneficio → llamado;
  - educational: pregunta → concepto → ejemplo → aplicacion → recapitulacion.

## Narrative bible (`plan["biblia"]`)

```json
{"objetivo": "…", "publico": "…", "tono": "…", "tema": "…", "tipo": "explicacion_educativa",
 "estructura": ["pregunta", "concepto", "ejemplo", "aplicacion", "recapitulacion"],
 "personajes": [{"id": "profesora", "nombre": "Profesora Rosa", "rol": "profesora", "actor": "persona",
                 "apariencia": {"piel": "#c99a74", "pelo": "#2b1d14", "ropa": "#3d6fa8", "acento": "#f2c14e"},
                 "voz": {"genero": "mujer"}}],
 "relaciones": [{"a": "profesora", "b": "estudiante", "tipo": "enseña a"}],
 "lugar": {"id": "aula", "descripcion": "…"}, "pregunta": "…", "desarrollo": "…", "resolucion": "…",
 "mensaje_final": "…", "continuidad": ["La profesora lleva la misma ropa en todo el video", "…"]}
```

## Scene (`plan["escenas"][i]`, with `tres: "cine"`)

Each scene keeps today's fields (`id`, `tipo`, `textos`, `voz`, `dur` and the rest). The 3D lives in `datos.cine`:

```json
{"lugar": "aula", "luz": "aula_dia", "beat": "pregunta", "proposito": "Plantear la duda inicial",
 "personajes": [{"id": "profesora", "actor": "persona", "genero": "f", "apariencia": {…}, "posicion": [-1.2, 0], "mira": "estudiante",
                 "accion": "explicar", "emocion": "amable", "postura": "de_pie", "habla": true},
                {"id": "estudiante", "actor": "persona", "genero": "m", "apariencia": {…}, "posicion": [1.4, 0.6], "mira": "profesora",
                 "accion": "escuchar", "emocion": "curioso", "postura": "sentado", "habla": false}],
 "camara": {"plano": "dos_personajes", "movimiento": "acercarse_lento", "objetivo": "profesora"}, "overlay": {"lado": null},
 "transicion": "fundido", "dialogo": [{"personaje": "profesora", "texto": "…"}],
 "visemas": {"profesora": [[0.00, "M"], [0.12, "A"], …]}}
```

- `posicion` is `[x, z]` in metres on the floor of the place.
- `genero` («f» or «m») is the one in the bible. The 3D uses it; it only guesses from the id when it is missing.
- `overlay.lado` («izq», «der» or null) is the third of the frame that holds the bullets, opposite the speaker. The camera shifts the group a little to the other side.
- Bullets (`vinetas`) only go in `general`, `dos_personajes` or `cenital` shots. In a closer shot they move to the next wide scene, or they are dropped.
- The title of scene 1 sits in a soft band in the top 15 % of the frame and leaves after about 2.5 s.
- `visemas` is filled in after the voice is aligned. Its values are A, E, I, O, U, M (closed lips), F and reposo.
- The dialogue of each scene is also the subtitle.
- The scene's `voz` is the concatenated text, and each fragment is labelled with its speaker for the TTS.

## Voices per character

- **Gemini TTS** supports **multi-speaker**: up to 2 voices in ONE request. Use it when there are 2 characters, so it is still one request per video.
- **Piper** works offline with 2 voices, male and female.
- **say** is the last resort.
- Do not claim a Peruvian accent unless the voice has one: the UI says «español latinoamericano».

## Approximate lip-sync

- `whisper-cli` gives word timings, from the same alignment the voice already uses to cut by scene.
- Each word is split into visemes by letter: vowels become A/E/I/O/U; m, b and p become M; f and v become F.
- This is approximate, not phonetic, and the UI says so.
- If a character has no face, the mouth opens and closes with the voice volume, and that limitation is stated too.

## Narrative validator (`cine/validar.py`)

It checks 10 things and proposes a concrete fix for each failure:
1. Same identity and appearance for each character.
2. Dialogue consistent with the bible.
3. Objects appear with a reason.
4. Every scene has a purpose that contributes to the goal.
5. Consistent references across scenes.
6. Each dialogue fits its time, at about 2.6 words per second.
7. The ending answers the opening question.
8. No arbitrary changes of place, clothing or voice.
9. Each audio line belongs to its character.
10. The subtitles match the dialogue.

Content rules (`recetario/SEMILLAS.md`):
- no horror;
- no spirits or pagan gods;
- no pork dishes;
- no brands;
- no real people;
- no «principiantes»;
- no days with times;
- no violence.
