// Fachada del motor. Orquesta las capas:
//   2_parametros (M)  ->  5_calculo (numeros)  ->  4_reglas (estados)  ->  traza (contrato de salida)
// La interfaz (capa 6) y la visualizacion (capa 7) solo consumen estas funciones.
import { nuevaTraza } from "./traza.js";
import { norm } from "../2_parametros/modelo.js";
import { superficiesPorCategoria, ccaSur, ccapec, tope, ccaApev, alturaSobreUE, plCasoB } from "../5_calculo/emisores.js";
import { reglasEmisorSur } from "../4_reglas/emisorSur.js";
import { reglasEmisorCatalogado } from "../4_reglas/emisorCatalogado.js";
import { reglasEmisorApev } from "../4_reglas/emisorApev.js";
import { reglasReceptora, casosPorFrente } from "../4_reglas/receptora.js";
import { R, nf } from "../4_reglas/comun.js";
import { completarDesdeParcelario } from "./parcelario.js";

export { prepararModelo, opciones, ErrorParams } from "../2_parametros/modelo.js";
export { ALCANCE, avisoLargo, aviso } from "./traza.js";
export { R as ESTADOS } from "../4_reglas/comun.js";
export { evaluarCertificado } from "../8_registro/certificado.js";
export { conciliar, conciliarEjes, destinosPorEje, ADVERTENCIA_CONCILIACION } from "../8_registro/conciliacion.js";
export { valuar } from "../8_registro/valuacion.js";
export { sumarMeses, esFecha } from "../5_calculo/fechas.js";

// ------------------------------------------------------------------ Emisor ADP Sur
export function calcularEmisorSur(M, e, opts = {}) {
  const S = M.p.emisor_sur;
  const SC = M.p.superficie_computable;
  const t = nuevaTraza({ M, regimen: "emisor_sur", parcela: e.parcela, entradas: e, fecha: opts.fecha });
  { const cp = completarDesdeParcelario(M, "emisor_sur", e, t); e = cp.e; t.adjuntar("elegibilidad_territorial", cp.territorial); }
  const sup = e.superficies ?? {};

  t.supuesto("Superficies cargadas: sobre rasante, dentro del área edificable y hasta el plano límite. El motor no lo verifica.");
  for (const b of SC.buckets) t.param(`computa.${b.id}`, b.computa ? b.categoria_uso : "no computa", b._art);
  const { porCategoria, proyectada, desconocidos, invalidas } = superficiesPorCategoria(SC.buckets, sup);
  if (desconocidos.length) {
    t.faltante("Categoría de cómputo para: " + desconocidos.join(", "), "No se incluyen: la Res. 98/26 no tiene bucket para esas superficies", SC._art);
    t.restriccion({ id: "superficies_sin_bucket", regla: "Toda superficie encuadra en un criterio de la Res. 98/26", estado: R.INDETERMINADO, detalle: desconocidos.join(", "), art: SC._art });
  }
  if (invalidas.length) {
    t.faltante("Superficie válida para: " + invalidas.map((b) => b.etiqueta).join("; "), "No se calcula la CCA", SC._art);
    t.restriccion({ id: "superficies_invalidas", regla: "Las superficies son números iguales o mayores a cero", estado: R.INDETERMINADO,
      detalle: invalidas.map((b) => `${b.etiqueta}: ${nf(sup[b.id])} no es una superficie válida`).join("; "), art: SC._art });
  }
  const viv = porCategoria.vivienda_colectiva ?? 0;
  const otros = porCategoria.otros_usos ?? 0;
  t.intermedio("superficie_proyectada", proyectada);
  t.intermedio("supcomp_vivienda_colectiva", viv);
  t.intermedio("supcomp_otros_usos", otros);

  const kViv = t.param("coef.vivienda_colectiva", S.coeficientes_por_uso.vivienda_colectiva.valor, S.coeficientes_por_uso.vivienda_colectiva._art);
  const kOtros = t.param("coef.otros_usos", S.coeficientes_por_uso.otros_usos.valor, S.coeficientes_por_uso.otros_usos._art);
  const pol = e.localizacion === "manzana_parcela_unica" ? null : M.poligonoEmisor(e.poligono);
  const fk = pol && S.factor_poligono[pol.id] ? pol.id : "default";
  const factor = t.param(`factor_poligono.${fk}`, S.factor_poligono[fk].valor, S.factor_poligono[fk]._art);

  let cca = null;
  if (!invalidas.length) {
    const [o1, o2] = ccaSur({ viv, otros, kViv, kOtros, factor });
    t.op(o1, S._art);
    cca = t.op(o2, S._art);
  }

  const { resultadoAlternativo } = reglasEmisorSur(M, e, {
    viv, otros, unidades: Number(sup.unidades_vivienda ?? 0), comunes: Number(sup.comunes_vivienda ?? 0), proyectada, kViv, kOtros, factor, invalidas: invalidas.length > 0,
  }, t);
  return t.cerrar(resultadoAlternativo ?? cca);
}

