"""Catálogo de Backlot Local: 100 ideas de video que se arman sin IA.

Cada idea dice qué familia de escenas usa (tutorial, top, mímica, canción, novela,
cuento, render, promo, datos, quiz, frase), con qué visuales p5 o three.js, qué
paleta, qué música y qué textos de partida. Los textos llevan marcas que se
llenan con lo que la persona escribió: {tema}, {Tema}, {lugar}, {A}, {B}, {n}.

Los «ejemplos» y las «claves» son lo que el buscador local compara contra el
pedido (embeddings locales + reglas). Para sumar una idea basta con añadir una
línea aquí: no hay que entrenar nada.
"""

from __future__ import annotations

PALETAS: dict[str, dict[str, str]] = {
    "papel":  {"fondo": "#fff7ee", "fondo2": "#ffe9d2", "tinta": "#1f1a16", "suave": "#5b4f45", "acento": "#d9480f", "acento2": "#3d6bff", "claro": "#ffffff"},
    "noche":  {"fondo": "#0d1026", "fondo2": "#1d2357", "tinta": "#f5f3ff", "suave": "#b9b6dd", "acento": "#ffcf4a", "acento2": "#7c5cff", "claro": "#ffffff"},
    "neon":   {"fondo": "#0a0a12", "fondo2": "#1a0b2e", "tinta": "#f2f2ff", "suave": "#a8a3c7", "acento": "#ff3d81", "acento2": "#00c8e0", "claro": "#ffffff"},
    "selva":  {"fondo": "#0f2a1d", "fondo2": "#1f4d36", "tinta": "#f3fbe9", "suave": "#b8d4bd", "acento": "#ffd166", "acento2": "#06a77d", "claro": "#ffffff"},
    "mar":    {"fondo": "#e8f6ff", "fondo2": "#bfe6ff", "tinta": "#0b2540", "suave": "#3a5a78", "acento": "#e8552f", "acento2": "#1e78d0", "claro": "#ffffff"},
    "dulce":  {"fondo": "#fff0f6", "fondo2": "#ffd6e7", "tinta": "#3a1029", "suave": "#7a4563", "acento": "#e0306f", "acento2": "#8e5cf7", "claro": "#ffffff"},
    "teatro": {"fondo": "#1b0f0f", "fondo2": "#3a1414", "tinta": "#fff4e6", "suave": "#d9bfa6", "acento": "#ffc145", "acento2": "#b5121b", "claro": "#fff8ee"},
    "tecno":  {"fondo": "#0b1220", "fondo2": "#12233f", "tinta": "#e8f1ff", "suave": "#9fb3d1", "acento": "#3dd6ff", "acento2": "#7c5cff", "claro": "#ffffff"},
    "oro":    {"fondo": "#14110b", "fondo2": "#2b2416", "tinta": "#fff8e7", "suave": "#cfc2a0", "acento": "#e0b04a", "acento2": "#b83227", "claro": "#fffaf0"},
    "pastel": {"fondo": "#f4f1ff", "fondo2": "#e3f2ff", "tinta": "#23224a", "suave": "#5d5b8a", "acento": "#e8663d", "acento2": "#2f9e9b", "claro": "#ffffff"},
    "limon":  {"fondo": "#fffde8", "fondo2": "#fff3a6", "tinta": "#1f2a10", "suave": "#56603a", "acento": "#21803a", "acento2": "#e4572e", "claro": "#ffffff"},
    "sobrio": {"fondo": "#f5f5f2", "fondo2": "#e7e5df", "tinta": "#16181d", "suave": "#4d525c", "acento": "#c73a26", "acento2": "#2f6fd6", "claro": "#ffffff"},
}

CATEGORIAS = {
    "tutorial": "Tutoriales", "educativo": "Educativos", "top": "Listas y tops", "mimica": "Mímicas",
    "cancion": "Canciones", "novela": "Novelas", "cuento": "Cuentos", "render": "Renders 3D",
    "promo": "Promos y anuncios", "datos": "Datos", "quiz": "Quiz y juegos", "frase": "Frases y mensajes",
    "escena": "Escenas animadas", "cine": "Cine (personajes que hablan)",
}

IDEAS: list[dict] = []


def I(id: str, nombre: str, cat: str, fam: str, ejemplos: list[str], *, claves: str = "",
      fmt: str = "vertical", dur: int = 30, pal: str = "papel", mus: str = "alegre", voz: bool = False,
      vis: dict | None = None, tres: str | None = None, **datos) -> None:
    IDEAS.append({
        "id": id, "nombre": nombre, "categoria": cat, "familia": fam, "ejemplos": ejemplos,
        "claves": claves, "formato": fmt, "duracion": dur, "paleta": pal, "musica": mus,
        "voz": voz, "vis": vis or {}, "tres": tres, "datos": datos,
    })


# ── Tutoriales ──────────────────────────────────────────────────────────────
I("tut-paso-a-paso", "Tutorial paso a paso", "tutorial", "tutorial",
  ["tutorial paso a paso de", "enséñame a hacer", "cómo se hace", "guía para aprender"],
  claves="tutorial pasos guía aprender enseñar cómo hacer explicar", fmt="horizontal", dur=45, mus="calma", voz=True,
  vis={"portada": "particulas", "cuerpo": "flujo", "cierre": "confeti"},
  titulo="{Tema} <b>paso a paso</b>", kicker="TUTORIAL",
  pasos=["Prepara lo necesario|Ten a mano todo lo que pide {tema} antes de empezar.",
         "Haz la base|Empieza por lo más simple y asegúrate de que funcione.",
         "Ajusta los detalles|Revisa, corrige y mejora lo que no quedó bien.",
         "Muestra el resultado|Compártelo y pide una opinión sincera."],
  cierre_titulo="¡Ya sabes <b>{tema}</b>!", cierre_texto="Guárdalo y practícalo hoy mismo.")
I("tut-receta", "Receta de cocina", "tutorial", "tutorial",
  ["receta de", "cómo preparar un plato", "video de cocina", "cocinar paso a paso"],
  claves="receta cocina cocinar plato comida ingredientes preparar sabor horno", dur=40, pal="limon", mus="alegre", voz=True,
  vis={"portada": "bokeh", "cuerpo": "papel", "cierre": "confeti"},
  titulo="Cómo preparar <b>{tema}</b>", kicker="RECETA",
  pasos=["Ingredientes|Reúne y mide todo lo que lleva {tema}.",
         "Prepara|Lava, pica y deja todo listo antes de prender la cocina.",
         "Cocina|Respeta los tiempos y prueba la sazón.",
         "Sirve|Emplata bonito y disfruta."],
  cierre_titulo="¡Buen <b>provecho</b>!", cierre_texto="Cuéntanos cómo te quedó.")
I("tut-app", "Tutorial de una app o programa", "tutorial", "tutorial",
  ["tutorial de una aplicación", "cómo usar el programa", "aprende a usar la app", "funciones de un software"],
  claves="app aplicación programa software sistema pantalla botón menú usar configurar", fmt="horizontal", dur=45, pal="tecno", mus="calma", voz=True,
  vis={"portada": "cuadricula", "cuerpo": "flujo", "cierre": "particulas"},
  titulo="Domina <b>{tema}</b>", kicker="TUTORIAL DE APP",
  pasos=["Abre y ubica el menú|Reconoce dónde está cada cosa en {tema}.",
         "Crea tu primer elemento|Usa el botón principal y completa los datos.",
         "Guarda y revisa|Confirma que quedó registrado.",
         "Atajos útiles|Aprende dos atajos y ahorra tiempo."],
  cierre_titulo="Ya puedes usar <b>{tema}</b>", cierre_texto="Practica con un ejemplo real.")
I("tut-excel", "Truco de Excel", "tutorial", "tutorial",
  ["truco de excel", "fórmula de excel", "tabla dinámica", "cómo usar buscarv"],
  claves="excel hoja de cálculo fórmula celda tabla dinámica buscarv sumar filtro gráfico", fmt="horizontal", dur=40, pal="limon", mus="calma", voz=True,
  vis={"portada": "cuadricula", "cuerpo": "grafico", "cierre": "confeti"},
  titulo="Excel: <b>{tema}</b>", kicker="TRUCO DE EXCEL",
  pasos=["Ordena tus datos|Una fila por registro y encabezados claros.",
         "Escribe la fórmula|Empieza con = y elige las celdas.",
         "Arrastra y copia|Usa el controlador de relleno.",
         "Revisa el resultado|Compara con un caso que conoces."],
  cierre_titulo="Excel <b>sin miedo</b>", cierre_texto="Guarda este truco para tu próximo reporte.")
I("tut-codigo", "Tutorial de programación", "tutorial", "tutorial",
  ["tutorial de programación", "aprende python", "cómo programar", "explica este código"],
  claves="programar código python javascript función variable bucle api programación desarrollador", fmt="horizontal", dur=45, pal="tecno", mus="urbano", voz=True,
  vis={"portada": "cuadricula", "cuerpo": "codigo", "cierre": "particulas"},
  titulo="Programa <b>{tema}</b>", kicker="CÓDIGO",
  pasos=["Plantea el problema|Escribe en una frase qué debe hacer {tema}.",
         "Escribe lo mínimo|Una función pequeña que funcione.",
         "Prueba con datos|Usa un ejemplo y mira la salida.",
         "Mejora|Nombres claros y casos borde."],
  cierre_titulo="¡Tu código <b>corre</b>!", cierre_texto="Súbelo a tu repositorio.")
I("tut-manualidad", "Manualidad DIY", "tutorial", "tutorial",
  ["manualidad", "hazlo tú mismo", "diy con materiales reciclados", "cómo hacer una decoración"],
  claves="manualidad diy hazlo tú mismo reciclar cartón papel tijera pegamento decoración", dur=40, pal="pastel", mus="alegre", voz=True,
  vis={"portada": "confeti", "cuerpo": "papel", "cierre": "confeti"},
  titulo="Haz tu propio <b>{tema}</b>", kicker="MANUALIDAD",
  pasos=["Materiales|Papel, tijera, pegamento y ganas.",
         "Corta y arma|Sigue el molde con calma.",
         "Decora|Colores y detalles a tu gusto.",
         "Listo|Muéstralo con orgullo."],
  cierre_titulo="¡Hecho <b>a mano</b>!", cierre_texto="Comparte una foto de tu versión.")
