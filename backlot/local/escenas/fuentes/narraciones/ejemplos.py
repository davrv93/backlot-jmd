import json, re, pathlib, random
d = json.loads((pathlib.Path.home()/"Downloads/OpenMontage/backlot/local/escenas/datos/narraciones.json").read_text())
L = {"carretera":("la carretera","por la carretera"),"montana":("la montaña","en la montaña"),"cielo":("el cielo","en el cielo"),
     "mar":("el mar","sobre el mar"),"lago":("el lago","en el lago"),"playa":("la playa","en la playa"),"espacio":("el espacio","en el espacio"),
     "plaza":("la plaza","en la plaza"),"calle":("la calle","por la calle"),"nieve":("la nieve","sobre la nieve"),"estadio":("el estadio","en el estadio"),
     "selva":("la selva","en la selva"),"rio":("el río","por el río"),"desierto":("el desierto","en el desierto"),"parque":("el parque","en el parque")}
M = {"dia":"","amanecer":"al amanecer","atardecer":"al atardecer","noche":"de noche","lluvia":"bajo la lluvia","niebla":"entre la niebla","nevando":"mientras nieva","viento":"con el viento"}
def buscar(acc, lug):
    for g in d["grupos"]:
        if g["accion"] == acc and lug in g["lugares"]: return g
    return next(g for g in d["grupos"] if g["accion"] == acc and g["lugares"] == ["*"])
casos = [("auto","el auto","un auto","manejar","carretera","atardecer",0),("llama","la llama","una llama","caminar","montana","niebla",2),
         ("condor","el cóndor","un cóndor","planear","montana","amanecer",1),("delfin","el delfín","un delfín","nadar","mar","dia",1),
         ("canoa","la canoa","una canoa","remar","lago","dia",1),("perro","el perro","un perro","correr","playa","atardecer",0),
         ("cohete","el cohete","un cohete","aterrizar","espacio","noche",1),("nino","la niña","una niña","bailar","plaza","noche",1),
         ("mototaxi","la mototaxi","una mototaxi","estacionar","calle","lluvia",0),("pelota","la pelota","una pelota","caer","nieve","nevando",0),
         ("tortuga","la tortuga","una tortuga","caminar","playa","dia",0),("globo","el globo","un globo","flotar","cielo","viento",2)]
for act, a, un, acc, lug, mom, vi in casos:
    g = buscar(acc, lug); v = g["variantes"][vi]
    out = []
    for t in v:
        s = (t.replace("{Actor}", a[0].upper()+a[1:]).replace("{actor}", a).replace("{un_actor}", un)
              .replace("{por_lugar}", L[lug][1]).replace("{lugar}", L[lug][0]).replace("{momento}", M[mom]))
        out.append(re.sub(r" +([.,!?])", r"\1", re.sub(r" +", " ", s)).strip())
    print(f"[{act} · {acc} · {lug} · {mom}] " + " / ".join(out))
