---
name: estudio-jmd
description: Instala, revisa y repara el Estudio JMD de JMD Learning (lanzador con Backlot, OpenMontage, DreamLite y videos de canciones de mímicas y karaoke) en Windows, Mac o Linux. Detecta qué falta (Python, entorno de OpenMontage, DreamLite y su modelo, ffmpeg, Node/HyperFrames, navegador, plantillas, espacio, versión) y lo corrige paso a paso, comprobando después de cada arreglo. Úsala SIEMPRE que pidan «instala el estudio», «instala DreamLite», «revisa mi instalación», «no me abre el estudio / Backlot / DreamLite», «actualiza el estudio», «no sale el video de mímicas o karaoke», o «/estudio-jmd». Sirve igual para Claude Code, DeepSeek (dsh), Codex, OpenCode, Gemini y Qwen.
---

# Estudio JMD: instalar, revisar y reparar

The student is not a programmer. Do the work yourself, explain in plain Spanish what you are doing, and never ask them to edit files by hand.

## 0. Find the launcher

The file `LANZADOR.txt` next to this skill holds the path of `lanzador.py`. Read it:

```bash
L=$(cat ~/.agents/skills/estudio-jmd/LANZADOR.txt)   # or the LANZADOR.txt in this skill's own folder
```

On Windows PowerShell: `$L = Get-Content "$HOME\.agents\skills\estudio-jmd\LANZADOR.txt"`.

If the file or the path does not exist, the studio is not installed. Go to **step 3** and install it first.

Run the launcher with the studio's own Python when it exists (`<app>/.venv/bin/python` or `<app>\.venv\Scripts\python.exe`, where `<app>` is the folder above `lanzador/`); otherwise `python3` (Mac/Linux) or `py -3` (Windows).

## 1. Check

```bash
python "$L" revisar --json
```

It prints `{"version": ..., "puntos": [{"nombre", "ok", "detalle", "arreglo"}, ...]}`. Every point with `"ok": false` comes with `arreglo`, the fix in one line. Show the student a short list: what is OK, what is missing.

## 2. Fix, one point at a time, then check again

Apply the fix for each failing point, in this order, and run `revisar --json` again after each one. Stop when everything is `ok` or when a fix needs something only the student can do (a password, an admin prompt): then say exactly what to click.

| Point | Fix |
|---|---|
| Versión del lanzador | `python "$L" actualizar` |
| Plantilla mimicas / karaoke | `python "$L" actualizar` |
| DreamLite instalado / Modelo de DreamLite | `python "$L" instalar-dreamlite` (downloads ~5 GB, needs internet and ~10 GB free; can take 20+ min: tell the student, and keep it running) |
| ffmpeg / ffprobe | Mac: `brew install ffmpeg` (if no Homebrew, install Backlot JMD, which brings its own). Windows: `winget install Gyan.FFmpeg`. Linux: `sudo apt install ffmpeg` |
| Motor de video (HyperFrames) | Install Node.js 22+ (Windows: `winget install OpenJS.NodeJS.LTS`; Mac: `brew install node`; Linux: from nodejs.org or `nvm`), or install Backlot JMD |
| Navegador para dibujar el video | `npx --yes hyperframes@0.10.6 browser ensure` |
| Fuente de la letra | Make one test video with internet on (step 4); after that it works offline |
| Entorno de OpenMontage / Backlot | Install or reinstall Backlot JMD (step 3) |
| IA para diseñar el fondo (opcional) | Nothing is required. If the student wants their own descriptions to drive the design, open the studio, press «Conectar IA» and pick a provider (DeepSeek, OpenRouter, Claude, OpenAI, Ollama on the same computer, or Claude Code already installed). Never type or print the key yourself: the student pastes it in that dialog. |
| Espacio libre | Show the biggest folders in Downloads and ask what to delete. Never delete without the student's yes |

After a winget or brew install, open a NEW terminal (or restart the launcher) so the PATH picks it up, then check again.

## 3. Install from zero

Backlot JMD brings OpenMontage, the launcher, Python, Node, ffmpeg and the browser, without touching the system:

- Mac / Linux: `curl -fsSL https://jmd-learn.online/openmontage/app/instalar.sh | bash`
- Windows (PowerShell): `irm https://jmd-learn.online/openmontage/app/instalar.ps1 | iex`

Then run `python "$L" accesos` so the **Estudio JMD** icon appears on the Desktop and in the apps menu, and `python "$L" instalar-dreamlite` for images.

## 4. Prove it works

```bash
python "$L" probar
```

It makes a 10-second karaoke video from the bundled example and prints its path. If it fails, read the last lines it prints, fix that, and try again.

## 5. Tell the student

Finish with three lines: what was wrong, what you fixed, and how to open the studio: **double-click the «Estudio JMD» icon** (Desktop, Applications or Start menu). Never leave them with a terminal command to remember.

## Rules

- Never print or ask for API keys. DreamLite, mímicas and karaoke need none.
- Never delete the student's videos (`lanzador/proyectos/`) or projects.
- Never use `sudo` on Mac or Windows. On Linux only for `apt install`, and say so first.
- If something fails twice the same way, stop and report the exact error line instead of looping.
