// Resultado en un box unico: cifra, veredicto con su contador y aviso corto (etapa 5.2, paso 4).
// Debajo, pasar el calculo en una fila y las pestañas No cumple, Falta definir y Tope aplicado, una a la vista,
// cada punto con "Resolver" que abre su capitulo. La procedencia y lo que cumple van al desglose.
import { Icono } from "./marca.jsx";
import { lazy, Suspense, useState } from "react";
import { urlCompleta } from "./recientes.js";
const Volumen3D = lazy(() => import("./Volumen3D.jsx"));
import { nombreVisible, textoRespuestas, lineasPedido, partirChequeos, lineaProcedencia, textoResultado, agrupar, porDefinir, preguntasMinimas, pestanasResultado, partirAviso, rotuloSinCaso, lineaSinCasos, textoAlturaUE } from "./flujo.js";

const VAL = {
  admisible_preliminar: ["Admisible, en forma preliminar", "ok"],
  indeterminado: ["Indeterminado", "ind"],
  no_admisible: ["No admisible", "no"],
};
const TERR = {
  estimada: "Estimada desde el Plano 10.1 reconstruido",
  estimada_fuera: "Estimada: fuera de polígonos y ejes",
  indeterminada_por_borde: "Indeterminada: borde dudoso de la reconstrucción",
  declarada: "Declarada por el usuario",
};
const NOMBRE_ESTADO = { no_cumple: "No cumple", indeterminado: "Indeterminado", aplicada: "Tope aplicado", cumple: "Cumple", informativa: "Informativa", no_aplica: "No aplica" };
const fmt = (n, d = 0) => (n === null || n === undefined ? "s/d" : Number(n).toLocaleString("es-AR", { maximumFractionDigits: d, minimumFractionDigits: d }));

// Abre el capitulo (App escucha "ir-campo": un campo o un capitulo) y, ya dibujado, lleva el campo a la vista
export const irAlCampo = (id, behavior = "smooth") => {
  dispatchEvent(new CustomEvent("ir-campo", { detail: id }));
  setTimeout(() => {
    const el = document.getElementById(id) ?? document.querySelector(".capitulos");
    if (!el) return;
    el.scrollIntoView({ behavior, block: "center" });
    if (el.tagName === "DETAILS") el.open = true;
    if (el.id === id) (el.matches("select, input, button") ? el : el.querySelector("select, input, button"))?.focus({ preventScroll: true });
  }, 60);
};

function Chequeo({ x, sinEstado = false }) {
  const destino = x.campo ?? x.cap;
  return (
    <div className={"cond " + x.estado + (sinEstado ? " sin-estado" : "")}>
      {!sinEstado && <i>{NOMBRE_ESTADO[x.estado]}</i>}
      <div>
        <p>{nombreVisible(x.regla)}</p>
        {x.detalle && x.detalle !== "Sin declarar" && <small>{nombreVisible(x.detalle)}</small>}
        {x._art && <span className="art-cond">{x._art}</span>}
        {sinEstado && destino && <button type="button" className="ir-campo" onClick={() => irAlCampo(destino)}>Resolver</button>}
      </div>
    </div>
  );
}

/** Aviso corto: dos oraciones en el box y "Más" para el resto, en el mismo lugar. Nunca se saca. */
export function AvisoCorto({ texto, antes = null, className = "aviso-corto" }) {
  const [abierto, setAbierto] = useState(false);
  const { breve, resto } = partirAviso(texto);
  return (
    <p className={className}>
      {antes}{abierto || !resto ? texto : breve}
      {resto && <button type="button" className="mas" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>{abierto ? "Menos" : "Más"}</button>}
    </p>
  );
}

