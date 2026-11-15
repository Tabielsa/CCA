// Etapa 4: casos calculados a mano (motor/validacion/casos.json) e invariantes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarModelo } from "../node.js";
import * as motor from "../index.js";

const M = cargarModelo();
const casos = JSON.parse(readFileSync(new URL("../validacion/casos.json", import.meta.url), "utf8")).casos;
const FECHA = "2026-11-13T12:00:00Z";
const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} != ${b}`);

for (const c of casos) {
  test(`validacion ${c.id}: ${c.calculo_manual}`, () => {
    const r = motor[c.funcion](M, c.entrada, { fecha: c.fecha ? c.fecha + "T12:00:00Z" : FECHA });
    const x = c.esperado;
    if ("resultado_m2" in x) x.resultado_m2 === null ? assert.equal(r.resultado_m2, null) : cerca(r.resultado_m2, x.resultado_m2, "m2");
    if (x.validacion) assert.equal(r.validacion.estado, x.validacion);
    if ("cca_si_fuera_admisible_m2" in x) cerca(r.cca_si_fuera_admisible_m2, x.cca_si_fuera_admisible_m2, "referencia");
    if (x.vencimiento) assert.equal(r.vigencia.vencimiento, x.vencimiento);
    for (const [id, est] of Object.entries(x.restricciones ?? {})) assert.equal(r.restricciones.find((y) => y.id === id)?.estado, est, id);
    if (x.casos) {
      const hab = r.envolvente.casos.filter((y) => y.habilitado);
      assert.deepEqual(hab.map((y) => y.caso).sort(), Object.keys(x.casos).sort());
      for (const [k, v] of Object.entries(x.casos)) {
        const y = hab.find((z) => z.caso === k);
        for (const [campo, val] of Object.entries(v)) cerca(y[campo], val, `${k}.${campo}`);
      }
    }
  });
}

// ---------------- invariantes (valen para cualquier entrada) ----------------
const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test("invariante: CCAPEC nunca supera SupC fuera de Microcentro ni el 10 % de parcelas > 5.000 m2", () => {
  const r = rnd(7);
  const niv = ["Cautelar", "Estructural", "Integral"], ubi = ["singular", "conjunto", "Area de Proteccion Historica"], par = ["con_particularidad", "sin_particularidad"];
  for (let k = 0; k < 300; k++) {
    const supC = 100 + r() * 9000, parc = 100 + r() * 20000;
    const s = motor.calcularEmisorCatalogado(M, { parcela: { superficie_parcela_m2: parc }, supC_m2: supC, nivel_proteccion: niv[k % 3], uso: k % 2 ? "residencial" : "no_residencial",
      intervencion: k % 3, ubicacion: ubi[(k >> 1) % 3], particularidad: par[(k >> 2) % 2], en_microcentro: false }, { fecha: FECHA });
    // tolerancia = redondeo de salida a 6 decimales (motor/traza.js)
    assert.ok(s.resultado_m2 <= supC + 1e-6);
    if (parc > 5000) assert.ok(s.resultado_m2 <= parc * 0.1 + 1e-6);
  }
});

test("invariante: CCA Sur crece con la superficie y nunca computa balcones", () => {
  const r = rnd(11);
  for (let k = 0; k < 200; k++) {
    const sup = { unidades_vivienda: r() * 5000, comunes_vivienda: r() * 800, amenities_y_otros: r() * 1500 };
    const a = motor.calcularEmisorSur(M, { poligono: "Barracas", superficies: sup }, { fecha: FECHA });
    const b = motor.calcularEmisorSur(M, { poligono: "Barracas", superficies: { ...sup, balcones: 999 } }, { fecha: FECHA });
    const c = motor.calcularEmisorSur(M, { poligono: "Barracas", superficies: { ...sup, unidades_vivienda: sup.unidades_vivienda + 100 } }, { fecha: FECHA });
    const m2 = (s) => s.resultado_m2 ?? s.cca_si_fuera_admisible_m2;   // no admisible: la cifra queda como referencia
    cerca(m2(a), m2(b), "balcones");
    assert.ok(m2(c) > m2(a));
  }
});

test("invariante: receptora nunca devuelve m2 y un frente admite como maximo un caso por contexto", () => {
  const ctx = [...new Set(Object.values(M.p.receptoras.casos).map((c) => c.contexto))];
  for (let f = 5; f <= 60; f += 0.5) for (const c of ctx) {
    const s = motor.evaluarReceptora(M, { parcela: { frente_m: f }, eje: "Av. Acoyte", contexto: c, frente_sobre_eje: true }, { fecha: FECHA });
    assert.equal(s.resultado_m2, null);
    assert.ok(s.envolvente.casos.length <= 1, `frente ${f} ${c}`);
  }
});
