import { useState } from "react";
// Formularios por regimen. Cada uno arma la entrada del motor; ninguno calcula.
import { Num, numero, Fecha, Sel, Tri, Campo, Fuente } from "./campos.jsx";
import { unidadEdificabilidad, nombreVisible } from "./flujo.js";

const art = (x) => x?._art;

/**
 * Situaciones poco frecuentes (etapa 5.2, paso 3). Primero "¿Aplica alguna de estas?" con "Ninguna de estas"
 * como respuesta principal; solo si contesta que si, las opciones aparecen de a una. "Ninguna" las declara
 * todas en No; elegir una la declara en Si y el resto en No. Cada una sigue llegando al motor por separado.
 *   items: [{ id, t, valor: true | false | undefined }]   elegir(id | "__ninguna" | undefined)
 */
function Raras({ nota, items, elegir, sug }) {
  const [revisando, setRevisando] = useState(null);   // indice de la opcion que se pregunta, o null
  const elegida = items.find((x) => x.valor === true);
  const ninguna = !elegida && items.every((x) => x.valor === false);
  const sugerida = sug && items.find((x) => x.id === sug.valor);
  if (elegida || ninguna) return (
    <div className="raras respondida">
      <p><b>{elegida ? `Aplica: ${elegida.t}` : "No aplica ninguna"}</b><small>{nota}</small></p>
      <button type="button" onClick={() => { setRevisando(null); elegir(undefined); }}>Cambiar</button>
    </div>
  );
  if (revisando !== null) {
    const x = items[revisando];
    const ultima = revisando === items.length - 1;
    return (
      <div className="raras">
        <p className="cuenta">Situación {revisando + 1} de {items.length}</p>
        <p className="pregunta">{x.t}</p>
        <div className="botones">
          <button type="button" className="primario" onClick={() => { setRevisando(null); elegir(x.id); }}>Sí, aplica esta</button>
          <button type="button" onClick={() => (ultima ? (setRevisando(null), elegir("__ninguna")) : setRevisando(revisando + 1))}>{ultima ? "No, ninguna" : "No, la siguiente"}</button>
          <button type="button" className="texto" onClick={() => setRevisando(null)}>Volver</button>
        </div>
      </div>
    );
  }
  return (
    <div className="raras">
      <p className="pregunta">¿Aplica alguna de estas?<small>{nota}</small></p>
      <p className="ayuda">{items.length === 1 ? "Casi nunca aplica." : `Son ${items.length} situaciones que casi nunca aplican. Si contestás que sí, te las mostramos de a una.`}</p>
      {sugerida && <p className="sugerencia-rara">Sugerido: {sugerida.t}. {sug.procedencia} <button type="button" onClick={() => elegir(sugerida.id)}>Usar</button></p>}
      <div className="botones">
        <button type="button" className="primario" onClick={() => elegir("__ninguna")}>Ninguna de estas</button>
        <button type="button" onClick={() => setRevisando(0)}>Sí, alguna</button>
      </div>
    </div>
  );
}

