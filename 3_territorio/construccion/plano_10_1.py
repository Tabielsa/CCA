"""
Construye la geometria del Plano 10.1 (CUR) a partir de:
  - las delimitaciones textuales del CUR (delimitaciones.json),
  - el callejero oficial de la Ciudad (BA Data),
  - la capa parcelaria del Codigo Urbanistico (BA Data). Procedencia y fecha en 3_territorio/parcelario.json.

Salidas (en 3_territorio/):
  plano_10_1.geojson   poligonos y tramos en WGS84, con metodo y fuente
  parcelas_cca.csv     indice por SMP: ADPS, poligono emisor, APEV, eje/tramo frentista, datos de la UE.
                       Incluye toda parcela con algun atributo CCA y todas las catalogadas segun el parcelario (L9)
  construccion/informe_plano_10_1.json   controles de calidad

Uso:
  python -I plano_10_1.py --datos <carpeta con callejero.geojson y "Código Urbanístico/*.shp">
Dependencias: shapely, pyproj, pyshp (requirements.txt)
"""
import argparse, csv, json, math, sys, unicodedata
from pathlib import Path

import shapefile
from pyproj import Transformer
from shapely import STRtree
from shapely.geometry import shape, mapping, Point, LineString, MultiLineString
from shapely.ops import unary_union, polygonize, linemerge, substring, transform

AQUI = Path(__file__).resolve().parent
TERR = AQUI.parent
GKBA = "+proj=tmerc +lat_0=-34.6297166 +lon_0=-58.4627 +k=0.9999980 +x_0=100000 +y_0=100000 +ellps=intl +towgs84=-148,136,90,0,0,0,0 +units=m +no_defs"
A_GK = Transformer.from_crs("EPSG:4326", GKBA, always_xy=True).transform
A_WGS = Transformer.from_crs(GKBA, "EPSG:4326", always_xy=True).transform

TOL_TOCA = 25.0          # m: una cara "toca" una calle limite si comparte este largo de borde
TOL_FRENTE = 1.5         # m: diferencia admitida entre la parcela y el frente de su manzana
MAX_FRENTE = 45.0        # m: distancia maxima eje-frente de manzana


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ----------------------------------------------------------------- carga
def cargar_callejero(ruta):
    d = json.loads(Path(ruta).read_text(encoding="utf-8"))
    calles = {}
    for f in d["features"]:
        p = f["properties"]
        if not f["geometry"]:
            continue
        g = transform(A_GK, shape(f["geometry"]))
        calles.setdefault(p["nomoficial"], []).append((g, p))
    return calles


def lineas(calles, nombres):
    out = []
    for n in nombres:
        if n not in calles:
            raise KeyError(f"Calle no encontrada en el callejero: {n}")
        out += [g for g, _ in calles[n]]
    return unary_union(out)


def cargar_parcelas(ruta_shp):
    r = shapefile.Reader(str(ruta_shp), encoding="utf-8")
    campos = ["smp", "sm", "adps", "microcentr", "catalogado", "plano_l", "uni_edif_1", "fot_em_1", "dist_1_esp", "dist_cpu_1", "barrio", "comuna"]
    geoms, props = [], []
    for i, sr in enumerate(r.iterShapeRecords(fields=campos)):
        g = shape(sr.shape.__geo_interface__)
        if g.is_empty:
            continue
        if not g.is_valid:
            g = g.buffer(0)
        geoms.append(g)
        props.append(sr.record.as_dict())
    log("parcelas", len(geoms))
    return geoms, props


# ----------------------------------------------------------------- poligonos por anillo de calles
import networkx as nx
from shapely.geometry import Polygon
from shapely.ops import nearest_points

GAP_MAX = 250.0      # m: dos calles consecutivas que no se cruzan se unen si sus extremos distan menos que esto
GAP_CIERRE = 2500.0  # m: tramo "calle a ceder sin nombre oficial" del texto
PUENTE_MAX = 400.0   # m: discontinuidad maxima de una misma calle en el callejero
DUDA_FRENTE = 3.0    # m: banda sobre TOL_FRENTE en la que el primer frente es dudoso
CIERRE_AREA = 60.0   # m: cierre morfologico para pasar de parcelas a area continua (cruza avenidas y vias)


