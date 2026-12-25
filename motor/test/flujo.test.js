// Tanda de flujo: traspaso emisor -> receptora, estado vacio, filtrado de ejes,
// sugerencias editables y box unico. Prueba la logica de 6_interfaz/calculadora/src/flujo.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarModelo } from "../node.js";
import { calcularEmisorSur, calcularEmisorCatalogado, evaluarReceptora } from "../index.js";
import * as motor from "../index.js";
import { readFileSync } from "node:fs";
import {
  cifraTraspaso, cifraEfectiva, ejesParaCifra, sugerenciasDesdeTraza, sugerenciaUso,
  entradaConSugerenciasUI, partirChequeos, lineaProcedencia, textoResultado,
  vistaInicial, destinoDePuerta, preguntasMinimas,
  superficieParcela, sugerenciaSuperficie, unidadEdificabilidad,
  capitulos, capituloDeCampo, capituloDeRestriccion, estadoCapitulo,
  camposFicha, filasFicha, silueta, ejesCercanos, EMISORES,
  capituloInicial, primerCapituloEnFalta, vecinos, capituloDeAncla,
} from "../../6_interfaz/calculadora/src/flujo.js";

const M = cargarModelo();
const FECHA = "2026-11-13T12:00:00Z";
const EM = "Flanqueada por dos edificios Entre Medianeras consolidados";
const sur = calcularEmisorSur(M, {
  parcela: { smp: "016-044-038" }, superficies: { unidades_vivienda: 2900, balcones: 400, comunes_vivienda: 400, amenities_y_otros: 300 },
  declaraciones: { obra_nueva: true, agota_capacidad: true, registro_o_permiso: true, inicio_obra_aprobado_previo: false, fachada_activa_pb: true, zona_excluida: false, convenio_urbanistico: false },
}, { fecha: FECHA });

// ---------------- traspaso de cifra ----------------
test("traspaso: la receptora arranca con la cifra del emisor, marcada como calculo anterior", () => {
  const t = cifraTraspaso({ via: "sur", r: sur });
  assert.equal(t.valor, 3762);
  assert.equal(t.tipo, "calculo");
  assert.match(t.procedencia, /^Emisor Sur, parcela 016-044-038/);
  const c = cifraEfectiva({}, t);
  assert.deepEqual([c.valor, c.origen], [3762, "calculo_anterior"]);
});
test("traspaso: tambien desde la via catalogada", () => {
  const cat = calcularEmisorCatalogado(M, { parcela: { smp: "VAL", superficie_parcela_m2: 900 }, supC_m2: 1000, nivel_proteccion: "Integral", uso: "residencial",
    intervencion: 2, ubicacion: "conjunto", particularidad: "con_particularidad", en_microcentro: false }, { fecha: FECHA });
  assert.equal(cifraTraspaso({ via: "cat", r: cat }).valor, 990);
});
test("traspaso: un emisor no admisible no traspasa nada", () => {
  const no = calcularEmisorSur(M, { poligono: "Palermo", superficies: { unidades_vivienda: 1000 } }, { fecha: FECHA });
  assert.equal(no.resultado_m2, null);
  assert.equal(cifraTraspaso({ via: "sur", r: no }), null);
});
test("traspaso: lo cargado a mano prevalece sobre la cifra traspasada", () => {
  const c = cifraEfectiva({ cca_m2: 1500 }, cifraTraspaso({ via: "sur", r: sur }));
  assert.deepEqual([c.valor, c.origen], [1500, "usuario"]);
});

// ---------------- estado vacio (uso standalone) ----------------
test("estado vacio: sin emisor calculado y sin carga manual no hay cifra", () => {
  assert.equal(cifraTraspaso(null), null);
  const c = cifraEfectiva({}, null);
  assert.deepEqual([c.valor, c.origen], [null, "vacio"]);
});
test("estado vacio: la receptora funciona igual sin cifra (standalone)", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "045-073A-006a", frente_m: 52 }, contexto: EM }, { fecha: FECHA });
  assert.ok(r.envolvente.casos.some((c) => c.habilitado));
  assert.match(lineaProcedencia(r, cifraEfectiva({}, null)), /sin cifra de CCA a ubicar/);
});
test("estado vacio: sin frente la receptora queda indeterminada, no da error", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "045-086-009" }, contexto: EM }, { fecha: FECHA });
  assert.equal(r.validacion.estado, "indeterminado");
});

