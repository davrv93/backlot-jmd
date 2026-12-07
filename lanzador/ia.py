"""Proveedor de IA del Estudio JMD: conectar, probar y diseñar la escena de un video a partir de una descripción.

La IA solo escribe texto (un JSON con el diseño). Las imágenes las dibuja DreamLite en la propia computadora.
Las claves nunca salen hacia la página: solo se informa si hay una y sus últimos 4 caracteres.

Dónde se guardan las claves:
- DeepSeek y OpenRouter: en los mismos archivos que Backlot («Claves y guía»), para escribirlas una sola vez
  y que el agente de OpenMontage también quede conectado.
- Claude, OpenAI y «otro»: en ~/.config/estudio-jmd/ia.env (permiso 600).
Sin proveedor, `disenar` usa temas incluidos y palabras clave: funciona sin internet.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
CONF = Path.home() / ".config" / "estudio-jmd"
ELECCION = CONF / "ia.json"
CLAVES = CONF / "ia.env"
BACKLOT_CONF = Path.home() / ".config" / "backlot-local"
_CLAVE = re.compile(r"^[A-Za-z0-9._\-]{16,300}$")

# id → nombre, variable de la clave, modelo por omisión, URL, formato
PROVEEDORES = {
    "deepseek":   ("DeepSeek", "DEEPSEEK_API_KEY", "deepseek-chat", "https://api.deepseek.com/v1/chat/completions", "openai"),
    "openrouter": ("OpenRouter", "OPENROUTER_API_KEY", "deepseek/deepseek-chat", "https://openrouter.ai/api/v1/chat/completions", "openai"),
    "claude":     ("Claude (Anthropic)", "ANTHROPIC_API_KEY", "claude-haiku-5-5", "https://api.anthropic.com/v1/messages", "anthropic"),
    "openai":     ("OpenAI", "OPENAI_API_KEY", "gpt-4.1-mini", "https://api.openai.com/v1/chat/completions", "openai"),
    "claude_pc":  ("Claude Code de esta computadora", "", "haiku", "", "claude_cli"),
    "ollama":     ("Ollama en esta computadora", "", "", "http://127.0.0.1:11434/v1/chat/completions", "openai"),
    "otro":       ("Otro compatible con OpenAI", "IA_OTRO_API_KEY", "", "", "openai"),
}


# ---------------------------------------------------------------- archivos de claves

def _escribir(ruta: Path, texto: str) -> None:
    ruta.parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(ruta, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(texto)
    try:
        os.chmod(ruta, 0o600)
    except OSError:
        pass


def _leer(ruta: Path, variable: str) -> str | None:
    try:
        for linea in ruta.read_text(encoding="utf-8", errors="ignore").splitlines():
            n, _, v = linea.strip().partition("=")
            if n.strip() == variable:
                return v.split(" #")[0].strip().strip("'\"") or None
    except OSError:
        pass
    return None


def _poner(ruta: Path, variable: str, valor: str | None) -> None:
    try:
        lineas = ruta.read_text(encoding="utf-8", errors="ignore").splitlines()
    except OSError:
        lineas = []
    lineas = [l for l in lineas if l.strip().partition("=")[0].strip() != variable]
    if valor:
        lineas.append(f"{variable}={valor}")
    _escribir(ruta, "\n".join(lineas) + "\n")


def _backlot_claves():
    """El módulo de claves de Backlot, si este lanzador vive junto a OpenMontage."""
    try:
        sys.path.insert(0, str(AQUI.parent))
        from backlot import claves  # type: ignore
        return claves
    except Exception:  # noqa: BLE001
        return None


def _clave(prov: str) -> str | None:
    var = PROVEEDORES[prov][1]
    if not var:
        return None
    if prov == "deepseek":
        v = _leer(BACKLOT_CONF / "deepseek.env", var)
    elif prov == "openrouter":
        v = _leer(AQUI.parent / ".env", var)
    else:
        v = None
    return v or _leer(CLAVES, var) or os.environ.get(var) or None


def _eleccion() -> dict:
    try:
        return json.loads(ELECCION.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _ollama_modelos() -> list[str]:
    try:
        with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=1.5) as r:
            return [m["name"] for m in json.loads(r.read()).get("models", [])]
    except Exception:  # noqa: BLE001
        return []


def _claude_cli() -> str | None:
    return shutil.which("claude") or (shutil.which("claude.cmd") if os.name == "nt" else None)


def activo() -> dict | None:
    """El proveedor que se usará: el elegido, o el primero que tenga clave (o Ollama encendido)."""
    e = _eleccion()
    orden = ([e["proveedor"]] if e.get("proveedor") in PROVEEDORES else []) + [p for p in PROVEEDORES if p != e.get("proveedor")]
    for p in orden:
        nombre, var, modelo, url, formato = PROVEEDORES[p]
        mismo = p == e.get("proveedor")
        modelo = (e.get("modelo") if mismo else "") or modelo
        url = (e.get("base") if mismo and p == "otro" else "") or url
        if p == "claude_pc":
            if mismo and _claude_cli():
                return {"id": p, "nombre": nombre, "modelo": modelo or "haiku", "url": "", "formato": formato, "clave": None}
            continue
        if p == "ollama":
            ms = _ollama_modelos()
            if not ms or (not mismo and e.get("proveedor")):
                continue
            modelo = modelo if modelo in ms else ms[0]
            return {"id": p, "nombre": nombre, "modelo": modelo, "url": url, "formato": formato, "clave": None}
        if p == "otro" and not url:
            continue
        clave = _clave(p)
        if clave:
            return {"id": p, "nombre": nombre, "modelo": modelo, "url": url, "formato": formato, "clave": clave}
    return None


def estado() -> dict:
    a = activo()
    return {
        "conectado": bool(a),
        "proveedor": a["id"] if a else None,
        "nombre": a["nombre"] if a else None,
        "modelo": a["modelo"] if a else None,
        "final": (a["clave"][-4:] if a and a["clave"] else ""),
        "opciones": [{"id": k, "nombre": v[0], "modelo": v[2], "pide_clave": bool(v[1]),
                      "tiene_clave": bool(_clave(k)) if v[1] else bool(_ollama_modelos()) if k == "ollama" else bool(_claude_cli()) if k == "claude_pc" else False}
                     for k, v in PROVEEDORES.items()],
        "ollama_modelos": _ollama_modelos(),
    }


def conectar(datos: dict) -> dict:
    p = datos.get("proveedor")
    if p not in PROVEEDORES:
        return {"ok": False, "error": "Elige un proveedor."}
    clave = (datos.get("clave") or "").strip()
    modelo = (datos.get("modelo") or "").strip()[:120]
    base = (datos.get("base") or "").strip()
    var = PROVEEDORES[p][1]
    if clave and not _CLAVE.match(clave):
        return {"ok": False, "error": "Esa clave no tiene el formato esperado. Cópiala completa, sin espacios."}
    if p == "otro":
        if not re.match(r"^https?://[A-Za-z0-9.\-]+(:\d{2,5})?(/[A-Za-z0-9._~/\-]*)?$", base):
            return {"ok": False, "error": "Escribe la dirección completa, por ejemplo https://mi-servidor/v1/chat/completions"}
        if not modelo:
            return {"ok": False, "error": "Escribe el nombre del modelo."}
    if clave and var:
        bk = _backlot_claves()
        try:
            if p == "deepseek" and bk:
                bk.guardar_deepseek(clave)
            elif p == "openrouter" and bk:
                bk.guardar_openrouter(clave)
            else:
                raise RuntimeError
        except Exception:  # noqa: BLE001  sin Backlot: archivo propio
            _poner(CLAVES, var, clave)
    elif var and not _clave(p):
        return {"ok": False, "error": "Pega tu clave."}
    CONF.mkdir(parents=True, exist_ok=True)
    ELECCION.write_text(json.dumps({"proveedor": p, "modelo": modelo, "base": base}), encoding="utf-8")
    r = probar()
    return {**r, "estado": estado()}


def desconectar() -> dict:
    try:
        ELECCION.unlink()
    except OSError:
        pass
    return {"ok": True, "estado": estado()}


# ---------------------------------------------------------------- llamar al modelo

def preguntar(sistema: str, usuario: str, max_tokens: int = 1500, timeout: int = 90) -> str:
    a = activo()
    if not a:
        raise RuntimeError("No hay un proveedor de IA conectado.")
    if a["formato"] == "claude_cli":
        # Claude Code sin ninguna herramienta, sin MCP, sin skills ni CLAUDE.md, en una carpeta vacía:
        # solo devuelve texto. Lo que escribe el alumno va por stdin como dato, nunca como comando.
        with tempfile.TemporaryDirectory() as vacia:
            r = subprocess.run([_claude_cli(), "-p", "--safe-mode", "--tools", "", "--strict-mcp-config",
                                "--model", a["modelo"] or "haiku", "--system-prompt", sistema, "--output-format", "text"],
                               input=usuario, capture_output=True, text=True, encoding="utf-8", errors="replace",
                               cwd=vacia, timeout=timeout,
                               **({"creationflags": 0x08000000} if os.name == "nt" else {}))
        if r.returncode != 0:
            raise RuntimeError("Claude Code no respondió: " + (r.stderr or r.stdout).strip()[-200:])
        return r.stdout
    if a["formato"] == "anthropic":
        cuerpo = {"model": a["modelo"], "max_tokens": max_tokens, "system": sistema,
                  "messages": [{"role": "user", "content": usuario}]}
        cab = {"x-api-key": a["clave"], "anthropic-version": "2023-06-01"}
    else:
        cuerpo = {"model": a["modelo"], "max_tokens": max_tokens, "temperature": 0.7,
                  "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": usuario}]}
        cab = {"Authorization": f"Bearer {a['clave']}"} if a["clave"] else {}
        if a["id"] == "openrouter":
            cab.update({"HTTP-Referer": "https://jmd-learn.online", "X-Title": "Estudio JMD"})
    req = urllib.request.Request(a["url"], json.dumps(cuerpo).encode(), {"Content-Type": "application/json", **cab})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            j = json.loads(r.read())
    except urllib.error.HTTPError as e:
        codigo = e.code
        msg = {401: "La clave no es válida.", 402: "La cuenta del proveedor no tiene saldo.",
               403: "El proveedor rechazó la clave.", 404: "No existe ese modelo en el proveedor.",
               429: "El proveedor pide esperar un momento (límite de uso)."}.get(codigo, f"El proveedor respondió {codigo}.")
        raise RuntimeError(msg) from None
    except (urllib.error.URLError, TimeoutError) as e:
        raise RuntimeError(f"No se pudo llegar al proveedor ({getattr(e, 'reason', e)}). Revisa tu internet.") from None
    if a["formato"] == "anthropic":
        return "".join(b.get("text", "") for b in j.get("content", []))
    return j["choices"][0]["message"]["content"] or ""


def probar() -> dict:
    a = activo()
    if not a:
        return {"ok": False, "error": "No hay un proveedor conectado."}
    try:
        t = preguntar("Responde solo con la palabra: listo", "¿Estás ahí?", max_tokens=10, timeout=40)
        return {"ok": True, "mensaje": f"{a['nombre']} responde ({a['modelo']}).", "respuesta": t.strip()[:40]}
    except RuntimeError as e:
        return {"ok": False, "error": str(e)}


# ---------------------------------------------------------------- diseñar la escena

# Estilo que elige la persona. El final de cada prompt lo fija el programa, no la IA, para que siempre se respete.
ANATOMIA = "at most three animals, small and in the distance, anatomically correct, natural poses"
ESTILOS = {
    "foto":       ("Foto de cine", "cinematic wide shot, photorealistic, dramatic warm light, low horizon, open center, rich colors, " + ANATOMIA),
    "ilustracion": ("Ilustración", "children's book illustration, clean simple shapes, soft shading, cheerful colors, open center, " + ANATOMIA),
    "acuarela":   ("Acuarela", "soft watercolor painting, paper texture, gentle pastel colors, open center, " + ANATOMIA),
    "caricatura": ("Caricatura 3D", "3D cartoon render, soft lighting, cute rounded shapes, vibrant colors, open center, " + ANATOMIA),
    "paisaje":    ("Solo paisaje", "cinematic landscape photograph, no animals, dramatic warm light, low horizon, open center, rich colors"),
}
FIN = ", wide 16:9 composition, no text, no letters, no watermark, no people"


def con_estilo(prompt: str, estilo: str) -> str:
    """Quita lo que la IA haya puesto de estilo al final y pone el elegido."""
    base = re.split(r",\s*(cinematic|children's book|soft watercolor|3D cartoon|bright children)", prompt, maxsplit=1)[0].strip().rstrip(",.")
    if estilo == "paisaje":
        animal = r"(monkeys?|parrots?|toucans?|cows?|sheep|animals?|birds?|fish(es)?|horses?|deer|rabbits?|penguins?|bears?|camels?|llamas?|chickens?|ducks?|turtles?|dolphins?|whales?|butterfl(y|ies)|squirrels?|owls?|jaguars?|lions?|elephants?|giraffes?)"
        base = re.sub(r"\s+(with|and|where)\s+[^,]*?\b" + animal + r"\b[^,]*", "", base, flags=re.I)
        base = ", ".join(c for c in base.split(",") if not re.search(r"\b" + animal + r"\b", c, re.I)).strip(" ,")
    return f"{base}, {ESTILOS.get(estilo, ESTILOS['foto'])[1]}{FIN}"


PARTICULAS = ["burbujas", "hojas", "estrellas", "nieve", "petalos", "chispas", "confeti", "ninguna"]

SISTEMA = """Eres director de arte de videos musicales para niños y familias. Te dan la descripción de cómo quiere
la persona que se vea el fondo del video y la letra de la canción. Devuelves SOLO un objeto JSON, sin texto
alrededor, con esta forma:
{
 "resumen": "una frase en español que describe el fondo elegido",
 "fondos": [ {"prompt": "...", "desde": 0} , ... ],
 "particulas": "burbujas|hojas|estrellas|nieve|petalos|chispas|confeti|ninguna",
 "paleta": {"cielo": "#hex", "suelo": "#hex", "borde": "#hex", "resalte": "#hex"}
}
Reglas:
- La DESCRIPCIÓN manda: el fondo es lo que la persona describe, aunque la letra hable de otra cosa. La letra solo
  sirve para decidir en qué línea conviene cambiar de imagen y para matices (de día, de noche...).
