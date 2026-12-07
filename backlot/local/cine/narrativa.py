"""Pedido en español → biblia narrativa + storyboard de cine, SIN IA (contrato en CINE.md).

    .venv/bin/python -m backlot.local.cine.narrativa "una profesora explica qué es la IA y un estudiante pregunta"

1. interpretar(texto): tipo de narrativa (los 10 del contrato), personajes con rol, género,
   actor y nombre, lugar, tema, la pregunta o necesidad, la duración (30 s si no se dice) y
   lo que el pedido cuenta que pasa («levanta la mano y pregunta cómo aprende una máquina»).
2. componer(texto): tomas por beat según la familia del tipo (educativa, comercial o general),
   con diálogo de plantillas en español del Perú; lo que el pedido dice manda sobre la plantilla.
   Cámaras coherentes: plano de dos para situar, medio o primer plano a quien habla, sobre el
   hombro en las respuestas. Apariencia y colores fijos en todo el video (semilla del texto).
3. Honesto: lo que excede las plantillas (peleas, más de 4 personajes, criaturas…) va a
   plan["avisos"] y plan["limitaciones"], y sale la versión más cercana que sí se puede armar.

El plan de cine se vuelve escenas de Backlot en guion.cine (tres: "cine", datos.cine).
"""

from __future__ import annotations

import hashlib
import json
import random
import re
import sys

from backlot.local.cine import gramatica as G
from backlot.local.cine import labios

# ── Contenido educativo: conceptos con explicación verificada ───────────────
# Cada uno: explicación corta y clara, un ejemplo, la aplicación en la vida diaria y el resumen.
# Lo que no está aquí se arma con frases generales y se avisa (nada inventado como si fuera un dato).
CONCEPTOS: list[dict] = [
    {"patron": r"inteligencia artificial|\bia\b", "nombre": "la inteligencia artificial", "corto": "la inteligencia artificial", "objeto": "laptop",
     "definicion": "La inteligencia artificial son programas que aprenden de muchos ejemplos para reconocer patrones y tomar decisiones.",
     "definicion_corta": "Son programas que aprenden de ejemplos y luego deciden.",
     "pregunta": "¿cómo aprende una máquina?",
     "ejemplo": "Con ejemplos. Si le muestras miles de fotos de gatos, encuentra lo que se repite y reconoce un gato que nunca vio.",
     "ejemplo_corto": "Le muestras miles de fotos de gatos y aprende a reconocer uno nuevo.",
     "aplicacion_s": "¡Por eso el teclado del celular adivina mi siguiente palabra!",
     "aplicacion_p": "Por eso el teclado de tu celular adivina tu siguiente palabra.",
     "confirma": "Exacto. Aprendió de cómo escribe mucha gente.",
     "resumen": "En resumen: la inteligencia artificial aprende de ejemplos, encuentra patrones y nos ayuda a decidir.",
     "resumen_corto": "La inteligencia artificial aprende de ejemplos y encuentra patrones.",
     "vinetas": ["Aprende de ejemplos", "Encuentra patrones", "Ayuda a decidir"],
     "extra": ("¿Y la inteligencia artificial se puede equivocar?", "Sí, por eso una persona siempre revisa lo que responde."),
     "preguntas": [(r"piens|sient|concien", "No piensa ni siente como nosotros: calcula cuál es la respuesta más probable."),
                   (r"equivoc|error|falla", "Sí, se equivoca cuando sus ejemplos son pocos o malos; por eso revisamos lo que responde."),
                   (r"reemplaz|trabajo|empleo", "Hace tareas repetitivas, pero las personas seguimos decidiendo qué hacer con sus resultados."),
                   (r"aprend|entren|ensen", None)]},
    {"patron": r"aprendizaje automatico|machine learning|aprendizaje de maquina", "nombre": "el aprendizaje automático",
     "corto": "el aprendizaje automático", "objeto": "laptop",
     "definicion": "El aprendizaje automático es la parte de la inteligencia artificial que aprende de datos, sin que le escribas cada regla.",
     "definicion_corta": "Es cuando un programa aprende de datos, sin reglas escritas.",
     "pregunta": "¿y de dónde saca los datos?",
     "ejemplo": "De ejemplos reales. Si le das miles de correos marcados como basura, aprende a separar los nuevos solo.",
     "ejemplo_corto": "Con miles de correos marcados, aprende a separar la basura.",
     "aplicacion_s": "¡Por eso mi correo separa los mensajes de publicidad!",
     "aplicacion_p": "Por eso tu correo separa solo los mensajes de publicidad.",
     "confirma": "Exacto, aprendió de muchos ejemplos.",
     "resumen": "En resumen: con buenos ejemplos, el programa aprende la regla por su cuenta.",
     "resumen_corto": "Con buenos ejemplos, el programa aprende la regla.",
     "vinetas": ["Datos de ejemplo", "Aprende la regla", "Se usa con datos nuevos"],
     "extra": ("¿Y si los ejemplos están mal?", "Entonces aprende mal; por eso los datos se revisan con cuidado."), "preguntas": []},
    {"patron": r"\binternet\b|\bla web\b", "nombre": "internet", "corto": "internet", "objeto": "celular",
     "definicion": "Internet es una red que conecta millones de computadoras y celulares para que compartan información.",
     "definicion_corta": "Es una red que conecta computadoras y celulares de todo el mundo.",
     "pregunta": "¿cómo llega un video hasta mi celular?",
     "ejemplo": "El video viaja en pedacitos por cables y antenas, y tu celular los vuelve a juntar en segundos.",
     "ejemplo_corto": "Viaja en pedacitos y tu celular los vuelve a juntar.",
     "aplicacion_s": "¡Por eso a veces el video se queda cargando!",
     "aplicacion_p": "Por eso, cuando la señal es débil, los pedacitos tardan y el video se queda cargando.",
     "confirma": "Así es: faltan pedacitos por llegar.",
     "resumen": "En resumen: internet conecta equipos de todo el mundo y la información viaja en pedacitos.",
     "resumen_corto": "Internet conecta equipos y la información viaja en pedacitos.",
     "vinetas": ["Conecta equipos", "Viaja en pedacitos", "Se vuelve a juntar"],
     "extra": ("¿Y quién es dueño de internet?", "Nadie en particular: es una red de muchas redes que se ponen de acuerdo."), "preguntas": []},
    {"patron": r"\bla nube\b|computacion en la nube|\bcloud\b", "nombre": "la nube", "corto": "la nube", "objeto": "laptop",
     "definicion": "La nube es guardar tus archivos en computadoras de una empresa, a las que entras por internet.",
     "definicion_corta": "Es guardar tus archivos en otras computadoras, por internet.",
     "pregunta": "¿y mis fotos dónde se guardan?",
     "ejemplo": "En un centro de datos lejos de aquí. Las ves desde cualquier celular, entrando con tu clave.",
     "ejemplo_corto": "En un centro de datos, y las ves con tu clave.",
     "aplicacion_s": "¡Entonces si pierdo el celular no pierdo mis fotos!",
     "aplicacion_p": "Por eso, si pierdes el celular, tus fotos siguen a salvo.",
     "confirma": "Exacto, si tienes activada la copia.",
     "resumen": "En resumen: la nube guarda tus archivos en otras computadoras y los ves por internet.",
     "resumen_corto": "La nube guarda tus archivos y los ves por internet.",
     "vinetas": ["Guarda tus archivos", "Entras con tu clave", "Desde cualquier lugar"],
     "extra": ("¿Y es seguro?", "Sí, si usas una clave fuerte y la verificación en dos pasos."), "preguntas": []},
    {"patron": r"ciberseguridad|contrasena|contrasenas|clave segura|seguridad digital|phishing|estafas? (?:digital|por internet|virtual)",
     "nombre": "la ciberseguridad", "corto": "la ciberseguridad", "objeto": "celular",
     "definicion": "La ciberseguridad es cuidar tus cuentas y tus datos para que nadie entre sin permiso.",
     "definicion_corta": "Es cuidar tus cuentas para que nadie entre sin permiso.",
     "pregunta": "¿cómo hago una contraseña segura?",
     "ejemplo": "Usa una frase larga que solo tú recuerdes, con números y signos, y una distinta para cada cuenta.",
     "ejemplo_corto": "Una frase larga, con números, y distinta en cada cuenta.",
     "aplicacion_s": "¡Entonces no debo usar mi cumpleaños como clave!",
     "aplicacion_p": "Y activa la verificación en dos pasos: aunque sepan tu clave, no pueden entrar.",
     "confirma": "Exacto, esa es la primera que prueban.",
     "resumen": "En resumen: claves largas, una por cuenta y verificación en dos pasos.",
     "resumen_corto": "Claves largas y una por cuenta.",
     "vinetas": ["Claves largas", "Una por cuenta", "Verificación en dos pasos"],
     "extra": ("¿Y si me llega un mensaje pidiendo mi clave?", "No la des nunca: ningún banco te la pide por mensaje."), "preguntas": [],
     "pasos": ["piensa una frase larga que solo tú recuerdes", "agrégale números y signos", "activa la verificación en dos pasos"]},
    {"patron": r"fotosintesis", "nombre": "la fotosíntesis", "corto": "la fotosíntesis", "objeto": "flor",
     "definicion": "La fotosíntesis es cómo las plantas fabrican su alimento con la luz del sol, el agua y el aire.",
     "definicion_corta": "Es cómo las plantas fabrican su alimento con luz.",
     "pregunta": "¿y de dónde sacan la energía?",
     "ejemplo": "De la luz. Las hojas la atrapan, toman agua de la raíz y aire, y fabrican azúcar para crecer.",
     "ejemplo_corto": "Las hojas atrapan la luz y fabrican su alimento.",
     "aplicacion_s": "¡Por eso las plantas se estiran hacia la ventana!",
     "aplicacion_p": "Por eso una planta sin luz se pone amarilla y deja de crecer.",
     "confirma": "Así es, buscan la luz.",
     "resumen": "En resumen: con luz, agua y aire, la planta fabrica su alimento y nos deja oxígeno.",
     "resumen_corto": "Con luz, agua y aire, la planta fabrica su alimento.",
     "vinetas": ["Luz del sol", "Agua y aire", "Alimento y oxígeno"],
     "extra": ("¿Y el oxígeno de dónde sale?", "Es lo que la planta suelta mientras fabrica su alimento."), "preguntas": []},
    {"patron": r"ciclo del agua", "nombre": "el ciclo del agua", "corto": "el ciclo del agua", "objeto": None,
     "definicion": "El ciclo del agua es su viaje: se evapora, forma nubes, cae como lluvia y vuelve a empezar.",
     "definicion_corta": "Es el viaje del agua: sube, forma nubes y cae.",
     "pregunta": "¿y por qué llueve?",
     "ejemplo": "El sol calienta el mar, el vapor sube y se enfría, forma nubes y, cuando pesan mucho, llueve.",
     "ejemplo_corto": "El vapor sube, forma nubes y cuando pesan, llueve.",
     "aplicacion_s": "¡Entonces el agua de la lluvia puede venir del mar!",
     "aplicacion_p": "Por eso el agua que tomas hoy pudo ser lluvia en la sierra hace semanas.",
     "confirma": "Exacto, el agua siempre está viajando.",
     "resumen": "En resumen: el agua se evapora, forma nubes, llueve y vuelve a empezar.",
     "resumen_corto": "El agua se evapora, forma nubes y llueve.",
     "vinetas": ["Se evapora", "Forma nubes", "Cae como lluvia"],
     "extra": ("¿Y el agua se acaba?", "No desaparece, pero el agua limpia sí escasea; por eso la cuidamos."), "preguntas": []},
    {"patron": r"reciclaj\w*|reciclar|separar (?:la )?basura|residuos", "nombre": "el reciclaje", "corto": "el reciclaje", "objeto": "botella",
     "definicion": "Reciclar es separar lo que botamos para que el plástico, el papel y el vidrio se conviertan en algo nuevo.",
     "definicion_corta": "Es separar lo que botamos para que vuelva a servir.",
     "pregunta": "¿y cómo empiezo en mi casa?",
     "ejemplo": "Con tres bolsas: una para plástico, otra para papel y otra para lo orgánico. Y lava los envases antes.",
     "ejemplo_corto": "Con tres bolsas: plástico, papel y orgánico.",
     "aplicacion_s": "¡Entonces las botellas que boto pueden volver a ser botellas!",
     "aplicacion_p": "Así, una botella de plástico puede volver a ser una botella o hasta un polo.",
     "confirma": "Así es, si llegan limpias.",
     "resumen": "En resumen: separa, limpia y entrega. Lo que reciclas vuelve a servir.",
     "resumen_corto": "Separa, limpia y entrega: así se recicla.",
     "vinetas": ["Separa", "Limpia", "Entrega"],
     "extra": ("¿Y el vidrio roto?", "Envuélvelo en papel y márcalo, para que nadie se corte."), "preguntas": [],
     "pasos": ["separa plástico, papel y orgánico", "enjuaga los envases", "llévalos al punto de acopio"]},
    {"patron": r"ahorr\w*|presupuesto|finanzas personales", "nombre": "el ahorro", "corto": "el ahorro", "objeto": None,
     "definicion": "Ahorrar es separar una parte de lo que ganas antes de gastar, para tener tranquilidad mañana.",
     "definicion_corta": "Es separar una parte de lo que ganas antes de gastar.",
     "pregunta": "¿y cuánto debería ahorrar?",
     "ejemplo": "Empieza con poco: si ganas cien soles, separa diez apenas cobras y no los toques.",
     "ejemplo_corto": "Si ganas cien soles, separa diez apenas cobras.",
     "aplicacion_s": "¡Entonces primero ahorro y después gasto!",
     "aplicacion_p": "Anota tus gastos una semana y verás en qué se te va la plata.",
     "confirma": "Exacto, ese es el truco.",
     "resumen": "En resumen: separa primero, anota tus gastos y sé constante.",
     "resumen_corto": "Para ahorrar, separa primero y sé constante.",
     "vinetas": ["Separa primero", "Anota tus gastos", "Sé constante"],
     "extra": ("¿Y si un mes no puedo?", "No pasa nada: retoma el siguiente; lo importante es la costumbre."), "preguntas": [],
     "pasos": ["separa una parte apenas cobras", "anota tus gastos de la semana", "guarda tu ahorro donde no lo veas"]},
    {"patron": r"sistema solar|los planetas", "nombre": "el sistema solar", "corto": "el sistema solar", "objeto": "planeta",
     "definicion": "El sistema solar es el Sol y todo lo que gira a su alrededor: ocho planetas, sus lunas y muchas rocas.",
     "definicion_corta": "Es el Sol y los ocho planetas que giran a su alrededor.",
     "pregunta": "¿por qué la Tierra gira alrededor del Sol?",
     "ejemplo": "Porque la gravedad del Sol la jala mientras la Tierra avanza; por eso da vueltas sin caer.",
     "ejemplo_corto": "La gravedad del Sol la jala mientras avanza.",
     "aplicacion_s": "¡Y una vuelta completa dura un año!",
     "aplicacion_p": "Cada vuelta de la Tierra alrededor del Sol dura un año.",
     "confirma": "Exacto, unos trescientos sesenta y cinco días.",
     "resumen": "En resumen: el Sol está al centro y los planetas giran a su alrededor por la gravedad.",
     "resumen_corto": "El Sol al centro y los planetas girando a su alrededor.",
     "vinetas": ["El Sol al centro", "Ocho planetas", "La gravedad los une"],
     "extra": ("¿Y cuál es el planeta más grande?", "Júpiter: dentro de él cabrían más de mil Tierras."), "preguntas": []},
    {"patron": r"gravedad", "nombre": "la gravedad", "corto": "la gravedad", "objeto": "pelota",
     "definicion": "La gravedad es la fuerza que jala las cosas hacia la Tierra; por eso todo cae al suelo.",
     "definicion_corta": "Es la fuerza que jala todo hacia la Tierra.",
     "pregunta": "¿y por qué la Luna no se cae?",
     "ejemplo": "Sí cae, pero avanza tan rápido que siempre se pasa de largo; por eso da vueltas alrededor de la Tierra.",
     "ejemplo_corto": "Cae, pero avanza tan rápido que da vueltas.",
     "aplicacion_s": "¡Por eso la pelota siempre vuelve a bajar!",
     "aplicacion_p": "Por eso, si sueltas una pelota, siempre cae.",
     "confirma": "Exacto.",
     "resumen": "En resumen: la gravedad jala todo hacia la Tierra y mantiene a la Luna dando vueltas.",
     "resumen_corto": "La gravedad jala todo hacia la Tierra.",
     "vinetas": ["Jala hacia abajo", "Todo cae", "La Luna gira"],
     "extra": ("¿Y en la Luna pesamos menos?", "Sí, su gravedad es más débil: saltarías mucho más alto."), "preguntas": []},
    {"patron": r"energia solar|paneles? solar(?:es)?", "nombre": "la energía solar", "corto": "la energía solar", "objeto": "foco",
     "definicion": "La energía solar es la electricidad que sacamos de la luz del sol con paneles.",
     "definicion_corta": "Es electricidad que sale de la luz del sol.",
     "pregunta": "¿y qué pasa de noche?",
     "ejemplo": "De día el panel carga una batería, y de noche usas lo que guardaste.",
     "ejemplo_corto": "El panel carga una batería para la noche.",
     "aplicacion_s": "¡Entonces una casa en el campo puede tener luz sin cables!",
     "aplicacion_p": "Por eso en zonas alejadas un panel pequeño ya da luz para la casa.",
     "confirma": "Así es, y sin humo.",
     "resumen": "En resumen: el panel convierte la luz en electricidad y la batería la guarda.",
     "resumen_corto": "El panel convierte la luz en electricidad.",
     "vinetas": ["Luz del sol", "Panel", "Batería"],
     "extra": ("¿Y si está nublado?", "Produce menos, pero sigue produciendo."), "preguntas": []},
    {"patron": r"lavado de manos|lavar(?:se)? las manos|higiene de manos", "nombre": "el lavado de manos", "corto": "el lavado de manos",
     "objeto": None,
     "definicion": "Lavarse las manos con agua y jabón quita los microbios que no vemos y nos protege de enfermarnos.",
     "definicion_corta": "Con agua y jabón quitas los microbios que no ves.",
     "pregunta": "¿cuánto tiempo me tengo que lavar?",
     "ejemplo": "Al menos veinte segundos, frotando palmas, dedos y uñas, y luego enjuagas bien.",
     "ejemplo_corto": "Veinte segundos, frotando palmas, dedos y uñas.",
     "aplicacion_s": "¡Entonces antes de comer y al llegar a casa!",
     "aplicacion_p": "Hazlo antes de comer, después del baño y al llegar a casa.",
     "confirma": "Exacto, esos son los momentos clave.",
     "resumen": "En resumen: agua, jabón y veinte segundos, en los momentos clave.",
     "resumen_corto": "Agua, jabón y veinte segundos: así te lavas bien.",
     "vinetas": ["Agua y jabón", "Veinte segundos", "Antes de comer"],
     "extra": ("¿Y el alcohol en gel sirve?", "Sirve cuando no hay agua, pero el jabón sigue siendo lo mejor."), "preguntas": [],
     "pasos": ["mójate las manos y pon jabón", "frota palmas, dedos y uñas veinte segundos", "enjuaga y sécate bien"]},
    {"patron": r"alimentacion saludable|comer sano|loncheras? saludables?|nutricion", "nombre": "la alimentación saludable",
     "corto": "la alimentación saludable", "objeto": None,
     "definicion": "Comer sano es elegir alimentos variados: frutas, verduras, menestras y agua, con menos azúcar.",
     "definicion_corta": "Es comer variado: frutas, verduras y agua.",
     "pregunta": "¿y qué pongo en mi lonchera?",
     "ejemplo": "Una fruta, un pan con queso o huevo, y agua. Las bebidas azucaradas, solo de vez en cuando.",
     "ejemplo_corto": "Una fruta, un pan con queso y agua.",
     "aplicacion_s": "¡Entonces cambio la gaseosa por agua!",
     "aplicacion_p": "Llena la mitad del plato con verduras y toma agua en vez de bebidas azucaradas.",
     "confirma": "Exacto, tu cuerpo lo agradece.",
     "resumen": "En resumen: variedad, frutas y verduras, más agua y menos azúcar.",
     "resumen_corto": "Comer sano es variedad, verduras y más agua.",
     "vinetas": ["Variedad", "Frutas y verduras", "Más agua"],
     "extra": ("¿Y los dulces están prohibidos?", "No, pero son para ocasiones especiales."), "preguntas": [],
     "pasos": ["pon una fruta", "agrega un pan con queso o huevo", "acompaña con agua"]},
    {"patron": r"\bexcel\b|hojas? de calculo", "nombre": "Excel", "corto": "Excel", "objeto": "laptop",
     "definicion": "Excel es una hoja de cálculo: una tabla que hace las cuentas sola cuando cambias los números.",
     "definicion_corta": "Es una tabla que hace las cuentas sola.",
     "pregunta": "¿cómo sumo una columna?",
     "ejemplo": "Escribe igual, SUMA, y elige las celdas entre paréntesis. Si cambias un número, el total se actualiza solo.",
     "ejemplo_corto": "Igual, SUMA y las celdas entre paréntesis.",
     "aplicacion_s": "¡Entonces puedo llevar mis gastos del mes ahí!",
     "aplicacion_p": "Así llevas tus gastos del mes sin hacer cuentas a mano.",
     "confirma": "Exacto, y sin equivocarte.",
     "resumen": "En resumen: Excel ordena tus datos y hace las cuentas por ti.",
     "resumen_corto": "Excel ordena tus datos y hace las cuentas.",
     "vinetas": ["Ordena datos", "Hace cuentas", "Se actualiza solo"],
     "extra": ("¿Y si me equivoco en una celda?", "Corriges el número y todo se vuelve a calcular."), "preguntas": [],
     "pasos": ["escribe tus datos en una columna", "ponte en la celda del total", "escribe igual, SUMA y elige las celdas"]},
    {"patron": r"algoritmo|programacion|programar\b|\bcodigo\b", "nombre": "un algoritmo", "corto": "un algoritmo", "objeto": "laptop",
     "definicion": "Un algoritmo es una lista de pasos ordenados para resolver un problema, como una receta.",
     "definicion_corta": "Es una lista de pasos ordenados, como una receta.",
     "pregunta": "¿y cómo lo entiende la computadora?",
     "ejemplo": "Escribimos esos pasos en un lenguaje de programación y la computadora los sigue uno por uno.",
     "ejemplo_corto": "Los escribimos en código y la computadora los sigue.",
     "aplicacion_s": "¡Entonces una receta de cocina también es un algoritmo!",
     "aplicacion_p": "Hasta preparar un ceviche es un algoritmo: pasos en orden, de principio a fin.",
     "confirma": "Exacto, pasos en orden.",
     "resumen": "En resumen: un algoritmo son pasos ordenados, y programar es escribirlos para la computadora.",
     "resumen_corto": "Un algoritmo son pasos ordenados que la computadora sigue.",
     "vinetas": ["Pasos ordenados", "Uno por uno", "Resuelven un problema"],
     "extra": ("¿Y si un paso está mal?", "La computadora lo hace igual; por eso probamos y corregimos."), "preguntas": []},
    {"patron": r"cambio climatico|calentamiento global", "nombre": "el cambio climático", "corto": "el cambio climático", "objeto": "planeta",
     "definicion": "El cambio climático es el aumento de la temperatura del planeta por los gases que soltamos al quemar combustibles.",
     "definicion_corta": "Es el planeta calentándose por los gases que soltamos.",
     "pregunta": "¿y qué puedo hacer yo?",
     "ejemplo": "Camina o usa bicicleta en trayectos cortos, apaga lo que no usas y cuida el agua.",
     "ejemplo_corto": "Camina más, apaga lo que no usas y cuida el agua.",
     "aplicacion_s": "¡Entonces apagar la luz también ayuda!",
     "aplicacion_p": "Cada foco que apagas es energía que no se tiene que producir.",
     "confirma": "Así es, todo suma.",
     "resumen": "En resumen: el planeta se calienta por los gases, y cada acción pequeña ayuda.",
     "resumen_corto": "Contra el cambio climático, cada acción pequeña ayuda.",
     "vinetas": ["Menos gases", "Ahorra energía", "Todo suma"],
     "extra": ("¿Y sirve si lo hago solo yo?", "Sí, y si lo haces, otros te copian."), "preguntas": []},
    {"patron": r"emprend\w*|negocio propio", "nombre": "el emprendimiento", "corto": "el emprendimiento", "objeto": None,
     "definicion": "Emprender es empezar un negocio propio resolviendo un problema que otras personas tienen.",
     "definicion_corta": "Es empezar un negocio que resuelve un problema.",
     "pregunta": "¿y por dónde empiezo?",
     "ejemplo": "Empieza pequeño: véndele a diez personas, pregúntales qué mejorar y recién ahí invierte más.",
     "ejemplo_corto": "Véndele a diez personas y pregúntales qué mejorar.",
     "aplicacion_s": "¡Entonces primero pruebo con pocos clientes!",
     "aplicacion_p": "Y lleva tus cuentas desde el primer día, aunque vendas poco.",
     "confirma": "Exacto, así arriesgas poco.",
     "resumen": "En resumen: resuelve un problema, empieza pequeño y escucha a tus clientes.",
     "resumen_corto": "Para emprender, empieza pequeño y escucha a tus clientes.",
     "vinetas": ["Resuelve un problema", "Empieza pequeño", "Escucha a tus clientes"],
     "extra": ("¿Y si me va mal al inicio?", "Es normal: cada error te dice qué cambiar."), "preguntas": [],
     "pasos": ["elige un problema que conozcas", "véndele a diez personas", "pregúntales qué mejorar"]},
]
_GENERICO = {
    "definicion": "{Tema} es más fácil de entender de lo que parece, si lo vemos paso a paso.",
    "definicion_corta": "{Tema} se entiende mejor paso a paso.",
    "pregunta": "¿me da un ejemplo?",
    "ejemplo": "Piensa en un caso de todos los días y fíjate qué pasa primero, qué pasa después y por qué.",
    "ejemplo_corto": "Piensa en un caso de todos los días, paso a paso.",
    "aplicacion_s": "¡Entonces lo puedo ver en mi día a día!",
    "aplicacion_p": "Cuando lo reconoces en tu día a día, ya no se te olvida.",
    "confirma": "Exacto.",
    "resumen": "En resumen: {tema} se entiende mejor con ejemplos de todos los días.",
    "resumen_corto": "{Tema} se entiende con ejemplos de todos los días.",
    "vinetas": ["Paso a paso", "Con ejemplos", "En tu día a día"],
    "extra": ("¿Y dónde aprendo más?", "Pregunta, practica y comparte lo que aprendes."), "preguntas": [], "objeto": None,
}
# Productos: (expresión, objeto 3D de modelos3d, lo que dice quien busca, beneficios, «busca»).
PRODUCTOS: list[tuple[str, str | None, str, list[str], str]] = [
    (r"botella|tomatodo|termo|cantimplora", "botella", "Siempre compro agua en botellitas y se me acumulan.",
     ["mantiene tu agua fría por horas", "se rellena todos los días", "cabe en tu mochila"], "algo para llevar agua"),
    (r"zapatilla|zapato|polo|casaca|ropa|vestido|pantalon|mochila|cartera|chompa", "caja", "Lo último que compré me duró muy poco.",
     ["da comodidad todo el día", "tiene costuras resistentes", "combina con todo"], "algo cómodo"),
    (r"celular|telefono|laptop|computadora|audifono|tablet|parlante|reloj inteligente", None, "Mi equipo ya no me dura ni medio día.",
     ["tiene batería para todo el día", "es fácil de usar", "viene con garantía"], "un equipo que dure"),
    (r"curso|taller|capacitacion|clases de|programa de", "laptop", "Quiero aprender, pero no tengo mucho tiempo.",
     ["te deja aprender a tu ritmo", "tiene práctica con casos reales", "viene con el acompañamiento de un profesor"], "algo para aprender"),
    (r"pan\b|panes|torta|postre|cafe|jugo|menu|almuerzo|pollo|helado|hamburguesa|comida|desayuno|keke|alfajor", None,
     "Tengo poco tiempo para comer.", ["lleva insumos frescos", "sale rápido", "tiene precio justo"], "algo rico"),
    (r"protector solar|bloqueador|crema|vitamina|botiquin", None, "Siempre se me olvida cuidarme.",
     ["es fácil de usar", "se usa todos los días", "viene con orientación de un profesional"], "algo para cuidarme"),
    (r"servicio|delivery|limpieza|reparacion|mantenimiento|instalacion|mudanza", None, "La última vez llegaron tarde y cobraron de más.",
     ["llega a tiempo", "tiene personal de confianza", "cobra lo justo"], "un servicio de confianza"),
]
_PRODUCTO_GENERICO = (None, None, "Lo último que compré no me duró nada.", ["es fácil de usar", "tiene buena calidad", "tiene precio justo"],
                      "algo bueno")