export function FormSur({ M, op, e, set, sug = {}, res, cap }) {
  const ver = (id) => !cap || cap === id;
  const S = M.p.emisor_sur;
  const d = e.declaraciones ?? {};
  const setDs = (cambios) => set({ ...e, declaraciones: { ...d, ...cambios } });
  const setD = (k) => (v) => setDs({ [k]: v });
  const A = Object.fromEntries(S.admisibilidad.map((a) => [a.id, a]));
  // Tres preguntas reales en lugar de siete interruptores
  const obra = d.obra_nueva === false ? "no_nueva" : d.obra_nueva && d.agota_capacidad ? "agota" : d.obra_nueva && d.agota_capacidad === false ? "no_agota" : undefined;
  const tramite = d.inicio_obra_aprobado_previo === true ? "con_inicio" : d.registro_o_permiso === false ? "sin_registro" : d.registro_o_permiso && d.inicio_obra_aprobado_previo === false ? "con_registro" : undefined;
  const fachada = res?.restricciones?.find((x) => x.id === "fachada_activa_pb");
  const zonaSug = sug["declaraciones.zona_excluida"];
  return (
    <>
      {ver("localizacion") && <>
      <Sel etiqueta="Localización" nota={art(S.localizacion[0])} valor={e.localizacion} set={(v) => set({ ...e, localizacion: v })} vacio="Polígono emisor"
        opciones={[{ v: "manzana_parcela_unica", t: "Manzana de parcela única en ADPS" }]} />
      {e.localizacion !== "manzana_parcela_unica" && (
        <Sel etiqueta="Polígono emisor" nota="CUR 10.1.3.1.1" valor={e.poligono} set={(v) => set({ ...e, poligono: v })} opciones={op.poligonosEmisores} sug={sug["poligono"]} />
      )}
      </>}
      {ver("superficies") && <div id="campo-superficies">
      <Num etiqueta="Superficie edificable de la parcela" nota="Base textual del 60 %" valor={e.superficie_edificable_m2} set={(v) => set({ ...e, superficie_edificable_m2: v })} unidad="m²" />
      {M.p.superficie_computable.buckets.map((b) => (
        <Num key={b.id} etiqueta={b.etiqueta} nota={b._art} valor={e.superficies?.[b.id]} unidad="m²"
          set={(v) => set({ ...e, superficies: { ...(e.superficies ?? {}), [b.id]: v } })} />
      ))}
      </div>}
      {ver("proyecto") && <>
      <Sel ancla="campo-obra" etiqueta="¿Es obra nueva y agota su capacidad constructiva?" nota={A.obra_nueva._art} valor={obra}
        set={(v) => setDs(v === "agota" ? { obra_nueva: true, agota_capacidad: true } : v === "no_agota" ? { obra_nueva: true, agota_capacidad: false } : v === "no_nueva" ? { obra_nueva: false, agota_capacidad: undefined } : { obra_nueva: undefined, agota_capacidad: undefined })}
        opciones={[{ v: "agota", t: "Sí, obra nueva que agota la capacidad" }, { v: "no_agota", t: "Obra nueva que no agota la capacidad" }, { v: "no_nueva", t: "No es obra nueva" }]} />
      <Sel ancla="campo-tramite" etiqueta="¿En qué punto está el trámite de obra?" nota={A.registro_o_permiso._art} valor={tramite}
        set={(v) => setDs(v === "con_registro" ? { registro_o_permiso: true, inicio_obra_aprobado_previo: false } : v === "con_inicio" ? { inicio_obra_aprobado_previo: true } : v === "sin_registro" ? { registro_o_permiso: false, inicio_obra_aprobado_previo: undefined } : { registro_o_permiso: undefined, inicio_obra_aprobado_previo: undefined })}
        opciones={[{ v: "con_registro", t: "Con Registro en Etapa Proyecto o Permiso, sin Inicio de Obra aprobado" }, { v: "con_inicio", t: "Ya tiene aprobada la Declaración de Inicio de Obra" }, { v: "sin_registro", t: "Todavía sin Registro ni Permiso" }]} />
      {fachada && fachada.estado !== "no_aplica" && (
        <Tri ancla="campo-fachada" etiqueta="¿La planta baja tiene todas sus fachadas activas?" nota={A.fachada_activa_pb._art + ": porque destina superficie a otros usos"} valor={d.fachada_activa_pb} set={setD("fachada_activa_pb")} />
      )}
      </>}
      {ver("raras") && <Raras nota={S.exclusiones._art + " y CUR 10.1"} sug={zonaSug && typeof zonaSug.valor === "string" ? zonaSug : undefined}
        items={[
          ...S.exclusiones.lista.map((x) => ({ id: x.id, t: x.texto, valor: d.zona_excluida === undefined ? undefined : d.zona_excluida === x.id })),
          { id: "convenio", t: "Parcela objeto de Convenio Urbanístico", valor: d.convenio_urbanistico },
        ]}
        elegir={(v) => setDs(v === undefined ? { zona_excluida: undefined, convenio_urbanistico: undefined }
          : v === "__ninguna" ? { zona_excluida: false, convenio_urbanistico: false }
          : v === "convenio" ? { zona_excluida: false, convenio_urbanistico: true } : { zona_excluida: v, convenio_urbanistico: false })} />}
    </>
  );
}

