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

// ---------------- 3. Proyectada y edificable (CUR 10.1.3.1; Res. 98/26 art. 1) ----------------
const REGLA = { obra_nueva: true, agota_capacidad: true, registro_o_permiso: true, inicio_obra_aprobado_previo: false, fachada_activa_pb: true, zona_excluida: false, convenio_urbanistico: false };
const sur = (edif, sup = {}) => calcularEmisorSur(M, { parcela: { smp: "016-003-020" }, superficie_edificable_m2: edif, superficies: { unidades_vivienda: 2600, comunes_vivienda: 100, ...sup }, declaraciones: REGLA });
for (const [edif, estado, x] of [[500, "indeterminado", "indeterminado"], [2700, "admisible_preliminar", "cumple"], [undefined, "admisible_preliminar", undefined]]) {
  test(`3. edificable ${edif ?? "sin cargar"}: ${estado}, 2.700 m²`, () => {
    const r = sur(edif), p = restr(r, "proyectada_vs_edificable");
    assert.equal(r.validacion.estado, estado);
    assert.equal(r.resultado_m2, 2700);
    assert.equal(p?.estado, x);
    if (edif === 500) assert.match(p.detalle, /2\.700 m².*500 m².*Revisá las superficies/);
  });
}
test("3. los balcones no cuentan y no hay tolerancia", () => {
  assert.equal(restr(sur(2700, { balcones: 400 }), "proyectada_vs_edificable").estado, "cumple");
  assert.equal(restr(sur(2699.99), "proyectada_vs_edificable").estado, "indeterminado");
  assert.equal(flujo.capituloDeRestriccion("sur", "proyectada_vs_edificable"), "superficies");
});

// ---------------- 4. Fecha de emisión previa (CUR 10.1.3.2, párrafo 4) ----------------
for (const [f, estado] of [["2010-05-10", "cumple"], ["2020-01-01", "no_cumple"], ["10/05/2010", "indeterminado"], ["2010-02-30", "indeterminado"], ["2010", "indeterminado"], [20100510, "indeterminado"], ["", "no_aplica"], [undefined, "no_aplica"]]) {
  test(`4. emisión previa ${JSON.stringify(f)}: ${estado}`, () => {
    const r = calcularEmisorCatalogado(M, cat({ nivel_proteccion: "Integral", emision_previa: { fecha_aviso_o_permiso: f } }), { fecha: "2026-12-24T12:00:00Z" });
    assert.equal(restr(r, "recupera_condicion").estado, estado);
    assert.ok(!JSON.stringify(r).includes("NaN"));
    if (estado === "indeterminado") assert.match(restr(r, "recupera_condicion").detalle, /cargá la fecha/);
  });
}

// ---------------- 5. Catalogado: pedir todo desde el principio (CUR 10.1.3.2.2) ----------------
test("5. 002-012-025 vacía: el resultado y el pedido listan todos los faltantes", () => {
  const r = calcularEmisorCatalogado(M, { parcela: { smp: "002-012-025" } });
  assert.equal(r.resultado_m2, null);
  assert.equal(r.validacion.estado, "indeterminado");
  const enPantalla = flujo.pestanasResultado(r).pestanas.find((p) => p.k === "indeterminado").puntos.map((x) => `${x.regla} ${x.detalle ?? ""}`).join("\n");
  for (const texto of [enPantalla, flujo.lineasPedido(r).join("\n")])
    for (const dato of [/SupC/, /nivel de protección/, /tipología/i, /\buso\b/, /ubicación/, /particularidad/, /tipo de intervención/, /totalidad/, /[Cc]onvenio/]) assert.match(texto, dato);
});
test("5. sin SupC un incumplimiento declarado se muestra", () => {
  const vacia = calcularEmisorCatalogado(M, { parcela: { smp: "002-012-025" }, convenio_urbanistico: true });
  assert.equal(vacia.validacion.estado, "no_admisible");
  const r = calcularEmisorCatalogado(M, cat({ supC_m2: undefined, nivel_proteccion: "Integral", intervencion_total: false }));
  assert.equal(r.validacion.estado, "no_admisible");
  assert.equal(r.resultado_m2, null);
  assert.equal(r.operaciones.length, 0);
  assert.equal(restr(r, "supC").estado, "indeterminado");
});

