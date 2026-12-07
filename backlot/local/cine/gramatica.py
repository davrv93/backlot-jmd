"""Gramática del cine: ids FIJOS de CINE.md y léxico en español del Perú.

Roles (profesora, estudiante, presentador, vendedora, cliente, gerente, doctora, mamá…),
lugares interiores (aula, oficina, estudio, auditorio, sala) más los exteriores de
escenas/, gestos, emociones, planos, movimientos de cámara, luces, transiciones y los
10 tipos de narrativa con sus beats. Las variantes peruanas van en el mismo léxico:
«profe», «miss», «chibolo», «pata», «causa», «caserita», «bodega», «jato», «chamba», «la u».

No importa nada de backlot.local salvo escenas/gramatica.py (que tampoco importa nada):
buscador.py usa regla_cine() al cargar.
"""

from __future__ import annotations

import re
from functools import lru_cache

from backlot.local.escenas import gramatica as EG

normalizar = EG.normalizar

# ── Ids (CINE.md) ───────────────────────────────────────────────────────────
LUGARES_INTERIOR = ("aula", "oficina", "estudio", "auditorio", "sala")
# Exteriores de escenas/ donde dos personas pueden estar de pie conversando.
LUGARES_EXTERIOR = ("calle", "parque", "plaza", "campo", "playa", "montana", "estadio", "desierto", "nieve", "selva")
LUGARES = LUGARES_INTERIOR + LUGARES_EXTERIOR
ACTORES = ("persona", "nino")
GESTOS = ("hablar", "explicar", "senalar", "levantar_mano", "saludar", "asentir", "pensar", "presentar", "celebrar", "escuchar",
          "entrar_caminando")
POSTURAS = ("de_pie", "sentado")
EMOCIONES = ("neutral", "amable", "curioso", "entusiasmado", "serio", "pensativo", "feliz")
PLANOS = ("general", "medio", "primer_plano", "sobre_hombro", "dos_personajes", "cenital")
MOVIMIENTOS = ("fijo", "acercarse_lento", "alejarse", "paneo_izq", "paneo_der", "orbita", "grua")
LUCES = ("estudio_suave", "aula_dia", "oficina", "calida", "dramatica", "producto")
TRANSICIONES = ("corte", "fundido", "fundido_negro", "barrido", "zoom")
ROTULOS = ("titulo", "rotulo", "vinetas", "cifra")
TIPOS = ("publicidad_producto", "explicacion_educativa", "conversacion", "tutorial", "presentacion_institucional",
         "historia_breve", "demostracion_comercial", "motivacional", "animacion_informativa", "estadisticas")
BEATS = {
    "general": ("contexto", "desarrollo", "resolucion", "cierre"),
    "comercial": ("atencion", "problema", "presentacion", "beneficio", "llamado"),
    "educativo": ("pregunta", "concepto", "ejemplo", "aplicacion", "recapitulacion"),
}
FAMILIA_TIPO = {
    "publicidad_producto": "comercial", "demostracion_comercial": "comercial",
    "explicacion_educativa": "educativo", "tutorial": "educativo", "animacion_informativa": "educativo",
    "conversacion": "general", "presentacion_institucional": "general", "historia_breve": "general",
    "motivacional": "general", "estadisticas": "general",
}
NOMBRE_TIPO = {
    "publicidad_producto": "Publicidad de producto", "explicacion_educativa": "Explicación educativa", "conversacion": "Conversación",
    "tutorial": "Tutorial", "presentacion_institucional": "Presentación institucional", "historia_breve": "Historia breve",
    "demostracion_comercial": "Demostración comercial", "motivacional": "Motivacional", "animacion_informativa": "Animación informativa",
    "estadisticas": "Estadísticas",
}
KICKER_TIPO = {
    "publicidad_producto": "ANUNCIO", "explicacion_educativa": "CLASE", "conversacion": "CONVERSACIÓN", "tutorial": "TUTORIAL",
    "presentacion_institucional": "INSTITUCIONAL", "historia_breve": "HISTORIA", "demostracion_comercial": "DEMOSTRACIÓN",
    "motivacional": "MOTIVACIÓN", "animacion_informativa": "INFORMATIVO", "estadisticas": "RESULTADOS",
}
LUZ_LUGAR = {"aula": "aula_dia", "oficina": "oficina", "estudio": "estudio_suave", "auditorio": "calida", "sala": "calida"}
NOMBRE_LUGAR = {"aula": "el aula", "oficina": "la oficina", "estudio": "el estudio", "auditorio": "el auditorio", "sala": "la sala",
                **{k: v[0] for k, v in EG.NOMBRE_LUGAR.items() if k in LUGARES_EXTERIOR}}
