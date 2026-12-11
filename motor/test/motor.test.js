import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarModelo } from "../node.js";
import {
  prepararModelo, ErrorParams, calcularEmisorSur, calcularEmisorCatalogado, calcularEmisorApev,
  evaluarReceptora, evaluarCertificado, conciliar, valuar, sumarMeses,
} from "../index.js";

const M = cargarModelo();
const FECHA = "2026-11-13T12:00:00Z";
const CAMPOS = ["parcela", "regimen", "entradas", "parametros", "operaciones", "intermedios", "restricciones", "resultado_m2", "normas", "fecha_calculo", "version_parametros", "interpretaciones", "supuestos", "faltantes", "validacion"];
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const restr = (r, id) => r.restricciones.find((x) => x.id === id);
const conInterp = (cambios) => {
  const p = structuredClone(M.p);
  for (const [k, v] of Object.entries(cambios)) p.interpretaciones[k].adoptada = v;
  return prepararModelo(p, M.t, {});
};

// ---------------- capa 2: parametros ----------------
test("params: versionado por archivo con sha256", () => {
  assert.match(M.version.params.sha256, /^[0-9a-f]{64}$/);
  assert.match(M.version.territorio.sha256, /^[0-9a-f]{64}$/);
  assert.equal(M.version.params.cotejado, "2026-11-13");
});
test("params: rechaza cuadro IndProt sin fe de erratas", () => {
  const p = structuredClone(M.p);
  p.emisor_catalogado.ind_prot._vigencia = "cuadro original";
  assert.throws(() => prepararModelo(p, M.t), ErrorParams);
});
test("params: detecta ejes sin tramo en territorio", () => {
  const t = structuredClone(M.t);
  delete t.ejes_receptores["Av. Acoyte"];
  assert.throws(() => prepararModelo(M.p, t), ErrorParams);
});
test("params: rechaza interpretacion adoptada fuera de sus opciones", () => {
  const p = structuredClone(M.p);
  p.interpretaciones.transitorio_y_prorroga.adoptada = "inventada";
  assert.throws(() => prepararModelo(p, M.t), ErrorParams);
});
test("params: IndProt coincide con la fe de erratas BO 7049", () => {
  const ip = M.p.emisor_catalogado.ind_prot;
  assert.deepEqual([ip.Cautelar, ip.Estructural, ip.Integral], [
    { residencial: [0.2, 0.5, 0.7], no_residencial: [0.1, 0.4, 0.6] },
    { residencial: [0.3, 0.6, 0.8], no_residencial: [0.2, 0.5, 0.7] },
    { residencial: [0.5, 0.7, 0.9], no_residencial: [0.4, 0.6, 0.8] },
  ]);
});

// ---------------- emisor sur ----------------
const sur = (o = {}) => ({
  parcela: { smp: "SUR-001" }, poligono: "Constitucion",
  superficies: { unidades_vivienda: 2900, balcones: 400, comunes_vivienda: 400, amenities_y_otros: 300 },
  declaraciones: { obra_nueva: true, agota_capacidad: true, registro_o_permiso: true, inicio_obra_aprobado_previo: false, fachada_activa_pb: true, zona_excluida: false, convenio_urbanistico: false },
  ...o,
});
test("sur: Constitucion 1,1; balcones fuera; admisible", () => {
  const r = calcularEmisorSur(M, sur(), { fecha: FECHA });
  close(r.intermedios.superficie_proyectada, 3600);
  close(r.resultado_m2, 3762);
  assert.equal(r.validacion.estado, "admisible_preliminar");
  assert.ok(r.interpretaciones.some((i) => i.id === "base_porcentajes_sur"));
});
test("sur: manzana de parcela unica es localizacion valida con factor 1,0", () => {
  const r = calcularEmisorSur(M, sur({ localizacion: "manzana_parcela_unica", poligono: undefined }), { fecha: FECHA });
  assert.equal(restr(r, "localizacion").estado, "cumple");
  close(r.resultado_m2, 3420);
});
test("sur: inicio de obra aprobado antes de la consulta es no admisible (Dec. 129/25 art. 6)", () => {
  const e = sur(); e.declaraciones.inicio_obra_aprobado_previo = true;
  const r = calcularEmisorSur(M, e, { fecha: FECHA });
  assert.equal(r.validacion.estado, "no_admisible");
  assert.ok(r.validacion.motivo.includes("sin_inicio_obra_previo"));
});
test("sur: convenio urbanistico excluye", () => {
  const e = sur(); e.declaraciones.convenio_urbanistico = true;
  assert.equal(calcularEmisorSur(M, e, { fecha: FECHA }).validacion.estado, "no_admisible");
});
test("sur: exceso de comunes -> indeterminado con mostrar_ambas, recorte con exceso_no_computa", () => {
  const e = sur({ poligono: "Barracas", superficies: { unidades_vivienda: 600, comunes_vivienda: 400 } });
  const r = calcularEmisorSur(M, e, { fecha: FECHA });
  assert.equal(restr(r, "max_comunes_30").estado, "indeterminado");
  close(r.resultado_m2, 1000);
  const M2 = conInterp({ efecto_exceso_comunes: "exceso_no_computa" });
  const r2 = calcularEmisorSur(M2, e, { fecha: FECHA });
  assert.equal(restr(r2, "max_comunes_30").estado, "aplicada");
  close(r2.resultado_m2, 1000 - (400 - 0.3 * 1000));
});