# Verbo en plural para «estas zapatillas»: «tiene» → «tienen».
_PLURAL_VERBO = {"es": "son", "tiene": "tienen", "mantiene": "mantienen", "cabe": "caben", "da": "dan", "viene": "vienen", "lleva": "llevan",
                 "sale": "salen", "combina": "combinan", "llega": "llegan", "cobra": "cobran", "dura": "duran", "te": "te", "se": "se",
                 "rellena": "rellenan", "usa": "usan", "deja": "dejan"}
MARCAS = re.compile(r"\b(?:coca ?cola|pepsi|inca ?kola|nike|adidas|puma|apple|iphone|samsung|huawei|xiaomi|sony|disney|marvel|pokemon|"
                    r"nestle|starbucks|mcdonald\w*|kfc|bembos|plaza vea|tottus|ripley|falabella|movistar|entel|bitel|interbank|bbva|"
                    r"yape|plin|netflix|tiktok|instagram|facebook|google|chatgpt|openai)\b")
_DIGITOS = {"un": 1, "una": 1, "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6}
_PREGUNTAS = {"que": "qué", "como": "cómo", "cuando": "cuándo", "donde": "dónde", "cual": "cuál", "cuales": "cuáles", "quien": "quién",
              "quienes": "quiénes", "cuanto": "cuánto", "cuanta": "cuánta", "cuantos": "cuántos", "cuantas": "cuántas"}
_PRIMERA = {"puede": "puedo", "debe": "debo", "tiene": "tengo", "quiere": "quiero", "necesita": "necesito", "sabe": "sé", "hace": "hago",
            "su": "mi", "sus": "mis", "le": "me"}
ETIQUETAS = ["Clásica", "Otro reparto", "Más cerca"]
DESCRIPCION_LUGAR = {
    "aula": "Un aula de día, con pizarra y carpetas.", "oficina": "Una oficina luminosa, con escritorio y una planta.",
    "estudio": "Un estudio de grabación con fondo liso y luces suaves.", "auditorio": "Un auditorio con escenario, atril y butacas.",
    "sala": "Una sala acogedora, con sofá y una mesa baja.",
}


# ── Texto → fichas ──────────────────────────────────────────────────────────
def _expandir(texto: str) -> str:
    for patron, cambio in G.EXPANDIR:
        texto = re.sub(patron, cambio, texto)
    return re.sub(r"(?i)\b(?:la|una) ia\b", lambda m: m.group(0)[:-2] + "inteligencia artificial", texto)


class _Texto:
    """Palabras del pedido normalizadas y alineadas con las originales (para devolver «qué», «máquina» con tildes)."""

    def __init__(self, texto: str) -> None:
        self.original = texto
        self.palabras = list(re.finditer(r"[0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñ%$/]+", texto))
        self.norm_palabras = [G.normalizar(m.group(0)) or m.group(0).lower() for m in self.palabras]
        partes, self.tramos, pos = [], [], 0
        for w in self.norm_palabras:
            self.tramos.append((pos, pos + len(w)))
            partes.append(w)
            pos += len(w) + 1
        self.norm = " ".join(partes)
        # Comillas: su texto es literal, no se lee como acciones.
        self.citas = []
        for m in re.finditer(r"[«\"“]([^»\"”]{2,240})[»\"”]", texto):
            dentro = [k for k, p in enumerate(self.palabras) if m.start(1) <= p.start() < m.end(1)]
            if dentro:
                self.citas.append({"texto": m.group(1).strip(), "desde": dentro[0], "hasta": dentro[-1]})
        self.comas = {k for k, p in enumerate(self.palabras) if k and "," in texto[self.palabras[k - 1].end(): p.start()]}
        self.oraciones = []  # índice de palabra donde empieza cada oración
        for k, p in enumerate(self.palabras):
            antes = texto[self.palabras[k - 1].end(): p.start()] if k else ""
            if k == 0 or re.search(r"[.;!?]", antes):
                self.oraciones.append(k)

    def palabra_en(self, pos: int) -> int:
        for k, (a, b) in enumerate(self.tramos):
            if pos < b + 1:
                return k
        return len(self.tramos) - 1

    def oracion_de(self, k: int) -> int:
        return max((i for i, ini in enumerate(self.oraciones) if ini <= k), default=0)

    def original_de(self, a: int, b: int) -> str:
        """Texto original (con tildes y signos) de las palabras que cubren norm[a:b]."""
        ks = [k for k, (x, y) in enumerate(self.tramos) if x < b and y > a]
        if not ks:
            return ""
        return re.sub(r"\s+", " ", self.original[self.palabras[ks[0]].start(): self.palabras[ks[-1]].end()]).strip()

    def enmascarado(self) -> str:
        """norm sin el texto entre comillas (lo literal no son acciones)."""
        n = list(self.norm)
        for c in self.citas:
            a, b = self.tramos[c["desde"]][0], self.tramos[c["hasta"]][1]
            n[a:b] = " " * (b - a)
        return "".join(n)


def _duracion(norm: str) -> int | None:
    m = re.search(r"\b(\d{1,3})\s*(?:s|seg|segs|segundo|segundos)\b", norm)
    if m:
        return int(m.group(1))
    if re.search(r"\bmedio minuto\b", norm):
        return 30
    m = re.search(r"\b(\d+|un|uno|dos)\s*(?:min|minuto|minutos)\b", norm)
    if m:
        return 60 * (int(m.group(1)) if m.group(1).isdigit() else _DIGITOS.get(m.group(1), 1))
    return None


def _cantidad(norm: str, ini: int) -> int:
    previas = norm[:ini].split()[-2:]
    for w in reversed(previas):
        if w.isdigit():
            return int(w)
        if w in _DIGITOS:
            return _DIGITOS[w]
    return 2


def _es_objeto(norm: str, ini: int) -> bool:
    """«a un estudiante», «con su amiga», «al cliente»: la mención es a quien se habla, no quien actúa."""
    previas = norm[:ini].split()[-3:]
    if not previas:
        return False
    if previas[-1] in ("a", "al", "con", "para", "del", "entre", "le", "les", "sobre", "ante"):
        return True
    return len(previas) >= 2 and previas[-2] in ("a", "con", "para", "de", "entre", "ante") and previas[-1] in (
        "un", "una", "el", "la", "los", "las", "su", "sus", "mi", "tu", "unos", "unas", "dos", "tres", "otro", "otra")


def _personajes(t: _Texto, norm: str) -> tuple[list[dict], list[str], list[str]]:
    """Personajes por rol y género. «la profesora» vuelve a ser la misma; «un estudiante… otro estudiante», «mi pata y su
    causa» son dos; «dos amigos» son dos (y «un amigo» después es uno de ellos)."""
    avisos, limites = [], []
    lista: list[dict] = []
    for m in G.buscar_roles(norm):
        if _no_es_personaje(norm, m):
            continue
        dentro = m["forma"].split()
        previa = dentro[0] if len(dentro) > 1 and dentro[0] in _DEFINIDOS | _POSESIVOS | {"un", "una"} else (norm[: m["ini"]].split() or [""])[-1]
        iguales = [p for p in lista if p["rol"] == m["rol"] and p["genero"] == m["genero"]]
        if m["plural"]:
            n = _cantidad(norm, m["ini"])
            faltan = max(0, n - len(iguales))
            for _ in range(faltan):
                lista.append(dict(_nuevo(m), de_plural=True))
            for p in (iguales + lista[len(lista) - faltan:])[:n]:
                p["menciones"].append(m)
            if n > 4:
                limites.append(f"Pediste {n} {m['palabra']}: se muestran hasta 4 personajes en total.")
            continue
        if not iguales or previa in ("otro", "otra", "segundo", "segunda"):
            lista.append(dict(_nuevo(m), det=previa))
        elif previa in ("un", "una"):
            libre = next((p for p in iguales if p.get("de_plural") and not p.get("reclamado")), None)
            if libre:
                libre["reclamado"] = True
                libre["menciones"].append(m)
            else:
                lista.append(dict(_nuevo(m), det=previa))
        elif previa in _POSESIVOS:
            mismo = next((p for p in iguales if p.get("det") in (previa, None) or p.get("det") in _DEFINIDOS), None)
            if mismo and not (mismo.get("det") in _POSESIVOS and mismo.get("det") != previa):
                mismo["menciones"].append(m)
            else:
                lista.append(dict(_nuevo(m), det=previa))
        else:
            iguales[-1]["menciones"].append(m)
    if len(lista) > 4:
        quitados = lista[4:]
        lista = lista[:4]
        nombres = ", ".join(dict.fromkeys(q["mostrado"] for q in quitados))
        limites.append(f"Se muestran hasta 4 personajes: quedan fuera {nombres}.")
    return lista, avisos, limites


def _nuevo(m: dict) -> dict:
    return {"rol": m["rol"], "genero": m["genero"], "mostrado": m["mostrado"], "actor": m["actor"], "trato": m["trato"],
            "peso": m["peso"], "menciones": [m], "nombre_propio": None, "emocion": None}


_NO_NOMBRE = set("""Un Una El La Los Las Y Luego Después Despues Entonces Ella Él El Pero Al Del Que Qué Hoy Mañana Video Vídeo Escena
Cuando Mientras Ambos Todos Le Les Se Con Para Por En De""".split())


def _nombres_propios(t: _Texto, personajes: list[dict]) -> None:
    """«la profesora Rosa», «un estudiante llamado Mateo»: el nombre que dio la persona."""
    for p in personajes:
        for m in p["menciones"]:
            k = t.palabra_en(m["fin"] - 1)
            siguientes = t.palabras[k + 1: k + 3]
            if not siguientes:
                continue
            cand = siguientes[0].group(0)
            if cand.lower() in ("llamado", "llamada", "de") and len(siguientes) > 1 and cand.lower() != "de":
                cand = siguientes[1].group(0)
            entre = t.original[t.palabras[k].end(): siguientes[0].start()]
            if (cand[:1].isupper() and cand.isalpha() and cand not in _NO_NOMBRE and not re.search(r"[.;!?]", entre)
                    and len(cand) > 2):
                p["nombre_propio"] = cand
                break


def _tipo(norm: str, personajes: list[dict], lugar: str | None, tipo_defecto: str | None) -> tuple[str, dict]:
    puntos: dict[str, float] = {}
    for patron, tipo, peso in G.LEX_TIPO:
        if re.search(r"\b(?:" + patron + r")", norm):
            puntos[tipo] = puntos.get(tipo, 0.0) + peso
    roles = {p["rol"] for p in personajes}
    votos = [({"docente", "estudiante", "escolar"}, "explicacion_educativa", 1.2), ({"vendedor", "cliente"}, "demostracion_comercial", 1.2),
             ({"entrenador"}, "motivacional", 1.2), ({"entrevistador", "invitado", "postulante"}, "conversacion", 0.9),
             ({"amigo", "companero", "vecino", "mama", "papa", "hijo", "nino", "abuelo"}, "conversacion", 0.7),
             ({"doctor", "paciente"}, "animacion_informativa", 0.6), ({"doctor", "paciente"}, "explicacion_educativa", 0.5),
             ({"gerente", "trabajador"}, "conversacion", 0.5)]
    for grupo, tipo, peso in votos:
        if roles & grupo:
            puntos[tipo] = puntos.get(tipo, 0.0) + peso
    if "presentador" in roles:
        institucion = re.search(r"\b(?:institucion\w*|empresa|academia|colegio|universidad|instituto|aniversario|bienvenid\w*|equipo)\b", norm)
        if lugar == "auditorio" or (lugar is None and institucion):
            puntos["presentacion_institucional"] = puntos.get("presentacion_institucional", 0.0) + 0.9
        else:
            puntos["animacion_informativa"] = puntos.get("animacion_informativa", 0.0) + 1.2
    if lugar == "auditorio":
        puntos["presentacion_institucional"] = puntos.get("presentacion_institucional", 0.0) + 0.4
    if tipo_defecto in G.TIPOS:
        puntos[tipo_defecto] = puntos.get(tipo_defecto, 0.0) + 0.9
    if re.search(r"\b(?:" + G.LIMITES[0][0] + r")", norm):
        return "conversacion", puntos  # una pelea se cuenta como conversación, sin violencia (lo dice el aviso)
    if not puntos:
        return "conversacion", puntos
    mejor = max(puntos.values())
    empatados = [t for t in G.TIPOS if puntos.get(t) == mejor]
    return (tipo_defecto if tipo_defecto in empatados else empatados[0]), puntos


DEFECTO_TIPO = {
    "explicacion_educativa": [("docente", "f", "profesora", "persona", "Profesora", 3), ("estudiante", "m", "estudiante", "persona", None, 1)],
    "tutorial": [("docente", "f", "profesora", "persona", "Profesora", 3), ("estudiante", "m", "estudiante", "persona", None, 1)],
    "animacion_informativa": [("presentador", "f", "presentadora", "persona", None, 3)],
    "publicidad_producto": [("vendedor", "f", "vendedora", "persona", None, 3), ("cliente", "m", "cliente", "persona", None, 1)],
    "demostracion_comercial": [("vendedor", "f", "vendedora", "persona", None, 3), ("cliente", "m", "cliente", "persona", None, 1)],
    "conversacion": [("amigo", "f", "amiga", "persona", None, 1), ("amigo", "m", "amigo", "persona", None, 1)],
    "historia_breve": [("amigo", "f", "amiga", "persona", None, 1), ("amigo", "m", "amigo", "persona", None, 1)],
    "presentacion_institucional": [("presentador", "m", "presentador", "persona", None, 3)],
    "motivacional": [("entrenador", "f", "entrenadora", "persona", None, 3), ("estudiante", "m", "estudiante", "persona", None, 1)],
    "estadisticas": [("gerente", "f", "gerente", "persona", None, 2)],
}
# Una conversación necesita dos personas: con quién se completa.
PAREJA_DE = {"docente": ("estudiante", "m", "estudiante", "persona", None, 1), "vendedor": ("cliente", "m", "cliente", "persona", None, 1),
             "cliente": ("vendedor", "f", "vendedora", "persona", None, 3), "estudiante": ("docente", "f", "profesora", "persona", "Profesora", 3),
             "paciente": ("doctor", "f", "doctora", "persona", "Doctora", 3), "hijo": ("mama", "f", "mamá", "persona", "Mamá", 2),
             "nino": ("mama", "f", "mamá", "persona", "Mamá", 2)}


def _eventos(t: _Texto, norm: str, personajes: list[dict]) -> list[dict]:
    """Lo que el pedido cuenta que pasa, en orden: [{quien, tipo, gesto, contenido, a_quien, literal}]."""
    masc = list(t.enmascarado())
    menciones = sorted(((m["ini"], m["fin"], p) for p in personajes for m in p["menciones"]), key=lambda x: x[0])
    for a, b, _ in menciones:
        masc[a:b] = " " * (b - a)
    masc = "".join(masc)
    anclas = []
    for patron, gesto in G.LEX_GESTO:
        for m in re.finditer(r"\b(?:" + patron + r")\b", masc):
            if not any(a <= m.start() < b for a, b, _ in anclas):
                anclas.append((m.start(), m.end(), gesto))
    anclas.sort()
    salida: list[dict] = []
    ultimo = None
    for k, (a, b, gesto) in enumerate(anclas):
        verbo = norm[a:b]
        tipo = _tipo_evento(verbo, gesto)
        oracion = t.oracion_de(t.palabra_en(a))
        previas = [x for x in menciones if x[1] <= a and t.oracion_de(t.palabra_en(x[0])) == oracion]
        quien = None
        antes = norm[:a].split()[-3:]
        pron = next((w for w in reversed(antes) if w in ("ella", "el") or w in ("le", "les", "se", "luego", "despues", "entonces",
                                                                              "tambien", "y", "e")), None)
        k_ant = t.palabra_en(a) - 1
        orig_ant = [t.palabras[i].group(0).lower() for i in range(max(0, k_ant - 2), k_ant + 1)]
        if "ella" in orig_ant[-2:] or "él" in orig_ant[-2:]:
            genero = "f" if "ella" in orig_ant[-2:] else "m"
            candidatos = [p for _, _, p in reversed(menciones) if p["genero"] == genero]
            quien = next((p for p in candidatos if p is not ultimo), candidatos[0] if candidatos else None)
        elif antes and antes[-1] == "que" and previas:
            quien = previas[-1][2]  # «…a un estudiante, que pregunta»
        if quien is None:
            sujetos = [x for x in previas if not _es_objeto(norm, x[0])]
            if sujetos:
                quien = sujetos[-1][2]
            elif previas and not ultimo:
                quien = previas[-1][2]
        quien = quien or ultimo or (personajes[0] if personajes else None)
        del pron
        fin = anclas[k + 1][0] if k + 1 < len(anclas) and t.oracion_de(t.palabra_en(anclas[k + 1][0])) == oracion else None
        if fin is None:
            sig = [t.tramos[ini][0] for ini in t.oraciones if t.tramos[ini][0] > a]
            fin = sig[0] if sig else len(norm)
        contenido_norm = masc[b:fin]
        a_quien = None
        for x in menciones:
            if b <= x[0] < fin and _es_objeto(norm, x[0]) and x[2] is not quien:
                a_quien = x[2]
                break
        contenido = _limpiar_contenido(t, b, fin, menciones)
        salida.append({"quien": quien, "tipo": tipo, "gesto": gesto, "verbo": verbo, "contenido": contenido,
                       "contenido_norm": re.sub(r"\s+", " ", contenido_norm).strip(), "a_quien": a_quien, "literal": None,
                       "pos": a, "rango": (b, fin)})
        if tipo not in ("mano",):
            ultimo = quien
    # Comillas: la línea literal es de quien habla justo antes de abrirlas («el cliente responde «me lo llevo»»).
    verbos = list(salida)
    for c in t.citas:
        pos = t.tramos[c["desde"]][0]
        previo = max((e for e in verbos if e["pos"] < pos), key=lambda e: e["pos"], default=None)
        literal = _cap(c["texto"].strip())
        literal += "" if re.search(r"[.!?…]$", literal) else "."
        if previo and previo["literal"] is None and previo["tipo"] in ("dice", "responde", "pregunta", "saluda", "explica", "muestra"):
            previo["literal"], previo["contenido"] = literal, ""  # la cita es lo que dice ese verbo
            continue
        quien = previo["quien"] if previo else (personajes[0] if personajes else None)
        salida.append({"quien": quien, "tipo": "dice", "gesto": "hablar", "verbo": "", "contenido": "", "contenido_norm": "",
                       "a_quien": None, "literal": literal, "pos": pos})
    salida.sort(key=lambda e: e["pos"])
    return salida


def _tipo_evento(verbo: str, gesto: str) -> str:
    for patron, tipo in ((r"pregunt", "pregunta"), (r"respond|contest", "responde"), (r"explic|ensen|describ|aclar", "explica"),
                         (r"salud|bienvenida|dice hola|recibe", "saluda"), (r"levant|alz|pide la palabra", "mano"),
                         (r"present|muestra|exhib|lanza", "muestra"), (r"celebr|aplaud|festej|alegra|choca", "celebra"),
                         (r"asient|acuerdo|cabeza", "asiente"), (r"piens|pensand|reflexion|duda", "piensa"),
                         (r"escuch|atencion|oye", "escucha"), (r"entra|ingres|lleg|aparece|camina", "entra")):
        if re.search(r"\b(?:" + patron + ")", verbo):
            return tipo
    return "dice"


def _limpiar_contenido(t: _Texto, a: int, b: int, menciones: list) -> str:
    """El complemento del verbo, sin a quién se dirige («le explica a una alumna…»), sin el lugar del inicio («en el aula…»)
    ni conectores colgando."""
    texto = t.original_de(a, b) if b > a else ""
    formas = {mm["forma"] for _, _, p in menciones for mm in p["menciones"]} | {"profesora", "profesor", "cliente", "estudiante"}
    roles = "|".join(sorted((re.escape(f) for f in formas), key=len, reverse=True))
    patrones = [r"^(?:le|les|se)\s+", r"^(?:a|al|con|para)\s+(?:(?:la|el|los|las|un|una|su|sus|mi|tu|unos|unas|dos|tres|cuatro)\s+)?(?:" + roles + r")s?\b\s*",
                r"^(?:a|al)\s+(?:(?:la|el|los|las|un|una|su|sus|mi|tu)\s+)?[a-z]+\s+(?=(?:que|como|cuando|donde|por|si|cual|cuanto)\b)",
                r"^(?:en|desde|dentro de)\s+(?:el|la|un|una|su|los|las)\s+\w+(?:\s+de\s+\w+)?\s+(?=\w)"]
    for _ in range(4):
        norm = G.normalizar(texto)
        for patron in patrones:
            m = re.match(patron, norm)
            if m and m.end() < len(norm):
                texto = " ".join(texto.split()[len(norm[: m.end()].split()):])
                break
        else:
            break
    texto = re.split(r"\s+(?:y|e|mientras|cuando|pero|luego|despu[eé]s|entonces)\s+(?=(?:la|el|un|una|ella|él|los|las)\b)", texto)[0]
    texto = re.sub(r"\s+(?:y|e|o|,)\s*$", "", texto.strip(" ,.;:"))
    return texto.strip()


def _tema(t: _Texto, norm: str, eventos: list[dict], tipo: str, escenario: str | None = None) -> tuple[str | None, str]:
    """(tema, forma de la pregunta): «explica qué es la IA» → («la inteligencia artificial», «qué es»)."""
    for e in eventos:
        if e["tipo"] in ("explica",) and e["contenido"] and not _solo_lugar(e["contenido"]):
            return _partir_pregunta(e["contenido"], escenario)
    masc = t.enmascarado()
    m = re.search(r"\b(?:sobre|acerca de|hablan? de|hablan? del|conversan? de|conversan? del|tema de|de que trata)\s+(.+)", masc)
    if m:
        texto = t.original_de(m.start(1), m.end(1))
        if re.search(r"\bdel\s+$", masc[: m.start(1)]):
            texto = "el " + texto
        tema, forma = _partir_pregunta(texto, escenario)
        if tema:
            return tema, forma
    m = re.search(r"\b(?:que es|que son|como funciona|como funcionan)\s+(.+)", masc)
    if m:
        return _partir_pregunta(t.original_de(m.start(), m.end(1)))
    for e in eventos:
        if e["tipo"] in ("muestra", "pregunta", "dice") and e["contenido"] and not e["literal"] and not _solo_lugar(e["contenido"]):
            if tipo in ("presentacion_institucional", "estadisticas", "conversacion", "historia_breve", "motivacional", "animacion_informativa"):
                tema, forma = _partir_pregunta(re.split(r"\s*[,;:]\s*", e["contenido"])[0], escenario)
                if tema:
                    return tema, forma
    return _tema_final(t), "qué es"


def _partir_pregunta(contenido: str, escenario: str | None = None) -> tuple[str | None, str]:
    n = G.normalizar(contenido)
    for clave, forma in (("que es lo que", "qué es"), ("que es", "qué es"), ("que son", "qué son"), ("como funciona", "cómo funciona"),
                         ("como funcionan", "cómo funcionan"), ("como se hace", "cómo se hace"), ("como hacer", "cómo hacer"),
                         ("para que sirve", "para qué sirve"), ("para que sirven", "para qué sirven"), ("por que", "por qué"),
                         ("cual es", "cuál es"), ("cuales son", "cuáles son")):
        if n.startswith(clave + " "):
            resto = " ".join(contenido.split()[len(clave.split()):])
            return _cortar_tema(resto), forma
    if re.match(_QWORDS + r"\s", n):
        # «qué poner en la lonchera saludable», «cómo le fue en el colegio»: la pregunta entera, y el tema es su sustantivo final.
        frase = _cortar_tema(contenido, lugar=False) or contenido
        if escenario:
            frase = re.sub(r"(?i)\s+(?:en|desde)\s+(?:el|la|los|las|un|una|su|mi)\s+(?:\S+\s+){0,3}?\S*" + re.escape(escenario.split()[-1]) + r"\S*.*$",
                           "", frase).strip() or frase
        palabras = frase.split()
        siguiente = G.normalizar(palabras[1]) if len(palabras) > 1 else ""
        if re.search(r"(?:ar|er|ir)(?:se|lo|la|los|las|le|les)?$", siguiente) and len(siguiente) > 3 and len(palabras) > 2:
            primera = G.normalizar(palabras[0])
            return " ".join(palabras[1:]), _PREGUNTAS.get(primera, palabras[0])  # «cómo lavarse las manos»
        nombres = [i for i, w in enumerate(palabras) if G.normalizar(w) in ("el", "la", "los", "las", "un", "una", "mi", "tu", "su")]
        if nombres and nombres[-1] < len(palabras) - 1:
            corte = nombres[-1]
            tema = " ".join(palabras[corte:])
            tema = re.split(r"\s+(?:de|del)\s+(?:su|sus|mi|tu)\b", tema)[0]
            forma = " ".join(palabras[:corte])
        elif len(palabras) > 1:
            forma, tema = palabras[0], " ".join(palabras[1:])
        else:
            return None, "qué es"
        primera = G.normalizar(forma.split()[0])
        forma = " ".join([_PREGUNTAS.get(primera, forma.split()[0])] + forma.split()[1:])
        return tema, forma
    w0 = n.split()[0] if n.split() else ""
    if len(w0) > 3 and re.search(r"(?:ar|er|ir)$", w0):
        return _cortar_tema(contenido), "cómo"  # «enseña a usar Excel» → cómo usar Excel
    return _cortar_tema(contenido), "qué es"


def _cortar_tema(texto: str, lugar: bool = True) -> str | None:
    texto = re.split(r"\s*[,;:.!?()]\s*|\s+(?:en formato|vertical|horizontal|con voz|sin voz|con m[uú]sica|sin m[uú]sica|"
                     r"para (?:tiktok|reels|youtube|whatsapp|instagram))\b", texto.strip(" ,.;:¿?¡!"), maxsplit=1)[0]
    cortes = (r"y|e|mientras|cuando|porque|pero|luego|despu[eé]s|a (?:sus?|los|las|un|una|el|la|dos|tres|cuatro|\d+)|al|"
              r"con (?:un|una)|de \d+|para (?:sus?|los|las|ni[nñ]os)") + (r"|en (?:el|la|un|una|su)" if lugar else "")
    texto = re.split(r"\s+(?:" + cortes + r")\s+", texto.strip(), maxsplit=1)[0]
    palabras = texto.strip(" ,.;:¿?¡!").split()[:7]
    while palabras and G.normalizar(palabras[-1]) in {"de", "del", "la", "el", "los", "las", "un", "una", "por", "en", "con", "y", "a", "al", "que"}:
        palabras.pop()
    return " ".join(palabras) or None


def _concepto(tema: str | None, norm: str) -> tuple[dict | None, str | None]:
    """El concepto del glosario que corresponde al tema (o, si no hay tema, al pedido entero)."""
    for fuente in ([G.normalizar(tema)] if tema else []) + [norm]:
        for k in CONCEPTOS:
            if re.search(k["patron"], fuente):
                return k, (tema or k["nombre"])
    return None, tema


def _como_pregunta(contenido: str, a_quien: dict | None = None) -> str | None:
    """«cómo aprende una máquina» → «¿Cómo aprende una máquina?»; «si puede usarla en su tarea» → «¿Puedo usarla en mi tarea?»;
    a otra persona («le pregunta a su hijo cómo le fue») → «¿Cómo te fue?»."""
    texto = re.split(r"\s*[,;:.]\s+", re.sub(r"[¿?¡!]", "", contenido or "").strip(" ,.;:"))[0]
    if not texto:
        return None
    palabras = texto.split()
    n = [G.normalizar(w) for w in palabras]
    if n[0] == "si":
        palabras, n = palabras[1:], n[1:]
    elif n[0] == "por" and len(n) > 1 and n[1] == "que":
        palabras, n = ["por", "qué"] + palabras[2:], ["por", "que"] + n[2:]
    elif n[0] == "para" and len(n) > 1 and n[1] == "que":
        palabras, n = ["para", "qué"] + palabras[2:], ["para", "que"] + n[2:]
    elif n[0] == "por" and len(n) > 1:
        return f"¿Y qué pasa con {' '.join(palabras[1:])}?"
    if not palabras:
        return None
    if n[0] in _PREGUNTAS:
        palabras[0] = _PREGUNTAS[n[0]]
    al_otro = a_quien is not None or "le" in n[:4]
    cambio = {"le": "te", "su": "tu", "sus": "tus"} if al_otro else _PRIMERA
    palabras = [cambio.get(G.normalizar(w), w) if i < 5 or G.normalizar(w) in ("su", "sus") else w for i, w in enumerate(palabras)]
    frase = " ".join(palabras)
    return "¿" + frase[:1].upper() + frase[1:] + "?"


def _respuesta(k: dict, pregunta: str | None, corto: bool = False) -> str:
    """La respuesta del glosario a la pregunta del pedido; si no la hay, el ejemplo del concepto."""
    if pregunta:
        pn = G.normalizar(pregunta)
        for patron, resp in k.get("preguntas") or []:
            if re.search(patron, pn):
                return resp or (k["ejemplo_corto"] if corto else k["ejemplo"])
    return k["ejemplo_corto"] if corto else k["ejemplo"]


def _producto(t: _Texto, eventos: list[dict], norm: str) -> tuple[dict, list[str]]:
    """Lo que se vende: del verbo («le muestra… una botella»), de «anuncio de…» o de una palabra de producto; sin marcas."""
    avisos = []
    texto = next((e["contenido"] for e in eventos if e["tipo"] in ("muestra",) and e["contenido"]), None)
    if not texto:
        m = re.search(r"\b(?:anuncio|publicidad|promocion|comercial|spot|demostracion|demo|oferta|lanzamiento)\s+(?:de|del|para)\s+(.+)",
                      t.enmascarado())
        if m:
            texto = _cortar_tema(t.original_de(m.start(1), m.end(1)))
    if not texto:
        e = next((e for e in eventos if e["tipo"] in ("dice",) and re.search(r"(?:vend|ofrec|recomiend)", e["verbo"]) and e["contenido"]), None)
        texto = e["contenido"] if e else None
    if not texto:
        for patron, *_ in PRODUCTOS:  # «este termo te dura todo el día»: la palabra de producto, aunque vaya entre comillas
            m = re.search(r"\b(" + patron + r")[a-z]*", norm)
            if m:
                palabra = t.original_de(m.start(), m.end()).split()[0]
                texto = ("una " if palabra.lower().endswith("a") else "un ") + palabra.lower()
                break
    texto = _cortar_tema(texto) if texto else None
    if texto and MARCAS.search(G.normalizar(texto)):
        texto = MARCAS.sub("", G.normalizar(texto)).strip() or None
        avisos.append("Sin marcas: el producto se nombra de forma general.")
    if not texto:
        texto = "nuestro producto"
        avisos.append("No dijiste qué se vende: se habla de «nuestro producto». Cámbialo en «Editar guion».")
    n = G.normalizar(texto)
    cat = next((p for p in PRODUCTOS if re.search(r"\b(?:" + p[0] + r")", n)), _PRODUCTO_GENERICO)
    from backlot.local.modelos3d import MODELOS
    palabras = {w[:-1] if w.endswith("s") and len(w) > 4 else w for w in n.split()}
    objeto = cat[1] or next((k for k, (_, lex) in MODELOS.items() if palabras & set(lex.split())), None)
    primera = n.split()[0] if n.split() else ""
    plural = primera in ("unos", "unas", "los", "las") or (n.split()[-1].endswith("s") and primera not in ("un", "una", "el", "la"))
    genero = "f" if primera in ("una", "la", "unas", "las") or (primera not in ("un", "el", "unos", "los") and re.search(r"a$|as$", (n.split() or ["x"])[0])) else "m"
    pron = {("f", False): "la", ("m", False): "lo", ("f", True): "las", ("m", True): "los"}[(genero, plural)]
    sin_articulo = re.sub(r"^(?:un|una|unos|unas|el|la|los|las|su|sus|nuestro|nuestra|mi)\s+", "", texto, flags=re.I)
    demostrativo = {("f", False): "esta", ("m", False): "este", ("f", True): "estas", ("m", True): "estos"}[(genero, plural)]
    este = "nuestro producto" if texto == "nuestro producto" else f"{demostrativo} {sin_articulo}"
    beneficios = [_en_plural(b) if plural else b for b in cat[3]]
    return {"texto": texto, "este": este, "pron": pron, "genero": genero, "plural": plural, "objeto": objeto, "problema": cat[2],
            "beneficios": beneficios, "busca": cat[4]}, avisos


def _en_plural(frase: str) -> str:
    """«se rellena todos los días» → «se rellenan todos los días» (el primer verbo que se conoce)."""
    palabras = frase.split()
    for i, w in enumerate(palabras[:3]):
        if w in _PLURAL_VERBO and w not in ("te", "se"):
            palabras[i] = _PLURAL_VERBO[w]
            break
    return " ".join(palabras)


# «presentación institucional», «video corporativo»: es el tipo de video, no de qué trata.
_TIPO_VIDEO = r"(?:presentacion|video|spot|pieza|clip)?\s*(?:institucional(?:es)?|corporativ[oa]s?)"
# Organizaciones de nombre genérico: de «la empresa Frigo Foods» queda «Frigo Foods»; de «la Botica San Pedro», todo.
_ORGANIZACION_GENERICA = {"empresa", "institucion", "organizacion", "compania", "negocio"}
_ORGANIZACION_MASC = {"colegio", "instituto", "restaurante", "club", "negocio", "equipo", "proyecto"}
INSTITUCION_GENERICA = "nuestra empresa"


def _nombre_propio(t: _Texto, k: int) -> int:
    """Índice de la primera palabra que ya no es del nombre propio que sigue a la palabra k: «San Pedro», «de Miraflores»,
    «Manos Unidas» (mayúsculas en el pedido, unidas por de/del/la/y y sin una coma en medio)."""
    def pegada(j: int) -> bool:
        return not re.search(r"\S", t.original[t.palabras[j - 1].end(): t.palabras[j].start()])

    def mayuscula(j: int) -> bool:
        return j < len(t.palabras) and t.palabras[j].group(0)[:1].isupper() and not t.palabras[j].group(0).isdigit()

    j = k + 1
    while j < len(t.palabras) and pegada(j):
        if mayuscula(j):
            j += 1
        elif t.norm_palabras[j] in ("de", "del", "la", "las", "los", "y") and j > k and mayuscula(j + 1) and pegada(j + 1):
            j += 2
        else:
            break
    return j


def _sin_marca(texto: str) -> str:
    """«la empresa Nike» → «la empresa»: corta el texto donde empieza una marca (las semillas no llevan marcas)."""
    n = G.normalizar(texto)
    m = MARCAS.search(n)
    return " ".join(texto.split()[: len(n[: m.start()].split())]) if m else texto


def _nuestra(org: str, resto: str) -> str:
    return ("nuestro " if G.normalizar(org) in _ORGANIZACION_MASC else "nuestra ") + resto


def _institucion(eventos: list[dict], t: _Texto) -> tuple[str, int | None]:
    """De quién es la presentación institucional: el nombre de la organización si se dio («de la Botica San Pedro» →
    «Botica San Pedro»), si no la organización nombrada («presenta la empresa» → «nuestra empresa») y, si no queda nada,
    «nuestra empresa». «Institucional» es el tipo de video y nunca es el tema."""
    masc = t.enmascarado()
    m = re.search(r"\b(\d{1,3})\s+anos\b", t.norm)
    anios = int(m.group(1)) if m else None
    organizaciones = [x for x in re.finditer(r"\b(?:" + _ORGANIZACION + r")\b", masc)]
    # 1) El nombre propio de la organización: «la Botica San Pedro», «la ONG Manos Unidas», «la empresa Frigo Foods».
    for x in organizaciones:
        k = t.palabra_en(x.start())
        fin = _nombre_propio(t, k)
        generica = x.group(0) in _ORGANIZACION_GENERICA
        if fin > k + 1 and not (generica and not t.palabras[k + 1].group(0)[:1].isupper()):  # «la empresa de Lima» no es un nombre
            desde = k + 1 if generica else k
            nombre = t.original[t.palabras[desde].start(): t.palabras[fin - 1].end()]
            nombre = re.sub(r"^(?:de|del)\s+", "", nombre, flags=re.I)
            if not MARCAS.search(G.normalizar(nombre)):  # sin marcas, como en los anuncios
                return nombre[:1].upper() + nombre[1:], anios
    # 2) Un nombre propio sin la palabra «empresa»: «video institucional de Frigo Foods», «presenta Frigo Foods».
    for x in re.finditer(r"\b(?:" + _TIPO_VIDEO + r"\s+(?:de|del|para)|presenta(?:mos)?(?:\s+a)?)\s+(?=\S)", masc):
        k = t.palabra_en(x.end())
        if t.palabras[k].group(0)[:1].isupper() and not t.palabras[k].group(0).isdigit():
            nombre = t.original[t.palabras[k].start(): t.palabras[_nombre_propio(t, k) - 1].end()]
            if not G.buscar_roles(G.normalizar(nombre)) and not MARCAS.search(G.normalizar(nombre)):
                return nombre, anios
    # 3) Lo que se presenta o se saluda, sin el tipo de video ni la duración: «presenta nuestra academia de idiomas».
    for e in eventos:
        if e["tipo"] not in ("muestra", "saluda") or not e["contenido"]:
            continue
        texto, n = e["contenido"], G.normalizar(e["contenido"])
        m = re.match(r"(?:" + _TIPO_VIDEO + r"\s*)?(?:(?:de|del)\s+\d+\s*(?:segundos?|seg|s|minutos?|min)\s*)?(?:(?:de|del|sobre)\s+)?", n)
        if m and m.end():
            texto = " ".join(texto.split()[len(n[: m.end()].split()):])  # mismas palabras en el original, sin el inicio
        texto = _cortar_tema(_sin_marca(re.split(r"\s+y\s+(?:sus|su)\s+\d+|\s+(?:y|que|por|con)\s+", texto)[0])) if texto else None
        n = G.normalizar(texto or "")
        if not n or n in ("a", "el", "la") or re.match(_TIPO_VIDEO + r"\b|(?:con|en|para|ante|desde|por|sin|a|al)\b", n) or G.buscar_roles(n):
            continue
        org = re.match(r"(?:la|el|su)\s+(" + _ORGANIZACION + r")\b", n)
        if org:  # «la empresa» → «nuestra empresa»
            texto = _nuestra(org.group(1), texto.split(None, 1)[1])
        elif re.match(r"(?:" + _ORGANIZACION + r")\b", n):
            texto = _nuestra(n.split()[0], texto)
        return texto, anios
    # 4) La organización sin nombre: «video institucional del colegio» → «nuestro colegio».
    if organizaciones:
        x = organizaciones[0]
        texto = _cortar_tema(_sin_marca(t.original_de(x.start(), len(masc)))) or t.original_de(x.start(), x.end())
        return _nuestra(x.group(0), texto[:1].lower() + texto[1:] if not texto[:3].isupper() else texto), anios
    return INSTITUCION_GENERICA, anios


def _cifras(t: _Texto) -> list[tuple[str, str]]:
    """«las ventas subieron 20 %» → [("20 %", "las ventas subieron")]."""
    salida = []
    for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(%|por ciento)", t.original):
        antes = re.split(r"[.,;:]", t.original[: m.start()])[-1].strip()
        etiqueta = " ".join(antes.split()[-5:]) or "de avance"
        salida.append((f"{m.group(1)} %", etiqueta))
    return salida[:3]


def _emociones(t: _Texto, norm: str, personajes: list[dict], eventos: list[dict]) -> None:
    for patron, emo in G.LEX_EMOCION:
        for m in re.finditer(r"\b(?:" + patron + r")\b", t.enmascarado()):
            cerca = [(mm["fin"], p) for p in personajes for mm in p["menciones"] if mm["fin"] <= m.start() and m.start() - mm["fin"] <= 24]
            if cerca:
                max(cerca, key=lambda x: x[0])[1]["emocion"] = emo
                continue
            despues = [e for e in eventos if e["pos"] > m.start() and e["quien"]]
            if despues:
                despues[0]["quien"]["emocion"] = emo


def _no_es_personaje(norm: str, m: dict) -> bool:
    """«los clientes nuevos crecieron 35 %», «la satisfacción de los clientes»: es un dato, no alguien que habla."""
    despues = norm[m["fin"]: m["fin"] + 40]
    if re.match(r"\s+(?:\w+\s+){0,2}?(?:\d|crec\w*|sub\w*|baj\w*|aument\w*|dismin\w*|satisf\w*|nuevos? (?:crec|sub))", despues):
        return True
    return m["plural"] and bool(re.search(r"\b(?:de|del)\s+(?:los|las|sus)\s+$", norm[: m["ini"]]))


_DEFINIDOS = {"el", "la", "al", "del", "este", "esta", "ese", "esa", "aquel", "aquella", "dicho", "dicha"}


_POSESIVOS = {"mi", "tu", "su", "nuestro", "nuestra", "mis", "tus", "sus"}


def _solo_lugar(contenido: str) -> bool:
    """«en el auditorio», «en la sala de la casa»: dice dónde, no de qué."""
    n = G.normalizar(contenido)
    return bool(re.match(r"(?:en|desde|por|dentro de|al|a la)\s", n)) and bool(G.buscar_lugares(n) or G.buscar_lugar(n)[0])


def _tema_final(t: _Texto) -> str | None:
    """Último sustantivo con artículo que no es un rol ni un lugar («…que quiere dejar las matemáticas» → «las matemáticas»)."""
    masc = t.enmascarado()
    candidatos = []
    for m in re.finditer(r"\b(?:el|la|los|las)\s+([a-z]{4,}(?:\s+(?:de|del)\s+[a-z]{3,})?)\b", masc):
        palabra = m.group(1).split()[0]
        if G.buscar_roles(palabra) or G.buscar_lugar("en la " + palabra)[0] or palabra in ("mano", "manos", "voz", "camara", "pizarra"):
            continue
        candidatos.append(t.original_de(m.start(), m.end()))
    return candidatos[-1] if candidatos else None


_QWORDS = r"(?:que|como|cuando|donde|por que|para que|cual|cuales|cuanto|cuanta|cuantos|cuantas|quien|quienes)"


def _es_plural(tema: str) -> bool:
    n = G.normalizar(tema).split()
    return bool(n) and (n[0] in ("los", "las", "unos", "unas", "mis", "tus", "sus") or (n[-1].endswith("s") and n[0] not in ("el", "la", "un", "una")))


def _aprender(tema: str) -> str:
    """«usar Excel» → «a usar Excel»; «Excel» → «Excel»."""
    primera = G.normalizar(tema.split()[0]) if tema.split() else ""
    return f"a {tema}" if re.search(r"(?:ar|er|ir)$", primera) and len(primera) > 3 else tema


# El nombre del lugar dicho tal cual («en un auditorio», «la oficina», «el aula»). Manda sobre el lugar que se deduce de otra
# palabra («la empresa» → oficina, «el colegio» → aula), que muchas veces es de qué se habla y no dónde pasa.
_LUGAR_EXPLICITO = re.compile(r"\b(?:aulas?|oficinas?|salas?|salon(?:es)?|estudio|auditorios?)\b")
# Lo que una presentación institucional presenta: si solo aparece así («presenta la empresa»), no es el escenario.
_ORGANIZACION = (r"empresa|institucion|academia|colegio|universidad|instituto|organizacion|asociacion|botica|farmacia|clinica|tienda|"
                 r"restaurante|escuela|municipalidad|ong|fundacion|cooperativa|club|negocio|compania|equipo|proyecto")


def _lugar(t: _Texto, eventos: list[dict]) -> tuple[str | None, str | None, str | None, str | None]:
    """(lugar, forma, aviso, clase) donde pasa la escena; clase es «explicito» (lo nombra: «en un auditorio»), «en» (tras
    en/desde: «en la bodega») o «mencion» (otra palabra: «presenta la empresa»). Gana el explícito, luego el que va tras
    «en», luego el primero. Un lugar dentro de lo que se pregunta o se dice («cómo le fue en el colegio») cuenta menos que
    uno dicho aparte («…, en la sala de la casa»): la pregunta es tema, no escenario."""
    masc = t.enmascarado()
    imposible = G.buscar_lugar(masc)
    if imposible[2] and any(re.search(p, masc) for p, _, _ in G.LEX_LUGAR_NO):
        return (*imposible, "explicito")
    candidatos = G.buscar_lugares(masc)
    if not candidatos:
        return None, None, None, None
    dentro = []
    for e in eventos:
        if e["tipo"] not in ("pregunta", "dice", "responde") or not e.get("rango"):
            continue
        a, b = e["rango"]
        k = t.palabra_en(a)
        while k < len(t.tramos) and t.tramos[k][0] < b and k + 1 not in t.comas:
            k += 1
        dentro.append((a, t.tramos[min(k, len(t.tramos) - 1)][1]))

    def clase(c: tuple) -> str:
        if _LUGAR_EXPLICITO.search(c[2]):
            return "explicito"
        return "en" if re.search(r"\b(?:en|desde|dentro de)\s+(?:(?:el|la|los|las|un|una|su|sus|mi|tu|nuestra|nuestro)\s+)?$",
                                 masc[: c[0]]) else "mencion"

    orden = {"explicito": 0, "en": 1, "mencion": 2}
    mejor = min(candidatos, key=lambda c: (any(a <= c[0] < b for a, b in dentro), orden[clase(c)], c[0]))
    return mejor[1], mejor[2], mejor[3], clase(mejor)


def interpretar(texto: str, tipo_defecto: str | None = None) -> dict:
    """Lo que el pedido dice, sin componer todavía: tipo, personajes, lugar, tema, pregunta, duración, eventos."""
    from backlot.local import reglas
    limpio, avisos = reglas.limpiar(texto or "")
    t = _Texto(_expandir(limpio))
    norm = t.norm
    personajes, av, limites = _personajes(t, norm)
    avisos += av
    _nombres_propios(t, personajes)
    eventos = _eventos(t, norm, personajes)
    lugar, forma_lugar, aviso_lugar, clase_lugar = _lugar(t, eventos)
    tipo, puntos = _tipo(norm, personajes, lugar, tipo_defecto)
    if tipo == "presentacion_institucional" and clase_lugar == "mencion" and re.fullmatch(_ORGANIZACION, G.normalizar(forma_lugar or "")):
        # «presenta la empresa», «de la Botica San Pedro»: es lo que se presenta, no dónde; queda el lugar del rol o del tipo.
        lugar = forma_lugar = aviso_lugar = None
    if aviso_lugar:
        avisos.append(aviso_lugar)
    _emociones(t, norm, personajes, eventos)
    for patron, aviso in G.LIMITES:
        if re.search(r"\b(?:" + patron + r")", t.enmascarado()):
            limites.append(aviso)
    plano_pref, _ = G.primero(G.LEX_PLANO, norm)
    mov_pref, _ = G.primero(G.LEX_MOVIMIENTO, norm)
    duracion = _duracion(norm)
    tema, forma = _tema(t, norm, eventos, tipo, forma_lugar)
    return {"texto": limpio, "t": t, "norm": norm, "personajes": personajes, "lugar": lugar, "forma_lugar": forma_lugar, "tipo": tipo,
            "puntos": puntos, "eventos": eventos, "tema": tema, "forma_pregunta": forma, "duracion": duracion, "avisos": avisos,
            "limitaciones": list(dict.fromkeys(limites)), "plano": plano_pref, "movimiento": mov_pref}


# ── Composición ─────────────────────────────────────────────────────────────
class _Ctx:
    def __init__(self, info: dict, variante: int, semilla: int, duracion: float, contacto: str, precio: str) -> None:
        self.info, self.variante, self.semilla, self.dur = info, variante, semilla, duracion
        self.tipo = info["tipo"]
        self.familia = G.FAMILIA_TIPO[self.tipo]
        self.contacto, self.precio = contacto, precio
        self.rng = random.Random(semilla + variante * 7919)
        self.avisos: list[str] = list(info["avisos"])
        self.limitaciones: list[str] = list(info["limitaciones"])
        self.quien: dict[str, dict] = {}
        self.ultima_camara: dict | None = None


def _l(quien: str, largo: str, corto: str | None = None) -> dict:
    return {"quien": quien, "largo": largo, "corto": corto or largo}


def _toma(slot: str, beat: str, prio: int, lineas: list[dict], proposito: str, **extra) -> dict:
    return {"slot": slot, "beat": beat, "prio": prio, "lineas": lineas, "proposito": proposito, "gestos": extra.pop("gestos", {}),
            "emociones": extra.pop("emociones", {}), **extra}


def _cap(s: str) -> str:
    return s[:1].upper() + s[1:] if s else s


def _alt(c: _Ctx, opciones: list) -> object:
    """Versión 0: la primera frase; versiones 1 y 2: la alternativa (la 2 además cambia de cámara)."""
    return opciones[min(c.variante, len(opciones) - 1)]


def _educativo(c: _Ctx) -> list[dict]:
    k, S, T = c.k, c.quien.get("S"), c.quien.get("T")
    qp = c.qp
    publico = "Saben" if S else "Sabes"
    voc = c.vocativo
    tomas = []
    if c.tipo == "tutorial":
        pasos = c.pasos
        ap = _aprender(c.tema)
        tomas.append(_toma("apertura", "pregunta", 1, [_l("P", *_alt(c, [(f"¿Quieres aprender {ap}? Te lo enseño en tres pasos.", f"¿Quieres aprender {ap}?"),
                                                                       (f"Hoy aprendemos {ap}, en tres pasos.", f"Hoy aprendemos {ap}.")]))],
                           "Plantear qué se va a aprender", gestos={"P": "saludar"}))
        tomas.append(_toma("paso1", "concepto", 1, [_l("P", f"Primero, {pasos[0]}.")], "Primer paso", gestos={"P": "explicar"}))
        lineas = [_l("P", f"Luego, {pasos[1]}.")] + ([_l("S", "¿Así está bien?", "¿Así?"), _l("P", "¡Así mismo!")] if S else [])
        tomas.append(_toma("paso2", "ejemplo", 1, lineas, "Segundo paso, con práctica", gestos={"P": "senalar", "S": "pensar"}))
        tomas.append(_toma("paso3", "aplicacion", 2, [_l("P", f"Después, {pasos[2]}.")] + ([_l("S", "¡Me salió!")] if S else []),
                           "Tercer paso y el resultado", gestos={"S": "celebrar"}, emociones={"S": "feliz"}))
        tomas.append(_toma("recap", "recapitulacion", 1, [_l("P", f"Listo: ya sabes {c.qp}. ¡Practícalo hoy!", f"Ya sabes {c.qp}.")],
                           "Cerrar con lo aprendido", gestos={"P": "celebrar"}, emociones={"P": "entusiasmado", "S": "feliz"}, vinetas=pasos[:3]))
        return tomas
    if c.tipo == "animacion_informativa":
        apertura = [(f"Hoy te contamos lo más importante sobre {c.tema}.", f"Hablemos de {c.tema}."),
                    (f"¿Sabes {qp}? Te lo contamos en pocas palabras.", f"¿Sabes {qp}?")]
    else:
        apertura = [(f"¿{publico} {qp}? Hoy lo vamos a descubrir juntos.", f"¿{publico} {qp}?"),
                    (f"Hoy vamos a descubrir {qp}.", f"Hoy veremos {qp}.")]
    tomas.append(_toma("apertura", "pregunta", 2, [_l("P", *_alt(c, apertura))], f"Plantear la pregunta: {qp}",
                       gestos={"P": "saludar" if c.variante % 2 == 0 else "explicar"}, emociones={"P": "entusiasmado"}))
    tomas.append(_toma("concepto", "concepto", 1, [_l("P", k["definicion"], k["definicion_corta"])], "Explicar el concepto con palabras simples",
                       gestos={"P": "explicar", "S": "pensar"}, emociones={"P": "amable", "S": "pensativo"}))
    if S:
        preg = c.pregunta_s or k["pregunta"]
        con_voc = f"{voc}, ¿{preg[1].lower()}{preg[2:]}" if preg.startswith("¿") else f"{voc}, {preg}"
        tomas.append(_toma("duda", "ejemplo", 2, [_l("S", con_voc.replace(", ¿y ", ", ¿"), con_voc.replace(", ¿y ", ", ¿"))],
                           "La duda del estudiante lleva al ejemplo", gestos={"S": c.gesto_pregunta}, emociones={"S": "curioso"}, pregunta=True))
    resp = _respuesta(k, c.pregunta_s)
    tomas.append(_toma("ejemplo", "ejemplo", 1, [_l("P", ("Buena pregunta. " if S else "") + resp, _respuesta(k, c.pregunta_s, True))],
                       "Responder con un ejemplo sencillo", gestos={"P": "senalar" if c.lugar == "aula" else "explicar", "S": "escuchar"},
                       emociones={"P": "amable", "S": "curioso"}, respuesta=bool(S), objetos=True))
    if S:
        tomas.append(_toma("aplicacion", "aplicacion", 3, [_l("S", k["aplicacion_s"]), _l("P", k["confirma"], "Exacto.")],
                           "Llevar la idea a la vida diaria", gestos={"S": "celebrar", "P": "asentir"}, emociones={"S": "feliz", "P": "feliz"},
                           objetos=True))
    else:
        tomas.append(_toma("aplicacion", "aplicacion", 3, [_l("P", k["aplicacion_p"])], "Llevar la idea a la vida diaria",
                           gestos={"P": "explicar"}, objetos=True))
    quien_extra = "T" if T else ("S" if S else None)
    if quien_extra:
        pregunta_extra, respuesta_extra = k["extra"]
        tomas.append(_toma("extra", "aplicacion", 2 if T else 4, [_l(quien_extra, pregunta_extra), _l("P", respuesta_extra)],
                           "Resolver una segunda duda", gestos={quien_extra: "levantar_mano" if c.lugar == "aula" else "hablar", "P": "explicar"},
                           emociones={quien_extra: "curioso"}))
    tomas.append(_toma("recap", "recapitulacion", 1, [_l("P", k["resumen"], k["resumen_corto"])], "Resumir y responder la pregunta inicial",
                       gestos={"P": "explicar", "S": "asentir", "T": "asentir"}, emociones={"P": "entusiasmado", "S": "feliz", "T": "feliz"},
                       vinetas=k["vinetas"]))
    return tomas


def _comercial(c: _Ctx) -> list[dict]:
    pr, S = c.producto, c.quien.get("S")
    b = pr["beneficios"]
    pidelo = {"lo": "Pídelo", "la": "Pídela", "los": "Pídelos", "las": "Pídelas"}[pr["pron"]]
    extra = (f" a solo {c.precio}" if c.precio else "") + (f". Escríbenos al {c.contacto}" if c.contacto and re.search(r"\d{3}", c.contacto)
                                                            else (f" en {c.contacto}" if c.contacto else ""))
    bienvenido = "bienvenida" if S and S["genero"] == "f" else "bienvenido"
    tomas = []
    if S:
        saludo = _alt(c, [(f"¡Hola, {bienvenido}! ¿Qué estás buscando hoy?", "¡Hola! ¿Qué buscas hoy?"),
                          (f"¡Buenas! {_cap(bienvenido)}. ¿En qué te ayudo?", "¡Buenas! ¿En qué te ayudo?")])
        tomas.append(_toma("atencion", "atencion", 1, [_l("P", *saludo), _l("S", f"Busco {pr['busca']}.")],
                           "Captar la atención con el saludo y la necesidad", gestos={"P": "saludar", "S": "entrar_caminando"},
                           emociones={"P": "amable", "S": "curioso"}))
        tomas.append(_toma("problema", "problema", 2, [_l("S", c.necesidad or pr["problema"])],
                           "Mostrar el problema del cliente", gestos={"S": "pensar"}, emociones={"S": "pensativo"}, pregunta=True))
    else:
        tomas.append(_toma("atencion", "atencion", 1, [_l("P", f"¿Buscas {pr['busca']}? Mira esto.", f"¿Buscas {pr['busca']}?")],
                           "Captar la atención", gestos={"P": "saludar"}, emociones={"P": "entusiasmado"}))
    tomas.append(_toma("presentacion", "presentacion", 1, [_l("P", f"Te presento {pr['este']}: {b[0]}.", f"Mira {pr['este']}.")],
                       "Presentar el producto", gestos={"P": "presentar", "S": "escuchar"}, emociones={"P": "entusiasmado", "S": "curioso"},
                       producto=True, objetos=True, luz="producto", transicion="zoom", respuesta=bool(S), pedido=True))
    tomas.append(_toma("beneficio", "beneficio", 2, [_l("P", f"Además, {b[1]} y {b[2]}.", f"Además, {b[1]}.")], "Mostrar los beneficios",
                       gestos={"P": "explicar", "S": "asentir"}, emociones={"S": "curioso"}, objetos=True))
    reaccion = [_l("S", f"¡Justo lo que necesitaba! Me {pr['pron']} llevo.", f"¡Me {pr['pron']} llevo!")] if S else []
    tomas.append(_toma("llamado", "llamado", 1, reaccion + [_l("P", f"{pidelo} hoy{extra}.", f"{pidelo} hoy.")], "Llamar a la acción",
                       gestos={"P": "presentar", "S": "celebrar"}, emociones={"P": "entusiasmado", "S": "feliz"}, objetos=True,
                       titulo=f"{_cap(pr['texto'])} · {pidelo} <b>hoy</b>", url=c.contacto))
    return tomas


def _general(c: _Ctx) -> list[dict]:
    S, T = c.quien.get("S"), c.quien.get("T")
    nP, nS = c.nombre_corto("P"), c.nombre_corto("S")
    tema = c.tema
    k = c.k
    if c.tipo == "presentacion_institucional":
        inst, anios = c.institucion
        tomas = [
            _toma("bienvenida", "contexto", 1, [_l("P", *_alt(c, [(f"Hola a todos. Bienvenidos a {inst}.", f"Bienvenidos a {inst}."),
                                                                (f"Qué alegría verlos. Esto es {inst}.", f"Esto es {inst}.")]))],
                  "Situar al público", gestos={"P": "saludar"}, emociones={"P": "entusiasmado"}, titulo=_cap(inst)),
            _toma("origen", "contexto", 2, [_l("P", (f"Hace {anios} años empezamos con una idea sencilla: {c.mision}." if anios else
                                                     f"Empezamos con una idea sencilla: {c.mision}."), f"Nacimos para {c.mision}.")],
                  "Contar de dónde viene", gestos={"P": "presentar"}, emociones={"P": "amable"}),
            _toma("logros", "desarrollo", 1, [_l("P", f"Hoy tenemos {c.logros[0]}, {c.logros[1]} y {c.logros[2]}.", f"Hoy tenemos {c.logros[0]}.")],
                  "Mostrar lo que se logró", gestos={"P": "explicar"}, emociones={"P": "entusiasmado"}, vinetas=[_cap(x) for x in c.logros]),
        ]
        if S:
            tomas.append(_toma("testimonio", "desarrollo", 2, [_l("S", f"Aquí encontré {c.testimonio}.", f"Aquí encontré {c.testimonio}."),
                                                               _l("P", "Gracias por contarlo.")],
                               "Una voz del público confirma lo dicho", gestos={"S": "hablar", "P": "asentir"}, emociones={"S": "feliz"}))
        else:
            tomas.append(_toma("equipo", "desarrollo", 3, [_l("P", "Nada de esto sería posible sin un equipo comprometido.")],
                               "Reconocer al equipo", gestos={"P": "presentar"}, emociones={"P": "amable"}))
        tomas += [
            _toma("meta", "resolucion", 1, [_l("P", f"Y vamos por más: {c.meta}.", "Y vamos por más.")], "Mirar hacia adelante",
                  gestos={"P": "explicar"}, emociones={"P": "entusiasmado"}),
            _toma("gracias", "cierre", 1, [_l("P", f"Gracias por ser parte de {inst}.", "Gracias por estar aquí.")], "Cerrar con gratitud",
                  gestos={"P": "celebrar", "S": "celebrar"}, emociones={"P": "feliz", "S": "feliz"}, titulo="<b>Gracias</b>", url=c.contacto),
        ]
        return tomas
    if c.tipo == "motivacional":
        lineas_s = [_l("S", "A veces sí. Siento que no avanzo.", "A veces sí.")] if S else []
        return [
            _toma("pregunta", "contexto", 1, [_l("P", f"¿Sientes que {tema} {'son difíciles' if _es_plural(tema) else 'es difícil'}?",
                                                 f"¿{_cap(tema)} te {'cuestan' if _es_plural(tema) else 'cuesta'}?")] + lineas_s,
                  "Nombrar la dificultad", gestos={"P": "explicar", "S": "pensar"}, emociones={"P": "serio", "S": "pensativo"}),
            _toma("todos", "desarrollo", 1, [_l("P", "Todos empezamos sin saber. Lo importante es dar el primer paso.", "Todos empezamos sin saber.")],
                  "Normalizar el inicio", gestos={"P": "explicar"}, emociones={"P": "amable"}),
            _toma("constancia", "desarrollo", 2, [_l("P", "Un poco cada día vale más que mucho una sola vez.", "Un poco cada día suma.")],
                  "Dar una herramienta concreta", gestos={"P": "senalar"}, emociones={"P": "entusiasmado"}, vinetas=["Primer paso", "Un poco cada día", "Sin rendirte"]),
            _toma("decision", "resolucion", 1, [_l("S" if S else "P", f"Entonces hoy empiezo con {tema}." if S else f"Hoy puede ser tu primer día con {tema}.")],
                  "Tomar la decisión", gestos={"S": "celebrar", "P": "asentir"}, emociones={"S": "entusiasmado", "P": "feliz"}),
            _toma("cierre", "cierre", 1, [_l("P", "¡Tú puedes! Empieza hoy.", "¡Tú puedes!")], "Cerrar con energía",
                  gestos={"P": "celebrar"}, emociones={"P": "entusiasmado"}, titulo="¡Tú <b>puedes</b>!"),
        ]
    if c.tipo == "estadisticas":
        cifras = c.cifras
        abre = f"Estos son {tema}." if re.search(r"resultad", G.normalizar(tema)) else f"Estos son los resultados de {tema}."
        tomas = [_toma("contexto", "contexto", 1, [_l("P", abre, "Estos son los resultados.")],
                       "Presentar el tema de las cifras", gestos={"P": "presentar"}, emociones={"P": "serio"}, titulo=_cap(tema))]
        for i, (valor, etiqueta) in enumerate(cifras[:3]):
            quien = "S" if S and i == 1 else "P"
            tomas.append(_toma(f"cifra{i + 1}", "desarrollo", 1 if i == 0 else 2,
                               [_l(quien, f"{_cap(etiqueta)} {valor.replace(' %', ' por ciento')}.", f"{valor.replace(' %', ' por ciento')}.")],
                               "Mostrar una cifra clave", gestos={quien: "senalar"}, emociones={quien: "entusiasmado"}, cifra=valor))
        lectura = ("Estos resultados nos dicen dónde mejorar y qué mantener." if re.search(r"resultad", G.normalizar(tema))
                   else f"Estos números de {tema} nos dicen dónde mejorar y qué mantener.")
        tomas += [_toma("lectura", "resolucion", 1, [_l("P", lectura, "Ya sabemos dónde mejorar.")],
                        "Interpretar las cifras", gestos={"P": "explicar", "S": "asentir"}, emociones={"P": "serio"}),
                  _toma("cierre", "cierre", 1, [_l("P", "Gracias a todo el equipo. Vamos por más.", "Gracias, equipo.")], "Cerrar y agradecer",
                        gestos={"P": "celebrar", "S": "celebrar"}, emociones={"P": "feliz", "S": "feliz"})]
        return tomas
    if c.tipo == "historia_breve":
        return [
            _toma("inicio", "contexto", 1, [_l("P", f"¿Sabes qué me pasó con {tema}?", f"Me pasó algo con {tema}."), _l("S", "No, cuéntame.")],
                  "Situar la historia", gestos={"P": "hablar", "S": "escuchar"}, emociones={"P": "pensativo", "S": "curioso"}),
            _toma("problema", "desarrollo", 1, [_l("P", "No sabía cómo resolverlo y me sentía perdido." if c.genero("P") == "m"
                                                  else "No sabía cómo resolverlo y me sentía perdida.", "No sabía qué hacer.")],
                  "Contar el problema", gestos={"P": "pensar"}, emociones={"P": "pensativo"}),
            _toma("consejo", "desarrollo", 2, [_l("S", "A mí me pasó igual. Pedí ayuda y lo hicimos paso a paso.", "Pide ayuda y ve paso a paso.")],
                  "Una idea para resolverlo", gestos={"S": "explicar"}, emociones={"S": "amable"}, respuesta=True),
            _toma("solucion", "resolucion", 1, [_l("P", f"Lo intenté así con {tema} y funcionó.", f"Con {tema}, funcionó.")], "Resolver",
                  gestos={"P": "celebrar"}, emociones={"P": "feliz"}),
            _toma("moraleja", "cierre", 1, [_l("S", "Ves: pedir ayuda siempre suma.", "Pedir ayuda suma.")], "Cerrar con la enseñanza",
                  gestos={"S": "asentir", "P": "feliz"}, emociones={"S": "feliz", "P": "feliz"}),
        ]
    # Conversación (y el tipo por defecto).
    preg = c.pregunta_s or (f"¿Tú qué opinas de {tema}?" if c.info["forma_pregunta"] == "qué es" else f"¿Tú sabes {c.qp}?")
    np_ = G.normalizar(preg)
    personal = bool(re.search(r"\b(?:te|contigo)\b", np_) or re.search(r"\btus?\s+(?!que\b|sabes\b|opinas\b)\w+", np_))
    if personal:
        # «¿Cómo te fue en el colegio?»: se responde con lo vivido, no con un consejo.
        trato_p = nP
        tomas = [
            _toma("saludo", "contexto", 1, [_l("P", f"¡Hola, {nS}! Ven, siéntate un ratito.", f"¡Hola, {nS}!"), _l("S", f"Hola, {trato_p}.")],
                  "Situar la conversación", gestos={"P": "saludar", "S": "saludar"}, emociones={"P": "amable", "S": "feliz"}),
            _toma("pregunta", "desarrollo", 1, [_l("P", preg)], "La pregunta que abre la conversación", gestos={"P": "hablar"},
                  emociones={"P": "curioso"}, pregunta=True),
            _toma("respuesta", "desarrollo", 1, [_l("S", f"¡Bien! Hoy aprendí algo nuevo en {tema} y me gustó.", "¡Bien! Aprendí algo nuevo.")],
                  "Responder con lo vivido", gestos={"S": "explicar"}, emociones={"S": "entusiasmado"}, respuesta=True),
            _toma("detalle", "desarrollo", 3, [_l("S", "Al principio me costó, pero pregunté y lo entendí."), _l("P", "Eso es lo más importante.")],
                  "Un detalle que muestra el aprendizaje", gestos={"S": "hablar", "P": "asentir"}, emociones={"P": "feliz"}),
            _toma("acuerdo", "resolucion", 1, [_l("P", "¡Qué bueno! Me alegra mucho escucharte.", "¡Qué bueno!"), _l("S", f"Gracias, {trato_p}.")],
                  "Cerrar el tema con cariño", gestos={"P": "asentir", "S": "celebrar"}, emociones={"P": "feliz", "S": "feliz"}),
            _toma("despedida", "cierre", 1, [_l("P", f"Mañana me cuentas más de {tema}.", f"Mañana me cuentas más de {tema}."),
                                             _l("S", "¡Trato hecho!")],
                  "Cerrar la conversación", gestos={"P": "saludar", "S": "celebrar"}, emociones={"P": "feliz", "S": "feliz"}),
        ]
        return tomas
    opinion = k["definicion"] if c.k_real else f"lo importante con {tema} es empezar con calma y pedir ayuda cuando haga falta"
    if c.k_real and c.info["forma_pregunta"] == "qué es":
        despedida = f"Ahora entiendo mejor qué es {tema}."
    elif c.info["forma_pregunta"] != "qué es":
        despedida = f"Ahora entiendo mejor {c.qp}."
    else:
        despedida = f"Gracias por conversar sobre {tema}."
    tomas = [
        _toma("saludo", "contexto", 1, [_l("P", *_alt(c, [(f"¡Hola, {nS}! ¿Tienes un minuto?", f"¡Hola, {nS}!"), (f"¡{nS}! Qué bueno verte.", f"¡Hola, {nS}!")])),
                                        _l("S", f"Claro, {nP}. ¿Qué pasó?", "Claro, dime.")],
              "Situar la conversación", gestos={"P": "saludar", "S": "saludar"}, emociones={"P": "feliz", "S": "amable"}),
        _toma("tema", "desarrollo", 2, [_l("P", f"Quería conversar sobre {c.qp if c.info['forma_pregunta'] != 'qué es' else tema}.",
                                         f"Hablemos de {tema}.")], "Plantear el tema",
              gestos={"P": "hablar"}, emociones={"P": "pensativo"}),
        _toma("pregunta", "desarrollo", 1, [_l("P", preg)], "La pregunta que mueve la conversación", gestos={"P": c.gesto_pregunta},
              emociones={"P": "curioso"}, pregunta=True),
        _toma("respuesta", "desarrollo", 1, [_l("S", (opinion if c.k_real else _cap(opinion) + "."), k["definicion_corta"] if c.k_real else
                                                "Empieza con calma y pide ayuda.")],
              "Responder con una idea clara", gestos={"S": "explicar"}, emociones={"S": "amable"}, respuesta=True, objetos=True),
        _toma("ejemplo", "desarrollo", 3, [_l("S", k["ejemplo"] if c.k_real else "Por ejemplo, un poco cada día, sin apuro.",
                                              k["ejemplo_corto"] if c.k_real else "Un poco cada día."), _l("P", "No lo había pensado así.")],
              "Dar un ejemplo", gestos={"S": "explicar", "P": "pensar"}, emociones={"P": "pensativo"}),
        _toma("acuerdo", "resolucion", 1, [_l("P", "Tienes razón. Voy a intentarlo.", "Tienes razón."), _l("S", "¡Así se habla!")],
              "Llegar a un acuerdo", gestos={"P": "asentir", "S": "celebrar"}, emociones={"P": "feliz", "S": "feliz"}),
        _toma("despedida", "cierre", 1, [_l("S", "Me cuentas cómo te va.", "Me cuentas."),
                                         _l("P", f"{despedida[:-1]}, {nS}." if despedida.startswith("Gracias") else f"¡Gracias, {nS}! {despedida}",
                                            despedida)],
              "Cerrar la conversación", gestos={"S": "saludar", "P": "saludar"}, emociones={"P": "feliz", "S": "feliz"}),
    ]
    if T:
        tomas.insert(5, _toma("tercero", "desarrollo", 2, [_l("T", f"Yo también quiero aprender de {tema}.", "Yo también me apunto.")],
                              "Sumar otra voz", gestos={"T": "entrar_caminando"}, emociones={"T": "entusiasmado"}))
    return tomas


def _palabras(s: str) -> int:
    return len(labios.palabras_de(s))


def _aplicar_eventos(c: _Ctx, tomas: list[dict]) -> list[dict]:
    """Lo que el pedido cuenta manda: la pregunta del estudiante, la respuesta con ejemplo, el saludo, las citas."""
    letra = {id(p): q for q, p in c.quien.items()}
    eventos = c.info["eventos"]
    for e in eventos:
        q = letra.get(id(e["quien"])) if e["quien"] else None
        if not q:
            continue
        if e["tipo"] == "saluda":
            tomas[0]["gestos"][q] = "saludar"
        elif e["tipo"] == "entra":
            tomas[0]["gestos"][q] = "entrar_caminando"
        elif e["tipo"] in ("celebra",):
            tomas[-1]["gestos"][q] = "celebrar"
            tomas[-1]["emociones"][q] = "feliz"
        elif e["tipo"] == "asiente":
            t = next((t for t in tomas if t.get("respuesta")), tomas[-1])
            t["gestos"][q] = "asentir"
        elif e["tipo"] == "piensa":
            t = next((t for t in tomas if t.get("pregunta")), tomas[min(1, len(tomas) - 1)])
            if not any(l["quien"] == q for l in t["lineas"]):
                t["gestos"][q] = "pensar"
            t["emociones"][q] = "pensativo"
        elif e["tipo"] == "escucha":
            t = next((t for t in tomas if t["slot"] in ("concepto", "presentacion", "respuesta", "logros")), tomas[0])
            t["gestos"][q] = "escuchar"
        elif e["tipo"] == "pregunta":
            t = next((t for t in tomas if t.get("pregunta")), None)
            if t:
                t["prio"], t["pedido"] = 1, True
                if t["lineas"] and t["lineas"][0]["quien"] != q and c.pregunta_s:
                    t["lineas"][0]["quien"] = q
        elif e["tipo"] == "responde":
            t = next((t for t in tomas if t.get("respuesta")), None)
            if t:
                t["prio"], t["pedido"] = 1, True
                if e["contenido"] and G.normalizar(e["contenido"]).startswith("que "):
                    texto = _cap(" ".join(e["contenido"].split()[1:])).rstrip(".") + "."
                    t["lineas"] = [_l(q, texto)]
        elif e["tipo"] == "dice" and e["contenido"] and G.normalizar(e["contenido"]).startswith("que ") and not e["literal"]:
            e["literal"] = _cap(" ".join(e["contenido"].split()[1:])).rstrip(".") + "."
    # Líneas literales (comillas o «dice que…»): van en la toma que corresponde a dónde aparecen en el pedido
    # («…y el cliente responde «me lo llevo»» → al final), en una línea de ese personaje.
    largo = max(1, len(c.info["norm"]))
    for e in eventos:
        q = letra.get(id(e["quien"])) if e["quien"] else None
        if not q or not e["literal"]:
            continue
        texto = e["literal"].strip()
        objetivo = int(min(0.999, e["pos"] / largo) * len(tomas))
        candidatas = [(i, l) for i, t in enumerate(tomas) for l in t["lineas"] if l["quien"] == q and not l.get("literal")]
        elegida = next(((i, l) for i, l in candidatas if i >= objetivo), candidatas[-1] if candidatas else None)
        if elegida:
            i, l = elegida
            l["largo"] = l["corto"] = texto
            l["literal"] = True
            tomas[i]["prio"], tomas[i]["pedido"] = 1, True
        else:
            tomas.insert(max(1, len(tomas) - 1), _toma("cita", tomas[-2]["beat"] if len(tomas) > 1 else tomas[-1]["beat"], 1,
                                                       [dict(_l(q, texto), literal=True)], "Lo que el pedido pidió decir",
                                                       gestos={q: "hablar"}, pedido=True))
    return tomas


def _ajustar(c: _Ctx, tomas: list[dict]) -> list[dict]:
    """Elige cuántas tomas caben (una cada ~5 s) y acorta líneas hasta que el diálogo quepa a 2,6 palabras/s."""
    for t in tomas:
        t["lineas"] = [l for l in t["lineas"] if l["quien"] in c.quien]
        for l in t["lineas"]:
            l.setdefault("usar", "largo")
    tomas = [t for t in tomas if t["lineas"]]
    objetivo = max(3, min(8, round(c.dur / 5)))
    orden = sorted(range(len(tomas)), key=lambda i: (tomas[i]["prio"], i))
    elegidas = sorted(i for n, i in enumerate(orden) if n < objetivo or tomas[i]["prio"] == 1)
    tomas = [tomas[i] for i in elegidas]

    def presupuesto() -> float:
        return G.VELOCIDAD_HABLA * (c.dur - 0.95 * len(tomas) - 0.3)

    def total() -> int:
        return sum(_palabras(l[l["usar"]]) for t in tomas for l in t["lineas"])

    def acortar(cond) -> bool:
        largas = [(t["prio"], _palabras(l["largo"]) - _palabras(l["corto"]), l) for t in tomas if cond(t) for l in t["lineas"]
                  if l["usar"] == "largo" and l["corto"] != l["largo"]]
        if not largas:
            return False
        max(largas, key=lambda x: (x[0], x[1]))[2]["usar"] = "corto"
        return True

    def quitar(prio_min: int) -> bool:
        quitables = [t for t in tomas if t["prio"] >= prio_min and not t.get("pedido")]
        if len(tomas) <= 3 or not quitables:
            return False
        tomas.remove(max(quitables, key=lambda t: (t["prio"], tomas.index(t))))
        return True

    # Primero se acorta lo secundario, luego se quitan tomas de relleno, y solo al final se toca lo que pidió la persona.
    etapas = [lambda: acortar(lambda t: t["prio"] >= 2 and not t.get("pedido")), lambda: quitar(3),
              lambda: acortar(lambda t: not t.get("pedido")), lambda: quitar(2), lambda: acortar(lambda t: True)]
    for etapa in etapas:
        while total() > presupuesto() and etapa():
            pass
    if total() > presupuesto() + 2:
        c.avisos.append(f"El diálogo pide más de {c.dur:g} s: las escenas se alargan un poco para que se entienda.")
    return tomas


def _apariencia(c: _Ctx, p: dict, usados: set) -> dict:
    rng = random.Random(c.semilla * 31 + (c.variante if c.variante == 1 else 0) * 977 + len(usados) * 131)
    ropa_lista = [x for x in G.ROPA.get(p["rol"], G.ROPA_GENERAL) + G.ROPA_GENERAL if x not in usados]
    ropa = ropa_lista[rng.randrange(min(3, len(ropa_lista)))]
    usados.add(ropa)
    pelo = G.PELO_MAYOR if p["rol"] == "abuelo" else G.PELO
    return {"piel": rng.choice(G.PIEL), "pelo": rng.choice(pelo), "ropa": ropa, "acento": rng.choice([a for a in G.ACENTOS if a != ropa])}


def _reparto(c: _Ctx, personajes: list[dict]) -> list[dict]:
    """Personajes de la biblia: id, nombre, rol, actor, apariencia (fija) y voz."""
    rng = random.Random(c.semilla + (c.variante if c.variante == 1 else 0) * 4049)
    usados_nombres, usados_ropa, ids = set(), set(), {}
    salida = []
    for p in personajes:
        base = re.sub(r"[^a-z0-9]+", "_", G.normalizar(p["mostrado"])).strip("_") or "persona"
        ids[base] = ids.get(base, 0) + 1
        pid = base if ids[base] == 1 else f"{base}{ids[base]}"
        if p["nombre_propio"] and c.variante != 1:
            nombre = p["nombre_propio"]
        else:
            lista = G.NOMBRES[("nina" if p["genero"] == "f" else "nino") if p["actor"] == "nino" else p["genero"]]
            libres = [n for n in lista if n not in usados_nombres]
            nombre = rng.choice(libres or lista)
        usados_nombres.add(nombre)
        if p["trato"] in ("Mamá", "Papá"):
            mostrado_nombre = p["trato"]
        elif p["trato"]:
            mostrado_nombre = f"{p['trato']} {nombre}"
        else:
            mostrado_nombre = nombre
        salida.append({"id": pid, "nombre": mostrado_nombre, "nombre_pila": nombre, "rol": p["mostrado"], "rol_base": p["rol"],
                       "genero": p["genero"], "actor": p["actor"], "apariencia": _apariencia(c, p, usados_ropa),
                       "voz": {"genero": "mujer" if p["genero"] == "f" else "hombre", "edad": "nino" if p["actor"] == "nino" else "adulto"},
                       "emocion_base": p["emocion"]})
    return salida


EMOCION_ROL = {"docente": "amable", "estudiante": "curioso", "escolar": "curioso", "vendedor": "entusiasmado", "cliente": "neutral",
               "presentador": "entusiasmado", "gerente": "serio", "doctor": "amable", "paciente": "pensativo", "mama": "amable",
               "papa": "amable", "hijo": "curioso", "nino": "curioso", "entrenador": "entusiasmado", "amigo": "feliz", "invitado": "amable"}


def _posiciones(c: _Ctx, reparto: list[dict]) -> dict[str, list[float]]:
    n = len(reparto)
    if c.lugar == "auditorio" and n >= 1:
        pos = {reparto[0]["id"]: [0.0, 0.0]}
        xs = [-1.6, 1.6, 0.0] if n > 2 else [1.6]
        for p, x in zip(reparto[1:], xs):
            pos[p["id"]] = [x, 2.6]
        return pos
    tablas = {1: [[0.0, 0.0]], 2: [[-1.2, 0.0], [1.4, 0.6]] if c.lugar == "aula" else [[-1.0, 0.0], [1.0, 0.3]],
              3: [[-1.6, 0.0], [0.2, 0.6], [1.7, 0.3]], 4: [[-2.1, 0.0], [-0.7, 0.6], [0.7, 0.6], [2.1, 0.0]]}
    return {p["id"]: list(xy) for p, xy in zip(reparto, tablas[max(1, min(4, n))])}


def _postura(c: _Ctx, p: dict) -> str:
    if c.lugar == "auditorio" and p is not c.reparto[0]:
        return "sentado"
    return "sentado" if c.lugar in G.SENTADO_EN.get(p["rol_base"], set()) else "de_pie"


def _camara(c: _Ctx, t: dict, i: int, n: int, hablantes: list[str]) -> dict:
    """Plano de dos para situar, medio o primer plano a quien habla, sobre el hombro en las respuestas."""
    habla = hablantes[0] if hablantes else c.reparto[0]["id"]
    varios = len(c.reparto)
    if i == 0:
        plano = "dos_personajes" if varios == 2 else "general"
        mov = c.info["movimiento"] or "acercarse_lento"
        return {"plano": plano, "movimiento": mov, "objetivo": habla}
    if i == n - 1:
        return {"plano": "dos_personajes" if varios == 2 else "general", "movimiento": "alejarse", "objetivo": habla}
    if t.get("producto") and c.objeto:
        return {"plano": "primer_plano", "movimiento": "orbita", "objetivo": c.objeto}
    if len(set(hablantes)) > 1:
        return {"plano": "dos_personajes" if varios == 2 else "medio", "movimiento": "fijo", "objetivo": habla}
    if t.get("respuesta") and varios > 1:
        return {"plano": "sobre_hombro", "movimiento": "fijo", "objetivo": habla}
    cerca = c.variante == 2 or c.info["plano"] == "primer_plano"
    if t.get("pregunta") or cerca:
        return {"plano": "primer_plano", "movimiento": "acercarse_lento", "objetivo": habla}
    plano = c.info["plano"] if c.info["plano"] in ("medio", "general", "cenital") else "medio"
    if c.ultima_camara and c.ultima_camara.get("objetivo") == habla and c.ultima_camara.get("plano") == plano:
        return {"plano": "primer_plano", "movimiento": "acercarse_lento", "objetivo": habla}  # dos tomas iguales seguidas cansan
    return {"plano": plano, "movimiento": "fijo", "objetivo": habla}


def _escena(c: _Ctx, t: dict, i: int, n: int) -> dict:
    letra = {q: p["id"] for q, p in c.ids.items()}
    dialogo = [{"personaje": letra[l["quien"]], "texto": G.EG.contraer(l[l.get("usar", "largo")])} for l in t["lineas"]]
    hablantes = [d["personaje"] for d in dialogo]
    gestos = {letra[q]: g for q, g in t["gestos"].items() if q in letra}
    emociones = {letra[q]: e for q, e in t["emociones"].items() if q in letra}
    personajes = []
    for p in c.reparto:
        habla = p["id"] in hablantes
        if habla:
            otro = next((h for h in hablantes if h != p["id"]), None)
            mira = otro or ("camara" if len(c.reparto) == 1 or c.lugar == "auditorio" and p is c.reparto[0] else
                            (c.reparto[1]["id"] if p is c.reparto[0] else c.reparto[0]["id"]))
            accion = gestos.get(p["id"]) or ("explicar" if p is c.reparto[0] and c.familia == "educativo" else "hablar")
        else:
            mira = hablantes[0] if hablantes else "camara"
            accion = gestos.get(p["id"]) or "escuchar"
        if accion in ("hablar", "explicar", "levantar_mano", "presentar", "senalar", "saludar") and not habla and accion != "saludar":
            accion = "escuchar"
        if i > 0 and accion == "entrar_caminando":
            accion = "escuchar" if not habla else "hablar"
        emocion = emociones.get(p["id"]) or p["emocion_base"] or EMOCION_ROL.get(p["rol_base"], "neutral")
        personajes.append({"id": p["id"], "actor": p["actor"], "genero": p["genero"], "apariencia": dict(p["apariencia"]),
                           "posicion": list(c.posiciones[p["id"]]), "mira": mira, "accion": accion, "emocion": emocion,
                           "postura": "de_pie" if accion == "entrar_caminando" else _postura(c, p), "habla": habla})
    camara = _camara(c, t, i, n, hablantes)
    c.ultima_camara = camara
    transicion = "fundido_negro" if i == 0 else ("fundido" if i == n - 1 else t.get("transicion") or "corte")
    luz = t.get("luz") if t.get("luz") and c.objeto else c.luz
    esc = {"lugar": c.lugar, "luz": luz, "beat": t["beat"], "proposito": t["proposito"], "personajes": personajes, "camara": camara,
           "transicion": transicion, "dialogo": dialogo, "visemas": {}}
    if t.get("objetos") and c.objeto:
        esc["objetos"] = [{"id": c.objeto, "razon": c.razon_objeto}]
    rotulos = {}
    if i == 0:
        rotulos["kicker"] = G.KICKER_TIPO[c.tipo]
        rotulos["titulo"] = c.titulo
        rotulos["rotulo"] = f"{G.ETIQUETA_LUGAR[c.lugar]} · {c.reparto[0]['nombre']}".upper()
    for clave in ("titulo", "vinetas", "cifra", "url"):
        if t.get(clave) and not (clave == "titulo" and i == 0):
            rotulos[clave] = t[clave]
    esc["rotulos"] = rotulos
    return esc


def _misiones(inst: str) -> tuple[str, list[str], str, str]:
    n = G.normalizar(inst)
    if re.search(r"academia|colegio|universidad|instituto|escuela", n):
        return ("ayudar a cada estudiante a llegar más lejos", ["clases con práctica real", "profesores cercanos", "una comunidad que crece"],
                "llegar a más familias del Perú", "profesores que me escucharon")
    if re.search(r"botica|farmacia|clinica|salud", n):
        return ("cuidar la salud de nuestro barrio", ["atención con paciencia", "productos de confianza", "vecinos que vuelven"],
                "seguir cuidando a más familias", "atención con paciencia")
    if re.search(r"restaurante|cocina|panaderia|cafeteria", n):
        return ("cocinar como en casa", ["sazón de siempre", "insumos frescos", "clientes que vuelven"], "llevar nuestra sazón a más mesas",
                "un sabor que me recuerda a casa")
    return ("servir a nuestra comunidad con calidad", ["un equipo comprometido", "un servicio de confianza", "clientes que vuelven"],
            "seguir creciendo junto a ustedes", "un equipo que de verdad ayuda")


def _pasos_tutorial(tema: str, k: dict | None = None) -> tuple[list[str], bool]:
    """Pasos del concepto si los tiene («usar Excel»); si no, los del banco del dominio; si no, generales (y se avisa)."""
    if k and k.get("pasos"):
        return list(k["pasos"]), True
    from backlot.local import banco
    n = G.normalizar(tema or "")
    for d in banco.DOMINIOS.values():
        if any(re.search(r"\b" + re.escape(w) + r"\b", n) for w in d["lexico"].split() if len(w) > 3):
            pasos = [p.split("|")[0].strip() for p in d["pasos"][:3]]
            if len(pasos) == 3:
                return [p[:1].lower() + p[1:] for p in pasos], True
    return ["prepara lo que necesitas", "haz una prueba pequeña", "revisa y mejora"], False


def componer(texto: str, tipo_defecto: str | None = None, variante: int = 0, duracion: float | None = None, semilla: int | None = None,
             contacto: str = "", precio: str = "") -> dict:
    """Biblia + escenas de cine (forma del contrato). Sin IA y determinista para el mismo texto y versión."""
    info = interpretar(texto, tipo_defecto)
    dur = float(duracion or info["duracion"] or 30)
    if dur < 10 or dur > 120:
        info["avisos"].append(f"La duración va de 10 a 120 s: queda en {max(10, min(120, dur)):g} s.")
        dur = max(10.0, min(120.0, dur))
    if semilla is None:
        semilla = int(hashlib.sha1(G.normalizar(info["texto"]).encode()).hexdigest()[:8], 16)
    c = _Ctx(info, variante, semilla, dur, contacto, precio)
    personajes = info["personajes"]
    if not personajes:
        personajes = [{"rol": r, "genero": g, "mostrado": m, "actor": a, "trato": tr, "peso": w, "menciones": [], "nombre_propio": None,
                       "emocion": None} for r, g, m, a, tr, w in DEFECTO_TIPO[c.tipo]]
        c.avisos.append("No nombraste personajes: se usan " + " y ".join(G.con_articulo(p["mostrado"], p["genero"], False) for p in personajes) + ".")
    elif len(personajes) == 1 and c.tipo in ("conversacion", "historia_breve") or (len(personajes) == 1 and personajes[0]["rol"] in ("estudiante", "cliente", "paciente", "hijo", "nino")):
        r, g, m, a, tr, w = PAREJA_DE.get(personajes[0]["rol"], ("amigo", "m" if personajes[0]["genero"] == "f" else "f",
                                                                  "amigo" if personajes[0]["genero"] == "f" else "amiga", "persona", None, 1))
        personajes = personajes + [{"rol": r, "genero": g, "mostrado": m, "actor": a, "trato": tr, "peso": w, "menciones": [],
                                    "nombre_propio": None, "emocion": None}]
        c.avisos.append(f"Para que haya diálogo se sumó {G.con_articulo(m, g, False)}.")
    # Quién lleva la voz: el de más peso; a igual peso, el primero que se nombró.
    orden = sorted(range(len(personajes)), key=lambda i: (-personajes[i]["peso"], i))
    principal = personajes[orden[0]]
    resto = [p for p in personajes if p is not principal]
    c.lugar = info["lugar"] or next((l for r, l in (("docente", "aula"), ("escolar", "aula"), ("doctor", "oficina"), ("gerente", "oficina"),
                                                    ("vendedor", "sala"), ("presentador", "auditorio" if c.tipo == "presentacion_institucional" else "estudio"),
                                                    ("mama", "sala"), ("hijo", "sala")) if r == principal["rol"]), None) or G.LUGAR_TIPO[c.tipo]
    c.luz = "dramatica" if c.tipo == "motivacional" and c.lugar == "auditorio" else G.LUZ_LUGAR.get(c.lugar, "estudio_suave")
    reparto_ordenado = [principal] + resto
    c.reparto = _reparto(c, reparto_ordenado)
    c.ids = {q: p for q, p in zip("PSTU", c.reparto)}
    c.quien = {q: p for q, p in zip("PSTU", reparto_ordenado)}
    c.posiciones = _posiciones(c, c.reparto)
    c.genero = lambda q: c.ids[q]["genero"] if q in c.ids else "m"
    c.nombre_corto = lambda q: (c.ids[q]["nombre"].lower() if c.quien[q]["trato"] in ("Mamá", "Papá") else c.ids[q]["nombre_pila"]) if q in c.ids else ""
    voc = G.VOCATIVO.get(principal["rol"], {}).get(principal["genero"])
    c.vocativo = voc or c.ids["P"]["nombre_pila"]
    # Tema, concepto y pregunta.
    tema = info["tema"]
    k, tema = _concepto(tema, info["norm"])
    c.k_real = k is not None
    sin_tema = not tema
    if not tema:
        roles_p = {p["rol"] for p in personajes}
        tema = ("nuestro producto" if c.familia == "comercial" else "la clase de hoy" if roles_p & {"docente", "estudiante", "escolar"}
                else "el proyecto" if roles_p & {"gerente", "trabajador", "companero"} else "el día de hoy" if roles_p & {"mama", "papa", "hijo", "nino", "abuelo"}
                else "lo que aprendimos hoy")
        if c.familia != "comercial" and c.tipo != "presentacion_institucional":  # la institucional avisa abajo, con su nombre
            c.avisos.append("No dijiste de qué hablan: el diálogo usa frases generales. Cámbialas en «Editar guion».")
    c.tema = tema
    if k is None:
        k = {x: (v.replace("{Tema}", _cap(tema)).replace("{tema}", tema) if isinstance(v, str) else v) for x, v in _GENERICO.items()}
        if c.familia == "educativo" and c.tipo != "tutorial" and not sin_tema:
            c.avisos.append(f"No tengo una explicación lista de «{tema}»: el diálogo usa frases generales. "
                            "Cámbialas en «Editar guion» o escríbelas con DeepSeek.")
    c.k = k
    c.qp = f"{info['forma_pregunta']} {tema}"
    pregunta_ev = next((e for e in info["eventos"] if e["tipo"] == "pregunta" and e["quien"] is not principal), None)
    c.pregunta_s = _como_pregunta(pregunta_ev["contenido"], pregunta_ev["a_quien"]) if pregunta_ev and pregunta_ev["contenido"] else None
    pregunta_p = next((e for e in info["eventos"] if e["tipo"] == "pregunta" and e["quien"] is principal and e["contenido"]), None)
    if pregunta_p and c.familia == "general" and not c.pregunta_s:
        c.pregunta_s = _como_pregunta(pregunta_p["contenido"], pregunta_p["a_quien"])  # en una conversación pregunta quien la abre
    mano = any(e["tipo"] == "mano" for e in info["eventos"])
    c.gesto_pregunta = "levantar_mano" if mano or (c.lugar == "aula" and principal["rol"] == "docente") else "hablar"
    c.necesidad = None
    if c.familia == "comercial":
        c.producto, av = _producto(info["t"], info["eventos"], info["norm"])
        c.avisos += av
        c.tema = c.producto["texto"]
        nec = next((e for e in info["eventos"] if e["tipo"] in ("dice", "pregunta") and e["quien"] is not principal and e["contenido"]
                    and re.match(r"(?:busca|necesita|quiere|pide)", e["verbo"] + " " + G.normalizar(e["contenido"]))), None)
        if nec:
            c.necesidad = _cap(_como_pregunta(nec["contenido"]).strip("¿?")) + "."
        c.objeto = c.producto["objeto"]
        c.razon_objeto = f"Es el producto que se presenta: {c.producto['texto']}"
    else:
        c.objeto = k.get("objeto") if c.familia == "educativo" and c.k_real else None
        c.razon_objeto = f"Ilustra el ejemplo de {tema}"
    if c.tipo == "presentacion_institucional":
        c.institucion = _institucion(info["eventos"], info["t"])
        if c.institucion[0] == INSTITUCION_GENERICA and not re.search(r"\bempresa\b", info["norm"]):
            c.avisos.append(f"No dijiste de qué organización es: se habla de «{INSTITUCION_GENERICA}». Cámbialo en «Editar guion».")
        c.mision, c.logros, c.meta, c.testimonio = _misiones(c.institucion[0])
        c.tema = c.institucion[0]
    if c.tipo == "estadisticas":
        c.cifras = _cifras(info["t"])
        if not c.cifras:
            c.cifras = [("20 %", "Crecimos"), ("85 %", "Clientes satisfechos"), ("3", "Nuevos servicios")]
            c.avisos.append("No diste cifras: se usan de ejemplo. Cámbialas en «Editar guion» antes de publicar.")
    if c.tipo == "tutorial":
        c.pasos, propios = _pasos_tutorial(tema, k if c.k_real else None)
        if not propios:
            c.avisos.append(f"No tengo los pasos de «{tema}»: van pasos generales. Cámbialos en «Editar guion».")
    c.titulo = {"educativo": f"¿{_cap(c.qp)}?" if c.tipo != "tutorial" else f"Aprende {_aprender(tema)}",
                "comercial": _cap(c.producto["texto"]) if c.familia == "comercial" else ""}.get(c.familia) or (
        _cap(c.tema) if c.tipo in ("presentacion_institucional", "estadisticas") else _cap(c.tema))
    c.titulo = re.sub(r"\b(" + re.escape(c.tema) + r")\b", r"<b>\1</b>", c.titulo, count=1) if c.tema and "<b>" not in c.titulo else c.titulo
    # Tomas → escenas.
    tomas = {"educativo": _educativo, "comercial": _comercial}.get(c.familia, _general)(c)
    tomas = _aplicar_eventos(c, tomas)
    tomas = _ajustar(c, tomas)
    escenas = [_escena(c, t, i, len(tomas)) for i, t in enumerate(tomas)]
    _rotulos_en_planos_abiertos(escenas)
    biblia = _biblia(c, escenas)
    return {"tipo": c.tipo, "tipo_nombre": G.NOMBRE_TIPO[c.tipo], "biblia": biblia, "escenas": escenas, "duracion": dur,
            "avisos": list(dict.fromkeys(c.avisos + c.limitaciones)), "limitaciones": list(dict.fromkeys(c.limitaciones)), "semilla": semilla,
            "variante": variante, "etiqueta": ETIQUETAS[variante % len(ETIQUETAS)], "interpretacion": _resumen(info, c)}


def _biblia(c: _Ctx, escenas: list[dict]) -> dict:
    estructura = list(dict.fromkeys(e["beat"] for e in escenas))
    pregunta = {"educativo": f"¿{_cap(c.qp)}?" if c.tipo != "tutorial" else f"¿Cómo se hace {c.tema}?",
                "comercial": f"¿Dónde encuentro {c.producto['busca'] if c.familia == 'comercial' else ''}?"}.get(c.familia)
    if not pregunta:
        pregunta = {"presentacion_institucional": f"¿Quiénes somos en {c.tema}?", "estadisticas": f"¿Cómo nos fue en {c.tema}?",
                    "motivacional": f"¿Cómo avanzo con {c.tema}?"}.get(c.tipo) or f"¿Qué hacemos con {c.tema}?"
    final = escenas[-1]["dialogo"][-1]["texto"] if escenas and escenas[-1]["dialogo"] else ""
    relaciones = []
    P = c.reparto[0]
    tipo_rel = {"docente": "enseña a", "vendedor": "atiende a", "presentador": "presenta ante", "doctor": "orienta a", "mama": "cuida a",
                "papa": "cuida a", "gerente": "dirige a", "entrevistador": "entrevista a", "entrenador": "motiva a", "abuelo": "aconseja a"}
    for p in c.reparto[1:]:
        relaciones.append({"a": P["id"], "b": p["id"], "tipo": tipo_rel.get(P["rol_base"], "conversa con")})
    respuesta = c.k["resumen"] if c.familia == "educativo" and c.tipo != "tutorial" else final
    if c.familia == "comercial":
        respuesta = f"{_cap(c.producto['este'])}: {c.producto['beneficios'][0]}."
    return {
        "objetivo": {"educativo": f"Que el público entienda {c.qp}" if c.tipo != "tutorial" else f"Enseñar {c.tema} paso a paso",
                     "comercial": f"Que el cliente quiera {c.producto['texto']}" if c.familia == "comercial" else ""}.get(c.familia)
                    or {"presentacion_institucional": f"Presentar {c.tema} y generar confianza", "estadisticas": f"Mostrar los resultados de {c.tema}",
                        "motivacional": f"Animar a empezar con {c.tema}"}.get(c.tipo, f"Mostrar una conversación útil sobre {c.tema}"),
        "publico": {"educativo": "estudiantes y público general", "comercial": "clientes potenciales"}.get(c.familia, "público general"),
        "tono": {"educativo": "cercano y claro", "comercial": "entusiasta y confiable"}.get(c.familia, "cálido y natural"),
        "tema": c.tema, "tipo": c.tipo, "estructura": estructura,
        "personajes": [{k: p[k] for k in ("id", "nombre", "rol", "actor", "apariencia", "voz", "genero")} for p in c.reparto],
        "relaciones": relaciones,
        "lugar": {"id": c.lugar, "descripcion": DESCRIPCION_LUGAR.get(c.lugar) or f"Exterior: {G.NOMBRE_LUGAR[c.lugar]}, de día."},
        "pregunta": pregunta,
        "desarrollo": " → ".join(e["proposito"] for e in escenas[1:-1]) or escenas[0]["proposito"],
        "resolucion": respuesta, "mensaje_final": final,
        "continuidad": [f"{p['nombre']} lleva la misma ropa ({p['apariencia']['ropa']}) en todo el video" for p in c.reparto]
                       + [f"Todo pasa en {G.NOMBRE_LUGAR[c.lugar]}", "Cada personaje habla siempre con la misma voz"],
    }


def _resumen(info: dict, c: _Ctx) -> dict:
    """Lo que se entendió, para mostrar como fichas y para las pruebas."""
    return {"tipo": c.tipo, "lugar": c.lugar, "lugar_pedido": info["lugar"], "duracion": c.dur, "tema": c.tema,
            "pregunta": c.pregunta_s, "personajes": [{"id": p["id"], "nombre": p["nombre"], "rol": p["rol"], "genero": p["genero"],
                                                      "actor": p["actor"]} for p in c.reparto],
            "eventos": [{"quien": (c.reparto[[id(x) for x in c.quien.values()].index(id(e["quien"]))]["id"]
                                   if e["quien"] and id(e["quien"]) in [id(x) for x in c.quien.values()] else None),
                         "tipo": e["tipo"], "contenido": e["contenido"] or e["literal"] or ""} for e in info["eventos"]],
            "puntos_tipo": {k: round(v, 2) for k, v in sorted(info["puntos"].items(), key=lambda x: -x[1])}}


# ── Escena de Backlot ↔ cine ────────────────────────────────────────────────
def nombres(biblia: dict) -> dict[str, str]:
    return {p["id"]: p["nombre"] for p in biblia.get("personajes") or []}


def subtitulos(cine: dict, biblia: dict) -> list[str]:
    n = nombres(biblia)
    return [f"{n.get(d['personaje'], d['personaje'])}: {d['texto']}" for d in cine.get("dialogo") or []]


def voz_de(cine: dict) -> str:
    """La voz de la escena: el diálogo seguido (cada fragmento va con su hablante en datos.cine.dialogo)."""
    return " ".join(d["texto"].strip() for d in cine.get("dialogo") or [] if d.get("texto", "").strip())


def minimo(cine: dict) -> float:
    palabras = sum(len(labios.palabras_de(d.get("texto", ""))) for d in cine.get("dialogo") or [])
    lineas = len(cine.get("dialogo") or [])
    return round(max(2.4, palabras / G.VELOCIDAD_HABLA + labios.DESFASE + 0.5 + labios.PAUSA_LINEAS * max(0, lineas - 1)), 2)


PLANOS_ABIERTOS = ("general", "dos_personajes", "cenital")


def lado_libre(cine: dict) -> str:
    """El lado del cuadro que queda libre para los rótulos: el contrario a quien habla («der» si habla a la izquierda).
    La cámara mira al grupo de frente, así que la x del piso es la x de la pantalla; si habla al centro (o está solo), «der»."""
    ps = [p for p in cine.get("personajes") or [] if isinstance(p.get("posicion"), list) and p["posicion"]]
    if not ps:
        return "der"
    hablan = [d.get("personaje") for d in cine.get("dialogo") or []]
    habla = next((p for h in hablan for p in ps if p["id"] == h), None) or next(
        (p for p in ps if p["id"] == (cine.get("camara") or {}).get("objetivo")), ps[0])
    centro = sum(float(p["posicion"][0]) for p in ps) / len(ps)
    return "izq" if float(habla["posicion"][0]) > centro + 0.15 else "der"


def _rotulos_en_planos_abiertos(escenas: list[dict]) -> None:
    """Las viñetas tapan la cara de quien habla en un plano medio o un primer plano: pasan a la siguiente escena abierta
    (general, de dos o cenital) que no tenga ya viñetas ni cifra, y si no queda ninguna se quitan. Cada escena dice en
    overlay.lado qué lado del cuadro deja libre a la cámara para la columna de viñetas (null si no hay)."""
    pendientes = None
    for esc in escenas:
        r = esc["rotulos"]
        abierto = esc["camara"]["plano"] in PLANOS_ABIERTOS
        if r.get("vinetas") and not abierto:
            vinetas = r.pop("vinetas")
            pendientes = pendientes or vinetas
        elif pendientes and abierto and not r.get("vinetas") and not r.get("cifra"):
            r["vinetas"], pendientes = pendientes, None
        esc["overlay"] = {"lado": lado_libre(esc) if r.get("vinetas") else None}


def sincronizar(e: dict, biblia: dict) -> None:
    """Lo que se deriva del diálogo: voz, subtítulos, nombre de quien habla, quién habla y el mínimo de la escena.
    También el género de cada personaje (el de la biblia) y el lado libre para las viñetas (overlay)."""
    cine = e["datos"]["cine"]
    hablan = {d["personaje"] for d in cine.get("dialogo") or []}
    generos = {p["id"]: p.get("genero") for p in biblia.get("personajes") or []}
    for p in cine.get("personajes") or []:
        p["habla"] = p["id"] in hablan
        if generos.get(p["id"]) in ("f", "m"):
            p["genero"] = generos[p["id"]]
    cine["overlay"] = {"lado": lado_libre(cine) if (e.get("textos") or {}).get("vinetas") else None}
    e["voz"] = voz_de(cine)
    e["textos"]["subtitulos"] = subtitulos(cine, biblia)
    n = nombres(biblia)
    e["textos"]["nombre"] = " · ".join(dict.fromkeys(n.get(d["personaje"], d["personaje"]) for d in cine.get("dialogo") or []))
    e["min"] = minimo(cine)


# ── DeepSeek: JSON del contrato → plan de cine ──────────────────────────────
def desde_json(d: dict, texto: str = "", semilla: int | None = None, duracion: float | None = None) -> tuple[dict, list[str]]:
    """Normaliza la biblia + escenas que devuelve DeepSeek. Ids desconocidos → errores (y un valor válido)."""
    errores: list[str] = []
    if not isinstance(d, dict) or not isinstance(d.get("biblia"), dict) or not isinstance(d.get("escenas"), list) or not d["escenas"]:
        return {}, ["Falta «biblia» o «escenas»."]
    b = d["biblia"]
    semilla = semilla if semilla is not None else int(hashlib.sha1(json.dumps(d, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:8], 16)
    tipo = b.get("tipo") if b.get("tipo") in G.TIPOS else None
    if not tipo:
        errores.append(f"biblia.tipo «{b.get('tipo')}» no es uno de {', '.join(G.TIPOS)}.")
        tipo = "conversacion"
    familia = G.FAMILIA_TIPO[tipo]
    lugar = (b.get("lugar") or {}).get("id") if isinstance(b.get("lugar"), dict) else b.get("lugar")
    if lugar not in G.LUGARES:
        errores.append(f"biblia.lugar.id «{lugar}» no es uno de {', '.join(G.LUGARES)}.")
        lugar = G.LUGAR_TIPO[tipo]
    rng = random.Random(semilla)
    personajes, usados = [], set()
    for i, p in enumerate((b.get("personajes") or [])[:4]):
        if not isinstance(p, dict) or not re.fullmatch(r"[a-z][a-z0-9_]{0,24}", str(p.get("id") or "")):
            errores.append(f"biblia.personajes[{i}].id debe ser minúsculas sin espacios.")
            continue
        actor = p.get("actor") if p.get("actor") in G.ACTORES else "persona"
        genero = "f" if (p.get("voz") or {}).get("genero") == "mujer" or p.get("genero") == "f" else "m"
        ap = p.get("apariencia") if isinstance(p.get("apariencia"), dict) else {}
        ropa = ap.get("ropa") if _hex(ap.get("ropa")) else next(x for x in G.ROPA_GENERAL if x not in usados)
        usados.add(ropa)
        personajes.append({"id": p["id"], "nombre": str(p.get("nombre") or p["id"]).strip()[:30], "rol": str(p.get("rol") or "persona")[:24],
                           "actor": actor, "genero": genero,
                           "apariencia": {"piel": ap.get("piel") if _hex(ap.get("piel")) else rng.choice(G.PIEL),
                                          "pelo": ap.get("pelo") if _hex(ap.get("pelo")) else rng.choice(G.PELO), "ropa": ropa,
                                          "acento": ap.get("acento") if _hex(ap.get("acento")) else rng.choice(G.ACENTOS)},
                           "voz": {"genero": "mujer" if genero == "f" else "hombre", "edad": "nino" if actor == "nino" else "adulto"}})
    if len(b.get("personajes") or []) > 4:
        errores.append("Hay más de 4 personajes: se usan los 4 primeros.")
    if not personajes:
        return {}, errores + ["No hay personajes válidos."]
    ids = {p["id"] for p in personajes}
    canon = G.BEATS[familia]
    posiciones = {p["id"]: xy for p, xy in zip(personajes, ([[0.0, 0.0]], [[-1.0, 0.0], [1.0, 0.3]], [[-1.6, 0.0], [0.2, 0.6], [1.7, 0.3]],
                                                             [[-2.1, 0.0], [-0.7, 0.6], [0.7, 0.6], [2.1, 0.0]])[len(personajes) - 1])}
    escenas = []
    for i, e in enumerate(d["escenas"][:10]):
        if not isinstance(e, dict):
            errores.append(f"escenas[{i}] no es un objeto.")
            continue
        beat = e.get("beat") if e.get("beat") in canon else None
        if not beat:
            errores.append(f"escenas[{i}].beat «{e.get('beat')}» no es de la estructura {'→'.join(canon)}.")
            beat = canon[min(i, len(canon) - 1)]
        dialogo = []
        for j, x in enumerate(e.get("dialogo") or []):
            if isinstance(x, dict) and x.get("personaje") in ids and isinstance(x.get("texto"), str) and x["texto"].strip():
                dialogo.append({"personaje": x["personaje"], "texto": x["texto"].strip()[:240]})
            else:
                errores.append(f"escenas[{i}].dialogo[{j}] necesita «personaje» (de la biblia) y «texto».")
        if not dialogo:
            errores.append(f"escenas[{i}] no tiene diálogo.")
            continue
        pe_in = {p.get("id"): p for p in e.get("personajes") or [] if isinstance(p, dict)}
        hablan = {x["personaje"] for x in dialogo}
        pers = []
        for p in personajes:
            q = pe_in.get(p["id"]) or {}
            for campo, validos, defecto in (("accion", G.GESTOS, "hablar" if p["id"] in hablan else "escuchar"),
                                            ("emocion", G.EMOCIONES, "neutral"), ("postura", G.POSTURAS, "de_pie")):
                if q.get(campo) is not None and q.get(campo) not in validos:
                    errores.append(f"escenas[{i}].personajes[{p['id']}].{campo} «{q.get(campo)}» no es válido.")
            mira = q.get("mira") if q.get("mira") in ids | {"camara"} and q.get("mira") != p["id"] else (
                next((h for h in hablan if h != p["id"]), None) or next((x["id"] for x in personajes if x["id"] != p["id"]), "camara"))
            pos = q.get("posicion") if isinstance(q.get("posicion"), list) and len(q.get("posicion")) == 2 and all(
                isinstance(v, (int, float)) for v in q["posicion"]) else posiciones[p["id"]]
            pers.append({"id": p["id"], "actor": p["actor"], "genero": p["genero"], "apariencia": dict(p["apariencia"]),
                         "posicion": [float(pos[0]), float(pos[1])],
                         "mira": mira, "accion": q.get("accion") if q.get("accion") in G.GESTOS else ("hablar" if p["id"] in hablan else "escuchar"),
                         "emocion": q.get("emocion") if q.get("emocion") in G.EMOCIONES else "neutral",
                         "postura": q.get("postura") if q.get("postura") in G.POSTURAS else "de_pie", "habla": p["id"] in hablan})
        cam = e.get("camara") if isinstance(e.get("camara"), dict) else {}
        for campo, validos in (("plano", G.PLANOS), ("movimiento", G.MOVIMIENTOS)):
            if cam.get(campo) is not None and cam.get(campo) not in validos:
                errores.append(f"escenas[{i}].camara.{campo} «{cam.get(campo)}» no es válido.")
        camara = {"plano": cam.get("plano") if cam.get("plano") in G.PLANOS else ("dos_personajes" if i == 0 else "medio"),
                  "movimiento": cam.get("movimiento") if cam.get("movimiento") in G.MOVIMIENTOS else "fijo",
                  "objetivo": cam.get("objetivo") if cam.get("objetivo") in ids else dialogo[0]["personaje"]}
        if e.get("transicion") is not None and e.get("transicion") not in G.TRANSICIONES:
            errores.append(f"escenas[{i}].transicion «{e.get('transicion')}» no es válida.")
        luz = e.get("luz") if e.get("luz") in G.LUCES else G.LUZ_LUGAR.get(lugar, "estudio_suave")
        escenas.append({"lugar": lugar, "luz": luz, "beat": beat, "proposito": str(e.get("proposito") or "").strip()[:160],
                        "personajes": pers, "camara": camara,
                        "transicion": e.get("transicion") if e.get("transicion") in G.TRANSICIONES else ("fundido_negro" if i == 0 else "corte"),
                        "dialogo": dialogo, "visemas": {}, "overlay": {"lado": None},
                        "rotulos": {"kicker": G.KICKER_TIPO[tipo], "titulo": str(b.get("tema") or "")[:60]} if i == 0 else {}})
    if len(escenas) < 2:
        return {}, errores + ["Hacen falta al menos 2 escenas con diálogo."]
    biblia = {"objetivo": str(b.get("objetivo") or "")[:200], "publico": str(b.get("publico") or "público general")[:120],
              "tono": str(b.get("tono") or "cálido y natural")[:80], "tema": str(b.get("tema") or "")[:80], "tipo": tipo,
              "estructura": [x for x in (b.get("estructura") or []) if x in canon] or list(dict.fromkeys(e["beat"] for e in escenas)),
              "personajes": personajes,
              "relaciones": [r for r in b.get("relaciones") or [] if isinstance(r, dict) and r.get("a") in ids and r.get("b") in ids],
              "lugar": {"id": lugar, "descripcion": str((b.get("lugar") or {}).get("descripcion") if isinstance(b.get("lugar"), dict) else "")[:160]
                        or DESCRIPCION_LUGAR.get(lugar, "")},
              "pregunta": str(b.get("pregunta") or "")[:160], "desarrollo": str(b.get("desarrollo") or "")[:240],
              "resolucion": str(b.get("resolucion") or "")[:240], "mensaje_final": str(b.get("mensaje_final") or "")[:160],
              "continuidad": [str(x)[:160] for x in b.get("continuidad") or []][:8]}
    return {"tipo": tipo, "tipo_nombre": G.NOMBRE_TIPO[tipo], "biblia": biblia, "escenas": escenas,
            "duracion": float(duracion or d.get("duracion") or 30), "avisos": [], "limitaciones": [], "semilla": semilla, "variante": 0,
            "etiqueta": "Con DeepSeek", "interpretacion": {"tipo": tipo, "lugar": lugar, "tema": biblia["tema"],
                                                          "personajes": [{k: p[k] for k in ("id", "nombre", "rol", "genero", "actor")} for p in personajes]}}, errores


def _hex(x) -> bool:
    return isinstance(x, str) and bool(re.fullmatch(r"#[0-9a-fA-F]{6}", x))


if __name__ == "__main__":
    for frase in sys.argv[1:] or ["una profesora explica qué es la IA y un estudiante pregunta"]:
        plan = componer(frase)
        print(json.dumps({k: plan[k] for k in ("tipo", "duracion", "avisos", "limitaciones", "interpretacion")}, ensure_ascii=False, indent=1))
        for i, e in enumerate(plan["escenas"]):
            print(f"{i + 1}. {e['beat']:<15} {e['camara']['plano']:<15} " + " | ".join(f"{d['personaje']}: {d['texto']}" for d in e["dialogo"]))
