# Semillas del recetario de Backlot Local

Una **semilla** es una situación concreta de video, con su contenido completo y listo para pantalla. El compilador combina cada semilla con contextos (para quién, para qué, dónde, tono), y así cada categoría pasa de 1000 escenarios precocidos. El índice de embeddings los encuentra al vuelo, sin IA.

Archivo: `backlot/local/recetario/semillas/<categoria>.json` con esta forma:

```json
{"categoria": "tutorial", "semillas": [ { ... }, { ... } ]}
```

Validar: `.venv/bin/python -m backlot.local.recetario.validar <categoria>` (debe decir OK).

## Campos comunes (todas)

| campo | qué es |
|---|---|
| `id` | minúsculas-con-guiones, único, ≤60 |
| `idea` | id de una idea del catálogo **de esa categoría** (ver lista abajo). Cubre TODAS las ideas de la categoría. |
| `titulo` | título en pantalla, concreto, ≤60. Ej.: «Ceviche clásico en 5 pasos» |
| `tema` | el tema en pocas palabras, ≤60. Ej.: «ceviche clásico» |
| `descripcion` | una línea que explica la situación, ≤160 (sirve para el buscador) |
| `claves` | sinónimos y palabras con que alguien lo pediría, separadas por espacios, ≤220. Puedes incluir algunas en inglés |
| `paleta` (opcional) | papel, noche, neon, selva, mar, dulce, teatro, tecno, oro, pastel, limon, sobrio |
| `musica` (opcional) | alegre, pop, epico, calma, misterio, romantico, urbano, infantil, cuna, suspenso, coral, drama, andino |
| `formato` (opcional) | vertical u horizontal |

## Campos según la familia de la idea

- **tutorial**: `pasos` (3–7 × «Título|texto»; título ≤28, texto ≤120) y `cierre` (≤60).
- **top**: `items` (2–10 × «Título|texto»; título ≤32, texto ≤120) y `cierre` (≤60).
- **mimica**: `palabras` (4–8 × `[palabra ≤28, pose]`). Poses: saludar, correr, nadar, cocinar, bailar, pensar, manejar, pescar, dormir, comer, volar, levantar, actuar. En `mim-emociones` el segundo valor es una emoción: feliz, triste, sorpresa, enojo, miedo, risa.
- **cancion**: `estrofas` (1–2 × 4 versos ≤50) y `coro` (2 versos ≤50). **Letras originales**, con rima y ritmo; nada copiado de canciones existentes.
- **novela**: `personajes` [A, B] (nombres ≤18), `lugar` (≤40), `narracion` (≤150), `dialogos` (4–8 × `["A"|"B", línea ≤90]`) y `giro` (≤120, el cliffhanger).
- **cuento**: `partes` (3–6 × `[texto ≤150, visual]`) y `moraleja` (≤90). Visuales p5: particulas, bokeh, confeti, ondas, barras, notas, muneco, telon, reloj, lluvia, estrellas, ciudad, bosque, mar, grafico, flujo, papel, corazones, codigo, mapa, cuadricula, rayos, carita.
- **render**: `objeto` (uno de: avion, auto, barco, cohete, dron, arbol, taza, celular, laptop, pelota, trofeo, guitarra, robot, flor, edificio, foco, silla, reloj, corazon, estrella, regalo, helado, hamburguesa, libro, lata, caja, casa, botella, planeta, joya, podio, ciudad, logo), `aspecto` (texto libre ≤80 con color, material y entorno, p. ej. «roja de madera en el campo» o «dorado de noche»; puede ir vacío) y `rasgos` (2–4 × «Título|texto»; título ≤26, texto ≤70).
- **promo**: `gancho` (≤50), `beneficios` (3–4 frases ≤40) y `cta` (≤30).
- **datos**: `cifras` (2–4 × `[número, prefijo, sufijo, etiqueta ≤30]`), p. ej. `[1250, "", "", "clientes atendidos"]` o `[48.5, "S/ ", " mil", "en ventas"]`. Usa cifras de ejemplo verosímiles: son plantillas que la persona ajusta.
- **quiz**: `preguntas` (3–6 × `[pregunta ≤90, [2–4 opciones ≤30], índice de la correcta]`). **Solo hechos comprobados y estables**: si dudas de un dato, no lo uses. El índice empieza en 0. Varía la posición de la correcta.
- **frase**: `lineas` (1–4, ≤80 cada una) y `autor` (≤40, puede ir vacío). Frases propias; si es una cita real, que sea de dominio público y bien atribuida (o un versículo bíblico con su referencia).

