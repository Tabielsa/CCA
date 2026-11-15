// Resultado en un box unico: cifra, veredicto y una linea de procedencia.
// Las validaciones que fallan (no cumple, indeterminado) quedan siempre a la vista:
// son las que cambian la respuesta. Las que pasan se resumen. El desglose va plegado.
import { Icono } from "./marca.jsx";
import { lazy, Suspense } from "react";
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

function Chequeo({ x }) {
  return (
    <div className={"cond " + x.estado}>
      <i>{NOMBRE_ESTADO[x.estado]}</i>
      <div><p>{x.regla}</p>{(x.detalle || x._art) && <small>{[x.detalle, x._art].filter(Boolean).join(". ")}</small>}</div>
    </div>
  );
}

export default function Resultado({ r, error, visor, M, cifra }) {
  if (error) return <section className="resultado"><div className="box"><h2>Resultado</h2><p className="falta">{error}</p></div></section>;
  if (!r) return <section className="resultado"><div className="box"><h2>Resultado</h2></div></section>;

  const [vt, vc] = VAL[r.validacion.estado];
  const esRec = r.regimen === "parcela_receptora";
  const { fallan, pasan, otras } = partirChequeos(r);
  const hab = esRec ? r.envolvente.casos.filter((c) => c.habilitado) : [];
  const descargar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }));
    a.download = `motor-cca_${r.regimen}_${r.parcela?.smp ?? "sin-smp"}.json`;
    a.click();
  };

  return (
    <section className="resultado">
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
          <span>{fallan.length ? `${fallan.length} ${fallan.length === 1 ? "condición define" : "condiciones definen"} la respuesta` : "Ninguna condición en contra"}</span>
        </div>
        <p className="linea-procedencia">{lineaProcedencia(r, cifra)}</p>
      </div>

      {/* ---------- lo que falla: siempre visible ---------- */}
      {fallan.length > 0 && (
        <div className="fallan">
          <h3>Lo que define la respuesta</h3>
          {fallan.map((x, i) => <Chequeo key={i} x={x} />)}
        </div>
      )}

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
