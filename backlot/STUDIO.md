# Backlot Studio

La biblioteca y el tablero comparten una UI de estudio cinematográfico: superficies neutras,
controles de sistema, acento rojo para revisión y temas claro/oscuro. La composición del tablero
se inspira en el showcase de Backlot OS; los datos y acciones pertenecen a OpenMontage.

- Biblioteca: búsqueda, filtros de revisión/video, orden por nombre/actividad y vistas previas reales.
- Producción: etapas a la izquierda, visor y storyboard al centro, revisión y actividad a la derecha.
- Cada plano con video permite buscar su instante sin iniciar la reproducción.
- Nuevo video prepara un pedido; «Crear con el agente» crea la producción, se lo entrega al agente y abre su tablero.
- Cada producción lleva abajo la barra del agente (`ui/agente-barra.js`): estado, conversación y mensajes. Vive fuera de `#app`, así que los repintados del tablero no la tocan.
- Aprobar, pedir cambios y detener conservan el protocolo de respuestas existente.

`ui/studio.css` define los tokens y adaptaciones; `ui/studio.js` contiene iconos, tema y movimiento.
GSAP 3.15.1 se sirve desde `ui/vendor/`, reutilizado de la dependencia local ya instalada.
Se respeta movimiento reducido, incluso si la preferencia cambia durante una transición.
El tema elegido se conserva en almacenamiento local; sin una elección previa, el estudio abre oscuro.
No hay animaciones decorativas continuas ni fuentes de red.

Los archivos se sirven directamente: recarga la página para ver cambios; no hace falta renderizar
videos ni reiniciar producciones. La API y las reglas de aprobación no se modifican.

## Verificación

Con pytest, Playwright, Chrome y opcionalmente FFmpeg disponibles en un entorno del proyecto:

```bash
python -m pytest tests/backlot/test_studio_ui.py
```

Las pruebas interceptan las solicitudes con proyectos y APIs simulados. No modifican proyectos,
no envían aprobaciones y no llaman a proveedores. Comprueban búsqueda, filtros, guía, temas,
movimiento reducido, revisión, navegación por planos y anchos de 360 a 1440 px.

## Fichas de etapa

Cada etapa abre su documento en el área central, con campos de solo lectura creados
desde el JSON original. Secciones, listas y objetos se recorren con pestañas y selectores;
los documentos personalizados declarados en `produces` usan el mismo renderizador.
La vista JSON conserva todos los valores originales. No existe un botón de guardado
ni se reescriben archivos o checkpoints.

El proyecto abre la etapa pendiente de revisión o en curso; `?stage=script` permite
compartir una etapa concreta. «Visor y storyboard» conserva la vista audiovisual.
En escritorio, cada columna usa su propio desplazamiento dentro de la ventana.
En móvil hay accesos directos entre contenido y revisión. Las acciones de aprobación
indican siempre la etapa pendiente real, aunque se esté leyendo otra etapa.

La presentación de campos vive en `ui/artifact-form.js`. Sus selecciones y posiciones
de lectura se conservan durante el uso de la interfaz; no cambian los artefactos.
