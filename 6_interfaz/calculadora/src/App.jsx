import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { cargarModelo, cargarVisor } from "./modelo.js";
const Mapa = lazy(() => import("./Mapa.jsx"));
import { opciones, calcularEmisorSur, calcularEmisorCatalogado, calcularEmisorApev, evaluarReceptora } from "@proyecto/motor/index.js";
import { FormSur, FormCatalogado, FormApev, FormReceptora } from "./formularios.jsx";
import Resultado from "./Resultado.jsx";
import Metodo from "./Metodo.jsx";
import { Logotipo, Icono } from "./marca.jsx";
import { conOtraParcela, cifraTraspaso, cifraEfectiva, sugerenciasDesdeTraza, sugerenciaUso, sugerenciaFrente, entradaConSugerenciasUI, ejesParaCifra, vistaInicial, sugerenciaSuperficie, filasFicha, silueta, ejesCercanos, EMISORES, capituloInicial, capituloDeAncla, primerCapituloEnFalta, capitulos } from "./flujo.js";
import Capitulos from "./Capitulos.jsx";
import { medirSuperficie, buscarParcela } from "./parcelaGeo.js";
import Destinos from "./Destinos.jsx";
import Inicio from "./Inicio.jsx";
import { verificarContiguidad, linderasSobreEje } from "@proyecto/3_territorio/englobamiento.js";
import { destinosPorEje } from "@proyecto/motor/index.js";
import { leerRecientes, sumarReciente, leerEnlace, escribirEnlace, armarEnlace } from "./recientes.js";
import { pareceDireccion } from "./direcciones.js";

const REGIMENES = {
  sur: { t: "Área de Desarrollo Prioritario Sur", fn: calcularEmisorSur, F: FormSur },
  cat: { t: "Inmueble catalogado", fn: calcularEmisorCatalogado, F: FormCatalogado },
  apev: { t: "Área de Promoción de Espacios Verdes", fn: calcularEmisorApev, F: FormApev },
  rec: { t: "Parcela receptora", fn: evaluarReceptora, F: FormReceptora },
};

const INICIAL = {
  sur: { parcela: {}, superficies: {}, declaraciones: {} },
  cat: { parcela: {} },
  apev: { parcela: {} },
  rec: { parcela: {}, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" },
};

/** Silueta de la parcela con su forma real; tocarla abre el mapa. Sin parcela, el plano invita a elegirla en el mapa. */
function Silueta({ geo, onMapa, smp }) {
  if (!geo) return (
    <button type="button" className="silueta vacia" onClick={() => onMapa?.(smp ?? null)} disabled={!onMapa} aria-label="Elegir la parcela en el mapa">
      <Icono.pin className="ico" /><span>{smp ? "Ver en el mapa" : "Elegir en el mapa"}</span>
    </button>
  );
  return (
    <button type="button" className="silueta" onClick={() => onMapa?.(smp)} disabled={!onMapa} aria-label="Ver la parcela en el mapa" title="Ver en el mapa">
      <svg viewBox={geo.viewBox} preserveAspectRatio="xMidYMid meet">
        {geo.ejes.map((d, i) => <path key={i} className="eje" d={d} />)}
        <path className="lote" d={geo.parcela} />
      </svg>
      <span>{geo.lado_m} m</span>
    </button>
  );
}

function Ficha({ M, smp, via, geo, onMapa }) {
  if (!smp) return null;
  const norm = M.normalizarSMP?.(smp);
  if (!norm) return (
    <div className="ficha vacia">
      {pareceDireccion(smp) && onMapa
        ? <>Parece una dirección. <button type="button" className="ver-mapa" onClick={() => onMapa(smp)}>Buscar «{smp}» en el mapa</button></>
        : "Formato de SMP no reconocido. Usá sección-manzana-parcela, por ejemplo 45-86-9 o 045-086-009."}
    </div>
  );
  const P = M.parcela(smp);
  const fecha = M.version.parcelas?.fecha ?? "sin fecha declarada";
  if (!P) return <div className="ficha vacia">{norm}: no figura entre las parcelas con atributos CCA. Está fuera de los polígonos, ejes y franjas de borde del Plano 10.1 reconstruido, el SMP no existe o la parcela es posterior al parcelario CUR ({fecha}), por subdivisión o englobamiento.{M.parcelario?.indice_incluye_catalogados ? " Tampoco figura como catalogada en ese parcelario." : ""}</div>;
  const { corta, resto } = filasFicha(P, via);
  const fila = (x) => <div key={x.k} className="dato"><span>{x.rotulo}</span><b>{x.valor}</b><i className={x.origen}>{x.origen}</i></div>;
  return (
    <div className={"ficha corta" + (P.bordes.length ? " borde" : "")}>
      <div className="cabeza">
        <Silueta geo={geo} onMapa={onMapa} smp={norm} />
        <div className="tres">{corta.map(fila)}</div>
      </div>
      {P.bordes.length > 0 && <p className="alerta">Parcela en borde dudoso del Plano 10.1 reconstruido ({P.bordes.join(", ")}). La pertenencia no se estima.</p>}
      <p className="fuente-parcela">Parcelario CUR, {fecha}</p>
      <details className="completa">
        <summary>Ficha completa</summary>
        {resto.map(fila)}
        <p className="identidad">La parcela se toma como figura en el parcelario CUR. Subdivisiones y englobamientos posteriores no están: confirmala con el certificado de información catastral.</p>
      </details>
    </div>
  );
}

/** true en pantallas donde el resultado va debajo del formulario (el corte de .trabajo en estilo.css). */
function useAngosto(q = "(max-width: 1100px)") {
  const [v, setV] = useState(() => typeof matchMedia === "function" && matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const h = () => setV(m.matches); m.addEventListener("change", h); return () => m.removeEventListener("change", h); }, [q]);
  return v;
}