def _k(c):
    return (round(c[0], 1), round(c[1], 1))


def grafo_calle(calles, variantes):
    G = nx.Graph()
    for n in variantes:
        if n not in calles:
            raise KeyError(f"Calle no encontrada en el callejero: {n}")
        for g, _ in calles[n]:
            for parte in getattr(g, "geoms", [g]):
                cs = list(parte.coords)
                for a, b in zip(cs, cs[1:]):
                    G.add_edge(_k(a), _k(b), weight=math.dist(a, b))
    # una calle puede estar cortada en el callejero (plaza, vias, bulevar): se puentean
    # componentes cuyos nodos mas cercanos distan menos de PUENTE_MAX
    comps = [list(c) for c in nx.connected_components(G)]
    while len(comps) > 1:
        mejor = None
        for x in range(len(comps)):
            for y in range(x + 1, len(comps)):
                for a in comps[x]:
                    for b in comps[y]:
                        d = math.dist(a, b)
                        if mejor is None or d < mejor[0]:
                            mejor = (d, a, b, x, y)
        if mejor[0] > PUENTE_MAX:
            break
        d, a, b, x, y = mejor
        G.add_edge(a, b, weight=d, puente=True)
        comps[x] += comps[y]
        del comps[y]
    return G


def _nodo_cercano(G, p):
    return min(G.nodes, key=lambda n: (n[0] - p.x) ** 2 + (n[1] - p.y) ** 2)


def anillo(calles, secuencia):
    """Recorre las calles en el orden del texto, de interseccion en interseccion, y cierra el poligono."""
    cierre_en = None
    calles_seq = []
    for v in secuencia:
        if v == ["*CIERRE*"]:
            cierre_en = len(calles_seq) - 1     # gap largo entre la calle previa y la siguiente
            continue
        calles_seq.append(v)
    n = len(calles_seq)
    Gs = [grafo_calle(calles, v) for v in calles_seq]
    Ls = [lineas(calles, v) for v in calles_seq]
    # juntas entre i e i+1: lista de (nodo_en_i, nodo_en_i+1, gap)
    juntas = []
    for i in range(n):
        j = (i + 1) % n
        x = Ls[i].intersection(Ls[j])
        pts = [g for g in getattr(x, "geoms", [x]) if g.geom_type == "Point"] if not x.is_empty else []
        cands = []
        for p in pts:
            a, b = _nodo_cercano(Gs[i], p), _nodo_cercano(Gs[j], p)
            cands.append((a, b, math.dist(a, b)))
        if not cands:
            pa, pb = nearest_points(Ls[i], Ls[j])
            gap = pa.distance(pb)
            lim = GAP_CIERRE if cierre_en == i else GAP_MAX
            if gap > lim:
                raise ValueError(f"{calles_seq[i][0]} y {calles_seq[j][0]} no se cruzan (gap {gap:.0f} m)")
            cands.append((_nodo_cercano(Gs[i], pa), _nodo_cercano(Gs[j], pb), gap))
        juntas.append(cands)

    def tramo_calle(i, desde, hasta):
        try:
            return nx.shortest_path_length(Gs[i], desde, hasta, weight="weight")
        except nx.NetworkXNoPath:
            return math.inf

    # programacion dinamica sobre el ciclo: fijo la junta de entrada a la calle 0
    mejor = (math.inf, None)
    for c0 in juntas[n - 1]:
        prev = {0: (c0[2], [c0])}
        estado = {id(c0): (c0[2], [c0])}
        cur = [(c0[2], [c0])]
        for i in range(n - 1):
            nuevo = []
            for cj in juntas[i]:
                best = (math.inf, None)
                for costo, cam in cur:
                    entrada = cam[-1][1]
                    c = costo + tramo_calle(i, entrada, cj[0]) + cj[2]
                    if c < best[0]:
                        best = (c, cam + [cj])
                nuevo.append(best)
            cur = [x for x in nuevo if x[1] is not None]
        for costo, cam in cur:
            c = costo + tramo_calle(n - 1, cam[-1][1], c0[0])
            if c < mejor[0]:
                mejor = (c, cam)
    if mejor[1] is None or mejor[0] == math.inf:
        raise ValueError("No hay recorrido cerrado")
    cam = mejor[1]                       # [junta n-1 (entrada a 0), junta 0, junta 1, ..., junta n-2]
    coords = []
    gaps = []
    sinteticos = []   # tramos del borde que no son calle del callejero: uniones entre calles y puentes sobre cortes
    for i in range(n):
        entrada = cam[i][1]
        salida = cam[i + 1][0] if i < n - 1 else cam[0][0]
        camino = nx.shortest_path(Gs[i], entrada, salida, weight="weight")
        for a, b in zip(camino, camino[1:]):
            if Gs[i][a][b].get("puente"):
                sinteticos.append(LineString([a, b]))
        coords += camino
        junta = cam[i + 1] if i < n - 1 else cam[0]
        gaps.append(round(junta[2], 1))
        if junta[2] > 1.0:
            sinteticos.append(LineString([junta[0], junta[1]]))
    poli = Polygon(coords).buffer(0)
    if poli.geom_type == "MultiPolygon":
        poli = max(poli.geoms, key=lambda g: g.area)
    return poli, {"perimetro_m": round(mejor[0]), "area_ha": round(poli.area / 1e4, 2), "gaps_m": gaps,
                  "tramos_sinteticos_m": round(sum(s.length for s in sinteticos)), "_sinteticos": sinteticos}