I("tut-rutina", "Rutina de ejercicios", "tutorial", "tutorial",
  ["rutina de ejercicios", "ejercicios en casa", "entrenamiento de 10 minutos", "estiramientos"],
  claves="ejercicio rutina entrenamiento gimnasio cardio estirar músculo salud deporte casa", dur=40, pal="neon", mus="epico", voz=True,
  vis={"portada": "barras", "cuerpo": "muneco", "cierre": "confeti"},
  titulo="Rutina de <b>{tema}</b>", kicker="ENTRENA EN CASA", pose="levantar",
  pasos=["Calienta|Dos minutos de movilidad.", "Bloque 1|Sentadillas: 3 series de 12.",
         "Bloque 2|Flexiones: 3 series de 10.", "Estira|Respira y baja el ritmo."],
  cierre_titulo="¡Rutina <b>completa</b>!", cierre_texto="Repite tres veces por semana.")
I("tut-plantas", "Cuidado de plantas", "tutorial", "tutorial",
  ["cómo cuidar una planta", "regar plantas", "huerto en casa", "cuidado de suculentas"],
  claves="planta jardín huerto regar maceta tierra sol hojas suculenta flores", dur=35, pal="selva", mus="calma", voz=True,
  vis={"portada": "bosque", "cuerpo": "bosque", "cierre": "particulas"},
  titulo="Cuida tu <b>{tema}</b>", kicker="PLANTAS",
  pasos=["Luz|Busca el lugar con la luz que necesita.", "Agua|Riega cuando la tierra esté seca.",
         "Tierra|Usa sustrato suelto y con drenaje.", "Paciencia|Observa sus hojas cada semana."],
  cierre_titulo="Una planta <b>feliz</b>", cierre_texto="Pequeños cuidados, gran diferencia.")
I("tut-primeros-auxilios", "Primeros auxilios", "tutorial", "tutorial",
  ["primeros auxilios", "qué hacer en una emergencia", "cómo actuar ante una quemadura", "rcp básico"],
  claves="primeros auxilios emergencia herida quemadura rcp salud seguridad botiquín", dur=40, pal="sobrio", mus="calma", voz=True,
  vis={"portada": "particulas", "cuerpo": "flujo", "cierre": "particulas"},
  titulo="Qué hacer ante <b>{tema}</b>", kicker="PRIMEROS AUXILIOS",
  pasos=["Mantén la calma|Respira y mira si el lugar es seguro.", "Pide ayuda|Llama a emergencias: 116 o 106.",
         "Actúa con cuidado|Sigue solo lo que sabes hacer.", "Acompaña|Quédate hasta que llegue ayuda."],
  cierre_titulo="Saber ayudar <b>salva</b>", cierre_texto="Toma un curso presencial certificado.")
I("tut-ahorro", "Finanzas personales y ahorro", "tutorial", "tutorial",
  ["cómo ahorrar dinero", "finanzas personales", "presupuesto mensual", "salir de deudas"],
  claves="ahorro dinero finanzas presupuesto deuda gasto sueldo invertir banco", dur=40, pal="oro", mus="calma", voz=True,
  vis={"portada": "particulas", "cuerpo": "grafico", "cierre": "confeti"},
  titulo="Ahorra en <b>{tema}</b>", kicker="FINANZAS",
  pasos=["Anota tus gastos|Un mes completo, sin trampas.", "Separa primero|Ahorra apenas cobras.",
         "Recorta lo pequeño|Los gastos hormiga suman.", "Ten una meta|Ponle nombre y fecha."],
  cierre_titulo="Tu dinero, <b>tu plan</b>", cierre_texto="Empieza con el 10 %.")
I("tut-estudio", "Técnicas de estudio", "tutorial", "tutorial",
  ["cómo estudiar mejor", "técnica pomodoro", "memorizar rápido", "prepararse para un examen"],
  claves="estudiar examen memoria pomodoro concentración apuntes repaso aprender", dur=40, pal="pastel", mus="calma", voz=True,
  vis={"portada": "papel", "cuerpo": "papel", "cierre": "confeti"},
  titulo="Estudia <b>{tema}</b> mejor", kicker="TÉCNICAS DE ESTUDIO",
  pasos=["Bloques de 25 min|Estudia y descansa 5.", "Explícalo en voz alta|Si puedes explicarlo, lo sabes.",
         "Repasa espaciado|Hoy, mañana y en una semana.", "Pon a prueba|Hazte preguntas tipo examen."],
  cierre_titulo="¡A <b>aprobar</b>!", cierre_texto="Constancia gana a la prisa.")
I("tut-foto-celular", "Fotos con el celular", "tutorial", "tutorial",
  ["cómo tomar buenas fotos con el celular", "fotografía con smartphone", "fotos de producto con celular"],
  claves="foto fotografía celular cámara luz encuadre retrato smartphone", dur=35, pal="noche", mus="urbano", voz=True,
  vis={"portada": "bokeh", "cuerpo": "bokeh", "cierre": "particulas"},
  titulo="Fotos de <b>{tema}</b>", kicker="FOTO CON CELULAR",
  pasos=["Limpia el lente|Parece obvio, cambia todo.", "Busca luz suave|Cerca de una ventana.",
         "Regla de tercios|Activa la cuadrícula.", "Toca para enfocar|Y baja un poco la exposición."],
  cierre_titulo="¡Fotos <b>pro</b>!", cierre_texto="Sin comprar nada nuevo.")
I("tut-instalar", "Instalar o configurar algo", "tutorial", "tutorial",
  ["cómo instalar", "configurar el router", "instalar un programa en windows", "configuración inicial"],
  claves="instalar configurar descargar router wifi windows mac instalación ajustes", fmt="horizontal", dur=40, pal="tecno", mus="calma", voz=True,
  vis={"portada": "cuadricula", "cuerpo": "flujo", "cierre": "particulas"},
  titulo="Instala <b>{tema}</b>", kicker="CONFIGURACIÓN",
  pasos=["Descarga oficial|Solo desde la página del fabricante.", "Ejecuta el instalador|Lee cada pantalla.",
         "Configura lo básico|Idioma, cuenta y permisos.", "Prueba|Comprueba que todo funciona."],
  cierre_titulo="<b>Instalado</b> y listo", cierre_texto="Guarda tus claves en un lugar seguro.")
I("tut-ia", "Usar una IA con buenos prompts", "tutorial", "tutorial",
  ["cómo usar chatgpt", "escribir buenos prompts", "tutorial de inteligencia artificial", "usar ia para trabajar"],
  claves="ia inteligencia artificial prompt chatgpt claude deepseek gemini agente modelo", fmt="horizontal", dur=40, pal="tecno", mus="urbano", voz=True,
  vis={"portada": "cuadricula", "cuerpo": "codigo", "cierre": "particulas"},
  titulo="IA para <b>{tema}</b>", kicker="PROMPTS",
  pasos=["Da contexto|Quién eres y para qué lo necesitas.", "Pide un formato|Lista, tabla o párrafo.",
         "Muestra un ejemplo|La IA copia el estilo.", "Revisa y corrige|Tú decides, la IA ayuda."],
  cierre_titulo="Tú diriges <b>la IA</b>", cierre_texto="Practica con un caso real de tu trabajo.")

# ── Educativos ──────────────────────────────────────────────────────────────
I("edu-que-es", "¿Qué es…? (concepto)", "educativo", "tutorial",
  ["qué es", "explica el concepto de", "definición de", "video explicativo sobre"],
  claves="qué es concepto definición explicar significado entender idea", fmt="horizontal", dur=40, pal="papel", mus="calma", voz=True,
  vis={"portada": "particulas", "cuerpo": "papel", "cierre": "confeti"},
  titulo="¿Qué es <b>{tema}</b>?", kicker="EXPLICADO FÁCIL",
  pasos=["En una frase|{Tema} es una idea que puedes entender en un minuto.",
         "Para qué sirve|Resuelve un problema concreto.", "Un ejemplo|Míralo en tu día a día.",
         "Lo que no es|Evita la confusión más común."],
  cierre_titulo="Ahora ya sabes <b>qué es</b>", cierre_texto="Explícaselo a alguien hoy.")
I("edu-como-funciona", "¿Cómo funciona…? (proceso)", "educativo", "tutorial",
  ["cómo funciona", "proceso de", "explica el funcionamiento de", "por dentro"],
  claves="cómo funciona proceso mecanismo funcionamiento etapas sistema por dentro", fmt="horizontal", dur=45, pal="tecno", mus="calma", voz=True,
  vis={"portada": "cuadricula", "cuerpo": "flujo", "cierre": "particulas"},
  titulo="Así funciona <b>{tema}</b>", kicker="POR DENTRO",
  pasos=["Entrada|Todo empieza con algo que llega.", "Proceso|Se transforma paso a paso.",
         "Control|Algo revisa que salga bien.", "Salida|El resultado que tú ves."],
  cierre_titulo="Ya no es <b>magia</b>", cierre_texto="Es un proceso con pasos claros.")
I("edu-linea-tiempo", "Línea de tiempo / historia", "educativo", "tutorial",
  ["historia de", "línea de tiempo", "evolución de", "cronología"],
  claves="historia línea de tiempo cronología evolución años siglo antes después origen", fmt="horizontal", dur=45, pal="oro", mus="epico", voz=True,
  vis={"portada": "particulas", "cuerpo": "mapa", "cierre": "particulas"},
  titulo="La historia de <b>{tema}</b>", kicker="LÍNEA DE TIEMPO",
  pasos=["El origen|Así empezó todo.", "El cambio|Un momento lo transformó.",
         "La expansión|Llegó a más personas.", "Hoy|Dónde estamos ahora."],
  cierre_titulo="Y la historia <b>sigue</b>", cierre_texto="¿Qué capítulo viene después?")
