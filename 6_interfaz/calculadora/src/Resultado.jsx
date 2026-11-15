// Resultado en un box unico: cifra, veredicto y una linea de procedencia.
// Las validaciones que fallan (no cumple, indeterminado) quedan siempre a la vista:
// son las que cambian la respuesta. Las que pasan se resumen. El desglose va plegado.
import { Icono } from "./marca.jsx";
import { lazy, Suspense, useState } from "react";
import { urlCompleta } from "./recientes.js";
const Volumen3D = lazy(() => import("./Volumen3D.jsx"));
import { partirChequeos, lineaProcedencia } from "./flujo.js";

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

function Chequeo({ x, sinEstado = false }) {
  return (
    <div className={"cond " + x.estado + (sinEstado ? " sin-estado" : "")}>
      {!sinEstado && <i>{NOMBRE_ESTADO[x.estado]}</i>}
      <div>
        <p>{x.regla}</p>
        {x.detalle && x.detalle !== "Sin declarar" && <small>{x.detalle}</small>}
        {x._art && <span className="art-cond">{x._art}</span>}
      </div>
    </div>
  );
}

// "Falta definir" con las mismas preguntas que el formulario: las condiciones que se
// responden juntas van en un solo renglon. Lo que no cumple se muestra siempre por separado.
const GRUPOS = [
  { t: "¿Es obra nueva y agota su capacidad?", ids: ["obra_nueva", "agotar_capacidad"] },
  { t: "¿En qué punto está el trámite de obra?", ids: ["registro_o_permiso", "sin_inicio_obra_previo"] },
  { t: "Superficies: 60 % vivienda, hasta 30 % comunes y 40 % otros usos", ids: ["min_vivienda_60", "max_comunes_30", "max_otros_usos_40"] },
  { t: "Situaciones poco frecuentes", ids: ["exclusiones", "convenio_urbanistico", "excl_aloja_emisor", "excl_doble_condicion", "excl_convenio_urbanistico"] },
];
function agrupar(lista) {
  const out = [], usados = new Set();
  for (const x of lista) {
    if (usados.has(x)) continue;
    const g = GRUPOS.find((g) => g.ids.includes(x.id));
    const miembros = g ? lista.filter((y) => g.ids.includes(y.id)) : [];
    if (g && miembros.length > 1) {
      miembros.forEach((y) => usados.add(y));
      out.push({ id: g.t, estado: x.estado, regla: g.t, detalle: `${miembros.length} condiciones sin declarar`, _art: [...new Set(miembros.map((y) => y._art).filter(Boolean))].join(", ") });
    } else { usados.add(x); out.push(x); }
  }
  return out;
}

const fmtTxt = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

/** Resumen en texto para mandar junto con el enlace. */
function textoResultado(r, vt) {
  const cifra = r.regimen === "parcela_receptora"
    ? (r.envolvente.casos.find((c) => c.habilitado) ? `plano límite de ${r.envolvente.casos.find((c) => c.habilitado).plano_limite_efectivo_m} m` : "sin caso receptor")
    : (r.resultado_m2 === null ? "sin m² de CCA" : `${fmtTxt(r.resultado_m2)} m² de CCA`);
  return `Parcela ${r.parcela?.smp ?? "sin SMP"}: ${cifra}. ${vt}, estimación de gabinete.`;
}

