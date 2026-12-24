// "Recibir CCA": la receptora en una sola pagina. A la izquierda, los datos; a la derecha, el frente de la parcela
// a escala y el veredicto en una frase. Arma la entrada del motor y dibuja su salida: no calcula.
// El resultado completo (Resultado.jsx) se abre con "Ver detalle".
import { useEffect, useMemo, useRef, useState } from "react";
import { ALCANCE, evaluarReceptora } from "@proyecto/motor/index.js";
import { frenteReceptora } from "@proyecto/7_visualizacion/frente.js";
import { Medida, entradaParcela } from "./campos.jsx";
import { Ficha, Silueta } from "./Ficha.jsx";
import { AvisoCorto, irAlCampo } from "./Resultado.jsx";
import { conOtraParcela, conEnglobe, notaFrente, nombreVisible, nombreCortoEje, tipoLinderos, EXCLUSIONES_REC, nadaDeEsto, alternarExclusion, veredictoReceptora, anclaDeGrupo } from "./flujo.js";

const fmt = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 1 });
const RESP = { indeterminado: "a definir", no_cabe: "no cabe", cabe: "cabe" };
const TIPO = { oficial: "Dato oficial", estimado: "Estimación", indicio: "Indicio", calculo: "Cálculo anterior", medido: "Medición" };

function Englobamiento({ M, e, set, englobe }) {
  const lista = e.parcela?.englobe ?? [];
  const [nuevo, setNuevo] = useState("");
  if (!e.parcela?.smp) return null;
  const poner = (l) => set(conEnglobe(e, l));
  const agregar = (s) => { const n = M.normalizarSMP?.(s); if (n && n !== M.normalizarSMP(e.parcela.smp) && !lista.includes(n)) poner([...lista, n]); setNuevo(""); };
  const c = englobe?.contiguidad;
  return (
    <details className="englobe" id="campo-englobe" open={lista.length > 0}>
      <summary>Englobar con linderas{lista.length ? ` (${lista.length})` : ", opcional"}</summary>
      <p className="ayuda">Sumá parcelas linderas para evaluarlas como una sola receptora. Que se puedan unificar es un supuesto tuyo.</p>
      {lista.length > 0 && (
        <ul className="chips">
          {lista.map((s) => <li key={s}>{s}<button type="button" onClick={() => poner(lista.filter((x) => x !== s))} aria-label={`Quitar ${s}`}>Quitar</button></li>)}
        </ul>
      )}
      {c && <p className={"contiguidad " + (c.contiguas ? "ok" : "no")}>{c.contiguas === null ? `Sin geometría para: ${c.faltan.join(", ")}` : c.contiguas ? "Las parcelas lindan entre sí (parcelario CUR)" : `No forman un solo bloque: ${c.componentes.map((g) => g.join(" + ")).join(" | ")}`}</p>}
      {englobe?.linderas?.length > 0 && (
        <div className="linderas">
          <span>Linderas sobre el mismo eje:</span>
          {englobe.linderas.map((f) => (
            <button type="button" key={f.properties.smp} onClick={() => agregar(f.properties.smp)}>
              Sumar {f.properties.smp}{M.parcela(f.properties.smp)?.frente_geom_m ? `, ${M.parcela(f.properties.smp).frente_geom_m.toLocaleString("es-AR")} m` : ""}
            </button>
          ))}
        </div>
      )}
      <div className="agregar">
        <input type="text" value={nuevo} placeholder="Otro SMP" onChange={(x) => setNuevo(x.target.value)} onKeyDown={(x) => { if (x.key === "Enter") agregar(nuevo); }} aria-label="SMP a englobar" />
        <button type="button" onClick={() => agregar(nuevo)}>Sumar</button>
      </div>
    </details>
  );
}

// Un dibujo por contexto del 10.1.4.1. El valor que viaja al motor es el texto de params.json.
const LADOS = {
  em: ["Dos edificios entre medianeras", "M8 84V28h48v56zM124 84V28h48v56z", "M56 84V34h68v50z"],
  mixto: ["Uno entre medianeras y uno de perímetro libre o semilibre", "M8 84V28h48v56zM136 84V12h32v72z", "M56 84V34h62v50z"],
  pl: ["Dos edificios de perímetro libre", "M12 84V12h32v72zM136 84V12h32v72z", "M62 84V34h56v50z"],
};

