// Vista Mapa: Plano 10.1 reconstruido y parcelario completo sobre el mapa base de marca.
// Se elige la parcela con un clic, por SMP o con el teclado (Enter toma la del centro).
import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
import "maplibre-gl/dist/maplibre-gl.css";
import { estiloBase } from "@proyecto/7_visualizacion/estiloBase.js";
import { capasPlano, capasParcelario, CAPAS_INTERACTIVAS, VISTA_CIUDAD } from "@proyecto/7_visualizacion/capas.js";
import { decodificarTesela, teselasVisibles, teselasDeSmp, teselasEnPunto, parcelaEnPunto, categoriaParcela, cajaFeature } from "@proyecto/7_visualizacion/teselas.js";
import { normalizarDireccion, pareceDireccion } from "./direcciones.js";
import urlIndiceTeselas from "@proyecto/3_territorio/visor/teselas/indice.json?url";
import { leerRecientes, sumarReciente } from "./recientes.js";
import { ALCANCE } from "@proyecto/motor/index.js";
import { ATRIBUCION_BA_DATA, leyendaUnica, categoriaLeyenda, simplificarCapa, filasFichaMapa, rotulosPlano } from "./flujo.js";
import { AvisoCorto } from "./Resultado.jsx";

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
  const [cargando, setCargando] = useState(false);  // teselas del parcelario en camino
  const angosto = typeof matchMedia === "function" && matchMedia("(max-width: 700px)").matches;

  useEffect(() => {
    const map = new maplibregl.Map({ container: caja.current, style: estiloBase(), ...VISTA_CIUDAD, attributionControl: { compact: true, customAttribution: ATRIBUCION_BA_DATA } });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.on("error", (ev) => { if (/tiles\.openfreemap|Failed to fetch|NetworkError/i.test(String(ev?.error?.message ?? ev?.error ?? ""))) setMapaCaido(true); });

    const teselas = new Map();            // clave -> features decodificadas
    let indice = null, elegida = null, vivo = true, rotulos = [];
    const mostrarRotulos = () => {
      const ver = map.getZoom() < ZOOM_PARCELARIO - 0.5 && api.current?.capas?.plano !== false;
      rotulos.forEach((m) => (m.getElement().style.display = ver ? "" : "none"));
    };
    let enCurso = 0;
    const pendientes = new Map();         // clave -> promesa en camino (no se pide dos veces)
    const bajar = (k) => {
      if (!pendientes.has(k)) pendientes.set(k, fetch(URLS[k]).then((r) => r.json()).then((t) => {
        const fs = decodificarTesela(t, indice.escala);
        fs.forEach((f) => { const P = M.parcela(f.properties.smp); f.properties.cat = categoriaParcela(P, f.properties.catalogada); });
        teselas.set(k, fs);
      }).finally(() => pendientes.delete(k)));
      return pendientes.get(k);
    };
    const pedir = async (claves) => {
      const faltan = claves.filter((k) => !teselas.has(k) && URLS[k]);
      if (!faltan.length) return;
      enCurso++; setCargando(true);
      try { await Promise.all(faltan.map(bajar)); } finally { if (--enCurso === 0 && vivo) setCargando(false); }
    };
    const visibles = () => teselasVisibles(indice, map.getBounds().toArray().flat());
    const pintar = (extra = []) => {
      const claves = new Set([...visibles(), ...extra]);
      map.getSource("parcelario")?.setData({ type: "FeatureCollection", features: [...claves].flatMap((k) => teselas.get(k) ?? []) });
      if (elegida) marcar(elegida);
    };
    const actualizar = async () => {
      setZoom(map.getZoom());
      mostrarRotulos();
      if (!indice || map.getZoom() < ZOOM_PARCELARIO - 0.5) return;
      const v = visibles();
      if (v.length > 40) return;
      await pedir(v);
      if (vivo) pintar();
    };
    // Mientras el mapa vuela al destino, baja las teselas de alrededor (unos 400 m), para no esperar al final
    const anticipar = ([w, s, e, n]) => { const d = 0.004; pedir(teselasVisibles(indice, [w - d, s - d, e + d, n + d])).then(() => { if (vivo) pintar(); }); };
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
      pintar(claves);
      const [w, s, e, n] = cajaFeature(r.feature);
      map.fitBounds([[w, s], [e, n]], { padding: 120, maxZoom: 17.5, duration: 900 });
      anticipar([w, s, e, n]);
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
      pintar(claves);
      const [w, s, e, n] = cajaFeature(f);
      map.fitBounds([[w, s], [e, n]], { padding: 120, maxZoom: 17.5, duration: 900 });
      anticipar([w, s, e, n]);
      map.once("moveend", () => { pintar(claves); elegir(f.properties.smp, f.properties.cat); });
    };
    const alCentro = () => {
      const c = map.project(map.getCenter());
      const f = map.queryRenderedFeatures(c, { layers: CAPAS_INTERACTIVAS.filter((l) => map.getLayer(l)) })[0];
      if (f) elegir(f.properties.smp);
      else setAviso("No hay una parcela en el centro del mapa. Acercate más (desde el zoom 15 se ve el parcelario).");
    };
    api.current = { ir, irAPunto, alCentro, map, mostrarRotulos, capas: { plano: true, parcelario: true } };

    map.on("load", async () => {
      map.addSource("plano", { type: "geojson", data: visor.plano });
      map.addSource("receptoras", { type: "geojson", data: visor.receptoras, promoteId: "smp" });
      map.addSource("parcelario", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "smp" });
      capasParcelario().map(simplificarCapa).forEach((c) => map.addLayer(c));
      capasPlano().map(simplificarCapa).forEach((c) => map.addLayer(c));
      // Rotulos en HTML (Montserrat, sin tipografias del mapa base): nombre del eje o poligono a zoom bajo
      rotulos = rotulosPlano(visor.plano).map((r) => {
        const el = document.createElement("span");
        el.className = "rotulo-mapa " + r.tipo;
        el.textContent = r.t;
        return new maplibregl.Marker({ element: el }).setLngLat(r.punto).addTo(map);
      });
      mostrarRotulos();
      indice = await fetch(urlIndiceTeselas).then((r) => r.json());
      if (foco) ir(foco); else actualizar();
    });
    map.on("moveend", actualizar);
    map.on("zoom", mostrarRotulos);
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
    api.current.capas = capas;
    api.current.mostrarRotulos?.();
  }, [capas]);

  const P = sel ? M.parcela(sel.smp) : null;
  const accion = sel ? ACCION[sel.cat] : null;
  const cat = sel ? categoriaLeyenda(sel.cat) : null;
  const { corta, resto } = filasFichaMapa(P);
  // El parcelario se dibuja desde el zoom 15: antes, sus colores no van en la leyenda
  const leyenda = leyendaUnica({ ...capas, parcelario: capas.parcelario && zoom >= ZOOM_PARCELARIO - 0.5 });
  const alertas = sel ? [
    sel.direccion && sel.distancia_m > 0 && { corto: `Parcela más cercana, a ${sel.distancia_m.toLocaleString("es-AR")} m`, largo: "El punto de USIG cae fuera de toda parcela (sobre la calle). Se tomó la más cercana: verificá que sea el lote." },
    sel.tipo === "calle_y_calle" && { corto: "Esquina: una de las parcelas que la forman", largo: "Es una esquina: se tomó una de las parcelas que la forman. Verificá que sea el lote." },
    P?.bordes.length > 0 && { corto: "Borde dudoso de la reconstrucción", largo: `Parcela en borde dudoso del Plano 10.1 reconstruido (${P.bordes.join(", ")}): la pertenencia no se estima.` },
  ].filter(Boolean) : [];

  return (
    <section className="vista-mapa">
      <header className="titulo">
        <h1>Mapa</h1>
        <p>Elegí la parcela con un clic, por SMP o con el teclado. Plano 10.1 reconstruido desde el texto del Código, el callejero y el parcelario oficiales: no es la geometría oficial y la pertenencia de cada parcela es una estimación.</p>
      </header>
      <div className="mapa-trabajo">
        <div className="mapa-col">
          {mapaCaido && <p className="mapa-caido">El mapa base no responde. Las capas del Plano 10.1 y el parcelario se dibujan igual, sin calles de fondo.</p>}
          <div className="mapa-marco">
            <div className="mapa" ref={caja} />
            {cargando && <p className="cargando-mapa" role="status">Cargando el parcelario…</p>}
            {leyenda.length > 0 && (
              <details className="leyenda-mapa" open={!angosto}>
                <summary>Referencias</summary>
                <ul className="leyenda">
                  {leyenda.map((l) => <li key={l.id}><span className={"muestra " + l.forma} style={{ "--c": l.color }} />{l.t}</li>)}
                </ul>
              </details>
            )}
          </div>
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
          <p className="fuente-parcelario">{/^parcelario/i.test(M.parcelario?.fuente ?? "") ? M.parcelario.fuente : `Parcelario ${M.parcelario?.fuente ?? "del Código Urbanístico"}`}, {fecha}. Direcciones con el normalizador de USIG (GCBA).</p>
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
              <div className="franja-sel" style={{ "--c": cat?.color ?? "var(--arena-3)" }} data-forma={cat?.forma}>
                <b>{sel.smp}</b>
                <span>{P ? `${P.barrio}, comuna ${P.comuna}` : sel.direccion ?? ""}</span>
                <span className="lectura">{cat?.t ?? "Sin lectura del Plano"}</span>
              </div>
              {sel.direccion && P && <p className="direccion-usig">{sel.direccion}</p>}
              {alertas.map((x, i) => (
                <details key={i} className="alerta-linea"><summary>{x.corto}</summary><p>{x.largo}</p></details>
              ))}
              {P ? (
                <>
                  {corta.map((x) => <div key={x.k} className="dato"><span>{x.rotulo}</span><b>{x.valor}</b></div>)}
                  <details className="mas-datos">
                    <summary>Más datos</summary>
                    {resto.map((x) => <div key={x.k} className="dato"><span>{x.rotulo}</span><b>{x.valor}</b></div>)}
                  </details>
                </>
              ) : (
                <p className="ayuda">{sel.cat === "catalogado"
                  ? "Catalogada según el parcelario (indicio). Fuera de los polígonos y ejes del Plano 10.1: solo podría generar CCA como catalogado."
                  : "Fuera de los polígonos, ejes y franjas de borde del Plano 10.1 reconstruido, y no catalogada según el parcelario: no tiene atributos CCA en el índice."}</p>
              )}
              {accion && <button type="button" className="primario" onClick={() => onEvaluar(sel.smp, accion.via)}>{accion.t}</button>}
              <details className="otro-regimen">
                <summary>{accion ? "Evaluar con otro régimen" : "Evaluar con un régimen"}</summary>
                <div>{OTRAS.filter(([v]) => v !== accion?.via).map(([v, t]) => <button key={v} type="button" onClick={() => onEvaluar(sel.smp, v)}>{t}</button>)}</div>
              </details>
              <AvisoCorto className="pie-ficha" texto={ALCANCE} antes={`Así figura en el parcelario CUR (${fecha}); confirmalo con el certificado catastral. `} />
            </div>
          )}

          <h3>Capas</h3>
          <div className="capas">
            <label><input type="checkbox" checked={capas.plano} onChange={(x) => setCapas({ ...capas, plano: x.target.checked })} />Plano 10.1 reconstruido</label>
            <label><input type="checkbox" checked={capas.parcelario} onChange={(x) => setCapas({ ...capas, parcelario: x.target.checked })} />Parcelario completo</label>
          </div>

        </aside>
      </div>
    </section>
  );
}