I("edu-comparacion", "Comparación A vs B", "educativo", "top",
  ["comparación entre", "diferencias entre", "qué es mejor", "versus"],
  claves="comparar comparación vs versus diferencia mejor peor ventajas desventajas", fmt="horizontal", dur=35, pal="neon", mus="urbano",
  vis={"portada": "rayos", "cuerpo": "grafico", "cierre": "confeti"},
  titulo="{Tema}: <b>¿cuál elegir?</b>", kicker="COMPARACIÓN",
  items=["Precio|Mira cuánto cuesta de verdad, no solo al inicio.", "Facilidad|¿Cuánto te toma aprenderlo?",
         "Resultado|Qué tan bien resuelve lo que necesitas.", "Futuro|¿Seguirá vigente en un año?"],
  cierre_titulo="Elige con <b>datos</b>", cierre_texto="No con la moda.")
I("edu-mitos", "Mitos y verdades", "educativo", "top",
  ["mitos y verdades", "mitos sobre", "es verdad que", "desmentir"],
  claves="mito verdad falso mentira desmentir creencia realidad", dur=35, pal="pastel", mus="misterio",
  vis={"portada": "rayos", "cuerpo": "particulas", "cierre": "confeti"},
  titulo="Mitos de <b>{tema}</b>", kicker="MITO O VERDAD",
  items=["Mito|«Es solo para expertos». Cualquiera puede empezar.", "Verdad|Requiere práctica constante.",
         "Mito|«Es carísimo». Hay opciones accesibles.", "Verdad|Los resultados llegan con paciencia."],
  cierre_titulo="Ahora sabes la <b>verdad</b>", cierre_texto="Compártelo con quien lo necesite.")
I("edu-ciencia-ninos", "Ciencia para niños", "educativo", "tutorial",
  ["ciencia para niños", "experimento casero", "explicar a un niño", "experimento fácil"],
  claves="niños ciencia experimento casero colegio escuela descubrir primaria", dur=40, pal="pastel", mus="infantil", voz=True,
  vis={"portada": "confeti", "cuerpo": "papel", "cierre": "confeti"},
  titulo="¡Descubre <b>{tema}</b>!", kicker="CIENCIA DIVERTIDA",
  pasos=["Pregúntate|¿Por qué pasa {tema}?", "Prepara|Con ayuda de un adulto.",
         "Observa|Mira con atención qué cambia.", "Explica|¡Cuéntale a tu familia lo que viste!"],
  cierre_titulo="¡Eres un <b>científico</b>!", cierre_texto="Sigue preguntando el porqué de todo.")
I("edu-ciclo", "Ciclos de la naturaleza", "educativo", "tutorial",
  ["ciclo del agua", "ciclo de vida", "ciclo de la mariposa", "fases de la luna"],
  claves="ciclo naturaleza agua vida fases etapas lluvia evaporación luna estaciones", fmt="horizontal", dur=40, pal="mar", mus="calma", voz=True,
  vis={"portada": "mar", "cuerpo": "flujo", "cierre": "lluvia"},
  titulo="El ciclo de <b>{tema}</b>", kicker="NATURALEZA",
  pasos=["Comienza|Así arranca el ciclo.", "Cambia|Se transforma con el tiempo.",
         "Se mueve|Pasa de un lugar a otro.", "Vuelve a empezar|Y el ciclo se repite."],
  cierre_titulo="Todo <b>vuelve</b>", cierre_texto="La naturaleza recicla siempre.")
I("edu-ruta-viaje", "Ruta de viaje / itinerario", "educativo", "tutorial",
  ["itinerario de viaje", "ruta para conocer", "viaje de 3 días", "qué visitar en"],
  claves="viaje ruta itinerario turismo visitar días mochila destino ciudad", dur=40, pal="mar", mus="alegre", voz=True,
  vis={"portada": "mar", "cuerpo": "mapa", "cierre": "confeti"},
  titulo="Ruta por <b>{tema}</b>", kicker="ITINERARIO",
  pasos=["Día 1|Llega, descansa y camina por el centro.", "Día 2|La visita principal, temprano.",
         "Día 3|Comida local y mercado.", "Regreso|Fotos, recuerdos y a casa."],
  cierre_titulo="¡Buen <b>viaje</b>!", cierre_texto="Guarda esta ruta.")
I("edu-resumen-libro", "Resumen de libro", "educativo", "tutorial",
  ["resumen del libro", "ideas principales de un libro", "reseña de libro", "lecciones de un libro"],
  claves="libro resumen reseña lectura autor ideas principales lecciones capítulo", fmt="horizontal", dur=45, pal="papel", mus="calma", voz=True,
  vis={"portada": "papel", "cuerpo": "papel", "cierre": "particulas"},
  titulo="<b>{Tema}</b> en 4 ideas", kicker="RESUMEN DE LIBRO",
  pasos=["La idea central|Lo que el libro quiere que recuerdes.", "El problema|Qué situación plantea.",
         "La propuesta|Cómo sugiere resolverlo.", "Para ti|Qué puedes aplicar mañana."],
  cierre_titulo="Léelo <b>completo</b>", cierre_texto="Este resumen es solo la puerta.")
I("edu-glosario", "Glosario de términos", "educativo", "top",
  ["glosario de", "términos básicos de", "palabras que debes saber", "vocabulario de"],
  claves="glosario términos palabras vocabulario conceptos básicos significado", fmt="horizontal", dur=40, pal="sobrio", mus="calma",
  vis={"portada": "papel", "cuerpo": "papel", "cierre": "confeti"},
  titulo="Palabras de <b>{tema}</b>", kicker="GLOSARIO",
  items=["Término 1|Defínelo en una línea.", "Término 2|Con un ejemplo corto.",
         "Término 3|El que más se confunde.", "Término 4|El que usarás mañana."],
  cierre_titulo="Ya hablas <b>el idioma</b>", cierre_texto="Guárdalo como chuleta.")

# ── Listas y tops ───────────────────────────────────────────────────────────
I("top-10", "Top 10", "top", "top",
  ["top 10 de", "los 10 mejores", "ranking de 10", "las diez cosas más"],
  claves="top ranking mejores lista diez 10 puesto número uno", dur=45, pal="neon", mus="epico",
  vis={"portada": "rayos", "cuerpo": "particulas", "cierre": "confeti"}, n=10,
  titulo="Top {n}: <b>{tema}</b>", kicker="RANKING",
  items=["Opción sorpresa|La que nadie esperaba.", "Clásico|Nunca falla.", "Para empezar|Fácil y efectiva.",
         "La económica|Gran resultado, poco gasto.", "La rápida|Lista en minutos.", "La creativa|Para destacar.",
         "La práctica|Para el día a día.", "La favorita|La que más piden.", "La top|Casi la mejor.", "Número uno|La que no puede faltar."],
  cierre_titulo="¿Cuál es <b>tu número 1</b>?", cierre_texto="Escríbelo en los comentarios.")
I("top-consejos", "Consejos rápidos", "top", "top",
  ["5 consejos para", "tips para", "recomendaciones para", "consejos rápidos de"],
  claves="consejos tips recomendaciones trucos rápidos ideas sugerencias", dur=35, pal="pastel", mus="alegre",
  vis={"portada": "confeti", "cuerpo": "bokeh", "cierre": "confeti"}, n=5,
  titulo="{n} consejos de <b>{tema}</b>", kicker="TIPS",
  items=["Empieza pequeño|Un paso diario vale más que un plan perfecto.", "Mide tu avance|Lo que se anota, mejora.",
         "Aprende de otros|Copia lo que funciona.", "Descansa|El cansancio engaña.", "Celebra|Cada logro cuenta."],
  cierre_titulo="Aplica <b>uno hoy</b>", cierre_texto="Solo uno. Mañana otro.")
I("top-errores", "Errores comunes", "top", "top",
  ["errores comunes al", "lo que no debes hacer", "errores que cometen", "fallos típicos"],
  claves="errores comunes fallos evitar no hagas mal problema equivocación", dur=35, pal="sobrio", mus="misterio",
  vis={"portada": "rayos", "cuerpo": "particulas", "cierre": "confeti"}, n=5,
  titulo="{n} errores en <b>{tema}</b>", kicker="EVÍTALOS",
  items=["Ir con prisa|Saltarse pasos sale caro.", "No preguntar|Una duda a tiempo ahorra horas.",
         "Copiar sin entender|Funciona hasta que falla.", "No probar|Siempre prueba antes de entregar.", "Rendirse pronto|El avance llega después."],
  cierre_titulo="Ahora ya los <b>conoces</b>", cierre_texto="Comparte con quien los comete.")
I("top-curiosidades", "Curiosidades", "top", "top",
  ["datos curiosos de", "curiosidades sobre", "cosas que no sabías de", "sabías que"],
  claves="curiosidades datos curiosos sabías que sorprendente increíble raro", dur=35, pal="noche", mus="misterio",
  vis={"portada": "estrellas", "cuerpo": "estrellas", "cierre": "particulas"}, n=5,
  titulo="Curiosidades de <b>{tema}</b>", kicker="¿SABÍAS QUE…?",
  items=["Dato 1|Escribe aquí el primer dato que verificaste.", "Dato 2|Uno que sorprenda.",
         "Dato 3|Uno con número.", "Dato 4|Uno que se pueda comprobar.", "Dato 5|El más raro."],
  cierre_titulo="¿Cuál <b>no sabías</b>?", cierre_texto="Comprueba siempre la fuente.")
I("top-lugares", "Lugares para visitar", "top", "top",
  ["lugares para visitar en", "destinos turísticos", "sitios que conocer", "mejores playas"],
  claves="lugares visitar destinos turismo playas montañas pueblos viajar", dur=40, pal="mar", mus="alegre",
  vis={"portada": "mar", "cuerpo": "mapa", "cierre": "confeti"}, n=5,
  titulo="{n} lugares en <b>{tema}</b>", kicker="DESTINOS",
  items=["La plaza|Para empezar el recorrido.", "El mirador|La mejor vista.", "El mercado|Sabores locales.",
         "La playa o el río|Para descansar.", "El rincón secreto|El que solo saben los de ahí."],
  cierre_titulo="¿Cuál <b>visitas primero</b>?", cierre_texto="Guarda la lista para tu viaje.")