ETIQUETA_LUGAR = {k: re.sub(r"^(?:el|la|los|las)\s+", "", v) for k, v in NOMBRE_LUGAR.items()}
# Dónde pasa cada tipo si el pedido no lo dice.
LUGAR_TIPO = {
    "publicidad_producto": "estudio", "explicacion_educativa": "aula", "conversacion": "sala", "tutorial": "estudio",
    "presentacion_institucional": "auditorio", "historia_breve": "sala", "demostracion_comercial": "sala",
    "motivacional": "auditorio", "animacion_informativa": "estudio", "estadisticas": "oficina",
}
VELOCIDAD_HABLA = 2.6  # palabras por segundo (contrato)

# ── Roles ───────────────────────────────────────────────────────────────────
# (rol, género o None si lo decide el artículo, nombre mostrado, formas normalizadas «a|b», actor, tratamiento, peso)
# Peso: quién lleva la voz cantante (explica, vende, presenta). «re:» = expresión escrita a mano.
ROLES: list[tuple[str, str | None, str, str, str, str | None, int]] = [
    ("docente", "f", "profesora", "profesora|profesoras|maestra|maestras|miss|tutora|instructora|capacitadora",
     "persona", "Profesora", 3),
    ("docente", None, "docente", "profe|profes|docente|docentes", "persona", None, 3),
    ("docente", "m", "profesor", "profesor|profesores|maestro|maestros|tutor|instructor|capacitador", "persona", "Profesor", 3),
    ("estudiante", None, "estudiante", "estudiante|estudiantes|alumno|alumna|alumnos|alumnas|universitario|universitaria|aprendiz|"
     "practicante|practicantes", "persona", None, 1),
    ("escolar", None, "escolar", "escolar|escolares|colegial|colegiala|alumnito|alumnita", "nino", None, 1),
    ("presentador", "f", "presentadora", "presentadora|conductora|anfitriona|locutora|expositora|ponente|oradora|vocera|"
     "maestra de ceremonias", "persona", None, 3),
    ("presentador", "m", "presentador", "presentador|conductor|anfitrion|locutor|expositor|orador|vocero|maestro de ceremonias",
     "persona", None, 3),
    ("vendedor", "f", "vendedora", "vendedora|vendedoras|asesora de ventas|asesora comercial|cajera|dependienta|bodeguera|casera|"
     "caserita|tendera|emprendedora", "persona", None, 3),
    ("vendedor", "m", "vendedor", "vendedor|vendedores|asesor de ventas|asesor comercial|cajero|dependiente|bodeguero|casero|tendero|"
     "emprendedor", "persona", None, 3),
    ("cliente", None, "cliente", "cliente|clientes|clienta|compradora|comprador|consumidor|consumidora", "persona", None, 1),
    ("gerente", None, "gerente", "gerente|gerenta|jefa|jefe|directora|director|supervisora|supervisor|administradora|administrador|"
     "duena|dueno|re:\\b(?:el|mi|su|al|del)\\s+patron\\b", "persona", None, 2),
    ("doctor", "f", "doctora", "doctora|medica|enfermera|nutricionista|psicologa|odontologa|dentista|obstetra|farmaceutica|"
     "quimica farmaceutica", "persona", "Doctora", 3),
    ("doctor", "m", "doctor", "doctor|doctorcito|medico|enfermero|psicologo|odontologo|farmaceutico|quimico farmaceutico",
     "persona", "Doctor", 3),
    ("paciente", None, "paciente", "re:\\b(?:un|una|el|la|su|sus|al|del|mi|tu|con|a|los|las)\\s+pacientes?\\b", "persona", None, 1),
    ("mama", "f", "mamá", "mama|mami|mamita|madre", "persona", "Mamá", 2),
    ("papa", "m", "papá", "re:\\b(?:mi|tu|su|el|un|del|al|y|con)\\s+(?:papa|papito)\\b|papi|padre", "persona", "Papá", 2),
    ("hijo", "m", "hijo", "hijo|hijito|hijos", "nino", None, 1),
    ("hijo", "f", "hija", "hija|hijita|hijas", "nino", None, 1),
    ("hijo", "m", "nieto", "nieto|nietito|nietos", "nino", None, 1),
    ("hijo", "f", "nieta", "nieta|nietita|nietas", "nino", None, 1),
    ("nino", "m", "niño", "nino|ninos|ninito|nene|chibolo|chibolos", "nino", None, 1),
    ("nino", "f", "niña", "nina|ninas|ninita|nena|chibola|chibolas", "nino", None, 1),
    ("abuelo", "m", "abuelo", "abuelo|abuelito", "persona", "Abuelo", 2),
    ("abuelo", "f", "abuela", "abuela|abuelita", "persona", "Abuela", 2),
    ("amigo", "m", "amigo", "amigo|amigos|compadre|re:\\b(?:un|mi|su|tu|el|al|del|con)\\s+(?:pata|patita|causa)\\b", "persona", None, 1),
    ("amigo", "f", "amiga", "amiga|amigas|comadre|amiguita", "persona", None, 1),
    ("companero", "m", "compañero", "companero|companeros|colega|colegas", "persona", None, 1),
    ("companero", "f", "compañera", "companera|companeras", "persona", None, 1),
    ("trabajador", None, "colaborador", "colaborador|colaboradora|colaboradores|trabajador|trabajadora|trabajadores|empleado|empleada|"
     "analista|asistente|secretaria|secretario|recepcionista|operario|operaria", "persona", None, 1),
    ("entrevistador", None, "entrevistador", "entrevistador|entrevistadora|periodista|reportera|reportero", "persona", None, 2),
    ("invitado", None, "invitado", "invitado|invitada|experto|experta|especialista|ingeniera|ingeniero|abogada|abogado|contadora|"
     "contador|cientifica|cientifico|chef|cocinera|cocinero", "persona", None, 2),
    ("postulante", None, "postulante", "postulante|candidato|candidata|entrevistado|entrevistada", "persona", None, 1),
    ("entrenador", None, "entrenador", "entrenador|entrenadora|coach|preparador fisico|preparadora fisica|mentor|mentora",
     "persona", None, 3),
    ("vecino", "m", "vecino", "vecino|vecinos", "persona", None, 1),
    ("vecino", "f", "vecina", "vecina|vecinas", "persona", None, 1),
    ("persona", None, "persona", "persona|personas|senor|senora|senorita|joven|jovenes|hombre|mujer|chico|chica|muchacho|muchacha",
     "persona", None, 0),
]
# Formas que son del otro género que la entrada general (para roles con género None).
_FEMENINAS = re.compile(r"(?:a|as|ora|oras|ista|triz)$")
FORMAS_FEM_FIJAS = {"senora", "senorita", "mujer", "chica", "muchacha", "secretaria", "clienta", "jefa", "gerenta", "duena", "colegiala",
                    "alumnita", "practicante"}