def poligono_por_calles(calles, secuencia):
    try:
        return anillo(calles, secuencia)
    except Exception as e:
        return None, {"error": str(e)}


# ----------------------------------------------------------------- tramos de ejes
def tramo(calles, base, desde, hasta):
    lb = linemerge(lineas(calles, base))
    p0 = lb.intersection(lineas(calles, desde))
    p1 = lb.intersection(lineas(calles, hasta))
    if p0.is_empty or p1.is_empty:
        raise ValueError(f"Sin interseccion {base} con {desde if p0.is_empty else hasta}")
    partes = list(lb.geoms) if isinstance(lb, MultiLineString) else [lb]
    # si la base esta partida, se une en una sola linea por cercania de extremos
    if len(partes) > 1:
        lb2 = linemerge(unary_union([p for p in partes]).buffer(0.5).boundary) if False else None
    mejor = None
    for parte in partes:
        for a in getattr(p0, "geoms", [p0]):
            for b in getattr(p1, "geoms", [p1]):
                if parte.distance(a) < 1 and parte.distance(b) < 1:
                    s0, s1 = sorted([parte.project(a), parte.project(b)])
                    seg = substring(parte, s0, s1)
                    if mejor is None or seg.length < mejor.length:
                        mejor = seg
    if mejor is None:
        # base en varias piezas: se arma con todas las piezas entre ambos puntos
        a = min(getattr(p0, "geoms", [p0]), key=lambda x: x.distance(lb))
        b = min(getattr(p1, "geoms", [p1]), key=lambda x: x.distance(lb))
        corredor = LineString([a, b]).buffer(60)
        mejor = linemerge(lb.intersection(corredor))
    return mejor


def frente_geometrico(parcela, linea, banda=1.5, max_angulo=30.0):
    """Largo de los lados de la parcela que dan al eje: segmentos del contorno con ambos
    extremos a <= (distancia de la parcela al eje + banda) y casi paralelos al eje."""
    d0 = parcela.distance(linea)
    total = 0.0
    for poly in getattr(parcela, "geoms", [parcela]):
        cs = list(poly.exterior.coords)
        for a, b in zip(cs, cs[1:]):
            pa, pb = Point(a), Point(b)
            if pa.distance(linea) > d0 + banda or pb.distance(linea) > d0 + banda:
                continue
            seg = math.dist(a, b)
            if seg < 0.05:
                continue
            m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            s_ = linea.project(m)
            q0, q1 = linea.interpolate(max(0, s_ - 5)), linea.interpolate(min(linea.length, s_ + 5))
            dx, dy = q1.x - q0.x, q1.y - q0.y
            cosang = abs((b[0] - a[0]) * dx + (b[1] - a[1]) * dy) / (seg * (math.hypot(dx, dy) or 1))
            if cosang >= math.cos(math.radians(max_angulo)):
                total += seg
    return round(total, 2)


