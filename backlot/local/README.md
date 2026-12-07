# Backlot Local

Backlot Local turns a request written in Spanish into a finished MP4 on this machine. It never calls a paid model.

You can open it from **http://127.0.0.1:4799/local**, the link in the Backlot sidebar, or the command line:

```bash
.venv/bin/python -m backlot.local "tutorial de cómo preparar ceviche en 5 pasos, vertical con voz"
.venv/bin/python -m backlot.local --analizar "mímica de animales para niños"
.venv/bin/python -m unittest tests.backlot.test_local
```

## Using the page

The page is built so that an 8-year-old can use it. Each step shows one question:

1. **What video do you want to make?** Ten large tiles with a picture and one or two words: mime, song, story, teach something, questions, my top, 3D object, ad, soap opera and quote.
2. **What is it about?** One field and tappable examples. Tapping an example moves on by itself.
3. **This is how it will look.** A preview, three versions to choose from, colours, and two large toggles for voice and music. Then the big «¡Hacer mi video!» button.
4. **Progress and result.** The stages light up one by one (voice, music, drawings, video). The video then plays inside the same frame, with «Guardar video» and «Hacer otro».

Everything technical sits under «Opciones para grandes»: format, music style, voice engine, timbre, voice sample, brand, script editing with suggestions, and changing the idea. The full catalogue sits under «Ver las 100 ideas». «O escríbelo con tus palabras» keeps the free-text request.

Each tile sends its category and a preferred idea to `POST /api/local/analizar` (`categorias`, `preferida`). The search only looks inside that category. The preferred idea wins unless a rule for another idea is stronger: «canción de cumpleaños» still picks the birthday song.

## How a request becomes a video

| Step | What runs | Model cost |
|---|---|---|
| Pick the idea | `buscador.py` compares the request with 100 catalogue ideas. It uses hashed sparse vectors built from words, bigrams, 3–5 letter n-grams and a concept dictionary, weighted with TF-IDF. Regular-expression rules then boost some ideas. | 0 |
| Read the details | `reglas.py` pulls out the topic, place, characters, items, lyrics, questions, format, duration, price, contact details and a Sabbath warning. | 0 |
| Write the script | `guion.py` builds the scenes from the idea's templates, one builder per family (11 families). Every text can be edited on the page before rendering. | 0 |
| Fill the content | `semantica.py` matches the topic to one of 23 domains in `banco.py` using the domain word lists and the same local vectors. Examples: «ceviche» → cooking, «paracetamol» → pharmacy, «zapatillas» → fashion. It then picks steps, tips, mistakes, benefits, hooks and closings from that domain with MMR, which takes relevance and avoids near-duplicates. | 0 |
| Offer three versions | `guion.versiones()` gives each request three versions. They differ in title style, phrases from the bank, palette, music and decorative visuals. The page shows them as thumbnails under the preview. | 0 |
| Suggest alternatives | `POST /api/local/sugerir` returns up to 6 alternatives for one field of the script, ranked by closeness to the topic. In the script sheet this is the «Sugerencias» button. | 0 |
| Make the music | `musica.py` synthesises pad, bass, arpeggio and drums with NumPy. Karaoke ideas also get a guide melody. | 0 |
| Make the voice | `voz.py` tries Gemini TTS first, then Piper, then macOS `say`. See the next section. | 0 (free Gemini quota) |
| Render | `plantilla.py` writes the HyperFrames workspace with GSAP 3.15.0, p5 1.11.3 and three.js r170. The libraries are copied into the template, so a render works offline. | 0 |

Each project is created as `projects/local-YYYYMMDD-HHMMSS/` with the `estudio-local` pipeline. The Backlot board shows it like any other production: stages, storyboard, activity and the MP4.

## Precooked recipe book («recetario»), in the style of Forja

`backlot/local/recetario/` holds the content written once, offline, by the model, in three parts:

1. **Seeds** (`semillas/<categoria>.json`, plus extra files such as `cuento-biblia.json`): 1731 concrete scenarios across the 12 categories (120–203 each), with complete content (steps, verses, dialogues, questions, 3D objects…). The schema and rules are in `SEMILLAS.md`, and `validar.py` enforces them.
   - A category can have extra files named `<categoria>-<algo>.json`. An idea whose `datos.archivo` names one (for example `cue-biblia` → `cuento-biblia`) gets its seeds from that file.
   - Content rules, on top of `SEMILLAS.md`:
     - no horror at all: the «Terror suave» idea was removed, and no legends about spirits, goblins or idols, and no myths about Andean gods (Inti, Wiracocha, Pachamama, apus); `cue-mito` is now «Cuento de origen», original nature fables;
     - no pork or shellfish dishes, no alcohol;
     - mystery stories end with a natural explanation;
     - Bible stories follow the text, describe death as sleep, and end with the reference.
