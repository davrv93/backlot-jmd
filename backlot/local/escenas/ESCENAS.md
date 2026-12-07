# Escenas animadas — contract shared by all agents

An **escena** is a common narration turned into a 3D video with no AI. Examples:
- «un auto pasa por la carretera al atardecer»
- «una llama camina por la montaña»
- «un niño corre en el parque»

It is the combination **actor × acción × lugar × momento × cámara**. Every frame is a function of `t`. The goal is ≥10 000 valid combinations of actor × acción × lugar × momento; cameras are not counted.

The ids below are FIXED. Do not invent new ones and do not rename any. Accents never appear in ids.

## Actors (`actor`)

Existing models live in `modelos-3d.js` → `MODELOS`. They return `{ grupo, mover(t) }`; the car also returns `ruedas`. The ones used as actors are:
`auto, avion, barco, cohete, dron, robot, pelota`.

New actors go in `actores-3d.js` → `ACTORES`:

| id | Spanish name | class |
|---|---|---|
| persona | persona / señor / señora / joven | persona |
| nino | niño / niña | persona |
| perro | perro | animal_tierra |
| gato | gato | animal_tierra |
| llama | llama / alpaca | animal_tierra |
| caballo | caballo | animal_tierra |
| vaca | vaca | animal_tierra |
| pajaro | pájaro / ave / paloma | animal_aire |
| condor | cóndor | animal_aire |
| mariposa | mariposa | animal_aire |
| pez | pez | animal_agua |
| delfin | delfín | animal_agua |
| tortuga | tortuga | animal_agua (also walks on land) |
| moto | moto / motocicleta | vehiculo_tierra |
| bicicleta | bicicleta / bici | vehiculo_tierra |
| mototaxi | mototaxi | vehiculo_tierra |
| bus | bus / ómnibus / combi | vehiculo_tierra |
| camion | camión | vehiculo_tierra |
| tren | tren | vehiculo_tierra (rails) |
| helicoptero | helicóptero | vehiculo_aire |
| globo | globo aerostático | vehiculo_aire |
| canoa | canoa / bote | vehiculo_agua |

Classes of the existing actors:
- auto: vehiculo_tierra
- avion, dron: vehiculo_aire
- cohete: vehiculo_espacio
- barco: vehiculo_agua
- robot: persona (walks like one)
- pelota: objeto (bounces and rolls)

## Actions (`accion`), 24

| id | what it does | for classes |
|---|---|---|
| caminar | walks forward | persona, animal_tierra (tortuga too) |
| correr | runs | persona, animal_tierra |
| saltar | jumps in place or forward | persona, animal_tierra, objeto |
| bailar | dances in place | persona |
| saludar | waves in place | persona |
| esperar | stands still, breathing | persona, animal_tierra, vehiculo_tierra |
| dormir | lies down and sleeps | persona, animal_tierra |
| comer | eats (head down, grazing) | animal_tierra, persona |
| nadar | swims | persona, animal_agua, perro |
| volar | flies forward | animal_aire, vehiculo_aire |
| planear | glides in circles | animal_aire (condor, pajaro), vehiculo_aire (globo) |
| aterrizar | comes down and lands | animal_aire, vehiculo_aire, vehiculo_espacio |
| despegar | takes off | vehiculo_aire, vehiculo_espacio, animal_aire |
| flotar | bobs on water or in the air | vehiculo_agua, globo, objeto |
| navegar | sails forward | vehiculo_agua |
| remar | is rowed | canoa |
| manejar | drives (the world goes past) | vehiculo_tierra |
| cruzar | crosses the frame from side to side | any class except vehiculo_espacio |
| llegar | comes in and stops | vehiculo_tierra, persona, animal_tierra, vehiculo_agua, vehiculo_aire |
| irse | leaves the frame | same as llegar |
| estacionar | parks | vehiculo_tierra (not tren) |
| rebotar | bounces | objeto |
| caer | falls gently | objeto |
| girar | turntable | any (fallback) |

## Places (`lugar`), 16

`carretera, calle, parque, plaza, campo, playa, mar, rio, lago, montana, desierto, nieve, selva, cielo, espacio, estadio`

- `mar`, `rio` and `lago` have water (an actor swimming, sailing or floating sits on it).
- `cielo` is aerial only: no ground near.
- `espacio` holds only the rocket, drone, robot and planet.

