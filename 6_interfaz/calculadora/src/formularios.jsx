import { useState } from "react";
// Formularios por regimen. Cada uno arma la entrada del motor; ninguno calcula.
import { Num, Texto, Sel, Tri, Campo, Fuente } from "./campos.jsx";

const fmtM2 = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 });

const art = (x) => x?._art;

export function FormSur({ M, op, e, set, sug = {} }) {
  const S = M.p.emisor_sur;
  const d = e.declaraciones ?? {};
  const setD = (k) => (v) => set({ ...e, declaraciones: { ...d, [k]: v } });
  const A = Object.fromEntries(S.admisibilidad.map((a) => [a.id, a]));
  return (
    <>
      <h3>Localización</h3>
      <Sel etiqueta="Localización" nota={art(S.localizacion[0])} valor={e.localizacion} set={(v) => set({ ...e, localizacion: v })} vacio="Polígono emisor"
        opciones={[{ v: "manzana_parcela_unica", t: "Manzana de parcela única en ADPS" }]} />
      {e.localizacion !== "manzana_parcela_unica" && (
        <Sel etiqueta="Polígono emisor" nota="CUR 10.1.3.1.1" valor={e.poligono} set={(v) => set({ ...e, poligono: v })} opciones={op.poligonosEmisores} sug={sug["poligono"]} />
      )}
      <Num etiqueta="Superficie edificable de la parcela" nota="Base textual del 60 %" valor={e.superficie_edificable_m2} set={(v) => set({ ...e, superficie_edificable_m2: v })} unidad="m²" />
      <h3>Superficies sobre rasante</h3>
      {M.p.superficie_computable.buckets.map((b) => (
        <Num key={b.id} etiqueta={b.etiqueta} nota={b._art} valor={e.superficies?.[b.id]} unidad="m²"
          set={(v) => set({ ...e, superficies: { ...(e.superficies ?? {}), [b.id]: v } })} />
      ))}
      <h3>Admisibilidad declarada</h3>
      <Tri etiqueta={A.obra_nueva.regla} nota={A.obra_nueva._art} valor={d.obra_nueva} set={setD("obra_nueva")} />
      <Tri etiqueta={A.agotar_capacidad.regla} nota={A.agotar_capacidad._art} valor={d.agota_capacidad} set={setD("agota_capacidad")} />
      <Tri etiqueta={A.registro_o_permiso.regla} nota={A.registro_o_permiso._art} valor={d.registro_o_permiso} set={setD("registro_o_permiso")} />
      <Tri etiqueta="Tiene aprobada la Declaración de Inicio de Obra antes de la Consulta o el Certificado" nota={A.sin_inicio_obra_previo._art} valor={d.inicio_obra_aprobado_previo} set={setD("inicio_obra_aprobado_previo")} />
      <Tri etiqueta={A.fachada_activa_pb.regla} nota={A.fachada_activa_pb._art} valor={d.fachada_activa_pb} set={setD("fachada_activa_pb")} />
      <Sel etiqueta="Zona excluida" nota={S.exclusiones._art} valor={d.zona_excluida === false ? "__no" : d.zona_excluida} set={(v) => setD("zona_excluida")(v === "__no" ? false : v)}
        opciones={[{ v: "__no", t: "Fuera de las exclusiones" }, ...S.exclusiones.lista.map((x) => ({ v: x.id, t: x.texto }))]} sug={sug["declaraciones.zona_excluida"]} />
      <Tri etiqueta="Parcela objeto de Convenio Urbanístico" nota="CUR 10.1" valor={d.convenio_urbanistico} set={setD("convenio_urbanistico")} />
    </>
  );
}

