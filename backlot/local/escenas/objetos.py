"""Catálogo de objetos sueltos para las escenas animadas (lo que alguien lleva, o lo que está en el lugar).

Cada entrada dice cómo se llama en español (con sinónimos del Perú), una línea que la describe (para la
búsqueda por significado), su categoría, dónde se une, su tamaño aproximado en metros y si da luz. La parte 3D
los construirá después con primitivas; aquí solo están los datos y la búsqueda.

Búsqueda:
1. Reglas: nombres y sinónimos exactos sobre el texto ya normalizado por gramatica.normalizar_chat (los mismos
   arreglos de tipeo que el resto del parser), con plural y diminutivo. Los sinónimos «débiles» («flores», «red»,
   «banco», «fuego») solo cuentan si algo los presenta («con unas flores», «sentado en un banco», «junto al fuego»).
2. Significado: si una frase nominal llevada («con un morral», «sosteniendo un quinqué») no está en las reglas, se
   compara con las descripciones usando backlot.local.vectores (el modelo denso que esté activo). Los vectores del
   catálogo se calculan una vez por modelo y quedan en memoria. Se acepta solo si supera el umbral del modelo y se
   separa del resto del catálogo (puntaje z); si no hay modelo, solo quedan las reglas.
3. Lo que no se encuentra no se reemplaza por otra cosa: va a «faltan_piezas» (escenas/grafo.py).

Reglas de contenido: sin armas, sin marcas, nada de terror ni espíritus, nada de cerdo.

    .venv/bin/python -m backlot.local.escenas.objetos "una lámpara de aceite" "un morral" "un violín"
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import threading
from functools import lru_cache
from pathlib import Path

import numpy as np

from backlot.local.escenas import gramatica as G

# unir: mano (una mano), ambas_manos, espalda, cabeza, suelo (en el lugar), mesa (encima de una mesa si la hay),
#       fondo (lejos, como parte del paisaje).
# tamano: [ancho, alto, fondo] en metros, aproximado.
# luz: None, o {tipo: puntual | foco | foco_giratorio, color, intensidad (0–3), alcance (m), parpadeo, solo_oscuro}.
#      solo_oscuro: se enciende de noche, al amanecer, al atardecer o con neblina, lluvia o tormenta.
# debiles: sinónimos que necesitan algo que los presente: "llevar" (con, lleva, sostiene…) o "cerca"
#          (junto a, alrededor de, sentado en…) o "cualquiera".
# rasgo: si lo lleva una persona, es parte del cuerpo (la mochila va en el esqueleto, no suelta).
# actor: el actor de la gramática con el mismo nombre; el actor gana salvo que alguien lo lleve.
# excluir_antes / excluir_despues: expresiones sobre lo que va antes o después; si calzan, esa mención no es el objeto.
_LUZ_FUEGO = {"tipo": "puntual", "color": "#ff9a3c", "parpadeo": True, "solo_oscuro": False}
MANUAL: list[dict] = [
    # ── Luz ──
    {"id": "antorcha", "nombre": "antorcha", "genero": "f", "sinonimos": ["antorcha", "tea encendida"],
     "descripcion": "antorcha: palo de madera con fuego en la punta que se lleva en la mano para alumbrar el camino",
     "categoria": "luz", "unir": "mano", "tamano": [0.08, 0.6, 0.08], "luz": {**_LUZ_FUEGO, "intensidad": 1.6, "alcance": 7}},
    {"id": "linterna", "nombre": "linterna", "genero": "f", "sinonimos": ["linterna", "linterna de mano", "foco de mano"],
     "descripcion": "linterna: lámpara pequeña a pilas que se lleva en la mano y echa un haz de luz blanca hacia adelante",
     "categoria": "luz", "unir": "mano", "tamano": [0.05, 0.22, 0.05],
     "luz": {"tipo": "foco", "color": "#f2f6ff", "intensidad": 1.8, "alcance": 12, "parpadeo": False, "solo_oscuro": False}},
    {"id": "farol", "nombre": "farol", "genero": "m",
     "sinonimos": ["farol", "farolito", "lampara de aceite", "lampara de kerosene", "lampara de querosene", "candil", "quinque",
                   "lamparin", "farol de mano"],
     "descripcion": "farol: lámpara de aceite o kerosene con vidrio y asa, que cuelga de la mano y da una luz cálida",
     "categoria": "luz", "unir": "mano", "tamano": [0.18, 0.35, 0.18],
     "luz": {"tipo": "puntual", "color": "#ffb347", "intensidad": 1.3, "alcance": 6, "parpadeo": True, "solo_oscuro": False}},
    {"id": "vela", "nombre": "vela", "genero": "f", "sinonimos": ["vela", "velita", "cirio"],
     "descripcion": "vela: cilindro de cera con una llama pequeña que alumbra poco y con luz cálida",
     "categoria": "luz", "unir": "mano", "tamano": [0.04, 0.15, 0.04], "luz": {**_LUZ_FUEGO, "color": "#ffb04a", "intensidad": 0.6, "alcance": 2.5},
     "excluir_antes": r"\b(?:barco|barcos|bote|botes|lancha|embarcacion|velero)\s+(?:de\s+|a\s+)?$",
     "excluir_despues": r"^\s*(?:del|de la|de los)\s+(?:barco|bote|velero|lancha)"},
    {"id": "lampara", "nombre": "lámpara", "genero": "f", "sinonimos": ["lampara", "lamparita", "velador", "lampara de mesa", "lampara de pie"],
     "descripcion": "lámpara: lámpara eléctrica de mesa o de pie con pantalla de tela que ilumina una habitación",
     "categoria": "luz", "unir": "mesa", "tamano": [0.3, 0.5, 0.3],
     "luz": {"tipo": "puntual", "color": "#ffd59a", "intensidad": 1.0, "alcance": 5, "parpadeo": False, "solo_oscuro": False}},
    {"id": "faro", "nombre": "faro", "genero": "m", "sinonimos": ["faro"],
     "descripcion": "faro: torre alta junto al mar con una luz giratoria arriba que guía a los barcos de noche",
     "categoria": "luz", "unir": "fondo", "tamano": [4.0, 20.0, 4.0],
     "luz": {"tipo": "foco_giratorio", "color": "#fff4d6", "intensidad": 3.0, "alcance": 60, "parpadeo": False, "solo_oscuro": True}},
    {"id": "poste_luz", "nombre": "poste de luz", "genero": "m",
     "sinonimos": ["poste de luz", "poste de alumbrado", "farola", "alumbrado publico", "luminaria", "poste"],
     "descripcion": "poste de luz: poste alto de la calle con una lámpara arriba que se enciende de noche",
     "categoria": "luz", "unir": "suelo", "tamano": [0.3, 4.5, 0.3],
     "luz": {"tipo": "puntual", "color": "#ffcf87", "intensidad": 1.4, "alcance": 9, "parpadeo": False, "solo_oscuro": True},
     "debiles": {"poste": "cualquiera"}},
    {"id": "fogata", "nombre": "fogata", "genero": "f", "sinonimos": ["fogata", "hoguera", "fogon", "fuego de campamento", "fuego"],
     "descripcion": "fogata: fuego de leña en el suelo, rodeado de piedras, que da calor y luz naranja",
     "categoria": "luz", "unir": "suelo", "tamano": [1.0, 0.8, 1.0], "luz": {**_LUZ_FUEGO, "intensidad": 2.2, "alcance": 10},
     "debiles": {"fuego": "cerca"}, "excluir_despues": r"^\s*artificiales",
     "excluir_antes": r"\b(?:antorcha|vela|farol)\w*\s+(?:\w+\s+){0,3}$"},
    # ── Lluvia y sol ──
    {"id": "paraguas", "nombre": "paraguas", "genero": "m", "sinonimos": ["paraguas", "sombrilla"],
     "descripcion": "paraguas: paraguas abierto que se sostiene en la mano para cubrirse de la lluvia",
     "categoria": "clima", "unir": "mano", "tamano": [1.0, 0.9, 1.0]},
    {"id": "sombrilla_playa", "nombre": "sombrilla de playa", "genero": "f",
     "sinonimos": ["sombrilla de playa", "sombrilla playera", "quitasol", "parasol"],
     "descripcion": "sombrilla de playa: sombrilla grande clavada en la arena que da sombra",
     "categoria": "playa", "unir": "suelo", "tamano": [2.0, 2.2, 2.0]},
    # ── Viaje y exploración ──
    {"id": "maleta", "nombre": "maleta", "genero": "f", "sinonimos": ["maleta", "valija", "maletin", "equipaje"],
     "descripcion": "maleta: valija de viaje con asa y rueditas que se jala con la mano",
     "categoria": "viaje", "unir": "mano", "tamano": [0.45, 0.7, 0.25]},
    {"id": "mochila", "nombre": "mochila", "genero": "f", "sinonimos": ["mochila", "morral", "mochila de viaje"],
     "descripcion": "mochila: bolso con dos correas que se carga a la espalda",
     "categoria": "viaje", "unir": "espalda", "tamano": [0.35, 0.5, 0.2], "rasgo": "mochila"},
    {"id": "mapa", "nombre": "mapa", "genero": "m", "sinonimos": ["mapa", "mapita", "plano del lugar"],
     "descripcion": "mapa: hoja grande de papel con caminos dibujados que se despliega con las manos para orientarse",
     "categoria": "exploracion", "unir": "ambas_manos", "tamano": [0.6, 0.45, 0.01]},
    {"id": "brujula", "nombre": "brújula", "genero": "f", "sinonimos": ["brujula"],
     "descripcion": "brújula: instrumento pequeño y redondo con una aguja que señala el norte",
     "categoria": "exploracion", "unir": "mano", "tamano": [0.07, 0.02, 0.07]},
    {"id": "binoculares", "nombre": "binoculares", "genero": "m", "sinonimos": ["binoculares", "prismaticos", "larga vista", "catalejo"],
     "descripcion": "binoculares: par de tubos con lentes que se sostienen frente a los ojos para ver lejos",
     "categoria": "exploracion", "unir": "ambas_manos", "tamano": [0.15, 0.06, 0.12]},
    {"id": "telescopio", "nombre": "telescopio", "genero": "m", "sinonimos": ["telescopio"],
     "descripcion": "telescopio: tubo largo sobre un trípode para mirar la luna y las estrellas",
     "categoria": "exploracion", "unir": "suelo", "tamano": [0.4, 1.4, 1.0]},
    {"id": "bandera", "nombre": "bandera", "genero": "f", "sinonimos": ["bandera", "banderita", "banderin"],
     "descripcion": "bandera: tela lisa de colores sin escudo, en un asta que se sostiene o se clava",
     "categoria": "senal", "unir": "mano", "tamano": [0.9, 1.5, 0.02]},
    {"id": "carpa", "nombre": "carpa", "genero": "f", "sinonimos": ["carpa", "tienda de campana", "casa de campana", "carpita"],
     "descripcion": "carpa: tienda de campaña de tela para acampar y dormir al aire libre",
     "categoria": "campamento", "unir": "suelo", "tamano": [2.2, 1.3, 2.0]},
    # ── Lectura, estudio y tecnología ──
    {"id": "libro", "nombre": "libro", "genero": "m", "sinonimos": ["libro", "librito", "biblia"],
     "descripcion": "libro: libro con tapas duras que se abre con las manos para leer",
     "categoria": "lectura", "unir": "mano", "tamano": [0.17, 0.24, 0.04]},
    {"id": "cuaderno", "nombre": "cuaderno", "genero": "m", "sinonimos": ["cuaderno", "libreta", "agenda", "bitacora"],
     "descripcion": "cuaderno: libreta de hojas rayadas para escribir o dibujar con lápiz",
     "categoria": "lectura", "unir": "mano", "tamano": [0.2, 0.28, 0.01]},
    {"id": "periodico", "nombre": "periódico", "genero": "m", "sinonimos": ["periodico"],
     "descripcion": "periódico: hojas grandes de papel impreso con noticias que se abren con las dos manos",
     "categoria": "lectura", "unir": "ambas_manos", "tamano": [0.6, 0.4, 0.01]},
    {"id": "pizarra", "nombre": "pizarra", "genero": "f", "sinonimos": ["pizarra", "pizarron"],
     "descripcion": "pizarra: tablero grande de aula, verde o blanco, donde se escribe con tiza o plumón",
     "categoria": "aula", "unir": "suelo", "tamano": [1.8, 1.2, 0.05]},
    {"id": "celular", "nombre": "celular", "genero": "m", "sinonimos": ["celular", "telefono", "telefono movil", "movil", "smartphone"],
     "descripcion": "celular: teléfono móvil con pantalla que se sostiene en una mano",
     "categoria": "tecnologia", "unir": "mano", "tamano": [0.07, 0.15, 0.01]},
    {"id": "laptop", "nombre": "laptop", "genero": "f", "sinonimos": ["laptop", "computadora portatil", "portatil", "computadora"],
     "descripcion": "laptop: computadora portátil abierta con teclado y pantalla, sobre una mesa o las rodillas",
     "categoria": "tecnologia", "unir": "mesa", "tamano": [0.35, 0.25, 0.24]},
    {"id": "camara_fotos", "nombre": "cámara de fotos", "genero": "f",
     "sinonimos": ["camara de fotos", "camara fotografica", "camara de foto", "camarita de fotos"],
     "descripcion": "cámara de fotos: cámara fotográfica con lente que se sostiene frente a la cara para tomar fotos",
     "categoria": "tecnologia", "unir": "ambas_manos", "tamano": [0.13, 0.09, 0.08]},
    {"id": "radio", "nombre": "radio", "genero": "f", "sinonimos": ["radio portatil", "radiecito", "radio"],
     "descripcion": "radio: radio portátil con antena y parlante para escuchar música o noticias",
     "categoria": "tecnologia", "unir": "mano", "tamano": [0.25, 0.15, 0.08], "debiles": {"radio": "llevar"}},
    # ── Mesa y cocina ──
    {"id": "taza", "nombre": "taza", "genero": "f", "sinonimos": ["taza", "tacita", "taza de cafe", "taza de te", "taza de chocolate"],
     "descripcion": "taza: taza con asa para tomar café, té o chocolate caliente",
     "categoria": "mesa", "unir": "mano", "tamano": [0.09, 0.1, 0.09]},
    {"id": "botella", "nombre": "botella", "genero": "f", "sinonimos": ["botella", "botellita", "botella de agua", "tomatodo", "cantimplora"],
     "descripcion": "botella: botella de agua de plástico o vidrio que se lleva en la mano",
     "categoria": "mesa", "unir": "mano", "tamano": [0.07, 0.25, 0.07]},
    {"id": "olla", "nombre": "olla", "genero": "f", "sinonimos": ["olla", "ollita", "olla de barro"],
     "descripcion": "olla: olla de cocina con tapa y dos asas para cocinar sopa o arroz",
     "categoria": "mesa", "unir": "ambas_manos", "tamano": [0.3, 0.22, 0.3]},
    {"id": "lonchera", "nombre": "lonchera", "genero": "f", "sinonimos": ["lonchera", "lonchera escolar"],
     "descripcion": "lonchera: cajita con asa donde se lleva la comida al colegio o al trabajo",
     "categoria": "mesa", "unir": "mano", "tamano": [0.22, 0.16, 0.1]},
    # ── Para llevar cosas ──
    {"id": "canasta", "nombre": "canasta", "genero": "f", "sinonimos": ["canasta", "canastita", "canasto", "cesta", "cesto", "canasta de picnic"],
     "descripcion": "canasta: cesta tejida con asa para llevar frutas, pan o un picnic",
     "categoria": "contenedor", "unir": "mano", "tamano": [0.4, 0.3, 0.3]},
    {"id": "bolsa", "nombre": "bolsa", "genero": "f", "sinonimos": ["bolsa", "bolsita", "bolsa de compras", "bolsa del mercado", "bolsa de tela"],
     "descripcion": "bolsa: bolsa de tela o de compras con asas que se lleva colgando de la mano",
     "categoria": "contenedor", "unir": "mano", "tamano": [0.35, 0.4, 0.15]},
    {"id": "caja", "nombre": "caja", "genero": "f", "sinonimos": ["caja", "cajita", "caja de carton", "paquete"],
     "descripcion": "caja: caja de cartón cerrada que se carga con las dos manos",
     "categoria": "contenedor", "unir": "ambas_manos", "tamano": [0.45, 0.35, 0.35]},
    {"id": "regalo", "nombre": "regalo", "genero": "m", "sinonimos": ["regalo", "regalito", "obsequio", "caja de regalo"],
     "descripcion": "regalo: cajita envuelta en papel de colores con un lazo",
     "categoria": "contenedor", "unir": "mano", "tamano": [0.25, 0.2, 0.25]},
    {"id": "balde", "nombre": "balde", "genero": "m", "sinonimos": ["balde", "baldecito", "cubeta"],
     "descripcion": "balde: cubeta con asa para cargar agua o arena",
     "categoria": "contenedor", "unir": "mano", "tamano": [0.3, 0.3, 0.3]},
    {"id": "ramo_flores", "nombre": "ramo de flores", "genero": "m",
     "sinonimos": ["ramo de flores", "ramito de flores", "ramo de rosas", "ramillete", "flores", "ramo"],
     "descripcion": "ramo de flores: flores de colores atadas en un ramo que se lleva en la mano para regalar",
     "categoria": "regalo", "unir": "mano", "tamano": [0.25, 0.45, 0.25], "debiles": {"flores": "llevar", "ramo": "llevar"}},
    # ── Juego y deporte ──
    {"id": "pelota", "nombre": "pelota", "genero": "f", "sinonimos": ["pelota", "pelotita", "balon"],
     "descripcion": "pelota: balón redondo para jugar fútbol o vóley",
     "categoria": "juego", "unir": "mano", "tamano": [0.22, 0.22, 0.22], "actor": "pelota"},
    {"id": "globo", "nombre": "globo", "genero": "m", "sinonimos": ["globo", "globito", "globo de colores"],
     "descripcion": "globo: globo de fiesta inflado, de colores, atado a un hilo que se sostiene en la mano",
     "categoria": "juego", "unir": "mano", "tamano": [0.3, 0.4, 0.3], "actor": "globo"},
    {"id": "cometa", "nombre": "cometa", "genero": "f", "sinonimos": ["cometa", "papalote", "volantin"],
     "descripcion": "cometa: cometa de papel y varillas que vuela en el cielo atada a un hilo largo",
     "categoria": "juego", "unir": "mano", "tamano": [0.8, 1.0, 0.05], "excluir_antes": r"\b(?:un|el|del|al|ese|este)\s+$"},
    {"id": "trompo", "nombre": "trompo", "genero": "m", "sinonimos": ["trompo", "trompito"],
     "descripcion": "trompo: juguete de madera con punta que gira en el suelo al lanzarlo con una cuerda",
     "categoria": "juego", "unir": "mano", "tamano": [0.07, 0.08, 0.07]},
    {"id": "peluche", "nombre": "peluche", "genero": "m", "sinonimos": ["peluche", "oso de peluche", "osito de peluche"],
     "descripcion": "peluche: muñeco suave de tela, como un osito, que se abraza",
     "categoria": "juego", "unir": "mano", "tamano": [0.25, 0.35, 0.2]},
    {"id": "patineta", "nombre": "patineta", "genero": "f", "sinonimos": ["patineta", "skate", "tabla de skate"],
     "descripcion": "patineta: tabla con cuatro ruedas pequeñas para deslizarse por la calle",
     "categoria": "juego", "unir": "mano", "tamano": [0.8, 0.12, 0.2]},
    {"id": "tabla_surf", "nombre": "tabla de surf", "genero": "f", "sinonimos": ["tabla de surf", "tabla hawaiana", "tabla de surfear"],
     "descripcion": "tabla de surf: tabla larga para correr olas en el mar, que se lleva bajo el brazo",
     "categoria": "playa", "unir": "mano", "tamano": [0.55, 2.0, 0.08]},
    {"id": "toalla", "nombre": "toalla", "genero": "f", "sinonimos": ["toalla", "toallita", "toalla de playa"],
     "descripcion": "toalla: toalla grande de colores para secarse o tenderse en la arena",
     "categoria": "playa", "unir": "mano", "tamano": [0.8, 1.6, 0.01]},
    # ── Música ──
    {"id": "guitarra", "nombre": "guitarra", "genero": "f", "sinonimos": ["guitarra", "guitarrita", "ukelele"],
     "descripcion": "guitarra: instrumento de cuerdas de madera que se toca con las dos manos",
     "categoria": "musica", "unir": "ambas_manos", "tamano": [0.38, 1.0, 0.12]},
    {"id": "charango", "nombre": "charango", "genero": "m", "sinonimos": ["charango", "charanguito"],
     "descripcion": "charango: guitarrita andina pequeña de diez cuerdas",
     "categoria": "musica", "unir": "ambas_manos", "tamano": [0.22, 0.66, 0.1]},
    {"id": "tambor", "nombre": "tambor", "genero": "m", "sinonimos": ["tambor", "tamborcito", "bombo", "tamborin"],
     "descripcion": "tambor: instrumento de percusión redondo con parche que se golpea con las manos o baquetas",
     "categoria": "musica", "unir": "ambas_manos", "tamano": [0.4, 0.4, 0.4]},
    {"id": "cajon", "nombre": "cajón peruano", "genero": "m", "sinonimos": ["cajon peruano", "cajon de musica"],
     "descripcion": "cajón peruano: caja de madera en la que uno se sienta y golpea con las manos para hacer ritmo",
     "categoria": "musica", "unir": "suelo", "tamano": [0.3, 0.48, 0.3]},
    {"id": "microfono", "nombre": "micrófono", "genero": "m", "sinonimos": ["microfono"],
     "descripcion": "micrófono: micrófono de mano para cantar o hablar frente al público",
     "categoria": "musica", "unir": "mano", "tamano": [0.05, 0.22, 0.05]},
    # ── Herramientas de casa y jardín ──
    {"id": "escoba", "nombre": "escoba", "genero": "f", "sinonimos": ["escoba", "escobita"],
     "descripcion": "escoba: palo largo con cerdas en la punta para barrer el piso",
     "categoria": "herramienta", "unir": "ambas_manos", "tamano": [0.3, 1.3, 0.1]},
    {"id": "pala", "nombre": "pala", "genero": "f", "sinonimos": ["pala", "palita", "lampa"],
     "descripcion": "pala: herramienta con mango largo y hoja de metal para cavar la tierra",
     "categoria": "herramienta", "unir": "ambas_manos", "tamano": [0.25, 1.2, 0.05]},
    {"id": "rastrillo", "nombre": "rastrillo", "genero": "m", "sinonimos": ["rastrillo"],
     "descripcion": "rastrillo: herramienta de jardín con dientes para juntar hojas secas",
     "categoria": "herramienta", "unir": "ambas_manos", "tamano": [0.4, 1.5, 0.05]},
    {"id": "regadera", "nombre": "regadera", "genero": "f", "sinonimos": ["regadera", "regaderita"],
     "descripcion": "regadera: recipiente con pico largo para regar las plantas",
     "categoria": "herramienta", "unir": "mano", "tamano": [0.4, 0.3, 0.15]},
    {"id": "carretilla", "nombre": "carretilla", "genero": "f", "sinonimos": ["carretilla"],
     "descripcion": "carretilla: carrito de una rueda con dos mangos que se empuja para llevar tierra o ladrillos",
     "categoria": "herramienta", "unir": "ambas_manos", "tamano": [0.7, 0.6, 1.4]},
    {"id": "escalera", "nombre": "escalera", "genero": "f", "sinonimos": ["escalera", "escalerita", "escalera de mano"],
     "descripcion": "escalera: escalera de mano de madera o aluminio apoyada en el suelo",
     "categoria": "herramienta", "unir": "suelo", "tamano": [0.5, 2.5, 0.1]},
    {"id": "maceta", "nombre": "maceta", "genero": "f", "sinonimos": ["maceta", "macetero", "planta en maceta"],
     "descripcion": "maceta: tiesto de barro con una planta verde",
     "categoria": "jardin", "unir": "suelo", "tamano": [0.3, 0.5, 0.3]},
    # ── Pesca y agua ──
    {"id": "cana_pescar", "nombre": "caña de pescar", "genero": "f",
     "sinonimos": ["cana de pescar", "cana para pescar", "cana de pesca", "sedal"],
     "descripcion": "caña de pescar: vara larga y flexible con hilo y anzuelo para pescar en el río o el mar",
     "categoria": "pesca", "unir": "ambas_manos", "tamano": [0.05, 2.5, 0.05]},
    {"id": "red_pesca", "nombre": "red de pesca", "genero": "f", "sinonimos": ["red de pesca", "red de pescar", "atarraya", "red"],
     "descripcion": "red de pesca: malla de hilo que se lanza al agua para atrapar peces",
     "categoria": "pesca", "unir": "ambas_manos", "tamano": [1.5, 1.5, 0.05], "debiles": {"red": "llevar"}},
    {"id": "bote", "nombre": "bote", "genero": "m", "sinonimos": ["bote de remos", "bote", "botecito"],
     "descripcion": "bote: bote pequeño de madera con remos, en la orilla o en el agua",
     "categoria": "agua", "unir": "suelo", "tamano": [1.3, 0.6, 3.2], "actor": "canoa"},
    {"id": "remo", "nombre": "remo", "genero": "m", "sinonimos": ["remo", "remo de madera", "pagaya"],
     "descripcion": "remo: pala de madera con un mango largo para mover un bote o una canoa en el agua",
     "categoria": "agua", "unir": "ambas_manos", "tamano": [0.2, 1.6, 0.06]},
    # ── Apoyo y mobiliario ──
    {"id": "baston", "nombre": "bastón", "genero": "m", "sinonimos": ["baston", "bordon", "cayado"],
     "descripcion": "bastón: vara de madera para apoyarse al caminar",
     "categoria": "apoyo", "unir": "mano", "tamano": [0.04, 0.9, 0.04]},
    {"id": "banca", "nombre": "banca", "genero": "f",
     "sinonimos": ["banca", "banquita", "banca del parque", "banco del parque", "banco de madera", "banco"],
     "descripcion": "banca: asiento largo de madera para sentarse en el parque o la plaza",
     "categoria": "mobiliario", "unir": "suelo", "tamano": [1.6, 0.85, 0.6], "debiles": {"banco": "cerca"}},
    {"id": "mesa", "nombre": "mesa", "genero": "f", "sinonimos": ["mesa", "mesita", "mesa de picnic"],
     "descripcion": "mesa: mesa de madera con cuatro patas",
     "categoria": "mobiliario", "unir": "suelo", "tamano": [1.2, 0.75, 0.8]},
    {"id": "silla", "nombre": "silla", "genero": "f", "sinonimos": ["silla", "sillita", "silla de playa", "taburete"],
     "descripcion": "silla: silla de madera con respaldo para sentarse",
     "categoria": "mobiliario", "unir": "suelo", "tamano": [0.45, 0.9, 0.45], "excluir_despues": r"^\s*de\s+ruedas"},
]

# ── Piezas 3D (tools/.../assets/js/piezas/catalogo.json) ─────────────────────
# La plantilla trae una biblioteca de ~1200 piezas procedurales (piezas/index.js: crearPieza). Cada entrada de arriba
# dice cuál pieza la dibuja («pieza»; None = no hay modelo y el 3D no la dibuja). Las demás piezas entran como
# entradas generadas: sus nombres y sinónimos en español, sin los que ya son de una entrada hecha a mano, de un rasgo
# («gorra», «sombrero») o del léxico de la gramática (actores, lugares, acciones), sin armas, marcas ni platos de cerdo.
# Lo generado vive en datos/objetos_piezas.json (se rehace con «python -m backlot.local.escenas.objetos --generar»):
# filtrar 4 000 sinónimos con la gramática tarda y al importar no se puede (gramatica importa este módulo).
RAIZ = Path(__file__).resolve().parents[3]
CATALOGO_PIEZAS = RAIZ / "tools" / "video" / "templates" / "estudio-local" / "assets" / "js" / "piezas" / "catalogo.json"
GENERADO = Path(__file__).with_name("datos") / "objetos_piezas.json"
VERSION_PIEZAS = 1

PIEZA_MANUAL = {
    "antorcha": "antorcha", "linterna": "linterna", "farol": "farol_queroseno", "vela": "vela", "lampara": "lampara_mesa",
    "faro": "faro", "poste_luz": "poste_luz", "fogata": "fogata", "paraguas": "paraguas", "sombrilla_playa": "sombrilla_playa",
    "maleta": "maleta_ruedas", "mochila": "mochila", "mapa": "mapa_doblado", "brujula": "brujula", "binoculares": "binoculares",
    "carpa": "carpa_domo", "libro": "libro", "cuaderno": "cuaderno", "pizarra": "pizarra_aula", "celular": "celular",
    "laptop": "laptop", "taza": "taza", "botella": "botella_agua", "olla": "olla", "canasta": "canasta_asa",
    "bolsa": "bolsa_compras", "caja": "caja_carton", "balde": "balde", "ramo_flores": "ramo_flores", "pelota": "pelota_futbol",
    "globo": "globo", "cometa": "cometa", "trompo": "trompo", "peluche": "osito_peluche", "patineta": "patineta",
    "tabla_surf": "tabla_surf", "guitarra": "guitarra", "charango": "charango", "tambor": "bombo", "cajon": "cajon_peruano",
    "microfono": "microfono", "escoba": "escoba", "pala": "pala", "rastrillo": "rastrillo", "regadera": "regadera",
    "carretilla": "carretilla", "escalera": "escalera_madera", "maceta": "planta_maceta", "red_pesca": "red_pesca",
    "bote": "bote_remos", "remo": "remo_madera", "baston": "cayado", "banca": "banca_parque", "mesa": "mesa_comedor", "silla": "silla_cocina",
    # sin pieza: telescopio, bandera, periodico, camara_fotos, radio, lonchera, regalo, toalla, cana_pescar
}
for _o in MANUAL:
    _o["pieza"] = PIEZA_MANUAL.get(_o["id"])
MANUAL_POR_ID = {o["id"]: o for o in MANUAL}
MANUAL_POR_ID["mesa"]["apoyo"] = True  # sobre ella se ponen otras piezas

# Lo que no entra: el cielo y el tiempo los dibuja la escena («bajo el sol», «de noche con luna», «llueve»).
_CIELO = frozenset({"sol", "sol_grande", "luna_llena", "luna_creciente", "estrella", "destello", "rayo", "nube", "nubecita",
                    "nube_lluvia", "nube_tormenta", "gota_agua", "copo_nieve"})
_SIN_PIEZA = frozenset({"cuchillo_mesa"})  # un cuchillo, aunque sea de untar: sin armas
_PROHIBIDAS = re.compile(
    r"\b(?:espadas?|lanzas?|flechas?|pistolas?|rifles?|escopetas?|fusil(?:es)?|cuchill\w*|hachas?|machetes?|dagas?|punal(?:es)?|"
    r"navajas?|ballestas?|catapultas?|garrotes?|cerdos?|chanchos?|lechon\w*|jamon\w*|tocino|salchich\w*|chorizos?|butifarras?|"
    r"panceta|morcillas?|chicharron\w*|vespa|scotch|lego|barbie|playstation|nintendo|xbox|iphone|ipad|kleenex|tupperware|jeep|"
    r"volkswagen|toyota|honda|yamaha|gillette|nutella|oreo|frisbee|coca ?cola|pepsi|nike|adidas|apple|samsung|disney|marvel|"
    r"pokemon|fantasmas?|calaveras?|idolos?|bruj\w*)\b")
# Sinónimos sueltos que en una frase casi nunca son la cosa («sobre la mesa», «a pie», «su meta», «Marco»).
_VACIAS = frozenset("""sobre pie bajo cala escalar meta arco marco coach pila lima tapa cola papa mama banda base cabeza punta
luz agua tierra arena nieve hielo cielo mar rio campo cerro monte calle plaza parque casa cuarto sala carta media cama
cuadro lechera lecheras pluma plumas
""".split())
# Palabras que el catálogo da a otra pieza (en inglés «pan» es la sartén): su dueño en español.
_DUENO_FORZADO = {"pan": "pan_frances"}
_FEMENINO_EN_O = frozenset({"mano", "radio", "foto", "moto"})
_MASCULINO_EN_A = frozenset({"mapa", "dia", "planeta", "sofa", "tranvia", "clima", "idioma", "problema", "programa",
                             "sistema", "tema", "poema", "pijama", "piyama", "cometa", "fantasma", "tequila"})


def _genero(nombre: str) -> str:
    w = G.normalizar(nombre).split()[0] if G.normalizar(nombre) else ""
    if w in _FEMENINO_EN_O:
        return "f"
    if w in _MASCULINO_EN_A:
        return "m"
    return "f" if re.search(r"(?:a|as|ion|iones|dad|dades|umbre|tud)$", w) else "m"


def _unir(e: dict) -> str:
    s = e.get("se_une_a") or "suelo"
    w, h, d = (list(e.get("tamano") or [0.3, 0.3, 0.3]) + [0.3, 0.3, 0.3])[:3]
    grande = max(w, h, d)
    if s in ("aire", "pared"):
        return "fondo"
    if s == "mano":
        return "ambas_manos" if grande > 0.95 or (w > 0.5 and d > 0.35) else "mano"
    if s in ("espalda", "cabeza", "mesa"):
        return s
    if grande > 6 or h > 3.6:
        return "fondo"
    return "suelo"


def _luz(e: dict) -> dict | None:
    import math
    lz = e.get("luz")
    if not lz:
        return None
    i = float(lz.get("intensidad") or 1)
    solo = not lz.get("llama") and (e.get("categoria") == "ciudad" or e["id"] == "faro" or e["id"].startswith(
        ("poste", "farol_calle", "farol_colonial", "farol_jardin", "lampara_solar")))
    return {"tipo": "puntual", "color": lz.get("color", "#ffd59a"), "intensidad": round(min(3.0, max(0.4, 0.5 * math.log2(1 + i) + 0.3)), 2),
            "alcance": round(float(lz.get("distancia") or 5), 1), "parpadeo": bool(lz.get("llama")), "solo_oscuro": bool(solo)}


def firma_piezas() -> str:
    try:
        crudo = CATALOGO_PIEZAS.read_bytes()
    except OSError:
        crudo = b""
    manual = json.dumps([(o["id"], o["sinonimos"], o.get("pieza")) for o in MANUAL], ensure_ascii=False).encode()
    return hashlib.sha1(crudo + b"\0" + manual + b"\0" + str(VERSION_PIEZAS).encode()).hexdigest()[:16]


def _vocabulario_es() -> set[str]:
    """Palabras que sabemos españolas: descripciones y nombres de las piezas, el catálogo a mano y el corpus de frases."""
    voc: set[str] = set()
    datos = json.loads(CATALOGO_PIEZAS.read_text(encoding="utf-8"))["piezas"]
    for e in datos:
        voc.update(G.normalizar(e["nombre"] + " " + e.get("descripcion", "")).split())
    for o in MANUAL:
        voc.update(G.normalizar(" ".join([o["nombre"], o["descripcion"], *o["sinonimos"]])).split())
    corpus = Path(__file__).with_name("datos") / "frases.jsonl"
    if corpus.is_file():
        for linea in corpus.read_text(encoding="utf-8").splitlines():
            try:
                voc.update(G.normalizar(json.loads(linea).get("texto", "")).split())
            except ValueError:
                pass
    return voc


def generar_piezas() -> dict:
    """Las entradas generadas desde catalogo.json (lento: pasa cada sinónimo por la gramática y los rasgos)."""
    from backlot.local.recetario.validar import PROHIBIDO
    from backlot.local.escenas import rasgos as R
    datos = json.loads(CATALOGO_PIEZAS.read_text(encoding="utf-8"))["piezas"]
    voc = _vocabulario_es()
    tomadas_mano: set[str] = set()
    for o in MANUAL:
        for s in o["sinonimos"] + [o["nombre"]]:
            n = G.normalizar(s)
            tomadas_mano |= {n} | set(G._ampliar(n) if " " not in n else ())
    mapeadas = {v for v in PIEZA_MANUAL.values() if v}
    es_espanol = lambda s: bool(re.search(r"[áéíóúñü¿¡]", s.lower())) or all(w in voc for w in G.normalizar(s).split())  # noqa: E731

    # El corrector de tipeo no debe cambiar palabras de las piezas mientras se filtran (al usar el catálogo nuevo
    # tampoco las cambia: gramatica._protegidas lee este catálogo).
    protegidas = set(G.PALABRAS_RASGO)
    for e in datos:
        for s in [e["nombre"], *e["sinonimos"]]:
            for w in G.normalizar(s).split():
                if len(w) >= 4:
                    protegidas |= G._ampliar(w)
    for o in MANUAL:
        for s in o["sinonimos"]:
            for w in G.normalizar(s).split():
                if len(w) >= 4:
                    protegidas |= G._ampliar(w)
    original = G._protegidas
    G._protegidas = lambda: frozenset(protegidas)  # noqa: E731
    G.corregir.cache_clear()
    try:
        candidatas = []   # (entrada, [(forma normalizada, texto original, es_nombre)])
        omitidas: dict[str, str] = {}
        for e in datos:
            if e["id"] in mapeadas or e["id"] in MANUAL_POR_ID:
                omitidas[e["id"]] = "la dibuja una entrada a mano"
                continue
            if e["id"] in _CIELO or e["id"] in _SIN_PIEZA:
                omitidas[e["id"]] = "cielo o tiempo" if e["id"] in _CIELO else "sin armas"
                continue
            espanol = [s for s in e["sinonimos"] if es_espanol(s)]
            texto = G.normalizar(" ".join([e["nombre"], e.get("descripcion", ""), *espanol]))
            if _PROHIBIDAS.search(G.normalizar(" ".join([e["nombre"], *espanol]))) or PROHIBIDO.search(
                    " ".join([e["nombre"], e.get("descripcion", ""), *espanol])):
                omitidas[e["id"]] = "contenido no permitido"
                continue
            formas = []
            for s, es_nombre in [(e["nombre"], True)] + [(x, False) for x in espanol]:
                n = G.normalizar(s)
                if not n or _PROHIBIDAS.search(n) or n in _VACIAS or n in tomadas_mano:
                    continue
                if " " not in n and len(n) < 3:
                    continue
                formas.append((n, s, es_nombre))
            del texto
            candidatas.append((e, formas))
        # Dueño de cada forma: la pieza que se llama así (id o nombre); si no, la primera del catálogo.
        dueno: dict[str, str] = {f: (i, True) for f, i in _DUENO_FORZADO.items()}
        for e, formas in candidatas:
            if e["id"] in _DUENO_FORZADO.values():
                formas += [(f, f, False) for f, i in _DUENO_FORZADO.items() if i == e["id"] and all(f != x[0] for x in formas)]
        for e, formas in candidatas:
            for n, _, es_nombre in formas:
                propio = es_nombre or n == G.normalizar(e["id"].replace("_", " "))
                if n not in dueno or (propio and not dueno[n][1]):
                    dueno[n] = (e["id"], propio)
        def expandir(n: str) -> set[str]:
            w = n.split()
            return {" ".join([f] + w[1:]) for f in G._ampliar(w[0])} - {n}
        expansion: dict[str, str] = {}   # «osito» es diminutivo de «oso»: es de la pieza «oso» (así calza en las reglas)
        for n, (i, _) in dueno.items():
            for x in expandir(n):
                expansion.setdefault(x, i)
        expansion.update({x: "(a mano)" for x in tomadas_mano})
        entradas = []
        for e, formas in candidatas:
            validas = []
            for n, s, es_nombre in formas:
                if dueno.get(n, (None,))[0] != e["id"] or expansion.get(n, e["id"]) != e["id"]:
                    continue
                r = G.analizar(n)
                if r.get("hits"):
                    continue  # el léxico ya lo toma (actor, lugar, acción): nunca calzaría
                if any(not k.startswith("color") for k in R.extraer(n, 0, [])[0]):
                    continue  # es un rasgo («gorra», «lentes»): va en el cuerpo («chocolate» como color no cuenta)
                validas.append((n, s, es_nombre))
            if not validas:
                omitidas[e["id"]] = "sus nombres ya son de otra cosa"
                continue
            desc = (e.get("descripcion") or e["nombre"]).strip()
            entrada = {"id": e["id"], "nombre": e["nombre"], "genero": _genero(e["nombre"]),
                       "sinonimos": list(dict.fromkeys(s for _, s, _ in validas)),
                       "descripcion": f"{e['nombre']}: {desc[:1].lower() + desc[1:]}".rstrip("."),
                       "categoria": e.get("categoria") or e.get("area") or "otros", "unir": _unir(e),
                       "tamano": [round(float(x), 3) for x in (e.get("tamano") or [0.3, 0.3, 0.3])][:3], "luz": _luz(e),
                       "pieza": e["id"], "generado": True}
            # Una sola palabra («naranja», «cuadro», «colegio») cuenta solo con artículo o algo que la presente:
            # «una naranja» sí, «el pez naranja» o «uniforme del colegio» no.
            sueltas = {s: "articulo" for _, s, _ in validas if " " not in G.normalizar(s)}
            if sueltas:
                entrada["debiles"] = sueltas
            sup = e.get("superficie")
            if sup and entrada["unir"] == "suelo" and 0.6 <= float(sup.get("y", 0)) <= 1.3:
                entrada["apoyo"] = True
            entradas.append(entrada)
    finally:
        G._protegidas = original
        G.corregir.cache_clear()
    return {"firma": firma_piezas(), "version": VERSION_PIEZAS, "total": len(entradas), "entradas": entradas, "omitidas": omitidas}


def _cargar_generadas() -> list[dict]:
    try:
        d = json.loads(GENERADO.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        print(f"[objetos] falta {GENERADO.name}: solo el catálogo a mano (python -m backlot.local.escenas.objetos --generar)", file=sys.stderr)
        return []
    if d.get("firma") != firma_piezas():
        print(f"[objetos] {GENERADO.name} no corresponde al catálogo de piezas: rehazlo con --generar", file=sys.stderr)
    return [x for x in d.get("entradas") or [] if x.get("id") not in MANUAL_POR_ID]


CATALOGO: list[dict] = MANUAL + _cargar_generadas()
POR_ID = {o["id"]: o for o in CATALOGO}
CATEGORIAS = tuple(dict.fromkeys(o["categoria"] for o in CATALOGO))

# Lo que presenta un objeto llevado o ubicado (para los sinónimos débiles y para las frases que no se conocen).
LLEVAR = (r"con|llevando|lleva|llevan|llevaba|sosteniendo|sostiene|sostienen|agarrando|agarra|cargando|carga|cargan|"
          r"trae|traen|trayendo|tiene|tienen|porta|portando|empuja|empujando|jala|jalando|abraza|abrazando|toca|tocando|"
          r"usa|usando|alza|alzando|levanta|levantando|lee|leyendo|mira su|mirando su|lanza|lanzando|tira|tirando|"
          r"en la mano|en sus manos|en las manos")
CERCA = (r"junto a|junto al|al lado de|al lado del|alrededor de|alrededor del|cerca de|cerca del|frente a|frente al|"
         r"sentad[oa]s? en|sentad[oa]s? sobre|se sienta en|se sientan en|echad[oa] en|sobre|bajo|debajo de|encima de|"
         r"prenden|encienden|prende|enciende")
_DET = r"(?:(?:un|una|unos|unas|el|la|los|las|su|sus|mi|mis|tu|tus|dos|tres|cuatro|cinco|varios|varias|muchos|muchas)\s+)?"
_ADJ = r"(?:(?:pequen[oa]s?|grande|grandes|vieja|viejo|nuev[oa]|lind[oa]|enorme)\s+)?"
_RE_LLEVAR = re.compile(r"\b(?:" + LLEVAR + r")\s+" + _DET + _ADJ + r"$")
_RE_CERCA = re.compile(r"\b(?:" + CERCA + r")\s+" + _DET + _ADJ + r"$")


def _norm(texto: str) -> str:
    return G.normalizar_chat(texto)


def _formas(sinonimo: str) -> set[str]:
    """Plural y diminutivo de la palabra cabeza («caña de pescar» → «cañas de pescar»), ya normalizado."""
    n = _norm(sinonimo)
    palabras = n.split()
    if not palabras:
        return set()
    cabeza = palabras[0]
    variantes = set(G._ampliar(cabeza))
    if cabeza[-1] not in "aeiosu" and len(cabeza) > 3:  # «morral» → morralito, «tambor» → tamborcillo
        variantes |= {cabeza + "ito", cabeza + "itos", cabeza + "ita", cabeza + "cillo", cabeza + "illo"}
    return {" ".join([f] + palabras[1:]) for f in variantes} | {n}


@lru_cache(maxsize=1)
def patrones() -> list[tuple[re.Pattern, str, str, str | None]]:
    """[(expresión, id, forma, debil)] de todo el catálogo; las formas largas primero."""
    salida = []
    for o in CATALOGO:
        debiles = {_norm(k): v for k, v in (o.get("debiles") or {}).items()}
        for s in o["sinonimos"]:
            for f in sorted(_formas(s), key=len, reverse=True):
                debil = debiles.get(_norm(s))
                patron = re.compile(r"\b" + r"\s+".join(re.escape(p) for p in f.split()) + r"\b")
                salida.append((patron, o["id"], f, debil))
    salida.sort(key=lambda x: -len(x[2]))
    return salida


_RE_ARTICULO = re.compile(r"\b(?:un|una|unos|unas|el|la|los|las|su|sus|mi|mis|tu|tus|dos|tres|cuatro|cinco|varios|varias|muchos|"
                          r"muchas|este|esta|estos|estas|ese|esa|esos|esas|otro|otra|otros|otras)\s+" + _ADJ + r"$")


def presentado(norm: str, ini: int, como: str = "cualquiera") -> bool:
    """¿Lo que viene justo antes presenta al objeto? («con una», «sentado en un», «junto al»).
    «articulo»: basta un artículo o un número («una naranja»), o lo que presenta a cualquier objeto."""
    antes = norm[:ini]
    if como == "articulo":
        return bool(_RE_ARTICULO.search(antes) or _RE_LLEVAR.search(antes) or _RE_CERCA.search(antes))
    if como in ("llevar", "cualquiera") and _RE_LLEVAR.search(antes):
        return True
    return como in ("cerca", "cualquiera") and bool(_RE_CERCA.search(antes))


@lru_cache(maxsize=1)
def _indices() -> tuple[dict, dict]:
    """(primera palabra → índices de patrones() en orden, forma → id del primer patrón con esa forma).
    Con ~1 000 entradas hay ~20 000 patrones: solo se prueban los que empiezan con una palabra del texto."""
    por_palabra: dict[str, list[int]] = {}
    por_forma: dict[str, str] = {}
    for k, (_, id_, forma, _) in enumerate(patrones()):
        por_palabra.setdefault(forma.split()[0], []).append(k)
        por_forma.setdefault(forma, id_)
    return por_palabra, por_forma


def en_texto(norm: str, ocupados: list[tuple[int, int]] = ()) -> list[dict]:
    """Objetos del catálogo nombrados en el texto normalizado, sin pisar lo que ya explicó el léxico.
    [{id, ini, fin, forma}] en orden de aparición."""
    hallados: list[dict] = []
    tomados = list(ocupados)
    por_palabra, _ = _indices()
    todos = patrones()
    cuales = sorted({k for w in set(re.findall(r"\w+", norm)) for k in por_palabra.get(w, ())})
    for k in cuales:
        patron, id_, forma, debil = todos[k]
        o = POR_ID[id_]
        for m in patron.finditer(norm):
            a, b = m.start(), m.end()
            if any(not (b <= x or a >= y) for x, y in tomados):
                continue
            if debil and not presentado(norm, a, debil):
                continue
            if (o.get("excluir_antes") and re.search(o["excluir_antes"], norm[:a])) or (
                    o.get("excluir_despues") and re.search(o["excluir_despues"], norm[b:])):
                continue
            hallados.append({"id": id_, "ini": a, "fin": b, "forma": m.group(0)})
            tomados.append((a, b))
    return sorted(hallados, key=lambda h: h["ini"])


def por_nombre(frase: str) -> dict | None:
    """La entrada cuyo nombre o sinónimo es exactamente la frase (sin artículos)."""
    n = re.sub(r"^" + _DET, "", _norm(frase)).strip()
    id_ = _indices()[1].get(n)
    return POR_ID[id_] if id_ else None


# ── Búsqueda por significado ─────────────────────────────────────────────────
# Con un modelo de frases (E5 pequeño, o el de Ollama) todo se parece algo a todo: «violín» queda a 0.86 de la
# guitarra y «teléfono» a 0.91 del celular. Un umbral fijo no los separa. Se acepta una coincidencia solo si pasa
# tres filtros (calibrado el 21-11-2026 con multilingual-e5-small sobre 52 frases que deberían encontrarse y 58
# que no; ver ESCENAS.md, «Calibración»):
#   1. Gana a las ANCLAS por MARGEN_ANCLA: cosas comunes que NO están en el catálogo (violín, espada, bandeja,
#      reloj…). Si la frase se parece más a una de ellas, no tenemos el modelo.
#   2. Se separa del resto del catálogo: puntaje z ≥ Z_MINIMO.
#   3. No es un parecido de letras («bandeja»/«bandera», «trompeta»/«trompo», «carpeta»/«carpa»): si comparte el
#      comienzo con un nombre del objeto pero no es el mismo nombre con diminutivo («farolillo», «escobilla»), no vale.
ANCLAS = ("violín piano arpa flauta trompeta saxofón acordeón espada cuchillo pistola rifle lanza arco hacha martillo taladro "
          "sierra tijeras destornillador bandeja plato sartén cuchara tenedor vaso jarrón reloj anillo collar corona pulsera "
          "zapatos botas camisa pantalón vestido corbata sombrero gafas guantes bufanda llaves billetera monedas tarjeta lápiz "
          "lapicero borrador regla carpeta sobre carta televisor refrigeradora lavadora horno microondas cama sofá armario espejo "
          "cuadro alfombra cortina puerta ventana ascensor trineo esquís patines dinosaurio dragón mapache tortuga estrella luna "
          "planeta nube árbol roca piedra flor manzana pan torta helado sandía pizza hamburguesa").split() + [
    "computadora de escritorio", "escalera mecánica", "silla de ruedas", "coche de bebé", "carrito de helados"]
# Con ~1 000 entradas (21-11-2026, piezas 3D) el vecino más cercano de casi cualquier cosa sale con z 3–5 («pirámide» →
# metrónomo, «tanque de guerra» → tanque elevado): los umbrales suben. Calibrado con 52 positivos y 50 negativos
# (precisión 0,50 → 1,00; se pierde «escobilla» → escoba, que pasaba por poco).
MARGEN_ANCLA = 0.04
Z_MINIMO = 4.0


@lru_cache(maxsize=1)
def anclas() -> tuple[str, ...]:
    """Las ANCLAS que de verdad no están en el catálogo: con las piezas, «piano», «martillo» o «manzana» ya están (y un
    ancla igual a una entrada le ganaría a esa entrada)."""
    return tuple(a for a in ANCLAS if not buscar(a, semantica=False))
_DIMINUTIVOS = ("illo", "illa", "illos", "illas", "ito", "ita", "itos", "itas", "cito", "cita", "ote", "ota")
_cerrojo = threading.Lock()
_indice: dict = {}


def firma_catalogo() -> str:
    return hashlib.sha1(json.dumps([[(o["id"], o["descripcion"]) for o in CATALOGO], anclas()], ensure_ascii=False).encode()).hexdigest()[:12]


def _vectores():
    """(modelo, V del catálogo, V de las anclas), calculados una vez por modelo. (None, None, None) sin modelo."""
    from backlot.local import vectores
    try:
        modelo = vectores.modelo()
    except Exception:  # noqa: BLE001 — sin modelo denso, solo reglas
        modelo = None
    if not modelo:
        return None, None, None
    clave = (modelo, firma_catalogo())
    with _cerrojo:
        if clave not in _indice:
            try:
                # ~1 000 descripciones: en disco (~/.cache/backlot-local/objetos-<firma>.npy), una vez por modelo y catálogo
                V = vectores.matriz([o["descripcion"] for o in CATALOGO], "documento", "objetos")
                A = vectores.lote(list(anclas()), "documento")
                if V is not None and A is not None and V.shape[1] != A.shape[1]:   # caché de otro modelo con el mismo nombre
                    V = vectores.lote([o["descripcion"] for o in CATALOGO], "documento")
            except Exception:  # noqa: BLE001
                V = A = None
            _indice.clear()
            _indice[clave] = (V, A)
        V, A = _indice[clave]
    return (modelo, V, A) if V is not None and A is not None else (None, None, None)


def puntajes(frase: str) -> tuple[str | None, list[tuple[float, str]], float, str]:
    """(modelo, [(similitud, id)] de mayor a menor, similitud de la ancla más cercana, esa ancla). Sin modelo: (None, [], 0, "")."""
    from backlot.local import vectores
    modelo, V, A = _vectores()
    if V is None:
        return None, [], 0.0, ""
    try:
        q = vectores.vector(frase.strip()[:200], "consulta")
    except Exception:  # noqa: BLE001
        q = None
    if q is None or q.shape[0] != V.shape[1]:
        return None, [], 0.0, ""
    q = q / (float(np.linalg.norm(q)) or 1.0)
    sims = V @ q
    orden = np.argsort(-sims, kind="stable")
    sa = A @ q
    k = int(np.argmax(sa))
    return modelo, [(float(sims[i]), CATALOGO[int(i)]["id"]) for i in orden], float(sa[k]), anclas()[k]


def parecido_de_letras(frase: str, id_: str) -> bool:
    """«bandeja» frente a «bandera»: mismo comienzo, otra palabra (y no un diminutivo del nombre)."""
    cabeza = G.normalizar(frase).split()[:1]
    if not cabeza:
        return False
    w = cabeza[0]
    for s in POR_ID[id_]["sinonimos"] + [POR_ID[id_]["nombre"]]:
        n = G.normalizar(s).split()[0]
        if w == n:
            return False
        base = n[:-1] if n[-1] in "aeo" else n
        if w.startswith(base) and w[len(base):] in _DIMINUTIVOS + ("es", "s"):
            return False
    for s in POR_ID[id_]["sinonimos"] + [POR_ID[id_]["nombre"]]:
        n = G.normalizar(s).split()[0]
        comun = len(next((w[:i] for i in range(min(len(w), len(n)), 0, -1) if w[:i] == n[:i]), ""))
        if comun >= 4:
            return True
    return False


def por_significado(frase: str) -> dict | None:
    """{id, sim, z, ancla, modelo} si la frase se parece claramente a una entrada del catálogo; si no, None."""
    modelo, lista, ancla_sim, ancla = puntajes(frase)
    if not lista:
        return None
    sims = np.array([s for s, _ in lista], dtype=np.float32)
    mejor = float(sims[0])
    z = (mejor - float(sims.mean())) / (float(sims.std()) or 1.0)
    if mejor >= ancla_sim + MARGEN_ANCLA and z >= Z_MINIMO and not parecido_de_letras(frase, lista[0][1]):
        return {"id": lista[0][1], "sim": round(mejor, 3), "z": round(z, 2), "ancla": ancla, "modelo": modelo}
    return None


def buscar(frase: str, semantica: bool = True) -> dict | None:
    """Reglas primero (nombre o sinónimo exacto, o uno dentro de la frase), luego significado.
    {id, fuente: "reglas" | "semantica", sim?, z?}"""
    o = por_nombre(frase)
    if o:
        return {"id": o["id"], "fuente": "reglas"}
    hall = en_texto(_norm(frase))
    if hall:
        return {"id": hall[0]["id"], "fuente": "reglas"}
    if semantica:
        s = por_significado(frase)
        if s:
            return {**s, "fuente": "semantica"}
    return None


if __name__ == "__main__":
    if "--generar" in sys.argv:
        d = generar_piezas()
        GENERADO.write_text(json.dumps(d, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
        print(f"{d['total']} entradas generadas, {len(d['omitidas'])} piezas omitidas → {GENERADO}")
        sys.exit(0)
    print(f"{len(CATALOGO)} objetos · categorías: {', '.join(CATEGORIAS)}")
    for f in sys.argv[1:]:
        m, lista, sa, ancla = puntajes(f)
        print(f, "→", buscar(f), lista[:3], f"ancla {ancla} {sa:.3f}" if m else "sin modelo")