// ------------------------------------------------------------------ Emisor Catalogado
export function calcularEmisorCatalogado(M, e, opts = {}) {
  const C = M.p.emisor_catalogado;
  const t = nuevaTraza({ M, regimen: "emisor_catalogado", parcela: e.parcela, entradas: e, fecha: opts.fecha });
  { const cp = completarDesdeParcelario(M, "emisor_catalogado", e, t); e = cp.e; t.adjuntar("elegibilidad_territorial", cp.territorial); }
  const supC = Number(e.supC_m2);
  const conSupC = supC > 0;
  if (!conSupC) {
    // dato faltante: indeterminado, no error. Se sigue evaluando para pedir todo junto y mostrar los incumplimientos
    t.faltante("SupC, superficie del inmueble catalogado", "Sin ella no hay CCAPEC", C.supC._art);
    t.restriccion({ id: "supC", regla: C.supC.regla, estado: R.INDETERMINADO, detalle: "Falta la SupC, superficie del inmueble catalogado", art: C.supC._art });
  }
  const ip = C.ind_prot;
  const orden = ip._orden_intervencion;
  const idx = typeof e.intervencion === "number" ? e.intervencion : orden.findIndex((o) => norm(o) === norm(e.intervencion));
  const nivel = Object.keys(ip).find((k) => !k.startsWith("_") && norm(k) === norm(e.nivel_proteccion));
  const uso = ["residencial", "no_residencial"].includes(e.uso) ? e.uso : null;
  const ubiK = Object.keys(C.ubi).find((k) => !k.startsWith("_") && norm(k) === norm(e.ubicacion));
  const parK = Object.keys(C.par).find((k) => !k.startsWith("_") && norm(k) === norm(e.particularidad));
  const indProt = nivel && uso && idx >= 0 ? ip[nivel]?.[uso]?.[idx] : undefined;
  const faltan = [[!nivel, "nivel de protección"], [!uso, "uso"], [!(idx >= 0 && idx < orden.length), "tipo de intervención"], [!ubiK, "ubicación"], [!parK, "particularidad"]].filter(([f]) => f).map(([, x]) => x);
  if (faltan.length || !Number.isFinite(indProt)) {
    t.faltante("Coeficiente para: " + faltan.join(", "), "No se calcula", C._art_formula);
    t.restriccion({ id: "coeficientes", regla: "Faltan datos para elegir el coeficiente", estado: R.INDETERMINADO, detalle: faltan.join(", "), art: C._art_formula });
    reglasEmisorCatalogado(M, e, { nivel, uso }, t);   // las condiciones se evaluan igual: un incumplimiento decide
    return t.cerrar(null);
  }

  // Origen de cada dato del inmueble, por prioridad: catalogo > aph > relevamiento (index.md)
  const FUENTES = ["catalogo", "aph", "relevamiento", "constitucion_estado_parcelario", "parcelario_cur", "estimacion_propia"];
  for (const campo of ["nivel_proteccion", "supC_m2", "tipologia", "ubicacion", "particularidad"]) {
    if (campo === "supC_m2" && !conSupC) continue;
    const f = e.fuentes?.[campo];
    t.param(`fuente.${campo}`, FUENTES.includes(f) ? f : "sin fuente declarada", "Prioridad de fuentes de catalogados (index.md)");
    if (!FUENTES.includes(f)) t.faltante(`Fuente del dato ${campo}`, "Prioridad: Catálogo de Inmuebles Protegidos > documentación APH > relevamiento", null);
    if (f === "estimacion_propia") t.supuesto(`El dato ${campo} es una estimación propia (por ejemplo, a partir de imágenes): orienta, pero no sirve para el trámite. ${campo === "supC_m2" ? "La SupC sale de la Constitución del Estado Parcelario (Dec. 129/25 Anexo I art. 8)." : ""}`);
  }
  if (conSupC) t.param("SupC_m2", supC, C.supC._art);
  t.param(`IndProt.${nivel}.${uso}.${idx + 1}`, indProt, ip._art);
  const ubi = t.param(`Ubi.${ubiK}`, C.ubi[ubiK].valor, C.ubi._art);
  const par = t.param(`Par.${parK}`, C.par[parK].valor, C.par._art);
  t.supuesto("Ubicación elegida como categoría única; la norma no fija precedencia si concurren conjunto y APH.");

  if (!conSupC) {
    reglasEmisorCatalogado(M, e, { nivel, uso }, t);
    return t.cerrar(null);
  }

  const bruto = t.op(ccapec({ supC, indProt, ubi, par }), C._art_formula);
  let cca = bruto;

  const exc = M.regla(C.reglas_adicionales, "excepcion_microcentro");
  if (e.en_microcentro === undefined) t.supuesto("Se asume fuera del Polígono Microcentro (no declarado).");
  if (e.en_microcentro === true) {
    t.restriccion({ id: "tope_supC", regla: C.tope.regla, estado: R.NO_APLICA, detalle: exc.regla, art: exc._art });
  } else {
    const ap = bruto > supC;
    if (ap) cca = t.op(tope("ccapec_tope_supC", "Recorte al tope SupC", cca, supC), C.tope._art);
    t.restriccion({ id: "tope_supC", regla: C.tope.regla, estado: ap ? R.APLICADA : R.CUMPLE, art: C.tope._art });
  }

  const tpg = M.regla(C.reglas_adicionales, "tope_parcela_grande");
  const sp = Number(e.parcela?.superficie_parcela_m2);
  if (!(sp > 0)) {
    t.faltante("Superficie de la parcela", `No se evalúa el tope para parcelas mayores a ${nf(tpg.umbral_m2)} m²`, tpg._art);
    t.restriccion({ id: "tope_parcela_grande", regla: tpg.regla, estado: R.INDETERMINADO, art: tpg._art });
  } else if (sp > tpg.umbral_m2) {
    const lim = sp * tpg.tope;
    const ap = cca > lim;
    if (ap) cca = t.op(tope("ccapec_tope_parcela", "Recorte al 10 % de la parcela", cca, lim), tpg._art);
    t.restriccion({ id: "tope_parcela_grande", regla: tpg.regla, estado: ap ? R.APLICADA : R.CUMPLE, detalle: `Tope ${nf(lim)} m²`, art: tpg._art });
  } else {
    t.restriccion({ id: "tope_parcela_grande", regla: tpg.regla, estado: R.NO_APLICA, detalle: `Parcela de ${nf(sp)} m²`, art: tpg._art });
  }

  reglasEmisorCatalogado(M, e, { nivel, uso }, t);
  return t.cerrar(cca);
}

