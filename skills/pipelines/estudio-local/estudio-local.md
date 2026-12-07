# estudio-local — Backlot Local

Pipeline sin IA de pago. No lo orquesta un agente: lo corre `backlot/local/armado.py`.

- Crear y renderizar: `python -m backlot.local "<pedido>"` o la página `/local` de Backlot.
- Solo analizar (idea, parámetros, guion): `python -m backlot.local --analizar "<pedido>"`.
- Re-render de un proyecto: `python -m backlot.local --renderizar <id>`.

Si un agente recibe un proyecto `estudio-local`:

1. Edita `artifacts/plan_local.json` (textos, voz, visuales); no toques `hyperframes/index.html` a mano.
2. Re-renderiza con `--renderizar`.
3. No generes imágenes ni video con proveedores: los visuales son p5 y three.js.

Las etapas no piden aprobación: la persona revisa el guion en la página antes de renderizar.
Fechas u horas en el texto: respeta el sábado bíblico (de la puesta del sol del viernes a la del sábado, hora de Lima). `reglas.aviso_sabado` lo detecta.
