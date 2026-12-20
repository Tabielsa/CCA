// Escenarios de usuario (tanda del 15/11/2026): se fijan como tests para que no vuelvan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarModelo } from "../node.js";
import { calcularEmisorCatalogado, evaluarReceptora } from "../index.js";
import { normalizarSMP } from "../../3_territorio/indice.js";

const M = cargarModelo();
const restr = (r, id) => r.restricciones.find((x) => x.id === id);
const fachada = { parcela: { smp: "002-012-025", superficie_parcela_m2: 600 }, supC_m2: 1400, nivel_proteccion: "Estructural", tipologia: "Casa de altos",
  intervencion: 0, ubicacion: "Area de Proteccion Historica", particularidad: "con_particularidad", convenio_urbanistico: false };

test("refaccion de frente: si la obra no alcanza a todo el edificio, no es emisor (Dec. 129/25 art. 7)", () => {
  const r = calcularEmisorCatalogado(M, { ...fachada, uso: "residencial", intervencion_total: false });
  assert.equal(r.validacion.estado, "no_admisible");
  assert.equal(r.resultado_m2, null);
  assert.ok(r.validacion.motivo.includes("intervencion_total"));
});
test("refaccion de frente: aunque falte un coeficiente, el incumplimiento decisivo se muestra", () => {
  const r = calcularEmisorCatalogado(M, { ...fachada, intervencion_total: false });   // sin uso
  assert.equal(restr(r, "intervencion_total").estado, "no_cumple");
  assert.equal(r.validacion.estado, "no_admisible");
});
test("puesta en valor de todo el edificio: emite, con el uso como dato pendiente si no se declaro", () => {
  const r = calcularEmisorCatalogado(M, { ...fachada, uso: "residencial", intervencion_total: true });
  assert.equal(r.resultado_m2, 546);
});
test("superficie estimada con fotos: se acepta como estimacion propia y se avisa que no sirve para el tramite", () => {
  const r = calcularEmisorCatalogado(M, { ...fachada, uso: "residencial", intervencion_total: true, fuentes: { supC_m2: "estimacion_propia" } });
  assert.ok(r.supuestos.some((s) => /estimacion propia/.test(s) && /Constitucion del Estado Parcelario/.test(s)));
});
test("edificio no catalogado segun el parcelario: indeterminado con la razon, no un calculo", () => {
  const r = calcularEmisorCatalogado(M, { parcela: { smp: "045-086-009" }, supC_m2: 800, intervencion_total: true });
  assert.equal(restr(r, "catalogado_indicio").estado, "indeterminado");
  assert.match(restr(r, "catalogado_indicio").detalle, /no lo registra como catalogado/);
});
test("SMP: se acepta sin ceros, con minusculas o con otros separadores", () => {
  assert.equal(normalizarSMP("45-86-9"), "045-086-009");
  assert.equal(normalizarSMP("45 73a 6a"), "045-073A-006A");
  assert.equal(normalizarSMP("045/086/009"), "045-086-009");
  assert.equal(normalizarSMP("calle falsa 123"), null);
  assert.ok(M.parcela("45-86-9"));
});
test("receptora en Cabildo con un solo lote angosto: no hay caso; englobando hasta 30 m, A.1 con aviso del frente medido", () => {
  const EM = "Flanqueada por dos edificios Entre Medianeras consolidados";
  const r1 = evaluarReceptora(M, { parcela: { smp: "025-002-010", frente_m: 16.78 }, contexto: EM });
  assert.equal(restr(r1, "caso_admisible").estado, "no_cumple");
  const r2 = evaluarReceptora(M, { parcela: { smp: "025-002-010", frente_m: 30 }, contexto: EM });
  assert.equal(restr(r2, "frente_vs_geometria").estado, "indeterminado");
});

