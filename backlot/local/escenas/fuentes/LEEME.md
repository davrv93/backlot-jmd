# Sources for the scene data

The files in `../datos/` are generated from these scripts. Edit here, then regenerate:

- **corpus/**: `python3 generar.py` writes `datos/frases.jsonl` (10 884 phrases, fixed seed).
  - `generar.py` uses `lexico.py` for the vocabulary and coherence tables, and `verbos.py` for conjugations per action.
  - `prueba_*.txt` hold the 680 test phrases written by hand, one per line as `texto | actor | accion | lugar | momento | camara`.
  - `python3 armar_prueba.py` turns them into `datos/frases_prueba.jsonl`.
  - `python3 -I verificar.py` checks both files.
- **narraciones/**: edit `parte*.txt`, run `python3 armar.py` (it writes `datos/narraciones.json`), then run `python3 -I verificar.py`.

After any change, run `.venv/bin/python -m backlot.local.escenas.compilar` from the repo root. It validates the data, rebuilds the index and prints the parser accuracy.