/** Pestañas con contador, una visible por vez. */
function Pestanas({ pt }) {
  const [elegida, setElegida] = useState(null);
  const visibles = pt.pestanas.filter((p) => p.puntos.length);
  if (!visibles.length) return null;
  const k = visibles.some((p) => p.k === elegida) ? elegida : pt.abierta;
  const abierta = visibles.find((p) => p.k === k);
  return (
    <div className="fallan pestanas">
      <div className="pestanas-barra" role="tablist">
        {visibles.map((p) => (
          <button key={p.k} type="button" role="tab" aria-selected={p.k === k} className={"pestana " + p.k + (p.k === k ? " abierta" : "")} onClick={() => setElegida(p.k)}>
            {p.t}<span>{p.puntos.length}</span>
          </button>
        ))}
      </div>
      <div className={"grupo " + k} role="tabpanel">{abierta.puntos.map((x, i) => <Chequeo key={i} x={x} sinEstado />)}</div>
    </div>
  );
}

/** El enlace como funcion: pasar el calculo o pedir lo que falta a quien tiene el dato. */
function Pasar({ r, vt, enlace, enlacePedido, onReceptora }) {
  const [hecho, setHecho] = useState(null);
  if (!enlace) return null;
  const url = urlCompleta(enlace);
  const faltan = agrupar(porDefinir(r));
  const enviar = async (texto, clave, u = url) => {
    const completo = `${texto}\n${u}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Motor CCA", text: texto, url: u });
      else await navigator.clipboard.writeText(completo);
      setHecho(clave);
    } catch { setHecho(null); }
  };
  const pedido = `Para estimar la CCA de la parcela ${r.parcela?.smp ?? ""} falta confirmar:\n${lineasPedido(r).map((x) => `- ${x}`).join("\n")}\n${r.validacion.aviso?.corto ?? r.validacion.alcance}\nCompletalo en el enlace y devolvémelo:`;
  return (
    <div className="pasar" title="El enlace lleva la parcela y todo lo declarado: quien lo abre ve este mismo cálculo y puede completarlo.">
      <div className="acciones">
        {onReceptora && <button type="button" className={faltan.length ? "" : "primario"} onClick={onReceptora} title="Lleva la cifra a la receptora, como cálculo anterior">Ubicar en una receptora</button>}
        {faltan.length > 0 && <button type="button" className="primario" onClick={() => enviar(pedido, "pedido", enlacePedido ? urlCompleta(enlacePedido) : url)}>{hecho === "pedido" ? "Pedido copiado" : `Pedir ${faltan.length === 1 ? "el dato que falta" : `los ${faltan.length} datos que faltan`}`}</button>}
        <button type="button" onClick={() => enviar(textoResultado(r, vt), "resultado")}>{hecho === "resultado" ? "Resultado copiado" : "Mandar el resultado"}</button>
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setHecho("enlace"); } catch { /* sin portapapeles */ } }}>{hecho === "enlace" ? "Enlace copiado" : "Copiar enlace"}</button>
      </div>
    </div>
  );
}

/** Aviso al abrir un calculo recibido por enlace. */
export function Recibido({ recibido, M, aviso, onCerrar }) {
  if (!recibido) return null;
  const otraVersion = recibido.huella && M.version.params.sha256 && !M.version.params.sha256.startsWith(recibido.huella);
  return (
    <div className="recibido">
      <b>Cálculo recibido por enlace</b>
      <span>Lo declarado viene de quien lo armó. Revisalo, completá lo que falta y pasalo de vuelta.</span>
      <span>{aviso}</span>
      {otraVersion && <span className="alerta">Se armó con otra versión de los parámetros ({recibido.huella}): el resultado puede no coincidir con el original.</span>}
      {recibido.error && <span className="alerta">{recibido.error}</span>}
      <button type="button" onClick={onCerrar}>Entendido</button>
    </div>
  );
}

export default function Resultado({ r, error, visor, M, cifra, enlace, enlacePedido, recibido, onCerrarRecibido, onReceptora }) {
  if (error) return <section className="resultado"><div className="box"><h2>Resultado</h2><p className="falta">{error}</p></div></section>;
  if (!r) return <section className="resultado"><div className="box"><h2>Resultado</h2></div></section>;

  const [vt, vc] = VAL[r.validacion.estado];
  const esRec = r.regimen === "parcela_receptora";
  const { pasan, otras } = partirChequeos(r);
  const pt = pestanasResultado(r);
  const hab = esRec ? r.envolvente.casos.filter((c) => c.habilitado) : [];
  const sinEnvolvente = r.restricciones.some((x) => x.id === "altura_sobre_ue" && x.estado === "no_cumple");
  const ueDistinta = r.restricciones.find((x) => x.id === "ue_vs_parcelario");
  // Mientras falten declaraciones del usuario, el veredicto las pide primero. El estado del motor no cambia.
  // El numero es el de todo lo que se pide abajo, en "Falta definir".
  const nPreg = r.validacion.estado === "indeterminado" && preguntasMinimas(r).preguntas.length ? pt.pestanas.find((p) => p.k === "indeterminado").puntos.length : 0;
  const cumplen = pasan.filter((x) => x.estado === "cumple");
  const descargar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
    a.download = `motor-cca_${r.regimen}_${r.parcela?.smp ?? "sin-smp"}.json`;
    a.click();
  };

  return (
    <section className="resultado">
      <Recibido recibido={recibido} M={M} aviso={r.validacion.aviso?.corto ?? r.validacion.alcance} onCerrar={onCerrarRecibido} />
      {/* ---------- box unico ---------- */}
      <div className={"box " + vc}>
        <h2>Resultado</h2>
        {esRec ? (
          <>
            <div className="cifra">{hab.length ? <>{fmt(hab[0].plano_limite_efectivo_m, 1)}<em>m</em></> : <span className="sin">{rotuloSinCaso(r)}</span>}</div>
            <p className="rotulo">{hab.length ? `Plano límite, caso ${hab.map((c) => c.caso).join(" o ")}${sinEnvolvente ? ", sin envolvente para CCA" : ""}` : "Envolvente receptora"}</p>
            {ueDistinta && <p className="leyenda">{ueDistinta.detalle}.</p>}
          </>
        ) : (
          <>
            <div className="cifra">{r.resultado_m2 === null ? <span className="sin">Sin m²</span> : <>{fmt(r.resultado_m2)}<em>m²</em></>}</div>
            <p className="rotulo">CCA generada</p>
            {r.resultado_m2 !== null && r.cca_si_ejecuta_espacio_verde_m2 > 0 && <p className="leyenda">Falta declarar si el solicitante ejecuta el espacio verde. Si lo ejecuta, daría {fmt(r.cca_si_ejecuta_espacio_verde_m2)} m².</p>}
            {r.cca_si_fuera_admisible_m2 > 0 && <p className="leyenda">No genera CCA. Si cumpliera las condiciones generaría {fmt(r.cca_si_fuera_admisible_m2)} m², solo como referencia.</p>}
          </>
        )}
        <div className={"veredicto " + vc}>
          <b>{nPreg ? textoRespuestas(nPreg) : vt}</b>
          <span>{pt.total ? `${nPreg ? vt + ", " : ""}${pt.total} ${pt.total === 1 ? "punto" : "puntos"}` : "Ninguna condición en contra"}</span>
        </div>
        <AvisoCorto texto={r.validacion.aviso?.corto ?? r.validacion.alcance} />
      </div>

      <Pasar r={r} vt={vt} enlace={enlace} enlacePedido={enlacePedido} onReceptora={onReceptora} />
      <Pestanas key={r.regimen} pt={pt} />

      {/* ---------- lo que pasa: resumido ---------- */}
      <details className="detalle pasan">
        <summary>{cumplen.length} {cumplen.length === 1 ? "chequeo cumple" : "chequeos cumplen"}, {otras.length} informativos o que no aplican<span>{cumplen.length + otras.length}</span></summary>
        <div className="contenido">{[...cumplen, ...otras].map((x, i) => <Chequeo key={i} x={x} />)}</div>
      </details>

      {esRec && visor && r.parcela?.smp && (
        <div className="desglose">
          <h3>Volumen</h3>
          <Suspense fallback={<p className="ayuda">Cargando el volumen.</p>}><Volumen3D feature={(() => { const ids = [r.parcela.smp, ...(r.entradas?.parcela?.englobe ?? [])].map((s) => M.normalizarSMP?.(s) ?? s.toUpperCase());
              const fs = ids.map((s) => visor.porSmp.get(s)).filter(Boolean); return fs.length > 1 ? fs : fs[0]; })()} r={r} M={M}
            ejes={visor.plano.features.filter((f) => f.properties.capa === "eje_receptor" && f.properties.id === r.envolvente.eje).map((f) => f.geometry)} /></Suspense>
        </div>
      )}

      {/* ---------- desglose completo, plegado ---------- */}
      <details className="detalle completo">
        <summary>Desglose completo<span>{r.operaciones.length + r.interpretaciones.length + r.supuestos.length + r.faltantes.length}</span></summary>
        <div className="contenido">
          <div className="bloque-det procedencia-det"><h4>Procedencia</h4><p>{lineaProcedencia(r, cifra)}</p></div>
          {esRec ? (
            <div className="desglose">
              <h4>Envolvente por caso</h4>
              {r.envolvente.casos.length === 0 && <div className="linea"><span>{lineaSinCasos(r)}</span></div>}
              {r.envolvente.casos.map((c) => (
                <div key={c.caso} className={"linea" + (c.habilitado ? "" : " apagada")}>
                  <span>Caso {c.caso}<small>{c.tipologia}</small></span>
                  <b>{c.habilitado ? `${fmt(c.plano_limite_efectivo_m, 1)} m` : c.motivo}</b>
                </div>
              ))}
              {hab.filter((c) => c.altura_sobre_ue_m !== null).map((c) => (
                <div key={"h" + c.caso} className="linea final"><span>Altura sobre el plano límite de la UE, caso {c.caso}</span><b>{textoAlturaUE(c)}</b></div>
              ))}
            </div>
          ) : r.operaciones.length > 0 && (
            <div className="desglose">
              <h4>Cálculo</h4>
              {r.operaciones.map((o, i) => (
                <div key={i} className={"linea" + (i === r.operaciones.length - 1 ? " final" : "")}>
                  <span>{o.descripcion}<small>{o.operacion}, {o._art}</small></span>
                  <b>{typeof o.resultado === "number" ? `${fmt(o.resultado, 0)} m²` : o.resultado}</b>
                </div>
              ))}
            </div>
          )}
          {r.elegibilidad_territorial && (
            <div className="bloque-det">
              <h4>Elegibilidad territorial</h4>
              <p><b>{TERR[r.elegibilidad_territorial.estado]}</b>. La determina: {r.elegibilidad_territorial.determina.tramite}, {r.elegibilidad_territorial.determina._art}.</p>
            </div>
          )}
          {r.interpretaciones.length > 0 && <div className="bloque-det"><h4>Interpretaciones adoptadas, sin confirmar</h4>{r.interpretaciones.map((i) => <p key={i.id}><b>{nombreVisible(i.pregunta)}.</b> {nombreVisible(i.descripcion)}. <small>{i._art}</small></p>)}</div>}
          {r.supuestos.length > 0 && <div className="bloque-det"><h4>Supuestos</h4><ul>{r.supuestos.map((s, i) => <li key={i}>{nombreVisible(s)}</li>)}</ul></div>}
          {r.faltantes.length > 0 && <div className="bloque-det"><h4>Datos faltantes</h4><ul>{r.faltantes.map((f, i) => <li key={i}>{nombreVisible(f.dato)}{f.efecto ? `: ${f.efecto}` : ""}</li>)}</ul></div>}
          <div className="bloque-det"><h4>Alcance</h4><p>{r.validacion.aviso?.largo ?? r.validacion.alcance}</p></div>
          <div className="bloque-det"><h4>Normas aplicadas</h4><ul>{r.normas.map((n) => <li key={n}>{n}</li>)}</ul></div>
          <div className="pie-resultado">
            <span>Parámetros {r.version_parametros.params.version}, huella {r.version_parametros.params.sha256?.slice(0, 8)}. Calculado el {new Date(r.fecha_calculo).toLocaleString("es-AR")}.</span>
            <button type="button" className="primario" onClick={descargar}><Icono.bajar />Descargar traza</button>
          </div>
        </div>
      </details>
    </section>
  );
}