- "fondos": entre 2 y 4 imágenes de fondo, en orden. "desde" es el índice de la línea de la letra donde empieza
  cada una (la primera en 0). Cámbialas donde la letra cambia de idea.
- Cada "prompt" va en INGLÉS, de 20 a 35 palabras, y describe SOLO el lugar y lo que hay (el estilo lo agrega el
  programa después; no lo escribas). Pocos animales (tres como mucho), pequeños y lejos: los generadores de
  imágenes deforman los animales grandes. Antes la regla de estilo era: Estilo por omisión (si la persona no pide otro): fotografía
  cinematográfica, luz dramática y cálida (hora dorada, atardecer o amanecer, o la luz propia del lugar), horizonte
  bajo, mucho cielo o espacio abierto en el centro, los animales u objetos pequeños en el tercio inferior y en los
  bordes, colores intensos, gran profundidad. Termina cada prompt con el mismo estilo para que todas combinen:
  "cinematic wide shot, dramatic warm light, low horizon, open center, rich colors, no text, no people".
  Si la persona pide dibujo, caricatura o acuarela, usa ese estilo en lugar de la fotografía.
- Nada de personas en los fondos (solo paisaje, animales u objetos). Nada que dé miedo, nada de terror,
  nada de cerdos, nada sensual ni romántico. Apto para una escuela cristiana.
