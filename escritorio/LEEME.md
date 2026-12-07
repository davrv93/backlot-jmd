# Backlot JMD para escritorio (macOS, Windows y Linux)

Backlot es el estudio de video del curso «Crea contenido con OpenMontage» de JMD Learning. Este paquete lo instala
completo en una computadora personal: las plantillas, las escenas en 3D, la voz, la música, el render y el tablero de
producción con su agente.

## Instalar

**macOS o Linux**, en Terminal:

```bash
curl -fsSL https://jmd-learn.online/openmontage/app/instalar.sh | bash
```

**Windows 10 u 11**, en PowerShell:

```powershell
irm https://jmd-learn.online/openmontage/app/instalar.ps1 | iex
```

La instalación necesita unos 3 GB libres e internet. Tarda entre 5 y 15 minutos. Todo queda en una carpeta de tu
usuario (`~/BacklotJMD` o `%LOCALAPPDATA%\BacklotJMD`) y no pide permisos de administrador.

Volver a correr el mismo comando actualiza o repara. Tus videos (`app/projects`) y tus claves (`app/.env`) se conservan.
Para desinstalar, borra esa carpeta y el acceso «Backlot JMD».

| Opción | macOS y Linux | Windows |
|---|---|---|
| Sin el agente (ahorra unos 600 MB) | `… \| bash -s -- --sin-agente` | `$env:BACKLOT_SIN_AGENTE = "1"` antes del comando |
| Otra carpeta | `BACKLOT_RAIZ=/ruta` antes de `bash` | `$env:BACKLOT_RAIZ = "D:\ruta"` |
| Desde un paquete ya descargado | `BACKLOT_PAQUETE=/ruta/backlot-jmd-….tar.gz` | `$env:BACKLOT_PAQUETE = "C:\ruta\…tar.gz"` |

## Usar

Abre «Backlot JMD» (Aplicaciones en macOS; Escritorio o menú Inicio en Windows). El estudio se abre en tu navegador,
en `http://127.0.0.1:4750/`. Solo responde a tu propia computadora.

Hay tres formas de crear, y la página **Claves y guía** del estudio las explica:

| Quiero… | Clave |
|---|---|
| Un video con plantillas, escenas en 3D, voz y música hechas en mi computadora («Local · sin IA») | Ninguna |
| Que la IA escriba el guion en Local | DeepSeek |
| Una producción por etapas: un agente trabaja cada fase y tú la apruebas | DeepSeek, o tu proveedor |
| Clips de video realista (Veo y otros) | OpenRouter |
| Música con Lyria, voces o imágenes generadas | OpenRouter |

- La clave de DeepSeek se crea en <https://platform.deepseek.com/api_keys>. Paga al agente (DeepSeek Harness, que
  viene incluido) cada vez que trabaja una etapa.
- La clave de OpenRouter se crea en <https://openrouter.ai/keys>. Cada modelo muestra su precio antes de elegirlo. El
  agente dice cuántos archivos va a generar y el total, y espera tu sí antes de gastar.
- Las dos se pegan en «Claves y guía». Se guardan en tu computadora y no se envían a ningún otro lugar.

## Comandos

En macOS y Linux el comando es `~/BacklotJMD/backlot`. En Windows es `%LOCALAPPDATA%\BacklotJMD\Backlot.cmd`.

| Comando | Qué hace |
|---|---|
| `backlot` | Arranca el estudio si hace falta y lo abre en el navegador |
| `backlot parar` | Detiene el estudio y su agente |
| `backlot estado` | Dice si está corriendo y en qué dirección |
| `backlot comprobar` | Revisa cada pieza que el estudio necesita |
| `backlot probar-render` | Hace un video corto de prueba con las plantillas (cerca de un minuto) |
| `backlot servir` | Corre en esa ventana con el registro a la vista, para buscar un problema |

Si algo falla, el registro está en `registro.log`, dentro de la carpeta de instalación.

## Qué instala y de dónde

| Pieza | Versión | Origen |
|---|---|---|
| Backlot y OpenMontage | la de `empaque/VERSION` | este paquete |
| uv y Python 3.12 | uv 0.13.10 | github.com/astral-sh/uv |
| Paquetes de Python | fijados en `empaque/requisitos.txt` | PyPI |
| Node.js | 24.22.2 | nodejs.org |
| HyperFrames (render), ffmpeg y ffprobe | hyperframes 0.9.75, ffmpeg-static 5.3.0, ffprobe-static 3.1.0 | npm |
| chrome-headless-shell | la que pide HyperFrames | la baja HyperFrames |
| Voces de Piper `es_MX-claude-high` y `es_AR-daniela-high` | piper-voices v1.0.0 | huggingface.co/rhasspy |
| multilingual-e5-small (int8, ONNX) | revisión fija | huggingface.co/Xenova |
| DeepSeek Harness | 0.2.1-rc.3 | npm, `@deepseek-ai/dsh` |

Las descargas de uv, Node.js, la aplicación y los modelos se comprueban con su huella SHA-256.

**Tipografías del anuncio editorial.** La plantilla usa Didot y Futura, que son de Apple y no viajan en el paquete.
En macOS el instalador las copia del propio sistema. En Windows y Linux pone Bodoni Moda y Jost (licencia SIL OFL,
en `empaque/fuentes-libres/`), así que ese anuncio se ve parecido pero no idéntico.

## Lo que esta versión no trae

- **Corte de voz con whisper.** La voz de Gemini se corta por escena con las pausas, no palabra por palabra. Las voces
  de Piper no lo necesitan.
- **Otros proveedores de generación.** El archivo `.env` nuevo fija OpenRouter como único proveedor
  (`OPENMONTAGE_SOLO_PROVEEDOR=openrouter`). Quien quiera usar las demás herramientas de OpenMontage puede quitar esa
  línea y poner sus claves en `app/.env`.

## Reconstruir el paquete

`empaque/construir.sh` arma el `.tar.gz` desde una copia de trabajo de OpenMontage: toma lo que git considera del
proyecto, quita lo que no se puede redistribuir, busca claves y falla si encuentra alguna.

## Licencia

OpenMontage y Backlot se distribuyen bajo AGPL-3.0 (archivo `LICENSE`). Este paquete es el código fuente completo de
lo que se instala.