Las ideas `edu-comparacion`, `edu-mitos`, `edu-glosario`, `pro-antes-despues`, `pro-menu` y `fra-presentacion` son familia **top**. `pro-testimonio` es familia **frase**. El resto sigue su categoría.

## Estilo (obligatorio)

- Español del Perú, tuteo, claro y concreto. Contenido útil de verdad: pasos que funcionan, consejos que sirven, datos correctos.
- Variedad real: no repitas la misma situación con otras palabras. Cubre temas de la vida cotidiana, trabajo, estudio, negocio, salud y bienestar, hogar, cocina peruana, viajes por el Perú, tecnología, familia, fe, deporte, naturaleza, fiestas.
- **Prohibido**:
  - marcas comerciales y nombres de personas reales o famosas;
  - la palabra «principiantes»;
  - fechas o días con hora;
  - contenido LGBT;
  - terror, fantasmas, brujas, hechizos, espíritus, duendes, ídolos o dioses andinos (Inti, Wiracocha, Pachamama, apus…); los relatos de misterio terminan con explicación natural y los cuentos de origen son fábulas de la naturaleza;
  - platos de cerdo (chicharrón, lechón, jamón, butifarra, tocino…), mariscos y alcohol: usa pescado, pollo o res;
  - política;
  - violencia explícita;
  - consejos médicos riesgosos (en salud: generales y prudentes, «consulta a un profesional»).
- Nada de «ya pe» ni jerga ofensiva.
- Las películas o series en mímica son genéricas («Película de piratas»), nunca títulos reales.

## Ejemplos

```json
{"id": "ceviche-clasico-5-pasos", "idea": "tut-receta", "titulo": "Ceviche clásico en 5 pasos", "tema": "ceviche clásico",
 "descripcion": "Receta peruana de ceviche de pescado con limón, cebolla y ají, explicada paso a paso", "claves": "ceviche pescado limón cebiche receta peruana marisco",
 "musica": "alegre", "pasos": ["Elige pescado fresco|Corvina o lenguado del día, firme y sin olor fuerte.", "Corta en cubos|Trozos de dos centímetros, parejos.",
 "Sazona|Sal, ají limo picado y un poco de ajo.", "Agrega limón|Exprime al momento y mezcla con cuidado.", "Sirve al toque|Con cebolla, camote y choclo."], "cierre": "¡Buen provecho!"}

{"id": "mimica-oficios-del-mercado", "idea": "mim-profesiones", "titulo": "Oficios del mercado", "tema": "oficios del mercado",
 "descripcion": "Mímica con los oficios que ves en un mercado peruano", "claves": "mímica oficios mercado trabajos adivinar charadas",
 "palabras": [["Carnicero", "cocinar"], ["Vendedora de frutas", "saludar"], ["Cargador", "levantar"], ["Pescador", "pescar"], ["Mototaxista", "manejar"]]}

{"id": "avion-rojo-en-el-campo", "idea": "ren-producto", "titulo": "Avión rojo en el campo", "tema": "avión rojo",
 "descripcion": "Un avión rojo girando sobre un prado verde", "claves": "avión avioneta aeroplano rojo campo airplane",
 "objeto": "avion", "aspecto": "rojo en el campo", "rasgos": ["Listo para despegar|Diseño aerodinámico.", "Vuela lejos|Ideal para viajes largos."]}
```
