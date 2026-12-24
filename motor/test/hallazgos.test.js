// Los siete hallazgos de las pruebas de producto del 24/12/2026.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarModelo } from "../node.js";
import { calcularEmisorSur, calcularEmisorCatalogado, calcularEmisorApev, evaluarReceptora } from "../index.js";
import * as flujo from "../../6_interfaz/calculadora/src/flujo.js";
import { volumenReceptora } from "../../7_visualizacion/volumen.js";

const M = cargarModelo();
const restr = (r, id) => r.restricciones.find((x) => x.id === id);
const EM = "Flanqueada por dos edificios Entre Medianeras consolidados";
const CASO_B = Object.values(M.p.receptoras.casos).find((c) => /Semilibre/.test(c.contexto)).contexto;

// ---------------- 1. Cautelar ampliado (CUR 10.1.3.2, párrafo 7) ----------------
const cat = (o = {}) => ({ parcela: { smp: "C1", superficie_parcela_m2: 900 }, supC_m2: 1800, nivel_proteccion: "Cautelar", tipologia: "Petit Hotel", uso: "residencial",
  ubicacion: "conjunto", particularidad: "sin_particularidad", intervencion: 0, intervencion_total: true, convenio_urbanistico: false, ...o });
for (const [ampliado, demuele, estado] of [
  [undefined, undefined, "indeterminado"], [undefined, true, "indeterminado"], [undefined, false, "indeterminado"],
  [false, undefined, "cumple"], [false, true, "cumple"], [false, false, "cumple"],
  [true, undefined, "indeterminado"], [true, true, "cumple"], [true, false, "no_cumple"],
]) test(`1. Cautelar ampliado ${ampliado}, demuele ${demuele}: ${estado}`, () => {
  const r = calcularEmisorCatalogado(M, cat({ cautelar_ampliado: { ampliado, demuele_agregados: demuele } }));
  const x = restr(r, "cautelar_ampliado");
  assert.equal(x.estado, estado);
  if (ampliado && demuele === undefined) assert.equal(x.detalle, "Falta declarar si se demuelen los volúmenes agregados");
  assert.equal(r.validacion.estado, { cumple: "admisible_preliminar", no_cumple: "no_admisible" }[estado] ?? "indeterminado");
});

// ---------------- 2. Altura sobre la UE (CUR 10.1.4) ----------------
const NINGUNA = { tiene_catalogado: false, aloja_emisor: false, emite_y_recibe: false, convenio_urbanistico: false };
const rec60 = (ue) => evaluarReceptora(M, { parcela: { smp: "060-088-002c", frente_m: 27.63 }, contexto: EM, exclusiones: NINGUNA, plano_limite_ue_m: ue });
const lote = JSON.parse(JSON.stringify({ type: "Feature", properties: { smp: "x" }, geometry: { type: "Polygon", coordinates: [[[-58.4, -34.6], [-58.3997, -34.6], [-58.3997, -34.6003], [-58.4, -34.6003], [-58.4, -34.6]]] } }));
for (const [ue, estado, aviso] of [[undefined, "admisible_preliminar", false], [50, "no_admisible", true], [80, "no_admisible", true]]) {
  test(`2. 060-088-002c, UE ${ue ?? "del parcelario"}: ${estado}`, () => {
    const r = rec60(ue), c = r.envolvente.casos[0];
    assert.equal(r.validacion.estado, estado);
    assert.equal(restr(r, "altura_sobre_ue").estado, ue ? "no_cumple" : "cumple");
    assert.equal(flujo.textoAlturaUE(c), ue ? "No queda envolvente" : "10,8 m");
    const x = restr(r, "ue_vs_parcelario");
    assert.equal(!!x, aviso);
    if (aviso) { assert.equal(x.estado, "informativa"); assert.match(x.detalle, new RegExp(`${ue} m.*39,2 m`)); }
    assert.equal(volumenReceptora(lote, r) === null, !!ue);
    assert.ok(!r.restricciones.some((y) => /-\d/.test(y.detalle ?? "")));
  });
}
test("2. caso B: usa el plano límite topeado por la manzana", () => {
  const b = (o) => evaluarReceptora(M, { parcela: { smp: "REC-B", frente_m: 28 }, eje: "Av. Acoyte", frente_sobre_eje: true, contexto: CASO_B, plano_limite_ue_m: 31.2, exclusiones: NINGUNA, ...o });
  const r = b({ plano_limite_consolidado_mas_alto_m: 25 });
  assert.equal(r.validacion.estado, "no_admisible");
  assert.deepEqual(r.validacion.motivo, ["altura_sobre_ue"]);
  assert.equal(b({ plano_limite_consolidado_mas_alto_m: 45 }).validacion.estado, "admisible_preliminar");
});
test("2. sin plano límite de la UE es informativa, y sin caso habilitado no aparece", () => {
  const e = { parcela: { smp: "REC-1", frente_m: 28 }, eje: "Av. Acoyte", frente_sobre_eje: true, contexto: EM, exclusiones: NINGUNA };
  assert.equal(restr(evaluarReceptora(M, e), "altura_sobre_ue").estado, "informativa");
  assert.equal(restr(evaluarReceptora(M, { ...e, contexto: undefined }), "altura_sobre_ue"), undefined);
  assert.equal(flujo.capituloDeRestriccion("rec", "altura_sobre_ue"), "frente");
});
