// Busqueda por direccion con el normalizador de direcciones de USIG (GCBA).
// Es el unico servicio externo del calculo: solo devuelve un punto. La parcela se
// identifica despues con el parcelario CUR propio (teselas), no con datos en vivo.
const URL_USIG = "https://servicios.usig.buenosaires.gob.ar/normalizar/";

/**
 * @returns {Promise<{ opciones: [{ direccion, tipo, punto: [lon, lat] | null }], error: string | null }>}
 * Solo direcciones de la Ciudad (cod_partido "caba").
 */
export async function normalizarDireccion(texto, { signal } = {}) {
  const q = new URLSearchParams({ direccion: String(texto ?? "").trim(), geocodificar: "true", srid: "4326", maxOptions: "10" });
  let r;
  try { r = await fetch(`${URL_USIG}?${q}`, { signal }).then((x) => { if (!x.ok) throw new Error(`USIG respondió ${x.status}`); return x.json(); }); }
  catch (e) {
    if (e.name === "AbortError") throw e;
    return { opciones: [], error: "El normalizador de direcciones de la Ciudad (USIG) no responde. Buscá por SMP." };
  }
  const opciones = (r.direccionesNormalizadas ?? []).filter((d) => d.cod_partido === "caba").map((d) => ({
    direccion: d.direccion.replace(/, CABA(, CABA)?$/, ""),
    tipo: d.tipo,
    punto: d.coordenadas ? [Number(d.coordenadas.x), Number(d.coordenadas.y)] : null,
  }));
  if (opciones.length) return { opciones, error: null };
  return { opciones: [], error: r.errorMessage ? `USIG: ${r.errorMessage}.` : "No se encontró esa dirección en la Ciudad." };
}

/** Parece una direccion (tiene letras que no son el sufijo de manzana o parcela de un SMP). */
export const pareceDireccion = (s) => /[a-záéíóúñ]{3,}/i.test(String(s ?? ""));