I("top-herramientas", "Herramientas y apps", "top", "top",
  ["mejores herramientas para", "apps para", "programas gratis para", "herramientas de ia"],
  claves="herramientas apps aplicaciones programas gratis software extensiones", fmt="horizontal", dur=40, pal="tecno", mus="urbano",
  vis={"portada": "cuadricula", "cuerpo": "cuadricula", "cierre": "particulas"}, n=5,
  titulo="{n} herramientas de <b>{tema}</b>", kicker="CAJA DE HERRAMIENTAS",
  items=["Para empezar|Gratis y simple.", "Para organizar|Todo en un lugar.", "Para crear|Rápido y bonito.",
         "Para automatizar|Que trabaje por ti.", "Para compartir|Llega a más gente."],
  cierre_titulo="Prueba <b>una hoy</b>", cierre_texto="La mejor es la que usas.")
I("top-habitos", "Hábitos", "top", "top",
  ["hábitos para", "rutina de mañana", "hábitos de personas exitosas", "hábitos saludables"],
  claves="hábitos rutina mañana disciplina saludable productividad bienestar", dur=35, pal="limon", mus="calma",
  vis={"portada": "ondas", "cuerpo": "ondas", "cierre": "confeti"}, n=5,
  titulo="{n} hábitos de <b>{tema}</b>", kicker="HÁBITOS",
  items=["Madruga un poco|15 minutos para ti.", "Muévete|Aunque sea una caminata.", "Lee|Diez páginas al día.",
         "Planifica|Tres tareas clave.", "Desconecta|Sin pantalla antes de dormir."],
  cierre_titulo="Un hábito <b>a la vez</b>", cierre_texto="21 días y se vuelve tuyo.")
I("top-ranking", "Ranking de productos", "top", "top",
  ["ranking de productos", "los mejores celulares", "comparativa de marcas", "qué comprar"],
  claves="ranking productos comprar mejores marcas celular laptop calidad precio podio", dur=40, pal="oro", mus="epico",
  vis={"portada": "rayos", "cuerpo": "particulas", "cierre": "confeti"}, tres="podio", n=3,
  titulo="Los mejores <b>{tema}</b>", kicker="RANKING",
  items=["Bronce|Buena calidad por su precio.", "Plata|Casi perfecto.", "Oro|El que recomendamos."],
  cierre_titulo="¿Coincides <b>con el podio</b>?", cierre_texto="Cuéntanos tu favorito.")
I("top-razones", "Razones para…", "top", "top",
  ["razones para", "por qué deberías", "motivos para empezar", "beneficios de"],
  claves="razones motivos por qué beneficios ventajas deberías", dur=35, pal="dulce", mus="alegre",
  vis={"portada": "bokeh", "cuerpo": "bokeh", "cierre": "corazones"}, n=5,
  titulo="{n} razones para <b>{tema}</b>", kicker="¿POR QUÉ?",
  items=["Te hace bien|Lo notarás pronto.", "Aprendes|Cada día algo nuevo.", "Conoces gente|Que comparte tu interés.",
         "Ahorras|Tiempo, dinero o ambos.", "Disfrutas|Que también importa."],
  cierre_titulo="¿Qué <b>esperas</b>?", cierre_texto="Empieza hoy.")
I("top-animales", "Datos de animales", "top", "top",
  ["datos de animales", "animales increíbles", "curiosidades del mundo animal", "animales de la amazonía"],
  claves="animales fauna perro gato aves peces selva mar amazonía naturaleza especies", dur=35, pal="selva", mus="alegre",
  vis={"portada": "bosque", "cuerpo": "bosque", "cierre": "confeti"}, n=5,
  titulo="Animales: <b>{tema}</b>", kicker="MUNDO ANIMAL",
  items=["El pulpo|Tiene tres corazones.", "El colibrí|Puede volar hacia atrás.", "El delfín|Duerme con medio cerebro.",
         "La jirafa|Su lengua es oscura y muy larga.", "El oso perezoso|Baja del árbol más o menos una vez por semana."],
  cierre_titulo="¿Cuál te <b>sorprendió</b>?", cierre_texto="La naturaleza es increíble.")

# ── Mímicas ─────────────────────────────────────────────────────────────────
_ACCIONES = [("Cocinar", "cocinar"), ("Nadar", "nadar"), ("Pescar", "pescar"), ("Manejar", "manejar"),
             ("Bailar", "bailar"), ("Dormir", "dormir"), ("Comer", "comer"), ("Correr", "correr"), ("Saludar", "saludar")]
I("mim-clasica", "Mímica clásica (charadas)", "mimica", "mimica",
  ["juego de mímica", "charadas", "adivina con mímica", "actuar sin hablar"],
  claves="mímica mimica charadas adivina gestos actuar sin hablar juego adivinar", dur=50, pal="teatro", mus="suspenso",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=8, categoria="Acciones",
  banco=_ACCIONES, titulo="Mímica: <b>{tema}</b>")
I("mim-animales", "Mímica de animales", "mimica", "mimica",
  ["mímica de animales", "imita animales", "adivina el animal"],
  claves="mímica animales imitar animal perro gato pájaro pez adivina", dur=45, pal="selva", mus="infantil",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=8, categoria="Animales",
  banco=[("Pájaro", "volar"), ("Pez", "nadar"), ("Mono", "bailar"), ("Gato", "dormir"), ("Perro", "correr"), ("Oso", "levantar")],
  titulo="¿Qué <b>animal</b> es?")
I("mim-profesiones", "Mímica de profesiones", "mimica", "mimica",
  ["mímica de profesiones", "adivina el oficio", "imita un trabajo"],
  claves="mímica profesiones oficio trabajo chef chofer pescador doctor bombero adivina", dur=45, pal="teatro", mus="suspenso",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=8, categoria="Profesiones",
  banco=[("Chef", "cocinar"), ("Taxista", "manejar"), ("Pescador", "pescar"), ("Bailarín", "bailar"), ("Pesista", "levantar"), ("Salvavidas", "nadar")],
  titulo="¿Qué <b>oficio</b> es?")
I("mim-deportes", "Mímica de deportes", "mimica", "mimica",
  ["mímica de deportes", "adivina el deporte", "imita un deporte"],
  claves="mímica deportes deporte fútbol natación atletismo pesas adivina", dur=45, pal="neon", mus="epico",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=8, categoria="Deportes",
  banco=[("Natación", "nadar"), ("Atletismo", "correr"), ("Pesas", "levantar"), ("Baile deportivo", "bailar"), ("Pesca deportiva", "pescar")],
  titulo="¿Qué <b>deporte</b> es?")
I("mim-peliculas", "Adivina la película con mímica", "mimica", "mimica",
  ["adivina la película", "mímica de películas", "charadas de series"],
  claves="mímica película películas serie cine adivina título charadas", dur=50, pal="teatro", mus="suspenso",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=10, categoria="Películas",
  banco=[("Película de detectives", "pensar"), ("Película de superhéroes", "volar"), ("Película de amor", "saludar"),
         ("Película de piratas", "pescar"), ("Película de carreras", "manejar")],
  titulo="Adivina <b>la película</b>")
I("mim-ninos", "Mímica para niños", "mimica", "mimica",
  ["mímica para niños", "juego para niños", "mímica infantil"],
  claves="mímica niños infantil juego colegio fiesta adivina", dur=45, pal="pastel", mus="infantil",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=8, categoria="Para niños",
  banco=[("Lavarse los dientes", "comer"), ("Dormir", "dormir"), ("Saludar", "saludar"), ("Nadar", "nadar"), ("Volar como avión", "volar")],
  titulo="¡Juguemos a la <b>mímica</b>!")
I("mim-familia", "Reto de mímica en familia", "mimica", "mimica",
  ["reto de mímica en familia", "juego para reuniones", "mímica para la fiesta"],
  claves="mímica familia reto reunión fiesta equipos juego navidad", fmt="horizontal", dur=55, pal="teatro", mus="suspenso",
  vis={"portada": "telon", "cuerpo": "muneco", "cierre": "confeti"}, segundos=10, categoria="En familia",
  banco=_ACCIONES[:6], titulo="Reto en <b>familia</b>")
I("mim-emociones", "Mímica de emociones", "mimica", "mimica",
  ["mímica de emociones", "adivina la emoción", "expresiones faciales"],
  claves="mímica emociones sentimientos cara expresión feliz triste enojo miedo sorpresa", dur=40, pal="pastel", mus="infantil",
  vis={"portada": "telon", "cuerpo": "carita", "cierre": "confeti"}, segundos=6, categoria="Emociones",
  banco=[("Alegría", "feliz"), ("Tristeza", "triste"), ("Sorpresa", "sorpresa"), ("Enojo", "enojo"), ("Miedo", "miedo")],
  titulo="¿Qué <b>emoción</b> es?")

# ── Canciones ───────────────────────────────────────────────────────────────
_EST1 = ["Hoy despierto pensando en {tema}", "la mañana se pinta de color", "cada paso me acerca un poco más", "y me late más fuerte el corazón"]
_EST2 = ["Si la vida me pone a prueba", "yo me vuelvo a levantar", "con {tema} en la cabeza", "nada me puede parar"]
_CORO = ["{Tema}, {tema}, te canto a ti", "{Tema}, {tema}, todo empieza aquí"]
I("can-letra", "Video con letra (lyric video)", "cancion", "cancion",
  ["video con letra", "lyric video", "canción con la letra en pantalla", "haz una canción sobre"],
  claves="canción letra lyric música cantar tema musical estrofa coro", dur=60, pal="neon", mus="pop",
  vis={"portada": "barras", "cuerpo": "barras", "cierre": "particulas"},
  estrofas=[_EST1, _EST2], coro=_CORO, titulo="{Tema}")
I("can-karaoke", "Karaoke", "cancion", "cancion",
  ["karaoke", "pista para cantar", "canción para karaoke"],
  claves="karaoke pista cantar letra micrófono coro", fmt="horizontal", dur=60, pal="noche", mus="pop",
  vis={"portada": "barras", "cuerpo": "barras", "cierre": "confeti"},
  estrofas=[_EST1, _EST2], coro=_CORO, titulo="{Tema} · karaoke", guia=True)
I("can-infantil", "Canción infantil", "cancion", "cancion",
  ["canción infantil", "canción para niños", "canción para el jardín"],
  claves="canción infantil niños jardín inicial cantar aprender divertida", dur=50, pal="pastel", mus="infantil",
  vis={"portada": "notas", "cuerpo": "notas", "cierre": "confeti"},
  estrofas=[["Salta, salta sin parar", "con {tema} vamos a jugar", "una vuelta, dos y tres", "aplaudimos otra vez"]],
  coro=["¡{Tema}, {tema}, qué feliz estoy!", "¡{Tema}, {tema}, a cantar me voy!"], titulo="{Tema}", guia=True)