2. **Compiler** (`python -m backlot.local.recetario.compilar`):
   - Seeds × 12 contexts (for social media, WhatsApp, class, a presentation, a business, family, children, a party, inspiring, calm, Peruvian flavour, plain) give **≥1000 scenarios per category**.
   - Title styles × palettes × music × backgrounds give **≥1000 presentation variants per category**.
   - Like Forja, it fails if any category ends up below 1000.
3. **Embedding index** (`datos/vectores.npy`): it is built from seeds + contexts with the local dense model (`multilingual-e5-small`, see «Dense embeddings»). 20 328 × 384 float16, 15 MB; a full recompile takes 8–16 s.
   - At run time `indice.buscar_detalle()` finds the nearest scenarios within the chosen category in milliseconds.
     - Score = dense similarity + 0.25 × lexical hit. The lexical hit is the share of the request's rare words (IDF-weighted, cut to 5 letters) found in the seed.
     - The lexical side also brings in seeds that the embedding misses, such as a bare proper noun like «Zaqueo».
   - «dense» is the cosine rescaled to the range the thresholds were set in: for E5, `(cos − 0.73) × 4` (`indice.ESCALA`), because E5 puts even unrelated texts at cosine 0.75–0.9.
   - `indice.fuerte()` decides whether a scenario really is what was asked for (E5 values; `FUERTE_DEFECTO` keeps the old paraphrase-multilingual ones):
     - dense ≥ 0.70 with lexical ≥ 0.4;
     - or dense ≥ 0.50 with lexical ≥ 0.8;
     - or dense ≥ 0.50 with lexical ≥ 0.95;
     - with no topic words of its own («una canción»), dense ≥ 0.55.
   - If it is, the versions are «Sugerida» and «Alternativa» from the recipe book, then «Con tus palabras».
   - If the scenario only looks similar (score ≥ `UMBRAL_RECETARIO`, 0.60), the user's own words go first and the scenarios follow as «Idea lista».
     - Example: «5 consejos para cuidar a mi perro» must not become «5 razones para adoptar una mascota».
   - For free text, a clearly better scenario in another category switches the category, but only when the chosen category has no strong match. That is how «sembrar tomates en casa» goes to plants.
   - Step 2 suggests ready-made scenarios as the user types (`GET /api/local/escenarios`).

Each version records its origin (`escenario`, or `idea` + `variante`), so the preview and the render produce exactly what was chosen.

## What Backlot will not make

At the user's request (20-11-2026) there is **no horror and no pork**.
- `reglas.limpiar()` rewrites the user's own request before anything else:
  - pork dishes become chicken or beef («pan con chicharrón» → «pan con pollo», «lechón» → «pollo al horno»);
  - «terror», «fantasma» and «embrujada» become mystery.
  - A notice tells the user what changed.
- `validar.py` rejects seeds containing either.
- Pigs as farm animals are fine; eating them is not.

## Animated scenes (`esc-animada`, «Escena» tile)

A common narration is turned into 3D with no AI. Example: «un carro pasaba por la Panamericana al atardecer».

The scene is the combination **actor × acción × lugar × momento × cámara**, and the grammar allows 15 304 valid combinations of the first four. `backlot/local/escenas/ESCENAS.md` is the contract with the fixed ids.

- **Python** (`backlot/local/escenas/`):
  - `gramatica.py` holds the Peruvian lexicon, the classes and the compatibility tables. It also handles plurals, diminutives and typos.
  - `parser.interpretar()` applies rules first, then kNN over 10 884 phrases with the dense model. It only fills actor and action.
  - `narracion.py` fills in the narration lines from `datos/narraciones.json`, which has 236 groups by action × place.
  - `compilar.py` validates the data and fails below 10 000 combinations. It also builds `datos/vectores.npy` and prints accuracy.
    - On the 680 hand-written phrases, the full tuple was right 90.7 % of the time before tuning on them, and 99.7 % after.
  - The sources live in `escenas/fuentes/`.
- **three.js** (`tools/video/templates/estudio-local/assets/js/`):
  - `nucleo-3d.js` holds the shared helpers.
  - `modelos-3d.js` holds the 33 objects of the turntable.
  - `actores-3d.js` holds 22 low-poly actors with their own animation: persona, niño, perro, gato, llama, caballo, vaca, pájaro, cóndor, mariposa, pez, delfín, tortuga, moto, bicicleta, mototaxi, bus, camión, tren, helicóptero, globo and canoa.
  - `acciones-3d.js` builds the scene with `armarEscena(e)` from four tables:
    - 16 places;
    - 8 times of day, with deterministic rain, snow, wind and fog;
    - 24 actions, with the world moving past when the actor travels;
    - 6 cameras.
  - Every frame is a function of `t`.
