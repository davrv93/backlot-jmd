"""Léxicos de la puesta en escena (recetario/puesta.py): personajes, animales, objetos, lugares, gestos y horas.

Todo se busca sobre el texto normalizado (minúsculas, sin tildes). Los ids de animales son los de
escenas/gramatica.ACTORES (los nuevos —oveja, burro, camello…— los dibuja actores-3d.js cuando existen; mientras
tanto puesta.py usa la pieza quieta o el actor más parecido). Los objetos son ids de piezas 3D
(assets/js/piezas/catalogo.json); puesta.py descarta al cargar los que no existen.

Reglas de contenido: nada de armas, joyas ni aretes en las personas, nada de cerdos ni platos de cerdo, ni
espíritus ni terror. A Dios no se le pone cuerpo: «Dios dijo» no agrega a nadie al reparto.
"""

from __future__ import annotations

# ── Personajes ───────────────────────────────────────────────────────────────
# ref: (nombre, sexo, edad, ropa, patrón, testamento) · edad: nino | joven | adulto | mayor · ropa: tunica | tunica_real
# testamento: "antiguo", "nuevo" o None (los dos). El patrón va sobre texto sin tildes; el primero que calza gana,
# así que los nombres compuestos («maria magdalena») van antes que los simples («maria»).
P = "persona"
PERSONAJES: list[tuple[str, str, str, str, str, str, str | None]] = [
    # Antiguo Testamento
    ("adan", "Adán", "m", "adulto", "tunica", r"\badan\b", "antiguo"),
    ("eva", "Eva", "f", "adulto", "tunica", r"\beva\b", "antiguo"),
    ("abel", "Abel", "m", "joven", "tunica", r"\babel\b", "antiguo"),
    ("cain", "Caín", "m", "joven", "tunica", r"\bcain\b", "antiguo"),
    ("noe", "Noé", "m", "mayor", "tunica", r"\bnoe\b", "antiguo"),
    ("matusalen", "Matusalén", "m", "mayor", "tunica", r"\bmatusalen\b", "antiguo"),
    ("sem", "Sem", "m", "adulto", "tunica", r"\bsem\b", "antiguo"),
    ("abraham", "Abraham", "m", "mayor", "tunica", r"\babra(?:ham|m)\b", "antiguo"),
    ("sara", "Sara", "f", "mayor", "tunica", r"\bsara[i]?\b", "antiguo"),
    ("lot", "Lot", "m", "adulto", "tunica", r"\blot\b", "antiguo"),
    ("agar", "Agar", "f", "adulto", "tunica", r"\bagar\b", "antiguo"),
    ("ismael", "Ismael", "m", "nino", "tunica", r"\bismael\b", "antiguo"),
    ("isaac", "Isaac", "m", "joven", "tunica", r"\bisaac\b", "antiguo"),
    ("rebeca", "Rebeca", "f", "joven", "tunica", r"\brebeca\b", "antiguo"),
    ("esau", "Esaú", "m", "adulto", "tunica", r"\besau\b", "antiguo"),
    ("jacob", "Jacob", "m", "adulto", "tunica", r"\bjacob\b|\bisrael\b(?= (?:amaba|dijo|vio|bendijo))", "antiguo"),
    ("raquel", "Raquel", "f", "joven", "tunica", r"\braquel\b", "antiguo"),
    ("lea", "Lea", "f", "joven", "tunica", r"\blea\b", "antiguo"),
    ("benjamin", "Benjamín", "m", "nino", "tunica", r"\bbenjamin\b", "antiguo"),
    ("jose", "José", "m", "joven", "tunica", r"\bjose\b", "antiguo"),
    ("faraon", "el faraón", "m", "adulto", "tunica_real", r"\bfaraon\b", "antiguo"),
    ("hija_faraon", "la hija del faraón", "f", "joven", "tunica_real", r"\bhija del faraon\b", "antiguo"),
    ("miriam", "María", "f", "nino", "tunica", r"\bhermana (?:mayor )?del bebe\b|\bhermanita\b|\bmiriam\b|\bmaria\b(?= (?:toca|tomo|canto|la profetisa|hermana))", "antiguo"),
    ("moises", "Moisés", "m", "adulto", "tunica", r"\bmoises\b", "antiguo"),
    ("aaron", "Aarón", "m", "mayor", "tunica", r"\baaron\b", "antiguo"),
    ("jetro", "Jetro", "m", "mayor", "tunica", r"\bjetro\b", "antiguo"),
    ("josue", "Josué", "m", "adulto", "tunica", r"\bjosue\b", "antiguo"),
    ("caleb", "Caleb", "m", "mayor", "tunica", r"\bcaleb\b", "antiguo"),
    ("rahab", "Rahab", "f", "adulto", "tunica", r"\brahab\b", "antiguo"),
    ("debora", "Débora", "f", "adulto", "tunica", r"\bdebora\b", "antiguo"),
    ("gedeon", "Gedeón", "m", "adulto", "tunica", r"\bgedeon\b", "antiguo"),
    ("sanson", "Sansón", "m", "adulto", "tunica", r"\bsanson\b", "antiguo"),
    ("noemi", "Noemí", "f", "mayor", "tunica", r"\bnoemi\b", "antiguo"),
    ("rut", "Rut", "f", "joven", "tunica", r"\brut\b", "antiguo"),
    ("booz", "Booz", "m", "adulto", "tunica", r"\bbooz\b", "antiguo"),
    ("obed", "Obed", "m", "nino", "tunica", r"\bobed\b", "antiguo"),
    ("ana", "Ana", "f", "adulto", "tunica", r"\bana\b(?! la profetisa)", "antiguo"),
    ("eli", "Elí", "m", "mayor", "tunica", r"\beli\b", "antiguo"),
    ("samuel", "Samuel", "m", "mayor", "tunica", r"\bsamuel\b", "antiguo"),
    ("saul", "Saúl", "m", "adulto", "tunica_real", r"\bsaul\b", "antiguo"),
    ("jonatan", "Jonatán", "m", "joven", "tunica", r"\bjonatan\b", "antiguo"),
    ("goliat", "Goliat", "m", "adulto", "tunica", r"\bgoliat\b|\bgigante\b", "antiguo"),
    ("isai", "Isaí", "m", "mayor", "tunica", r"\bisai\b", "antiguo"),
    ("mical", "Mical", "f", "joven", "tunica", r"\bmical\b", "antiguo"),
    ("abigail", "Abigail", "f", "joven", "tunica", r"\babigail\b", "antiguo"),
    ("david", "David", "m", "joven", "tunica", r"\bdavid\b", "antiguo"),
    ("salomon", "Salomón", "m", "adulto", "tunica_real", r"\bsalomon\b", "antiguo"),
    ("reina_saba", "la reina de Sabá", "f", "adulto", "tunica_real", r"\breina de saba\b", "antiguo"),
    ("elias", "Elías", "m", "mayor", "tunica", r"\belias\b", "antiguo"),
    ("eliseo", "Eliseo", "m", "adulto", "tunica", r"\beliseo\b", "antiguo"),
    ("viuda", "la viuda", "f", "mayor", "tunica", r"\bviuda\b", None),
    ("naaman", "Naamán", "m", "adulto", "tunica", r"\bnaaman\b", "antiguo"),
    ("joas", "Joás", "m", "nino", "tunica_real", r"\bjoas\b", "antiguo"),
    ("josias", "Josías", "m", "joven", "tunica_real", r"\bjosias\b", "antiguo"),
    ("ezequias", "Ezequías", "m", "adulto", "tunica_real", r"\bezequias\b", "antiguo"),
    ("nehemias", "Nehemías", "m", "adulto", "tunica", r"\bnehemias\b", "antiguo"),
    ("esdras", "Esdras", "m", "mayor", "tunica", r"\besdras\b", "antiguo"),
    ("ester", "Ester", "f", "joven", "tunica_real", r"\bester\b", "antiguo"),
    ("mardoqueo", "Mardoqueo", "m", "mayor", "tunica", r"\bmardoqueo\b", "antiguo"),
    ("job", "Job", "m", "adulto", "tunica", r"\bjob\b", "antiguo"),
    ("daniel", "Daniel", "m", "joven", "tunica", r"\bdaniel\b", "antiguo"),
    ("amigos_daniel", "Sadrac, Mesac y Abed-nego", "m", "joven", "tunica", r"\bsadrac\b|\bmesac\b|\babed.?nego\b", "antiguo"),
    ("nabucodonosor", "Nabucodonosor", "m", "adulto", "tunica_real", r"\bnabucodonosor\b", "antiguo"),
    ("dario", "el rey Darío", "m", "adulto", "tunica_real", r"\bdario\b", "antiguo"),
    ("jonas", "Jonás", "m", "adulto", "tunica", r"\bjonas\b", "antiguo"),
    ("isaias", "Isaías", "m", "mayor", "tunica", r"\bisaias\b", "antiguo"),
    ("jeremias", "Jeremías", "m", "adulto", "tunica", r"\bjeremias\b", "antiguo"),
    ("ezequiel", "Ezequiel", "m", "adulto", "tunica", r"\bezequiel\b", "antiguo"),
    ("profeta", "el profeta", "m", "mayor", "tunica", r"\bprofeta\b|\bel predicador\b|\bel salmista\b|\bamos\b|\bjoel\b|\boseas\b|\bmiqueas\b|\bhabacuc\b|\bmalaquias\b|\bzacarias\b(?= (?:profeta|vio))", None),
    ("bezaleel", "Bezaleel", "m", "adulto", "tunica", r"\bbezaleel\b|\baholiab\b", "antiguo"),
    # Nuevo Testamento
    ("zacarias", "Zacarías", "m", "mayor", "tunica", r"\bzacarias\b", "nuevo"),
    ("elisabet", "Elisabet", "f", "mayor", "tunica", r"\belisabet\b", "nuevo"),
    ("juan_bautista", "Juan el Bautista", "m", "adulto", "tunica", r"\bjuan el bautista\b|\bel bautista\b|\bjuan\b(?= (?:bautizaba|le dijo: yo necesito|predicaba|nacio))", "nuevo"),
    ("magdalena", "María Magdalena", "f", "joven", "tunica", r"\bmaria magdalena\b|\bmagdalena\b", "nuevo"),
    ("maria_betania", "María de Betania", "f", "joven", "tunica", r"\bmaria de betania\b|\bmaria,? la hermana de (?:marta|lazaro)\b", "nuevo"),
    ("maria", "María", "f", "joven", "tunica", r"\bmaria\b", "nuevo"),
    ("jose_nt", "José", "m", "adulto", "tunica", r"\bjose\b(?! de arimatea)", "nuevo"),
    ("jose_arimatea", "José de Arimatea", "m", "mayor", "tunica", r"\bjose de arimatea\b", "nuevo"),
    ("jesus", "Jesús", "m", "adulto", "tunica", r"\bjesus\b|\bmaestro\b|\bel senor jesus\b", "nuevo"),
    ("simeon", "Simeón", "m", "mayor", "tunica", r"\bsimeon\b", "nuevo"),
    ("ana_profetisa", "Ana", "f", "mayor", "tunica", r"\bana\b", "nuevo"),
    ("pedro", "Pedro", "m", "adulto", "tunica", r"\bpedro\b|\bsimon pedro\b", "nuevo"),
    ("andres", "Andrés", "m", "adulto", "tunica", r"\bandres\b", "nuevo"),
    ("juan", "Juan", "m", "joven", "tunica", r"\bjuan\b", "nuevo"),
    ("santiago", "Santiago", "m", "adulto", "tunica", r"\bsantiago\b", "nuevo"),
    ("mateo", "Mateo", "m", "adulto", "tunica", r"\bmateo\b|\bleví\b", "nuevo"),
    ("tomas", "Tomás", "m", "adulto", "tunica", r"\btomas\b", "nuevo"),
    ("felipe", "Felipe", "m", "adulto", "tunica", r"\bfelipe\b", "nuevo"),
    ("natanael", "Natanael", "m", "adulto", "tunica", r"\bnatanael\b", "nuevo"),
    ("zaqueo", "Zaqueo", "m", "adulto", "tunica", r"\bzaqueo\b", "nuevo"),
    ("lazaro", "Lázaro", "m", "adulto", "tunica", r"\blazaro\b", "nuevo"),
    ("marta", "Marta", "f", "adulto", "tunica", r"\bmarta\b", "nuevo"),
    ("hija_jairo", "la hija de Jairo", "f", "nino", "tunica", r"\bhij(?:a|ita) de (?:jairo|doce anos)|\bsu hijita\b|\bla nina\b(?= (?:no esta|se levanto))|\bnina, levantate\b", "nuevo"),
    ("jairo", "Jairo", "m", "adulto", "tunica", r"\bjairo\b", "nuevo"),
    ("bartimeo", "Bartimeo", "m", "adulto", "tunica", r"\bbartimeo\b|\bciego\b", "nuevo"),
    ("nicodemo", "Nicodemo", "m", "mayor", "tunica", r"\bnicodemo\b", "nuevo"),
    ("samaritana", "la mujer samaritana", "f", "adulto", "tunica", r"\bmujer samaritana\b|\bsamaritana\b", "nuevo"),
    ("samaritano", "el samaritano", "m", "adulto", "tunica", r"\bsamaritano\b", "nuevo"),
    ("pablo", "Pablo", "m", "adulto", "tunica", r"\bpablo\b|\bsaulo\b", "nuevo"),
    ("bernabe", "Bernabé", "m", "adulto", "tunica", r"\bbernabe\b", "nuevo"),
    ("silas", "Silas", "m", "adulto", "tunica", r"\bsilas\b", "nuevo"),
    ("timoteo", "Timoteo", "m", "joven", "tunica", r"\btimoteo\b", "nuevo"),
    ("lidia", "Lidia", "f", "adulto", "tunica", r"\blidia\b", "nuevo"),
    ("priscila", "Priscila", "f", "adulto", "tunica", r"\bpriscila\b", "nuevo"),
    ("aquila", "Aquila", "m", "adulto", "tunica", r"\baquila\b", "nuevo"),
    ("esteban", "Esteban", "m", "joven", "tunica", r"\besteban\b", "nuevo"),
    ("cornelio", "Cornelio", "m", "adulto", "tunica", r"\bcornelio\b", "nuevo"),
    ("dorcas", "Dorcas", "f", "adulto", "tunica", r"\bdorcas\b|\btabita\b", "nuevo"),
    ("rode", "Rode", "f", "joven", "tunica", r"\brode\b", "nuevo"),
    ("ananias", "Ananías", "m", "mayor", "tunica", r"\bananias\b", "nuevo"),
    ("etiope", "el etíope", "m", "adulto", "tunica_real", r"\betiope\b", "nuevo"),
    ("tito", "Tito", "m", "joven", "tunica", r"\btito\b", "nuevo"),
    ("onesimo", "Onésimo", "m", "joven", "tunica", r"\bonesimo\b", "nuevo"),
    ("filemon", "Filemón", "m", "adulto", "tunica", r"\bfilemon\b", "nuevo"),
    ("eutico", "Eutico", "m", "joven", "tunica", r"\beutico\b", "nuevo"),
]