I("can-jingle", "Jingle publicitario", "cancion", "cancion",
  ["jingle", "canción publicitaria", "jingle para mi negocio", "musiquita para anuncio"],
  claves="jingle publicidad anuncio marca negocio pegajoso radio comercial", dur=25, pal="limon", mus="pop",
  vis={"portada": "rayos", "cuerpo": "barras", "cierre": "confeti"},
  estrofas=[["Si buscas calidad y buen precio", "{tema} es lo que necesitas"]],
  coro=["{Tema}, {tema}, ¡ven ya!", "{Tema}, {tema}, ¡te va a encantar!"], titulo="{Tema}")
I("can-rap", "Rap / freestyle", "cancion", "cancion",
  ["rap sobre", "freestyle", "canción de rap", "batalla de rap"],
  claves="rap freestyle hip hop rima beat batalla flow urbano", dur=45, pal="neon", mus="urbano",
  vis={"portada": "cuadricula", "cuerpo": "barras", "cierre": "particulas"},
  estrofas=[["Llego con {tema} y no paro", "cada rima que suelto la preparo", "no me importa si el camino es largo", "lo que empiezo yo lo termino claro"],
            ["Desde abajo con la frente en alto", "cada verso que escribo es un salto", "si me caigo me levanto rápido", "y con {tema} me vuelvo más sabio"]],
  coro=["{Tema} en la mente, {tema} en el beat", "{Tema} de frente, así es como es"], titulo="{Tema}")
I("can-cumple", "Canción de cumpleaños", "cancion", "cancion",
  ["canción de cumpleaños para", "feliz cumpleaños cantado", "saludo musical de cumpleaños"],
  claves="cumpleaños feliz cumple fiesta torta velas saludo celebrar", dur=35, pal="dulce", mus="infantil",
  vis={"portada": "confeti", "cuerpo": "confeti", "cierre": "corazones"},
  estrofas=[["Hoy es un día muy especial", "{tema} lo vamos a celebrar", "que se prendan todas las velas", "y que se cumplan tus estrellas"]],
  coro=["¡Feliz, feliz cumpleaños, {tema}!", "¡Que la pases de lo más bien!"], titulo="¡Feliz cumpleaños, {Tema}!")
I("can-coro", "Canto coral / himno", "cancion", "cancion",
  ["canto para el coro", "himno", "canción para la iglesia", "alabanza"],
  claves="coro himno canto alabanza iglesia coral voces solemne", fmt="horizontal", dur=60, pal="oro", mus="coral",
  vis={"portada": "particulas", "cuerpo": "estrellas", "cierre": "particulas"},
  estrofas=[["Alzamos juntos nuestra voz", "con gratitud y con amor", "{tema} nos une hoy aquí", "y caminamos sin temor"]],
  coro=["Cantemos todos a una voz", "{tema} es nuestra canción"], titulo="{Tema}", guia=True)
I("can-romantica", "Canción romántica", "cancion", "cancion",
  ["canción romántica", "canción de amor", "dedicatoria para mi pareja", "serenata"],
  claves="romántica amor pareja dedicatoria serenata corazón aniversario enamorados", dur=50, pal="dulce", mus="romantico",
  vis={"portada": "corazones", "cuerpo": "bokeh", "cierre": "corazones"},
  estrofas=[["Desde el día en que te vi", "supe que eras para mí", "{tema} es la razón", "de que hoy cante el corazón"]],
  coro=["Te quiero más que ayer", "{tema}, mi amanecer"], titulo="{Tema}")
I("can-educativa", "Canción educativa", "cancion", "cancion",
  ["canción para aprender", "canción de las tablas", "canción del abecedario", "canción educativa"],
  claves="canción educativa aprender tablas multiplicar abecedario vocales números colegio", dur=50, pal="limon", mus="infantil",
  vis={"portada": "notas", "cuerpo": "papel", "cierre": "confeti"},
  estrofas=[["Vamos todos a aprender", "{tema} hoy vamos a ver", "repitiendo sin parar", "nunca lo vas a olvidar"]],
  coro=["¡Uno, dos y tres, otra vez!", "¡{Tema} ya lo sé!"], titulo="Aprende {tema} cantando", guia=True)
I("can-cuna", "Canción de cuna", "cancion", "cancion",
  ["canción de cuna", "canción para dormir al bebé", "nana"],
  claves="cuna nana bebé dormir arrullo calma noche suave", dur=60, pal="noche", mus="cuna",
  vis={"portada": "estrellas", "cuerpo": "estrellas", "cierre": "estrellas"},
  estrofas=[["Duerme, duerme, mi lucero", "que la luna ya salió", "{tema} cuida tu sueño", "hasta que despierte el sol"]],
  coro=["Arrorró, mi niño, arrorró", "duérmete que aquí estoy yo"], titulo="Nana para {tema}")

# ── Novelas ─────────────────────────────────────────────────────────────────
I("nov-telenovela", "Telenovela dramática", "novela", "novela",
  ["telenovela", "drama familiar", "novela dramática", "escena de telenovela"],
  claves="telenovela novela drama familia secreto traición herencia lágrimas", dur=50, pal="teatro", mus="drama", voz=True,
  vis={"portada": "telon", "cuerpo": "bokeh", "cierre": "telon"}, lugar="la hacienda",
  narracion="En {lugar}, nadie imaginaba que {tema} cambiaría todo.",
  dialogos=[("A", "¿Cómo pudiste ocultarme algo así?"), ("B", "Lo hice para protegerte."), ("A", "¿Protegerme? ¡Me mentiste!"),
            ("B", "Hay cosas de {tema} que todavía no sabes."), ("A", "Entonces dímelo ahora.")],
  giro="La verdad sobre {tema} estaba en una carta nunca enviada.", cierre_titulo="Continuará…")
I("nov-capitulos", "Novela por capítulos", "novela", "novela",
  ["novela por capítulos", "capítulo 1 de mi historia", "serie de capítulos", "historia por entregas"],
  claves="novela capítulo historia serie entregas personaje trama", fmt="horizontal", dur=55, pal="papel", mus="drama", voz=True,
  vis={"portada": "papel", "cuerpo": "papel", "cierre": "particulas"}, lugar="el pueblo",
  narracion="Capítulo uno. Todo empezó en {lugar}, el día de {tema}.",
  dialogos=[("A", "¿Escuchaste lo que pasó anoche?"), ("B", "Todo el mundo habla de eso."), ("A", "Dicen que tiene que ver con {tema}."),
            ("B", "Entonces tenemos que averiguarlo.")],
  giro="Al abrir la puerta, encontraron algo que nadie esperaba.", cierre_titulo="Fin del capítulo 1")
I("nov-romance", "Romance", "novela", "novela",
  ["historia de amor", "novela romántica", "romance entre dos personas"],
  claves="romance amor pareja enamorados cita beso historia romántica", dur=45, pal="dulce", mus="romantico", voz=True,
  vis={"portada": "corazones", "cuerpo": "bokeh", "cierre": "corazones"}, lugar="la cafetería",
  narracion="Se conocieron en {lugar}, hablando de {tema}.",
  dialogos=[("A", "¿Vienes siempre por aquí?"), ("B", "Solo cuando llueve… y hoy llovió."), ("A", "Entonces le debo un favor a la lluvia."),
            ("B", "¿Mañana a la misma hora?")],
  giro="Ese «mañana» duró toda una vida.", cierre_titulo="Continuará…")
I("nov-misterio", "Misterio / detective", "novela", "novela",
  ["historia de misterio", "detective", "caso por resolver", "novela policial"],
  claves="misterio detective caso pista crimen sospechoso investigación policial", fmt="horizontal", dur=50, pal="noche", mus="misterio", voz=True,
  vis={"portada": "lluvia", "cuerpo": "lluvia", "cierre": "estrellas"}, lugar="la vieja estación",
  narracion="Llovía sobre {lugar} cuando llegó el caso de {tema}.",
  dialogos=[("A", "La puerta estaba cerrada por dentro."), ("B", "Entonces alguien tenía la otra llave."), ("A", "O nunca salió de aquí."),
            ("B", "Revisemos otra vez la escena.")],
  giro="La pista estuvo frente a ellos desde el principio.", cierre_titulo="Caso abierto…")
I("nov-scifi", "Ciencia ficción", "novela", "novela",
  ["historia de ciencia ficción", "futuro", "viaje en el tiempo", "historia en el espacio"],
  claves="ciencia ficción futuro espacio robot nave viaje en el tiempo planeta galaxia", fmt="horizontal", dur=50, pal="tecno", mus="epico", voz=True,
  vis={"portada": "estrellas", "cuerpo": "cuadricula", "cierre": "estrellas"}, tres="planeta", lugar="la estación orbital",
  narracion="Año 2140. En {lugar}, la señal de {tema} volvió a sonar.",
  dialogos=[("A", "Capitana, la señal viene de nosotros mismos."), ("B", "Eso es imposible."), ("A", "Viene del futuro."),
            ("B", "Entonces ya sabemos cómo termina esto.")],
  giro="Y el mensaje decía una sola palabra: «Regresen».", cierre_titulo="Continuará…")
I("nov-comedia", "Comedia / sitcom", "novela", "novela",
  ["comedia", "sketch de humor", "historia graciosa", "sitcom"],
  claves="comedia humor gracioso sketch sitcom chiste risa divertido", dur=40, pal="limon", mus="alegre", voz=True,
  vis={"portada": "confeti", "cuerpo": "bokeh", "cierre": "confeti"}, lugar="la oficina",
  narracion="Un lunes cualquiera en {lugar}, alguien tuvo la idea de {tema}.",
  dialogos=[("A", "Tengo un plan perfecto."), ("B", "La última vez dijiste lo mismo."), ("A", "Pero esta vez tengo un dibujo."),
            ("B", "Eso es una servilleta."), ("A", "Una servilleta con un plan.")],
  giro="Spoiler: el plan no funcionó.", cierre_titulo="¡Fin!")