FORMAS_MASC_FIJAS = {"senor", "hombre", "chico", "muchacho", "jefe", "patron", "dueno", "colegial", "alumnito", "chef", "coach",
                     "analista", "especialista", "periodista", "recepcionista", "asistente", "estudiante", "estudiantes", "gerente",
                     "cliente", "clientes", "joven", "jovenes", "persona", "personas", "colega", "colegas", "aprendiz", "escolar",
                     "escolares", "practicante", "practicantes"}
GENERO_DEFECTO = {"docente": "f", "estudiante": "m", "escolar": "m", "cliente": "m", "gerente": "f", "paciente": "f", "trabajador": "f",
                  "entrevistador": "f", "invitado": "m", "postulante": "m", "entrenador": "m", "persona": "f"}
# Cómo se ve el rol cuando el texto no lo nombra en femenino o masculino.
MOSTRADO = {
    ("docente", "f"): "profesora", ("docente", "m"): "profesor",
    ("estudiante", "f"): "estudiante", ("estudiante", "m"): "estudiante", ("escolar", "f"): "escolar", ("escolar", "m"): "escolar",
    ("cliente", "f"): "clienta", ("cliente", "m"): "cliente", ("gerente", "f"): "gerente", ("gerente", "m"): "gerente",
    ("paciente", "f"): "paciente", ("paciente", "m"): "paciente", ("trabajador", "f"): "colaboradora", ("trabajador", "m"): "colaborador",
    ("entrevistador", "f"): "entrevistadora", ("entrevistador", "m"): "entrevistador", ("invitado", "f"): "invitada",
    ("invitado", "m"): "invitado", ("postulante", "f"): "postulante", ("postulante", "m"): "postulante",
    ("entrenador", "f"): "entrenadora", ("entrenador", "m"): "entrenador", ("persona", "f"): "señora", ("persona", "m"): "señor",
}
# Tratamiento delante del nombre cuando el rol no trae género propio («el profe» → Profesor).
TRATO = {("docente", "f"): "Profesora", ("docente", "m"): "Profesor"}
# Quién explica, vende o presenta: rol → frase con que se dirige a él quien escucha.
VOCATIVO = {"docente": {"f": "Profesora", "m": "Profesor"}, "doctor": {"f": "Doctora", "m": "Doctor"},
            "mama": {"f": "Mamá"}, "papa": {"m": "Papá"}, "abuelo": {"f": "Abuela", "m": "Abuelo"},
            "entrenador": {"f": "Coach", "m": "Coach"}}
