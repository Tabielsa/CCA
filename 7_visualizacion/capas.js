// Capa 7: capas cartograficas del Plano 10.1 reconstruido. Especificaciones de
// estilo MapLibre puras (sin importar MapLibre ni React): la interfaz las monta.
import { C } from "./estiloBase.js";

export const LEYENDA = [
  { id: "emisores", t: "Poligonos emisores, ADP Sur", color: C.pizarra, forma: "plano" },
  { id: "apev", t: "Areas de Promocion de Espacios Verdes", color: C.terracota, forma: "plano-claro" },
  { id: "receptores", t: "Ejes y poligono receptor", color: C.oliva, forma: "linea" },
  { id: "frentistas", t: "Parcelas receptoras candidatas", color: C.oliva, forma: "plano" },
  { id: "borde", t: "Borde dudoso: indeterminada", color: C.terracota, forma: "plano" },
  { id: "adps", t: "Area de Desarrollo Prioritario Sur", color: C.terracota, forma: "trazo" },
];

/** Capas a partir de dos fuentes GeoJSON: "plano" (Plano 10.1) y "receptoras" (parcelas). */
export function capasPlano() {
  const capa = (v) => ["==", ["get", "capa"], v];
  return [
    { id: "p-emisores", type: "fill", source: "plano", filter: capa("poligonos_emisores_adps"), paint: { "fill-color": C.pizarra, "fill-opacity": 0.28 } },
    { id: "p-emisores-l", type: "line", source: "plano", filter: capa("poligonos_emisores_adps"), paint: { "line-color": C.pizarra, "line-width": 1.6 } },
    { id: "p-apev", type: "fill", source: "plano", filter: capa("poligonos_apev"), paint: { "fill-color": C.terracota, "fill-opacity": 0.2 } },
    { id: "p-apev-l", type: "line", source: "plano", filter: capa("poligonos_apev"), paint: { "line-color": C.terracota, "line-width": 1.4 } },
    { id: "p-receptor", type: "fill", source: "plano", filter: capa("poligonos_receptores"), paint: { "fill-color": C.oliva, "fill-opacity": 0.3 } },
    { id: "p-adps", type: "line", source: "plano", filter: capa("adps"), paint: { "line-color": C.terracota, "line-width": 2, "line-dasharray": [3, 2] } },
    { id: "p-ejes", type: "line", source: "plano", filter: capa("eje_receptor"), paint: { "line-color": C.oliva, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3, 16, 7] } },
    { id: "p-contexto", type: "line", source: "plano", filter: capa("calle_plano_limite_por_contexto"), paint: { "line-color": C.oliva, "line-width": 3, "line-dasharray": [2, 1.5] } },
    { id: "r-parcelas", type: "fill", source: "receptoras", minzoom: 13, maxzoom: 15,
      paint: { "fill-color": ["case", ["get", "borde"], C.terracota, C.oliva], "fill-opacity": ["case", ["boolean", ["feature-state", "sel"], false], 0.95, 0.55] } },
    { id: "r-parcelas-l", type: "line", source: "receptoras", minzoom: 14, maxzoom: 15, paint: { "line-color": C.arena2, "line-width": 0.8 } },
  ];
}

export const CAPAS_INTERACTIVAS = ["r-parcelas", "pc-fill"];

/** Encuadre inicial: la Ciudad, girada como la lamina (rio arriba). */
export const VISTA_CIUDAD = { center: [-58.445, -34.615], zoom: 11.3, bearing: 90 };

/** Parcelario completo (fuente "parcelario", con propiedad cat de teselas.js/categoriaParcela). */
export const COLORES_PARCELA = {
  receptora: C.oliva, borde: C.terracota, emisor: C.pizarra, apev: C.terracota, catalogado: C.carbon, adps: C.arena4, fuera: C.arena2,
};
export const LEYENDA_PARCELAS = [
  { id: "receptora", t: "Receptora candidata (eje o polígono)" },
  { id: "emisor", t: "En polígono emisor, ADP Sur" },
  { id: "apev", t: "En Área de Promoción de Espacios Verdes" },
  { id: "catalogado", t: "Catalogada según el parcelario (indicio)" },
  { id: "adps", t: "ADP Sur, fuera de polígono emisor" },
  { id: "borde", t: "Borde dudoso: no se estima" },
  { id: "fuera", t: "Sin régimen CCA en el Plano reconstruido" },
].map((l) => ({ ...l, color: COLORES_PARCELA[l.id] }));

export function capasParcelario() {
  const sel = ["boolean", ["feature-state", "sel"], false];
  const color = ["case", sel, "#dfe3d6", ["match", ["get", "cat"], ...Object.entries(COLORES_PARCELA).flat(), C.arena2]];
  return [
    { id: "pc-fill", type: "fill", source: "parcelario", minzoom: 15,
      paint: { "fill-color": color, "fill-opacity": ["case", sel, 0.9, ["==", ["get", "cat"], "fuera"], 0.25, ["==", ["get", "cat"], "adps"], 0.45, 0.6] } },
    { id: "pc-line", type: "line", source: "parcelario", minzoom: 15,
      paint: { "line-color": ["case", sel, C.carbon, C.arena4], "line-width": ["case", sel, 2.4, 0.6] } },
  ];
}