I("nov-superacion", "Historia de superación", "novela", "novela",
  ["historia de superación", "historia inspiradora", "de cero a lograrlo", "historia motivadora"],
  claves="superación inspiradora lucha sueño lograr motivación esfuerzo éxito", fmt="horizontal", dur=50, pal="oro", mus="epico", voz=True,
  vis={"portada": "particulas", "cuerpo": "ondas", "cierre": "confeti"}, lugar="un barrio de Lima",
  narracion="Nadie apostaba por {A}. Pero en {lugar} soñaba con {tema}.",
  dialogos=[("B", "Eso no es para gente como nosotros."), ("A", "Entonces seré la primera."), ("B", "¿Y si fallas?"),
            ("A", "Me levanto y lo intento otra vez.")],
  giro="Años después, {A} volvió a {lugar} para enseñar a otros.", cierre_titulo="Tu historia también empieza hoy")
I("nov-juvenil", "Novela juvenil (colegio)", "novela", "novela",
  ["historia de colegio", "novela juvenil", "historia de adolescentes", "drama escolar"],
  claves="juvenil colegio adolescentes amigos clase escuela recreo examen", dur=45, pal="pastel", mus="pop", voz=True,
  vis={"portada": "papel", "cuerpo": "papel", "cierre": "confeti"}, lugar="el colegio",
  narracion="Último año en {lugar}. Y todos hablaban de {tema}.",
  dialogos=[("A", "¿Te inscribiste?"), ("B", "No sé si soy lo bastante buena."), ("A", "Yo creo que sí."),
            ("B", "Si tú vas, voy.")],
  giro="Ese fue el inicio del mejor año de sus vidas.", cierre_titulo="Continuará…")
I("nov-chat", "Historia contada por chat", "novela", "novela",
  ["historia por chat", "conversación de whatsapp", "historia en mensajes", "chat story"],
  claves="chat mensajes whatsapp conversación texto historia en mensajes celular", dur=40, pal="tecno", mus="urbano", voz=False,
  vis={"portada": "cuadricula", "cuerpo": "cuadricula", "cierre": "particulas"}, lugar="el grupo de la familia",
  narracion="Chat · {lugar}", estilo_chat=True,
  dialogos=[("A", "¿Estás despierto?"), ("B", "Sí, ¿qué pasó?"), ("A", "Tienes que ver esto de {tema}."), ("B", "¿Qué cosa?"),
            ("A", "Mejor te llamo.")],
  giro="Escribiendo…", cierre_titulo="Continuará…")

# ── Cuentos ─────────────────────────────────────────────────────────────────
I("cue-infantil", "Cuento infantil", "cuento", "cuento",
  ["cuento infantil", "cuento para niños", "historia para niños"],
  claves="cuento infantil niños había una vez personaje aventura", dur=50, pal="pastel", mus="infantil", voz=True,
  partes=[("Había una vez, en {lugar}, alguien que soñaba con {tema}.", "bosque"),
          ("Un día decidió salir a buscarlo, aunque nadie lo creía posible.", "bosque"),
          ("En el camino encontró amigos que lo ayudaron.", "particulas"),
          ("Y al final descubrió que {tema} estaba más cerca de lo que pensaba.", "estrellas")],
  lugar="un bosque de colores", moraleja="Los sueños se cumplen con amigos.")
I("cue-dormir", "Cuento para dormir", "cuento", "cuento",
  ["cuento para dormir", "historia para antes de dormir", "cuento relajante"],
  claves="dormir noche cuento relajante sueño calma luna estrellas", fmt="horizontal", dur=60, pal="noche", mus="cuna", voz=True,
  partes=[("Cuando la luna salió sobre {lugar}, todo se quedó en silencio.", "estrellas"),
          ("Las estrellas contaban historias de {tema}.", "estrellas"),
          ("El viento cantaba bajito, y los ojos se volvían pesados.", "ondas"),
          ("Y así, poco a poco, todos se quedaron dormidos.", "estrellas")],
  lugar="el valle", moraleja="Buenas noches.")
I("cue-leyenda", "Leyenda peruana", "cuento", "cuento",
  ["leyenda peruana", "leyenda andina", "leyenda de la amazonía", "cuenta una leyenda"],
  claves="leyenda peruana andina amazonía mito tradición antiguos sierra lago", fmt="horizontal", dur=55, pal="oro", mus="andino", voz=True,
  partes=[("Cuentan los abuelos de {lugar} que hace mucho tiempo existió {tema}.", "bosque"),
          ("Nadie sabía de dónde venía, pero todos lo respetaban.", "estrellas"),
          ("Una noche, algo extraordinario sucedió.", "estrellas"),
          ("Desde entonces, la gente de {lugar} recuerda {tema} con respeto.", "mar")],
  lugar="los Andes", moraleja="Las leyendas guardan la memoria de un pueblo.")
I("cue-fabula", "Fábula con moraleja", "cuento", "cuento",
  ["fábula", "cuento con moraleja", "historia con enseñanza"],
  claves="fábula moraleja enseñanza animales lección valores", dur=45, pal="selva", mus="calma", voz=True,
  partes=[("En {lugar} vivía un animal muy orgulloso de {tema}.", "bosque"),
          ("Se burlaba de los demás, que trabajaban en silencio.", "bosque"),
          ("Pero llegó el invierno, y su orgullo no le dio abrigo.", "lluvia"),
          ("Entonces aprendió a compartir y a pedir ayuda.", "particulas")],
  lugar="el bosque", moraleja="El orgullo no abriga; la humildad, sí.")
I("cue-mito", "Cuento de origen", "cuento", "cuento",
  ["por qué el picaflor tiene colores", "cómo nació", "cuento de origen", "origen de las cosas"],
  claves="origen cómo nació por qué tiene naturaleza animales cuento explicación", fmt="horizontal", dur=50, pal="noche", mus="epico", voz=True,
  partes=[("Al principio no existía {tema}. Solo silencio y oscuridad.", "estrellas"),
          ("Entonces una chispa iluminó {lugar}.", "particulas"),
          ("De esa luz nació todo lo que conocemos.", "ondas"),
          ("Y por eso, cada amanecer, recordamos aquel primer día.", "mar")],
  lugar="el cielo", moraleja="Todo empieza con una chispa.")

I("cue-biblia", "Historia bíblica para niños", "cuento", "cuento",
  ["historia bíblica para niños", "cuento de la biblia", "historia de la biblia para niños", "relato bíblico para la escuela sabática"],
  claves="biblia bíblica bíblico historia sagrada dios jesús noé arca david goliat moisés jonás daniel josé ester rut niños escuela sabática iglesia",
  dur=60, pal="pastel", mus="coral", voz=True, archivo="cuento-biblia",
  partes=[("Hace mucho tiempo, la Biblia cuenta la historia de {tema}.", "estrellas"),
          ("Dios estaba con ellos, aunque el camino parecía difícil.", "bosque"),
          ("Confiaron en Él y obedecieron con valor.", "particulas"),
          ("Y Dios cumplió su promesa, como siempre lo hace.", "estrellas")],
  lugar="la tierra prometida", moraleja="Dios cuida de quienes confían en Él.")

# ── Renders 3D ──────────────────────────────────────────────────────────────
I("ren-producto", "Producto girando en 3D", "render", "render",
  ["render 3d de mi producto", "producto girando", "presentación 3d de producto", "mockup 3d"],
  claves="render 3d producto girando mockup caja empaque presentación tridimensional", dur=20, pal="sobrio", mus="pop", tres="producto",
  vis={"cuerpo": "bokeh"}, rasgos=["Diseño|Hecho para destacar.", "Calidad|Materiales que duran.", "Precio|Al alcance de todos."])
I("ren-botella", "Botella o bebida 3D", "render", "render",
  ["render de botella", "bebida en 3d", "botella girando", "render de perfume"],
  claves="botella bebida perfume jugo cerveza agua envase render 3d girando", dur=20, pal="mar", mus="pop", tres="botella",
  vis={"cuerpo": "particulas"}, rasgos=["Refrescante|Cada sorbo cuenta.", "Natural|Sin nada que sobre.", "Nueva|Pruébala hoy."])
I("ren-casa", "Maqueta de casa", "render", "render",
  ["render de casa", "maqueta 3d", "proyecto inmobiliario", "casa en venta en 3d"],
  claves="casa maqueta inmobiliaria departamento proyecto arquitectura vivienda venta terreno render 3d", fmt="horizontal", dur=25, pal="pastel", mus="calma", tres="casa",
  vis={"cuerpo": "particulas"}, rasgos=["Espacios amplios|Luz natural todo el día.", "Áreas verdes|Para tu familia.", "Ubicación|Cerca de todo."])
I("ren-planeta", "Planeta / espacio", "render", "render",
  ["render del espacio", "planeta 3d", "sistema solar", "galaxia animada"],
  claves="planeta espacio galaxia sistema solar estrellas luna órbita astronomía universo 3d", fmt="horizontal", dur=25, pal="noche", mus="epico", tres="planeta",
  vis={"cuerpo": "estrellas"}, rasgos=["Órbitas|Todo gira en equilibrio.", "Escala|Más grande de lo que imaginas.", "Misterio|Aún queda mucho por descubrir."])
I("ren-logo", "Logo 3D abstracto", "render", "render",
  ["logo en 3d", "intro de marca 3d", "animación 3d abstracta", "intro para canal"],
  claves="logo 3d marca intro canal abstracto metálico animación identidad", dur=15, pal="oro", mus="epico", tres="nudo",
  vis={"cuerpo": "particulas"}, rasgos=["{Tema}|Presenta."])
I("ren-podio", "Podio de ganadores", "render", "render",
  ["podio de ganadores", "premiación", "ganadores del concurso", "primer segundo y tercer puesto"],
  claves="podio ganadores premiación concurso primer puesto campeón medalla trofeo", dur=25, pal="oro", mus="epico", tres="podio",
  vis={"cuerpo": "confeti"}, rasgos=["Tercer puesto|¡Felicidades!", "Segundo puesto|¡Gran trabajo!", "Primer puesto|¡Campeón!"])
