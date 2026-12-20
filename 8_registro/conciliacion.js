// Capa 8: conciliacion preliminar oferta / demanda.
// Responde que parcelas pueden absorber un certificado, no cuantos m2 absorbe
// cada una (eso lo fija la Factibilidad, Dec. 129/25 Anexo I art. 2 e).
// Relacion conceptual: verificar antes de usarla como regla de negocio.

export const ADVERTENCIA_CONCILIACION =
  "Relación conceptual preliminar. La formula definitiva y sus condiciones deben verificarse contra la norma antes de implementarse.";

/**
 * @param cert        salida de evaluarCertificado
 * @param receptoras  salidas de evaluarReceptora, opcionalmente con .factibilidad = { estado: "aprobada"|"en_tramite"|"no_iniciada" }
 */
export function conciliar(M, cert, receptoras, opts = {}) {
  const p = M.p;
  const K = p.ciclo_del_certificado;
  const fact = M.tramite("factibilidad");
  const exc = M.regla(p.generales.reglas, "excedente_no_acumulable");
  const dduhs = p.generales.aprovechamiento.find((a) => a.id === "dduhs");
  const vivo = ["vigente", "vigente_prorrogado"].includes(cert.estado_administrativo);

  const pares = receptoras.map((r) => {
    const cond = [];
    const add = (id, regla, estado, art, detalle = null) => cond.push({ id, regla, estado, detalle, _art: art });

    add("certificado_vigente", "Certificado emitido y vigente", vivo ? "cumple" : "no_cumple", K.vigencia_certificado._art, `Estado: ${cert.estado_administrativo}`);
    add("certificado_transferible", "Certificado transferible", cert.transferibilidad?.estado === "no" ? "no_cumple" : "cumple", K.transferencia._art, cert.transferibilidad?.motivo ?? null);

    if (cert.receptora_informada) {
      const igual = cert.receptora_informada === r.parcela?.smp;
      add("receptora_fija", K.receptora_informada.regla, igual ? "cumple" : "no_cumple", K.receptora_informada._art, `Receptora informada: ${cert.receptora_informada}`);
    }

    const ev = r.validacion.estado;
    add("receptora_elegible", "Parcela receptora elegible", ev === "admisible_preliminar" ? "cumple" : ev === "no_admisible" ? "no_cumple" : "indeterminado", p.receptoras._art, r.validacion.motivo.join(", ") || null);

    const a = cert.parcela?.smp, b = r.parcela?.smp;
    add("parcelas_distintas", "Prohibida la generación y recepción simultanea por una misma parcela", a && b ? (a === b ? "no_cumple" : "cumple") : "indeterminado", p.receptoras._art);

    const fs = r.factibilidad?.estado;
    add("factibilidad", `${fact.nombre} aprobada`, fs === "aprobada" ? "cumple" : "indeterminado", fact._art, fs ? `Estado: ${fs}` : "Sin informar");

    add("excedente", exc.regla, "informativa", exc._art, "Si la Factibilidad admite menos m2 que el certificado, el resto se pierde");
    if (cert.vigencia?.vencimiento) add("registro_en_vigencia", K.receptora_informada.regla, "informativa", K.receptora_informada._art, `Vence ${cert.vigencia.vencimiento} (${cert.vigencia.dias_restantes} días)`);

    const est = cond.map((c) => c.estado);
    return {
      receptora: b ?? null,
      eje: r.envolvente?.eje ?? null,
      casos_habilitados: (r.envolvente?.casos ?? []).filter((x) => x.habilitado).map((x) => ({ caso: x.caso, plano_limite_m: x.plano_limite_efectivo_m })),
      estado: est.includes("no_cumple") ? "incompatible" : est.includes("indeterminado") ? "potencial" : "compatible_preliminar",
      condiciones: cond,
      capacidad_m2: null,
    };
  });

  return {
    tipo: "conciliacion_preliminar",
    formula_definitiva: false,
    advertencia: ADVERTENCIA_CONCILIACION,
    oferta: { via: cert.via, emisor: cert.parcela?.smp ?? null, m2: cert.resultado_m2, estado: cert.estado_administrativo, vencimiento: cert.vigencia?.vencimiento ?? null, titular: cert.titular_actual ?? null, transferibilidad: cert.transferibilidad },
    capacidad_receptora: `No se compara en m2: la fija la Factibilidad (${fact._art}).`,
    otros_canales: [{ canal: "pago_dduhs", regla: dduhs.regla, estado: "indeterminado", motivo: "Requiere C.C.C.A.D.; su reglamentación esta pendiente", _art: dduhs._art }],
    faltantes: [
      "Restricciones de correspondencia entre vía emisora (ADPS / Catalogados / APEV) y eje receptor: no surgen del texto cotejado",
      "Si un certificado puede aplicarse en forma parcial o a más de una receptora",
    ],
    pares,
    fecha_calculo: (opts.fecha ? new Date(opts.fecha) : new Date()).toISOString(),
    version_parametros: M.version,
  };
}

