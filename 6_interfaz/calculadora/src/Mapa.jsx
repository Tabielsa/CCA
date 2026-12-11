// Vista Mapa: Plano 10.1 reconstruido y parcelario completo sobre el mapa base de marca.
// Se elige la parcela con un clic, por SMP o con el teclado (Enter toma la del centro).
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
import "maplibre-gl/dist/maplibre-gl.css";
import { estiloBase } from "@proyecto/7_visualizacion/estiloBase.js";
import { capasPlano, capasParcelario, CAPAS_INTERACTIVAS, LEYENDA, LEYENDA_PARCELAS, VISTA_CIUDAD } from "@proyecto/7_visualizacion/capas.js";
import { decodificarTesela, teselasVisibles, teselasDeSmp, teselasEnPunto, parcelaEnPunto, categoriaParcela, cajaFeature } from "@proyecto/7_visualizacion/teselas.js";
import { normalizarDireccion, pareceDireccion } from "./direcciones.js";
import urlIndiceTeselas from "@proyecto/3_territorio/visor/teselas/indice.json?url";
import { leerRecientes, sumarReciente } from "./recientes.js";
import { ALCANCE } from "@proyecto/motor/index.js";
import { ATRIBUCION_BA_DATA } from "./flujo.js";

const URLS = Object.fromEntries(Object.entries(import.meta.glob("@proyecto/3_territorio/visor/teselas/*_*.json", { query: "?url", import: "default", eager: true }))
  .map(([k, u]) => [k.split("/").pop().replace(/\.json$/, ""), u]));
const ZOOM_PARCELARIO = 15;

const ACCION = {
  receptora: { via: "rec", t: "Evaluar como receptora" },
  emisor: { via: "sur", t: "Calcular CCA generada, ADP Sur" },
  adps: { via: "sur", t: "Calcular CCA generada, ADP Sur" },
  apev: { via: "apev", t: "Calcular CCA generada, APEV" },
  catalogado: { via: "cat", t: "Calcular CCA generada, catalogado" },
};
const OTRAS = [["rec", "Receptora"], ["sur", "ADP Sur"], ["cat", "Catalogado"], ["apev", "APEV"]];

