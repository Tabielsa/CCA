"""
Exporta la geometria de las frentistas de cada eje receptor para la vista "¿Hacia dónde?" (etapa 5.2, paso 5):
  3_territorio/visor/candidatas.json

Por eje: todas las frentistas con su forma real, en metros, rotadas para que el eje quede horizontal
(norte arriba antes de rotar), y el trazo del eje (o el contorno del poligono, en Entorno Azopardo).
La misma geometria sirve para la franja del eje y para la ficha de cada candidata (un recorte
alrededor de la parcela, con sus linderas frentistas).

Es un derivado de dibujo: no agrega ni cambia ningun dato. Que parcela es candidata lo decide
destinosPorEje (8_registro/conciliacion.js) en vivo, con el indice del motor; este archivo solo
trae las formas.

Entradas, todas ya en el repositorio:
  3_territorio/parcelas_cca.csv          que frentistas tiene cada eje (ejes_frentista, poligono_receptor)
  3_territorio/visor/receptoras.geojson  forma de cada frentista
  3_territorio/visor/plano_10_1.geojson  trazo de los ejes y contorno del poligono receptor

Sin dependencias externas. Uso:
  python -I exportar_candidatas.py
"""
import csv, json, math
from pathlib import Path

TERR = Path(__file__).resolve().parent.parent
M_LAT = 110540.0      # metros por grado de latitud (aproximacion local, suficiente para dibujar)
M_LON = 111320.0      # metros por grado de longitud en el ecuador
MARGEN_M = 6.0        # aire alrededor de la franja
DEC = 1               # decimales de los trazos (0,1 m)


def anillos(geom):
    """Anillos exteriores de un Polygon, MultiPolygon, LineString o MultiLineString."""
    t, c = geom["type"], geom["coordinates"]
    if t == "Polygon":
        return [c[0]]
    if t == "MultiPolygon":
        return [p[0] for p in c]
    if t == "LineString":
        return [c]
    if t == "MultiLineString":
        return list(c)
    raise ValueError(t)


def eje_principal(pts):
    """Angulo (radianes) de la direccion principal de una nube de puntos (analisis de componentes)."""
    n = len(pts)
    mx = sum(p[0] for p in pts) / n
    my = sum(p[1] for p in pts) / n
    sxx = sum((p[0] - mx) ** 2 for p in pts)
    syy = sum((p[1] - my) ** 2 for p in pts)
    sxy = sum((p[0] - mx) * (p[1] - my) for p in pts)
    return 0.5 * math.atan2(2 * sxy, sxx - syy)


def trazo(lineas, cerrar):
    out = []
    for ln in lineas:
        s = "M" + "L".join(f"{x:.{DEC}f} {y:.{DEC}f}" for x, y in ln)
        out.append(s + ("Z" if cerrar else ""))
    return "".join(out)


def main():
    filas = list(csv.DictReader(open(TERR / "parcelas_cca.csv", encoding="utf-8")))
    por_eje = {}
    for r in filas:
        ejes = r["ejes_frentista"].split("|") if r["ejes_frentista"] else []
        if r["poligono_receptor"]:
            ejes = [r["poligono_receptor"]]
        for e in ejes:
            por_eje.setdefault(e, []).append(r["smp"])

    rec = json.loads((TERR / "visor" / "receptoras.geojson").read_text(encoding="utf-8"))
    forma = {f["properties"]["smp"].upper(): anillos(f["geometry"]) for f in rec["features"]}

    plano = json.loads((TERR / "visor" / "plano_10_1.geojson").read_text(encoding="utf-8"))
    trazos = {}
    for f in plano["features"]:
        p = f["properties"]
        if p.get("capa") == "eje_receptor":
            trazos.setdefault(p["id"], {"lineas": [], "cerrado": False})["lineas"] += anillos(f["geometry"])
        elif p.get("capa") == "poligonos_receptores":
            trazos.setdefault(p["id"], {"lineas": [], "cerrado": True})["lineas"] += anillos(f["geometry"])

    salida, faltan = {}, []
    for eje, smps in sorted(por_eje.items()):
        t = trazos.get(eje)
        if not t:
            raise SystemExit(f"Sin trazo en plano_10_1.geojson para {eje}")
        ref = [pt for ln in t["lineas"] for pt in ln]
        lon0 = sum(p[0] for p in ref) / len(ref)
        lat0 = sum(p[1] for p in ref) / len(ref)
        k = math.cos(math.radians(lat0))
        local = lambda p: ((p[0] - lon0) * M_LON * k, (p[1] - lat0) * M_LAT)
        refm = [local(p) for p in ref]
        # Entorno Azopardo: el contorno no tiene una direccion clara; se usa la de sus parcelas
        if t["cerrado"]:
            refm = [local(p) for s in smps if s.upper() in forma for ln in forma[s.upper()] for p in ln]
        a = eje_principal(refm)
        ca, sa = math.cos(-a), math.sin(-a)
        # rota para dejar el eje horizontal y da vuelta la y (SVG crece hacia abajo)
        rot = lambda p: (p[0] * ca - p[1] * sa, -(p[0] * sa + p[1] * ca))

        parcelas = []
        for s in smps:
            g = forma.get(s.upper())
            if not g:
                faltan.append((eje, s))
                continue
            parcelas.append((s, [[rot(local(p)) for p in ln[:-1]] for ln in g]))
        lineas = [[rot(local(p)) for p in ln] for ln in t["lineas"]]

        xs = [x for _, g in parcelas for ln in g for x, _ in ln] + [x for ln in lineas for x, _ in ln]
        ys = [y for _, g in parcelas for ln in g for _, y in ln] + [y for ln in lineas for _, y in ln]
        x0, y0 = min(xs) - MARGEN_M, min(ys) - MARGEN_M
        mover = lambda ln: [(x - x0, y - y0) for x, y in ln]
        salida[eje] = {
            "w": round(max(xs) - x0 + MARGEN_M, DEC),
            "h": round(max(ys) - y0 + MARGEN_M, DEC),
            "rotacion_grados": round(math.degrees(a), 2),
            "eje": trazo([mover(ln) for ln in lineas], t["cerrado"]),
            "eje_cerrado": t["cerrado"],
            "parcelas": {s: trazo([mover(ln) for ln in g], True) for s, g in parcelas},
        }

    if faltan:
        raise SystemExit(f"{len(faltan)} frentistas sin forma en receptoras.geojson, por ejemplo {faltan[:3]}")
    doc = {
        "_meta": {
            "descripcion": "Formas de las frentistas por eje, en metros, rotadas para que el eje quede horizontal. Solo para dibujar.",
            "fuentes": ["3_territorio/parcelas_cca.csv", "3_territorio/visor/receptoras.geojson", "3_territorio/visor/plano_10_1.geojson"],
            "generado_por": "3_territorio/construccion/exportar_candidatas.py",
        },
        "ejes": salida,
    }
    out = TERR / "visor" / "candidatas.json"
    out.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out.relative_to(TERR.parent)}: {len(salida)} ejes, {sum(len(e['parcelas']) for e in salida.values())} frentistas, {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