export function FormCatalogado({ M, op, e, set, sug = {} }) {
  const C = M.p.emisor_catalogado;
  const f = e.fuentes ?? {};
  const setF = (k) => (v) => set({ ...e, fuentes: { ...f, [k]: v } });
  const tip = [...op.tipologiasCatalogado.residencial, ...op.tipologiasCatalogado.no_residencial];
  return (
    <>
      <p className="aviso-fuente">Prioridad de fuentes: Catálogo de Inmuebles Protegidos, documentacion APH, relevamiento. El campo catalogado del parcelario es solo indicio.</p>
      <h3>Inmueble</h3>
      <Num etiqueta="Superficie de la parcela" nota="Tope del 10 % si supera 5.000 m²" valor={e.parcela?.superficie_parcela_m2} unidad="m²"
        set={(v) => set({ ...e, parcela: { ...e.parcela, superficie_parcela_m2: v } })} />
      <Campo etiqueta="SupC, superficie del catalogado" nota={C.supC._art}>
        <input type="number" value={e.supC_m2 ?? ""} onChange={(x) => set({ ...e, supC_m2: x.target.value === "" ? undefined : Number(x.target.value) })} />
        <span className="unidad">m²</span><Fuente valor={f.supC_m2} set={setF("supC_m2")} />
      </Campo>
      <Campo etiqueta="Nivel de proteccion" nota={C.ind_prot._art}>
        <select value={e.nivel_proteccion ?? ""} onChange={(x) => set({ ...e, nivel_proteccion: x.target.value || undefined })}>
          <option value="">Sin declarar</option>{op.nivelesProteccion.map((n) => <option key={n}>{n}</option>)}
        </select><Fuente valor={f.nivel_proteccion} set={setF("nivel_proteccion")} />
      </Campo>
      <Campo etiqueta="Tipología (uso actual)" nota={C.uso._art}>
        <select value={e.tipologia ?? ""} onChange={(x) => set({ ...e, tipologia: x.target.value || undefined })}>
          <option value="">Sin declarar</option>{tip.map((n) => <option key={n}>{n}</option>)}
        </select><Fuente valor={f.tipologia} set={setF("tipologia")} />
      </Campo>
      <Sel etiqueta="Uso" nota="Uso actual, Dec. 129/25 Anexo I art. 8" valor={e.uso} set={(v) => set({ ...e, uso: v })} opciones={[{ v: "residencial", t: "Residencial" }, { v: "no_residencial", t: "No residencial" }]} sug={sug["uso"]} />
      <Sel etiqueta="Tipo de intervención" nota="Acumulativa, CUR 10.1.3.2.1" valor={e.intervencion === undefined ? undefined : String(e.intervencion)} set={(v) => set({ ...e, intervencion: v === undefined ? undefined : Number(v) })}
        opciones={op.intervenciones.map((t, i) => ({ v: String(i), t: `${i + 1}) ${t}` }))} />
      <Campo etiqueta="Ubicación" nota={C.ubi._art}>
        <select value={e.ubicacion ?? ""} onChange={(x) => set({ ...e, ubicacion: x.target.value || undefined })}>
          <option value="">Sin declarar</option>{op.ubicaciones.map((n) => <option key={n}>{n}</option>)}
        </select><Fuente valor={f.ubicacion} set={setF("ubicacion")} />
      </Campo>
      <Campo etiqueta="Particularidades (cúpula, remate, patologías)" nota={C.par._art}>
        <select value={e.particularidad ?? ""} onChange={(x) => set({ ...e, particularidad: x.target.value || undefined })}>
          <option value="">Sin declarar</option>
          <option value="con_particularidad">Con particularidad</option><option value="sin_particularidad">Sin particularidad</option>
        </select><Fuente valor={f.particularidad} set={setF("particularidad")} />
      </Campo>
      <h3>Condiciones</h3>
      <Tri etiqueta="En el Polígono Microcentro" nota="CUR 10.1.3.2 y 10.13" valor={e.en_microcentro} set={(v) => set({ ...e, en_microcentro: v })} sug={sug["en_microcentro"]} />
      <Tri etiqueta="La intervención alcanza al bien en su totalidad" nota="Dec. 129/25 Anexo I art. 7" valor={e.intervencion_total} set={(v) => set({ ...e, intervencion_total: v })} />
      {e.nivel_proteccion === "Cautelar" && (
        <>
          <Tri etiqueta="El Cautelar fue ampliado" nota="CUR 10.1.3.2" valor={e.cautelar_ampliado?.ampliado} set={(v) => set({ ...e, cautelar_ampliado: { ...e.cautelar_ampliado, ampliado: v } })} />
          <Tri etiqueta="El proyecto demuele los volúmenes agregados" valor={e.cautelar_ampliado?.demuele_agregados} set={(v) => set({ ...e, cautelar_ampliado: { ...e.cautelar_ampliado, demuele_agregados: v } })} />
        </>
      )}
      <Texto etiqueta="Emision previa: fecha de AVO o permiso" nota="CUR 10.1.3.2, recupera a los 10 años" ph="AAAA-MM-DD" valor={e.emision_previa?.fecha_aviso_o_permiso}
        set={(v) => set({ ...e, emision_previa: v ? { fecha_aviso_o_permiso: v } : undefined })} />
      <Tri etiqueta="Parcela objeto de Convenio Urbanístico" nota="CUR 10.1" valor={e.convenio_urbanistico} set={(v) => set({ ...e, convenio_urbanistico: v })} />
    </>
  );
}