# Papeles sin nombre: (ref, nombre, sexo, edad, ropa, patrón, cantidad). Van después de los nombres propios.
PAPELES: list[tuple[str, str, str, str, str, str, int]] = [
    ("angel", "el ángel", "m", "adulto", "tunica", r"\bangel(?:es)?\b|\bgabriel\b", 1),
    ("rey", "el rey", "m", "adulto", "tunica_real", r"\bel rey\b|\bun rey\b|\brey\b", 1),
    ("reina", "la reina", "f", "adulto", "tunica_real", r"\breina\b", 1),
    ("princesa", "la princesa", "f", "joven", "tunica_real", r"\bprincesa\b|\bnusta\b", 1),
    ("principe", "el príncipe", "m", "joven", "tunica_real", r"\bprincipe\b|\binca\b", 1),
    ("magos", "los sabios de Oriente", "m", "adulto", "tunica_real", r"\bmagos\b|\bsabios\b", 3),
    ("pastores", "los pastores", "m", "adulto", "tunica", r"\bpastores\b", 2),
    ("pastora", "la pastora", "f", "joven", "tunica", r"\bpastoras?\b", 1),
    ("pastor", "el pastor", "m", "adulto", "tunica", r"\b(?:un|el|buen) pastor\b|\bpastorcito\b", 1),
    ("pescadores", "los pescadores", "m", "adulto", "tunica", r"\bpescadores\b|\bcompaneros\b", 2),
    ("sembrador", "el sembrador", "m", "adulto", "tunica", r"\bsembrador\b", 1),
    ("discipulos", "los discípulos", "m", "adulto", "tunica", r"\bdiscipulos\b|\bapostoles\b", 3),
    ("sacerdote", "el sacerdote", "m", "mayor", "tunica", r"\bsacerdotes?\b|\blevitas?\b", 1),
    ("maestros", "los maestros", "m", "mayor", "tunica", r"\bmaestros\b|\bancianos del pueblo\b", 2),
    ("soldados", "los soldados", "m", "adulto", "tunica", r"\bsoldados\b|\bguardias?\b", 2),
    ("marineros", "los marineros", "m", "adulto", "tunica", r"\bmarineros\b", 2),
    ("segadores", "los segadores", "m", "adulto", "tunica", r"\bsegadores\b|\btrabajadores\b|\bcapataz\b", 2),
    ("comerciantes", "los comerciantes", "m", "adulto", "tunica", r"\bcomerciantes\b|\bmercaderes\b", 2),
    ("hermanos", "los hermanos", "m", "joven", "tunica", r"\bhermanos\b", 3),
    ("hermana", "la hermana", "f", "joven", "tunica", r"\bhermana\b", 1),
    ("hermano", "el hermano", "m", "joven", "tunica", r"\bhermano mayor\b|\bsu hermano\b", 1),
    ("ninos", "los niños", "m", "nino", "tunica", r"\bninos\b|\bpequenos\b|\bninitos\b", 3),
    ("nina", "la niña", "f", "nino", "tunica", r"\bnina\b|\bninita\b|\bmuchachita\b", 1),
    ("nino", "el niño", "m", "nino", "tunica", r"\bnino\b|\bninito\b|\bmuchacho\b", 1),
    ("mama", "la mamá", "f", "adulto", "tunica", r"\bmama\b|\bmadre\b|\bmami\b", 1),
    ("papa", "el papá", "m", "adulto", "tunica", r"\bpapa\b|\bpadre\b(?! nuestro)|\bpapi\b", 1),
    ("abuela", "la abuela", "f", "mayor", "tunica", r"\babuel(?:a|ita)\b|\banciana\b", 1),
    ("abuelo", "el abuelo", "m", "mayor", "tunica", r"\babuel(?:o|ito)\b|\banciano\b", 1),
    ("esposa", "la esposa", "f", "adulto", "tunica", r"\besposa\b|\bsu mujer\b", 1),
    ("familia", "la familia", "m", "adulto", "tunica", r"\bfamilias?\b|\bsus hijos\b|\bparientes\b", 3),
    ("amigos", "los amigos", "m", "joven", "tunica", r"\bamigos\b|\bvecinos\b|\bvecinas\b", 2),
    ("mujer", "la mujer", "f", "adulto", "tunica", r"\buna mujer\b|\bla mujer\b|\bseñora\b|\bsenora\b", 1),
    ("gente", "la gente", "m", "adulto", "tunica", r"\bla gente\b|\bmucha gente\b|\bmultitud\b|\bel pueblo\b|\btodo el pueblo\b|\btodos\b(?= (?:comieron|cantaron|salieron|cruzaron))"
     r"|\bpersonas\b|\bhombres\b|\bisraelitas\b|\bisrael\b|\bfilisteos\b|\bpueblos\b|\bnaciones\b|\bhijos de core\b|\bcantores\b|\bartesanos\b|\bsu pueblo\b", 3),
    ("hombre", "el hombre", "m", "adulto", "tunica", r"\bun hombre\b|\bel hombre\b|\bun senor\b|\bel senor\b(?! jesus)|\bcazador\b|\bviajero\b|\bcaminante\b|\bpescador\b|\bcampesino\b|\bagricultor\b", 1),
]
# Quién lleva qué por oficio (pieza 3D, dónde): el pastor con su cayado, el sembrador con su saco.
LLEVA_POR_PAPEL = {"pastor": ("cayado", "mano"), "pastora": ("cayado", "mano"), "pastores": ("cayado", "mano"),
                   "sembrador": ("saco_semillas", "mano"), "pescadores": ("red_pesca", "ambas_manos"),
                   "moises": ("vara", "mano"), "aaron": ("vara", "mano"), "abraham": ("cayado", "mano"), "jacob": ("cayado", "mano")}
