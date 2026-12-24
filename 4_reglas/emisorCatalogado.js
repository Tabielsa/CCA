// Reglas del Proyecto Emisor Catalogado.
import { R, decl } from "./comun.js";
import { reglaConvenio } from "./generales.js";
import { anio, esFecha } from "../5_calculo/fechas.js";

export function reglasEmisorCatalogado(M, e, ctx, t) {
  const C = M.p.emisor_catalogado;
  const reg = (id) => M.regla(C.reglas_adicionales, id);

  // Uso: actual, por tipologia (Dec. 129/25 art. 8)
  if (e.tipologia) {
    const enRes = C.uso.residencial.some((x) => x.toLowerCase() === String(e.tipologia).toLowerCase());
    const enNo = C.uso.no_residencial.some((x) => x.toLowerCase() === String(e.tipologia).toLowerCase());
    const esperado = enRes ? "residencial" : enNo ? "no_residencial" : null;
    t.restriccion({ id: "uso_por_tipologia", regla: C.uso.regla,
      estado: !esperado || !ctx.uso ? R.INDETERMINADO : esperado === ctx.uso ? R.CUMPLE : R.NO_CUMPLE,
      detalle: !esperado ? `Tipología "${e.tipologia}" fuera de la lista del art. 8` : !ctx.uso ? `Uso sin declarar; la tipología ${e.tipologia} corresponde a ${esperado}` : `${e.tipologia}: ${esperado}`, art: C.uso._art });
  } else {
    t.restriccion({ id: "uso_por_tipologia", regla: C.uso.regla, estado: R.INDETERMINADO, detalle: "Sin tipología declarada; el uso se toma como declarado", art: C.uso._art });
  }

  const it = reg("intervencion_total");
  t.restriccion({ id: "intervencion_total", regla: it.regla, estado: decl(e.intervencion_total), detalle: e.intervencion_total === undefined ? "Sin declarar" : null, art: it._art });

  const ca = reg("cautelar_ampliado");
  if (ctx.nivel === "Cautelar") {
    const a = e.cautelar_ampliado;
    const sinAmpliado = a?.ampliado === undefined || a.ampliado === null;
    // ampliado: decide si se demuelen los agregados; sin esa respuesta no se presume el incumplimiento
    const estado = sinAmpliado ? R.INDETERMINADO : !a.ampliado ? R.CUMPLE : decl(a.demuele_agregados);
    t.restriccion({ id: "cautelar_ampliado", regla: ca.regla, estado, detalle: sinAmpliado ? "Falta declarar si fue ampliado" : estado === R.INDETERMINADO ? "Falta declarar si se demuelen los volúmenes agregados" : null, art: ca._art });
  } else {
    t.restriccion({ id: "cautelar_ampliado", regla: ca.regla, estado: R.NO_APLICA, art: ca._art });
  }

  const rc = reg("recupera_condicion");
  const prev = e.emision_previa?.fecha_aviso_o_permiso;
  if (prev && !esFecha(prev)) {
    t.restriccion({ id: "recupera_condicion", regla: rc.regla, estado: R.INDETERMINADO, detalle: `«${prev}» no es una fecha válida: cargá la fecha del Aviso de Obra o del permiso`, art: rc._art });
  } else if (prev) {
    const habil = `${anio(prev) + rc.anios}${prev.slice(4, 10)}`;
    const hoy = t.fecha.toISOString().slice(0, 10);
    t.intermedio("recupera_condicion_desde", habil);
    t.restriccion({ id: "recupera_condicion", regla: rc.regla, estado: hoy >= habil ? R.CUMPLE : R.NO_CUMPLE, detalle: `Habilitado desde ${habil}`, art: rc._art });
    if (hoy >= habil) t.supuesto("Las condiciones de emisión se actualizan en el nuevo trámite (CUR 10.1.3.2).");
  } else {
    t.restriccion({ id: "recupera_condicion", regla: rc.regla, estado: R.NO_APLICA, detalle: "Sin emisión previa declarada", art: rc._art });
  }

  reglaConvenio(M, t, e.convenio_urbanistico);
  const ra = reg("restriccion_ampliar");
  t.restriccion({ id: "restriccion_ampliar", regla: ra.regla, estado: R.INFORMATIVA, detalle: "Consecuencia de emitir", art: ra._art });
  t.restriccion({ id: "condicion_emision", regla: C.condicion_emision.regla, estado: R.INFORMATIVA, art: C.condicion_emision._art });
  if (M.t.catalogo.estado !== "incorporado") t.supuesto("Nivel de protección declarado: el Catálogo vigente (con Leyes 6.920, 6.921, 6.922 y 6.985) no esta incorporado.");
}
