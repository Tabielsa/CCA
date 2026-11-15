// Mapa base con la paleta del manual de marca. Teselas vectoriales abiertas de
// OpenFreeMap (esquema OpenMapTiles, datos OpenStreetMap). Sin rotulos: la unica
// tipografia de la interfaz es Montserrat, en HTML.
export const C = {
  pizarra: "#2E3E46", oliva: "#5A6B49", arena: "#EDE8DF", arena2: "#f6f3ee", arena3: "#e3ddd1",
  arena4: "#d6cfc1", terracota: "#8A6A4A", carbon: "#111111", agua: "#cdd3d1", verde: "#dde2d2",
};

export function estiloBase({ edificios3d = false } = {}) {
  return {
    version: 8,
    sources: {
      omt: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> Datos de <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' },
    },
    layers: [
      { id: "fondo", type: "background", paint: { "background-color": C.arena } },
      { id: "agua", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": C.agua } },
      { id: "parques", type: "fill", source: "omt", "source-layer": "park", paint: { "fill-color": C.verde } },
      { id: "verde", type: "fill", source: "omt", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["grass", "wood"]]], paint: { "fill-color": C.verde } },
      { id: "vias-ff", type: "line", source: "omt", "source-layer": "transportation", filter: ["==", ["get", "class"], "rail"], paint: { "line-color": C.arena4, "line-width": 1.2 } },
      { id: "calles", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["minor", "service", "tertiary", "secondary"]]],
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 16, 6, 18, 14] } },
      { id: "avenidas", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["primary", "trunk", "motorway"]]],
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 1, 16, 10, 18, 24] } },
      edificios3d
        ? { id: "edificios", type: "fill-extrusion", source: "omt", "source-layer": "building", minzoom: 14,
            paint: { "fill-extrusion-color": C.arena4, "fill-extrusion-opacity": 0.85,
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], 9], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0] } }
        : { id: "edificios", type: "fill", source: "omt", "source-layer": "building", minzoom: 14, paint: { "fill-color": C.arena3 } },
    ],
  };
}