- "particulas": lo que flota delante, acorde al tema (bajo el agua burbujas, otoño hojas, noche estrellas...).
- "paleta": "borde" es el contorno grueso de la letra (oscuro, que contraste con el fondo), "resalte" el color
  de las palabras destacadas (claro y alegre), "cielo" y "suelo" los colores dominantes del fondo arriba y abajo.
"""


def _json_de(texto: str) -> dict:
    m = re.search(r"\{.*\}", texto, re.S)
    if not m:
        raise ValueError("la IA no devolvió JSON")
    return json.loads(m.group(0))


def _hex(v, defecto):
    return v if isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v) else defecto


def normalizar(d: dict, n_lineas: int) -> dict:
    fondos = []
    for f in (d.get("fondos") or [])[:4]:
        p = re.sub(r"\s+", " ", str(f.get("prompt", ""))).strip()[:600]
        if p:
            fondos.append({"prompt": p, "desde": max(0, min(int(f.get("desde") or 0), max(0, n_lineas - 1)))})
    fondos.sort(key=lambda f: f["desde"])
    if fondos:
        fondos[0]["desde"] = 0
    pal = d.get("paleta") or {}
    part = d.get("particulas") if d.get("particulas") in PARTICULAS else "ninguna"
    return {"resumen": str(d.get("resumen", ""))[:200], "fondos": fondos, "particulas": part,
            "paleta": {"cielo": _hex(pal.get("cielo"), "#7cc8f0"), "suelo": _hex(pal.get("suelo"), "#2f6fb0"),
                       "borde": _hex(pal.get("borde"), "#0b3d6b"), "resalte": _hex(pal.get("resalte"), "#fff1a1")},
            "tema": d.get("tema", "")}


ESTILO = "cinematic wide shot, dramatic warm golden hour light, low horizon, open center, subjects small in the lower third, rich colors, no text, no people"

# Sin IA: temas incluidos. palabras clave → (tema, prompts, partículas, paleta)
TEMAS = [
    (r"pez|peces|mar\b|océano|oceano|marin|agua|ballena|delf|coral|playa|submarin", "mar", [
        "underwater coral reef with colorful fish and swaying seaweed, sun rays from the surface",
        "deep blue ocean with friendly sea turtle and jellyfish, bubbles, sandy bottom with shells",
        "tropical lagoon underwater, school of yellow fish, pink corals and starfish on the sand"],
     "burbujas", ("#8fe3f0", "#136cad", "#0b3d6b", "#fff1a1")),
    (r"selva|jungla|amazon|mono|loro|tucán|tucan|jaguar|tropical", "selva", [
        "lush green jungle with tall trees, hanging vines and colorful parrots, sunlight through leaves",
        "jungle river with waterfall, big tropical flowers, friendly toucan on a branch",
        "rainforest clearing with butterflies and giant leaves, warm golden light"],
     "hojas", ("#bfe8a0", "#1f6b3a", "#123d1f", "#ffe36e")),
    (r"bosque|árbol|arbol|otoño|otono|ardilla|búho|buho", "bosque", [
        "friendly forest with tall pine trees, mushrooms and a little stream, morning light",
        "autumn forest path with orange and yellow leaves, squirrels and soft sunbeams",
        "forest meadow with deer and rabbits, wildflowers, blue sky between the trees"],
     "hojas", ("#f5d9a8", "#5a3a1a", "#3b2410", "#ffe08a")),
    (r"espacio|planeta|cohete|astronaut|galax|luna|universo|cosmos|estrella", "espacio", [
        "outer space with colorful planets, rings and twinkling stars, friendly cartoon rocket far away",
        "moon surface with craters, earth glowing in the starry sky, soft purple nebula",
        "galaxy with swirling pink and blue nebula, shooting stars and small comets"],
     "estrellas", ("#2a1b5e", "#0d0b2b", "#120a3a", "#ffe86b")),
    (r"nieve|invierno|navidad|pingüino|pinguino|frío|frio|hielo|polar", "nieve", [
        "snowy winter landscape with pine trees, cozy wooden cabin and soft falling snow",
        "icy polar land with friendly penguins and a polar bear, blue glaciers, pale sky",
        "christmas village at dusk with warm windows, snow on rooftops and a big star in the sky"],
     "nieve", ("#dff1ff", "#7fa7cf", "#1d3b66", "#fff3b0")),
    (r"granja|vaca|oveja|gallina|caballo|campo|pollito|pato|tractor", "granja", [
        "happy farm with red barn, green hills, cows and sheep grazing, white fence, blue sky",
        "farmyard with chickens, ducks in a small pond and sunflowers, sunny day",
        "countryside fields with haystacks, a windmill and horses, golden afternoon"],
     "petalos", ("#bfe6ff", "#5fae3c", "#2e5a12", "#fff27a")),
    (r"flor|jardín|jardin|mariposa|primavera|abeja|arcoíris|arcoiris", "jardin", [
        "spring garden full of colorful flowers, butterflies and a small rainbow, soft sky",
        "flower meadow with bees and ladybugs, tulips and daisies, gentle hills",
        "garden path with blossoming trees, pink petals in the air, little birds"],
     "petalos", ("#ffe1ef", "#6cbf5a", "#5a1f4a", "#fff27a")),
    (r"desierto|camello|pirámide|piramide|egipto|arena|oasis|belén|belen|israel|bibli", "desierto", [
        "warm desert with golden dunes, palm trees by an oasis, camels resting, clear sky",
        "ancient village with stone houses and olive trees on hills, warm afternoon light",
        "starry night over the desert hills with a bright star, tents and sheep sleeping"],
     "chispas", ("#ffe2a8", "#c27a2c", "#5a3000", "#fff6c2")),
    (r"montaña|montana|andes|cerro|lago|río|rio|llama|alpaca|perú|peru|cusco", "montana", [
        "andean mountains with snowy peaks, green valley, llamas and a blue lake",
        "mountain lake reflecting the peaks, colorful flowers on the shore, condor in the sky",
        "terraced green hills in the andes with a small village, sunny morning"],
     "chispas", ("#bfe3ff", "#3f7a3a", "#1d3a5a", "#ffe36e")),
    (r"ciudad|calle|edificio|carro|auto|tren|bus|parque", "ciudad", [
        "colorful cartoon city with friendly buildings, trees and a park, blue sky with clouds",
        "toy town street with little cars and a red train crossing a bridge, sunny",
        "city park with fountain, balloons and trees, evening sky in pastel colors"],
     "confeti", ("#cfe9ff", "#4a6fa5", "#1b2a4a", "#ffe36e")),
    (r"cielo|nube|globo|avión|avion|volar|pájaro|pajaro|ave", "cielo", [
        "bright sky with fluffy white clouds, hot air balloons and little birds flying",
        "sunset sky in pink and orange with clouds and a rainbow, birds in formation",
        "airplane flying over cotton candy clouds, sunny blue sky"],
     "chispas", ("#bfe6ff", "#6fa8dc", "#1d3b66", "#fff3b0")),
]


def sin_ia(descripcion: str) -> dict:
    t = (descripcion or "").lower()
    for patron, tema, prompts, part, (cielo, suelo, borde, resalte) in TEMAS:
        if re.search(patron, t):
            break
    else:
        tema, prompts, part, (cielo, suelo, borde, resalte) = TEMAS[0][1], TEMAS[0][2], TEMAS[0][3], TEMAS[0][4]
        if t.strip():
            tema = "libre"
            prompts = [f"{descripcion.strip()[:200]}, scene {i}" for i in (1, 2, 3)]
    return {"resumen": f"Tema «{tema}»" + (" (sin IA: elegido por palabras clave)" if tema != "libre" else " (sin IA)"),
            "fondos": [{"prompt": f"{p}, {ESTILO}", "desde": 0} for p in prompts], "particulas": part,
            "paleta": {"cielo": cielo, "suelo": suelo, "borde": borde, "resalte": resalte}, "tema": tema}


def repartir(fondos: list[dict], n_lineas: int) -> list[dict]:
    """Si todos dicen desde 0 (sin IA), repartirlos parejo a lo largo de la letra."""
    if len(fondos) > 1 and all(f["desde"] == 0 for f in fondos):
        for i, f in enumerate(fondos):
            f["desde"] = round(i * n_lineas / len(fondos))
    return fondos


def _sin_tiempo(linea: str) -> str:
    return re.sub(r"^[0-9:.]+\s*", "", linea)[:120]


def disenar(descripcion: str, letra: str, plantilla: str, estilo: str = "foto") -> dict:
    lineas = [l for l in (letra or "").splitlines() if l.strip() and not l.strip().startswith("#")]
    n = max(1, len(lineas))
    if activo() and (descripcion or "").strip():
        try:
            usuario = (f"Plantilla: {plantilla} ({'mímicas: una persona baila al centro' if plantilla == 'mimicas' else 'karaoke: letra grande al centro'}).\n"
                       f"Cómo quiero el fondo: {descripcion.strip()[:1500]}\n\nLetra ({n} líneas, numeradas desde 0):\n"
                       + "\n".join(f"{i}: {_sin_tiempo(l)}" for i, l in enumerate(lineas[:80])))
            d = normalizar(_json_de(preguntar(SISTEMA, usuario)), n)
            for f in d["fondos"]:
                f["prompt"] = con_estilo(f["prompt"], estilo)
            d["estilo"] = estilo
            if d["fondos"]:
                a = activo()
                d["resumen"] = (d["resumen"] or "Diseño de la IA") + f" · {a['nombre']}"
                d["con_ia"] = True
                return d
        except (RuntimeError, ValueError, KeyError) as e:
            d = sin_ia(descripcion)
            d["aviso"] = f"La IA no respondió bien ({e}); usé un tema incluido."
            d["fondos"] = repartir(d["fondos"], n)
            for f in d["fondos"]:
                f["prompt"] = con_estilo(f["prompt"], estilo)
            d["estilo"] = estilo
            return d
    d = sin_ia(descripcion)
    d["fondos"] = repartir(d["fondos"], n)
    for f in d["fondos"]:
        f["prompt"] = con_estilo(f["prompt"], estilo)
    d["con_ia"], d["estilo"] = False, estilo
    return d
