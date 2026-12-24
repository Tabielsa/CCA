import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { cargarModelo, cargarVisor } from "./modelo.js";
const Mapa = lazy(() => import("./Mapa.jsx"));
import { opciones, calcularEmisorSur, calcularEmisorCatalogado, calcularEmisorApev, evaluarReceptora } from "@proyecto/motor/index.js";
import { FormSur, FormCatalogado, FormApev } from "./formularios.jsx";
import Resultado, { Recibido } from "./Resultado.jsx";
import Recibir from "./Recibir.jsx";
import { Ficha, Silueta } from "./Ficha.jsx";
import { entradaParcela } from "./campos.jsx";
import Metodo from "./Metodo.jsx";
import { Isotipo, Icono } from "./marca.jsx";
import { conOtraParcela, cifraTraspaso, cifraEfectiva, sugerenciasDesdeTraza, sugerenciaUso, sugerenciaFrente, entradaConSugerenciasUI, ejesParaCifra, vistaInicial, sugerenciaSuperficie, silueta, ejesCercanos, EMISORES, capituloInicial, capituloDeAncla, primerCapituloEnFalta, capitulos } from "./flujo.js";
import Capitulos from "./Capitulos.jsx";
import { medirSuperficie, buscarParcela } from "./parcelaGeo.js";
import Candidatas from "./Candidatas.jsx";
import Inicio from "./Inicio.jsx";
import { verificarContiguidad, linderasSobreEje } from "@proyecto/3_territorio/englobamiento.js";
import { destinosPorEje } from "@proyecto/motor/index.js";
import { leerRecientes, sumarReciente, leerEnlace, escribirEnlace, armarEnlace } from "./recientes.js";

const REGIMENES = {
  sur: { t: "Área de Desarrollo Prioritario Sur", fn: calcularEmisorSur, F: FormSur },
  cat: { t: "Inmueble catalogado", fn: calcularEmisorCatalogado, F: FormCatalogado },
  apev: { t: "Área de Promoción de Espacios Verdes", fn: calcularEmisorApev, F: FormApev },
  rec: { t: "Parcela receptora", fn: evaluarReceptora },
};