I("ren-ciudad", "Ciudad 3D", "render", "render",
  ["ciudad en 3d", "vuelo sobre una ciudad", "smart city", "maqueta de ciudad"],
  claves="ciudad urbano edificios smart city vuelo maqueta urbanismo 3d", fmt="horizontal", dur=25, pal="tecno", mus="urbano", tres="ciudad3d",
  vis={"cuerpo": "cuadricula"}, rasgos=["Conectada|Todo a minutos.", "Viva|Gente, comercio, cultura.", "Futuro|Así se construye."])
I("ren-cristales", "Fondo abstracto de cristales", "render", "render",
  ["fondo abstracto 3d", "fondo animado", "loop abstracto", "visual para pantalla"],
  claves="fondo abstracto loop cristales visual pantalla evento escenario vj", fmt="horizontal", dur=20, pal="neon", mus="urbano", tres="cristales",
  vis={"cuerpo": "particulas"}, rasgos=["{Tema}|"])
I("ren-unboxing", "Unboxing de caja", "render", "render",
  ["unboxing", "abriendo la caja", "presentación de empaque", "caja de regalo 3d"],
  claves="unboxing caja empaque regalo abrir paquete envío pedido", dur=20, pal="dulce", mus="pop", tres="producto",
  vis={"cuerpo": "confeti"}, rasgos=["Llegó|Tu pedido está aquí.", "Ábrelo|Todo viene protegido.", "Disfrútalo|Hecho para ti."])
I("ren-joya", "Joya o gema", "render", "render",
  ["render de joya", "gema brillante", "anillo en 3d", "joyería"],
  claves="joya gema diamante anillo collar joyería brillante lujo cristal", dur=20, pal="oro", mus="romantico", tres="cristales",
  vis={"cuerpo": "bokeh"}, rasgos=["Brillo|Que se nota.", "Detalle|Hecho a mano.", "Para siempre|Un regalo que dura."])

# ── Promos ──────────────────────────────────────────────────────────────────
# Anuncio editorial (familia «editorial», backlot/local/editorial.py): el anuncio del perfume 9PM de AFNAN, 1080 × 1350,
# 26 s, planos three.js por capas y cierre con QR. Formato, cortes y música vienen fijos de la plantilla.
I("pro-editorial", "Anuncio editorial de perfume (3D por capas)", "promo", "editorial",
  ["anuncio del perfume 9PM de AFNAN", "anuncio editorial de perfume", "video de perfume estilo revista",
   "comercial de perfume de lujo con QR", "anuncio 9PM AFNAN para el taller Videos con IA para tu negocio"],
  claves="perfume fragancia 9pm afnan editorial lujo frasco vogue revista cromo anuncio taller videos ia qr ruleta",
  fmt="retrato", dur=26, pal="oro", mus="epico", voz=False)
I("pro-producto", "Anuncio de producto", "promo", "promo",
  ["anuncio de mi producto", "publicidad para vender", "comercial de producto", "video para vender"],
  claves="anuncio publicidad vender producto comercial marketing tienda negocio venta", dur=25, pal="limon", mus="pop",
  vis={"portada": "rayos", "cuerpo": "bokeh", "cierre": "confeti"},
  gancho="¿Buscas <b>{tema}</b>?", beneficios=["Calidad que se nota", "Precio justo", "Entrega rápida"], cta="Pídelo hoy")
I("pro-oferta", "Oferta / descuento", "promo", "promo",
  ["oferta", "descuento", "promoción por tiempo limitado", "black friday", "liquidación"],
  claves="oferta descuento promoción rebaja liquidación black friday precio especial 2x1 cyber", dur=20, pal="neon", mus="pop",
  vis={"portada": "rayos", "cuerpo": "rayos", "cierre": "confeti"},
  gancho="<b>{tema}</b> en oferta", beneficios=["Solo por esta semana", "Stock limitado", "No te quedes sin el tuyo"], cta="Aprovecha ya", descuento=30)
I("pro-curso", "Lanzamiento de curso", "promo", "promo",
  ["lanzamiento de curso", "inscríbete al taller", "nuevo curso", "promo de clase"],
  claves="curso taller clase inscripción lanzamiento aprender capacitación grupo academia", fmt="vertical", dur=30, pal="tecno", mus="epico",
  vis={"portada": "cuadricula", "cuerpo": "particulas", "cierre": "confeti"},
  gancho="Aprende <b>{tema}</b>", beneficios=["Clases en vivo", "Práctica real", "Certificado al terminar"], cta="Inscríbete")
I("pro-evento", "Invitación a evento", "promo", "promo",
  ["invitación a evento", "te invito a", "anuncio de evento", "fiesta", "conferencia"],
  claves="evento invitación fiesta conferencia concierto reunión fecha lugar hora", dur=25, pal="oro", mus="epico",
  vis={"portada": "particulas", "cuerpo": "bokeh", "cierre": "confeti"},
  gancho="Te invitamos a <b>{tema}</b>", beneficios=["Una fecha para recordar", "Gente increíble", "Sorpresas"], cta="Reserva tu lugar")
I("pro-inauguracion", "Inauguración de negocio", "promo", "promo",
  ["inauguración", "abrimos nuestro local", "gran apertura", "nuevo local"],
  claves="inauguración apertura nuevo local negocio tienda abrimos estreno", dur=25, pal="dulce", mus="pop",
  vis={"portada": "confeti", "cuerpo": "bokeh", "cierre": "confeti"},
  gancho="¡Abrimos <b>{tema}</b>!", beneficios=["Te esperamos", "Regalos por apertura", "Precios de estreno"], cta="Visítanos")
I("pro-testimonio", "Testimonio de cliente", "promo", "frase",
  ["testimonio de cliente", "reseña de un cliente", "opinión de clientes"],
  claves="testimonio reseña opinión cliente satisfecho recomendación experiencia", dur=20, pal="sobrio", mus="calma",
  vis={"portada": "bokeh", "cuerpo": "bokeh", "cierre": "particulas"},
  lineas=["«Con {tema} todo fue más fácil. Lo recomiendo.»"], autor="Cliente feliz")
I("pro-antes-despues", "Antes y después", "promo", "top",
  ["antes y después", "transformación", "resultado de mi trabajo", "cambio radical"],
  claves="antes después transformación cambio resultado remodelación mejora", dur=25, pal="limon", mus="pop",
  vis={"portada": "rayos", "cuerpo": "particulas", "cierre": "confeti"}, n=2,
  titulo="<b>{Tema}</b>: antes y después", kicker="TRANSFORMACIÓN",
  items=["Antes|Así empezamos.", "Después|Así quedó."], cierre_titulo="¿Quieres <b>lo mismo</b>?", cierre_texto="Escríbenos.")
I("pro-cuenta-regresiva", "Cuenta regresiva de lanzamiento", "promo", "promo",
  ["cuenta regresiva", "faltan pocos días", "lanzamiento en", "próximamente"],
  claves="cuenta regresiva faltan días próximamente lanzamiento estreno pronto", dur=20, pal="neon", mus="suspenso",
  vis={"portada": "reloj", "cuerpo": "rayos", "cierre": "confeti"},
  gancho="<b>{tema}</b> llega pronto", beneficios=["Falta poco", "Prepárate", "No te lo pierdas"], cta="Actívale la alarma", cuenta=5)
I("pro-menu", "Menú de restaurante", "promo", "top",
  ["menú del día", "carta del restaurante", "platos de la semana", "menú de mi restaurante"],
  claves="menú carta restaurante platos comida almuerzo cena precio delivery", dur=30, pal="limon", mus="alegre",
  vis={"portada": "bokeh", "cuerpo": "papel", "cierre": "confeti"}, n=4,
  titulo="Menú de <b>{tema}</b>", kicker="HOY TENEMOS",
  items=["Entrada|Fresca y ligera.", "Fondo|El plato estrella.", "Postre|Para cerrar dulce.", "Bebida|De la casa."],
  cierre_titulo="Haz tu <b>pedido</b>", cierre_texto="Delivery y para llevar.")
I("pro-servicio", "Servicio profesional", "promo", "promo",
  ["ofrezco mis servicios", "servicio profesional", "contrata mi servicio", "consultoría"],
  claves="servicio profesional contratar consultoría asesoría freelance técnico abogado contador", fmt="horizontal", dur=25, pal="sobrio", mus="calma",
  vis={"portada": "cuadricula", "cuerpo": "bokeh", "cierre": "particulas"},
  gancho="¿Necesitas <b>{tema}</b>?", beneficios=["Atención personalizada", "Experiencia comprobada", "Respuesta en 24 h"], cta="Agenda una cita")

# ── Datos ───────────────────────────────────────────────────────────────────
I("dat-estadisticas", "Estadísticas animadas", "datos", "datos",
  ["estadísticas de", "cifras animadas", "números importantes", "infografía animada"],
  claves="estadísticas cifras números datos porcentaje infografía gráfico", fmt="horizontal", dur=30, pal="tecno", mus="calma",
  vis={"portada": "cuadricula", "cuerpo": "grafico", "cierre": "particulas"},
  cifras=[(1250, "", "", "personas alcanzadas"), (87, "", " %", "satisfacción"), (24, "", " h", "tiempo de respuesta")],
  titulo="{Tema} <b>en cifras</b>")
I("dat-resultados", "Resultados del mes", "datos", "datos",
  ["resultados del mes", "reporte mensual", "ventas del mes", "cierre de mes"],
  claves="resultados mes reporte ventas cierre metas logros balance mensual", fmt="horizontal", dur=30, pal="sobrio", mus="epico",
  vis={"portada": "grafico", "cuerpo": "grafico", "cierre": "confeti"},
  cifras=[(48500, "S/ ", "", "en ventas"), (320, "", "", "pedidos"), (12, "+", " %", "frente al mes pasado")],
  titulo="Resultados de <b>{tema}</b>")
I("dat-encuesta", "Resultados de encuesta", "datos", "datos",
  ["resultados de la encuesta", "qué opinan", "votación", "sondeo"],
  claves="encuesta votación sondeo opinión resultados porcentaje respuestas", dur=30, pal="pastel", mus="calma",
  vis={"portada": "grafico", "cuerpo": "grafico", "cierre": "confeti"},
  cifras=[(62, "", " %", "dijo que sí"), (28, "", " %", "dijo que no"), (10, "", " %", "no sabe")],
  titulo="Encuesta: <b>{tema}</b>")