# Postura natural del rol en cada lugar (lo demás, de pie).
SENTADO_EN = {"estudiante": {"aula", "auditorio"}, "escolar": {"aula", "auditorio"}, "paciente": {"oficina"},
              "postulante": {"oficina"}, "hijo": {"sala"}, "nino": {"sala", "aula"}, "abuelo": {"sala"}}

NOMBRES = {
    "f": ["Rosa", "Valeria", "Camila", "Lucía", "Sofía", "Inés", "Mariana", "Ximena", "Carmen", "Andrea", "Milagros", "Fiorella"],
    "m": ["Mateo", "Andrés", "Julio", "Diego", "Joaquín", "Bruno", "Rafael", "Tomás", "Renato", "Gonzalo", "Sebastián", "Martín"],
    "nina": ["Luana", "Micaela", "Abril", "Kiara", "Daniela", "Alessia"],
    "nino": ["Thiago", "Gael", "Santino", "Leonel", "Matías", "Iker"],
}

# ── Apariencia (hex) ────────────────────────────────────────────────────────
PIEL = ["#f0c8a4", "#e2b08c", "#d39e78", "#c99a74", "#b9845e", "#a5704c", "#8d5a3b", "#6f4530"]
PELO = ["#1b120c", "#2b1d14", "#3a2819", "#4a3324", "#5e4029", "#2a2420"]
PELO_MAYOR = ["#9a948c", "#c9c3bb", "#7d7770"]
ROPA = {
    "docente": ["#3d6fa8", "#2f7d6d", "#7a4fa3", "#b5523b", "#1f5c7a"], "estudiante": ["#e07a2f", "#2e8bc0", "#5a8f3c", "#c2425b", "#8a6dc7"],
    "escolar": ["#7b8794", "#2e6fbf", "#a33b3b"], "presentador": ["#1f2a44", "#5b2a86", "#2c3e50", "#7a2232"],
    "vendedor": ["#c7362f", "#e07a1f", "#1f8a70", "#d6336c"], "cliente": ["#4b6584", "#8e5b3d", "#5f7a3a", "#3f6e8c"],
    "gerente": ["#2d3436", "#34495e", "#6d214f", "#1e3d59"], "doctor": ["#f2f4f5", "#e3eef3", "#d9f0ea"],
    "paciente": ["#6c8ebf", "#b08968", "#7c9a6e"], "mama": ["#c2185b", "#7b1fa2", "#00897b", "#ef6c00"],
    "papa": ["#2e5e8e", "#4e6e3a", "#8d4925"], "hijo": ["#f4a261", "#2a9d8f", "#e9c46a", "#e76f51"],
    "nino": ["#f4a261", "#2a9d8f", "#e9c46a", "#e76f51"], "abuelo": ["#8d6e63", "#5d7b6f", "#a1887f"],
}
ROPA_GENERAL = ["#3f88c5", "#d1495b", "#66a182", "#edae49", "#00798c", "#8e6c8a", "#556b2f", "#c06c84"]
ACENTOS = ["#f2c14e", "#e76f51", "#2a9d8f", "#e9c46a", "#f4a261", "#8ab17d", "#f6bd60", "#84a59d"]

# ── Léxico (formas normalizadas, sin tildes) ────────────────────────────────
# Lugar interior: (formas, id, aproximado). Aproximado = no existe tal cual y se arma con el más cercano.
LEX_LUGAR: list[tuple[str, str, str | None]] = [
    ("aula|aulas|salon de clase|salon de clases|re:\\ben (?:la |una )?clase\\b|colegio|cole|escuela|universidad|re:\\ben la u\\b|"
     "instituto|academia|laboratorio|biblioteca|nido|jardin de infancia|re:\\b(?:el|un|del|al|su|mi)\\s+salon\\b(?!\\s+de\\s+actos)",
     "aula", None),
    ("sala de reuniones|oficina|oficinas|empresa|re:\\b(?:la|su|mi|en la|de la)\\s+chamba\\b|cowork|coworking|agencia|recepcion|call center|"
     "re:\\ben (?:el|la) trabajo\\b|banco", "oficina", None),
    ("consultorio|clinica|hospital|posta|centro de salud|botica|farmacia", "oficina", "un consultorio se arma como una oficina"),
    ("estudio de grabacion|estudio de television|estudio de tv|estudio de radio|set de grabacion|"
     "re:\\b(?:un|el|en|del|al)\\s+estudio\\b(?!\\s+de\\s+(?:mercado|caso|investigacion|campo))|"
     "re:\\b(?:un|el|en|del|al)\\s+set\\b|noticiero|podcast|plato de television|canal de television|cabina de radio", "estudio", None),
    ("auditorio|escenario|conferencia|congreso|ceremonia|aula magna|anfiteatro|salon de actos|teatro|graduacion|aniversario|"
     "re:\\b(?:un|el|en el|del)\\s+evento\\b|ponencia|foro", "auditorio", None),
    ("sala|re:\\bla sala de (?:la )?casa\\b|casa|hogar|living|comedor|departamento|re:\\b(?:mi|su|tu|el|al|del)\\s+jato\\b|"
     "re:\\b(?:la|en la|a la|de la)\\s+cocina\\b", "sala", None),
    ("tienda|bodega|minimarket|showroom|sala de ventas|stand|restaurante|cafeteria|galeria|libreria",
     "sala", "una tienda se arma como una sala de ventas"),
]
# Lugares que se arman como un exterior parecido.
LEX_LUGAR_EXT = [(r"\b(?:mercado|feria|paradero)\b", "plaza", "un mercado se arma como una plaza")]
# Lugares que no se pueden armar con personajes que hablan (se usa el interior más cercano).
LEX_LUGAR_NO = [(r"\b(?:en el|por el|al|del) espacio\b|\bnave espacial\b|\bla luna\b|\bmarte\b", "estudio", "no hay escenas en el espacio con personajes que hablan"),
                (r"\b(?:en|dentro de) (?:un|el|una|la) (?:avion|bus|carro|auto|tren|barco|combi|taxi)\b", "estudio", "no hay interiores de vehículos"),
                (r"\bbajo el agua\b|\bsubmarin", "estudio", "no hay escenas bajo el agua")]