# Animales que acompañan a un papel cuando la escena es al aire libre y nadie dijo otra cosa.
ACOMPANAN = {"pastor": ("oveja", 3), "pastora": ("oveja", 3), "pastores": ("oveja", 3), "magos": ("camello", 2), "samaritano": ("burro", 1)}

# ── Animales ─────────────────────────────────────────────────────────────────
# (patrón, id de actor, nombre, pieza quieta de respaldo o None, actor ya existente que lo reemplaza o None, color)
ANIMALES: list[tuple[str, str, str, str | None, str | None, str | None]] = [
    (r"\bgran pez\b|\bpez (?:grande|enorme)\b|\bballenas?\b", "ballena", "el gran pez", None, "delfin", None),
    (r"\bcorder(?:o|os|ito|itos)\b", "oveja", "el corderito", "cordero", "llama", None),
    (r"\bcarneros?\b", "oveja", "el carnero", "carnero", "llama", None),
    (r"\bovej(?:a|as|ita|itas)\b|\brebanos?\b", "oveja", "las ovejas", "oveja", "llama", None),
    (r"\bburr(?:o|a|os|as|ito|ita|itos)\b|\basn(?:o|a|os|as|illa)\b|\bpollino\b|\bsu animal\b", "burro", "el burrito", "burro", "caballo", None),
    (r"\bcamell(?:o|os|ito)\b", "camello", "los camellos", "camello", "caballo", None),
    (r"\bleon(?:es)?\b|\bleonas?\b|\bleoncit(?:o|os)\b", "leon", "los leones", "leon", "gato", None),
    (r"\bpalom(?:a|as|ita|itas)\b|\btortolas?\b", "paloma", "la paloma", "paloma", "pajaro", "#f4f1ea"),
    (r"\bcuerv(?:o|os)\b", "pajaro", "los cuervos", None, None, "#232326"),
    (r"\bgallin(?:a|as|ita)\b|\bgallos?\b|\bpollit(?:o|os)\b|\bpollitos\b", "gallina", "la gallina", "gallina", "pajaro", None),
    (r"\bpat(?:o|os|ito|itos)\b", "pato", "los patitos", "pato_silvestre", "pajaro", None),
    (r"\bconej(?:o|os|ito|itos)\b|\bliebres?\b|\bvizcachas?\b", "conejo", "el conejo", "conejo", "gato", None),
    (r"\bos(?:o|a|os|ito|ita)\b", "oso", "el oso", "oso", "perro", None),
    (r"\bzorr(?:o|a|os|ito|ita)\b", "zorro", "el zorro", "zorro", "perro", None),
    (r"\bran(?:a|as|ita|itas)\b|\bsap(?:o|os|ito)\b", "rana", "la ranita", "rana", "tortuga", None),
    (r"\bcabr(?:a|as|ito|itos|itas)\b|\bchiv(?:o|os|ito)\b", "cabra", "las cabras", "cabra", "llama", None),
    (r"\belefante(?:s|ito)?\b", "elefante", "el elefante", "elefante", "vaca", None),
    (r"\bjirafa(?:s|ita)?\b", "jirafa", "la jirafa", "jirafa", "llama", None),
    (r"\bbeb(?:e|es|ito|ita)\b|\brecien nacido\b", "bebe", "el bebé", None, None, None),
    (r"\bperr(?:o|a|os|ito|itos)\b|\bcachorr(?:o|os)\b", "perro", "el perro", None, None, None),
    (r"\bgat(?:o|a|os|ito|itos)\b", "gato", "el gato", None, None, None),
    (r"\bllamit(?:a|as)\b|\balpac(?:a|as)\b|\bvicun(?:a|as)\b", "llama", "la llamita", None, None, None),
    (r"\bcaball(?:o|os|ito)\b|\byeguas?\b|\bpotr(?:o|os|illo)\b", "caballo", "el caballo", None, None, None),
    (r"\bvac(?:a|as|ita)\b|\bbuey(?:es)?\b|\btor(?:o|os|ito)\b|\bbecerr(?:o|os)\b|\bterner(?:o|os|ito)\b|\bganado\b|\byuntas?\b", "vaca", "el ganado", None, None, None),
    (r"\bcondor(?:es)?\b|\baguilas?\b", "condor", "el cóndor", None, None, None),
    (r"\bpajar(?:o|os|ito|itos)\b|\baves\b|\bave\b|\bgorrion(?:es)?\b|\bgolondrinas?\b|\bpicaflor(?:es)?\b|\bcolibri(?:es)?\b|\bpajaritos\b", "pajaro", "los pajaritos", None, None, None),
    (r"\bmariposas?\b", "mariposa", "las mariposas", None, None, None),
    (r"\bdelfin(?:es)?\b|\bbufeos?\b", "delfin", "el delfín", None, None, None),
    (r"\btortugas?\b|\btortuguita\b", "tortuga", "la tortuga", None, None, None),
    (r"\bpe(?:z|ces|cecitos|cesito)\b|\bpescaditos?\b", "pez", "los peces", None, None, None),
]
# En la Biblia «llama» es fuego («una llama pequeña»): la llama animal solo va en los cuentos andinos.
LLAMA_ANIMAL = r"\bllam(?:a|as)\b(?! de fuego| pequena| encendida| del fuego)"
# Una mención que no es presencia: «creyó en Jesús», «hablaban de Moisés», «en el nombre de…».
MENCION = r"(?:cree|creia|creyo|creyeron|creer|creen|confia|confio|confiaban|ama|aman|amaba|amaban|amar|seguian|nombre|hablaban?|habla|predicaba|predicar|anunciaban?|ensenaba|ensenar|hablar|acerca|recuerda|recordaba|piensa|pensar|como)\s+(?:a|de|en|del|al|sobre)\s+$"
# Lo que nunca se dibuja ni se lista como faltante (cerdos del hijo pródigo, la serpiente del Edén, plagas).
NO_DIBUJAR = r"\bcerd(?:o|os|ito)\b|\bchanch(?:o|os)\b|\bserpientes?\b|\blangostas?\b|\bmoscas?\b|\bpiojos?\b"

