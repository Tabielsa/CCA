// Volumen 3D de la parcela receptora: referencia hasta el plano limite de la UE
// y envolvente CCA hasta el plano limite del eje. Esquema, sin retiros.
import { useEffect, useRef, useState as useEstado } from "react";
import { ATRIBUCION_BA_DATA } from "./flujo.js";
import * as maplibregl from "maplibre-gl";
maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
import "maplibre-gl/dist/maplibre-gl.css";
import { estiloBase } from "@proyecto/7_visualizacion/estiloBase.js";
import { volumenReceptora, centro, NOTA_VOLUMEN } from "@proyecto/7_visualizacion/volumen.js";

const fmt = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 1 });

export default function Volumen3D({ feature, r, M, ejes }) {
  const caja = useRef(null);
  const mapa = useRef(null);
  const [mapaCaido, setMapaCaido] = useEstado(false);
  const v = volumenReceptora(feature, r, { casos: M.p.receptoras.casos, separaciones: M.p.receptoras.separacion_ejes_medianeros, ejes });

  useEffect(() => {
    if (!v) return;
    const map = new maplibregl.Map({
      container: caja.current, style: estiloBase({ edificios3d: true }), center: centro(feature), zoom: 16.4, pitch: 55, bearing: -30,
      attributionControl: { compact: true, customAttribution: ATRIBUCION_BA_DATA },
    });
    mapa.current = map;
    map.on("error", (ev) => { if (/tiles\.openfreemap|Failed to fetch|NetworkError/i.test(String(ev?.error?.message ?? ev?.error ?? ""))) setMapaCaido(true); });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.on("load", () => {
      map.addSource("volumen", { type: "geojson", data: v.geojson });
      v.capas.forEach((c) => map.addLayer(c));
    });
    return () => map.remove();
  }, [Array.isArray(feature) ? feature.map((f) => f.properties.smp).join("+") : feature?.properties?.smp, !!v]);   // el mapa se crea recien cuando hay caso (los linderos se declaran despues)

  useEffect(() => {
    const map = mapa.current;
    if (!map || !v) return;
    const actualizar = () => map.getSource("volumen")?.setData(v.geojson);
    map.isStyleLoaded() ? actualizar() : map.once("load", actualizar);
  }, [JSON.stringify(v?.geojson)]);

  if (!feature) return <p className="ayuda">La parcela no está entre las receptoras candidatas del Plano 10.1 reconstruido: no hay volumen para mostrar.</p>;
  if (!v) return <p className="ayuda">{r.envolvente.casos.some((c) => c.habilitado) ? "El plano límite de la UE ya alcanza el del caso: no queda envolvente para CCA y no hay volumen para mostrar." : "Sin caso habilitado: no hay envolvente para mostrar."}</p>;
  return (
    <div className="volumen">
      {mapaCaido && <p className="mapa-caido">El mapa base no responde: el volumen se dibuja sin el contexto de edificación. El cálculo no depende del mapa.</p>}
      <div className="mapa mapa-3d" ref={caja} />
      <ul className="leyenda en-linea">
        <li><span className="muestra plano" style={{ "--c": "#5A6B49" }} />Volumen CCA con retiros, caso {v.caso}: de {fmt(v.alturas.base)} a {fmt(v.alturas.tope)} m</li>
        <li><span className="muestra trazo" style={{ "--c": "#8A6A4A" }} />Contorno de la parcela sin retiros</li>
        <li><span className="muestra plano" style={{ "--c": "#b8b2a5" }} />Hasta {v.caso === "B" && v.alturas.base !== v.alturas.ue ? "el lindero Entre Medianeras" : "el plano límite de la UE"}, {fmt(v.alturas.base)} m</li>
        <li><span className="muestra plano" style={{ "--c": "#d6cfc1" }} />Edificación existente (OpenStreetMap)</li>
      </ul>
      {v.retiros.aplicados.length > 0 && <div className="retiros"><b>Retiros aplicados</b><ul>{v.retiros.aplicados.map((x, i) => <li key={i}>{x.t}{x._art ? <small>{x._art}</small> : null}</li>)}</ul></div>}
      {v.retiros.faltantes.length > 0 && <div className="retiros faltan"><b>No dibujado</b><ul>{v.retiros.faltantes.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
      <p className="nota-volumen">{NOTA_VOLUMEN}</p>
    </div>
  );
}
