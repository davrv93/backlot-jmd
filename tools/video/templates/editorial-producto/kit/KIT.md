# Kit de productos 3D del anuncio editorial

Este kit sirve para que el anuncio editorial (`pro-editorial` en Backlot Local) funcione **sin fotos y sin internet**.
Cada marca de ejemplo trae dos cosas, ya renderizadas con three.js:

- su producto modelado en 3D;
- tres fondos abstractos pintados con su gama de colores.

## Qué hay

- `marcas.json` tiene **20 marcas ficticias**, repartidas en 5 perfumes, 5 televisores, 5 celulares, 3 software y 2 ERP.
  - Cada marca trae su forma, sus colores, las cuatro palabras, las frases y el precio.
  - No se usan nombres, logos ni diseños de marcas reales.
- `productos.js` arma cada tipo de producto en three.js:
  - perfume: vidrio, líquido, etiqueta con la marca y tapa de esfera, cubo o cilindro;
  - televisor;
  - celular;
  - laptop o monitor con un tablero de datos en pantalla.
- `fondos.js` tiene 10 estilos de fondo abstracto: seda, cromo, vidrio, túnel, mármol, neón, ventana, bauhaus, dunas y pedestal.
  - El piso de cada fondo se junta con la pared en la misma altura donde apoyaba el frasco original.
- `estudio.html` es la página que carga los dos módulos. Usa three.js y las fuentes locales.
- `<id>/` guarda lo prerenderizado de cada marca:
  - `producto-{cromo,luna,luz}.png`: el producto con fondo transparente;
  - `frasco-*.png`: el mismo producto ya recortado y a escala;
  - `fondo-*.jpg`: los tres fondos;
  - `capas.json`: dónde va el producto en cada plano;
  - `fondos.json`: qué estilo de fondo tocó a cada plano.

## Volver a prerenderizar

Primero levanta Backlot Local en `:4799`. Después corre:

```bash
PW=<ruta a playwright> node prerender.cjs [id ...]   # productos
PW=<ruta a playwright> node fondos.cjs [id ...]      # fondos
```

Por último, desde Python, ejecuta `backlot.local.editorial.colocar_kit(id)`. Esa función ubica el producto en cada plano y escribe `capas.json`.

Una marca nueva es una entrada más en `marcas.json`. Con el campo `"fondos": [...]` eliges los tres estilos de fondo.

## En el video

- `motor.js` toma estos datos de `window.__CAPAS_9PM`. De ahí salen la imagen del producto, el fondo y su posición en cada plano.
- El fondo se tiñe con el campo `grado` de la marca. Como los fondos ya vienen en su color, el tinte se aplica suave.
- El fondo del plano luz no trae la caja de 9PM, así que el motor apaga esa zona con `sin_caja`.
- El color de los títulos del plano cromo se adapta a la luminosidad del fondo.
