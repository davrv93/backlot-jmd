# Backlot JMD · Estudio JMD

Fork of [OpenMontage](https://github.com/calesthio/OpenMontage) (AGPL-3.0) maintained by JMD Learning.
It bundles the Backlot web app, the Estudio JMD launcher and the desktop packaging for Windows, Mac and Linux.

## What is added on top of OpenMontage

| Folder | Contents |
|---|---|
| `backlot/` | Backlot with the student web app (`backlot/local/`), the agent panel, API keys and usage limits |
| `lanzador/` | Estudio JMD launcher (http://127.0.0.1:4790): song videos (mímicas and karaoke), backgrounds with FLUX.2 klein or DreamLite, scene design with AI, 5-second animated clips with H3 UltraLite, and the queue worker |
| `lanzador/letra_auto.py` | Detects the lyrics of a song and their timing (whisper.cpp), and lets the connected AI correct misheard words |
| `escritorio/` | Desktop installer packaging (`construir.sh`, `instalar.sh`, `instalar.ps1`) |
| `tools/` | OpenRouter tools for text, music, voice and video |

## Run the launcher

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python lanzador/lanzador.py        # Windows: lanzador\iniciar.bat
```

It needs ffmpeg and Node (for HyperFrames). The image models (FLUX.2 klein, DreamLite) and H3 are downloaded separately.
DreamLite weights are CC BY-NC 4.0: do not use them for commercial work.

## License

AGPL-3.0, same as OpenMontage. See `LICENSE`.