const INICIAL = {
  sur: { parcela: {}, superficies: {}, declaraciones: {} },
  cat: { parcela: {} },
  apev: { parcela: {} },
  rec: { parcela: {} },
};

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
    setVista(v === "rec" ? "recibir" : "calculadora");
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

  const irReceptora = () => { setLado("receptor"); setVista("recibir"); };

  const via = lado === "receptor" ? "rec" : regEmisor;
  const R = REGIMENES[via];
  const e = entradas[via];
  const set = (nuevo) => setEntradas({ ...entradas, [via]: nuevo });
  const smp = e.parcela?.smp;
  const smpNorm = M?.normalizarSMP?.(smp);
  // El enlace sigue al calculo (parcela, regimen y todo lo declarado); los recientes, a la parcela
  // Capitulo abierto: el elegido, o el del enlace, o el primero. El resultado como capitulo solo existe en pantallas angostas
  const capElegido = capituloInicial(via, caps[via]);
  // La receptora es una sola pagina: su "capitulo" es el grupo que se enfoca al abrir un enlace, o ninguno
  const capActual = via === "rec" ? caps.rec ?? null : capElegido === "resultado" && !angosto ? capituloInicial(via, null) : capElegido;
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

  // "Resolver" en el resultado: abre el capitulo (o el del campo) y lo enfoca (Resultado.jsx emite el evento)
  useEffect(() => {
    if (via === "rec") return;   // en Recibir todos los campos estan a la vista
    const h = (ev) => { const c = capituloDeAncla(ev.detail) ?? (capitulos(via).some((x) => x.id === ev.detail) ? ev.detail : null); if (c) irCap(c); };
    addEventListener("ir-campo", h);
    return () => removeEventListener("ir-campo", h);
  }, [via]);
  // El pedido de datos abre en el primer capitulo en falta
  const enlacePedido = useMemo(() => (M ? armarEnlace({ smp: smpNorm, via, e, huella: M.version.params.sha256, capitulo: primerCapituloEnFalta(via, e, resultado) ?? capActual }) : ""), [M, smpNorm, via, e, resultado, capActual]);
  const destinos = useMemo(() => (M && vista === "candidatas" ? destinosPorEje(M, { cca_m2: cifra.valor }) : null), [M, vista, cifra.valor]);

  return (
    <div className="app">
      <aside className="lateral">
        <Isotipo size={40} titulo="Motor CCA" />
        <nav>
          <button aria-current={vista === "inicio"} onClick={() => setVista("inicio")}><Icono.inicio />Inicio</button>
          <button aria-current={vista === "calculadora"} onClick={() => { setLado("emisor"); setVista("calculadora"); }}><Icono.calc />Generar</button>
          <button aria-current={vista === "recibir"} onClick={irReceptora}><Icono.recibir />Recibir</button>
          <button aria-current={vista === "candidatas"} onClick={() => { setLado("receptor"); setVista("candidatas"); }}><Icono.candidatas />Candidatas</button>
          <button aria-current={vista === "mapa"} onClick={() => { setFoco(smpNorm ?? null); setVista("mapa"); }} disabled={!visor}><Icono.mapa />Mapa</button>
          <button aria-current={vista === "metodo"} onClick={() => setVista("metodo")}><Icono.doc />Método</button>
        </nav>
      </aside>

      <main className={M && ["inicio", "recibir", "candidatas"].includes(vista) ? "lleno" : undefined}>
        {errorCarga && <p className="error">No se pudo cargar el modelo: {errorCarga}</p>}
        {!M && !errorCarga && <p className="cargando">Cargando parámetros, territorio e índice parcelario.</p>}
        {M && vista === "inicio" && <Inicio M={M} onIr={irDesdeInicio} hayMapa={!!visor} />}
        {destinos && <Candidatas destinos={destinos} cifra={cifra} onEvaluar={(s) => abrir(s, "rec")} />}
        {M && vista === "metodo" && <Metodo M={M} />}
        {M && visor && vista === "mapa" && <Suspense fallback={<p className="cargando">Cargando el mapa.</p>}><Mapa visor={visor} M={M} foco={foco} onEvaluar={(s, v) => { setFoco(null); abrir(s, v); }} /></Suspense>}
        {M && vista === "recibir" && via === "rec" && (
          <>
            <Recibido recibido={recibido?.via === "rec" ? recibido : null} M={M} aviso={resultado?.validacion.aviso?.corto ?? ""} onCerrar={() => setRecibido(null)} />
            <Recibir M={M} op={op} e={e} set={set} sug={sug} entrada={entradaMotor} r={resultado} cifra={cifra} traspaso={traspaso} ejes={ejes} geo={geo}
              englobe={{ contiguidad, linderas: visor && smp ? linderasSobreEje(visor.receptoras.features, [smp, ...englobe], M.parcela(smp)?.poligono_receptor ?? M.parcela(smp)?.ejes?.[0]) : [] }}
              onMapa={visor ? verEnMapa : null} onCandidatas={() => setVista("candidatas")} recientes={recientes} grupo={caps.rec}>
              <Resultado r={resultado} error={error} visor={visor} M={M} cifra={cifra} enlace={enlace} enlacePedido={enlacePedido} />
            </Recibir>
          </>
        )}
        {M && vista === "calculadora" && via !== "rec" && (
          <>
            <header className="titulo">
              <h1>Generar CCA</h1>
              <p>Cuántos m² genera tu proyecto.</p>
            </header>
            <div className={"trabajo" + (capActual === "resultado" ? " ver-resultado" : "")}>
              <section className="formulario">
                  <div className="regimenes" role="radiogroup" aria-label="Régimen de origen">
                    {EMISORES.map(([k, t, linea]) => (
                      <button key={k} type="button" role="radio" aria-checked={regEmisor === k} className={"regimen r-" + k + (regEmisor === k ? " elegido" : "")} onClick={() => setRegEmisor(k)}>
                        <b>{t}</b><span>{linea}</span>
                      </button>
                    ))}
                  </div>

                <Capitulos via={via} e={e} r={resultado} actual={capActual} ir={irCap} resultado={angosto ? "Resultado" : null}>
                  {capActual === "parcela" && <>
                <div className="campo grande">
                  <label><Icono.pin className="ico" />Parcela<span className="art">SMP (por ejemplo 045-086-009) o dirección (Av. Cabildo 1996)</span></label>
                  <div className="control">
                    <input aria-label="SMP" {...entradaParcela({ M, e, set, onBuscar: visor ? verEnMapa : null })} />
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
                  </>}
                <R.F cap={capActual} M={M} op={op} e={e} set={set} sug={sug} res={resultado} />
                </Capitulos>
              </section>
              <Resultado r={resultado} error={error} visor={visor} M={M} cifra={null} enlace={enlace} enlacePedido={enlacePedido}
                recibido={recibido?.via === via ? recibido : null} onCerrarRecibido={() => setRecibido(null)}
                onReceptora={cifraTraspaso({ via, r: resultado }) ? irReceptora : null} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
