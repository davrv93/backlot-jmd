"""Puesta en escena escrita a mano para las 40 historias bíblicas más conocidas (y algunos cuentos).

Cada toma es una línea:  «lugar[/hora][/clima] | personas | animales | objetos | cámara»

- lugar: campo, montana, desierto, mar, playa, rio, lago, ciudad_antigua, interior_casa. Sin hora, la variación puede
  elegirla (día, amanecer, atardecer); con hora, queda fija porque el texto la dice.
- personas: «ref[*n][:gesto]» (ref del léxico de puesta_datos o del «reparto» de la historia). Gestos: camina, mira,
  habla, abraza, carga, senala, ora, levanta_brazos, duerme. Un ref terminado en «_hoy» es un niño de hoy (ropa moderna).
- animales: «tipo[*n][:conducta]» (oveja, cordero, carnero, cuervo, burro, camello, leon, paloma, ballena…). Conductas:
  camina, corre, mira, duerme, come, vuela, nada.
- objetos: «pieza[*n][@fondo|@suelo|@ref|@ref.espalda|@ref.ambas]» (ids de assets/js/piezas). Una barca en el agua
  quiere decir que la gente va en la barca.
- cámara: lateral, persecucion, frente, cenital, general, orbita (vacío: la decide la puesta).

Reglas: la violencia no se ve (Goliat cae fuera de cuadro y lo que se ve es la alegría; los leones duermen; en el
diluvio, el arca bajo la lluvia sin nadie en el agua; nadie con espada, lanza ni honda), ni cerdos, ni joyas, ni
serpiente. «Vino» en Caná se queda como está: la narración es la de la historia.
"""

from __future__ import annotations

import random
import re

from backlot.local.recetario import puesta_datos as D

R_ESPOSA_NOE = {"esposa_noe": ("la esposa de Noé", "f", "mayor", "tunica"), "hijos_noe": ("los hijos de Noé", "m", "adulto", "tunica", 2)}

