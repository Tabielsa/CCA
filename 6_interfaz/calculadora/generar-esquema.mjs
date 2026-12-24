// Genera el esquema del Inicio: la Ciudad en celdas de 170 m, cada una con la categoria que usa el visor.
// Sale de los mismos datos que el mapa (teselas del parcelario CUR, parcelas_cca.csv y plano_10_1.geojson),
// no esta dibujado a mano. Corre en predev y prebuild; la salida (src/esquema.gen.json) no se versiona.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { indiceParcelas, normalizarSMP } from "../../3_territorio/indice.js";
import { decodificarTesela, categoriaParcela } from "../../7_visualizacion/teselas.js";

const raiz = new URL("../../", import.meta.url);
const leer = (p) => readFileSync(new URL(p, raiz), "utf8");
const CELDA = 170; // m
const LAT0 = -34.61, M_LAT = 110574, M_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);

// Orden de prioridad dentro de una celda: manda la categoria mas especifica.
const PRIORIDAD = ["rec", "emi", "apev", "adps", "cat", "fuera"];
const CLASE = { receptora: "rec", borde: "rec", emisor: "emi", apev: "apev", adps: "adps", catalogado: "cat", fuera: "fuera" };

const indice = indiceParcelas(leer("3_territorio/parcelas_cca.csv"));
const P = (smp) => indice.get(normalizarSMP(smp) ?? smp.toUpperCase());

// 1. Centroide aproximado de cada parcela (promedio de vertices del primer anillo)
const puntos = [];
const dir = new URL("3_territorio/visor/teselas/", raiz);
for (const a of readdirSync(dir).filter((x) => /^\d+_\d+\.json$/.test(x))) {
  for (const f of decodificarTesela(JSON.parse(readFileSync(new URL(a, dir), "utf8")))) {
    const anillo = f.geometry.coordinates[0][0];
    let x = 0, y = 0;
    for (let i = 0; i < anillo.length - 1; i++) { x += anillo[i][0]; y += anillo[i][1]; }
    const n = anillo.length - 1;
    puntos.push([x / n, y / n, CLASE[categoriaParcela(P(f.properties.smp), f.properties.catalogada)] ?? "fuera"]);
  }
}

// 2. Caja y proyeccion equirectangular (norte arriba)
let lon0 = Infinity, lonMax = -Infinity, latMin = Infinity, lat1 = -Infinity;
for (const [lo, la] of puntos) { lon0 = Math.min(lon0, lo); lonMax = Math.max(lonMax, lo); latMin = Math.min(latMin, la); lat1 = Math.max(lat1, la); }
const px = (lon) => ((lon - lon0) * M_LON) / CELDA;
const py = (lat) => ((lat1 - lat) * M_LAT) / CELDA;
const W = Math.ceil(px(lonMax)) + 1, H = Math.ceil(py(latMin)) + 1;

// 3. Celdas. Las categorias del Plano 10.1 mandan con una sola parcela en la celda; los catalogados,
// dispersos por toda la Ciudad, solo tiñen la celda si son la mayoria de sus parcelas.
const celdas = new Map(), conteo = new Map();
for (const [lon, lat, c] of puntos) {
  const k = `${Math.floor(px(lon))} ${Math.floor(py(lat))}`;
  const n = conteo.get(k) ?? { cat: 0, total: 0 };
  n.total++; if (c === "cat") n.cat++;
  conteo.set(k, n);
  const ant = celdas.get(k);
  if (!ant || PRIORIDAD.indexOf(c) < PRIORIDAD.indexOf(ant)) celdas.set(k, c);
}
for (const [k, c] of celdas) if (c === "cat" && conteo.get(k).cat * 2 < conteo.get(k).total) celdas.set(k, "fuera");
const paths = Object.fromEntries(PRIORIDAD.map((c) => [c, ""]));
for (const [k, c] of celdas) { const [x, y] = k.split(" "); paths[c] += `M${x} ${y}h.82v.82h-.82z`; }

// 4. Ejes, poligono receptor y rotulos desde el Plano 10.1 reconstruido
const plano = JSON.parse(leer("3_territorio/visor/plano_10_1.geojson"));
const r1 = (v) => Math.round(v * 10) / 10;
const linea = (cs, cerrar) => "M" + cs.map(([lo, la]) => `${r1(px(lo))} ${r1(py(la))}`).join(" L") + (cerrar ? "Z" : "");
const ejes = [], porEje = {}, labels = {};
const centro = (cs) => { const m = cs[Math.floor(cs.length / 2)]; return [r1(px(m[0])), r1(py(m[1]))]; };
for (const f of plano.features) {
  const { capa, id } = f.properties, g = f.geometry;
  if (capa === "eje_receptor") {
    const partes = g.type === "LineString" ? [g.coordinates] : g.coordinates;
    partes.forEach((cs) => { ejes.push(linea(cs)); porEje[id] = (porEje[id] ?? "") + linea(cs); });
    labels[id] ??= centro(partes[0]);
  } else if (capa === "poligonos_receptores") {
    ejes.push(linea(g.coordinates[0], true));
    porEje[id] = linea(g.coordinates[0], true);
    labels[id] = centro(g.coordinates[0]);
  } else if (capa === "poligonos_emisores_adps") {
    const cs = g.coordinates[0];
    labels[id] = [r1(cs.reduce((s, p) => s + px(p[0]), 0) / cs.length), r1(cs.reduce((s, p) => s + py(p[1]), 0) / cs.length)];
  }
}

const salida = { W, H, cell: CELDA, paths, ejes, porEje, labels };
writeFileSync(new URL("./src/esquema.gen.json", import.meta.url), JSON.stringify(salida));
const cuenta = Object.fromEntries(PRIORIDAD.map((c) => [c, [...celdas.values()].filter((x) => x === c).length]));
console.log(`esquema del inicio: ${W}x${H} celdas de ${CELDA} m`, cuenta);
