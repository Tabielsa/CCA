// "¿Hacia dónde?": receptora sin parcela elegida (etapa 5.2, paso 5).
// Barra por eje con sus candidatas, franja del eje con todas las frentistas (rotadas para que el eje
// quede horizontal) y una fila de fichas con la forma de cada candidata. Las cifras salen de
// destinosPorEje en vivo; las formas, de candidatas.json (3_territorio/construccion/exportar_candidatas.py).
// Todo es indeterminado: los linderos definen el caso y la Factibilidad fija la capacidad.
import { useEffect, useMemo, useRef, useState } from "react";
import urlCandidatas from "@proyecto/3_territorio/visor/candidatas.json?url";
import { barraCandidatas, ejeInicial, mensajeEje, notaSinMedir, nombreVisible, recorteFicha, cajaTrazo, nombreCortoEje } from "./flujo.js";
import { AvisoCorto } from "./Resultado.jsx";
import { ALCANCE } from "@proyecto/motor/index.js";

const fmt = (n, d = 0) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: d });
const titulo = (s) => String(s ?? "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

let geoCache = null;
function useGeo() {
  const [geo, setGeo] = useState(geoCache);
  useEffect(() => {
    if (geoCache) return;
    let vivo = true;
    fetch(urlCandidatas).then((r) => r.json()).then((g) => { geoCache = g; if (vivo) setGeo(g); }).catch(() => vivo && setGeo({ error: true }));
    return () => { vivo = false; };
  }, []);
  return geo;
}

function Franja({ g, cand, hi, onMarcar, onIr }) {
  const esCand = new Map(cand.map((c) => [c.smp, c]));
  return (
    <div className="franja">
      <svg viewBox={`0 0 ${g.w} ${g.h}`} role="img" aria-label="Frentistas del eje, con las candidatas en oliva">
        {Object.entries(g.parcelas).map(([smp, d]) => {
          const c = esCand.get(smp);
          if (!c) return <path key={smp} className="o" d={d} />;
          return <path key={smp} className={"k" + (c.borde ? " bd" : "") + (hi === smp ? " hi" : "")} d={d}
            onMouseEnter={() => onMarcar(smp)} onMouseLeave={() => onMarcar(null)} onClick={() => onIr(smp)}><title>{smp}</title></path>;
        })}
        <path className={"ej" + (g.eje_cerrado ? " cerrado" : "")} d={g.eje} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function Ficha({ c, g, cajas, hi, onMarcar, onElegir }) {
  const d = g.parcelas[c.smp];
  const vb = recorteFicha(d);
  const [x, y, l] = vb.split(" ").map(Number);
  const vecinas = cajas.filter(([s, b]) => s !== c.smp && b[0] < x + l && b[2] > x && b[1] < y + l && b[3] > y);
  const alerta = c.borde || c.catalogado_indicio;
  return (
    <article className={"ficha" + (alerta ? " alerta" : "") + (hi === c.smp ? " hi" : "")} data-smp={c.smp}
      onMouseEnter={() => onMarcar(c.smp)} onMouseLeave={() => onMarcar(null)} onFocus={() => onMarcar(c.smp)}>
      <svg viewBox={vb} aria-hidden="true">
        {vecinas.map(([s]) => <path key={s} className="nb" d={g.parcelas[s]} vectorEffect="non-scaling-stroke" />)}
        <path className={"ej" + (g.eje_cerrado ? " cerrado" : "")} d={g.eje} vectorEffect="non-scaling-stroke" />
        <path className="pc" d={d} />
      </svg>
      <div className="fd">
        <span className="smp">{c.smp}</span>
        <span className="bar">{titulo(c.barrio)}</span>
        <div><small>Frente</small><b>{fmt(c.frente_geom_m, 1)} m</b></div>
        <div><small>Caso</small><b>{c.casos_posibles.join(" o ")}</b></div>
        <div><small>Plano límite</small><b>{fmt(c.plano_limite_m, 1)} m</b></div>
        <div><small>Sobre la UE</small><b>{c.altura_sobre_ue_m !== null ? `${fmt(c.altura_sobre_ue_m, 1)} m` : "s/d"}</b></div>
        {c.borde && <span className="chip">Borde dudoso</span>}
        {c.catalogado_indicio && <span className="chip">Indicio de catalogado</span>}
        <button type="button" className="ev" onClick={() => onElegir(c.smp)}>Evaluar esta parcela</button>
      </div>
    </article>
  );
}

export default function Destinos({ destinos, cifra, onElegir }) {
  const geo = useGeo();
  const [eje, setEje] = useState(null);
  const [hi, setHi] = useState(null);
  const fila = useRef(null);
  const barra = useMemo(() => barraCandidatas(destinos), [destinos]);
  const actual = destinos?.find((d) => d.eje === eje) ?? destinos?.find((d) => d.eje === ejeInicial(destinos));
  const g = geo?.ejes?.[actual?.eje];
  const cajas = useMemo(() => (g ? Object.entries(g.parcelas).map(([s, d]) => [s, cajaTrazo(d)]) : []), [g]);
  if (!destinos || !actual) return null;

  const paso = (n) => fila.current?.scrollBy({ left: n * fila.current.clientWidth * 0.9, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const irA = (smp) => fila.current?.querySelector(`[data-smp="${CSS.escape(smp)}"]`)?.scrollIntoView({ block: "nearest", inline: "start", behavior: "smooth" });
  const msg = mensajeEje(actual);

  return (
    <section className="resultado destinos">
      <div className="cab-destinos">
        <div className="n">{barra.total}</div>
        <div>
          <h2>parcelas candidatas</h2>
          <p>{cifra?.valor ? `Para ubicar ${fmt(cifra.valor)} m².` : "Sin cifra de CCA cargada."} Si la cifra cabe lo define la Factibilidad (CUR 10.1.4).</p>
        </div>
      </div>

      <div className="barra-ejes" role="tablist" aria-label="Candidatas por eje">
        {barra.segmentos.map((s) => (
          <button key={s.eje} type="button" role="tab" aria-selected={s.eje === actual.eje} title={s.tramo ?? s.eje}
            className={(s.eje === actual.eje ? "on" : "") + (s.rayado ? " cero" : "")} style={{ "--w": Math.max(s.n, 1) }}
            onClick={() => { setEje(s.eje); setHi(null); fila.current?.scrollTo({ left: 0 }); }}>
            <b>{s.n}</b><span>{s.corto}</span>
          </button>
        ))}
      </div>

      <div className="eje-destino">
        <div className="ejecab">
          <h3>{nombreVisible(actual.eje)}</h3>
          <div className="datos">
            <span><b>{actual.candidatas.length}</b> de {actual.cuenta.total}</span>
            <span>Hasta <b>{fmt(actual.plano_limite_max_m)} m</b></span>
            <span>Frente mínimo <b>{fmt(actual.frente_min_m)} m</b></span>
          </div>
        </div>
        {g ? <Franja g={g} cand={actual.candidatas} hi={hi} onMarcar={setHi} onIr={irA} />
          : <p className="ayuda">{geo?.error ? "No se pudieron cargar las formas de las frentistas." : "Cargando las formas de las frentistas."}</p>}
        {msg ? <p className="vacio">{msg}</p> : g && (
          <>
            <div className="fila-fichas" ref={fila} tabIndex={0} aria-label={`Candidatas sobre ${nombreCortoEje(actual.eje)}`}
              onKeyDown={(ev) => { if (ev.key === "ArrowRight") paso(1); if (ev.key === "ArrowLeft") paso(-1); }}>
              {actual.candidatas.map((c) => <Ficha key={c.smp} c={c} g={g} cajas={cajas} hi={hi} onMarcar={setHi} onElegir={onElegir} />)}
            </div>
            <div className="nav-fichas">
              <button type="button" aria-label="Anterior" onClick={() => paso(-1)}>←</button>
              <button type="button" aria-label="Siguiente" onClick={() => paso(1)}>→</button>
            </div>
            {notaSinMedir(actual) && <p className="sin-medir">{notaSinMedir(actual)}</p>}
          </>
        )}
      </div>
      <AvisoCorto texto={ALCANCE} />
    </section>
  );
}