export default function Mapa({ visor, M, foco, onEvaluar }) {
  const fecha = M.version.parcelas?.fecha ?? "sin fecha declarada";
  const caja = useRef(null);
  const api = useRef(null);
  const [sel, setSel] = useState(null);          // { smp, cat, direccion?, distancia_m? }
  const [opciones, setOpciones] = useState(null); // direcciones posibles de USIG
  const [buscando, setBuscando] = useState(false);
  const [mapaCaido, setMapaCaido] = useState(false);
  const [capas, setCapas] = useState({ plano: true, parcelario: true });
  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState(null);
  const [recientes, setRecientes] = useState(leerRecientes);
  const [zoom, setZoom] = useState(VISTA_CIUDAD.zoom);

  useEffect(() => {
    const map = new maplibregl.Map({ container: caja.current, style: estiloBase(), ...VISTA_CIUDAD, attributionControl: { compact: true, customAttribution: ATRIBUCION_BA_DATA } });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.on("error", (ev) => { if (/tiles\.openfreemap|Failed to fetch|NetworkError/i.test(String(ev?.error?.message ?? ev?.error ?? ""))) setMapaCaido(true); });

    const teselas = new Map();            // clave -> features decodificadas
    let indice = null, elegida = null, vivo = true;
    const pedir = async (claves) => {
      await Promise.all(claves.filter((k) => !teselas.has(k) && URLS[k]).map(async (k) => {
        const t = await fetch(URLS[k]).then((r) => r.json());
        const fs = decodificarTesela(t, indice.escala);
        fs.forEach((f) => { const P = M.parcela(f.properties.smp); f.properties.cat = categoriaParcela(P, f.properties.catalogada); });
        teselas.set(k, fs);
      }));
    };
    const visibles = () => teselasVisibles(indice, map.getBounds().toArray().flat());
    const pintar = (extra = []) => {
      const claves = new Set([...visibles(), ...extra]);
      map.getSource("parcelario")?.setData({ type: "FeatureCollection", features: [...claves].flatMap((k) => teselas.get(k) ?? []) });
      if (elegida) marcar(elegida);
    };
    const actualizar = async () => {
      setZoom(map.getZoom());
      if (!indice || map.getZoom() < ZOOM_PARCELARIO - 0.5) return;
      const v = visibles();
      if (v.length > 40) return;
      await pedir(v);
      if (vivo) pintar();
    };
    const marcar = (smp) => {
      for (const src of ["parcelario", "receptoras"]) {
        if (elegida && elegida !== smp) map.setFeatureState({ source: src, id: elegida }, { sel: false });
        map.setFeatureState({ source: src, id: smp }, { sel: true });
      }
      elegida = smp;
    };
    const elegir = (smp, cat, extra = {}) => {
      marcar(smp);
      setSel({ smp, cat: cat ?? categoriaParcela(M.parcela(smp)), ...extra });
      setOpciones(null);
      setRecientes(sumarReciente(smp));
      setAviso(null);
    };
    // Ir a una direccion: USIG da el punto; la parcela sale del parcelario propio
    const irAPunto = async (op) => {
      if (!op.punto) { setAviso(`${op.direccion}: falta la altura (por ejemplo, Av. Cabildo 1996) o una esquina.`); return; }
      const claves = teselasEnPunto(indice, op.punto);
      await pedir(claves);
      const r = parcelaEnPunto(claves.flatMap((k) => teselas.get(k) ?? []), op.punto);
      if (!r) {
        setAviso(`${op.direccion}: no hay parcela a menos de 30 m del punto que da USIG. Elegila en el mapa.`);
        map.flyTo({ center: op.punto, zoom: 17.5 });
        return;
      }
      const [w, s, e, n] = cajaFeature(r.feature);
      map.fitBounds([[w, s], [e, n]], { padding: 120, maxZoom: 17.5, duration: 900 });
      map.once("moveend", () => { pintar(claves); elegir(r.feature.properties.smp, r.feature.properties.cat, { direccion: op.direccion, tipo: op.tipo, distancia_m: r.distancia_m }); });
    };
    const buscarDireccion = async (texto) => {
      setBuscando(true); setOpciones(null); setAviso("Ubicando la dirección con el normalizador de USIG…");
      try {
        const { opciones: ops, error } = await normalizarDireccion(texto);
        if (error) { setAviso(error); return; }
        setAviso(null);
        if (ops.length === 1) irAPunto(ops[0]); else setOpciones(ops);
      } finally { setBuscando(false); }
    };
    // Ir a un SMP: baja las teselas de su manzana, encuadra la parcela y la elige
    const ir = async (texto) => {
      const smp = M.normalizarSMP(texto);
      if (!smp && pareceDireccion(texto)) { if (indice) buscarDireccion(texto); return; }
      if (!smp) { setAviso("No se reconoce ni como SMP ni como dirección. Probá 45-86-9 o Av. Cabildo 1996."); return; }
      if (!indice) return;
      const claves = teselasDeSmp(indice, smp);
      await pedir(claves);
      const f = claves.flatMap((k) => teselas.get(k) ?? []).find((x) => M.normalizarSMP(x.properties.smp) === smp);
      if (!f) { setAviso(`${smp}: no figura en el parcelario CUR (${fecha}). Si la parcela es posterior, por subdivisión o englobamiento, no va a estar. Confirmalo con el certificado de información catastral.`); return; }
      const [w, s, e, n] = cajaFeature(f);
      map.fitBounds([[w, s], [e, n]], { padding: 120, maxZoom: 17.5, duration: 900 });
      map.once("moveend", () => { pintar(claves); elegir(f.properties.smp, f.properties.cat); });
    };
    const alCentro = () => {
      const c = map.project(map.getCenter());
      const f = map.queryRenderedFeatures(c, { layers: CAPAS_INTERACTIVAS.filter((l) => map.getLayer(l)) })[0];
      if (f) elegir(f.properties.smp);
      else setAviso("No hay una parcela en el centro del mapa. Acercate más (desde el zoom 15 se ve el parcelario).");
    };
    api.current = { ir, irAPunto, alCentro, map };

    map.on("load", async () => {
      map.addSource("plano", { type: "geojson", data: visor.plano });
      map.addSource("receptoras", { type: "geojson", data: visor.receptoras, promoteId: "smp" });
      map.addSource("parcelario", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "smp" });
      capasParcelario().forEach((c) => map.addLayer(c));
      capasPlano().forEach((c) => map.addLayer(c));
      indice = await fetch(urlIndiceTeselas).then((r) => r.json());
      if (foco) ir(foco); else actualizar();
    });
    map.on("moveend", actualizar);
    for (const l of CAPAS_INTERACTIVAS) {
      map.on("click", l, (ev) => elegir(ev.features[0].properties.smp));
      map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
    }
    map.getCanvas().addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); alCentro(); }
      if (ev.key === "Escape" && elegida) { for (const src of ["parcelario", "receptoras"]) map.setFeatureState({ source: src, id: elegida }, { sel: false }); elegida = null; setSel(null); }
    });
    return () => { vivo = false; map.remove(); };
  }, [visor, M]);

  // Visibilidad de capas
  useEffect(() => {
    const map = api.current?.map;
    if (!map) return;
    const poner = () => map.getStyle().layers.forEach((l) => {
      const grupo = l.id.startsWith("pc-") ? "parcelario" : /^(p|r)-/.test(l.id) ? "plano" : null;
      if (grupo) map.setLayoutProperty(l.id, "visibility", capas[grupo] ? "visible" : "none");
    });
    map.isStyleLoaded() ? poner() : map.once("load", poner);
  }, [capas]);

  const P = sel ? M.parcela(sel.smp) : null;
  const accion = sel ? ACCION[sel.cat] : null;
  const leyendaCat = LEYENDA_PARCELAS;

  return (
    <section className="vista-mapa">
      <header className="titulo">
        <h1>Mapa</h1>
        <p>Elegí la parcela con un clic, por SMP o con el teclado. Plano 10.1 reconstruido desde el texto del Código, el callejero y el parcelario oficiales: no es la geometría oficial y la pertenencia de cada parcela es una estimación.</p>
      </header>
      <div className="mapa-trabajo">
        <div className="mapa-col">
          {mapaCaido && <p className="mapa-caido">El mapa base no responde. Las capas del Plano 10.1 y el parcelario se dibujan igual, sin calles de fondo.</p>}
          <div className="mapa" ref={caja} />
          <ul className="mapa-teclas">
            <li><kbd>Flechas</kbd> mover</li><li><kbd>+</kbd><kbd>−</kbd> acercar</li><li><kbd>Enter</kbd> elegir la parcela del centro</li><li><kbd>Esc</kbd> soltarla</li>
            {zoom < ZOOM_PARCELARIO - 0.5 && <li className="falta">Acercate para ver el parcelario completo</li>}
          </ul>
        </div>
        <aside className="mapa-panel">
          <h3>Buscar dirección o SMP</h3>
          <form className="buscar" onSubmit={(x) => { x.preventDefault(); api.current?.ir(busca); }}>
            <input type="text" value={busca} onChange={(x) => setBusca(x.target.value)} placeholder="Av. Cabildo 1996 o 25-2-10" aria-label="Buscar por dirección o SMP" />
            <button type="submit" disabled={buscando}>{buscando ? "…" : "Ir"}</button>
          </form>
          {aviso && <p className="aviso-mapa">{aviso}</p>}
          {opciones && (
            <div className="opciones">
              <span>¿Cuál de estas?</span>
              {opciones.map((o, i) => <button key={i} type="button" onClick={() => { setOpciones(null); api.current?.irAPunto(o); }}>{o.direccion}</button>)}
            </div>
          )}
          <div className="fuente-parcelario">
            <b>Parcelario: {M.parcelario?.fuente ?? "Código Urbanístico"}, {fecha}.</b>
            <span>Las parcelas subdivididas o englobadas después no están, y una que ya no existe puede seguir apareciendo. Que figure no prueba que exista así hoy.</span>
            <span>Las direcciones se ubican con el normalizador de USIG (GCBA); la parcela sale de este parcelario.</span>
          </div>
          {recientes.length > 0 && (
            <div className="recientes">
              <span>Recientes</span>
              {recientes.map((s) => <button key={s} type="button" onClick={() => api.current?.ir(s)}>{s}</button>)}
            </div>
          )}

          <h3>Parcela</h3>
          {!sel && <p className="ayuda">Acercate y tocá una parcela. Desde el zoom 15 se dibuja el parcelario completo, coloreado según el Plano 10.1 reconstruido.</p>}
          {sel && (
            <div className="sel">
              {sel.direccion && <div className="dato"><span>Dirección (USIG)</span><b>{sel.direccion}</b></div>}
              <div className="dato"><span>SMP</span><b>{sel.smp}</b></div>
              {sel.direccion && sel.distancia_m > 0 && <p className="alerta">El punto de USIG cae fuera de toda parcela (sobre la calle). Se tomó la más cercana, a {sel.distancia_m.toLocaleString("es-AR")} m: verificá que sea el lote.</p>}
              {sel.tipo === "calle_y_calle" && <p className="alerta">Es una esquina: se tomó una de las parcelas que la forman. Verificá que sea el lote.</p>}
              <p className="identidad">Así figura en el parcelario CUR ({fecha}). Confirmá con el certificado de información catastral que siga existiendo así.</p>
              <p className="aviso-corto">{ALCANCE}</p>
              {P ? (
                <>
                  <div className="dato"><span>Barrio</span><b>{P.barrio}, comuna {P.comuna}</b></div>
                  <div className="dato"><span>Lectura del Plano</span><b>{LEYENDA_PARCELAS.find((l) => l.id === sel.cat)?.t}</b></div>
                  {(P.poligono_receptor || P.ejes.length > 0) && <div className="dato"><span>Eje</span><b>{P.poligono_receptor ?? P.ejes.join(", ")}</b></div>}
                  {P.poligono_emisor && <div className="dato"><span>Polígono emisor</span><b>{P.poligono_emisor}</b></div>}
                  {P.poligono_apev && <div className="dato"><span>APEV</span><b>{P.poligono_apev}</b></div>}
                  <div className="dato"><span>Plano límite de la UE</span><b>{P.plano_l_ue ? `${P.plano_l_ue.toLocaleString("es-AR")} m` : "s/d"}</b></div>
                  {P.frente_geom_m && <div className="dato"><span>Frente al eje, medido</span><b>{P.frente_geom_m.toLocaleString("es-AR")} m</b></div>}
                  {P.distrito_cpu && <div className="dato"><span>Distrito</span><b>{P.distrito ?? P.distrito_cpu}</b></div>}
                  {P.bordes.length > 0 && <p className="alerta">Borde dudoso de la reconstrucción: la pertenencia no se estima.</p>}
                </>
              ) : (
                <p className="ayuda">{sel.cat === "catalogado"
                  ? "Catalogada según el parcelario (indicio). Fuera de los polígonos y ejes del Plano 10.1: solo podría generar CCA como catalogado."
                  : "Fuera de los polígonos, ejes y franjas de borde del Plano 10.1 reconstruido, y no catalogada según el parcelario: no tiene atributos CCA en el índice."}</p>
              )}
              {accion && <button type="button" className="primario" onClick={() => onEvaluar(sel.smp, accion.via)}>{accion.t}</button>}
              <div className="otras">
                <span>{accion ? "Con otro régimen:" : "Evaluar igual como:"}</span>
                {OTRAS.filter(([v]) => v !== accion?.via).map(([v, t]) => <button key={v} type="button" onClick={() => onEvaluar(sel.smp, v)}>{t}</button>)}
              </div>
            </div>
          )}

          <h3>Capas</h3>
          <div className="capas">
            <label><input type="checkbox" checked={capas.plano} onChange={(x) => setCapas({ ...capas, plano: x.target.checked })} />Plano 10.1 reconstruido</label>
            <label><input type="checkbox" checked={capas.parcelario} onChange={(x) => setCapas({ ...capas, parcelario: x.target.checked })} />Parcelario completo</label>
          </div>

          <h3>Referencias</h3>
          <ul className="leyenda">
            {LEYENDA.map((l) => <li key={l.id}><span className={"muestra " + l.forma} style={{ "--c": l.color }} />{l.t}</li>)}
          </ul>
          <h3>Parcelario</h3>
          <ul className="leyenda">
            {leyendaCat.map((l) => <li key={l.id}><span className="muestra plano" style={{ "--c": l.color }} />{l.t}</li>)}
          </ul>
        </aside>
      </div>
    </section>
  );
}