CURADAS: dict[str, dict] = {
    "biblia-la-creacion-en-seis-dias": {"tomas": [
        "mar/amanecer | | | | general",
        "campo | | | arbol@fondo olivo@fondo lirio*3 | general",
        "mar/atardecer | | pez*3:nada pajaro*3:vuela | | lateral",
        "campo | adan:mira eva:mira | oveja*2:come leon:duerme | arbol@fondo | general",
        "campo/atardecer | adan:levanta_brazos eva:levanta_brazos | caballo:come | arbol@fondo lirio*3 | orbita"]},
    "biblia-adan-y-eva-en-el-eden": {"tomas": [
        "campo | adan:mira | | arbol@fondo lirio*3 | frente",
        "campo | adan:senala eva:mira | oveja*2:come caballo:come | arbol@fondo | general",
        "campo | adan:habla eva:mira | | arbol@fondo higuera@fondo | frente",
        "campo/atardecer | eva:mira adan:mira | | arbol@fondo | general",
        "campo/atardecer | adan:ora eva:ora | | arbol@fondo | general"]},
    "biblia-adan-pone-nombre-a-los-animales": {"tomas": [
        "campo | adan:mira | | arbol@fondo | frente",
        "campo | adan:mira | caballo:camina pajaro*3:vuela | arbol@fondo | general",
        "campo | adan:senala | oveja*2:come conejo:mira | arbol@fondo | general",
        "campo/atardecer | adan:levanta_brazos | vaca*2:come elefante:camina | arbol@fondo | general",
        "campo/atardecer | adan:mira | perro:mira | arbol@fondo | frente"]},
    "biblia-noe-y-el-arca": {"reparto": R_ESPOSA_NOE, "tomas": [
        "campo | noe:ora | | arca_noe@fondo | frente",
        "campo | noe:carga hijos_noe*2:camina | oveja*2:camina caballo*2:camina | arca_noe@fondo haz_lena@noe.espalda | general",
        "mar/dia/lluvia | | paloma*2:vuela | arca_flotando@fondo | general",
        "mar/amanecer | | paloma:vuela | arca_flotando@fondo | persecucion",
        "montana | noe:ora esposa_noe:ora hijos_noe*2:mira | oveja*2:come | arca_noe@fondo arcoiris@fondo | general"]},
    "biblia-el-arcoiris-de-la-promesa": {"reparto": R_ESPOSA_NOE, "tomas": [
        "montana | noe:camina esposa_noe:camina hijos_noe*2:camina | oveja*2:camina | arca_noe@fondo | lateral",
        "montana | noe:ora esposa_noe:ora | | arca_noe@fondo | frente",
        "montana/atardecer | noe:levanta_brazos esposa_noe:mira | paloma:vuela | arcoiris@fondo arca_noe@fondo | general",
        "campo/dia | nina_hoy:senala | | arcoiris@fondo | frente"]},
    "biblia-abraham-y-las-estrellas": {"tomas": [
        "desierto | abraham:mira | | tienda_patriarca@fondo palmera_datilera@fondo | frente",
        "desierto | abraham:camina sara:camina | camello*2:camina oveja*2:camina | cayado@abraham | lateral",
        "desierto/noche | abraham:camina sara:mira | | tienda_patriarca@fondo | general",
        "desierto/noche | abraham:senala | | tienda_patriarca@fondo | orbita",
        "desierto/noche | abraham:ora | camello:duerme | tienda_patriarca@fondo | frente"]},
    "biblia-dios-proveera-en-el-monte-moriah": {"tomas": [
        "desierto | abraham:habla | | tienda_patriarca@fondo | frente",
        "desierto/amanecer | abraham:camina isaac:camina | burro:camina | cayado@abraham | lateral",
        "montana | isaac:carga abraham:camina | | haz_lena@isaac.espalda cayado@abraham | lateral",
        "montana | abraham:habla isaac:mira | | haz_lena@isaac.espalda | frente",
        "montana | abraham:mira isaac:mira | carnero:mira | roca zarza | general",
        "montana/atardecer | abraham:abraza isaac:abraza | carnero:come | roca | frente"]},
    "biblia-jose-y-su-tunica-de-colores": {"reparto": {"jose": ("José", "m", "joven", "tunica"), "jacob": ("Jacob", "m", "mayor", "tunica")}, "tomas": [
        "campo | jacob:abraza jose:levanta_brazos hermanos*2:mira | oveja*2:come | casa_nazaret@fondo | general",
        "campo/noche | jose:duerme | | | general",
        "desierto | jose:camina comerciantes*2:camina | camello*2:camina | | lateral",
        "desierto/atardecer | jose:ora | | palmera_datilera@fondo | frente"]},
    "biblia-jose-perdona-a-sus-hermanos": {"reparto": {"jose": ("José", "m", "adulto", "tunica_real"), "jacob": ("Jacob", "m", "mayor", "tunica")}, "tomas": [
        "desierto | hermanos*3:camina | burro*2:camina | | lateral",
        "ciudad_antigua | jose:habla hermanos*3:mira | | casa_piedra_antigua@fondo palmera_datilera@fondo | general",
        "ciudad_antigua | jose:mira hermanos*3:mira | | casa_piedra_antigua@fondo | frente",
        "ciudad_antigua | jose:habla hermanos*3:mira | | puerta_ciudad@fondo | frente",
        "ciudad_antigua/atardecer | jose:abraza jacob:abraza hermanos*3:levanta_brazos | | palmera_datilera@fondo | general"]},
    "biblia-moises-en-la-canastita-del-rio": {"reparto": {
        "mama_moises": ("Jocabed, la mamá", "f", "adulto", "tunica"), "miriam": ("María, la hermana", "f", "nino", "tunica"),
        "hija_faraon": ("la hija del faraón", "f", "joven", "tunica_real"), "moises": ("el bebé Moisés", "m", "bebe", "tunica")}, "tomas": [
        "interior_casa/noche | mama_moises:carga moises | | casa_nazaret@fondo lampara_aceite@suelo | frente",
        "rio | mama_moises:carga moises | | canasta_moises palmera_datilera@fondo | lateral",
        "rio | miriam:mira | | canasta_moises palmera_datilera@fondo | frente",
        "rio | hija_faraon:carga moises miriam:mira | | canasta_moises palmera_datilera@fondo | general",
        "rio/atardecer | mama_moises:abraza miriam:levanta_brazos hija_faraon:mira | | canasta_moises | general"]},
    "biblia-moises-y-la-zarza": {"tomas": [
        "desierto | moises:camina | oveja*3:camina | vara@moises | lateral",
        "montana | moises:mira | | zarza fogata | frente",
        "montana | moises:ora | | zarza fogata sandalias | frente",
        "montana | moises:habla | | zarza fogata vara@moises | frente",
        "desierto/atardecer | moises:camina aaron:camina | | vara@moises | lateral"]},
    "biblia-el-paso-del-mar-rojo": {"tomas": [
        "desierto | moises:camina gente*3:camina | oveja*2:camina | vara@moises | lateral",
        "playa/atardecer | gente*3:mira moises:mira | | | general",
        "playa/atardecer | moises:habla gente*3:mira | | vara@moises | frente",
        "playa/noche/viento | moises:senala | | vara@moises | general",
        "desierto/amanecer | moises:levanta_brazos gente*3:levanta_brazos | | | general"]},
    "biblia-josue-y-los-muros-de-jerico": {"tomas": [
        "ciudad_antigua | josue:mira | | muro_piedra@fondo puerta_ciudad@fondo | general",
        "ciudad_antigua | josue:habla gente*3:mira | | muro_piedra@fondo | frente",
        "ciudad_antigua | sacerdote*2:camina gente*3:camina | | shofar@sacerdote muro_piedra@fondo | lateral",
        "ciudad_antigua/atardecer | josue:levanta_brazos gente*3:levanta_brazos | | shofar@josue | general"]},
    "biblia-rut-y-noemi": {"reparto": {"obed": ("el bebé Obed", "m", "bebe", "tunica")}, "tomas": [
        "desierto | noemi:camina rut:camina | | | lateral",
        "desierto/atardecer | rut:abraza noemi:abraza | | | frente",
        "campo | rut:carga | | gavillas_pie*2 | lateral",
        "campo | booz:senala rut:mira segadores*2:mira | | gavillas_pie*2 | general",
        "ciudad_antigua | noemi:carga obed rut:levanta_brazos booz:mira | | casa_piedra_antigua@fondo | general"]},
    "biblia-rut-recoge-espigas-en-el-campo-de-booz": {"tomas": [
        "ciudad_antigua | rut:habla noemi:mira | | casa_piedra_antigua@fondo | frente",
        "campo | rut:carga segadores*2:camina | | gavillas_pie*2 | lateral",
        "campo | rut:carga | | gavillas_pie*2 olivo@fondo | lateral",
        "campo | booz:levanta_brazos segadores*2:levanta_brazos | | gavillas_pie*2 | general",
        "campo/atardecer | booz:senala segadores:habla rut:carga | | gavillas_pie*2 | general"]},
    "biblia-dios-llama-a-samuel": {"reparto": {"samuel": ("Samuel", "m", "nino", "tunica")}, "tomas": [
        "interior_casa/noche | samuel:duerme | | lampara_aceite@suelo casa_nazaret@fondo | general",
        "interior_casa/noche | samuel:camina eli:habla | | lampara_aceite@suelo | frente",
        "interior_casa/noche | eli:habla samuel:mira | | lampara_aceite@suelo | frente",
        "interior_casa/noche | eli:senala samuel:mira | | lampara_aceite@suelo | frente",
        "interior_casa/amanecer | samuel:ora | | lampara_aceite@suelo | frente"]},
    "biblia-david-el-pastorcito-elegido": {"reparto": {"david": ("David", "m", "nino", "tunica"), "samuel": ("Samuel", "m", "mayor", "tunica")}, "tomas": [
        "ciudad_antigua | samuel:camina | | cayado@samuel casa_piedra_antigua@fondo | lateral",
        "ciudad_antigua | samuel:mira isai:habla hermanos*3:mira | | casa_piedra_antigua@fondo | general",
        "campo | david:mira | oveja*3:come | cayado@david olivo@fondo | general",
        "ciudad_antigua | samuel:habla david:ora isai:mira | | casa_piedra_antigua@fondo | frente",
        "campo/atardecer | david:mira | oveja*3:come | lira@david olivo@fondo | lateral"]},
    "biblia-david-y-goliat": {"reparto": {"david": ("David", "m", "nino", "tunica")}, "tomas": [
        "campo | goliat:habla soldados*2:mira | | muro_piedra@fondo | general",
        "campo | david:camina | burro:camina | canasta_pan@david | lateral",
        "campo | david:mira saul:habla | | | frente",
        "rio | david:carga | | piedras | frente",
        "campo | david:levanta_brazos soldados*2:levanta_brazos | oveja*2:come | | general"]},
    "biblia-elias-y-los-cuervos": {"tomas": [
        "ciudad_antigua | elias:habla rey:mira | | casa_piedra_antigua@fondo | frente",
        "rio | elias:camina | | roca | lateral",
        "rio/amanecer | elias:mira | cuervo*2:vuela | hogazas roca | general",
        "rio/atardecer | elias:ora | cuervo*2:vuela | hogazas | frente"]},
    "biblia-daniel-en-el-foso-de-los-leones": {"reparto": {"daniel": ("Daniel", "m", "adulto", "tunica")}, "tomas": [
        "ciudad_antigua | daniel:habla dario:mira | | puerta_ciudad@fondo palmera_datilera@fondo | frente",
        "ciudad_antigua | dario:habla soldados*2:mira | | trono_rey | general",
        "interior_casa | daniel:ora | | lampara_aceite@suelo casa_piedra_antigua@fondo | frente",
        "montana/noche | daniel:ora | leon*2:duerme | roca | general",
        "montana/amanecer | daniel:levanta_brazos dario:levanta_brazos | leon*2:duerme | roca | general"]},
    "biblia-jonas-y-el-gran-pez": {"tomas": [
        "playa | jonas:camina | | barca_vela@fondo | lateral",
        "mar/noche/tormenta | jonas:duerme marineros*2:mira | | barca_galilea | general",
        "mar/tormenta | jonas:habla marineros*2:mira | | barca_galilea | general",
        "mar/noche | | ballena:nada | | lateral",
        "playa/amanecer | jonas:levanta_brazos | | | general"]},
    "biblia-ester-la-reina-valiente": {"reparto": {"aman": ("Amán", "m", "adulto", "tunica_real"), "rey": ("el rey", "m", "adulto", "tunica_real")}, "tomas": [
        "ciudad_antigua | ester:mira mardoqueo:habla | | palmera_datilera@fondo casa_piedra_antigua@fondo | frente",
        "ciudad_antigua | rey:mira aman:habla | | trono_rey | general",
        "ciudad_antigua | mardoqueo:habla ester:mira | | casa_piedra_antigua@fondo | frente",
        "interior_casa/noche | ester:ora | | lampara_aceite@suelo | frente",
        "ciudad_antigua | ester:habla rey:senala | | trono_rey palmera_datilera@fondo | general"]},
    "biblia-el-nacimiento-de-jesus": {"reparto": {"jesus": ("el niño Jesús", "m", "bebe", "tunica")}, "tomas": [
        "desierto | jose_nt:camina maria:camina | burro:camina | cayado@jose_nt | lateral",
        "ciudad_antigua/atardecer | jose_nt:habla maria:mira | burro:mira | casa_piedra_antigua@fondo | general",
        "campo/noche | maria:carga jesus jose_nt:mira | burro:duerme | establo_belen@fondo estrella_belen | general",
        "campo/noche | maria:mira jose_nt:mira | burro:duerme vaca:duerme | pesebre establo_belen@fondo estrella_belen | general",
        "campo/noche | maria:ora jose_nt:ora | oveja*2:duerme | pesebre establo_belen@fondo estrella_belen | orbita"]},
    "biblia-los-pastores-y-los-angeles": {"reparto": {"jesus": ("el niño Jesús", "m", "bebe", "tunica")}, "tomas": [
        "campo/noche | pastores*2:mira | oveja*3:duerme | fogata cayado@pastores | general",
        "campo/noche | angel:habla pastores*2:mira | oveja*3:duerme | fogata | general",
        "campo/noche | angel:senala pastores*2:mira | oveja*2:duerme | fogata | frente",
        "campo/noche | angel*3:levanta_brazos pastores*2:mira | | fogata | general",
        "campo/noche | pastores*2:camina maria:mira jose_nt:mira | | pesebre establo_belen@fondo estrella_belen | general"]},
    "biblia-los-magos-siguen-la-estrella": {"reparto": {"jesus": ("el niño Jesús", "m", "bebe", "tunica")}, "tomas": [
        "desierto/noche | magos*3:senala | camello*2:mira | estrella_belen | general",
        "ciudad_antigua | magos*3:habla | camello*2:camina | puerta_ciudad@fondo | general",
        "desierto/noche | magos*3:camina | camello*2:camina | estrella_belen | lateral",
        "interior_casa/noche | magos*3:ora maria:carga jesus | | casa_nazaret@fondo estrella_belen bolsa_monedas | general",
        "desierto/amanecer | magos*3:camina | camello*2:camina | | lateral"]},
    "biblia-jesus-a-los-doce-anos-en-el-templo": {"reparto": {"jesus": ("Jesús", "m", "nino", "tunica")}, "tomas": [
        "desierto | jose_nt:camina maria:camina jesus:camina | burro:camina | | lateral",
        "desierto/atardecer | maria:mira jose_nt:habla | | | frente",
        "ciudad_antigua | jesus:habla maestros*2:mira | | rollo@maestros puerta_ciudad@fondo | general",
        "ciudad_antigua | jesus:habla maria:mira jose_nt:mira | | rollo@jesus | frente",
        "interior_casa/atardecer | jesus:carga jose_nt:mira maria:mira | | casa_nazaret@fondo haz_lena@jesus.espalda | general"]},
    "biblia-juan-el-bautista-y-el-bautismo": {"reparto": {"juan_bebe": ("el bebé Juan", "m", "bebe", "tunica")}, "tomas": [
        "interior_casa | elisabet:carga juan_bebe zacarias:levanta_brazos | | casa_nazaret@fondo | frente",
        "desierto | juan_bautista:camina | camello:mira | palmera_datilera@fondo | lateral",
        "rio | juan_bautista:habla gente*3:mira | | palmera_datilera@fondo | general",
        "rio | jesus:camina juan_bautista:habla | | | frente",
        "rio | jesus:ora juan_bautista:mira | paloma:vuela | | general"]},
    "biblia-jesus-en-la-boda-de-cana": {"reparto": {"sirvientes": ("los que servían", "m", "joven", "tunica", 2)}, "tomas": [
        "ciudad_antigua | jesus:camina maria:camina discipulos*2:camina | | casa_piedra_antigua@fondo | lateral",
        "interior_casa/atardecer | maria:habla jesus:mira | | tinajas_cana mesa_ultima_cena | frente",
        "interior_casa/atardecer | maria:senala sirvientes*2:mira | | tinajas_cana | frente",
        "interior_casa/atardecer | sirvientes*2:carga jesus:senala | | tinajas_cana cantaro@sirvientes | general",
        "interior_casa/noche | jesus:mira gente*3:levanta_brazos | | tinajas_cana mesa_ultima_cena | general"]},
    "biblia-jesus-calma-la-tormenta": {"tomas": [
        "lago/atardecer | jesus:duerme discipulos*2:mira | | barca_galilea | lateral",
        "lago/atardecer/tormenta | discipulos*2:mira jesus:duerme | | barca_galilea | general",
        "lago/atardecer/tormenta | discipulos*2:habla jesus:duerme | | barca_galilea | frente",
        "lago/atardecer | jesus:levanta_brazos discipulos*2:mira | | barca_galilea | general",
        "lago/noche | discipulos*2:habla jesus:mira | | barca_galilea | lateral"]},
    "biblia-los-panes-y-peces-del-nino": {"tomas": [
        "montana/atardecer | jesus:camina gente*3:camina discipulos*2:camina | | olivo@fondo | lateral",
        "montana/atardecer | andres:habla nino:carga | | panes_peces@nino | frente",
        "montana/atardecer | jesus:ora nino:mira gente*3:mira | | panes_peces@jesus | general",
        "montana/atardecer | discipulos*2:carga gente*3:levanta_brazos | | canasta_pan@discipulos hogazas | general",
        "montana/atardecer | nino:levanta_brazos jesus:mira | | canasta_pan*5 | general"]},
    "biblia-zaqueo-y-el-arbol-sicomoro": {"tomas": [
        "ciudad_antigua | zaqueo:habla gente*2:mira | | bolsa_monedas@zaqueo casa_piedra_antigua@fondo | frente",
        "ciudad_antigua | zaqueo:camina gente*3:camina | | higuera@fondo | lateral",
        "ciudad_antigua | jesus:senala zaqueo:mira | | higuera@fondo | frente",
        "interior_casa | zaqueo:levanta_brazos jesus:mira | | bolsa_monedas casa_piedra_antigua@fondo mesa_ultima_cena | general",
        "ciudad_antigua/atardecer | jesus:habla zaqueo:mira discipulos*2:mira | | casa_piedra_antigua@fondo | general"]},
    "biblia-el-buen-samaritano": {"reparto": {"herido": ("el viajero", "m", "adulto", "tunica")}, "tomas": [
        "desierto | herido:camina | | roca | lateral",
        "desierto | herido:duerme sacerdote:camina | | roca | general",
        "desierto | samaritano:camina | burro:camina | | lateral",
        "ciudad_antigua/atardecer | samaritano:carga herido:mira | burro:mira | casa_piedra_antigua@fondo odre | general",
        "campo | jesus:habla gente*2:mira | | olivo@fondo | frente"]},
    "biblia-el-hijo-prodigo-vuelve-a-casa": {"reparto": {"hijo_prodigo": ("el hijo menor", "m", "joven", "tunica"),
                                                         "padre_prodigo": ("el papá", "m", "mayor", "tunica")}, "tomas": [
        "campo | hijo_prodigo:habla padre_prodigo:mira | | casa_nazaret@fondo bolsa_monedas@hijo_prodigo | frente",
        "campo/atardecer | hijo_prodigo:mira | | arbol_seco@fondo | general",
        "campo/atardecer | hijo_prodigo:ora | | arbol_seco@fondo | frente",
        "campo | padre_prodigo:abraza hijo_prodigo:abraza | | casa_nazaret@fondo | frente",
        "campo/atardecer | padre_prodigo:levanta_brazos hijo_prodigo:mira amigos*2:levanta_brazos | | casa_nazaret@fondo sandalias | general"]},
    "biblia-la-oveja-perdida": {"tomas": [
        "campo | pastor:mira | oveja*5:come | cayado@pastor | general",
        "montana | pastor:camina | | cayado@pastor roca | lateral",
        "montana | pastor:mira | cordero:mira | roca zarza | frente",
        "campo | pastor:carga amigos*2:levanta_brazos | oveja*3:come | cordero@pastor.espalda | general",
        "campo/atardecer | jesus:habla gente*2:mira | oveja*2:come | | frente"]},
    "biblia-el-sembrador-sale-a-sembrar": {"tomas": [
        "playa | jesus:habla gente*3:mira | | barca_galilea@fondo | general",
        "campo | sembrador:camina | pajaro*3:vuela | saco_semillas@sembrador | lateral",
        "campo | sembrador:camina | | piedras roca saco_semillas@sembrador | lateral",
        "campo | sembrador:mira | | zarza saco_semillas@sembrador | general",
        "campo/atardecer | sembrador:levanta_brazos | | trigal*3 | general"]},
    "biblia-jesus-bendice-a-los-ninos": {"tomas": [
        "campo | mama:camina ninos*3:camina | | olivo@fondo | lateral",
        "campo | discipulos*2:habla mama:mira ninos*2:mira | | olivo@fondo | general",
        "campo | jesus:habla discipulos*2:mira | | olivo@fondo | frente",
        "campo | jesus:habla ninos*3:mira | | olivo@fondo | general",
        "campo/atardecer | jesus:abraza ninos*3:abraza | | olivo@fondo | frente"]},
    "biblia-la-pesca-milagrosa-de-pedro": {"tomas": [
        "lago/amanecer | pedro:mira pescadores*2:mira | | barca_galilea red_pesca | lateral",
        "playa/amanecer | jesus:habla pedro:mira | | barca_galilea@fondo | frente",
        "lago | pedro:habla jesus:mira | | barca_galilea | general",
        "lago | pedro:carga pescadores*2:levanta_brazos | pez*3:nada | barca_galilea red_pesca | general",
        "playa | jesus:habla pedro:ora | | barca_galilea@fondo red_tendida | frente"]},
    "biblia-la-hija-de-jairo-despierta": {"tomas": [
        "interior_casa | jairo:mira hija_jairo:duerme | | casa_nazaret@fondo | frente",
        "ciudad_antigua | jairo:ora jesus:mira | | casa_piedra_antigua@fondo | frente",
        "ciudad_antigua | jesus:habla jairo:mira gente*2:mira | | casa_piedra_antigua@fondo | general",
        "interior_casa | jesus:habla jairo:mira | | casa_nazaret@fondo | frente",
        "interior_casa | hija_jairo:camina jesus:mira jairo:levanta_brazos | | casa_nazaret@fondo hogazas | general"]},
    "biblia-maria-magdalena-y-jesus-resucitado": {"tomas": [
        "campo/amanecer | magdalena:camina | | sepulcro_vacio@fondo olivo@fondo | lateral",
        "campo/amanecer | magdalena:mira | | sepulcro_vacio@fondo | frente",
        "campo/amanecer | jesus:habla magdalena:mira | | olivo@fondo lirio*3 | frente",
        "campo/amanecer | jesus:habla magdalena:levanta_brazos | | olivo@fondo lirio*3 | frente",
        "ciudad_antigua | magdalena:habla discipulos*3:mira | | casa_piedra_antigua@fondo | general"]},
    "biblia-david-y-jonatan-amigos-fieles": {"reparto": {"david": ("David", "m", "joven", "tunica")}, "tomas": [
        "ciudad_antigua | david:abraza jonatan:abraza | | casa_piedra_antigua@fondo | frente",
        "ciudad_antigua | jonatan:carga david:mira | | | frente",
        "ciudad_antigua | jonatan:habla saul:mira | | trono_rey | general",
        "campo | jonatan:senala nino:mira | | roca | general",
        "campo/atardecer | david:abraza jonatan:abraza | | olivo@fondo | frente"]},
    # Cuentos (ropa moderna o andina, según el cuento).
    "la-llama-que-contaba-estrellas": {"tomas": [
        "montana/noche | | llama:mira | roca | general",
        "montana/noche | | llama*2:mira | roca | frente",
        "montana/noche | | llama*2:mira | | orbita",
        "montana/noche/viento | | llama*2:duerme | roca | general",
        "montana/noche | | llama*2:duerme | | frente"]},
    "la-luna-sobre-el-lago-titicaca": {"tomas": [
        "lago/noche | | pez*3:nada | bote_remos@fondo | general",
        "lago/noche | | pato*2:nada | bote_remos@fondo | lateral",
        "lago/noche | | pez*2:duerme | | general",
        "campo/noche | | llama*2:duerme | bote_remos@fondo | general",
        "campo/noche | | llama:duerme | | frente"]},
}
def _fila_animal(clave: str) -> dict | None:
    from backlot.local.recetario.puesta import fila_animal
    return fila_animal(clave)