# Exteriores: los del léxico de escenas/, solo si van tras una preposición de lugar.
_PREP_LUGAR = re.compile(r"\b(?:en|por|desde|a|al|hacia|de|del|sobre|junto a|frente a|cerca de)\s+(?:(?:el|la|los|las|un|una|su|mi|tu|este|esta|ese|esa)\s+)?(?:\w+\s+)?$")

LEX_GESTO: list[tuple[str, str]] = [
    (r"levant\w* la mano|alz\w* la mano|levanto la mano|pide la palabra|levantando la mano", "levantar_mano"),
    (r"salud\w*|dice hola|da la bienvenida|dan la bienvenida|le da la bienvenida|recibe a", "saludar"),
    (r"senal\w*|apunt\w*|indica en la pizarra|muestra en la pizarra|escribe en la pizarra", "senalar"),
    (r"asient\w*|dice que si|esta de acuerdo|mueve la cabeza", "asentir"),
    (r"piens\w*|pensand\w*|se queda pensando|reflexion\w*|duda\b|dudando", "pensar"),
    (r"present\w*|le muestra|muestra (?:el|la|un|una|su|sus|los|las)|exhib\w*|lanza\b", "presentar"),
    (r"celebr\w*|aplaud\w*|festej\w*|se alegra|chocan los cinco|choca los cinco", "celebrar"),
    (r"escuch\w*|presta atencion|prestan atencion|oye\b", "escuchar"),
    (r"entra\b|entran\b|entrando|ingres\w*|llega\b|llegan\b|llegando|aparece caminando|camina hacia", "entrar_caminando"),
    (r"explic\w*|ensen\w*|describ\w*|aclar\w*", "explicar"),
    (r"dice\b|dicen\b|pregunt\w*|respond\w*|contest\w*|comenta\w*|habla\w*|convers\w*|opina\w*|pide\b|ofrece\w*|recomiend\w*|"
     r"cuenta\b|platic\w*|charl\w*|dialog\w*|atiende\w*", "hablar"),
]
LEX_EMOCION: list[tuple[str, str]] = [
    (r"curios[oa]s?|intrigad[oa]s?|con curiosidad|interesad[oa]s?", "curioso"),
    (r"entusiasmad[oa]s?|emocionad[oa]s?|con entusiasmo|con energia|animad[oa]s?|motivad[oa]s?|con ganas", "entusiasmado"),
    (r"seri[oa]s?|formal(?:es)?|preocupad[oa]s?|firme", "serio"),
    (r"pensativ[oa]s?|dudos[oa]s?|confundid[oa]s?|con dudas|no entiende", "pensativo"),
    (r"feliz|felices|content[oa]s?|alegre|alegres|sonri\w*|sonriente|satisfech[oa]s?", "feliz"),
    (r"amable|amables|cordial|calid[oa]|muy paciente|con calma|tranquil[oa]|carinos[oa]", "amable"),
]
LEX_PLANO: list[tuple[str, str]] = [
    (r"plano general|plano abierto|toma general|vista general|toma abierta", "general"),
    (r"plano medio|toma media", "medio"),
    (r"primer(?:isimo)? plano|primeros planos|close ?up|de cerca|acercamientos?", "primer_plano"),
    (r"sobre el hombro|por encima del hombro|over the shoulder", "sobre_hombro"),
    (r"plano de (?:los )?dos|two shot|los dos en cuadro|ambos en cuadro", "dos_personajes"),
    (r"cenital|desde arriba|vista aerea|vista de pajaro", "cenital"),
]
LEX_MOVIMIENTO: list[tuple[str, str]] = [
    (r"camara fija|plano fijo|sin mover la camara", "fijo"),
    (r"camara se acerca|se acerca lento|acercandose|zoom in|travelling", "acercarse_lento"),
    (r"camara se aleja|se aleja|alejandose|zoom out", "alejarse"),
    (r"paneo (?:a la |hacia la )?izquierda|panea a la izquierda", "paneo_izq"),
    (r"paneo (?:a la |hacia la )?derecha|panea a la derecha|\bpaneo\b", "paneo_der"),
    (r"orbita|gira alrededor|da vueltas alrededor|rodea\w*|360", "orbita"),
    (r"\bgrua\b|desde lo alto bajando|camara sube", "grua"),
]
# Tipo de narrativa: (expresión, tipo, peso). Gana la suma más alta; los roles también votan.
LEX_TIPO: list[tuple[str, str, float]] = [
    (r"explic\w*|ensen\w*|\bclase\b|que es\b|que son\b|como funciona|educativ\w*|aprend\w*|leccion", "explicacion_educativa", 1.0),
    (r"tutorial|paso a paso|como (?:hacer|usar|instalar|configurar|preparar|crear)|ensena a usar|instructivo", "tutorial", 2.6),
    (r"anuncio|publicidad|publicitari\w*|comercial de|spot|promocion\w*|promo\b|lanzamiento|oferta|nuevo producto", "publicidad_producto", 1.6),
    (r"demostracion|\bdemo\b|le muestra (?:como|el|la|un|una)|vende\w*|atiende\w*|compra\w*|tienda|bodega", "demostracion_comercial", 1.4),
    (r"convers\w*|charl\w*|dialog\w*|platic\w*|conversacion|hablan (?:de|sobre)|se encuentran", "conversacion", 1.4),
    (r"institucional|nuestra (?:empresa|institucion|academia|universidad|organizacion)|aniversario|mision|vision|"
     r"presenta (?:la|el|nuestra|nuestro) (?:empresa|institucion|academia|colegio|universidad|proyecto|equipo)|bienvenida a", "presentacion_institucional", 1.6),
    (r"historia\b|historia breve|relato|anecdota|un dia\b|habia una vez", "historia_breve", 1.0),
    (r"motivacion\w*|motiv\w*|inspir\w*|no te rindas|superacion|animo\b|tu puedes", "motivacional", 1.6),
    (r"informativ\w*|informa\w*|noticia|comunicado|aviso\b|campana de|prevencion|prevenir", "animacion_informativa", 1.3),
    (r"estadistic\w*|cifras|porcentaje|resultados|\d+\s*%|por ciento|encuesta|indicadores|metricas", "estadisticas", 1.6),
]
# Lo que las plantillas no arman: se avisa y se hace la versión más cercana (sin fingir).
LIMITES: list[tuple[str, str]] = [
    (r"batalla|pelea|peleando|pelean|lucha\w*|guerra|combate|golpe\w*|dispar\w*|pistola|espada|arma\b|armas\b|explosion|explota|ataca\w*",
     "No hay escenas de pelea ni de acción: se arma una conversación sobre el tema, sin violencia."),
    (r"persecucion|persigue\w*|carrera de autos|choque|accidente", "No hay persecuciones ni choques: los personajes conversan en un solo lugar."),
    (r"vuela\w*|volando|superpoder\w*|se teletransporta|magia|magic\w*|hechiz\w*", "Los personajes no vuelan ni hacen magia: solo gestos (hablar, explicar, señalar, saludar…)."),
    (r"dragon\w*|monstru\w*|zombi\w*|alien\w*|extraterrestre\w*|robot\w* que habla", "Solo hay personas (adultos y niños): las criaturas no se pueden mostrar."),
    (r"\b(?:perro|gato|loro|animal|animales|mascota)s? (?:que )?habla\w*", "Los animales no hablan en cine: los personajes son personas."),
    (r"bail\w*|cant\w*|corre\w* por|salta\w*|nada\w*|maneja\w*|cocina\w* en vivo", "Los personajes no bailan, corren ni manejan: hablan y hacen gestos en un solo lugar."),
    (r"cambia de lugar|luego van a|despues van a|se van a|viajan a|en otra ciudad", "El video pasa en un solo lugar: los cambios de escenario no se arman."),
    (r"multitud|muchedumbre|publico lleno|cientos de|miles de personas|toda la clase|todo el salon", "Se muestran hasta 4 personajes: el público grande queda sugerido."),
]
# Palabras de otros tipos de video: con ellas el pedido no se enruta a cine.
OTROS_GENEROS = (r"telenovela|novela|capitulo|episodio|cancion|canciones|karaoke|\brap\b|jingle|cuento|cuentos|fabula|leyenda|"
                 r"habia una vez|mimica|charada|charadas|render|\b3d\b|maqueta|mockup|quiz|trivia|verdadero o falso|\bchat\b|whatsapp|"
                 r"mensajes de texto|poema|\bfrase\b|versiculo|felicita\w*|cumpleanos|invitacion|\btop\s*\d+|ranking|receta")