# ── Objetos (piezas 3D) ─────────────────────────────────────────────────────
# (patrón, pieza, dónde): dónde = "fondo" | "suelo" | "mano" | "ambas_manos" | "espalda" | None (el del catálogo).
# Sin armas (espada, lanza, honda, arco), sin joyas (anillo, corona en la cabeza) y sin cruces con personas.
OBJETOS: list[tuple[str, str, str | None]] = [
    (r"\barca del pacto\b|\barca de dios\b|\barca del senor\b", "arca_pacto", "suelo"),
    (r"\barca\b(?=.*\b(?:llov|lluvia|aguas|diluvio|flotaba)\b)", "arca_flotando", "fondo"),
    (r"\barca\b|\bbarco enorme\b", "arca_noe", "fondo"),
    (r"\btiendas?\b(?! de)", "tienda_patriarca", "fondo"),
    (r"\btabernaculo\b", "tabernaculo", "fondo"),
    (r"\btinajas?\b", "tinajas_cana", "suelo"),
    (r"\bcantar(?:o|os|ito)\b|\bvasijas?\b", "cantaro", "suelo"),
    (r"\bodres?\b", "odre", "suelo"),
    (r"\brollos?\b|\bpergamin(?:o|os)\b|\bcarta\b|\bescrituras\b|\blibro de la ley\b", "rollo", "mano"),
    (r"\btablas? de (?:piedra|la ley)\b|\bdiez mandamientos\b", "tablas_ley", "ambas_manos"),
    (r"\bbarcas?\b|\bbote\b|\bbarquit(?:o|os)\b", "barca_galilea", "fondo"),
    (r"\bredes\b|\bla red\b|\buna red\b", "red_pesca", "ambas_manos"),
    (r"\bpanes y (?:dos )?pe(?:ces|scaditos)\b|\bcinco panes\b", "panes_peces", "ambas_manos"),
    (r"\bcanast(?:a|as|ita|illa)\b|\bcestas?\b|\bcest(?:o|os)\b", "canasta_moises", "suelo"),
    (r"\bpan(?:es)?\b(?! de cebada)|\bhogazas?\b|\bpanecillos?\b", "hogazas", "suelo"),
    (r"\bpesebre\b", "pesebre", "suelo"),
    (r"\bestablo\b|\bmeson\b", "establo_belen", "fondo"),
    (r"\bestrellas?\b(?=.*\b(?:siguieron|sobre la casa|iba delante|especial|se detuvo)\b)", "estrella_belen", "suelo"),
    (r"\bcayado\b|\bbaston\b", "cayado", "mano"),
    (r"\bvara\b", "vara", "mano"),
    (r"\bpiedras?\b|\bpiedritas?\b", "piedras", "suelo"),
    (r"\brocas?\b|\bpenas?\b", "roca", "suelo"),
    (r"\bpozo\b", "pozo_piedra", "suelo"),
    (r"\bmolino\b", "molino_mano", "suelo"),
    (r"\bhorno\b", "horno_tabun", "suelo"),
    (r"\bespigas?\b|\bgavillas?\b|\bcebada\b|\btrigo\b|\bcosecha\b", "gavillas_pie", "suelo"),
    (r"\bpalmas\b|\bramas de palma\b", "rama_palma", "mano"),
    (r"\brama de olivo\b|\bhojita de olivo\b|\bolivos?\b", "olivo", "fondo"),
    (r"\bsandalias\b", "sandalias", "suelo"),
    (r"\btrono\b", "trono_rey", "suelo"),
    (r"\bmonedas?\b|\bdinero\b|\btalentos\b|\bimpuestos\b", "bolsa_monedas", "mano"),
    (r"\blampar(?:a|as|ita|itas)\b|\bcandelero\b", "lampara_aceite", "mano"),
    (r"\bmuros\b|\bmurallas?\b|\bmuro\b", "muro_piedra", "fondo"),
    (r"\bpuerta de la ciudad\b|\bpuertas de la ciudad\b|\bla puerta de belen\b", "puerta_ciudad", "fondo"),
    (r"\bsepulcro\b|\btumba\b", "sepulcro_vacio", "fondo"),
    (r"\byugo\b", "yugo", "suelo"),
    (r"\barado\b", "arado", "suelo"),
    (r"\bhiguera\b|\bsicomoro\b", "higuera", "fondo"),
    (r"\bpalmeras?\b|\boasis\b", "palmera_datilera", "fondo"),
    (r"\barbol(?:es)?\b|\barbolito\b|\bjardin\b|\bhuerto\b|\beden\b", "arbol", "fondo"),
    (r"\bfogata\b|\bfuego\b|\bbrasas\b|\bhoguera\b|\bzarza\b", "fogata", "suelo"),
    (r"\bzarza\b", "zarza", "suelo"),
    (r"\barco ?iris\b|\barcoiris\b|\bsu arco en las nubes\b", "arcoiris", "fondo"),
    (r"\barpa\b|\blira\b", "lira", "mano"),
    (r"\btrompetas?\b|\bshofar\b|\bcuernos de carnero\b", "shofar", "mano"),
    (r"\blena\b", "haz_lena", "espalda"),
    (r"\buvas?\b|\bvina\b|\bvinedo\b", "canasta_higos_uvas", "suelo"),
    (r"\bsemillas?\b|\bsembrar\b", "saco_semillas", "mano"),
    (r"\blirios?\b|\bflores\b|\bflorecitas\b", "lirio", "suelo"),
    (r"\bcasa\b|\bcasita\b|\bhogar\b", "casa_nazaret", "fondo"),
    (r"\bmesa\b|\bbanquete\b|\bcena\b", "mesa_comedor", "suelo"),
    (r"\bcuna\b|\bcamita\b|\bcama\b", "cuna", "suelo"),
    (r"\btotora\b|\bbalsas?\b", "bote_remos", "fondo"),
]
# Lo que nunca se agrega aunque el texto lo diga: armas, joyas y cruces.
OBJETO_PROHIBIDO = r"\bespadas?\b|\blanzas?\b|\bhonda\b|\bflechas?\b|\banillos?\b|\baretes?\b|\bcollares?\b|\bjoyas?\b|\bpulseras?\b"