- The page shows what it understood as chips (Auto · En marcha · Carretera · Atardecer). If something was adjusted, a notice explains why, for example «un pez camina por la playa» becomes «nada en el mar».

## Cine: characters that talk (`cin-*`, «Cine» tile)

Example: «una profesora explica qué es la IA, un estudiante levanta la mano y pregunta, ella responde con un ejemplo». The contract with the fixed ids is `backlot/local/cine/CINE.md`.

- **Python** (`backlot/local/cine/`), no AI:
  - `gramatica.py`: roles (profesora, «el profe», estudiante, vendedora, cliente, gerente, doctora, mamá, nieta…), indoor places plus the outdoor ones from escenas, gestures, emotions, shots, camera moves, lights and the 10 narrative types, with Peruvian variants («miss», «pata», «causa», «caserita», «bodega», «jato», «chamba»).
  - `narrativa.componer(texto)`: type, characters (role, gender, actor, name), place, topic, the question or need, duration (30 s unless the request says «de 45 segundos») and what the request says happens (quotes and «pregunta cómo…» become lines). It builds the bible and one scene per shot from beat templates (educational, commercial, general). Cameras: two-shot to open, medium or close-up on whoever speaks, over the shoulder on replies. Appearance comes from a seed of the text. What the templates cannot do (fights, more than 4 characters, flying, the inside of a bus…) goes to `avisos` and `limitaciones`, and the closest version is built.
  - `validar.validar(plan)`: the contract's 10 checks, each with a concrete fix. The safe ones are applied (appearance, place, clothing and light from the bible, retiming, cutting a line that does not fit, gaze and camera targets, objects without a reason, voice and subtitles from the dialogue, showing the answer at the end); the rest are proposed. `plan["validacion"]` comes back from `POST /api/local/plan`.
  - `labios.py`: approximate visemes (A, E, I, O, U, M, F, reposo) from letters plus word timings, `{personaje: [[t, visema], …]}` relative to the scene.
- **Scenes**: `tipo: "cine"`, `tres: "cine"`, `datos.cine` as in the contract; `textos` carries the overlays (kicker, titulo, rotulo, vinetas, cifra, url) and `subtitulos` («Nombre: línea»); `voz` is the dialogue in order. `plantilla.py` draws the subtitles and overlays; the 3D (rooms, gestures, faces, cameras) belongs to `visuales-3d.js`.
- **Voices** (`voz.generar_cine`): Gemini sends the whole dialogue in ONE request with `multiSpeakerVoiceConfig` when there are 1–2 speakers, and whisper cuts it by scene and line; with 3 or more, or offline, Piper says each line with its character's voice (a shared voice gets another pace, and a note says so). After the voice, `labios.aplicar` turns the real line and word timings into visemes.
- **Editor**: each scene shows one field per line («Profesora Rosa: …»); `ajustes.escenas[].dialogo` changes them and the validator runs again.
- **DeepSeek** (optional): for `cin-*` one call returns the bible and the scenes in the contract's JSON; it is accepted only after the id check and the 10 checks (one correction request at most).

## «Tu empresa»: ads built from the person's own business data (`empresa.py`)

On any ad («Anuncio» tile, a promo idea, or free text that lands on a promo) the panel shows **Tu empresa**; step 1 also
has «¿Tienes un negocio? Arma un anuncio con tus datos». The form asks for name and what they sell (required) and,
optionally, trade, offer or price, up to 3 benefits, audience, WhatsApp, web, address, logo (PNG, JPG or SVG), two
brand colours (pre-filled from the logo with Pillow), tone (cercano, serio, premium, divertido) and call to action.
The data lives only in the browser (`localStorage`, key `backlot-empresa-v1`; «Borrar mis datos» removes it and the
logo). Logos are stored in `.backlot-local/logos/<id>.(png|svg|json)` (git-ignored) and copied into each project's
`hyperframes/assets/marca/` at render time, with the QR (`qr.png`, whole modules so it stays sharp).

- The plan comes from `empresa.plan(texto, idea, datos, semilla, formato)` (called by `armado.plan_base` when
  `ajustes.empresa` is present). Scenes: `marca` (logo on a contrast-safe plate), the hook, benefits (`beneficio`,
  `lista` or 3D `rasgo`), `oferta`, the audience and `contacto` (logo, CTA, contact rows, QR to `wa.me` or the web).