# Verbos de habla: con un rol, el pedido describe personajes que hablan.
VERBOS_HABLA = (r"pregunt\w*|respond\w*|contest\w*|explic\w*|\bdice\b|\bdicen\b|comenta\w*|convers\w*|dialog\w*|charl\w*|platic\w*|"
                r"\bhabla\w*|salud\w*|\bpresenta\b|\bpresentan\b|atiend\w*|le ofrece|recomiend\w*|aconsej\w*|ensen\w*|levant\w* la mano|"
                r"le muestra|opina\w*|discute\w*|le cuenta|les cuenta|da la bienvenida")
EXPLICITO = (r"\bcine\b|cortometraje|personajes que hablan|personajes conversando|dialogo entre|conversacion entre|dos personajes|"
             r"tres personajes|cuatro personajes|con dialogos?\b|escena con dialogo|video con personajes")
# Abreviaturas que la voz lee mal.
EXPANDIR = [(r"\bIA\b", "inteligencia artificial"), (r"\bI\.A\.", "inteligencia artificial"), (r"\bTI\b", "tecnología de la información"),
            (r"\bpyme\b", "pequeña empresa"), (r"\bpymes\b", "pequeñas empresas")]


# ── Expresiones compiladas ──────────────────────────────────────────────────
def _partir(formas: str) -> list[str]:
    """«a|b|re:x(?:y|z)» → [a, b, re:x(?:y|z)]: la barra dentro de paréntesis es de la expresión."""
    salida, actual, nivel = [], "", 0
    for ch in formas:
        if ch == "|" and nivel == 0:
            salida.append(actual)
            actual = ""
            continue
        nivel += (ch == "(") - (ch == ")")
        actual += ch
    return salida + [actual]


