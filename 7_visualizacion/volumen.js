// Capa 7: volumen de una parcela receptora a partir de la salida de evaluarReceptora.
// Muestra volumen, no m2. Dibuja solo los retiros que la norma fija con numeros
// (params.receptoras.casos[*].retiros y separacion_ejes_medianeros). Lo que depende
// de datos que no tenemos (fondo de la banda edificable, disposicion PL/PSL,
// linea de edificacion promedio) se declara faltante y no se dibuja.
import { C } from "./estiloBase.js";
import { proyector, anilloExterior, centroide, recortar, lados } from "./geometria.js";

export const NOTA_VOLUMEN =
  "Volumen con los retiros que fija la norma. No incluye el fondo de la banda edificable ni la composicion del proyecto: la volumetria la aprueba la Factibilidad.";

const lineasDe = (geom) => (geom.type === "LineString" ? [geom.coordinates] : geom.type === "MultiLineString" ? geom.coordinates : []);

/**
 * @param feature  parcela receptora (3_territorio/visor/receptoras.geojson)
 * @param r        salida de evaluarReceptora (sus entradas traen los datos del lindero y la UE)
 * @param o        { casos, separaciones, ejes }: params.receptoras.casos, params.receptoras.separacion_ejes_medianeros,
 *                 geometrias (GeoJSON) de los tramos del eje de la parcela
 */