# ── Lugares ──────────────────────────────────────────────────────────────────
# (patrón, lugar de la puesta). El primero que calza gana; el orden importa («orilla del mar» antes que «mar»).
LUGARES: list[tuple[str, str]] = [
    (r"\bcasa\b(?! de (?:dios|jehova|oracion))|\bcuarto\b|\bhabitacion\b|\baposento\b|\bcocina\b|\bdentro de la casa\b|\bcamita\b|\bcama\b|\bventana\b|\bmesa\b|\bcarcel\b|\bprision\b", "interior_casa"),
    (r"\borilla del mar\b|\bplaya\b|\bjunto al mar\b|\barena de la playa\b|\bla costa\b", "playa"),
    (r"\bmar de galilea\b|\blago\b|\blaguna\b|\btiticaca\b", "lago"),
    (r"\bel mar\b|\bal mar\b|\boceano\b|\bolas\b|\bnaufragio\b|\balta mar\b|\bun barco\b", "mar"),
    (r"\brio\b|\bjordan\b|\bnilo\b|\barroyo\b|\bjuncos\b|\bfuente\b|\bmanantial\b", "rio"),
    (r"\bdesierto\b|\barena\b|\bdunas\b|\boasis\b|\bsinai\b(?!.*\bmonte\b)", "desierto"),
    (r"\bmonte\b|\bmontana\b|\bcerro\b|\bcolina\b|\bsinai\b|\bcarmelo\b|\bmoriah\b|\bcumbre\b|\bnevado\b|\bandes\b|\bcueva\b|\balturas\b|\bpuna\b|\baltiplano\b|\bsierra\b|\bquebrada\b", "montana"),
    (r"\bciudad\b|\bjerusalen\b|\bjerico\b|\bninive\b|\bbabilonia\b|\begipto\b|\bpalacio\b|\btemplo\b|\bsinagoga\b|\bcalle\b|\bplaza\b|\bmercado\b"
     r"|\bpueblo de\b|\baldea\b|\bnazaret\b|\bbelen\b|\broma\b|\bcorinto\b|\befeso\b|\bdamasco\b|\bpersia\b|\bpuerta\b|\bmurallas?\b|\bposada\b|\bcapernaum\b", "ciudad_antigua"),
    (r"\bcampo\b|\bcampos\b|\bprado\b|\bpastos?\b|\bvalle\b|\bhuerto\b|\bjardin\b|\beden\b|\bvina\b|\bsembr\w*|\bcosecha\b|\bovejas\b|\brebano\b|\bchacra\b|\bbosque\b|\bcamino\b", "campo"),
]
LUGAR_NOMBRE = {"campo": "el campo", "montana": "el monte", "desierto": "el desierto", "mar": "el mar", "playa": "la orilla",
                "rio": "el río", "lago": "el lago", "ciudad_antigua": "la ciudad", "interior_casa": "la casa"}
