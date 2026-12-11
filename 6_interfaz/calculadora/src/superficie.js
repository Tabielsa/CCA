// Superficie de una parcela medida sobre el parcelario (teselas del visor), para sugerirla en APEV.
// Baja solo el indice y la tesela de la manzana; no carga el mapa.
import urlIndice from "@proyecto/3_territorio/visor/teselas/indice.json?url";
import { decodificarTesela, teselasDeSmp } from "@proyecto/7_visualizacion/teselas.js";
import { superficieParcela } from "./flujo.js";

const URLS = Object.fromEntries(Object.entries(import.meta.glob("@proyecto/3_territorio/visor/teselas/*_*.json", { query: "?url", import: "default", eager: true }))
  .map(([k, u]) => [k.split("/").pop().replace(/\.json$/, ""), u]));

let indice = null;
const cache = new Map();

/** m2 de la parcela, o null si no figura en el parcelario. normalizar: M.normalizarSMP. */
export async function medirSuperficie(smp, normalizar) {
  if (cache.has(smp)) return cache.get(smp);
  indice ??= await fetch(urlIndice).then((r) => r.json());
  let m2 = null;
  for (const k of teselasDeSmp(indice, smp)) {
    if (!URLS[k]) continue;
    const f = decodificarTesela(await fetch(URLS[k]).then((r) => r.json())).find((x) => normalizar(x.properties.smp) === smp);
    if (f) { m2 = superficieParcela(f); break; }
  }
  cache.set(smp, m2);
  return m2;
}
