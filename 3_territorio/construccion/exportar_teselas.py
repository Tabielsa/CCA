"""
Exporta el parcelario CUR completo en teselas livianas para elegir la parcela en el mapa (capa 7):
  3_territorio/visor/teselas/indice.json   grilla, caja WGS84 de cada tesela y teselas de cada manzana
                                           (para ir a un SMP sin bajar todo el parcelario)
  3_territorio/visor/teselas/<i>_<j>.json  parcelas cuyo centroide cae en la celda

Misma fuente que parcelas_cca.csv (parcelario del Codigo Urbanistico). Solo geometria y SMP:
los atributos se leen del indice en el navegador, para que haya una sola fuente de datos.
Formato de cada tesela: {"p": [[smp, [anillo, ...], (1 si el parcelario la marca catalogada)], ...]} con cada anillo en enteros
(grados x 1e6, unos 10 cm) codificados en diferencias: [x0, y0, dx1, dy1, ...].
Uso:
  python -I exportar_teselas.py --datos <carpeta con "Codigo Urbanistico/*.shp">
"""
import argparse, json
from pathlib import Path

import shapefile
from shapely.geometry import shape
from shapely.ops import transform

from plano_10_1 import A_WGS, TERR

CELDA_M = 600         # lado de la celda en metros (GKBA)
SIMPLIFICAR_M = 0.3   # tolerancia de simplificacion en metros, antes de pasar a WGS84
ESCALA = 1_000_000


def codificar(anillo):
    pts = [(round(x * ESCALA), round(y * ESCALA)) for x, y in anillo[:-1]]
    out, px, py = [], 0, 0
    for x, y in pts:
        out += [x - px, y - py]
        px, py = x, y
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", required=True)
    a = ap.parse_args()
    out = TERR / "visor" / "teselas"
    out.mkdir(parents=True, exist_ok=True)
    for f in out.glob("*.json"):
        f.unlink()

    shp = next(Path(a.datos).rglob("*.shp"))
    rd = shapefile.Reader(str(shp), encoding="utf-8")
    celdas, vistos = {}, set()
    for sr in rd.iterShapeRecords(fields=["smp", "catalogado"]):
        smp = (sr.record["smp"] or "").upper()
        if not smp or smp in vistos:
            continue
        vistos.add(smp)
        g = shape(sr.shape.__geo_interface__)
        if g.is_empty:
            continue
        if not g.is_valid:
            g = g.buffer(0)
        c = g.centroid
        k = f"{int(c.x // CELDA_M)}_{int(c.y // CELDA_M)}"
        w = transform(A_WGS, g.simplify(SIMPLIFICAR_M))
        partes = list(w.geoms) if w.geom_type == "MultiPolygon" else [w]
        anillos = [codificar(list(p.exterior.coords)) for p in partes if p.geom_type == "Polygon" and len(p.exterior.coords) >= 4]
        if not anillos:
            continue
        caja = w.bounds
        t = celdas.setdefault(k, {"p": [], "caja": list(caja)})
        cat = sr.record["catalogado"]
        t["p"].append([sr.record["smp"], anillos] + ([1] if cat and float(cat) > 0 else []))
        b = t["caja"]
        t["caja"] = [min(b[0], caja[0]), min(b[1], caja[1]), max(b[2], caja[2]), max(b[3], caja[3])]

    procedencia = json.loads((TERR / "parcelario.json").read_text(encoding="utf-8"))
    indice = {"_fuente": "Parcelario del Codigo Urbanistico (GCBA), el mismo de parcelas_cca.csv", "parcelario": procedencia,
              "celda_m": CELDA_M, "simplificacion_m": SIMPLIFICAR_M, "escala": ESCALA, "teselas": {}}
    manzanas = {}
    for k, t in celdas.items():
        for smp, *_ in t["p"]:
            m = "-".join(smp.upper().split("-")[:2])
            if k not in manzanas.setdefault(m, []):
                manzanas[m].append(k)
    indice["manzanas"] = {m: v[0] if len(v) == 1 else v for m, v in manzanas.items()}
    total = 0
    for k, t in celdas.items():
        (out / f"{k}.json").write_text(json.dumps({"p": t["p"]}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        indice["teselas"][k] = [round(v, 6) for v in t["caja"]]
        total += len(t["p"])
    (out / "indice.json").write_text(json.dumps(indice, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"teselas": len(celdas), "parcelas": total}))


if __name__ == "__main__":
    main()