// ---------------- L1 "¿Hacia donde?" ----------------
import { destinosPorEje } from "../index.js";
test("destinos: lista por eje las candidatas del indice, todas indeterminadas", () => {
  const d = destinosPorEje(M, { cca_m2: 1456 });
  assert.equal(d.length, 8);
  assert.ok(d.every((x) => x.respuesta === "indeterminado" && /Factibilidad/.test(x.motivo) && x._art));
  assert.ok(d.flatMap((x) => x.candidatas).every((c) => c.respuesta === "indeterminado"));
  const ac = d.find((x) => x.eje === "Av. Acoyte");
  assert.ok(ac.candidatas.some((c) => c.smp === "045-073A-006a" && c.casos_posibles.includes("A.2")));
});
test("destinos: en ejes que solo admiten A.1, el frente tiene que estar entre 25 y 34 m", () => {
  const cab = destinosPorEje(M, {}).find((x) => x.eje === "Av. Cabildo");
  assert.deepEqual(cab.casos, ["A.1"]);
  assert.ok(cab.candidatas.every((c) => c.frente_geom_m >= 25 && c.frente_geom_m < 34));
  assert.equal(cab.cuenta.total, cab.candidatas.length + cab.cuenta.sin_medir + cab.cuenta.frente_fuera_de_rango + cab.cuenta.sin_envolvente);
});
test("destinos: la envolvente queda por encima del plano limite de la UE", () => {
  const d = destinosPorEje(M, {});
  assert.ok(d.flatMap((x) => x.candidatas).every((c) => c.plano_l_ue === null || c.plano_l_ue < c.plano_limite_m));
});
test("destinos L7: Entorno Azopardo filtra las de un solo frente; esquinas y pasantes quedan sin medir", () => {
  const az = destinosPorEje(M, {}).find((x) => x.eje === "Entorno Azopardo");
  assert.equal(az.cuenta.total, 93);
  assert.equal(az.cuenta.sin_medir, 54);              // 47 en esquina o varias calles + 7 pasantes
  assert.equal(az.candidatas.length, 10);
  assert.ok(az.candidatas.every((c) => M.parcela(c.smp).forma_frente === "un_frente" && c.frente_geom_m >= 20));
});

test("L7: esquina o pasante del poligono: sin frente sugerido y con la nota del Codigo en la traza", () => {
  const P = [...M.parcelas.values()].find((p) => p.poligono_receptor && p.forma_frente === "varias");
  assert.equal(P.frente_geom_m, null);
  const r = evaluarReceptora(M, { cca_m2: 1000, parcela: { smp: P.smp, frente_m: 30 } });
  const f = r.faltantes.find((x) => x.dato === "Frente medido sobre el parcelario");
  assert.match(f.efecto, /Organismo Competente/);
});

// ---------------- L2 Englobamiento ----------------
import { readFileSync as leerJSON } from "node:fs";
import { verificarContiguidad, linderasSobreEje } from "../../3_territorio/englobamiento.js";
import { volumenReceptora } from "../../7_visualizacion/volumen.js";
const receptorasFC = JSON.parse(leerJSON(new URL("../../3_territorio/visor/receptoras.geojson", import.meta.url), "utf8")).features;
const EMc = "Flanqueada por dos edificios Entre Medianeras consolidados";

test("englobamiento: contiguidad con la geometria del parcelario", () => {
  assert.deepEqual(linderasSobreEje(receptorasFC, ["025-002-010"], "Av. Cabildo").map((f) => f.properties.smp).sort(), ["025-002-009", "025-002-011c"]);
  assert.equal(verificarContiguidad(receptorasFC, ["025-002-010", "025-002-011c"]).contiguas, true);
  assert.equal(verificarContiguidad(receptorasFC, ["025-002-010", "045-086-009"]).contiguas, false);
});
test("englobamiento: dos lotes de Cabildo suman 30,47 m y entran en A.1; tres suman 41,15 m y no (A.2 N/A en Cabildo)", () => {
  const dos = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-011c"], englobe_contiguo: true, frente_m: 30.47 }, contexto: EMc });
  assert.equal(dos.intermedios["englobamiento.frente_medido_m"], 30.47);
  assert.deepEqual(dos.envolvente.casos.filter((c) => c.habilitado).map((c) => c.caso), ["A.1"]);
  assert.equal(restr(dos, "englobamiento_contiguo").estado, "cumple");
  assert.equal(restr(dos, "frente_vs_geometria"), undefined);   // frente declarado = suma medida
  const tres = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-009", "025-002-011c"], englobe_contiguo: true, frente_m: 41.15 }, contexto: EMc });
  assert.equal(restr(tres, "caso_admisible").estado, "no_cumple");
});
test("englobamiento: si no lindan, no se afirma nada (no cumple la contiguidad)", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["045-086-009"], englobe_contiguo: false, frente_m: 26 }, contexto: EMc });
  assert.equal(restr(r, "englobamiento_contiguo").estado, "no_cumple");
  assert.equal(r.validacion.estado, "no_admisible");
});
test("englobamiento: volumen del conjunto con separaciones solo en los extremos", () => {
  const ejes = JSON.parse(leerJSON(new URL("../../3_territorio/visor/plano_10_1.geojson", import.meta.url), "utf8")).features
    .filter((f) => f.properties.capa === "eje_receptor" && f.properties.id === "Av. Cabildo").map((f) => f.geometry);
  const fs = ["025-002-010", "025-002-011c"].map((s) => receptorasFC.find((f) => f.properties.smp === s));
  const r = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-011c"], englobe_contiguo: true, frente_m: 30.47 }, contexto: EMc, unidad_edificabilidad: "C.A." });
  const v = volumenReceptora(fs, r, { casos: M.p.receptoras.casos, separaciones: M.p.receptoras.separacion_ejes_medianeros, ejes });
  assert.equal(v.lotes, 2);
  assert.ok(v.retiros.aplicados.some((x) => /Englobamiento de 2 parcelas/.test(x.t)));
  assert.ok(v.geojson.features.filter((f) => f.properties.tipo === "cca").length >= 1);
});

