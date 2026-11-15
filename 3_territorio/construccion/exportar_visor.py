"""
Exporta la geometria liviana para el visor (capa 7):
  3_territorio/visor/plano_10_1.geojson    capas del Plano 10.1 simplificadas (sin la union de frentistas)
  3_territorio/visor/receptoras.geojson    parcelas receptoras candidatas una por una (frentistas a ejes,
                                           Entorno Azopardo y calles por contexto), con SMP, eje, plano
                                           limite de la UE y bordes dudosos
Requiere haber corrido plano_10_1.py. Uso:
  python -I exportar_visor.py --datos <carpeta con "Codigo Urbanistico/*.shp">
"""
import argparse, csv, json
from pathlib import Path

import shapefile
from shapely.geometry import shape, mapping
from shapely.ops import transform

from plano_10_1 import A_WGS, TERR

SIMPLIFICAR_M = 0.5   # tolerancia de simplificacion en metros (en GKBA, antes de pasar a WGS84)


def redondear(geo, dec=6):
    if isinstance(geo, (list, tuple)):
        return [redondear(x, dec) for x in geo]
    return round(geo, dec)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", required=True)
    a = ap.parse_args()
    out = TERR / "visor"
    out.mkdir(exist_ok=True)

    # 1. Capas del Plano 10.1 sin la huella unida de frentistas (va parcela por parcela)
    fc = json.loads((TERR / "plano_10_1.geojson").read_text(encoding="utf-8"))
    feats = []
    for f in fc["features"]:
        if f["properties"]["capa"] in ("parcelas_frentistas", "microcentr"):
            continue
        g = shape(f["geometry"]).simplify(SIMPLIFICAR_M / 92000, preserve_topology=True)
        m = mapping(g)
        feats.append({"type": "Feature", "properties": f["properties"], "geometry": {"type": m["type"], "coordinates": redondear(m["coordinates"])}})
    (out / "plano_10_1.geojson").write_text(json.dumps({"type": "FeatureCollection", "_meta": fc.get("_meta"), "features": feats}, ensure_ascii=False), encoding="utf-8")

    # 2. Parcelas receptoras candidatas
    sel = {}
    with open(TERR / "parcelas_cca.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r["ejes_frentista"] or r["poligono_receptor"] or r["calle_por_contexto"] or any(b.startswith(("eje:", "calle_por_contexto:")) for b in r["bordes"].split("|") if b):
                sel[r["smp"].upper()] = r
    shp = next(Path(a.datos).rglob("*.shp"))
    rd = shapefile.Reader(str(shp), encoding="utf-8")
    rec = []
    for sr in rd.iterShapeRecords(fields=["smp"]):
        r = sel.get((sr.record["smp"] or "").upper())
        if not r:
            continue
        g = shape(sr.shape.__geo_interface__)
        if not g.is_valid:
            g = g.buffer(0)
        g = transform(A_WGS, g.simplify(0.2))
        m = mapping(g)
        rec.append({"type": "Feature", "properties": {
            "smp": r["smp"], "eje": r["poligono_receptor"] or (r["ejes_frentista"].split("|")[0] if r["ejes_frentista"] else None),
            "calle_por_contexto": r["calle_por_contexto"] or None,
            "plano_l_ue": float(r["plano_l_ue"]) if r["plano_l_ue"] else None,
            "catalogado": int(float(r["catalogado"])) if r["catalogado"] else 0,
            "borde": bool(r["bordes"]), "bordes": r["bordes"] or None},
            "geometry": {"type": m["type"], "coordinates": redondear(m["coordinates"])}})
    (out / "receptoras.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": rec}, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"capas_plano": len(feats), "parcelas_receptoras": len(rec), "seleccionadas_csv": len(sel)}))


if __name__ == "__main__":
    main()
