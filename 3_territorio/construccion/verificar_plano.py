"""
Dibuja plano_10_1.geojson con la orientacion del Plano 10.1 oficial (rio arriba)
para compararlo lado a lado con la lamina del Anexo I de la Ley 6.776.
Uso: python -I verificar_plano.py <salida.png>
"""
import json, sys
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from shapely.geometry import shape
from shapely.affinity import rotate

TERR = Path(__file__).resolve().parent.parent
fc = json.loads((TERR / "plano_10_1.geojson").read_text(encoding="utf-8"))
COL = {"adps": ("none", "#d98a2b"), "microcentr": ("none", "#999999"), "poligonos_emisores_adps": ("#9fb3c8", "#2E3E46"),
       "poligonos_apev": ("#f2c4c4", "#c46a6a"), "poligonos_receptores": ("#9fc29a", "#5A6B49"),
       "eje_receptor": (None, "#5A6B49"), "parcelas_frentistas": ("#5A6B49", "#5A6B49"), "calle_plano_limite_por_contexto": (None, "#8a6a4a")}
fig, ax = plt.subplots(figsize=(10, 13), dpi=110)
for f in fc["features"]:
    g = rotate(shape(f["geometry"]), 90, origin=(-58.44, -34.61))   # rio arriba, como la lamina
    cap = f["properties"]["capa"]
    fc_, ec = COL.get(cap, ("none", "k"))
    geoms = getattr(g, "geoms", [g])
    for gg in geoms:
        if gg.geom_type == "Polygon":
            x, y = gg.exterior.xy
            ax.fill(x, y, facecolor=fc_ if fc_ else "none", edgecolor=ec, linewidth=1.6 if cap == "adps" else 0.8,
                    linestyle="--" if cap == "adps" else "-", alpha=0.85 if cap != "adps" else 1)
        elif gg.geom_type == "LineString":
            x, y = gg.xy
            ax.plot(x, y, color=ec, linewidth=2.2)
    if cap in ("poligonos_emisores_adps", "poligonos_apev", "poligonos_receptores", "eje_receptor"):
        c = g.centroid
        ax.annotate(f["properties"]["id"] + (f" t{f['properties']['tramo']}" if "tramo" in f["properties"] else ""), (c.x, c.y), fontsize=6)
ax.set_aspect(1 / 0.82)
ax.axis("off")
fig.savefig(sys.argv[1], bbox_inches="tight")
print(sys.argv[1])
