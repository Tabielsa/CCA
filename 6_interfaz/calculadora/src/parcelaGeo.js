// Geometria de una parcela del parcelario (teselas del visor): para la silueta de la cabecera y la
// superficie sugerida en APEV. Baja solo el indice y la tesela de la manzana; no carga el mapa.
import urlIndice from "@proyecto/3_territorio/visor/teselas/indice.json?url";
import { decodificarTesela, teselasDeSmp } from "@proyecto/7_visualizacion/teselas.js";
import { superficieParcela } from "./flujo.js";

const URLS = Object.fromEntries(Object.entries(import.meta.glob("@proyecto/3_territorio/visor/teselas/*_*.json", { query: "?url", import: "default", eager: true }))
  .map(([k, u]) => [k.split("/").pop().replace(/\.json$/, ""), u]));

let indice = null;
const cache = new Map();

/** Feature de la parcela, o null si no figura en el parcelario. normalizar: M.normalizarSMP. */
export async function buscarParcela(smp, normalizar) {
  if (cache.has(smp)) return cache.get(smp);
  indice ??= await fetch(urlIndice).then((r) => r.json());
  let f = null;
  for (const k of teselasDeSmp(indice, smp)) {
    if (!URLS[k]) continue;
    f = decodificarTesela(await fetch(URLS[k]).then((r) => r.json())).find((x) => normalizar(x.properties.smp) === smp) ?? null;
    if (f) break;
  }
  cache.set(smp, f);
  return f;
}

/** m2 de la parcela, o null si no figura en el parcelario. */
export async function medirSuperficie(smp, normalizar) {
  const f = await buscarParcela(smp, normalizar);
  return f ? superficieParcela(f) : null;
}