## Times (`momento`), 8

`dia, amanecer, atardecer, noche, lluvia, niebla, nevando, viento`

`momento` stays exactly as before. Next to it the parser now gives two separate slots:

- `hora`: `dia, amanecer, atardecer, noche`. «oscuro» after a place («un bosque oscuro», «la calle oscura», «ya está oscuro») counts as `noche`; «azul oscuro» and «lentes oscuros» do not.
- `clima`: `despejado, lluvia, tormenta, niebla, nevando, viento`. `tormenta` («tormenta», «relámpagos», «truenos») counts as `lluvia` for `momento` and for the incompatibilities.

`momento` is derived from them with the old priority (`gramatica.momento_de`): snow, rain and fog beat the hour; night, dusk and dawn beat the wind; nothing said is day. Both slots follow `MOMENTO_NO` (no rain in space or the desert, no snow on the beach). When the weather is moved, the same kind of note goes to `ajustes` (««Con viento» no va en el espacio: el clima queda despejado.»). When something else changes `momento` (a version, the editor), `gramatica.alinear_tiempo` adjusts `hora` and `clima` so that `momento_de(hora, clima) == momento` always holds.

## Cameras (`camara`), 6

`lateral, persecucion, frente, cenital, general, orbita`

## Data sent to the template

The scene in `plan.escenas[i]` has `tres: "escena"`, and its `datos.escena` is:

```json
{"actor": "llama", "accion": "caminar", "lugar": "montana", "momento": "atardecer", "camara": "lateral",
 "color": "#c8a27a", "color2": null, "velocidad": 1,
 "hora": "atardecer", "clima": "despejado", "grafo": {"…": "see «Scene graph» below"}}
```

The first eight keys keep their meaning: a template that only reads them draws the same scene as before. `hora`, `clima` and `grafo` are new (`parser.datos_escena`).

### Scene graph (`datos.escena.grafo`)

Built by `escenas/grafo.py` from the same analysis as the tuple. Example: «Un anciano con barba camina por un bosque oscuro, llevando una antorcha, mientras comienza a llover» gives `persona · caminar · selva · lluvia` (as before) plus:

```json
{"hora": "noche", "clima": "lluvia",
 "grafo": {
  "version": 1,
  "lugar": {"id": "selva", "nombre": "el bosque", "estilo": []},
  "actores": [{"id": "actor1", "tipo": "persona", "nombre": "anciano", "genero": "m", "cantidad": 1,
               "rasgos": {"edad": "mayor", "barba": true}, "accion": "caminar", "posicion": "centro", "protagonista": true}],
  "objetos": [{"id": "objeto1", "tipo": "antorcha", "nombre": "antorcha", "dicho": "antorcha", "cantidad": 1,
               "unido_a": "actor1.mano_derecha", "fuente": "reglas"}],
  "relaciones": [],
  "luces": [{"id": "luz1", "tipo": "puntual", "color": "#ff9a3c", "intensidad": 1.6, "alcance": 7, "parpadeo": true,
             "unido_a": "objeto1", "cantidad": 1}],
  "hora": "noche", "clima": "lluvia", "faltan_piezas": []}}
```

Fields:

- `lugar`: `id` (the tuple's place), `nombre` (the person's word, or null) and `estilo`, a list from `futurista, moderno, colonial, antiguo, rural, tropical, frondoso, florido, nevado, arido` said next to the place («una ciudad futurista»).
- `actores[]`: the first one is always the protagonist and matches the tuple's `actor`, `accion`.
  - `id` (`actor1`, `actor2`…), `tipo` (an actor id from this file), `nombre` (the person's word: «anciano», «astronauta»; null if nobody named it), `genero` (`m`/`f`), `cantidad` (1–5 to draw; `cantidad_pedida` when more were asked: «ocho perros» → 5, 8), `rasgos` (below), `accion` (an action id valid for the actor), `posicion` (`centro`, `al_lado`, `detras`, `frente`, `encima`, `arriba`, `izquierda`, `derecha`, `fondo`), `protagonista`.
  - `tupla`: only when the tuple uses a stand-in that today's template can draw. The astronaut is `tipo: persona` with `traje_espacial` and `casco`, and `tupla: robot` (only the robot may stand in `espacio`). New 3D code should draw `tipo`.
  - `implicito: true`: nobody named an actor («una fogata en la playa»); the tuple needs one, the 3D may leave it out.
- `rasgos` (people: `persona`, `nino`; other actors get none, and a person trait said of them goes to `faltan_piezas`):
  `edad` (`nino, joven, adulto, mayor`, always present), `barba`, `bigote` (true), `pelo` (`corto, largo, canoso, calvo, recogido`), `tocado` (`sombrero, gorra, casco, gorro`), `lentes` (true or `"sol"`), `mochila` (true), `ropa` (`formal, casual, deportiva, abrigo, impermeable, traje_espacial, uniforme_generico, delantal`), and colours as `#rrggbb`: `color_ropa`, `color_pelo`, `color_barba`, `color_tocado`, `color_mochila`. Jobs bring defaults (`rasgos.ROLES`: «bombero» → `uniforme_generico` + `casco`, «chef» → `delantal` + `gorro`, «anciano», «abuela», «hombre mayor» → `mayor`); what the sentence says wins.
- `objetos[]`: `id` (`objeto1`…), `tipo` (an id from `escenas/objetos.py`), `nombre`, `dicho` (the person's words, normalised), `cantidad` (1–5, plus `cantidad_pedida`), `color` (optional), `fuente` (`reglas`, `semantica` with `sim` and `z`, or `oficio`: «un guitarrista» brings a guitar), and `unido_a`:
  - `actorN.mano_derecha`, `actorN.mano_izquierda`, `actorN.ambas_manos`, `actorN.espalda`, `actorN.cabeza` (people and the robot), `actorN.boca` (an animal: «lleva un periódico en la boca»), `actorN.carga` (a vehicle).
  - `escena.suelo` (in the place), `escena.fondo` (part of the far landscape: the lighthouse), `objetoN.encima` (on a table).
- `relaciones[]`: `{de, tipo, a}` between `actorN`/`objetoN` ids. Types: `sigue_a` («un perro sigue a un niño»), `mira_a` («mira a un cóndor»), `junto_a` («con su perro», «junto a una fogata», a carried thing set down when the hands are full), `sobre` («sentada en una banca», «duerme sobre una mesa»), `monta` (who rides the protagonist vehicle: «un señor rema en su canoa», «un ciclista … su bicicleta»), `hacia` («lleva un regalo a su abuela»).
- `luces[]`: one per object that gives light and is lit: `tipo` (`puntual`, `foco`, `foco_giratorio`), `color`, `intensidad` (0–3), `alcance` (m), `parpadeo` (fire), `unido_a` (the object), `cantidad`. Fire, torches, lanterns, candles and lamps are always lit; the lighthouse and street lamps only at night, dawn, dusk or in bad weather.
- `hora`, `clima`: the same as the top level.
- `faltan_piezas[]`: what the person asked for and there is no model of. `{texto, tipo: "objeto" | "actor" | "rasgo", mensaje}` (+ `sustituto` for an actor, `actor` for a trait). Examples: «un señor con un violín» → `No tengo un modelo de «violín»: no se dibuja.`; «un dinosaurio camina» → `No tengo un modelo de «dinosaurio»: se muestra una persona.`; «un perro con sombrero» → `No tengo sombrero para el perro.` The parser also returns it at the top level, and `armado.analizar` adds the messages to `avisos`.

If the editor changes the actor, `parser.datos_escena` makes the new actor the protagonist (with no traits, and with hand-held objects moved to `escena.suelo`). A scene with no graph (an old saved plan) gets a one-actor graph from the tuple (`grafo.minimo`).

### Object catalogue (`escenas/objetos.py`)

Since 21-11-2026 the catalogue is the 64 hand-written entries (`objetos.MANUAL`, below) plus ~960 entries generated from the 3D piece library (`tools/video/templates/estudio-local/assets/js/piezas/catalogo.json`), stored in `escenas/datos/objetos_piezas.json` and rebuilt with `python -m backlot.local.escenas.objetos --generar` (a test fails if it is stale). Every entry carries `pieza` (the piece id that draws it, or `None` for the hand entries with no model: telescope, flag, newspaper, camera, radio, lunchbox, gift, towel, fishing rod), and graph objects carry it too. Hand entries win: a generated synonym is dropped when a hand entry, a trait («gorra», «sombrero»), the grammar lexicon (actors, places, actions) or another piece's plural/diminutive already owns it; English synonyms, weapons, brands, pork, sky and weather pieces (sun, moon, clouds…) are left out. A generated one-word synonym needs an article or a presenter («una naranja», not «el pez naranja»). `unir` comes from `se_une_a` and size (`aire`/`pared`/very large → `fondo`), lights from the piece light (`solo_oscuro` for street lamps), and tables and desks get `apoyo: true`: «sobre la mesa hay una olla y un florero» puts both on the table (`objetoN.encima`). Semantic search now needs margin 0.04 over the anchors and z ≥ 4 (anchors that are now pieces are dropped, `objetos.anclas()`); catalogue vectors are cached on disk (`vectores.matriz`, name `objetos`).

63 objects in 21 categories (`luz, clima, playa, viaje, exploracion, senal, campamento, lectura, aula, tecnologia, mesa, contenedor, regalo, juego, musica, herramienta, jardin, pesca, agua, apoyo, mobiliario`). Each entry: `id`, `nombre`, `genero`, `sinonimos` (Peruvian words included: «lampa», «tomatodo», «lamparín», «chullo» is a trait), `descripcion` (one line, used for semantic search), `categoria`, `unir` (`mano, ambas_manos, espalda, cabeza, suelo, mesa, fondo`), `tamano` ([width, height, depth] in metres), `luz` (null or the light), and optionally `debiles`, `rasgo` (the backpack is part of the body), `actor` (the grammar actor with the same name), `excluir_antes`/`excluir_despues`. No weapons, brands, horror or pork (checked against `recetario/validar.PROHIBIDO` in the tests).

Lookup:

1. Rules: names and synonyms on the text as `gramatica.normalizar_chat` leaves it, with plural and diminutive (`morralito`, `velitas`), never over a span the grammar lexicon already took. Weak synonyms («flores», «red», «banco», «fuego», «poste», «ramo», «radio») need something that introduces them («con unas flores», «sentado en un banco», «junto al fuego»). The typo corrector no longer «fixes» catalogue and trait words into lexicon words («paraguas» used to become «piraguas», a canoe).
2. Meaning: only for a noun phrase introduced by «con», «lleva», «sostiene», «carga», «lanza»… that the rules did not explain. It goes through `backlot.local.vectores` (whatever dense model is active; the catalogue vectors are cached per model). Calibration (21-11-2026, `multilingual-e5-small`): every word scores 0.80–0.92 against every description, so no fixed threshold separates «violín» (0.86 to the guitar) from «teléfono» (0.91 to the phone). A match is accepted only if it (a) beats the closest of 85 out-of-catalogue anchor words (`objetos.ANCLAS`: violín, espada, bandeja, reloj…) by `MARGEN_ANCLA` 0.02, (b) stands out from the rest of the catalogue with z ≥ 3.0, and (c) is not a spelling look-alike («bandeja»/«bandera», «trompeta»/«trompo», «carpeta»/«carpa»), unless it is the same name with a diminutive («farolillo», «escobilla»). Result: 0 false positives on 41 new negatives that are not anchors, 0 wrong matches; recall is deliberately low (7 of 17 positives that rules miss, such as «bolso de espalda» → mochila, «cámara digital» → cámara de fotos, «farolillo de papel» → farol). With no model, only rules.
3. Not found: `faltan_piezas`, never a silent stand-in.

- `color` and `color2` are optional and come from `caracteristicas.py`.
- Consecutive scenes with the same tuple share one 3D scene with continuous time (`claveDe` in visuales-3d.js).

### Tomas (several scenes in one video)

A request with several sentences becomes several shots (`guion.tomas`, `guion._escena_tomas`). Example: «Un carro maneja por el desierto al atardecer. Luego llega a la playa. De noche un barco navega por el mar.»
- Sentences split on `. ; ! ?`, line breaks, and «, luego» / «y después». At most 8 shots. A sentence with nothing to show («en formato vertical») is skipped.
- A sentence that does not name the actor, the place or the time takes it from the previous one. If the same actor keeps the same camera, the next shot uses `CAMARA_ALT`.
- Each shot gets the person's own sentence as narration, plus lines from `narraciones.json` (closing lines only on the last shot). The number of lines depends on the length: «de 1 minuto» in the request, or 9 s per shot + 6 s by default.
- One sentence, or several that give the same tuple, keeps the single-scene behaviour. The editor's tuple replaces the first shot only.

### Stories with 3D characters (`recetario/puesta.py`)

Bible stories (`cue-biblia`) and the story ideas (`cue-infantil`, `cue-dormir`, `cue-leyenda`, `cue-fabula`, `cue-mito`) are staged by `recetario/puesta.py`: one `tres: "escena"` scene per story part, plus the cover over the first shot, a verse card (RVR1960 from `frase.json` when the reference matches, otherwise the moral) and the closing over the last shot. `plan.puesta` holds the summary (cast, shots, `pendientes`, `faltan_piezas`) and `plan.calidad` defaults to `alta`. The 40 best-known Bible stories are written by hand in `recetario/puesta_curadas.py`; the rest come from the lexicons in `recetario/puesta_datos.py` plus E5 for the place when the text says none. `ajustes.variacion` (or `?variacion=` on `/api/local/biblia/{sid}/plan`) gives another camera, hour (only when the text does not fix it), wardrobe colours and set dressing.

The graph a story shot sends uses the same schema as above, plus:
- `actores[].ref` (the character of the story: `noe`, `david`, `maria`…), `actores[].gesto` for people (`camina, mira, habla, abraza, carga, senala, ora, levanta_brazos, duerme`; `accion` holds the nearest grammar action until the 3D has the gesture) and `actores[].conducta` for animals (`camina, corre, mira, duerme, come, vuela, nada`). `cria: true` marks a lamb or a chick; `color` an animal colour (white dove, black raven).
- `rasgos.ropa`: `moderna`, `tunica` or `tunica_real`, with `color_ropa`; `edad` uses `nino, joven, adulto, mayor` (a baby is `tipo: "bebe"` with `edad: "nino"`).
- A baby is `posicion: "encima"` with a relation `{de: bebe, tipo: "en_brazos", a: <who carries it>}` or `{de: bebe, tipo: "sobre", a: <pesebre or canastita object>}`. People in a boat are `posicion: "encima"` with `monta` on a `canoa` protagonist.
- An animal the 3D cannot draw yet goes as a still piece (`objetos[]` with `en_lugar_de: <actor id>`) or, when it moves or is the protagonist, with `tupla` set to the closest drawable actor; a baby with no model is left out and listed in `faltan_piezas`.
- `lugar.puesta` is the story place (`campo, montana, desierto, mar, playa, rio, lago, ciudad_antigua, interior_casa`). The tuple still sends a grammar place (`desierto`, `campo`), and `acciones-3d.js` draws `ciudad_antigua` as its own place (dusty street, flat-roof stone and mud-brick houses, city gate, market awnings with jars, palms, a well) and an ancient `interior_casa` as a house courtyard (`patio_antiguo`: clay oven, mats, oil lamps on a stone bench, jars).
- `lugar.epoca` is `antigua` (Bible), `andina` (legends and myths) or `moderna`. Ancient and Andean places drop modern props: no board fences, haystack cones, posts, pier, lighthouse, buoys, beach umbrellas or cacti. `campo` gets dry-stone walls, olive trees, a well, a stone sheepfold and wheat sheaves; `mar`, `lago` and `playa` get wooden boats and fishing nets (a rock ledge replaces the pier); `desierto` gets acacias, an oasis with palms and dark goat-hair tents; Andean places get terraces, ichu and totora boats. Library houses with an arched door (`casa_piedra_antigua`, `casa_nazaret`, `casa_andina`) are drawn as the flat-roof house with a plank door or a curtain. Without `epoca`, the 3D reads `estilo: ["antiguo"]` and `plan.puesta.epoca`.
- Group sizes: an animal entry may have up to 20 (`cantidad`); the first ones are animated and the rest of the flock is instanced. People stay at 5 per entry. Every member of a group gets its own spot; each actor keeps its colour across shots (`rasgos.color_ropa`, the animal `color`).
- A story shot at night (`plan.puesta` present) uses a readable moonlit night with a star field and a cool fill light; warm light comes from windows, doors and oil lamps.

## JS modules (template `tools/video/templates/estudio-local/assets/js/`)

- `nucleo-3d.js`: shared, do not change its API.
  - Exports: `THREE, plan, P, canvas, renderer, vertical, camara, col, mat, asp, matPrincipal, matParte, luces, piso, etiqueta, rng, malla, CIELO, LARGO, envolver, textura, cielo, pasar, arbolito, nube`.
  - New helpers may be added; existing ones must not be broken.
- `modelos-3d.js`: `MODELOS` (33 objects), `COLOR_MODELO`, `METAL_MODELO`.
- `actores-3d.js`: `ACTORES[id](m1, m2, e)`. Each one returns:
  ```js
  { grupo,               // THREE.Group, facing +x, feet/wheels at y = -1.2, centred on x = 0, z = 0
    animar(accion, t),   // moves ITS OWN parts only (legs, wings, wheels, rotor, tail): never grupo.position
    alto, largo,         // approximate size, used to frame the camera
    clase }              // the class from the table
  ```
  For an action it does not know, `animar` does an idle loop. The skeleton is built from primitives: Box, Cylinder, Sphere, Cone, Capsule.
  - Low-poly but likeable. No faces with eyes that could be scary. Proportions are readable from far away.
  - Mouths and expressions are optional.
- `acciones-3d.js`: `armarEscena(e)` returns `{ escena, mover(t) }`. It is in charge of:
  - **Place**: ground, water, road or rails, set dressing that goes past (`pasar`/`envolver`), sky.
  - **Time of day**: lights, sky colour, fog, rain, snow or wind particles, which are deterministic with `rng`.
  - **Action**: `grupo.position` and `grupo.rotation` over time, plus `actor.animar(accion, t)`.
  - **Camera**: it places `camara` every frame.
  - It also keeps `MOVIMIENTOS` (rodar, volar, navegar, despegar) for the render family.
  - Existing actors (`MODELOS`) have no `animar`. Wrap them: the car spins its `ruedas`; the others call `mover(t)` and then reset their position and rotation.

Rules for every JS module:
- No `Date`, `performance.now()`, `Math.random` or `requestAnimationFrame`.
- No downloads.
- Every frame must be reproducible for any `t`, in any order.
- Check syntax with `node --check`.

## Python (`backlot/local/escenas/`)

- `gramatica.py`:
  - Spanish lexicons for every id: synonyms, conjugations and Peruvian variants such as «carro», «combi», «mototaxi», «Panamericana», «chacra».
  - Classes and the compatibility tables.
  - `combinaciones()` returns ≥10 000 tuples.
- `parser.py`: `interpretar(texto)` returns `{actor, accion, lugar, momento, camara, confianza, faltan}` (plus `color`, `color2`, `velocidad`, `fuentes`, `superficie`, `ajustes`, `vecinos`, `modelo`) and, new, `hora`, `clima`, `grafo` and `faltan_piezas`. It uses rules first, then kNN over `datos/frases.jsonl` with the dense model when one is available. A party balloon or ball someone carries («un niño con un globo») no longer competes to be the actor.
- `grafo.py`: the scene graph (actors, traits, objects, relations, lights, hour and weather, missing pieces).
- `rasgos.py`: the trait vocabulary and the job defaults (`ROLES`, `ROL_OBJETO`).
- `objetos.py`: the object catalogue and its lookup (rules, then meaning through `vectores.py`).
- `narracion.py`: with a graph, only the first line is enriched: one said trait, the carried objects and hour plus weather («El anciano con barba camina por el bosque de noche, con una antorcha, bajo la lluvia.»). Without any of that, the narration is the same as before.
- `compilar.py`:
  - Validates the data.
  - Counts combinations and fails below 10 000.
  - Builds the phrase index (`datos/vectores.npy`, `datos/resumen.json`).
  - Measures accuracy on `datos/frases_prueba.jsonl`.
- `datos/frases.jsonl`, written by an agent: ~10 000 labelled phrases, one JSON per line:
  `{"texto": "un carro pasaba rápido por la Panamericana al atardecer", "actor": "auto", "accion": "manejar", "lugar": "carretera", "momento": "atardecer", "camara": null}`
- `datos/frases_prueba.jsonl`: ~600 phrases written by hand, different from the generated ones, used to measure the parser.
- `datos/narraciones.json`, written by an agent: narration for each acción × lugar group, with placeholders.

Content rules, the same as `recetario/SEMILLAS.md`:
- No horror, spirits or pagan gods.
- No pork dishes.
- No brands.
- No «principiantes».
- No days with times.
- No violence.

Write in Peruvian Spanish and use tuteo where it applies.