def _ref_lexico(ref: str) -> tuple | None:
    for r, nom, s, e, ropa, _, _ in D.PERSONAJES:
        if r == ref:
            return nom, s, e, ropa, 1
    for r, nom, s, e, ropa, _, n in D.PAPELES:
        if r == ref:
            return nom, s, e, ropa, n
    return None


def _token(tok: str) -> tuple[str, int | None, str | None]:
    """«ref*3:gesto» → (ref, 3, gesto)."""
    m = re.fullmatch(r"([a-z_]+)(?:\*(\d+))?(?::([a-z_]+))?", tok.strip())
    if not m:
        raise ValueError(f"token de puesta ilegible: {tok!r}")
    return m.group(1), int(m.group(2)) if m.group(2) else None, m.group(3)


def tomas(curada: dict, meta: dict, reparto: dict, rng: random.Random, variacion: int) -> list[dict]:
    """Las tomas escritas a mano, con la misma forma que las de las reglas (puesta._tomas_por_reglas)."""
    from backlot.local.recetario import puesta as PZ
    sem = PZ._semilla(meta["id"])
    for ref, datos in (curada.get("reparto") or {}).items():
        nom, s, e, ropa = datos[:4]
        n = datos[4] if len(datos) > 4 else 1
        reparto[ref] = {"ref": ref, "nombre": nom, "sexo": s, "edad": e, "ropa": PZ._ropa_epoca(ropa, meta["epoca"]), "cantidad": n,
                        "color_ropa": PZ._tono(ref, ropa, variacion, sem)}
    salida = []
    for i, linea in enumerate(curada["tomas"]):
        campos = [c.strip() for c in linea.split("|")]
        campos += [""] * (5 - len(campos))
        lugar_txt, gente, bichos, cosas, camara = campos[:5]
        lhc = lugar_txt.split("/")
        lugar = lhc[0]
        if lugar not in PZ.LUGARES:
            raise ValueError(f"{meta['id']} toma {i}: lugar desconocido {lugar!r}")
        hora = lhc[1] if len(lhc) > 1 and lhc[1] else None
        clima = lhc[2] if len(lhc) > 2 and lhc[2] else "despejado"
        personas, hoy = [], False
        for tok in gente.split():
            ref, n, gesto = _token(tok)
            if ref not in reparto:
                if ref.endswith("_hoy"):
                    hoy = True
                    sexo = "f" if ref.startswith("nina") else "m"
                    reparto[ref] = {"ref": ref, "nombre": "una niña" if sexo == "f" else "un niño", "sexo": sexo, "edad": "nino", "ropa": "tunica",
                                    "cantidad": 1, "color_ropa": PZ._tono(ref, "tunica", variacion, sem)}  # en la Biblia, nada del siglo XXI
                else:
                    lx = _ref_lexico(ref)
                    if not lx:
                        raise ValueError(f"{meta['id']} toma {i}: personaje desconocido {ref!r}")
                    nom, s, e, ropa, n0 = lx
                    p = PZ._edad_en_historia(ref, {"ref": ref, "nombre": nom, "sexo": s, "edad": e, "ropa": ropa, "cantidad": n0},
                                             PZ._n(" ".join([meta["titulo"], meta["tema"]] + meta["partes"])))
                    p["ropa"] = PZ._ropa_epoca(p["ropa"], meta["epoca"])
                    p["color_ropa"] = PZ._tono(ref, p["ropa"], variacion, sem)
                    reparto[ref] = p
            if gesto and gesto not in D.GESTOS:
                raise ValueError(f"{meta['id']} toma {i}: gesto desconocido {gesto!r}")
            personas.append({"ref": ref, "gesto": gesto or "mira", "cantidad": n or reparto[ref].get("cantidad", 1)})
        animales = []
        for tok in bichos.split():
            clave, n, conducta = _token(tok)
            fila = _fila_animal(clave)
            if not fila:
                raise ValueError(f"{meta['id']} toma {i}: animal desconocido {clave!r}")
            if conducta and conducta not in D.CONDUCTAS:
                raise ValueError(f"{meta['id']} toma {i}: conducta desconocida {conducta!r}")
            if clave in ("cordero", "carnero"):
                fila["pieza"] = clave if (not PZ.piezas() or clave in PZ.piezas()) else fila["pieza"]
            animales.append({**fila, "cantidad": n or 1, "conducta": conducta or "mira"})
        objetos = []
        for tok in cosas.split():
            m = re.fullmatch(r"([a-z_]+)(?:\*(\d+))?(?:@([a-z_.]+))?", tok)
            if not m:
                raise ValueError(f"{meta['id']} toma {i}: objeto ilegible {tok!r}")
            pieza, n, donde = m.group(1), int(m.group(2) or 1), m.group(3)
            if PZ.piezas() and pieza not in PZ.piezas():
                raise ValueError(f"{meta['id']} toma {i}: no existe la pieza {pieza!r}")
            o = {"pieza": pieza, "cantidad": n, "de_texto": True}
            if donde in ("fondo", "suelo"):
                o["donde"] = donde
            elif donde:
                quien, _, parte = donde.partition(".")
                o["de"] = quien
                o["donde"] = {"espalda": "espalda", "ambas": "ambas_manos"}.get(parte, "mano")
            else:
                o["donde"] = None
            objetos.append(o)
        if variacion and len(objetos) < PZ.MAX_OBJETOS:
            objetos += PZ._decorado(lugar, meta["epoca"], rng, variacion, objetos)[:1]  # otra variación: otro detalle del lugar
        salida.append({"lugar": lugar, "hora": hora or "dia", "clima": clima, "personas": personas, "animales": animales, "objetos": objetos,
                       "camara": camara or None, "hoy": hoy, "fuentes": {"lugar": "curada", "hora": "curada" if hora else "defecto"}})
    return salida