// ------------------------------------------------------------------ Emisor APEV
export function calcularEmisorApev(M, e, opts = {}) {
  const A = M.p.emisor_apev;
  const t = nuevaTraza({ M, regimen: "emisor_apev", parcela: e.parcela, entradas: e, fecha: opts.fecha });
  { const cp = completarDesdeParcelario(M, "emisor_apev", e, t); e = cp.e; t.adjuntar("elegibilidad_territorial", cp.territorial); }
  reglasEmisorApev(M, e, t);
  const cap = Number(e.capacidad_constructiva_em_m2);
  // Sin respuesta sobre la ejecucion, la cifra es la base y se informa cuanto daria con el factor (CUR 10.13)
  const FE = A.factor_ejecucion_espacio_verde;
  let siEjecuta = {};
  if (e.solicitante_ejecuta_espacio_verde === undefined || e.solicitante_ejecuta_espacio_verde === null) {
    const m2 = cap > 0 ? ccaApev({ capacidadEM: cap, factor: FE.valor }).resultado : null;
    if (m2 !== null) siEjecuta = { cca_si_ejecuta_espacio_verde_m2: t.intermedio("cca_si_ejecuta_espacio_verde", Math.round(m2 * 1e6) / 1e6) };
    t.restriccion({ id: "ejecucion_espacio_verde", regla: FE.regla, estado: R.INFORMATIVA,
      detalle: `Falta declarar si el solicitante ejecuta el espacio verde.${m2 !== null ? ` Si lo ejecuta, la CCA sería de ${nf(m2)} m²` : ""}`, art: FE._art });
  }
  if (!(cap > 0)) {
    t.faltante("Capacidad constructiva Entre Medianeras de la parcela según su UE", A.capacidad_base.insumo, A.capacidad_base._art);
    t.restriccion({ id: "capacidad_base", regla: A.capacidad_base.regla, estado: R.INDETERMINADO, art: A.capacidad_base._art });
    return t.cerrar(null);
  }
  t.param("capacidad_constructiva_em_m2", cap, A.capacidad_base._art);
  t.supuesto("Capacidad constructiva Entre Medianeras cargada por el usuario; el Título 6 no está extraído.");
  const f = e.solicitante_ejecuta_espacio_verde === true ? t.param("factor_ejecucion_espacio_verde", A.factor_ejecucion_espacio_verde.valor, A.factor_ejecucion_espacio_verde._art) : 1;
  const cca = t.op(ccaApev({ capacidadEM: cap, factor: f }), A._art);
  return t.cerrar(cca, siEjecuta);
}