I("dat-crecimiento", "Crecimiento / progreso", "datos", "datos",
  ["cómo crecimos", "nuestro progreso", "evolución de seguidores", "metas alcanzadas"],
  claves="crecimiento progreso evolución seguidores metas avance año logros", dur=30, pal="limon", mus="epico",
  vis={"portada": "grafico", "cuerpo": "grafico", "cierre": "confeti"},
  cifras=[(100, "", "", "al inicio"), (1000, "", "", "a mitad de año"), (10000, "", "", "hoy")],
  titulo="Así creció <b>{tema}</b>")

# ── Quiz ────────────────────────────────────────────────────────────────────
I("quiz-trivia", "Trivia de cultura general", "quiz", "quiz",
  ["trivia", "preguntas de cultura general", "quiz de preguntas", "concurso de preguntas"],
  claves="trivia quiz preguntas respuestas concurso cultura general adivina opciones", dur=50, pal="tecno", mus="suspenso",
  vis={"portada": "rayos", "cuerpo": "reloj", "cierre": "confeti"}, segundos=6,
  preguntas=[("¿Cuál es el planeta más grande del sistema solar?", ["Marte", "Júpiter", "Saturno"], 1),
             ("¿Cuál es el océano más grande?", ["Atlántico", "Índico", "Pacífico"], 2),
             ("¿En qué país está Machu Picchu?", ["Perú", "Bolivia", "Chile"], 0),
             ("¿Cuántos huesos tiene un adulto?", ["180", "206", "250"], 1),
             ("¿Qué instrumento mide la temperatura?", ["Barómetro", "Termómetro", "Higrómetro"], 1)])
I("quiz-vf", "Verdadero o falso", "quiz", "quiz",
  ["verdadero o falso", "es verdad o mentira", "quiz de verdadero falso"],
  claves="verdadero falso mentira verdad quiz preguntas", dur=40, pal="pastel", mus="suspenso",
  vis={"portada": "rayos", "cuerpo": "reloj", "cierre": "confeti"}, segundos=5,
  preguntas=[("El Sol es una estrella.", ["Verdadero", "Falso"], 0),
             ("Los murciélagos son aves.", ["Verdadero", "Falso"], 1),
             ("La Luna tiene luz propia.", ["Verdadero", "Falso"], 1),
             ("Los pulpos tienen tres corazones.", ["Verdadero", "Falso"], 0),
             ("El lago Titicaca está entre Perú y Bolivia.", ["Verdadero", "Falso"], 0)])
I("quiz-mate", "Cálculo mental", "quiz", "quiz",
  ["cálculo mental", "reto de matemáticas", "quiz de multiplicar", "sumas rápidas"],
  claves="matemáticas cálculo mental sumar restar multiplicar tablas números reto", dur=40, pal="limon", mus="suspenso",
  vis={"portada": "cuadricula", "cuerpo": "reloj", "cierre": "confeti"}, segundos=5, generar="aritmetica")
I("quiz-repaso", "Repaso de clase", "quiz", "quiz",
  ["repaso de la clase", "preguntas de repaso", "evaluación rápida", "quiz para mis alumnos"],
  claves="repaso clase alumnos evaluación examen preguntas profesor curso", fmt="horizontal", dur=50, pal="papel", mus="calma",
  vis={"portada": "papel", "cuerpo": "reloj", "cierre": "confeti"}, segundos=8,
  preguntas=[("¿Cuál fue la idea principal de la clase?", ["La primera", "La segunda", "La tercera"], 0),
             ("¿Qué paso va primero?", ["Planificar", "Entregar", "Corregir"], 0)])

# ── Frases y mensajes ───────────────────────────────────────────────────────
I("fra-motivacional", "Frase motivacional", "frase", "frase",
  ["frase motivacional", "mensaje de motivación", "frase para empezar el día", "frase inspiradora"],
  claves="frase motivación inspiradora ánimo lunes éxito mensaje positivo", dur=15, pal="oro", mus="epico",
  vis={"portada": "particulas", "cuerpo": "particulas", "cierre": "particulas"},
  lineas=["No tienes que ser grande para empezar,", "pero tienes que empezar para ser grande."], autor="")
I("fra-poema", "Poema animado", "frase", "frase",
  ["poema", "poesía animada", "recita un poema", "versos"],
  claves="poema poesía versos recitar rima estrofa poeta", fmt="horizontal", dur=30, pal="noche", mus="calma", voz=True,
  vis={"portada": "estrellas", "cuerpo": "estrellas", "cierre": "estrellas"},
  lineas=["Escribo tu nombre en el aire,", "{tema} que nunca se va,", "como la luz de la tarde", "que vuelve y vuelve a brillar."], autor="")
I("fra-reflexion", "Reflexión / versículo", "frase", "frase",
  ["reflexión", "versículo bíblico", "mensaje de fe", "palabra del día"],
  claves="reflexión versículo biblia fe dios esperanza devocional palabra mensaje", fmt="vertical", dur=20, pal="oro", mus="coral", voz=True,
  vis={"portada": "particulas", "cuerpo": "particulas", "cierre": "particulas"},
  lineas=["«Esfuérzate y sé valiente;", "no temas ni desmayes.»"], autor="Josué 1:9")
I("fra-felicitacion", "Felicitación", "frase", "frase",
  ["felicitación", "saludo de aniversario", "felicitaciones por", "mensaje de cumpleaños"],
  claves="felicitación aniversario cumpleaños felicidades saludo graduación boda", dur=15, pal="dulce", mus="alegre",
  vis={"portada": "confeti", "cuerpo": "confeti", "cierre": "corazones"},
  lineas=["¡Felicidades, {tema}!", "Que este día sea tan especial como tú."], autor="")
I("fra-presentacion", "Preséntate en 30 segundos", "frase", "top",
  ["preséntate", "video de presentación personal", "quién soy", "sobre mí para redes"],
  claves="presentación personal quién soy sobre mí perfil redes portafolio", dur=30, pal="sobrio", mus="pop",
  vis={"portada": "bokeh", "cuerpo": "particulas", "cierre": "confeti"}, n=3,
  titulo="Hola, soy <b>{Tema}</b>", kicker="PRESENTACIÓN",
  items=["Lo que hago|Una frase sobre tu trabajo.", "Lo que me mueve|Lo que te apasiona.", "Hablemos|Cómo contactarte."],
  cierre_titulo="¡<b>Conectemos</b>!", cierre_texto="Te leo en mensajes.")

# ── Escenas animadas ────────────────────────────────────────────────────────
# Actor × acción × lugar × momento × cámara (backlot/local/escenas): el guion sale de la gramática y de
# escenas/datos/narraciones.json, no del recetario.
I("esc-animada", "Escena animada", "escena", "escena",
  ["un auto pasa por la carretera al atardecer", "una llama camina por la montaña", "un niño corre en el parque",
   "un barco navega por el mar de noche", "un cóndor vuela sobre los Andes", "una combi pasa por la Panamericana bajo la garúa"],
  claves="escena animada animación narración pasa pasaba camina corre vuela navega maneja nada carro auto combi llama perro niño "
         "cóndor carretera calle parque montaña playa mar río atardecer noche lluvia",
  dur=24, pal="sobrio", mus="calma", voz=True, tres="escena")

# ── Cine: personajes que hablan entre sí ────────────────────────────────────
# Biblia + storyboard + una voz por personaje + labios aproximados (backlot/local/cine, contrato CINE.md).
# El guion sale de cine/narrativa.py (plantillas por beat), no del recetario. «tipo» es el tipo de narrativa por defecto.
I("cin-educativo", "Explicación con profesora y estudiante", "cine", "cine",
  ["una profesora explica qué es la inteligencia artificial y un estudiante pregunta", "un estudiante levanta la mano y pregunta",
   "la profesora responde con un ejemplo sencillo", "un profesor le explica a una alumna cómo funciona internet"],
  claves="cine personajes diálogo profesora profesor estudiante alumno alumna aula clase explica pregunta responde levanta la mano ejemplo",
  fmt="horizontal", dur=30, pal="papel", mus="calma", voz=True, vis={"portada": "bokeh", "cuerpo": "bokeh", "cierre": "bokeh"},
  tres="cine", tipo="explicacion_educativa")
I("cin-conversacion", "Conversación entre dos personajes", "cine", "cine",
  ["dos amigos conversan sobre cómo ahorrar", "una mamá conversa con su hijo en la sala", "diálogo entre dos personajes",
   "una doctora habla con su paciente sobre el lavado de manos"],
  claves="cine personajes conversación conversan diálogo dialogan charlan hablan amigos amiga mamá hijo doctora paciente entrevista",
  fmt="vertical", dur=30, pal="pastel", mus="calma", voz=True, vis={"portada": "bokeh", "cuerpo": "bokeh", "cierre": "bokeh"},
  tres="cine", tipo="conversacion")
I("cin-comercial", "Vendedora y cliente", "cine", "cine",
  ["una vendedora le muestra a un cliente una botella de agua", "anuncio con una vendedora y una clienta",
   "demostración de un producto en la tienda", "el cliente pregunta y la vendedora le recomienda"],
  claves="cine personajes vendedora vendedor cliente clienta tienda bodega demostración anuncio producto muestra recomienda compra",
  fmt="vertical", dur=30, pal="limon", mus="pop", voz=True, vis={"portada": "bokeh", "cuerpo": "bokeh", "cierre": "confeti"},
  tres="cine", tipo="demostracion_comercial")
I("cin-institucional", "Presentador en auditorio", "cine", "cine",
  ["un presentador en un auditorio presenta nuestra academia", "video institucional con un presentador",
   "la presentadora da la bienvenida en el aniversario de la empresa", "presentación de la institución en el auditorio"],
  claves="cine personajes presentador presentadora auditorio escenario institucional institución empresa academia aniversario bienvenida",
  fmt="horizontal", dur=45, pal="oro", mus="epico", voz=True, vis={"portada": "particulas", "cuerpo": "particulas", "cierre": "confeti"},
  tres="cine", tipo="presentacion_institucional")

assert len(IDEAS) >= 100, f"el catálogo debe tener al menos 100 ideas, tiene {len(IDEAS)}"
assert len({i["id"] for i in IDEAS}) == len(IDEAS), "hay ids repetidos"
POR_ID = {i["id"]: i for i in IDEAS}