// ---------------- filtrado de ejes ----------------
test("ejes: con 40 m entre medianeras (A.2) solo quedan los ejes con plano limite para A.2", () => {
  const { visibles, descartados } = ejesParaCifra(M, { parcela: { frente_m: 40 }, contexto: EM }, { valor: 3762 });
  assert.deepEqual(visibles.map((x) => x.eje).sort(), ["Av. Acoyte", "Entorno Azopardo"]);
  assert.equal(descartados.length, 6);
  assert.ok(descartados.every((x) => x.respuesta === "no_cabe" && /N\/A/.test(x.motivo) && x._art));
});
test("ejes: un plano limite de la UE que ya alcanza el del eje lo descarta, con motivo", () => {
  const { descartados } = ejesParaCifra(M, { parcela: { frente_m: 28 }, contexto: EM, plano_limite_ue_m: 45 }, { valor: 3762 });
  const cord = descartados.find((x) => x.eje === "Av. Cordoba 1");
  assert.match(cord.motivo, /ya alcanza el del eje/);
});
test("ejes: nunca se afirma que cabe; los que quedan son indeterminados y nombran la Factibilidad", () => {
  const { todos, visibles } = ejesParaCifra(M, { parcela: { frente_m: 28 }, contexto: EM }, { valor: 3762 });
  assert.ok(!todos.some((x) => x.respuesta === "cabe"));
  assert.ok(visibles.every((x) => x.respuesta === "indeterminado" && /Factibilidad/.test(x.motivo)));
});
test("ejes: sin frente no se descarta ninguno (indeterminado, no se adivina)", () => {
  const { visibles, descartados } = ejesParaCifra(M, { contexto: EM }, { valor: 3762 });
  assert.equal(descartados.length, 0);
  assert.equal(visibles.length, 8);
});

// ---------------- sugerencias editables ----------------
test("sugerencias: lo que el motor infiere vuelve como sugerencia con procedencia y tipo", () => {
  const r = evaluarReceptora(M, { parcela: { smp: "045-086-009", frente_m: 9 }, contexto: EM }, { fecha: FECHA });
  const s = sugerenciasDesdeTraza(r);
  assert.equal(s.eje.valor, "Av. Acoyte");
  assert.equal(s.eje.tipo, "estimado");
  assert.equal(s.plano_limite_ue_m.valor, 39.2);
  assert.equal(s.plano_limite_ue_m.tipo, "oficial");
});
test("sugerencias: el uso del catalogado se sugiere desde la tipologia y lo cargado prevalece", () => {
  assert.equal(sugerenciaUso(M, "Escuela").valor, "no_residencial");
  assert.equal(entradaConSugerenciasUI("cat", { tipologia: "Escuela" }, M).uso, "no_residencial");
  assert.equal(entradaConSugerenciasUI("cat", { tipologia: "Escuela", uso: "residencial" }, M).uso, "residencial");
});

// ---------------- box unico ----------------
test("box: lo que falla queda separado de lo que pasa, y nunca se resume", () => {
  const r = calcularEmisorSur(M, { poligono: "Barracas", superficies: { unidades_vivienda: 1000, amenities_y_otros: 1000 } }, { fecha: FECHA });
  const { fallan, pasan } = partirChequeos(r);
  assert.ok(fallan.some((x) => x.id === "max_otros_usos_40" && x.estado === "no_cumple"));
  assert.ok(fallan.every((x) => ["no_cumple", "indeterminado"].includes(x.estado)));
  assert.ok(pasan.every((x) => ["cumple", "aplicada"].includes(x.estado)));
  assert.equal(fallan[0].estado, "no_cumple");   // los no_cumple primero
});
test("box: la linea de procedencia no usa puntos separadores", () => {
  const l = lineaProcedencia(sur, null);
  assert.match(l, /CUR 10\.1\.3\.1/);
  assert.ok(!l.includes("·"));
});
test("captura del usuario: poligono sin declarar ya no da 'no admisible'", () => {
  const r = calcularEmisorSur(M, { superficies: {}, declaraciones: {} }, { fecha: FECHA });
  assert.notEqual(r.validacion.estado, "no_admisible");
  assert.equal(r.restricciones.find((x) => x.id === "localizacion").estado, "indeterminado");
});

// ---------------- aviso en el texto que se manda ----------------
test("textoResultado: lleva el aviso corto en emisor y en receptora", () => {
  const t = textoResultado(sur, "Admisible, en forma preliminar");
  assert.match(t, /^Parcela 016-044-038: 3\.762 m² de CCA\./);
  assert.ok(t.endsWith(sur.validacion.aviso.corto));
  const rec = evaluarReceptora(M, { parcela: { smp: "025-002-010" } }, { fecha: FECHA });
  const tr = textoResultado(rec, "Indeterminado");
  assert.match(tr, /^Parcela 025-002-010: /);
  assert.ok(tr.endsWith(rec.validacion.aviso.corto));
});