function Pregunta({ id, t, art, children }) {
  return <section id={id} className="pregunta-rec"><h2>{t}<span className="art">{art}</span></h2>{children}</section>;
}
const Botones = ({ children, rotulo }) => <div className="botones-rec" role="group" aria-label={rotulo}>{children}</div>;
const Boton = ({ on, sug, onClick, children }) => <button type="button" aria-pressed={!!on} className={sug ? "sugerido" : undefined} onClick={onClick}>{children}</button>;

/** El frente de la parcela entre sus linderos, a escala (7_visualizacion/frente.js). */
function Frente({ g, clase, titulo }) {
  if (!g) return <div className="frente-vacio" />;
  const top = Math.max(0, Math.min(g.yPL ?? g.yUE ?? 340, g.yUE ?? 340, ...g.linderos.map((l) => l.y)) - 52);
  // Los linderos y el suelo siguen hasta el borde de la columna
  const borde = (l) => ({ ...l, x: l.lado === "izquierda" ? l.x - 500 : l.x, w: l.w + 500 });
  const caja = (b, i, p) => <rect key={i} x={b.x} y={b.y} width={Math.max(b.w, 0)} height={b.h} {...p} />;
  const yMas = g.mas ? (g.yPL + g.yUE) / 2 : 0, bajo = g.mas && g.yUE - g.yPL < 40;
  return (
    <svg className={"frente-escala " + clase} viewBox={`0 ${top} 600 ${660 - top}`} preserveAspectRatio="xMidYMax meet" role="img"
      aria-label={`Frente de ${fmt(g.frente)} m entre sus linderos${g.ue ? `, UE de ${fmt(g.ue)} m` : ""}${g.pl ? `, plano límite ${fmt(g.pl)} m` : ""}. ${titulo}`}>
      {g.linderos.map((l, i) => caja(borde(l), i, { className: l.tipo ? "lin" : "lin duda" }))}
      {g.linderos.map((l, i) => !l.tipo && <text key={"q" + i} className="q" x={i ? (g.x1 + 600) / 2 : g.x0 / 2} y="480">?</text>)}
      {g.base ? caja(g.base, "b", { className: "base" }) : <rect className="base sd" x={g.x0} y={g.suelo - 250} width={g.x1 - g.x0} height="250" />}
      {g.suma.map((b, i) => caja(b, "s" + i, { className: "suma" }))}
      <rect className="suelo-f" x="-500" y={g.suelo} width="1600" height="70" />
      {g.yPL && <><path className="cota" d={`M-500 ${g.yPL}H1100`} /><text x="20" y={g.yPL - 9}>Plano límite {fmt(g.pl)} m</text></>}
      {g.yUE && <><path className="cota" d={`M-500 ${g.yUE}H${g.x0 - 4}`} /><text x="20" y={g.yPL && Math.abs(g.yUE - g.yPL) < 28 ? g.yUE + 20 : g.yUE - 9}>UE {fmt(g.ue)} m</text></>}
      {!g.yUE && <text x="300" y={g.suelo - 120} className="med oscuro">UE sin dato</text>}
      {g.mas && <text x="300" y={bajo ? g.yPL - 12 : yMas + 11} className={"mas" + (bajo ? " fuera" : "")}>+{fmt(g.mas)} m</text>}
      <text x="300" y="632" className="med">Frente {fmt(g.frente)} m</text>
    </svg>
  );
}

