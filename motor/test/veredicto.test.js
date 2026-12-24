// Linderos declarados (CUR 10.1.4.1) y exclusiones del Sur contra el parcelario (CUR 10.1.3.1, párrafo 3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarModelo } from "../node.js";
import { calcularEmisorSur, evaluarReceptora } from "../index.js";
import { conEnglobe, rotuloSinCaso, lineaSinCasos, preguntasMinimas, capituloDeRestriccion, capituloDeAncla, pestanasResultado } from "../../6_interfaz/calculadora/src/flujo.js";
import { armarEnlace, parsearEnlace } from "../../6_interfaz/calculadora/src/recientes.js";

const M = cargarModelo();
const EM = "Flanqueada por dos edificios Entre Medianeras consolidados";
const restr = (r, id) => r.restricciones.find((x) => x.id === id);
const NINGUNA = { aloja_emisor: false, emite_y_recibe: false, convenio_urbanistico: false };
const rec = (extra = {}, frente_m = 27.63) => evaluarReceptora(M, { parcela: { smp: "060-088-002c", frente_m }, exclusiones: NINGUNA, ...extra });

// ---------------- linderos ----------------
test("linderos sin declarar: indeterminado, los pide y no da plano límite", () => {
  const r = rec();
  assert.equal(r.validacion.estado, "indeterminado");
  assert.deepEqual([restr(r, "linderos").estado, restr(r, "linderos").detalle, restr(r, "linderos")._art], ["indeterminado", "Sin declarar", "CUR 10.1.4.1"]);
  assert.equal(restr(r, "caso_admisible").estado, "indeterminado");
  assert.equal(restr(r, "caso_admisible").detalle, "Faltan los linderos: no se sabe qué caso aplica");
  assert.equal(r.envolvente.casos.length, 0);
  assert.ok(r.faltantes.some((f) => f.dato === "Linderos de la parcela"));
  assert.ok(!JSON.stringify(r).includes("undefined"));
  assert.equal(rotuloSinCaso(r), "Faltan los linderos");
  assert.doesNotMatch(lineaSinCasos(r), /Ningún caso/);
});
test("linderos declarados, dos Entre Medianeras: admisible preliminar, A.1, 50 m y 10,8 m sobre la UE", () => {
  const r = rec({ contexto: EM });
  assert.equal(r.validacion.estado, "admisible_preliminar");
  assert.equal(restr(r, "linderos").estado, "informativa");
  const [c] = r.envolvente.casos;
  assert.deepEqual([c.caso, c.plano_limite_efectivo_m, Math.round(c.altura_sobre_ue_m * 10) / 10], ["A.1", 50, 10.8]);
});
test("linderos: el orden de los faltantes y el contexto no tipificado no cambian", () => {
  const sinNada = rec({}, null);
  assert.match(restr(sinNada, "caso_admisible").detalle, /^Falta el frente/);
  assert.equal(rotuloSinCaso(sinNada), "Falta el frente");
  assert.doesNotMatch(lineaSinCasos(sinNada), /Ningún caso/);
  const sinEje = evaluarReceptora(M, { parcela: { frente_m: 28 } });
  assert.match(restr(sinEje, "caso_admisible").detalle, /^Sin eje receptor/);
  assert.match(restr(rec({ contexto: "Entre dos baldíos" }), "caso_admisible").detalle, /^Contexto no tipificado/);
  const noEntra = rec({ contexto: EM }, 9);
  assert.equal(rotuloSinCaso(noEntra), "Sin caso");
  assert.match(lineaSinCasos(noEntra), /Ningún caso/);
});
test("linderos sin declarar: el aviso de frente medido no habla de casos", () => {
  const r = rec({}, 40);
  assert.doesNotMatch(restr(r, "frente_vs_geometria").detalle, /[Cc]aso/);
});
test("linderos: son una pregunta y Resolver lleva a su campo", () => {
  const p = preguntasMinimas(rec()).preguntas;
  assert.deepEqual(p.map((x) => [x.id, x.campo]), [["linderos", "campo-linderos"]]);
  assert.equal(capituloDeAncla("campo-linderos"), "frente");
  assert.equal(capituloDeRestriccion("rec", "linderos"), "frente");
  assert.match(readFileSync(new URL("../../6_interfaz/calculadora/src/formularios.jsx", import.meta.url), "utf8"), /ancla="campo-linderos"/);
});
test("englobe: sumar o quitar parcelas borra el frente y los linderos", () => {
  const e = { parcela: { smp: "025-002-010", frente_m: 16.78 }, contexto: EM, eje: "Av. Cabildo" };
  const con = conEnglobe(e, ["025-002-011C"]);
  assert.deepEqual(con.parcela.englobe, ["025-002-011C"]);
  assert.ok(!("contexto" in con) && con.parcela.frente_m === undefined);
  assert.equal(con.eje, "Av. Cabildo");
  const sin = conEnglobe({ ...con, contexto: EM }, []);
  assert.ok(!("contexto" in sin) && sin.parcela.englobe === undefined);
  assert.equal(e.contexto, EM);   // no muta
});
test("un enlace viejo con contexto se abre igual", () => {
  const L = parsearEnlace(armarEnlace({ smp: "060-088-002c", via: "rec", e: { parcela: { smp: "060-088-002c", frente_m: 27.63 }, contexto: EM, exclusiones: NINGUNA } }));
  assert.equal(L.datos.contexto, EM);
  const r = evaluarReceptora(M, { ...L.datos, parcela: { ...L.datos.parcela, smp: L.smp } });
  assert.equal(r.validacion.estado, "admisible_preliminar");
});
