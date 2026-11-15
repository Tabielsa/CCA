// Reglas del Proyecto Emisor APEV (CUR 10.13).
import { R, decl } from "./comun.js";
import { reglaConvenio } from "./generales.js";

export function reglasEmisorApev(M, e, t) {
  const A = M.p.emisor_apev;
  const pol = M.poligonoApev(e.poligono);
  t.restriccion({ id: "poligono_apev", regla: "Parcela dentro de un poligono APEV", estado: pol ? R.CUMPLE : e.poligono === undefined ? R.INDETERMINADO : R.NO_CUMPLE,
    detalle: pol ? `${pol.id}: ${pol.delimitacion} (declarado)` : e.poligono === undefined ? "Falta el poligono APEV: no se declaro ni se pudo estimar desde el SMP" : `"${e.poligono}" no es poligono APEV`, art: M.t.poligonos_apev._art });

  const sup = Number(e.parcela?.superficie_parcela_m2);
  const min = A.sup_min_parcela_m2.valor;
  t.restriccion({ id: "sup_min_parcela", regla: `Superficie minima de ${min} m2`, estado: !(sup > 0) ? R.INDETERMINADO : sup >= min ? R.CUMPLE : R.NO_CUMPLE,
    detalle: sup > 0 ? `${sup} m2` : "Sin superficie", art: A.sup_min_parcela_m2._art });

  t.restriccion({ id: "objeto", regla: A.objeto, estado: decl(e.es_estacionamiento_o_baldio), detalle: e.es_estacionamiento_o_baldio === undefined ? "Sin declarar" : null, art: A._art });
  t.restriccion({ id: "condiciones_cesion", regla: A.condiciones_cesion.regla, estado: decl(e.cesion_en_condiciones), detalle: e.cesion_en_condiciones === undefined ? "Sin declarar" : null, art: A.condiciones_cesion._art });
  reglaConvenio(M, t, e.convenio_urbanistico);

  const pr = e.prioridad;
  t.restriccion({ id: "prioridad", regla: "Se priorizan: " + A.prioridades.lista.join("; "), estado: R.INFORMATIVA, detalle: pr ? `Declarada: ${pr}` : "Sin caracteristica prioritaria declarada", art: A.prioridades._art });
  t.restriccion({ id: "condicion_emision", regla: A.condicion_emision.regla, estado: R.INFORMATIVA, art: A.condicion_emision._art });
}