def lado(segmento, punto):
    (x0, y0), (x1, y1) = segmento.coords[0], segmento.coords[-1]
    return (x1 - x0) * (punto.y - y0) - (y1 - y0) * (punto.x - x0)  # >0 izquierda


def frentistas(linea, geoms, props, arbol, manz_dist_cache=None):
    """Parcelas del primer frente: su distancia al eje no excede la del frente de su manzana + TOL."""
    idx = arbol.query(linea.buffer(MAX_FRENTE))
    cerca = {}
    for i in idx:
        d = geoms[i].distance(linea)
        if d <= MAX_FRENTE:
            cerca[i] = d
    dm = {}
    for i, d in cerca.items():
        sm = props[i]["sm"]
        dm[sm] = min(dm.get(sm, 1e9), d)
    out, dudosos = [], []
    L = linea.length
    for i, d in cerca.items():
        exceso = d - dm[props[i]["sm"]]
        if exceso > TOL_FRENTE:
            if exceso <= TOL_FRENTE + DUDA_FRENTE:
                dudosos.append(i)        # cerca del umbral de primer frente: no se decide
            continue
        s = linea.project(geoms[i].centroid)
        if s <= 0.5 or s >= L - 0.5:   # parcela que proyecta fuera del tramo (esquinas de la calle transversal)
            pc = linea.interpolate(s)
            if geoms[i].centroid.distance(pc) > d + 30:
                continue
        out.append(i)
    return out, dudosos