// ---------------- entrada por recorrido ----------------
test("inicio: con enlace se salta el inicio; sin enlace se abre", () => {
  assert.equal(vistaInicial({ smp: "024-022-001", via: "sur", datos: null }), "calculadora");
  assert.equal(vistaInicial({ smp: null, via: "cat", datos: { superficies: {} } }), "calculadora");
  // la receptora tiene su propia pagina; un enlace sin regimen tambien es de la receptora
  assert.equal(vistaInicial({ smp: "060-088-002c", via: "rec", datos: null }), "recibir");
  assert.equal(vistaInicial({ smp: null, via: null, datos: { superficies: {} } }), "recibir");
  assert.equal(vistaInicial({ smp: null, via: null, datos: null }), "inicio");
  assert.equal(vistaInicial(null), "inicio");
});
test("inicio: cada puerta lleva a la vista, el lado y el regimen correctos", () => {
  assert.deepEqual(destinoDePuerta("genero", "sur"), { vista: "calculadora", lado: "emisor", regimen: "sur" });
  assert.deepEqual(destinoDePuerta("genero", "cat"), { vista: "calculadora", lado: "emisor", regimen: "cat" });
  assert.deepEqual(destinoDePuerta("genero", "apev"), { vista: "calculadora", lado: "emisor", regimen: "apev" });
  assert.equal(destinoDePuerta("genero", "rec"), null);
  assert.equal(destinoDePuerta("genero"), null);
  assert.deepEqual(destinoDePuerta("recibir"), { vista: "recibir", lado: "receptor", regimen: "rec" });
  assert.deepEqual(destinoDePuerta("recibir", "busco"), { vista: "candidatas", lado: "receptor", regimen: "rec" });
  assert.deepEqual(destinoDePuerta("consulta"), { vista: "mapa", lado: null, regimen: null, foco: null });
  assert.equal(destinoDePuerta("consulta", "  25-2-10 ").foco, "25-2-10");
  assert.equal(destinoDePuerta("consulta", "   ").foco, null);
  assert.equal(destinoDePuerta("otra"), null);
});

// ---------------- preguntas minimas antes del veredicto (L4) ----------------
test("preguntas minimas: un Sur sin declaraciones da 7, en 3 preguntas del formulario", () => {
  const r = calcularEmisorSur(M, { parcela: { smp: "016-003-020" } }, { fecha: FECHA });
  const p = preguntasMinimas(r);
  assert.equal(r.validacion.estado, "indeterminado");
  assert.equal(p.minimas.length, 7);
  assert.deepEqual(p.preguntas.map((x) => x.campo), ["campo-obra", "campo-tramite", "campo-superficies"]);
  // Exclusiones y convenio quedan como situaciones poco frecuentes, no como pregunta minima
  assert.deepEqual(p.otras.map((x) => x.id).sort(), ["convenio_urbanistico", "exclusiones"]);
});
test("preguntas minimas: en borde, el borde del Plano no es una pregunta", () => {
  const r = calcularEmisorSur(M, { parcela: { smp: "080-095-040" } }, { fecha: FECHA });
  const p = preguntasMinimas(r);
  assert.equal(p.minimas.length, 7);
  assert.ok(p.otras.some((x) => x.id === "borde_reconstruido"));
  assert.ok(!p.minimas.some((x) => x.id === "borde_reconstruido" || x.id === "localizacion"));
});
test("preguntas minimas: un catalogado sin intervencion_total la pide", () => {
  const r = calcularEmisorCatalogado(M, { parcela: { smp: "002-012-025" }, supC_m2: 546 }, { fecha: FECHA });
  const p = preguntasMinimas(r);
  assert.deepEqual(p.minimas.map((x) => x.id), ["intervencion_total"]);
  assert.equal(p.preguntas[0].campo, "campo-intervencion");
  const r2 = calcularEmisorCatalogado(M, { parcela: { smp: "002-012-025" }, supC_m2: 546, intervencion_total: true }, { fecha: FECHA });
  assert.equal(preguntasMinimas(r2).minimas.length, 0);
});

// ---------------- APEV: datos de apoyo (L5) ----------------
test("APEV: superficie medida de un rectangulo de 20 x 30 m", () => {
  const lat0 = -34.6, lon0 = -58.4, R = 6371008.8, RAD = Math.PI / 180;
  const dx = 20 / (Math.cos(lat0 * RAD) * RAD * R), dy = 30 / (RAD * R);
  const anillo = [[lon0, lat0], [lon0 + dx, lat0], [lon0 + dx, lat0 + dy], [lon0, lat0 + dy], [lon0, lat0]];
  assert.equal(superficieParcela({ geometry: { type: "MultiPolygon", coordinates: [[anillo]] } }), 600);
  assert.equal(superficieParcela(null), null);
});