def _formas(formas: str) -> str:
    partes, reglas = [], []
    for f in _partir(formas):
        f = f.strip()
        if f.startswith("re:"):
            reglas.append(f[3:])
        elif f:
            partes.append(r"\s+".join(re.escape(x) for x in f.split()))
    alternativas = ([r"\b(?:" + "|".join(sorted(partes, key=len, reverse=True)) + r")\b"] if partes else []) + reglas
    return "|".join(f"(?:{a})" for a in alternativas)


@lru_cache(maxsize=1)
def roles() -> list[tuple[re.Pattern, tuple]]:
    return [(re.compile(_formas(r[3])), r) for r in ROLES]


@lru_cache(maxsize=1)
def lugares() -> list[tuple[re.Pattern, str, str | None]]:
    return [(re.compile(_formas(f)), lid, aprox) for f, lid, aprox in LEX_LUGAR]


def buscar_roles(norm: str) -> list[dict]:
    """Menciones de roles, sin solaparse (gana el tramo más largo): [{ini, fin, forma, rol, genero, mostrado, actor, ...}]."""
    candidatos = []
    for patron, r in roles():
        for m in patron.finditer(norm):
            if m.end() > m.start():
                candidatos.append((m.start(), m.end(), m.group(0), r))
    candidatos.sort(key=lambda c: (-(c[1] - c[0]), c[0]))
    tomados: list[tuple] = []
    for c in candidatos:
        if all(c[1] <= t[0] or c[0] >= t[1] for t in tomados):
            tomados.append(c)
    tomados.sort()
    salida = []
    for ini, fin, forma, (rol, genero, mostrado, _, actor, trato, peso) in tomados:
        palabra = forma.split()[-1]
        g = genero or genero_de(norm, ini, palabra, rol)
        salida.append({"ini": ini, "fin": fin, "forma": forma, "palabra": palabra, "rol": rol, "genero": g,
                       "mostrado": mostrado if genero else MOSTRADO.get((rol, g), palabra), "actor": actor,
                       "trato": trato or TRATO.get((rol, g)),
                       "peso": peso, "plural": _plural(palabra, rol)})
    return salida


def _plural(palabra: str, rol: str) -> bool:
    return palabra.endswith("s") and palabra != "miss"


