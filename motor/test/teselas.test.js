// Parcelario en teselas para elegir la parcela en el mapa (capa 7).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { cargarModelo } from "../node.js";
import { decodificarTesela, teselasDeSmp, teselasVisibles, categoriaParcela, cajaFeature } from "../../7_visualizacion/teselas.js";

const dir = new URL("../../3_territorio/visor/teselas/", import.meta.url);
const indice = JSON.parse(readFileSync(new URL("indice.json", dir), "utf8"));
const M = cargarModelo();
const tesela = (k) => decodificarTesela(JSON.parse(readFileSync(new URL(`${k}.json`, dir), "utf8")), indice.escala);
const buscar = (smp) => teselasDeSmp(indice, smp).flatMap(tesela).find((f) => M.normalizarSMP(f.properties.smp) === smp);

test("cada SMP del indice CCA se encuentra en las teselas de su manzana", () => {
  const muestra = [...M.parcelas.keys()].filter((_, i) => i % 997 === 0);
  const faltan = muestra.filter((s) => !buscar(s));
  assert.deepEqual(faltan, []);
});

test("la geometria decodificada cae en la caja de su tesela y es un anillo cerrado", () => {
  const [k] = teselasDeSmp(indice, "025-002-010");
  assert.ok(existsSync(new URL(`${k}.json`, dir)));
  const f = buscar("025-002-010");
  const [w, s, e, n] = cajaFeature(f);
  const b = indice.teselas[k];
  assert.ok(w >= b[0] && e <= b[2] && s >= b[1] && n <= b[3]);
  const anillo = f.geometry.coordinates[0][0];
  assert.deepEqual(anillo[0], anillo.at(-1));
  assert.ok(teselasVisibles(indice, [w, s, e, n]).includes(k));
});

test("la categoria del mapa sale del indice, sin inventar regimen", () => {
  assert.equal(categoriaParcela(M.parcela("025-002-010")), "receptora");
  assert.equal(categoriaParcela(null), "fuera");
  assert.equal(categoriaParcela(null, true), "catalogado");
  const borde = [...M.parcelas.values()].find((P) => P.bordes.length);
  assert.equal(categoriaParcela(borde), "borde");
});

test("un punto dentro de la parcela la identifica; uno en la calle da la mas cercana con su distancia", async () => {
  const { parcelaEnPunto, teselasEnPunto } = await import("../../7_visualizacion/teselas.js");
  const f = buscar("025-002-010");
  const [w, s, e, n] = cajaFeature(f);
  const anillo = f.geometry.coordinates[0][0];
  const c = [anillo.slice(0, -1).reduce((a, p) => a + p[0], 0) / (anillo.length - 1), anillo.slice(0, -1).reduce((a, p) => a + p[1], 0) / (anillo.length - 1)];
  const fs = teselasEnPunto(indice, c).flatMap(tesela);
  const r = parcelaEnPunto(fs, c);
  assert.equal(r.feature.properties.smp, f.properties.smp);
  assert.equal(r.distancia_m, 0);
  assert.equal(parcelaEnPunto(fs, [w - 0.01, s - 0.01]), null);
  assert.ok(e > w && n > s);
});

test("la traza declara fuente y fecha del parcelario y que la identidad de la parcela es un supuesto", async () => {
  const { evaluarReceptora } = await import("../index.js");
  const r = evaluarReceptora(M, { parcela: { smp: "025-002-010" } });
  assert.match(r.version_parametros.parcelas.fecha, /13\/05\/2025/);
  assert.equal(r.version_parametros.parcelas.fecha_corte, null);
  assert.ok(r.supuestos.some((s) => /parcelario CUR .*13\/05\/2025.*certificado de información catastral/.test(s)));
  const fuera = evaluarReceptora(M, { parcela: { smp: "019-021-019" } });
  assert.ok(fuera.faltantes.some((f) => /posterior al parcelario/.test(JSON.stringify(f))));
});