test("APEV: la superficie medida entra como sugerencia solo si no se cargo", () => {
  const sug = sugerenciaSuperficie(101, "archivo del 13/05/2025");
  assert.match(sug.procedencia, /no reemplaza la mensura/);
  assert.equal(sugerenciaSuperficie(null), null);
  const e = { parcela: { smp: "009-029-017B" } };
  assert.equal(entradaConSugerenciasUI("apev", e, M, { superficie: sug }).parcela.superficie_parcela_m2, 101);
  const cargada = { parcela: { smp: "009-029-017B", superficie_parcela_m2: 750 } };
  assert.equal(entradaConSugerenciasUI("apev", cargada, M, { superficie: sug }).parcela.superficie_parcela_m2, 750);
  assert.equal(entradaConSugerenciasUI("apev", e, M).parcela.superficie_parcela_m2, undefined);
});

test("APEV: Unidad de Edificabilidad desde el parcelario, sin calcular m2", () => {
  const u = unidadEdificabilidad(M.parcela("009-029-017B"));
  assert.equal(u.nombre, "Corredor Medio (C.M.)");
  assert.equal(u.art, "CUR 6.2.2");
  assert.equal(u.plano_limite_m, 39.2);
  assert.equal(unidadEdificabilidad({ uni_edif: 9, plano_l_ue: 0 }).plano_limite_m, null);
  assert.equal(unidadEdificabilidad({ uni_edif: 0 }), null);
  assert.equal(unidadEdificabilidad(null), null);
});