/** El enlace como funcion: pasar el calculo o pedir lo que falta a quien tiene el dato. */
function Pasar({ r, vt, enlace, fallan }) {
  const [hecho, setHecho] = useState(null);
  if (!enlace) return null;
  const url = urlCompleta(enlace);
  const faltan = agrupar(fallan.filter((x) => x.estado === "indeterminado"));
  const enviar = async (texto, clave) => {
    const completo = `${texto}\n${url}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Motor CCA", text: texto, url });
      else await navigator.clipboard.writeText(completo);
      setHecho(clave);
    } catch { setHecho(null); }
  };
  const pedido = `Para estimar la CCA de la parcela ${r.parcela?.smp ?? ""} falta confirmar:\n${faltan.map((x) => `- ${x.regla}`).join("\n")}\nCompletalo en el enlace y devolvémelo:`;
  return (
    <div className="pasar">
      <h3>Pasar este cálculo</h3>
      <p>El enlace lleva la parcela y todo lo declarado: quien lo abre ve este mismo cálculo y puede completarlo.</p>
      <div className="acciones">
        {faltan.length > 0 && <button type="button" className="primario" onClick={() => enviar(pedido, "pedido")}>{hecho === "pedido" ? "Pedido copiado" : `Pedir ${faltan.length === 1 ? "el dato que falta" : `los ${faltan.length} datos que faltan`}`}</button>}
        <button type="button" onClick={() => enviar(textoResultado(r, vt), "resultado")}>{hecho === "resultado" ? "Resultado copiado" : "Mandar el resultado"}</button>
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setHecho("enlace"); } catch { /* sin portapapeles */ } }}>{hecho === "enlace" ? "Enlace copiado" : "Copiar enlace"}</button>
      </div>
    </div>
  );
}

/** Aviso al abrir un calculo recibido por enlace. */
function Recibido({ recibido, M, onCerrar }) {
  if (!recibido) return null;
  const otraVersion = recibido.huella && M.version.params.sha256 && !M.version.params.sha256.startsWith(recibido.huella);
  return (
    <div className="recibido">
      <b>Cálculo recibido por enlace</b>
      <span>Lo declarado viene de quien lo armó. Revisalo, completá lo que falta y pasalo de vuelta.</span>
      {otraVersion && <span className="alerta">Se armó con otra versión de los parámetros ({recibido.huella}): el resultado puede no coincidir con el original.</span>}
      {recibido.error && <span className="alerta">{recibido.error}</span>}
      <button type="button" onClick={onCerrar}>Entendido</button>
    </div>
  );
}

export default function Resultado({ r, error, visor, M, cifra, enlace, recibido, onCerrarRecibido }) {
  if (error) return <section className="resultado"><div className="box"><h2>Resultado</h2><p className="falta">{error}</p></div></section>;
  if (!r) return <section className="resultado"><div className="box"><h2>Resultado</h2></div></section>;

  const [vt, vc] = VAL[r.validacion.estado];
  const esRec = r.regimen === "parcela_receptora";
  const { fallan, pasan, otras } = partirChequeos(r);
  const nFilas = fallan.filter((x) => x.estado !== "indeterminado").length + agrupar(fallan.filter((x) => x.estado === "indeterminado")).length;
  const hab = esRec ? r.envolvente.casos.filter((c) => c.habilitado) : [];
  const descargar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
    a.download = `motor-cca_${r.regimen}_${r.parcela?.smp ?? "sin-smp"}.json`;
    a.click();
  };

  return (
    <section className="resultado">
      <Recibido recibido={recibido} M={M} onCerrar={onCerrarRecibido} />
      {/* ---------- box unico ---------- */}
      <div className={"box " + vc}>
        <h2>Resultado</h2>
        {esRec ? (
          <>
            <div className="cifra">{hab.length ? <>{fmt(hab[0].plano_limite_efectivo_m, 1)}<em>m</em></> : <span className="sin">Sin caso</span>}</div>
            <p className="rotulo">{hab.length ? `Plano límite, caso ${hab.map((c) => c.caso).join(" o ")}` : "Envolvente receptora"}</p>
          </>
        ) : (
          <>
            <div className="cifra">{r.resultado_m2 === null ? <span className="sin">Sin m²</span> : <>{fmt(r.resultado_m2)}<em>m²</em></>}</div>
            <p className="rotulo">CCA generada</p>
            {r.cca_si_fuera_admisible_m2 > 0 && <p className="leyenda">No genera CCA. Si cumpliera las condiciones generaría {fmt(r.cca_si_fuera_admisible_m2)} m², solo como referencia.</p>}
          </>
        )}
        <div className={"veredicto " + vc}>
          <b>{vt}</b>
          <span>{nFilas ? `${nFilas} ${nFilas === 1 ? "punto define" : "puntos definen"} la respuesta` : "Ninguna condición en contra"}</span>
        </div>
        <p className="linea-procedencia">{lineaProcedencia(r, cifra)}</p>
      </div>

      {/* ---------- lo que falla: siempre visible ---------- */}
      {fallan.length > 0 && (
        <div className="fallan">
          {[["no_cumple", "No cumple"], ["indeterminado", "Falta definir"], ["aplicada", "Tope aplicado"]].map(([k, t]) => {
            const g0 = fallan.filter((x) => x.estado === k);
            const g = k === "indeterminado" ? agrupar(g0) : g0;
            return g.length > 0 && (
              <div key={k} className={"grupo " + k}>
                <h3>{t}<span>{g.length}</span></h3>
                {g.map((x, i) => <Chequeo key={i} x={x} sinEstado />)}
              </div>
            );
          })}
          {fallan.filter((x) => !["no_cumple", "indeterminado", "aplicada"].includes(x.estado)).map((x, i) => <Chequeo key={"o" + i} x={x} />)}
        </div>
      )}

      <Pasar r={r} vt={vt} enlace={enlace} fallan={fallan} />

      {/* ---------- lo que pasa: resumido ---------- */}
      <details className="detalle pasan">
        <summary>{pasan.length} {pasan.length === 1 ? "chequeo cumple" : "chequeos cumplen"}, {otras.length} informativos o que no aplican<span>{pasan.length + otras.length}</span></summary>
        <div className="contenido">{[...pasan, ...otras].map((x, i) => <Chequeo key={i} x={x} />)}</div>
      </details>

      <div className="aviso"><Icono.info />Resultado estimativo. {r.validacion.alcance.replace(/^Estimaci.n de gabinete\. /, "")}</div>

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
          {esRec ? (
            <div className="desglose">
              <h4>Envolvente por caso</h4>
              {r.envolvente.casos.length === 0 && <div className="linea"><span>Ningún caso admite este frente y contexto</span></div>}
              {r.envolvente.casos.map((c) => (
                <div key={c.caso} className={"linea" + (c.habilitado ? "" : " apagada")}>
                  <span>Caso {c.caso}<small>{c.tipologia}</small></span>
                  <b>{c.habilitado ? `${fmt(c.plano_limite_efectivo_m, 1)} m` : c.motivo}</b>
                </div>
              ))}
              {hab.filter((c) => c.altura_sobre_ue_m !== null).map((c) => (
                <div key={"h" + c.caso} className="linea final"><span>Altura sobre el plano límite de la UE, caso {c.caso}</span><b>{fmt(c.altura_sobre_ue_m, 1)} m</b></div>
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
          {r.interpretaciones.length > 0 && <div className="bloque-det"><h4>Interpretaciones adoptadas, sin confirmar</h4>{r.interpretaciones.map((i) => <p key={i.id}><b>{i.pregunta}.</b> {i.descripcion}. <small>{i._art}</small></p>)}</div>}
          {r.supuestos.length > 0 && <div className="bloque-det"><h4>Supuestos</h4><ul>{r.supuestos.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
          {r.faltantes.length > 0 && <div className="bloque-det"><h4>Datos faltantes</h4><ul>{r.faltantes.map((f, i) => <li key={i}>{f.dato}{f.efecto ? `: ${f.efecto}` : ""}</li>)}</ul></div>}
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