export function FormApev({ M, op, e, set, sug = {} }) {
  const A = M.p.emisor_apev;
  return (
    <>
      <h3>Parcela emisora</h3>
      <Sel etiqueta="Polígono APEV" nota="CUR 10.13" valor={e.poligono} set={(v) => set({ ...e, poligono: v })} opciones={op.poligonosApev} sug={sug["poligono"]} />
      <Num etiqueta="Superficie de la parcela" nota={A.sup_min_parcela_m2._art + ", mínimo " + A.sup_min_parcela_m2.valor + " m²"} valor={e.parcela?.superficie_parcela_m2} unidad="m²"
        set={(v) => set({ ...e, parcela: { ...e.parcela, superficie_parcela_m2: v } })} />
      <Num etiqueta="Capacidad constructiva Entre Medianeras según la UE" nota="Dato: el Título 6 no esta extraído" valor={e.capacidad_constructiva_em_m2} unidad="m²"
        set={(v) => set({ ...e, capacidad_constructiva_em_m2: v })} />
      <h3>Condiciones</h3>
      <Tri etiqueta="Estacionamiento de una planta o lote baldío" nota={A._art} valor={e.es_estacionamiento_o_baldio} set={(v) => set({ ...e, es_estacionamiento_o_baldio: v })} />
      <Tri etiqueta="Cesión en las condiciones del 10.13" nota={A.condiciones_cesion._art} valor={e.cesion_en_condiciones} set={(v) => set({ ...e, cesion_en_condiciones: v })} />
      <Tri etiqueta="El solicitante ejecuta el espacio verde" nota={A.factor_ejecucion_espacio_verde._art + ", factor " + A.factor_ejecucion_espacio_verde.valor} valor={e.solicitante_ejecuta_espacio_verde}
        set={(v) => set({ ...e, solicitante_ejecuta_espacio_verde: v })} />
      <Sel etiqueta="Característica prioritaria" nota={A.prioridades._art} valor={e.prioridad} set={(v) => set({ ...e, prioridad: v })} opciones={A.prioridades.lista} vacio="Ninguna" />
      <Tri etiqueta="Parcela objeto de Convenio Urbanístico" nota="CUR 10.1" valor={e.convenio_urbanistico} set={(v) => set({ ...e, convenio_urbanistico: v })} />
    </>
  );
}

const RESP = { indeterminado: "Indeterminado", no_cabe: "No cabe", cabe: "Cabe" };

/** Cifra de CCA a ubicar: del calculo emisor anterior (sugerida) o cargada a mano. Estado vacio si no hay ninguna. */
function CifraCCA({ e, set, cifra, traspaso }) {
  if (cifra.origen === "vacio") {
    return (
      <div className="cifra-cca vacia">
        <b>Sin cifra de CCA</b>
        <p>Nadie calculó un emisor en esta sesión. Cargá a mano los m² de CCA a ubicar, o calculá primero un emisor.</p>
        <Num etiqueta="CCA a ubicar" nota="Cifra de un certificado o de un cálculo propio" valor={e.cca_m2} unidad="m²" set={(v) => set({ ...e, cca_m2: v })} />
      </div>
    );
  }
  return (
    <div className={"cifra-cca " + cifra.origen}>
      <Num etiqueta="CCA a ubicar" nota="Se usa para filtrar los ejes; no cambia la envolvente" valor={e.cca_m2} unidad="m²" set={(v) => set({ ...e, cca_m2: v })}
        sug={traspaso ?? undefined} />
      {cifra.origen === "usuario" && traspaso && Number(e.cca_m2) !== traspaso.valor && (
        <p className="nota-cifra">Cargada a mano. El cálculo anterior daba {fmtM2(traspaso.valor)} m².</p>
      )}
    </div>
  );
}

function Englobamiento({ M, e, set, englobe }) {
  const lista = e.parcela?.englobe ?? [];
  const [nuevo, setNuevo] = useState("");
  if (!e.parcela?.smp) return null;
  const poner = (l) => set({ ...e, parcela: { ...e.parcela, englobe: l.length ? l : undefined, frente_m: undefined } });
  const agregar = (s) => { const n = M.normalizarSMP?.(s); if (n && n !== M.normalizarSMP(e.parcela.smp) && !lista.includes(n)) poner([...lista, n]); setNuevo(""); };
  const c = englobe?.contiguidad;
  return (
    <div className="englobe">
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
    </div>
  );
}