# Frases tipo para clasificar un lugar con E5 cuando las reglas no dicen nada (vectores.centroides).
PROTO_LUGAR = {
    "campo": ["los pastores cuidaban las ovejas en el campo verde", "trabajaban la tierra y sembraban", "caminaba por el camino entre los campos"],
    "montana": ["subió a lo alto del monte a orar", "en la cima de la montaña", "bajaron del cerro"],
    "desierto": ["caminaron muchos días por el desierto seco", "no había agua en el desierto", "arena y calor por todas partes"],
    "mar": ["el barco navegaba en alta mar", "las olas del mar", "una tormenta en el mar"],
    "playa": ["en la orilla del mar", "pescadores en la playa con sus redes", "la arena junto al agua"],
    "rio": ["junto al río", "bajaron al agua del río", "a la orilla del arroyo"],
    "ciudad_antigua": ["en la ciudad había mucha gente", "llegaron a la ciudad y al palacio del rey", "en el templo de Jerusalén"],
    "interior_casa": ["dentro de la casa, junto a la mesa", "en su cuarto, de noche", "la familia comía en casa"],
}

# ── Gestos (personas) y conductas (animales) ────────────────────────────────
GESTOS = ("camina", "mira", "habla", "abraza", "carga", "senala", "ora", "levanta_brazos", "duerme")
CONDUCTAS = ("camina", "corre", "mira", "duerme", "come", "vuela", "nada")
# (patrón de verbo, gesto). Se busca primero cerca del nombre de cada personaje y después en toda la parte.
VERBOS_GESTO: list[tuple[str, str]] = [
    (r"\bse arrodill\w*|\bde rodillas\b|\bor(?:o|aba|aban|ando|ar|aron)\b|\brez\w+|\badoro\b|\badorar\b|\bdio gracias\b|\bdieron gracias\b|\bdar gracias\b|\bbendij\w*|\bbendec\w*|\bclamo\b|\bruega\b|\brogar\b|\bpidio a dios\b", "ora"),
    (r"\babraz\w*|\bbeso\b|\bla beso\b|\blo beso\b", "abraza"),
    (r"\blevant\w* (?:los|sus) brazos\b|\balz\w* (?:las|sus) manos\b|\bcelebr\w*|\bcantar\w*|\bcant(?:o|aron|aban)\b|\bdanz\w*|\bbail\w*|\bgrit\w* de alegria\b|\bse alegr\w*|\balegrense\b|\bvictoria\b|\bfeliz\b", "levanta_brazos"),
    (r"\bsenal\w*|\bmostr\w*|\bapunt\w*|\bextendio su mano\b|\bextendio la mano\b", "senala"),
    (r"\bcarg\w*|\bllev(?:o|aba|aron|aban)\b|\ben (?:sus )?brazos\b|\bsostenia\b|\btrajo\b|\btraia\b|\bsubio a su animal\b|\btomo (?:los|el|la|sus)\b", "carga"),
    (r"\bdurm\w*|\bdormi\w*|\bse acost\w*|\bsono\b|\bsueno\b|\bdescans\w*", "duerme"),
    (r"\bdij(?:o|eron)\b|\bhabl\w*|\bpregunt\w*|\brespond\w*|\bcont(?:o|aron|aba)\b|\bexplic\w*|\bensen\w*|\bllam(?:o|aron)\b|\banunci\w*|\bpredic\w*|\binvit\w*|\bescrib\w*|\bpidio\b|\bpidieron\b|\bsaludo\b", "habla"),
    (r"\bcamin\w*|\bviaj\w*|\bsali(?:o|eron)\b|\blleg(?:o|aron)\b|\bsubi(?:o|eron)\b|\bbaj(?:o|aron)\b|\bcruz(?:o|aron|aban)\b|\bfue\b|\bfueron\b|\biba\b|\biban\b|\bvolvi(?:o|eron)\b|\bsigui\w*|\bcorri\w*|\bbusc\w*|\bmarch\w*|\bhuy\w*|\bvuelt", "camina"),
    (r"\bmir\w*|\bvi(?:o|eron)\b|\bobserv\w*|\bcontempl\w*|\bescuch\w*|\besper\w*|\boy(?:o|eron)\b|\bse admir\w*", "mira"),
]
# Gesto de la persona → acción de la escena 3D (gramatica.ACCIONES) y de cine (CINE.md), mientras el 3D no tenga
# el gesto propio. La puesta guarda el gesto pedido; el 3D usa «accion» hasta que sepa hacerlo.
GESTO_ACCION = {"camina": "caminar", "mira": "esperar", "habla": "esperar", "abraza": "esperar", "carga": "esperar",
                "senala": "esperar", "ora": "esperar", "levanta_brazos": "saludar", "duerme": "dormir"}
