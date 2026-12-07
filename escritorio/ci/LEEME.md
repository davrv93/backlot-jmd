# Prueba automática del instalador (Windows y macOS)

`probar.yml` instala Backlot JMD en computadoras limpias de GitHub Actions (Windows, macOS con chip de Apple y macOS
Intel), comprueba cada pieza, hace videos de prueba y arranca el estudio y el agente. `prueba_ci.py` es la parte que
corre dentro de la instalación.

Para usarla hace falta un repositorio en GitHub (puede ser privado) con:

1. El contenido de esta carpeta en la raíz, más `instalar.sh` e `instalar.ps1`.
2. Una release llamada `paquete` con el `.tar.gz` de `dist/`:
   `gh release create paquete dist/backlot-jmd-*.tar.gz --notes "paquete de prueba"`
3. Opcional: una carpeta `parche/` con archivos que deban ir encima del paquete (para probar un arreglo sin volver a
   subir los 180 MB).

Se lanza con `gh workflow run probar-instalador` y deja los videos y el registro como artefactos.

`prueba_ci.py` también corre en una instalación local, con una carpeta personal desechable para no tocar tus claves:

    HOME=/ruta/vacia PRUEBA_HOME_DESECHABLE=1 ~/BacklotJMD/backlot entorno ~/BacklotJMD/app/.venv/bin/python ci/prueba_ci.py