export default function App() {
  const [M, setM] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [vista, setVista] = useState(() => vistaInicial(leerEnlace()));
  const [lado, setLado] = useState("emisor");
  const [regEmisor, setRegEmisor] = useState("sur");
  const [entradas, setEntradas] = useState(INICIAL);
  const [visor, setVisor] = useState(null);
  const [ultimoEmisor, setUltimoEmisor] = useState(null);
  const [foco, setFoco] = useState(null);
  const [recientes, setRecientes] = useState(leerRecientes);
  const [recibido, setRecibido] = useState(null);   // calculo abierto desde un enlace
  const [caps, setCaps] = useState({});              // capitulo abierto por regimen (etapa 5.2)
  const angosto = useAngosto();

  useEffect(() => { cargarModelo().then(setM).catch((e) => setErrorCarga(String(e))); cargarVisor().then(setVisor).catch(() => setVisor(null)); }, []);
  // Elegir una parcela (mapa, enlace o recientes) y abrir la calculadora en el regimen indicado
  const abrir = (smpSel, v = "rec") => {
    setEntradas((x) => ({ ...x, [v]: conOtraParcela(x[v], smpSel, M?.normalizarSMP) }));
    if (v === "rec") setLado("receptor"); else { setLado("emisor"); setRegEmisor(v); }
    setVista("calculadora");
  };
  // Enlace del calculo: #p=SMP&v=regimen&d=entradas&h=huella. Se lee al abrir y reproduce el calculo
  useEffect(() => {
    const L = leerEnlace();
    const v = REGIMENES[L.via] ? L.via : "rec";
    if (!L.smp && !L.datos) return;
    setEntradas((x) => ({ ...x, [v]: { ...INICIAL[v], ...(L.datos ?? {}), parcela: { ...(L.datos?.parcela ?? {}), smp: L.smp ?? undefined } } }));
    if (v === "rec") setLado("receptor"); else { setLado("emisor"); setRegEmisor(v); }
    if (L.datos || L.error) setRecibido({ via: v, huella: L.huella, error: L.error });
    if (L.capitulo) setCaps({ [v]: L.capitulo });
  }, []);
  const verEnMapa = (s) => { setFoco(s); setVista("mapa"); };
  // Puerta del inicio: vista, lado y regimen (flujo.js, destinoDePuerta)
  const irDesdeInicio = (d) => {
    if (d.lado === "receptor") setLado("receptor");
    else if (d.lado === "emisor") { setLado("emisor"); setRegEmisor(d.regimen); }
    if (d.vista === "mapa") setFoco(d.foco ?? null);
    setVista(d.vista);
  };
  const op = useMemo(() => (M ? opciones(M) : null), [M]);

  const via = lado === "receptor" ? "rec" : regEmisor;
  const R = REGIMENES[via];
  const e = entradas[via];
  const set = (nuevo) => setEntradas({ ...entradas, [via]: nuevo });
  const smp = e.parcela?.smp;
  const smpNorm = M?.normalizarSMP?.(smp);
  // El enlace sigue al calculo (parcela, regimen y todo lo declarado); los recientes, a la parcela
  // Capitulo abierto: el elegido, o el del enlace, o el primero. El resultado como capitulo solo existe en pantallas angostas
  const capElegido = capituloInicial(via, caps[via]);
  const capActual = capElegido === "resultado" && !angosto ? capituloInicial(via, null) : capElegido;
  const irCap = (c) => setCaps((x) => ({ ...x, [via]: c }));
  const enlace = useMemo(() => (M ? armarEnlace({ smp: smpNorm, via, e, huella: M.version.params.sha256, capitulo: capActual }) : ""), [M, smpNorm, via, e, capActual]);
  useEffect(() => { if (M) escribirEnlace(smpNorm || enlace.includes("d=") ? enlace : ""); }, [M, enlace]);
  useEffect(() => { if (M && smpNorm && M.parcela(smpNorm)) setRecientes(sumarReciente(smpNorm)); }, [M, smpNorm]);

  // Lo que va al motor: lo cargado por el usuario y, donde no hay, lo que sugiere la interfaz
  // Englobamiento: la contiguidad se verifica con la geometria del parcelario (capa 3)
  const englobe = via === "rec" ? (e.parcela?.englobe ?? []) : [];
  const contiguidad = useMemo(() => (visor && englobe.length && smp ? verificarContiguidad(visor.receptoras.features, [smp, ...englobe]) : null), [visor, smp, englobe.join("|")]);
  // APEV: superficie medida sobre el parcelario, como sugerencia editable (L5)
  const [supMedida, setSupMedida] = useState({});
  // Geometria de la parcela elegida, para la silueta de la cabecera
  const [geoParcela, setGeoParcela] = useState({});
  useEffect(() => {
    if (!M || !smpNorm || smpNorm in geoParcela) return;
    buscarParcela(smpNorm, M.normalizarSMP).then((f) => setGeoParcela((x) => ({ ...x, [smpNorm]: f }))).catch(() => {});
  }, [M, smpNorm]);
  const fGeo = smpNorm ? geoParcela[smpNorm] : null;
  const geo = useMemo(() => {
    if (!fGeo) return null;
    const P = M.parcela(smpNorm);
    return silueta(fGeo, P && (P.ejes.length || P.poligono_receptor) ? ejesCercanos(visor?.plano, fGeo) : []);
  }, [fGeo, visor]);
  useEffect(() => {
    if (!M || via !== "apev" || !smpNorm || smpNorm in supMedida) return;
    medirSuperficie(smpNorm, M.normalizarSMP).then((m2) => setSupMedida((x) => ({ ...x, [smpNorm]: m2 }))).catch(() => {});
  }, [M, via, smpNorm]);
  const supSug = via === "apev" && smpNorm ? sugerenciaSuperficie(supMedida[smpNorm], M?.version?.parcelas?.fecha) : null;
  const entradaMotor = useMemo(() => {
    if (!M) return e;
    const x = entradaConSugerenciasUI(via, e, M, { superficie: supSug });
    if (!contiguidad) return x;
    return { ...x, parcela: { ...x.parcela, englobe_contiguo: contiguidad.contiguas === null ? undefined : contiguidad.contiguas } };
  }, [M, via, e, contiguidad, supSug?.valor]);
  const [resultado, error] = useMemo(() => {
    if (!M) return [null, null];
    try { return [R.fn(M, entradaMotor), null]; } catch (x) { return [null, x.message]; }
  }, [M, R, entradaMotor]);

  // Traspaso: el ultimo calculo emisor queda disponible para la receptora
  useEffect(() => { if (via !== "rec" && resultado) setUltimoEmisor({ via, r: resultado }); }, [via, resultado]);

  // Valores inferidos: sugerencias editables con su procedencia
  const sug = useMemo(() => {
    const s0 = sugerenciasDesdeTraza(resultado);
    if (via === "cat" && M) { const u = sugerenciaUso(M, e.tipologia); if (u) s0.uso = u; }
    if (via === "rec" && M) { const f = sugerenciaFrente(M, e); if (f) s0["parcela.frente_m"] = f; }
    if (supSug) s0["parcela.superficie_parcela_m2"] = supSug;
    return s0;
  }, [resultado, via, M, e.tipologia, supSug?.valor]);

  // Receptora: cifra a ubicar y ejes filtrados por esa cifra
  const traspaso = cifraTraspaso(ultimoEmisor);
  const cifra = cifraEfectiva(entradas.rec, traspaso);
  const ejes = useMemo(() => (M && via === "rec"
    ? ejesParaCifra(M, { ...entradas.rec, plano_limite_ue_m: entradas.rec.plano_limite_ue_m ?? sug.plano_limite_ue_m?.valor }, cifra)
    : null), [M, via, entradas.rec, sug, cifra.valor]);

  // L1 "¿Hacia dónde?": receptora sin parcela elegida
  // "Resolver" en el resultado: abre el capitulo (o el del campo) y lo enfoca (Resultado.jsx emite el evento)
  useEffect(() => {
    const h = (ev) => { const c = capituloDeAncla(ev.detail) ?? (capitulos(via).some((x) => x.id === ev.detail) ? ev.detail : null); if (c) irCap(c); };
    addEventListener("ir-campo", h);
    return () => removeEventListener("ir-campo", h);
  }, [via]);
  // El pedido de datos abre en el primer capitulo en falta
  const enlacePedido = useMemo(() => (M ? armarEnlace({ smp: smpNorm, via, e, huella: M.version.params.sha256, capitulo: primerCapituloEnFalta(via, e, resultado) ?? capActual }) : ""), [M, smpNorm, via, e, resultado, capActual]);
  const destinos = useMemo(() => (M && via === "rec" && !smp ? destinosPorEje(M, { cca_m2: cifra.valor }) : null), [M, via, smp, cifra.valor]);
  const elegirDestino = (s) => { setEntradas((x) => ({ ...x, rec: conOtraParcela(x.rec, s, M?.normalizarSMP) })); irCap("parcela"); };

  return (
    <div className="app">
      <aside className="lateral">
        <Logotipo />
        <p className="lema">Cartografía normativa.<br />Inteligencia urbana.</p>
        <nav>
          <button aria-current={vista === "inicio"} onClick={() => setVista("inicio")}><Icono.inicio />Inicio</button>
          <button aria-current={vista === "calculadora"} onClick={() => setVista("calculadora")}><Icono.calc />Calculadora</button>
          <button aria-current={vista === "mapa"} onClick={() => { setFoco(smpNorm ?? null); setVista("mapa"); }} disabled={!visor}><Icono.mapa />Mapa</button>
          <button aria-current={vista === "metodo"} onClick={() => setVista("metodo")}><Icono.doc />Método y fuentes</button>
        </nav>
        <p className="territorio">Ciudad Autónoma<br />de Buenos Aires</p>
      </aside>

      <main>
        {errorCarga && <p className="error">No se pudo cargar el modelo: {errorCarga}</p>}
        {!M && !errorCarga && <p className="cargando">Cargando parámetros, territorio e índice parcelario.</p>}
        {M && vista === "inicio" && <Inicio M={M} onIr={irDesdeInicio} hayMapa={!!visor} />}
        {M && vista === "metodo" && <Metodo M={M} />}
        {M && visor && vista === "mapa" && <Suspense fallback={<p className="cargando">Cargando el mapa.</p>}><Mapa visor={visor} M={M} foco={foco} onEvaluar={(s, v) => { setFoco(null); abrir(s, v); }} /></Suspense>}
        {M && vista === "calculadora" && (
          <>
            <header className="titulo">
              <h1>Calculadora de CCA</h1>
              <p>Capacidad Constructiva Adicional generada por un proyecto emisor, o envolvente que puede recibir una parcela.</p>
            </header>
            <div className={"trabajo" + (capActual === "resultado" ? " ver-resultado" : "")}>
              <section className="formulario">
                <div className="segmento" role="tablist">
                  <button role="tab" aria-selected={lado === "emisor"} onClick={() => setLado("emisor")}>CCA generada<small>Emisor</small></button>
                  <button role="tab" aria-selected={lado === "receptor"} onClick={() => setLado("receptor")}>CCA absorbible<small>Receptora</small></button>
                </div>

                {lado === "emisor" && (
                  <div className="regimenes" role="radiogroup" aria-label="Régimen de origen">
                    {EMISORES.map(([k, t, linea]) => (
                      <button key={k} type="button" role="radio" aria-checked={regEmisor === k} className={"regimen r-" + k + (regEmisor === k ? " elegido" : "")} onClick={() => setRegEmisor(k)}>
                        <b>{t}</b><span>{linea}</span>
                      </button>
                    ))}
                  </div>
                )}

                <Capitulos via={via} e={e} r={resultado} actual={capActual} ir={irCap} resultado={angosto ? (destinos ? "¿Hacia dónde?" : "Resultado") : null}>
                  {capActual === "parcela" && <>
                <div className="campo grande">
                  <label><Icono.pin className="ico" />Parcela<span className="art">SMP (por ejemplo 045-086-009) o dirección (Av. Cabildo 1996)</span></label>
                  <div className="control">
                    <input type="text" value={smp ?? ""} placeholder="000-000-000" aria-label="SMP"
                      onChange={(x) => set(conOtraParcela(e, x.target.value === "" ? undefined : x.target.value, M.normalizarSMP))}
                      onBlur={(x) => { const v = x.target.value.trim(); const n = M.normalizarSMP?.(v); if (n && n !== x.target.value) set(conOtraParcela(e, n, M.normalizarSMP)); else if (v !== x.target.value) set(conOtraParcela(e, v || undefined, M.normalizarSMP)); }}
                      onKeyDown={(x) => { if (x.key === "Enter") { const v = x.target.value.trim(); if (!M.normalizarSMP?.(v) && pareceDireccion(v) && visor) verEnMapa(v); } }} />
                  </div>
                </div>
                {!smp && recientes.length > 0 && (
                  <div className="recientes">
                    <span>Recientes</span>
                    {recientes.map((s) => <button key={s} type="button" onClick={() => set(conOtraParcela(e, s, M.normalizarSMP))}>{s}</button>)}
                  </div>
                )}
                {!smp && <Silueta geo={null} onMapa={visor ? verEnMapa : null} />}
                <Ficha M={M} smp={smp} via={via} geo={geo} onMapa={visor ? verEnMapa : null} />
                {via === "rec" && smp && (
                  <button type="button" className="volver" onClick={() => set({ ...e, parcela: {} })}>Volver a ¿Hacia dónde? y ver otras candidatas</button>
                )}

                  </>}
                <R.F cap={capActual} M={M} op={op} e={e} set={set} sug={sug} cifra={cifra} traspaso={traspaso} ejes={ejes} res={resultado}
                  englobe={via === "rec" ? { contiguidad, linderas: visor && smp ? linderasSobreEje(visor.receptoras.features, [smp, ...englobe], M.parcela(smp)?.poligono_receptor ?? M.parcela(smp)?.ejes?.[0]) : [] } : null} />
                </Capitulos>
              </section>
              {destinos ? <Destinos destinos={destinos} cifra={cifra} onElegir={elegirDestino} /> : <Resultado r={resultado} error={error} visor={visor} M={M} cifra={via === "rec" ? cifra : null} enlace={enlace} enlacePedido={enlacePedido}
                recibido={recibido?.via === via ? recibido : null} onCerrarRecibido={() => setRecibido(null)}
                onReceptora={via !== "rec" && cifraTraspaso({ via, r: resultado }) ? () => { setLado("receptor"); setCaps((x) => ({ ...x, rec: "cca" })); } : null} />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