// ---------------- capitulos (etapa 5.2, paso 1) ----------------
// Campos que escribe cada formulario, leidos del codigo de formularios.jsx (y los que pone App: el SMP).
function camposDeFormularios() {
  const leer = (f) => readFileSync(new URL("../../6_interfaz/calculadora/src/" + f, import.meta.url), "utf8");
  const src = leer("formularios.jsx"), recibir = leer("Recibir.jsx");
  const trozo = (desde, hasta) => src.slice(src.indexOf(desde), hasta ? src.indexOf(hasta) : undefined);
  const sacar = (t) => {
    const out = new Set(["parcela.smp"]);
    for (const [, k] of t.matchAll(/set\(\{ \.\.\.e, (\w+):/g)) if (!["parcela", "superficies", "cautelar_ampliado", "exclusiones", "emision_previa", "fuentes", "declaraciones"].includes(k)) out.add(k);
    for (const [, o, k] of t.matchAll(/(parcela|cautelar_ampliado): \{ \.\.\.e\.\1, (\w+):/g)) out.add(`${o}.${k}`);
    if (/superficies: \{ \.\.\.\(e\.superficies/.test(t)) out.add("superficies.*");
    for (const [, k] of t.matchAll(/emision_previa: v \? \{ (\w+):/g)) out.add(`emision_previa.${k}`);
    for (const [, k] of t.matchAll(/setD\("(\w+)"\)/g)) out.add(`declaraciones.${k}`);
    for (const [, o] of t.matchAll(/setDs\(([^;]*?)\)\s*\}/gs)) for (const [, k] of o.matchAll(/(\w+): (?:true|false|undefined|v)\b/g)) out.add(`declaraciones.${k}`);
    for (const [, k] of t.matchAll(/setF\("(\w+)"\)/g)) out.add(`fuentes.${k}`);
    for (const [, k] of t.matchAll(/setX\("(\w+)"\)/g)) out.add(`exclusiones.${k}`);
    for (const [, l] of t.matchAll(/\[("\w+"(?:, "\w+")*)\]\.map\(\(k\) => \[k,/g)) for (const [, k] of l.matchAll(/"(\w+)"/g)) out.add(`exclusiones.${k}`);
    return [...out];
  };
  return {
    sur: sacar(trozo("export function FormSur", "export function FormCatalogado")),
    cat: sacar(trozo("export function FormCatalogado", "const fmtM =")),
    apev: sacar(trozo("export function FormApev")),
    // la receptora es una sola pagina; sus exclusiones salen de EXCLUSIONES_REC
    rec: [...sacar(recibir), "parcela.englobe", ...EXCLUSIONES_REC.map(([k]) => `exclusiones.${k}`)],
  };
}

test("capitulos: el orden de cada regimen", () => {
  assert.deepEqual(capitulos("sur").map((c) => c.titulo), ["Parcela", "Localización", "Superficies sobre rasante", "El proyecto", "Situaciones poco frecuentes"]);
  assert.deepEqual(capitulos("cat").map((c) => c.titulo), ["Parcela", "Inmueble", "Intervención", "Situaciones poco frecuentes"]);
  assert.deepEqual(capitulos("apev").map((c) => c.titulo), ["Parcela", "Condiciones"]);
  assert.deepEqual(capitulos("rec").map((c) => c.titulo), ["CCA a ubicar", "Parcela y englobe", "Frente y eje", "Volumetría", "Exclusiones"]);
});

test("capitulos: cada campo de cada formulario esta en exactamente un capitulo", () => {
  for (const [via, campos] of Object.entries(camposDeFormularios())) {
    assert.ok(campos.length > 3, `${via}: se leyeron ${campos.length} campos`);
    for (const ruta of campos) {
      const n = capitulos(via).filter((c) => c.campos.some((p) => p === ruta || (p.endsWith(".*") && ruta.startsWith(p.slice(0, -1))))).length;
      assert.equal(n, 1, `${via} ${ruta}: en ${n} capitulos`);
    }
    // y cada requerido es un campo de su capitulo
    for (const c of capitulos(via)) for (const g of c.requeridos) for (const ruta of g) assert.equal(capituloDeCampo(via, ruta), c.id, `${via} ${ruta}`);
  }
});

test("capitulos: un Sur vacio queda en falta salvo Parcela", () => {
  const e = { parcela: { smp: "016-003-020" } };
  const r = calcularEmisorSur(M, e, { fecha: FECHA });
  const est = Object.fromEntries(capitulos("sur").map((c) => [c.id, estadoCapitulo("sur", e, r, c.id)]));
  assert.deepEqual(est, { parcela: "completo", localizacion: "falta", superficies: "falta", proyecto: "falta", raras: "falta" });
});

test("capitulos: cada restriccion no informativa de los casos de validacion tiene capitulo", () => {
  const casos = JSON.parse(readFileSync(new URL("../validacion/casos.json", import.meta.url), "utf8")).casos;
  const VIA = { calcularEmisorSur: "sur", calcularEmisorCatalogado: "cat", calcularEmisorApev: "apev", evaluarReceptora: "rec" };
  let vistas = 0;
  for (const c of casos.filter((c) => VIA[c.funcion])) {
    const r = motor[c.funcion](M, c.entrada, { fecha: c.fecha ? c.fecha + "T12:00:00Z" : FECHA });
    for (const x of r.restricciones.filter((x) => x.estado !== "informativa")) {
      vistas++;
      assert.ok(capituloDeRestriccion(VIA[c.funcion], x.id), `${c.id}: ${x.id} (${x.estado}) sin capitulo`);
    }
  }
  assert.ok(vistas > 50);
});

// ---------------- cabecera (etapa 5.2, paso 2) ----------------
import { decodificarTesela, teselasDeSmp } from "../../7_visualizacion/teselas.js";
const teselaDe = (smp) => {
  const ind = JSON.parse(readFileSync(new URL("../../3_territorio/visor/teselas/indice.json", import.meta.url), "utf8"));
  for (const k of teselasDeSmp(ind, smp)) {
    const f = decodificarTesela(JSON.parse(readFileSync(new URL(`../../3_territorio/visor/teselas/${k}.json`, import.meta.url), "utf8"))).find((x) => M.normalizarSMP(x.properties.smp) === smp);
    if (f) return f;
  }
  return null;
};

test("cabecera: tres datos de ficha por regimen y el resto plegado", () => {
  assert.deepEqual(camposFicha("sur"), ["adps", "poligono_emisor", "plano_l_ue"]);
  assert.deepEqual(camposFicha("cat"), ["catalogado", "barrio", "microcentro"]);
  assert.deepEqual(camposFicha("rec"), ["eje", "frente", "plano_l_ue"]);
  for (const via of ["sur", "cat", "apev", "rec"]) {
    const { corta, resto } = filasFicha(M.parcela("025-002-010"), via);
    assert.equal(corta.length, 3, via);
    assert.equal(new Set([...corta, ...resto].map((x) => x.k)).size, corta.length + resto.length, `${via}: sin repetidos`);
  }
  assert.deepEqual(EMISORES.map((x) => x[0]), ["sur", "cat", "apev"]);
});

test("cabecera: silueta de 025-002-010 desde la geometria del indice, con su eje", () => {
  const f = teselaDe("025-002-010");
  assert.ok(f, "la parcela esta en las teselas");
  const lineas = ejesCercanos(JSON.parse(readFileSync(new URL("../../3_territorio/visor/plano_10_1.geojson", import.meta.url), "utf8")), f);
  assert.ok(lineas.length >= 1, "el eje queda cerca");
  const s = silueta(f, lineas);
  assert.match(s.parcela, /^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+Z$/);
  const [, , w, h] = s.viewBox.split(" ").map(Number);
  assert.equal(w, h);
  // todos los vertices de la parcela caen dentro del cuadro
  for (const [, x, y] of s.parcela.matchAll(/[ML]([\d.]+) ([\d.]+)/g)) assert.ok(+x >= 0 && +x <= w && +y >= 0 && +y <= h);
  assert.ok(s.lado_m > 5 && s.lado_m < 200, `lado ${s.lado_m} m`);
  assert.equal(silueta(null), null);
});

// ---------------- navegacion por capitulos (etapa 5.2, paso 3) ----------------
import { armarEnlace, parsearEnlace } from "../../6_interfaz/calculadora/src/recientes.js";

test("capitulos: el enlace con c= abre ese capitulo", () => {
  const h = armarEnlace({ smp: "016-003-020", via: "sur", e: { parcela: { smp: "016-003-020" } }, huella: "abcdef0123", capitulo: "proyecto" });
  const L = parsearEnlace("#" + h);
  assert.equal(L.capitulo, "proyecto");
  assert.equal(capituloInicial(L.via, L.capitulo), "proyecto");
  assert.equal(capituloInicial("sur", null), "parcela");
  assert.equal(capituloInicial("sur", "volumetria"), "parcela", "un capitulo de otro regimen no vale");
  assert.equal(capituloInicial("rec", "resultado"), "resultado");
  assert.equal(parsearEnlace("#p=1-1-1").capitulo, null);
});

test("capitulos: el pedido de datos lleva al primer capitulo en falta", () => {
  const e = { parcela: { smp: "016-003-020" }, localizacion: "manzana_parcela_unica" };
  const r = calcularEmisorSur(M, e, { fecha: FECHA });
  assert.equal(primerCapituloEnFalta("sur", e, r), "superficies");
  const h = armarEnlace({ smp: "016-003-020", via: "sur", e, capitulo: primerCapituloEnFalta("sur", e, r) });
  assert.equal(capituloInicial("sur", parsearEnlace(h).capitulo), "superficies");
});

test("capitulos: anterior, siguiente y el resultado como ultimo en pantallas angostas", () => {
  assert.deepEqual(vecinos("apev", "parcela"), { anterior: null, siguiente: "condiciones" });
  assert.deepEqual(vecinos("apev", "condiciones"), { anterior: "parcela", siguiente: null });
  assert.deepEqual(vecinos("apev", "condiciones", true), { anterior: "parcela", siguiente: "resultado" });
  assert.deepEqual(vecinos("apev", "resultado", true), { anterior: "condiciones", siguiente: null });
  // "Responder" en el resultado abre el capitulo del campo
  for (const [ancla, cap] of [["campo-obra", "proyecto"], ["campo-superficies", "superficies"], ["campo-intervencion", "intervencion"]]) assert.equal(capituloDeAncla(ancla), cap);
});

// ---------------- resultado mas corto (etapa 5.2, paso 4) ----------------
import { pestanasResultado, partirAviso } from "../../6_interfaz/calculadora/src/flujo.js";

test("resultado: con un no admisible la pestaña abierta es No cumple", () => {
  const casos = JSON.parse(readFileSync(new URL("../validacion/casos.json", import.meta.url), "utf8")).casos;
  let vistos = 0;
  for (const c of casos.filter((c) => typeof motor[c.funcion] === "function")) {
    const r = motor[c.funcion](M, c.entrada, { fecha: c.fecha ? c.fecha + "T12:00:00Z" : FECHA });
    if (r?.validacion?.estado !== "no_admisible" || !r.restricciones?.some((x) => x.estado === "no_cumple")) continue;
    vistos++;
    assert.equal(pestanasResultado(r).abierta, "no_cumple", c.id);
  }
  assert.ok(vistos > 0);
});

test("resultado: cada punto de las tres pestañas tiene capitulo", () => {
  const casos = JSON.parse(readFileSync(new URL("../validacion/casos.json", import.meta.url), "utf8")).casos;
  const VIA = { calcularEmisorSur: "sur", calcularEmisorCatalogado: "cat", calcularEmisorApev: "apev", evaluarReceptora: "rec" };
  let puntos = 0;
  for (const c of casos.filter((c) => VIA[c.funcion])) {
    const r = motor[c.funcion](M, c.entrada, { fecha: c.fecha ? c.fecha + "T12:00:00Z" : FECHA });
    for (const p of pestanasResultado(r).pestanas) for (const x of p.puntos) {
      puntos++;
      assert.ok(x.cap && capitulos(VIA[c.funcion]).some((k) => k.id === x.cap), `${c.id}: ${p.t}, ${x.regla} sin capitulo`);
    }
  }
  assert.ok(puntos > 20);
});

test("resultado: el aviso corto queda entero entre las dos partes", () => {
  const t = sur.validacion.aviso.corto;
  const { breve, resto } = partirAviso(t);
  assert.equal(breve, "Cálculo orientativo de gabinete. Requiere verificación contra la norma vigente.");
  assert.equal(breve.slice(0, -1) + " " + resto, t);
  assert.deepEqual(partirAviso("Una sola oración."), { breve: "Una sola oración.", resto: "" });
});

// ---------------- candidatas (etapa 5.2, paso 5) ----------------
import { barraCandidatas, mensajeEje, notaSinMedir, notaFrente, sugerenciaFrente, recorteFicha, nombreCortoEje, ejeInicial, alzados, EXCLUSIONES_REC } from "../../6_interfaz/calculadora/src/flujo.js";
const GEO = JSON.parse(readFileSync(new URL("../../3_territorio/visor/candidatas.json", import.meta.url), "utf8"));
const DEST = motor.destinosPorEje(M, { cca_m2: 2000 });

test("candidatas: cada candidata de destinosPorEje tiene su forma en candidatas.json", () => {
  let n = 0;
  for (const d of DEST) for (const c of d.candidatas) {
    n++;
    assert.ok(GEO.ejes[d.eje]?.parcelas[c.smp], `${d.eje}: ${c.smp} sin forma`);
    assert.ok(recorteFicha(GEO.ejes[d.eje].parcelas[c.smp]), c.smp);
  }
  assert.ok(n > 20);
  for (const d of DEST) assert.equal(Object.keys(GEO.ejes[d.eje].parcelas).length, d.cuenta.total, `${d.eje}: frentistas`);
});

test("candidatas: la suma de la barra coincide con el total", () => {
  const b = barraCandidatas(DEST);
  // el total cuenta parcelas distintas; las que estan en dos tramos figuran en los dos ejes
  const todas = DEST.flatMap((d) => d.candidatas.map((c) => c.smp));
  assert.equal(b.total, new Set(todas).size);
  assert.equal(b.segmentos.reduce((s, x) => s + x.n, 0), todas.length);
  assert.equal(b.total + b.repetidas.length, todas.length);
  assert.deepEqual([b.total, [...b.repetidas].sort().join()], [44, "033-066B-012b,060-054-003m,095-034-022e"]);
  assert.equal(b.segmentos.length, DEST.length);
  assert.equal(nombreCortoEje("Av. Rivadavia 2"), "Rivadavia 2");
  assert.equal(ejeInicial(DEST), "Av. Cabildo");
});

test("candidatas: los alzados de un eje van a la misma escala y entran en el ancho", () => {
  for (const d of DEST.filter((x) => x.candidatas.length)) {
    const A = alzados(d, GEO.ejes[d.eje]);
    assert.equal(A.lista.length, d.candidatas.length);
    assert.ok(Math.abs(A.lista.reduce((s, x) => s + x.celda, 0) - 100) < 1e-6, d.eje);
    for (const { c, ancho, ue, suma, x } of A.lista) {
      assert.ok(Math.abs(ancho / A.k - c.frente_geom_m) < 1e-6);
      assert.ok(x >= 0 && x <= 100, c.smp);
      if (c.altura_sobre_ue_m === null) assert.equal(ue, null);          // sin dato: contorno, no una altura inventada
      else assert.ok(Math.abs((ue + suma) / A.k - c.plano_limite_m) < 0.06, c.smp);
    }
  }
  assert.equal(alzados({ candidatas: [] }, {}), null);
});

test("candidatas: un eje sin frente medido muestra el mensaje y no la fila", () => {
  const sin = { eje: "X", candidatas: [], cuenta: { total: 5, sin_medir: 5 } };
  assert.match(mensajeEje(sin), /frente medido/);
  assert.equal(mensajeEje(DEST.find((d) => d.candidatas.length)), null);
  // L7: el Entorno Azopardo ya tiene candidatas y avisa las esquinas y pasantes que no entran
  const az = DEST.find((d) => d.eje === "Entorno Azopardo");
  assert.ok(!barraCandidatas(DEST).segmentos.find((s) => s.eje === "Entorno Azopardo").rayado);
  assert.match(notaSinMedir(az), /^54 frentistas en esquina o pasantes/);
});

test("L7: frente sugerido en el poligono solo para un frente; nota en esquinas y pasantes", () => {
  const un = [...M.parcelas.values()].find((p) => p.poligono_receptor && p.forma_frente === "un_frente" && p.frente_geom_m >= 25);
  const s = sugerenciaFrente(M, { parcela: { smp: un.smp } });
  assert.equal(s.valor, un.frente_geom_m);
  assert.match(s.procedencia, /no comparte/);
  assert.equal(notaFrente(M, { parcela: { smp: un.smp } }), null);
  const es = [...M.parcelas.values()].find((p) => p.poligono_receptor && p.forma_frente === "pasante");
  assert.equal(sugerenciaFrente(M, { parcela: { smp: es.smp } }), null);
  assert.match(notaFrente(M, { parcela: { smp: es.smp } }), /^Parcela pasante.*Organismo Competente/);
  assert.match(notaFrente(M, { parcela: { smp: un.smp, englobe: [es.smp] } }), new RegExp(es.smp));
});

// ---------------- panel del mapa (etapa 5.2, paso 5 bis) ----------------
import { leyendaUnica, CATEGORIAS_MAPA, categoriaLeyenda, filasFichaMapa, rotulosPlano, simplificarCapa } from "../../6_interfaz/calculadora/src/flujo.js";
import { capasPlano, capasParcelario, LEYENDA_PARCELAS } from "../../7_visualizacion/capas.js";

test("mapa: leyendaUnica no repite categorias ni muestras y sigue a las capas prendidas", () => {
  for (const capas of [{ plano: true, parcelario: true }, { plano: true, parcelario: false }, { plano: false, parcelario: true }]) {
    const l = leyendaUnica(capas);
    assert.equal(new Set(l.map((c) => c.id)).size, l.length);
    assert.equal(new Set(l.map((c) => c.color + c.forma)).size, l.length, "muestra repetida");
    assert.ok(l.every((c) => c.capas.some((k) => capas[k])));
  }
  assert.ok(!leyendaUnica({ plano: true, parcelario: false }).some((c) => c.id === "fuera"), "sin parcelario no aparecen sus colores");
  assert.ok(!leyendaUnica({ plano: false, parcelario: true }).some((c) => c.id === "eje"));
  assert.deepEqual(leyendaUnica({ plano: false, parcelario: false }), []);
  // cada categoria del parcelario tiene su lugar en la leyenda
  for (const l of LEYENDA_PARCELAS) assert.ok(categoriaLeyenda(l.id), l.id);
});

test("mapa: capas simplificadas, relleno plano y un solo grosor de borde", () => {
  const cs = [...capasPlano(), ...capasParcelario()].map(simplificarCapa);
  const fills = cs.filter((c) => c.type === "fill" && c.source === "plano").map((c) => c.paint["fill-opacity"]);
  assert.equal(new Set(fills).size, 1);
  const bordes = cs.filter((c) => c.type === "line" && c.source === "plano" && !/ejes|contexto/.test(c.id)).map((c) => c.paint["line-width"]);
  assert.equal(new Set(bordes).size, 1);
  assert.equal(CATEGORIAS_MAPA.length, new Set(CATEGORIAS_MAPA.map((c) => c.id)).size);
});

test("mapa: ficha con eje, plano limite y frente; rotulos uno por eje o poligono", () => {
  const P = M.parcela("025-002-010");
  const { corta } = filasFichaMapa(P);
  assert.deepEqual(corta.map((x) => x.k), ["eje", "plano_l_ue", "frente"]);
  const plano = JSON.parse(readFileSync(new URL("../../3_territorio/visor/plano_10_1.geojson", import.meta.url), "utf8"));
  const r = rotulosPlano(plano);
  assert.equal(new Set(r.map((x) => x.id)).size, r.length);
  assert.ok(r.some((x) => x.t === "Cabildo" && x.tipo === "eje"));
  assert.ok(r.some((x) => x.id === "Entorno Azopardo"));
});

// Hallazgos de las pruebas de producto (20/12/2026)
import { conOtraParcela, nombreVisible } from "../../6_interfaz/calculadora/src/flujo.js";
test("hallazgo 1: cambiar de parcela descarta el englobe, el frente y lo tomado de la anterior", () => {
  const e = { parcela: { smp: "025-002-010", frente_m: 12, superficie_parcela_m2: 300, englobe: ["025-002-011C"], englobe_contiguo: true },
    eje: "Av. Cabildo", frente_sobre_eje: true, plano_limite_ue_m: 38, exclusiones: { tiene_catalogado: false, aloja_emisor: false }, contexto: "x" };
  const n = conOtraParcela(e, "045-086-009", M.normalizarSMP);
  assert.deepEqual(n.parcela, { smp: "045-086-009" });
  for (const k of ["eje", "frente_sobre_eje", "plano_limite_ue_m"]) assert.ok(!(k in n), k);
  // las cuatro exclusiones son de cada parcela (decision del 25/12/2026; antes solo se borraba tiene_catalogado)
  for (const [k] of EXCLUSIONES_REC) assert.ok(!(k in n.exclusiones), k);
  assert.ok(!("contexto" in n));                      // los linderos son de cada parcela (CUR 10.1.4.1)
  assert.equal(conOtraParcela(e, "25-2-10", M.normalizarSMP).contexto, "x");
  assert.ok(!("contexto" in conOtraParcela(e, undefined, M.normalizarSMP)));   // volver a "¿Hacia dónde?"
  assert.equal(e.parcela.englobe.length, 1);          // no muta la entrada
  // el mismo SMP escrito de otra forma no borra nada
  assert.equal(conOtraParcela(e, "25-2-10", M.normalizarSMP).parcela.englobe.length, 1);
  // escribir de a una letra sobre una parcela sin englobe no rompe nada
  assert.deepEqual(conOtraParcela({ parcela: {} }, "0", M.normalizarSMP).parcela, { smp: "0" });
});
test("hallazgo 5: nombres de ejes y polígonos con tilde para mostrar", () => {
  assert.equal(nombreVisible("Av. Cordoba 1"), "Av. Córdoba 1");
  assert.equal(nombreCortoEje("Av. Cordoba 1"), "Córdoba 1");
  assert.equal(nombreVisible("Constitucion"), "Constitución");
  assert.equal(nombreVisible(null), "");
});
