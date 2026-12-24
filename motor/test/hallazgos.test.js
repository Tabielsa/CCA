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
