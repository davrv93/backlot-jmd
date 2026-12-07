"""Pedido en español → escena animada (actor × acción × lugar × momento × cámara), sin IA de pago.

1. Reglas: el léxico de gramatica.py («un carro pasaba por la Panamericana al atardecer»), con
   abreviaturas de chat («kiero», «x», «q»), errores de tipeo («atardeser», «yuvia») y autocorrecciones
   («… no, mejor un globo vuela»).
2. Vecinos: si quedan palabras que el léxico no explica, kNN sobre datos/frases.jsonl con el modelo
   denso local (Ollama, el de buscador.modelo_denso()) o, sin él, con vectores por hashing. Solo llena
   actor y acción: el actor por clase de los vecinos («un cuy» → animal de tierra) y la acción solo si
   los vecinos contienen la palabra desconocida. Lugar y momento que la frase no dice quedan por defecto.
3. Valores por defecto: auto sin acción → manejar; sin lugar → el natural del actor; sin momento → día;
   la cámara según la acción (manejar → lateral, volar → persecución).
4. Compatibilidad: si algo no encaja («un pez camina por la playa»), la tupla válida más cercana.

    .venv/bin/python -m backlot.local.escenas.parser "una llama camina por la montaña"
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import threading
from pathlib import Path

import numpy as np

from backlot.local import caracteristicas
from backlot.local.buscador import STOP, modelo_denso, rasgos
from backlot.local.escenas import grafo as GR
from backlot.local.escenas import gramatica as G

DATOS = Path(__file__).resolve().parent / "datos"
HASH = "hashing-512"
K = 8
CAMPOS = ("actor", "accion", "lugar", "momento")
VALIDOS = {"actor": set(G.ACTORES), "accion": set(G.ACCIONES), "lugar": set(G.LUGARES), "momento": set(G.MOMENTOS),
           "camara": set(G.CAMARAS)}
PESOS = {"actor": 0.4, "accion": 0.25, "lugar": 0.2, "momento": 0.15}
POR_DEFECTO = {"actor": 0.0, "accion": 0.35, "lugar": 0.35, "momento": 0.6}  # sin decirlo, día es lo normal
UMBRAL = {"denso": 0.60, HASH: 0.35, "multilingual-e5-small": 0.875}  # E5: cosenos comprimidos (0,87–0,95)
UMBRAL_ACTOR = {"multilingual-e5-small": 0.90}  # los demás modelos densos: UMBRAL + 0.12 (README de backlot/local)
# Palabras que no piden nada a la escena: no obligan a consultar a los vecinos.
RELLENO = set("""video videos escena escenas animada animado animacion corto corta segundos vertical horizontal voz musica
que muy mas hacia mientras hazme quiero dos tres cuatro grande gran pequeno pequena bonito bonita lindo linda hermoso hermosa
feliz contento contenta alegre solo sola sus otro otra camara toma plano vista""".split())
# Conectores entre tomas («Luego llega a la playa»): no son un actor desconocido; el actor lo hereda la toma anterior.
RELLENO |= set("""luego despues entonces final finalmente primero segundo tercero ultimo ahora enseguida pronto repente derepente
tambien ademas otra vez mientras tanto rato momento poco seguida inmediatamente ahi alli alla aqui aca recien todavia aun""".split())
# Un actor desconocido va con determinante («un zorro», «el cartero», «mi cuy»): sin eso, los vecinos no ponen actor.
DETERMINANTES = set("""un una unos unas el la los las mi mis tu tus su sus nuestro nuestra nuestros nuestras este esta estos estas
ese esa esos esas aquel aquella""".split())

_cerrojo = threading.Lock()
_cache: dict = {}


# ── Índice de frases ────────────────────────────────────────────────────────
def vector_hash(texto: str) -> np.ndarray:
    """Los rasgos por hashing de buscador.py proyectados a 512 dimensiones (igual que el recetario)."""
    v = np.zeros(512, dtype=np.float32)
    for k, w in rasgos(texto).items():
        v[k % 512] += w * (1 if (k >> 9) & 1 else -1)
    n = float(np.linalg.norm(v))
    return v / n if n else v


def leer_frases(ruta: Path) -> list[dict]:
    """Líneas JSON con «texto». compilar.py usa esta misma lectura, así el índice queda alineado."""
    salida = []
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        if not linea.strip():
            continue
        try:
            x = json.loads(linea)
        except ValueError:
            continue
        if isinstance(x, dict) and isinstance(x.get("texto"), str) and x["texto"].strip():
            salida.append(x)
    return salida


def firma_de(ruta: Path) -> str:
    return hashlib.sha1(ruta.read_bytes()).hexdigest()[:16]


def _mtime(ruta: Path) -> int:
    try:
        return ruta.stat().st_mtime_ns
    except OSError:
        return 0


def _indice(datos: Path | None = None, forzar_hash: bool = False) -> dict | None:
    """{frases, V (float32 normalizada), modelo}. Usa datos/vectores.npy si corresponde a frases.jsonl;
    si no, arma vectores por hashing en memoria (rápido) para que los vecinos funcionen igual."""
    datos = datos or DATOS
    ruta = datos / "frases.jsonl"
    if not ruta.is_file():
        return None
    clave = (str(datos), _mtime(ruta), _mtime(datos / "vectores.npy"), _mtime(datos / "resumen.json"), forzar_hash)
    with _cerrojo:
        if clave in _cache:
            return _cache[clave]
        frases = leer_frases(ruta)
        if not frases:
            return None
        idx = None
        if not forzar_hash and (datos / "vectores.npy").is_file() and (datos / "resumen.json").is_file():
            try:
                resumen = json.loads((datos / "resumen.json").read_text(encoding="utf-8"))
                V = np.load(datos / "vectores.npy").astype(np.float32)
                if resumen.get("firma") == firma_de(ruta) and V.shape[0] == len(frases):
                    idx = {"frases": frases, "V": V, "modelo": resumen.get("modelo") or HASH}
            except (OSError, ValueError):
                idx = None
        if idx is None:
            idx = {"frases": frases, "V": np.stack([vector_hash(f["texto"]) for f in frases]), "modelo": HASH}
        if len(_cache) > 8:
            _cache.clear()
        _cache[clave] = idx
        return idx


def recargar() -> None:
    """Olvida los índices en memoria (compilar.py lo llama después de escribir)."""
    with _cerrojo:
        _cache.clear()


def _consulta_densa(texto: str, modelo: str) -> np.ndarray | None:
    if modelo_denso() != modelo:
        return None  # el índice se armó con otro modelo: no se mezclan espacios
    from backlot.local import vectores
    return vectores.vector(texto.strip()[:400], "consulta")  # frase contra frase: «query: » en los dos lados (E5)


def vecinos(texto: str, k: int = K, vector=None, datos: Path | None = None) -> tuple[list[tuple[float, dict]], str]:
    """Las k frases etiquetadas más parecidas: [(similitud, frase)], modelo usado."""
    idx = _indice(datos)
    if not idx:
        return [], ""
    modelo, q = idx["modelo"], None
    if vector is not None:
        q = np.asarray(vector, dtype=np.float32)
        q = q / (float(np.linalg.norm(q)) or 1.0)
        if q.shape[0] != idx["V"].shape[1]:
            q = None
    if q is None:
        q = vector_hash(texto) if modelo == HASH else _consulta_densa(texto, modelo)
    if q is None:  # índice denso pero sin Ollama: los mismos datos por hashing
        idx, modelo = _indice(datos, forzar_hash=True), HASH
        q = vector_hash(texto)
    sims = idx["V"] @ q
    top = np.argsort(-sims)[:k]
    return [(float(sims[i]), idx["frases"][int(i)]) for i in top], modelo


def _singular(w: str) -> str:
    return w[:-2] if w.endswith("es") and len(w) > 5 else (w[:-1] if w.endswith("s") and len(w) > 4 else w)


def _votar(vs: list[tuple[float, dict]], campo: str, umbral: float, sobrantes: list[str] | None = None) -> tuple[str, float, float] | None:
    """(valor, parte de los votos, similitud del mejor vecino con ese valor) entre los vecinos sobre el umbral.
    Un vecino con el campo en null («no lo dice») vota por no llenar: si gana, None.
    Con «sobrantes», solo votan los vecinos que contienen alguna de esas palabras: el vecino tiene que
    explicar la palabra que las reglas no entendieron, no traer un lugar que la persona nunca dijo."""
    claves = {_singular(w) for w in sobrantes or []}
    pesos: dict[str | None, float] = {}
    mejor_sim: dict[str | None, float] = {}
    for s, f in vs:
        v = f.get(campo)
        if claves and not claves & {_singular(w) for w in G.normalizar_chat(f["texto"]).split()}:
            continue
        if s >= umbral and (v is None or v in VALIDOS[campo]):
            pesos[v] = pesos.get(v, 0.0) + s
            mejor_sim[v] = max(mejor_sim.get(v, 0.0), s)
    if not pesos:
        return None
    ganador = max(pesos, key=pesos.get)
    if ganador is None:
        return None
    return ganador, pesos[ganador] / sum(pesos.values()), mejor_sim[ganador]


def _votar_actor(vs: list[tuple[float, dict]], umbral: float) -> tuple[str, float, float] | None:
    """Actor desconocido («un cuy», «un submarino»): los vecinos rara vez coinciden en el actor exacto, pero sí
    en la clase (animal de tierra, barco…). Gana la clase con ≥60 % de los votos y, dentro de ella, el actor más votado."""
    clases: dict[str, float] = {}
    actores: dict[str, float] = {}
    for s, f in vs:
        a = f.get("actor")
        if s >= umbral and a in G.CLASE:
            clases[G.CLASE[a]] = clases.get(G.CLASE[a], 0.0) + s
            actores[a] = actores.get(a, 0.0) + s
    if not clases:
        return None
    clase = max(clases, key=clases.get)
    actor = max((a for a in actores if G.CLASE[a] == clase), key=actores.get)
    return actor, clases[clase] / sum(clases.values()), max(s for s, f in vs if f.get("actor") == actor)


# ── Reglas + vecinos + valores por defecto ──────────────────────────────────
def _sobrantes(r: dict) -> list[str]:
    """Palabras con contenido que el léxico no explicó: solo ellas justifican preguntar a los vecinos."""
    norm = r["norm"]
    for a, b in sorted(r["tramos"], reverse=True):
        norm = norm[:a] + " " * (b - a) + norm[b:]
    for patron, _ in G.VELOCIDAD:
        norm = re.sub(patron, " ", norm)
    for patron, _, _ in caracteristicas.COLORES:
        norm = re.sub(r"\b(?:" + patron + r")\b", " ", norm)
    return [w for w in norm.split() if len(w) > 2 and not w.isdigit() and w not in STOP and w not in RELLENO]


def _colores(r: dict, actor: dict | None) -> tuple[str | None, str | None]:
    """Color del actor y de sus partes, solo de lo que va pegado a él («carro rojo con franjas blancas»)."""
    if not actor:
        return None, None
    norm = r["norm"]
    despues = [a for a, _ in r["tramos"] if a >= actor["fin"]]
    frag = norm[actor["ini"]: min(despues) if despues else len(norm)]
    frag = re.split(r"\b(?:por|en|sobre|bajo|hacia|al|entre|desde|mientras|que|cerca|junto|frente|mientras)\b", frag)[0]
    aspecto = caracteristicas.extraer(frag)["aspecto"]
    return aspecto.get("color"), aspecto.get("color2")


def interpretar(texto: str, *, vecinos_activos: bool = True, vector=None, datos: Path | None = None) -> dict:
    """{actor, accion, lugar, momento, camara, confianza, faltan, color, color2, velocidad, fuentes, superficie, ajustes}."""
    r = G.analizar(texto or "")
    # Lo que alguien lleva («un niño con un globo») no compite por ser el actor; el grafo lo vuelve objeto.
    fuera = GR.llevados(r)
    r["actores_todos"] = r["actores"]
    r["actores"] = [a for a in r["actores"] if a["ini"] not in fuera]
    tiempo = GR.tiempo_pedido(r)
    fuentes: dict[str, str] = {}
    puntos: dict[str, float] = {}
    sup: dict[str, dict] = {}
    pedido: dict[str, str | None] = {c: None for c in CAMPOS}
    for campo in ("accion", "lugar", "momento"):
        h = r[campo]
        if h:
            pedido[campo], fuentes[campo] = h["id"], "texto"
            if campo != "accion" and h.get("nombre"):
                sup[campo] = {"id": h["id"], "nombre": h["nombre"], "prep": h.get("extra")}
    if pedido["momento"] is None and tiempo["oscuro"]:
        pedido["momento"], fuentes["momento"] = "noche", "texto"  # «un bosque oscuro», «la calle oscura»
    # El actor que se ve: el primero nombrado que pueda hacer la acción («el señor maneja su carro» → el carro).
    elegido = None
    if r["actores"]:
        # «chofer», «piloto», «ciclista» solo dicen quién maneja: si se nombra el vehículo, se ve el vehículo.
        candidatos = [a for a in r["actores"] if a.get("nombre")] or r["actores"]
        elegido = candidatos[0]
        acc = pedido["accion"]
        vehiculos = [a for a in candidatos if G.CLASE[a["id"]].startswith("vehiculo")]
        montados: list[dict] = []
        # «una señora pasea en el kayak», «a bordo de su combi»: va montada, se ve el vehículo.
        montados = [a for a in vehiculos if elegido["id"] in ("persona", "nino") and re.search(r"\b(?:en|a bordo de|sobre|arriba de)\s+(?:(?:el|la|los|las|un|una|su|sus|mi|mis|"
                                                       r"tu|nuestro|nuestra)\s+)?$", r["norm"][: a["ini"]])]
        if elegido["id"] in ("persona", "nino") and (montados or (vehiculos and acc in (
                None, "mover", "manejar", "remar", "navegar", "estacionar", "volar", "aterrizar", "despegar", "llegar", "irse", "cruzar"))):
            elegido = (montados or vehiculos)[0]  # «mi papá va en un bote» → el bote
        if acc and acc != "mover" and elegido not in montados:
            elegido = next((a for a in [elegido] + candidatos if acc in G.acciones_de(a["id"])), elegido)
        pedido["actor"], fuentes["actor"] = elegido["id"], "texto"
        if elegido.get("nombre"):
            sup["actor"] = {"id": elegido["id"], "nombre": elegido["nombre"], "genero": elegido["genero"]}
    if pedido["accion"] == "mover":
        puntos["accion"] = 0.85

    # Vecinos: solo para lo que falta y solo si hay palabras que las reglas no entendieron.
    consulta: list[dict] = []
    modelo = ""
    aviso_vecinos = ""
    # Los vecinos explican palabras desconocidas de actor o acción («un zorro trota», «el bufeo chapotea»).
    # Lugar y momento no se adivinan: si la frase no los dice, quedan por defecto (así etiqueta también el corpus).
    faltan_reglas = [c for c in ("actor", "accion") if pedido[c] is None]
    sobrantes = _sobrantes(r)
    if vecinos_activos and faltan_reglas and sobrantes and (texto or "").strip():
        vs, modelo = vecinos(texto, vector=vector, datos=datos)
        umbral = UMBRAL[HASH] if modelo == HASH else UMBRAL.get(modelo, UMBRAL["denso"])
        consulta = [{"sim": round(s, 3), "texto": f["texto"]} for s, f in vs[:3]]
        palabras = r["norm"].split()
        nombres = [w for w in sobrantes if any(  # «un zorro», «un pequeño zorro»; no «Luego llega a la playa»
            p == w and next((q for q in reversed(palabras[:i]) if q not in RELLENO), "") in DETERMINANTES for i, p in enumerate(palabras))]
        for campo in faltan_reglas:
            if campo == "actor" and not nombres:
                continue  # ningún sustantivo desconocido: el actor queda por defecto (y guion.tomas lo hereda)
            v = _votar_actor(vs, umbral if modelo == HASH else UMBRAL_ACTOR.get(modelo, umbral + 0.12)) if campo == "actor" else _votar(vs, campo, umbral, sobrantes)
            if v and v[1] >= 0.6:
                pedido[campo], fuentes[campo] = v[0], "vecinos"
                puntos[campo] = round(min(0.7, v[1] * v[2]), 3)  # lo que dicen los vecinos es una suposición
                if campo == "actor":
                    aviso_vecinos = f"No conozco «{nombres[0]}»: se muestra {G.nombre_actor(v[0], definido=False)}, lo más parecido."

    ajustes: list[str] = [aviso_vecinos] if aviso_vecinos else []
    actor = pedido["actor"] or "persona"
    fuentes.setdefault("actor", "defecto")
    acc_pedida = pedido["accion"]
    forma_accion = (r["accion"] or {}).get("forma", "") if fuentes.get("accion") == "texto" else ""
    if acc_pedida and acc_pedida != "mover" and acc_pedida not in G.acciones_de(actor):
        # «la pelota se va flotando»: si la primera acción no le va al actor, la siguiente que sí.
        otra = next((a for a in r.get("acciones", []) if a["id"] in G.acciones_de(actor)), None)
        if otra:
            acc_pedida, forma_accion = otra["id"], otra["forma"]
    if (actor in ("pajaro", "condor", "globo") and acc_pedida == "girar" and "vuelta" in forma_accion
            and not re.search(r"\b(?:si mism[oa]|su sitio|mismo lugar)\b", r["norm"])):
        acc_pedida = "planear"  # un ave que «da vueltas» sobre un lugar planea; «gira sobre sí mismo» sí es girar
    if actor in ("avion", "helicoptero", "dron") and (r["lugar"] or {}).get("forma") in ("pista", "pistas"):
        pedido["lugar"] = None  # la pista de un avión es la de aterrizaje, no la calle
        fuentes.pop("lugar", None)
        sup.pop("lugar", None)
    if actor in ("persona", "nino") and acc_pedida in G.VEHICULO_DE_ACCION:
        # «una persona maneja por la carretera»: lo que se ve es el vehículo.
        actor = G.VEHICULO_DE_ACCION[acc_pedida]
        fuentes["actor"] = "ajuste"
        sup.pop("actor", None)
        ajustes.append(f"Para «{acc_pedida}» se muestra {G.nombre_actor(actor, definido=False)}.")
    accion, lugar = G.resolver(actor, acc_pedida, pedido["lugar"], pedido["momento"])
    if acc_pedida is None:
        fuentes["accion"] = "defecto"
    elif acc_pedida not in (accion, "mover"):
        fuentes["accion"] = "ajuste"
        ajustes.append(f"{G.nombre_actor(actor, sup.get('actor'))[:1].upper() + G.nombre_actor(actor, sup.get('actor'))[1:]} "
                       f"no puede «{acc_pedida}» ahí: {G.VERBO[accion]}.")
    if pedido["lugar"] is None:
        fuentes["lugar"] = "defecto"
    elif pedido["lugar"] != lugar:
        fuentes["lugar"] = "ajuste"
        ajustes.append(f"{G.NOMBRE_LUGAR[pedido['lugar']][0][:1].upper() + G.NOMBRE_LUGAR[pedido['lugar']][0][1:]} no va con "
                       f"{G.nombre_actor(actor)}: queda {G.NOMBRE_LUGAR[lugar][0]}.")
    momento = G.resolver_momento(pedido["momento"], lugar)
    if pedido["momento"] is None:
        fuentes["momento"] = "defecto"
    elif pedido["momento"] != momento:
        fuentes["momento"] = "ajuste"
        ajustes.append(f"«{G.ETIQUETA_MOMENTO[pedido['momento']]}» no va en {G.NOMBRE_LUGAR[lugar][0]}: queda «{G.ETIQUETA_MOMENTO[momento].lower()}».")
    if r["camara"]:
        camara, fuentes["camara"] = r["camara"]["id"], "texto"
    else:
        camara, fuentes["camara"] = G.CAMARA_ACCION[accion], "defecto"

    velocidad = r["velocidad"] or 1.0
    if acc_pedida in ("correr", "volar") and accion in ("manejar", "navegar", "remar", "nadar"):
        velocidad = max(velocidad, 1.5)  # «el carro pasó volando», «la combi corre»
    color, color2 = _colores(r, elegido if fuentes["actor"] == "texto" else None)

    def valor(c: str) -> float:
        f = fuentes[c]
        if f == "texto":
            return puntos.get(c, 1.0)
        if f == "vecinos":
            return puntos.get(c, 0.6)
        return 0.5 if f == "ajuste" else POR_DEFECTO[c]

    # Hora y clima por separado (momento sigue siendo el de siempre: el clima gana cuando lo hay).
    hora, clima, ajustes_clima = GR.resolver_tiempo(tiempo, momento, lugar)
    ajustes += ajustes_clima
    salida = {
        "actor": actor, "accion": accion, "lugar": lugar, "momento": momento, "camara": camara,
        "color": color, "color2": color2, "velocidad": velocidad,
        "confianza": round(sum(PESOS[c] * valor(c) for c in CAMPOS), 3),
        "faltan": [c for c in CAMPOS if fuentes[c] == "defecto"],
        "fuentes": fuentes, "superficie": sup, "ajustes": ajustes, "vecinos": consulta, "modelo": modelo,
        "hora": hora, "clima": clima,
    }
    # Grafo de escena: varios actores, rasgos, objetos y luces (grafo.py). Lo que no hay se dice en faltan_piezas.
    salida["grafo"] = GR.construir({**r, "actores": r["actores_todos"]}, salida, elegido, sobrantes, semantica=vecinos_activos,
                                   texto=texto or "")
    salida["faltan_piezas"] = salida["grafo"]["faltan_piezas"]
    return salida


def datos_escena(t: dict) -> dict:
    """Lo que la plantilla recibe en datos.escena (ESCENAS.md): la tupla de siempre más hora, clima y el grafo."""
    hora, clima = G.alinear_tiempo(t["momento"], t.get("hora"), t.get("clima"))
    return {"actor": t["actor"], "accion": t["accion"], "lugar": t["lugar"], "momento": t["momento"], "camara": t["camara"],
            "color": t.get("color"), "color2": t.get("color2"), "velocidad": t.get("velocidad", 1),
            "hora": hora, "clima": clima, "grafo": GR.sincronizar(t.get("grafo"), {**t, "hora": hora, "clima": clima})}


def version(t: dict, i: int) -> tuple[dict, str]:
    """Versión i (0, 1, 2) de la escena y su etiqueta. 0: tal cual. 1: otra cámara (u otro momento si la
    cámara la pidió la persona). 2: otro momento del día (u otra cámara si el momento lo pidió la persona)."""
    if not i:
        return dict(t), "Clásica"
    v, etiqueta = _version(t, i)
    v["hora"], v["clima"] = G.alinear_tiempo(v["momento"], t.get("hora"), t.get("clima"))  # otro momento: otra hora
    return v, etiqueta


def _version(t: dict, i: int) -> tuple[dict, str]:
    v = dict(t)
    fuentes = t.get("fuentes") or {}
    camara_libre = fuentes.get("camara") != "texto"
    momento_libre = fuentes.get("momento") not in ("texto", "vecinos")

    def otra_camara(k: int) -> str:
        v["camara"] = G.CAMARA_ALT[t["camara"]][k]
        return G.ETIQUETA_CAMARA[v["camara"]]

    def otro_momento() -> str | None:
        for m in G.MOMENTO_ALT.get(t["momento"], ()):
            if G.momento_valido(m, t["lugar"]):
                v["momento"] = m
                return G.ETIQUETA_MOMENTO[m]
        return None

    if i == 1:
        if camara_libre:
            return v, otra_camara(0)
        return v, (otro_momento() if momento_libre else None) or "Otra narración"
    if momento_libre:
        etiqueta = otro_momento()
        if etiqueta:
            return v, etiqueta
    if camara_libre:
        return v, otra_camara(1)
    return v, "Otra narración 2"


if __name__ == "__main__":
    for frase in sys.argv[1:] or ["un carro pasaba por la Panamericana al atardecer", "una llama camina por la montaña"]:
        print(json.dumps({"texto": frase, **interpretar(frase)}, ensure_ascii=False))