// ---------------- emisor catalogado ----------------
const cat = (o = {}) => ({
  parcela: { smp: "CAT-001", superficie_parcela_m2: 900 }, supC_m2: 1800, nivel_proteccion: "Integral", uso: "residencial",
  tipologia: "Petit Hotel", intervencion: 2, ubicacion: "Area de Proteccion Historica", particularidad: "con_particularidad",
  intervencion_total: true, convenio_urbanistico: false, ...o,
});
test("catalogado: tope SupC", () => {
  const r = calcularEmisorCatalogado(M, cat(), { fecha: FECHA });
  close(r.intermedios.ccapec_bruta, 2106);
  close(r.resultado_m2, 1800);
  assert.equal(r.validacion.estado, "admisible_preliminar");
});
test("catalogado: Microcentro supera SupC", () => {
  close(calcularEmisorCatalogado(M, cat({ en_microcentro: true }), { fecha: FECHA }).resultado_m2, 2106);
});
test("catalogado: parcela > 5.000 m2 topea al 10 %", () => {
  const r = calcularEmisorCatalogado(M, cat({ parcela: { smp: "C2", superficie_parcela_m2: 20000 }, supC_m2: 5000, ubicacion: "conjunto" }), { fecha: FECHA });
  close(r.resultado_m2, 2000);
});
test("catalogado: tipologia contradice el uso declarado (Dec. 129/25 art. 8)", () => {
  const r = calcularEmisorCatalogado(M, cat({ tipologia: "Escuela" }), { fecha: FECHA });
  assert.equal(restr(r, "uso_por_tipologia").estado, "no_cumple");
});
test("catalogado: Cautelar ampliado sin demoler es no admisible", () => {
  const r = calcularEmisorCatalogado(M, cat({ nivel_proteccion: "Cautelar", cautelar_ampliado: { ampliado: true, demuele_agregados: false } }), { fecha: FECHA });
  assert.equal(r.validacion.estado, "no_admisible");
});
test("catalogado: recupera condicion a los 10 anios del AVO/permiso", () => {
  const r = calcularEmisorCatalogado(M, cat({ emision_previa: { fecha_aviso_o_permiso: "2020-01-01" } }), { fecha: FECHA });
  assert.equal(restr(r, "recupera_condicion").estado, "no_cumple");
});

// ---------------- emisor APEV ----------------
test("apev: capacidad EM x 1,2 si ejecuta el espacio verde", () => {
  const r = calcularEmisorApev(M, { parcela: { smp: "AP-1", superficie_parcela_m2: 800 }, poligono: "Balvanera", capacidad_constructiva_em_m2: 4000,
    solicitante_ejecuta_espacio_verde: true, es_estacionamiento_o_baldio: true, cesion_en_condiciones: true, convenio_urbanistico: false }, { fecha: FECHA });
  close(r.resultado_m2, 4800);
  assert.equal(r.validacion.estado, "admisible_preliminar");
});
test("apev: parcela menor a 600 m2 no emite", () => {
  const r = calcularEmisorApev(M, { parcela: { smp: "AP-2", superficie_parcela_m2: 500 }, poligono: "Boedo", capacidad_constructiva_em_m2: 2000 }, { fecha: FECHA });
  assert.equal(restr(r, "sup_min_parcela").estado, "no_cumple");
});

