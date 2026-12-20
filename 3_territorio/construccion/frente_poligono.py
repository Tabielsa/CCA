"""
Frente medido de las parcelas del poligono receptor Entorno Azopardo (L7, aprobada el 20/12/2026).

En un eje, el frente es el que da al eje y lo mide plano_10_1.py. En un poligono vale el frente a
cualquier calle, asi que aca se toma como frente la suma de los lados del contorno que la parcela
no comparte con otra parcela de su manzana. Despues se clasifica la forma:

  un_frente  todos los lados libres en una sola direccion y sobre una sola linea: se mide sin
             ambiguedad y se escribe en frente_geom_m (sugerencia editable, como en los ejes).
  pasante    lados libres paralelos sobre dos lineas (frente a dos calles opuestas).
  varias     lados libres en mas de una direccion (esquina, varias calles o manzana entera).

En pasante y varias no se escribe frente: el Codigo no dice que frente cuenta ni como se aplican
los casos A, B y C (que describen parcelas flanqueadas por dos edificios). Queda en forma_frente
para que el motor lo avise.

Entradas, ya en el repositorio:
  3_territorio/parcelas_cca.csv          parcelas del poligono (columna poligono_receptor)
  3_territorio/visor/teselas/            contornos del parcelario CUR (simplificados a 0,3 m)
Salida: las columnas frente_geom_m y forma_frente de parcelas_cca.csv (solo filas del poligono).

Correr despues de plano_10_1.py y exportar_teselas.py, que reescriben el CSV y las teselas.
Sin dependencias externas. Uso:
  python -I frente_poligono.py
"""
import csv, json, math
from collections import defaultdict
from pathlib import Path

TERR = Path(__file__).resolve().parent.parent
CSV = TERR / "parcelas_cca.csv"
TESELAS = TERR / "visor" / "teselas"
R = 6371008.8
RAD = math.pi / 180
KX, KY = math.cos(-34.62 * RAD) * RAD * R, RAD * R
LADO_MIN_M = 0.5        # lados mas cortos se ignoran (ruido de la simplificacion)
COMPARTIDO_M = 0.6      # un lado es compartido si su punto medio esta a menos de esto de otra parcela
SECTOR_GRADOS = 30      # direcciones agrupadas en sectores de 30 grados
LINEAS_M = 5.0          # lados paralelos separados mas que esto: dos calles (pasante)


def anillos(t, escala):
    """Tesela -> [(smp, [anillo en metros])]"""
    for smp, ans, *_ in t["p"]:
        out = []
        for d in ans:
            x = y = 0
            pts = []
            for i in range(0, len(d), 2):
                x += d[i]; y += d[i + 1]
                pts.append((x / escala * KX, y / escala * KY))
            pts.append(pts[0])
            out.append(pts)
        yield smp.upper(), out


def dist_seg(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def medir(segs_propios, segs_otros):
    libres = []
    for a, b in segs_propios:
        largo = math.dist(a, b)
        if largo < LADO_MIN_M:
            continue
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if not any(dist_seg(m, c, d) < COMPARTIDO_M for c, d in segs_otros):
            libres.append((a, b, largo))
    if not libres:
        return 0.0, "sin_frente"
    sectores = {round(((math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 180)) / SECTOR_GRADOS) % (180 // SECTOR_GRADOS) for a, b, _ in libres}
    total = round(sum(l for *_, l in libres), 2)
    if len(sectores) > 1:
        return total, "varias"
    a0, b0, l0 = max(libres, key=lambda s: s[2])
    ux, uy = (b0[0] - a0[0]) / l0, (b0[1] - a0[1]) / l0
    off = [-uy * ((a[0] + b[0]) / 2 - a0[0]) + ux * ((a[1] + b[1]) / 2 - a0[1]) for a, b, _ in libres]
    return total, ("pasante" if max(off) - min(off) > LINEAS_M else "un_frente")


def main():
    with CSV.open(encoding="utf-8", newline="") as f:
        filas = list(csv.DictReader(f))
    cab = list(filas[0].keys())
    if "forma_frente" not in cab:
        cab.append("forma_frente")
    poligono = {r["smp"].upper(): r for r in filas if r["poligono_receptor"]}
    indice = json.loads((TESELAS / "indice.json").read_text(encoding="utf-8"))
    escala = indice["escala"]
    por_mz = defaultdict(list)
    for smp in poligono:
        por_mz["-".join(smp.split("-")[:2])].append(smp)

    resumen = defaultdict(int)
    for mz, smps in por_mz.items():
        claves = indice["manzanas"].get(mz, [])
        claves = claves if isinstance(claves, list) else [claves]
        segs = {}
        for k in claves:
            t = json.loads((TESELAS / f"{k}.json").read_text(encoding="utf-8"))
            for smp, ans in anillos(t, escala):
                if smp.startswith(mz + "-"):
                    segs[smp] = [(c[i], c[i + 1]) for c in ans for i in range(len(c) - 1)]
        for smp in smps:
            r = poligono[smp]
            if smp not in segs:
                r["frente_geom_m"], r["forma_frente"] = "", "sin_geometria"
                resumen["sin_geometria"] += 1
                continue
            otros = [s for o, ss in segs.items() if o != smp for s in ss]
            total, forma = medir(segs[smp], otros)
            r["forma_frente"] = forma
            r["frente_geom_m"] = f"{total}" if forma == "un_frente" else ""
            resumen[forma] += 1

    with CSV.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cab, lineterminator="\n")
        w.writeheader()
        for r in filas:
            w.writerow({k: r.get(k, "") or "" for k in cab})
    print(f"{len(poligono)} parcelas en el poligono:", dict(resumen))


if __name__ == "__main__":
    main()