- Only what the person typed appears. Missing optional fields drop their scene or row: no placeholders. Catalogue
  defaults («Calidad que se nota», «Precio justo»…) are never used, ideas that assert something («¡Abrimos!», a
  testimonial, a countdown) only when chosen, and DeepSeek is hidden in this mode.
- Palette: `empresa.paleta(c1, c2, modo)` with modes claro / oscuro / marca; text ≥ 4.5:1, accents ≥ 3:1.
- «Otra versión» = `version_empresa` + 1. `variacion(emp, semilla, idea)` turns idea, structure (clásica, directa,
  historia, producto en 3D), music, 3D camera (giro, acerca, picado, lateral), backgrounds and palette mode, each with
  its own step, so the same number always gives the same ad.
- 3D: products get the box (`objetos-3d.js`, logo printed on the front, brand band); services get the glossy knot.
  The editorial ad takes the texts, the QR and the brand colours (`colores_marca` → `grado` and `cinta`).
- Defaults: vertical 1080 × 1920 (horizontal and square 1080 × 1080 available) and quality «Alta».

## Script and narration editor

The «Editar guion y narración» link sits under the versions; it is also under Más opciones → Guion → Editar.
- **Per scene:** the on-screen texts, plus the narration, which can always be edited.
  - If you write a narration while the voice is off, the voice turns on.
  - «Quitar escena» works on the scenes in the middle; the cover and the closing scene always stay.
- **Animated scenes:** five selectors choose who, what it does, where, when and the camera, without rewriting the request.
  - The server resolves the choice against the grammar (`armado.escena_pedida`): «pez + carretera» becomes «nada en el mar».
  - The narration is written again for the new scene.
- **Server:** `POST /api/local/plan` returns the plan with the changes applied. The same changes travel in `ajustes` to the preview and the render, with these keys:
  - `escenas[].textos`
  - `escenas[].voz`
  - `escenas[].quitar`
  - `escena`

## DeepSeek, optional (script only)

Remote AI is used only to write the script; everything else works offline.
- **Key:** «Más opciones → Clave de DeepSeek» stores it in `~/.config/backlot-local/deepseek.env` (permissions 600). The `DEEPSEEK_API_KEY` environment variable also works.
  - The page never sees the key again; it only shows its last 4 characters.
  - «Probar» checks it against `/models`, which spends no tokens.
- **Writing:** «Escribir el guion con DeepSeek» (`POST /api/local/deepseek/escribir`, `ia_guion.escribir`) makes ONE call to `deepseek-chat`.
  - The answer is JSON in the same format as a recipe-book seed: title, steps, verses, dialogue, parts, questions… plus an optional narrative `biblia`.
  - `recetario/validar.validar_semilla` checks it. If it fails, one correction is requested with the validator's own errors.
  - The result is saved in `~/.cache/backlot-local/ia/ia-<hash>.json`.
- **Reuse:** that seed works like a scenario (`indice.obtener("ia-…")`). Storyboard, visuals, voice, music and render come out of `guion.planear` with no further calls, so you can edit and render as often as you like.
- The page shows how many tokens were used.

## Voices

- **Gemini TTS (free)**: the key is read from `~/.config/jmd/gemini.env`. The free quota is about 10 requests per day, so the whole script goes out in **one** request. Local `whisper-cli` (large-v3-turbo) then finds where each scene starts and cuts the audio there. If the model reads the style instructions aloud, that part is cut off.
- **Piper (offline)**: voices live in `~/.piper/models`. The installed ones are `es_MX-claude-high` (male), `es_AR-daniela-high` (female) and `es_MX-ald-medium`. In dialogue scenes, character A speaks with the female voice and character B with the male voice.
- **say**: the basic macOS voice, used only when nothing else is available.
- Audio is cached in `~/.cache/backlot-local/voz` by text and voice. Re-rendering does not use quota again.

On «Automática», Backlot tries Gemini, then Piper, then `say`. Dialogue scenes use Piper because it gives two voices. If the Gemini quota runs out, the render continues with Piper and says so in its notes.

## Visuals

- **p5 (23)**: particulas, bokeh, confeti, ondas, barras (on the beat), notas, muneco (mime with 13 poses), telon, reloj, lluvia, estrellas, ciudad, bosque, mar, grafico, flujo, papel, corazones, codigo, mapa, cuadricula, rayos, carita (6 emotions).
- **three.js (8)**: producto, botella, planeta, ciudad3d, cristales, podio, casa, nudo. They are built from primitives, so nothing is downloaded.