// ---------------- receptora ----------------
const rec = (o = {}) => ({
  parcela: { smp: "REC-001", frente_m: 28 }, eje: "Av. Acoyte", contexto: "Flanqueada por dos edificios Entre Medianeras consolidados",
  frente_sobre_eje: true, plano_limite_ue_m: 22.8,
  exclusiones: { tiene_catalogado: false, aloja_emisor: false, emite_y_recibe: false, convenio_urbanistico: false }, ...o,
});
test("receptora: envolvente, nunca m2, con tramo del eje", () => {
  const r = evaluarReceptora(M, rec(), { fecha: FECHA });
  assert.equal(r.resultado_m2, null);
  assert.match(r.envolvente.tramo, /Diaz Velez/);
  close(r.envolvente.casos[0].altura_sobre_ue_m, 37.2);
  assert.equal(r.validacion.estado, "admisible_preliminar");
});
test("receptora: 34 m cae en A.2 (A.1 es < 34)", () => {
  const r = evaluarReceptora(M, rec({ parcela: { smp: "R3", frente_m: 34 } }), { fecha: FECHA });
  assert.deepEqual(r.envolvente.casos.map((c) => c.caso), ["A.2"]);
  assert.equal(r.envolvente.casos[0].plano_limite_m, 68);
});
test("receptora: caso B topeado por el consolidado mas alto de la manzana", () => {
  const r = evaluarReceptora(M, rec({ contexto: "Entre Medianeras de un lado, Perimetro Libre o Semilibre consolidado del otro", plano_limite_consolidado_mas_alto_m: 45 }), { fecha: FECHA });
  assert.equal(r.envolvente.casos[0].plano_limite_efectivo_m, 45);
  assert.equal(restr(r, "tope_manzana_B").estado, "aplicada");
});
test("receptora: caso N/A en el eje es no admisible", () => {
  assert.equal(evaluarReceptora(M, rec({ eje: "Av. Cabildo", parcela: { smp: "R2", frente_m: 40 } }), { fecha: FECHA }).validacion.estado, "no_admisible");
});

// ---------------- registro: certificado por hechos ----------------
const cert = (o = {}) => ({ id: "C-1", via: "ADPS", m2: 3762, emisor: { smp: "SUR-001" }, fecha_notificacion: "2026-01-15", titular_inicial: "Emisora SA",
  inicio_obra: [{ obra: "emisora", hito: "declaracion_inicio_obra", fecha: "2024-06-01" }], ...o });

