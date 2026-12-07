# Licencias de los recursos de época bíblica

Carpeta: `tools/video/templates/estudio-local/assets/modelos/epoca-biblica/`. Descargado y optimizado el 22-11-2026.

Sólo hay dos licencias:
- **CC0 1.0** (dominio público): no exige crédito; se deja igual por trazabilidad.
- **CC BY 4.0**: exige el crédito al autor, el enlace a la obra y a la licencia, y decir que se modificó.
  - Para cumplirlo, basta con copiar el bloque **«Créditos para el video»** del final en la descripción o en los créditos.

**Cómo se descargaron**
- Los modelos de Sketchfab no se bajaron de Sketchfab, que pide sesión.
  - Vienen del espejo público **Objaverse** (Allen Institute for AI, en Hugging Face), que guarda el GLB original con la misma licencia del autor.
  - La licencia vigente de cada uno se comprobó el 22-11-2026 en `api.sketchfab.com/v3/models/<uid>`: todos siguen en «CC Attribution» (CC BY 4.0).
- Poly Haven y ambientCG se bajaron directo de su API.

**Modificaciones comunes a todos los modelos** (hechas con glTF-Transform 4.x):
- Texturas recomprimidas a WebP (1024 o 512 px).
- Malla cuantizada con KHR_mesh_quantization; three.js r170 la lee sin decodificador extra.
- Las mallas escaneadas, simplificadas con meshoptimizer.
- Un nodo raíz `epoca_raiz` que pasa el modelo a metros, con la base en y = 0 y centrado en x/z.
- Lo propio de cada modelo va en la tabla.

