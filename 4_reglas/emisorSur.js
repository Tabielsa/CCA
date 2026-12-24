// Reglas del Proyecto Emisor ADP Sur: localizacion, exclusiones y admisibilidad.
import { R, decl, pct, nf } from "./comun.js";
import { reglaConvenio } from "./generales.js";
import { ratio, ccaSurSinExcesoComunes } from "../5_calculo/emisores.js";

/**
 * @param x resultados del calculo: { viv, otros, unidades, comunes, proyectada, kViv, kOtros, factor }
 */
export function reglasEmisorSur(M, e, x, t) {
  const S = M.p.emisor_sur;
  const d = e.declaraciones ?? {};
  const A = Object.fromEntries(S.admisibilidad.map((a) => [a.id, a]));
  const L = Object.fromEntries(S.localizacion.map((a) => [a.id, a]));

  // --- Localizacion: poligono emisor o manzana de parcela unica en ADPS ---
  if (e.localizacion === "manzana_parcela_unica") {
    t.restriccion({ id: "localizacion", regla: L.manzana_parcela_unica.regla, estado: R.CUMPLE, detalle: "Declarado; geometría del ADPS no disponible", art: L.manzana_parcela_unica._art });
    t.supuesto("La manzana es de parcela única y está dentro del ADPS (declarado).");
  } else {
    const pol = M.poligonoEmisor(e.poligono);
    t.restriccion({ id: "localizacion", regla: L.poligono_emisor.regla, estado: pol ? R.CUMPLE : e.poligono === undefined ? R.INDETERMINADO : R.NO_CUMPLE,
      detalle: pol ? `${pol.id}: ${pol.delimitacion}` : e.poligono === undefined ? "Falta el polígono: no se declaró ni se pudo estimar desde el SMP" : `"${e.poligono}" no es un polígono emisor`, art: M.t.poligonos_emisores_adps._art });
    if (pol) t.supuesto("Pertenencia al polígono declarada: el Plano 10.1 no está incorporado.");
  }

  // --- Exclusiones territoriales y generales ---
  const z = d.zona_excluida;
  const ex = S.exclusiones;
  const exItem = ex.lista.find((i) => i.id === z);
  t.restriccion({ id: "exclusiones", regla: "No estar en: " + ex.lista.map((i) => i.texto).join("; "),
    estado: z === false ? R.CUMPLE : z === undefined || z === null ? R.INDETERMINADO : R.NO_CUMPLE,
    detalle: z === false ? "Declarado fuera de las exclusiones" : exItem ? exItem.texto : z ? String(z) : "Sin declarar", art: ex._art });
  reglaConvenio(M, t, d.convenio_urbanistico);

  // --- Admisibilidad declarada ---
  for (const id of ["obra_nueva", "agotar_capacidad", "registro_o_permiso"]) {
    const k = { obra_nueva: "obra_nueva", agotar_capacidad: "agota_capacidad", registro_o_permiso: "registro_o_permiso" }[id];
    t.restriccion({ id, regla: A[id].regla, estado: decl(d[k]), detalle: d[k] === undefined ? "Sin declarar" : "Declarado", art: A[id]._art });
  }
  t.restriccion({ id: "sin_inicio_obra_previo", regla: A.sin_inicio_obra_previo.regla, estado: decl(d.inicio_obra_aprobado_previo, true),
    detalle: d.inicio_obra_aprobado_previo === undefined ? "Sin declarar" : null, art: A.sin_inicio_obra_previo._art });
  t.faltante("Criterio cuantitativo de 'agotar la capacidad constructiva'", "Se toma la declaración", A.agotar_capacidad._art);

  // --- Porcentajes segun interpretacion de base ---
  const I = M.interp("base_porcentajes_sur");
  t.interpretacion(I);
  const bases = { superficie_proyectada: x.proyectada, superficie_computable: x.viv + x.otros };
  if (e.superficie_edificable_m2 > 0) bases.superficie_edificable = Number(e.superficie_edificable_m2);
  else t.faltante("Superficie edificable de la parcela", "Base textual del 60 %; se evalúa con las otras bases", A.min_vivienda_60._art);
  const usar = I.adoptada === "todas" ? Object.keys(bases) : [I.adoptada].filter((b) => b in bases);

  const evaluar = (id, num, cmp) => {
    const a = A[id];
    if (x.invalidas) return { id, regla: a.regla, estado: R.INDETERMINADO, detalle: "Hay superficies que no son válidas", art: a._art };
    const rs = Object.fromEntries(usar.map((b) => [b, ratio(num, bases[b])]));
    for (const [b, v] of Object.entries(rs)) t.intermedio(`${id}.sobre_${b}`, v);
    const oks = Object.values(rs).filter((v) => v !== null).map((v) => cmp(v, a.umbral));
    const estado = !oks.length ? R.INDETERMINADO : oks.every(Boolean) ? R.CUMPLE : oks.every((o) => !o) ? R.NO_CUMPLE : R.INDETERMINADO;
    const detalle = Object.entries(rs).map(([b, v]) => `${b}: ${pct(v)}`).join("; ") + (estado === R.INDETERMINADO && oks.length ? ". Cambia según la base" : "");
    return { id, regla: a.regla, estado, detalle, art: a._art };
  };
  t.restriccion(evaluar("min_vivienda_60", x.viv, (v, u) => v >= u));
  t.restriccion(evaluar("max_otros_usos_40", x.otros, (v, u) => v <= u));

  // La proyectada (sin balcones) sale de la edificable: no puede superarla. Se redondea solo el ruido de punto flotante.
  if (e.superficie_edificable_m2 > 0 && !x.invalidas) {
    const ed = Number(e.superficie_edificable_m2), pr = Math.round(x.proyectada * 1e6) / 1e6;
    t.restriccion({ id: "proyectada_vs_edificable", regla: "La superficie proyectada no supera la edificable de la parcela", estado: pr > ed ? R.INDETERMINADO : R.CUMPLE,
      detalle: `Proyectada, sin balcones: ${nf(pr)} m². Edificable: ${nf(ed)} m²${pr > ed ? ". Revisá las superficies cargadas" : ""}`, art: "CUR 10.1.3.1; Res. 98/26 art. 1" });
  }

  // Comunes: si exceden, el efecto depende de la interpretacion vigente.
  const com = evaluar("max_comunes_30", x.comunes, (v, u) => v <= u);
  let resultadoAlternativo = null;
  if (!x.invalidas && com.estado !== R.CUMPLE && x.comunes > 0) {
    const IE = M.interp("efecto_exceso_comunes");
    t.interpretacion(IE);
    const baseTope = bases[usar.find((b) => bases[b] > 0)] ?? 0;
    t.supuesto(`Para la lectura alternativa el tope de comunes se mide sobre ${usar.find((b) => bases[b] > 0)}.`);
    const alt = t.op(ccaSurSinExcesoComunes({ ...x, baseTope, tope: A.max_comunes_30.umbral }), A.max_comunes_30._art);
    if (com.estado === R.NO_CUMPLE && IE.adoptada === "exceso_no_computa") {
      com.estado = R.APLICADA;
      com.detalle += ". El exceso no computa (interpretación adoptada)";
      resultadoAlternativo = alt;
    } else if (com.estado === R.NO_CUMPLE && IE.adoptada === "mostrar_ambas") {
      com.estado = R.INDETERMINADO;
      com.detalle += ". Efecto del exceso no definido: ver cca_si_exceso_comunes_no_computa";
    }
  }
  t.restriccion(com);

  // --- Fachada activa ---
  t.restriccion({ id: "fachada_activa_pb", regla: A.fachada_activa_pb.regla, estado: x.otros > 0 ? decl(d.fachada_activa_pb) : R.NO_APLICA,
    detalle: x.otros > 0 ? (d.fachada_activa_pb === undefined ? "Sin declarar" : "Declarado") : "Sin otros usos", art: A.fachada_activa_pb._art });

  t.restriccion({ id: "condicion_emision", regla: S.condicion_emision.regla, estado: R.INFORMATIVA, art: S.condicion_emision._art });
  const exc = M.regla(M.p.generales.reglas, "excedente_no_acumulable");
  t.restriccion({ id: "excedente_no_acumulable", regla: exc.regla, estado: R.INFORMATIVA, art: exc._art });
  return { resultadoAlternativo };
}