test("certificado: 12 meses si la obra emisora inicio fuera de 2025-2026", () => {
  const r = evaluarCertificado(M, cert(), { fecha: FECHA });
  assert.equal(r.vigencia.vencimiento, "2027-01-15");
  assert.equal(r.vigencia.regimen_transitorio.aplica, false);
  assert.equal(r.estado_administrativo, "vigente");
  assert.equal(r.transferibilidad.estado, "libre");
});
test("certificado: 24 meses si la obra emisora inicio en 2025, con interpretacion y articulo a la vista", () => {
  const r = evaluarCertificado(M, cert({ inicio_obra: [{ obra: "emisora", hito: "declaracion_inicio_obra", fecha: "2025-03-01" }] }), { fecha: FECHA });
  assert.equal(r.vigencia.vencimiento, "2028-01-15");
  const ids = r.interpretaciones.map((i) => i.id);
  assert.ok(ids.includes("transitorio_obra_de_referencia") && ids.includes("transitorio_hito_inicio"));
  assert.ok(r.vigencia.reglas_aplicadas.every((x) => x._art));
});
test("certificado: cambiar la interpretacion en params cambia la vigencia sin tocar el registro", () => {
  const hechos = cert({ inicio_obra: [{ obra: "receptora", hito: "declaracion_inicio_obra", fecha: "2025-05-01" }] });
  assert.equal(evaluarCertificado(M, hechos, { fecha: FECHA }).vigencia.vencimiento, "2027-01-15");
  const M2 = conInterp({ transitorio_obra_de_referencia: "receptora" });
  assert.equal(evaluarCertificado(M2, hechos, { fecha: FECHA }).vigencia.vencimiento, "2028-01-15");
});
test("certificado: sin hecho de inicio de obra, transitorio indeterminado y vencimiento alternativo", () => {
  const r = evaluarCertificado(M, cert({ inicio_obra: [] }), { fecha: FECHA });
  assert.equal(r.vigencia.regimen_transitorio.aplica, null);
  assert.equal(r.intermedios.vencimiento_si_rige_transitorio, "2028-01-15");
  assert.equal(r.validacion.estado, "indeterminado");
});
test("certificado: prorroga en termino suma 6; con transitorio no se suma (interpretacion)", () => {
  assert.equal(evaluarCertificado(M, cert({ prorroga: { fecha_solicitud: "2026-12-01" } }), { fecha: FECHA }).vigencia.vencimiento, "2027-07-15");
  const r = evaluarCertificado(M, cert({ inicio_obra: [{ obra: "emisora", hito: "declaracion_inicio_obra", fecha: "2025-03-01" }], prorroga: { fecha_solicitud: "2027-06-01" } }), { fecha: FECHA });
  assert.equal(r.vigencia.vencimiento, "2028-01-15");
});
test("certificado: vencido sin receptora -> corresponde C.C.C.A.D., no se pierde", () => {
  const r = evaluarCertificado(M, cert(), { fecha: "2027-02-01T00:00:00Z" });
  assert.equal(r.estado_administrativo, "vencido_sin_receptora");
  assert.match(r.proximo_paso, /C\.C\.C\.A\.D\./);
});
test("certificado: receptora informada fija la receptora y restringe la transferencia", () => {
  const r = evaluarCertificado(M, cert({ receptora_informada: { smp: "REC-001", fecha: "2026-10-01" } }), { fecha: FECHA });
  assert.equal(r.transferibilidad.estado, "restringida_a_receptora");
});
test("certificado: registro de etapa proyecto en vigencia -> aplicado", () => {
  const r = evaluarCertificado(M, cert({ receptora_informada: { smp: "REC-001", fecha: "2026-10-01" }, registro_etapa_proyecto_receptora: { fecha_inicio: "2026-11-01" } }), { fecha: FECHA });
  assert.equal(r.estado_administrativo, "aplicado");
});
test("certificado: desistimiento de la receptora -> sin validez", () => {
  const r = evaluarCertificado(M, cert({ eventos: [{ tipo: "desistimiento_receptora", fecha: "2026-09-01" }] }), { fecha: FECHA });
  assert.equal(r.estado_administrativo, "sin_validez");
});
test("certificado: transferencia no informada bloquea; vigencia no se reinicia", () => {
  const r = evaluarCertificado(M, cert({ transferencias: [{ fecha: "2026-06-01", de: "Emisora SA", a: "Comprador SRL", informada: false }] }), { fecha: FECHA });
  assert.equal(r.vigencia.vencimiento, "2027-01-15");
  assert.equal(r.titular_actual, "Comprador SRL");
  assert.equal(r.transferibilidad.estado, "no");
});
test("certificado APEV: 60 meses (art. 10)", () => {
  const r = evaluarCertificado(M, { id: "A-1", via: "APEV", m2: 4800, emisor: { smp: "AP-1" }, fecha_notificacion: "2026-01-15" }, { fecha: FECHA });
  assert.equal(r.vigencia.vencimiento, "2031-01-15");
});
test("sumarMeses ajusta a fin de mes", () => assert.equal(sumarMeses("2025-01-31", 1), "2025-02-28"));