- **Motion** (`aspecto.accion`, detected by `caracteristicas.ACCIONES`): instead of the turntable, the object stays near the centre and the world moves past it. Each piece wraps around with a modulo of `t`.
  - `rodar`: a car on a road («por la carretera») or a street («por la calle»).
    - The road shows posts, trees and hills.
    - The street shows sidewalks, buildings with lit windows at night, and street lamps.
    - The wheels turn and, at night, the headlights are on.
  - `volar`: a plane or drone between clouds, with fields far below.
  - `navegar`: a boat on waves, with buoys, islands and a wake.
  - `despegar`: a rocket leaving the launch pad with smoke. The sky darkens to space and the camera catches up with it.
  - `guion.render` lets only things that can move do so: the car drives, the plane and drone fly, the boat sails, the rocket takes off.

Every frame is a pure function of time. One paused GSAP timeline drives p5, three.js and the text through a setter, so a render is deterministic.

## Adding an idea

Add one `I(...)` line to `catalogo.py` with examples, keywords, a family, visuals and texts. Nothing needs training. The test checks that every idea plans, validates and builds.

## Dense embeddings (automatic)

`backlot/local/vectores.py` is the only place that computes embeddings. It runs **multilingual-e5-small** (Xenova's int8 ONNX export, 118 MB, MIT licence) inside Python with `onnxruntime` and `tokenizers`, so nothing has to be running and it works the same on macOS and Windows.

- **Files.** They live outside the repo, in `~/.cache/backlot-local/modelos/multilingual-e5-small/` (model, `tokenizer.json`, `config.json`, the model card with the licence, and `LICENSE`). Sizes and SHA-256 are pinned in `vectores.ARCHIVOS`. To download them ahead of time and precompute the catalogue vectors:

  ```bash
  .venv/bin/python -m backlot.local.vectores --descargar
  ```

  If they are missing, the first use starts the download in the background and everything stays on the lexical path until it finishes; with no network it retries every 10 minutes. `BACKLOT_E5_DESCARGA=0` turns that off.
- **Prefixes.** What the person typed is embedded as `query: …` and catalogue entries as `passage: …` (`lote(textos, "consulta" | "documento")`). Short texts compared with short texts (scene phrases, domain phrases, 3D object words) use `query: ` on both sides.
- **One text per call.** The int8 model quantises activations per tensor, so inside a padded batch a vector depends on its neighbours (cosine 0.994–0.998 against the same text alone). Texts are embedded one by one: the index and the query get exactly the same vector.
- **Speed** (M4 Pro, 4 threads): session load 0.4–0.5 s, 1.5–4 ms per query, 3–5 ms per catalogue text; 64 documents take 0.2–0.3 s. Catalogue vectors are cached in `~/.cache/backlot-local/<nombre>-<firma>.npy` and the key includes the model name, so vectors from different models never mix.
- **Where it helps.**
  - **Idea ranking.** Mixed in at 30 %, rescaled with `buscador.ESCALA_DENSA` (E5: 0.80 → 0, 0.92 → 1).
  - **Topic domain**, when no domain word list recognises the topic. It compares the request with each domain's *centred centroid* (`vectores.centroides`): the mean of all phrases is subtracted before averaging, which removes the part E5 gives to every text. Threshold 0.20 with a 0.02 lead.
  - **3D object** (`modelos3d`, threshold 0.20) and **setting** (`caracteristicas`, 0.20), the same way.
  - **Recipe book** and **scene parser** kNN: see their sections. The parser accepts neighbours from 0.875 (actor: 0.90), and only fills the actor when an unknown word follows a determiner («un zorro»); connectors such as «luego», «después», «entonces» never count, so «Luego llega a la playa» keeps the previous shot's actor.
- **Thresholds** were set with a labelled check set (requests that must match an idea, scenario, domain, object, setting or scene actor, and requests that must not), measured against the old Ollama model on the same cases. E5 is better on the recipe book and the domain, about equal on ideas and 3D objects, and worse at guessing an unknown scene actor from neighbours («un zorro trota» → animal) and unknown settings («en la cordillera»).
- **Ollama**, only to compare: `BACKLOT_EMBED=ollama` (or `BACKLOT_EMBED_OLLAMA=<modelo>`) uses `paraphrase-multilingual` through `ollama serve`, with its own thresholds. The recipe book and scene indexes must then be recompiled with that provider. `BACKLOT_EMBED=ninguno` turns dense embeddings off.
- After changing the model, recompile the indexes: `python -m backlot.local.recetario.compilar` and `python -m backlot.local.escenas.compilar`.
