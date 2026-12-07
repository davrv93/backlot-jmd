"""Verifica backlot/local/escenas/datos/narraciones.json contra ESCENAS.md y las reglas de contenido."""
import json, re, sys, pathlib, itertools, collections, random
RAIZ = pathlib.Path.home() / "Downloads/OpenMontage"
RUTA = RAIZ / "backlot/local/escenas/datos/narraciones.json"

ACCIONES = "caminar correr saltar bailar saludar esperar dormir comer nadar volar planear aterrizar despegar flotar navegar remar manejar cruzar llegar irse estacionar rebotar caer girar".split()
LUGARES = {  # id: (con artículo, con preposición natural)
    "carretera": ("la carretera", "por la carretera"), "calle": ("la calle", "por la calle"),
    "parque": ("el parque", "en el parque"), "plaza": ("la plaza", "en la plaza"),
    "campo": ("el campo", "en el campo"), "playa": ("la playa", "en la playa"),
    "mar": ("el mar", "sobre el mar"), "rio": ("el río", "por el río"), "lago": ("el lago", "en el lago"),
    "montana": ("la montaña", "en la montaña"), "desierto": ("el desierto", "en el desierto"),
    "nieve": ("la nieve", "sobre la nieve"), "selva": ("la selva", "en la selva"),
    "cielo": ("el cielo", "en el cielo"), "espacio": ("el espacio", "en el espacio"),
    "estadio": ("el estadio", "en el estadio")}
MOMENTOS = {"dia": "", "amanecer": "al amanecer", "atardecer": "al atardecer", "noche": "de noche",
            "lluvia": "bajo la lluvia", "niebla": "entre la niebla", "nevando": "mientras nieva", "viento": "con el viento"}
ACTORES = [("el auto", "un auto"), ("la llama", "una llama"), ("el globo aerostático", "un globo aerostático"), ("la mariposa", "una mariposa")]
PERMITIDOS = {"actor", "Actor", "un_actor", "lugar", "por_lugar", "momento"}

# reglas de contenido: las del recetario + extra de escenas
sys.path.insert(0, str(RAIZ))
from backlot.local.recetario.validar import PROHIBIDO
EXTRA = re.compile(r"\bapus?\b|\binti\b|esp[ií]ritu|\balmas?\b|demonio|diablo|fantasm|muert|\bmuere|sangre|\bchoc|accident|golpe|dispar|pele[ao]|herid|"
                   r"cerdo|chancho|m[aá]gic|hechiz|duende|[ií]dolo|ofrenda|\bdios(es)?\b|diosa|sagrad|\bmás allá\b|"
                   r"\b\d{1,2}(:\d\d)?\s*(a\.?\s*m\.?|p\.?\s*m\.?|hrs?|horas)\b", re.I)
# adjetivos/participios que concuerdan con el actor (revisión manual)
CONCUERDA = re.compile(r"\b(tranquil[oa]|content[oa]|cansad[oa]|dormid[oa]|atent[oa]|seren[oa]|mojad[oa]|sentad[oa]|parad[oa]|"
                       r"quiet[oa]|lent[oa]|liger[oa]|mism[oa]|list[oa]|sol[oa]|solit[oa]|decidid[oa]|segur[oa]|pequeñ[oa]|chiquit[oa]|"
                       r"lejan[oa]|nuev[oa]|viajer[oa]|compañer[oa]|él|ella)\b"
                       r"|\b(lo|la)\s+(sigue|rodea|cubre|acompaña|mira|lleva|recibe|recorre|sostiene|envuelve|empuja|llena|visita|guarda|"
                       r"cuida|despide|espera|mece|abraza|saluda|ve|ven|llama|deja|arrulla|enmarcan|dice|vale|arregla)\b", re.I)

def limpiar(s):
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r" +([.,;:!?])", r"\1", s)
    return s.strip()

def llenar(t, actor, un_actor, lugar, momento):
    a, p = LUGARES[lugar]
    return (t.replace("{Actor}", actor[0].upper() + actor[1:]).replace("{actor}", actor).replace("{un_actor}", un_actor)
             .replace("{por_lugar}", p).replace("{lugar}", a).replace("{momento}", MOMENTOS[momento]))

errores, avisos = [], []
datos = json.loads(RUTA.read_text(encoding="utf-8"))
if datos.get("version") != 1 or not isinstance(datos.get("grupos"), list):
    errores.append("raíz: falta version 1 o grupos")