export function volumenReceptora(feature, r, o = {}) {
  // Un lote o un englobamiento (lista de lotes). En el conjunto, el retiro de frente va en
  // cada lote y las separaciones laterales solo en los extremos del bloque.
  const lotes = (Array.isArray(feature) ? feature : [feature]).filter(Boolean);
  const hab = (r?.envolvente?.casos ?? []).filter((c) => c.habilitado);
  if (!lotes.length || !hab.length) return null;
  if (hab[0].altura_sobre_ue_m !== null && hab[0].altura_sobre_ue_m <= 0) return null;   // no queda envolvente para CCA
  const e = r.entradas ?? {};
  const caso = hab[0].caso;
  const tope = hab[0].plano_limite_efectivo_m;
  const ue = Math.min(e.plano_limite_ue_m ?? lotes[0].properties?.plano_l_ue ?? 0, tope);
  const aplicados = [], faltantes = [];

  // Base del volumen CCA: altura de la UE, o la del lindero Entre Medianeras en el caso B
  let base = ue;
  if (caso === "B") {
    if (e.altura_lindero_em_m > 0) { base = Math.min(Number(e.altura_lindero_em_m), tope); aplicados.push({ t: `Base: plano limite del lindero Entre Medianeras, ${base} m`, _art: o.casos?.B?.retiros?._art }); }
    else faltantes.push("Altura del lindero Entre Medianeras (caso B): se toma la UE como base");
  }

  // Proyeccion comun a todos los lotes
  const anillos = lotes.map((f) => anilloExterior(f.geometry));
  const [lon0, lat0] = centroide(anillos.flat());
  const P = proyector(lon0, lat0);
  const totales = anillos.map((a) => a.map(P.aLocal));
  const utiles = totales.map((t) => t);

  const lineas = (o.ejes ?? []).flatMap(lineasDe).map((l) => l.map(P.aLocal));
  const ret = o.casos?.[caso]?.retiros;
  if (!lineas.length || !ret) {
    faltantes.push(!lineas.length ? "Geometria del eje de la parcela: sin ella no se identifica la Linea Oficial y no se dibujan retiros" : `Retiros del caso ${caso} no cargados en params`);
  } else {
    const Ls = totales.map((t) => lados(t, lineas));
    // orden de los lotes a lo largo del frente, mirando desde la calle (izquierda -> derecha)
    const der = [Ls[0].frente.n[1], -Ls[0].frente.n[0]];
    const pos = totales.map((t) => { const c = centroide(t); return c[0] * der[0] + c[1] * der[1]; });
    const iIzq = pos.indexOf(Math.min(...pos)), iDer = pos.indexOf(Math.max(...pos));
    const anotar = new Set();
    const nota = (texto, art) => { if (!anotar.has(texto)) { anotar.add(texto); aplicados.push({ t: texto, _art: art }); } };
    const lateral = (i, lado, d, texto, art) => {
      if (!lado) { faltantes.push(`No se identifico el lateral para: ${texto}`); return; }
      utiles[i] = recortar(utiles[i], lado.m, Ls[i].normalInterior(lado), d);
      nota(texto, art);
    };
    if (ret.linea_oficial_m) {
      totales.forEach((_, i) => { utiles[i] = recortar(utiles[i], Ls[i].frente.m, Ls[i].frente.n, ret.linea_oficial_m); });
      nota(`Retiro de ${ret.linea_oficial_m} m de la Linea Oficial`, ret._art);
    }
    if (ret.laterales) {
      const ueCat = e.unidad_edificabilidad;
      const sep = o.separaciones?.por_unidad_edificabilidad_m?.[ueCat];
      if (sep) {
        lateral(iIzq, Ls[iIzq].izquierda, sep, `Separacion de ${sep} m al eje medianero izquierdo (${ueCat})`, o.separaciones._art);
        lateral(iDer, Ls[iDer].derecha, sep, `Separacion de ${sep} m al eje medianero derecho (${ueCat})`, o.separaciones._art);
      } else faltantes.push("Categoria de la Unidad de Edificabilidad: sin ella no se aplican las separaciones laterales del art. 6.5.2.1.3");
    }
    if (ret.ldp_lindero_em_m) {
      if (e.lado_lindero_em) {
        const i = e.lado_lindero_em === "izquierda" ? iIzq : iDer;
        lateral(i, e.lado_lindero_em === "izquierda" ? Ls[i].izquierda : Ls[i].derecha, ret.ldp_lindero_em_m, `Separacion de ${ret.ldp_lindero_em_m} m de la LDP del lindero Entre Medianeras (${e.lado_lindero_em})`, ret._art);
      } else faltantes.push("Lado del lindero Entre Medianeras (caso B): sin el no se aplica la separacion de 3 m");
    }
    if (lotes.length > 1) nota(`Englobamiento de ${lotes.length} parcelas: separaciones laterales solo en los extremos del conjunto`, null);
    if (caso === "A.2") faltantes.push("Disposicion de los volumenes Perimetro Libre y Semilibre y su separacion (4 m, o 6 m enfrentados): depende del proyecto");
    if (caso === "C") faltantes.push("Linea de Edificacion promedio de los linderos (si difieren mas de 2 m): requiere datos de los linderos");
    faltantes.push("Fondo de la banda edificable (L.F.I. / L.I.B.): no extraido, no se dibuja");
  }
  if (utiles.every((u) => !u.length)) { faltantes.push("Con estos retiros no queda superficie: se muestra la envolvente sin retiros"); totales.forEach((t, i) => (utiles[i] = t)); }

  const poligono = (pts) => ({ type: "Polygon", coordinates: [[...pts.map(P.aGeo), P.aGeo(pts[0])]] });
  const f = (tipo, pts, h0, h1) => ({ type: "Feature", properties: { tipo, h0, h1 }, geometry: poligono(pts) });
  const features = totales.flatMap((t, i) => [f("referencia", t, 0, base), f("sin_retiros", t, base, tope), ...(utiles[i].length ? [f("cca", utiles[i], base, tope)] : [])]);
  return {
    caso,
    lotes: lotes.length,
    alturas: { ue, base, tope, casos: hab.map((c) => ({ caso: c.caso, m: c.plano_limite_efectivo_m })) },
    retiros: { aplicados, faltantes },
    geojson: { type: "FeatureCollection", features },
    capas: [
      { id: "v-ref", type: "fill-extrusion", source: "volumen", filter: ["==", ["get", "tipo"], "referencia"],
        paint: { "fill-extrusion-color": "#b8b2a5", "fill-extrusion-opacity": 0.92, "fill-extrusion-base": ["get", "h0"], "fill-extrusion-height": ["get", "h1"] } },
      { id: "v-cca", type: "fill-extrusion", source: "volumen", filter: ["==", ["get", "tipo"], "cca"],
        paint: { "fill-extrusion-color": C.oliva, "fill-extrusion-opacity": 0.85, "fill-extrusion-base": ["get", "h0"], "fill-extrusion-height": ["get", "h1"] } },
      { id: "v-sin", type: "line", source: "volumen", filter: ["==", ["get", "tipo"], "sin_retiros"], paint: { "line-color": C.terracota, "line-width": 1.5, "line-dasharray": [2, 1.5] } },
    ],
  };
}

/** Centro aproximado de la parcela, para encuadrar la camara. */
export function centro(feature) {
  const fs = Array.isArray(feature) ? feature : [feature];
  return centroide(fs.flatMap((f) => anilloExterior(f.geometry)));
}
