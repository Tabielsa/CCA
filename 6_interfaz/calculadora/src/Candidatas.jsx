// Parcelas candidatas, a toda la pantalla: la receptora cuando todavia no hay parcela.
// A la izquierda, los ejes sobre el esquema de la Ciudad; a la derecha, el eje en planta con sus frentistas y,
// de cada candidata, una linea a su alzado, todos a la misma escala. Las cifras salen de destinosPorEje en vivo;
// las formas, de candidatas.json (3_territorio/construccion/exportar_candidatas.py) y del esquema del inicio.
// Todo es indeterminado: los linderos definen el caso y la Factibilidad fija la capacidad.
import { useEffect, useMemo, useRef, useState } from "react";
import urlCandidatas from "@proyecto/3_territorio/visor/candidatas.json?url";
import { ALCANCE } from "@proyecto/motor/index.js";
import { barraCandidatas, ejeInicial, mensajeEje, notaSinMedir, nombreVisible, recorteFicha, cajaTrazo, alzados } from "./flujo.js";
import { AvisoCorto } from "./Resultado.jsx";

const fmt = (n, d = 1) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: d });
const titulo = (s) => String(s ?? "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

const cache = {};
/** Baja una vez lo que se dibuja (formas del eje, esquema de la Ciudad) y lo guarda para la proxima. */
function useCarga(clave, bajar) {
  const [v, setV] = useState(cache[clave] ?? null);
  useEffect(() => {
    if (cache[clave]) return;
    let vivo = true;
    bajar().then((x) => { cache[clave] = x; if (vivo) setV(x); }).catch(() => vivo && setV({ error: true }));
    return () => { vivo = false; };
  }, []);
  return v;
}

function Esquema({ D, eje, onEje }) {
  if (!D?.paths) return <div className="esq" />;
  return (
    <svg className="esq" viewBox={`-2 -2 ${D.W + 4} ${D.H + 4}`} aria-hidden="true">
      {Object.values(D.paths).map((d, i) => <path key={i} className="cel" d={d} />)}
      {Object.entries(D.porEje).sort(([a], [b]) => (a === eje) - (b === eje)).map(([id, d]) => (
        <path key={id} className={"tramo" + (id === eje ? " on" : "")} d={d} onClick={() => onEje(id)} />
      ))}
    </svg>
  );
}

function Planta({ g, cand, elegida, onElegir }) {
  const asp = Math.max(5.5, Math.min(12, g.w / g.h)), alto = Math.max(g.h, g.w / asp);
  const esCand = new Set(cand.map((c) => c.smp));
  return (
    <svg className="planta" style={{ aspectRatio: String(g.w / alto) }} viewBox={`0 ${(g.h - alto) / 2} ${g.w} ${alto}`} role="img" aria-label="Eje en planta con sus frentistas, las candidatas en oliva">
      {Object.entries(g.parcelas).filter(([s]) => !esCand.has(s)).map(([s, d]) => <path key={s} className="o" d={d} />)}
      <path className={"ej" + (g.eje_cerrado ? " cerrado" : "")} d={g.eje} vectorEffect="non-scaling-stroke" />
      {cand.map((c) => (
        <path key={c.smp} className={"k" + (c.smp === elegida ? " on" : "")} d={g.parcelas[c.smp]} vectorEffect="non-scaling-stroke" onClick={() => onElegir(c.smp)}><title>{c.smp}</title></path>
      ))}
    </svg>
  );
}

/** Recorte de la parcela elegida con sus linderas frentistas y el eje. */
function Recorte({ g, smp }) {
  const vb = recorteFicha(g.parcelas[smp]);
  const [x, y, l] = vb.split(" ").map(Number);
  const vecinas = Object.entries(g.parcelas).filter(([s, d]) => { if (s === smp) return false; const b = cajaTrazo(d); return b[0] < x + l && b[2] > x && b[1] < y + l && b[3] > y; });
  return (
    <svg viewBox={vb} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {vecinas.map(([s, d]) => <path key={s} className="nb" d={d} vectorEffect="non-scaling-stroke" />)}
      <path className="ej" d={g.eje} vectorEffect="non-scaling-stroke" />
      <path className="pc" d={g.parcelas[smp]} />
    </svg>
  );
}

export default function Candidatas({ destinos, cifra, onEvaluar }) {
  const geo = useCarga("geo", () => fetch(urlCandidatas).then((r) => r.json()));
  const D = useCarga("esquema", () => import("./esquema.gen.json").then((m) => m.default));
  const [eje, setEje] = useState(null);
  const [smp, setSmp] = useState(null);
  const caja = useRef(null);
  const barra = useMemo(() => barraCandidatas(destinos), [destinos]);
  const actual = destinos?.find((d) => d.eje === eje) ?? destinos?.find((d) => d.eje === ejeInicial(destinos));
  const g = geo?.ejes?.[actual?.eje];
  const A = useMemo(() => alzados(actual, g), [actual, g]);
  if (!destinos || !actual) return null;
  const S = A && (A.lista.find((x) => x.c.smp === smp) ?? A.lista[0]);
  const elegirEje = (id) => { setEje(id); setSmp(null); caja.current?.scrollTo({ left: 0 }); };
  const guia = (x) => `M${x.x} 0V2L${x.medio} 8V10`;
  const msg = mensajeEje(actual);
  const sinUE = A?.lista.some((x) => x.ue === null);

  return (
    <section className="candidatas">
      <div className="can-ejes">
        <h1>{barra.total} parcelas candidatas</h1>
        {cifra?.valor ? <p className="can-cifra">Para ubicar {fmt(cifra.valor, 0)} m². Si entran lo define la Factibilidad (CUR 10.1.4).</p> : null}
        <Esquema D={D} eje={actual.eje} onEje={elegirEje} />
        <div className="can-lista" role="group" aria-label="Candidatas por eje">
          {[...barra.segmentos].sort((a, b) => b.n - a.n).map((s) => (
            <button key={s.eje} type="button" aria-pressed={s.eje === actual.eje} title={s.tramo ?? undefined} onClick={() => elegirEje(s.eje)}>
              <span>{s.corto}</span><i style={{ "--n": s.n }} aria-hidden="true" /><b>{s.n}</b>
            </button>
          ))}
        </div>
        {barra.repetidas.length > 0 && <p className="can-nota">{barra.repetidas.length === 1 ? "Una parcela está" : `${barra.repetidas.length} parcelas están`} en dos tramos. En el total {barra.repetidas.length === 1 ? "cuenta" : "cuentan"} una vez.</p>}
      </div>

      <div className="can-fig">
        <header>
          <h2>{nombreVisible(actual.eje)}</h2>
          <p>{actual.candidatas.length} de {actual.cuenta.total} frentistas. Frente desde {fmt(actual.frente_min_m)} m, altura hasta {fmt(actual.plano_limite_max_m)} m</p>
        </header>
        {!g ? <p className="can-espera">{geo?.error ? "No se pudieron cargar las formas de las frentistas." : "Cargando las formas de las frentistas."}</p> : (
          <div className="can-desliza" ref={caja} tabIndex={0} role="region" aria-label="Eje en planta y candidatas en altura">
            <div className="can-escala" style={{ minWidth: A ? Math.max(600, A.lista.length * 52) : 600 }}>
              <Planta g={g} cand={actual.candidatas} elegida={S?.c.smp} onElegir={setSmp} />
              {A && <>
                <svg className="guias" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
                  <path d={A.lista.map(guia).join("")} vectorEffect="non-scaling-stroke" /><path className="on" d={guia(S)} vectorEffect="non-scaling-stroke" />
                </svg>
                <div className="alzados" style={{ height: `calc(${A.alto}cqw + 28px)` }}>
                  {A.lista.map((x) => (
                    <button key={x.c.smp} type="button" style={{ width: `${x.celda}cqw` }} aria-pressed={x === S} onClick={() => setSmp(x.c.smp)}
                      aria-label={`${x.c.smp}, frente ${fmt(x.c.frente_geom_m)} m, ${x.ue === null ? "sin dato de la UE" : `podría sumar ${fmt(x.c.altura_sobre_ue_m)} m`}`}>
                      <em>{x.ue === null ? "s/d" : `+${fmt(x.c.altura_sobre_ue_m)}`}</em>
                      <span className={x.ue === null ? "sd" : "v"} style={{ width: `${x.ancho}cqw`, height: `${x.suma}cqw` }} />
                      {x.ue !== null && <span className="u" style={{ width: `${x.ancho}cqw`, height: `${x.ue}cqw` }} />}
                    </button>
                  ))}
                </div>
                <div className="suelo" />
              </>}
            </div>
          </div>
        )}
        {msg ? <p className="can-vacio">{msg}</p> : (
          <div className="can-pie">
            <span style={{ "--c": "#8fa377" }}>Lo que podría sumar, en metros</span><span style={{ "--c": "#cbc2b1" }}>Altura de la UE</span>
            {sinUE && <span className="sin">s/d: la UE no tiene dato</span>}
            {notaSinMedir(actual) && <p>{notaSinMedir(actual)}</p>}
          </div>
        )}
        <AvisoCorto texto={ALCANCE} antes="El caso depende de los linderos (CUR 10.1.4.1). " className="can-aviso" />
        {S && (
          <div className="can-elegida" aria-live="polite">
            <Recorte g={g} smp={S.c.smp} />
            <div className="can-datos">
              <h3>{S.c.smp}<small>{titulo(S.c.barrio)}</small></h3>
              {(S.c.borde || S.c.catalogado_indicio) && <p className="chips-aviso">{S.c.borde && <span>Borde dudoso</span>}{S.c.catalogado_indicio && <span>Indicio de catalogado</span>}</p>}
              <dl>
                <div className="g"><dd>{S.ue === null ? "s/d" : `+${fmt(S.c.altura_sobre_ue_m)} m`}</dd><dt>sobre la UE</dt></div>
                <div><dd>{fmt(S.c.frente_geom_m)} m</dd><dt>de frente</dt></div>
                <div><dd>{fmt(S.c.plano_limite_m)} m</dd><dt>plano límite</dt></div>
                <div><dd>{S.c.casos_posibles.join(" o ")}</dd><dt>{S.c.casos_posibles.length > 1 ? "casos posibles" : "caso posible"}</dt></div>
              </dl>
            </div>
            <button type="button" onClick={() => onEvaluar(S.c.smp)}>Evaluar</button>
          </div>
        )}
      </div>
    </section>
  );
}