grupos = datos["grupos"]
genericos = collections.Counter()
pares = collections.defaultdict(list)
vistos_par = set()
lineas = collections.defaultdict(list)
for gi, g in enumerate(grupos):
    pre = f"grupo {gi} ({g.get('accion')} × {g.get('lugares')})"
    if set(g) != {"accion", "lugares", "variantes"}:
        errores.append(f"{pre}: claves {sorted(g)}")
    if g["accion"] not in ACCIONES:
        errores.append(f"{pre}: acción desconocida")
    if not g["lugares"] or any(l != "*" and l not in LUGARES for l in g["lugares"]) or ("*" in g["lugares"] and len(g["lugares"]) > 1):
        errores.append(f"{pre}: lugares inválidos")
    generico = g["lugares"] == ["*"]
    minimo = 4 if generico else 3
    if len(g["variantes"]) < minimo:
        errores.append(f"{pre}: {len(g['variantes'])} variantes (< {minimo})")
    for l in g["lugares"]:
        clave = (g["accion"], l)
        if clave in vistos_par:
            errores.append(f"{pre}: par repetido {clave}")
        vistos_par.add(clave)
        if l == "*":
            genericos[g["accion"]] += 1
        else:
            pares[g["accion"]].append(l)
    lugares_prueba = list(LUGARES) if generico else g["lugares"]
    for vi, v in enumerate(g["variantes"]):
        if not (isinstance(v, list) and len(v) == 3 and all(isinstance(x, str) and x.strip() for x in v)):
            errores.append(f"{pre} v{vi}: debe ser lista de 3 textos"); continue
        for li, t in enumerate(v):
            donde = f"{pre} v{vi} L{li+1}: {t!r}"
            lineas[t.strip().lower()].append(donde)
            usados = set(re.findall(r"\{([^{}]*)\}", t))
            if usados - PERMITIDOS:
                errores.append(f"{donde}: marcadores desconocidos {usados - PERMITIDOS}")
            if re.sub(r"\{[^{}]*\}", "", t).count("{") or re.sub(r"\{[^{}]*\}", "", t).count("}"):
                errores.append(f"{donde}: llave suelta")
            if len(t) > 90:
                errores.append(f"{donde}: {len(t)} caracteres en crudo")
            if "{momento}" in t and not re.search(r" \{momento\}[.!?]$", t):
                errores.append(f"{donde}: {{momento}} debe ir al final, justo antes del punto")
            if t.count("{momento}") > 1:
                errores.append(f"{donde}: {{momento}} repetido")
            if "{Actor}" in t and not t.startswith("{Actor}"):
                errores.append(f"{donde}: {{Actor}} fuera del inicio")
            if re.match(r"\{(actor|un_actor|lugar|por_lugar|momento)\}", t):
                errores.append(f"{donde}: empieza con marcador en minúscula")
            if re.search(r"\b(de|a)\s+\{(actor|lugar)\}", t, re.I):
                errores.append(f"{donde}: «de/a + el» sin contraer")
            if PROHIBIDO.search(t) or EXTRA.search(t):
                m = PROHIBIDO.search(t) or EXTRA.search(t)
                errores.append(f"{donde}: contenido prohibido {m.group(0)!r}")
            for m in CONCUERDA.finditer(re.sub(r"\{[^{}]*\}", "", t)):
                avisos.append(f"{m.group(0):10} | {t}")
            # relleno con actores de ambos géneros, momento vacío y lleno
            for (act, un), lug, mom in itertools.product(ACTORES, lugares_prueba, MOMENTOS):
                crudo = llenar(t, act, un, lug, mom)
                s = limpiar(crudo)
                if crudo != s and re.sub(r" +([.,;:!?])", r"\1", re.sub(r"[ \t]+", " ", crudo)).strip() != s:
                    errores.append(f"{donde}: limpieza inesperada")
                problemas = [p for p, r in [("doble espacio", r"  "), ("espacio antes de coma", r" ,"), ("coma doble", r",\s*,"),
                                            ("coma antes de punto", r",\s*[.!?]"), ("coma colgando", r",$"), ("empieza con coma", r"^,"),
                                            ("de el / a el", r"\b(de|a) el\b"), ("sin punto final", r"[^.!?]$"), ("marcador sin llenar", r"[{}]")]
                             if re.search(r, s)]
                if not s[:1].isupper() and not s[:1] in "¿¡":
                    problemas.append("no empieza en mayúscula")
                if len(s) > 90:
                    problemas.append(f"{len(s)} caracteres lleno")
                for p in problemas:
                    errores.append(f"{donde}: {p} -> {s!r}")
                    break
for a in ACCIONES:
    if genericos[a] != 1:
        errores.append(f"{a}: {genericos[a]} grupos «*» (debe haber 1)")
dups = {k: v for k, v in lineas.items() if len(v) > 1}
for k, v in dups.items():
    errores.append(f"línea repetida ×{len(v)}: {k!r}\n      " + "\n      ".join(v))

# --- cobertura ---
total_var = sum(len(g["variantes"]) for g in grupos)
print(f"grupos: {len(grupos)}  variantes: {total_var}  líneas: {total_var*3}  (únicas: {len(lineas)})")
print(f"pares acción × lugar con grupo propio: {sum(len(v) for v in pares.values())}\n")
print(f"{'acción':11} grupos  lugares propios")
for a in ACCIONES:
    print(f"{a:11} {1 + len(pares[a]):>5}   {' '.join(pares[a]) or '—'}")
print("\nlugares → acciones con grupo propio:")
por_lugar = collections.Counter(l for v in pares.values() for l in v)
print("  " + ", ".join(f"{l} {por_lugar[l]}" for l in LUGARES))

uniq_av = sorted(set(avisos))
print(f"\nrevisión manual de concordancia ({len(uniq_av)} líneas con palabras sensibles):")
for x in uniq_av:
    print("  " + x)
print(f"\nERRORES: {len(errores)}")
for e in errores[:80]:
    print("  - " + e)
sys.exit(1 if errores else 0)