GESTO_CINE = {"camina": "entrar_caminando", "mira": "escuchar", "habla": "hablar", "abraza": "asentir", "carga": "escuchar",
              "senala": "senalar", "ora": "pensar", "levanta_brazos": "celebrar", "duerme": "escuchar"}
CONDUCTA_ACCION = {"camina": "caminar", "corre": "correr", "mira": "esperar", "duerme": "dormir", "come": "comer",
                   "vuela": "volar", "nada": "nadar"}
VERBOS_CONDUCTA: list[tuple[str, str]] = [
    (r"\bvol(?:o|aba|aron|ando|ar)\b|\bvuel(?:a|an)\b|\bplane\w*", "vuela"),
    (r"\bnad(?:aba|aban|ando|ar|o|aron|an)\b|\bnadando\b|\bchapote\w*", "nada"),
    (r"\bcorri\w*|\bcorr(?:e|en|er)\b|\bsalt\w*|\bcarrera\b", "corre"),
    (r"\bcom(?:e|en|io|ian|er)\b|\bpast\w*|\bmordisque\w*", "come"),
    (r"\bdurm\w*|\bdormi\w*|\bdescans\w*|\bacurruc\w*", "duerme"),
    (r"\bcamin\w*|\bllegaron\b|\bentraron\b|\bsalieron\b|\bbaj\w*|\bsub\w*|\bviaj\w*", "camina"),
]