export function FormCatalogado({ M, op, e, set, sug = {}, cap }) {
  const ver = (id) => !cap || cap === id;
  const C = M.p.emisor_catalogado;
  const f = e.fuentes ?? {};
  const setF = (k) => (v) => set({ ...e, fuentes: { ...f, [k]: v } });
  const tip = [...op.tipologiasCatalogado.residencial, ...op.tipologiasCatalogado.no_residencial];
  return (
    <>
      {ver("inmueble") && <>
      <p className="aviso-fuente">Prioridad de fuentes: Catálogo de Inmuebles Protegidos, documentación APH, relevamiento. El campo catalogado del parcelario es solo indicio.</p>
      <Num etiqueta="Superficie de la parcela" nota="Tope del 10 % si supera 5.000 m²" valor={e.parcela?.superficie_parcela_m2} unidad="m²"
        set={(v) => set({ ...e, parcela: { ...e.parcela, superficie_parcela_m2: v } })} />
      <Campo etiqueta="SupC, superficie del catalogado" nota={C.supC._art}>
        <input type="number" min={0} value={e.supC_m2 ?? ""} onChange={(x) => numero(x.target.value, (v) => set({ ...e, supC_m2: v }))} />
        <span className="unidad">m²</span><Fuente valor={f.supC_m2} set={setF("supC_m2")} />
      </Campo>
      <Campo etiqueta="Nivel de protección" nota={C.ind_prot._art}>
        <select value={e.nivel_proteccion ?? ""} onChange={(x) => set({ ...e, nivel_proteccion: x.target.value || undefined })}>
          <option value="">Sin declarar</option>{op.nivelesProteccion.map((n) => <option key={n} value={n}>{nombreVisible(n)}</option>)}
        </select><Fuente valor={f.nivel_proteccion} set={setF("nivel_proteccion")} />
      </Campo>
      <Campo etiqueta="Tipología (uso actual)" nota={C.uso._art}>
        <select value={e.tipologia ?? ""} onChange={(x) => set({ ...e, tipologia: x.target.value || undefined })}>
          <option value="">Sin declarar</option>{tip.map((n) => <option key={n} value={n}>{nombreVisible(n)}</option>)}
        </select><Fuente valor={f.tipologia} set={setF("tipologia")} />
      </Campo>
      <Sel etiqueta="Uso" nota="Uso actual, Dec. 129/25 Anexo I art. 8" valor={e.uso} set={(v) => set({ ...e, uso: v })} opciones={[{ v: "residencial", t: "Residencial" }, { v: "no_residencial", t: "No residencial" }]} sug={sug["uso"]} />
      <Campo etiqueta="Ubicación" nota={C.ubi._art}>
        <select value={e.ubicacion ?? ""} onChange={(x) => set({ ...e, ubicacion: x.target.value || undefined })}>
          <option value="">Sin declarar</option>{op.ubicaciones.map((n) => <option key={n} value={n}>{nombreVisible(n)}</option>)}
        </select><Fuente valor={f.ubicacion} set={setF("ubicacion")} />
      </Campo>
      <Campo etiqueta="Particularidades (cúpula, remate, patologías)" nota={C.par._art}>
        <select value={e.particularidad ?? ""} onChange={(x) => set({ ...e, particularidad: x.target.value || undefined })}>
          <option value="">Sin declarar</option>
          <option value="con_particularidad">Con particularidad</option><option value="sin_particularidad">Sin particularidad</option>
        </select><Fuente valor={f.particularidad} set={setF("particularidad")} />
      </Campo>
      <Tri etiqueta="En el Polígono Microcentro" nota="CUR 10.1.3.2 y 10.13" valor={e.en_microcentro} set={(v) => set({ ...e, en_microcentro: v })} sug={sug["en_microcentro"]} />
      </>}
      {ver("intervencion") && <>
      <Sel etiqueta="Tipo de intervención" nota="Acumulativa, CUR 10.1.3.2.1" valor={e.intervencion === undefined ? undefined : String(e.intervencion)} set={(v) => set({ ...e, intervencion: v === undefined ? undefined : Number(v) })}
        opciones={op.intervenciones.map((t, i) => ({ v: String(i), t: `${i + 1}) ${t}` }))} />
      <Tri ancla="campo-intervencion" etiqueta="La intervención alcanza al bien en su totalidad" nota="Dec. 129/25 Anexo I art. 7" valor={e.intervencion_total} set={(v) => set({ ...e, intervencion_total: v })} />
      {e.nivel_proteccion === "Cautelar" && (
        <>
          <Tri etiqueta="El Cautelar fue ampliado" nota="CUR 10.1.3.2" valor={e.cautelar_ampliado?.ampliado} set={(v) => set({ ...e, cautelar_ampliado: { ...e.cautelar_ampliado, ampliado: v, ...(v ? {} : { demuele_agregados: undefined }) } })} />
          {e.cautelar_ampliado?.ampliado === true && <Tri etiqueta="El proyecto demuele los volúmenes agregados" nota="CUR 10.1.3.2, párrafo 7" valor={e.cautelar_ampliado?.demuele_agregados} set={(v) => set({ ...e, cautelar_ampliado: { ...e.cautelar_ampliado, demuele_agregados: v } })} />}
        </>
      )}
      <Fecha etiqueta="Emisión previa: fecha de AVO o permiso" nota="CUR 10.1.3.2, recupera a los 10 años" valor={e.emision_previa?.fecha_aviso_o_permiso}
        set={(v) => set({ ...e, emision_previa: v ? { fecha_aviso_o_permiso: v } : undefined })} />
      </>}
      {ver("raras") && <Raras nota="CUR 10.1" items={[{ id: "convenio", t: "Parcela objeto de Convenio Urbanístico", valor: e.convenio_urbanistico }]}
        elegir={(v) => set({ ...e, convenio_urbanistico: v === undefined ? undefined : v === "convenio" })} />}
    </>
  );
}