# ----------------------------------------------------------------- principal
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", required=True)
    a = ap.parse_args()
    datos = Path(a.datos)
    D = json.loads((AQUI / "delimitaciones.json").read_text(encoding="utf-8"))
    calles = cargar_callejero(datos / "callejero.geojson")
    log("calles", len(calles))
    geoms, props = cargar_parcelas(next((datos).rglob("*.shp")))
    arbol = STRtree(geoms)
    cent = [g.representative_point() for g in geoms]
    arbol_c = STRtree(cent)
    RB = D["_regla_borde"]   # regla B validada el 13/11/2026
    global DUDA_FRENTE
    DUDA_FRENTE = float(RB["frente_dudoso_m"])

    def marcar(i, etiqueta):
        asign[i].setdefault("bordes", set()).add(etiqueta)

    def marcar_borde_poligono(poli, sinteticos, etiqueta):
        """Borde dudoso solo donde la reconstruccion adivina:
        (1) parcelas que el borde atraviesa (el borde no va por la calle) y
        (2) parcelas cerca de tramos sinteticos (uniones entre calles que no se cruzan, puentes sobre cortes)."""
        n = set()
        z = poli.boundary.buffer(RB["cortadas_m"])
        for i in arbol.query(z):
            if geoms[i].intersects(z):
                n.add(i)
        for sx in sinteticos:
            zs = sx.buffer(RB["sinteticos_m"])
            for i in arbol_c.query(zs):
                if zs.contains(cent[i]):
                    n.add(i)
        for i in n:
            marcar(i, etiqueta)
        return len(n)

    feats, informe = [], {"poligonos": {}, "ejes": {}, "controles": {}}
    asign = {i: {} for i in range(len(geoms))}

    def agregar(geom, props_f):
        feats.append({"type": "Feature", "properties": props_f, "geometry": mapping(transform(A_WGS, geom))})

    # --- ADPS y Microcentro: del parcelario oficial (campos adps / microcentr)
    for campo, nombre, art in (("adps", "Area de Desarrollo Prioritario Sur", "CUR 7.2.13.1"), ("microcentr", "Microcentro (campo del parcelario)", "CUR 10.13")):
        sel = [geoms[i] for i, p in enumerate(props) if p[campo] == "SI"]
        g = unary_union([x.buffer(CIERRE_AREA) for x in sel]).buffer(-CIERRE_AREA)
        partes = [Polygon(pp.exterior) for pp in getattr(g, "geoms", [g]) if pp.area > 5e4]   # sin huecos: el area es continua
        g = unary_union(partes)
        ajenas = sum(1 for i in arbol_c.query(g) if g.contains(cent[i]) and props[i][campo] != "SI")
        agregar(g, {"capa": campo, "id": nombre, "_art": art, "metodo": f"union de parcelas con {campo}=SI (parcelario CUR) cerrada {CIERRE_AREA} m, sin huecos"})
        informe["poligonos"][nombre] = {"parcelas": len(sel), "area_ha": round(g.area / 1e4, 1), "parcelas_internas_sin_marca": ajenas}
        for i, p in enumerate(props):
            if p[campo] == "SI":
                asign[i][campo] = True
        if campo == "adps":
            adps_geom = g
            informe["poligonos"][nombre]["parcelas_en_borde"] = 0   # pertenencia por campo oficial: sin borde reconstruido
        else:
            micro_dataset = g

    # --- Poligonos por calles limite
    for capa in ("poligonos_emisores_adps", "poligonos_apev", "poligonos_receptores"):
        for pid, nombres in D[capa].items():
            if pid.startswith("_"):
                continue
            poli, info = poligono_por_calles(calles, nombres)
            sinteticos = info.pop("_sinteticos", [])
            informe["poligonos"][pid] = info
            if poli is None:
                log("SIN POLIGONO", pid, info)
                continue
            agregar(poli, {"capa": capa, "id": pid, "_art": D[capa]["_art"], "metodo": "cara del grafo del callejero oficial limitada por las calles del texto"})
            hits = [i for i in arbol_c.query(poli) if poli.contains(cent[i])]
            info["parcelas"] = len(hits)
            if capa == "poligonos_emisores_adps":
                info["parcelas_fuera_adps"] = sum(1 for i in hits if props[i]["adps"] != "SI")
            if pid == "Microcentro":
                inter = poli.intersection(micro_dataset).area
                info["iou_vs_campo_microcentr"] = round(inter / poli.union(micro_dataset).area, 3)
            for i in hits:
                asign[i][capa] = pid
            info["parcelas_en_borde"] = marcar_borde_poligono(poli, sinteticos, f"{capa}:{pid}")

    # --- Ejes receptores: tramos y frentistas
    for eje, tramos in D["ejes_receptores"].items():
        if eje.startswith("_"):
            continue
        informe["ejes"][eje] = []
        for k, t in enumerate(tramos):
            try:
                linea = tramo(calles, t["base"], t["desde"], t["hasta"])
            except Exception as e:
                informe["ejes"][eje].append({"tramo": k, "error": str(e)})
                log("ERROR tramo", eje, k, e)
                continue
            fr, dud = frentistas(linea, geoms, props, arbol)
            for i in dud:
                asign[i].setdefault("bordes", set()).add(f"eje:{eje}")
            extremos = linea.boundary   # extremos de todas las piezas del tramo
            n_ext = 0
            for i in arbol_c.query(extremos.buffer(RB["extremos_eje_m"])):
                if extremos.distance(cent[i]) <= RB["extremos_eje_m"] and geoms[i].distance(linea) <= MAX_FRENTE:
                    asign[i].setdefault("bordes", set()).add(f"eje:{eje}")
                    n_ext += 1
            if t.get("excluir_distrito"):
                fr = [i for i in fr if t["excluir_distrito"] not in (props[i]["dist_1_esp"] or "")]
            if t["veredas"] == "par":
                segs = calles[t["base"][0]]
                fr2 = []
                for i in fr:
                    c = cent[i]
                    g, p = min(segs, key=lambda gp: gp[0].distance(c))
                    izq = lado(g, c) > 0
                    alt = p["alt_izqini"] if izq else p["alt_derini"]
                    if alt and int(alt) % 2 == 0:
                        fr2.append(i)
                fr = fr2
            for i in fr:
                asign[i].setdefault("ejes", []).append(eje)
                asign[i].setdefault("frente_geom_m", frente_geometrico(geoms[i], linea))
            agregar(linea, {"capa": "eje_receptor", "id": eje, "tramo": k, "veredas": t["veredas"], "_art": D["ejes_receptores"]["_art"], "metodo": "calle base del callejero cortada entre las calles del texto"})
            if fr:
                huella = unary_union([geoms[i] for i in fr])
                agregar(huella, {"capa": "parcelas_frentistas", "id": eje, "tramo": k, "_art": D["ejes_receptores"]["_art"], "metodo": f"primer frente de manzana a <= {MAX_FRENTE} m del eje, tolerancia {TOL_FRENTE} m"})
            # control de proyeccion: el frente de manzana deberia estar a distancia similar de cada lado del eje
            dist_lado = {"izq": [], "der": []}
            for i in fr:
                c = cent[i]
                s = linea.project(c)
                p0, p1 = linea.interpolate(max(0, s - 5)), linea.interpolate(min(linea.length, s + 5))
                lado_ = "izq" if lado(LineString([p0, p1]), c) > 0 else "der"
                dist_lado[lado_].append(geoms[i].distance(linea))
            med = {k_: round(sorted(v)[len(v) // 2], 1) if v else None for k_, v in dist_lado.items()}
            informe["ejes"][eje].append({"tramo": k, "largo_m": round(linea.length), "frentistas": len(fr), "en_borde_extremos": n_ext, "frente_dudoso": len(dud), "mediana_retiro_m": med})

    # --- Calles con plano limite por contexto
    for cid, nombres in D["calles_plano_limite_por_contexto"].items():
        if cid.startswith("_"):
            continue
        linea = linemerge(lineas(calles, nombres))
        fr, dud = frentistas(linea, geoms, props, arbol)
        for i in dud:
            asign[i].setdefault("bordes", set()).add(f"calle_por_contexto:{cid}")
        for i in fr:
            asign[i]["calle_por_contexto"] = cid
            asign[i].setdefault("frente_geom_m", frente_geometrico(geoms[i], linea))
        agregar(linea, {"capa": "calle_plano_limite_por_contexto", "id": cid, "_art": D["calles_plano_limite_por_contexto"]["_art"]})
        informe["ejes"][cid] = [{"frentistas": len(fr)}]

    # --- Controles
    emis = [f for f in feats if f["properties"]["capa"] == "poligonos_emisores_adps"]
    informe["controles"]["emisores_dentro_de_adps"] = {f["properties"]["id"]: informe["poligonos"][f["properties"]["id"]].get("parcelas_fuera_adps") for f in emis}

    # --- Escritura
    fc = {"type": "FeatureCollection", "name": "plano_10_1",
          "_meta": {"fuente": "Construido desde texto CUR + callejero BA Data + parcelario CUR BA Data (archivo del 13/05/2025, sin fecha de corte declarada; ver 3_territorio/parcelario.json)", "crs": "EPSG:4326", "script": "3_territorio/construccion/plano_10_1.py"},
          "features": feats}
    (TERR / "plano_10_1.geojson").write_text(json.dumps(fc, ensure_ascii=False), encoding="utf-8")

    with open(TERR / "parcelas_cca.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        # El frente del poligono receptor (Entorno Azopardo) y la columna forma_frente los agrega despues frente_poligono.py
        w.writerow(["smp", "adps", "microcentro", "poligono_emisor", "poligono_apev", "poligono_receptor", "ejes_frentista", "calle_por_contexto", "catalogado", "plano_l_ue", "uni_edif_1", "fot_em_1", "dist_1_esp", "dist_cpu_1", "barrio", "comuna", "bordes", "frente_geom_m"])
        n = 0
        for i, a_ in asign.items():
            # L9 (validada 15/11/2026): tambien las catalogadas fuera del Plano 10.1, que pueden emitir como catalogado
            if not a_ and not (props[i]["catalogado"] and float(props[i]["catalogado"]) > 0):
                continue
            p = props[i]
            w.writerow([p["smp"], int(bool(a_.get("adps"))), int(bool(a_.get("microcentr"))), a_.get("poligonos_emisores_adps", ""), a_.get("poligonos_apev", ""),
                        a_.get("poligonos_receptores", ""), "|".join(a_.get("ejes", [])), a_.get("calle_por_contexto", ""), p["catalogado"], p["plano_l"], p["uni_edif_1"],
                        p["fot_em_1"], p["dist_1_esp"], p["dist_cpu_1"], p["barrio"], p["comuna"], "|".join(sorted(a_.get("bordes", []))), a_.get("frente_geom_m", "")])
            n += 1
    informe["parcelas_indexadas"] = n
    informe["parcelas_en_algun_borde"] = sum(1 for a_ in asign.values() if a_.get("bordes"))
    informe["regla_borde"] = RB
    (AQUI / "informe_plano_10_1.json").write_text(json.dumps(informe, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(informe, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