// ------------------------------------------------------------------ Parcela Receptora
export function evaluarReceptora(M, e, opts = {}) {
  const Rc = M.p.receptoras;
  const t = nuevaTraza({ M, regimen: "parcela_receptora", parcela: e.parcela, entradas: e, fecha: opts.fecha });
  { const cp = completarDesdeParcelario(M, "parcela_receptora", e, t); e = cp.e; t.adjuntar("elegibilidad_territorial", cp.territorial); }
  const frente = Number(e.parcela?.frente_m);
  if (!(frente > 0)) t.faltante("Frente de la parcela", "Sin el frente no se sabe qué caso aplica", "CUR 10.1.4.1");
  t.intermedio("frente_m", frente);
  const eje = M.eje(e.eje);
  const contextoValido = Object.values(Rc.casos).some((c) => norm(c.contexto) === norm(e.contexto));
  const faltanLinderos = !e.contexto;
  if (faltanLinderos) t.faltante("Linderos de la parcela", "Sin los linderos no se sabe qué caso aplica", "CUR 10.1.4.1");
  else if (!contextoValido) t.faltante(`Contexto "${e.contexto}"`, "El 10.1.4.1 solo tipifica linderos consolidados", Rc._art);

  const casos = casosPorFrente(M, frente, e.contexto);
  const tabla = eje ? Rc.plano_limite_m[eje] : {};
  const envolventes = casos.map((k) => {
    t.param(`caso.${k.id}.frente`, `${k.frente_min_m} <= frente${k.frente_max_m ? (k.frente_max_exclusivo ? " < " : " <= ") + k.frente_max_m : ""}`, k._art);
    const pl = tabla[k.id];
    if (pl === null || pl === undefined) return { caso: k.id, habilitado: false, tipologia: k.tipologia, plano_limite_m: null, motivo: eje ? `N/A en ${eje}` : "Sin eje definido", _art: k._art };
    t.param(`plano_limite.${eje}.${k.id}`, pl, Rc.plano_limite_m._art);
    let ef = pl;
    if (k.id === "B" && e.plano_limite_consolidado_mas_alto_m > 0) ef = t.op(plCasoB(pl, Number(e.plano_limite_consolidado_mas_alto_m)), k._art);
    const env = { caso: k.id, habilitado: true, tipologia: k.tipologia, plano_limite_m: pl, plano_limite_efectivo_m: ef, altura_sobre_ue_m: null, _art: k._art };
    if (e.plano_limite_ue_m > 0) env.altura_sobre_ue_m = t.op(alturaSobreUE(k.id, ef, Number(e.plano_limite_ue_m)), Rc.reglas_generales.find((g) => g.id === "sobre_plano_limite")._art);
    return env;
  });
  if (!(e.plano_limite_ue_m > 0)) t.faltante("Plano límite de la UE / AEI de la parcela", "No se informa la altura de envolvente adicional", Rc._art);

  reglasReceptora(M, e, { eje, frente, casos, envolventes, contextoValido, faltanLinderos }, t);
  return t.cerrar(null, {
    resultado_m2_nota: "No aplica: el Código define una envolvente, no m2. La capacidad la fija la Factibilidad (Dec. 129/25 Anexo I art. 2 e).",
    envolvente: { eje: eje ?? null, tramo: eje ? M.t.ejes_receptores[eje].tramo : null, casos: envolventes },
  });
}
