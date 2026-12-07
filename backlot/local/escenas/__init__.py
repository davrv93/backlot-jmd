"""Escenas animadas de Backlot Local: actor × acción × lugar × momento × cámara, sin IA de pago.

- gramatica.py: ids fijos (ESCENAS.md), léxico del Perú, clases y tablas de compatibilidad.
- parser.py:    texto → tupla (reglas primero, luego vecinos sobre datos/frases.jsonl).
- grafo.py:     grafo de escena: varios actores, rasgos, objetos, relaciones, luces, hora y clima.
- rasgos.py:    rasgos de las personas por partes (edad, barba, pelo, tocado, ropa…) y oficios.
- objetos.py:   catálogo de objetos sueltos y su búsqueda (reglas, luego significado).
- narracion.py: líneas de datos/narraciones.json con sus marcas llenas.
- compilar.py:  valida los datos, cuenta combinaciones, arma el índice y mide el parser.

Este archivo no importa nada a propósito: buscador.py usa gramatica.py al cargar y
parser.py depende de buscador.py (por caracteristicas.py).
"""
