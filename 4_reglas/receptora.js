// Reglas de la Parcela Receptora: elegibilidad y casos. Nunca m2.
import { R, decl, nf } from "./comun.js";
import { norm } from "../2_parametros/modelo.js";

/** Casos compatibles con el frente y el contexto (CUR 10.1.4.1). */
export function casosPorFrente(M, frente, contexto) {
  return Object.entries(M.p.receptoras.casos)
    .filter(([, c]) => norm(c.contexto) === norm(contexto))
    .filter(([, c]) => frente >= c.frente_min_m && (c.frente_max_m === null || (c.frente_max_exclusivo ? frente < c.frente_max_m : frente <= c.frente_max_m)))
    .map(([id, c]) => ({ id, ...c }));
}

export function reglasReceptora(M, e, ctx, t) {
  const Rc = M.p.receptoras;
  const G = Object.fromEntries(Rc.reglas_generales.map((g) => [g.id, g]));
  const ex = e.exclusiones ?? {};

  // Ubicacion
  t.restriccion({ id: "frentista_eje", regla: G.frentista_eje.regla,
    estado: e.eje === undefined ? R.INDETERMINADO : !ctx.eje ? R.NO_CUMPLE : decl(e.frente_sobre_eje),
    detalle: e.eje === undefined ? "Falta el eje: no se declaró ni se pudo estimar desde el SMP" : !ctx.eje ? `"${e.eje}" no es eje receptor del 10.1.4.2` : `${ctx.eje}: ${M.t.ejes_receptores[ctx.eje].tramo}${M.t.ejes_receptores[ctx.eje].excepcion ? ", excepto " + M.t.ejes_receptores[ctx.eje].excepcion : ""}. Declarado o estimado: lo determina la Factibilidad`,
    art: G.frentista_eje._art });

  // Exclusiones
  const mapa = { catalogado: "tiene_catalogado", aloja_emisor: "aloja_emisor", doble_condicion: "emite_y_recibe", convenio_urbanistico: "convenio_urbanistico" };
  for (const x of Rc.exclusiones) {
    t.restriccion({ id: `excl_${x.id}`, regla: "Excluida: " + x.texto, estado: decl(ex[mapa[x.id]], true), detalle: ex[mapa[x.id]] === undefined ? "Sin declarar" : null, art: x._art });
  }

  // Linderos: definen el caso y los declara el usuario; no se suponen
  t.restriccion({ id: "linderos", regla: "Linderos consolidados a cada lado de la parcela: definen el caso", estado: ctx.faltanLinderos ? R.INDETERMINADO : R.INFORMATIVA,
    detalle: ctx.faltanLinderos ? "Sin declarar" : `Declarados: ${e.contexto}`, art: "CUR 10.1.4.1" });

  // Caso admisible
  const hab = ctx.envolventes.filter((v) => v.habilitado);
  let estado, detalle;
  if (!(ctx.frente > 0)) { estado = R.INDETERMINADO; detalle = "Falta el frente de la parcela: no se sabe qué caso aplica"; }
  else if (!ctx.eje) { estado = e.eje === undefined ? R.INDETERMINADO : R.NO_CUMPLE; detalle = "Sin eje receptor: no hay plano límite que aplicar"; }
  else if (ctx.faltanLinderos) { estado = R.INDETERMINADO; detalle = "Faltan los linderos: no se sabe qué caso aplica"; }
  else if (!ctx.contextoValido) { estado = R.INDETERMINADO; detalle = "Contexto no tipificado por el 10.1.4.1 (solo linderos consolidados)"; }
  else if (!hab.length) { estado = R.NO_CUMPLE; detalle = ctx.casos.length ? `Casos ${ctx.casos.map((c) => c.id).join(", ")} sin plano límite en ${ctx.eje}` : `Ningún caso admite ${nf(ctx.frente)} m de frente en este contexto`; }
  else { estado = R.CUMPLE; detalle = "Casos habilitados: " + hab.map((h) => h.caso).join(", "); }
  t.restriccion({ id: "caso_admisible", regla: "Frente y contexto encuadran en un caso con plano límite en el eje", estado, detalle, art: Rc.plano_limite_m._art });
  if (hab.length > 1) t.supuesto("Más de un caso posible: el motor no elige; la tipología la aprueba la Factibilidad.");

  // Altura sobre la UE: con cero o menos no queda envolvente para CCA (mismo criterio que conciliarEjes)
  if (hab.length) {
    const ue = Number(e.plano_limite_ue_m);
    const alto = Math.max(...hab.map((h) => h.altura_sobre_ue_m ?? -Infinity));
    const pl = Math.max(...hab.map((h) => h.plano_limite_efectivo_m));
    t.restriccion({ id: "altura_sobre_ue", regla: "El plano límite del caso supera el de la Unidad de Edificabilidad: queda envolvente para CCA",
      estado: !(ue > 0) ? R.INFORMATIVA : alto > 0 ? R.CUMPLE : R.NO_CUMPLE,
      detalle: !(ue > 0) ? "Falta el plano límite de la UE: no se sabe cuánta envolvente queda"
        : alto > 0 ? `Plano límite del caso: ${nf(pl)} m. Plano límite de la UE: ${nf(ue)} m. Quedan ${nf(alto)} m`
        : `El plano límite de la UE (${nf(ue)} m) ya alcanza el del caso (${nf(pl)} m): no queda envolvente para CCA`, art: G.sobre_plano_limite._art });
  }

  // Caso B: tope por el consolidado mas alto de la manzana
  if (hab.some((h) => h.caso === "B")) {
    t.restriccion({ id: "tope_manzana_B", regla: Rc.casos.B.tope_manzana, estado: e.plano_limite_consolidado_mas_alto_m > 0 ? R.APLICADA : R.INDETERMINADO,
      detalle: e.plano_limite_consolidado_mas_alto_m > 0 ? `Consolidado más alto: ${nf(e.plano_limite_consolidado_mas_alto_m)} m` : "Falta el plano límite del consolidado más alto de la manzana", art: Rc.casos.B._art });
  }

  // Calles con plano limite por contexto
  if (e.calle_por_contexto) {
    const calle = M.t.calles_plano_limite_por_contexto.lista.find((c) => norm(c) === norm(e.calle_por_contexto));
    t.restriccion({ id: "plano_limite_por_contexto", regla: Rc.plano_limite_por_contexto.regla, estado: calle ? R.INDETERMINADO : R.NO_APLICA,
      detalle: calle ? `Frente a ${calle}: el plano límite sale del entorno inmediato, no de la tabla` : null, art: Rc.plano_limite_por_contexto._art });
  }

  // Linderos catalogados
  if (e.lindero_catalogado) {
    t.restriccion({ id: "linderos_catalogados", regla: G.linderos_catalogados.regla, estado: R.INFORMATIVA, detalle: `Lindero catalogado: ${e.lindero_catalogado}`, art: G.linderos_catalogados._art });
  }

  for (const id of ["sobre_plano_limite", "solo_cca_sobre_plano", "condicionado_emisor", "consulta", "sin_basamento", "capacidad_por_factibilidad"]) {
    t.restriccion({ id, regla: G[id].regla, estado: R.INFORMATIVA, art: G[id]._art });
  }
  if (M.t.catalogo.estado !== "incorporado") t.supuesto("Condición de catalogado declarada: el Catálogo vigente no está incorporado.");
}
