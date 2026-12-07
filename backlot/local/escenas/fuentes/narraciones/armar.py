"""Arma backlot/local/escenas/datos/narraciones.json a partir de parte*.txt (formato «@ accion lugar» + «L1 | L2 | L3»)."""
import json, pathlib, sys
AQUI = pathlib.Path(__file__).parent
DESTINO = pathlib.Path.home() / "Downloads/OpenMontage/backlot/local/escenas/datos/narraciones.json"
grupos, actual = [], None
for parte in sorted(AQUI.glob("parte*.txt")):
    for n, linea in enumerate(parte.read_text(encoding="utf-8").splitlines(), 1):
        linea = linea.strip()
        if not linea:
            continue
        if linea.startswith("@"):
            _, accion, lugar = linea.split()
            actual = {"accion": accion, "lugares": [lugar], "variantes": []}
            grupos.append(actual)
            continue
        trozos = [t.strip() for t in linea.split("|")]
        if len(trozos) != 3 or actual is None:
            sys.exit(f"{parte.name}:{n}: se esperaban 3 líneas separadas por |: {linea!r}")
        actual["variantes"].append(trozos)
DESTINO.parent.mkdir(parents=True, exist_ok=True)
with DESTINO.open("w", encoding="utf-8") as f:
    f.write('{"version": 1, "grupos": [\n')
    for i, g in enumerate(grupos):
        f.write("  " + json.dumps(g, ensure_ascii=False) + ("," if i < len(grupos) - 1 else "") + "\n")
    f.write("]}\n")
print(f"{len(grupos)} grupos, {sum(len(g['variantes']) for g in grupos)} variantes -> {DESTINO}")