export default function Recibir({ M, op, e, set, sug = {}, entrada, r, cifra, traspaso, ejes, englobe, geo, onMapa, onCandidatas, recientes, grupo, children }) {
  const ex = e.exclusiones ?? {};
  const [detalle, setDetalle] = useState(grupo === "resultado");
  const pie = useRef(null);
  const smp = e.parcela?.smp;
  // Un enlace guardado con c= abre la pagina y enfoca su grupo
  useEffect(() => { const a = anclaDeGrupo(grupo); if (a) irAlCampo(a, "auto"); }, []);   // sin animacion: mientras carga se cortaria

  const tipo = tipoLinderos(M, e.contexto);
  // Hasta donde podria llegar con cada contexto, segun el motor: se dibuja mientras el caso no esta definido
  const tope = useMemo(() => {
    if (!r) return null;
    const pls = op.contextosReceptora.flatMap((c) => evaluarReceptora(M, { ...entrada, contexto: c }).envolvente.casos.filter((x) => x.habilitado).map((x) => x.plano_limite_efectivo_m));
    return pls.length ? Math.max(...pls) : null;
  }, [M, op, entrada, r]);
  const g = r && (smp || e.parcela?.frente_m) ? frenteReceptora(r, { tipo: tipo === "otro" ? null : tipo, tope, ue: e.plano_limite_ue_m ?? sug.plano_limite_ue_m?.valor, casos: M.p.receptoras.casos, separaciones: M.p.receptoras.separacion_ejes_medianeros }) : null;
  const V = veredictoReceptora(r, cifra.valor);
  // Si no puede recibir no se dibuja nada por encima de la UE
  const dibujo = g && V.clase === "no" ? { ...g, suma: [], mas: null, pl: null, yPL: null } : g;

  const visibles = ejes?.visibles ?? [];
  const descartado = e.eje ? ejes?.descartados.find((x) => x.eje === e.eje) : null;
  const ejeActual = e.eje ?? sug.eje?.valor ?? "";
  const opcionesEje = [...visibles, ...(ejes?.descartados ?? []).filter((x) => x.eje === ejeActual)];
  const frentista = e.frente_sobre_eje ?? sug.frente_sobre_eje?.valor;
  const catSug = ex.tiene_catalogado === undefined && sug["exclusiones.tiene_catalogado"]?.valor === true;
  const nada = EXCLUSIONES_REC.every(([k]) => ex[k] === false);
  const enNo = nada ? [] : EXCLUSIONES_REC.filter(([k]) => ex[k] === false).map(([, t]) => t);
  // De donde sale cada valor que no cargo el usuario; "Usar" lo confirma como propio
  const fuentes = [
    ["CCA a ubicar", e.cca_m2 === undefined && traspaso, () => set({ ...e, cca_m2: traspaso.valor }), "m²"],
    ["Frente", e.parcela?.frente_m === undefined && sug["parcela.frente_m"], () => set({ ...e, parcela: { ...e.parcela, frente_m: sug["parcela.frente_m"].valor } }), "m"],
    ["Altura de la UE", e.plano_limite_ue_m === undefined && sug.plano_limite_ue_m, () => set({ ...e, plano_limite_ue_m: sug.plano_limite_ue_m.valor }), "m"],
    ["Eje", e.eje === undefined && sug.eje, () => set({ ...e, eje: sug.eje.valor })],
    ["Frentista al eje", e.frente_sobre_eje === undefined && sug.frente_sobre_eje, () => set({ ...e, frente_sobre_eje: sug.frente_sobre_eje.valor })],
    ["Bienes catalogados", ex.tiene_catalogado === undefined && sug["exclusiones.tiene_catalogado"], () => set({ ...e, exclusiones: { ...ex, tiene_catalogado: sug["exclusiones.tiene_catalogado"].valor } })],
  ].filter(([, s]) => s);
  const valorFuente = (v, u) => (typeof v === "boolean" ? (v ? "Sí" : "No") : typeof v === "number" ? `${v.toLocaleString("es-AR", { maximumFractionDigits: 2 })} ${u}` : nombreVisible(v));
  const verDetalle = () => { setDetalle(!detalle); if (!detalle) setTimeout(() => pie.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); };

  return (
    <section className="recibir">
      <div className="rec-datos">
        <h1>Recibir CCA</h1>
        <section aria-label="Parcela">
          <div className="fila-rec">
            <label className="celda" htmlFor="campo-smp"><span>Parcela, por SMP o dirección</span><div><input id="campo-smp" {...entradaParcela({ M, e, set, onBuscar: onMapa })} /></div></label>
            <Medida id="campo-cca" etiqueta="m² que buscás ubicar" ph="Opcional" unidad="" miles valor={e.cca_m2} sug={traspaso ?? undefined} set={(v) => set({ ...e, cca_m2: v })} />
          </div>
          {traspaso && e.cca_m2 === undefined && <p className="nota-rec">Los {fmt(traspaso.valor)} m² vienen del cálculo anterior: {traspaso.procedencia}.</p>}
          {traspaso && cifra.origen === "usuario" && Number(e.cca_m2) !== traspaso.valor && <p className="nota-rec">El cálculo anterior daba {fmt(traspaso.valor)} m².</p>}
          {!smp && recientes.length > 0 && (
            <div className="recientes"><span>Recientes</span>{recientes.map((s) => <button key={s} type="button" onClick={() => set(conOtraParcela(e, s, M.normalizarSMP))}>{s}</button>)}</div>
          )}
          {!smp && <Silueta geo={null} onMapa={onMapa} />}
          <div className="cuatro">
            <Medida id="campo-frente" etiqueta={e.parcela?.englobe?.length ? "Frente del conjunto" : "Frente"} valor={e.parcela?.frente_m} sug={sug["parcela.frente_m"]} set={(v) => set({ ...e, parcela: { ...e.parcela, frente_m: v } })} />
            <Medida id="campo-ue" etiqueta="Altura de la UE" valor={e.plano_limite_ue_m} sug={sug.plano_limite_ue_m} set={(v) => set({ ...e, plano_limite_ue_m: v })} />
            <label className={"celda" + (e.eje === undefined && sug.eje ? " del-parcelario" : "")} htmlFor="campo-eje" title={sug.eje?.procedencia}>
              <span>Eje</span>
              <select id="campo-eje" value={ejeActual} onChange={(x) => set({ ...e, eje: x.target.value || undefined })}>
                <option value="">Sin declarar</option>
                {opcionesEje.map((x) => <option key={x.eje} value={x.eje}>{nombreCortoEje(x.eje)}{x.plano_limite_m ? `, hasta ${x.plano_limite_m} m` : x.respuesta === "no_cabe" ? `, ${RESP.no_cabe}` : ""}</option>)}
              </select>
            </label>
            <label className={"celda" + (e.frente_sobre_eje === undefined && sug.frente_sobre_eje ? " del-parcelario" : "")} htmlFor="campo-frentista" title={sug.frente_sobre_eje?.procedencia}>
              <span>Frentista al eje</span>
              <select id="campo-frentista" value={frentista === undefined ? "" : String(frentista)} onChange={(x) => set({ ...e, frente_sobre_eje: x.target.value === "" ? undefined : x.target.value === "true" })}>
                <option value="">Sin declarar</option><option value="true">Sí</option><option value="false">No</option>
              </select>
            </label>
          </div>
          {notaFrente(M, e) && <p className="nota-rec aviso">{notaFrente(M, e)}</p>}
          {descartado && <p className="nota-rec no">El eje elegido no cabe: {nombreVisible(descartado.motivo)}. {descartado._art}</p>}
          <Ficha M={M} smp={smp} via="rec" geo={geo} onMapa={onMapa} />
          <Englobamiento M={M} e={e} set={set} englobe={englobe} />
          {ejes?.descartados.length > 0 && (
            <details className="englobe"><summary>Ejes descartados para esta parcela ({ejes.descartados.length})</summary>
              <ul className="lista-rec">{ejes.descartados.map((x) => <li key={x.eje}><b>{nombreVisible(x.eje)}</b> {nombreVisible(x.motivo)}. <small>{x._art}</small></li>)}</ul></details>
          )}
          {fuentes.length > 0 && (
            <details className="englobe"><summary>De dónde salen los datos en verde ({fuentes.length})</summary>
              <ul className="lista-rec">{fuentes.map(([t, s, usar, u]) => <li key={t}><b>{t}, {valorFuente(s.valor, u)}.</b> {TIPO[s.tipo]}: {s.procedencia}. <button type="button" onClick={usar}>Usar</button></li>)}</ul></details>
          )}
        </section>

        <Pregunta id="campo-linderos" t="¿Qué hay a los lados?" art="CUR 10.1.4.1">
          <div className="lados">
            {op.contextosReceptora.map((c) => {
              const k = tipoLinderos(M, c), [t, vecinos, lote] = LADOS[k];
              return (
                <button key={c} type="button" aria-pressed={tipo === k} onClick={() => set({ ...e, contexto: tipo === k ? undefined : c })}>
                  <svg viewBox="0 0 180 84" aria-hidden="true"><path d={vecinos} fill="#a89f8f" /><path d={lote} fill="#5A6B49" /></svg><span>{t}</span>
                </button>
              );
            })}
          </div>
          {tipo === "otro" && <p className="nota-rec aviso">Declarado: {nombreVisible(e.contexto)}. El 10.1.4.1 no tipifica ese contexto.</p>}
          {tipo === "mixto" && (
            <div className="mixto">
              <div id="campo-lado" className="celda"><span>Lado del lindero entre medianeras, mirando desde la calle</span>
                <Botones rotulo="Lado del lindero entre medianeras">{["izquierda", "derecha"].map((l) => <Boton key={l} on={e.lado_lindero_em === l} onClick={() => set({ ...e, lado_lindero_em: e.lado_lindero_em === l ? undefined : l })}>{l === "izquierda" ? "Izquierda" : "Derecha"}</Boton>)}</Botones></div>
              <Medida id="campo-altura-lindero" etiqueta="Plano límite de ese lindero" ph="Sin declarar" valor={e.altura_lindero_em_m} set={(v) => set({ ...e, altura_lindero_em_m: v })} />
              <Medida id="campo-consolidado" etiqueta="Plano límite del consolidado más alto de la manzana" ph="Sin declarar" valor={e.plano_limite_consolidado_mas_alto_m} set={(v) => set({ ...e, plano_limite_consolidado_mas_alto_m: v })} />
            </div>
          )}
          <label className="celda linea" htmlFor="campo-lindero-catalogado"><span>Lindero catalogado, si hay: requiere consulta (CUR 10.1.4)</span>
            <div><input id="campo-lindero-catalogado" type="text" placeholder="Integral, Estructural o Cautelar" value={e.lindero_catalogado ?? ""} onChange={(x) => set({ ...e, lindero_catalogado: x.target.value === "" ? undefined : x.target.value })} /></div></label>
        </Pregunta>

        <Pregunta id="campo-categoria" t="Categoría de la UE" art="CUR 6.5.2.1.3">
          <Botones rotulo="Categoría de la UE">{Object.keys(M.p.receptoras.separacion_ejes_medianeros.por_unidad_edificabilidad_m).map((k) => (
            <Boton key={k} on={e.unidad_edificabilidad === k} onClick={() => set({ ...e, unidad_edificabilidad: e.unidad_edificabilidad === k ? undefined : k })}>{k}</Boton>))}</Botones>
        </Pregunta>

        <Pregunta id="campo-exclusiones" t="¿La parcela tiene algo de esto?" art="CUR 10.1 y 10.1.4">
          <Botones rotulo="Exclusiones">
            <Boton on={nada} onClick={() => set({ ...e, exclusiones: { ...ex, ...nadaDeEsto(ex) } })}>Nada de esto</Boton>
            {EXCLUSIONES_REC.map(([k, t]) => <Boton key={k} on={ex[k] === true} sug={k === "tiene_catalogado" && catSug} onClick={() => set({ ...e, exclusiones: alternarExclusion(ex, k) })}>{t}</Boton>)}
          </Botones>
          {catSug && <p className="nota-rec aviso">El parcelario la marca como catalogada. Es un indicio: confirmalo en el Catálogo.</p>}
          {enNo.length > 0 && <p className="nota-rec">Ya declarado que no: {enNo.join(", ").toLowerCase()}.</p>}
        </Pregunta>
        <p className="gab">Los datos en verde vienen del parcelario: corregilos si medís otra cosa. El frente se dibuja a escala; de los linderos, solo el tipo.</p>
      </div>

      <div className="rec-dibujo">
        <div className={"rec-fijo" + (detalle ? " suelto" : "")}>
        <Frente g={dibujo} clase={V.clase} titulo={V.titulo} />
        <div className={"rec-veredicto " + V.clase} aria-live="polite">
          <div>
            <b>{V.titulo}</b>
            <p>{V.texto}</p>
            {V.falta.length > 0 && <ul>{V.falta.map((x) => <li key={x.campo + x.t}><button type="button" onClick={() => irAlCampo(x.campo)}>{x.t}</button></li>)}</ul>}
          </div>
          <div className="rec-acciones">
            {V.clase !== "vacio" && <button type="button" aria-expanded={detalle} onClick={verDetalle}>{detalle ? "Cerrar detalle" : "Ver detalle"}</button>}
            <button type="button" onClick={onCandidatas}>Ver candidatas</button>
          </div>
          <AvisoCorto texto={ALCANCE} className="rec-aviso" />
        </div>
        </div>
        <div ref={pie} className="rec-detalle">{detalle && V.clase !== "vacio" && children}</div>
      </div>
    </section>
  );
}