// ---------------- conciliacion y valuacion ----------------
test("conciliacion: por compatibilidad; receptora informada fija el par", () => {
  const c = evaluarCertificado(M, cert(), { fecha: FECHA });
  const r1 = { ...evaluarReceptora(M, rec(), { fecha: FECHA }), factibilidad: { estado: "aprobada" } };
  const r2 = evaluarReceptora(M, rec({ parcela: { smp: "REC-009", frente_m: 28 } }), { fecha: FECHA });
  const r3 = evaluarReceptora(M, rec({ parcela: { smp: "SUR-001", frente_m: 28 } }), { fecha: FECHA });
  const k = conciliar(M, c, [r1, r2, r3], { fecha: FECHA });
  assert.deepEqual(k.pares.map((p) => p.estado), ["compatible_preliminar", "potencial", "incompatible"]);
  assert.ok(k.pares.every((p) => p.capacidad_m2 === null));
  const cFija = evaluarCertificado(M, cert({ receptora_informada: { smp: "REC-001", fecha: "2026-10-01" } }), { fecha: FECHA });
  const k2 = conciliar(M, cFija, [r1, { ...r2, factibilidad: { estado: "aprobada" } }], { fecha: FECHA });
  assert.deepEqual(k2.pares.map((p) => p.estado), ["compatible_preliminar", "incompatible"]);
});
test("valuacion: sin supuesto de precio no hay valor", () => {
  const c = evaluarCertificado(M, cert(), { fecha: FECHA });
  assert.equal(valuar(M, c).estimacion, null);
  const v = valuar(M, c, { precio_m2: 100 });
  assert.equal(v.estimacion.valor, 376200);
  assert.equal(v.precio_referencia_publica, null);
  assert.equal(v.estimacion.naturaleza, "estimacion_con_supuesto_del_usuario");
  assert.match(v.advertencia, /valor de mercado confirmado/);
});

// ---------------- contrato ----------------
test("toda salida trae el contrato completo y todo parametro tiene articulo", () => {
  const salidas = [
    calcularEmisorSur(M, sur(), { fecha: FECHA }), calcularEmisorCatalogado(M, cat(), { fecha: FECHA }),
    evaluarReceptora(M, rec(), { fecha: FECHA }), evaluarCertificado(M, cert(), { fecha: FECHA }),
  ];
  for (const s of salidas) {
    for (const k of CAMPOS) assert.ok(k in s, `${s.regimen} sin ${k}`);
    assert.ok(s.parametros.every((p) => p._art), `${s.regimen}: parametro sin articulo`);
    assert.ok(s.operaciones.every((o) => o._art), `${s.regimen}: operacion sin articulo`);
    assert.ok(s.restricciones.every((o) => o._art), `${s.regimen}: restriccion sin articulo`);
    assert.match(s.validacion.alcance, /No reemplaza/i);
  }
});

// ---------------- aviso de alcance (etapa 5.1, paso 1) ----------------
test("aviso: los cuatro regimenes devuelven corto y largo, con version y fecha del parcelario", () => {
  const salidas = [
    calcularEmisorSur(M, sur(), { fecha: FECHA }), calcularEmisorCatalogado(M, cat(), { fecha: FECHA }),
    evaluarReceptora(M, rec(), { fecha: FECHA }), evaluarCertificado(M, cert(), { fecha: FECHA }),
  ];
  for (const s of salidas) {
    const a = s.validacion.aviso;
    assert.ok(a?.corto && a?.largo, `${s.regimen} sin aviso`);
    assert.equal(s.validacion.alcance, a.corto, `${s.regimen}: alcance distinto del corto`);
    assert.ok(a.largo.includes(`parámetros versión ${M.version.params.version}`), `${s.regimen}: largo sin version`);
    assert.ok(a.largo.includes(M.version.parcelas.fecha), `${s.regimen}: largo sin fecha del parcelario`);
  }
});
test("aviso: las fechas escritas en el texto largo siguen coincidiendo con _meta.normas", () => {
  const n = M.p._meta.normas;
  // Si alguien actualiza params.json, este test falla y obliga a revisar avisoLargo en motor/traza.js.
  assert.match(n.CUR, /31\/12\/2024/);
  // Modificatorias posteriores: ninguna toca el 10.1, y las que cambian el Catalogo son las que nombra el aviso largo.
  assert.match(n.MODIFICATORIAS_POSTERIORES, /ninguna modifica el Titulo 10\.1/);
  const leyes = (t) => (t.match(/6\.\d{3}/g) ?? []).sort();
  const enParams = leyes(n.MODIFICATORIAS_POSTERIORES.match(/Las ([^.]*(?:\.\d{3}[^.]*)*) modifican el Anexo I Catalogo/)?.[1] ?? "");
  const largo = calcularEmisorSur(M, sur(), { fecha: FECHA }).validacion.aviso.largo;
  const enAviso = leyes(largo.match(/las Leyes (.*?) cambiaron el Catálogo/)?.[1] ?? "");
  assert.ok(enParams.length > 0, "params sin leyes que modifiquen el Catalogo");
  assert.deepEqual(enAviso, enParams, "el aviso largo no nombra las mismas leyes de Catalogo que params.json");
  assert.ok(!/6\.899/.test(largo), "el aviso largo no deberia nombrar la Ley 6.899, que no toca el 10.1 ni el Catalogo");
  assert.match(n.DEC_129_25, /^Decreto 129\/25/);
  assert.match(n.RES_98_26, /^Resolucion 98\/SECGDU\/26/);
});

