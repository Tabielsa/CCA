// Capa 8: registro de certificados. El registro guarda HECHOS (fechas, vias,
// transferencias, eventos). Vigencia, estado y transferibilidad se derivan al
// leer, con la regla y la interpretacion vigentes en params.json: si el
// Organismo Competente aclara, cambia params y no la base.
import { R } from "../4_reglas/comun.js";
import { nuevaTraza } from "../motor/traza.js";
import { vencimiento, diasEntre, anio, iso } from "../5_calculo/fechas.js";

const VIAS = { ADPS: "ADPS", Catalogados: "Catalogados", APEV: "APEV" };

/**
 * @param {object} h hechos del registro (ver 8_registro/registro.schema.json)
 * @param {object} [opts] { fecha }  fecha de consulta
 */
export function evaluarCertificado(M, h, opts = {}) {
  const K = M.p.ciclo_del_certificado;
  const V = K.vigencia_certificado;
  const t = nuevaTraza({ M, regimen: "certificado", parcela: h.emisor, entradas: h, fecha: opts.fecha });
  const hoy = iso(t.fecha);
  t.supuesto("Plazos en meses computados fecha a fecha, con ajuste al ultimo dia del mes; el Anexo I no aclara computo ni dias habiles.");

  if (!VIAS[h.via]) throw new RangeError(`via "${h.via}" invalida: ${Object.keys(VIAS).join(", ")}`);
  const ce = K.condiciones_de_emision[h.via];
  t.restriccion({ id: "condicion_emision", regla: ce.regla, estado: R.INFORMATIVA, art: ce._art });

  const tram = M.tramite(h.tramite_actual ?? (h.via === "APEV" ? "cert_apev" : "certificado"));
  if (!tram) throw new RangeError(`tramite_actual "${h.tramite_actual}" inexistente`);
  const base = { via: h.via, tramite: { id: tram.id, nombre: tram.nombre, _art: tram._art }, m2: Number(h.m2) || null };
  t.norma(tram._art);

  if (!["certificado", "cert_parcela", "cert_apev"].includes(tram.id)) {
    t.restriccion({ id: "es_certificado", regla: "Solo un certificado emitido es un activo transferible", estado: R.NO_CUMPLE, detalle: `Etapa: ${tram.nombre}`, art: tram._art });
    return t.cerrar(base.m2, { ...base, estado_administrativo: "en_tramite", vigencia: null, transferibilidad: { estado: "no", motivo: "Sin certificado emitido" } });
  }
  if (!h.fecha_notificacion) {
    t.faltante("Fecha de notificacion de la resolucion", "Sin ella no corre la vigencia", V._art);
    t.restriccion({ id: "notificacion", regla: `La vigencia corre desde la ${V.base_desde}`, estado: R.INDETERMINADO, art: V._art });
    return t.cerrar(base.m2, { ...base, estado_administrativo: "sin_notificar", vigencia: null, transferibilidad: { estado: "no", motivo: "Sin notificacion" } });
  }

  // ---------- Vigencia: regla + interpretaciones, cada una con su articulo ----------
  const reglas = [];
  let meses, artBase;
  if (h.via === "APEV") {
    const ta = M.tramite("cert_apev");
    meses = t.param("vigencia.cert_apev_meses", ta.vigencia_meses, ta._art);
    artBase = ta._art;
    reglas.push({ concepto: "Vigencia Certificado APEV", meses, _art: ta._art });
  } else {
    meses = t.param("vigencia.base_meses", V.base_meses, V._art);
    artBase = V._art;
    reglas.push({ concepto: `Vigencia base desde la ${V.base_desde}`, meses, _art: V._art });
  }

  // Regimen transitorio: se decide con hechos de inicio de obra + interpretaciones vigentes
  let transitorio = null; // true | false | null (no determinable)
  let hechosUsados = [];
  if (h.via !== "APEV") {
    const rt = V.regimen_transitorio;
    const I1 = M.interp("transitorio_obra_de_referencia");
    const I2 = M.interp("transitorio_hito_inicio");
    t.interpretacion(I1);
    t.interpretacion(I2);
    const relevantes = (h.inicio_obra ?? []).filter((x) => (I1.adoptada === "cualquiera" || x.obra === I1.adoptada) && x.hito === I2.adoptada && x.fecha);
    hechosUsados = relevantes;
    if (relevantes.length) {
      transitorio = relevantes.some((x) => rt.anios.includes(anio(x.fecha)));
    } else {
      t.faltante(`Fecha de inicio de obra (obra ${I1.adoptada}, hito ${I2.adoptada})`, "No se puede determinar si rige el regimen transitorio de 24 meses", V._art);
    }
    t.restriccion({ id: "regimen_transitorio", regla: rt.texto, estado: transitorio === null ? R.INDETERMINADO : transitorio ? R.APLICADA : R.NO_APLICA,
      detalle: transitorio === null ? "Sin hecho de inicio de obra que permita decidir" : relevantes.map((x) => `${x.obra} ${x.hito} ${x.fecha}`).join("; "), art: V._art });
    if (transitorio) {
      meses = t.param("vigencia.regimen_transitorio_meses", rt.meses, V._art);
      reglas.push({ concepto: "Regimen transitorio (obras iniciadas 2025-2026)", meses, _art: V._art, interpretaciones: [I1.id, I2.id] });
    }
    if (transitorio === null) {
      const alt = vencimiento("vencimiento_si_rige_transitorio", "Vencimiento si rigiera el regimen transitorio", h.fecha_notificacion, rt.meses);
      t.op(alt, V._art);
    }
  }

  const vb = t.op(vencimiento("vencimiento_base", "Vencimiento sin prorroga", h.fecha_notificacion, meses), artBase);
  let venc = vb;
  let prorrogado = false;

  if (h.prorroga?.fecha_solicitud) {
    const regla = `${V.prorroga_meses} meses, ${V.prorroga_veces} vez. ${V.prorroga_condicion}`;
    const enTermino = h.prorroga.fecha_solicitud < vb;
    let aplica = h.via !== "APEV";
    if (transitorio) {
      const I3 = M.interp("transitorio_y_prorroga");
      t.interpretacion(I3);
      aplica = I3.adoptada === "se_suma";
    }
    if (h.via === "APEV") t.faltante("Si la prorroga alcanza al Certificado APEV", "No se suma", V._art);
    if (!aplica) {
      t.restriccion({ id: "prorroga", regla, estado: h.via === "APEV" ? R.INDETERMINADO : R.NO_APLICA, detalle: "No se suma segun la interpretacion vigente", art: V._art });
    } else if (enTermino) {
      venc = t.op(vencimiento("vencimiento_prorrogado", "Vencimiento con prorroga", vb, V.prorroga_meses), V._art);
      prorrogado = true;
      reglas.push({ concepto: "Prorroga", meses: V.prorroga_meses, _art: V._art });
      t.restriccion({ id: "prorroga", regla, estado: R.CUMPLE, detalle: `Solicitada ${h.prorroga.fecha_solicitud}`, art: V._art });
      if (!h.prorroga.concedida) t.supuesto("Prorroga solicitada en termino; se toma como concedida (no hay hecho de resolucion cargado).");
    } else {
      t.restriccion({ id: "prorroga", regla, estado: R.NO_CUMPLE, detalle: `Solicitada ${h.prorroga.fecha_solicitud}, despues del vencimiento ${vb}`, art: V._art });
    }
  }

  // ---------- Receptora, aplicacion y perdida de validez ----------
  const ri = h.receptora_informada;
  if (ri?.fecha) {
    t.restriccion({ id: "receptora_informada", regla: K.receptora_informada.regla, estado: ri.fecha <= venc ? R.CUMPLE : R.NO_CUMPLE,
      detalle: `${ri.smp ?? "s/d"} informada el ${ri.fecha}. No se puede modificar`, art: K.receptora_informada._art });
  }
  const rep = h.registro_etapa_proyecto_receptora;
  const aplicado = !!(ri?.fecha && rep?.fecha_inicio && rep.fecha_inicio <= venc);
  const eventos = h.eventos ?? [];
  const perdida = K.perdida_validez.find((p) => eventos.some((ev) => ev.tipo === p.id));
  if (perdida) t.restriccion({ id: "perdida_validez", regla: perdida.regla, estado: R.NO_CUMPLE, detalle: eventos.find((ev) => ev.tipo === perdida.id).fecha, art: perdida._art });

  const vencido = hoy > venc;
  let estado, proximo = null;
  if (perdida) estado = "sin_validez";
  else if (aplicado) estado = "aplicado";
  else if (!vencido) estado = prorrogado ? "vigente_prorrogado" : "vigente";
  else if (!ri?.fecha) {
    estado = eventos.some((ev) => ev.tipo === "cccad_iniciado") ? "cccad_en_tramite" : "vencido_sin_receptora";
    proximo = K.vencimiento_sin_receptora.regla;
    t.restriccion({ id: "vencimiento_sin_receptora", regla: K.vencimiento_sin_receptora.regla, estado: R.INFORMATIVA, art: K.vencimiento_sin_receptora._art });
  } else {
    const I4 = M.interp("vencido_con_receptora_sin_registro");
    t.interpretacion(I4);
    estado = I4.adoptada === "pierde_validez" ? "sin_validez" : "vencido_indeterminado";
    t.restriccion({ id: "vencido_con_receptora", regla: I4.pregunta, estado: I4.adoptada === "pierde_validez" ? R.NO_CUMPLE : R.INDETERMINADO, art: I4._art });
  }
  const dias = ["vigente", "vigente_prorrogado"].includes(estado) ? diasEntre(hoy, venc) : 0;
  t.intermedio("dias_restantes", dias);
  if (!vencido && !aplicado) t.restriccion({ id: "nuevas_solicitudes", regla: K.nuevas_solicitudes.regla, estado: R.INFORMATIVA, detalle: `Parcela emisora bloqueada hasta ${venc}`, art: K.nuevas_solicitudes._art });

  // ---------- Titularidad y transferencias ----------
  t.restriccion({ id: "regla_transferencia", regla: K.transferencia.regla, estado: R.INFORMATIVA, art: K.transferencia._art });
  let titular = h.titular_inicial ?? null;
  (h.transferencias ?? []).forEach((x, i) => {
    t.restriccion({ id: `transferencia_${i + 1}_informada`, regla: "La transferencia se informa a la Subsecretaria (" + (i === 0 ? "propietario del emisor" : "transferente") + ")",
      estado: x.informada === true ? R.CUMPLE : x.informada === false ? R.NO_CUMPLE : R.INDETERMINADO, detalle: `${x.fecha}: ${x.de ?? "?"} a ${x.a ?? "?"}`, art: K.transferencia._art });
    if (x.fecha > venc) t.restriccion({ id: `transferencia_${i + 1}_vencido`, regla: "Transferencia posterior al vencimiento", estado: R.INDETERMINADO, detalle: "El Anexo I no lo regula", art: K.transferencia._art });
    if (x.a) titular = x.a;
  });
  (h.cambios_titular_emisor ?? []).forEach((x, i) => {
    t.restriccion({ id: `cambio_titular_emisor_${i + 1}`, regla: K.cambio_titular_emisor.regla, estado: x.informada === true ? R.CUMPLE : x.informada === false ? R.NO_CUMPLE : R.INDETERMINADO, detalle: x.fecha, art: K.cambio_titular_emisor._art });
  });
  t.faltante("Transferencia parcial o fraccionamiento del certificado", "Se trata como indivisible", K.transferencia._art);

  const out = t.cerrar(base.m2, {
    ...base,
    estado_administrativo: estado,
    proximo_paso: proximo,
    titular_actual: titular,
    receptora_informada: ri?.smp ?? null,
    vigencia: {
      notificacion: h.fecha_notificacion,
      reglas_aplicadas: reglas,
      regimen_transitorio: { aplica: transitorio, hechos_usados: hechosUsados },
      vencimiento_base: vb, vencimiento: venc, prorrogado,
      dias_restantes: dias, fecha_consulta: hoy,
    },
  });

  // ---------- Transferibilidad ----------
  const irregular = out.restricciones.some((r) => r.estado === R.NO_CUMPLE);
  let tr;
  if (!["vigente", "vigente_prorrogado"].includes(estado)) tr = { estado: "no", motivo: `Estado ${estado}` };
  else if (irregular) tr = { estado: "no", motivo: "Restricciones incumplidas: " + out.restricciones.filter((r) => r.estado === R.NO_CUMPLE).map((r) => r.id).join(", ") };
  else if (ri?.fecha) {
    const I5 = M.interp("transferencia_con_receptora_informada");
    out.interpretaciones.push(I5);
    tr = { estado: I5.adoptada === "no_transferible" ? "no" : "restringida_a_receptora", motivo: `Receptora ${ri.smp} informada; no se puede modificar`, interpretacion: I5.id };
  } else tr = { estado: "libre", motivo: null };
  out.transferibilidad = tr;
  return out;
}