// ---------------------------------------------------------------------------
// Conciliacion sin mapa: dada una cifra de CCA y los datos de la parcela,
// responde eje por eje: "cabe", "no_cabe" o "indeterminado".
//
// "cabe" no se afirma nunca con lo que hay: el Codigo no define capacidad
// receptora en m2 y la fija la Factibilidad (Dec. 129/25 Anexo I art. 2 e).
// Un eje queda "no_cabe" solo por razones documentadas: ningun caso admite el
// frente y los linderos, el caso no tiene plano limite en ese eje (N/A), o el
// plano limite de la UE ya alcanza el del eje (no queda envolvente para CCA).
import { casosPorFrente } from "../4_reglas/receptora.js";
import { nf } from "../4_reglas/comun.js";

export const RESPUESTAS_EJE = { CABE: "cabe", NO_CABE: "no_cabe", INDETERMINADO: "indeterminado" };

export function conciliarEjes(M, { cca_m2, frente_m, contexto, plano_limite_ue_m } = {}) {
  const Rc = M.p.receptoras;
  const fact = M.tramite("factibilidad");
  const sobre = Rc.reglas_generales.find((g) => g.id === "sobre_plano_limite");
  const exc = M.regla(M.p.generales.reglas, "excedente_no_acumulable");
  const ejes = Object.keys(Rc.plano_limite_m).filter((k) => !k.startsWith("_"));
  const conCifra = Number(cca_m2) > 0;
  const casos = frente_m > 0 && contexto ? casosPorFrente(M, Number(frente_m), contexto) : null;

  return ejes.map((eje) => {
    const base = { eje, tramo: M.t.ejes_receptores[eje]?.tramo ?? null };
    if (!casos) {
      return { ...base, respuesta: "indeterminado", motivo: "Falta el frente o los linderos de la parcela: no se sabe qué caso aplica", _art: "CUR 10.1.4.1" };
    }
    if (!casos.length) {
      return { ...base, respuesta: "no_cabe", motivo: `Ningún caso admite ${nf(frente_m)} m de frente con estos linderos`, _art: "CUR 10.1.4.1" };
    }
    const tabla = Rc.plano_limite_m[eje];
    const hab = casos.filter((c) => tabla[c.id] !== null && tabla[c.id] !== undefined);
    if (!hab.length) {
      return { ...base, respuesta: "no_cabe", motivo: `El caso ${casos.map((c) => c.id).join(" o ")} no tiene plano límite en ${eje} (N/A)`, _art: Rc.plano_limite_m._art };
    }
    const pl = Math.max(...hab.map((c) => tabla[c.id]));
    if (Number(plano_limite_ue_m) > 0 && Number(plano_limite_ue_m) >= pl) {
      return { ...base, respuesta: "no_cabe", motivo: `El plano límite de la UE (${nf(plano_limite_ue_m)} m) ya alcanza el del eje (${nf(pl)} m): no queda envolvente para CCA`, _art: sobre._art };
    }
    return {
      ...base, respuesta: "indeterminado", casos: hab.map((c) => c.id), plano_limite_m: pl,
      motivo: conCifra
        ? `Hay envolvente hasta ${nf(pl)} m. Si absorbe ${nf(cca_m2)} m² lo fija la ${fact.nombre}; el excedente no se acumula`
        : `Hay envolvente hasta ${nf(pl)} m. Sin cifra de CCA para comparar`,
      _art: conCifra ? `${fact._art}; ${exc._art}` : Rc.plano_limite_m._art,
    };
  });
}

