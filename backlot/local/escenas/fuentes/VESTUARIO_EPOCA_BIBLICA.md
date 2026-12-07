# Vestuario y entorno de la época bíblica para Backlot Local

Guía para las escenas bíblicas en 3D de Backlot Local (22-11-2026). Tiene tres partes:

- **Entrega 1:** qué ropa, colores, utensilios y paisaje corresponden a cada época, con fuentes.
- **Entrega 2:** los recursos 3D con licencia libre que ya están descargados.
- **Entrega 3:** la propuesta técnica para vestir a los avatares Rocketbox sin que se vea ropa moderna.

La versión que lee el código es [`vestuario_biblico.json`](vestuario_biblico.json), en esta misma carpeta. Trae:

- épocas, roles, largos y mangas;
- colores en hex y paletas por clase social;
- patrones, utensilios y entorno;
- 33 anacronismos, el catálogo 3D y las fuentes con su URL.

**Cómo leer las marcas**
- Lo que no está resuelto entre especialistas va marcado **[debatido]**.
- Lo que concluyo yo sin una fuente directa va marcado **[inferencia]**.
- Los hex de los tintes son una aproximación visual mía para pantalla, no una medición de laboratorio.

## 0. Reglas de la serie (público adventista)

- **Respeto total al texto bíblico.** Si el relato dice algo de la ropa, manda el relato: la túnica de José, el manto de Elías, el vestido de pelo de camello de Juan.
- **Sin joyas ni aretes**, salvo que el relato los pida. Ejemplos: la corona de un rey, la lámina de oro del sumo sacerdote (Éx 28:36), el pendiente y los brazaletes que el siervo da a Rebeca (Gn 24:22).
- **Nada de terror ni espíritus.** Leones, osos y lobos sólo a distancia y sin escenas de miedo.
- **Nada de cerdo**, ni en la mesa ni en el paisaje.
- **La cara de la mujer siempre visible.** El manto cubre la cabeza y los hombros, no la cara. Las excepciones las pide el relato: Rebeca (Gn 24:65) y Tamar (Gn 38:14).
- **Jesús, sin aureola**, con aspecto de judío galileo del siglo I: piel, ojos y pelo oscuros.

## 1. Las tres épocas

| Clave | Época | Fechas | Libros | Fuente visual que manda |
|---|---|---|---|---|
| `patriarcas` | Bronce Medio | c. 2000–1550 a. C. | Génesis 12–50, Job; por extensión, el Éxodo y el desierto | Beni Hasan (c. 1890 a. C.) |
| `reino` | Hierro II | c. 1000–586 a. C. | Samuel, Reyes, profetas anteriores al exilio; Jueces y Rut como aproximación | Relieves de Laquis (701 a. C.), Obelisco Negro (841 a. C.) |
| `siglo_i` | Judea y Galilea romanas | c. 63 a. C.–70 d. C. | Evangelios, Hechos | Cueva de las Cartas, Masada, Joan Taylor |

**Variante persa** (Ester, Daniel en la corte, Esdras y Nehemías). En la corte se usaba túnica de manga larga, **pantalones**, botas blandas y gorro, como en Dura-Europos. El pueblo judío vestía como en `reino`.

**Egipcios** (José, Moisés en la corte, el faraón). Van con faldellín de **lino blanco**, afeitados y con la cabeza rapada o con peluca negra:
- José se afeita antes de presentarse al faraón (Gn 41:14).
- Lo visten de «lino finísimo» (Gn 41:42).
- No deben parecerse a los hebreos, que llevan lana de colores.

## 2. Las prendas

### 2.1 Qué es cada una