# ── Hora y clima ─────────────────────────────────────────────────────────────
HORAS: list[tuple[str, str]] = [
    (r"\bde noche\b|\bnoche\b|\bnoches\b|\bmedianoche\b|\bestrellas\b|\bluna\b|\boscur\w*|\bdorm\w*|\bsono\b|\bsueno\b|\bbuenas noches\b|\bse acost\w*", "noche"),
    (r"\bamanec\w*|\bmadrugada\b|\bal alba\b|\btemprano\b|\bmanana siguiente\b|\bsalio el sol\b|\bprimeros rayos\b", "amanecer"),
    (r"\batardec\w*|\bal caer la tarde\b|\bpuesta del sol\b|\banochec\w*|\bse hizo tarde\b|\besa tarde\b|\bla tarde\b", "atardecer"),
]
CLIMAS: list[tuple[str, str]] = [
    (r"\bpasad[oa] la (?:tormenta|lluvia)\b|\bdespues de(?:l| la) (?:tormenta|lluvia|diluvio)\b|\bquedo en calma\b|\bdejo de llover\b|\bse calmo\b|\bsalio el sol\b|\bbajaron las aguas\b", "despejado"),
    (r"\btormenta\b|\btempestad\b|\brelampag\w*|\btruen\w*|\bolas entraban\b", "tormenta"),
    (r"\bllov\w*|\blluvia\w*|\bdiluvio\b|\baguacero\b|\bllueve\b", "lluvia"),
    (r"\bniebla\b|\bneblina\b|\bnube\b(?= de dia)", "niebla"),
    (r"\bnev\w*|\bnieve\b|\bgranizo\b", "nevando"),
    (r"\bviento\b|\bventarron\b|\bbrisa fuerte\b", "viento"),
]
# «Imagina que…», «hoy», «en tu escuela»: la parte habla de la vida del niño de hoy, con ropa moderna.
HOY = r"\balguna vez\b|\bhas visto\b|\bimagina\b|\bhoy en dia\b|\btu escuela\b|\btu casa\b|\btus amigos\b|\btu mama\b|\btu papa\b|\bjuguetes?\b|\bpantalla\b|\bcelular\b|\bcolegio\b|\btu familia\b|\bpiensa en ti\b"

# Tonos de túnica (tela teñida con lo que había: tierra, lino, índigo) y de ropa de rey. Ropa moderna, alegre.
TONOS_TUNICA = ["#8b5e3c", "#c2a878", "#6b7f5a", "#5d6e8a", "#a0522d", "#d8c9a7", "#7a6a8f", "#b5651d", "#e8dcc2", "#4f6d7a", "#9c6b4f", "#6e5a3a"]
TONOS_REAL = ["#5b2a86", "#8e1f2f", "#1f3f8e", "#7a4f9a", "#a0262e"]
TONOS_MODERNA = ["#d9472b", "#2b6cd9", "#f2c14e", "#27ae60", "#8e44ad", "#e67e22", "#16a085", "#c0392b"]
# Colores fijos de la tradición de las ilustraciones para niños.
COLOR_FIJO = {"jesus": "#f1ebdd", "maria": "#3d6fa8", "angel": "#f7f3ea", "jose": "#c0392b", "juan_bautista": "#8b6a43",
              "magdalena": "#9b4d6a", "noe": "#8b6a4a", "moises": "#a8743e", "david": "#c97b3a", "ester": "#6a3d9a"}