// ---------------------------------------------------------------------------
// L1 "¿Hacia donde?" (propuesta validada el 15/11/2026).
// Dada una cifra de CCA y sin parcela elegida, lista por eje las parcelas candidatas
// del indice parcelario: frente medido suficiente para algun caso habilitado en el
// eje y plano limite de la UE por debajo del plano limite del eje.
// Todas quedan "indeterminado": los linderos no se conocen (definen el caso) y la
// capacidad en m2 la fija la Factibilidad. No se afirma que la cifra quepa.
export function destinosPorEje(M, { cca_m2 } = {}) {
  if (!M.parcelas) return null;
  const Rc = M.p.receptoras;
  const fact = M.tramite("factibilidad");
  const ejes = Object.keys(Rc.plano_limite_m).filter((k) => !k.startsWith("_"));
  const porEje = Object.fromEntries(ejes.map((k) => [k, []]));
  for (const P of M.parcelas.values()) {
    const ej = P.poligono_receptor ? [P.poligono_receptor] : P.ejes;
    for (const k of ej) if (porEje[k]) porEje[k].push(P);
  }
  const casosEje = (eje) => Object.entries(Rc.casos)
    .filter(([id]) => Rc.plano_limite_m[eje][id] !== null && Rc.plano_limite_m[eje][id] !== undefined)
    .map(([id, c]) => ({ id, min: c.frente_min_m, max: c.frente_max_m, excl: !!c.frente_max_exclusivo, pl: Rc.plano_limite_m[eje][id] }));
  const entra = (c, f) => f >= c.min && (c.max === null || (c.excl ? f < c.max : f <= c.max));

  return ejes.map((eje) => {
    const cs = casosEje(eje);
    const frenteMin = Math.min(...cs.map((c) => c.min));
    const plMax = Math.max(...cs.map((c) => c.pl));
    const cand = [], cuenta = { total: porEje[eje].length, sin_medir: 0, frente_fuera_de_rango: 0, sin_envolvente: 0 };
    for (const P of porEje[eje]) {
      if (!P.frente_geom_m) { cuenta.sin_medir++; continue; }
      const posibles = cs.filter((c) => entra(c, P.frente_geom_m));
      if (!posibles.length) { cuenta.frente_fuera_de_rango++; continue; }
      const pl = Math.max(...posibles.map((c) => c.pl));
      if (P.plano_l_ue > 0 && P.plano_l_ue >= pl) { cuenta.sin_envolvente++; continue; }
      cand.push({
        smp: P.smp, barrio: P.barrio, frente_geom_m: P.frente_geom_m, plano_l_ue: P.plano_l_ue || null,
        casos_posibles: posibles.map((c) => c.id), plano_limite_m: pl,
        altura_sobre_ue_m: P.plano_l_ue > 0 ? Math.round((pl - P.plano_l_ue) * 10) / 10 : null,
        borde: P.bordes.length > 0, catalogado_indicio: P.catalogado > 0,
        respuesta: "indeterminado",
      });
    }
    cand.sort((a, b) => (b.altura_sobre_ue_m ?? -1) - (a.altura_sobre_ue_m ?? -1) || b.frente_geom_m - a.frente_geom_m);
    return {
      eje, tramo: M.t.ejes_receptores[eje]?.tramo ?? null, casos: cs.map((c) => c.id), frente_min_m: frenteMin, plano_limite_max_m: plMax,
      cuenta, candidatas: cand, respuesta: "indeterminado",
      motivo: `${cand.length} de ${cuenta.total} parcelas con frente medido suficiente para algún caso y envolvente sobre la UE. El caso depende de los linderos y la capacidad${Number(cca_m2) > 0 ? ` para ${nf(cca_m2)} m²` : ""} la fija la ${fact.nombre}`,
      _art: `${Rc.plano_limite_m._art}; CUR 10.1.4.1; ${fact._art}`,
    };
  });
}