export function FormReceptora({ M, op, e, set, sug = {}, cifra, traspaso, ejes, englobe }) {
  const ex = e.exclusiones ?? {};
  const setX = (k) => (v) => set({ ...e, exclusiones: { ...ex, [k]: v } });
  const visibles = ejes?.visibles ?? op.ejesReceptores.map((x) => ({ eje: x.id, tramo: x.tramo, respuesta: "indeterminado" }));
  const elegidoDescartado = e.eje ? ejes?.descartados.find((x) => x.eje === e.eje) : null;
  const opcionesEje = [...visibles, ...(elegidoDescartado ? [elegidoDescartado] : [])]
    .map((x) => ({ v: x.eje, t: `${x.eje}: ${RESP[x.respuesta]}${x.plano_limite_m ? `, hasta ${x.plano_limite_m} m` : ""}` }));
  return (
    <>
      <h3>CCA a ubicar</h3>
      <CifraCCA e={e} set={set} cifra={cifra} traspaso={traspaso} />
      <h3>Englobamiento</h3>
      <Englobamiento M={M} e={e} set={set} englobe={englobe} />
      <h3>Parcela</h3>
      <Num etiqueta={e.parcela?.englobe?.length ? "Frente del conjunto" : "Frente de la parcela"} nota="Define el caso, CUR 10.1.4.1" valor={e.parcela?.frente_m} paso={0.1} unidad="m"
        set={(v) => set({ ...e, parcela: { ...e.parcela, frente_m: v } })} sug={sug["parcela.frente_m"]} />
      <Sel etiqueta="Linderos consolidados" nota="CUR 10.1.4.1" valor={e.contexto} set={(v) => set({ ...e, contexto: v })} opciones={op.contextosReceptora} />
      <Num etiqueta="Plano límite de la UE o AEI" nota="CUR 10.1.4" valor={e.plano_limite_ue_m} paso={0.1} unidad="m" set={(v) => set({ ...e, plano_limite_ue_m: v })} sug={sug["plano_limite_ue_m"]} />
      <Sel etiqueta="Eje receptor" nota="CUR 10.1.4.2. La lista deja solo los ejes que podrían absorber la cifra" valor={e.eje} set={(v) => set({ ...e, eje: v })}
        opciones={opcionesEje} sug={sug["eje"]} />
      {elegidoDescartado && <p className="eje-descartado-elegido">El eje elegido no cabe: {elegidoDescartado.motivo}. {elegidoDescartado._art}</p>}
      {ejes?.descartados.length > 0 && (
        <div className="descartados">
          <b>Ejes descartados para esta parcela</b>
          <ul>{ejes.descartados.map((x) => <li key={x.eje}><span>{x.eje}</span> {x.motivo}. <small>{x._art}</small></li>)}</ul>
        </div>
      )}
      <Tri etiqueta="Frentista al eje" nota="CUR 10.1.4" valor={e.frente_sobre_eje} set={(v) => set({ ...e, frente_sobre_eje: v })} sug={sug["frente_sobre_eje"]} />
      {e.contexto && /Semilibre/.test(e.contexto) && (
        <Num etiqueta="Plano límite del consolidado más alto de la manzana" nota="Tope del caso B, CUR 10.1.4.1.2" valor={e.plano_limite_consolidado_mas_alto_m} paso={0.1} unidad="m"
          set={(v) => set({ ...e, plano_limite_consolidado_mas_alto_m: v })} />
      )}
      <h3>Volumetría</h3>
      <Sel etiqueta="Categoría de la Unidad de Edificabilidad" nota="Separaciones laterales, CUR 6.5.2.1.3" valor={e.unidad_edificabilidad} set={(v) => set({ ...e, unidad_edificabilidad: v })}
        opciones={Object.keys(M.p.receptoras.separacion_ejes_medianeros.por_unidad_edificabilidad_m)} />
      {e.contexto && /Semilibre/.test(e.contexto) && (
        <>
          <Sel etiqueta="Lado del lindero Entre Medianeras, mirando desde la calle" nota="Caso B: separación de 3 m de esa LDP" valor={e.lado_lindero_em} set={(v) => set({ ...e, lado_lindero_em: v })}
            opciones={[{ v: "izquierda", t: "Izquierda" }, { v: "derecha", t: "Derecha" }]} />
          <Num etiqueta="Plano límite del lindero Entre Medianeras" nota="Caso B: base del volumen con retiro" valor={e.altura_lindero_em_m} paso={0.1} unidad="m" set={(v) => set({ ...e, altura_lindero_em_m: v })} />
        </>
      )}
      <Texto etiqueta="Lindero catalogado (nivel)" nota="CUR 10.1.4: requiere consulta" valor={e.lindero_catalogado} set={(v) => set({ ...e, lindero_catalogado: v })} ph="Integral, Estructural, Cautelar" />
      <h3>Exclusiones</h3>
      <Tri etiqueta="Tiene bienes catalogados" nota="CUR 10.1.4" valor={ex.tiene_catalogado} set={setX("tiene_catalogado")} sug={sug["exclusiones.tiene_catalogado"]} />
      <Tri etiqueta="Aloja un proyecto emisor" valor={ex.aloja_emisor} set={setX("aloja_emisor")} />
      <Tri etiqueta="Emitiría y recibiría CCA a la vez" valor={ex.emite_y_recibe} set={setX("emite_y_recibe")} />
      <Tri etiqueta="Objeto de Convenio Urbanístico" valor={ex.convenio_urbanistico} set={setX("convenio_urbanistico")} />
    </>
  );
}