const fmtM = (n) => n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Datos de apoyo para la capacidad Entre Medianeras (L5): lo que dicen la norma y el parcelario, sin calcular m². */
function DatosUE({ P }) {
  const u = unidadEdificabilidad(P);
  return (
    <div className="datos-ue">
      <b>Para estimar la capacidad</b>
      {u ? (
        <p>Unidad de Edificabilidad según el parcelario: <strong>{u.nombre}</strong>. Altura máxima {fmtM(u.altura_m)} m ({u.art}).
          {u.plano_limite_m && <> Con los niveles retirados, plano límite de {fmtM(u.plano_limite_m)} m según el parcelario (CUR 6.3).</>}</p>
      ) : <p>{P ? "El parcelario no le asigna una de las siete Unidades de Edificabilidad (puede ser un Distrito o un Área Especial)." : "Elegí la parcela para ver su Unidad de Edificabilidad."}</p>}
      <p>La herramienta no calcula los m²: el Código fija alturas, no cantidad de pisos, y el área edificable va de la L.O. a la L.F.I. (CUR 6.4), que en algunas manzanas fija el Organismo Competente.</p>
    </div>
  );
}

export function FormApev({ M, op, e, set, sug = {}, cap }) {
  const ver = (id) => !cap || cap === id;
  const A = M.p.emisor_apev;
  return (
    <>
      {ver("parcela") && <>
      <Sel etiqueta="Polígono APEV" nota="CUR 10.13" valor={e.poligono} set={(v) => set({ ...e, poligono: v })} opciones={op.poligonosApev} sug={sug["poligono"]} />
      <Num etiqueta="Superficie de la parcela" nota={A.sup_min_parcela_m2._art + ", mínimo " + A.sup_min_parcela_m2.valor + " m²"} valor={e.parcela?.superficie_parcela_m2} unidad="m²"
        set={(v) => set({ ...e, parcela: { ...e.parcela, superficie_parcela_m2: v } })} sug={sug["parcela.superficie_parcela_m2"]} />
      <Num etiqueta="Capacidad constructiva Entre Medianeras según la UE" nota="Dato declarado, de una consulta o prefactibilidad" valor={e.capacidad_constructiva_em_m2} unidad="m²"
        set={(v) => set({ ...e, capacidad_constructiva_em_m2: v })} />
      <DatosUE P={e.parcela?.smp ? M.parcela?.(e.parcela.smp) : null} />
      </>}
      {ver("condiciones") && <>
      <Tri etiqueta="Estacionamiento de una planta o lote baldío" nota={A._art} valor={e.es_estacionamiento_o_baldio} set={(v) => set({ ...e, es_estacionamiento_o_baldio: v })} />
      <Tri etiqueta="Cesión en las condiciones del 10.13" nota={A.condiciones_cesion._art} valor={e.cesion_en_condiciones} set={(v) => set({ ...e, cesion_en_condiciones: v })} />
      <Tri etiqueta="El solicitante ejecuta el espacio verde" nota={A.factor_ejecucion_espacio_verde._art + ", factor " + A.factor_ejecucion_espacio_verde.valor} valor={e.solicitante_ejecuta_espacio_verde}
        set={(v) => set({ ...e, solicitante_ejecuta_espacio_verde: v })} />
      <Sel etiqueta="Característica prioritaria" nota={A.prioridades._art} valor={e.prioridad} set={(v) => set({ ...e, prioridad: v })} opciones={A.prioridades.lista} vacio="Ninguna" />
      <Raras nota="CUR 10.1" items={[{ id: "convenio", t: "Parcela objeto de Convenio Urbanístico", valor: e.convenio_urbanistico }]}
        elegir={(v) => set({ ...e, convenio_urbanistico: v === undefined ? undefined : v === "convenio" })} />
      </>}
    </>
  );
}