| Archivo | Obra original | Autor | Licencia | Fuente | Cambios |
|---|---|---|---|---|---|
| `flora/olivo.glb` | Old olive tree | massive-graphisme (@greg-l) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/old-olive-tree-6328df8a0f214143a880a72b86db2ab4) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `flora/palmera_datilera.glb` | Date Palm | evolveduk (@evolveduk) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/date-palm-11acf710e6c149daa8d6fb8cdc5d087f) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `flora/acacia.glb` | Acacia tree | evolveduk (@evolveduk) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `flora/encina_terebinto.glb` | Oak tree | evolveduk (@evolveduk) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/oak-tree-6468dd4d3eb240ef902b9057d9913606) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `flora/arbol_seco.glb` | Old tree | evolveduk (@evolveduk) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/old-tree-3cb4d59eb4844dc4802480e9ee53785e) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `flora/cedro_libano.glb` | Cedar Of Lebanon | Valery.Li (@Valery.Li) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/cedar-of-lebanon-6bf28d5c230a4dbcbc350ab7e4964a89) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `flora/vid_joven.glb` | Day 219: Grapevine plant - 1scanaday | Emm (@edemaistre) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/day-219-grapevine-plant-1scanaday-f59fa3cd369941af8bab9716aac768e2) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 25 % |
| `flora/rama_higuera.glb` | Fig tree | alban (@alban) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/fig-tree-858a939b35ca49db81e5fd824e245e25) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 30 %; escalada ×2,14 (60 cm) |
| `flora/matorral_seco.glb` | wild_rooibos_bush | James Ray Cock, Jenelle van Heerden (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/wild_rooibos_bush) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `rocas/rocas_caliza_monton.glb` | Rocks 3D scan | Graphic solutions (@hermes3) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/rocks-3d-scan-b9220720cec942fd870fd9c8af9c1494) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 8 %; escalada a 4 m de ancho |
| `rocas/roca_caliza_plana.glb` | namaqualand_boulder_05 | Jenelle van Heerden, Dario Barresi (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/namaqualand_boulder_05) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 15 % |
| `rocas/roca_arenisca.glb` | namaqualand_boulder_03 | Jenelle van Heerden, Dario Barresi (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/namaqualand_boulder_03) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 20 % |
| `rocas/piedras_suelo.glb` | sand_rocks_small_01 | Rob Tuytel, Rico Cilliers (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/sand_rocks_small_01) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 3 % (739 k → 22 k triángulos) |
| `construcciones/casa_israelita_s1.glb` | 1st Century Israelite House | jamethy (@jamethy) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/1st-century-israelite-house-72c347217c8a4f38872252dcab6d1784) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; escalada a 7 m de alto |
| `construcciones/tienda_base.glb` | Tent Arab | omarme37 (@omarme37) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/tent-arab-f3bb254a2fbe449e9450fe999a538d0a) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; escalada ×1,2 |
| `construcciones/hogar_piedras.glb` | stone_fire_pit | Sebastian Platen (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/stone_fire_pit) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `utensilios/vasijas_barro.glb` | Assorted Old Pots | Kigha (@Kigha) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/assorted-old-pots-7795c6a5fa144bfcb1c33041c71eab00) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; escalada ×0,01 (centímetros → metros) |
| `utensilios/cantaro.glb` | Terracotta Pot | Draft_Mach (@Draft_Mach) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/terracotta-pot-3495b88f605a46c18d3edbfa802fe2a8) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; escalada a 45 cm |
| `utensilios/lampara_aceite_s1.glb` | Roman Oil Lamp | Opus Poly (@OpusPoly) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/roman-oil-lamp-45636e55ecc842bd8b107ad7b284d428) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; escalada a 10 cm |
| `utensilios/cuenco_madera.glb` | wooden_bowl_01 | Oliver Harries (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/wooden_bowl_01) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificada al 30 % |
| `utensilios/lena.glb` | dry_branches_medium_01 | Rico Cilliers (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/dry_branches_medium_01) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `animales/camello.glb` | camel | omarme37 (@omarme37) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/camel-44ef2ea4b50a49e395e5e3ebbdc99f98) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros |
| `animales/asno.glb` | Donkey 3D | Talha Riaz (@triaz686) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/donkey-3d-7730e7c08e7043b787647ba37519d9b9) | Texturas a WebP 512 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificado al 40 %; escalado a 1,45 m |
| `personajes/soldado_romano_tpose.glb` | Roman Soldier - T pose - free download | Andy Woodhead (@Andywoodhead) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [enlace](https://sketchfab.com/3d-models/roman-soldier-t-pose-free-download-61cd5cae148042c38048bff2bd206af3) | Texturas a WebP 1024 px, KHR_mesh_quantization, base en y = 0 y centrado en x/z, metros; simplificado al 30 %; escalado a 1,85 m |
| `texturas/lana_tejida/` | Carpet016 | Lennart Demes (ambientCG) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://ambientcg.com/view?id=Carpet016) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px; detalle.jpg = luminancia normalizada a media 0,5 para teñir (albedo = tinte × 2 × detalle) |
| `texturas/lino_rustico/` | Fabric045 | Lennart Demes (ambientCG) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://ambientcg.com/view?id=Fabric045) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px; detalle.jpg = luminancia normalizada a media 0,5 para teñir (albedo = tinte × 2 × detalle) |
| `texturas/lino_fino/` | rough_linen | colormass, Rico Cilliers (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/rough_linen) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px; detalle.jpg = luminancia normalizada a media 0,5 para teñir (albedo = tinte × 2 × detalle) |
| `texturas/arpillera_pelo_cabra/` | hessian_380 | colormass, Rico Cilliers (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/hessian_380) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px; detalle.jpg = luminancia normalizada a media 0,5 para teñir (albedo = tinte × 2 × detalle) |
| `texturas/cuero/` | brown_leather | Rob Tuytel (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/brown_leather) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px; detalle.jpg = luminancia normalizada a media 0,5 para teñir (albedo = tinte × 2 × detalle) |
| `texturas/revoque_barro/` | clay_plaster | Amal Kumar (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/clay_plaster) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px |
| `texturas/adobe_ladrillo/` | clay_block_wall | Amal Kumar (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/clay_block_wall) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px |
| `texturas/muro_piedra/` | rustic_stone_wall | Dimitrios Savva (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/rustic_stone_wall) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px |
| `texturas/caliza_roca/` | rock_boulder_dry | Dimitrios Savva, Rico Cilliers (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/rock_boulder_dry) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px |
| `texturas/suelo_pedregoso/` | dry_ground_rocks | Rob Tuytel (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/dry_ground_rocks) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px |
| `texturas/barro_agrietado/` | mud_cracked_dry_03 | Dario Barresi, Dimitrios Savva (Poly Haven) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [enlace](https://polyhaven.com/a/mud_cracked_dry_03) | color.jpg, normal.jpg (OpenGL), rugosidad.jpg a 1024 px |

## Créditos para el video (CC BY 4.0)

```
«Old olive tree» de massive-graphisme, https://sketchfab.com/3d-models/old-olive-tree-6328df8a0f214143a880a72b86db2ab4, CC BY 4.0, modificado.
«Date Palm» de evolveduk, https://sketchfab.com/3d-models/date-palm-11acf710e6c149daa8d6fb8cdc5d087f, CC BY 4.0, modificado.
«Acacia tree» de evolveduk, https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf, CC BY 4.0, modificado.
«Oak tree» de evolveduk, https://sketchfab.com/3d-models/oak-tree-6468dd4d3eb240ef902b9057d9913606, CC BY 4.0, modificado.
«Old tree» de evolveduk, https://sketchfab.com/3d-models/old-tree-3cb4d59eb4844dc4802480e9ee53785e, CC BY 4.0, modificado.
«Cedar Of Lebanon» de Valery.Li, https://sketchfab.com/3d-models/cedar-of-lebanon-6bf28d5c230a4dbcbc350ab7e4964a89, CC BY 4.0, modificado.
«Day 219: Grapevine plant - 1scanaday» de Emm, https://sketchfab.com/3d-models/day-219-grapevine-plant-1scanaday-f59fa3cd369941af8bab9716aac768e2, CC BY 4.0, modificado.
«Fig tree» de alban, https://sketchfab.com/3d-models/fig-tree-858a939b35ca49db81e5fd824e245e25, CC BY 4.0, modificado.
«Rocks 3D scan» de Graphic solutions, https://sketchfab.com/3d-models/rocks-3d-scan-b9220720cec942fd870fd9c8af9c1494, CC BY 4.0, modificado.
«1st Century Israelite House» de jamethy, https://sketchfab.com/3d-models/1st-century-israelite-house-72c347217c8a4f38872252dcab6d1784, CC BY 4.0, modificado.
«Tent Arab» de omarme37, https://sketchfab.com/3d-models/tent-arab-f3bb254a2fbe449e9450fe999a538d0a, CC BY 4.0, modificado.
«Assorted Old Pots» de Kigha, https://sketchfab.com/3d-models/assorted-old-pots-7795c6a5fa144bfcb1c33041c71eab00, CC BY 4.0, modificado.
«Terracotta Pot» de Draft_Mach, https://sketchfab.com/3d-models/terracotta-pot-3495b88f605a46c18d3edbfa802fe2a8, CC BY 4.0, modificado.
«Roman Oil Lamp» de Opus Poly, https://sketchfab.com/3d-models/roman-oil-lamp-45636e55ecc842bd8b107ad7b284d428, CC BY 4.0, modificado.
«camel» de omarme37, https://sketchfab.com/3d-models/camel-44ef2ea4b50a49e395e5e3ebbdc99f98, CC BY 4.0, modificado.
«Donkey 3D» de Talha Riaz, https://sketchfab.com/3d-models/donkey-3d-7730e7c08e7043b787647ba37519d9b9, CC BY 4.0, modificado.
«Roman Soldier - T pose - free download» de Andy Woodhead, https://sketchfab.com/3d-models/roman-soldier-t-pose-free-download-61cd5cae148042c38048bff2bd206af3, CC BY 4.0, modificado.
Texturas y modelos CC0 de Poly Haven (polyhaven.com) y ambientCG (ambientcg.com).
```

## Descartados (probados y fuera de la carpeta)

| Recurso | Licencia | Motivo |
|---|---|---|
| Sheep, Quaternius — https://poly.pizza/m/C39AUXUUes | CC0 | Low poly facetado; desentona con los avatares Rocketbox y no es de cola gruesa. |
| Donkey, Quaternius (con esqueleto y 26 animaciones) — https://poly.pizza/m/qmX6nhnvp7 | CC0 | Mismo problema de estilo; vale como referencia de rig. |
| Goat, Poly by Google — https://poly.pizza/m/d7dImmjtF8E | CC BY 3.0 | Low poly. |
| Shepherd's Staff, Poly by Google — https://poly.pizza/m/4OziPMQV37E | CC BY 3.0 | Amarillo plástico y en bastón de caramelo; mejor por código (ver la guía). |
| Stránská rock 1, 3dhdscan — https://sketchfab.com/3d-models/stranska-rock-1-4118802ad14243d59f34c2be3fa77cd4 | CC BY | Es un trozo de acantilado de 68 m, sin base; no sirve como pieza. |
| Searsia lucida, Poly Haven | CC0 | 377 k triángulos y 20 MB; especie sudafricana. |
| Stone 01, Poly Haven | CC0 | Piedra rojiza angulosa: no es «piedra lisa del arroyo». |
| Sling with clay balls, WirtualneMuzeaMa (Sketchfab, CC0) | CC0 | Es un tirachinas de horquilla, anacrónico para David. |
| Greek Lyre, AnimGraphLab — https://sketchfab.com/3d-models/greek-lyre-528fdcfda48d4286a164a78a9d3ab7da | CC BY | Lira griega simétrica sobre peana; el kinnor era asimétrico. Sólo como referencia. |
| Olive Tree Portugal, CeDRI — https://sketchfab.com/3d-models/olive-tree-portugal-e0b57e421ac546c6b7e4cb563f524640 | CC BY | Alternativa de olivo, 22 MB sin optimizar; no hacía falta un segundo. |

## Útiles pero no descargables sin sesión (o fuera de Objaverse)

- The Siege of Lachish (relieve, referencia visual): https://sketchfab.com/3d-models/the-siege-of-lachish-d48dff905be64f9c82b904f27983e104
- Tunic — medieval — for animation, Andy Woodhead (prenda suelta para estudiar el corte): https://sketchfab.com/3d-models/b3cf100c7fed4468a193e0133002cc03
- Desert Shrubs y Cacti de evolveduk: licencia «Free Standard» (no CC); además el cactus está prohibido.

No hay en Poly Pizza, Quaternius, Kenney, Poly Haven ni ambientCG ningún personaje realista con túnica y esqueleto con licencia libre: el vestuario se hace sobre Rocketbox (ver la guía, entrega 3).
