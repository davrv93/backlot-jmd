"""Backlot Local desde la terminal.

    python -m backlot.local "tutorial de cómo preparar ceviche en 5 pasos, vertical"
    python -m backlot.local "…" --idea tut-receta --voz piper --sin-render
    python -m backlot.local --analizar "mímica de animales"     # solo muestra la idea y el guion
    python -m backlot.local --renderizar local-20261120-161015  # re-render de un proyecto
"""

from __future__ import annotations

import argparse
import json
import os
import sys

from backlot.local import armado


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="backlot.local", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("texto", nargs="?", help="el pedido, como lo dirías")
    ap.add_argument("--idea", help="id del catálogo (si no, la elige el buscador)")
    ap.add_argument("--voz", choices=["auto", "gemini", "piper", "say", "no"], help="motor de voz")
    ap.add_argument("--formato", choices=["vertical", "horizontal", "cuadrado"])
    ap.add_argument("--analizar", action="store_true", help="no crea nada: muestra la idea y el guion")
    ap.add_argument("--sin-render", action="store_true")
    ap.add_argument("--renderizar", metavar="PROYECTO", help="renderiza un proyecto local existente")
    a = ap.parse_args(argv)

    if a.renderizar:
        e = armado.renderizar_ya(a.renderizar)
        print(json.dumps(e, ensure_ascii=False, indent=1))
        return 0 if e.get("fase") == "listo" else 1
    if not a.texto:
        ap.print_help()
        return 2
    if a.analizar:
        r = armado.analizar(a.texto, a.idea)
        print(f"Idea: {r['elegida']} (confianza {r['confianza']:.0%}{'' if r['seguro'] else ', DUDOSA'})")
        for x in r["ranking"][:5]:
            print(f"  {x['puntaje']:.3f}  {x['id']:<22} {', '.join(x['motivos'])}")
        print("Parámetros:", json.dumps(r["parametros"], ensure_ascii=False))
        for aviso in r["avisos"]:
            print("⚠", aviso)
        for e in r["plan"]["escenas"]:
            print(f"  {e['inicio']:6.1f}s {e['tipo']:<10} {e.get('tres') or e.get('p5') or '':<11} {guion_texto(e)}")
        return 0
    ajustes: dict = {}
    if a.voz:
        ajustes["voz"] = {"activa": a.voz != "no", "motor": "auto" if a.voz == "no" else a.voz}
    if a.formato:
        ajustes["formato"] = a.formato
    pid = armado.crear(a.texto, a.idea, ajustes)
    print("Proyecto:", pid)
    if a.sin_render:
        return 0
    e = armado.renderizar_ya(pid)
    print(e.get("mensaje"))
    if e.get("mp4"):
        print(f"MP4: projects/{pid}/{e['mp4']}  ·  tablero: http://127.0.0.1:{os.environ.get('BACKLOT_PORT', '4799')}/p/{pid}")
    for n in e.get("notas") or []:
        print("·", n)
    return 0 if e.get("fase") == "listo" else 1


def guion_texto(e: dict) -> str:
    t = e["textos"]
    s = t.get("titulo") or t.get("texto") or t.get("palabra") or t.get("pregunta") or " / ".join(t.get("lineas") or [])
    return armado.guion.plano(str(s))[:70]


if __name__ == "__main__":
    sys.exit(main())