// ---------------- capa 3: indice parcelario (Plano 10.1 construido) ----------------
test("territorio: indice parcelario cargado y versionado", () => {
  assert.ok(M.version.parcelas.filas > 100000);
  assert.match(M.version.parcelas.sha256, /^[0-9a-f]{64}$/);
});
test("territorio: receptora con solo SMP toma eje, frente y plano limite de la UE del indice", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "045-086-009", frente_m: 28 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados",
    exclusiones: { aloja_emisor: false, emite_y_recibe: false, convenio_urbanistico: false } }, { fecha: FECHA });
  assert.equal(r.envolvente.eje, "Av. Acoyte");
  close(r.envolvente.casos[0].altura_sobre_ue_m, 60 - 39.2);
  assert.ok(r.parametros.some((p) => p.clave === "parcelario.eje"));
  assert.ok(r.supuestos.some((s) => /indice parcelario/.test(s)));
});
test("territorio: emisor Sur toma el poligono del indice y aplica el factor 1,1", () => {
  const e = sur({ parcela: { smp: "016-044-038" }, poligono: undefined });
  const r = calcularEmisorSur(M, e, { fecha: FECHA });
  close(r.resultado_m2, 3762);
});
test("territorio: poligono declarado que contradice el indice queda indeterminado", () => {
  const r = calcularEmisorSur(M, sur({ parcela: { smp: "016-044-038" }, poligono: "Barracas" }), { fecha: FECHA });
  assert.equal(restr(r, "poligono_vs_plano").estado, "indeterminado");
});
test("territorio: catalogado en Microcentro sin declarar -> sin tope SupC", () => {
  const r = calcularEmisorCatalogado(M, cat({ parcela: { smp: "002-012-025", superficie_parcela_m2: 900 } }), { fecha: FECHA });
  close(r.resultado_m2, 2106);
});