| Prenda | Hebreo / griego | Qué es | Cómo se lleva |
|---|---|---|---|
| Túnica | *kuttonet* / *chitōn* | Prenda interior de lana o lino, con o sin mangas, hasta la rodilla o el tobillo ([BiblicalTraining, *Dress*](https://www.biblicaltraining.org/library/dress)). En el siglo I eran **dos lienzos rectangulares cosidos en los hombros**, con abertura para la cabeza ([Magness, JWA](https://jwa.org/encyclopedia/article/women-at-masada)). | Ceñida con cinturón; para trabajar o correr se recoge el faldón en el cinturón (1 R 18:46; Éx 12:11). |
| Cinturón, faja | *ezor*, *ḥagor*, *avnet* | Correa de cuero o faja de tela. | Atado; **sin hebilla metálica moderna**. |
| Manto | *simlah* | Manto rectangular de lana que también es manta: se devuelve al pobre antes del anochecer (Éx 22:26-27). | Sobre los hombros o envuelto. En los relieves egipcios del Bronce, con un hombro libre. |
| Manto de persona importante | *me'il* | Manto o toga de Samuel, Saúl y Jonatán. Samuel «anciano envuelto en un manto» (1 S 28:14). | Envuelto, largo. |
| Manto del siglo I | *himation* / *tallit* | Rectángulo de lana; **la toga romana era semicircular** y de ciudadanos romanos ([Taylor en BBC](https://www.bbc.com/news/magazine-35120965)). Los hombres lo preferían **sin teñir**. | Sobre el hombro izquierdo, por la espalda, bajo el brazo derecho y de vuelta al hombro izquierdo. Sobre la cabeza al orar. |
| Borlas | *tzitzit* / *kraspedon* | Una borla en cada una de las **cuatro esquinas** del manto, con un hilo azul (Nm 15:38; Dt 22:12; Mt 9:20; 23:5). | Cuelgan 15-25 cm [inferencia de medida]. En la Cueva de las Cartas apareció lana azul con flecos, quizá para tzitzit ([Taylor, ANE Today](https://anetoday.org/what-did-jesus-look-like/)). |
| Velo | *tsa'if* | Velo de Rebeca ante Isaac (Gn 24:65): contexto nupcial, no el uso diario. | Sólo cuando el relato lo pide. |
| Sandalias | *na'al* | Suela de cuero con correas; tipo *soleae* en el siglo I. Se hallaron en Masada ([Museo de Israel](https://www.imj.org.il/en/collections/549807-0)). | Hombres y mujeres. Descalzos el pobre, el pescador en la barca y el sacerdote en el santuario [inferencia: el texto no nombra calzado]. |

### 2.2 Largos y mangas (los usa el código)

Largo = altura del borde de la túnica sobre el suelo dividida por la estatura (`medidas.largos_altura_relativa`):

| Clave | Valor | Dónde cae |
|---|---|---|
| `sobre_rodilla` | 0,31 | por encima de la rodilla |
| `rodilla` | 0,27 | en la rodilla |
| `bajo_rodilla` | 0,22 | justo bajo la rodilla |
| `media_pantorrilla` | 0,16 | a media pantorrilla |
| `tobillo` | 0,05 | en el tobillo |
| `suelo` | 0,015 | casi en el suelo |

Mangas = fracción del brazo, de 0 (hombro) a 1 (muñeca):

| Clave | Valor |
|---|---|
| `sin_mangas` | 0 |
| `corta` | 0,3 |
| `codo` | 0,5 |
| `tres_cuartos` | 0,75 |
| `muneca` | 1 |

Las mangas del siglo I son **rectas, cortadas en T**, no anchas de campana: la manga acampanada se lee como hábito de monje.

Regla general en las tres épocas:
- **Hombre común:** túnica a la rodilla o un poco más abajo.
- **Mujer:** hasta el tobillo.
- **Túnica larga en un hombre:** sólo ancianos, ricos, escribas (*stolai*, Mc 12:38), reyes y sacerdotes ([Taylor, The Conversation](https://theconversation.com/what-did-jesus-wear-90783)).

## 3. Por rol, sexo y edad

La tabla compacta está aquí; el detalle completo (paleta, faja, manto, tocado, calzado, barba, pelo, utensilios, notas, fuentes, confianza) está en `roles` del JSON. El campo `selector` del JSON elige la clave a partir de `edad`, `genero`, `rol` y `ropa` (los rasgos de `escenas/rasgos.py`).

### 3.1 Patriarcas (Bronce Medio, Beni Hasan)

| Rol | Túnica | Manto y tocado | Calzado | Barba y pelo | Notas |
|---|---|---|---|---|---|
| Niño | rodilla, manga corta, lana con dibujo | — | botines rojo oscuro o descalzo | pelo corto oscuro | En Beni Hasan, los pequeños van en alforjas sobre el asno. |
| Niña | media pantorrilla, como la madre | cinta en el pelo, sin velo [inferencia] | botines | pelo largo con cinta | — |
| Joven | rodilla, manga corta | envoltura de lana de un hombro | sandalias | barba incipiente | La túnica de José (*ketonet passim*: «de colores» o «de mangas largas» **[debatido]**) se distingue por manga a la muñeca y largo al tobillo. |
| Adulto | rodilla, o faldellín de colores con rayas, zigzag o puntos; muchas prendas **de un solo hombro**; flecos | envoltura de un hombro; cabeza descubierta o cinta | sandalias atadas | **barba completa sin bigote**; pelo abundante hasta la nuca (peinado de «hongo») | Versión para niños: túnica de manga corta con la envoltura cruzada encima. |
| Mujer adulta | media pantorrilla a tobillo; vestido de lana de un hombro con galones azules y puntos rojos | chal sobre la cabeza y los hombros, con la cara visible | **botines** | pelo largo con cinta | En Beni Hasan **no** llevan la cabeza cubierta; cubrirla es una decisión de la serie, apoyada en Gn 24:65 y en épocas posteriores. |
| Anciano | media pantorrilla, manga al codo | envoltura sobre los dos hombros, con flecos | sandalias | barba larga canosa | Lleva cayado. Abisha, el jefe de Beni Hasan, viste la prenda más rica. |
| Anciana | tobillo | chal sobre la cabeza | botines o sandalias | canas cubiertas | Colores apagados. |
| Pastor | rodilla, ceñida | capa de lana o piel | sandalias | barba sin bigote | Lleva cayado, honda, zurrón y odre; el lirista de Beni Hasan lleva un odre a la espalda. |
| Rey | tobillo, prenda rica con flecos | envoltura de un hombro, cinta | sandalias | barba completa | Melquisedec, Abimelec: **no hay corona documentada**. |
| Sacerdote | como el anciano principal | — | sandalias | barba completa | No hay sacerdocio levítico todavía (Melquisedec, Gn 14:18). |
| Egipcio | faldellín de lino blanco | — | descalzo o sandalias | **afeitado**, rapado o con peluca | Gn 41:14 y 41:42. |

Fuentes: [Kamrin 2009](https://doi.org/10.2458/azu_jaei_v01i3_kamrin), [Byers, ABR](https://biblearchaeology.org/research-articles/the-beni-hasan-asiatics-and-the-biblical-patriarchs/), [Met 33.8.17](https://www.metmuseum.org/art/collection/search/544548).

### 3.2 Reino de Israel (Hierro II, Laquis y el Obelisco Negro)

| Rol | Túnica | Manto y tocado | Calzado | Barba y pelo | Notas |
|---|---|---|---|---|---|
| Niño | rodilla, manga corta | — | descalzo o sandalias | pelo corto rizado | Samuel niño: efod de lino y un manto pequeño que le hacía su madre (1 S 2:18-19). |
| Niña | tobillo, manga al codo | sin velo [inferencia] | descalza o sandalias | trenzas | — |
| Joven (David) | rodilla | *simlah* | sandalias | barba incipiente | *Admoni* (1 S 16:12) es «rojizo» o «de buen color», no rubio europeo. |
| Adulto | bajo la rodilla, ceñida; a la rodilla para trabajar | *simlah*. **Laquis:** cabeza descubierta o paño enrollado con un extremo colgante. **Obelisco (reino del Norte):** gorro blando que cae hacia atrás | sandalias; los deportados de Laquis van descalzos | **pelo corto rizado, barba corta** | El Obelisco muestra túnica larga con flecos y manto con borlas. |
| Mujer adulta | tobillo, manga a la muñeca | **manto largo que cubre la cabeza y cae por la espalda hasta la pantorrilla o el suelo**; cara visible | sandalias | pelo cubierto | Laquis. |
| Anciano | tobillo | *me'il* envuelto; cabeza descubierta o cubierta con el manto | sandalias | barba larga canosa | Lleva bastón. Profetas: manto de pelo pardo o negro (Elías, 2 R 1:8; Zac 13:4). |
| Anciana | tobillo | manto sobre la cabeza | sandalias | canas cubiertas | — |
| Pastor | rodilla, ceñida | *simlah* gruesa o piel | sandalias | barba corta | Cayado, vara corta, honda, zurrón con cinco piedras lisas (1 S 17:40); el kinnor (1 S 16:23). |
| Rey | tobillo, manga a la muñeca | *me'il* real de **púrpura o escarlata**, corona sencilla | sandalias | barba completa | El brazalete de Saúl (2 S 1:10), sólo si el relato lo pide. |
| Reina | tobillo | manto real sobre la cabeza, diadema sencilla | sandalias | pelo cubierto | Sin aretes ni collares. |
| Sacerdote | **lino blanco** hasta el tobillo, faja bordada, gorro de lino (Éx 28:40), calzones de lino (Éx 28:42) | — | descalzo | barba completa | Sumo sacerdote: efod, pectoral de 12 piedras, manto azul con granadas y campanillas, turbante con lámina de oro (Éx 28). |

Fuentes:
- [Tyndale House, *The Lachish Reliefs*](https://tyndalehouse.com/2022/09/01/the-lachish-reliefs/)
- [Commons: Lachish Reliefs](https://commons.wikimedia.org/wiki/Category:Lachish_Reliefs)
- [Commons: portadores israelitas del Obelisco](https://commons.wikimedia.org/wiki/File:Black_Obelisk-_Israelite_tribute_bearers.jpg)
- [Posen Library](https://www.posenlibrary.com/guide/ancient-israelite-dress-and-adornment), que advierte que la ropa cambia de un panel a otro.

### 3.3 Siglo I (Judea y Galilea)

| Rol | Túnica | Manto y tocado | Calzado | Barba y pelo | Notas |
|---|---|---|---|---|---|
| Niño | rodilla, manga al codo, clavi | — | descalzo o sandalias | pelo corto | Cueva de las Cartas: túnica de muchacho de 0,90 × 0,65 m y una infantil de 0,38 × 0,45 m. |
| Niña | tobillo, clavi | sin manto o con pañuelo [inferencia] | descalza o sandalias | trenzas | — |
| Joven | rodilla, clavi | *himation* con borlas | sandalias | barba incipiente | — |
| Adulto | **bajo la rodilla, dos lienzos en T, manga al codo, clavi delante y detrás** | **manto de lana sin teñir (crudo) con cuatro borlas y un hilo azul**; cabeza descubierta y manto sobre la cabeza al orar o al sol | sandalias | **pelo y barba más bien cortos**, oscuros | [Taylor](https://anetoday.org/what-did-jesus-look-like/). |
| Mujer adulta | **tobillo, más ancha, manga a la muñeca**, clavi | manto teñido (añil, rubia, amarillo) sobre la cabeza y los hombros; redecilla o pañuelo debajo | sandalias | pelo recogido y cubierto | En la Cueva de las Cartas aparecieron redecillas para el pelo. |
| Anciano | media pantorrilla | manto con borlas sobre los dos hombros | sandalias | barba larga canosa | Simeón, Nicodemo. |
| Anciana | tobillo | manto sobre la cabeza | sandalias | canas cubiertas | Ana la profetisa, Isabel. |
| Pastor | rodilla, sin clavi | manto grueso de lana o piel, con borlas | sandalias | barba corta | Lc 2:8: de noche, junto a la fogata. |
| Pescador | **sobre la rodilla, remangada y ceñida**; el manto queda en la orilla | — | descalzo en la barca | barba corta | Jn 21:7, «estaba desnudo», quiere decir sin el manto. Por decoro, mostrar **siempre** la túnica corta. La barca de Ginosar mide unos 8,2 m. |
| Sacerdote | lino blanco y turbante de lino en el templo | fuera del templo, ropa de adulto rico | descalzo en el templo | barba completa | Zacarías (Lc 1:9). |
| Rey (Herodes) | tobillo | manto púrpura prendido en un hombro; **diadema de tela**, no corona medieval | sandalias ricas | barba corta o afeitado | Hch 12:21. |
| Reina | tobillo | manto real sobre la cabeza | sandalias ricas | pelo recogido | Herodías, Berenice. Sin joyas. |

**Soldado romano en Judea** (`roles.siglo_i.soldado_romano`):
- **Quiénes eran.** Antes del 66 d. C., Judea no tenía legión. Su guarnición eran **un ala y cinco cohortes de auxiliares**, reclutados en Sebaste y Cesarea ([BiblicalTraining](http://www.biblicaltraining.org/library/roman-army); [BYU Studies](https://byustudies.byu.edu/article/the-roman-army-in-the-first-century)).
- **Equipo del auxiliar:**
  - cota de malla (*lorica hamata*);
  - **escudo oval plano**;
  - casco con guardanucas y carrilleras;
  - *cingulum* con faldón de tiras;
  - *gladius* y lanza;
  - *caligae*;
  - pañuelo al cuello.
- **Túnica:** corta, roja o blanquecina **[debatido]**.
- **Afeitado:** los romanos iban afeitados hasta Adriano ([VRoma](https://vroma.org/vromans/bmcmanus/clothing.html)).
- **El modelo descargado** es un legionario con *segmentata* y *scutum* rectangular. Sirve como icono reconocible; para rigor, el escudo oval y la cota de malla.

## 4. Utensilios

- **Cayado** (`utensilios.cayado`):
  - Vara de madera de 1,6 a 1,9 m, recta o con la punta **apenas** curvada.
  - Nunca el bastón de caramelo amarillo de los modelos low poly.
  - Sal 23:4 nombra **dos** piezas: la vara (*shevet*, porra corta para defender el rebaño, 1 S 17:35) y el cayado (*mish'enet*). La forma exacta es [inferencia].
- **Honda** (`utensilios.honda`):
  - Dos cuerdas trenzadas de 50 a 60 cm cada una y una bolsa de cuero o de tejido.
  - Una de las cuerdas lleva un lazo para el dedo.
  - **Sin horquilla ni goma**: el tirachinas es moderno ([Wikipedia, *Sling*](https://en.wikipedia.org/wiki/Sling_(weapon))).
  - David elige piedras lisas del arroyo. Las piedras de honda de Laquis eran de sílex, del tamaño de una pelota de tenis ([Tyndale](https://tyndalehouse.com/2022/09/01/the-lachish-reliefs/)).
- **Zurrón** (*yalqut*): bolsa de cuero de unos 30 × 25 cm, con correa en bandolera.
- **Odre:** piel de cabra entera cosida; en Beni Hasan se lleva a la espalda.
- **Cántaro** (*kad*):
  - Jarra de barro sin vidriar, de 40 a 50 cm, de cuello estrecho, con dos asas pequeñas o sin asas.
  - Se lleva **al hombro** (Gn 24:15, 45) o sobre la cabeza.
  - Las mujeres sacan agua al atardecer (Gn 24:11).
  - Las tinajas de almacén del Hierro II medían 50-60 cm; algunas tenían cuatro asas (*lmlk*).
- **Kinnor, la lira de David** (`utensilios.kinnor`):
  - **Forma.** Lira de caja pequeña y portátil. Dos brazos **de distinta longitud**, o paralelos con el yugo inclinado: la silueta es **asimétrica**. Se sostiene inclinada hacia fuera.
  - **Imágenes.** Marfil de Megiddo, c. 1180 a. C., con 9 cuerdas ([Commons](https://commons.wikimedia.org/wiki/File:Kinnor_played_before_a_king.jpg)). El lirista de Beni Hasan.
  - **Cuerdas [debatido]:**
    - Josefo (*Ant.* 7.306): la *kinyra* tiene **10 cuerdas y se toca con plectro**, y la *nabla* 12 notas con los dedos ([Harvard CHS](https://chs.harvard.edu/chapter/3-the-knr)).
    - 1 S 16:23 dice que David tocaba «con su mano».
    - La tradición rabínica le da 7 cuerdas.
    - Britannica habla de 3 a 12.
  - **Para el modelo:** 9 cuerdas, caja de unos 25 × 18 × 6 cm, brazos de 45 y 55 cm, de madera ([Wikipedia, *Kinnor*](https://en.wikipedia.org/wiki/Kinnor)). Nada de lira griega simétrica de caparazón de tortuga, ni arpa de pie, ni adornos dorados.

## 5. Telas, tintes y patrones

### 5.1 Fibras y colores

| Clave JSON | Hex | Fibra o tinte | Coste (1-5) | Uso |
|---|---|---|---|---|
| `lana_cruda` | `#e6dcc6` | lana sin teñir | 1 | lo más común; mantos de hombre en el siglo I |
| `lana_cruda_sucia` | `#cdbf9f` | lana con uso | 1 | pastores, trabajadores |
| `lana_parda` | `#8a6e52` | oveja parda | 1 | mantos de trabajo |
| `pelo_camello` | `#a8875f` | pelo de camello | 1 | Juan el Bautista (Mt 3:4) |
| `pelo_cabra_negro` | `#231e1b` | pelo de cabra | 1 | tiendas, saco, mantos gruesos |
| `gris_mezcla` | `#6e655c` | oveja y cabra | 1 | ropa de pobre |
| `lino_natural` | `#cfc3a6` | lino sin blanquear | 2 | túnica interior, verano |
| `lino_blanco` | `#eee9dc` | lino blanqueado | 3 | sacerdotes (Éx 28:39) |
| `rubia_rojo` | `#a5452f` | rubia (*Rubia tinctorum*) | 2 | bandas, clavi, fajas |
| `rubia_rosado` | `#c98a74` | rubia diluida | 2 | mantos de mujer, niñas |
| `quermes_carmesi` | `#a3202c` | quermes (*tola'at shani*) | 4 | escarlata del tabernáculo, ricos (2 S 1:24) |
| `anil_oscuro` | `#35496b` | índigo o glasto | 3 | bandas, mantos de mujer |
| `anil_claro` | `#8fa4b8` | índigo poco cargado | 2 | rayas, bordes |
| `azafran_amarillo` | `#d6a83e` | azafrán, alazor | 3 | bandas, vestidos de mujer |
| `verde_mezcla` | `#5f6b3f` | índigo + amarillo | 3 | bandas finas, raro |
| `pardo_nogal` | `#5c4330` | taninos (nogal, granada) | 2 | ropa de trabajo, ancianos |
| `purpura_real` | `#5b2a4e` | múrex (*argaman*) | 5 | **sólo realeza** (Jue 8:26) |
| `tekhelet` | `#3e4f87` | múrex azul | 5 | manto del sumo sacerdote, hilo de las borlas |
| `cuero` / `cuero_suela` | `#6e4a2e` / `#3c2a1c` | cuero | 2 | sandalias, cinturón, zurrón |
| `oro_corona` | `#c9a04a` | metal | 5 | sólo corona y lámina sacerdotal |

**Lo que dicen las fuentes de los tintes**
- **Timna, siglos XII-X a. C.:**
  - Textiles con bandas rojas de rubia y azules de índigo.
  - **Lana teñida con múrex** (púrpura real) de fines del siglo XI a inicios del X a. C. ([PLOS ONE 2021](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0245897); [TAU](https://english.tau.ac.il/news/royal-purple)).
- **Siglo I:**
  - La mayoría de los «púrpuras» de la Cueva de las Cartas, Masada y Murabba'at **son imitaciones**: rubia o quermes sobre índigo ([ANE Today](https://anetoday.org/fake-clothing-dyes-roman/)).
  - El púrpura verdadero era caro; el código **no debe ponerlo a la gente común**.

**Paletas por clase social** (`paletas` del JSON):

| Paleta | Para quién |
|---|---|
| `pobre` | pastores, pescadores, sirvientes |
| `comun` | campesinos, artesanos |
| `mujer` | más teñida que la del hombre |
| `rico` | escribas, ricos |
| `real` | reyes y reinas |
| `sacerdote` | sacerdotes |
| `beni_hasan` | época de los patriarcas |

### 5.2 Patrones

- **Beni Hasan** (patriarcas):
  - Franjas horizontales y verticales de 2 a 6 cm en rojo, azul y blanco.
  - Zigzag, chevrón, meandro y puntos.
  - Flecos en el borde.
  - Muchas prendas de un solo hombro.
- **Rayas de Timna** (reino): bandas rojas y azules sobre lana o lino natural.
- **Clavi** (siglo I):
  - Dos franjas verticales de 2 a 8 cm, del hombro al borde, delante y detrás, a cada lado del cuello.
  - Rojo de rubia, añil o pardo sobre túnica cruda ([Magness](https://jwa.org/encyclopedia/article/women-at-masada); [Taylor](https://anetoday.org/what-did-jesus-look-like/)).
- **Motivos en gamma (Γ)** y bandas con muesca cerca de las esquinas del manto (siglo I). Yadin asignaba la muesca a los hombres y la gamma a las mujeres; Magness dice que los dos sexos usaban ambos **[debatido]**.
- **Tzitzit:** una borla de lana cruda con un hilo azul en cada esquina del manto de los hombres (siglo I).

## 6. Pelo, barba y piel

- **Piel:** aceitunada a morena (`#b98863`, `#a8774f`, `#c89a73`, `#8e6243`).
- **Pelo:** casi negro (`#1c1612`, `#2a1f17`, `#3a2a1e`). Nada de rubios de ojos claros.
- **Barba por época:**

| Quién | Barba |
|---|---|
| Patriarcas (Beni Hasan) | completa **sin bigote** |
| Reino (Laquis) | corta y completa |
| Siglo I | corta |
| Ancianos | larga y canosa |
| Romanos y egipcios | afeitados |

- La Biblia prohíbe recortar las puntas de la barba (Lv 19:27), y afeitarla era humillación (2 S 10:4-5).

## 7. Entorno

### 7.1 Flora

**Permitida** (`entorno.flora_permitida`, con nombre científico y dónde crece):

| Planta | Dónde o en qué relato |
|---|---|
| olivo | colinas, Monte de los Olivos |
| higuera | junto a casas y viñas |
| palmera datilera | **sólo** oasis, Jericó, valle del Jordán |
| vid | viñas en terrazas |
| granado | huertos |
| acacia | desiertos |
| tamarisco | Beerseba, Gn 21:33 |
| terebinto | valle de Ela |
| encina o roble | Mamré |
| cedro del Líbano | sólo en el Líbano; en Israel, como madera |
| sicómoro | Jericó |
| algarrobo | colinas |
| almendro | colinas |
| retama | Elías |
| trigo y cebada | campos de Belén |
| lino | secado en el techo |
| anémonas | campos en primavera |
| mostaza | huertos |
| hisopo | muros y rocas |

Fuentes: [ISBE, *Botany*](https://www.internationalstandardbible.com/B/botany.html), [Plants of the Bible, Kinneret College](https://vilnay.kinneret.ac.il/wp-content/uploads/2022/03/Plants-of-the-Bible-.pdf).

**Prohibida** (`entorno.flora_prohibida`; cada entrada trae un regex `patron` para el validador):
- **Americanas:**
  - cactus y nopal (*Opuntia*), agave;
  - maíz, papa, tomate, ají, girasol, cacao, tabaco;
  - molle (*Schinus*, hoy común en Israel);
  - jacarandá, buganvilla;
  - palmera de abanico (*Washingtonia*).
- **Australiana:** eucalipto, plantado desde fines del siglo XIX.
- **Cítricos:** la **naranja dulce** llega en el siglo XV; la cidra, desde el periodo persa ([TAU, *citrus route*](https://cris.tau.ac.il/en/publications/the-citrus-route-revealed-from-southeast-asia-into-the-mediterran/)).
- **Paisaje moderno:** el césped verde cortado.
- Fuentes: [*Opuntia ficus-indica*](https://en.wikipedia.org/wiki/Opuntia_ficus-indica) se domesticó en México; [ISBE, *Botany*](https://www.internationalstandardbible.com/B/botany.html).

### 7.2 Casas

**Época del reino: casa de cuatro espacios** ([Wikipedia](https://en.wikipedia.org/wiki/Four-room_house); [BAS](https://library.biblicalarchaeology.org/sidebar/how-to-identify-an-ancient-israelite-house/))
- **Planta:** rectangular, de unos 10-12 × 8-10 m, con una sola entrada. Al fondo, una sala ancha; delante, tres franjas separadas por pilares.
- **Animales:** en una sala lateral con pesebres.
- **Muros:** cimientos de piedra de campo y muros de adobe revocados con barro o cal.
- **Techo:** plano, de vigas, ramas o cañas y barro apisonado con rodillo de piedra.
- **Parapeto:** obligatorio (Dt 22:8).
- **Subida al techo:** escalera exterior de piedra o escalera de mano.
- **Usos del techo:** secar lino (Jos 2:6), dormir, orar (Hch 10:9).

**Siglo I:** casas de patio. Son de **basalto gris oscuro en Cafarnaúm y Galilea** y de **caliza clara en Judea**. Mc 2:4 dice que «descubrieron el techo»; Lc 5:19 habla de «tejas» **[debatido]**.

**Puertas**
- Rectangulares, con dintel de madera o de piedra.
- La hoja es de madera y gira sobre un quicio de piedra; el umbral es de piedra ([ABR](https://biblearchaeology.org/research-articles/coming-and-going-doors-and-doorways-in-the-biblical-world)).
- Los arcos verdaderos aparecen en **puertas de ciudad** (Tel Dan, Ascalón), no en casas.
- **No** uses puerta de arco con tablones medievales.

**Ventanas:** pocas, altas y pequeñas, con celosía (Jue 5:28). Sin vidrio.

**Colores de muro:** `#c9b89a`, `#b9a585`, `#d9cdb4`; basalto `#8d8173`.

### 7.3 Tiendas

- **Material:** pelo de cabra **negro** («las tiendas de Cedar», Cnt 1:5).
- **Forma:** **larga, baja y rectangular**, de 8-15 × 3-4 m y de 1,8 a 2,2 m de alto en el centro.
- **Estructura:**
  - una fila de 3 a 9 postes;
  - cuerdas tensas con estacas (Is 54:2; Jue 4:21);
  - paños de 60-70 cm cosidos a lo largo;
  - una cortina que separa el lado de los hombres del de las mujeres (Sara escucha desde la entrada, Gn 18:10).
- **Nunca cónica.**
- Fuente: [ISBE, *Tent*](https://www.internationalstandardbible.com/T/tent.html). La tienda beduina moderna es **analogía etnográfica [debatido]**.
- **Colores** (`entorno.tienda.colores`):
  - tela `#231e1b`;
  - rayas ocasionales `#5a5048`;
  - cuerdas `#b9a27c`;
  - postes `#6b5038`.

### 7.4 Animales

- **Oveja de cola gruesa** (tipo Awassi) ([FAO](https://www.fao.org/4/aj003e/aj003e04.htm); [Awassi](https://en.wikipedia.org/wiki/Awassi)). La cola gorda es la *alyah* de Éx 29:22 y Lv 3:9.
  - **Cuerpo:** blanco crudo (`#e3d8c3`).
  - **Cabeza y patas:** pardas o negras (`#4a3426`).
  - **Orejas:** largas y caídas, con nariz romana.
  - **Cola:** **grasa, ancha, colgando hasta el corvejón**.
  - **Cuernos:** las hembras sin cuernos; el carnero, en espiral.
- **Cabra negra de pelo largo:** orejas caídas, cuernos curvados hacia atrás, barba (Cnt 4:1).
- **Asno:**
  - Gris pardo `#7d7468`; hocico, ojeras y vientre claros `#d8d0c2`; raya dorsal y cruz oscuras.
  - Montura: manta de lana doblada, **sin estribos**.
  - Es el animal de la gente común (Zac 9:9).
- **Camello** (dromedario) **[debatido]**:
  - Los camellos domésticos aparecen en número en el Levante sur en el último tercio del siglo X a. C. ([Sapir-Hen y Ben-Yosef 2013](https://www.tandfonline.com/doi/abs/10.1179/033443513X13753505864089)).
  - Respuesta: uso temprano en pequeño número ([Denver Journal](https://denverjournal.denverseminary.edu/the-denver-journal-article/camels-in-the-biblical-world)).
  - **En Génesis: pocos camellos, como riqueza de caravana (Gn 24), y muchos asnos.**
- **Otros:**
  - bueyes para arar y para carros (Laquis);
  - caballos sólo con reyes, carros y romanos (Dt 17:16);
  - perros de rebaño, palomas, íbices de En-Gedi.
- **Prohibidos:** cerdos; razas modernas (merino blanco de cara blanca, vaca holstein).

### 7.5 Agua

- **Pozo:**
  - Boca baja de piedra con una **piedra grande de tapa** (Gn 29:2-3) y abrevadero de piedra (Gn 24:20).
  - **Sin techo de madera ni manivela**: ese es el pozo europeo de los modelos low poly.
- **Cisterna:** excavada en la roca y enlucida.

## 8. Fuentes visuales verificables

1. **Beni Hasan, tumba BH3 de Khnumhotep II: los aamu (asiáticos).**
   - **Fecha:** año 6 de Senusret II, c. 1890 a. C.
   - **Lo que muestra:**
     - Abisha, «gobernante de tierra extranjera». Hay 15 figuras pintadas; el texto dice 37 personas.
     - Hombres con túnica a la rodilla o faldellín de lana de colores (rojo, blanco, azul) con rayas, zigzag y puntos, muchos de un solo hombro y con flecos.
     - Barba sin bigote, sandalias.
     - Mujeres con vestidos de dibujos hasta media espinilla, pelo con cinta y **botines**.
     - Dos asnos: uno con dos niños en un portabebés rojo.
     - Un hombre que toca una **lira asimétrica** con un odre a la espalda.
     - Armas: arco compuesto, hacha de pico de pato, lanzas.
   - **Enlaces:**
     - [Met 33.8.17, facsímil de Davies](https://www.metmuseum.org/art/collection/search/544548): el Met bloquea a los bots, pero el registro está confirmado por búsqueda.
     - [Composición completa en Commons](https://en.wikipedia.org/wiki/File:Procession_of_the_Aamu,_Tomb_of_Khnumhotep_II_(composite).jpg).
     - [Kamrin 2009](https://doi.org/10.2458/azu_jaei_v01i3_kamrin).
2. **Relieves de Laquis (Nínive, palacio Suroeste, sala XXXVI; 700-681 a. C.).** Están en el **British Museum, Sala 10b**, no 10a.
   - **Lo que muestra:**
     - Hombres judaítas con pelo corto rizado, barba corta y túnica ceñida: descalzos los deportados, unos con la cabeza descubierta y otros con un paño enrollado.
     - Mujeres con un **manto largo de la cabeza hasta la pantorrilla o el suelo**.
     - Niños, carros de bueyes, camellos cargados, vides e higueras.
     - El casco redondo con orejeras es del **lancero asirio**, no de los judaítas.
   - **Enlaces:**
     - [Sala 10b del British Museum](https://www.britishmuseum.org/explore/galleries/middle_east/room_10b_assyria_siege_of_la.aspx)
     - [panel 1856,0909.14](https://www.britishmuseum.org/collection/object/W_1856-0909-14_1)
     - [Tyndale House](https://tyndalehouse.com/2022/09/01/the-lachish-reliefs/)
     - [Commons](https://commons.wikimedia.org/wiki/Category:Lachish_Reliefs)
3. **Textiles de la Cueva de las Cartas (Nahal Hever, c. 135 d. C.; Yadin 1960-61, publicado en 1963).**
   - **Lo que muestra:**
     - Túnicas de dos lienzos con dos franjas verticales (clavi).
     - Mantos rectangulares con motivos en gamma y bandas con muesca; uno de mujer mide 1,40 × 2,70 m.
     - Una túnica infantil, lana azul con flecos (quizá tzitzit), redecillas para el pelo y sandalias de cuero.
     - Colores base amarillo, rojo y azul: verdes de azafrán + índigo, y «púrpuras» imitados.
   - **Enlaces:**
     - [Wikipedia, *Cave of Letters*](https://en.wikipedia.org/wiki/Cave_of_Letters)
     - [Magness, JWA](https://jwa.org/encyclopedia/article/women-at-masada)
     - [ANE Today, tintes](https://anetoday.org/fake-clothing-dyes-roman/)
     - [Yadin 1963, IES](https://www.israelexplorationsociety.com/he/product-page/the-finds-from-the-bar-kokhba-period-in-the-cave-of-the-letters)
4. **Pinturas de la sinagoga de Dura-Europos (244/245 d. C.).** Hoy están en el Museo Nacional de Damasco.
   - **Lo que muestra:**
     - Moisés, Esdras y Abraham a la griega: *chiton* con clavi e *himation*. La figura de Esdras o Moisés lleva flecos en dos esquinas.
     - Reyes y cortesanos (Asuero, Mardoqueo) con **túnica de manga larga, pantalones, botas blandas y gorro frigio**: traje persa.
     - Aarón al estilo sasánida.
     - **Es una visión de la diáspora del siglo III**, útil para la variante persa, no para la Judea del siglo I.
   - **Enlaces:**
     - [Yale](https://duraeuropos.artgallery.yale.edu/Synagogue)
     - [Wikipedia](https://en.wikipedia.org/wiki/Dura-Europos_synagogue)
     - [Commons](https://commons.wikimedia.org/wiki/Category:Dura-Europos_synagogue)
5. **Obelisco Negro de Salmanasar III (825 a. C.; tributo del 841 a. C.).** British Museum, 1848,1104.1.
   - **Lo que muestra:**
     - «Jehú hijo de Omri» o su enviado postrado **[debatido]**.
     - **13 portadores israelitas**: gorros blandos que caen hacia atrás, túnicas largas con flecos, mantos con borlas y barba.
   - **Enlaces:**
     - [British Museum](https://www.britishmuseum.org/collection/object/W_1848-1104-1)
     - [ORACC](https://oracc.museum.upenn.edu/nimrud/livesofobjects/blackobelisk/)
     - [Commons, portadores](https://commons.wikimedia.org/wiki/File:Black_Obelisk-_Israelite_tribute_bearers.jpg)
     - [Commons, delegación](https://commons.wikimedia.org/wiki/File:Jewish_delegation_to_Shalmaneser_III_on_the_Black_Obelisk,_circa_840_BCE.jpg)
6. **Extras:**
   - Marfil de Megiddo con kinnor ([Commons](https://commons.wikimedia.org/wiki/File:Kinnor_played_before_a_king.jpg)).
   - Joan E. Taylor, *What Did Jesus Look Like?* (Bloomsbury, 2018), resumida en [ANE Today](https://anetoday.org/what-did-jesus-look-like/) y [BBC](https://www.bbc.com/news/magazine-35120965).
   - Sketchfab tiene una escena 3D del sitio de Laquis (sólo para mirar): [enlace](https://sketchfab.com/3d-models/the-siege-of-lachish-d48dff905be64f9c82b904f27983e104).

**Comprobación de enlaces (22-11-2026)**
- Wikipedia, Commons, Yale, ORACC, PLOS, TAU, BBC, JWA, ANE Today, Tyndale y BYU respondieron 200.
- El British Museum, ABR, BAS y BiblicalTraining devuelven 403 a los bots, pero las páginas existen.
- El Met devuelve 429.
- tekhelet.com daba error 520, así que no se cita.

## 9. Anacronismos a evitar

| Evitar | En su lugar | Fuente |
|---|---|---|
| Camisa abotonada, remangada, con cuello (la captura) | Túnica en T de dos lienzos, sin botones, escote redondo, cerrada con el cinturón | [Magness](https://jwa.org/encyclopedia/article/women-at-masada) |
| Sudadera con estampado, como la de la medusa en la captura | Túnica lisa; el color, sólo en bandas tejidas | [Taylor](https://anetoday.org/what-did-jesus-look-like/) |
| Faldón rígido sobre el pantalón | Una sola túnica desde los hombros, de tela blanda con pliegues verticales y caída | Magness |
| Pantalón o jean | Piernas desnudas bajo la túnica; el pantalón es traje persa | [Dura](https://duraeuropos.artgallery.yale.edu/Synagogue) |
| Kufiya blanca con **agal** negro | Cabeza descubierta, paño simple enrollado o el manto sobre la cabeza; el agal se generalizó en el siglo XIX | [RISD](https://risdmuseum.org/art-design/collection/mans-head-rope-agal-69138f) |
| Tienda cónica amarilla tipo tipi | Tienda negra de pelo de cabra, larga y baja, con postes y vientos | [ISBE](https://www.internationalstandardbible.com/T/tent.html) |
| Puerta de arco con tablones medievales | Puerta rectangular con dintel; hoja sobre quicio de piedra | [ABR](https://biblearchaeology.org/research-articles/coming-and-going-doors-and-doorways-in-the-biblical-world) |
| Cactus, nopal, agave | Acacia, retama, tamarisco, matorral bajo, piedras | [ISBE](https://www.internationalstandardbible.com/B/botany.html) |
| Oveja genérica europea de cara blanca | Oveja de cola gruesa con cabeza parda y orejas caídas; cabras negras | [FAO](https://www.fao.org/4/aj003e/aj003e04.htm) |
| Zapatillas o zapatos cerrados | Sandalias de cuero (botines sólo para mujeres y niños de Beni Hasan) | [Museo de Israel](https://www.imj.org.il/en/collections/549807-0) |
| Aretes y joyas en todos | Sin joyas salvo que el relato lo pida | regla de la serie |
| Rubios de ojos claros | Piel aceitunada o morena, pelo y ojos oscuros | Taylor |
| Aureola | Ninguna; el nimbo cristiano es del siglo IV | — |
| Romanos con barba en el siglo I | Afeitados | [VRoma](https://vroma.org/vromans/bmcmanus/clothing.html) |
| Toga en judíos | Manto rectangular con borlas | [BBC](https://www.bbc.com/news/magazine-35120965) |
| Todos los hombres con túnica hasta el suelo | A la rodilla o algo más abajo; larga, sólo mujeres, ancianos, ricos y sacerdotes | [The Conversation](https://theconversation.com/what-did-jesus-wear-90783) |
| Púrpura o azul intenso en la gente común | Lana cruda, parda, rubia o añil suave; púrpura sólo para reyes | [PLOS ONE](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0245897) |
| Monedas en escenas de patriarcas o de David | Plata pesada en siclos; la moneda llega con los persas (c. 350 a. C.) | — |
| Estribos y sillas de montar | Manta sobre el asno; los estribos son del siglo IV-VII d. C. | — |
| Gente común a caballo | Asno | Dt 17:16; Zac 9:9 |
| Caravanas de muchos camellos en Génesis | Pocos camellos y muchos asnos **[debatido]** | [Sapir-Hen y Ben-Yosef](https://www.tandfonline.com/doi/abs/10.1179/033443513X13753505864089) |
| Ventanas de vidrio | Ventanas pequeñas y altas con celosía | Jue 5:28 |
| Pozo con techo y manivela | Brocal bajo con tapa de piedra y abrevadero | Gn 29:2-3 |
| Tirachinas de horquilla con goma | Honda de dos cuerdas con bolsa | [Wikipedia](https://en.wikipedia.org/wiki/Sling_(weapon)) |
| Lira griega simétrica o arpa de pie para David | Kinnor pequeño de brazos asimétricos | [Harvard CHS](https://chs.harvard.edu/chapter/3-the-knr) |
| Naranjas, tomates, maíz, papas | Pan, higos, uvas, dátiles, aceitunas, granadas, lentejas, pescado | [TAU](https://cris.tau.ac.il/en/publications/the-citrus-route-revealed-from-southeast-asia-into-the-mediterran/) |
| Eucalipto, molle, jacarandá, buganvilla | Olivo, higuera, terebinto, encina, acacia, palmera | ISBE |
| Velo que tapa la cara | Manto sobre cabeza y hombros con la cara visible | Laquis |
| Ropa blanca impecable en todos | Lana cruda, parda, gris; polvo y uso en pastores y pescadores | The Conversation |
| Hebilla metálica en el cinturón | Faja anudada o correa atada | — |
| Barriles de duelas (el modelo de la casa trae uno) | Tinajas y jarras de barro, odres | [inferencia] |
| Ladrillo rojo cocido y tejas | Adobe crudo, piedra, techo plano de barro | [Four-room house](https://en.wikipedia.org/wiki/Four-room_house) |
| Faroles de vidrio | Lámpara de aceite de barro, antorchas | — |

## 10. Entrega 2: recursos 3D descargados

**Carpeta:** `tools/video/templates/estudio-local/assets/modelos/epoca-biblica/`.
- 42 MB en total: 24 modelos GLB, 11 juegos de texturas, 40 miniaturas y la hoja de contactos.
- `plantilla.construir` copia `assets/modelos` **con enlaces duros**, así que no ocupa disco extra por proyecto.

**Archivos de la carpeta**
- `catalogo.json`: archivo, uso, épocas, licencia, autor, URL, triángulos, bytes, medidas y miniatura de cada recurso.
- `LICENCIAS.md`: la tabla de licencias y el bloque de créditos para pegar en el video. **17 recursos son CC BY 4.0 y exigen crédito**; los demás son CC0.
- `miniaturas/`: una PNG por recurso, renderizada con three.js r170 en Chrome headless vía Playwright/CDP.
  - `hoja_contactos.png`: todas juntas.
  - `escena_prueba_escala.png`: casa, árboles, camello, asno y soldado juntos para comprobar escala y estilo.

**Todos los modelos vienen preparados así:**
- en **metros**, con la base en y = 0 y centrados;
- texturas WebP;
- KHR_mesh_quantization, que three.js lee sin decodificador extra.

| Archivo | Licencia | Notas de uso |
|---|---|---|
| `flora/olivo.glb` | CC BY, massive-graphisme | 67 k triángulos, 4,6 m |
| `flora/palmera_datilera.glb` | CC BY, evolveduk | 5,8 m; escalar ×1,3-1,8 para palmeras adultas |
| `flora/acacia.glb` | CC BY, evolveduk | 4,7 m |
| `flora/encina_terebinto.glb` | CC BY, evolveduk | genérico de roble; bajarle la saturación |
| `flora/arbol_seco.glb` | CC BY, evolveduk | desierto, sequía |
| `flora/cedro_libano.glb` | CC BY, Valery.Li | **9,1 MB y 206 k triángulos**: sólo fondos del Líbano |
| `flora/vid_joven.glb`, `flora/rama_higuera.glb` | CC BY, escaneos | primer plano de hojas y fruto |
| `flora/matorral_seco.glb` | CC0, Poly Haven | masa de matorral genérica |
| `rocas/rocas_caliza_monton.glb` | CC BY, hermes3 | 4 m de ancho |
| `rocas/roca_caliza_plana.glb`, `rocas/roca_arenisca.glb`, `rocas/piedras_suelo.glb` | CC0, Poly Haven | — |
| `construcciones/casa_israelita_s1.glb` | CC BY, jamethy | techo plano, parapeto, escalera, puertas adinteladas; estilo más dibujado; ocultar el barril |
| `construcciones/tienda_base.glb` | CC BY, omarme37 | forma correcta, pero **blanca y con cojines**: teñir de `#231e1b` y ocultar los cojines |
| `construcciones/hogar_piedras.glb` | CC0, Poly Haven | fogata |
| `utensilios/vasijas_barro.glb`, `utensilios/cantaro.glb` | CC BY | tinajas, jarras, cántaro de 45 cm |
| `utensilios/lampara_aceite_s1.glb` | CC BY, Opus Poly | tipo romano de disco; la herodiana era lisa |
| `utensilios/cuenco_madera.glb`, `utensilios/lena.glb` | CC0, Poly Haven | — |
| `animales/camello.glb` | CC BY, omarme37 | estático, con manta y borlas |
| `animales/asno.glb` | CC BY, Talha Riaz | estático; **teñir de `#7d7468`** con hocico claro |
| `personajes/soldado_romano_tpose.glb` | CC BY, Andy Woodhead | legionario en pose T **sin esqueleto**; piezas separadas (casco, coraza, túnica, escudo, espada) |
| `texturas/<nombre>/` | CC0 (Poly Haven, ambientCG) | ver la lista de texturas |

**Texturas** (en `texturas/<nombre>/`):
- **Juegos:**
  - lana_tejida, lino_rustico, lino_fino;
  - arpillera_pelo_cabra, cuero;
  - revoque_barro, adobe_ladrillo, muro_piedra;
  - caliza_roca, suelo_pedregoso, barro_agrietado.
- **Mapas:** cada juego trae `color.jpg`, `normal.jpg` (OpenGL) y `rugosidad.jpg`.
- **Las telas y el cuero** traen además `detalle.jpg`: luminancia neutra con media 0,5 para teñir con los hex del JSON (`albedo = tinte × 2 × detalle`).

**No encontré ningún personaje realista con túnica y esqueleto con licencia libre**, ni en Poly Pizza, Quaternius, Kenney, Poly Haven, ambientCG ni en el espejo de Sketchfab. Tampoco ovejas ni cabras realistas: lo que hay es low poly, y se descartó (ver `LICENCIAS.md`). Para la oveja de cola gruesa y la cabra negra conviene ajustar el animal procedural con las medidas del JSON (`entorno.animales`).

## 11. Entrega 3: vestir a los avatares Rocketbox sin ropa moderna

### 11.1 Diagnóstico

**Qué se ve en las capturas del usuario**
- El sistema anterior **teñía** la ropa moderna del color de la túnica y añadía una falda procedural.
- Teñir conserva todo el detalle de la textura y de la malla:
  - botones;
  - cuello y tapeta;
  - mangas remangadas, que son geometría;
  - el pantalón entre las piernas.
- El estampado de la sudadera del niño queda **fuera** de la máscara de ropa, así que ni siquiera se tiñe.

**Medidas de las máscaras de los avatares** (`cuerpo_m.png`, canales R ropa de arriba, G ropa de abajo, B piel)
- Hay un atlas de 1024 px por cuerpo:
  - el torso, en una franja vertical central;
  - las mangas, a los lados;
  - el pantalón, en las esquinas de arriba;
  - manos y zapatos, abajo.
- R cubre el 28-36 % del atlas, G el 11-22 % y B el 3-10 %.
- Los «huecos» dentro de la ropa (estampados, botones, cuellos) ocupan del 0,1 al 1,5 % del atlas; el mayor es el del `nino`, con 1,5 %.

**Esqueleto**
- Biped de 3ds Max con 80 articulaciones `Bip01_*`, en centímetros.
- Tres mallas: `cuerpo` (unos 2,5 k vértices), `cabeza` y `pelo`.
- Todos los adultos comparten nombres de huesos. Por eso **una prenda cosida al esqueleto sirve para los ocho avatares** si se ajusta a las medidas de cada uno.

### 11.2 Lo que ya está en marcha (leído en el código el 22-11-2026, sin ejecutarlo ni editarlo)

Otra sesión está pasando de «teñir» a **«quitar y coser»** en `avatares-3d.js` y `vestuario-3d.js`:
- `sinRopa`: quita los triángulos de tela del cuerpo y deja piel, pies y tobillos.
- `prendaTunica`: un tubo para el tronco con escote redondo y dos mangas, cosidos a los huesos Spine, Clavicle, UpperArm y Forearm.
- `conchaTela`: la tela del avatar suavizada con Taubin, con el cuello y las solapas aplastados e inflada 1,5 cm.
- Barba de mechones, con la que se puede omitir el bigote para Beni Hasan.
- Trama procedural de lino o lana.
- Velo, paño (ya sin agal) y corona en el pivote de la cabeza.
- La falda que se rehace en cada cuadro.

Es la opción correcta: **túnica como malla con skinning sobre el mismo esqueleto**. Lo que sigue es lo que le falta para ser fiel a la época, conectado al JSON.

### 11.3 Lo que falta, en orden de impacto

1. **Leer `vestuario_biblico.json`.** Época desde `plan.epoca` o la escena; rol con `selector`; colores con `paletas`.
   - Hoy los colores salen de listas fijas (`TUNICA`, `MANTO`, `REAL_*`).
   - Con el JSON, el púrpura queda sólo para la realeza y el añil intenso, para mujeres y ricos.
2. **Largo de la túnica por rol** (`medidas.largos_altura_relativa`).
   - Hoy es «hasta el tobillo» para todos.
   - Debe ser: hombre común bajo la rodilla, pescador sobre la rodilla, mujer al tobillo, niño a la rodilla.
3. **Mangas rectas en T** con su largo (`mangas_fraccion_brazo`).
   - Hoy son «mangas anchas que se abren en el puño», que se leen como hábito de monje o medieval.
   - Deben ser: hombre del siglo I al codo; mujer a la muñeca; Beni Hasan, cortas.
4. **Una sola prenda, no torso más faldón.** La falda debe seguir la tela del torso:
   - misma textura `lana_tejida/detalle.jpg` × tinte y mismo color;
   - el borde de unión, escondido bajo la faja con 3-5 cm de tela que cae sobre ella (*kolpos*);
   - 8-14 pliegues verticales (desplazamiento radial sinusoidal de 1-2 cm, mayor en el borde);
   - borde algo irregular y un leve retraso al balancearse.

   Esto elimina el «faldón rígido».
5. **Bandas tejidas.** Clavi en el siglo I y rayas en zigzag en Beni Hasan (`patrones`). Bastan una textura 1D o unas `smoothstep` sobre la UV de la túnica (u alrededor del tronco, v en altura): no hace falta geometría.
6. **Manto según cómo se lleva** (`manto.porte`):

   | Porte | Cómo se arma |
   |---|---|
   | `ambos_hombros` | Lo que ya hay. |
   | `hombro_izquierdo_envuelto` (*himation*) | Panel trasero colgando de las clavículas, más una banda diagonal del hombro izquierdo a la cadera derecha, cosidos a Spine2 y a la clavícula izquierda; el borde de abajo cuelga cada cuadro como la falda. |
   | `cabeza_y_hombros` (mujer) | Colgado del hueso Head y de Spine2, con la cara libre. **Ocultar o encoger las láminas de `pelo` bajo el manto.** |

7. **Tzitzit:** cuatro borlas de 15-25 cm, crudas con un hilo `#3e4f87`, en las esquinas del manto. Sólo hombres adultos del siglo I.
8. **Sandalias.** Hoy los pies quedan como zapato de cuero.
   - Repintar en el atlas la zona del pie (la máscara de pies ya existe): piel con dos o tres correas de `cuero`.
   - Estrechar un 10-15 % y bajar los vértices del empeine pesados a Foot y Toe0, hacia el eje del hueso.
   - Añadir una suela de 1 cm cosida a Foot y Toe0.
   - Las mujeres y los niños de Beni Hasan llevan **botines**: dejar la forma y teñir de cuero.
9. **Tocado del hombre por época.**
   - Siglo I: **cabeza descubierta** por defecto, y el manto sobre la cabeza al orar.
   - Reino: paño enrollado con un extremo colgante (Laquis) o gorro blando caído (Obelisco).
   - Patriarcas: cinta o nada.
10. **Barba y piel por época.** Sin bigote en Beni Hasan; afeitado para romanos y egipcios. Piel y pelo de la paleta `piel_y_pelo` del JSON (`entonarPiel` ya existe).
11. **Niños:** sin manto; túnica a la rodilla (niño) o al tobillo (niña); descalzos a veces.
12. **Soldado romano:** usar `personajes/soldado_romano_tpose.glb` como referencia de piezas, o vestir un avatar Rocketbox con:
    - túnica corta roja o cruda;
    - cota de malla (malla con normal map de anillas);
    - escudo oval;
    - casco y caligae;
    - sin barba.

### 11.4 Opciones comparadas

| Opción | Qué es | A favor | En contra | Tiempo |
|---|---|---|---|---|
| A. Repintar las texturas difusas | Script offline (Python con numpy): rellenar los huecos de la máscara; reemplazar el albedo en R∪G por lana neutra que conserve sólo el sombreado de baja frecuencia (desenfoque de unos 12 px), lo que borra botones y estampados; aplanar el normal map en esas zonas | Barato; sin costo en el render; sirve de respaldo cuando `avatarTinte` está apagado | **La silueta sigue moderna**: cuello, puños, remangado y pantalón entre las piernas son geometría. Ya lo supera `sinRopa`. | 0,5 día |
| **B. Prendas con skinning sobre el mismo esqueleto** (la vía en curso) | Túnica, manto, tocado y sandalias como mallas cosidas a los huesos Biped, más la falda por cuadro | Conserva lo que ya funciona: 8 avatares, 24 visemas y gestos, el mapeo del esqueleto guía, el pelo. Todo por código, determinista y sin Blender. Una prenda sirve para los ocho | El manto envuelto y la caída de la tela son aproximaciones paramétricas, sin simulación de tela | **3-4 días** para cerrar los 12 puntos |
| C. Personajes nuevos con MakeHuman o MPFB | Cuerpos CC0 de MakeHuman y ropa modelada o simulada en Blender, exportados a GLB | Silueta de ropa real; macros de etnia y edad (niños, ancianos) | **Blender no está instalado** (MPFB2 pide Blender 4.x). Los servicios de la comunidad de MakeHuman **se cerraron en oct-2026** ([makehumancommunity.org](https://static.makehumancommunity.org)). No encontré túnicas ni mantos CC0: habría que modelarlos. Otro esqueleto obliga a rehacer el mapeo de `avatares-3d.js`, y sin los visemas Rocketbox hay que rehacer la sincronía de labios. Riesgo alto | 7-12 días más el aprendizaje |
| **D. Híbrido (recomendado)** | B ahora; más adelante, **sólo** 3-4 prendas modeladas en Blender (manto envuelto, manto de mujer, túnica larga), pesadas al esqueleto Biped y exportadas como GLB con los mismos nombres de hueso | Lo mejor de B ya, y caída de tela «de verdad» donde más se nota, sin tocar cuerpos, caras ni animación | Necesita instalar Blender (`brew install --cask blender`) y unas horas para la transferencia de pesos | B: 3-4 días; prendas en Blender: 2-3 días más |

### 11.5 Recomendación

**Opción D.**
1. **Ahora:** terminar B con el JSON como contrato. Primero los puntos 1-4 de 11.3, que son los que el usuario notó: camisa, estampado y faldón rígido. Después las bandas, el manto envuelto, las borlas y las sandalias.
2. **Después:** sólo si el manto paramétrico no convence en primer plano, modelar en Blender las prendas de caída compleja, **cosidas al mismo Biped**. Así no se toca nada de lo que ya funciona.
3. **Cómo verificarlo:**
   - Una hoja de contactos por época y rol, renderizada con el mismo método de `miniaturas/` (three.js headless), al lado de las fuentes visuales de la sección 8.
   - Pasar los `patron` de `entorno.flora_prohibida` y la lista de `anacronismos` como validador del guion y del grafo de la escena.

MakeHuman o MPFB sólo tendrían sentido si algún día se quisieran personajes con otra anatomía (por ejemplo, más variedad de rostros levantinos). Hoy cuestan más de lo que dan.
