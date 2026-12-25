// "Recibir CCA" en una sola pagina: veredicto en una frase, exclusiones, anclas y frente a escala.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarModelo } from "../node.js";
import { evaluarReceptora, opciones } from "../index.js";
import { frenteReceptora } from "../../7_visualizacion/frente.js";
import { veredictoReceptora, tipoLinderos, nadaDeEsto, alternarExclusion, conOtraParcela, EXCLUSIONES_REC, leerNumero, anclaDeGrupo, pestanasResultado } from "../../6_interfaz/calculadora/src/flujo.js";

const M = cargarModelo();
const [EM, MIXTO, PL] = ["em", "mixto", "pl"].map((t) => opciones(M).contextosReceptora.find((c) => tipoLinderos(M, c) === t));
const P = { casos: M.p.receptoras.casos, separaciones: M.p.receptoras.separacion_ejes_medianeros };
const ev = (extra = {}) => evaluarReceptora(M, { parcela: { smp: "060-088-002c", frente_m: 27.63 }, ...extra });
const cerca = (a, b, d = 0.2) => assert.ok(Math.abs(a - b) <= d, `${a} no es ${b}`);
const FUENTE = readFileSync(new URL("../../6_interfaz/calculadora/src/Recibir.jsx", import.meta.url), "utf8");

test("los tres contextos de la norma tienen su dibujo", () => {
  assert.ok(EM && MIXTO && PL);
  assert.equal(opciones(M).contextosReceptora.length, 3);
});

test("060-088-002c entre medianeras y nada de esto: admisible, caso A.1, 50 m, 10,8 m sobre la UE", () => {
  const r = ev({ contexto: EM, exclusiones: nadaDeEsto({}) });
  const V = veredictoReceptora(r, 1500);
  assert.equal(r.validacion.estado, "admisible_preliminar");
  assert.equal(V.clase, "ok");
  for (const t of ["forma preliminar", "Caso A.1", "50 m", "10,8 m sobre la UE", "1.500 m²", "Factibilidad"]) assert.ok(V.texto.includes(t), `${t}: ${V.texto}`);
});

test("060-088-002c con otro contexto: no admisible, con motivo y articulo", () => {
  for (const contexto of [MIXTO, PL]) {
    const r = ev({ contexto, exclusiones: nadaDeEsto({}) });
    const V = veredictoReceptora(r);
    assert.equal(r.validacion.estado, "no_admisible", contexto);
    assert.equal(V.titulo, "No puede recibir");
    assert.match(V.texto, /^No admisible\. .+\(CUR 10\.1/);
  }
});

test("sin responder: indeterminado y dice que falta", () => {
  const r = ev(), V = veredictoReceptora(r);
  assert.equal(r.validacion.estado, "indeterminado");
  assert.equal(V.clase, "ind");
  assert.equal(V.falta.length, pestanasResultado(r).pestanas.find((p) => p.k === "indeterminado").puntos.length);
  assert.ok(V.falta.some((x) => x.campo === "campo-linderos") && V.falta.some((x) => x.campo === "campo-exclusiones"));
});

test("exclusiones: nada de esto declara las cuatro en no; marcar una no declara las otras", () => {
  const no = nadaDeEsto({});
  assert.deepEqual(Object.values(no), [false, false, false, false]);
  assert.ok(Object.values(nadaDeEsto(no)).every((v) => v === undefined));
  assert.deepEqual(alternarExclusion({}, "aloja_emisor"), { aloja_emisor: true });
  assert.equal(alternarExclusion({ aloja_emisor: true }, "aloja_emisor").aloja_emisor, undefined);
  for (const [k] of EXCLUSIONES_REC) assert.equal(ev({ contexto: EM, exclusiones: { ...no, [k]: true } }).validacion.estado, "no_admisible", k);
});

test("las exclusiones declaradas no pasan a otra parcela", () => {
  const e = { parcela: { smp: "060-088-002c", frente_m: 27.63 }, contexto: EM, exclusiones: nadaDeEsto({}) };
  const otra = conOtraParcela(e, "043-190-000", M.normalizarSMP);
  for (const [k] of EXCLUSIONES_REC) assert.equal(otra.exclusiones?.[k], undefined, k);
  assert.equal(veredictoReceptora(evaluarReceptora(M, otra)).falta.some((x) => x.campo === "campo-exclusiones"), true);
  assert.deepEqual(conOtraParcela(e, "60-88-2c", M.normalizarSMP).exclusiones, e.exclusiones);   // misma parcela, otra escritura
});

test("cada pendiente y cada enlace con c= llevan a un campo que existe en la pagina", () => {
  const existe = (a) => assert.ok(FUENTE.includes(`id="${a}"`), `falta ${a}`);
  for (const c of ["cca", "parcela", "frente", "volumetria", "exclusiones"]) existe(anclaDeGrupo(c));
  assert.equal(anclaDeGrupo("resultado"), null);
  const casos = [ev(), ev({ contexto: MIXTO }), ev({ contexto: PL }), evaluarReceptora(M, { parcela: { frente_m: 30 } }), evaluarReceptora(M, { parcela: { smp: "025-002-010", englobe: ["025-002-011c"], frente_m: 30.47 } })];
  for (const r of casos) for (const x of veredictoReceptora(r).falta) existe(x.campo);
});

test("numeros a mano en es-AR", () => {
  assert.deepEqual(["27,6", "27.6", " 27 ", "2.760,5", "", "-3", "abc"].map((t) => leerNumero(t)), [27.6, 27.6, 27, 2760.5, null, null, null]);
  assert.equal(leerNumero("2.760", true), 2760);
  assert.equal(leerNumero("2.760"), 2.76);
});

test("frente a escala: frente, UE y plano limite con la misma escala", () => {
  const g = frenteReceptora(ev({ contexto: EM, exclusiones: nadaDeEsto({}) }), { tipo: "em", ue: 39.2, ...P });
  cerca(g.base.w / g.k, 27.63); cerca(g.base.h / g.k, 39.2); cerca((g.suelo - g.yPL) / g.k, 50);
  assert.equal(g.mas, 10.8);
  assert.deepEqual(g.linderos.map((l) => l.tipo), ["em", "em"]);
  // sin linderos: se dibujan sin tipo y el plano limite es solo el tope posible
  const s = frenteReceptora(ev(), { tope: 50, ue: 39.2, ...P });
  assert.deepEqual([s.caso, ...s.linderos.map((l) => l.tipo)], [null, null, null]);
  // sin plano limite habilitado no hay nada que sumar; sin frente no hay dibujo
  assert.deepEqual(frenteReceptora(ev({ contexto: PL }), { tipo: "pl", ue: 39.2, ...P }).suma, []);
  // la UE declarada a mano manda sobre la del parcelario; sin dato queda sin altura
  cerca(frenteReceptora(ev({ contexto: EM, plano_limite_ue_m: 30 }), { ue: 39.2, ...P }).ue, 30);
  assert.equal(frenteReceptora(ev(), P).base, null);
  assert.equal(frenteReceptora(evaluarReceptora(M, {}), P), null);
});