def genero_de(norm: str, ini: int, palabra: str, rol: str) -> str:
    """Género de un rol sin género propio: el artículo manda («una estudiante»), luego la forma («alumna»)."""
    previa = (norm[:ini].split() or [""])[-1]
    if previa in ("una", "la", "esta", "esa", "aquella", "unas", "las", "otra", "nuestra"):
        return "f"
    if previa in ("un", "el", "este", "ese", "aquel", "unos", "los", "otro", "nuestro", "al", "del"):
        return "m"
    if palabra in FORMAS_FEM_FIJAS:
        return "f"
    if palabra in FORMAS_MASC_FIJAS:
        return GENERO_DEFECTO.get(rol, "m")
    if _FEMENINAS.search(palabra) and not palabra.endswith("ista"):
        return "f"
    return GENERO_DEFECTO.get(rol, "m")


def buscar_lugares(norm: str) -> list[tuple[int, str, str, str | None]]:
    """Todos los lugares que nombra el texto, en orden: [(posición, lugar, forma, aviso si es aproximado)].
    Interiores y aproximados siempre; exteriores de escenas/ solo tras «en/por/desde…»."""
    hallados = []
    for patron, lid, aprox in lugares() + [(re.compile(p), l, a) for p, l, a in LEX_LUGAR_EXT]:
        for m in patron.finditer(norm):
            hallados.append((m.start(), -(m.end() - m.start()), lid, m.group(0), f"{aprox[:1].upper() + aprox[1:]}." if aprox else None))
    for campo, lid, patron, nombre, _ in EG.lexico():
        if campo != "lugar":
            continue
        for m in patron.finditer(norm):
            if not _PREP_LUGAR.search(norm[: m.start()]):
                continue
            if lid in LUGARES_EXTERIOR:
                hallados.append((m.start(), -(m.end() - m.start()), lid, m.group(0), None))
            elif lid in ("mar", "rio", "lago"):
                hallados.append((m.start(), -(m.end() - m.start()), "playa", m.group(0),
                                 f"Los personajes no pueden hablar dentro del agua: se arma en la orilla ({ETIQUETA_LUGAR['playa']})."))
            elif lid == "carretera":
                hallados.append((m.start(), -(m.end() - m.start()), "calle", m.group(0), "Se arma al lado del camino, en la calle."))
    hallados.sort()
    salida, ocupado = [], []
    for ini, menos, lid, forma, aviso in hallados:
        fin = ini - menos
        if any(a < fin and ini < b for a, b in ocupado):
            continue  # «sala de reuniones» ya cubre «sala»
        ocupado.append((ini, fin))
        salida.append((ini, lid, forma, aviso))
    return salida


def buscar_lugar(norm: str) -> tuple[str | None, str | None, str | None]:
    """(lugar, forma hallada, aviso si es aproximado). Lo imposible (espacio, dentro de un bus) va primero; luego el primero nombrado."""
    for patron, aviso_lugar, motivo in [(re.compile(p), l, m) for p, l, m in LEX_LUGAR_NO]:
        m = patron.search(norm)
        if m:
            return aviso_lugar, m.group(0), motivo.capitalize() + f": se arma en {NOMBRE_LUGAR[aviso_lugar]}."
    todos_ = buscar_lugares(norm)
    return (todos_[0][1], todos_[0][2], todos_[0][3]) if todos_ else (None, None, None)


def primero(lex: list[tuple[str, str]], norm: str) -> tuple[str | None, int]:
    """El primer id del léxico que aparece en el texto y dónde."""
    mejor = None
    for patron, id_ in lex:
        m = re.search(r"\b(?:" + patron + r")\b", norm)
        if m and (mejor is None or m.start() < mejor[1]):
            mejor = (id_, m.start())
    return mejor or (None, -1)


def todos(lex: list[tuple[str, str]], norm: str) -> list[tuple[int, str]]:
    salida = []
    for patron, id_ in lex:
        for m in re.finditer(r"\b(?:" + patron + r")\b", norm):
            salida.append((m.start(), id_))
    return sorted(salida)


@lru_cache(maxsize=1)
def regla_cine() -> tuple[str, str]:
    """Expresiones para el buscador: (rol + verbo de habla, sin otro género) y (pedido explícito de cine)."""
    rol = "|".join(f"(?:{p.pattern})" for p, r in roles() if r[0] != "persona")
    sin_otro = r"^(?!.*\b(?:" + OTROS_GENEROS + r"))"
    return (sin_otro + f"(?=.*(?:{rol}))(?=.*(?:{VERBOS_HABLA}))", sin_otro + f"(?=.*(?:{EXPLICITO}))")


def con_articulo(nombre: str, genero: str, definido: bool = True) -> str:
    return EG.con_articulo(nombre, genero, definido)