// ---------------- 6. APEV: quién ejecuta el espacio verde (CUR 10.13) ----------------
for (const [v, m2, nota] of [[undefined, 3000, 3600], [true, 3600, undefined], [false, 3000, undefined]]) {
  test(`6. APEV con 3.000 m², ejecuta ${v}: ${m2} m²`, () => {
    const r = calcularEmisorApev(M, { parcela: { smp: "AP", superficie_parcela_m2: 700 }, poligono: "Boedo", capacidad_constructiva_em_m2: 3000, solicitante_ejecuta_espacio_verde: v,
      es_estacionamiento_o_baldio: true, cesion_en_condiciones: true, convenio_urbanistico: false });
    assert.equal(r.resultado_m2, m2);
    assert.equal(r.validacion.estado, "admisible_preliminar");
    assert.equal(r.cca_si_ejecuta_espacio_verde_m2, nota);
    const x = restr(r, "ejecucion_espacio_verde");
    assert.equal(x?.estado, nota && "informativa");
    if (nota) assert.match(x.detalle, /3\.600 m²/);
  });
}

// ---------------- 7. Textos ----------------
test("7. singular y plural de las respuestas que faltan", () => {
  assert.equal(flujo.textoRespuestas(1), "Falta 1 respuesta");
  assert.equal(flujo.textoRespuestas(3), "Faltan 3 respuestas");
});
test("7. el coeficiente que falta no habla de params", () => {
  const x = restr(calcularEmisorCatalogado(M, { parcela: { smp: "002-012-025" }, supC_m2: 100 }), "coeficientes");
  assert.equal(x.regla, "Faltan datos para elegir el coeficiente");
});
for (const v of [-5, "abc"]) test(`7. superficie ${v} por enlace: nombra la superficie y no tapa el resto`, () => {
  const r = sur(2700, { unidades_vivienda: v, amenities_y_otros: 100 });
  const x = restr(r, "superficies_invalidas");
  assert.equal(x.estado, "indeterminado");
  assert.match(x.detalle, /^Unidades de vivienda: /);
  assert.doesNotMatch(JSON.stringify(r.restricciones), /unidades_vivienda|NaN/);
  assert.equal(r.resultado_m2, null);
  assert.equal(r.validacion.estado, "indeterminado");          // no se afirma un incumplimiento con datos invalidos
  assert.equal(restr(r, "obra_nueva").estado, "cumple");
  assert.equal(flujo.capituloDeRestriccion("sur", "superficies_invalidas"), "superficies");
});
test("7. las tildes se ponen al mostrar y los valores no cambian", () => {
  assert.match(CASO_B, /Perimetro/);
  assert.match(flujo.nombreVisible(CASO_B), /Perímetro Libre/);
  assert.equal(flujo.nombreVisible("Area de Proteccion Historica"), "Área de Protección Histórica");
  assert.equal(flujo.nombreVisible(M.p.emisor_catalogado.ind_prot._orden_intervencion[2]), "Conservación y Restauración; Readecuaciones tecnológicas; Rehabilitación");
  const r = evaluarReceptora(M, { parcela: { smp: "060-088-002c", frente_m: 28 }, contexto: CASO_B });
  assert.ok(r.envolvente.casos.length);
  for (const f of [calcularEmisorSur, calcularEmisorCatalogado, calcularEmisorApev, evaluarReceptora])
    assert.doesNotMatch(JSON.stringify(f(M, { parcela: { smp: "999-999-999" } }).restricciones), /no se declaro|no esta |ubicacion|proteccion"/);
});

// ---------------- textos del resultado (pruebas de interfaz, 24/12/2026) ----------------
test("textos: porcentajes que cambian segun la base son condiciones por definir, no sin declarar", () => {
  const pct = (superficies, ed) => flujo.pestanasResultado(calcularEmisorSur(M, { parcela: { smp: "016-003-020" }, superficies, superficie_edificable_m2: ed }))
    .pestanas.find((p) => p.k === "indeterminado").puntos.find((x) => x.campo === "campo-superficies");
  assert.match(pct({}).detalle, /^3 condiciones sin declarar$/);
  const con = pct({ unidades_vivienda: 600, comunes_vivienda: 350, amenities_y_otros: 100 }, 3000);
  assert.ok(con.ids.length > 1, con.detalle);
  assert.match(con.detalle, /por definir$/);
});
test("textos: lo que se pide se cuenta una vez y el encabezado coincide con la lista", () => {
  const r = calcularEmisorCatalogado(M, { parcela: { smp: "002-012-025" } });
  const puntos = flujo.pestanasResultado(r).pestanas.find((p) => p.k === "indeterminado").puntos;
  assert.equal(puntos.length, 5);
  assert.equal(flujo.lineasPedido(r).length, puntos.length);
  const rec = evaluarReceptora(M, { parcela: { smp: "060-088-002c", frente_m: 27.63 } });
  assert.deepEqual(flujo.porDefinir(rec).map((x) => x.id).includes("caso_admisible"), false);
  const sinFrente = evaluarReceptora(M, { parcela: { smp: "060-088-002c" } });
  assert.ok(flujo.porDefinir(sinFrente).some((x) => x.id === "caso_admisible"));
});