// ---------------- regla de borde y elegibilidad como estimacion ----------------
const enBorde = (pref) => [...M.parcelas.values()].find((x) => x.bordes.some((b) => b.startsWith(pref)));
test("borde: receptora cerca de un extremo de tramo queda indeterminada y no se completa el eje", () => {
  const P = enBorde("eje:Av. Acoyte");
  const r = evaluarReceptora(M, { parcela: { smp: P.smp, frente_m: 28 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" }, { fecha: FECHA });
  assert.equal(r.elegibilidad_territorial.estado, "indeterminada_por_borde");
  assert.equal(restr(r, "borde_reconstruido").estado, "indeterminado");
  assert.ok(!r.parametros.some((p) => p.clave === "parcelario.eje"));
});
test("borde: emisor junto al limite de un poligono queda indeterminado aunque lo declare", () => {
  const P = enBorde("poligonos_emisores_adps:Constitucion");
  const r = calcularEmisorSur(M, sur({ parcela: { smp: P.smp } }), { fecha: FECHA });
  assert.equal(r.validacion.estado, "indeterminado");
  assert.ok(r.validacion.motivo.includes("borde_reconstruido"));
});
test("estimacion: la elegibilidad territorial dice quien la determina, con articulo", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "045-086-009", frente_m: 28 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" }, { fecha: FECHA });
  assert.equal(r.elegibilidad_territorial.estado, "estimada");
  assert.match(r.elegibilidad_territorial.determina.tramite, /Factibilidad/);
  assert.match(r.elegibilidad_territorial.determina._art, /art/);
});
test("regla de borde B: pocas indeterminadas y el ADPS nunca tiene borde", () => {
  const conBorde = [...M.parcelas.values()].filter((p) => p.bordes.length);
  assert.ok(conBorde.length < 400, `parcelas en borde: ${conBorde.length}`);
  assert.ok(!conBorde.some((p) => p.bordes.includes("adps")));
});
test("receptora sin eje ni SMP: indeterminado, no rechazo", () => {
  const r = evaluarReceptora(M, { parcela: { frente_m: 28 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" }, { fecha: FECHA });
  assert.equal(r.validacion.estado, "indeterminado");
  assert.ok(!JSON.stringify(r).includes("undefined"));
});

// ---------------- capa 7: volumen del visor ----------------
import { volumenReceptora } from "../../7_visualizacion/volumen.js";
import { area, anilloExterior, proyector, centroide } from "../../7_visualizacion/geometria.js";
import { readFileSync as leerArchivo } from "node:fs";
test("visor: volumen A.1 con retiro de 6 m de la LO y separaciones solo con UE declarada", () => {
  const leer = (f) => JSON.parse(leerArchivo(new URL("../../3_territorio/visor/" + f, import.meta.url), "utf8"));
  const f = leer("receptoras.geojson").features.find((x) => x.properties.smp === "045-073A-006a");   // parcela ancha
  const angosta = leer("receptoras.geojson").features.find((x) => x.properties.smp === "045-086-009"); // ~9 m de frente
  const ejes = leer("plano_10_1.geojson").features.filter((x) => x.properties.capa === "eje_receptor" && x.properties.id === "Av. Acoyte").map((x) => x.geometry);
  const o = { casos: M.p.receptoras.casos, separaciones: M.p.receptoras.separacion_ejes_medianeros, ejes };
  const sup = (v, tipo) => {
    const g = v.geojson.features.find((x) => x.properties.tipo === tipo).geometry;
    const ring = anilloExterior(g); const [lon, lat] = centroide(ring); const P = proyector(lon, lat);
    return area(ring.map(P.aLocal));
  };
  const base = { parcela: { smp: "045-073A-006a", frente_m: 28 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" };
  const r1 = evaluarReceptora(M, base, { fecha: FECHA });
  const v1 = volumenReceptora(f, r1, o);
  assert.equal(v1.alturas.base, 39.2);
  assert.equal(v1.alturas.tope, 60);
  assert.ok(v1.retiros.aplicados.some((x) => /6 m de la Linea Oficial/.test(x.t)));
  assert.ok(sup(v1, "cca") < sup(v1, "sin_retiros"));
  assert.ok(v1.retiros.faltantes.some((x) => /Unidad de Edificabilidad/.test(x)));
  const v2 = volumenReceptora(f, evaluarReceptora(M, { ...base, unidad_edificabilidad: "C.M." }, { fecha: FECHA }), o);
  assert.ok(sup(v2, "cca") < sup(v1, "cca"));
  assert.equal(volumenReceptora(f, { ...r1, envolvente: { casos: [] } }, o), null);
  // parcela angosta: las separaciones no dejan superficie y se informa, no se inventa un volumen
  const r3 = evaluarReceptora(M, { ...base, parcela: { smp: "045-086-009", frente_m: 28 }, unidad_edificabilidad: "C.M." }, { fecha: FECHA });
  assert.ok(volumenReceptora(angosta, r3, o).retiros.faltantes.some((x) => /no queda superficie/.test(x)));
});
test("frente: si el medido cambia el caso, indeterminado; el calculo sigue con lo declarado", () => {
  const e = { parcela: { smp: "045-086-009", frente_m: 28 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" };
  const r = evaluarReceptora(M, e, { fecha: FECHA });
  const a = restr(r, "frente_vs_geometria");
  assert.equal(a.estado, "indeterminado");   // el caso cambia con el frente medido
  assert.equal(r.validacion.estado, "indeterminado");
  assert.match(a.detalle, /medido 9\.63 m/);
  assert.match(a.detalle, /El caso cambia/);
  assert.deepEqual(r.envolvente.casos.map((c) => c.caso), ["A.1"]);   // el calculo sigue con lo declarado
  const ok = evaluarReceptora(M, { ...e, parcela: { smp: "045-086-009", frente_m: 9.5 } }, { fecha: FECHA });
  assert.equal(restr(ok, "frente_vs_geometria"), undefined);
});
test("frente: difiere pero no cambia el caso -> solo aviso", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "045-073A-006a", frente_m: 40 }, contexto: "Flanqueada por dos edificios Entre Medianeras consolidados" }, { fecha: FECHA });
  const a = restr(r, "frente_vs_geometria");
  assert.equal(a.estado, "informativa");
});