// L9 (15/11/2026): todas las catalogadas del parcelario estan en el indice
test("L9: una catalogada fuera del Plano 10.1 (Palermo) se reconoce como catalogada", () => {
  const P = M.parcela("019-037-021");
  assert.ok(P && P.catalogado > 0);
  assert.equal(P.poligono_emisor, null);
  const r = calcularEmisorCatalogado(M, { parcela: { smp: "019-037-021" } });
  assert.equal(restr(r, "catalogado_indicio"), undefined);
  assert.ok(!r.faltantes.some((f) => /sin atributos CCA/.test(JSON.stringify(f))));
});

test("L9: un SMP que no figura en el indice da el indicio de no catalogado, no un faltante generico", () => {
  const r = calcularEmisorCatalogado(M, { parcela: { smp: "019-021-019" } });
  assert.equal(restr(r, "catalogado_indicio")?.estado, "indeterminado");
  assert.match(restr(r, "catalogado_indicio").detalle, /no figura entre las parcelas catalogadas/);
});

// ---------------- recorridos de punta a punta (etapa 5.1, paso 4) ----------------
// Cada recorrido entra por su puerta del inicio, calcula y comprueba que la salida trae el aviso.
import { calcularEmisorSur } from "../index.js";
import { destinoDePuerta, preguntasMinimas, textoResultado } from "../../6_interfaz/calculadora/src/flujo.js";
const conAviso = (r) => {
  assert.ok(r.validacion.aviso?.corto && r.validacion.aviso?.largo, `${r.regimen} sin aviso`);
  assert.ok(r.validacion.aviso.largo.includes(M.version.parcelas.fecha));
};

test("recorrido emisor Sur: puerta, calculo de 016-003-020 (Barracas) y preguntas minimas", () => {
  assert.deepEqual(destinoDePuerta("genero", "sur"), { vista: "calculadora", lado: "emisor", regimen: "sur" });
  const r = calcularEmisorSur(M, { parcela: { smp: "016-003-020" } });
  assert.equal(M.parcela("016-003-020").poligono_emisor, "Barracas");
  assert.equal(r.validacion.estado, "indeterminado");
  assert.equal(preguntasMinimas(r).preguntas.length, 3);
  conAviso(r);
  assert.ok(textoResultado(r, "Indeterminado").endsWith(r.validacion.aviso.corto));
});

test("recorrido emisor catalogado: 002-012-025, puesta en valor de todo el edificio, 546 m²", () => {
  assert.deepEqual(destinoDePuerta("genero", "cat"), { vista: "calculadora", lado: "emisor", regimen: "cat" });
  const r = calcularEmisorCatalogado(M, { ...fachada, uso: "residencial", intervencion_total: true });
  assert.equal(r.resultado_m2, 546);
  assert.equal(preguntasMinimas(r).minimas.length, 0);
  conAviso(r);
});

test("recorrido comprador: 025-002-010 solo no tiene caso; con 011c entra en A.1; con 009 y 011c queda afuera", () => {
  assert.deepEqual(destinoDePuerta("recibir"), { vista: "calculadora", lado: "receptor", regimen: "rec" });
  const casos = (r) => r.envolvente.casos.filter((c) => c.habilitado).map((c) => c.caso);
  const solo = evaluarReceptora(M, { parcela: { smp: "025-002-010", frente_m: 16.78 }, contexto: EMc });
  assert.deepEqual(casos(solo), []);
  assert.equal(restr(solo, "caso_admisible").estado, "no_cumple");
  conAviso(solo);
  const con011c = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-011c"], englobe_contiguo: true, frente_m: 30.47 }, contexto: EMc });
  assert.deepEqual(casos(con011c), ["A.1"]);
  conAviso(con011c);
  // 010 + 009 suman 27,46 m: tambien dentro del rango de A.1 (25 a 34 m)
  const con009 = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-009"], englobe_contiguo: true, frente_m: 27.46 }, contexto: EMc });
  assert.deepEqual(casos(con009), ["A.1"]);
  // 010 + 009 + 011c suman 41,15 m: fuera del rango de A.1, y A.2 no aplica en Cabildo
  const tres = evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-009", "025-002-011c"], englobe_contiguo: true, frente_m: 41.15 }, contexto: EMc });
  assert.deepEqual(casos(tres), []);
  conAviso(tres);
});

test("recorrido consulta: la puerta abre el mapa", () => {
  assert.deepEqual(destinoDePuerta("consulta"), { vista: "mapa", lado: null, regimen: null, foco: null });
});
